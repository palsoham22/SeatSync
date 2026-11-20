import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService, PaymentStatus, PaymentMethod } from '@seatsync/database';
import { InitiatePaymentDto } from './dto/initiate-payment.dto';
import { PaymentResponseDto } from './dto/payment-response.dto';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly bookingServiceUrl =
    process.env.BOOKING_SERVICE_URL || 'http://localhost:3002';

  constructor(private readonly prisma: PrismaService) {}

  async initiatePayment(
    bookingId: string,
    userId: string,
    dto: InitiatePaymentDto,
    idempotencyKey?: string,
  ): Promise<PaymentResponseDto> {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-user-id': userId,
      };
      if (idempotencyKey) {
        headers['idempotency-key'] = idempotencyKey;
      }
      if (dto.simulationScenario) {
        headers['x-simulate-payment'] = dto.simulationScenario;
      }

      const res = await fetch(
        `${this.bookingServiceUrl}/bookings/${bookingId}/payments`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify(dto),
          signal: AbortSignal.timeout(8000),
        },
      );

      const json = await res.json();
      if (!res.ok) {
        this.handleErrorStatus(res.status, json.message || 'Payment failed.');
      }

      return json;
    } catch (err: any) {
      if (
        err instanceof NotFoundException ||
        err instanceof ForbiddenException ||
        err instanceof ConflictException ||
        err instanceof BadRequestException
      ) {
        throw err;
      }

      this.logger.warn(
        `Booking microservice unreachable (${err.message}); falling back to local database query.`,
      );

      // Local fallback for resilience
      const booking = await this.prisma.booking.findUnique({
        where: { id: bookingId },
        include: { payments: true },
      });

      if (!booking) {
        throw new NotFoundException(`Booking with ID "${bookingId}" not found.`);
      }

      if (booking.userId !== userId) {
        throw new ForbiddenException('You do not have permission to pay for this booking.');
      }

      if (booking.status === 'CONFIRMED') {
        throw new ConflictException('Booking is already confirmed.');
      }

      const existingSuccess = booking.payments.find(
        (p) => p.status === PaymentStatus.SUCCESS,
      );
      if (existingSuccess) {
        throw new ConflictException('A successful payment has already been made for this booking.');
      }

      const payment = await this.prisma.payment.create({
        data: {
          bookingId: booking.id,
          amount: booking.totalAmount,
          status: PaymentStatus.SUCCESS,
          method: dto.method || PaymentMethod.CARD,
          provider: 'SIMULATOR_FALLBACK',
          providerTransactionId: `sim_tx_${Date.now()}`,
          idempotencyKey,
        },
      });

      await this.prisma.booking.update({
        where: { id: booking.id },
        data: { status: 'CONFIRMED' },
      });

      if (booking.holdId) {
        await this.prisma.seatHold.update({
          where: { id: booking.holdId },
          data: { status: 'BOOKED' },
        }).catch(() => {});
        await this.prisma.showSeat.updateMany({
          where: { holdId: booking.holdId },
          data: { status: 'CONFIRMED' },
        }).catch(() => {});
      }

      return {
        id: payment.id,
        bookingId: payment.bookingId,
        amount: Number(payment.amount),
        status: payment.status,
        method: payment.method,
        provider: payment.provider,
        providerTransactionId: payment.providerTransactionId,
        errorMessage: null,
        createdAt: payment.createdAt,
        updatedAt: payment.updatedAt,
      };
    }
  }

  async getPaymentById(
    paymentId: string,
    userId: string,
    role?: string,
  ): Promise<PaymentResponseDto> {
    try {
      const res = await fetch(`${this.bookingServiceUrl}/payments/${paymentId}`, {
        headers: {
          'x-user-id': userId,
          'x-user-role': role || 'USER',
        },
      });

      const json = await res.json();
      if (!res.ok) {
        this.handleErrorStatus(res.status, json.message || 'Payment not found.');
      }

      return json;
    } catch (err: any) {
      if (
        err instanceof NotFoundException ||
        err instanceof ForbiddenException ||
        err instanceof ConflictException ||
        err instanceof BadRequestException
      ) {
        throw err;
      }

      this.logger.warn(
        `Booking microservice unreachable (${err.message}); falling back to local DB.`,
      );

      const payment = await this.prisma.payment.findUnique({
        where: { id: paymentId },
        include: { booking: true },
      });

      if (!payment) {
        throw new NotFoundException(`Payment with ID "${paymentId}" not found.`);
      }

      if (role !== 'ADMIN' && payment.booking.userId !== userId) {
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

  async getBookingPayments(
    bookingId: string,
    userId: string,
    role?: string,
  ): Promise<PaymentResponseDto[]> {
    try {
      const res = await fetch(
        `${this.bookingServiceUrl}/bookings/${bookingId}/payments`,
        {
          headers: {
            'x-user-id': userId,
            'x-user-role': role || 'USER',
          },
        },
      );

      const json = await res.json();
      if (!res.ok) {
        this.handleErrorStatus(res.status, json.message || 'Could not fetch payments.');
      }

      return json;
    } catch (err: any) {
      if (
        err instanceof NotFoundException ||
        err instanceof ForbiddenException ||
        err instanceof ConflictException ||
        err instanceof BadRequestException
      ) {
        throw err;
      }

      this.logger.warn(
        `Booking microservice unreachable (${err.message}); falling back to local DB.`,
      );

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

      if (role !== 'ADMIN' && booking.userId !== userId) {
        throw new ForbiddenException(
          'You do not have permission to view payments for this booking.',
        );
      }

      return booking.payments.map((p) => ({
        id: p.id,
        bookingId: p.bookingId,
        amount: Number(p.amount),
        status: p.status,
        method: p.method,
        provider: p.provider,
        providerTransactionId: p.providerTransactionId,
        errorMessage: p.errorMessage,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      }));
    }
  }

  private handleErrorStatus(status: number, message: string) {
    if (status === 404) throw new NotFoundException(message);
    if (status === 403) throw new ForbiddenException(message);
    if (status === 409) throw new ConflictException(message);
    if (status === 400) throw new BadRequestException(message);
    throw new BadRequestException(message);
  }
}
