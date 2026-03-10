import {
  DeliveryMode,
  EquipmentCategory,
  EquipmentCondition,
  FuelPolicy,
  OwnerType,
  UserRole
} from "@prisma/client";
import request from "supertest";

import { app } from "../src/app";
import { prisma } from "../src/lib/prisma";

describe("GET /api/equipment", () => {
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

  it("returns [] when none", async () => {
    const response = await request(app).get("/api/equipment");

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it("returns created equipment when present", async () => {
    const owner = await prisma.user.create({
      data: {
        role: UserRole.OWNER,
        fullName: "Owner One",
        phone: "+911234567890"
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
        title: "John Deere 5050D",
        description: "Well maintained tractor",
        condition: EquipmentCondition.GOOD,
        locationText: "Village X, District Y",
        deliveryMode: DeliveryMode.OWNER_DELIVERS,
        fuelPolicy: FuelPolicy.RENTER_PAYS,
        baseRateCentsPerHour: 1200,
        photos: {
          create: [
            {
              url: "https://example.com/photo-1.jpg",
              sortOrder: 0
            },
            {
              url: "https://example.com/photo-2.jpg",
              sortOrder: 1
            }
          ]
        }
      }
    });

    const response = await request(app).get("/api/equipment");

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0]).toMatchObject({
      id: equipment.id,
      category: EquipmentCategory.TRACTOR,
      title: "John Deere 5050D",
      locationText: "Village X, District Y",
      baseRateCentsPerHour: 1200,
      owner: {
        id: owner.id,
        fullName: "Owner One"
      }
    });
    expect(response.body[0].photos).toHaveLength(1);
    expect(response.body[0].photos[0].url).toBe("https://example.com/photo-1.jpg");
  });

  it("supports category filter", async () => {
    const owner = await prisma.user.create({
      data: {
        role: UserRole.OWNER,
        fullName: "Owner Two",
        phone: "+911234567891"
      }
    });

    await prisma.ownerProfile.create({
      data: {
        userId: owner.id,
        ownerType: OwnerType.BUSINESS,
        businessName: "Green Harvest Services",
        baseLocationText: "Village A, District B"
      }
    });

    await prisma.equipment.createMany({
      data: [
        {
          ownerId: owner.id,
          category: EquipmentCategory.HARVESTER,
          title: "Harvester A",
          description: "Harvester in good condition",
          condition: EquipmentCondition.GOOD,
          locationText: "Village A",
          deliveryMode: DeliveryMode.PICKUP_ONLY,
          fuelPolicy: FuelPolicy.OWNER_PAYS,
          baseRateCentsPerHour: 3000
        },
        {
          ownerId: owner.id,
          category: EquipmentCategory.SPRAYER,
          title: "Sprayer B",
          description: "Sprayer unit",
          condition: EquipmentCondition.FAIR,
          locationText: "Village A",
          deliveryMode: DeliveryMode.PICKUP_ONLY,
          fuelPolicy: FuelPolicy.OWNER_PAYS,
          baseRateCentsPerHour: 900
        }
      ]
    });

    const response = await request(app).get("/api/equipment").query({
      category: EquipmentCategory.HARVESTER
    });

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0].category).toBe(EquipmentCategory.HARVESTER);
    expect(response.body[0].title).toBe("Harvester A");
  });
});
