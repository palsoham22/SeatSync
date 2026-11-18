import { Injectable, Logger } from '@nestjs/common';
import { PaymentStatus, PaymentMethod } from '@seatsync/database';
import { PaymentSimulationScenario } from './dto/initiate-payment.dto';

export interface SimulationResult {
  status: PaymentStatus;
  providerTransactionId: string | null;
  errorMessage: string | null;
  isTimeout: boolean;
}

@Injectable()
export class PaymentSimulatorService {
  private readonly logger = new Logger(PaymentSimulatorService.name);

  /**
   * Process a simulated payment.
   * If running in development/test and a scenario is provided, simulates that specific scenario.
   * In production, always executes deterministic standard simulator flow.
   */
  async processPayment(
    amount: number,
    method: PaymentMethod,
    scenario?: PaymentSimulationScenario,
  ): Promise<SimulationResult> {
    const isDevOrTest =
      process.env.NODE_ENV !== 'production' ||
      process.env.ENABLE_PAYMENT_SIMULATOR === 'true';

    const effectiveScenario: PaymentSimulationScenario =
      isDevOrTest && scenario ? scenario : 'SUCCESS';

    this.logger.log(
      `[PaymentSimulator] Processing ₹${amount} via ${method}. Scenario: ${effectiveScenario}`,
    );

    const randomSuffix = Math.random().toString(36).substring(2, 10);
    const txId = `sim_tx_${Date.now()}_${randomSuffix}`;

    switch (effectiveScenario) {
      case 'SUCCESS':
        return {
          status: PaymentStatus.SUCCESS,
          providerTransactionId: txId,
          errorMessage: null,
          isTimeout: false,
        };

      case 'FAILED':
        return {
          status: PaymentStatus.FAILED,
          providerTransactionId: txId,
          errorMessage: 'Simulated card declined: insufficient funds.',
          isTimeout: false,
        };

      case 'PENDING':
        return {
          status: PaymentStatus.PENDING,
          providerTransactionId: txId,
          errorMessage: 'Payment pending banking authorization.',
          isTimeout: false,
        };

      case 'TIMEOUT':
        return {
          status: PaymentStatus.PENDING,
          providerTransactionId: null,
          errorMessage: 'Simulated payment gateway timeout.',
          isTimeout: true,
        };

      default:
        return {
          status: PaymentStatus.SUCCESS,
          providerTransactionId: txId,
          errorMessage: null,
          isTimeout: false,
        };
    }
  }
}
