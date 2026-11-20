import {
  CommandHandler,
  ICommandHandler,
} from '@nestjs/cqrs';
import {
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import {
  PrismaService,
  Prisma,
  BookingStatus,
  SeatHoldStatus,
  SeatType,
} from '@seatsync/database';
import { InventoryGrpcService } from '../../grpc/inventory-grpc.service';
import { IdempotencyService } from '../../idempotency/idempotency.service';
import { CreateBookingCommand } from '../commands/create-booking.command';
import { BookingResponseDto, BookingSeatItemDto } from '../dto/booking-response.dto';

@CommandHandler(CreateBookingCommand)
export class CreateBookingHandler
  implements ICommandHandler<CreateBookingCommand, BookingResponseDto>
{
  private readonly logger = new Logger(CreateBookingHandler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryGrpc: InventoryGrpcService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async execute(command: CreateBookingCommand): Promise<BookingResponseDto> {
    const { dto, userId, idempotencyKey } = command;

    const result = await this.idempotency.runIdempotent(
      idempotencyKey,
      userId,
      'CREATE_BOOKING',
      dto,
      async () => {
        return this.createBookingInternal(dto, userId);
      },
    );

    return result.data;
  }

  private async createBookingInternal(
    dto: import('../dto/create-booking.dto').CreateBookingDto,
    userId: string,
  ): Promise<BookingResponseDto> {
    const { holdId, showId, seatIds } = dto;

    // 1. Validate hold via gRPC with Inventory Service (with local DB fallback)
    let holdValidation: {
      is_valid: boolean;
      hold_id: string;
      show_id: string;
      user_id: string;
      status: string;
      expires_at: string;
      total_amount?: number;
      seat_ids: string[];
      seats?: any[];
      error_message: string;
    };

    try {
      holdValidation = await this.inventoryGrpc.validateHold(holdId, userId);
    } catch (grpcErr: any) {
      this.logger.warn(
        `[CreateBooking] gRPC validateHold unavailable (${grpcErr.message}); falling back to local DB validation.`,
      );
      const hold = await this.prisma.seatHold.findUnique({
        where: { id: holdId },
        include: { showSeats: true },
      });
      if (!hold) {
        throw new NotFoundException(`Hold with ID "${holdId}" not found.`);
      }
      if (hold.userId !== userId) {
        throw new ForbiddenException('You do not have permission to book this hold.');
      }
      if (hold.status !== SeatHoldStatus.ACTIVE || new Date(hold.expiresAt) <= new Date()) {
        throw new ConflictException('Seat hold has expired. Please reserve your seats again.');
      }
      holdValidation = {
        is_valid: true,
        hold_id: hold.id,
        show_id: hold.showId,
        user_id: hold.userId,
        status: hold.status,
        expires_at: hold.expiresAt.toISOString(),
        total_amount: 0,
        seat_ids: hold.showSeats.map((s) => s.seatId),
        seats: [],
        error_message: '',
      };
    }

    if (!holdValidation.is_valid) {
      if (holdValidation.error_message.includes('not found')) {
        throw new NotFoundException(`Hold with ID "${holdId}" not found.`);
      }
      if (holdValidation.error_message.includes('not the owner')) {
        throw new ForbiddenException('You do not have permission to book this hold.');
      }
      if (holdValidation.error_message.includes('expired')) {
        throw new ConflictException('Seat hold has expired. Please reserve your seats again.');
      }
      throw new ConflictException(holdValidation.error_message || 'Hold is invalid.');
    }

    if (holdValidation.show_id !== showId) {
      throw new BadRequestException('Hold does not match the requested show ID.');
    }

    // 2. Fetch full show metadata & seats for price snapshotting
    return this.prisma.$transaction(async (tx) => {
      const show = await tx.show.findUnique({
        where: { id: showId },
        include: {
          movie: true,
          screen: {
            include: { theatre: true },
          },
        },
      });

      if (!show) {
        throw new NotFoundException(`Show with ID "${showId}" not found.`);
      }

      const showSeats = await tx.showSeat.findMany({
        where: { holdId },
        include: { seat: true },
      });

      if (!showSeats || showSeats.length === 0) {
        throw new BadRequestException('No seats are associated with this hold.');
      }

      if (seatIds && seatIds.length > 0) {
        const heldSeatIdSet = new Set(showSeats.map((ss) => ss.seatId));
        const allMatch =
          seatIds.length === heldSeatIdSet.size &&
          seatIds.every((id) => heldSeatIdSet.has(id));
        if (!allMatch) {
          throw new BadRequestException(
            'Provided seat IDs do not match the held seats for this reservation.',
          );
        }
      }

      // Calculate price snapshot
      const basePriceNum = Number(show.basePrice);
      const bookingItemsData = showSeats.map((ss) => {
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

      // 3. Create Booking with PENDING status and holdId reference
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

      // 4. Mark SeatHold as BOOKED (seats remain HELD until successful payment)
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
          id: show.movie.id,
          title: show.movie.title,
          duration: show.movie.duration,
        },
        theatre: {
          id: show.screen.theatre.id,
          name: show.screen.theatre.name,
          city: show.screen.theatre.city,
        },
        screen: {
          id: show.screen.id,
          name: show.screen.name,
        },
        show: {
          startTime: show.startTime,
          endTime: show.endTime,
        },
        items,
      };
    });
  }
}
