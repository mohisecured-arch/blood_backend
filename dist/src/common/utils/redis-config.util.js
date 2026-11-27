"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildRedisConnectionOptions = buildRedisConnectionOptions;
function buildRedisConnectionOptions(config) {
    const redisUrl = config.get('REDIS_URL')?.trim();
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
        host: config.get('REDIS_HOST', 'localhost'),
        port: Number(config.get('REDIS_PORT', 6379)),
        password: config.get('REDIS_PASSWORD') || undefined,
        db: Number(config.get('REDIS_DB', 0)),
    };
}
//# sourceMappingURL=redis-config.util.js.map