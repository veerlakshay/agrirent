CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE "UserRole" AS ENUM ('FARMER', 'OWNER', 'ADMIN');
CREATE TYPE "OwnerType" AS ENUM ('INDIVIDUAL', 'BUSINESS');
CREATE TYPE "EquipmentCategory" AS ENUM ('TRACTOR', 'ROTAVATOR', 'HARVESTER', 'THRESHER', 'SPRAYER', 'TROLLEY', 'OTHER');
CREATE TYPE "EquipmentCondition" AS ENUM ('NEW', 'GOOD', 'FAIR', 'OLD');
CREATE TYPE "DeliveryMode" AS ENUM ('PICKUP_ONLY', 'OWNER_DELIVERS');
CREATE TYPE "FuelPolicy" AS ENUM ('RENTER_PAYS', 'OWNER_PAYS', 'INCLUDED');
CREATE TYPE "AvailabilityBlockReason" AS ENUM ('MAINTENANCE', 'OWNER_BLOCK', 'OTHER');

CREATE TABLE "User" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "role" "UserRole" NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "hashedPassword" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OwnerProfile" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "ownerType" "OwnerType" NOT NULL,
    "businessName" TEXT,
    "serviceRadiusKm" INTEGER NOT NULL DEFAULT 10,
    "baseLocationText" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OwnerProfile_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Equipment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ownerId" UUID NOT NULL,
    "category" "EquipmentCategory" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "brand" TEXT,
    "model" TEXT,
    "year" INTEGER,
    "condition" "EquipmentCondition" NOT NULL,
    "locationText" TEXT NOT NULL,
    "deliveryMode" "DeliveryMode" NOT NULL,
    "deliveryFee" DECIMAL(10,2),
    "requiresOperator" BOOLEAN NOT NULL DEFAULT false,
    "fuelPolicy" "FuelPolicy" NOT NULL,
    "minBookingHours" INTEGER NOT NULL DEFAULT 2,
    "baseRateCentsPerHour" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Equipment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EquipmentPhoto" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "equipmentId" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "EquipmentPhoto_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AvailabilityBlock" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "equipmentId" UUID NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "reason" "AvailabilityBlockReason" NOT NULL,
    "note" TEXT,

    CONSTRAINT "AvailabilityBlock_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "OwnerProfile_userId_key" ON "OwnerProfile"("userId");
CREATE INDEX "Equipment_ownerId_idx" ON "Equipment"("ownerId");
CREATE INDEX "Equipment_category_idx" ON "Equipment"("category");
CREATE INDEX "Equipment_locationText_idx" ON "Equipment"("locationText");
CREATE INDEX "EquipmentPhoto_equipmentId_sortOrder_idx" ON "EquipmentPhoto"("equipmentId", "sortOrder");
CREATE INDEX "AvailabilityBlock_equipmentId_startAt_idx" ON "AvailabilityBlock"("equipmentId", "startAt");

ALTER TABLE "OwnerProfile"
ADD CONSTRAINT "OwnerProfile_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Equipment"
ADD CONSTRAINT "Equipment_ownerId_fkey"
FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EquipmentPhoto"
ADD CONSTRAINT "EquipmentPhoto_equipmentId_fkey"
FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AvailabilityBlock"
ADD CONSTRAINT "AvailabilityBlock_equipmentId_fkey"
FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
