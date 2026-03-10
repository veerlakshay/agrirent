import { BookingStatus, EquipmentCategory, Prisma, UserRole } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";

import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/error-handler";
import { createBooking } from "../services/booking-service";

const ONE_HOUR_IN_MS = 60 * 60 * 1000;

const publicEquipmentQuerySchema = z.object({
  category: z.nativeEnum(EquipmentCategory).optional(),
  location: z.string().trim().min(1).optional()
});

const createPublicBookingBodySchema = z
  .object({
    equipmentId: z.string().uuid(),
    fullName: z.string().trim().min(2),
    phone: z.string().trim().min(8).max(20),
    pickupLocation: z.string().trim().min(2),
    dropoffLocation: z.string().trim().min(2),
    pickupAt: z.string().datetime({ offset: true }).transform((value) => new Date(value)),
    durationHours: z.coerce.number().int().positive().max(168),
    deliveryRequested: z.boolean().optional(),
    requiresOperator: z.boolean().optional()
  })
  .superRefine((value, ctx) => {
    const endAt = new Date(value.pickupAt.getTime() + value.durationHours * ONE_HOUR_IN_MS);
    if (endAt <= value.pickupAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Invalid pickupAt/durationHours combination",
        path: ["durationHours"]
      });
    }
  });

export const publicRouter = Router();

publicRouter.get("/equipment", async (req, res, next) => {
  try {
    const query = publicEquipmentQuerySchema.parse(req.query);

    const where: Prisma.EquipmentWhereInput = {
      isActive: true,
      NOT: {
        bookings: {
          some: {
            status: {
              in: [BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS]
            },
            endAt: {
              gt: new Date()
            }
          }
        }
      }
    };

    if (query.category) {
      where.category = query.category;
    }

    if (query.location) {
      where.locationText = {
        contains: query.location,
        mode: "insensitive"
      };
    }

    const equipment = await prisma.equipment.findMany({
      where,
      include: {
        photos: {
          take: 1,
          orderBy: {
            sortOrder: "asc"
          }
        },
        owner: {
          select: {
            id: true,
            fullName: true
          }
        }
      },
      orderBy: {
        createdAt: "desc"
      }
    });

    res.status(200).json(
      equipment.map((item) => ({
        id: item.id,
        category: item.category,
        title: item.title,
        description: item.description,
        locationText: item.locationText,
        deliveryMode: item.deliveryMode,
        deliveryFee: item.deliveryFee,
        minBookingHours: item.minBookingHours,
        requiresOperator: item.requiresOperator,
        baseRateCentsPerHour: item.baseRateCentsPerHour,
        owner: item.owner,
        photo: item.photos[0] ?? null
      }))
    );
  } catch (error) {
    next(error);
  }
});

publicRouter.post("/bookings", async (req, res, next) => {
  try {
    const body = createPublicBookingBodySchema.parse(req.body);
    const endAt = new Date(body.pickupAt.getTime() + body.durationHours * ONE_HOUR_IN_MS);

    const existingRenter = await prisma.user.findUnique({
      where: {
        phone: body.phone
      }
    });

    let renterId: string;

    if (!existingRenter) {
      const createdRenter = await prisma.user.create({
        data: {
          role: UserRole.FARMER,
          fullName: body.fullName,
          phone: body.phone,
          isActive: true
        },
        select: {
          id: true
        }
      });

      renterId = createdRenter.id;
    } else {
      if (existingRenter.role !== UserRole.FARMER) {
        throw new AppError("Phone is already linked to a non-farmer account", 400);
      }

      const updatedRenter = await prisma.user.update({
        where: {
          id: existingRenter.id
        },
        data: {
          fullName: body.fullName,
          isActive: true
        },
        select: {
          id: true
        }
      });

      renterId = updatedRenter.id;
    }

    const booking = await createBooking({
      equipmentId: body.equipmentId,
      renterId,
      startAt: body.pickupAt,
      endAt,
      deliveryRequested: body.deliveryRequested,
      requiresOperator: body.requiresOperator,
      eventNote: `Pickup: ${body.pickupLocation}. Dropoff: ${body.dropoffLocation}`
    });

    res.status(201).json({
      id: booking.id,
      status: booking.status,
      totalCents: booking.totalCents,
      depositCents: booking.depositCents
    });
  } catch (error) {
    next(error);
  }
});
