import {
  AvailabilityBlockReason,
  BookingStatus,
  DeliveryMode,
  DepositStatus,
  EquipmentCategory,
  EquipmentCondition,
  ExtensionStatus,
  FuelPolicy,
  OwnerType,
  Prisma,
  PriceUnit,
  UserRole
} from "@prisma/client";
import request from "supertest";

import { app } from "../src/app";
import { prisma } from "../src/lib/prisma";

async function createOwnerAndEquipment() {
  const owner = await prisma.user.create({
    data: {
      role: UserRole.OWNER,
      fullName: "Owner Alpha",
      phone: "+911000000001"
    }
  });

  await prisma.ownerProfile.create({
    data: {
      userId: owner.id,
      ownerType: OwnerType.INDIVIDUAL,
      baseLocationText: "Village X, District Y"
    }
  });

  const equipment = await prisma.equipment.create({
    data: {
      ownerId: owner.id,
      category: EquipmentCategory.TRACTOR,
      title: "Massey 241",
      description: "Reliable tractor",
      condition: EquipmentCondition.GOOD,
      locationText: "Village X",
      deliveryMode: DeliveryMode.OWNER_DELIVERS,
      deliveryFee: new Prisma.Decimal("25.00"),
      requiresOperator: false,
      fuelPolicy: FuelPolicy.RENTER_PAYS,
      minBookingHours: 2,
      baseRateCentsPerHour: 1000
    }
  });

  return { owner, equipment };
}

async function createRenter(phone: string) {
  return prisma.user.create({
    data: {
      role: UserRole.FARMER,
      fullName: "Renter Farmer",
      phone
    }
  });
}

