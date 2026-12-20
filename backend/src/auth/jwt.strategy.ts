import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type JwtPayload = { sub: number; businessId: number; role: Role };

/** Isi `request.user`: dari DB, bukan dari klaim token. */
export type AuthUser = {
  userId: number;
  businessId: number;
  role: Role;
  outletId: number | null;
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const secret = config.get<string>('JWT_SECRET');
    if (!secret) {
      throw new Error('JWT_SECRET belum diset di environment (.env)');
    }
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: Partial<JwtPayload>): Promise<AuthUser> {
    if (!Number.isInteger(payload.sub)) {
      throw new UnauthorizedException();
    }
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        businessId: true,
        role: true,
        outletId: true,
        isActive: true,
      },
    });
    if (!user?.isActive || user.businessId !== payload.businessId) {
      throw new UnauthorizedException();
    }
    return {
      userId: user.id,
      businessId: user.businessId,
      role: user.role,
      outletId: user.outletId,
    };
  }
}
