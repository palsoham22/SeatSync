# SeatSync — High-Concurrency Movie Ticket Booking Platform

SeatSync is a production-inspired movie ticket booking platform designed to handle high concurrency, eliminate race conditions, and provide a seamless ticket reservation experience.

---

## 1. Project Introduction

When blockbuster movies open for bookings, thousands of users compete for the same seats in the exact same second. SeatSync is engineered to address these real-world concurrency challenges—preventing double bookings, managing temporary seat holds with automatic expiration, ensuring idempotent transactions, and maintaining clean architectural boundaries across microservices.

---

## 2. Technology Stack

- **Runtime**: Node.js 24 LTS
- **Language**: TypeScript
- **Package Manager**: pnpm workspaces (Monorepo)
- **Backend Framework**: NestJS 11
- **Frontend Framework**: Next.js 15 (React 19, App Router)
- **Styling**: Tailwind CSS
- **Database (Phase 2)**: MySQL 8.4 Community Server (Port 3307) with Prisma ORM 6.19
- **Inter-service RPC (Phase 8)**: gRPC with Protocol Buffers
- **Version Control**: Git & GitHub

---

## 3. Architecture Overview

SeatSync is organized as a modular monorepo with distinct separation of concerns:

- **API Gateway (`apps/api-gateway`)**:- The single public entry point exposing REST APIs. Handles routing, client authentication, rate limiting, and request orchestration.
- **Booking Service (`apps/booking-service`)**: Owns the booking lifecycle, order state machine, payment status reconciliation, and ticket generation.
- **Inventory Service (`apps/inventory-service`)**: Owns movie auditoriums, seat layouts, real-time seat availability, temporary hold reservations, and concurrency control.
- **Web Client (`apps/web`)**: Next.js user-facing application for discovering movies, selecting showtimes, choosing seats on an interactive seat map, and booking tickets.
- **Shared Packages (`packages/*`)**:
  - `packages/shared`: Shared TypeScript types, DTOs, and utility constants.
  - `packages/proto`: Future Protocol Buffer definitions for gRPC communication.
  - `packages/database`: Reusable `@seatsync/database` package containing Prisma ORM schema, migrations, seed script, client singleton, and NestJS `PrismaService`.

```
                  +-----------------------+
                  | Next.js Client (3000) |
                  +-----------+-----------+
                              |
                              v [HTTP / REST]
                  +-----------------------+
                  |  API Gateway (3001)   |
                  +-----+-----------+-----+
                        |           |
     [Inter-Service RPC]|           |[Inter-Service RPC]
                        v           v
          +-------------------+   +--------------------+
          |  Booking Service  |   | Inventory Service  |
          |      (3002)       |   |      (3003)        |
          +-------------------+   +--------------------+
```

---

## 4. Repository Structure

```
SeatSync/
├── apps/
│   ├── web/                    # Next.js frontend (Port 3000)
│   ├── api-gateway/            # NestJS REST API Gateway (Port 3001)
│   ├── booking-service/        # NestJS Booking Service (Port 3002)
│   └── inventory-service/      # NestJS Inventory Service (Port 3003)
├── packages/
│   ├── database/               # Prisma schema, migrations, seed, and @seatsync/database package
│   ├── proto/                  # Future gRPC contracts
│   └── shared/                 # Shared TypeScript types
├── docker/                     # Docker configurations (Future phase)
├── pnpm-workspace.yaml         # Monorepo workspace configuration
├── package.json                # Monorepo root scripts & dependencies
├── .env.example                # Environment variables template
├── .gitignore                  # Git ignore rules
├── README.md                   # Project documentation
└── TODO.md                     # Development roadmap & phase tracking
```

---

## 5. Prerequisites

Before running the project, ensure you have the following installed:

- **Node.js**: v24.x LTS (check with `node -v`)
- **pnpm**: v9.x or v10+ (install globally via `npm install -g pnpm` if not present)
- **Git**: (check with `git --version`)

---

## 6. Installation Instructions

1. **Clone the repository:**
   ```bash
   git clone https://github.com/palsoham22/SeatSync.git
   cd SeatSync
   ```

2. **Copy the environment configuration:**
   ```bash
   cp .env.example .env
   ```

3. **Install all workspace dependencies:**
   ```bash
   pnpm install
   ```

---

## 7. Commands to Run Applications

### Development Mode

Each application can be started individually or simultaneously:

