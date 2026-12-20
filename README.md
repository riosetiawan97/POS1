# Warung POS

Aplikasi Point of Sales untuk banyak usaha (SaaS). Setiap usaha punya data sendiri, bisa punya
beberapa cabang, dengan harga dan stok per cabang.

- `backend/` — API NestJS + Prisma + PostgreSQL (port 3000)
- `frontend/` — Next.js (port 3012)
- `mobile/` — aplikasi Flutter lama, belum disesuaikan dengan API baru

## Menjalankan di komputer sendiri

Butuh Node.js 22 atau lebih baru dan PostgreSQL.

Bila PowerShell menolak menjalankan `npm.ps1`, pakai `npm.cmd` dan `npx.cmd` sebagai ganti `npm` dan `npx`.

### 1. Backend

```powershell
cd backend
npm install
Copy-Item .env.example .env
```

Buka `backend/.env`, lalu ganti:

- `GANTI_PASSWORD` dengan password user `postgres`. Karakter khusus harus ditulis sebagai kode
  URL, misalnya `@` menjadi `%40` dan `#` menjadi `%23`.
- `JWT_SECRET` dengan teks acak yang panjang. Buat dengan:
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

Lalu siapkan database (dibuat otomatis bila belum ada), isi data contoh, dan jalankan:

```powershell
npx prisma migrate deploy
npx prisma generate
npm run prisma:seed
npm run start:dev
```

### 2. Frontend

Di terminal lain:

```powershell
cd frontend
npm install
npm run dev
```

Buka http://localhost:3012. Alamat API bisa diubah lewat `NEXT_PUBLIC_API_URL`
(lihat `frontend/.env.example`).

### Akun contoh

Hanya untuk komputer sendiri. Jangan jalankan seed di server sungguhan.

| Usaha | Owner | Kasir |
|---|---|---|
| Kopi Senja | `owner1` / `owner123` | `kasir1a`, `kasir1b` / `kasir123` |
| Toko Makmur | `owner2` / `owner123` | `kasir2a`, `kasir2b` / `kasir123` |

## Tes

Tes memakai database terpisah, `pos1_test`, yang isinya dihapus setiap kali tes berjalan.

```powershell
cd backend
Copy-Item .env.test.example .env.test   # lalu isi password seperti di atas
npm run db:test:reset
npm test
npm run test:e2e
```

## Peran

- **Owner**: mengelola produk, harga dan stok per cabang, cabang, dan pengguna. Melihat semua cabang.
- **Kasir**: berjualan dan melihat riwayat di cabangnya sendiri.
