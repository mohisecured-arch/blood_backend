import { PrismaService } from '../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
export declare class HealthController {
    private readonly prisma;
    private readonly configService;
    constructor(prisma: PrismaService, configService: ConfigService);
    liveness(): {
        status: string;
        service: string;
        timestamp: string;
    };
    readiness(): Promise<{
        status: string;
        checks: Record<string, string>;
        timestamp: string;
    }>;
}
