# Tahap 1 — Fondasi SaaS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menjadikan POS1 aplikasi multi-usaha (SaaS) dengan cabang: daftar usaha, data terisolasi per usaha, harga & stok per cabang, peran OWNER/CASHIER, di atas PostgreSQL.

**Architecture:** Satu database PostgreSQL; tabel milik usaha punya `businessId`. Konteks tenant (user, usaha, cabang aktif) diambil dari DB per request oleh guard dan disimpan di `nestjs-cls`; `PrismaService.scoped` adalah Prisma client extension yang otomatis menyaring/mengisi `businessId`. Frontend mengirim `X-Outlet-Id` lewat satu helper API.

**Tech Stack:** NestJS 11, Prisma 5 (PostgreSQL), nestjs-cls, class-validator, Jest + supertest (e2e), Next.js 16, Tailwind 4.

**Spec:** `docs/superpowers/specs/2026-12-19-saas-foundation-design.md`

## Global Constraints

- Peran hanya `OWNER` dan `CASHIER` (ADMIN dihapus di semua kode).
- Uang bertipe Prisma `Decimal` (`@db.Decimal(14,2)`); dikirim ke frontend sebagai number (serialisasi `Number(x)`).
- Konfigurasi hanya dari env: `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN` (default `1d`), `PORT` (default 3000). Tidak ada `'SECRET_KEY'` di kode.
- Kasir: `outletId` selalu dari DB, header `X-Outlet-Id` diabaikan.
- Owner: layar kasir & stok/harga butuh satu cabang; "semua cabang" hanya di riwayat (`X-Outlet-Id: all`).
- Produk `trackStock=true` ditolak bila stok cabang kurang; `trackStock=false` selalu terjual dan stok tidak berubah.
- OWNER aktif terakhir tidak bisa dinonaktifkan/dihapus/diturunkan perannya.
- Nama file upload acak 32 hex karakter (sudah ada; dipertahankan).
- Folder `mobile/` tidak disentuh. Data SQLite lama dibuang.

## Review Focus

1. Request owner dengan `X-Outlet-Id` milik usaha lain → 403 (tes di Task 3).
2. Dua checkout bersamaan menghabiskan stok terakhir → hanya satu yang sukses (update bersyarat; tes di Task 7).
3. Kasir yang dinonaktifkan masih memegang token valid → 401 di request berikutnya (tes di Task 3).
4. Register dengan username/email yang sudah dipakai usaha lain → 409, tanpa Business/Outlet yatim (tes di Task 4).
5. Checkout item dengan `productId` milik usaha lain → 400 "produk tidak ditemukan" (tes di Task 7).

## Prasyarat

PostgreSQL terpasang di Windows. Pemilik sendiri membuat `backend/.env` dari `.env.example` dan mengisi password. Database `pos1` dan `pos1_test` dibuat (`createdb` atau pgAdmin).

---

### Task 1: PostgreSQL, env, schema baru, seed

**Files:**
- Modify: `backend/prisma/schema.prisma`, `backend/prisma/seed.ts`, `backend/package.json`, `backend/src/auth/auth.module.ts`, `backend/src/auth/jwt.strategy.ts`, `backend/.gitignore`
- Create: `backend/.env.example`, `backend/.env.test.example`
- Delete: `backend/prisma/dev.db`, `backend/prisma/migrations/*` (diganti migrasi `init_saas`)

**Interfaces:**
- Produces: model Prisma `Business, Outlet, User, Product, ProductImage, OutletProduct, Transaction, TransactionItem` persis seperti bagian "Model data" di spec; `User.role` enum `Role { OWNER CASHIER }`; `User.isActive Boolean @default(true)`; `Product.trackStock Boolean @default(true)`; `OutletProduct @@unique([outletId, productId])`; index `businessId` di Outlet/User/Product/Transaction.
- Produces: script npm `prisma:seed` (`ts-node prisma/seed.ts`), `test:e2e` memuat `.env.test` (via `dotenv-cli`: `dotenv -e .env.test -- jest --config ./test/jest-e2e.json --runInBand`), `db:test:reset` (`dotenv -e .env.test -- prisma migrate reset --force --skip-seed`).
- Seed: usaha "Kopi Senja" (cabang "Senja Kemang", "Senja Depok"; owner `owner1`/`owner123`; kasir `kasir1a`, `kasir1b` /`kasir123`) dan "Toko Makmur" (cabang "Makmur Pusat", "Makmur Cabang 2"; `owner2`; `kasir2a`, `kasir2b`). 5 produk per usaha, satu ber-`trackStock=false`, stok 20 per cabang, satu harga override di cabang kedua.

