import { QueryHandler, IQueryHandler } from '@nestjs/cqrs';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '@seatsync/database';
import { GetPaymentByIdQuery } from '../queries/get-payment-by-id.query';
import { PaymentResponseDto } from '../../payments/dto/payment-response.dto';

@QueryHandler(GetPaymentByIdQuery)
export class GetPaymentByIdHandler
  implements IQueryHandler<GetPaymentByIdQuery, PaymentResponseDto>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: GetPaymentByIdQuery): Promise<PaymentResponseDto> {
    const { paymentId, userId, isAdmin } = query;

    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        booking: true,
      },
    });

    if (!payment) {
      throw new NotFoundException(`Payment with ID "${paymentId}" not found.`);
    }

    if (!isAdmin && payment.booking.userId !== userId) {
      throw new ForbiddenException('You do not have permission to view this payment.');
    }

    return {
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
    };
  }
}
