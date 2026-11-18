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

- **API Gateway (`apps/api-gateway`)**: The single public entry point exposing REST APIs. Handles routing, client authentication, rate limiting, and request orchestration.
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

## 9. Current Implementation Status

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
