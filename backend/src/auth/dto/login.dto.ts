import { IsNotEmpty, IsString } from 'class-validator';
import { IsUsername } from './account-fields';
import { MaxPasswordBytes } from './password-bytes';

export class LoginDto {
  @IsUsername()
  username!: string;

  @IsString({ message: 'password harus berupa teks' })
  @IsNotEmpty({ message: 'password wajib diisi' })
  @MaxPasswordBytes()
  password!: string;
}
