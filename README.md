# Nurnagar Blood Bank — Backend API

NestJS + Prisma + PostgreSQL + BullMQ REST API (`/api/v1`).

## Render Deployment Settings
- **Build Command:** `npm ci && npm run build`
- **Pre-Deploy Command:** `npx prisma migrate deploy && npx tsx prisma/seed.ts`
- **Start Command:** `node dist/main.js` (or `npm run start:prod` to auto-run `prisma migrate deploy`)
- **Health Check Path:** `/api/v1/health`

## Required Render Environment Variables
- `NODE_ENV=production`
- `DATABASE_URL` = Internal PostgreSQL URL from Render (`postgresql://...@<host>:5432/<db>?schema=public`)
- `JWT_ACCESS_SECRET` = 64-char random secret
- `JWT_REFRESH_SECRET` = 64-char random secret
- `CORS_ORIGINS` = `https://<your-frontend-service>.onrender.com`
- `OTP_PROVIDER=sms` (plus `SMS_PROVIDER_URL`, `SMS_PROVIDER_API_KEY`, `SMS_SENDER_ID` for live SMS OTP)
- `COOKIE_SECURE=true`
- `SWAGGER_ENABLED=false`
- `SEED_SUPER_ADMIN_EMAIL` & `SEED_SUPER_ADMIN_PASSWORD` (used by `prisma/seed.ts`)
- Optional `REDIS_URL` = Render Key Value internal URL (recommended for background notification retries)
