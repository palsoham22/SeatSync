import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Headers,
  BadRequestException,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { CreateBookingDto } from './dto/create-booking.dto';
import { BookingResponseDto } from './dto/booking-response.dto';
import { CreateBookingCommand } from './commands/create-booking.command';
import { CancelBookingCommand } from './commands/cancel-booking.command';
import { InitiatePaymentCommand } from './commands/initiate-payment.command';
import { GetBookingByIdQuery } from './queries/get-booking-by-id.query';
import { GetUserBookingsQuery } from './queries/get-user-bookings.query';
import { GetBookingPaymentsQuery } from './queries/get-booking-payments.query';
import { InitiatePaymentDto } from '../payments/dto/initiate-payment.dto';
import { PaymentResponseDto } from '../payments/dto/payment-response.dto';

@Controller('bookings')
export class BookingsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post()
  async createBooking(
    @Body() dto: CreateBookingDto,
    @Headers('x-user-id') headerUserId?: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<BookingResponseDto> {
    const userId = headerUserId;
    if (!userId) {
      throw new BadRequestException('User ID header (x-user-id) is required.');
    }
    return this.commandBus.execute(
      new CreateBookingCommand(dto, userId, idempotencyKey),
    );
  }

  @Get('me')
  async getMyBookings(
    @Headers('x-user-id') headerUserId?: string,
  ): Promise<BookingResponseDto[]> {
    const userId = headerUserId;
    if (!userId) {
      throw new BadRequestException('User ID header (x-user-id) is required.');
    }
    return this.queryBus.execute(new GetUserBookingsQuery(userId));
  }

  @Get(':id')
  async getBookingById(
    @Param('id') id: string,
    @Headers('x-user-id') headerUserId?: string,
    @Headers('x-user-role') headerUserRole?: string,
  ): Promise<BookingResponseDto> {
    const userId = headerUserId;
    if (!userId) {
      throw new BadRequestException('User ID header (x-user-id) is required.');
    }
    const isAdmin = headerUserRole === 'ADMIN';
    return this.queryBus.execute(new GetBookingByIdQuery(id, userId, isAdmin));
  }

  @Post(':id/cancel')
  async cancelBooking(
    @Param('id') id: string,
    @Headers('x-user-id') headerUserId?: string,
    @Headers('x-user-role') headerUserRole?: string,
  ): Promise<{ message: string; bookingId: string }> {
    const userId = headerUserId;
    if (!userId) {
      throw new BadRequestException('User ID header (x-user-id) is required.');
    }
    const isAdmin = headerUserRole === 'ADMIN';
    return this.commandBus.execute(
      new CancelBookingCommand(id, userId, isAdmin),
    );
  }

  @Post(':bookingId/payments')
  async initiatePayment(
    @Param('bookingId') bookingId: string,
    @Body() dto: InitiatePaymentDto,
    @Headers('x-user-id') headerUserId?: string,
    @Headers('idempotency-key') idempotencyKey?: string,
    @Headers('x-simulate-payment') simulateHeader?: string,
  ): Promise<PaymentResponseDto> {
    const userId = headerUserId;
    if (!userId) {
      throw new BadRequestException('User ID header (x-user-id) is required.');
    }

    // Merge simulation header if provided
    if (simulateHeader && !dto.simulationScenario) {
      dto.simulationScenario = simulateHeader as any;
    }

    return this.commandBus.execute(
      new InitiatePaymentCommand(bookingId, userId, dto, idempotencyKey),
    );
  }

  @Get(':bookingId/payments')
  async getBookingPayments(
    @Param('bookingId') bookingId: string,
    @Headers('x-user-id') headerUserId?: string,
    @Headers('x-user-role') headerUserRole?: string,
  ): Promise<PaymentResponseDto[]> {
    const userId = headerUserId;
    if (!userId) {
      throw new BadRequestException('User ID header (x-user-id) is required.');
    }
    const isAdmin = headerUserRole === 'ADMIN';
    return this.queryBus.execute(
      new GetBookingPaymentsQuery(bookingId, userId, isAdmin),
    );
  }
}
