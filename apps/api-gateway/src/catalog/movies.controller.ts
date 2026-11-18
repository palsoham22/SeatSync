import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { MoviesService } from './movies.service';
import { QueryMoviesDto } from './dto/query-movies.dto';

@ApiTags('Catalog - Movies')
@Controller('api/movies')
export class MoviesController {
  constructor(private readonly moviesService: MoviesService) {}

  @Get()
  @ApiOperation({ summary: 'List movies with optional filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Paginated list of movies' })
  async findAll(@Query() query: QueryMoviesDto): Promise<unknown> {
    return this.moviesService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get movie details by ID' })
  @ApiParam({ name: 'id', description: 'Movie unique ID' })
  @ApiResponse({ status: 200, description: 'Movie details' })
  @ApiResponse({ status: 404, description: 'Movie not found' })
  async findById(@Param('id') id: string): Promise<unknown> {
    return this.moviesService.findById(id);
  }

  @Get(':id/shows')
  @ApiOperation({ summary: 'Get upcoming scheduled shows for a movie' })
  @ApiParam({ name: 'id', description: 'Movie unique ID' })
  @ApiQuery({ name: 'city', required: false, description: 'Filter shows by theatre city' })
  @ApiQuery({ name: 'date', required: false, description: 'Filter shows by date (YYYY-MM-DD)' })
  @ApiResponse({ status: 200, description: 'List of scheduled shows for the movie' })
  @ApiResponse({ status: 404, description: 'Movie not found' })
  async findShowsForMovie(
    @Param('id') id: string,
    @Query('city') city?: string,
    @Query('date') date?: string,
  ): Promise<unknown> {
    return this.moviesService.findShowsForMovie(id, city, date);
  }
}
