import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../auth/dto/trim';
import { IsOmittable, NoControlChars } from '../../common/validators';

export class CreateOutletDto {
  @Trim()
  @IsString({ message: 'nama cabang harus berupa teks' })
  @IsNotEmpty({ message: 'nama cabang wajib diisi' })
  @MaxLength(100, { message: 'nama cabang maksimal 100 karakter' })
  @NoControlChars('nama cabang')
  name!: string;

  /** Kosong atau null berarti tanpa alamat. */
  @IsOptional()
  @Trim()
  @IsString({ message: 'alamat harus berupa teks' })
  @MaxLength(255, { message: 'alamat maksimal 255 karakter' })
  @NoControlChars('alamat')
  address?: string | null;
}

export class UpdateOutletDto {
  @IsOmittable()
  @Trim()
  @IsString({ message: 'nama cabang harus berupa teks' })
  @IsNotEmpty({ message: 'nama cabang wajib diisi' })
  @MaxLength(100, { message: 'nama cabang maksimal 100 karakter' })
  @NoControlChars('nama cabang')
  name?: string;

  /** Kosong atau null menghapus alamat; tidak dikirim berarti tidak diubah. */
  @IsOptional()
  @Trim()
  @IsString({ message: 'alamat harus berupa teks' })
  @MaxLength(255, { message: 'alamat maksimal 255 karakter' })
  @NoControlChars('alamat')
  address?: string | null;
}
