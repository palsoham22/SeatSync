import { ConflictException } from '@nestjs/common';
import { InventoryService } from './inventory.service';
import {
  PrismaService,
  ShowSeatStatus,
  SeatType,
  Prisma,
} from '@seatsync/database';

describe('Real MySQL Concurrency & Locking Engine Integration Tests', () => {
  let prisma: PrismaService;
  let service: InventoryService;

  const TEST_PREFIX = 'test-conc-';
  const MOVIE_ID = `${TEST_PREFIX}movie-1`;
  const THEATRE_ID = `${TEST_PREFIX}theatre-1`;
  const SCREEN_ID = `${TEST_PREFIX}screen-1`;
  const SEAT_1 = `${TEST_PREFIX}seat-1`;
  const SEAT_2 = `${TEST_PREFIX}seat-2`;
  const SEAT_3 = `${TEST_PREFIX}seat-3`;
  const SEAT_4 = `${TEST_PREFIX}seat-4`;
  const SHOW_PESSIMISTIC = `${TEST_PREFIX}show-pessimistic`;
  const SHOW_OPTIMISTIC = `${TEST_PREFIX}show-optimistic`;
  const USER_1 = `${TEST_PREFIX}user-1`;
  const USER_2 = `${TEST_PREFIX}user-2`;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    service = new InventoryService(prisma);

    // Clean up any stale test records from previous failed runs
    await cleanupTestData();

    // 0. Create isolated test users
    await prisma.user.createMany({
      data: [
        {
          id: USER_1,
          name: 'Concurrent Test User 1',
          email: 'test-conc-user1@seatsync.test',
          passwordHash: 'dummyhash123',
        },
        {
          id: USER_2,
          name: 'Concurrent Test User 2',
          email: 'test-conc-user2@seatsync.test',
          passwordHash: 'dummyhash123',
        },
      ],
    });

    // 1. Create isolated movie
    await prisma.movie.create({
      data: {
        id: MOVIE_ID,
        title: 'Concurrency Stress Test Movie',
        description: 'Automated high concurrency test fixture',
        language: 'English',
        genre: 'Sci-Fi',
        duration: 120,
        releaseDate: new Date(),
      },
    });

    // 2. Create isolated theatre
    await prisma.theatre.create({
      data: {
        id: THEATRE_ID,
        name: 'Concurrency Arena',
        address: '100 Concurrent Way',
        city: 'StressCity',
      },
    });

    // 3. Create isolated screen
    await prisma.screen.create({
      data: {
        id: SCREEN_ID,
        name: 'Screen Stress-1',
        theatreId: THEATRE_ID,
        totalSeats: 4,
      },
    });

    // 4. Create isolated seats
    await prisma.seat.createMany({
      data: [
        { id: SEAT_1, screenId: SCREEN_ID, row: 'Z', seatNumber: '1', seatType: SeatType.REGULAR },
        { id: SEAT_2, screenId: SCREEN_ID, row: 'Z', seatNumber: '2', seatType: SeatType.PREMIUM },
        { id: SEAT_3, screenId: SCREEN_ID, row: 'Z', seatNumber: '3', seatType: SeatType.RECLINER },
        { id: SEAT_4, screenId: SCREEN_ID, row: 'Z', seatNumber: '4', seatType: SeatType.REGULAR },
      ],
    });

    // 5. Create isolated shows
    const startTime = new Date(Date.now() + 86400000);
    const endTime = new Date(Date.now() + 86400000 + 7200000);

    await prisma.show.create({
      data: {
        id: SHOW_PESSIMISTIC,
        movieId: MOVIE_ID,
        screenId: SCREEN_ID,
        startTime,
        endTime,
        basePrice: new Prisma.Decimal(200.0),
      },
    });

    await prisma.show.create({
      data: {
        id: SHOW_OPTIMISTIC,
        movieId: MOVIE_ID,
        screenId: SCREEN_ID,
        startTime,
        endTime,
        basePrice: new Prisma.Decimal(200.0),
      },
    });

    // 6. Create show_seats inventory for both shows
    await prisma.showSeat.createMany({
      data: [
        { showId: SHOW_PESSIMISTIC, seatId: SEAT_1, status: ShowSeatStatus.AVAILABLE, version: 0 },
        { showId: SHOW_PESSIMISTIC, seatId: SEAT_2, status: ShowSeatStatus.AVAILABLE, version: 0 },
        { showId: SHOW_PESSIMISTIC, seatId: SEAT_3, status: ShowSeatStatus.AVAILABLE, version: 0 },
        { showId: SHOW_PESSIMISTIC, seatId: SEAT_4, status: ShowSeatStatus.AVAILABLE, version: 0 },

        { showId: SHOW_OPTIMISTIC, seatId: SEAT_1, status: ShowSeatStatus.AVAILABLE, version: 0 },
        { showId: SHOW_OPTIMISTIC, seatId: SEAT_2, status: ShowSeatStatus.AVAILABLE, version: 0 },
        { showId: SHOW_OPTIMISTIC, seatId: SEAT_3, status: ShowSeatStatus.AVAILABLE, version: 0 },
        { showId: SHOW_OPTIMISTIC, seatId: SEAT_4, status: ShowSeatStatus.AVAILABLE, version: 0 },
      ],
    });
  }, 20000);

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  }, 20000);

  async function cleanupTestData() {
    try {
      await prisma.showSeat.deleteMany({
        where: { showId: { in: [SHOW_PESSIMISTIC, SHOW_OPTIMISTIC] } },
      });
      await prisma.seatHold.deleteMany({
        where: { showId: { in: [SHOW_PESSIMISTIC, SHOW_OPTIMISTIC] } },
      });
      await prisma.show.deleteMany({
        where: { id: { in: [SHOW_PESSIMISTIC, SHOW_OPTIMISTIC] } },
      });
      await prisma.seat.deleteMany({
        where: { screenId: SCREEN_ID },
      });
      await prisma.screen.deleteMany({
        where: { id: SCREEN_ID },
      });
      await prisma.theatre.deleteMany({
        where: { id: THEATRE_ID },
      });
      await prisma.movie.deleteMany({
        where: { id: MOVIE_ID },
      });
      await prisma.user.deleteMany({
        where: { id: { in: [USER_1, USER_2] } },
      });
    } catch {
      // Ignore if records don't exist yet
    }
  }

  // -------------------------------------------------------------
  // TEST 1: Single-Seat Race Condition (PESSIMISTIC)
  // -------------------------------------------------------------
  it('TEST 1 [PESSIMISTIC]: Exactly one reservation succeeds and the other receives ConflictException (zero double-booking)', async () => {
    // Both users fire concurrent reservation requests for SEAT_1 at the exact same millisecond
    const [result1, result2] = await Promise.allSettled([
      service.createHold(
        SHOW_PESSIMISTIC,
        { seatIds: [SEAT_1], strategy: 'PESSIMISTIC' },
        USER_1,
      ),
      service.createHold(
        SHOW_PESSIMISTIC,
        { seatIds: [SEAT_1], strategy: 'PESSIMISTIC' },
        USER_2,
      ),
    ]);

    const successes = [result1, result2].filter((r) => r.status === 'fulfilled');
    const failures = [result1, result2].filter((r) => r.status === 'rejected');

    // 1. Exactly ONE must succeed
    expect(successes.length).toBe(1);
    // 2. Exactly ONE must fail
    expect(failures.length).toBe(1);

    // 3. Failed request must throw ConflictException
    const failedReason = (failures[0] as PromiseRejectedResult).reason;
    expect(failedReason).toBeInstanceOf(ConflictException);

    // 4. Verify directly in MySQL that seat is held by the winner only
    const winner = (successes[0] as PromiseFulfilledResult<any>).value;
    const dbSeat = await prisma.showSeat.findUnique({
      where: {
        showId_seatId: { showId: SHOW_PESSIMISTIC, seatId: SEAT_1 },
      },
    });

    expect(dbSeat).not.toBeNull();
    expect(dbSeat!.status).toBe(ShowSeatStatus.HELD);
    expect(dbSeat!.heldByUserId).toBe(winner.userId);
    expect(dbSeat!.holdId).toBe(winner.holdId);
    expect(dbSeat!.version).toBe(1);
  });

  // -------------------------------------------------------------
  // TEST 2: Multi-Seat Atomic Reservation (PESSIMISTIC)
  // -------------------------------------------------------------
  it('TEST 2 [PESSIMISTIC]: Multi-seat reservation is strictly atomic — competing user does not leave partial holds', async () => {
    // User 1 competes for [SEAT_2, SEAT_3]
    // User 2 competes for [SEAT_3, SEAT_4] (overlapping on SEAT_3)
    const [result1, result2] = await Promise.allSettled([
      service.createHold(
        SHOW_PESSIMISTIC,
        { seatIds: [SEAT_2, SEAT_3], strategy: 'PESSIMISTIC' },
        USER_1,
      ),
      service.createHold(
        SHOW_PESSIMISTIC,
        { seatIds: [SEAT_3, SEAT_4], strategy: 'PESSIMISTIC' },
        USER_2,
      ),
    ]);

    const successes = [result1, result2].filter((r) => r.status === 'fulfilled');
    const failures = [result1, result2].filter((r) => r.status === 'rejected');

    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);

    const winner = (successes[0] as PromiseFulfilledResult<any>).value;
    const isUser1Winner = winner.userId === USER_1;

    // Verify atomic state in MySQL:
    if (isUser1Winner) {
      // User 1 got SEAT_2 & SEAT_3
      const s2 = await prisma.showSeat.findUnique({ where: { showId_seatId: { showId: SHOW_PESSIMISTIC, seatId: SEAT_2 } } });
      const s3 = await prisma.showSeat.findUnique({ where: { showId_seatId: { showId: SHOW_PESSIMISTIC, seatId: SEAT_3 } } });
      const s4 = await prisma.showSeat.findUnique({ where: { showId_seatId: { showId: SHOW_PESSIMISTIC, seatId: SEAT_4 } } });

      expect(s2!.status).toBe(ShowSeatStatus.HELD);
      expect(s3!.status).toBe(ShowSeatStatus.HELD);
      // SEAT_4 MUST REMAIN AVAILABLE! No partial hold by User 2!
      expect(s4!.status).toBe(ShowSeatStatus.AVAILABLE);
      expect(s4!.heldByUserId).toBeNull();
    } else {
      // User 2 got SEAT_3 & SEAT_4
      const s2 = await prisma.showSeat.findUnique({ where: { showId_seatId: { showId: SHOW_PESSIMISTIC, seatId: SEAT_2 } } });
      const s3 = await prisma.showSeat.findUnique({ where: { showId_seatId: { showId: SHOW_PESSIMISTIC, seatId: SEAT_3 } } });
      const s4 = await prisma.showSeat.findUnique({ where: { showId_seatId: { showId: SHOW_PESSIMISTIC, seatId: SEAT_4 } } });

      expect(s3!.status).toBe(ShowSeatStatus.HELD);
      expect(s4!.status).toBe(ShowSeatStatus.HELD);
      // SEAT_2 MUST REMAIN AVAILABLE! No partial hold by User 1!
      expect(s2!.status).toBe(ShowSeatStatus.AVAILABLE);
      expect(s2!.heldByUserId).toBeNull();
    }
  });

  // -------------------------------------------------------------
  // TEST 3: Deadlock Avoidance via Sorted Row Locking
  // -------------------------------------------------------------
  it('TEST 3 [PESSIMISTIC]: Opposite-order seat requests complete without deadlocking due to deterministic sorted row locks', async () => {
    // Reset SEAT_2 and SEAT_3 to AVAILABLE
    await prisma.showSeat.updateMany({
      where: {
        showId: SHOW_PESSIMISTIC,
        seatId: { in: [SEAT_2, SEAT_3] },
      },
      data: {
        status: ShowSeatStatus.AVAILABLE,
        holdExpiresAt: null,
        holdId: null,
        heldByUserId: null,
      },
    });

    // User 1 requests [SEAT_2, SEAT_3]
    // User 2 requests [SEAT_3, SEAT_2] (reverse order!)
    const [result1, result2] = await Promise.allSettled([
      service.createHold(
        SHOW_PESSIMISTIC,
        { seatIds: [SEAT_2, SEAT_3], strategy: 'PESSIMISTIC' },
        USER_1,
      ),
      service.createHold(
        SHOW_PESSIMISTIC,
        { seatIds: [SEAT_3, SEAT_2], strategy: 'PESSIMISTIC' },
        USER_2,
      ),
    ]);

    const successes = [result1, result2].filter((r) => r.status === 'fulfilled');
    const failures = [result1, result2].filter((r) => r.status === 'rejected');

    // Both operations completed promptly without SQL deadlock timeout
    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);
    expect((failures[0] as PromiseRejectedResult).reason).toBeInstanceOf(ConflictException);
  });

  // -------------------------------------------------------------
  // TEST 4: Single-Seat Race Condition (OPTIMISTIC)
  // -------------------------------------------------------------
  it('TEST 4 [OPTIMISTIC]: Under optimistic concurrency, exactly one transaction commits and competing version conflict is caught', async () => {
    const [result1, result2] = await Promise.allSettled([
      service.createHold(
        SHOW_OPTIMISTIC,
        { seatIds: [SEAT_1], strategy: 'OPTIMISTIC' },
        USER_1,
      ),
      service.createHold(
        SHOW_OPTIMISTIC,
        { seatIds: [SEAT_1], strategy: 'OPTIMISTIC' },
        USER_2,
      ),
    ]);

    const successes = [result1, result2].filter((r) => r.status === 'fulfilled');
    const failures = [result1, result2].filter((r) => r.status === 'rejected');

    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);
    expect((failures[0] as PromiseRejectedResult).reason).toBeInstanceOf(ConflictException);

    // Verify row version incremented by 1 in MySQL
    const dbSeat = await prisma.showSeat.findUnique({
      where: {
        showId_seatId: { showId: SHOW_OPTIMISTIC, seatId: SEAT_1 },
      },
    });

    expect(dbSeat!.status).toBe(ShowSeatStatus.HELD);
    expect(dbSeat!.version).toBe(1);
  });

  // -------------------------------------------------------------
  // TEST 5: Live Expired Hold Reclamation in Database
  // -------------------------------------------------------------
  it('TEST 5: Expired hold in MySQL is safely reclaimed by new reservation without manual intervention', async () => {
    // Manually put SEAT_4 into an expired HELD state
    const pastDate = new Date(Date.now() - 60000); // expired 1 minute ago
    await prisma.showSeat.update({
      where: {
        showId_seatId: { showId: SHOW_PESSIMISTIC, seatId: SEAT_4 },
      },
      data: {
        status: ShowSeatStatus.HELD,
        holdExpiresAt: pastDate,
        heldByUserId: 'stale-user',
        version: 5,
      },
    });

    // New user attempts to hold the expired seat
    const hold = await service.createHold(
      SHOW_PESSIMISTIC,
      { seatIds: [SEAT_4], strategy: 'PESSIMISTIC' },
      USER_1,
    );

    expect(hold.holdId).toBeDefined();
    expect(hold.userId).toBe(USER_1);

    const updatedSeat = await prisma.showSeat.findUnique({
      where: {
        showId_seatId: { showId: SHOW_PESSIMISTIC, seatId: SEAT_4 },
      },
    });

    expect(updatedSeat!.status).toBe(ShowSeatStatus.HELD);
    expect(updatedSeat!.heldByUserId).toBe(USER_1);
    expect(updatedSeat!.holdId).toBe(hold.holdId);
  });
});
