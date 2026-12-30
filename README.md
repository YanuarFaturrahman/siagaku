# SiagaKu

Aplikasi kesiapsiagaan bencana (Hono + SQLite). Proyek portofolio, bukan sistem resmi. Semua data contoh.

## Menjalankan

Butuh Node.js 22.13+ (Vercel memakai 24.x; npm lokal mungkin memberi peringatan `EBADENGINE`, aman).

    npm install
    npm start

Buka http://localhost:8787 (diarahkan ke halaman login). Tes: `npm test`.

## Akun demo (hanya di luar mode production)

Kata sandi: `Demo12345`

| Email | Peran |
|---|---|
| admin@siagaku.test | admin |
| operator@siagaku.test | operator BPBD |
| warga@siagaku.test | warga |

## Pasang sebagai aplikasi (PWA)

Buka di Chrome/Edge, pilih **Instal aplikasi** (HP: menu ⋮ > Tambahkan ke layar utama).
Butuh `localhost` atau HTTPS. Lewat alamat IP biasa (http://192.168.x.x) tidak bisa dipasang.
Uji di HP Android dengan kabel USB: Chrome di laptop > `chrome://inspect/#devices` > Port forwarding `8787` ke `localhost:8787`.
Di iPhone tampil tanpa bilah browser, tetapi bilah status tetap terlihat.
Ikon ada di `public/icons/`. Setelah mengubah `offline.html`, naikkan nama cache di `public/sw.js`.

## Deploy ke Vercel

Masuk lewat `app.ts` dan `vercel.json`. Data disimpan di **Turso**. Environment variable:

- `TURSO_DATABASE_URL` dan `TURSO_AUTH_TOKEN` (terisi otomatis bila Turso dipasang dari Vercel Marketplace)
- `ADMIN_PASSWORD` (min. 12 karakter, hanya dipakai saat akun admin pertama kali dibuat;
  selanjutnya ganti lewat menu Akun & Kata Sandi)

Setelah mengubah variabel atau kode: `vercel --prod`.

## Production

Set `NODE_ENV=production` dan `ADMIN_PASSWORD` (min. 12 karakter), lalu pakai database baru
(`DB_FILE`) agar akun demo tidak ikut. Variabel lain: `PORT` (bawaan 8787).

## Struktur

    public/   halaman web (login, warga, panel petugas, tentang)
    src/      server, API, endpoint admin, tes

## Belum dikerjakan

1. Vite + TypeScript + Bootstrap; MySQL spasial menggantikan SQLite.
2. Wilayah administrasi, cari alamat, peta MapLibre.
3. Validasi InaRISK/BMKG, cache, peringatan dini dan prakiraan cuaca, izin data.
4. CSP, rate limit per IP, 2FA, uji beban dan keamanan, tinjauan BPBD.
