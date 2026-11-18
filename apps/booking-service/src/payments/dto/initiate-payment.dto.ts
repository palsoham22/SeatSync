import { IsEnum, IsOptional, IsString } from 'class-validator';
import { PaymentMethod } from '@seatsync/database';

export type PaymentSimulationScenario =
  | 'SUCCESS'
  | 'FAILED'
  | 'PENDING'
  | 'TIMEOUT';

export class InitiatePaymentDto {
  @IsOptional()
  @IsEnum(PaymentMethod, {
    message: 'Payment method must be one of: UPI, CARD, WALLET',
  })
  method?: PaymentMethod;

  /**
   * Development & test simulation override. Ignored in production environment.
   */
  @IsOptional()
  @IsString()
  simulationScenario?: PaymentSimulationScenario;
}
