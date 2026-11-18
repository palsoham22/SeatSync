import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

async function bootstrap() {
  const logger = new Logger('ApiGateway');
  const app = await NestFactory.create(AppModule);

  app.enableCors();

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('SeatSync API Gateway')
    .setDescription(
      'High-Concurrency Movie Ticket Booking Platform REST API — Authentication, Catalog, and Real-time Seat Availability',
    )
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'Authorization',
        description: 'Enter your JWT access token (Bearer <token>)',
        in: 'header',
      },
      'JWT-auth',
    )
    .addTag('Authentication', 'User registration, login, and profile')
    .addTag('Catalog - Movies', 'Movie catalog browsing and schedules')
    .addTag('Catalog - Theatres', 'Cinema venues and auditoriums')
    .addTag('Catalog - Shows & Seats', 'Showtimes and real-time seat availability')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    customSiteTitle: 'SeatSync API Documentation',
  });

  const port = process.env.API_GATEWAY_PORT || process.env.PORT || 3001;
  await app.listen(port);

  logger.log(`SeatSync API Gateway is running on: http://localhost:${port}`);
  logger.log(`Health endpoint: http://localhost:${port}/health`);
  logger.log(`Swagger OpenAPI documentation: http://localhost:${port}/api/docs`);
}
bootstrap();
