import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import {
  PrismaService,
  ShowSeatStatus,
  SeatHoldStatus,
} from '@seatsync/database';

@Injectable()
export class HoldExpirationWorker
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;
  private readonly logger = new Logger(HoldExpirationWorker.name);

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap() {
    const intervalMs =
      Number(process.env.HOLD_EXPIRATION_INTERVAL_MS) || 15000;
    this.timer = setInterval(() => this.cleanupExpiredHolds(), intervalMs);
    this.logger.log(
      `HoldExpirationWorker initialized with ${intervalMs}ms sweep interval.`,
    );
  }

  onApplicationShutdown() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      this.logger.log('HoldExpirationWorker stopped.');
    }
  }

  /**
   * Concurrency-safe cleanup of expired seat holds.
   * Reclaims only seats with status = HELD and holdExpiresAt <= NOW().
   * Updates matching seat_holds to EXPIRED.
   * Safe to execute repeatedly and never modifies CONFIRMED seats.
   */
  async cleanupExpiredHolds(): Promise<{
    releasedSeats: number;
    expiredHolds: number;
  }> {
    if (this.isRunning) {
      return { releasedSeats: 0, expiredHolds: 0 };
    }

    this.isRunning = true;
    try {
      const now = new Date();

      // 1. Release expired show_seats back to AVAILABLE
      const releasedSeats = await this.prisma.showSeat.updateMany({
        where: {
          status: ShowSeatStatus.HELD,
          holdExpiresAt: { lte: now },
        },
        data: {
          status: ShowSeatStatus.AVAILABLE,
          holdExpiresAt: null,
          holdId: null,
          heldByUserId: null,
        },
      });

      // 2. Mark active seat_holds past their expiry as EXPIRED
      const expiredHolds = await this.prisma.seatHold.updateMany({
        where: {
          status: SeatHoldStatus.ACTIVE,
          expiresAt: { lte: now },
        },
        data: {
          status: SeatHoldStatus.EXPIRED,
        },
      });

      if (releasedSeats.count > 0 || expiredHolds.count > 0) {
        this.logger.log(
          `[Cleanup] Released ${releasedSeats.count} expired held seats; marked ${expiredHolds.count} holds as EXPIRED.`,
        );
      }

      return {
        releasedSeats: releasedSeats.count,
        expiredHolds: expiredHolds.count,
      };
    } catch (err) {
      this.logger.error('Error during hold expiration cleanup sweep:', err);
      return { releasedSeats: 0, expiredHolds: 0 };
    } finally {
      this.isRunning = false;
    }
  }
}
