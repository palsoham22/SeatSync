import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger, ValidationPipe } from '@nestjs/common';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { INVENTORY_PACKAGE_NAME, INVENTORY_PROTO_PATH } from '@seatsync/proto';

async function bootstrap() {
  const logger = new Logger('InventoryService');
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  // Connect gRPC microservice transport
  const grpcPort = process.env.INVENTORY_GRPC_PORT || '50053';
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: INVENTORY_PACKAGE_NAME,
      protoPath: INVENTORY_PROTO_PATH,
      url: `0.0.0.0:${grpcPort}`,
    },
  });

  await app.startAllMicroservices();
  logger.log(`SeatSync Inventory gRPC Service is running on: 0.0.0.0:${grpcPort}`);

  if (process.env.NODE_ENV === 'production' && !process.env.DATABASE_URL) {
    throw new Error('FATAL: DATABASE_URL environment variable is required in production.');
  }

  const port = process.env.INVENTORY_SERVICE_PORT || 3003;
  await app.listen(port, '0.0.0.0');
  logger.log(`SeatSync Inventory Service is running on: http://0.0.0.0:${port}`);
  logger.log(`Health endpoint: http://localhost:${port}/health`);
}
bootstrap();
