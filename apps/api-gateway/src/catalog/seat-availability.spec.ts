import { NotFoundException } from '@nestjs/common';
import { ShowsService } from './shows.service';
import { SeatType, ShowSeatStatus } from '@seatsync/database';

describe('Seat Availability Calculation', () => {
  let prisma: any;
  let service: ShowsService;

  const mockShow = {
    id: 'show-123',
    movieId: 'movie-1',
    screenId: 'screen-1',
    startTime: new Date('2026-11-19T10:00:00.000Z'),
    endTime: new Date('2026-11-19T13:00:00.000Z'),
    basePrice: 300.0,
    status: 'SCHEDULED',
    movie: {
      id: 'movie-1',
      title: 'Interstellar: Beyond Time',
      duration: 169,
      language: 'English',
      genre: 'Sci-Fi',
    },
    screen: {
      id: 'screen-1',
      name: 'Audi 1',
      totalSeats: 4,
      theatre: {
        id: 'theatre-1',
        name: 'PVR Grand Luxe',
        city: 'Bengaluru',
      },
    },
  };

  const mockPhysicalSeats = [
    { id: 'seat-1', screenId: 'screen-1', row: 'A', seatNumber: '1', seatType: SeatType.RECLINER },
    { id: 'seat-2', screenId: 'screen-1', row: 'A', seatNumber: '2', seatType: SeatType.PREMIUM },
    { id: 'seat-3', screenId: 'screen-1', row: 'B', seatNumber: '1', seatType: SeatType.REGULAR },
    { id: 'seat-4', screenId: 'screen-1', row: 'B', seatNumber: '2', seatType: SeatType.REGULAR },
  ];

  beforeEach(() => {
    // Disable proxying during unit tests to exercise local calculation logic
    process.env.DISABLE_INVENTORY_PROXY = 'true';

    prisma = {
      show: {
        findUnique: jest.fn(),
      },
      seat: {
        findMany: jest.fn(),
      },
      showSeat: {
        findMany: jest.fn(),
      },
    };

    service = new ShowsService(prisma);
  });

  afterAll(() => {
    delete process.env.DISABLE_INVENTORY_PROXY;
  });

  it('should throw NotFoundException if show does not exist', async () => {
    prisma.show.findUnique.mockResolvedValue(null);

    await expect(service.getSeatAvailability('invalid-show-id')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('should correctly calculate seat counts and inventory statuses', async () => {
    prisma.show.findUnique.mockResolvedValue(mockShow);
    prisma.seat.findMany.mockResolvedValue(mockPhysicalSeats);

    // 4 seats:
    // seat-1: AVAILABLE
    // seat-2: HELD (active, future)
    // seat-3: CONFIRMED
    // seat-4: AVAILABLE
    const futureDate = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes from now

    prisma.showSeat.findMany.mockResolvedValue([
      { id: 'ss-1', showId: 'show-123', seatId: 'seat-1', status: ShowSeatStatus.AVAILABLE },
      { id: 'ss-2', showId: 'show-123', seatId: 'seat-2', status: ShowSeatStatus.HELD, holdExpiresAt: futureDate },
      { id: 'ss-3', showId: 'show-123', seatId: 'seat-3', status: ShowSeatStatus.CONFIRMED },
      { id: 'ss-4', showId: 'show-123', seatId: 'seat-4', status: ShowSeatStatus.AVAILABLE },
    ]);

    const result = await service.getSeatAvailability('show-123');

    expect(result.totalSeats).toBe(4);
    expect(result.availableSeats).toBe(2);
    expect(result.heldSeats).toBe(1);
    expect(result.confirmedSeats).toBe(1);

    // Check pricing: Recliner +100 = 400, Premium +50 = 350, Regular = 300
    const seat1 = result.seats.find((s) => s.seatId === 'seat-1');
    expect(seat1?.price).toBe(400.0);
    expect(seat1?.isAvailable).toBe(true);

    const seat2 = result.seats.find((s) => s.seatId === 'seat-2');
    expect(seat2?.price).toBe(350.0);
    expect(seat2?.isAvailable).toBe(false);
    expect(seat2?.effectiveStatus).toBe(ShowSeatStatus.HELD);

    const seat3 = result.seats.find((s) => s.seatId === 'seat-3');
    expect(seat3?.price).toBe(300.0);
    expect(seat3?.isAvailable).toBe(false);
    expect(seat3?.effectiveStatus).toBe(ShowSeatStatus.CONFIRMED);

    // Check row grouping
    expect(result.rows).toHaveProperty('A');
    expect(result.rows).toHaveProperty('B');
    expect(result.rows['A']).toHaveLength(2);
    expect(result.rows['B']).toHaveLength(2);
  });

  it('should correctly treat expired temporary holds as AVAILABLE', async () => {
    prisma.show.findUnique.mockResolvedValue(mockShow);
    prisma.seat.findMany.mockResolvedValue(mockPhysicalSeats);

    // Seat-2 is marked HELD in DB, but holdExpiresAt was 5 minutes in the past
    const pastDate = new Date(Date.now() - 5 * 60 * 1000);

    prisma.showSeat.findMany.mockResolvedValue([
      { id: 'ss-1', showId: 'show-123', seatId: 'seat-1', status: ShowSeatStatus.AVAILABLE },
      { id: 'ss-2', showId: 'show-123', seatId: 'seat-2', status: ShowSeatStatus.HELD, holdExpiresAt: pastDate },
      { id: 'ss-3', showId: 'show-123', seatId: 'seat-3', status: ShowSeatStatus.AVAILABLE },
      { id: 'ss-4', showId: 'show-123', seatId: 'seat-4', status: ShowSeatStatus.AVAILABLE },
    ]);

    const result = await service.getSeatAvailability('show-123');

    // Seat-2 was held in raw DB, but hold expired:
    const seat2 = result.seats.find((s) => s.seatId === 'seat-2');
    expect(seat2?.status).toBe(ShowSeatStatus.HELD); // Raw DB status preserved
    expect(seat2?.effectiveStatus).toBe(ShowSeatStatus.AVAILABLE); // Calculated effective status
    expect(seat2?.isAvailable).toBe(true); // Effectively available for booking

    // Counts reflect effective availability
    expect(result.availableSeats).toBe(4);
    expect(result.heldSeats).toBe(0);
    expect(result.confirmedSeats).toBe(0);
  });
});
