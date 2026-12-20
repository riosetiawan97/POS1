# Tahap 1 — Fondasi SaaS (multi-usaha + multi-cabang)

Tanggal: 2026-12-19
Status: menunggu persetujuan akhir pemilik

## Intent / why

Aplikasi POS1 (NestJS + Next.js + Prisma) saat ini adalah POS untuk satu toko. Pemilik ingin
menjadikannya produk SaaS: siapa pun pemilik usaha (apa pun produknya) bisa mendaftar di
website dan langsung punya sistem POS sendiri, dengan data yang terpisah dari usaha lain, dan
bisa punya beberapa cabang (outlet).

Tahap 1 adalah fondasi yang dipakai semua tahap berikutnya (kasir lengkap, produk & stok,
laporan, langganan berbayar, mobile). Tahap ini **tidak** menambah fitur kasir baru; tujuannya
fitur yang sudah ada (kasir, riwayat, inventory, users) berjalan di atas struktur multi-usaha
dan multi-cabang.

## Goals

1. **Daftar usaha (onboarding):** halaman register membuat sekaligus: Business, Outlet pertama
   ("Cabang Utama"), dan user OWNER. Setelah daftar, user langsung login dan bisa pakai kasir.
2. **Isolasi data per usaha:** user dari usaha A tidak bisa membaca/mengubah data usaha B lewat
   endpoint apa pun.
3. **Cabang (Outlet):**
   - Katalog produk milik usaha (berlaku di semua cabang).
   - **Harga bisa berbeda per cabang** (keputusan pemilik). Produk punya harga default; cabang
     boleh punya harga override.
   - **Stok dicatat per cabang.**
   - Transaksi tercatat di cabang tempat terjadinya, plus kasir yang membuatnya.
   - Kasir ditugaskan ke satu cabang; Owner bisa melihat/memilih semua cabang.
4. **Peran:** OWNER (pengganti ADMIN) dan CASHIER. Owner mengelola produk, harga/stok per
   cabang, cabang, dan user. Kasir hanya kasir + riwayat transaksi cabangnya.
5. **Database pindah ke PostgreSQL**, dengan Prisma tetap sebagai ORM.
6. **Konfigurasi lewat `.env`:** `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `PORT`;
   menghapus `'SECRET_KEY'` yang ditulis langsung di `auth.module.ts` dan `jwt.strategy.ts`.
7. **Tes isolasi:** tes e2e yang membuktikan usaha A tidak bisa melihat produk/transaksi/user
   usaha B, dan kasir cabang X tidak bisa bertransaksi di cabang Y.

## Non-goals (tahap ini)

- Diskon, pajak, kembalian, struk, refund (Tahap 2).
- Kategori sebagai tabel, SKU/barcode, stok masuk/opname (Tahap 3).
- Dashboard laporan (Tahap 4).
- Langganan/billing, super-admin platform, aplikasi Flutter (Tahap 5+).
- Verifikasi email / lupa password.

## Anti-goals (gagal walaupun "jalan")

- Ada satu saja endpoint yang mengembalikan data usaha lain.
- Penyaringan `businessId` ditulis manual di tiap query (rawan lupa) tanpa lapisan otomatis.
- Fitur yang sudah ada (kasir, riwayat, inventory, users, upload foto produk) rusak.

## Constraints

- Stack tetap: NestJS 11, Next.js 16 (App Router), Prisma 5, Tailwind 4, JWT di localStorage.
- Data SQLite yang lama (`prisma/dev.db`) adalah data contoh (dikonfirmasi pemilik); **tidak dimigrasikan** —
  dihapus dan diganti seed baru. Migrasi Prisma lama diganti baseline baru.
- Folder `mobile/` tidak disentuh.

## Approaches (dipilih bersama pemilik)

1. **Satu database, kolom `businessId` (+ `outletId` untuk data per cabang), disaring otomatis
   di lapisan Prisma** — DIPILIH. Paling sederhana dan murah, pola umum SaaS; risiko kebocoran
   ditutup dengan penyaringan otomatis + tes isolasi.
2. Schema PostgreSQL per usaha — isolasi lebih kuat, tapi migrasi ke ratusan schema dan dukungan
   Prisma lemah.
3. Database per usaha — terlalu berat untuk sekarang.

Model cabang: katalog per usaha, **harga override per cabang**, stok per cabang (dipilih pemilik).

## Model data (arah, detail diserahkan ke builder)

```
Business      id, name, createdAt
Outlet        id, businessId, name, address?, createdAt
User          id, businessId, outletId? (wajib untuk CASHIER), username (unik global),
              password, fullName?, email? (unik global), role OWNER|CASHIER, isActive
