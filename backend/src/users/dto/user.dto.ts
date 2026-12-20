import { applyDecorators } from '@nestjs/common';
import { Role } from '@prisma/client';
import { IsBoolean, IsIn, IsInt, Max, Min, ValidateIf } from 'class-validator';
import {
  IsAccountEmail,
  IsFullName,
  IsNewPassword,
  IsUsername,
} from '../../auth/dto/account-fields';
import { MAX_ID } from '../../common/id';
import { IsOmittable } from '../../common/validators';

const ROLES = Object.values(Role);

const IsRole = () =>
  IsIn(ROLES, { message: `role harus salah satu dari: ${ROLES.join(', ')}` });

/** Boleh tidak dikirim, null, atau (setelah dipangkas) kosong. */
const IsClearable = () =>
  ValidateIf(
    (_, value) => value !== undefined && value !== null && value !== '',
  );

/** Hanya bentuknya; kepemilikan cabang dicek di service. */
const IsOutletId = () => {
  const message = 'outletId harus berupa id cabang';
  return applyDecorators(
    ValidateIf((_, value) => value !== undefined && value !== null),
    IsInt({ message }),
    Min(1, { message }),
    Max(MAX_ID, { message }),
  );
};

export class CreateUserDto {
  @IsUsername()
  username!: string;

  @IsNewPassword()
  password!: string;

  /** Kosong atau null berarti tanpa nama lengkap. */
  @IsClearable()
  @IsFullName()
  fullName?: string | null;

  /** Kosong atau null berarti tanpa email. */
  @IsClearable()
  @IsAccountEmail()
  email?: string | null;

  @IsRole()
  role!: Role;

  /** Wajib untuk CASHIER, tidak boleh diisi untuk OWNER. */
  @IsOutletId()
  outletId?: number | null;
}

/** Yang tidak dikirim tidak diubah. */
export class UpdateUserDto {
  @IsOmittable()
  @IsUsername()
  username?: string;

  @IsOmittable()
  @IsNewPassword()
  password?: string;

  /** Kosong atau null menghapus nama lengkap. */
  @IsClearable()
  @IsFullName()
  fullName?: string | null;

  /** Kosong atau null menghapus email. */
  @IsClearable()
  @IsAccountEmail()
  email?: string | null;

  @IsOmittable()
  @IsRole()
  role?: Role;

  @IsOutletId()
  outletId?: number | null;

  @IsOmittable()
  @IsBoolean({ message: 'isActive harus true atau false' })
  isActive?: boolean;
}
