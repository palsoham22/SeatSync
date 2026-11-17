import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger } from '@nestjs/common';

async function bootstrap() {
  const logger = new Logger('BookingService');
  const app = await NestFactory.create(AppModule);
  app.enableCors();

  const port = process.env.BOOKING_SERVICE_PORT || process.env.PORT || 3002;
  await app.listen(port);
  logger.log(`SeatSync Booking Service is running on: http://localhost:${port}`);
  logger.log(`Health endpoint: http://localhost:${port}/health`);
}
bootstrap();
