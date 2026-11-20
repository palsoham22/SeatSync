import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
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
  PaymentStatus,
  PaymentMethod,
  ShowSeatStatus,
  SeatHoldStatus,
} from '@seatsync/database';
import { InventoryGrpcService } from '../../grpc/inventory-grpc.service';
import { IdempotencyService } from '../../idempotency/idempotency.service';
import { PaymentSimulatorService } from '../../payments/payment-simulator.service';
import { InitiatePaymentCommand } from '../commands/initiate-payment.command';
import { PaymentResponseDto } from '../../payments/dto/payment-response.dto';

@CommandHandler(InitiatePaymentCommand)
export class InitiatePaymentHandler
  implements ICommandHandler<InitiatePaymentCommand, PaymentResponseDto>
{
  private readonly logger = new Logger(InitiatePaymentHandler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryGrpc: InventoryGrpcService,
    private readonly idempotency: IdempotencyService,
    private readonly paymentSimulator: PaymentSimulatorService,
  ) {}

  async execute(command: InitiatePaymentCommand): Promise<PaymentResponseDto> {
    const { bookingId, userId, dto, idempotencyKey } = command;

    const result = await this.idempotency.runIdempotent(
      idempotencyKey,
      userId,
      'INITIATE_PAYMENT',
      { bookingId, method: dto.method },
      async () => {
        return this.initiatePaymentInternal(bookingId, userId, dto, idempotencyKey);
      },
    );

    return result.data;
  }

  private async initiatePaymentInternal(
    bookingId: string,
    userId: string,
    dto: import('../../payments/dto/initiate-payment.dto').InitiatePaymentDto,
    idempotencyKey?: string,
  ): Promise<PaymentResponseDto> {
    // 1. Fetch booking
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        payments: true,
      },
    });

    if (!booking) {
      throw new NotFoundException(`Booking with ID "${bookingId}" not found.`);
    }

    if (booking.userId !== userId) {
      throw new ForbiddenException('You do not have permission to pay for this booking.');
    }

    if (booking.status === BookingStatus.CONFIRMED) {
      throw new ConflictException('Booking is already confirmed and paid.');
    }

    if (booking.status === BookingStatus.CANCELLED) {
      throw new BadRequestException('Cannot pay for a cancelled booking.');
    }

    if (booking.status === BookingStatus.EXPIRED) {
      throw new ConflictException('Booking has expired. Please select seats again.');
    }

    // 2. Prevent multiple successful payments
    const hasSuccessfulPayment = booking.payments.some(
      (p) => p.status === PaymentStatus.SUCCESS,
    );
    if (hasSuccessfulPayment) {
      throw new ConflictException('A successful payment has already been completed for this booking.');
    }

    // 3. Amount is strictly calculated from persisted booking total
    const amount = Number(booking.totalAmount);
    const method = dto.method || PaymentMethod.CARD;

    // 4. Persist initial payment record in PENDING status
    const payment = await this.prisma.payment.create({
      data: {
        bookingId: booking.id,
        amount: new Prisma.Decimal(amount),
        status: PaymentStatus.PENDING,
        method,
        provider: 'SIMULATOR',
        idempotencyKey,
      },
    });

    this.logger.log(
      `[Saga] Created payment "${payment.id}" for booking "${bookingId}" (₹${amount}). Initiating simulation...`,
    );

    // 5. Execute simulated payment
    const simResult = await this.paymentSimulator.processPayment(
      amount,
      method,
      dto.simulationScenario,
    );

    // 6. Saga Branching
    if (simResult.status === PaymentStatus.SUCCESS) {
      this.logger.log(
        `[Saga] Payment simulation SUCCESS for payment "${payment.id}". Confirming inventory over gRPC...`,
      );

      let grpcSuccess = false;
      let grpcErrorMessage = '';

      if (booking.holdId) {
        try {
          const confirmRes = await this.inventoryGrpc.confirmHold(
            booking.holdId,
            booking.userId,
            booking.id,
            idempotencyKey,
          );
          grpcSuccess = confirmRes.success;
          grpcErrorMessage = confirmRes.error_message;
        } catch (grpcErr: any) {
          this.logger.warn(
            `[Saga] gRPC inventory confirmation unavailable (${grpcErr.message}); attempting local database confirmation fallback...`,
          );
          let fallbackHandled = false;
          if (this.prisma?.showSeat && this.prisma?.seatHold) {
            try {
              await this.prisma.$transaction(async (tx) => {
                if (tx.showSeat) {
                  await tx.showSeat.updateMany({
                    where: { holdId: booking.holdId },
                    data: {
                      status: ShowSeatStatus.CONFIRMED,
                      holdExpiresAt: null,
                    },
                  });
                }
                if (tx.seatHold) {
                  await tx.seatHold.update({
                    where: { id: booking.holdId },
                    data: { status: SeatHoldStatus.BOOKED },
                  });
                }
              });
              grpcSuccess = true;
              fallbackHandled = true;
            } catch (dbFallbackErr: any) {
              this.logger.error(
                `[Saga] Database fallback confirmation also failed: ${dbFallbackErr.message}`,
              );
            }
          }

          if (!fallbackHandled) {
            // Preserve recoverable state! Do NOT assume failure!
            const updatedPayment = await this.prisma.payment.update({
              where: { id: payment.id },
              data: {
                providerTransactionId: simResult.providerTransactionId,
                errorMessage: `Payment succeeded; inventory confirmation pending: ${grpcErr.message}`,
              },
            });

            return {
              id: updatedPayment.id,
              bookingId: updatedPayment.bookingId,
              amount: Number(updatedPayment.amount),
              status: updatedPayment.status,
              method: updatedPayment.method,
              provider: updatedPayment.provider,
              providerTransactionId: updatedPayment.providerTransactionId,
              errorMessage: updatedPayment.errorMessage,
              createdAt: updatedPayment.createdAt,
              updatedAt: updatedPayment.updatedAt,
            };
          }
        }
      } else {
        grpcSuccess = true;
      }

      if (grpcSuccess) {
        // Both payment and inventory confirmation succeeded! Transition both atomically.
        await this.prisma.$transaction([
          this.prisma.payment.update({
            where: { id: payment.id },
            data: {
              status: PaymentStatus.SUCCESS,
              providerTransactionId: simResult.providerTransactionId,
            },
          }),
          this.prisma.booking.update({
            where: { id: booking.id },
            data: {
              status: BookingStatus.CONFIRMED,
            },
          }),
        ]);

        this.logger.log(
          `[Saga] Booking "${booking.id}" and payment "${payment.id}" successfully CONFIRMED!`,
        );

        return {
          id: payment.id,
          bookingId: payment.bookingId,
          amount,
          status: PaymentStatus.SUCCESS,
          method,
          provider: payment.provider,
          providerTransactionId: simResult.providerTransactionId,
          errorMessage: null,
          createdAt: payment.createdAt,
          updatedAt: new Date(),
        };
      } else {
        // gRPC rejected confirmation
        this.logger.warn(
          `[Saga] Inventory confirmation rejected: ${grpcErrorMessage}. Reverting payment to FAILED.`,
        );

        const updatedPayment = await this.prisma.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.FAILED,
            errorMessage: grpcErrorMessage || 'Inventory confirmation was rejected.',
          },
        });

        await this.prisma.booking.update({
          where: { id: booking.id },
          data: { status: BookingStatus.PAYMENT_FAILED },
        });

        return {
          id: updatedPayment.id,
          bookingId: updatedPayment.bookingId,
          amount,
          status: PaymentStatus.FAILED,
          method,
          provider: payment.provider,
          providerTransactionId: simResult.providerTransactionId,
          errorMessage: updatedPayment.errorMessage,
          createdAt: updatedPayment.createdAt,
          updatedAt: updatedPayment.updatedAt,
        };
      }
    } else if (simResult.status === PaymentStatus.FAILED) {
      this.logger.warn(
        `[Saga] Payment simulation FAILED for payment "${payment.id}": ${simResult.errorMessage}. Compensating hold...`,
      );

      // 1. Mark payment as FAILED
      const updatedPayment = await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.FAILED,
          providerTransactionId: simResult.providerTransactionId,
          errorMessage: simResult.errorMessage,
        },
      });

      // 2. Mark booking as PAYMENT_FAILED
      await this.prisma.booking.update({
        where: { id: booking.id },
        data: { status: BookingStatus.PAYMENT_FAILED },
      });

      // 3. Compensation: Release the hold via gRPC
      if (booking.holdId) {
        try {
          await this.inventoryGrpc.releaseHold(
            booking.holdId,
            booking.userId,
            'PAYMENT_FAILED',
          );
        } catch (releaseErr: any) {
          this.logger.error(
            `[Saga] Failed to release hold during payment compensation: ${releaseErr.message}`,
          );
        }
      }

      return {
        id: updatedPayment.id,
        bookingId: updatedPayment.bookingId,
        amount,
        status: PaymentStatus.FAILED,
        method,
        provider: payment.provider,
        providerTransactionId: simResult.providerTransactionId,
        errorMessage: updatedPayment.errorMessage,
        createdAt: updatedPayment.createdAt,
        updatedAt: updatedPayment.updatedAt,
      };
    } else {
      // PENDING / TIMEOUT state
      this.logger.log(
        `[Saga] Payment "${payment.id}" remains in PENDING status (${simResult.errorMessage}).`,
      );

      const updatedPayment = await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.PENDING,
          providerTransactionId: simResult.providerTransactionId,
          errorMessage: simResult.errorMessage,
        },
      });

      return {
        id: updatedPayment.id,
        bookingId: updatedPayment.bookingId,
        amount,
        status: PaymentStatus.PENDING,
        method,
        provider: payment.provider,
        providerTransactionId: simResult.providerTransactionId,
        errorMessage: updatedPayment.errorMessage,
        createdAt: updatedPayment.createdAt,
        updatedAt: updatedPayment.updatedAt,
      };
    }
  }
}
