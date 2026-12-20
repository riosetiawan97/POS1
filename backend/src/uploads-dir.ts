import { resolve } from 'path';

/**
 * Folder gambar yang disajikan di /uploads/: backend/uploads.
 * Dihitung dari folder kerja (sama seperti .env), bukan __dirname, karena
 * hasil build ada di dist/ yang dihapus setiap kali build.
 */
export const UPLOADS_DIR = resolve('uploads');