describe("Bookings API", () => {
  beforeEach(async () => {
    await prisma.bookingEvent.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.availabilityBlock.deleteMany();
    await prisma.equipmentPhoto.deleteMany();
    await prisma.equipment.deleteMany();
    await prisma.ownerProfile.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.bookingEvent.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.availabilityBlock.deleteMany();
    await prisma.equipmentPhoto.deleteMany();
    await prisma.equipment.deleteMany();
    await prisma.ownerProfile.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });

  it("createBooking includes deposit and total reflects it", async () => {
    const { equipment } = await createOwnerAndEquipment();
    const renter = await createRenter("+911000000002");

    const response = await request(app).post("/api/bookings").send({
      equipmentId: equipment.id,
      renterId: renter.id,
      startAt: "2026-03-01T10:00:00.000Z",
      endAt: "2026-03-01T12:30:00.000Z",
      deliveryRequested: true
    });

    expect(response.status).toBe(201);
    expect(response.body.status).toBe(BookingStatus.REQUESTED);
    expect(response.body.depositCents).toBe(600);
    expect(response.body.totalCents).toBe(6100);

    const booking = await prisma.booking.findUniqueOrThrow({
      where: {
        id: response.body.id
      }
    });

    expect(booking.subtotalCents).toBe(3000);
    expect(booking.depositCents).toBe(600);
    expect(booking.totalCents).toBe(6100);
    expect(booking.lastPricedAt).not.toBeNull();
  });

  it("returns conflict when overlapping booking exists", async () => {
    const { owner, equipment } = await createOwnerAndEquipment();
    const renter = await createRenter("+911000000003");

    await prisma.booking.create({
      data: {
        equipmentId: equipment.id,
        renterId: renter.id,
        ownerId: owner.id,
        status: BookingStatus.CONFIRMED,
        startAt: new Date("2026-03-02T10:00:00.000Z"),
        endAt: new Date("2026-03-02T12:00:00.000Z"),
        priceUnit: PriceUnit.HOURLY,
        baseRateCentsPerHour: equipment.baseRateCentsPerHour,
        minBookingHours: equipment.minBookingHours,
        subtotalCents: 2000,
        depositCents: 400,
        totalCents: 2400,
        depositStatus: DepositStatus.HELD
      }
    });

    const nextRenter = await createRenter("+911000000004");

    const response = await request(app).post("/api/bookings").send({
      equipmentId: equipment.id,
      renterId: nextRenter.id,
      startAt: "2026-03-02T11:00:00.000Z",
      endAt: "2026-03-02T13:00:00.000Z"
    });

    expect(response.status).toBe(409);
  });

  it("returns conflict when overlapping availability block exists", async () => {
    const { equipment } = await createOwnerAndEquipment();
    const renter = await createRenter("+911000000005");

    await prisma.availabilityBlock.create({
      data: {
        equipmentId: equipment.id,
        startAt: new Date("2026-03-03T09:00:00.000Z"),
        endAt: new Date("2026-03-03T14:00:00.000Z"),
        reason: AvailabilityBlockReason.MAINTENANCE
      }
    });

    const response = await request(app).post("/api/bookings").send({
      equipmentId: equipment.id,
      renterId: renter.id,
      startAt: "2026-03-03T12:00:00.000Z",
      endAt: "2026-03-03T15:00:00.000Z"
    });

    expect(response.status).toBe(409);
  });

  it("cancels booking and creates event", async () => {
    const { owner, equipment } = await createOwnerAndEquipment();
    const renter = await createRenter("+911000000006");

    const booking = await prisma.booking.create({
      data: {
        equipmentId: equipment.id,
        renterId: renter.id,
        ownerId: owner.id,
        status: BookingStatus.REQUESTED,
        startAt: new Date("2026-03-04T10:00:00.000Z"),
        endAt: new Date("2026-03-04T13:00:00.000Z"),
        priceUnit: PriceUnit.HOURLY,
        baseRateCentsPerHour: equipment.baseRateCentsPerHour,
        minBookingHours: equipment.minBookingHours,
        subtotalCents: 3000,
        depositCents: 600,
        totalCents: 3600
      }
    });

    const response = await request(app).post(`/api/bookings/${booking.id}/cancel`).send({
      cancellationReason: "Owner unavailable"
    });

    expect(response.status).toBe(200);
    expect(response.body.status).toBe(BookingStatus.CANCELLED);

    const events = await prisma.bookingEvent.findMany({
      where: {
        bookingId: booking.id
      }
    });

    const cancelEvent = events.find(
      (event) =>
        event.toStatus === BookingStatus.CANCELLED &&
        event.fromStatus === BookingStatus.REQUESTED &&
        event.note === "Owner unavailable"
    );

    expect(cancelEvent).toBeDefined();
  });

  it("confirmBooking sets depositStatus HELD when deposit exists", async () => {
    const { owner, equipment } = await createOwnerAndEquipment();
    const renter = await createRenter("+911000000007");

    const booking = await prisma.booking.create({
      data: {
        equipmentId: equipment.id,
        renterId: renter.id,
        ownerId: owner.id,
        status: BookingStatus.REQUESTED,
        startAt: new Date("2026-03-10T10:00:00.000Z"),
        endAt: new Date("2026-03-10T13:00:00.000Z"),
        priceUnit: PriceUnit.HOURLY,
        baseRateCentsPerHour: equipment.baseRateCentsPerHour,
        minBookingHours: equipment.minBookingHours,
        subtotalCents: 3000,
        depositCents: 600,
        totalCents: 3600,
        depositStatus: DepositStatus.NOT_REQUIRED
      }
    });

    const response = await request(app).post(`/api/bookings/${booking.id}/confirm`).send({
      ownerId: owner.id
    });

    expect(response.status).toBe(200);
    expect(response.body.status).toBe(BookingStatus.CONFIRMED);
    expect(response.body.depositStatus).toBe(DepositStatus.HELD);

    const updated = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(updated.depositStatus).toBe(DepositStatus.HELD);
  });

  it("owner can reject REQUESTED booking", async () => {
    const { owner, equipment } = await createOwnerAndEquipment();
    const renter = await createRenter("+911000000008");

    const booking = await prisma.booking.create({
      data: {
        equipmentId: equipment.id,
        renterId: renter.id,
        ownerId: owner.id,
        status: BookingStatus.REQUESTED,
        startAt: new Date("2026-03-11T10:00:00.000Z"),
        endAt: new Date("2026-03-11T13:00:00.000Z"),
        priceUnit: PriceUnit.HOURLY,
        baseRateCentsPerHour: equipment.baseRateCentsPerHour,
        minBookingHours: equipment.minBookingHours,
        subtotalCents: 3000,
        depositCents: 600,
        totalCents: 3600
      }
    });

    const response = await request(app).post(`/api/bookings/${booking.id}/reject`).send({
      ownerId: owner.id,
      reason: "Machine unavailable"
    });

    expect(response.status).toBe(200);
    expect(response.body.status).toBe(BookingStatus.CANCELLED);
    expect(response.body.cancellationReason).toBe("Machine unavailable");
  });

  it("cannot confirm non-REQUESTED booking", async () => {
    const { owner, equipment } = await createOwnerAndEquipment();
    const renter = await createRenter("+911000000009");

    const booking = await prisma.booking.create({
      data: {
        equipmentId: equipment.id,
        renterId: renter.id,
        ownerId: owner.id,
        status: BookingStatus.CONFIRMED,
        startAt: new Date("2026-03-12T10:00:00.000Z"),
        endAt: new Date("2026-03-12T13:00:00.000Z"),
        priceUnit: PriceUnit.HOURLY,
        baseRateCentsPerHour: equipment.baseRateCentsPerHour,
        minBookingHours: equipment.minBookingHours,
        subtotalCents: 3000,
        depositCents: 600,
        totalCents: 3600,
        depositStatus: DepositStatus.HELD
      }
    });

    const response = await request(app).post(`/api/bookings/${booking.id}/confirm`).send({
      ownerId: owner.id
    });

    expect(response.status).toBe(400);
  });

  it("start requires CONFIRMED status", async () => {
    const { owner, equipment } = await createOwnerAndEquipment();
    const renter = await createRenter("+911000000010");

    const booking = await prisma.booking.create({
      data: {
        equipmentId: equipment.id,
        renterId: renter.id,
        ownerId: owner.id,
        status: BookingStatus.REQUESTED,
        startAt: new Date("2026-03-13T10:00:00.000Z"),
        endAt: new Date("2026-03-13T13:00:00.000Z"),
        priceUnit: PriceUnit.HOURLY,
        baseRateCentsPerHour: equipment.baseRateCentsPerHour,
        minBookingHours: equipment.minBookingHours,
        subtotalCents: 3000,
        depositCents: 600,
        totalCents: 3600
      }
    });

    const response = await request(app).post(`/api/bookings/${booking.id}/start`).send({
      ownerId: owner.id,
      startChecklist: {
        photos: ["https://example.com/start.jpg"],
        meterReading: 100,
        fuelLevel: "Half",
        notes: "Start handover complete"
      }
    });

    expect(response.status).toBe(400);
  });

  it("complete requires IN_PROGRESS status", async () => {
    const { owner, equipment } = await createOwnerAndEquipment();
    const renter = await createRenter("+911000000011");

    const booking = await prisma.booking.create({
      data: {
        equipmentId: equipment.id,
        renterId: renter.id,
        ownerId: owner.id,
        status: BookingStatus.CONFIRMED,
        startAt: new Date("2026-03-14T10:00:00.000Z"),
        endAt: new Date("2026-03-14T13:00:00.000Z"),
        priceUnit: PriceUnit.HOURLY,
        baseRateCentsPerHour: equipment.baseRateCentsPerHour,
        minBookingHours: equipment.minBookingHours,
        subtotalCents: 3000,
        depositCents: 600,
        totalCents: 3600,
        depositStatus: DepositStatus.HELD
      }
    });

    const response = await request(app).post(`/api/bookings/${booking.id}/complete`).send({
      ownerId: owner.id,
      endChecklist: {
        photos: ["https://example.com/end.jpg"],
        meterReading: 120,
        notes: "Return checked"
      }
    });

    expect(response.status).toBe(400);
  });

  it("completeBooking sets depositStatus RELEASED", async () => {
    const { owner, equipment } = await createOwnerAndEquipment();
    const renter = await createRenter("+911000000012");

    const booking = await prisma.booking.create({
      data: {
        equipmentId: equipment.id,
        renterId: renter.id,
        ownerId: owner.id,
        status: BookingStatus.IN_PROGRESS,
        startAt: new Date("2026-03-15T10:00:00.000Z"),
        endAt: new Date("2026-03-15T13:00:00.000Z"),
        priceUnit: PriceUnit.HOURLY,
        baseRateCentsPerHour: equipment.baseRateCentsPerHour,
        minBookingHours: equipment.minBookingHours,
        subtotalCents: 3000,
        depositCents: 600,
        totalCents: 3600,
        depositStatus: DepositStatus.HELD
      }
    });

    const response = await request(app).post(`/api/bookings/${booking.id}/complete`).send({
      ownerId: owner.id,
      endChecklist: {
        notes: "Completed"
      }
    });

    expect(response.status).toBe(200);
    expect(response.body.status).toBe(BookingStatus.COMPLETED);
    expect(response.body.depositStatus).toBe(DepositStatus.RELEASED);

    const updated = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(updated.depositStatus).toBe(DepositStatus.RELEASED);
  });

  it("request-extension fails on conflicts", async () => {
    const { owner, equipment } = await createOwnerAndEquipment();
    const renter = await createRenter("+911000000013");

    const booking = await prisma.booking.create({
      data: {
        equipmentId: equipment.id,
        renterId: renter.id,
        ownerId: owner.id,
        status: BookingStatus.CONFIRMED,
        startAt: new Date("2026-03-16T10:00:00.000Z"),
        endAt: new Date("2026-03-16T12:00:00.000Z"),
        priceUnit: PriceUnit.HOURLY,
        baseRateCentsPerHour: equipment.baseRateCentsPerHour,
        minBookingHours: equipment.minBookingHours,
        subtotalCents: 2000,
        depositCents: 400,
        totalCents: 2400,
        depositStatus: DepositStatus.HELD
      }
    });

    await prisma.booking.create({
      data: {
        equipmentId: equipment.id,
        renterId: renter.id,
        ownerId: owner.id,
        status: BookingStatus.REQUESTED,
        startAt: new Date("2026-03-16T13:00:00.000Z"),
        endAt: new Date("2026-03-16T15:00:00.000Z"),
        priceUnit: PriceUnit.HOURLY,
        baseRateCentsPerHour: equipment.baseRateCentsPerHour,
        minBookingHours: equipment.minBookingHours,
        subtotalCents: 2000,
        depositCents: 400,
        totalCents: 2400
      }
    });

    const response = await request(app).post(`/api/bookings/${booking.id}/request-extension`).send({
      renterId: renter.id,
      newEndAt: "2026-03-16T14:00:00.000Z",
      note: "Need more time"
    });

    expect(response.status).toBe(409);
  });

  it("approve-extension updates endAt and totalCents increases", async () => {
    const { owner, equipment } = await createOwnerAndEquipment();
    const renter = await createRenter("+911000000014");

    const booking = await prisma.booking.create({
      data: {
        equipmentId: equipment.id,
        renterId: renter.id,
        ownerId: owner.id,
        status: BookingStatus.CONFIRMED,
        startAt: new Date("2026-03-17T10:00:00.000Z"),
        endAt: new Date("2026-03-17T12:00:00.000Z"),
        priceUnit: PriceUnit.HOURLY,
        baseRateCentsPerHour: equipment.baseRateCentsPerHour,
        minBookingHours: equipment.minBookingHours,
        deliveryFeeCents: 0,
        operatorFeeCents: 0,
        subtotalCents: 2000,
        depositCents: 400,
        totalCents: 2400,
        depositStatus: DepositStatus.HELD,
        extensionStatus: ExtensionStatus.NONE,
        lastPricedAt: new Date("2026-03-17T09:00:00.000Z")
      }
    });

    const requestResponse = await request(app).post(`/api/bookings/${booking.id}/request-extension`).send({
      renterId: renter.id,
      newEndAt: "2026-03-17T14:00:00.000Z"
    });

    expect(requestResponse.status).toBe(200);
    expect(requestResponse.body.extensionStatus).toBe(ExtensionStatus.REQUESTED);

    const decideResponse = await request(app).post(`/api/bookings/${booking.id}/decide-extension`).send({
      ownerId: owner.id,
      decision: "APPROVE",
      note: "Approved"
    });

    expect(decideResponse.status).toBe(200);
    expect(decideResponse.body.extensionStatus).toBe(ExtensionStatus.APPROVED);

    const updated = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(updated.endAt.toISOString()).toBe("2026-03-17T14:00:00.000Z");
    expect(updated.totalCents).toBeGreaterThan(2400);
    expect(updated.depositCents).toBe(800);
    expect(updated.totalCents).toBe(4800);
    expect(updated.lastPricedAt).not.toBeNull();
  });

  it("reject-extension leaves endAt unchanged", async () => {
    const { owner, equipment } = await createOwnerAndEquipment();
    const renter = await createRenter("+911000000015");

    const booking = await prisma.booking.create({
      data: {
        equipmentId: equipment.id,
        renterId: renter.id,
        ownerId: owner.id,
        status: BookingStatus.CONFIRMED,
        startAt: new Date("2026-03-18T10:00:00.000Z"),
        endAt: new Date("2026-03-18T12:00:00.000Z"),
        priceUnit: PriceUnit.HOURLY,
        baseRateCentsPerHour: equipment.baseRateCentsPerHour,
        minBookingHours: equipment.minBookingHours,
        subtotalCents: 2000,
        depositCents: 400,
        totalCents: 2400,
        depositStatus: DepositStatus.HELD
      }
    });

    await request(app).post(`/api/bookings/${booking.id}/request-extension`).send({
      renterId: renter.id,
      newEndAt: "2026-03-18T14:00:00.000Z"
    });

    const decideResponse = await request(app).post(`/api/bookings/${booking.id}/decide-extension`).send({
      ownerId: owner.id,
      decision: "REJECT",
      note: "Not available"
    });

    expect(decideResponse.status).toBe(200);
    expect(decideResponse.body.extensionStatus).toBe(ExtensionStatus.REJECTED);

    const updated = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(updated.endAt.toISOString()).toBe("2026-03-18T12:00:00.000Z");
    expect(updated.extensionStatus).toBe(ExtensionStatus.REJECTED);
  });

  it("availability endpoint returns blocks and active bookings in range", async () => {
    const { owner, equipment } = await createOwnerAndEquipment();
    const renter = await createRenter("+911000000016");

    await prisma.availabilityBlock.create({
      data: {
        equipmentId: equipment.id,
        startAt: new Date("2026-03-19T09:00:00.000Z"),
        endAt: new Date("2026-03-19T11:00:00.000Z"),
        reason: AvailabilityBlockReason.OWNER_BLOCK,
        note: "Family event"
      }
    });

    await prisma.booking.createMany({
      data: [
        {
          equipmentId: equipment.id,
          renterId: renter.id,
          ownerId: owner.id,
          status: BookingStatus.REQUESTED,
          startAt: new Date("2026-03-19T12:00:00.000Z"),
          endAt: new Date("2026-03-19T14:00:00.000Z"),
          priceUnit: PriceUnit.HOURLY,
          baseRateCentsPerHour: equipment.baseRateCentsPerHour,
          minBookingHours: equipment.minBookingHours,
          subtotalCents: 2000,
          depositCents: 400,
          totalCents: 2400
        },
        {
          equipmentId: equipment.id,
          renterId: renter.id,
          ownerId: owner.id,
          status: BookingStatus.CANCELLED,
          startAt: new Date("2026-03-19T15:00:00.000Z"),
          endAt: new Date("2026-03-19T16:00:00.000Z"),
          priceUnit: PriceUnit.HOURLY,
          baseRateCentsPerHour: equipment.baseRateCentsPerHour,
          minBookingHours: equipment.minBookingHours,
          subtotalCents: 1000,
          depositCents: 200,
          totalCents: 1200
        }
      ]
    });

    const response = await request(app).get(`/api/equipment/${equipment.id}/availability`).query({
      from: "2026-03-19T08:00:00.000Z",
      to: "2026-03-19T18:00:00.000Z"
    });

    expect(response.status).toBe(200);
    expect(response.body.blocks).toHaveLength(1);
    expect(response.body.blocks[0].reason).toBe(AvailabilityBlockReason.OWNER_BLOCK);
    expect(response.body.bookings).toHaveLength(1);
    expect(response.body.bookings[0].status).toBe(BookingStatus.REQUESTED);
  });
});
