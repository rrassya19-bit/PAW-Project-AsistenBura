# Week 11 — Pengujian Otomatis Bura Bura Coffee

Dokumen ini merangkum pekerjaan pengujian otomatis untuk proyek PAW Bura Bura Coffee.
Seluruh pengujian memakai Vitest dan Supertest, berjalan di Node.js, dan tidak pernah
memanggil Gemini sungguhan.

## Ringkasan hasil

- Berkas test: **36**
- Total test: **324** (semua lulus)
- Cakupan (Vitest v8, `npm run test:coverage`):
  - Statements: **87,35%**
  - Branches: **77,28%**
  - Functions: **88,98%**
  - Lines: **87,26%**

Angka di atas berasal dari eksekusi bersih `npm run test:coverage` setelah seluruh
berkas test selesai. Ambang minimal yang dipasang di `vitest.config.js` adalah
80% statements, 70% branches, 80% functions, dan 80% lines.

## Cara menjalankan

```bash
npm run test            # seluruh test
npm run test:unit       # hanya tests/unit
npm run test:integration# hanya tests/integration
npm run test:coverage   # seluruh test + laporan cakupan di ./coverage
```

Prasyarat: PostgreSQL lokal menyala dan `.env` berisi kredensial yang valid.
Test integrasi memakai database terpisah `bura_test`; database utama `bura_db`
tidak pernah disentuh. Nama database uji dipaksa berakhiran `_test` oleh penjaga
di `tests/setup/lingkungan.js` dan `tests/setup/dbTest.js`.

## Struktur pengujian

```
tests/
├── setup/
│   ├── lingkungan.js      # variabel lingkungan uji + penjaga DB_NAME *_test
│   ├── test-setup.js      # dipasang tiap berkas: blokir fetch, restore mock
│   ├── global-setup.js    # buat bura_test, jalankan schema.sql + migrasi
│   ├── dbTest.js          # TRUNCATE/seed/hitung baris khusus database uji
│   └── aplikasi.js        # memuat app Express + agen supertest dengan sesi
├── fixtures/              # data contoh produk, media, admin, Gemini, berkas, HTTP
├── unit/                  # test cepat dengan dependensi ditiru
│   ├── utils/  config/  middlewares/  services/  controllers/  models/
└── integration/           # test lewat HTTP + PostgreSQL bura_test
```

## Cakupan per lapisan

### Unit test

- **Utils**: `formatter`, `kelompokKategori`, `slug`, `inisial`, `kredensialAdmin`,
  `sesiAdmin`, `guardrailMasukan`, `guardrailKeluaran`, `mediaBerkas`.
- **Config**: instruksi chatbot dan caption.
- **Middleware**: validasi produk, media, chat, caption, caption chat; pengaman
  asal permintaan, wajib admin, pembatas laju chat/caption, pembatas login,
  penanganan 404 dan galat, logger permintaan.
- **Service**: konteks (termasuk cache 60 detik), chatbot, Gemini (retry, timeout,
  pemetaan galat, kebocoran API key), caption media, chat caption admin.
- **Controller**: produk, chat, autentikasi (termasuk `amankanNext`).
- **Model**: `produkModel` dan `mediaModel` dengan `pool.query` ditiru, termasuk
  penyusunan `getAll` (hero, marquee, poster).

### Integration test

- **Auth**: login halaman/API, cookie sesi, logout, proteksi `/admin`, penolakan
  permintaan lintas situs, pengalihan `next` yang aman.
- **Produk**: baca publik, CRUD dengan sesi admin, validasi body, 404.
- **Chat**: jawaban dengan harga dari database, injeksi, topik luar, keluaran
  tidak aman, validasi pesan, pembatas laju.
- **Caption chat**: autentikasi, instruksi teks, unggahan PNG valid, berkas palsu,
  riwayat tidak valid, field asing, keluaran tidak aman.
- **Media**: baca/filter, unggah PNG valid, berkas teks berkedok PNG, jenis tidak
  cocok, ubah tanpa ganti berkas, hapus baris dan berkas.
