import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { TheatresService } from './theatres.service';
import { QueryTheatresDto } from './dto/query-theatres.dto';

@ApiTags('Catalog - Theatres')
@Controller('api/theatres')
export class TheatresController {
  constructor(private readonly theatresService: TheatresService) {}

  @Get()
  @ApiOperation({ summary: 'List theatres with optional city filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Paginated list of theatres' })
  async findAll(@Query() query: QueryTheatresDto): Promise<unknown> {
    return this.theatresService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get theatre details and screen layout by ID' })
  @ApiParam({ name: 'id', description: 'Theatre unique ID' })
  @ApiResponse({ status: 200, description: 'Theatre details' })
  @ApiResponse({ status: 404, description: 'Theatre not found' })
  async findById(@Param('id') id: string): Promise<unknown> {
    return this.theatresService.findById(id);
  }

  @Get(':id/screens')
  @ApiOperation({ summary: 'Get all auditoriums / screens for a specific theatre' })
  @ApiParam({ name: 'id', description: 'Theatre unique ID' })
  @ApiResponse({ status: 200, description: 'List of screens in the theatre' })
  @ApiResponse({ status: 404, description: 'Theatre not found' })
  async findScreensByTheatreId(@Param('id') id: string): Promise<unknown> {
    return this.theatresService.findScreensByTheatreId(id);
  }
}
