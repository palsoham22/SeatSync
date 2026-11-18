import { InitiatePaymentDto } from '../../payments/dto/initiate-payment.dto';

export class InitiatePaymentCommand {
  constructor(
    public readonly bookingId: string,
    public readonly userId: string,
    public readonly dto: InitiatePaymentDto,
    public readonly idempotencyKey?: string,
  ) {}
}
