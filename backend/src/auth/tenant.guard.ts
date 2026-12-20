import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { TenantContext } from '../tenant/tenant-context';
import { AuthUser } from './jwt.strategy';

/** Batas atas kolom Int di PostgreSQL. */
const MAX_ID = 2147483647;

/**
 * Menentukan cabang aktif lalu mengisi TenantContext.
 * Harus berjalan setelah JwtAuthGuard; pakai lewat `@Auth()`.
 */
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(
    private readonly tenant: TenantContext,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user: AuthUser }>();
    const { userId, businessId, role } = request.user;
    const outletId =
      role === 'OWNER'
        ? await this.ownerOutlet(businessId, request.get('X-Outlet-Id'))
        : this.cashierOutlet(request.user);
    this.tenant.set({ userId, businessId, role, outletId });
    return true;
  }

  private cashierOutlet({ outletId }: AuthUser): number {
    if (outletId === null) {
      throw new ForbiddenException('Kasir belum ditempatkan di cabang');
    }
    return outletId;
  }

  private async ownerOutlet(
    businessId: number,
    header: string | undefined,
  ): Promise<number | null> {
    if (!header || header === 'all') {
      return null;
    }
    const id = /^\d+$/.test(header) ? Number(header) : 0;
    if (id === 0) {
      throw new BadRequestException('X-Outlet-Id tidak valid');
    }
    // Client mentah: konteks belum terisi, jadi businessId disaring di sini.
    const outlet =
      id <= MAX_ID
        ? await this.prisma.outlet.findFirst({
            where: { id, businessId },
            select: { id: true },
          })
        : null;
    if (!outlet) {
      throw new ForbiddenException('Cabang bukan milik usaha ini');
    }
    return outlet.id;
  }
}
