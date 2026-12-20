import { ValidateBy, ValidateIf } from 'class-validator';

/** Boleh tidak dikirim, tetapi tidak boleh null. */
export const IsOmittable = () => ValidateIf((_, value) => value !== undefined);

/**
 * Menolak karakter kontrol (NUL, escape, baris baru, dst.). PostgreSQL tidak
 * bisa menyimpan NUL, sehingga tanpa ini jawabannya 500.
 */
export const NoControlChars = (label: string) =>
  ValidateBy(
    {
      name: 'noControlChars',
      validator: {
        validate: (value) =>
          typeof value !== 'string' || !/\p{Cc}/u.test(value),
      },
    },
    { message: `${label} tidak boleh berisi karakter kontrol` },
  );
