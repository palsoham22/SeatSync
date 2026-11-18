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

## Phase 5: Payment Processing, Idempotency, CQRS & gRPC Microservices
- [x] Additive database migration (`20261118220000_add_payments_and_idempotency`) for `Payment`, `PaymentMethod`, `BookingStatus`, and `IdempotencyKey`
- [x] Deterministic payment simulator supporting UPI, CARD, and WALLET with SUCCESS, FAILED, PENDING, and TIMEOUT scenarios
- [x] CQRS architecture in Booking Service using `@nestjs/cqrs` with dedicated Command and Query Handlers
- [x] Durable MySQL idempotency system with SHA-256 request payload hashing and concurrent duplicate protection
- [x] gRPC inter-service communication between Booking Service and Inventory Service with Protocol Buffers (`@seatsync/proto`)
- [x] Saga payment orchestration with inventory confirmation, failure compensation, and background reconciliation
- [x] Extended API Gateway with `/api/bookings/:bookingId/payments`, `/api/payments/:paymentId`, `/api/bookings/:bookingId/payments`, and Swagger OpenAPI
- [x] Frontend typed API client methods in `apps/web/src/lib/api-client.ts`
- [x] Comprehensive test suites (103 passing tests across 14 test suites in monorepo, 0 lint warnings, 0 build errors)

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
