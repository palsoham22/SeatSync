import * as path from 'path';

/**
 * Shared proto file constants for NestJS gRPC configuration.
 */
export const INVENTORY_PROTO_PATH = path.resolve(
  __dirname,
  '../proto/inventory/v1/inventory.proto',
);

export const INVENTORY_PACKAGE_NAME = 'seatsync.inventory.v1';
export const INVENTORY_SERVICE_NAME = 'InventoryService';

/**
 * TypeScript contracts matching seatsync.inventory.v1
 */
export interface HeldSeatProto {
  seat_id: string;
  seat_number: string;
  row: string;
  seat_type: string;
  price: number;
}

export interface ValidateHoldRequestProto {
  hold_id: string;
  user_id: string;
}

export interface ValidateHoldResponseProto {
  is_valid: boolean;
  hold_id: string;
  show_id: string;
  user_id: string;
  status: string;
  expires_at: string;
  total_amount: number;
  seat_ids: string[];
  seats: HeldSeatProto[];
  error_message: string;
}

export interface ConfirmHoldRequestProto {
  hold_id: string;
  user_id: string;
  booking_id: string;
  idempotency_key?: string;
}

export interface ConfirmHoldResponseProto {
  success: boolean;
  hold_id: string;
  booking_id: string;
  status: string;
  confirmed_seat_count: number;
  error_message: string;
}

export interface ReleaseHoldRequestProto {
  hold_id: string;
  user_id: string;
  reason?: string;
}

export interface ReleaseHoldResponseProto {
  success: boolean;
  hold_id: string;
  status: string;
  released_seat_count: number;
  error_message: string;
}

export interface GetHoldStatusRequestProto {
  hold_id: string;
}

export interface GetHoldStatusResponseProto {
  hold_id: string;
  show_id: string;
  user_id: string;
  status: string;
  expires_at: string;
  seat_ids: string[];
  error_message: string;
}

/**
 * Observable / Promise-based client interface for Booking Service.
 */
export interface InventoryGrpcServiceClient {
  validateHold(
    request: ValidateHoldRequestProto,
  ): import('rxjs').Observable<ValidateHoldResponseProto>;
  confirmHold(
    request: ConfirmHoldRequestProto,
  ): import('rxjs').Observable<ConfirmHoldResponseProto>;
  releaseHold(
    request: ReleaseHoldRequestProto,
  ): import('rxjs').Observable<ReleaseHoldResponseProto>;
  getHoldStatus(
    request: GetHoldStatusRequestProto,
  ): import('rxjs').Observable<GetHoldStatusResponseProto>;
}
