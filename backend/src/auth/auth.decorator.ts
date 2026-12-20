import { applyDecorators, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from './jwt-auth.guard';
import { Roles } from './roles.decorator';
import { RolesGuard } from './roles.guard';
import { TenantGuard } from './tenant.guard';

/**
 * Wajib login, isi TenantContext, lalu cek role. Tanpa argumen: semua role.
 * Module pemakainya harus meng-import PrismaModule (dibutuhkan TenantGuard).
 */
export const Auth = (...roles: Role[]) =>
  applyDecorators(
    UseGuards(JwtAuthGuard, TenantGuard, RolesGuard),
    Roles(...roles),
  );
