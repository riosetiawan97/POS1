import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { ScopedTransaction } from '../prisma/scoped-prisma';
import { TenantContext } from '../tenant/tenant-context';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto';
import { toUserConflict } from './user-conflict';

/** Semua jawaban memakai bentuk ini; hash password tidak pernah dibaca. */
const userFields = {
  id: true,
  username: true,
  fullName: true,
  email: true,
  role: true,
  outletId: true,
  outlet: { select: { name: true } },
  isActive: true,
} satisfies Prisma.UserSelect;

const ACTIVE_OWNER = { role: 'OWNER', isActive: true } as const;

const hashPassword = (password: string) => bcrypt.hash(password, 10);

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContext,
  ) {}

  findAll() {
    return this.prisma.scoped.user.findMany({
      select: userFields,
      orderBy: { id: 'asc' },
    });
  }

  async create(dto: CreateUserDto) {
    const db = this.prisma.scoped;
    const outletId = await this.outletFor(db, dto.role, dto.outletId);
    const password = await hashPassword(dto.password);
    try {
      return await db.user.create({
        data: {
          username: dto.username,
          password,
          fullName: dto.fullName || null,
          email: dto.email || null,
          role: dto.role,
          outletId,
        },
        select: userFields,
      });
    } catch (e) {
      throw toUserConflict(e) ?? e;
    }
  }

  async update(id: number, dto: UpdateUserDto) {
    // Di luar transaksi: bcrypt lambat, dan kunci baris sebaiknya singkat.
    const password =
      dto.password === undefined ? undefined : await hashPassword(dto.password);
    try {
      return await this.prisma.scoped.$transaction(async (tx) => {
        const user = await this.lockUser(tx, id);
        const role = dto.role ?? user.role;
        const isActive = dto.isActive ?? user.isActive;
        if (role !== 'OWNER' || !isActive) {
          await this.assertOtherActiveOwner(tx, user);
        }
        if (dto.isActive === false) {
          this.assertNotSelf(id, 'menonaktifkan');
        }
        // Cabang lama hanya berlaku selama user tetap/menjadi kasir.
        const current = role === 'CASHIER' ? user.outletId : null;
        const requested = dto.outletId === undefined ? current : dto.outletId;
        const outletId = await this.outletFor(tx, role, requested);
        return tx.user.update({
          where: { id },
          data: {
            username: dto.username,
            password,
            fullName:
              dto.fullName === undefined ? undefined : dto.fullName || null,
            email: dto.email === undefined ? undefined : dto.email || null,
            role,
            outletId,
            isActive,
          },
          select: userFields,
        });
      });
    } catch (e) {
      throw toUserConflict(e) ?? e;
    }
  }

  async remove(id: number) {
    try {
      return await this.prisma.scoped.$transaction(async (tx) => {
        const user = await this.lockUser(tx, id);
        await this.assertOtherActiveOwner(tx, user);
        this.assertNotSelf(id, 'menghapus');
        return tx.user.delete({ where: { id }, select: userFields });
      });
    } catch (e) {
      // Yang menolak adalah foreign key Transaction. Kode error-nya tidak bisa
      // diandalkan: di PostgreSQL 18 pelanggaran ini (23001) tidak dikenali
      // Prisma 5 sebagai P2003.
      const fromDatabase =
        e instanceof Prisma.PrismaClientUnknownRequestError ||
        e instanceof Prisma.PrismaClientKnownRequestError;
      if (fromDatabase && (await this.hasTransactions(id))) {
        throw new ConflictException(
          'User sudah punya transaksi, tidak bisa dihapus. Nonaktifkan saja user ini.',
        );
      }
      throw e;
    }
  }

  /**
   * Mengunci user beserta semua owner aktif sampai transaksi selesai, lalu
   * membaca user itu. Dua owner yang saling menurunkan atau menonaktifkan
   * jadi bergiliran, dan yang kedua melihat hasil yang pertama.
   */
  private async lockUser(tx: ScopedTransaction, id: number) {
    const rows = await tx.user.findMany({
      where: { OR: [{ id }, ACTIVE_OWNER] },
      select: { id: true },
      orderBy: { id: 'asc' }, // urutan tetap, supaya tidak saling mengunci
    });
    for (const row of rows) {
      // Update tanpa perubahan = kunci baris; FOR UPDATE butuh query mentah,
      // yang diblokir di client ter-scope.
      await tx.user.updateMany({
        where: { id: row.id },
        data: { id: { increment: 0 } },
      });
    }
    const user = await tx.user.findUnique({
      where: { id },
      select: { id: true, role: true, outletId: true, isActive: true },
    });
    if (!user) {
      throw new NotFoundException('User tidak ditemukan');
    }
    return user;
  }

  /** Dipanggil sebelum `user` berhenti menjadi owner aktif; butuh lockUser. */
  private async assertOtherActiveOwner(
    tx: ScopedTransaction,
    user: { id: number; role: Role; isActive: boolean },
  ) {
    if (user.role !== 'OWNER' || !user.isActive) {
      return;
    }
    const others = await tx.user.count({
      where: { ...ACTIVE_OWNER, id: { not: user.id } },
    });
    if (others === 0) {
      throw new BadRequestException(
        'Usaha harus punya minimal satu owner aktif',
      );
    }
  }

  private assertNotSelf(id: number, action: string) {
    if (id === this.tenant.get().userId) {
      throw new BadRequestException(`Tidak bisa ${action} diri sendiri`);
    }
  }

  /** outletId yang disimpan: cabang milik usaha ini, atau null untuk owner. */
  private async outletFor(
    db: ScopedTransaction,
    role: Role,
    outletId: number | null | undefined,
  ): Promise<number | null> {
    if (role === 'OWNER') {
      if (outletId != null) {
        throw new BadRequestException('Owner tidak boleh punya cabang');
      }
      return null;
    }
    if (outletId == null) {
      throw new BadRequestException('Kasir wajib punya cabang');
    }
    if ((await db.outlet.count({ where: { id: outletId } })) === 0) {
      throw new BadRequestException('Cabang tidak ditemukan');
    }
    return outletId;
  }

  private async hasTransactions(userId: number) {
    return (
      (await this.prisma.scoped.transaction.count({ where: { userId } })) > 0
    );
  }
}
