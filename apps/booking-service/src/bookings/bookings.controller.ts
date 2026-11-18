import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Headers,
  BadRequestException,
} from '@nestjs/common';
import { BookingsService } from './bookings.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { BookingResponseDto } from './dto/booking-response.dto';

@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post()
  async createBooking(
    @Body() dto: CreateBookingDto,
    @Headers('x-user-id') headerUserId?: string,
  ): Promise<BookingResponseDto> {
    const userId = headerUserId;
    if (!userId) {
      throw new BadRequestException('User ID header (x-user-id) is required.');
    }
    return this.bookingsService.createBooking(dto, userId);
  }

  @Get('me')
  async getMyBookings(
    @Headers('x-user-id') headerUserId?: string,
  ): Promise<BookingResponseDto[]> {
    const userId = headerUserId;
    if (!userId) {
      throw new BadRequestException('User ID header (x-user-id) is required.');
    }
    return this.bookingsService.getMyBookings(userId);
  }

  @Get(':id')
  async getBookingById(
    @Param('id') id: string,
    @Headers('x-user-id') headerUserId?: string,
    @Headers('x-user-role') headerUserRole?: string,
  ): Promise<BookingResponseDto> {
    const userId = headerUserId;
    if (!userId) {
      throw new BadRequestException('User ID header (x-user-id) is required.');
    }
    return this.bookingsService.getBookingById(id, userId, headerUserRole);
  }

  @Post(':id/cancel')
  async cancelBooking(
    @Param('id') id: string,
    @Headers('x-user-id') headerUserId?: string,
    @Headers('x-user-role') headerUserRole?: string,
  ): Promise<BookingResponseDto> {
    const userId = headerUserId;
    if (!userId) {
      throw new BadRequestException('User ID header (x-user-id) is required.');
    }
    return this.bookingsService.cancelBooking(id, userId, headerUserRole);
  }
}
