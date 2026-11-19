import { NotFoundException } from '@nestjs/common';
import { BookingsService } from './bookings.service';
import { BookingStatus, Prisma } from '@seatsync/database';

describe('API Gateway BookingsService Unit Tests', () => {
  let prisma: any;
  let service: BookingsService;

  const originalProxyEnv = process.env.DISABLE_BOOKING_PROXY;

  beforeEach(() => {
    process.env.DISABLE_BOOKING_PROXY = 'true';
    prisma = {
      seatHold: { findUnique: jest.fn(), update: jest.fn() },
      booking: { create: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
      showSeat: { updateMany: jest.fn() },
      $transaction: jest.fn((cb: any) => cb(prisma)),
    };
    service = new BookingsService(prisma);
  });

  afterEach(() => {
    if (originalProxyEnv !== undefined) {
      process.env.DISABLE_BOOKING_PROXY = originalProxyEnv;
    } else {
      delete process.env.DISABLE_BOOKING_PROXY;
    }
  });

  it('should fetch bookings for current user via direct fallback', async () => {
    prisma.booking.findMany.mockResolvedValue([
      {
        id: 'book-1',
        userId: 'u-1',
        showId: 'sh-1',
        status: BookingStatus.PENDING,
        totalAmount: new Prisma.Decimal(250),
        createdAt: new Date(),
        updatedAt: new Date(),
        show: { movie: { id: 'm-1', title: 'Test Movie', duration: 120 } },
        items: [],
      },
    ]);

    const res = await service.getMyBookings('u-1');
    expect(res.length).toBe(1);
    expect(res[0].id).toBe('book-1');
  });

  it('should throw NotFoundException if booking not found by id', async () => {
    prisma.booking.findUnique.mockResolvedValue(null);

    await expect(service.getBookingById('non-existent', 'u-1')).rejects.toThrow(
      NotFoundException,
    );
  });
});
