import { Controller, Logger } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import {
  ValidateHoldRequestProto,
  ValidateHoldResponseProto,
  ConfirmHoldRequestProto,
  ConfirmHoldResponseProto,
  ReleaseHoldRequestProto,
  ReleaseHoldResponseProto,
  GetHoldStatusRequestProto,
  GetHoldStatusResponseProto,
  INVENTORY_SERVICE_NAME,
} from '@seatsync/proto';
import { InventoryService } from './inventory.service';

@Controller()
export class InventoryGrpcController {
  private readonly logger = new Logger(InventoryGrpcController.name);

  constructor(private readonly inventoryService: InventoryService) {}

  @GrpcMethod(INVENTORY_SERVICE_NAME, 'ValidateHold')
  async validateHold(
    data: ValidateHoldRequestProto,
  ): Promise<ValidateHoldResponseProto> {
    this.logger.log(`[gRPC] ValidateHold: holdId=${data.hold_id}, userId=${data.user_id}`);
    return this.inventoryService.validateHoldGrpc(data.hold_id, data.user_id);
  }

  @GrpcMethod(INVENTORY_SERVICE_NAME, 'ConfirmHold')
  async confirmHold(
    data: ConfirmHoldRequestProto,
  ): Promise<ConfirmHoldResponseProto> {
    this.logger.log(
      `[gRPC] ConfirmHold: holdId=${data.hold_id}, userId=${data.user_id}, bookingId=${data.booking_id}`,
    );
    return this.inventoryService.confirmHoldGrpc(
      data.hold_id,
      data.user_id,
      data.booking_id,
      data.idempotency_key,
    );
  }

  @GrpcMethod(INVENTORY_SERVICE_NAME, 'ReleaseHold')
  async releaseHold(
    data: ReleaseHoldRequestProto,
  ): Promise<ReleaseHoldResponseProto> {
    this.logger.log(
      `[gRPC] ReleaseHold: holdId=${data.hold_id}, userId=${data.user_id}, reason=${data.reason}`,
    );
    return this.inventoryService.releaseHoldGrpc(
      data.hold_id,
      data.user_id,
      data.reason,
    );
  }

  @GrpcMethod(INVENTORY_SERVICE_NAME, 'GetHoldStatus')
  async getHoldStatus(
    data: GetHoldStatusRequestProto,
  ): Promise<GetHoldStatusResponseProto> {
    this.logger.log(`[gRPC] GetHoldStatus: holdId=${data.hold_id}`);
    return this.inventoryService.getHoldStatusGrpc(data.hold_id);
  }
}
