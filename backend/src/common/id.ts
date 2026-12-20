import {
  BadRequestException,
  NotFoundException,
  PipeTransform,
} from '@nestjs/common';

/** Id terbesar yang muat di kolom Int PostgreSQL. */
export const MAX_ID = 2147483647;

/**
 * Parameter id di URL. Bukan bilangan bulat: 400. Bilangan bulat yang tidak
 * mungkin menjadi id: 404, sama seperti id yang tidak ada.
 */
export class ParseIdPipe implements PipeTransform<string, number> {
  /** @param label nama datanya di pesan error, mis. "produk" */
  constructor(private readonly label: string) {}

  transform(value: string): number {
    if (!/^-?\d+$/.test(value)) {
      throw new BadRequestException(`id ${this.label} tidak valid`);
    }
    const id = Number(value);
    if (id < 1 || id > MAX_ID) {
      const name = this.label.charAt(0).toUpperCase() + this.label.slice(1);
      throw new NotFoundException(`${name} tidak ditemukan`);
    }
    return id;
  }
}
