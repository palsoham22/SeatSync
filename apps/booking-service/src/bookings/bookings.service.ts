import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import {
  PrismaService,
  Prisma,
  BookingStatus,
  SeatHoldStatus,
  ShowSeatStatus,
  SeatType,
} from '@seatsync/database';
import { CreateBookingDto } from './dto/create-booking.dto';
import { BookingResponseDto, BookingSeatItemDto } from './dto/booking-response.dto';

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a booking from an active temporary hold.
   * Enforces hold ownership, expiry, price snapshotting, and transaction atomicity.
   */
  async createBooking(
    dto: CreateBookingDto,
    userId: string,
  ): Promise<BookingResponseDto> {
    const { holdId, showId, seatIds } = dto;

    return this.prisma.$transaction(
      async (tx) => {
        // 1. Verify hold
        const hold = await tx.seatHold.findUnique({
          where: { id: holdId },
          include: {
            show: {
              include: {
                movie: true,
                screen: {
                  include: { theatre: true },
                },
              },
            },
            showSeats: {
              include: {
                seat: true,
              },
            },
          },
        });

        if (!hold) {
          throw new NotFoundException(`Hold with ID "${holdId}" not found.`);
        }

        if (hold.userId !== userId) {
          throw new ForbiddenException(
            'You do not have permission to book this hold.',
          );
        }

        if (hold.showId !== showId) {
          throw new BadRequestException(
            'Hold does not match the requested show ID.',
          );
        }

        if (hold.status !== SeatHoldStatus.ACTIVE) {
          throw new ConflictException(
            `Cannot book hold with status "${hold.status}". Hold is no longer active.`,
          );
        }

        const now = new Date();
        if (new Date(hold.expiresAt) <= now) {
          throw new ConflictException(
            'Seat hold has expired. Please reserve your seats again.',
          );
        }

        if (!hold.showSeats || hold.showSeats.length === 0) {
          throw new BadRequestException(
            'No seats are associated with this hold.',
          );
        }

        // Optional validation if client supplied explicit seatIds
        if (seatIds && seatIds.length > 0) {
          const heldSeatIdSet = new Set(hold.showSeats.map((ss) => ss.seatId));
          const allMatch =
            seatIds.length === heldSeatIdSet.size &&
            seatIds.every((id) => heldSeatIdSet.has(id));
          if (!allMatch) {
            throw new BadRequestException(
              'Provided seat IDs do not match the held seats for this reservation.',
            );
          }
        }

        // 2. Calculate prices and snapshot items
        const basePriceNum = Number(hold.show.basePrice);
        const bookingItemsData = hold.showSeats.map((ss) => {
          let price = basePriceNum;
          if (ss.seat.seatType === SeatType.PREMIUM) price += 50.0;
          else if (ss.seat.seatType === SeatType.RECLINER) price += 100.0;

          return {
            showSeatId: ss.id,
            seatId: ss.seatId,
            seat: ss.seat,
            priceSnapshot: new Prisma.Decimal(price),
            priceNum: price,
          };
        });

        const totalAmountDecimal = bookingItemsData.reduce(
          (acc, item) => acc.add(item.priceSnapshot),
          new Prisma.Decimal(0),
        );

        // 3. Create the Booking with BookingItems
        const booking = await tx.booking.create({
          data: {
            userId,
            showId,
            status: BookingStatus.PENDING,
            totalAmount: totalAmountDecimal,
            items: {
              create: bookingItemsData.map((item) => ({
                showSeatId: item.showSeatId,
                priceSnapshot: item.priceSnapshot,
              })),
            },
          },
        });

        // 4. Mark the hold as BOOKED (seats remain HELD until payment in Phase 7)
        await tx.seatHold.update({
          where: { id: holdId },
          data: { status: SeatHoldStatus.BOOKED },
        });

        // 5. Build response DTO
        const items: BookingSeatItemDto[] = bookingItemsData.map((item) => ({
          id: item.showSeatId,
          showSeatId: item.showSeatId,
          seatId: item.seatId,
          row: item.seat.row,
          seatNumber: item.seat.seatNumber,
          seatType: item.seat.seatType,
          price: item.priceNum,
        }));

        return {
          id: booking.id,
          userId: booking.userId,
          showId: booking.showId,
          status: booking.status,
          totalAmount: Number(booking.totalAmount),
          createdAt: booking.createdAt,
          updatedAt: booking.updatedAt,
          movie: {
            id: hold.show.movie.id,
            title: hold.show.movie.title,
            duration: hold.show.movie.duration,
          },
          theatre: {
            id: hold.show.screen.theatre.id,
            name: hold.show.screen.theatre.name,
            city: hold.show.screen.theatre.city,
          },
          screen: {
            id: hold.show.screen.id,
            name: hold.show.screen.name,
          },
          show: {
            startTime: hold.show.startTime,
            endTime: hold.show.endTime,
          },
          items,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 10000,
      },
    );
  }

  /**
   * Retrieve all bookings for the authenticated user.
   */
  async getMyBookings(userId: string): Promise<BookingResponseDto[]> {
    const bookings = await this.prisma.booking.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        show: {
          include: {
            movie: true,
            screen: {
              include: { theatre: true },
            },
          },
        },
        items: {
          include: {
            showSeat: {
              include: { seat: true },
            },
          },
        },
      },
    });

    return bookings.map((b) => this.mapBookingToDto(b));
  }

  /**
   * Retrieve a specific booking by ID with ownership enforcement.
   */
  async getBookingById(
    id: string,
    userId: string,
    userRole?: string,
  ): Promise<BookingResponseDto> {
    const booking = await this.prisma.booking.findUnique({
      where: { id },
      include: {
        show: {
          include: {
            movie: true,
            screen: {
              include: { theatre: true },
            },
          },
        },
        items: {
          include: {
            showSeat: {
              include: { seat: true },
            },
          },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException(`Booking with ID "${id}" not found.`);
    }

    if (booking.userId !== userId && userRole !== 'ADMIN') {
      throw new ForbiddenException(
        'You do not have permission to view this booking.',
      );
    }

    return this.mapBookingToDto(booking);
  }

  /**
   * Cancel an existing PENDING booking and release its held seats.
   */
  async cancelBooking(
    id: string,
    userId: string,
    userRole?: string,
  ): Promise<BookingResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id },
        include: {
          show: {
            include: {
              movie: true,
              screen: {
                include: { theatre: true },
              },
            },
          },
          items: {
            include: {
              showSeat: {
                include: { seat: true },
              },
            },
          },
        },
      });

      if (!booking) {
        throw new NotFoundException(`Booking with ID "${id}" not found.`);
      }

      if (booking.userId !== userId && userRole !== 'ADMIN') {
        throw new ForbiddenException(
          'You do not have permission to cancel this booking.',
        );
      }

      if (booking.status !== BookingStatus.PENDING) {
        throw new BadRequestException(
          `Cannot cancel booking with status "${booking.status}". Only PENDING bookings can be cancelled.`,
        );
      }

      // Update booking to CANCELLED
      const updatedBooking = await tx.booking.update({
        where: { id },
        data: { status: BookingStatus.CANCELLED },
        include: {
          show: {
            include: {
              movie: true,
              screen: {
                include: { theatre: true },
              },
            },
          },
          items: {
            include: {
              showSeat: {
                include: { seat: true },
              },
            },
          },
        },
      });

      // Safely release the held seats
      const showSeatIds = booking.items.map((i) => i.showSeatId);
      if (showSeatIds.length > 0) {
        await tx.showSeat.updateMany({
          where: { id: { in: showSeatIds } },
          data: {
            status: ShowSeatStatus.AVAILABLE,
            holdExpiresAt: null,
            holdId: null,
            heldByUserId: null,
          },
        });
      }

      return this.mapBookingToDto(updatedBooking);
    });
  }

  private mapBookingToDto(booking: any): BookingResponseDto {
    const items: BookingSeatItemDto[] = (booking.items || []).map((i: any) => ({
      id: i.id,
      showSeatId: i.showSeatId,
      seatId: i.showSeat?.seatId || '',
      row: i.showSeat?.seat?.row || '',
      seatNumber: i.showSeat?.seat?.seatNumber || '',
      seatType: i.showSeat?.seat?.seatType || SeatType.REGULAR,
      price: Number(i.priceSnapshot),
    }));

    return {
      id: booking.id,
      userId: booking.userId,
      showId: booking.showId,
      status: booking.status,
      totalAmount: Number(booking.totalAmount),
      createdAt: booking.createdAt,
      updatedAt: booking.updatedAt,
      movie: {
        id: booking.show?.movie?.id || '',
        title: booking.show?.movie?.title || '',
        duration: booking.show?.movie?.duration || 0,
      },
      theatre: {
        id: booking.show?.screen?.theatre?.id || '',
        name: booking.show?.screen?.theatre?.name || '',
        city: booking.show?.screen?.theatre?.city || '',
      },
      screen: {
        id: booking.show?.screen?.id || '',
        name: booking.show?.screen?.name || '',
      },
      show: {
        startTime: booking.show?.startTime || new Date(),
        endTime: booking.show?.endTime || new Date(),
      },
      items,
    };
  }
}
