import { applyDecorators } from '@nestjs/common';
import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';
import { NoControlChars } from '../../common/validators';
import { MaxPasswordBytes } from './password-bytes';
import { Trim, TrimLower } from './trim';

// Aturan field akun, dipakai bersama oleh register dan kelola user.

export const IsUsername = () =>
  applyDecorators(
    Trim(),
    IsString({ message: 'username harus berupa teks' }),
    IsNotEmpty({ message: 'username wajib diisi' }),
    NoControlChars('username'),
  );

export const IsFullName = () =>
  applyDecorators(
    Trim(),
    IsString({ message: 'nama lengkap harus berupa teks' }),
    NoControlChars('nama lengkap'),
  );

export const IsAccountEmail = () =>
  applyDecorators(
    TrimLower(),
    IsEmail({}, { message: 'email tidak valid' }),
    NoControlChars('email'),
  );

export const IsNewPassword = () =>
  applyDecorators(
    IsString({ message: 'password harus berupa teks' }),
    MinLength(6, { message: 'password minimal 6 karakter' }),
    MaxPasswordBytes(),
  );
