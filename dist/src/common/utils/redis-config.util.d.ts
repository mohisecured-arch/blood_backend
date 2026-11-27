import { ConfigService } from '@nestjs/config';
export interface RedisConnectionConfig {
    host: string;
    port: number;
    password?: string;
    username?: string;
    db?: number;
    tls?: Record<string, never>;
}
export declare function buildRedisConnectionOptions(config: ConfigService): RedisConnectionConfig;
