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
   * Create booking through Booking Service proxy or fallback to direct DB transaction.
   */
  async createBooking(
    dto: CreateBookingDto,
    userId: string,
    idempotencyKey?: string,
  ): Promise<BookingResponseDto> {
    const bookingUrl = process.env.BOOKING_SERVICE_URL;

    if (bookingUrl && !process.env.DISABLE_BOOKING_PROXY) {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'x-user-id': userId,
        };
        if (idempotencyKey) {
          headers['idempotency-key'] = idempotencyKey;
        }

        const res = await fetch(`${bookingUrl}/bookings`, {
          method: 'POST',
          headers,
          body: JSON.stringify(dto),
          signal: AbortSignal.timeout(6000),
        });

        const data = await res.json().catch(() => null);

        if (res.ok) {
          return data;
        }

        if (res.status === 400) throw new BadRequestException(data?.message || 'Invalid booking request');
        if (res.status === 403) throw new ForbiddenException(data?.message || 'Forbidden');
        if (res.status === 404) throw new NotFoundException(data?.message || 'Not found');
        if (res.status === 409) throw new ConflictException(data?.message || 'Conflict');

        this.logger.warn(`Booking microservice returned status ${res.status}: ${JSON.stringify(data)}; falling back to local DB transaction.`);
      } catch (err: any) {
        if (
          err instanceof BadRequestException ||
          err instanceof ForbiddenException ||
          err instanceof NotFoundException ||
          err instanceof ConflictException
        ) {
          throw err;
        }
        this.logger.warn(`Booking microservice unreachable (${err.message}); falling back to local DB transaction.`);
      }
    }

    return this.createBookingDirect(dto, userId);
  }

  /**
   * Get authenticated user's bookings.
   */
  async getMyBookings(userId: string): Promise<BookingResponseDto[]> {
    const bookingUrl = process.env.BOOKING_SERVICE_URL;

    if (bookingUrl && !process.env.DISABLE_BOOKING_PROXY) {
      try {
        const res = await fetch(`${bookingUrl}/bookings/me`, {
          headers: { 'x-user-id': userId },
          signal: AbortSignal.timeout(3000),
        });
        if (res.ok) return await res.json();
      } catch (err: any) {
        this.logger.warn(`Booking microservice unreachable (${err.message}); falling back to local DB.`);
      }
    }

    return this.getMyBookingsDirect(userId);
  }

  /**
   * Get booking details by ID with ownership enforcement.
   */
  async getBookingById(
    id: string,
    userId: string,
    role?: string,
  ): Promise<BookingResponseDto> {
    const bookingUrl = process.env.BOOKING_SERVICE_URL;

    if (bookingUrl && !process.env.DISABLE_BOOKING_PROXY) {
      try {
        const res = await fetch(`${bookingUrl}/bookings/${id}`, {
          headers: {
            'x-user-id': userId,
            'x-user-role': role || '',
          },
          signal: AbortSignal.timeout(3000),
        });
        const data = await res.json().catch(() => null);
        if (res.ok) return data;
        if (res.status === 403) throw new ForbiddenException(data?.message);
        if (res.status === 404) throw new NotFoundException(data?.message);
      } catch (err: any) {
        if (err instanceof ForbiddenException || err instanceof NotFoundException) throw err;
        this.logger.warn(`Booking microservice unreachable (${err.message}); falling back to local DB.`);
      }
    }

    return this.getBookingByIdDirect(id, userId, role);
  }

  /**
   * Cancel booking and release held seats.
   */
  async cancelBooking(
    id: string,
    userId: string,
    role?: string,
  ): Promise<BookingResponseDto> {
    const bookingUrl = process.env.BOOKING_SERVICE_URL;

    if (bookingUrl && !process.env.DISABLE_BOOKING_PROXY) {
      try {
        const res = await fetch(`${bookingUrl}/bookings/${id}/cancel`, {
          method: 'POST',
          headers: {
            'x-user-id': userId,
            'x-user-role': role || '',
          },
          signal: AbortSignal.timeout(3000),
        });
        const data = await res.json().catch(() => null);
        if (res.ok) return data;
        if (res.status === 400) throw new BadRequestException(data?.message);
        if (res.status === 403) throw new ForbiddenException(data?.message);
        if (res.status === 404) throw new NotFoundException(data?.message);
      } catch (err: any) {
        if (
          err instanceof BadRequestException ||
          err instanceof ForbiddenException ||
          err instanceof NotFoundException
        ) {
          throw err;
        }
        this.logger.warn(`Booking microservice unreachable (${err.message}); falling back to local DB transaction.`);
      }
    }

    return this.cancelBookingDirect(id, userId, role);
  }

  // --- Direct DB Fallback Implementations ---

  private async createBookingDirect(
    dto: CreateBookingDto,
    userId: string,
  ): Promise<BookingResponseDto> {
    const { holdId, showId, seatIds } = dto;

    return this.prisma.$transaction(
      async (tx) => {
        const hold = await tx.seatHold.findUnique({
          where: { id: holdId },
          include: {
            show: {
              include: {
                movie: true,
                screen: { include: { theatre: true } },
              },
            },
            showSeats: {
              include: { seat: true },
            },
          },
        });

        if (!hold) {
          throw new NotFoundException(`Hold with ID "${holdId}" not found.`);
        }

        if (hold.userId !== userId) {
          throw new ForbiddenException('You do not have permission to book this hold.');
        }

        if (hold.showId !== showId) {
          throw new BadRequestException('Hold does not match the requested show ID.');
        }

        if (hold.status !== SeatHoldStatus.ACTIVE) {
          throw new ConflictException(`Cannot book hold with status "${hold.status}". Hold is no longer active.`);
        }

        const now = new Date();
        if (new Date(hold.expiresAt) <= now) {
          throw new ConflictException('Seat hold has expired. Please reserve your seats again.');
        }

        if (!hold.showSeats || hold.showSeats.length === 0) {
          throw new BadRequestException('No seats are associated with this hold.');
        }

        if (seatIds && seatIds.length > 0) {
          const heldSeatIdSet = new Set(hold.showSeats.map((ss) => ss.seatId));
          const allMatch =
            seatIds.length === heldSeatIdSet.size &&
            seatIds.every((id) => heldSeatIdSet.has(id));
          if (!allMatch) {
            throw new BadRequestException('Provided seat IDs do not match the held seats for this reservation.');
          }
        }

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

        const booking = await tx.booking.create({
          data: {
            userId,
            showId,
            holdId,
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

        await tx.seatHold.update({
          where: { id: holdId },
          data: { status: SeatHoldStatus.BOOKED },
        });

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

  private async getMyBookingsDirect(userId: string): Promise<BookingResponseDto[]> {
    const bookings = await this.prisma.booking.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        show: {
          include: {
            movie: true,
            screen: { include: { theatre: true } },
          },
        },
        items: {
          include: {
            showSeat: { include: { seat: true } },
          },
        },
      },
    });

    return bookings.map((b) => this.mapBookingToDto(b));
  }

  private async getBookingByIdDirect(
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
            screen: { include: { theatre: true } },
          },
        },
        items: {
          include: {
            showSeat: { include: { seat: true } },
          },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException(`Booking with ID "${id}" not found.`);
    }

    if (booking.userId !== userId && userRole !== 'ADMIN') {
      throw new ForbiddenException('You do not have permission to view this booking.');
    }

    return this.mapBookingToDto(booking);
  }

  private async cancelBookingDirect(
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
              screen: { include: { theatre: true } },
            },
          },
          items: {
            include: {
              showSeat: { include: { seat: true } },
            },
          },
        },
      });

      if (!booking) {
        throw new NotFoundException(`Booking with ID "${id}" not found.`);
      }

      if (booking.userId !== userId && userRole !== 'ADMIN') {
        throw new ForbiddenException('You do not have permission to cancel this booking.');
      }

      if (booking.status !== BookingStatus.PENDING) {
        throw new BadRequestException(
          `Cannot cancel booking with status "${booking.status}". Only PENDING bookings can be cancelled.`,
        );
      }

      const updatedBooking = await tx.booking.update({
        where: { id },
        data: { status: BookingStatus.CANCELLED },
        include: {
          show: {
            include: {
              movie: true,
              screen: { include: { theatre: true } },
            },
          },
          items: {
            include: {
              showSeat: { include: { seat: true } },
            },
          },
        },
      });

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
