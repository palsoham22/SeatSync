import { ConflictException } from '@nestjs/common';
import {
  PrismaService,
  ShowSeatStatus,
  SeatHoldStatus,
  SeatType,
  UserRole,
} from '@seatsync/database';
import { IdempotencyService } from '../idempotency/idempotency.service';
import { InventoryService } from '../../../inventory-service/src/inventory/inventory.service';

describe('Real MySQL Idempotency & gRPC Engine Integration Tests', () => {
  let prisma: PrismaService;
  let idempotencyService: IdempotencyService;
  let inventoryService: InventoryService;

  const TEST_USER_ID = 'test-idem-user-1';
  const TEST_USER_2_ID = 'test-idem-user-2';
  const TEST_MOVIE_ID = 'test-idem-movie-1';
  const TEST_THEATRE_ID = 'test-idem-theatre-1';
  const TEST_SCREEN_ID = 'test-idem-screen-1';
  const TEST_SHOW_ID = 'test-idem-show-1';
  const TEST_SEAT_1_ID = 'test-idem-seat-1';
  const TEST_SEAT_2_ID = 'test-idem-seat-2';

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    idempotencyService = new IdempotencyService(prisma);
    inventoryService = new InventoryService(prisma);

    // Clean up any stale data from previous test runs
    await cleanTestData();

    // Seed dedicated test user and auditorium
    await prisma.user.createMany({
      data: [
        {
          id: TEST_USER_ID,
          name: 'Idempotency Test User',
          email: 'idem-test-1@seatsync.com',
          passwordHash: 'dummy',
          role: UserRole.USER,
        },
        {
          id: TEST_USER_2_ID,
          name: 'Idempotency Test User 2',
          email: 'idem-test-2@seatsync.com',
          passwordHash: 'dummy',
          role: UserRole.USER,
        },
      ],
    });

    await prisma.movie.create({
      data: {
        id: TEST_MOVIE_ID,
        title: 'Idempotency Movie',
        description: 'Test movie for Phase 5',
        language: 'English',
        genre: 'Sci-Fi',
        duration: 120,
        releaseDate: new Date(),
      },
    });

    await prisma.theatre.create({
      data: {
        id: TEST_THEATRE_ID,
        name: 'Idempotency Theatre',
        address: '123 Test St',
        city: 'Bengaluru',
      },
    });

    await prisma.screen.create({
      data: {
        id: TEST_SCREEN_ID,
        name: 'Screen Idem',
        theatreId: TEST_THEATRE_ID,
        totalSeats: 2,
      },
    });

    await prisma.seat.createMany({
      data: [
        {
          id: TEST_SEAT_1_ID,
          screenId: TEST_SCREEN_ID,
          row: 'X',
          seatNumber: '1',
          seatType: SeatType.REGULAR,
        },
        {
          id: TEST_SEAT_2_ID,
          screenId: TEST_SCREEN_ID,
          row: 'X',
          seatNumber: '2',
          seatType: SeatType.PREMIUM,
        },
      ],
    });

    await prisma.show.create({
      data: {
        id: TEST_SHOW_ID,
        movieId: TEST_MOVIE_ID,
        screenId: TEST_SCREEN_ID,
        startTime: new Date(Date.now() + 86400000),
        endTime: new Date(Date.now() + 90000000),
        basePrice: 200.0,
      },
    });

    await prisma.showSeat.createMany({
      data: [
        {
          showId: TEST_SHOW_ID,
          seatId: TEST_SEAT_1_ID,
          status: ShowSeatStatus.AVAILABLE,
          version: 0,
        },
        {
          showId: TEST_SHOW_ID,
          seatId: TEST_SEAT_2_ID,
          status: ShowSeatStatus.AVAILABLE,
          version: 0,
        },
      ],
    });
  });

  afterAll(async () => {
    await cleanTestData();
    await prisma.$disconnect();
  });

  async function cleanTestData() {
    await prisma.idempotencyKey.deleteMany({
      where: { userId: { in: [TEST_USER_ID, TEST_USER_2_ID] } },
    });
    await prisma.payment.deleteMany({
      where: { booking: { userId: { in: [TEST_USER_ID, TEST_USER_2_ID] } } },
    });
    await prisma.bookingItem.deleteMany({
      where: { booking: { userId: { in: [TEST_USER_ID, TEST_USER_2_ID] } } },
    });
    await prisma.booking.deleteMany({
      where: { userId: { in: [TEST_USER_ID, TEST_USER_2_ID] } },
    });
    await prisma.showSeat.deleteMany({
      where: { showId: TEST_SHOW_ID },
    });
    await prisma.seatHold.deleteMany({
      where: { showId: TEST_SHOW_ID },
    });
    await prisma.show.deleteMany({
      where: { id: TEST_SHOW_ID },
    });
    await prisma.seat.deleteMany({
      where: { screenId: TEST_SCREEN_ID },
    });
    await prisma.screen.deleteMany({
      where: { id: TEST_SCREEN_ID },
    });
    await prisma.theatre.deleteMany({
      where: { id: TEST_THEATRE_ID },
    });
    await prisma.movie.deleteMany({
      where: { id: TEST_MOVIE_ID },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [TEST_USER_ID, TEST_USER_2_ID] } },
    });
  }

  describe('Durable MySQL Idempotency', () => {
    it('TEST 1: Same key and same payload returns cached result without re-executing action', async () => {
      let executionCount = 0;
      const key = 'idem-key-test-1';
      const payload = { amount: 500, bookingId: 'b-1' };

      const action = async () => {
        executionCount++;
        return { paymentId: 'p-123', status: 'SUCCESS' };
      };

      // First call: executes action
      const res1 = await idempotencyService.runIdempotent(
        key,
        TEST_USER_ID,
        'PAYMENT',
        payload,
        action,
      );
      expect(res1.isCached).toBe(false);
      expect(res1.data.status).toBe('SUCCESS');
      expect(executionCount).toBe(1);

      // Second call with same key and same payload: returns cached result
      const res2 = await idempotencyService.runIdempotent(
        key,
        TEST_USER_ID,
        'PAYMENT',
        payload,
        action,
      );
      expect(res2.isCached).toBe(true);
      expect(res2.data.status).toBe('SUCCESS');
      expect(executionCount).toBe(1); // Action was NOT re-executed!
    });

    it('TEST 2: Same key with different payload throws 409 Conflict', async () => {
      const key = 'idem-key-test-2';
      const payload1 = { amount: 500, bookingId: 'b-2' };
      const payload2 = { amount: 999, bookingId: 'b-2' }; // Mismatched amount

      await idempotencyService.runIdempotent(
        key,
        TEST_USER_ID,
        'PAYMENT',
        payload1,
        async () => ({ paymentId: 'p-456' }),
      );

      await expect(
        idempotencyService.runIdempotent(
          key,
          TEST_USER_ID,
          'PAYMENT',
          payload2,
          async () => ({ paymentId: 'p-789' }),
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('TEST 3: Concurrent duplicate requests with the same key produce exactly one execution', async () => {
      let execCount = 0;
      const key = 'idem-key-concurrent';
      const payload = { bookingId: 'b-concurrent' };

      const run = () =>
        idempotencyService.runIdempotent(
          key,
          TEST_USER_ID,
          'BOOKING',
          payload,
          async () => {
            execCount++;
            await new Promise((r) => setTimeout(r, 40));
            return { bookingId: 'b-concurrent', confirmed: true };
          },
        );

      const results = await Promise.allSettled([run(), run()]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');

      // Exactly one request claims PROCESSING status and succeeds; concurrent duplicate is safely rejected with 409
      expect(fulfilled.length).toBe(1);
      expect(rejected.length).toBe(1);
      expect(execCount).toBe(1);
    });

    it('TEST 4: Retry after simulated failure transitions from FAILED to allow successful completion', async () => {
      const key = 'idem-key-fail-retry';
      const payload = { bookingId: 'b-retry' };

      // Attempt 1: Action fails
      await expect(
        idempotencyService.runIdempotent(
          key,
          TEST_USER_ID,
          'PAYMENT',
          payload,
          async () => {
            throw new Error('Simulated upstream network blip');
          },
        ),
      ).rejects.toThrow('Simulated upstream network blip');

      // Verify key in MySQL is marked FAILED
      const keyRecord = await prisma.idempotencyKey.findUnique({
        where: { userId_key: { userId: TEST_USER_ID, key } },
      });
      expect(keyRecord?.status).toBe('FAILED');

      // Attempt 2: Retry succeeds
      const retryRes = await idempotencyService.runIdempotent(
        key,
        TEST_USER_ID,
        'PAYMENT',
        payload,
        async () => {
          return { success: true, retryWorked: true };
        },
      );

      expect(retryRes.isCached).toBe(false);
      expect(retryRes.data.success).toBe(true);

      const finalKey = await prisma.idempotencyKey.findUnique({
        where: { userId_key: { userId: TEST_USER_ID, key } },
      });
      expect(finalKey?.status).toBe('COMPLETED');
    });
  });

  describe('gRPC Inventory Service Operations', () => {
    let testHoldId: string;

    beforeEach(async () => {
      // Create a fresh hold for gRPC testing
      const hold = await inventoryService.createHold(
        TEST_SHOW_ID,
        { seatIds: [TEST_SEAT_1_ID, TEST_SEAT_2_ID] },
        TEST_USER_ID,
      );
      testHoldId = hold.holdId;
    });

    afterEach(async () => {
      await prisma.showSeat.updateMany({
        where: { showId: TEST_SHOW_ID },
        data: {
          status: ShowSeatStatus.AVAILABLE,
          holdId: null,
          heldByUserId: null,
          holdExpiresAt: null,
        },
      });
      await prisma.seatHold.deleteMany({
        where: { showId: TEST_SHOW_ID },
      });
    });

    it('ValidateHold gRPC: successfully validates hold ownership, active status, and seat pricing', async () => {
      const res = await inventoryService.validateHoldGrpc(testHoldId, TEST_USER_ID);

      expect(res.is_valid).toBe(true);
      expect(res.hold_id).toBe(testHoldId);
      expect(res.user_id).toBe(TEST_USER_ID);
      expect(res.seat_ids.length).toBe(2);
      expect(res.seats.length).toBe(2);
      // Regular (200) + Premium (200 + 50 = 250) = 450
      expect(res.total_amount).toBe(450);
    });

    it('ValidateHold gRPC: returns is_valid false for non-owner', async () => {
      const res = await inventoryService.validateHoldGrpc(testHoldId, 'intruder-user');

      expect(res.is_valid).toBe(false);
      expect(res.error_message).toContain('not the owner');
    });

    it('ConfirmHold gRPC: confirms inventory and idempotent retry returns CONFIRMED', async () => {
      const confirm1 = await inventoryService.confirmHoldGrpc(
        testHoldId,
        TEST_USER_ID,
        'booking-idem-1',
      );

      expect(confirm1.success).toBe(true);
      expect(confirm1.status).toBe('CONFIRMED');
      expect(confirm1.confirmed_seat_count).toBe(2);

      // Verify seats in MySQL are CONFIRMED
      const seats = await prisma.showSeat.findMany({
        where: { holdId: testHoldId },
      });
      expect(seats.every((s) => s.status === ShowSeatStatus.CONFIRMED)).toBe(true);

      // Idempotent retry: confirm again
      const confirm2 = await inventoryService.confirmHoldGrpc(
        testHoldId,
        TEST_USER_ID,
        'booking-idem-1',
      );
      expect(confirm2.success).toBe(true);
      expect(confirm2.status).toBe('CONFIRMED');
    });

    it('ReleaseHold gRPC: releases active hold, and prevents releasing confirmed inventory', async () => {
      // 1. Release active hold succeeds
      const releaseRes = await inventoryService.releaseHoldGrpc(
        testHoldId,
        TEST_USER_ID,
        'USER_CANCELLED',
      );
      expect(releaseRes.success).toBe(true);
      expect(releaseRes.status).toBe('RELEASED');
      expect(releaseRes.released_seat_count).toBe(2);

      // Verify seats in MySQL returned to AVAILABLE
      const seats = await prisma.showSeat.findMany({
        where: { showId: TEST_SHOW_ID },
      });
      expect(seats.every((s) => s.status === ShowSeatStatus.AVAILABLE)).toBe(true);

      // 2. Test prevention of releasing confirmed inventory
      const hold2 = await inventoryService.createHold(
        TEST_SHOW_ID,
        { seatIds: [TEST_SEAT_1_ID] },
        TEST_USER_ID,
      );
      await inventoryService.confirmHoldGrpc(hold2.holdId, TEST_USER_ID, 'b-test-confirm');

      const rejectRelease = await inventoryService.releaseHoldGrpc(
        hold2.holdId,
        TEST_USER_ID,
        'TRY_RELEASE_CONFIRMED',
      );
      expect(rejectRelease.success).toBe(false);
      expect(rejectRelease.error_message).toContain('Cannot release confirmed inventory');
    });

    it('GetHoldStatus gRPC: retrieves hold details', async () => {
      const statusRes = await inventoryService.getHoldStatusGrpc(testHoldId);

      expect(statusRes.hold_id).toBe(testHoldId);
      expect(statusRes.status).toBe(SeatHoldStatus.ACTIVE);
      expect(statusRes.seat_ids.length).toBe(2);
    });
  });
});
