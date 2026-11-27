import { OtpPurpose } from '@prisma/client';
export declare class RequestOtpDto {
    phone: string;
    purpose?: OtpPurpose;
}
export declare class VerifyOtpDto {
    phone: string;
    code: string;
    purpose?: OtpPurpose;
}
export declare class AdminLoginDto {
    email: string;
    password: string;
}
export declare class RefreshTokenDto {
    refreshToken?: string;
}
