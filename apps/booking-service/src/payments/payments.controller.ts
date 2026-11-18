import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Headers,
  BadRequestException,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { GetPaymentByIdQuery } from '../bookings/queries/get-payment-by-id.query';
import { ProcessPaymentCommand } from '../bookings/commands/process-payment.command';
import { PaymentResponseDto } from './dto/payment-response.dto';
import { PaymentSimulationScenario } from './dto/initiate-payment.dto';

@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get(':id')
  async getPaymentById(
    @Param('id') id: string,
    @Headers('x-user-id') headerUserId?: string,
    @Headers('x-user-role') headerUserRole?: string,
  ): Promise<PaymentResponseDto> {
    const userId = headerUserId;
    if (!userId) {
      throw new BadRequestException('User ID header (x-user-id) is required.');
    }
    const isAdmin = headerUserRole === 'ADMIN';
    return this.queryBus.execute(new GetPaymentByIdQuery(id, userId, isAdmin));
  }

  @Post(':id/process')
  async processPayment(
    @Param('id') id: string,
    @Body('scenario') scenario?: PaymentSimulationScenario,
  ): Promise<PaymentResponseDto> {
    return this.commandBus.execute(new ProcessPaymentCommand(id, scenario));
  }
}
