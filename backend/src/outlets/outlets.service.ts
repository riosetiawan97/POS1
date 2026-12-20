import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TenantContext } from '../tenant/tenant-context';
import { CreateOutletDto, UpdateOutletDto } from './dto/outlet.dto';

/** Batas atas kolom Int di PostgreSQL. */
const MAX_ID = 2147483647;

const OUTLET_FIELDS = { id: true, name: true, address: true } as const;

@Injectable()
export class OutletsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContext,
  ) {}

  /** Owner: semua cabang usaha. Kasir: hanya cabangnya. */
  findAll() {
    const { role, outletId } = this.tenant.get();
    return this.prisma.scoped.outlet.findMany({
      where: role === 'OWNER' ? {} : { id: outletId ?? -1 },
      select: OUTLET_FIELDS,
      orderBy: { id: 'asc' },
    });
  }

  /** Cabang baru langsung punya baris stok (0) & harga default untuk semua produk. */
  create(dto: CreateOutletDto) {
    return this.prisma.scoped.$transaction(async (tx) => {
      const outlet = await tx.outlet.create({
        data: { name: dto.name, address: dto.address || null },
        select: OUTLET_FIELDS,
      });
      const products = await tx.product.findMany({ select: { id: true } });
      if (products.length > 0) {
        await tx.outletProduct.createMany({
          data: products.map((p) => ({
            outletId: outlet.id,
            productId: p.id,
            stock: 0,
          })),
        });
      }
      return outlet;
    });
  }

  async update(id: number, dto: UpdateOutletDto) {
    const outlet =
      id <= MAX_ID
        ? await this.prisma.scoped.outlet.findUnique({
            where: { id },
            select: { id: true },
          })
        : null;
    if (!outlet) {
      throw new NotFoundException('Cabang tidak ditemukan');
    }
    return this.prisma.scoped.outlet.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.address !== undefined && { address: dto.address || null }),
      },
      select: OUTLET_FIELDS,
    });
  }
}
