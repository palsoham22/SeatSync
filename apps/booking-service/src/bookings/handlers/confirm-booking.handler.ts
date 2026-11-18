import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService, BookingStatus, PaymentStatus } from '@seatsync/database';
import { ConfirmBookingCommand } from '../commands/confirm-booking.command';

@CommandHandler(ConfirmBookingCommand)
export class ConfirmBookingHandler
  implements ICommandHandler<ConfirmBookingCommand, { success: boolean; bookingId: string }>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    command: ConfirmBookingCommand,
  ): Promise<{ success: boolean; bookingId: string }> {
    const { bookingId, paymentId } = command;

    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });

    if (!booking) {
      throw new NotFoundException(`Booking with ID "${bookingId}" not found.`);
    }

    if (booking.status === BookingStatus.CONFIRMED) {
      return { success: true, bookingId };
    }

    if (booking.status !== BookingStatus.PENDING) {
      throw new ConflictException(
        `Cannot confirm booking with status "${booking.status}".`,
      );
    }

    await this.prisma.$transaction([
      this.prisma.booking.update({
        where: { id: bookingId },
        data: { status: BookingStatus.CONFIRMED },
      }),
      this.prisma.payment.update({
        where: { id: paymentId },
        data: { status: PaymentStatus.SUCCESS },
      }),
    ]);

    return { success: true, bookingId };
  }
}
