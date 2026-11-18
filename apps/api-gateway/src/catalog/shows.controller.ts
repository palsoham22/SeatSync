import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { ShowsService } from './shows.service';
import { QueryShowsDto } from './dto/query-shows.dto';
import { SeatAvailabilityResponseDto } from './dto/seat-availability.dto';

@ApiTags('Catalog - Shows & Seats')
@Controller('api/shows')
export class ShowsController {
  constructor(private readonly showsService: ShowsService) {}

  @Get()
  @ApiOperation({ summary: 'List scheduled movie shows with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Paginated list of shows' })
  async findAll(@Query() query: QueryShowsDto): Promise<unknown> {
    return this.showsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get detailed show information by ID' })
  @ApiParam({ name: 'id', description: 'Show unique ID' })
  @ApiResponse({ status: 200, description: 'Show details' })
  @ApiResponse({ status: 404, description: 'Show not found' })
  async findById(@Param('id') id: string): Promise<unknown> {
    return this.showsService.findById(id);
  }

  @Get(':showId/seats')
  @ApiOperation({
    summary: 'Get real-time seat map and availability status for a show',
    description:
      'Returns all seats for the auditorium, their current inventory status (AVAILABLE, HELD, CONFIRMED), effective availability considering hold expirations, and price.',
  })
  @ApiParam({ name: 'showId', description: 'Show unique ID' })
  @ApiResponse({
    status: 200,
    description: 'Real-time seat layout and availability map',
    type: SeatAvailabilityResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Show not found' })
  async getSeatAvailability(
    @Param('showId') showId: string,
  ): Promise<SeatAvailabilityResponseDto> {
    return this.showsService.getSeatAvailability(showId);
  }
}
