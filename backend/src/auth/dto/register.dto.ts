import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { NoControlChars } from '../../common/validators';
import {
  IsAccountEmail,
  IsFullName,
  IsNewPassword,
  IsUsername,
} from './account-fields';
import { Trim } from './trim';

export class RegisterDto {
  @Trim()
  @IsString({ message: 'nama usaha harus berupa teks' })
  @IsNotEmpty({ message: 'nama usaha wajib diisi' })
  @MaxLength(100, { message: 'nama usaha maksimal 100 karakter' })
  @NoControlChars('nama usaha')
  businessName!: string;

  @IsFullName()
  @IsNotEmpty({ message: 'nama lengkap wajib diisi' })
  fullName!: string;

  @IsAccountEmail()
  email!: string;

  @IsUsername()
  username!: string;

  @IsNewPassword()
  password!: string;
}
