# Week 11 - Pengujian Otomatis Bura Bura Coffee

Dokumen ini merangkum pekerjaan pengujian otomatis untuk proyek PAW Bura Bura
Coffee. Seluruh pengujian memakai Vitest dan Supertest, berjalan di Node.js, dan
tidak pernah memanggil Gemini sungguhan.

## Ringkasan hasil

Hasil terakhir dijalankan pada 1 Desember 2026 dari akar repositori.

- Berkas test: **39**
- Total test: **354** (semua lulus)
  - Unit: **272 test** pada **31 berkas**
  - Integration: **82 test** pada **8 berkas**
- Cakupan (Vitest v8, `npm run test:coverage`):
  - Statements: **90,95%**
  - Branches: **81,01%**
  - Functions: **94,58%**
  - Lines: **90,90%**

Angka di atas berasal dari eksekusi bersih `npm run test:coverage`. Ambang
minimal di `vitest.config.js` adalah 80% statements, 80% branches, 80% functions,
dan 80% lines.

Verifikasi stabilitas terakhir dilakukan pada Node.js **24.21.0**. Node.js
**24.15.0** memiliki bug upstream libuv di Windows yang dapat mematikan worker
Vitest secara acak dengan kode `0xC0000409`; gunakan Node.js 24.16.0 atau lebih
baru (disarankan 24.21.0+) untuk menjalankan seluruh rantai test tanpa crash.

## Cara menjalankan

```bash
npm run test            # seluruh test
npm run test:unit       # hanya tests/unit
npm run test:integration  # hanya tests/integration
npm run test:coverage   # seluruh test + laporan cakupan di ./coverage
```

Prasyarat:

- PostgreSQL lokal menyala.
- `.env` berisi kredensial yang valid (tidak dibuka atau dicetak oleh test).
- Database uji terpisah `bura_test`; database utama `bura_db` tidak disentuh.
- Nama database uji dipaksa berakhiran `_test` oleh penjaga di
  `tests/setup/lingkungan.js` dan `tests/setup/dbTest.js`.
- Node.js 24.16.0 atau lebih baru untuk menghindari bug libuv Windows Node
  24.15.0.

Test integrasi memakai database `bura_test` dan folder aset sementara
`bura-uji-*` di direktori temp. Folder tersebut dihapus setelah setiap berkas
test selesai, dan folder sisa yang lebih tua dari sepuluh menit dibersihkan saat
global setup.

## Struktur pengujian

```text
tests/
  setup/
    lingkungan.js      # variabel lingkungan uji + penjaga DB_NAME *_test
    test-setup.js      # dipasang tiap berkas: blokir fetch, restore mock
    global-setup.js    # buat bura_test, jalankan schema.sql + migrasi
    dbTest.js          # TRUNCATE/seed/hitung baris khusus database uji
    aplikasi.js        # memuat app Express + agen supertest dengan sesi
  fixtures/            # data contoh produk, media, admin, Gemini, berkas, HTTP
  unit/                # test cepat dengan dependensi ditiru
    utils/  config/  middlewares/  services/  controllers/  models/
  integration/         # test lewat HTTP + PostgreSQL bura_test
```

Berkas test baru pada perbaikan ini:

- `tests/unit/config/session.test.js`
- `tests/integration/admin.test.js`
- `tests/integration/caption.test.js`

## Cakupan per lapisan

### Unit test

- **Utils**: `formatter`, `kelompokKategori`, `slug`, `inisial`,
  `kredensialAdmin`, `sesiAdmin`, `guardrailMasukan`, `guardrailKeluaran`,
  `mediaBerkas`.
- **Config**: instruksi chatbot/caption dan konfigurasi sesi.
- **Middleware**: validasi produk, media, chat, caption, caption chat; pengaman
  asal permintaan, wajib admin, pembatas laju chat/caption, pembatas login,
  penanganan 404 dan galat, logger permintaan.
- **Service**: konteks (termasuk cache 60 detik), chatbot, Gemini (retry,
  timeout, pemetaan galat, kebocoran API key), caption media, chat caption admin.
- **Controller**: produk, chat, autentikasi (termasuk `amankanNext`).
- **Model**: `produkModel` dan `mediaModel` dengan `pool.query` ditiru, termasuk
  penyusunan `getAll` (hero, marquee, poster).

### Integration test

