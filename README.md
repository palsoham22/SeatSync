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
- **Database (Phase 2)**: MySQL 8.4 with Prisma ORM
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
  - `packages/database`: Future centralized database schemas, migrations, and Prisma client.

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
│   ├── database/               # Future Prisma database package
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

## 8. Current Implementation Status

**Phase 1: Project Foundation** is complete:
- Initialized pnpm monorepo workspace.
- Configured Next.js 15 App Router web app with Tailwind CSS.
- Configured 3 independent NestJS microservices (API Gateway, Booking Service, Inventory Service) with configured ports and `/health` endpoints.
- Configured shared package stubs (`@seatsync/shared`, `@seatsync/proto`, `@seatsync/database`).
- Verified builds, linting, and health endpoints across all services.
