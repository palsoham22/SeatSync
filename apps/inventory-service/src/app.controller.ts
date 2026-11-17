import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';
import { HealthCheckResponse } from '@seatsync/shared';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('health')
  getHealth(): HealthCheckResponse {
    return this.appService.getHealth();
  }

  @Get()
  getRoot() {
    return {
      message: 'SeatSync Inventory Service is operational',
      healthCheck: '/health',
      service: 'inventory-service',
    };
  }
}
