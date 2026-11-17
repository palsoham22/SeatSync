/**
 * SeatSync Shared Types & Interfaces
 */

export interface HealthCheckResponse {
  status: 'ok' | 'error';
  service: string;
  timestamp: string;
  uptime: number;
  version?: string;
}

export type SeatStatus = 'AVAILABLE' | 'HELD' | 'BOOKED' | 'LOCKED';

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED';

export interface BaseApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}
