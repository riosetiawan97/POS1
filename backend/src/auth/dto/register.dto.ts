import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';
import { MaxPasswordBytes } from './password-bytes';
import { Trim, TrimLower } from './trim';

export class RegisterDto {
  @Trim()
  @IsString({ message: 'nama usaha harus berupa teks' })
  @IsNotEmpty({ message: 'nama usaha wajib diisi' })
  businessName!: string;

  @Trim()
  @IsString({ message: 'nama lengkap harus berupa teks' })
  @IsNotEmpty({ message: 'nama lengkap wajib diisi' })
  fullName!: string;

  @TrimLower()
  @IsEmail({}, { message: 'email tidak valid' })
  email!: string;

  @Trim()
  @IsString({ message: 'username harus berupa teks' })
  @IsNotEmpty({ message: 'username wajib diisi' })
  username!: string;

  @IsString({ message: 'password harus berupa teks' })
  @MinLength(6, { message: 'password minimal 6 karakter' })
  @MaxPasswordBytes()
  password!: string;
}
