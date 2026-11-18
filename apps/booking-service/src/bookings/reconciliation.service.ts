import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaService, PaymentStatus, BookingStatus } from '@seatsync/database';
import { InventoryGrpcService } from '../grpc/inventory-grpc.service';

@Injectable()
export class ReconciliationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReconciliationService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryGrpc: InventoryGrpcService,
  ) {}

  onModuleInit() {
    // Run reconciliation sweep every 45 seconds in background
    this.timer = setInterval(() => {
      this.reconcilePendingPayments().catch((err) => {
        this.logger.error(`Error during payment reconciliation sweep: ${err.message}`);
      });
    }, 45000);
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  /**
   * Scan and reconcile payments stuck in PENDING status.
   */
  async reconcilePendingPayments(): Promise<{ reconciledCount: number }> {
    const threshold = new Date(Date.now() - 30 * 1000); // Pending for > 30s

    const stuckPayments = await this.prisma.payment.findMany({
      where: {
        status: PaymentStatus.PENDING,
        createdAt: { lte: threshold },
      },
      include: {
        booking: true,
      },
      take: 50,
    });

    if (stuckPayments.length === 0) {
      return { reconciledCount: 0 };
    }

    this.logger.log(
      `[Reconciliation] Found ${stuckPayments.length} pending payments eligible for reconciliation.`,
    );

    let reconciledCount = 0;

    for (const payment of stuckPayments) {
      try {
        const { booking } = payment;
        if (!booking || !booking.holdId) continue;

        const holdStatus = await this.inventoryGrpc.getHoldStatus(booking.holdId);

        if (holdStatus.status === 'BOOKED' || holdStatus.status === 'CONFIRMED') {
          // Inventory is confirmed! Finalize payment as SUCCESS and booking as CONFIRMED.
          await this.prisma.$transaction([
            this.prisma.payment.update({
              where: { id: payment.id },
              data: {
                status: PaymentStatus.SUCCESS,
                errorMessage: null,
              },
            }),
            this.prisma.booking.update({
              where: { id: booking.id },
              data: { status: BookingStatus.CONFIRMED },
            }),
          ]);

          this.logger.log(
            `[Reconciliation] Payment "${payment.id}" for booking "${booking.id}" reconciled to SUCCESS/CONFIRMED.`,
          );
          reconciledCount++;
        } else if (
          holdStatus.status === 'EXPIRED' ||
          holdStatus.status === 'RELEASED' ||
          holdStatus.status === 'NOT_FOUND'
        ) {
          // Inventory is expired or released! Mark payment as FAILED and booking as PAYMENT_FAILED.
          await this.prisma.$transaction([
            this.prisma.payment.update({
              where: { id: payment.id },
              data: {
                status: PaymentStatus.FAILED,
                errorMessage: `Reconciled: inventory hold is ${holdStatus.status}.`,
              },
            }),
            this.prisma.booking.update({
              where: { id: booking.id },
              data: { status: BookingStatus.PAYMENT_FAILED },
            }),
          ]);

          this.logger.log(
            `[Reconciliation] Payment "${payment.id}" for booking "${booking.id}" reconciled to FAILED.`,
          );
          reconciledCount++;
        }
      } catch (err: any) {
        this.logger.warn(
          `[Reconciliation] Could not reconcile payment "${payment.id}": ${err.message}`,
        );
      }
    }

    return { reconciledCount };
  }
}
