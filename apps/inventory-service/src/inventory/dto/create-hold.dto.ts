import { IsArray, IsNotEmpty, IsString, IsOptional, IsIn, ArrayMinSize } from 'class-validator';

export class CreateHoldDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'seatIds must contain at least one seat ID.' })
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  seatIds!: string[];

  @IsOptional()
  @IsString()
  @IsIn(['PESSIMISTIC', 'OPTIMISTIC'], {
    message: 'strategy must be either PESSIMISTIC or OPTIMISTIC',
  })
  strategy?: 'PESSIMISTIC' | 'OPTIMISTIC';

  @IsOptional()
  @IsString()
  userId?: string;
}
