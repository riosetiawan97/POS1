import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Trim } from '../../auth/dto/trim';

export class CreateOutletDto {
  @Trim()
  @IsString({ message: 'nama cabang harus berupa teks' })
  @IsNotEmpty({ message: 'nama cabang wajib diisi' })
  @MaxLength(100, { message: 'nama cabang maksimal 100 karakter' })
  name!: string;

  /** Kosong atau null berarti tanpa alamat. */
  @IsOptional()
  @Trim()
  @IsString({ message: 'alamat harus berupa teks' })
  @MaxLength(255, { message: 'alamat maksimal 255 karakter' })
  address?: string | null;
}

export class UpdateOutletDto {
  /** Boleh tidak dikirim, tetapi tidak boleh null. */
  @ValidateIf((_, value) => value !== undefined)
  @Trim()
  @IsString({ message: 'nama cabang harus berupa teks' })
  @IsNotEmpty({ message: 'nama cabang wajib diisi' })
  @MaxLength(100, { message: 'nama cabang maksimal 100 karakter' })
  name?: string;

  /** Kosong atau null menghapus alamat; tidak dikirim berarti tidak diubah. */
  @IsOptional()
  @Trim()
  @IsString({ message: 'alamat harus berupa teks' })
  @MaxLength(255, { message: 'alamat maksimal 255 karakter' })
  address?: string | null;
}
