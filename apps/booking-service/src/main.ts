import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger, ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const logger = new Logger('BookingService');
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  if (process.env.NODE_ENV === 'production' && !process.env.DATABASE_URL) {
    throw new Error('FATAL: DATABASE_URL environment variable is required in production.');
  }

  const port = process.env.BOOKING_SERVICE_PORT || 3002;
  await app.listen(port, '0.0.0.0');
  logger.log(`SeatSync Booking Service is running on: http://0.0.0.0:${port}`);
  logger.log(`Health endpoint: http://localhost:${port}/health`);
}
bootstrap();
