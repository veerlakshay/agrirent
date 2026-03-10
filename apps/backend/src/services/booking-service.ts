import {
  Booking,
  BookingStatus,
  DepositStatus,
  DeliveryMode,
  ExtensionStatus,
  PaymentStatus,
  PriceUnit,
  Prisma,
  UserRole
} from "@prisma/client";

import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/error-handler";

const ACTIVE_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.REQUESTED,
  BookingStatus.CONFIRMED,
  BookingStatus.IN_PROGRESS
];

const CANCELLABLE_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.REQUESTED,
  BookingStatus.CONFIRMED
];

const EXTENDABLE_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.CONFIRMED,
  BookingStatus.IN_PROGRESS
];

const ONE_HOUR_IN_MS = 60 * 60 * 1000;
const MAX_AVAILABILITY_RANGE_MS = 60 * 24 * ONE_HOUR_IN_MS;
const MAX_DEPOSIT_CENTS = 5000;

interface CreateBookingInput {
  equipmentId: string;
  renterId: string;
  startAt: Date;
  endAt: Date;
  deliveryRequested?: boolean;
  requiresOperator?: boolean;
  eventNote?: string;
}

interface ListBookingsInput {
  ownerId?: string;
  renterId?: string;
  status?: BookingStatus;
}

interface CancelBookingInput {
  bookingId: string;
  cancellationReason?: string;
}

interface OwnerTransitionInput {
  bookingId: string;
  ownerId: string;
}

interface RejectBookingInput extends OwnerTransitionInput {
  reason?: string;
}

interface StartBookingInput extends OwnerTransitionInput {
  startChecklist: Prisma.InputJsonValue;
}

interface CompleteBookingInput extends OwnerTransitionInput {
  endChecklist: Prisma.InputJsonValue;
}

interface AvailabilityInput {
  equipmentId: string;
  from: Date;
  to: Date;
}

interface RequestExtensionInput {
  bookingId: string;
  renterId: string;
  newEndAt: Date;
  note?: string;
}

interface DecideExtensionInput {
  bookingId: string;
  ownerId: string;
  decision: "APPROVE" | "REJECT";
  note?: string;
}

interface ComputePricingInput {
  startAt: Date;
  endAt: Date;
  hourlyRate: number;
  deliveryFeeCents: number;
  operatorFeeCents: number;
  depositCents: number;
}

interface OverlapCheckInput {
  tx: Prisma.TransactionClient;
  equipmentId: string;
  from: Date;
  to: Date;
  excludeBookingId?: string;
}

function decimalToCents(amount: Prisma.Decimal | null): number {
  if (amount === null) {
    return 0;
  }

  return Math.round(Number(amount) * 100);
}

function isSerializationError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";
}

function computeDepositCents(subtotalCents: number): number {
  return Math.max(0, Math.min(MAX_DEPOSIT_CENTS, Math.floor(subtotalCents * 0.2)));
}

export function computePricing(input: ComputePricingInput): {
  hours: number;
  subtotalCents: number;
  totalCents: number;
} {
  if (input.startAt >= input.endAt) {
    throw new AppError("startAt must be before endAt", 400);
  }

  const hours = Math.ceil((input.endAt.getTime() - input.startAt.getTime()) / ONE_HOUR_IN_MS);
  const subtotalCents = hours * input.hourlyRate;
  const totalCents = subtotalCents + input.deliveryFeeCents + input.operatorFeeCents + input.depositCents;

  return {
    hours,
    subtotalCents,
    totalCents
  };
}

function buildExtensionRequestedNote(newEndAt: Date, note?: string): string {
  const base = `Extension requested until ${newEndAt.toISOString()}`;
  return note ? `${base}. ${note}` : base;
}

async function createBookingEvent(
  tx: Prisma.TransactionClient,
  bookingId: string,
  fromStatus: BookingStatus | null,
  toStatus: BookingStatus,
  note?: string
): Promise<void> {
  await tx.bookingEvent.create({
    data: {
      bookingId,
      fromStatus,
      toStatus,
      note
    }
  });
}

