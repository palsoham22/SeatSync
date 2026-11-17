import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger } from '@nestjs/common';

async function bootstrap() {
  const logger = new Logger('ApiGateway');
  const app = await NestFactory.create(AppModule);
  app.enableCors();

  const port = process.env.API_GATEWAY_PORT || process.env.PORT || 3001;
  await app.listen(port);
  logger.log(`SeatSync API Gateway is running on: http://localhost:${port}`);
  logger.log(`Health endpoint: http://localhost:${port}/health`);
}
bootstrap();
