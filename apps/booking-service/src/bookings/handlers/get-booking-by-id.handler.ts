import { QueryHandler, IQueryHandler } from '@nestjs/cqrs';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '@seatsync/database';
import { GetBookingByIdQuery } from '../queries/get-booking-by-id.query';
import { BookingResponseDto, BookingSeatItemDto } from '../dto/booking-response.dto';

@QueryHandler(GetBookingByIdQuery)
export class GetBookingByIdHandler
  implements IQueryHandler<GetBookingByIdQuery, BookingResponseDto>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: GetBookingByIdQuery): Promise<BookingResponseDto> {
    const { bookingId, userId, isAdmin } = query;

    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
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
      throw new NotFoundException(`Booking with ID "${bookingId}" not found.`);
    }

    if (!isAdmin && booking.userId !== userId) {
      throw new ForbiddenException('You do not have permission to view this booking.');
    }

    const items: BookingSeatItemDto[] = booking.items.map((item) => ({
      id: item.showSeat.id,
      showSeatId: item.showSeat.id,
      seatId: item.showSeat.seatId,
      row: item.showSeat.seat.row,
      seatNumber: item.showSeat.seat.seatNumber,
      seatType: item.showSeat.seat.seatType,
      price: Number(item.priceSnapshot),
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
        id: booking.show.movie.id,
        title: booking.show.movie.title,
        duration: booking.show.movie.duration,
      },
      theatre: {
        id: booking.show.screen.theatre.id,
        name: booking.show.screen.theatre.name,
        city: booking.show.screen.theatre.city,
      },
      screen: {
        id: booking.show.screen.id,
        name: booking.show.screen.name,
      },
      show: {
        startTime: booking.show.startTime,
        endTime: booking.show.endTime,
      },
      items,
    };
  }
}