- [ ] **Step 1:** Ubah datasource ke `postgresql`, tulis schema baru, `JwtModule.registerAsync` membaca `JWT_SECRET`/`JWT_EXPIRES_IN` dari `process.env` (lempar error saat bootstrap bila `JWT_SECRET` kosong); `JwtStrategy` sama.
- [ ] **Step 2:** Hapus migrasi lama & `dev.db`, jalankan `npx prisma migrate dev --name init_saas`. Expected: migrasi dibuat dan diterapkan ke `pos1`.
- [ ] **Step 3:** Tulis seed, jalankan `npm run prisma:seed`. Expected: tanpa error; `npx prisma studio` menampilkan 2 Business, 4 Outlet, 6 User.
- [ ] **Step 4:** `npm run build`. Expected: kompilasi gagal hanya di service lama yang memakai `stock`/`ADMIN` — dicatat, diperbaiki di task berikutnya (jangan stub).
- [ ] **Step 5:** Commit `feat(db): schema multi-usaha & multi-cabang di PostgreSQL`.

### Task 2: Konteks tenant & Prisma scoped

**Files:**
- Create: `backend/src/tenant/tenant.module.ts`, `backend/src/tenant/tenant-context.ts`, `backend/src/prisma/scoped-prisma.ts`
- Modify: `backend/src/prisma/prisma.service.ts`, `backend/src/app.module.ts`
- Test: `backend/src/prisma/scoped-prisma.spec.ts` (pakai DB test)

**Interfaces:**
- Produces: `type TenantState = { userId: number; businessId: number; role: 'OWNER' | 'CASHIER'; outletId: number | null }` (outletId = cabang aktif, `null` untuk owner tanpa pilihan/“all”).
- Produces: `TenantContext` (injectable, bungkus `ClsService`): `get(): TenantState` (lempar `UnauthorizedException` bila kosong), `set(s: TenantState): void`, `requireOutlet(): number` (lempar `BadRequestException('Pilih cabang terlebih dahulu')` bila null).
- Produces: `PrismaService.scoped` — `$extends` query untuk model `Outlet, User, Product, Transaction`: operasi `findMany/findFirst/findUnique*/count/aggregate/update/updateMany/delete/deleteMany` mendapat `where.businessId = ctx.businessId` (`findUnique` diubah ke `findFirst`); `create/createMany` mengisi `businessId`. `PrismaService` sendiri tetap tanpa saringan (dipakai hanya oleh auth & seed).

- [ ] **Step 1: Tes gagal** — `scoped-prisma.spec.ts`: dengan dua usaha dibuat via client mentah, `cls.run` set tenant usaha A lalu `scoped.product.findMany()` hanya mengembalikan produk A; `scoped.product.findUnique({where:{id: produkB.id}})` → `null`; `scoped.product.create({data:{name:'X',price:1}})` tersimpan dengan `businessId` A; `scoped.product.update({where:{id: produkB.id}, ...})` → melempar (record tidak ditemukan).
- [ ] **Step 2:** `npx dotenv -e .env.test -- jest src/prisma/scoped-prisma.spec.ts` → FAIL.
- [ ] **Step 3:** Implementasi (install `nestjs-cls`; `ClsModule.forRoot({ global: true, middleware: { mount: true } })`).
- [ ] **Step 4:** Tes → PASS.
- [ ] **Step 5:** Commit `feat(tenant): konteks tenant dan prisma ter-scope`.

### Task 3: Guard autentikasi & cabang aktif

**Files:**
- Modify: `backend/src/auth/jwt.strategy.ts`, `backend/src/auth/roles.guard.ts`, `backend/src/auth/roles.decorator.ts`
- Create: `backend/src/auth/tenant.guard.ts`, `backend/test/helpers.ts`
- Test: `backend/test/auth-guard.e2e-spec.ts`

