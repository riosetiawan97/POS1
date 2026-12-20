import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { JwtPayload } from './jwt.strategy';

const INVALID_CREDENTIALS = 'Username atau password salah';
const FIRST_OUTLET_NAME = 'Cabang Utama';

type UserWithBusiness = Prisma.UserGetPayload<{
  include: { business: { select: { name: true } } };
}>;

// Register & login belum punya konteks tenant, jadi memakai client mentah
// (bukan `scoped`).
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { username: dto.username },
      include: { business: { select: { name: true } } },
    });
    // Pesan sama untuk user tak ada, password salah, dan user nonaktif.
    const passwordOk =
      !!user && (await bcrypt.compare(dto.password, user.password));
    if (!user || !passwordOk || !user.isActive) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
    return this.buildLoginResponse(user);
  }

  async register(dto: RegisterDto) {
    const password = await bcrypt.hash(dto.password, 10);
    let user: UserWithBusiness;
    try {
      // Satu transaksi: gagal di user (duplikat) membatalkan Business & Outlet.
      user = await this.prisma.$transaction(async (tx) => {
        const business = await tx.business.create({
          data: { name: dto.businessName },
        });
        await tx.outlet.create({
          data: { businessId: business.id, name: FIRST_OUTLET_NAME },
        });
        return tx.user.create({
          data: {
            businessId: business.id,
            username: dto.username,
            email: dto.email,
            fullName: dto.fullName,
            password,
            role: 'OWNER',
          },
          include: { business: { select: { name: true } } },
        });
      });
    } catch (e) {
      throw this.toConflict(e) ?? e;
    }
    return this.buildLoginResponse(user);
  }

  /** Dipakai bersama oleh login dan register. Tidak pernah memuat password. */
  private async buildLoginResponse(user: UserWithBusiness) {
    const outlets = await this.prisma.outlet.findMany({
      where:
        user.role === 'OWNER'
          ? { businessId: user.businessId }
          : { id: user.outletId ?? -1, businessId: user.businessId },
      select: { id: true, name: true },
      orderBy: { id: 'asc' },
    });
    const payload: JwtPayload = {
      sub: user.id,
      businessId: user.businessId,
      role: user.role,
    };
    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
        businessId: user.businessId,
        businessName: user.business.name,
        outletId: user.outletId,
      },
      outlets,
    };
  }

  private toConflict(e: unknown): ConflictException | null {
    if (
      !(e instanceof Prisma.PrismaClientKnownRequestError) ||
      e.code !== 'P2002'
    ) {
      return null;
    }
    const target = e.meta?.target;
    const fields = Array.isArray(target) ? target : [String(target ?? '')];
    const joined = fields.join(',');
    if (joined.includes('email')) {
      return new ConflictException('Email sudah dipakai');
    }
    if (joined.includes('username')) {
      return new ConflictException('Username sudah dipakai');
    }
    return new ConflictException('Data sudah dipakai');
  }
}
