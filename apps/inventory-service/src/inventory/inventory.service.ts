import { Injectable, NotFoundException } from '@nestjs/common';
import {
  PrismaService,
  ShowSeatStatus,
  SeatType,
} from '@seatsync/database';

export interface InventorySeatItem {
  id: string;
  seatId: string;
  row: string;
  seatNumber: string;
  seatType: SeatType;
  status: ShowSeatStatus;
  effectiveStatus: ShowSeatStatus;
  isAvailable: boolean;
  price: number;
  holdExpiresAt?: Date | null;
}

export interface InventorySeatAvailabilityResponse {
  showId: string;
  startTime: Date;
  endTime: Date;
  basePrice: number;
  movie: {
    id: string;
    title: string;
    duration: number;
    language: string;
    genre: string;
  };
  theatre: {
    id: string;
    name: string;
    city: string;
  };
  screen: {
    id: string;
    name: string;
    totalSeats: number;
  };
  totalSeats: number;
  availableSeats: number;
  heldSeats: number;
  confirmedSeats: number;
  seats: InventorySeatItem[];
  rows: Record<string, InventorySeatItem[]>;
}

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async getSeatAvailability(showId: string): Promise<InventorySeatAvailabilityResponse> {
    const show = await this.prisma.show.findUnique({
      where: { id: showId },
      include: {
        movie: {
          select: {
            id: true,
            title: true,
            duration: true,
            language: true,
            genre: true,
          },
        },
        screen: {
          include: {
            theatre: {
              select: {
                id: true,
                name: true,
                city: true,
              },
            },
          },
        },
      },
    });

    if (!show) {
      throw new NotFoundException(`Show with ID "${showId}" not found.`);
    }

    const physicalSeats = await this.prisma.seat.findMany({
      where: { screenId: show.screenId },
      orderBy: [{ row: 'asc' }, { seatNumber: 'asc' }],
    });

    const showSeats = await this.prisma.showSeat.findMany({
      where: { showId },
    });

    const showSeatMap = new Map(showSeats.map((ss) => [ss.seatId, ss]));
    const now = new Date();
    const basePriceNum = Number(show.basePrice);

    const seats: InventorySeatItem[] = [];
    const rows: Record<string, InventorySeatItem[]> = {};

    let availableCount = 0;
    let heldCount = 0;
    let confirmedCount = 0;

    for (const seat of physicalSeats) {
      const showSeat = showSeatMap.get(seat.id);

      const rawStatus = showSeat?.status || ShowSeatStatus.AVAILABLE;
      const holdExpiresAt = showSeat?.holdExpiresAt || null;

      const isExpiredHold =
        rawStatus === ShowSeatStatus.HELD &&
        holdExpiresAt !== null &&
        new Date(holdExpiresAt) <= now;

      const effectiveStatus: ShowSeatStatus = isExpiredHold
        ? ShowSeatStatus.AVAILABLE
        : rawStatus;

      const isAvailable = effectiveStatus === ShowSeatStatus.AVAILABLE;

      if (effectiveStatus === ShowSeatStatus.AVAILABLE) availableCount++;
      else if (effectiveStatus === ShowSeatStatus.HELD) heldCount++;
      else if (effectiveStatus === ShowSeatStatus.CONFIRMED) confirmedCount++;

      let calculatedPrice = basePriceNum;
      if (seat.seatType === SeatType.PREMIUM) {
        calculatedPrice += 50.0;
      } else if (seat.seatType === SeatType.RECLINER) {
        calculatedPrice += 100.0;
      }

      const item: InventorySeatItem = {
        id: showSeat?.id || seat.id,
        seatId: seat.id,
        row: seat.row,
        seatNumber: seat.seatNumber,
        seatType: seat.seatType,
        status: rawStatus,
        effectiveStatus,
        isAvailable,
        price: calculatedPrice,
        holdExpiresAt,
      };

      seats.push(item);

      if (!rows[seat.row]) {
        rows[seat.row] = [];
      }
      rows[seat.row].push(item);
    }

    return {
      showId: show.id,
      startTime: show.startTime,
      endTime: show.endTime,
      basePrice: basePriceNum,
      movie: {
        id: show.movie.id,
        title: show.movie.title,
        duration: show.movie.duration,
        language: show.movie.language,
        genre: show.movie.genre,
      },
      theatre: {
        id: show.screen.theatre.id,
        name: show.screen.theatre.name,
        city: show.screen.theatre.city,
      },
      screen: {
        id: show.screen.id,
        name: show.screen.name,
        totalSeats: show.screen.totalSeats,
      },
      totalSeats: physicalSeats.length,
      availableSeats: availableCount,
      heldSeats: heldCount,
      confirmedSeats: confirmedCount,
      seats,
      rows,
    };
  }
}
