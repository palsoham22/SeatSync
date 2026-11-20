import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { NotFoundException, ConflictException, Logger } from '@nestjs/common';
import {
  PrismaService,
  PaymentStatus,
  BookingStatus,
  ShowSeatStatus,
  SeatHoldStatus,
} from '@seatsync/database';
import { InventoryGrpcService } from '../../grpc/inventory-grpc.service';
import { PaymentSimulatorService } from '../../payments/payment-simulator.service';
import { ProcessPaymentCommand } from '../commands/process-payment.command';
import { PaymentResponseDto } from '../../payments/dto/payment-response.dto';

@CommandHandler(ProcessPaymentCommand)
export class ProcessPaymentHandler
  implements ICommandHandler<ProcessPaymentCommand, PaymentResponseDto>
{
  private readonly logger = new Logger(ProcessPaymentHandler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryGrpc: InventoryGrpcService,
    private readonly paymentSimulator: PaymentSimulatorService,
  ) {}

  async execute(command: ProcessPaymentCommand): Promise<PaymentResponseDto> {
    const { paymentId, simulationScenario } = command;

    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { booking: true },
    });

    if (!payment) {
      throw new NotFoundException(`Payment with ID "${paymentId}" not found.`);
    }

    if (payment.status !== PaymentStatus.PENDING) {
      throw new ConflictException(
        `Payment is already in final state "${payment.status}".`,
      );
    }

    const simResult = await this.paymentSimulator.processPayment(
      Number(payment.amount),
      payment.method,
      simulationScenario,
    );

    if (simResult.status === PaymentStatus.SUCCESS) {
      if (payment.booking.holdId) {
        try {
          await this.inventoryGrpc.confirmHold(
            payment.booking.holdId,
            payment.booking.userId,
            payment.bookingId,
          );
        } catch (grpcErr: any) {
          this.logger.warn(
            `[ProcessPayment] gRPC confirmHold failed (${grpcErr.message}); falling back to local DB confirmation.`,
          );
          if (this.prisma?.showSeat && this.prisma?.seatHold) {
            await this.prisma.$transaction(async (tx) => {
              if (tx.showSeat) {
                await tx.showSeat.updateMany({
                  where: { holdId: payment.booking.holdId },
                  data: {
                    status: ShowSeatStatus.CONFIRMED,
                    holdExpiresAt: null,
                  },
                });
              }
              if (tx.seatHold) {
                await tx.seatHold.update({
                  where: { id: payment.booking.holdId },
                  data: { status: SeatHoldStatus.BOOKED },
                });
              }
            });
          }
        }
      }

      await this.prisma.$transaction([
        this.prisma.payment.update({
          where: { id: paymentId },
          data: {
            status: PaymentStatus.SUCCESS,
            providerTransactionId: simResult.providerTransactionId,
            errorMessage: null,
          },
        }),
        this.prisma.booking.update({
          where: { id: payment.bookingId },
          data: { status: BookingStatus.CONFIRMED },
        }),
      ]);

      return {
        id: payment.id,
        bookingId: payment.bookingId,
        amount: Number(payment.amount),
        status: PaymentStatus.SUCCESS,
        method: payment.method,
        provider: payment.provider,
        providerTransactionId: simResult.providerTransactionId,
        errorMessage: null,
        createdAt: payment.createdAt,
        updatedAt: new Date(),
      };
    } else if (simResult.status === PaymentStatus.FAILED) {
      if (payment.booking.holdId) {
        await this.inventoryGrpc.releaseHold(
          payment.booking.holdId,
          payment.booking.userId,
          'PAYMENT_FAILED',
        );
      }

      const updated = await this.prisma.payment.update({
        where: { id: paymentId },
        data: {
          status: PaymentStatus.FAILED,
          providerTransactionId: simResult.providerTransactionId,
          errorMessage: simResult.errorMessage,
        },
      });

      await this.prisma.booking.update({
        where: { id: payment.bookingId },
        data: { status: BookingStatus.PAYMENT_FAILED },
      });

      return {
        id: updated.id,
        bookingId: updated.bookingId,
        amount: Number(updated.amount),
        status: PaymentStatus.FAILED,
        method: updated.method,
        provider: updated.provider,
        providerTransactionId: updated.providerTransactionId,
        errorMessage: updated.errorMessage,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      };
    }

    return {
      id: payment.id,
      bookingId: payment.bookingId,
      amount: Number(payment.amount),
      status: PaymentStatus.PENDING,
      method: payment.method,
      provider: payment.provider,
      providerTransactionId: simResult.providerTransactionId,
      errorMessage: simResult.errorMessage,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
    };
  }
}
