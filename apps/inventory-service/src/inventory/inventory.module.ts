import { Module } from '@nestjs/common';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { HoldExpirationWorker } from './hold-expiration.worker';

@Module({
  controllers: [InventoryController],
  providers: [InventoryService, HoldExpirationWorker],
  exports: [InventoryService, HoldExpirationWorker],
})
export class InventoryModule {}
