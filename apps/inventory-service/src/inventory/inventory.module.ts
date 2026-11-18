import { Module } from '@nestjs/common';
import { InventoryController } from './inventory.controller';
import { InventoryGrpcController } from './inventory.grpc.controller';
import { InventoryService } from './inventory.service';
import { HoldExpirationWorker } from './hold-expiration.worker';

@Module({
  controllers: [InventoryController, InventoryGrpcController],
  providers: [InventoryService, HoldExpirationWorker],
  exports: [InventoryService, HoldExpirationWorker],
})
export class InventoryModule {}
