import { IsOptional, IsString, IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class QueryShowsDto {
  @ApiPropertyOptional({ description: 'Filter by movie ID' })
  @IsOptional()
  @IsString()
  movieId?: string;

  @ApiPropertyOptional({ description: 'Filter by theatre ID' })
  @IsOptional()
  @IsString()
  theatreId?: string;

  @ApiPropertyOptional({ description: 'Filter by screen ID' })
  @IsOptional()
  @IsString()
  screenId?: string;

  @ApiPropertyOptional({ description: 'Filter by date in YYYY-MM-DD format (local date)' })
  @IsOptional()
  @IsString()
  date?: string;

  @ApiPropertyOptional({ description: 'Page number (default: 1)', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ description: 'Items per page (default: 10)', default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit: number = 10;
}
