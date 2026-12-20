import { randomBytes } from 'crypto';
import { mkdir, rm, writeFile } from 'fs/promises';
import { basename, join } from 'path';
import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  HttpException,
  Logger,
  PayloadTooLargeException,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { UPLOADS_DIR } from '../uploads-dir';

const FIELD = 'files';
const MAX_FILES = 10;
const MAX_FILE_MB = 5;
const URL_PREFIX = '/uploads/';

/** Tipe gambar yang diterima dan ekstensi file-nya di disk. */
const EXTENSIONS: ReadonlyMap<string, string> = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif'],
]);

/**
 * Membaca gambar multipart ke memori. Belum ada yang ditulis ke disk, jadi
 * request yang ditolak tidak meninggalkan file.
 */
export class ProductImagesInterceptor extends FilesInterceptor(
  FIELD,
  MAX_FILES,
  {
    storage: memoryStorage(),
    // +1: multer menolak file yang ukurannya tepat sama dengan batas.
    limits: { fileSize: MAX_FILE_MB * 1024 * 1024 + 1 },
    fileFilter: (_req, file, accept) => {
      if (EXTENSIONS.has(file.mimetype)) {
        accept(null, true);
      } else {
        accept(
          new BadRequestException(
            'Gambar harus berformat JPG, PNG, WEBP, atau GIF',
          ),
          false,
        );
      }
    },
  },
) {
  async intercept(context: ExecutionContext, next: CallHandler) {
    try {
      // Error dari handler tidak lewat sini: handler baru berjalan setelah
      // Observable yang dikembalikan di-subscribe.
      return await super.intercept(context, next);
    } catch (e) {
      throw translateUploadError(e);
    }
  }
}

function translateUploadError(e: unknown): unknown {
  if (e instanceof PayloadTooLargeException) {
    return new BadRequestException(`Ukuran gambar maksimal ${MAX_FILE_MB} MB`);
  }
  if (!(e instanceof HttpException)) {
    return e;
  }
  // Pesan multer untuk file ke-11 sama dengan untuk nama kolom yang salah.
  if (e.message === `Unexpected field - ${FIELD}`) {
    return new BadRequestException(`Maksimal ${MAX_FILES} gambar`);
  }
  if (e.message.startsWith('Unexpected field')) {
    return new BadRequestException(`Gambar harus dikirim di kolom "${FIELD}"`);
  }
  return e;
}

/**
 * Menulis gambar ke disk lalu menjalankan `save` dengan URL-nya. Bila salah
 * satunya gagal, semua file tadi dihapus lagi.
 */
export async function withSavedImages<T>(
  files: Express.Multer.File[],
  save: (urls: string[]) => Promise<T>,
): Promise<T> {
  const urls = files.map(
    (file) =>
      `${URL_PREFIX}${randomBytes(16).toString('hex')}.${EXTENSIONS.get(file.mimetype)}`,
  );
  try {
    if (files.length > 0) {
      await mkdir(UPLOADS_DIR, { recursive: true });
    }
    for (const [i, file] of files.entries()) {
      await writeFile(pathOf(urls[i]), file.buffer);
    }
    return await save(urls);
  } catch (e) {
    await removeImages(urls);
    throw e;
  }
}

/** Sebisanya: kegagalan hanya dicatat di log. */
export async function removeImages(urls: string[]): Promise<void> {
  for (const url of urls) {
    try {
      await rm(pathOf(url), { force: true });
    } catch (e) {
      new Logger('ProductImages').warn(`Gagal menghapus ${url}: ${String(e)}`);
    }
  }
}

const pathOf = (url: string) => join(UPLOADS_DIR, basename(url));
