import { Injectable } from '@nestjs/common';
import { HealthCheckResponse } from '@seatsync/shared';

@Injectable()
export class AppService {
  private readonly startTime = Date.now();

  getHealth(): HealthCheckResponse {
    return {
      status: 'ok',
      service: 'inventory-service',
      timestamp: new Date().toISOString(),
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
      version: '0.1.0',
    };
  }
}
