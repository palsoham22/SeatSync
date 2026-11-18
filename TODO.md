# SeatSync — Development Roadmap & Phase Tracking

This document outlines the phased roadmap for building **SeatSync**, a high-concurrency movie ticket booking platform.

---

## Phase 1: Project Foundation (Current)
- [x] Establish monorepo structure with `pnpm workspaces`
- [x] Configure Node.js 24 LTS and TypeScript baseline
- [x] Setup Next.js frontend with App Router and Tailwind CSS (`apps/web`)
- [x] Setup NestJS API Gateway (`apps/api-gateway`) with `GET /health` on port 3001
- [x] Setup NestJS Booking Service (`apps/booking-service`) with `GET /health` on port 3002
- [x] Setup NestJS Inventory Service (`apps/inventory-service`) with `GET /health` on port 3003
- [x] Configure shared workspace packages (`database`, `proto`, `shared`)
- [x] Root build, lint, and development orchestration scripts
- [x] Documentation (`README.md`, `TODO.md`, `.env.example`, `.gitignore`)
- [x] Initial Git commit and GitHub synchronization

---

## Phase 2: Database Schema & Prisma Setup (Completed)
- [x] Setup MySQL 8.4 Community Server (port 3307) connection configuration in `packages/database`
- [x] Define relational models with Prisma:
  - Users, Roles (ADMIN, USER), and bcrypt password hashing
  - Movies, Theatres, Screens, Shows, and Seat layouts
  - Bookings, BookingItems with price snapshot, Payments, and IdempotencyKeys
  - ShowSeat inventory with versioning and hold expiration timestamps
- [x] Define strict table ownership boundaries (Inventory vs. Booking vs. Catalog)
- [x] Generate initial migration SQL (`20261118120000_init`) and Prisma Client integration
- [x] Implement NestJS `PrismaService` and singleton database client
- [x] Implement repeatable seed script (`prisma/seed.ts`) with realistic development data

---

## Phase 3: Authentication & Movie/Show APIs
- [ ] Implement JWT-based authentication in API Gateway
- [ ] User registration, login, and role-based access control (Admin vs. Customer)
- [ ] Movie catalog management and theater show scheduling endpoints
- [ ] Public browse APIs for upcoming movies, auditoriums, and showtimes

---

## Phase 4: Seat Inventory & Concurrency Control
- [ ] Model seat inventory per show (available, held, booked, locked)
- [ ] Implement atomic seat selection mechanisms
- [ ] Prevent race conditions during simultaneous booking attempts
- [ ] Apply database-level row locking / pessimistic and optimistic concurrency patterns

---

## Phase 5: Temporary Seat Holds & Expiration
- [ ] Implement 10-minute temporary seat hold reservation window
- [ ] Automated hold expiration worker / TTL mechanism
- [ ] Release held seats back to the public pool upon timeout or cancellation
- [ ] Real-time seat state broadcast triggers

---

## Phase 6: Booking Lifecycle & Idempotency
- [ ] End-to-end booking state machine (Pending -> Confirmed -> Expired / Cancelled)
- [ ] Implement Idempotency-Key support on booking creation to prevent duplicate charges
- [ ] Transactional integrity across booking and seat status transitions
- [ ] Audit logs and booking receipt generation

---

## Phase 7: Simulated Payments & Dynamic Pricing
- [ ] Integrate mock payment gateway with deterministic success/failure simulation
- [ ] Webhook / callback handling for asynchronous payment status
- [ ] Tiered seat pricing (Standard, VIP, Recliner)
- [ ] Demand-based dynamic pricing rules

---

## Phase 8: CQRS & gRPC Communication
- [ ] Define Protocol Buffers in `packages/proto` for inter-service communication
- [ ] Migrate Gateway-to-Service and Booking-to-Inventory RPCs to high-performance gRPC
- [ ] Separate read models (fast catalog & seat map queries) from write models (seat locks & reservations)
- [ ] Event-driven internal updates

---

## Phase 9: Frontend Implementation
- [ ] Customer movie browsing and show selection UI in `apps/web`
- [ ] Interactive seat selection map with real-time seat availability
- [ ] 10-minute countdown timer for held seats
- [ ] Checkout, simulated payment modal, and ticket confirmation view
- [ ] User booking history and profile dashboard

---

## Phase 10: Concurrency Testing & Deployment
- [ ] High-load stress testing (k6 / Artillery) simulating thousands of concurrent seat reservations
- [ ] Verify zero double-booking under extreme contention
- [ ] Docker containerization and Docker Compose orchestration
- [ ] Production build optimization and deployment runbooks