**Interfaces:**
- Consumes: `TenantContext.set`.
- Produces: JWT payload `{ sub: userId, businessId, role }`. `JwtStrategy.validate` memuat user dari DB (client mentah); user tidak ada atau `isActive=false` → 401. `TenantGuard` (dipasang setelah `JwtAuthGuard`, sebelum `RolesGuard`, pada setiap controller ter-auth) menentukan cabang aktif: CASHIER → `user.outletId`; OWNER → header `X-Outlet-Id` (angka: harus milik usaha, else 403; `all`/kosong → `null`), lalu `TenantContext.set`.
- Produces: `@Roles('OWNER' | 'CASHIER' ...)`; dekorator `@Auth(...roles)` = `UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)` + `Roles`.
- Produces (test helper): `createTestApp(): Promise<INestApplication>`, `resetDb()`, `seedTwoBusinesses(): Promise<{ a: Fixture; b: Fixture }>` dengan `Fixture = { businessId, outlets: [id, id], ownerToken, cashierTokens: [t, t], productIds: number[] }`.

- [ ] **Step 1: Tes gagal** — endpoint uji `GET /outlets` (sementara kembalikan `TenantContext.get()` lewat controller kecil di test module, atau tunggu Task 5 — pilih yang pertama): owner A + `X-Outlet-Id` cabang B → 403; kasir A + `X-Outlet-Id` cabang lain → konteks tetap cabang kasir; set `isActive=false` lalu request dengan token lama → 401; token tanpa header → 401.
- [ ] **Step 2:** `npm run test:e2e -- auth-guard` → FAIL.
- [ ] **Step 3:** Implementasi.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5:** Commit `feat(auth): guard tenant, cabang aktif, user nonaktif ditolak`.

### Task 4: Register usaha & login

**Files:**
- Modify: `backend/src/auth/auth.controller.ts`, `backend/src/auth/auth.service.ts`, `backend/src/main.ts`
- Create: `backend/src/auth/dto/register.dto.ts`, `backend/src/auth/dto/login.dto.ts`
- Test: `backend/test/auth.e2e-spec.ts`

**Interfaces:**
- Produces: `POST /auth/register` body `{ businessName, fullName, email, username, password(min 6) }` → 201 `{ access_token, user: { id, username, fullName, role:'OWNER', businessId, businessName, outletId: null } , outlets: [{id,name}] }`. Satu `$transaction`: Business + Outlet "Cabang Utama" + User OWNER.
- Produces: `POST /auth/login` → bentuk respons sama (kasir: `outletId` cabangnya, `outlets` hanya cabangnya).
- `main.ts`: `ValidationPipe({ whitelist: true, transform: true })` global.

