import {
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { BookingsService } from './bookings.service';
import {
  BookingStatus,
  SeatHoldStatus,
  ShowSeatStatus,
  SeatType,
  Prisma,
} from '@seatsync/database';

describe('BookingsService Unit Tests', () => {
  let prisma: any;
  let service: BookingsService;

  const mockHold = {
    id: 'hold-1',
    showId: 'sh-1',
    userId: 'u-1',
    status: SeatHoldStatus.ACTIVE,
    expiresAt: new Date(Date.now() + 300000), // unexpired
    show: {
      id: 'sh-1',
      basePrice: new Prisma.Decimal(250),
      startTime: new Date(),
      endTime: new Date(),
      movie: { id: 'm-1', title: 'Interstellar', duration: 165 },
      screen: {
        id: 'sc-1',
        name: 'Audi 1',
        theatre: { id: 'th-1', name: 'PVR', city: 'Bengaluru' },
      },
    },
    showSeats: [
      {
        id: 'ss-1',
        showId: 'sh-1',
        seatId: 'seat-1',
        seat: {
          id: 'seat-1',
          row: 'A',
          seatNumber: '1',
          seatType: SeatType.REGULAR, // 250
        },
      },
      {
        id: 'ss-2',
        showId: 'sh-1',
        seatId: 'seat-2',
        seat: {
          id: 'seat-2',
          row: 'A',
          seatNumber: '2',
          seatType: SeatType.RECLINER, // 250 + 100 = 350
        },
      },
    ],
  };

  beforeEach(() => {
    prisma = {
      seatHold: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      booking: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      showSeat: {
        updateMany: jest.fn(),
      },
      $transaction: jest.fn((cb: any) => cb(prisma)),
    };
    service = new BookingsService(prisma);
  });

  describe('Booking Creation', () => {
    it('should create booking from active hold and snapshot seat prices', async () => {
      prisma.seatHold.findUnique.mockResolvedValue(mockHold);

      prisma.booking.create.mockResolvedValue({
        id: 'book-1',
        userId: 'u-1',
        showId: 'sh-1',
        status: BookingStatus.PENDING,
        totalAmount: new Prisma.Decimal(600), // 250 + 350
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const res = await service.createBooking(
        { holdId: 'hold-1', showId: 'sh-1' },
        'u-1',
      );

      expect(res.id).toBe('book-1');
      expect(res.status).toBe(BookingStatus.PENDING);
      expect(res.totalAmount).toBe(600);
      expect(res.items.length).toBe(2);
      expect(res.items[0].price).toBe(250);
      expect(res.items[1].price).toBe(350);

      // Verify hold was marked BOOKED
      expect(prisma.seatHold.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'hold-1' },
          data: { status: SeatHoldStatus.BOOKED },
        }),
      );
    });

    it('should throw ForbiddenException if user tries to book another user hold', async () => {
      prisma.seatHold.findUnique.mockResolvedValue(mockHold);

      await expect(
        service.createBooking(
          { holdId: 'hold-1', showId: 'sh-1' },
          'attacker-user',
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ConflictException if hold has expired', async () => {
      const expiredHold = {
        ...mockHold,
        expiresAt: new Date(Date.now() - 5000), // expired
      };
      prisma.seatHold.findUnique.mockResolvedValue(expiredHold);

      await expect(
        service.createBooking(
          { holdId: 'hold-1', showId: 'sh-1' },
          'u-1',
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException if hold is not ACTIVE', async () => {
      const bookedHold = {
        ...mockHold,
        status: SeatHoldStatus.BOOKED,
      };
      prisma.seatHold.findUnique.mockResolvedValue(bookedHold);

      await expect(
        service.createBooking(
          { holdId: 'hold-1', showId: 'sh-1' },
          'u-1',
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw NotFoundException if hold does not exist', async () => {
      prisma.seatHold.findUnique.mockResolvedValue(null);

      await expect(
        service.createBooking(
          { holdId: 'missing-hold', showId: 'sh-1' },
          'u-1',
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('Booking Cancellation & Seat Release', () => {
    it('should cancel PENDING booking and release held seats back to AVAILABLE', async () => {
      const mockBooking = {
        id: 'book-1',
        userId: 'u-1',
        showId: 'sh-1',
        status: BookingStatus.PENDING,
        totalAmount: new Prisma.Decimal(600),
        createdAt: new Date(),
        updatedAt: new Date(),
        items: [{ showSeatId: 'ss-1' }, { showSeatId: 'ss-2' }],
        show: mockHold.show,
      };

      prisma.booking.findUnique.mockResolvedValue(mockBooking);
      prisma.booking.update.mockResolvedValue({
        ...mockBooking,
        status: BookingStatus.CANCELLED,
      });

      const res = await service.cancelBooking('book-1', 'u-1');

      expect(res.status).toBe(BookingStatus.CANCELLED);
      expect(prisma.booking.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'book-1' },
          data: { status: BookingStatus.CANCELLED },
        }),
      );
      expect(prisma.showSeat.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: { in: ['ss-1', 'ss-2'] } },
          data: expect.objectContaining({
            status: ShowSeatStatus.AVAILABLE,
            holdExpiresAt: null,
            holdId: null,
            heldByUserId: null,
          }),
        }),
      );
    });

    it('should throw BadRequestException if trying to cancel non-PENDING booking', async () => {
      const confirmedBooking = {
        id: 'book-1',
        userId: 'u-1',
        status: BookingStatus.CONFIRMED,
        items: [],
      };
      prisma.booking.findUnique.mockResolvedValue(confirmedBooking);

      await expect(service.cancelBooking('book-1', 'u-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw ForbiddenException if user tries to cancel another user booking', async () => {
      const userBooking = {
        id: 'book-1',
        userId: 'u-1',
        status: BookingStatus.PENDING,
        items: [],
      };
      prisma.booking.findUnique.mockResolvedValue(userBooking);

      await expect(
        service.cancelBooking('book-1', 'intruder-user'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Booking Retrieval & Authorization', () => {
    it('should allow booking retrieval by owner', async () => {
      const mockBooking = {
        id: 'book-1',
        userId: 'u-1',
        showId: 'sh-1',
        status: BookingStatus.PENDING,
        totalAmount: new Prisma.Decimal(250),
        items: [],
        show: mockHold.show,
      };
      prisma.booking.findUnique.mockResolvedValue(mockBooking);

      const res = await service.getBookingById('book-1', 'u-1');
      expect(res.id).toBe('book-1');
    });

    it('should allow booking retrieval by ADMIN', async () => {
      const mockBooking = {
        id: 'book-1',
        userId: 'u-1',
        showId: 'sh-1',
        status: BookingStatus.PENDING,
        totalAmount: new Prisma.Decimal(250),
        items: [],
        show: mockHold.show,
      };
      prisma.booking.findUnique.mockResolvedValue(mockBooking);

      const res = await service.getBookingById('book-1', 'admin-id', 'ADMIN');
      expect(res.id).toBe('book-1');
    });

    it('should forbid booking retrieval by non-owner customer', async () => {
      const mockBooking = {
        id: 'book-1',
        userId: 'u-1',
        items: [],
      };
      prisma.booking.findUnique.mockResolvedValue(mockBooking);

      await expect(
        service.getBookingById('book-1', 'intruder-id', 'USER'),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
