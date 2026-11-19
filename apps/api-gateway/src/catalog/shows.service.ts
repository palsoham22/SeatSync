import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import {
  PrismaService,
  Prisma,
  ShowStatus,
  ShowSeatStatus,
  SeatType,
} from '@seatsync/database';
import { QueryShowsDto } from './dto/query-shows.dto';
import {
  SeatAvailabilityItemDto,
  SeatAvailabilityResponseDto,
} from './dto/seat-availability.dto';

@Injectable()
export class ShowsService {
  private readonly logger = new Logger(ShowsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryShowsDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 10));
    const skip = (page - 1) * limit;

    const where: Prisma.ShowWhereInput = {
      status: ShowStatus.SCHEDULED,
    };

    if (query.movieId) {
      where.movieId = query.movieId;
    }

    if (query.screenId) {
      where.screenId = query.screenId;
    }

    if (query.theatreId) {
      where.screen = {
        theatreId: query.theatreId,
      };
    }

    if (query.date) {
      const parsedDate = new Date(query.date);
      if (!isNaN(parsedDate.getTime())) {
        const startOfDay = new Date(parsedDate);
        startOfDay.setUTCHours(0, 0, 0, 0);

        const endOfDay = new Date(parsedDate);
        endOfDay.setUTCHours(23, 59, 59, 999);

        where.startTime = {
          gte: startOfDay,
          lte: endOfDay,
        };
      }
    }

    try {
      const [items, total] = await Promise.all([
        this.prisma.show.findMany({
          where,
          skip,
          take: limit,
          include: {
            movie: {
              select: {
                id: true,
                title: true,
                duration: true,
                language: true,
                genre: true,
                posterUrl: true,
              },
            },
            screen: {
              include: {
                theatre: {
                  select: {
                    id: true,
                    name: true,
                    city: true,
                    address: true,
                  },
                },
              },
            },
          },
          orderBy: { startTime: 'asc' },
        }),
        this.prisma.show.count({ where }),
      ]);

      return {
        items,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    } catch (error: any) {
      this.logger.error(
        `Failed to retrieve shows from database (query: ${JSON.stringify(query)}): ${error?.message}`,
        error?.stack,
      );
      throw error;
    }
  }

  async findById(id: string) {
    try {
      const show = await this.prisma.show.findUnique({
        where: { id },
        include: {
          movie: true,
          screen: {
            include: {
              theatre: true,
            },
          },
        },
      });

      if (!show) {
        throw new NotFoundException(`Show with ID "${id}" not found.`);
      }

      return show;
    } catch (error: any) {
      if (error instanceof NotFoundException) throw error;
      this.logger.error(`Failed to find show "${id}": ${error?.message}`, error?.stack);
      throw error;
    }
  }

  async getSeatAvailability(showId: string): Promise<SeatAvailabilityResponseDto> {
    // 1. Check if external Inventory Service is reachable
    const inventoryServiceUrl = process.env.INVENTORY_SERVICE_URL;
    if (inventoryServiceUrl && !process.env.DISABLE_INVENTORY_PROXY) {
      try {
        const res = await fetch(`${inventoryServiceUrl}/inventory/shows/${showId}/seats`, {
          signal: AbortSignal.timeout(1500),
        });
        if (res.ok) {
          return await res.json();
        }
        if (res.status === 404) {
          throw new NotFoundException(`Show with ID "${showId}" not found.`);
        }
      } catch (err) {
        if (err instanceof NotFoundException) throw err;
        // If inventory microservice is unreachable, fall back to direct DB calculation
      }
    }

    // 2. Direct database query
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

    // Fetch physical seats for the screen
    const physicalSeats = await this.prisma.seat.findMany({
      where: { screenId: show.screenId },
      orderBy: [{ row: 'asc' }, { seatNumber: 'asc' }],
    });

    // Fetch existing ShowSeat inventory records for this show
    const showSeats = await this.prisma.showSeat.findMany({
      where: { showId },
    });

    const showSeatMap = new Map(showSeats.map((ss) => [ss.seatId, ss]));
    const now = new Date();

    const basePriceNum = Number(show.basePrice);
    const seats: SeatAvailabilityItemDto[] = [];
    const rows: Record<string, SeatAvailabilityItemDto[]> = {};

    let availableCount = 0;
    let heldCount = 0;
    let confirmedCount = 0;

    for (const seat of physicalSeats) {
      const showSeat = showSeatMap.get(seat.id);

      const rawStatus = showSeat?.status || ShowSeatStatus.AVAILABLE;
      const holdExpiresAt = showSeat?.holdExpiresAt || null;

      // Handle hold expiration logic without modifying DB state in read-only phase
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

      // Tiered price calculation
      let calculatedPrice = basePriceNum;
      if (seat.seatType === SeatType.PREMIUM) {
        calculatedPrice += 50.0;
      } else if (seat.seatType === SeatType.RECLINER) {
        calculatedPrice += 100.0;
      }

      const item: SeatAvailabilityItemDto = {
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
