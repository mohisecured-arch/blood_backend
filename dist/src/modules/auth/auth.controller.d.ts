import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { AuthService } from './auth.service';
import { AdminLoginDto, RefreshTokenDto, RequestOtpDto, VerifyOtpDto } from './dto/auth.dto';
export declare class AuthController {
    private readonly authService;
    private readonly configService;
    constructor(authService: AuthService, configService: ConfigService);
    private extractMeta;
    private setRefreshCookie;
    private clearRefreshCookie;
    private assertCsrfSafeForCookie;
    requestOtp(dto: RequestOtpDto, req: Request): Promise<{
        sent: boolean;
        expiresInSeconds: number;
        message: string;
        devOtpPreview?: string;
    }>;
    verifyOtp(dto: VerifyOtpDto, req: Request, res: Response): Promise<{
        accessToken: string;
        refreshToken: string;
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
    adminLogin(dto: AdminLoginDto, req: Request, res: Response): Promise<{
        accessToken: string;
        refreshToken: string;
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
    refresh(dto: RefreshTokenDto, req: Request, res: Response): Promise<{
        accessToken: string;
        refreshToken: string;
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
    logout(dto: RefreshTokenDto, user: AuthenticatedUser | undefined, req: Request, res: Response): Promise<{
        loggedOut: boolean;
    }>;
}