Product       id, businessId, name, category (string dulu), price (harga default), image?,
              trackStock Boolean default true, createdAt  — field stock DIHAPUS dari Product
ProductImage  (seperti sekarang; ikut Product)
OutletProduct id, outletId, productId, price? (null = pakai harga default), stock Int
              unik (outletId, productId)
Transaction   id, businessId, outletId, userId (kasir), totalAmount, paymentMethod, createdAt
TransactionItem (seperti sekarang; price = harga efektif cabang saat transaksi)
```

- Uang: tetap `Float` di tahap ini untuk menghindari perubahan besar? **Tidak** — pindah ke
  `Decimal` sekarang karena pindah database adalah momen termurah. (Keputusan saya.)
- Produk baru otomatis punya baris `OutletProduct` (stok 0, harga null) di semua cabang; cabang
  baru otomatis mendapat baris untuk semua produk.

## Perilaku utama

- **Register** (`POST /auth/register`, publik): input nama usaha, nama pemilik, email, username,
  password → buat Business + Outlet "Cabang Utama" + User OWNER dalam satu transaksi DB → balas
  token seperti login. Register publik tidak lagi membuat CASHIER.
- **JWT payload:** `sub` (userId), `businessId`, `role`. `outletId` kasir tidak disimpan di token,
  tetapi dibaca dari database di setiap request.
- **Konteks tenant:** dari JWT, disimpan per-request (mis. `AsyncLocalStorage`/`nestjs-cls`);
  Prisma client extension menambahkan `where: { businessId }` pada read/update/delete dan mengisi
  `businessId` pada create, untuk model yang punya `businessId`. Model anak (OutletProduct,
  TransactionItem, ProductImage) dijaga lewat relasi induknya.
- **Cabang aktif:** Kasir selalu di `outletId` miliknya (server mengabaikan nilai dari klien).
  Owner memilih cabang di UI (pemilih cabang di sidebar), dikirim sebagai `outletId` di request;
  server memvalidasi bahwa cabang itu milik usahanya.
- **Kasir (`/`):** daftar produk menampilkan harga efektif & stok cabang aktif; checkout
  mengurangi `OutletProduct.stock` cabang itu secara atomik, mencatat `outletId` dan `userId`.
  **Aturan stok (dipilih pemilik):** produk `trackStock = true` ditolak bila stok cabang kurang
  (update bersyarat `stock >= qty`, pesan error jelas). Produk `trackStock = false` selalu bisa
  dijual dan stoknya tidak dikurangi. Owner mengatur `trackStock` di Inventory.
- **Riwayat:** kasir melihat transaksi cabangnya; owner melihat cabang terpilih atau "semua".
- **Inventory (owner):** CRUD produk (harga default) + tabel per cabang untuk set stok & harga
  override.
- **Cabang (owner, halaman baru `/outlets`):** daftar, tambah, ubah nama/alamat. Hapus cabang
  tidak disediakan di tahap ini.
- **Users (owner):** tambah kasir dengan memilih cabangnya; owner tambahan boleh dibuat.
  Tidak bisa menonaktifkan/menghapus diri sendiri.

## Keputusan tambahan (dari review builder; keputusan saya, bisa dikoreksi pemilik)

- **Foto produk:** tetap file statis publik, tapi nama file acak 32 karakter (tidak bisa ditebak).
  Tidak ada endpoint foto yang dijaga di tahap ini.
- **Cabang aktif untuk owner:** layar kasir dan pengaturan stok/harga selalu butuh satu cabang
  terpilih (default: cabang pertama). Opsi "Semua cabang" hanya di Riwayat. Cabang dikirim lewat
  header `X-Outlet-Id` di setiap request; untuk kasir header diabaikan.
- **Perubahan peran/cabang/nonaktif user berlaku langsung:** guard memuat user dari database tiap
  request (bukan hanya percaya isi JWT). User nonaktif langsung ditolak.
- **Owner terakhir dilindungi:** tidak bisa menonaktifkan, menghapus, atau menurunkan peran OWNER
  aktif terakhir di satu usaha.

## Lingkungan lokal

- PostgreSQL (dipilih pemilik), dipasang di Windows dari postgresql.org; belum terpasang saat
  desain ini ditulis.
- `backend/.env.example` di-commit; `.env` tidak.
- Seed: 2 usaha contoh (masing-masing 2 cabang, 1 owner, 1 kasir per cabang, beberapa produk)
  supaya isolasi bisa dicoba manual.

## Diserahkan ke builder

- Cara persis implementasi tenant context & Prisma extension.
- Validasi DTO (disarankan `class-validator`, karena saat ini body bertipe `any`).
- Struktur halaman/komponen frontend, selama alur di atas terpenuhi.
- Bentuk respons API, selama frontend diperbarui bersamaan.
