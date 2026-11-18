import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  Headers,
  BadRequestException,
} from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { CreateHoldDto } from './dto/create-hold.dto';
import { HoldResponseDto } from './dto/hold-response.dto';

@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('shows/:showId/seats')
  async getSeatAvailability(@Param('showId') showId: string): Promise<any> {
    return this.inventoryService.getSeatAvailability(showId);
  }

  @Post('shows/:showId/holds')
  async createHold(
    @Param('showId') showId: string,
    @Body() dto: CreateHoldDto,
    @Headers('x-user-id') headerUserId?: string,
  ): Promise<HoldResponseDto> {
    const userId = dto.userId || headerUserId;
    if (!userId) {
      throw new BadRequestException('User ID is required to create a seat hold.');
    }
    return this.inventoryService.createHold(showId, dto, userId);
  }

  @Delete('holds/:holdId')
  async releaseHold(
    @Param('holdId') holdId: string,
    @Body('userId') bodyUserId?: string,
    @Headers('x-user-id') headerUserId?: string,
  ): Promise<{ message: string; holdId: string }> {
    const userId = bodyUserId || headerUserId;
    if (!userId) {
      throw new BadRequestException('User ID is required to release a hold.');
    }
    return this.inventoryService.releaseHold(holdId, userId);
  }

  @Post('holds/:holdId/verify')
  async verifyAndConsumeHold(
    @Param('holdId') holdId: string,
    @Body('userId') bodyUserId?: string,
    @Headers('x-user-id') headerUserId?: string,
  ): Promise<any> {
    const userId = bodyUserId || headerUserId;
    if (!userId) {
      throw new BadRequestException('User ID is required to verify hold.');
    }
    return this.inventoryService.verifyAndConsumeHold(holdId, userId);
  }

  @Post('holds/:holdId/cancel-booking')
  async cancelBookingHold(@Param('holdId') holdId: string): Promise<any> {
    await this.inventoryService.cancelBookingHold(holdId);
    return { success: true, message: 'Hold cancelled and seats released' };
  }
}
