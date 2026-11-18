import { Controller, Get, Param } from '@nestjs/common';
import { InventoryService } from './inventory.service';

@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('shows/:showId/seats')
  async getSeatAvailability(@Param('showId') showId: string) {
    return this.inventoryService.getSeatAvailability(showId);
  }
}
