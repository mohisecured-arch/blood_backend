import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConfigurableNotificationProviders } from '../notifications/providers/configurable-providers.service';
import { AdminLoginDto, RequestOtpDto, VerifyOtpDto } from './dto/auth.dto';
export interface RequestMeta {
    ipAddress?: string;
    userAgent?: string;
    correlationId?: string;
}
export declare class AuthService {
    private readonly prisma;
    private readonly jwtService;
    private readonly configService;
    private readonly auditService;
    private readonly notificationProviders;
    private readonly logger;
    constructor(prisma: PrismaService, jwtService: JwtService, configService: ConfigService, auditService: AuditService, notificationProviders: ConfigurableNotificationProviders);
    private hashToken;
    private getRefreshExpiryDate;
    private issueTokenPair;
    requestOtp(dto: RequestOtpDto, meta: RequestMeta): Promise<{
        sent: boolean;
        expiresInSeconds: number;
        message: string;
        devOtpPreview?: string;
    }>;
    verifyOtp(dto: VerifyOtpDto, meta: RequestMeta): Promise<{
        accessToken: string;
        refreshToken: string;
        refreshTokenId: string;
        expiresIn: string;
        user: {
            id: string;
            displayName: string;
            email: string | null;
            preferredLocale: string;
            roles: import(".prisma/client").$Enums.RoleName[];
            donorId: string | null;
        };
    }>;
    adminLogin(dto: AdminLoginDto, meta: RequestMeta): Promise<{
        accessToken: string;
        refreshToken: string;
        refreshTokenId: string;
        expiresIn: string;
        user: {
            id: string;
            displayName: string;
            email: string | null;
            preferredLocale: string;
            roles: import(".prisma/client").$Enums.RoleName[];
            donorId: string | null;
        };
    }>;
    refreshTokens(rawRefreshToken: string | undefined, meta: RequestMeta): Promise<{
        accessToken: string;
        refreshToken: string;
        refreshTokenId: string;
        expiresIn: string;
        user: {
            id: string;
            displayName: string;
            email: string | null;
            preferredLocale: string;
            roles: import(".prisma/client").$Enums.RoleName[];
            donorId: string | null;
        };
    }>;
    logout(rawRefreshToken: string | undefined, actorUserId: string | undefined, meta: RequestMeta): Promise<{
        loggedOut: boolean;
    }>;
}