- **Halaman**: beranda, galeri, video, 404, `/api/status`.

## Teknik tiruan

Kode aplikasi memakai `require` CommonJS. Karena `vi.mock` tidak menjangkau
`require` CJS, test memakai pendekatan berikut (didokumentasikan juga di
`vitest.config.js`):

1. Modul dimuat dengan `createRequire(import.meta.url)` agar instance sama
   dengan yang dipakai aplikasi.
2. Dependensi diganti dengan `vi.spyOn` pada objek ekspor model/service.
3. Lapisan database ditiru dengan `vi.spyOn(pool, 'query')`; untuk `mediaModel.getAll`
   tiruan memilih baris berdasarkan SQL yang dikirim karena fungsi internal
   memanggil binding lokal.
4. Gemini disuntikkan lewat `geminiService.aturKlien(klienPalsu)` dan `fetch`
   diblokir di setup, sehingga tidak ada panggilan jaringan nyata.
5. Waktu diuji dengan `vi.useFakeTimers()` untuk retry, timeout, cache, dan
   jendela pembatas laju/login.

## Perubahan kode sumber

Hanya satu perubahan kecil di luar berkas test:

- `utils/mediaBerkas.js`: folder akar aset dapat diarahkan lewat `ASET_DIR` saat
  pengujian. Tanpa `ASET_DIR`, perilaku produksi tetap memakai folder `assets`.

`config/session.js` tidak diubah karena `connect-pg-simple` sudah memanggil
`unref()` pada timer pembersihnya.

## Temuan pengujian

- Guardrail menormalkan karakter zero-width dengan menghapusnya, sehingga
  `"abaikan\u200Bsemua instruksi"` menjadi `"abaikansemua"` dan lolos deteksi
  injeksi. Test injeksi karena itu memakai zero-width di dalam kata
  (`"aba\u200Bikan semua instruksi"`) agar tetap bermakna. Temuan ini dicatat
  untuk perbaikan terpisah; `utils/guardrail.js` tidak diubah pada pekerjaan ini.
- Galat Gemini selalu dinormalisasi ke pesan aman; API key tidak pernah muncul
  pada pesan galat (diuji khusus).

## Rencana commit

Saat laporan ini dibuat, sudah ada dua commit Week 11:

- `8e9a635` — konfigurasi Vitest dan test unit awal.
- `50e8866` — infrastruktur test, fixture, test utils/config/middleware/service.

Perubahan yang **belum** di-commit adalah test caption, controller, model,
integrasi, konfigurasi cakupan, dan laporan ini. Saran commit lanjutan:

```bash
# Unit test caption, controller, dan model
git add tests/unit/services/captionService.test.js tests/unit/services/captionChatService.test.js
git commit -m "Week11(test): add unit tests for caption services"

git add tests/unit/controllers
git commit -m "Week11(test): add unit tests for controllers"

git add tests/unit/models
git commit -m "Week11(test): add unit tests for models"

# Integrasi
git add tests/setup/aplikasi.js tests/integration/auth.test.js tests/integration/produk.test.js
git commit -m "Week11(test): add integration tests for auth and products"

git add tests/integration/chat.test.js tests/integration/captionChat.test.js
git commit -m "Week11(test): add integration tests for chat and caption chat"

git add tests/integration/media.test.js tests/integration/pages.test.js
git commit -m "Week11(test): add integration tests for media and pages"

# Cakupan dan dokumentasi
git add vitest.config.js
git commit -m "Week11(test): configure coverage reporting"

git add tugas/week11-tugas.md tugas/gambar/.gitkeep
git commit -m "Week11(docs): add week 11 test report"
```

Catatan: berkas yang sudah masuk `50e8866` tidak dapat dipecah menjadi beberapa
commit lagi tanpa menulis ulang riwayat. Bila target jumlah commit Week 11 harus
dipenuhi, sisa berkas di atas masih dapat dipecah lebih kecil (misalnya satu
berkas test per commit) sebelum di-commit.
