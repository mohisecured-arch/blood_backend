import { getQueueToken } from '@nestjs/bullmq';
import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { RoleName } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import {
  NOTIFICATION_QUEUE_NAME,
  NotificationsProcessor,
} from '../src/modules/notifications/notifications.processor';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Supertest API Integration Test Suite.
 * Uses an in-memory mock PrismaService when DATABASE_URL is unreachable in offline CI,
 * OR tests against the live PostgreSQL instance when RUN_LIVE_DB_E2E=true.
 */
describe('Nurnagar Blood Bank API (Supertest)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET =
      process.env.JWT_ACCESS_SECRET || 'test_jwt_access_secret_for_supertest_only_123456';
    process.env.JWT_REFRESH_SECRET =
      process.env.JWT_REFRESH_SECRET || 'test_jwt_refresh_secret_for_supertest_only_123456';

    const mockPrisma: Record<string, any> = {
      $connect: jest.fn(),
      $disconnect: jest.fn(),
      $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
      $transaction: jest.fn((arg: any): Promise<any> =>
        typeof arg === 'function' ? arg(mockPrisma) : Promise.all(arg),
      ),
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
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      campaign: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      faq: { findMany: jest.fn().mockResolvedValue([]) },
      websiteContent: { findFirst: jest.fn().mockResolvedValue(null) },
      systemSetting: { findMany: jest.fn().mockResolvedValue([]) },
      appUser: { findUnique: jest.fn().mockResolvedValue(null), update: jest.fn() },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };

    const builder = Test.createTestingModule({
      imports: [AppModule],
    });

    if (process.env.RUN_LIVE_DB_E2E !== 'true') {
      builder
        .overrideProvider(PrismaService)
        .useValue(mockPrisma)
        .overrideProvider(getQueueToken(NOTIFICATION_QUEUE_NAME))
        .useValue({ add: jest.fn(), close: jest.fn() })
        .overrideProvider(NotificationsProcessor)
        .useValue({ process: jest.fn() });
    }

    const moduleRef = await builder.compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('GET /api/v1/health returns ok with correlation id', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.headers['x-correlation-id']).toBeTruthy();
  });

  it('GET /api/v1/blood-groups returns blood group list', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/blood-groups')
      .expect(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('GET /api/v1/locations/divisions returns Bangladesh divisions', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/locations/divisions')
      .expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  it('GET /api/v1/donors/search validates UUID query parameters and returns paginated envelope', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/donors/search?bloodGroupId=not-a-uuid')
      .expect(400);

    const res = await request(app.getHttpServer())
      .get('/api/v1/donors/search?page=1&limit=10')
      .expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.meta).toBeDefined();
  });

  it('POST /api/v1/donors/register rejects invalid Bangladesh mobile numbers and missing terms', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/donors/register')
      .send({
        fullName: 'Test',
        phone: 'invalid',
        acceptedTerms: false,
      })
      .expect(400);
  });

  it('GET /api/v1/admin/dashboard rejects unauthenticated requests with 401', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard')
      .expect(401);
  });

  it('GET /api/v1/donor/profile rejects unauthenticated requests with 401', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/donor/profile')
      .expect(401);
  });

  it('GET /api/v1/public/statistics returns real aggregate payload', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/public/statistics')
      .expect(200);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.data.approvedDonors).toBe('number');
  });

  it('GET /api/v1/admin/tracking and /api/v1/donor/dashboard reject unauthenticated requests with 401', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/admin/tracking')
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/v1/admin/blood-requests/00000000-0000-0000-0000-000000000001/eligible-donors')
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/v1/admin/reports/operations')
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/v1/donor/dashboard')
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/donor/profile/photo')
      .expect(401);
    await request(app.getHttpServer())
      .delete('/api/v1/admin/donors/00000000-0000-0000-0000-000000000001/photo')
      .expect(401);
  });

  it('GET /api/v1/blood-requests/track/:trackingNumber returns 404 for unknown tracking number', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/blood-requests/track/NBB-2026-NONE01')
      .expect(404);
  });

  it('prevents unknown properties via forbidNonWhitelisted ValidationPipe', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .send({ phone: '01712345678', unexpectedRole: RoleName.SUPER_ADMIN })
      .expect(400);
  });

  it('POST /api/v1/auth/donor/login enforces validation and returns 401 when donor user is not found', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/donor/login')
      .send({ identifier: 'ab', password: '123' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/auth/donor/login')
      .send({ identifier: '01711000101', password: 'WrongPassword!' })
      .expect(401);
  });
});
