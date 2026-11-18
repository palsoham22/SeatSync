import { PaymentStatus, PaymentMethod } from '@seatsync/database';

export class PaymentResponseDto {
  id!: string;
  bookingId!: string;
  amount!: number;
  status!: PaymentStatus;
  method!: PaymentMethod;
  provider!: string;
  providerTransactionId?: string | null;
  errorMessage?: string | null;
  createdAt!: Date;
  updatedAt!: Date;
}
