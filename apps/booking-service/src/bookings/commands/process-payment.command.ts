import { PaymentSimulationScenario } from '../../payments/dto/initiate-payment.dto';

export class ProcessPaymentCommand {
  constructor(
    public readonly paymentId: string,
    public readonly simulationScenario?: PaymentSimulationScenario,
  ) {}
}
