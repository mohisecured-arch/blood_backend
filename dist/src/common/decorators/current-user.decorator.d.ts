import { RoleName } from '@prisma/client';
export interface AuthenticatedUser {
    userId: string;
    email: string | null;
    phoneE164: string | null;
    displayName: string;
    roles: RoleName[];
    donorId?: string | null;
}
export declare const CurrentUser: (...dataOrPipes: (import("@nestjs/common").PipeTransform<any, any> | import("@nestjs/common").Type<import("@nestjs/common").PipeTransform<any, any>> | keyof AuthenticatedUser | undefined)[]) => ParameterDecorator;
