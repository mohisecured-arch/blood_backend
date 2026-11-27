"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const bullmq_1 = require("@nestjs/bullmq");
const common_1 = require("@nestjs/common");
const testing_1 = require("@nestjs/testing");
const client_1 = require("@prisma/client");
const supertest_1 = __importDefault(require("supertest"));
const app_module_1 = require("../src/app.module");
const notifications_processor_1 = require("../src/modules/notifications/notifications.processor");
const prisma_service_1 = require("../src/prisma/prisma.service");
describe('Nurnagar Blood Bank API (Supertest)', () => {
    let app;
    beforeAll(async () => {
        process.env.NODE_ENV = 'test';
        process.env.JWT_ACCESS_SECRET =
            process.env.JWT_ACCESS_SECRET || 'test_jwt_access_secret_for_supertest_only_123456';
        process.env.JWT_REFRESH_SECRET =
            process.env.JWT_REFRESH_SECRET || 'test_jwt_refresh_secret_for_supertest_only_123456';
        const mockPrisma = {
            $connect: jest.fn(),
            $disconnect: jest.fn(),
            $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
            $transaction: jest.fn((arg) => typeof arg === 'function' ? arg(mockPrisma) : Promise.all(arg)),
            bloodGroup: {
                findMany: jest.fn().mockResolvedValue([
                    { id: '11111111-1111-1111-1111-111111111111', code: 'O+', nameEn: 'O Positive', nameBn: 'ও পজিটিভ', rhFactor: 'POSITIVE', sortOrder: 5 },
                ]),
                findUnique: jest.fn().mockResolvedValue({
                    id: '11111111-1111-1111-1111-111111111111',
                    code: 'O+',
                    isActive: true,
                }),
            },
            location: {
                findMany: jest.fn().mockResolvedValue([
                    {
                        id: '22222222-2222-2222-2222-222222222222',
                        parentId: null,
                        type: 'DIVISION',
                        code: 'DIV-3',
                        slug: 'khulna',
                        nameEn: 'Khulna',
                        nameBn: 'খুলনা',
                        isDefaultSearch: true,
                        sortOrder: 3,
                    },
                ]),
                findFirst: jest.fn().mockResolvedValue(null),
            },
            donor: {
                findMany: jest.fn().mockResolvedValue([]),
                count: jest.fn().mockResolvedValue(0),
                groupBy: jest.fn().mockResolvedValue([]),
            },
            donation: { count: jest.fn().mockResolvedValue(0) },
            bloodRequest: {
                findMany: jest.fn().mockResolvedValue([]),
                count: jest.fn().mockResolvedValue(0),
            },
            campaign: {
                findMany: jest.fn().mockResolvedValue([]),
                count: jest.fn().mockResolvedValue(0),
            },
            faq: { findMany: jest.fn().mockResolvedValue([]) },
            websiteContent: { findFirst: jest.fn().mockResolvedValue(null) },
            systemSetting: { findMany: jest.fn().mockResolvedValue([]) },
            auditLog: { create: jest.fn().mockResolvedValue({}) },
        };
        const builder = testing_1.Test.createTestingModule({
            imports: [app_module_1.AppModule],
        });
        if (process.env.RUN_LIVE_DB_E2E !== 'true') {
            builder
                .overrideProvider(prisma_service_1.PrismaService)
                .useValue(mockPrisma)
                .overrideProvider((0, bullmq_1.getQueueToken)(notifications_processor_1.NOTIFICATION_QUEUE_NAME))
                .useValue({ add: jest.fn(), close: jest.fn() })
                .overrideProvider(notifications_processor_1.NotificationsProcessor)
                .useValue({ process: jest.fn() });
        }
        const moduleRef = await builder.compile();
        app = moduleRef.createNestApplication();
        app.setGlobalPrefix('api');
        app.enableVersioning({ type: common_1.VersioningType.URI, defaultVersion: '1' });
        app.useGlobalPipes(new common_1.ValidationPipe({
            whitelist: true,
            forbidNonWhitelisted: true,
            transform: true,
        }));
        await app.init();
    });
    afterAll(async () => {
        if (app) {
            await app.close();
        }
    });
    it('GET /api/v1/health returns ok with correlation id', async () => {
        const res = await (0, supertest_1.default)(app.getHttpServer())
            .get('/api/v1/health')
            .expect(200);
        expect(res.body.success).toBe(true);
        expect(res.body.data.status).toBe('ok');
        expect(res.headers['x-correlation-id']).toBeTruthy();
    });
    it('GET /api/v1/blood-groups returns blood group list', async () => {
        const res = await (0, supertest_1.default)(app.getHttpServer())
            .get('/api/v1/blood-groups')
            .expect(200);
        expect(res.body.success).toBe(true);
        expect(Array.isArray(res.body.data)).toBe(true);
    });
    it('GET /api/v1/locations/divisions returns Bangladesh divisions', async () => {
        const res = await (0, supertest_1.default)(app.getHttpServer())
            .get('/api/v1/locations/divisions')
            .expect(200);
        expect(res.body.success).toBe(true);
        expect(res.body.data.length).toBeGreaterThan(0);
    });
    it('GET /api/v1/donors/search validates UUID query parameters and returns paginated envelope', async () => {
        await (0, supertest_1.default)(app.getHttpServer())
            .get('/api/v1/donors/search?bloodGroupId=not-a-uuid')
            .expect(400);
        const res = await (0, supertest_1.default)(app.getHttpServer())
            .get('/api/v1/donors/search?page=1&limit=10')
            .expect(200);
        expect(res.body.success).toBe(true);
        expect(res.body.meta).toBeDefined();
    });
    it('POST /api/v1/donors/register rejects invalid Bangladesh mobile numbers and missing terms', async () => {
        await (0, supertest_1.default)(app.getHttpServer())
            .post('/api/v1/donors/register')
            .send({
            fullName: 'Test',
            phone: 'invalid',
            acceptedTerms: false,
        })
            .expect(400);
    });
    it('GET /api/v1/admin/dashboard rejects unauthenticated requests with 401', async () => {
        await (0, supertest_1.default)(app.getHttpServer())
            .get('/api/v1/admin/dashboard')
            .expect(401);
    });
    it('GET /api/v1/donor/profile rejects unauthenticated requests with 401', async () => {
        await (0, supertest_1.default)(app.getHttpServer())
            .get('/api/v1/donor/profile')
            .expect(401);
    });
    it('GET /api/v1/public/statistics returns real aggregate payload', async () => {
        const res = await (0, supertest_1.default)(app.getHttpServer())
            .get('/api/v1/public/statistics')
            .expect(200);
        expect(res.body.success).toBe(true);
        expect(typeof res.body.data.approvedDonors).toBe('number');
    });
    it('prevents unknown properties via forbidNonWhitelisted ValidationPipe', async () => {
        await (0, supertest_1.default)(app.getHttpServer())
            .post('/api/v1/auth/otp/request')
            .send({ phone: '01712345678', unexpectedRole: client_1.RoleName.SUPER_ADMIN })
            .expect(400);
    });
});
//# sourceMappingURL=app.e2e-spec.js.map