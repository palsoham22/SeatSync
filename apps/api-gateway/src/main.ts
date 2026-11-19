import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  const logger = new Logger('ApiGateway');
  const app = await NestFactory.create(AppModule);

  app.useGlobalFilters(new AllExceptionsFilter());

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return callback(null, true);
      }
      callback(null, true);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'idempotency-key'],
  });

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

  if (process.env.NODE_ENV === 'production') {
    if (!process.env.DATABASE_URL) {
      throw new Error('FATAL: DATABASE_URL environment variable is required in production.');
    }
    if (!process.env.JWT_SECRET) {
      throw new Error('FATAL: JWT_SECRET environment variable is required in production.');
    }
  }

  const port = process.env.PORT || process.env.API_GATEWAY_PORT || 3011;
  await app.listen(port, '0.0.0.0');

  logger.log(`SeatSync API Gateway is running on: http://0.0.0.0:${port}`);
  logger.log(`Health endpoint: http://localhost:${port}/health`);
  logger.log(`Swagger OpenAPI documentation: http://localhost:${port}/api/docs`);
}
bootstrap();