- [ ] **Step 1: Tes gagal** — register sukses → token bisa memanggil endpoint ter-auth, `outlets[0].name === 'Cabang Utama'`; username duplikat → 409 dan jumlah Business tidak bertambah; password 3 karakter → 400; login password salah → 401; login kasir mengembalikan `outletId` cabangnya.
- [ ] **Step 2:** FAIL. **Step 3:** Implementasi (install `class-validator class-transformer`; tangkap Prisma `P2002` → `ConflictException`). **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(auth): daftar usaha membuat owner dan cabang utama`.

### Task 5: Cabang (outlets)

**Files:**
- Create: `backend/src/outlets/outlets.module.ts`, `outlets.controller.ts`, `outlets.service.ts`, `dto/outlet.dto.ts`
- Test: `backend/test/outlets.e2e-spec.ts`

**Interfaces:**
- Produces: `GET /outlets` (OWNER: semua cabang usaha; CASHIER: cabangnya saja) → `[{ id, name, address }]`; `POST /outlets` (OWNER) `{ name, address? }` → membuat cabang + baris `OutletProduct` (stock 0, price null) untuk semua produk usaha, dalam satu transaksi; `PATCH /outlets/:id` (OWNER).

- [ ] **Step 1: Tes gagal** — owner A membuat cabang → muncul di list A, tidak di list B, dan punya OutletProduct untuk tiap produk A; kasir `POST /outlets` → 403; owner A `PATCH /outlets/{cabang B}` → 404.
- [ ] **Step 2–4:** FAIL → implementasi (pakai `prisma.scoped`) → PASS.
- [ ] **Step 5:** Commit `feat(outlets): kelola cabang`.

### Task 6: Produk, harga & stok per cabang

**Files:**
- Modify: `backend/src/products/products.controller.ts`, `products.service.ts`
- Create: `backend/src/products/dto/product.dto.ts`
- Test: `backend/test/products.e2e-spec.ts`

**Interfaces:**
- Produces: `GET /products` (perlu cabang aktif) → `[{ id, name, category, price /*efektif*/, defaultPrice, priceOverride: number|null, stock, trackStock, images:[{id,url}] }]`.
- `POST /products` (OWNER, multipart, `files` maks 10) `{ name, category, price, trackStock? }` → membuat produk + OutletProduct di semua cabang. `PATCH /products/:id`, `DELETE /products/:id` (OWNER; hapus ditolak 409 bila sudah ada di transaksi).
- `PUT /products/:id/outlet` (OWNER, perlu cabang aktif) `{ stock?: int>=0, price?: number|null }` → ubah OutletProduct cabang aktif.

- [ ] **Step 1: Tes gagal** — produk baru punya stok 0 di kedua cabang; set override harga di cabang 2 → `GET /products` di cabang 2 mengembalikan harga override, di cabang 1 harga default; set `price: null` → kembali default; owner A `PATCH /products/{produk B}` → 404; owner A `GET /products` dengan `X-Outlet-Id: all` → 400 "Pilih cabang terlebih dahulu".
- [ ] **Step 2–4:** FAIL → implementasi → PASS.
- [ ] **Step 5:** Commit `feat(products): harga dan stok per cabang`.

### Task 7: Transaksi per cabang

**Files:**
- Modify: `backend/src/transactions/transactions.controller.ts`, `transactions.service.ts`
- Create: `backend/src/transactions/dto/create-transaction.dto.ts`
- Test: `backend/test/transactions.e2e-spec.ts`

**Interfaces:**
- Produces: `POST /transactions` (OWNER/CASHIER, perlu cabang aktif) `{ items: [{productId, quantity>=1}] (min 1), paymentMethod: 'CASH'|'QRIS' }` → transaksi dengan `outletId`, `userId`, `totalAmount` dari harga efektif cabang.
- Stok: untuk `trackStock` → `outletProduct.updateMany({ where:{ outletId, productId, stock:{ gte: qty } }, data:{ stock:{ decrement: qty } } })`; `count === 0` → 400 `Stok tidak cukup untuk <nama>`. `trackStock=false` → tidak diubah.
- `GET /transactions` → kasir: cabangnya; owner: cabang aktif atau semua bila `all`. Respons menyertakan `outlet:{id,name}`, `user:{id,username,fullName}`, `items` dengan `product.name`.

- [ ] **Step 1: Tes gagal** — checkout mengurangi stok cabang aktif saja; memakai harga override cabang; qty > stok → 400 dan tidak ada transaksi tersimpan; produk `trackStock=false` dengan stok 0 → sukses, stok tetap 0; dua `POST` paralel (`Promise.all`) untuk stok tersisa 1 → tepat satu 201 dan satu 400; `productId` milik usaha B → 400; kasir 1a tidak melihat transaksi cabang 1b; owner dengan `all` melihat keduanya.
- [ ] **Step 2–4:** FAIL → implementasi → PASS.
- [ ] **Step 5:** Commit `feat(transactions): transaksi per cabang dengan aturan lacak stok`.

### Task 8: Kelola user

**Files:**
- Modify: `backend/src/users/users.controller.ts`, `users.service.ts`
- Create: `backend/src/users/dto/user.dto.ts`
- Test: `backend/test/users.e2e-spec.ts`

**Interfaces:**
- Produces (semua OWNER): `GET /users` → `[{ id, username, fullName, email, role, outletId, outlet:{name}|null, isActive }]` (tanpa password); `POST /users` `{ username, password, fullName?, email?, role, outletId? }` (CASHIER wajib `outletId` milik usaha); `PATCH /users/:id` (field sama + `isActive`, password opsional); `DELETE /users/:id` (409 bila user punya transaksi → sarankan nonaktifkan).
- Aturan: tidak bisa nonaktif/hapus diri sendiri (400); operasi yang membuat jumlah OWNER aktif = 0 → 400 `Usaha harus punya minimal satu owner aktif`.

- [ ] **Step 1: Tes gagal** — owner membuat kasir di cabang A2 → login kasir berhasil dengan `outletId` A2; kasir tanpa `outletId` → 400; `outletId` cabang B → 400; menurunkan owner satu-satunya → 400; owner A `GET /users` tidak memuat user B; memindahkan kasir ke cabang lain berlaku di request berikutnya dengan token lama.
- [ ] **Step 2–4:** FAIL → implementasi → PASS.
- [ ] **Step 5:** Commit `feat(users): kelola user per usaha dengan perlindungan owner terakhir`.

### Task 9: Frontend multi-usaha & cabang

**Files:**
- Create: `frontend/src/utils/api.ts`, `frontend/src/components/OutletSwitcher.tsx`, `frontend/src/app/outlets/page.tsx`, `frontend/.env.example`
- Modify: `frontend/src/utils/auth.ts`, `components/Sidebar.tsx`, `components/ClientLayout.tsx`, `app/register/page.tsx`, `app/login/page.tsx`, `app/page.tsx`, `app/products/page.tsx`, `app/transactions/page.tsx`, `app/users/page.tsx`

**Interfaces:**
- Consumes: semua endpoint Task 4–8.
- Produces: `apiFetch<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T>` — base `NEXT_PUBLIC_API_URL`, menambah `Authorization` dan `X-Outlet-Id` dari `getActiveOutlet()`, 401 → `logout()`, error → `throw new Error(body.message)`. `auth.ts` menambah `getActiveOutlet(): string | null`, `setActiveOutlet(id: string)`, `getOutlets()`, menyimpan `outlets` dari respons login/register.
- UI: Sidebar menampilkan nama usaha + `OutletSwitcher` (owner: dropdown cabang; kasir: nama cabang statis); menu Cabang & Users & Inventory hanya OWNER; Riwayat owner punya opsi "Semua cabang"; halaman kasir & inventory memakai cabang aktif (bila "all", otomatis pindah ke cabang pertama). Register: field nama usaha, nama pemilik, email, username, password → langsung masuk ke `/`. Inventory: kolom stok & harga cabang aktif yang bisa diedit inline, toggle "Lacak stok". Users: pilih peran & cabang, toggle aktif. Cabang: tabel + form tambah/ubah. Semua `ADMIN` → `OWNER`. Produk `trackStock=false` di kasir tidak menampilkan/membatasi stok.

- [ ] **Step 1:** Implementasi; `npm run lint` dan `npm run build` di `frontend` → sukses tanpa error.
- [ ] **Step 2: Verifikasi di browser** (backend + frontend jalan, seed fresh): register usaha baru → masuk kasir dengan "Cabang Utama"; login `owner1` → ganti cabang mengubah harga/stok di kasir; checkout di Senja Depok mengurangi stok Depok saja; login `kasir1a` → tidak ada menu Inventory/Users/Cabang, riwayat hanya Kemang; login `owner2` → tidak ada produk Kopi Senja.
- [ ] **Step 3:** Commit `feat(frontend): daftar usaha, pemilih cabang, halaman cabang`.

### Task 10: Verifikasi akhir

- [ ] **Step 1:** `npm test` dan `npm run test:e2e` di `backend` → semua PASS (hapus/perbarui spec bawaan lama yang tidak relevan seperti `app.controller.spec.ts` "Hello World" bila masih ada; spec `*.service.spec.ts` kosong bawaan Nest diperbarui agar menyediakan dependency).
- [ ] **Step 2:** `grep -rn "SECRET_KEY\|'ADMIN'" backend/src frontend/src` → kosong.
- [ ] **Step 3:** Perbarui `README.md` root (buat) dengan cara setup lokal: PostgreSQL, `.env`, migrate, seed, run. Commit `docs: panduan setup lokal`.
