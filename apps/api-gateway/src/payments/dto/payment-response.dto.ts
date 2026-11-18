import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentStatus, PaymentMethod } from '@seatsync/database';

export class PaymentResponseDto {
  @ApiProperty({ description: 'Unique payment identifier' })
  id!: string;

  @ApiProperty({ description: 'Associated booking ID' })
  bookingId!: string;

  @ApiProperty({ description: 'Payment amount in INR (calculated from booking)' })
  amount!: number;

  @ApiProperty({ description: 'Payment status', enum: PaymentStatus })
  status!: PaymentStatus;

  @ApiProperty({ description: 'Payment method', enum: PaymentMethod })
  method!: PaymentMethod;

  @ApiProperty({ description: 'Payment provider name', example: 'SIMULATOR' })
  provider!: string;

  @ApiPropertyOptional({ description: 'Unique provider transaction identifier' })
  providerTransactionId?: string | null;

  @ApiPropertyOptional({ description: 'Error message if payment failed or is pending' })
  errorMessage?: string | null;

  @ApiProperty({ description: 'Timestamp when payment was created' })
  createdAt!: Date;

  @ApiProperty({ description: 'Timestamp when payment was last updated' })
  updatedAt!: Date;
}
