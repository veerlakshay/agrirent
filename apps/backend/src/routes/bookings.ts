import { BookingStatus, Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";

import {
  cancelBooking,
  completeBooking,
  confirmBooking,
  createBooking,
  decideBookingExtension,
  listBookings,
  rejectBooking,
  requestBookingExtension,
  startBooking
} from "../services/booking-service";

const createBookingBodySchema = z
  .object({
    equipmentId: z.string().uuid(),
    renterId: z.string().uuid(),
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    deliveryRequested: z.boolean().optional(),
    requiresOperator: z.boolean().optional()
  })
  .superRefine((value, ctx) => {
    if (value.startAt >= value.endAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "startAt must be before endAt",
        path: ["startAt"]
      });
    }
  });

const bookingQuerySchema = z
  .object({
    ownerId: z.string().uuid().optional(),
    renterId: z.string().uuid().optional(),
    status: z
      .union([z.nativeEnum(BookingStatus), z.array(z.string()), z.undefined()])
      .refine((value) => !Array.isArray(value), {
        message: "status must be a single value"
      })
      .transform((value) => value as BookingStatus | undefined)
  })
  .refine((value) => Boolean(value.ownerId || value.renterId), {
    message: "ownerId or renterId is required"
  });

const bookingIdParamsSchema = z.object({
  id: z.string().uuid()
});

const cancelBookingBodySchema = z.object({
  cancellationReason: z.string().trim().min(1).optional()
});

const ownerActionBodySchema = z.object({
  ownerId: z.string().uuid()
});

const rejectBookingBodySchema = ownerActionBodySchema.extend({
  reason: z.string().trim().min(1).optional()
});

const checklistSchema = z
  .object({
    photos: z.array(z.string().url()).optional(),
    meterReading: z.number().finite().optional(),
    fuelLevel: z.string().trim().min(1).optional(),
    notes: z.string().trim().min(1).optional()
  })
  .passthrough();

const startBookingBodySchema = ownerActionBodySchema.extend({
  startChecklist: checklistSchema
});

const completeBookingBodySchema = ownerActionBodySchema.extend({
  endChecklist: checklistSchema
});

const requestExtensionBodySchema = z.object({
  renterId: z.string().uuid(),
  newEndAt: z.coerce.date(),
  note: z.string().trim().min(1).optional()
});

const decideExtensionBodySchema = ownerActionBodySchema.extend({
  decision: z.enum(["APPROVE", "REJECT"]),
  note: z.string().trim().min(1).optional()
});

export const bookingsRouter = Router();

bookingsRouter.post("/", async (req, res, next) => {
  try {
    const body = createBookingBodySchema.parse(req.body);
    const booking = await createBooking(body);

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

bookingsRouter.get("/", async (req, res, next) => {
  try {
    const query = bookingQuerySchema.parse(req.query);
    const bookings = await listBookings(query);
    res.status(200).json(bookings);
  } catch (error) {
    next(error);
  }
});

bookingsRouter.post("/:id/cancel", async (req, res, next) => {
  try {
    const params = bookingIdParamsSchema.parse(req.params);
    const body = cancelBookingBodySchema.parse(req.body);

    const booking = await cancelBooking({
      bookingId: params.id,
      cancellationReason: body.cancellationReason
    });

    res.status(200).json({
      id: booking.id,
      status: booking.status,
      cancellationReason: booking.cancellationReason
    });
  } catch (error) {
    next(error);
  }
});

bookingsRouter.post("/:id/confirm", async (req, res, next) => {
  try {
    const params = bookingIdParamsSchema.parse(req.params);
    const body = ownerActionBodySchema.parse(req.body);

    const booking = await confirmBooking({
      bookingId: params.id,
      ownerId: body.ownerId
    });

    res.status(200).json({
      id: booking.id,
      status: booking.status,
      depositStatus: booking.depositStatus
    });
  } catch (error) {
    next(error);
  }
});

bookingsRouter.post("/:id/reject", async (req, res, next) => {
  try {
    const params = bookingIdParamsSchema.parse(req.params);
    const body = rejectBookingBodySchema.parse(req.body);

    const booking = await rejectBooking({
      bookingId: params.id,
      ownerId: body.ownerId,
      reason: body.reason
    });

    res.status(200).json({
      id: booking.id,
      status: booking.status,
      cancellationReason: booking.cancellationReason
    });
  } catch (error) {
    next(error);
  }
});

bookingsRouter.post("/:id/start", async (req, res, next) => {
  try {
    const params = bookingIdParamsSchema.parse(req.params);
    const body = startBookingBodySchema.parse(req.body);

    const booking = await startBooking({
      bookingId: params.id,
      ownerId: body.ownerId,
      startChecklist: body.startChecklist as Prisma.InputJsonValue
    });

    res.status(200).json({
      id: booking.id,
      status: booking.status,
      startedAt: booking.startedAt
    });
  } catch (error) {
    next(error);
  }
});

bookingsRouter.post("/:id/complete", async (req, res, next) => {
  try {
    const params = bookingIdParamsSchema.parse(req.params);
    const body = completeBookingBodySchema.parse(req.body);

    const booking = await completeBooking({
      bookingId: params.id,
      ownerId: body.ownerId,
      endChecklist: body.endChecklist as Prisma.InputJsonValue
    });

    res.status(200).json({
      id: booking.id,
      status: booking.status,
      completedAt: booking.completedAt,
      depositStatus: booking.depositStatus
    });
  } catch (error) {
    next(error);
  }
});

bookingsRouter.post("/:id/request-extension", async (req, res, next) => {
  try {
    const params = bookingIdParamsSchema.parse(req.params);
    const body = requestExtensionBodySchema.parse(req.body);

    const booking = await requestBookingExtension({
      bookingId: params.id,
      renterId: body.renterId,
      newEndAt: body.newEndAt,
      note: body.note
    });

    res.status(200).json({
      id: booking.id,
      extensionStatus: booking.extensionStatus,
      extensionRequestedUntil: booking.extensionRequestedUntil
    });
  } catch (error) {
    next(error);
  }
});

bookingsRouter.post("/:id/decide-extension", async (req, res, next) => {
  try {
    const params = bookingIdParamsSchema.parse(req.params);
    const body = decideExtensionBodySchema.parse(req.body);

    const booking = await decideBookingExtension({
      bookingId: params.id,
      ownerId: body.ownerId,
      decision: body.decision,
      note: body.note
    });

    res.status(200).json({
      id: booking.id,
      extensionStatus: booking.extensionStatus,
      endAt: booking.endAt,
      totalCents: booking.totalCents
    });
  } catch (error) {
    next(error);
  }
});