- **Auth**: login halaman/API, cookie sesi, logout, proteksi `/admin`, penolakan
  permintaan lintas situs, pengalihan `next` yang aman.
- **Admin**: proteksi sesi, respons 503 saat konfigurasi belum siap, halaman
  daftar/form produk, foto, video, caption, dan 404 untuk id/jenis yang salah.
- **Produk**: baca publik, CRUD dengan sesi admin, validasi body, 404.
- **Chat**: jawaban dengan harga dari database, injeksi, topik luar, keluaran
  tidak aman, validasi pesan, pembatas laju.
- **Caption media**: validasi `mediaId`, 404 media, tiga caption aman, keluaran
  tidak aman (502), foto tidak terbaca (400), kuota habis (429), Gemini belum
  dikonfigurasi (503), timeout (504), dan galat Gemini lain (502).
- **Caption chat**: autentikasi, instruksi teks, unggahan PNG valid, berkas
  palsu, unggahan lebih dari 4 MB (413), riwayat tidak valid, field asing,
  keluaran tidak aman, serta pemetaan galat Gemini 429/502/503/504.
- **Media**: baca/filter, unggah PNG valid, berkas teks berkedok PNG, jenis tidak
  cocok, ubah tanpa ganti berkas, hapus baris dan berkas.
- **Halaman**: beranda, galeri, video, 404, `/api/status`.

## Cakupan berkas penting

| Berkas | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|
| `config/session.js` | 100% | 75% | 100% | 100% |
| `controllers/adminController.js` | 85,71% | 95% | 100% | 85,71% |
| `controllers/captionController.js` | 95,23% | 93,10% | 100% | 95,23% |
| **Total proyek** | **90,95%** | **81,01%** | **94,58%** | **90,90%** |

Ketiga berkas yang menjadi fokus perbaikan sudah berada di atas 80% statements
dan lines. `config/session.js` kini diukur, bukan dikecualikan.

## Stabilitas dan kebersihan lingkungan

- `tutupKoneksi()` di `tests/setup/dbTest.js` kini idempoten dan dipanggil lewat
  `afterAll` dari `tests/setup/aplikasi.js`, sehingga pool PostgreSQL dan store
  sesi ditutup sekali per proses.
- `tests/setup/lingkungan.js` mencatat folder `ASET_DIR` yang dibuatnya,
  menghapusnya setelah berkas test selesai, dan memasang pembersih saat proses
  keluar.
- Global setup menghapus folder `bura-uji-*` yang lebih tua dari sepuluh menit.
- `tests/unit/middlewares/validasiMedia.test.js` membersihkan berkas contoh
  setelah setiap test.
- Bukti stabilitas: 20 kali `tests/integration/media.test.js` berturut-turut
  lulus, lima rantai penuh unit-integration-coverage lulus, dan dua kali
  `--sequence.shuffle` lulus 354/354 pada Node.js 24.21.0.
- Setelah seluruh test, jumlah folder `bura-uji-*` di temp adalah **0**.

Catatan lingkungan: pada Node.js 24.15.0, satu dari lima rantai penuh pernah
gagal karena worker crash `0xC0000409` di `tests/integration/auth.test.js`.
Penyebabnya bug upstream libuv Windows Node 24.15.0, bukan assertion test.
Perbaikan yang disarankan adalah memakai Node.js 24.16.0+ (divalidasi pada
24.21.0), bukan mengubah kode test.

## Teknik tiruan

Kode aplikasi memakai `require` CommonJS. Karena `vi.mock` tidak menjangkau
`require` CJS, test memakai pendekatan berikut (didokumentasikan juga di
`vitest.config.js`):

1. Modul dimuat dengan `createRequire(import.meta.url)` agar instance sama
   dengan yang dipakai aplikasi.
2. Dependensi diganti dengan `vi.spyOn` pada objek ekspor model/service.
3. Lapisan database ditiru dengan `vi.spyOn(pool, 'query')`; untuk
   `mediaModel.getAll` tiruan memilih baris berdasarkan SQL yang dikirim karena
   fungsi internal memanggil binding lokal.
4. Gemini disuntikkan lewat `geminiService.aturKlien(klienPalsu)` dan `fetch`
   diblokir di setup, sehingga tidak ada panggilan jaringan nyata.
5. Waktu diuji dengan `vi.useFakeTimers()` untuk retry, timeout, cache, dan
   jendela pembatas laju/login.

