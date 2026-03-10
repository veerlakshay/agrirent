import { EquipmentCategory, Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";

import { prisma } from "../lib/prisma";
import { getEquipmentAvailability } from "../services/booking-service";

const equipmentQuerySchema = z.object({
  category: z.nativeEnum(EquipmentCategory).optional(),
  location: z.string().trim().min(1).optional()
});

const availabilityParamsSchema = z.object({
  id: z.string().uuid()
});

const singleDateQuerySchema = z
  .union([z.string(), z.array(z.string())])
  .refine((value) => !Array.isArray(value), {
    message: "date query must be a single value"
  })
  .transform((value) => value as string)
  .pipe(z.string().datetime({ offset: true }))
  .transform((value) => new Date(value));

const availabilityQuerySchema = z.object({
  from: singleDateQuerySchema,
  to: singleDateQuerySchema
});

export const equipmentRouter = Router();

equipmentRouter.get("/:id/availability", async (req, res, next) => {
  try {
    const params = availabilityParamsSchema.parse(req.params);
    const query = availabilityQuerySchema.parse(req.query);

    const availability = await getEquipmentAvailability({
      equipmentId: params.id,
      from: query.from,
      to: query.to
    });

    res.status(200).json(availability);
  } catch (error) {
    next(error);
  }
});

equipmentRouter.get("/", async (req, res, next) => {
  try {
    const query = equipmentQuerySchema.parse(req.query);

    const where: Prisma.EquipmentWhereInput = {
      isActive: true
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
      orderBy: {
        createdAt: "desc"
      },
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
      }
    });

    const payload = equipment.map((item) => ({
      id: item.id,
      category: item.category,
      title: item.title,
      description: item.description,
      locationText: item.locationText,
      baseRateCentsPerHour: item.baseRateCentsPerHour,
      owner: item.owner,
      photos: item.photos
    }));

    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
});
