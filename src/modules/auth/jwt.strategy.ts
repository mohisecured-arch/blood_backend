import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { RoleName } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';

export interface JwtPayload {
  sub: string;
  roles: RoleName[];
  type: 'access';
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const secret = configService.get<string>('JWT_ACCESS_SECRET');
    if (!secret) {
      throw new Error('JWT_ACCESS_SECRET must be configured');
    }
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    if (payload.type !== 'access' || !payload.sub) {
      throw new UnauthorizedException('Invalid access token');
    }

    const user = await this.prisma.appUser.findUnique({
      where: { id: payload.sub },
      include: {
        userRoles: { include: { role: true } },
        donorProfile: { select: { id: true, isDeleted: true } },
      },
    });

    if (!user || !user.isActive || user.isLocked) {
      throw new UnauthorizedException('Account is inactive or locked');
    }

    return {
      userId: user.id,
      email: user.email,
      phoneE164: user.phoneE164,
      displayName: user.displayName,
      roles: user.userRoles.map((ur) => ur.role.name),
      donorId:
        user.donorProfile && !user.donorProfile.isDeleted
          ? user.donorProfile.id
          : null,
    };
  }
}
