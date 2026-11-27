"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const core_1 = require("@nestjs/core");
const swagger_1 = require("@nestjs/swagger");
const compression_1 = __importDefault(require("compression"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const helmet_1 = __importDefault(require("helmet"));
const nestjs_pino_1 = require("nestjs-pino");
const app_module_1 = require("./app.module");
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule, { bufferLogs: true });
    const logger = app.get(nestjs_pino_1.Logger);
    app.useLogger(logger);
    const configService = app.get(config_1.ConfigService);
    const nodeEnv = configService.get('NODE_ENV', 'development');
    const port = Number(configService.get('PORT', 3000));
    const httpAdapter = app.getHttpAdapter();
    const instance = httpAdapter.getInstance();
    instance.set?.('trust proxy', 1);
    if (nodeEnv === 'production' &&
        configService.get('OTP_PROVIDER', 'mock') === 'mock') {
        throw new Error('OTP_PROVIDER=mock is forbidden in production');
    }
    app.use((0, helmet_1.default)({
        contentSecurityPolicy: nodeEnv === 'production' ? undefined : false,
        crossOriginResourcePolicy: { policy: 'same-site' },
    }));
    app.use((0, compression_1.default)());
    app.use((0, cookie_parser_1.default)());
    const corsOrigins = configService
        .get('CORS_ORIGINS', 'http://localhost:4200')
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
        type: common_1.VersioningType.URI,
        defaultVersion: '1',
    });
    app.useGlobalPipes(new common_1.ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
    }));
    const swaggerEnabled = configService.get('SWAGGER_ENABLED', 'false') === 'true' &&
        nodeEnv !== 'production';
    if (swaggerEnabled) {
        const swaggerConfig = new swagger_1.DocumentBuilder()
            .setTitle('Nurnagar Blood Bank API')
            .setDescription('REST API documentation for Nurnagar Blood Bank (নুরনগর ব্লাড ব্যাংক)')
            .setVersion('1.0')
            .addBearerAuth()
            .build();
        const document = swagger_1.SwaggerModule.createDocument(app, swaggerConfig);
        swagger_1.SwaggerModule.setup('api/docs', app, document);
    }
    app.enableShutdownHooks();
    await app.listen(port, '0.0.0.0');
    logger.log(`Nurnagar Blood Bank API listening on 0.0.0.0:${port} (${nodeEnv})`);
}
void bootstrap();
//# sourceMappingURL=main.js.map