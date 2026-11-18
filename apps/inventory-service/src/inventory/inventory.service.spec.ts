import {
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { HoldExpirationWorker } from './hold-expiration.worker';
import { SeatType, ShowSeatStatus, SeatHoldStatus } from '@seatsync/database';

describe('InventoryService Unit Tests', () => {
  let prisma: any;
  let service: InventoryService;

  const mockShow = {
    id: 'sh-1',
    movieId: 'm-1',
    screenId: 'sc-1',
    startTime: new Date(),
    endTime: new Date(),
    basePrice: 250.0,
    movie: {
      id: 'm-1',
      title: 'Cyber City 2099',
      duration: 145,
      language: 'English',
      genre: 'Action',
    },
    screen: {
      id: 'sc-1',
      name: 'Audi 1',
      totalSeats: 3,
      theatre: { id: 'th-1', name: 'INOX', city: 'Mumbai' },
    },
  };

  const mockSeats = [
    { id: 'seat-1', screenId: 'sc-1', row: 'A', seatNumber: '1', seatType: SeatType.REGULAR },
    { id: 'seat-2', screenId: 'sc-1', row: 'A', seatNumber: '2', seatType: SeatType.PREMIUM },
    { id: 'seat-3', screenId: 'sc-1', row: 'A', seatNumber: '3', seatType: SeatType.RECLINER },
  ];

  beforeEach(() => {
    prisma = {
      show: { findUnique: jest.fn() },
      seat: { findMany: jest.fn() },
      showSeat: {
        findMany: jest.fn(),
        updateMany: jest.fn(),
      },
      seatHold: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn((cb: any) => cb(prisma)),
      $queryRaw: jest.fn(),
      $executeRaw: jest.fn(),
    };
    service = new InventoryService(prisma);
  });

  describe('Seat Availability', () => {
    it('should throw NotFoundException if show does not exist', async () => {
      prisma.show.findUnique.mockResolvedValue(null);
      await expect(service.getSeatAvailability('missing-id')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should return availability with expired hold dynamically reclaimed', async () => {
      prisma.show.findUnique.mockResolvedValue(mockShow);
      prisma.seat.findMany.mockResolvedValue(mockSeats.slice(0, 2));

      const pastHold = new Date(Date.now() - 60 * 1000);
      prisma.showSeat.findMany.mockResolvedValue([
        { id: 'ss-1', seatId: 'seat-1', status: ShowSeatStatus.HELD, holdExpiresAt: pastHold },
        { id: 'ss-2', seatId: 'seat-2', status: ShowSeatStatus.CONFIRMED, holdExpiresAt: null },
      ]);

      const result = await service.getSeatAvailability('sh-1');
      expect(result.totalSeats).toBe(2);
      expect(result.availableSeats).toBe(1);
      expect(result.confirmedSeats).toBe(1);
    });
  });

  describe('Hold Creation Input Validation', () => {
    it('should throw BadRequestException if seatIds is empty', async () => {
      await expect(
        service.createHold('sh-1', { seatIds: [] }, 'u-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if duplicate seat IDs are passed', async () => {
      await expect(
        service.createHold('sh-1', { seatIds: ['seat-1', 'seat-1'] }, 'u-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if show does not exist for hold', async () => {
      prisma.show.findUnique.mockResolvedValue(null);
      await expect(
        service.createHold('missing-sh', { seatIds: ['seat-1'] }, 'u-1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if requested seats do not belong to show auditorium', async () => {
      prisma.show.findUnique.mockResolvedValue(mockShow);
      prisma.seat.findMany.mockResolvedValue([]); // No matching seats

      await expect(
        service.createHold('sh-1', { seatIds: ['seat-foreign'] }, 'u-1'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('Pessimistic Hold Reservation', () => {
    it('should reserve seats successfully using pessimistic locking and return pricing', async () => {
      prisma.show.findUnique.mockResolvedValue(mockShow);
      prisma.seat.findMany.mockResolvedValue([mockSeats[0], mockSeats[1]]); // REGULAR (250) + PREMIUM (300) = 550

      prisma.$queryRaw.mockResolvedValue([
        {
          id: 'ss-1',
          showId: 'sh-1',
          seatId: 'seat-1',
          status: ShowSeatStatus.AVAILABLE,
          version: 0,
          holdExpiresAt: null,
          holdId: null,
          heldByUserId: null,
        },
        {
          id: 'ss-2',
          showId: 'sh-1',
          seatId: 'seat-2',
          status: ShowSeatStatus.AVAILABLE,
          version: 0,
          holdExpiresAt: null,
          holdId: null,
          heldByUserId: null,
        },
      ]);

      prisma.seatHold.create.mockResolvedValue({
        id: 'hold-123',
        showId: 'sh-1',
        userId: 'u-1',
        status: SeatHoldStatus.ACTIVE,
        expiresAt: new Date(Date.now() + 300000),
      });

      prisma.$executeRaw.mockResolvedValue(2);

      const result = await service.createHold(
        'sh-1',
        { seatIds: ['seat-1', 'seat-2'], strategy: 'PESSIMISTIC' },
        'u-1',
      );

      expect(result.holdId).toBe('hold-123');
      expect(result.lockingStrategy).toBe('PESSIMISTIC');
      expect(result.totalPrice).toBe(550); // 250 + (250+50)
      expect(result.seats.length).toBe(2);
      expect(prisma.$executeRaw).toHaveBeenCalled();
    });

    it('should throw ConflictException if any requested seat is already HELD or CONFIRMED', async () => {
      prisma.show.findUnique.mockResolvedValue(mockShow);
      prisma.seat.findMany.mockResolvedValue([mockSeats[0], mockSeats[1]]);

      prisma.$queryRaw.mockResolvedValue([
        {
          id: 'ss-1',
          showId: 'sh-1',
          seatId: 'seat-1',
          status: ShowSeatStatus.AVAILABLE,
          version: 0,
          holdExpiresAt: null,
          holdId: null,
          heldByUserId: null,
        },
        {
          id: 'ss-2',
          showId: 'sh-1',
          seatId: 'seat-2',
          status: ShowSeatStatus.HELD,
          version: 1,
          holdExpiresAt: new Date(Date.now() + 180000), // unexpired hold
          holdId: 'other-hold',
          heldByUserId: 'other-user',
        },
      ]);

      await expect(
        service.createHold(
          'sh-1',
          { seatIds: ['seat-1', 'seat-2'], strategy: 'PESSIMISTIC' },
          'u-1',
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('should reclaim expired HELD seat successfully in pessimistic mode', async () => {
      prisma.show.findUnique.mockResolvedValue(mockShow);
      prisma.seat.findMany.mockResolvedValue([mockSeats[0]]);

      const expiredTime = new Date(Date.now() - 30000);
      prisma.$queryRaw.mockResolvedValue([
        {
          id: 'ss-1',
          showId: 'sh-1',
          seatId: 'seat-1',
          status: ShowSeatStatus.HELD,
          version: 1,
          holdExpiresAt: expiredTime, // expired!
          holdId: 'old-hold',
          heldByUserId: 'old-user',
        },
      ]);

      prisma.seatHold.create.mockResolvedValue({
        id: 'new-hold',
        showId: 'sh-1',
        userId: 'u-1',
        status: SeatHoldStatus.ACTIVE,
        expiresAt: new Date(Date.now() + 300000),
      });

      const result = await service.createHold(
        'sh-1',
        { seatIds: ['seat-1'], strategy: 'PESSIMISTIC' },
        'u-1',
      );

      expect(result.holdId).toBe('new-hold');
      expect(result.totalPrice).toBe(250);
    });
  });

  describe('Optimistic Hold Reservation', () => {
    it('should reserve seats successfully using optimistic locking', async () => {
      prisma.show.findUnique.mockResolvedValue(mockShow);
      prisma.seat.findMany.mockResolvedValue([mockSeats[0]]);

      prisma.showSeat.findMany.mockResolvedValue([
        {
          id: 'ss-1',
          showId: 'sh-1',
          seatId: 'seat-1',
          status: ShowSeatStatus.AVAILABLE,
          version: 2,
          holdExpiresAt: null,
        },
      ]);

      prisma.seatHold.create.mockResolvedValue({
        id: 'opt-hold-1',
        showId: 'sh-1',
        userId: 'u-1',
        status: SeatHoldStatus.ACTIVE,
        expiresAt: new Date(Date.now() + 300000),
      });

      // Atomic update succeeds (updatedCount = 1)
      prisma.$executeRaw.mockResolvedValue(1);

      const result = await service.createHold(
        'sh-1',
        { seatIds: ['seat-1'], strategy: 'OPTIMISTIC' },
        'u-1',
      );

      expect(result.holdId).toBe('opt-hold-1');
      expect(result.lockingStrategy).toBe('OPTIMISTIC');
    });

    it('should throw ConflictException if optimistic conditional update affects 0 rows', async () => {
      prisma.show.findUnique.mockResolvedValue(mockShow);
      prisma.seat.findMany.mockResolvedValue([mockSeats[0]]);

      prisma.showSeat.findMany.mockResolvedValue([
        {
          id: 'ss-1',
          showId: 'sh-1',
          seatId: 'seat-1',
          status: ShowSeatStatus.AVAILABLE,
          version: 2,
          holdExpiresAt: null,
        },
      ]);

      prisma.seatHold.create.mockResolvedValue({
        id: 'opt-hold-fail',
        showId: 'sh-1',
        userId: 'u-1',
        status: SeatHoldStatus.ACTIVE,
        expiresAt: new Date(Date.now() + 300000),
      });

      // Another transaction updated the row concurrently -> 0 rows updated
      prisma.$executeRaw.mockResolvedValue(0);

      await expect(
        service.createHold(
          'sh-1',
          { seatIds: ['seat-1'], strategy: 'OPTIMISTIC' },
          'u-1',
        ),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('Hold Release & Ownership Enforcement', () => {
    it('should release an active hold successfully when caller is the owner', async () => {
      prisma.seatHold.findUnique.mockResolvedValue({
        id: 'hold-1',
        userId: 'owner-user',
        status: SeatHoldStatus.ACTIVE,
      });

      const res = await service.releaseHold('hold-1', 'owner-user');
      expect(res.message).toBe('Hold successfully released.');
      expect(prisma.seatHold.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: SeatHoldStatus.RELEASED } }),
      );
      expect(prisma.showSeat.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { holdId: 'hold-1' },
          data: expect.objectContaining({ status: ShowSeatStatus.AVAILABLE }),
        }),
      );
    });

    it('should throw ForbiddenException when non-owner tries to release hold', async () => {
      prisma.seatHold.findUnique.mockResolvedValue({
        id: 'hold-1',
        userId: 'owner-user',
        status: SeatHoldStatus.ACTIVE,
      });

      await expect(
        service.releaseHold('hold-1', 'attacker-user'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException if hold to release does not exist', async () => {
      prisma.seatHold.findUnique.mockResolvedValue(null);

      await expect(
        service.releaseHold('missing-hold', 'owner-user'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('Hold Expiration Worker Sweep', () => {
    it('should safely release expired seats and mark holds as EXPIRED', async () => {
      prisma.showSeat.updateMany.mockResolvedValue({ count: 4 });
      prisma.seatHold.updateMany.mockResolvedValue({ count: 2 });

      const worker = new HoldExpirationWorker(prisma);
      const sweep = await worker.cleanupExpiredHolds();

      expect(sweep.releasedSeats).toBe(4);
      expect(sweep.expiredHolds).toBe(2);
      expect(prisma.showSeat.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ status: ShowSeatStatus.HELD }),
          data: expect.objectContaining({ status: ShowSeatStatus.AVAILABLE }),
        }),
      );
    });
  });
});
