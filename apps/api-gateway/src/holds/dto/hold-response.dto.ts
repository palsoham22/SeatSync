import { ApiProperty } from '@nestjs/swagger';
import { SeatHoldStatus, SeatType } from '@seatsync/database';

export class HeldSeatItemDto {
  @ApiProperty({ example: 'cm8seat00000001xyz00000001' })
  seatId!: string;

  @ApiProperty({ example: 'A' })
  row!: string;

  @ApiProperty({ example: '1' })
  seatNumber!: string;

  @ApiProperty({ enum: SeatType, example: 'RECLINER' })
  seatType!: SeatType;

  @ApiProperty({ example: 450 })
  price!: number;
}

export class HoldResponseDto {
  @ApiProperty({ example: 'cm8hold0000001xyz99999999' })
  holdId!: string;

  @ApiProperty({ example: 'cm8show00000001xyz11111111' })
  showId!: string;

  @ApiProperty({ example: 'cm8user00000001xyz12345678' })
  userId!: string;

  @ApiProperty({ enum: SeatHoldStatus, example: 'ACTIVE' })
  status!: SeatHoldStatus;

  @ApiProperty({ example: ['cm8seat00000001xyz00000001'] })
  seatIds!: string[];

  @ApiProperty({ example: '2026-11-18T18:05:00.000Z' })
  expiresAt!: Date;

  @ApiProperty({ example: 450 })
  totalPrice!: number;

  @ApiProperty({ type: [HeldSeatItemDto] })
  seats!: HeldSeatItemDto[];

  @ApiProperty({ enum: ['PESSIMISTIC', 'OPTIMISTIC'], example: 'PESSIMISTIC' })
  lockingStrategy!: 'PESSIMISTIC' | 'OPTIMISTIC';
}
