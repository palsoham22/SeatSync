import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import {
  PrismaService,
  Prisma,
  ShowSeatStatus,
  SeatType,
  SeatHoldStatus,
} from '@seatsync/database';
import { CreateHoldDto } from './dto/create-hold.dto';
import { HoldResponseDto, HeldSeatItemDto } from './dto/hold-response.dto';

@Injectable()
export class HoldsService {
  private readonly logger = new Logger(HoldsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create seat hold through Inventory Service proxy or fallback to direct DB transaction.
   */
  async createHold(
    showId: string,
    dto: CreateHoldDto,
    userId: string,
    idempotencyKey?: string,
  ): Promise<HoldResponseDto> {
    const inventoryUrl = process.env.INVENTORY_SERVICE_URL;

    if (inventoryUrl && !process.env.DISABLE_INVENTORY_PROXY) {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'x-user-id': userId,
        };
        if (idempotencyKey) {
          headers['idempotency-key'] = idempotencyKey;
        }

        const res = await fetch(`${inventoryUrl}/inventory/shows/${showId}/holds`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            seatIds: dto.seatIds,
            strategy: dto.strategy,
            userId,
          }),
          signal: AbortSignal.timeout(3000),
        });

        const data = await res.json().catch(() => null);

        if (res.ok) {
          return data;
        }

        if (res.status === 400) {
          throw new BadRequestException(data?.message || 'Invalid hold request');
        }
        if (res.status === 404) {
          throw new NotFoundException(data?.message || 'Show or seat not found');
        }
        if (res.status === 409) {
          throw new ConflictException(data?.message || 'Seat unavailable or concurrent conflict');
        }
        if (res.status === 403) {
          throw new ForbiddenException(data?.message || 'Permission denied');
        }
      } catch (err: any) {
        if (
          err instanceof BadRequestException ||
          err instanceof NotFoundException ||
          err instanceof ConflictException ||
          err instanceof ForbiddenException
        ) {
          throw err;
        }
        this.logger.warn(`Inventory microservice unreachable (${err.message}); falling back to local DB transaction.`);
      }
    }

    return this.createHoldDirect(showId, dto, userId);
  }

  /**
   * Release seat hold through Inventory Service proxy or fallback to direct DB transaction.
   */
  async releaseHold(
    holdId: string,
    userId: string,
  ): Promise<{ message: string; holdId: string }> {
    const inventoryUrl = process.env.INVENTORY_SERVICE_URL;

    if (inventoryUrl && !process.env.DISABLE_INVENTORY_PROXY) {
      try {
        const res = await fetch(`${inventoryUrl}/inventory/holds/${holdId}`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': userId,
          },
          body: JSON.stringify({ userId }),
          signal: AbortSignal.timeout(3000),
        });

        const data = await res.json().catch(() => null);

        if (res.ok) {
          return data;
        }

        if (res.status === 403) {
          throw new ForbiddenException(data?.message || 'You do not own this hold');
        }
        if (res.status === 404) {
          throw new NotFoundException(data?.message || 'Hold not found');
        }
      } catch (err: any) {
        if (
          err instanceof ForbiddenException ||
          err instanceof NotFoundException
        ) {
          throw err;
        }
        this.logger.warn(`Inventory microservice unreachable (${err.message}); falling back to local DB transaction.`);
      }
    }

    return this.releaseHoldDirect(holdId, userId);
  }

  // --- Direct DB Fallback Implementations ---

  private async createHoldDirect(
    showId: string,
    dto: CreateHoldDto,
    userId: string,
  ): Promise<HoldResponseDto> {
    const { seatIds } = dto;

    if (!seatIds || !Array.isArray(seatIds) || seatIds.length === 0) {
      throw new BadRequestException('seatIds must be a non-empty array of seat IDs.');
    }

    const uniqueSeatIds = new Set(seatIds);
    if (uniqueSeatIds.size !== seatIds.length) {
      throw new BadRequestException('Duplicate seat IDs in selection.');
    }

    const show = await this.prisma.show.findUnique({
      where: { id: showId },
      include: { screen: true },
    });

    if (!show) {
      throw new NotFoundException(`Show with ID "${showId}" not found.`);
    }

    const physicalSeats = await this.prisma.seat.findMany({
      where: {
        id: { in: seatIds },
        screenId: show.screenId,
      },
    });

    if (physicalSeats.length !== seatIds.length) {
      throw new BadRequestException(
        'One or more requested seats do not belong to this show auditorium.',
      );
    }

    const basePrice = Number(show.basePrice);
    const priceMap = new Map<string, number>();

    for (const seat of physicalSeats) {
      let p = basePrice;
      if (seat.seatType === SeatType.PREMIUM) p += 50.0;
      else if (seat.seatType === SeatType.RECLINER) p += 100.0;
      priceMap.set(seat.id, p);
    }

    const totalPrice = seatIds.reduce(
      (acc, id) => acc + (priceMap.get(id) || basePrice),
      0,
    );

    const holdDurationMs = 5 * 60 * 1000;
    const expiresAt = new Date(Date.now() + holdDurationMs);

    const activeStrategy =
      dto.strategy ||
      (process.env.SEAT_LOCKING_STRATEGY as 'PESSIMISTIC' | 'OPTIMISTIC') ||
      'PESSIMISTIC';

    const sortedSeatIds = [...seatIds].sort();

    if (activeStrategy === 'OPTIMISTIC') {
      return this.prisma.$transaction(
        async (tx) => {
          const now = new Date();
          const existingRows = await tx.showSeat.findMany({
            where: { showId, seatId: { in: sortedSeatIds } },
            orderBy: { id: 'asc' },
          });

          if (existingRows.length !== sortedSeatIds.length) {
            throw new BadRequestException('One or more requested show seat inventory records do not exist.');
          }

          const unavailable: string[] = [];
          for (const row of existingRows) {
            const isExpired =
              row.status === ShowSeatStatus.HELD &&
              row.holdExpiresAt !== null &&
              new Date(row.holdExpiresAt) <= now;
            if (row.status !== ShowSeatStatus.AVAILABLE && !isExpired) {
              unavailable.push(row.seatId);
            }
          }

          if (unavailable.length > 0) {
            throw new ConflictException(`The following seats are currently unavailable: ${unavailable.join(', ')}`);
          }

          const hold = await tx.seatHold.create({
            data: {
              showId,
              userId,
              status: SeatHoldStatus.ACTIVE,
              expiresAt,
            },
          });

          for (const row of existingRows) {
            const updated = await tx.$executeRaw`
              UPDATE show_seats
              SET status = ${ShowSeatStatus.HELD},
                  holdExpiresAt = ${expiresAt},
                  holdId = ${hold.id},
                  heldByUserId = ${userId},
                  version = version + 1
              WHERE id = ${row.id}
                AND version = ${row.version}
                AND (status = 'AVAILABLE' OR (status = 'HELD' AND holdExpiresAt <= ${now}))
            `;

            if (updated === 0) {
              throw new ConflictException(
                `Seat "${row.seatId}" was modified concurrently by another transaction. Reservation aborted.`,
              );
            }
          }

          const seats: HeldSeatItemDto[] = physicalSeats.map((s) => ({
            seatId: s.id,
            row: s.row,
            seatNumber: s.seatNumber,
            seatType: s.seatType,
            price: priceMap.get(s.id) || 0,
          }));

          return {
            holdId: hold.id,
            showId,
            userId,
            status: SeatHoldStatus.ACTIVE,
            seatIds,
            expiresAt,
            totalPrice,
            seats,
            lockingStrategy: 'OPTIMISTIC',
          };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          timeout: 10000,
        },
      );
    }

    // PESSIMISTIC LOCKING
    return this.prisma.$transaction(
      async (tx) => {
        const lockedRows = await tx.$queryRaw<
          Array<{
            id: string;
            showId: string;
            seatId: string;
            status: ShowSeatStatus;
            version: number;
            holdExpiresAt: Date | null;
            holdId: string | null;
            heldByUserId: string | null;
          }>
        >`
          SELECT id, showId, seatId, status, version, holdExpiresAt, holdId, heldByUserId
          FROM show_seats
          WHERE showId = ${showId} AND seatId IN (${Prisma.join(sortedSeatIds)})
          ORDER BY id ASC
          FOR UPDATE
        `;

        if (lockedRows.length !== sortedSeatIds.length) {
          throw new BadRequestException('One or more requested show seat inventory records do not exist.');
        }

        const now = new Date();
        const unavailable: string[] = [];

        for (const row of lockedRows) {
          const isExpired =
            row.status === ShowSeatStatus.HELD &&
            row.holdExpiresAt !== null &&
            new Date(row.holdExpiresAt) <= now;
          if (row.status !== ShowSeatStatus.AVAILABLE && !isExpired) {
            unavailable.push(row.seatId);
          }
        }

        if (unavailable.length > 0) {
          throw new ConflictException(`The following seats are currently unavailable: ${unavailable.join(', ')}`);
        }

        const hold = await tx.seatHold.create({
          data: {
            showId,
            userId,
            status: SeatHoldStatus.ACTIVE,
            expiresAt,
          },
        });

        const lockedRowIds = lockedRows.map((r) => r.id);
        await tx.$executeRaw`
          UPDATE show_seats
          SET status = ${ShowSeatStatus.HELD},
              holdExpiresAt = ${expiresAt},
              holdId = ${hold.id},
              heldByUserId = ${userId},
              version = version + 1
          WHERE id IN (${Prisma.join(lockedRowIds)})
        `;

        const seats: HeldSeatItemDto[] = physicalSeats.map((s) => ({
          seatId: s.id,
          row: s.row,
          seatNumber: s.seatNumber,
          seatType: s.seatType,
          price: priceMap.get(s.id) || 0,
        }));

        return {
          holdId: hold.id,
          showId,
          userId,
          status: SeatHoldStatus.ACTIVE,
          seatIds,
          expiresAt,
          totalPrice,
          seats,
          lockingStrategy: 'PESSIMISTIC',
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 10000,
      },
    );
  }

  private async releaseHoldDirect(
    holdId: string,
    userId: string,
  ): Promise<{ message: string; holdId: string }> {
    return this.prisma.$transaction(async (tx) => {
      const hold = await tx.seatHold.findUnique({
        where: { id: holdId },
      });

      if (!hold) {
        throw new NotFoundException(`Hold with ID "${holdId}" not found.`);
      }

      if (hold.userId !== userId) {
        throw new ForbiddenException('You do not have permission to release this hold.');
      }

      if (hold.status === SeatHoldStatus.RELEASED) {
        return { message: 'Hold has already been released.', holdId };
      }

      await tx.seatHold.update({
        where: { id: holdId },
        data: { status: SeatHoldStatus.RELEASED },
      });

      await tx.showSeat.updateMany({
        where: { holdId },
        data: {
          status: ShowSeatStatus.AVAILABLE,
          holdExpiresAt: null,
          holdId: null,
          heldByUserId: null,
        },
      });

      return { message: 'Hold successfully released.', holdId };
    });
  }
}
