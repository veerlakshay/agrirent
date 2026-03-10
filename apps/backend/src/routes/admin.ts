import { BookingStatus, Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";

import { prisma } from "../lib/prisma";
import { confirmBookingByAdmin } from "../services/booking-service";

const bookingIdParamsSchema = z.object({
  id: z.string().uuid()
});

const singleStatusQuerySchema = z
  .union([z.nativeEnum(BookingStatus), z.array(z.string()), z.undefined()])
  .refine((value) => !Array.isArray(value), {
    message: "status must be a single value"
  })
  .transform((value) => value as BookingStatus | undefined);

const adminBookingsQuerySchema = z.object({
  status: singleStatusQuerySchema.optional()
});

export const adminRouter = Router();

adminRouter.get("/bookings", async (req, res, next) => {
  try {
    const query = adminBookingsQuerySchema.parse(req.query);

    const where: Prisma.BookingWhereInput = {};
    if (query.status) {
      where.status = query.status;
    }

    const bookings = await prisma.booking.findMany({
      where,
      orderBy: {
        createdAt: "desc"
      },
      include: {
        equipment: {
          select: {
            id: true,
            title: true,
            category: true,
            locationText: true,
            brand: true,
            model: true,
            year: true,
            deliveryMode: true,
            deliveryFee: true,
            requiresOperator: true,
            minBookingHours: true,
            baseRateCentsPerHour: true
          }
        },
        renter: {
          select: {
            id: true,
            fullName: true,
            phone: true
          }
        },
        owner: {
          select: {
            id: true,
            fullName: true,
            phone: true
          }
        },
        events: {
          orderBy: {
            createdAt: "asc"
          }
        }
      }
    });

    res.status(200).json(bookings);
  } catch (error) {
    next(error);
  }
});

adminRouter.post("/bookings/:id/confirm", async (req, res, next) => {
  try {
    const params = bookingIdParamsSchema.parse(req.params);
    const booking = await confirmBookingByAdmin(params.id);

    res.status(200).json({
      id: booking.id,
      status: booking.status,
      depositStatus: booking.depositStatus
    });
  } catch (error) {
    next(error);
  }
});
