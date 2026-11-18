import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { DatabaseModule } from '../database/database.module';
import { InventoryGrpcModule } from '../grpc/inventory-grpc.module';
import { IdempotencyModule } from '../idempotency/idempotency.module';
import { BookingsController } from './bookings.controller';
import { PaymentsController } from '../payments/payments.controller';
import { BookingsService } from './bookings.service';
import { PaymentSimulatorService } from '../payments/payment-simulator.service';
import { ReconciliationService } from './reconciliation.service';

// Command Handlers
import { CreateBookingHandler } from './handlers/create-booking.handler';
import { CancelBookingHandler } from './handlers/cancel-booking.handler';
import { InitiatePaymentHandler } from './handlers/initiate-payment.handler';
import { ProcessPaymentHandler } from './handlers/process-payment.handler';
import { ConfirmBookingHandler } from './handlers/confirm-booking.handler';

// Query Handlers
import { GetBookingByIdHandler } from './handlers/get-booking-by-id.handler';
import { GetUserBookingsHandler } from './handlers/get-user-bookings.handler';
import { GetPaymentByIdHandler } from './handlers/get-payment-by-id.handler';
import { GetBookingPaymentsHandler } from './handlers/get-booking-payments.handler';

export const CommandHandlers = [
  CreateBookingHandler,
  CancelBookingHandler,
  InitiatePaymentHandler,
  ProcessPaymentHandler,
  ConfirmBookingHandler,
];

export const QueryHandlers = [
  GetBookingByIdHandler,
  GetUserBookingsHandler,
  GetPaymentByIdHandler,
  GetBookingPaymentsHandler,
];

@Module({
  imports: [
    CqrsModule,
    DatabaseModule,
    InventoryGrpcModule,
    IdempotencyModule,
  ],
  controllers: [BookingsController, PaymentsController],
  providers: [
    BookingsService,
    PaymentSimulatorService,
    ReconciliationService,
    ...CommandHandlers,
    ...QueryHandlers,
  ],
  exports: [
    BookingsService,
    PaymentSimulatorService,
    ReconciliationService,
    CqrsModule,
  ],
})
export class BookingsModule {}
