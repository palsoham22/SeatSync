import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger } from '@nestjs/common';

async function bootstrap() {
  const logger = new Logger('InventoryService');
  const app = await NestFactory.create(AppModule);
  app.enableCors();

  const port = process.env.INVENTORY_SERVICE_PORT || process.env.PORT || 3003;
  await app.listen(port);
  logger.log(`SeatSync Inventory Service is running on: http://localhost:${port}`);
  logger.log(`Health endpoint: http://localhost:${port}/health`);
}
bootstrap();
