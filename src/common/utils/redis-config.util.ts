import { ConfigService } from '@nestjs/config';

export interface RedisConnectionConfig {
  host: string;
  port: number;
  password?: string;
  username?: string;
  db?: number;
  tls?: Record<string, never>;
}

export function isRedisConfigured(config: ConfigService): boolean {
  return Boolean(
    config.get<string>('REDIS_URL')?.trim() ||
      config.get<string>('REDIS_HOST')?.trim(),
  );
}

/**
 * Resolves Redis connection options from REDIS_URL (used by Render Key Value / managed Redis)
 * or discrete REDIS_HOST / REDIS_PORT / REDIS_PASSWORD environment variables.
 */
export function buildRedisConnectionOptions(
  config: ConfigService,
): RedisConnectionConfig {
  const redisUrl = config.get<string>('REDIS_URL')?.trim();
  if (redisUrl) {
    const parsed = new URL(redisUrl);
    const dbFromPath = parsed.pathname.replace('/', '');
    return {
      host: parsed.hostname,
      port: Number(parsed.port || 6379),
      username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
      password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
      db: dbFromPath ? Number(dbFromPath) : 0,
      ...(parsed.protocol === 'rediss:' ? { tls: {} } : {}),
    };
  }

  return {
    host: config.get<string>('REDIS_HOST', 'localhost'),
    port: Number(config.get('REDIS_PORT', 6379)),
    password: config.get<string>('REDIS_PASSWORD') || undefined,
    db: Number(config.get('REDIS_DB', 0)),
  };
}
