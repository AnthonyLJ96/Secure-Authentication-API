import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationError, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { useContainer } from 'class-validator';
import { ValidationException } from './exceptions/ValidationException.exception';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Configure class-validator to use NestJS DI container
  useContainer(app.select(AppModule), { fallbackOnErrors: true });

  // Enable cookie parser
  app.use(cookieParser());

  // Enable CORS
  app.enableCors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
  });

  // Set global prefix for all routes
  app.setGlobalPrefix('api');

  // Enable validation globally
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (validationErrors: ValidationError[]) => {
        // I'll send the first error as message
        let firstError = 'Validation failed';
        if (validationErrors[0]) {
          firstError = Object.values(validationErrors[0].constraints || {})[0];
        }
        const errors = validationErrors.map((error) => ({
          field: error.property,
          value: error.value,
          message:
            Object.values(error.constraints || {})[0] || 'Validation failed',
          constraints: Object.keys(error.constraints || {}),
        }));
        return new ValidationException(errors, firstError);
      },
    }),
  );
  await app.listen(process.env.PORT ?? 3000);
  console.log(`Application is running on: ${await app.getUrl()}`);
}
bootstrap();
