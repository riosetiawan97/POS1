import { applyDecorators } from '@nestjs/common';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { NoControlChars } from '../../common/validators';
import { MaxPasswordBytes } from './password-bytes';
import { Trim, TrimLower } from './trim';

// Aturan field akun, dipakai bersama oleh register dan kelola user.

/** Tidak membedakan huruf besar/kecil: selalu disimpan dan dicari huruf kecil. */
export const IsUsername = () =>
  applyDecorators(
    TrimLower(),
    IsString({ message: 'username harus berupa teks' }),
    IsNotEmpty({ message: 'username wajib diisi' }),
    MaxLength(50, { message: 'username maksimal 50 karakter' }),
    NoControlChars('username'),
  );

export const IsFullName = () =>
  applyDecorators(
    Trim(),
    IsString({ message: 'nama lengkap harus berupa teks' }),
    MaxLength(100, { message: 'nama lengkap maksimal 100 karakter' }),
    NoControlChars('nama lengkap'),
  );

export const IsAccountEmail = () =>
  applyDecorators(
    TrimLower(),
    IsEmail({}, { message: 'email tidak valid' }),
    MaxLength(254, { message: 'email maksimal 254 karakter' }),
    NoControlChars('email'),
  );

export const IsNewPassword = () =>
  applyDecorators(
    IsString({ message: 'password harus berupa teks' }),
    MinLength(6, { message: 'password minimal 6 karakter' }),
    MaxPasswordBytes(),
  );
