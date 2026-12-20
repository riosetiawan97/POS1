import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { TenantContext } from '../tenant/tenant-context';
import { createScopedPrisma, ScopedPrisma } from './scoped-prisma';

/**
 * Client mentah TANPA saringan usaha: hanya untuk auth & seed.
 * Modul lain wajib memakai `scoped`.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  readonly scoped: ScopedPrisma;

  constructor(tenant: TenantContext) {
    super();
    this.scoped = createScopedPrisma(this, tenant);
  }

  async onModuleInit() {
    await this.$connect();
  }
}