async function loadBookingForOwnerTransition(
  tx: Prisma.TransactionClient,
  bookingId: string,
  ownerId: string,
  allowedStatuses: BookingStatus[]
): Promise<Booking> {
  const booking = await tx.booking.findUnique({
    where: {
      id: bookingId
    }
  });

  if (!booking) {
    throw new AppError("Booking not found", 404);
  }

  if (booking.ownerId !== ownerId) {
    throw new AppError("ownerId is not allowed to operate on this booking", 403);
  }

  if (!allowedStatuses.includes(booking.status)) {
    throw new AppError(`Booking state must be one of: ${allowedStatuses.join(", ")}`, 400);
  }

  return booking;
}

async function checkIntervalConflicts(input: OverlapCheckInput): Promise<void> {
  const overlappingBooking = await input.tx.booking.findFirst({
    where: {
      equipmentId: input.equipmentId,
      status: {
        in: ACTIVE_BOOKING_STATUSES
      },
      ...(input.excludeBookingId
        ? {
            id: {
              not: input.excludeBookingId
            }
          }
        : {}),
      startAt: {
        lt: input.to
      },
      endAt: {
        gt: input.from
      }
    },
    select: {
      id: true
    }
  });

  if (overlappingBooking) {
    throw new AppError("Requested interval overlaps an existing booking", 409);
  }

  const overlappingBlock = await input.tx.availabilityBlock.findFirst({
    where: {
      equipmentId: input.equipmentId,
      startAt: {
        lt: input.to
      },
      endAt: {
        gt: input.from
      }
    },
    select: {
      id: true
    }
  });

  if (overlappingBlock) {
    throw new AppError("Requested interval overlaps an availability block", 409);
  }
}

