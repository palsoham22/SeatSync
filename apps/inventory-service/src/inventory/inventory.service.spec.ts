import { NotFoundException } from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { SeatType, ShowSeatStatus } from '@seatsync/database';

describe('InventoryService', () => {
  let prisma: any;
  let service: InventoryService;

  const mockShow = {
    id: 'sh-1',
    movieId: 'm-1',
    screenId: 'sc-1',
    startTime: new Date(),
    endTime: new Date(),
    basePrice: 250.0,
    movie: { id: 'm-1', title: 'Cyber City 2099', duration: 145, language: 'English', genre: 'Action' },
    screen: {
      id: 'sc-1',
      name: 'Audi 1',
      totalSeats: 2,
      theatre: { id: 'th-1', name: 'INOX', city: 'Mumbai' },
    },
  };

  const mockSeats = [
    { id: 'seat-1', screenId: 'sc-1', row: 'A', seatNumber: '1', seatType: SeatType.REGULAR },
    { id: 'seat-2', screenId: 'sc-1', row: 'A', seatNumber: '2', seatType: SeatType.RECLINER },
  ];

  beforeEach(() => {
    prisma = {
      show: { findUnique: jest.fn() },
      seat: { findMany: jest.fn() },
      showSeat: { findMany: jest.fn() },
    };
    service = new InventoryService(prisma);
  });

  it('should throw NotFoundException if show does not exist', async () => {
    prisma.show.findUnique.mockResolvedValue(null);

    await expect(service.getSeatAvailability('missing-id')).rejects.toThrow(NotFoundException);
  });

  it('should return availability with expired hold calculation', async () => {
    prisma.show.findUnique.mockResolvedValue(mockShow);
    prisma.seat.findMany.mockResolvedValue(mockSeats);

    const pastHold = new Date(Date.now() - 60 * 1000);
    prisma.showSeat.findMany.mockResolvedValue([
      { id: 'ss-1', seatId: 'seat-1', status: ShowSeatStatus.HELD, holdExpiresAt: pastHold },
      { id: 'ss-2', seatId: 'seat-2', status: ShowSeatStatus.CONFIRMED, holdExpiresAt: null },
    ]);

    const result = await service.getSeatAvailability('sh-1');

    expect(result.totalSeats).toBe(2);
    // seat-1 held expired -> effectively available
    expect(result.availableSeats).toBe(1);
    expect(result.confirmedSeats).toBe(1);
    expect(result.heldSeats).toBe(0);
  });
});