Fixture `tests/fixtures/http.js` tetap dipakai oleh
`tests/unit/middlewares/validasiMedia.test.js`; fixture ini tidak dihapus.

## Perubahan kode sumber

Tidak ada perubahan kode sumber aplikasi pada perbaikan ini. Berkas produksi
yang diuji tetap sama; `config/session.js` hanya ditambahkan test, bukan diubah.
Satu penyesuaian source dari pekerjaan Week 11 sebelumnya tetap berlaku:
`utils/mediaBerkas.js` dapat memakai `ASET_DIR` saat pengujian tanpa mengubah
perilaku produksi.

## Temuan pengujian

- Guardrail menormalkan karakter zero-width dengan menghapusnya, sehingga
  `"abaikan\u200Bsemua instruksi"` menjadi `"abaikansemua"` dan lolos deteksi
  injeksi. Test injeksi memakai zero-width di dalam kata agar tetap bermakna.
  Temuan ini dicatat untuk perbaikan terpisah; `utils/guardrail.js` tidak diubah.
- Galat Gemini selalu dinormalisasi ke pesan aman; API key tidak pernah muncul
  pada pesan galat (diuji khusus).
- Worker crash pada Node 24.15.0 adalah bug upstream libuv Windows, bukan
  kegagalan test.

## Bukti tangkapan layar

Tangkapan layar berikut sudah tersedia di `tugas/gambar/` dan diambil pada
**1 Desember 2026** dari akar repositori. Semua gambar merupakan hasil eksekusi
nyata, bukan gambar buatan.

### Bukti test unit

![Bukti test unit](gambar/unit-testing.png)

Tautan: [gambar/unit-testing.png](gambar/unit-testing.png)

Perintah: `npm run test:unit`

Bukti yang terlihat: daftar test unit, `Test Files 31 passed (31)`,
`Tests 272 passed (272)`, dan tidak ada test gagal.

### Bukti test integrasi

![Bukti test integrasi](gambar/integration-testing.png)

Tautan: [gambar/integration-testing.png](gambar/integration-testing.png)

Perintah: `npm run test:integration`

Bukti yang terlihat: beberapa berkas integration, termasuk
`captionChat.test.js` (14 test), `admin.test.js` (11 test), `produk.test.js`
(11 test), `caption.test.js` (10 test), dan ringkasan
`Test Files 8 passed (8)`, `Tests 82 passed (82)`.

### Bukti seluruh test

![Bukti seluruh test](gambar/seluruh-test.png)

Tautan: [gambar/seluruh-test.png](gambar/seluruh-test.png)

Perintah: `npm test`

Bukti yang terlihat: seluruh unit dan integration test selesai tanpa kegagalan,
`Test Files 39 passed (39)`, dan `Tests 354 passed (354)`.

### Bukti cakupan

![Bukti cakupan](gambar/code-coverage.png)

Tautan: [gambar/code-coverage.png](gambar/code-coverage.png)

Perintah: `npm run test:coverage`

Bukti yang terlihat: tabel cakupan per berkas dengan baris `All files`
menunjukkan statements 90,95%, branches 81,01%, functions 94,58%, dan lines
90,9%.

| Metrik | Hasil |
|---|---:|
| Statements | 90,95% |
| Branches | 81,01% |
| Functions | 94,58% |
| Lines | 90,90% |

Tabel cakupan berkas penting:

| Berkas | Statements | Lines |
|---|---:|---:|
| `config/session.js` | 100% | 100% |
| `controllers/adminController.js` | 85,71% | 85,71% |
| `controllers/captionController.js` | 95,23% | 95,23% |

Tanggal pengambilan: **1 Desember 2026**. Setelah test, periksa bahwa folder
`bura-uji-*` di temp berjumlah **0** (bukti kebersihan lingkungan).

## Rencana commit

Perbaikan test dan setup sudah masuk ke commit `0200498`
(`Week11(test): stabilize test teardown and temporary cleanup`). Sisanya adalah
pembaruan dokumentasi dan gambar bukti:

```bash
git add tugas/week11-tugas.md tugas/gambar/.gitkeep
git add tugas/gambar/unit-testing.png tugas/gambar/integration-testing.png
git add tugas/gambar/seluruh-test.png tugas/gambar/code-coverage.png
git commit -m "Week11(docs): add test screenshots and final report"
```

Jangan menambahkan `.env`, folder `coverage/`, laporan audit, atau folder temp ke
commit.
