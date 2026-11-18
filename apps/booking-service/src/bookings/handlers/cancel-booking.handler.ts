import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import {
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService, BookingStatus } from '@seatsync/database';
import { InventoryGrpcService } from '../../grpc/inventory-grpc.service';
import { CancelBookingCommand } from '../commands/cancel-booking.command';

@CommandHandler(CancelBookingCommand)
export class CancelBookingHandler
  implements ICommandHandler<CancelBookingCommand, { message: string; bookingId: string }>
{
  private readonly logger = new Logger(CancelBookingHandler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryGrpc: InventoryGrpcService,
  ) {}

  async execute(
    command: CancelBookingCommand,
  ): Promise<{ message: string; bookingId: string }> {
    const { bookingId, userId, isAdmin } = command;

    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        items: true,
      },
    });

    if (!booking) {
      throw new NotFoundException(`Booking with ID "${bookingId}" not found.`);
    }

    if (!isAdmin && booking.userId !== userId) {
      throw new ForbiddenException('You do not have permission to cancel this booking.');
    }

    if (
      booking.status !== BookingStatus.PENDING &&
      booking.status !== BookingStatus.PAYMENT_FAILED
    ) {
      throw new BadRequestException(
        `Cannot cancel booking with status "${booking.status}". Only pending or failed payment bookings can be cancelled.`,
      );
    }

    // 1. Update Booking status to CANCELLED
    await this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: BookingStatus.CANCELLED },
    });

    // 2. Release held seats via gRPC
    if (booking.holdId) {
      try {
        await this.inventoryGrpc.releaseHold(
          booking.holdId,
          booking.userId,
          'BOOKING_CANCELLED',
        );
      } catch (err: any) {
        this.logger.warn(
          `Failed to release hold "${booking.holdId}" via gRPC during cancellation: ${err.message}`,
        );
      }
    }

    this.logger.log(`Booking "${bookingId}" cancelled by user "${userId}".`);

    return {
      message: 'Booking successfully cancelled and reserved seats released.',
      bookingId,
    };
  }
}
