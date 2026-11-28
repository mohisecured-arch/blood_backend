import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const logger = app.get(Logger);
  app.useLogger(logger);

  const configService = app.get(ConfigService);
  const nodeEnv = configService.get<string>('NODE_ENV', 'development');
  const port = Number(configService.get('PORT', 3000));

  // Trust Render / Nginx reverse proxy headers for accurate client IP & rate limiting
  const httpAdapter = app.getHttpAdapter();
  const instance = httpAdapter.getInstance() as { set?: (k: string, v: unknown) => void };
  instance.set?.('trust proxy', 1);

  // Warn if OTP_PROVIDER is mock in production (AuthService still blocks mock OTP dispatch)
  if (
    nodeEnv === 'production' &&
    configService.get<string>('OTP_PROVIDER', 'mock') === 'mock'
  ) {
    logger.warn(
      'OTP_PROVIDER=mock in production: SMS OTP dispatch will be blocked until OTP_PROVIDER=sms and SMS gateway credentials are configured.',
    );
  }

  app.use(
    helmet({
      contentSecurityPolicy: nodeEnv === 'production' ? undefined : false,
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(compression());
  app.use(cookieParser());

  const corsOrigins = configService
    .get<string>('CORS_ORIGINS', 'http://localhost:4200')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Correlation-Id',
      'X-Requested-With',
    ],
  });

  app.setGlobalPrefix('api');
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const swaggerEnabled =
    configService.get<string>('SWAGGER_ENABLED', 'false') === 'true' &&
    nodeEnv !== 'production';

  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Nurnagar Blood Bank API')
      .setDescription(
        'REST API documentation for Nurnagar Blood Bank (নুরনগর ব্লাড ব্যাংক)',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  app.enableShutdownHooks();
  const httpServer = await app.listen(port, '0.0.0.0');
  // Prevent 502 Bad Gateway on Render/Nginx after idle keep-alive connection reuse
  httpServer.keepAliveTimeout = 120_000;
  httpServer.headersTimeout = 125_000;
  httpServer.requestTimeout = 120_000;
  logger.log(`Nurnagar Blood Bank API listening on 0.0.0.0:${port} (${nodeEnv})`);
}

void bootstrap();