| Application | Command | URL / Health Check |
|---|---|---|
| **Web Frontend** | `pnpm dev:web` | [http://localhost:3000](http://localhost:3000) |
| **API Gateway** | `pnpm dev:gateway` | [http://localhost:3001/health](http://localhost:3001/health) |
| **Booking Service** | `pnpm dev:booking` | [http://localhost:3002/health](http://localhost:3002/health) |
| **Inventory Service** | `pnpm dev:inventory` | [http://localhost:3003/health](http://localhost:3003/health) |

### Monorepo Build and Linting

- **Build all applications and packages:**
  ```bash
  pnpm build
  ```
- **Run linting across the monorepo:**
  ```bash
  pnpm lint
  ```

---

## 8. Database & Prisma ORM Setup (MySQL 8.4)

### 8.1 Local MySQL Architecture & Configuration

- **Host**: `localhost`
- **Port**: `3307` (MySQL Community Server 8.4 runs on port 3307, isolated from any legacy MySQL instances on 3306)
- **Database Name**: `seatsync`
- **Application User**: `seatsync_app` (dedicated non-root user)

### 8.2 Dedicated Application User Setup

Connect to your MySQL 8.4 instance as `root` (or administrative user) on port 3307:

```bash
mysql -h localhost -P 3307 -u root -p
```

Execute the following SQL commands to create the database and dedicated application user with appropriate permissions:

```sql
-- 1. Create the SeatSync database with UTF8MB4 charset
CREATE DATABASE IF NOT EXISTS `seatsync`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

-- 2. Create the dedicated application user
CREATE USER IF NOT EXISTS 'seatsync_app'@'localhost'
  IDENTIFIED BY 'YOUR_STRONG_LOCAL_PASSWORD';

-- 3. Grant necessary privileges to the application database
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, REFERENCES, INDEX, ALTER, CREATE TEMPORARY TABLES, LOCK TABLES, EXECUTE
  ON `seatsync`.*
  TO 'seatsync_app'@'localhost';

-- 4. Apply changes
FLUSH PRIVILEGES;
```

> [!IMPORTANT]
> - Replace `YOUR_STRONG_LOCAL_PASSWORD` with your private local password.
> - Never use the MySQL `root` account for regular application runtime or Prisma connections.
> - Never commit passwords or connection strings containing credentials to version control.

### 8.3 Local Environment Configuration

Copy `.env.example` to `.env` in the repository root:

```bash
cp .env.example .env
```

Configure `DATABASE_URL` in `.env`:

```env
DATABASE_URL="mysql://seatsync_app:YOUR_STRONG_LOCAL_PASSWORD@localhost:3307/seatsync"
```

The `.env` file is strictly ignored by Git via `.gitignore`.

### 8.4 Prisma Commands & Database Operations

All Prisma operations can be run from the root workspace or directly within `packages/database`:

| Operation | Command | Purpose |
|---|---|---|
| **Validate Schema** | `pnpm --filter @seatsync/database prisma:validate` | Validates `schema.prisma` syntax, relations, and enums. |
| **Generate Client** | `pnpm --filter @seatsync/database prisma:generate` | Generates strongly-typed Prisma Client code into `node_modules`. |
| **Apply Migrations** | `pnpm --filter @seatsync/database prisma:deploy` | Applies committed SQL migrations (`prisma/migrations/`) to MySQL. |
| **Dev Migration** | `pnpm --filter @seatsync/database prisma:migrate` | Interactive migration generation and application for development. |
| **Seed Database** | `pnpm --filter @seatsync/database prisma:seed` | Populates realistic test data (users, movies, screens, shows, show seats). |
| **Prisma Studio** | `pnpm --filter @seatsync/database prisma:studio` | Launches web-based visual database inspector at [http://localhost:5555](http://localhost:5555). |

### 8.5 Seed Data & Local Test Credentials

Running `pnpm --filter @seatsync/database prisma:seed` populates:
- **Users** (passwords securely hashed with `bcryptjs`):
  - **Admin**: `admin@seatsync.local` / `Admin@SeatSync2026!` (Role: `ADMIN`)
  - **Customer**: `user@seatsync.local` / `User@SeatSync2026!` (Role: `USER`)
- **Movies**: 3 movies (*Interstellar: Beyond Time*, *Cyber City 2099*, *Shadows of the Past*).
- **Theatres & Screens**: 2 theatres (Bengaluru & Mumbai), 4 screens with 50 seats each (tiered as Recliner, Premium, Regular).
- **Shows & Inventory**: 5 scheduled shows across screens, with 250 `ShowSeat` inventory records initialized.

---

## 9. Authentication, Catalog & Seat Availability APIs (Phase 3)

### 9.1 Interactive API Documentation (Swagger / OpenAPI)

Interactive Swagger UI documentation is available on the API Gateway:
- **URL**: [http://localhost:3001/api/docs](http://localhost:3001/api/docs)
- Complete schemas, DTO validations, bearer token authorization, and interactive request testing.

### 9.2 Authentication Endpoints (`/api/auth`)

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/auth/register` | Register a new user (`name`, `email`, `password`). Hashes with `bcryptjs` and returns JWT. | No |
| `POST` | `/api/auth/login` | Authenticate user credentials and return a signed JWT access token. | No |
| `GET` | `/api/auth/me` | Fetch authenticated user profile via Bearer token (never returns password hash). | Yes (Bearer JWT) |

#### Role Authorization:
- `ADMIN`: Cinema administrators with privileged access.
- `CUSTOMER` / `USER`: Standard ticket-booking customers.

### 9.3 Catalog Endpoints (`/api/movies`, `/api/theatres`, `/api/shows`)

| Method | Endpoint | Query Parameters | Description |
|---|---|---|---|
| `GET` | `/api/movies` | `status`, `genre`, `search`, `page`, `limit` | Paginated movie browsing with optional filtering. |
| `GET` | `/api/movies/:id` | — | Get detailed movie information by ID. |
| `GET` | `/api/movies/:id/shows` | `city`, `date` (YYYY-MM-DD) | Fetch upcoming scheduled shows for a movie. |
| `GET` | `/api/theatres` | `city`, `page`, `limit` | Paginated theatre directory with city filter. |
| `GET` | `/api/theatres/:id` | — | Get theatre details and screen layout. |
| `GET` | `/api/theatres/:id/screens` | — | Get all screens / auditoriums for a theatre. |
| `GET` | `/api/shows` | `movieId`, `theatreId`, `screenId`, `date`, `page`, `limit` | Browse scheduled shows with cross-filters. |
| `GET` | `/api/shows/:id` | — | Get detailed show information by ID. |

### 9.4 Real-Time Seat Availability (`/api/shows/:showId/seats`)

Exposes real-time auditorium seat maps with inventory status, dynamic availability calculation, and seat pricing:

- **Endpoint**: `GET /api/shows/:showId/seats`
- **Ownership**: Managed by `InventoryService` domain logic, exposed through API Gateway.
- **Seat Grouping**: Returns flat list of seats and grouped by auditorium rows (e.g., `rows.A`, `rows.B`).
- **Dynamic Hold Resolution**: If a seat status is `HELD` in the database but `holdExpiresAt <= now`, the API calculates `effectiveStatus: AVAILABLE` and `isAvailable: true` without mutating database state during read-only queries.
- **Tiered Pricing Calculation**:
  - `REGULAR`: `basePrice`
  - `PREMIUM`: `basePrice + $50`
  - `RECLINER`: `basePrice + $100`

### 9.5 Frontend Web Application (`apps/web`)

- **Typed API Client**: Reusable TypeScript client in `apps/web/src/lib/api-client.ts` for all auth, catalog, and seat map queries.
- **Sign In Page**: `http://localhost:3000/login` — authenticate seeded or newly created users.
- **Registration Page**: `http://localhost:3000/register` — create new customer accounts.
- **Landing Page**: `http://localhost:3000` — updated status header linking to login, registration, and Swagger docs.

---

## 10. High-Concurrency Seat Locking & Booking Engine (Phase 4)

### 10.1 Concurrency Locking Strategies

SeatSync supports dual seat locking strategies, selectable via the `SEAT_LOCKING_STRATEGY` environment variable or per-request override (`strategy: 'PESSIMISTIC' | 'OPTIMISTIC'`):

| Feature | Pessimistic Locking (`PESSIMISTIC`) | Optimistic Locking (`OPTIMISTIC`) |
|---|---|---|
| **Underlying Mechanism** | MySQL exclusive row locking via `SELECT ... FOR UPDATE` | Atomic conditional row version checking (`version = expected AND status = AVAILABLE`) |
| **Deadlock Avoidance** | Deterministic lexicographical sorting of requested seat IDs (`ORDER BY id ASC`) before locking | Non-blocking version checks; conflicts caught via 0 rows affected |
| **Contention Profile** | Ideal for **high contention** (blockbuster ticket drops where hundreds compete for identical seats simultaneously) | Ideal for **low-to-moderate contention** (general browsing where collisions are infrequent) |
| **Database Overhead** | Holds row locks for the transaction duration | Zero row locks held; requires atomic `UPDATE` with version check |
| **Failure Behavior** | Competing transaction waits briefly, then detects `HELD` state and aborts with 409 Conflict | Competing transaction detects modified row version and aborts with 409 Conflict |
| **Atomicity** | All-or-nothing: if any seat is unavailable, transaction rolls back immediately; zero partial holds | All-or-nothing: if any seat's version changed, transaction rolls back immediately; zero partial holds |

### 10.2 Seat Reservation & Holds Endpoints

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/shows/:showId/holds` | Atomically reserve 5-minute temporary hold on requested seats. Supports `strategy: 'PESSIMISTIC' \| 'OPTIMISTIC'`. Returns hold ID, expiration, and price breakdown. | Yes (Bearer JWT) |
| `DELETE` | `/api/holds/:holdId` | Release an active hold and immediately return seats to `AVAILABLE`. Enforces ownership (403 Forbidden for non-owners). | Yes (Bearer JWT) |

### 10.3 Booking Lifecycle Endpoints

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/bookings` | Create a movie ticket booking from an active, unexpired seat hold. Snapshots seat prices, sets booking to `PENDING`, marks hold `BOOKED`. Seats remain `HELD` until payment in Phase 7. | Yes (Bearer JWT) |
| `GET` | `/api/bookings/me` | Fetch booking history for the authenticated user, ordered by creation date descending. | Yes (Bearer JWT) |
| `GET` | `/api/bookings/:id` | Fetch full booking details by ID. Enforces ownership check (403 Forbidden unless owner or ADMIN). | Yes (Bearer JWT) |
| `POST` | `/api/bookings/:id/cancel` | Cancel an existing `PENDING` booking and safely release all corresponding held seats back to `AVAILABLE`. | Yes (Bearer JWT) |

### 10.4 Hold Expiration Background Worker

- **Service**: Hosted within `apps/inventory-service` (`HoldExpirationWorker`).
- **Mechanism**: Concurrency-safe recurring background sweep.
- **Safety**: Only reclaims seats that are currently `HELD` and whose `holdExpiresAt <= NOW()`. Never alters `CONFIRMED` seats or newer holds. Idempotent and crash-resilient.

### 10.5 Simulated Payments, CQRS, Idempotency & gRPC Microservices (Phase 5)

- **Simulated Payment Gateway**:
  - Deterministic simulator supporting `UPI`, `CARD`, and `WALLET` payment methods.
  - Simulates `SUCCESS`, `FAILED`, `PENDING`, and `TIMEOUT` scenarios in development and testing environments.
  - Generates unique simulated transaction IDs (`sim_tx_*`).
  - Calculates payment amounts strictly from persisted booking records (never trusts client-supplied amounts).
  - Enforces one successful payment per booking.
- **CQRS Architecture**:
  - Distinct separation of command and query responsibilities in `apps/booking-service` via `@nestjs/cqrs`.
  - Commands: `CreateBookingCommand`, `CancelBookingCommand`, `InitiatePaymentCommand`, `ProcessPaymentCommand`, `ConfirmBookingCommand`.
  - Queries: `GetBookingByIdQuery`, `GetUserBookingsQuery`, `GetPaymentByIdQuery`, `GetBookingPaymentsQuery`.
  - Query handlers are strictly read-only and never mutate database state.
- **Durable MySQL Idempotency**:
  - Client sends `Idempotency-Key` header with write requests.
  - Persisted in MySQL `idempotency_keys` table with `@@unique([userId, key])`.
  - Computes SHA-256 fingerprint of operation and payload.
  - Returns cached responses on duplicate requests and rejects payload tampering with `409 Conflict`.
- **gRPC Inter-Service Communication**:
  - Protocol Buffer definition (`inventory.v1.proto`) in `@seatsync/proto`.
  - Inventory Service exposes gRPC server on port `50053` with methods: `ValidateHold`, `ConfirmHold`, `ReleaseHold`, `GetHoldStatus`.
  - Booking Service consumes Inventory Service over gRPC with deadlines, timeouts, and idempotent retries.
- **Saga Orchestration & Reconciliation**:
  - Payment success triggers inventory confirmation over gRPC. If both succeed, booking and payment become `CONFIRMED` / `SUCCESS`.
  - Payment failure triggers compensation (hold released via gRPC) and transitions booking to `PAYMENT_FAILED`.
  - Network timeouts preserve recoverable `PENDING` states without assuming failure.
  - Background `ReconciliationService` automatically resolves pending transactions.

---

## 11. Current Implementation Status

**Phase 1: Project Foundation** is complete:
- Initialized pnpm monorepo workspace.
- Configured Next.js 15 App Router web app with Tailwind CSS.
- Configured 3 independent NestJS microservices (API Gateway, Booking Service, Inventory Service) with configured ports and `/health` endpoints.
- Configured shared package stubs (`@seatsync/shared`, `@seatsync/proto`, `@seatsync/database`).
- Verified builds, linting, and health endpoints across all services.

**Phase 2: MySQL Database + Prisma ORM Setup** is complete:
- Designed normalized relational schema with 11 models (`User`, `Movie`, `Theatre`, `Screen`, `Seat`, `Show`, `ShowSeat`, `Booking`, `BookingItem`, `Payment`, `IdempotencyKey`).
- Established strict domain ownership boundaries (Inventory vs. Booking vs. Catalog data).
- Configured Prisma 6.19 ORM targeting MySQL 8.4 on port 3307 with `seatsync_app` dedicated user.
- Exported Prisma Client types, client singleton, and NestJS `PrismaService` from `@seatsync/database`.
- Created baseline SQL migration (`20261118120000_init`).
- Created repeatable, idempotent database seed script (`prisma/seed.ts`) with bcrypt-hashed passwords.
- Verified schema validation, Prisma Client generation, TypeScript compilation, monorepo build, and linting across all packages.

**Phase 3: Authentication, Catalog APIs & Seat Availability** is complete:
- Implemented JWT authentication in API Gateway with bcrypt password hashing and safe response DTOs.
- Implemented `JwtAuthGuard`, `RolesGuard` (`@Roles('ADMIN')`, `@Roles('CUSTOMER')`), and `@CurrentUser()` decorator.
- Implemented Catalog APIs for Movies, Theatres, Screens, and Shows with pagination and query filters.
- Implemented Seat Availability API with dynamic expired hold calculation and tiered pricing layout.
- Integrated Swagger / OpenAPI documentation on `/api/docs`.
- Built typed API client and login/register pages in Next.js web application.
- Verified unit test suites (32 tests across API Gateway and Inventory Service), linting (0 errors), monorepo build, and live API endpoints against MySQL 8.4 on port 3307.

**Phase 4: High-Concurrency Seat Locking & Booking Engine** is complete:
- Designed additive database migration (`20261118180000_add_seat_holds`) adding `seat_holds` table and nullable hold ownership fields to `show_seats` without modifying seed records.
- Implemented Pessimistic Locking using MySQL transactions, parameterized `SELECT ... FOR UPDATE`, and deterministic sorted row order to eliminate circular deadlocks.
- Implemented Optimistic Locking using atomic conditional version verification (`ShowSeat.version`).
- Implemented 5-minute temporary seat hold reservation and release engine with ownership authorization.
- Implemented Booking lifecycle engine with price snapshotting, `PENDING` order state machine, and cancellation with safe seat release.
- Implemented background `HoldExpirationWorker` in Inventory Service to periodically reclaim expired held seats safely.
- Added typed client methods in Next.js frontend (`apps/web/src/lib/api-client.ts`) for holds and bookings.
- Documented all new endpoints in Swagger / OpenAPI at `/api/docs`.
- Executed 65 automated tests across 9 test suites (unit tests + real MySQL concurrency stress tests verifying zero double booking, atomicity, and deadlock prevention under simultaneous load).

**Phase 5: Payment Processing, Idempotency, CQRS & gRPC Microservices** is complete:
- Additive database migration (`20261118220000_add_payments_and_idempotency`) expanding `BookingStatus`, `PaymentMethod`, `Payment`, and `IdempotencyKey`.
- Implemented deterministic payment simulator supporting `UPI`, `CARD`, and `WALLET` with `SUCCESS`, `FAILED`, `PENDING`, and `TIMEOUT` scenarios.
- Implemented CQRS pattern in Booking Service with dedicated command handlers and query handlers using `@nestjs/cqrs`.
- Implemented durable MySQL idempotency service with SHA-256 request hashing, concurrency locks, and payload mismatch detection.
- Configured versioned Protocol Buffer contracts in `@seatsync/proto` and built gRPC server in Inventory Service (port 50053) and gRPC client in Booking Service with deadlines and timeouts.
- Implemented Saga-style orchestration for payments with inventory confirmation, failure compensation, timeout resilience, and background reconciliation.
- Extended API Gateway with `/api/bookings/:bookingId/payments`, `/api/payments/:paymentId`, `/api/bookings/:bookingId/payments`, and `Idempotency-Key` headers in Swagger.
- Extended frontend typed API client in `apps/web/src/lib/api-client.ts` with payment methods.
- Executed 103 automated tests across 14 test suites with 0 lint errors and 0 build errors across the entire monorepo.
