import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsOptional, IsArray } from 'class-validator';

export class CreateBookingDto {
  @ApiProperty({
    description: 'Active Hold ID holding the requested seats',
    example: 'cm8hold0000001xyz99999999',
  })
  @IsString()
  @IsNotEmpty()
  holdId!: string;

  @ApiProperty({
    description: 'Show unique ID',
    example: 'cm8show00000001xyz11111111',
  })
  @IsString()
  @IsNotEmpty()
  showId!: string;

  @ApiPropertyOptional({
    description: 'Optional explicit seat IDs to double-verify with the hold',
    example: ['cm8seat00000001xyz00000001'],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  seatIds?: string[];
}
