import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SeatType, ShowSeatStatus } from '@seatsync/database';

export class SeatAvailabilityItemDto {
  @ApiProperty({ description: 'ShowSeat unique inventory record ID' })
  id: string;

  @ApiProperty({ description: 'Physical Seat ID' })
  seatId: string;

  @ApiProperty({ example: 'A', description: 'Row identifier' })
  row: string;

  @ApiProperty({ example: '1', description: 'Seat number within row' })
  seatNumber: string;

  @ApiProperty({ enum: SeatType, example: 'REGULAR', description: 'Seat category' })
  seatType: SeatType;

  @ApiProperty({
    enum: ShowSeatStatus,
    example: 'AVAILABLE',
    description: 'Raw database inventory status (AVAILABLE, HELD, CONFIRMED)',
  })
  status: ShowSeatStatus;

  @ApiProperty({
    enum: ShowSeatStatus,
    example: 'AVAILABLE',
    description: 'Effective inventory status accounting for expired holds',
  })
  effectiveStatus: ShowSeatStatus;

  @ApiProperty({ example: true, description: 'Whether the seat is currently available to book' })
  isAvailable: boolean;

  @ApiProperty({ example: 350.0, description: 'Calculated seat price' })
  price: number;

  @ApiPropertyOptional({ description: 'Timestamp when temporary hold expires, if currently held' })
  holdExpiresAt?: Date | null;
}

export class SeatAvailabilityResponseDto {
  @ApiProperty({ description: 'Show unique ID' })
  showId: string;

  @ApiProperty({ description: 'Show start timestamp' })
  startTime: Date;

  @ApiProperty({ description: 'Show end timestamp' })
  endTime: Date;

  @ApiProperty({ example: 350.0, description: 'Base ticket price for this show' })
  basePrice: number;

  @ApiProperty({
    description: 'Movie metadata',
    example: { id: 'uuid', title: 'Interstellar: Beyond Time', duration: 169 },
  })
  movie: {
    id: string;
    title: string;
    duration: number;
    language: string;
    genre: string;
  };

  @ApiProperty({
    description: 'Theatre & screen metadata',
    example: { theatreId: 'uuid', theatreName: 'PVR Grand Luxe Cinema', city: 'Bengaluru', screenId: 'uuid', screenName: 'Audi 1' },
  })
  theatre: {
    id: string;
    name: string;
    city: string;
  };

  @ApiProperty({
    description: 'Screen metadata',
    example: { id: 'uuid', name: 'Audi 1', totalSeats: 50 },
  })
  screen: {
    id: string;
    name: string;
    totalSeats: number;
  };

  @ApiProperty({ example: 50, description: 'Total capacity of the screen' })
  totalSeats: number;

  @ApiProperty({ example: 48, description: 'Count of currently available seats' })
  availableSeats: number;

  @ApiProperty({ example: 0, description: 'Count of actively held seats' })
  heldSeats: number;

  @ApiProperty({ example: 2, description: 'Count of confirmed/booked seats' })
  confirmedSeats: number;

  @ApiProperty({ type: [SeatAvailabilityItemDto], description: 'Flat list of all seats' })
  seats: SeatAvailabilityItemDto[];

  @ApiProperty({
    description: 'Seats grouped by row label (e.g. {"A": [...], "B": [...]})',
    additionalProperties: {
      type: 'array',
      items: { $ref: '#/components/schemas/SeatAvailabilityItemDto' },
    },
  })
  rows: Record<string, SeatAvailabilityItemDto[]>;
}
