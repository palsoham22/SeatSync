import { QueryHandler, IQueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '@seatsync/database';
import { GetUserBookingsQuery } from '../queries/get-user-bookings.query';
import { BookingResponseDto, BookingSeatItemDto } from '../dto/booking-response.dto';

@QueryHandler(GetUserBookingsQuery)
export class GetUserBookingsHandler
  implements IQueryHandler<GetUserBookingsQuery, BookingResponseDto[]>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: GetUserBookingsQuery): Promise<BookingResponseDto[]> {
    const { userId } = query;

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

    return bookings.map((booking) => {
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
    });
  }
}
