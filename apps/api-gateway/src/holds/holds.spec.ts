import { NotFoundException } from '@nestjs/common';
import { HoldsService } from './holds.service';
import { SeatType, ShowSeatStatus, SeatHoldStatus } from '@seatsync/database';

describe('API Gateway HoldsService Unit Tests', () => {
  let prisma: any;
  let service: HoldsService;

  const mockShow = {
    id: 'sh-1',
    movieId: 'm-1',
    screenId: 'sc-1',
    basePrice: 200,
    screen: { id: 'sc-1' },
  };

  const mockSeats = [
    { id: 'seat-1', screenId: 'sc-1', row: 'A', seatNumber: '1', seatType: SeatType.REGULAR },
  ];

  const originalProxyEnv = process.env.DISABLE_INVENTORY_PROXY;

  beforeEach(() => {
    process.env.DISABLE_INVENTORY_PROXY = 'true';
    prisma = {
      show: { findUnique: jest.fn() },
      seat: { findMany: jest.fn() },
      showSeat: { findMany: jest.fn(), updateMany: jest.fn() },
      seatHold: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
      $transaction: jest.fn((cb: any) => cb(prisma)),
      $queryRaw: jest.fn(),
      $executeRaw: jest.fn(),
    };
    service = new HoldsService(prisma);
  });

  afterEach(() => {
    if (originalProxyEnv !== undefined) {
      process.env.DISABLE_INVENTORY_PROXY = originalProxyEnv;
    } else {
      delete process.env.DISABLE_INVENTORY_PROXY;
    }
  });

  it('should successfully create hold via direct fallback when proxy is disabled', async () => {
    prisma.show.findUnique.mockResolvedValue(mockShow);
    prisma.seat.findMany.mockResolvedValue(mockSeats);

    prisma.$queryRaw.mockResolvedValue([
      {
        id: 'ss-1',
        showId: 'sh-1',
        seatId: 'seat-1',
        status: ShowSeatStatus.AVAILABLE,
        version: 0,
        holdExpiresAt: null,
      },
    ]);

    prisma.seatHold.create.mockResolvedValue({
      id: 'h-1',
      showId: 'sh-1',
      userId: 'u-1',
      status: SeatHoldStatus.ACTIVE,
      expiresAt: new Date(Date.now() + 300000),
    });

    prisma.$executeRaw.mockResolvedValue(1);

    const res = await service.createHold('sh-1', { seatIds: ['seat-1'] }, 'u-1');
    expect(res.holdId).toBe('h-1');
    expect(res.totalPrice).toBe(200);
  });

  it('should reject hold if show is not found', async () => {
    prisma.show.findUnique.mockResolvedValue(null);

    await expect(
      service.createHold('sh-not-found', { seatIds: ['seat-1'] }, 'u-1'),
    ).rejects.toThrow(NotFoundException);
  });
});
