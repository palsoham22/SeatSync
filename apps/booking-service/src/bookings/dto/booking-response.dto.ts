import { BookingStatus, SeatType } from '@seatsync/database';

export interface BookingSeatItemDto {
  id: string;
  showSeatId: string;
  seatId: string;
  row: string;
  seatNumber: string;
  seatType: SeatType;
  price: number;
}

export interface BookingResponseDto {
  id: string;
  userId: string;
  showId: string;
  status: BookingStatus;
  totalAmount: number;
  createdAt: Date;
  updatedAt: Date;
  movie: {
    id: string;
    title: string;
    duration: number;
  };
  theatre: {
    id: string;
    name: string;
    city: string;
  };
  screen: {
    id: string;
    name: string;
  };
  show: {
    startTime: Date;
    endTime: Date;
  };
  items: BookingSeatItemDto[];
}
