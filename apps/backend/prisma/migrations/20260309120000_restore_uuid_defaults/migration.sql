ALTER TABLE "User" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "OwnerProfile" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "Equipment" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "EquipmentPhoto" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "AvailabilityBlock" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "Booking" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "BookingEvent" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
