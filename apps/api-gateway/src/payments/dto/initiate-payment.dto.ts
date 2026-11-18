import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { PaymentMethod } from '@seatsync/database';

export class InitiatePaymentDto {
  @ApiPropertyOptional({
    description: 'Payment method: UPI, CARD, or WALLET',
    enum: PaymentMethod,
    default: PaymentMethod.CARD,
  })
  @IsOptional()
  @IsEnum(PaymentMethod, {
    message: 'Payment method must be one of: UPI, CARD, WALLET',
  })
  method?: PaymentMethod;

  @ApiPropertyOptional({
    description:
      'Deterministic simulator override (development/testing only). Options: SUCCESS, FAILED, PENDING, TIMEOUT',
    example: 'SUCCESS',
  })
  @IsOptional()
  @IsString()
  simulationScenario?: 'SUCCESS' | 'FAILED' | 'PENDING' | 'TIMEOUT';
}
