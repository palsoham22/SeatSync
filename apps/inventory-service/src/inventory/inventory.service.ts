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
import {
  HeldSeatProto,
  ValidateHoldResponseProto,
  ConfirmHoldResponseProto,
  ReleaseHoldResponseProto,
  GetHoldStatusResponseProto,
} from '@seatsync/proto';
import { CreateHoldDto } from './dto/create-hold.dto';
import { HoldResponseDto, HeldSeatItem } from './dto/hold-response.dto';

export interface InventorySeatItem {
  id: string;
  seatId: string;
  row: string;
  seatNumber: string;
  seatType: SeatType;
  status: ShowSeatStatus;
  effectiveStatus: ShowSeatStatus;
  isAvailable: boolean;
  price: number;
  holdExpiresAt?: Date | null;
}

export interface InventorySeatAvailabilityResponse {
  showId: string;
  startTime: Date;
  endTime: Date;
  basePrice: number;
  movie: {
    id: string;
    title: string;
    duration: number;
    language: string;
    genre: string;
  };
  theatre: {
    id: string;
    name: string;
    city: string;
  };
  screen: {
    id: string;
    name: string;
    totalSeats: number;
  };
  totalSeats: number;
  availableSeats: number;
  heldSeats: number;
  confirmedSeats: number;
  seats: InventorySeatItem[];
  rows: Record<string, InventorySeatItem[]>;
}

