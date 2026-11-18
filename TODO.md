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

## Phase 3: Authentication, Catalog APIs & Seat Availability (Completed)
- [x] Implement JWT-based authentication in API Gateway
- [x] User registration with bcrypt password hashing and duplicate email rejection (409 Conflict)
- [x] User login and signed JWT access token issuance
- [x] Safe user response DTO (never exposing `passwordHash`)
- [x] Role-based access control (`JwtAuthGuard`, `RolesGuard`, `@Roles('ADMIN', 'CUSTOMER')`, `@CurrentUser()`)
- [x] Catalog browse APIs for Movies (`GET /api/movies`, `GET /api/movies/:id`, `GET /api/movies/:id/shows`)
- [x] Catalog browse APIs for Theatres and Screens (`GET /api/theatres`, `GET /api/theatres/:id`, `GET /api/theatres/:id/screens`)
- [x] Show browsing with cross-filters (`GET /api/shows`, `GET /api/shows/:id`)
- [x] Read-only real-time Seat Availability API (`GET /api/shows/:showId/seats`) with dynamic expired hold calculation
- [x] Swagger OpenAPI interactive documentation on `/api/docs`
- [x] Web client authentication integration (`apps/web/src/lib/api-client.ts`, `/login`, `/register`)
- [x] Comprehensive test suites (32 unit tests across API Gateway and Inventory Service)

---

## Phase 4: High-Concurrency Seat Locking & Booking Engine
- [x] Additive `seat_holds` database model and migration without modifying seed data
- [x] Temporary seat reservation system (`POST /api/shows/:showId/holds`, `DELETE /api/holds/:holdId`) with 5-minute TTL
- [x] Concurrency-safe Pessimistic Locking with deterministic sorted `SELECT ... FOR UPDATE` (deadlock avoidance)
- [x] Concurrency-safe Optimistic Locking using atomic conditional version checks (`SEAT_LOCKING_STRATEGY=OPTIMISTIC`)
- [x] End-to-end Booking engine (`POST /api/bookings`, `GET /api/bookings/me`, `GET /api/bookings/:id`, `POST /api/bookings/:id/cancel`)
- [x] Background `HoldExpirationWorker` for automated sweep of expired seat holds
- [x] Frontend typed API client methods in `apps/web/src/lib/api-client.ts`
- [x] Automated test suites with 65 passing tests (including real MySQL multi-client concurrency tests)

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
