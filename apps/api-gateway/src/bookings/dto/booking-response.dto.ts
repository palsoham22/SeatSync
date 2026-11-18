import { ApiProperty } from '@nestjs/swagger';
import { BookingStatus, SeatType } from '@seatsync/database';

export class BookingSeatItemDto {
  @ApiProperty({ example: 'cm8bi00000001xyz00000001' })
  id!: string;

  @ApiProperty({ example: 'cm8ss00000001xyz00000001' })
  showSeatId!: string;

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

export class BookingResponseDto {
  @ApiProperty({ example: 'cm8book0000001xyz12345678' })
  id!: string;

  @ApiProperty({ example: 'cm8user00000001xyz12345678' })
  userId!: string;

  @ApiProperty({ example: 'cm8show00000001xyz11111111' })
  showId!: string;

  @ApiProperty({ enum: BookingStatus, example: 'PENDING' })
  status!: BookingStatus;

  @ApiProperty({ example: 450 })
  totalAmount!: number;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;

  @ApiProperty({
    example: {
      id: 'cm8movie0000001xyz11111111',
      title: 'Interstellar: Beyond Time',
      duration: 165,
    },
  })
  movie!: {
    id: string;
    title: string;
    duration: number;
  };

  @ApiProperty({
    example: {
      id: 'cm8theatre000001xyz00000001',
      name: 'PVR IMAX Koramangala',
      city: 'Bengaluru',
    },
  })
  theatre!: {
    id: string;
    name: string;
    city: string;
  };

  @ApiProperty({
    example: {
      id: 'cm8screen000001xyz00000001',
      name: 'Audi 1 - IMAX',
    },
  })
  screen!: {
    id: string;
    name: string;
  };

  @ApiProperty({
    example: {
      startTime: '2026-11-20T14:00:00.000Z',
      endTime: '2026-11-20T16:45:00.000Z',
    },
  })
  show!: {
    startTime: Date;
    endTime: Date;
  };

  @ApiProperty({ type: [BookingSeatItemDto] })
  items!: BookingSeatItemDto[];
}
