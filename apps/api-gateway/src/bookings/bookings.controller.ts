import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { BookingsService } from './bookings.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { BookingResponseDto } from './dto/booking-response.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@ApiTags('Bookings')
@Controller('api/bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create a new movie ticket booking from an active seat hold',
    description:
      'Creates a booking with PENDING status and snapshots seat prices. Verifies hold ownership and unexpired status.',
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Booking created successfully with PENDING status',
    type: BookingResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input or mismatch between seats and hold',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Authentication required',
  })
  @ApiResponse({
    status: HttpStatus.FORBIDDEN,
    description: 'You do not own this hold',
  })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: 'Hold is expired or no longer active',
  })
  async createBooking(
    @Body() dto: CreateBookingDto,
    @CurrentUser() user: any,
  ): Promise<BookingResponseDto> {
    return this.bookingsService.createBooking(dto, user.id);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'List all bookings for the currently authenticated customer',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'List of customer bookings',
    type: [BookingResponseDto],
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Authentication required',
  })
  async getMyBookings(@CurrentUser() user: any): Promise<BookingResponseDto[]> {
    return this.bookingsService.getMyBookings(user.id);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Get detailed booking information by ID',
    description: 'Only the booking owner or an administrator can access this endpoint.',
  })
  @ApiParam({ name: 'id', description: 'Booking unique ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Booking details',
    type: BookingResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.FORBIDDEN,
    description: 'Access denied: you do not own this booking',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Booking not found',
  })
  async getBookingById(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ): Promise<BookingResponseDto> {
    return this.bookingsService.getBookingById(id, user.id, user.role);
  }

  @Post(':id/cancel')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel an existing PENDING booking and release its held seats',
    description: 'Only the booking owner or an administrator can cancel a PENDING booking.',
  })
  @ApiParam({ name: 'id', description: 'Booking unique ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Booking cancelled and seats released',
    type: BookingResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Booking is not in PENDING status',
  })
  @ApiResponse({
    status: HttpStatus.FORBIDDEN,
    description: 'Access denied: you do not own this booking',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Booking not found',
  })
  async cancelBooking(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ): Promise<BookingResponseDto> {
    return this.bookingsService.cancelBooking(id, user.id, user.role);
  }
}
