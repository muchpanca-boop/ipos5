# iPOS Web Professional — GitHub + Vercel + Render + Neon

Prototype POS berbasis web yang terinspirasi dari susunan menu pada screenshot iPOS 5. Ini adalah implementasi mandiri, bukan salinan kode atau produk iPOS.

## Arsitektur deployment

- **GitHub**: menyimpan source code.
- **Vercel**: hosting frontend React/Vite.
- **Render**: menjalankan API Node.js/Express.
- **Neon**: PostgreSQL terkelola.

Tidak memerlukan Docker Desktop. Untuk target satu komputer kasir, buka URL Vercel pada komputer kasir tersebut. Komputer tetap memerlukan internet karena backend dan database berada di cloud.

## Fitur prototype

- Dashboard ringkasan.
- Master data: barang, kategori, satuan, gudang, supplier, pelanggan, kas/bank.
- Penjualan multi-item, diskon, pajak, pembayaran, kembalian, validasi stok.
- Pembelian multi-item dan penambahan stok otomatis.
- Persediaan dan histori pergerakan stok.
- Ringkasan laporan penjualan/pembelian dan stok minimum.
- PostgreSQL dengan transaksi database atomik untuk penjualan/pembelian.

**Belum setara sistem produksi lengkap**: autentikasi/login dan hak akses belum tersedia; retur, tutup kasir, perakitan/BOM, jurnal akuntansi double-entry, audit trail lengkap, pajak fiskal, serta backup terjadwal belum diimplementasikan. Jangan masukkan data bisnis sungguhan atau publikasikan untuk penggunaan operasional sebelum keamanan dan fitur tersebut dilengkapi.

---

## A. Persiapan akun

Buat akun di:

1. GitHub: https://github.com
2. Neon: https://neon.tech
3. Render: https://render.com
4. Vercel: https://vercel.com

Buat satu repository GitHub, misalnya `ipos-web-pos`. Upload seluruh isi folder proyek ini (folder `ipos-web-pos`), bukan file ZIP-nya.

## B. Buat database PostgreSQL di Neon

1. Di Neon, buat project baru, pilih region terdekat yang tersedia.
2. Buka dashboard project dan salin **connection string** dari menu Connect.
3. Pastikan connection string mengarah ke database yang benar dan menggunakan SSL (`sslmode=require`). Jangan membagikan URL ini atau memasukkannya ke GitHub.
4. Buka **SQL Editor** di Neon.
5. Buka file `server/sql/schema.sql` dari repository, salin seluruh isinya ke SQL Editor, lalu jalankan.
6. Pastikan tabel seperti `products`, `sales`, `purchases`, dan `stock_balances` telah dibuat.

Simpan connection string Neon untuk langkah Render sebagai `DATABASE_URL`.

## C. Deploy backend ke Render

Cara paling mudah:

1. Di Render pilih **New → Web Service**.
2. Hubungkan akun GitHub dan pilih repository `ipos-web-pos`.
3. Isi konfigurasi:
   - **Name**: `ipos-web-api` (atau nama pilihan Anda)
   - **Runtime**: Node
   - **Root Directory**: `server`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
4. Tambahkan environment variables:
   - `NODE_ENV` = `production`
   - `DATABASE_URL` = connection string Neon
   - `CLIENT_ORIGIN` = sementara isi `http://localhost:5173`; setelah frontend Vercel terbit, ganti menjadi URL Vercel, misalnya `https://ipos-web-pos.vercel.app`
5. Klik **Create Web Service** dan tunggu deploy selesai.
6. Catat URL service, misalnya `https://ipos-web-api.onrender.com`.
7. Uji `https://URL-RENDER-ANDA/api/health`. Hasil yang diharapkan: JSON `{"ok":true,"database":"connected"}`.

Catatan: instance gratis Render dapat mengalami cold start/sleep dan mungkin tidak cocok untuk kasir yang harus selalu siap. Periksa paket dan kebijakan terbaru Render sebelum memilih layanan produksi.

## D. Deploy frontend ke Vercel

1. Di Vercel pilih **Add New → Project**.
2. Import repository GitHub yang sama.
3. Pada konfigurasi project:
   - **Framework Preset**: Vite
   - **Root Directory**: `client`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Tambahkan environment variable:
   - `VITE_API_URL` = URL Render, misalnya `https://ipos-web-api.onrender.com` (tanpa `/api` di akhir)
5. Klik **Deploy**.
6. Setelah selesai, catat URL frontend Vercel.

## E. Hubungkan CORS Render ke Vercel

1. Kembali ke dashboard service Render.
2. Buka **Environment**.
3. Ubah `CLIENT_ORIGIN` menjadi URL Vercel persis, misalnya `https://ipos-web-pos.vercel.app`.
4. Simpan perubahan dan lakukan redeploy bila diminta.
5. Buka URL Vercel. Jika API gagal diakses, periksa kembali `VITE_API_URL`, `CLIENT_ORIGIN`, log Render, dan status Neon.

## F. Update aplikasi

Setelah GitHub terhubung ke Vercel dan Render, setiap `git push` ke branch yang dipantau akan memicu deployment otomatis. Jika mengubah environment variable Vercel, lakukan redeploy frontend agar nilai `VITE_API_URL` baru masuk ke hasil build.

## G. Jalankan lokal tanpa Docker (opsional)

Persyaratan: Node.js LTS dan PostgreSQL lokal/remote.

1. Jalankan SQL `server/sql/schema.sql` pada database PostgreSQL.
2. Salin `server/.env.example` menjadi `server/.env` dan isi `DATABASE_URL`.
3. Terminal pertama:
   ```bash
   cd server
   npm install
   npm run dev
   ```
4. Terminal kedua:
   ```bash
   cd client
   npm install
   npm run dev
   ```
5. Buka `http://localhost:5173`.

## Environment variables

### Render backend

- `NODE_ENV=production`
- `DATABASE_URL=...` (rahasia, jangan commit)
- `CLIENT_ORIGIN=https://domain-frontend-vercel-anda`
- `PORT` disediakan otomatis oleh Render.

### Vercel frontend

- `VITE_API_URL=https://domain-backend-render-anda` (tanpa `/api`)

## Keamanan dan kesiapan operasional

Versi ini adalah prototype fungsional untuk uji coba, bukan aplikasi kasir produksi. API saat ini belum memiliki autentikasi. Jangan gunakan di internet publik dengan data riil sebelum menambahkan login, otorisasi, pembatasan akses API, validasi input yang lebih ketat, audit log, proteksi transaksi duplikat, dan prosedur backup/restore yang telah diuji. CORS bukan pengganti autentikasi. Simpan `DATABASE_URL` hanya di environment Render dan jangan pernah memasukkannya ke kode frontend atau repository.

Untuk operasional satu komputer, gunakan satu browser/perangkat kasir dan lakukan uji transaksi, stok, serta backup terlebih dahulu. Siapkan prosedur manual saat internet atau layanan cloud tidak tersedia.
