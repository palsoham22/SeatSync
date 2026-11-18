# @seatsync/database

Centralized database package for **SeatSync**, providing Prisma ORM schema, migrations, seed data, and a strongly-typed Prisma Client for MySQL 8.4 Community Server.

---

## 1. Package Architecture & Ownership Boundaries

The SeatSync platform uses a single shared MySQL 8.4 database with strict domain ownership boundaries:

| Domain | Owning Service / Scope | Models | Responsibilities |
|---|---|---|---|
| **Catalog** | Shared Catalog (API Gateway / Admin) | `Movie`, `Theatre`, `Screen`, `Seat`, `Show` | Core movie metadata, screen topologies, seat layouts, showtimes, and base ticket prices. |
| **Inventory** | Inventory Service (`apps/inventory-service`) | `ShowSeat` | Real-time seat inventory, atomic seat hold state machine (`AVAILABLE`, `HELD`, `CONFIRMED`), hold expiration timers, and optimistic concurrency versioning. |
| **Booking & Payments** | Booking Service (`apps/booking-service`) | `Booking`, `BookingItem`, `Payment`, `IdempotencyKey` | End-to-end booking lifecycle, order items with immutable price snapshots, payment reconciliation, and distributed request idempotency. |
| **Identity** | Auth & Identity | `User` | User accounts, roles (`USER`, `ADMIN`), and hashed authentication credentials. |

---

## 2. Relational Schema & Models

The normalized relational schema contains 11 models designed for high-concurrency ticket reservations:

1. **`User`**: Application users with unique emails, password hashes, and role-based access (`USER`, `ADMIN`).
2. **`Movie`**: Catalog movies with runtime, release dates, descriptions, posters, and status (`UPCOMING`, `NOW_SHOWING`, `ENDED`).
3. **`Theatre`**: Physical cinema locations with cities and addresses.
4. **`Screen`**: Individual auditoriums within a theatre (unique `theatreId` + `name`) with seat capacities.
5. **`Seat`**: Physical seats mapped to screens with row letters, seat numbers, and seat classes (`REGULAR`, `PREMIUM`, `RECLINER`). Composite unique constraint on `(screenId, row, seatNumber)`.
6. **`Show`**: Specific movie screenings scheduled on screens with start/end times and base pricing (`Decimal(10, 2)`).
7. **`ShowSeat`**: Show-specific seat inventory records. Features:
   - Strict unique constraint on `(showId, seatId)` to eliminate duplicate inventory.
   - Status tracking (`AVAILABLE`, `HELD`, `CONFIRMED`).
   - Integer `version` column (default `0`) for optimistic locking.
   - `holdExpiresAt` timestamp for temporary reservation window TTL.
8. **`Booking`**: Reservation orders associated with users and shows, monetary total (`Decimal(10, 2)`), and status (`PENDING`, `CONFIRMED`, `CANCELLED`, `EXPIRED`).
9. **`BookingItem`**: Line items per reserved seat storing an immutable `priceSnapshot` (`Decimal(10, 2)`). Unique on `(bookingId, showSeatId)`.
10. **`Payment`**: Payment transactions linked to bookings, provider metadata, unique `providerTransactionId`, and statuses (`PENDING`, `SUCCESS`, `FAILED`, `REFUNDED`).
11. **`IdempotencyKey`**: Distributed transaction deduplication records with unique constraint on `(userId, key)` and request payload hashes.

---

## 3. Package Exports

`@seatsync/database` exports:

- **`PrismaClient` & Generated Types**: Complete Prisma types, models, enums (`UserRole`, `MovieStatus`, `SeatType`, `ShowStatus`, `ShowSeatStatus`, `BookingStatus`, `PaymentStatus`, `IdempotencyStatus`).
- **`PrismaService`**: A NestJS `@Injectable()` service implementing `OnModuleInit` and `OnModuleDestroy` lifecycle hooks for clean connection management in NestJS microservices.
- **`prisma`**: A singleton instance for scripts, Next.js routes, or background workers that avoids connection leaks during hot reloading.

```typescript
// Importing in NestJS services
import { PrismaService, ShowSeatStatus, BookingStatus } from '@seatsync/database';

// Importing in Next.js / standalone scripts
import { prisma, MovieStatus } from '@seatsync/database';
```

---

## 4. Useful Package Scripts

Execute from the workspace root using pnpm filters or directly inside `packages/database`:

| Command | Description |
|---|---|
| `pnpm --filter @seatsync/database build` | Generates the Prisma Client and compiles TypeScript declarations to `dist/`. |
| `pnpm --filter @seatsync/database lint` | Type-checks database package TypeScript sources. |
| `pnpm --filter @seatsync/database prisma:validate` | Validates `prisma/schema.prisma` syntax and relations. |
| `pnpm --filter @seatsync/database prisma:generate` | Re-generates Prisma Client types into `node_modules`. |
| `pnpm --filter @seatsync/database prisma:migrate` | Runs Prisma development migrations against local MySQL. |
| `pnpm --filter @seatsync/database prisma:deploy` | Applies pending migrations (CI / production). |
| `pnpm --filter @seatsync/database prisma:seed` | Executes repeatable seed script with realistic test data. |
| `pnpm --filter @seatsync/database prisma:studio` | Launches visual Prisma Studio GUI on `http://localhost:5555`. |

---

## 5. Seed Data & Local Development Credentials

The seed script (`prisma/seed.ts`) populates realistic test data:
- **2 Users** with hashed passwords via `bcryptjs`:
  - **Admin**: `admin@seatsync.local` / `Admin@SeatSync2026!`
  - **Customer**: `user@seatsync.local` / `User@SeatSync2026!`
- **3 Movies**: *Interstellar: Beyond Time*, *Cyber City 2099*, *Shadows of the Past*.
- **2 Theatres**: PVR Grand Luxe Cinema (Bengaluru) and INOX Mega Cineplex (Mumbai).
- **4 Screens**: 2 screens per theatre with 50 seats each (5 rows A–E, 10 seats/row, tiered as Recliner, Premium, Regular).
- **5 Shows**: Scheduled across screens and movies for upcoming showtimes.
- **250 ShowSeat records**: Initialized inventory records for every seat in every seeded show.

> [!NOTE]
> Seed credentials are strictly for local development and testing. Passwords are generated using `bcryptjs` salted hashes.
