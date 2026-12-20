import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

/** Username/email yang sudah dipakai menjadi 409; error lain: null. */
export function toUserConflict(e: unknown): ConflictException | null {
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
