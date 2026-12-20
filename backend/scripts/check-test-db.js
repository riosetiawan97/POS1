// Dijalankan sebelum perintah yang mengosongkan database. Tanpa .env.test,
// dotenv-cli diam saja dan Prisma memakai backend/.env (database sungguhan).
// DATABASE_URL tidak pernah ditampilkan karena memuat password.
const url = process.env.DATABASE_URL ?? '';

// Tepat satu segmen path: Prisma memakai segmen pertama sebagai nama database.
const isTestDb =
  URL.canParse(url) && /^\/[^/]+_test$/.test(new URL(url).pathname);

if (!isTestDb) {
  console.error(
    url === ''
      ? 'Ditolak: DATABASE_URL kosong. Buat backend/.env.test dari .env.test.example.'
      : 'Ditolak: nama database di DATABASE_URL harus berakhiran _test. Periksa backend/.env.test.',
  );
  process.exit(1);
}
