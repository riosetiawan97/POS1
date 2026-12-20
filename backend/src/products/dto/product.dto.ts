import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateBy,
  ValidateIf,
} from 'class-validator';
import { Trim } from '../../auth/dto/trim';
import { IsOmittable, NoControlChars } from '../../common/validators';

/** Batas kolom Decimal(14,2) dan Int di PostgreSQL. */
const MAX_PRICE = 999999999999.99;
const MAX_STOCK = 2147483647;

const IsProductName = () =>
  applyDecorators(
    Trim(),
    IsString({ message: 'nama produk harus berupa teks' }),
    IsNotEmpty({ message: 'nama produk wajib diisi' }),
    MaxLength(100, { message: 'nama produk maksimal 100 karakter' }),
    NoControlChars('nama produk'),
  );

const IsCategory = () =>
  applyDecorators(
    Trim(),
    IsString({ message: 'kategori harus berupa teks' }),
    IsNotEmpty({ message: 'kategori tidak boleh kosong' }),
    MaxLength(50, { message: 'kategori maksimal 50 karakter' }),
    NoControlChars('kategori'),
  );

// Bukan @IsNumber({ maxDecimalPlaces }): itu melempar error untuk angka
// seperti 1e-7, sehingga jawabannya 500.
const IsPrice = () =>
  ValidateBy(
    {
      name: 'isPrice',
      validator: {
        validate: (value) =>
          typeof value === 'number' &&
          value >= 0 &&
          value <= MAX_PRICE &&
          Number(value.toFixed(2)) === value,
      },
    },
    {
      message: `harga harus berupa angka 0 sampai ${MAX_PRICE} dengan maksimal 2 desimal`,
    },
  );

/**
 * Form multipart mengirim teks. Hanya teks angka biasa yang diubah; sisanya
 * (termasuk "") dibiarkan agar ditolak validator, bukan menjadi 0.
 */
const NumberFromForm = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(value)
      ? Number(value)
      : value,
  );

const IsTrackStock = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      value === 'true' ? true : value === 'false' ? false : value,
    ),
    IsBoolean({ message: 'trackStock harus true atau false' }),
  );

export class CreateProductDto {
  @IsProductName()
  name!: string;

  /** Tidak dikirim berarti kategori bawaan di schema. */
  @IsOmittable()
  @IsCategory()
  category?: string;

  @NumberFromForm()
  @IsPrice()
  price!: number;

  @IsOmittable()
  @IsTrackStock()
  trackStock?: boolean;
}

/** Yang tidak dikirim tidak diubah. */
export class UpdateProductDto {
  @IsOmittable()
  @IsProductName()
  name?: string;

  @IsOmittable()
  @IsCategory()
  category?: string;

  @IsOmittable()
  @NumberFromForm()
  @IsPrice()
  price?: number;

  @IsOmittable()
  @IsTrackStock()
  trackStock?: boolean;
}

/** Stok & harga di cabang aktif. Yang tidak dikirim tidak diubah. */
export class UpdateOutletProductDto {
  @IsOmittable()
  @IsInt({ message: 'stok harus berupa bilangan bulat' })
  @Min(0, { message: 'stok minimal 0' })
  @Max(MAX_STOCK, { message: `stok maksimal ${MAX_STOCK}` })
  stock?: number;

  /** null menghapus harga khusus, kembali ke harga default produk. */
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsPrice()
  price?: number | null;
}
