# AgriRent

AgriRent is a farm equipment rental system MVP skeleton built as a TypeScript monorepo.

## Stack

- Backend: Node.js, TypeScript, Express, Prisma, Zod, JWT, pino
- Frontend: React, Vite, TypeScript, Tailwind CSS
- Database: PostgreSQL
- Testing: Jest, Supertest
- Dev environment: Docker Compose

## Monorepo Structure

- `apps/backend`: API server
- `apps/frontend`: React client
- `packages/shared`: shared types, constants, and Zod schemas

## Prerequisites

- Node.js 20+
- npm 10+
- Docker + Docker Compose

## Local Setup (Without Docker)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy backend env file and update secrets:
   ```bash
   cp apps/backend/.env.example apps/backend/.env
   ```
   Default Docker DB URL in the template uses host port `5433`.
3. Generate Prisma client:
   ```bash
   npm run prisma:generate
   ```
4. Run migrations:
   ```bash
   npm run prisma:migrate -- --name init_local
   ```
5. Seed sample owners/equipment (for frontend listings):
   ```bash
   npm run prisma:seed
   ```
   This seeds Ontario-focused inventory with CAD pricing and at least 6 active listings per category.
6. Run backend:
   ```bash
   npm run dev:backend
   ```
7. Run frontend:
   ```bash
   npm run dev:frontend
   ```

## Run Dev Environment with Docker Compose

1. Start all services:
   ```bash
   docker compose up --build
   ```
2. Open:
   - Frontend: `http://localhost:5173`
   - Backend health: `http://localhost:4000/health`

## Database + Prisma + Tests (Recommended Order)

1. Start only Postgres:
   ```bash
   docker compose up -d postgres
   ```
2. Generate Prisma client:
   ```bash
   npm run prisma:generate
   ```
3. Run migrations (example name):
   ```bash
   npm run prisma:migrate -- --name phase4_extensions_deposits
   ```
4. Run backend tests:
   ```bash
   npm run test -w @agrirent/backend
   ```
5. Seed sample data:
   ```bash
   npm run prisma:seed
   ```

## Prisma Migration Setup

Prisma schema now includes MVP Phase 1 core entities:

- `User`
- `OwnerProfile`
- `Equipment`
- `EquipmentPhoto`
- `AvailabilityBlock`

Generate client:

```bash
npm run prisma:generate
```

Run migration:

```bash
npm run prisma:migrate
```

## Testing

Run backend tests:

```bash
npm run test -w @agrirent/backend
```

## API Endpoint (MVP Phase 1)

- `GET /api/equipment?category=&location=`: returns active equipment with owner basic info and first photo.
  - `category` (optional): one of `TRACTOR | ROTAVATOR | HARVESTER | THRESHER | SPRAYER | TROLLEY | OTHER`
  - `location` (optional): case-insensitive `contains` match on `locationText`

## API Endpoints (MVP Phase 2: Bookings)

- `POST /api/bookings`
  - Creates a booking request after locking the equipment row (`FOR UPDATE`) and running overlap checks against active bookings and availability blocks.
  - Request body:
    ```json
    {
      "equipmentId": "uuid",
      "renterId": "uuid",
      "startAt": "2026-03-01T10:00:00.000Z",
      "endAt": "2026-03-01T12:00:00.000Z",
      "deliveryRequested": true,
      "requiresOperator": false
    }
    ```
- `GET /api/bookings?ownerId=&renterId=&status=`
  - Returns bookings ordered by `createdAt desc`.
  - At least one of `ownerId` or `renterId` is required.
- `POST /api/bookings/:id/cancel`
  - Cancels booking if status is `REQUESTED` or `CONFIRMED`.
  - Optional body:
    ```json
    {
      "cancellationReason": "Changed plans"
    }
    ```

## API Endpoints (MVP Phase 3: Owner Approval + Operations)

- `POST /api/bookings/:id/confirm`
  - Confirms booking if owner matches and booking status is `REQUESTED`.
  - Body:
    ```json
    {
      "ownerId": "uuid"
    }
    ```
- `POST /api/bookings/:id/reject`
  - Rejects booking if owner matches and booking status is `REQUESTED`.
  - Body:
    ```json
    {
      "ownerId": "uuid",
      "reason": "Unavailable this day"
    }
    ```
- `POST /api/bookings/:id/start`
  - Starts booking if owner matches and booking status is `CONFIRMED`.
  - Body:
    ```json
    {
      "ownerId": "uuid",
      "startChecklist": {
        "photos": ["https://example.com/start-1.jpg"],
        "meterReading": 1200,
        "fuelLevel": "Half",
        "notes": "Handover complete"
      }
    }
    ```
- `POST /api/bookings/:id/complete`
  - Completes booking if owner matches and booking status is `IN_PROGRESS`.
  - Body:
    ```json
    {
      "ownerId": "uuid",
      "endChecklist": {
        "photos": ["https://example.com/end-1.jpg"],
        "meterReading": 1260,
        "notes": "Returned in good condition"
      }
    }
    ```
- `GET /api/equipment/:id/availability?from=&to=`
  - Returns overlapping availability blocks and active bookings (`REQUESTED`, `CONFIRMED`, `IN_PROGRESS`) for the interval.
  - `from` and `to` are required ISO datetimes, `from < to`, max range `60` days.

## API Endpoints (MVP Phase 4: Extensions + Deposits)

- Deposit rule:
  - `depositCents = floor(subtotalCents * 0.2)` capped at `5000` cents (`$50`).
  - Deposit status transitions:
    - becomes `HELD` on booking confirm (if deposit > 0)
    - becomes `RELEASED` on booking completion

- `POST /api/bookings/:id/request-extension`
  - Renter requests extension.
  - Body:
    ```json
    {
      "renterId": "uuid",
      "newEndAt": "2026-03-17T14:00:00.000Z",
      "note": "Need two more hours"
    }
    ```

- `POST /api/bookings/:id/decide-extension`
  - Owner approves/rejects extension.
  - Body:
    ```json
    {
      "ownerId": "uuid",
      "decision": "APPROVE",
      "note": "Approved"
    }
    ```
  - On approval, `endAt` and pricing fields are repriced; booking status remains unchanged.

## API Endpoints (Public + Admin UI Flow)

- `GET /api/public/equipment?category=&location=`
  - Returns active equipment from DB that is currently available for public booking list.
  - Equipment with ongoing/future `CONFIRMED` or `IN_PROGRESS` bookings is excluded.

- `POST /api/public/bookings`
  - Creates booking request from renter form details (name, phone, pickup/dropoff, pickup time, duration).
  - Body:
    ```json
    {
      "equipmentId": "uuid",
      "fullName": "Farmer Name",
      "phone": "9000000009",
      "pickupLocation": "Village A",
      "dropoffLocation": "Village A",
      "pickupAt": "2026-03-18T09:00:00.000Z",
      "durationHours": 4,
      "deliveryRequested": true,
      "requiresOperator": false
    }
    ```

- `GET /api/admin/bookings?status=REQUESTED`
  - Lists bookings for admin view (supports optional status filter).

- `POST /api/admin/bookings/:id/confirm`
  - Admin confirms a booking request.
  - Once confirmed, the equipment is removed from public available list.

## Linting

Run lint across workspaces:

```bash
npm run lint
```