@Injectable()
export class InventoryService {
  private readonly logger = new Logger(InventoryService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getSeatAvailability(showId: string): Promise<InventorySeatAvailabilityResponse> {
    const show = await this.prisma.show.findUnique({
      where: { id: showId },
      include: {
        movie: {
          select: {
            id: true,
            title: true,
            duration: true,
            language: true,
            genre: true,
          },
        },
        screen: {
          include: {
            theatre: {
              select: {
                id: true,
                name: true,
                city: true,
              },
            },
          },
        },
      },
    });

    if (!show) {
      throw new NotFoundException(`Show with ID "${showId}" not found.`);
    }

    const physicalSeats = await this.prisma.seat.findMany({
      where: { screenId: show.screenId },
      orderBy: [{ row: 'asc' }, { seatNumber: 'asc' }],
    });

    const showSeats = await this.prisma.showSeat.findMany({
      where: { showId },
    });

    const showSeatMap = new Map(showSeats.map((ss) => [ss.seatId, ss]));
    const now = new Date();
    const basePriceNum = Number(show.basePrice);

    const seats: InventorySeatItem[] = [];
    const rows: Record<string, InventorySeatItem[]> = {};

    let availableCount = 0;
    let heldCount = 0;
    let confirmedCount = 0;

    for (const seat of physicalSeats) {
      const showSeat = showSeatMap.get(seat.id);

      const rawStatus = showSeat?.status || ShowSeatStatus.AVAILABLE;
      const holdExpiresAt = showSeat?.holdExpiresAt || null;

      const isExpiredHold =
        rawStatus === ShowSeatStatus.HELD &&
        holdExpiresAt !== null &&
        new Date(holdExpiresAt) <= now;

      const effectiveStatus: ShowSeatStatus = isExpiredHold
        ? ShowSeatStatus.AVAILABLE
        : rawStatus;

      const isAvailable = effectiveStatus === ShowSeatStatus.AVAILABLE;

      if (effectiveStatus === ShowSeatStatus.AVAILABLE) availableCount++;
      else if (effectiveStatus === ShowSeatStatus.HELD) heldCount++;
      else if (effectiveStatus === ShowSeatStatus.CONFIRMED) confirmedCount++;

      let calculatedPrice = basePriceNum;
      if (seat.seatType === SeatType.PREMIUM) {
        calculatedPrice += 50.0;
      } else if (seat.seatType === SeatType.RECLINER) {
        calculatedPrice += 100.0;
      }

      const item: InventorySeatItem = {
        id: showSeat?.id || seat.id,
        seatId: seat.id,
        row: seat.row,
        seatNumber: seat.seatNumber,
        seatType: seat.seatType,
        status: rawStatus,
        effectiveStatus,
        isAvailable,
        price: calculatedPrice,
        holdExpiresAt,
      };

      seats.push(item);

      if (!rows[seat.row]) {
        rows[seat.row] = [];
      }
      rows[seat.row].push(item);
    }

    return {
      showId: show.id,
      startTime: show.startTime,
      endTime: show.endTime,
      basePrice: basePriceNum,
      movie: {
        id: show.movie.id,
        title: show.movie.title,
        duration: show.movie.duration,
        language: show.movie.language,
        genre: show.movie.genre,
      },
      theatre: {
        id: show.screen.theatre.id,
        name: show.screen.theatre.name,
        city: show.screen.theatre.city,
      },
      screen: {
        id: show.screen.id,
        name: show.screen.name,
        totalSeats: show.screen.totalSeats,
      },
      totalSeats: physicalSeats.length,
      availableSeats: availableCount,
      heldSeats: heldCount,
      confirmedSeats: confirmedCount,
      seats,
      rows,
    };
  }

  /**
   * Create temporary seat hold with high-concurrency safety.
   * Supports both PESSIMISTIC (SELECT ... FOR UPDATE) and OPTIMISTIC (version checking) strategies.
   */
  async createHold(
    showId: string,
    dto: CreateHoldDto,
    userId: string,
  ): Promise<HoldResponseDto> {
    const { seatIds } = dto;

    // 1. Input validations
    if (!seatIds || !Array.isArray(seatIds) || seatIds.length === 0) {
      throw new BadRequestException('seatIds must be a non-empty array of seat IDs.');
    }

    const uniqueSeatIds = new Set(seatIds);
    if (uniqueSeatIds.size !== seatIds.length) {
      throw new BadRequestException('Duplicate seat IDs in selection.');
    }

    // 2. Validate show exists
    const show = await this.prisma.show.findUnique({
      where: { id: showId },
      include: { screen: true },
    });

    if (!show) {
      throw new NotFoundException(`Show with ID "${showId}" not found.`);
    }

    // 3. Validate every requested seat belongs to the selected show's screen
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

    // 4. Calculate prices
    const basePrice = Number(show.basePrice);
    const seatMap = new Map<string, typeof physicalSeats[0]>();
    const priceMap = new Map<string, number>();

    for (const seat of physicalSeats) {
      seatMap.set(seat.id, seat);
      let p = basePrice;
      if (seat.seatType === SeatType.PREMIUM) p += 50.0;
      else if (seat.seatType === SeatType.RECLINER) p += 100.0;
      priceMap.set(seat.id, p);
    }

    const totalPrice = seatIds.reduce(
      (acc, id) => acc + (priceMap.get(id) || basePrice),
      0,
    );

    // 5. Expiration time (5 minutes backend calculated)
    const holdDurationMs = 5 * 60 * 1000;
    const expiresAt = new Date(Date.now() + holdDurationMs);

    // 6. Strategy selection
    const activeStrategy =
      dto.strategy ||
      (process.env.SEAT_LOCKING_STRATEGY as 'PESSIMISTIC' | 'OPTIMISTIC') ||
      'PESSIMISTIC';

    if (activeStrategy === 'OPTIMISTIC') {
      return this.executeOptimisticHold({
        showId,
        seatIds,
        userId,
        expiresAt,
        totalPrice,
        physicalSeats,
        priceMap,
      });
    }

    return this.executePessimisticHold({
      showId,
      seatIds,
      userId,
      expiresAt,
      totalPrice,
      physicalSeats,
      priceMap,
    });
  }

  /**
   * PESSIMISTIC LOCKING IMPLEMENTATION
   * Uses MySQL transactions with SELECT ... FOR UPDATE in sorted order.
   */
  private async executePessimisticHold(params: {
    showId: string;
    seatIds: string[];
    userId: string;
    expiresAt: Date;
    totalPrice: number;
    physicalSeats: Array<{
      id: string;
      row: string;
      seatNumber: string;
      seatType: SeatType;
    }>;
    priceMap: Map<string, number>;
  }): Promise<HoldResponseDto> {
    const {
      showId,
      seatIds,
      userId,
      expiresAt,
      totalPrice,
      physicalSeats,
      priceMap,
    } = params;

    // Sort seat IDs in lexicographical order to eliminate circular wait deadlocks
    const sortedSeatIds = [...seatIds].sort();

    return this.prisma.$transaction(
      async (tx) => {
        // Parameterized SELECT ... FOR UPDATE with explicit ORDER BY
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
          throw new BadRequestException(
            'One or more requested show seat inventory records do not exist.',
          );
        }

        const now = new Date();
        const unavailableSeats: string[] = [];

        for (const row of lockedRows) {
          const isExpiredHold =
            row.status === ShowSeatStatus.HELD &&
            row.holdExpiresAt !== null &&
            new Date(row.holdExpiresAt) <= now;

          const isAvailable =
            row.status === ShowSeatStatus.AVAILABLE || isExpiredHold;

          if (!isAvailable) {
            unavailableSeats.push(row.seatId);
          }
        }

        if (unavailableSeats.length > 0) {
          throw new ConflictException(
            `The following seats are currently unavailable: ${unavailableSeats.join(', ')}`,
          );
        }

        // Create the SeatHold record
        const hold = await tx.seatHold.create({
          data: {
            showId,
            userId,
            status: SeatHoldStatus.ACTIVE,
            expiresAt,
          },
        });

        // Atomically update all locked show_seats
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

        const heldSeats: HeldSeatItem[] = physicalSeats.map((s) => ({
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
          seats: heldSeats,
          lockingStrategy: 'PESSIMISTIC',
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 10000,
      },
    );
  }

  /**
   * OPTIMISTIC LOCKING IMPLEMENTATION
   * Uses row version checking with atomic conditional UPDATEs.
   */
  private async executeOptimisticHold(params: {
    showId: string;
    seatIds: string[];
    userId: string;
    expiresAt: Date;
    totalPrice: number;
    physicalSeats: Array<{
      id: string;
      row: string;
      seatNumber: string;
      seatType: SeatType;
    }>;
    priceMap: Map<string, number>;
  }): Promise<HoldResponseDto> {
    const {
      showId,
      seatIds,
      userId,
      expiresAt,
      totalPrice,
      physicalSeats,
      priceMap,
    } = params;

    const sortedSeatIds = [...seatIds].sort();

    return this.prisma.$transaction(
      async (tx) => {
        const now = new Date();

        // 1. Read current versions
        const existingRows = await tx.showSeat.findMany({
          where: {
            showId,
            seatId: { in: sortedSeatIds },
          },
          orderBy: { id: 'asc' },
        });

        if (existingRows.length !== sortedSeatIds.length) {
          throw new BadRequestException(
            'One or more requested show seat inventory records do not exist.',
          );
        }

        const unavailableSeats: string[] = [];
        for (const row of existingRows) {
          const isExpiredHold =
            row.status === ShowSeatStatus.HELD &&
            row.holdExpiresAt !== null &&
            new Date(row.holdExpiresAt) <= now;

          const isAvailable =
            row.status === ShowSeatStatus.AVAILABLE || isExpiredHold;

          if (!isAvailable) {
            unavailableSeats.push(row.seatId);
          }
        }

        if (unavailableSeats.length > 0) {
          throw new ConflictException(
            `The following seats are currently unavailable: ${unavailableSeats.join(', ')}`,
          );
        }

        // 2. Create the SeatHold record
        const hold = await tx.seatHold.create({
          data: {
            showId,
            userId,
            status: SeatHoldStatus.ACTIVE,
            expiresAt,
          },
        });

        // 3. Atomically update each row conditional on its read version
        for (const row of existingRows) {
          const updatedCount = await tx.$executeRaw`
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

          if (updatedCount === 0) {
            // Concurrency collision detected!
            throw new ConflictException(
              `Seat "${row.seatId}" was modified concurrently by another transaction. Reservation aborted.`,
            );
          }
        }

        const heldSeats: HeldSeatItem[] = physicalSeats.map((s) => ({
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
          seats: heldSeats,
          lockingStrategy: 'OPTIMISTIC',
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 10000,
      },
    );
  }

  /**
   * Release an active hold and return seats to AVAILABLE.
   * Only the owner of the hold can release it.
   */
  async releaseHold(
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
        throw new ForbiddenException(
          'You do not have permission to release this hold.',
        );
      }

      if (hold.status === SeatHoldStatus.RELEASED) {
        return { message: 'Hold has already been released.', holdId };
      }

      // Mark the hold as RELEASED
      await tx.seatHold.update({
        where: { id: holdId },
        data: { status: SeatHoldStatus.RELEASED },
      });

      // Release only show_seats belonging to this hold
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

  /**
   * Internal verification for Booking Service.
   * Verifies that the hold is active, unexpired, and belongs to the user.
   */
  async verifyAndConsumeHold(
    holdId: string,
    userId: string,
  ): Promise<{
    holdId: string;
    showId: string;
    userId: string;
    items: Array<{ showSeatId: string; price: number }>;
    totalAmount: number;
  }> {
    return this.prisma.$transaction(async (tx) => {
      const hold = await tx.seatHold.findUnique({
        where: { id: holdId },
        include: {
          show: true,
          showSeats: {
            include: { seat: true },
          },
        },
      });

      if (!hold) {
        throw new NotFoundException(`Hold with ID "${holdId}" not found.`);
      }

      if (hold.userId !== userId) {
        throw new ForbiddenException(
          'You do not have permission to book this hold.',
        );
      }

      if (hold.status !== SeatHoldStatus.ACTIVE) {
        throw new ConflictException(
          `Hold is not active (current status: ${hold.status}).`,
        );
      }

      if (new Date(hold.expiresAt) <= new Date()) {
        throw new ConflictException(
          'Hold has expired. Please select and hold your seats again.',
        );
      }

      // Mark hold as BOOKED
      await tx.seatHold.update({
        where: { id: holdId },
        data: { status: SeatHoldStatus.BOOKED },
      });

      const basePrice = Number(hold.show.basePrice);
      const items = hold.showSeats.map((ss) => {
        let p = basePrice;
        if (ss.seat.seatType === SeatType.PREMIUM) p += 50.0;
        else if (ss.seat.seatType === SeatType.RECLINER) p += 100.0;
        return {
          showSeatId: ss.id,
          price: p,
        };
      });

      const totalAmount = items.reduce((acc, curr) => acc + curr.price, 0);

      return {
        holdId: hold.id,
        showId: hold.showId,
        userId: hold.userId,
        items,
        totalAmount,
      };
    });
  }

  /**
   * Release seats when a booking is cancelled.
   */
  async cancelBookingHold(holdId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.seatHold.updateMany({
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
    });
  }

  /**
   * gRPC: Validate hold for Booking Service.
   */
  async validateHoldGrpc(
    holdId: string,
    userId: string,
  ): Promise<ValidateHoldResponseProto> {
    try {
      const hold = await this.prisma.seatHold.findUnique({
        where: { id: holdId },
        include: {
          show: true,
          showSeats: {
            include: { seat: true },
          },
        },
      });

      if (!hold) {
        return {
          is_valid: false,
          hold_id: holdId,
          show_id: '',
          user_id: userId,
          status: '',
          expires_at: '',
          total_amount: 0,
          seat_ids: [],
          seats: [],
          error_message: `Hold with ID "${holdId}" not found.`,
        };
      }

      if (hold.userId !== userId) {
        return {
          is_valid: false,
          hold_id: holdId,
          show_id: hold.showId,
          user_id: hold.userId,
          status: hold.status,
          expires_at: hold.expiresAt.toISOString(),
          total_amount: 0,
          seat_ids: [],
          seats: [],
          error_message: 'User is not the owner of this hold.',
        };
      }

      if (
        hold.status !== SeatHoldStatus.ACTIVE &&
        hold.status !== SeatHoldStatus.BOOKED
      ) {
        return {
          is_valid: false,
          hold_id: holdId,
          show_id: hold.showId,
          user_id: hold.userId,
          status: hold.status,
          expires_at: hold.expiresAt.toISOString(),
          total_amount: 0,
          seat_ids: [],
          seats: [],
          error_message: `Hold is not active (current status: ${hold.status}).`,
        };
      }

      if (new Date(hold.expiresAt) <= new Date()) {
        return {
          is_valid: false,
          hold_id: holdId,
          show_id: hold.showId,
          user_id: hold.userId,
          status: SeatHoldStatus.EXPIRED,
          expires_at: hold.expiresAt.toISOString(),
          total_amount: 0,
          seat_ids: [],
          seats: [],
          error_message: 'Hold has expired.',
        };
      }

      const basePrice = Number(hold.show.basePrice);
      const heldSeats: HeldSeatProto[] = hold.showSeats.map((ss) => {
        let p = basePrice;
        if (ss.seat.seatType === SeatType.PREMIUM) p += 50.0;
        else if (ss.seat.seatType === SeatType.RECLINER) p += 100.0;
        return {
          seat_id: ss.seatId,
          seat_number: ss.seat.seatNumber,
          row: ss.seat.row,
          seat_type: ss.seat.seatType,
          price: p,
        };
      });

      const totalAmount = heldSeats.reduce((acc, curr) => acc + curr.price, 0);

      return {
        is_valid: true,
        hold_id: hold.id,
        show_id: hold.showId,
        user_id: hold.userId,
        status: hold.status,
        expires_at: hold.expiresAt.toISOString(),
        total_amount: totalAmount,
        seat_ids: hold.showSeats.map((ss) => ss.seatId),
        seats: heldSeats,
        error_message: '',
      };
    } catch (err: any) {
      this.logger.error(`Error in validateHoldGrpc: ${err.message}`, err.stack);
      return {
        is_valid: false,
        hold_id: holdId,
        show_id: '',
        user_id: userId,
        status: '',
        expires_at: '',
        total_amount: 0,
        seat_ids: [],
        seats: [],
        error_message: err.message || 'Internal error validating hold.',
      };
    }
  }

  /**
   * gRPC: Confirm inventory for a valid hold after payment. Idempotent.
   */
  async confirmHoldGrpc(
    holdId: string,
    userId: string,
    bookingId: string,
    _idempotencyKey?: string,
  ): Promise<ConfirmHoldResponseProto> {
    return this.prisma.$transaction(async (tx) => {
      const hold = await tx.seatHold.findUnique({
        where: { id: holdId },
        include: {
          showSeats: true,
        },
      });

      if (!hold) {
        return {
          success: false,
          hold_id: holdId,
          booking_id: bookingId,
          status: 'NOT_FOUND',
          confirmed_seat_count: 0,
          error_message: `Hold with ID "${holdId}" not found.`,
        };
      }

      if (hold.userId !== userId) {
        return {
          success: false,
          hold_id: holdId,
          booking_id: bookingId,
          status: hold.status,
          confirmed_seat_count: 0,
          error_message: 'User is not the owner of this hold.',
        };
      }

      // Check if already confirmed (idempotent retry)
      const allConfirmed =
        hold.showSeats.length > 0 &&
        hold.showSeats.every((ss) => ss.status === ShowSeatStatus.CONFIRMED);

      if (allConfirmed) {
        this.logger.log(
          `[ConfirmHoldGrpc] Idempotent retry: hold "${holdId}" is already CONFIRMED.`,
        );
        return {
          success: true,
          hold_id: holdId,
          booking_id: bookingId,
          status: 'CONFIRMED',
          confirmed_seat_count: hold.showSeats.length,
          error_message: '',
        };
      }

      // Transition seats to CONFIRMED
      const updateResult = await tx.showSeat.updateMany({
        where: { holdId },
        data: {
          status: ShowSeatStatus.CONFIRMED,
          holdExpiresAt: null,
        },
      });

      // Update hold status to BOOKED
      await tx.seatHold.update({
        where: { id: holdId },
        data: { status: SeatHoldStatus.BOOKED },
      });

      this.logger.log(
        `[ConfirmHoldGrpc] Confirmed hold "${holdId}" for booking "${bookingId}" (${updateResult.count} seats confirmed).`,
      );

      return {
        success: true,
        hold_id: holdId,
        booking_id: bookingId,
        status: 'CONFIRMED',
        confirmed_seat_count: updateResult.count,
        error_message: '',
      };
    });
  }

  /**
   * gRPC: Release hold inventory. Idempotent and prevents releasing confirmed inventory.
   */
  async releaseHoldGrpc(
    holdId: string,
    userId: string,
    reason?: string,
  ): Promise<ReleaseHoldResponseProto> {
    return this.prisma.$transaction(async (tx) => {
      const hold = await tx.seatHold.findUnique({
        where: { id: holdId },
        include: {
          showSeats: true,
        },
      });

      if (!hold) {
        return {
          success: false,
          hold_id: holdId,
          status: 'NOT_FOUND',
          released_seat_count: 0,
          error_message: `Hold with ID "${holdId}" not found.`,
        };
      }

      // Never release confirmed inventory!
      const anyConfirmed = hold.showSeats.some(
        (ss) => ss.status === ShowSeatStatus.CONFIRMED,
      );
      if (anyConfirmed) {
        return {
          success: false,
          hold_id: holdId,
          status: 'CONFIRMED',
          released_seat_count: 0,
          error_message: 'Cannot release confirmed inventory.',
        };
      }

      // If already released or expired, return idempotent success
      if (
        hold.status === SeatHoldStatus.RELEASED ||
        hold.status === SeatHoldStatus.EXPIRED
      ) {
        return {
          success: true,
          hold_id: holdId,
          status: hold.status,
          released_seat_count: 0,
          error_message: '',
        };
      }

      // Release seats back to AVAILABLE
      const updateResult = await tx.showSeat.updateMany({
        where: { holdId },
        data: {
          status: ShowSeatStatus.AVAILABLE,
          holdExpiresAt: null,
          holdId: null,
          heldByUserId: null,
        },
      });

      await tx.seatHold.update({
        where: { id: holdId },
        data: { status: SeatHoldStatus.RELEASED },
      });

      this.logger.log(
        `[ReleaseHoldGrpc] Released hold "${holdId}" (reason: ${reason || 'unspecified'}), freed ${updateResult.count} seats.`,
      );

      return {
        success: true,
        hold_id: holdId,
        status: 'RELEASED',
        released_seat_count: updateResult.count,
        error_message: '',
      };
    });
  }

  /**
   * gRPC: Get status of a hold.
   */
  async getHoldStatusGrpc(
    holdId: string,
  ): Promise<GetHoldStatusResponseProto> {
    const hold = await this.prisma.seatHold.findUnique({
      where: { id: holdId },
      include: {
        showSeats: true,
      },
    });

    if (!hold) {
      return {
        hold_id: holdId,
        show_id: '',
        user_id: '',
        status: 'NOT_FOUND',
        expires_at: '',
        seat_ids: [],
        error_message: `Hold with ID "${holdId}" not found.`,
      };
    }

    return {
      hold_id: hold.id,
      show_id: hold.showId,
      user_id: hold.userId,
      status: hold.status,
      expires_at: hold.expiresAt.toISOString(),
      seat_ids: hold.showSeats.map((ss) => ss.seatId),
      error_message: '',
    };
  }
}
