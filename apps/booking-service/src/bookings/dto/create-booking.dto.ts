import { IsNotEmpty, IsString, IsOptional, IsArray } from 'class-validator';

export class CreateBookingDto {
  @IsString()
  @IsNotEmpty()
  holdId!: string;

  @IsString()
  @IsNotEmpty()
  showId!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  seatIds?: string[];
}