export async function createBooking(input: CreateBookingInput) {
  if (input.startAt >= input.endAt) {
    throw new AppError("startAt must be before endAt", 400);
  }

  try {
    return await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "Equipment" WHERE "id" = ${input.equipmentId}::uuid FOR UPDATE
        `;

        const equipment = await tx.equipment.findFirst({
          where: {
            id: input.equipmentId,
            isActive: true
          },
          select: {
            id: true,
            ownerId: true,
            baseRateCentsPerHour: true,
            minBookingHours: true,
            deliveryMode: true,
            deliveryFee: true,
            requiresOperator: true
          }
        });

        if (!equipment) {
          throw new AppError("Equipment not found or inactive", 404);
        }

        const renter = await tx.user.findFirst({
          where: {
            id: input.renterId,
            isActive: true
          },
          select: {
            id: true,
            role: true
          }
        });

        if (!renter) {
          throw new AppError("Renter not found or inactive", 404);
        }

        if (renter.role !== UserRole.FARMER) {
          throw new AppError("renterId must belong to a FARMER user", 400);
        }

        const deliveryRequested = input.deliveryRequested ?? false;
        const requiresOperator = input.requiresOperator ?? false;

        if (deliveryRequested && equipment.deliveryMode !== DeliveryMode.OWNER_DELIVERS) {
          throw new AppError("Delivery is not available for this equipment", 400);
        }

        if (equipment.requiresOperator && !requiresOperator) {
          throw new AppError("This equipment requires an operator", 400);
        }

        await checkIntervalConflicts({
          tx,
          equipmentId: input.equipmentId,
          from: input.startAt,
          to: input.endAt
        });

        const deliveryFeeCents = deliveryRequested ? decimalToCents(equipment.deliveryFee) : 0;
        const operatorFeeCents = requiresOperator ? 0 : 0;

        const basePricing = computePricing({
          startAt: input.startAt,
          endAt: input.endAt,
          hourlyRate: equipment.baseRateCentsPerHour,
          deliveryFeeCents,
          operatorFeeCents,
          depositCents: 0
        });

        if (basePricing.hours < equipment.minBookingHours) {
          throw new AppError(`Booking must be at least ${equipment.minBookingHours} hours`, 400);
        }

        const depositCents = computeDepositCents(basePricing.subtotalCents);
        const pricing = computePricing({
          startAt: input.startAt,
          endAt: input.endAt,
          hourlyRate: equipment.baseRateCentsPerHour,
          deliveryFeeCents,
          operatorFeeCents,
          depositCents
        });

        const booking = await tx.booking.create({
          data: {
            equipmentId: equipment.id,
            renterId: renter.id,
            ownerId: equipment.ownerId,
            status: BookingStatus.REQUESTED,
            startAt: input.startAt,
            endAt: input.endAt,
            priceUnit: PriceUnit.HOURLY,
            baseRateCentsPerHour: equipment.baseRateCentsPerHour,
            minBookingHours: equipment.minBookingHours,
            deliveryRequested,
            deliveryFeeCents,
            requiresOperator,
            operatorFeeCents,
            subtotalCents: pricing.subtotalCents,
            depositCents,
            depositStatus: DepositStatus.NOT_REQUIRED,
            depositWithheldCents: 0,
            totalCents: pricing.totalCents,
            paymentStatus: PaymentStatus.PENDING,
            lastPricedAt: new Date()
          }
        });

        await createBookingEvent(tx, booking.id, null, BookingStatus.REQUESTED, input.eventNote);

        return booking;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable
      }
    );
  } catch (error) {
    if (isSerializationError(error)) {
      throw new AppError("Booking request conflicted with a concurrent update. Please retry.", 409);
    }

    throw error;
  }
}

export async function confirmBookingByAdmin(bookingId: string) {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: {
        id: bookingId
      }
    });

    if (!booking) {
      throw new AppError("Booking not found", 404);
    }

    if (booking.status !== BookingStatus.REQUESTED) {
      throw new AppError("Booking must be REQUESTED to confirm", 400);
    }

    const nextDepositStatus = booking.depositCents > 0 ? DepositStatus.HELD : DepositStatus.NOT_REQUIRED;

    const updatedBooking = await tx.booking.update({
      where: {
        id: booking.id
      },
      data: {
        status: BookingStatus.CONFIRMED,
        depositStatus: nextDepositStatus
      }
    });

    await createBookingEvent(tx, booking.id, BookingStatus.REQUESTED, BookingStatus.CONFIRMED, "Confirmed by admin");

    return updatedBooking;
  });
}

export async function listBookings(input: ListBookingsInput) {
  if (!input.ownerId && !input.renterId) {
    throw new AppError("ownerId or renterId is required", 400);
  }

  const where: Prisma.BookingWhereInput = {};

  if (input.ownerId) {
    where.ownerId = input.ownerId;
  }

  if (input.renterId) {
    where.renterId = input.renterId;
  }

  if (input.status) {
    where.status = input.status;
  }

  return prisma.booking.findMany({
    where,
    orderBy: {
      createdAt: "desc"
    }
  });
}

export async function cancelBooking(input: CancelBookingInput) {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: {
        id: input.bookingId
      }
    });

    if (!booking) {
      throw new AppError("Booking not found", 404);
    }

    if (!CANCELLABLE_BOOKING_STATUSES.includes(booking.status)) {
      throw new AppError("Only REQUESTED or CONFIRMED bookings can be cancelled", 400);
    }

    const updatedBooking = await tx.booking.update({
      where: {
        id: booking.id
      },
      data: {
        status: BookingStatus.CANCELLED,
        cancellationReason: input.cancellationReason
      }
    });

    await createBookingEvent(tx, booking.id, booking.status, BookingStatus.CANCELLED, input.cancellationReason);

    return updatedBooking;
  });
}

export async function confirmBooking(input: OwnerTransitionInput) {
  return prisma.$transaction(async (tx) => {
    const booking = await loadBookingForOwnerTransition(tx, input.bookingId, input.ownerId, [BookingStatus.REQUESTED]);

    const nextDepositStatus = booking.depositCents > 0 ? DepositStatus.HELD : DepositStatus.NOT_REQUIRED;

    const updatedBooking = await tx.booking.update({
      where: {
        id: booking.id
      },
      data: {
        status: BookingStatus.CONFIRMED,
        depositStatus: nextDepositStatus
      }
    });

    await createBookingEvent(tx, booking.id, BookingStatus.REQUESTED, BookingStatus.CONFIRMED);

    return updatedBooking;
  });
}

export async function rejectBooking(input: RejectBookingInput) {
  return prisma.$transaction(async (tx) => {
    const booking = await loadBookingForOwnerTransition(tx, input.bookingId, input.ownerId, [BookingStatus.REQUESTED]);

    const rejectionReason = input.reason ?? "Rejected by owner";

    const updatedBooking = await tx.booking.update({
      where: {
        id: booking.id
      },
      data: {
        status: BookingStatus.CANCELLED,
        cancellationReason: rejectionReason
      }
    });

    await createBookingEvent(tx, booking.id, BookingStatus.REQUESTED, BookingStatus.CANCELLED, input.reason);

    return updatedBooking;
  });
}

export async function startBooking(input: StartBookingInput) {
  return prisma.$transaction(async (tx) => {
    const booking = await loadBookingForOwnerTransition(tx, input.bookingId, input.ownerId, [BookingStatus.CONFIRMED]);

    const updatedBooking = await tx.booking.update({
      where: {
        id: booking.id
      },
      data: {
        status: BookingStatus.IN_PROGRESS,
        startedAt: new Date(),
        startChecklistJson: input.startChecklist
      }
    });

    await createBookingEvent(tx, booking.id, BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS);

    return updatedBooking;
  });
}

export async function completeBooking(input: CompleteBookingInput) {
  return prisma.$transaction(async (tx) => {
    const booking = await loadBookingForOwnerTransition(tx, input.bookingId, input.ownerId, [BookingStatus.IN_PROGRESS]);

    const nextDepositStatus = booking.depositStatus === DepositStatus.HELD ? DepositStatus.RELEASED : booking.depositStatus;

    const updatedBooking = await tx.booking.update({
      where: {
        id: booking.id
      },
      data: {
        status: BookingStatus.COMPLETED,
        completedAt: new Date(),
        endChecklistJson: input.endChecklist,
        depositStatus: nextDepositStatus
      }
    });

    await createBookingEvent(tx, booking.id, BookingStatus.IN_PROGRESS, BookingStatus.COMPLETED);

    return updatedBooking;
  });
}

export async function requestBookingExtension(input: RequestExtensionInput) {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: {
        id: input.bookingId
      }
    });

    if (!booking) {
      throw new AppError("Booking not found", 404);
    }

    if (booking.renterId !== input.renterId) {
      throw new AppError("renterId is not allowed to operate on this booking", 403);
    }

    if (!EXTENDABLE_BOOKING_STATUSES.includes(booking.status)) {
      throw new AppError("Booking must be CONFIRMED or IN_PROGRESS to request extension", 400);
    }

    if (input.newEndAt <= booking.endAt) {
      throw new AppError("newEndAt must be after current endAt", 400);
    }

    await checkIntervalConflicts({
      tx,
      equipmentId: booking.equipmentId,
      from: booking.endAt,
      to: input.newEndAt,
      excludeBookingId: booking.id
    });

    const updatedBooking = await tx.booking.update({
      where: {
        id: booking.id
      },
      data: {
        extensionStatus: ExtensionStatus.REQUESTED,
        extensionRequestedUntil: input.newEndAt,
        extensionDecisionNote: input.note
      }
    });

    await createBookingEvent(
      tx,
      booking.id,
      booking.status,
      booking.status,
      buildExtensionRequestedNote(input.newEndAt, input.note)
    );

    return updatedBooking;
  });
}

export async function decideBookingExtension(input: DecideExtensionInput) {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: {
        id: input.bookingId
      }
    });

    if (!booking) {
      throw new AppError("Booking not found", 404);
    }

    if (booking.ownerId !== input.ownerId) {
      throw new AppError("ownerId is not allowed to operate on this booking", 403);
    }

    if (booking.extensionStatus !== ExtensionStatus.REQUESTED || !booking.extensionRequestedUntil) {
      throw new AppError("No pending extension request to decide", 400);
    }

    if (!EXTENDABLE_BOOKING_STATUSES.includes(booking.status)) {
      throw new AppError("Booking must be CONFIRMED or IN_PROGRESS for extension decisions", 400);
    }

    if (input.decision === "REJECT") {
      const updatedBooking = await tx.booking.update({
        where: {
          id: booking.id
        },
        data: {
          extensionStatus: ExtensionStatus.REJECTED,
          extensionDecisionNote: input.note
        }
      });

      await createBookingEvent(
        tx,
        booking.id,
        booking.status,
        booking.status,
        input.note ? `Extension rejected: ${input.note}` : "Extension rejected"
      );

      return updatedBooking;
    }

    if (booking.extensionRequestedUntil <= booking.endAt) {
      throw new AppError("extensionRequestedUntil must be after current endAt", 400);
    }

    await checkIntervalConflicts({
      tx,
      equipmentId: booking.equipmentId,
      from: booking.endAt,
      to: booking.extensionRequestedUntil,
      excludeBookingId: booking.id
    });

    const previousTotalCents = booking.totalCents;

    const basePricing = computePricing({
      startAt: booking.startAt,
      endAt: booking.extensionRequestedUntil,
      hourlyRate: booking.baseRateCentsPerHour,
      deliveryFeeCents: booking.deliveryFeeCents,
      operatorFeeCents: booking.operatorFeeCents,
      depositCents: 0
    });

    const depositCents = computeDepositCents(basePricing.subtotalCents);

    const repriced = computePricing({
      startAt: booking.startAt,
      endAt: booking.extensionRequestedUntil,
      hourlyRate: booking.baseRateCentsPerHour,
      deliveryFeeCents: booking.deliveryFeeCents,
      operatorFeeCents: booking.operatorFeeCents,
      depositCents
    });

    const nextDepositStatus =
      depositCents > 0 && (booking.status === BookingStatus.CONFIRMED || booking.status === BookingStatus.IN_PROGRESS)
        ? DepositStatus.HELD
        : DepositStatus.NOT_REQUIRED;

    const updatedBooking = await tx.booking.update({
      where: {
        id: booking.id
      },
      data: {
        endAt: booking.extensionRequestedUntil,
        extensionStatus: ExtensionStatus.APPROVED,
        extensionDecisionNote: input.note,
        subtotalCents: repriced.subtotalCents,
        depositCents,
        totalCents: repriced.totalCents,
        lastPricedAt: new Date(),
        depositStatus: nextDepositStatus
      }
    });

    await createBookingEvent(
      tx,
      booking.id,
      booking.status,
      booking.status,
      `Extension approved. Total updated ${previousTotalCents} -> ${repriced.totalCents}${
        input.note ? `. ${input.note}` : ""
      }`
    );

    return updatedBooking;
  });
}

export async function getEquipmentAvailability(input: AvailabilityInput) {
  if (input.from >= input.to) {
    throw new AppError("from must be before to", 400);
  }

  if (input.to.getTime() - input.from.getTime() > MAX_AVAILABILITY_RANGE_MS) {
    throw new AppError("Date range cannot exceed 60 days", 400);
  }

  const equipment = await prisma.equipment.findUnique({
    where: {
      id: input.equipmentId
    },
    select: {
      id: true
    }
  });

  if (!equipment) {
    throw new AppError("Equipment not found", 404);
  }

  const [blocks, bookings] = await Promise.all([
    prisma.availabilityBlock.findMany({
      where: {
        equipmentId: input.equipmentId,
        startAt: {
          lt: input.to
        },
        endAt: {
          gt: input.from
        }
      },
      orderBy: {
        startAt: "asc"
      },
      select: {
        startAt: true,
        endAt: true,
        reason: true,
        note: true
      }
    }),
    prisma.booking.findMany({
      where: {
        equipmentId: input.equipmentId,
        status: {
          in: ACTIVE_BOOKING_STATUSES
        },
        startAt: {
          lt: input.to
        },
        endAt: {
          gt: input.from
        }
      },
      orderBy: {
        startAt: "asc"
      },
      select: {
        id: true,
        startAt: true,
        endAt: true,
        status: true
      }
    })
  ]);

  return {
    equipmentId: input.equipmentId,
    from: input.from.toISOString(),
    to: input.to.toISOString(),
    blocks,
    bookings: bookings.map((booking) => ({
      bookingId: booking.id,
      startAt: booking.startAt,
      endAt: booking.endAt,
      status: booking.status
    }))
  };
}
