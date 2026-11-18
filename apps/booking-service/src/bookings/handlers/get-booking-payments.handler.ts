import { QueryHandler, IQueryHandler } from '@nestjs/cqrs';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '@seatsync/database';
import { GetBookingPaymentsQuery } from '../queries/get-booking-payments.query';
import { PaymentResponseDto } from '../../payments/dto/payment-response.dto';

@QueryHandler(GetBookingPaymentsQuery)
export class GetBookingPaymentsHandler
  implements IQueryHandler<GetBookingPaymentsQuery, PaymentResponseDto[]>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: GetBookingPaymentsQuery): Promise<PaymentResponseDto[]> {
    const { bookingId, userId, isAdmin } = query;

    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        payments: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException(`Booking with ID "${bookingId}" not found.`);
    }

    if (!isAdmin && booking.userId !== userId) {
      throw new ForbiddenException(
        'You do not have permission to view payments for this booking.',
      );
    }

    return booking.payments.map((payment) => ({
      id: payment.id,
      bookingId: payment.bookingId,
      amount: Number(payment.amount),
      status: payment.status,
      method: payment.method,
      provider: payment.provider,
      providerTransactionId: payment.providerTransactionId,
      errorMessage: payment.errorMessage,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
    }));
  }
}
