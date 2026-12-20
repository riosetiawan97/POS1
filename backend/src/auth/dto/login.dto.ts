import { IsNotEmpty, IsString } from 'class-validator';
import { MaxPasswordBytes } from './password-bytes';
import { Trim } from './trim';

export class LoginDto {
  @Trim()
  @IsString({ message: 'username harus berupa teks' })
  @IsNotEmpty({ message: 'username wajib diisi' })
  username!: string;

  @IsString({ message: 'password harus berupa teks' })
  @IsNotEmpty({ message: 'password wajib diisi' })
  @MaxPasswordBytes()
  password!: string;
}
