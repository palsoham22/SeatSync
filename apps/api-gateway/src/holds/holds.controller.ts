import {
  Controller,
  Post,
  Delete,
  Param,
  Body,
  Headers,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiHeader,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { HoldsService } from './holds.service';
import { CreateHoldDto } from './dto/create-hold.dto';
import { HoldResponseDto } from './dto/hold-response.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@ApiTags('Holds - Seat Reservations')
@Controller('api')
export class HoldsController {
  constructor(private readonly holdsService: HoldsService) {}

  @Post('shows/:showId/holds')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Reserve a temporary hold on auditorium seats',
    description:
      'Reserves seats for 5 minutes using high-concurrency pessimistic or optimistic locking. Multi-seat reservations are strictly atomic.',
  })
  @ApiParam({ name: 'showId', description: 'Show unique ID' })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description: 'Optional unique client-generated UUID for idempotent seat reservation.',
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Seats successfully held',
    type: HoldResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Empty or invalid seat selection',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Missing or invalid Bearer token',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Show or seats not found',
  })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: 'One or more seats are already held or booked',
  })
  async createHold(
    @Param('showId') showId: string,
    @Body() dto: CreateHoldDto,
    @CurrentUser() user: any,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<HoldResponseDto> {
    return this.holdsService.createHold(showId, dto, user.id, idempotencyKey);
  }

  @Delete('holds/:holdId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Release an active seat hold and return seats to AVAILABLE',
    description: 'Only the authenticated owner of the hold can release it.',
  })
  @ApiParam({ name: 'holdId', description: 'Hold unique ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Hold successfully released',
  })
  @ApiResponse({
    status: HttpStatus.FORBIDDEN,
    description: 'You do not own this hold',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Hold not found',
  })
  async releaseHold(
    @Param('holdId') holdId: string,
    @CurrentUser() user: any,
  ): Promise<{ message: string; holdId: string }> {
    return this.holdsService.releaseHold(holdId, user.id);
  }
}
