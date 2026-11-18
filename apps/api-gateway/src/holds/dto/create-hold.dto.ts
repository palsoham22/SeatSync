import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsNotEmpty,
  IsString,
  IsOptional,
  IsIn,
  ArrayMinSize,
} from 'class-validator';

export class CreateHoldDto {
  @ApiProperty({
    description: 'Array of seat unique IDs to hold',
    example: ['cm8seat00000001xyz00000001', 'cm8seat00000001xyz00000002'],
    type: [String],
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'seatIds must contain at least one seat ID.' })
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  seatIds!: string[];

  @ApiPropertyOptional({
    description:
      'Seat locking concurrency strategy. Defaults to PESSIMISTIC if omitted.',
    enum: ['PESSIMISTIC', 'OPTIMISTIC'],
    example: 'PESSIMISTIC',
  })
  @IsOptional()
  @IsString()
  @IsIn(['PESSIMISTIC', 'OPTIMISTIC'], {
    message: 'strategy must be either PESSIMISTIC or OPTIMISTIC',
  })
  strategy?: 'PESSIMISTIC' | 'OPTIMISTIC';
}
