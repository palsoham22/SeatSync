import { SeatHoldStatus, SeatType } from '@seatsync/database';

export interface HeldSeatItem {
  seatId: string;
  row: string;
  seatNumber: string;
  seatType: SeatType;
  price: number;
}

export interface HoldResponseDto {
  holdId: string;
  showId: string;
  userId: string;
  status: SeatHoldStatus;
  seatIds: string[];
  expiresAt: Date;
  totalPrice: number;
  seats: HeldSeatItem[];
  lockingStrategy: 'PESSIMISTIC' | 'OPTIMISTIC';
}
