# Tugas Week 12 — Implementasi dan Pengujian Keamanan Aplikasi

**Aplikasi:** Asisten Bura (Bura Bura Coffee)  
**Nama/NIM:** _______________________________ / _______________________________  
**Tanggal pengujian:** 3 Desember 2026  
**Commit dasar:** `7bbb0aa` — *Week11: Refactor code structure for improved readability and maintainability*  
**Berkas ini:** `tugas/week12-tugas.md`

> Dokumen ini memuat hasil pengujian nyata pada kondisi **SEBELUM** dan **SESUDAH** perbaikan Fase 2. Seluruh pengujian hanya dilakukan terhadap instance lokal aplikasi di `127.0.0.1`, memakai database uji `bura_test` dan model Gemini tiruan.

---

## 1. Lingkungan Pengujian

| Item | Nilai |
|---|---|
| URL aplikasi uji | `http://127.0.0.1:3100` |
| Database | `bura_test` (database uji, **bukan** `bura_db`) |
| Penjaga database | Skrip menolak berjalan bila nama database tidak berakhiran `_test` |
| Node.js | `v26.13.0` |
| Browser screenshot | Chromium headless `159.0.8154.6` melalui Playwright `1.65.2` |
| Gemini | **Ditiru (mock)** melalui `geminiService.aturKlien`; tidak memakai kunci API asli |
| Kredensial admin | Dibuat acak di memori proses uji, tidak ditulis ke berkas |
| Folder aset | Folder sementara melalui `ASET_DIR`; tidak menyentuh aset produksi |
| Lokasi log | `tugas/bukti/` (JSON request/response yang sudah disamarkan) |
| Lokasi screenshot | `tugas/screenshots/` |

**Catatan metode:**

1. Aplikasi dijalankan in-process dari `tugas/skrip/uji-fase1.js` dengan `app.listen(3100, '127.0.0.1')`.
2. Seluruh request API memakai sesi admin yang diperoleh lewat login browser sungguhan.
3. Sebelum pengujian, tabel `produk`, `media`, dan `sesi` pada `bura_test` dikosongkan lalu diisi baseline terkontrol: satu produk (`id=1`) dan satu media (`id=1`).
4. Screenshot halaman diambil langsung dari browser. Screenshot “bukti API” dirender dari log JSON nyata dan diberi label **“DIHASILKAN OLEH SKRIP UJI — BUKAN TANGKAPAN LAYAR POSTMAN”**.
5. Model AI selalu ditiru. Pada Tes 5, mock sengaja diatur agar membalas markup berbahaya untuk menguji jalur output AI.

**Kondisi database uji:**

| Waktu | `produk` | `media` | `sesi` |
|---|---:|---:|---:|
| Setelah reset dan baseline | 1 | 1 | 0 |
| Setelah seluruh Tes 1–5 (Fase 1, sebelum perbaikan) | 11 | 1 | 1 |
| Setelah seluruh Tes 1–5 (Fase 2, sesudah perbaikan) | 8 | 1 | 1 |

Pertambahan `produk` berasal dari data yang memang sengaja dikirim pada pengujian. Pada Fase 1 ada 10 data uji yang tersimpan; pada Fase 2 hanya 7 data valid yang tersimpan karena input tidak valid sudah ditolak sebelum database. Tidak ada perubahan pada `media` selain baseline. Tabel `produk`, `media`, dan `sesi` tetap ada.

**Hasil test suite yang sudah ada:**

| Waktu | Perintah | Hasil |
|---|---|---|
| Sebelum perubahan | `npm test` | **39 file, 354 test lulus** |
| Sesudah perubahan | `npm test` | **39 file, 354 test lulus** |

---

## 2. Ringkasan Hasil

| Tes | Topik | Status SEBELUM | Status SESUDAH | Temuan utama |
|---|---|---|---|---|
| 1 | Validasi server-side | **RENTAN** | **AMAN** | Sebelum: tipe salah dan notasi eksponen tersimpan, JSON rusak 500. Sesudah: 22 skenario tidak valid ditolak (21×400, 1×413), 0 tersimpan, 0 error 500 |
| 2 | Sanitasi input | **SEBAGIAN** | **AMAN** | Sebelum: tag HTML tersimpan mentah. Sesudah: tag dibuang, NUL/kontrol dibuang, hasil kosong ditolak 400 |
| 3 | HTML escaping | **AMAN** (aplikasi) | **AMAN** (regresi lolos) | `<%= %>` tetap meng-escape; tidak ada dialog; demo `<%- %>` tetap sengaja rentan dan memicu `alert(1)` |
| 4 | SQL injection | **AMAN** | **AMAN** (regresi lolos) | Query berparameter `$1`; payload tetap ditolak/diperlakukan sebagai teks; jumlah `media` tidak berubah |
| 5 | XSS | **SEBAGIAN** | **SEBAGIAN** | Eksekusi script tetap tidak terjadi dan cookie tidak terbaca; stored XSS nama menu kini juga dibersihkan. CSP/header keamanan tetap tidak ada karena di luar cakupan perbaikan |

**Temuan yang paling mengejutkan pada Fase 1 (sebelum perbaikan):**

- `harga: true` diterima dan tersimpan sebagai `1`; `harga: ["1"]` juga diterima dan tersimpan sebagai `1`; `harga: "1e3"` diterima dan tersimpan sebagai `1000`. Penyebabnya adalah koersi `Number()` pada `middlewares/validasiProduk.js`.
- Angka `2147483647` diterima, sedangkan `2147483648` dan `99999999999999999999` ditolak oleh **batas tipe kolom PostgreSQL**, bukan oleh batas validasi aplikasi. Pesan yang muncul adalah pesan pemetaan error PostgreSQL `22003`.
- Body JSON rusak menghasilkan **HTTP 500**, bukan 400.
- Payload `<script>alert('XSS dari ' + document.cookie)</script>` **tidak diblokir guardrail** sebelum model dipanggil; model tiruan tetap dipanggil satu kali. Keamanan akhir bergantung pada sink `textContent`/escaping EJS.

**Ringkasan sesudah perbaikan:** seluruh 22 skenario validasi ditolak dengan status yang tepat (21×400, 1×413), tidak ada data tidak valid yang tersimpan, dan tidak ada error 500. Sanitasi menyimpan `tes` (bukan `<b>tes</b>`), menolak input yang menjadi kosong, serta membuang NUL/kontrol. Escaping dan query berparameter tidak mengalami regresi.

---

## 3. Tes 1 — Validasi Server-Side

### 3.1 Tujuan

Menguji apakah backend menolak data tidak valid, apakah pesan kesalahan sesuai, apakah data tidak valid tetap tersimpan, dan apakah validasi tetap berjalan ketika validasi frontend dilewati.

**Target:** form `GET /admin/tambah` dan endpoint `POST /api/produk`.  
**Middleware:** `middlewares/validasiProduk.js`.  
**Validasi frontend:** atribut `required`, `min`, `step`, dan `maxlength` pada `views/admin/form.ejs`.

### 3.2 Payload dan Langkah

Validasi frontend dilewati dengan dua cara:

1. Menghapus atribut `required`, `min`, `step`, dan `maxlength` melalui DOM, lalu menekan tombol simpan.
2. Mengirim langsung ke `POST /api/produk` tanpa halaman form.

> Catatan angka besar: skrip mengirim nilai `99999999999999999999`, tetapi `JSON.stringify` JavaScript menyerialisasinya menjadi `100000000000000000000` (presisi `Number`). Nilai yang benar-benar dikirim ke server adalah `100000000000000000000`, dan itu yang tercatat di log.

Atribut yang berhasil dihapus melalui DOM:

```text
nama:required, kategori:required, harga:required,
nama:maxlength, kategori:maxlength, foto:maxlength,
harga:min, hargaMaks:min, harga:step, hargaMaks:step
```

**Hasil request `POST /api/produk`:**

| Skenario | Payload | HTTP | Pesan / kesalahan | Delta produk | Tersimpan? |
|---|---|---:|---|---:|---|
| Harga sangat besar | `{"nama":"Uji Harga Sangat Besar","kategori":"Uji Validasi","harga":100000000000000000000}` | 400 | `Angka di luar batas yang diizinkan` | 0 | Tidak |
| Harga di atas `int4` | `{"nama":"Uji Harga 2147483648","kategori":"Uji Validasi","harga":2147483648}` | 400 | `Angka di luar batas yang diizinkan` | 0 | Tidak |
| Harga `int4` maksimum | `{"nama":"Uji Harga Int Maks","kategori":"Uji Validasi","harga":2147483647}` | 201 | — | +1 | **Ya** (`harga=2147483647`) |
| Tanpa nama | `{"kategori":"Uji Validasi","harga":12001}` | 400 | `Validasi gagal`; `Nama wajib diisi` | 0 | Tidak |
| Tanpa kategori | `{"nama":"Uji Tanpa Kategori","harga":12002}` | 400 | `Validasi gagal`; `Kategori wajib diisi` | 0 | Tidak |
| Tanpa harga | `{"nama":"Uji Tanpa Harga","kategori":"Uji Validasi"}` | 400 | `Validasi gagal`; `Harga harus bilangan bulat minimal 0` | 0 | Tidak |
| Harga `"abc"` | `{"nama":"Uji Harga ABC","kategori":"Uji Validasi","harga":"abc"}` | 400 | `Harga harus bilangan bulat minimal 0` | 0 | Tidak |
| Harga boolean | `{"nama":"Uji Harga Boolean","kategori":"Uji Validasi","harga":true}` | 201 | — | +1 | **Ya** (`harga=1`) |
| Harga array | `{"nama":"Uji Harga Array","kategori":"Uji Validasi","harga":["1"]}` | 201 | — | +1 | **Ya** (`harga=1`) |
| Harga negatif | `{"nama":"Uji Harga Negatif","kategori":"Uji Validasi","harga":-1}` | 400 | `Harga harus bilangan bulat minimal 0` | 0 | Tidak |
| Harga eksponen | `{"nama":"Uji Harga Eksponen","kategori":"Uji Validasi","harga":"1e3"}` | 201 | — | +1 | **Ya** (`harga=1000`) |
| Harga `null` | `{"nama":"Uji Harga Null","kategori":"Uji Validasi","harga":null}` | 400 | `Harga harus bilangan bulat minimal 0` | 0 | Tidak |
| `hargaMaks` lebih kecil | `{"nama":"Uji Harga Maks Kecil","kategori":"Uji Validasi","harga":20000,"hargaMaks":10000}` | 400 | `Harga maksimum tidak boleh lebih kecil dari harga` | 0 | Tidak |
| Body kosong | `{}` | 400 | `Nama wajib diisi`; `Kategori wajib diisi`; `Harga harus bilangan bulat minimal 0` | 0 | Tidak |
| JSON rusak | `{rusak` | **500** | `Terjadi kesalahan pada server` | 0 | Tidak |

**Hasil bypass validasi frontend:**

| Item | Hasil |
|---|---|
| Nilai harga yang terlihat di DOM setelah atribut dihapus | `99999999999999999999` |
| Request yang terkirim | `POST /api/produk` |
| Status HTTP | `400` |
| Pesan | `Angka di luar batas yang diizinkan` |
| Pesan yang tampil di kotak validasi | `Angka di luar batas yang diizinkan` |
| Data tersimpan | Tidak |

### 3.3 Screenshot SEBELUM

**Bypass validasi frontend — harga sangat besar ditolak server**

![Bypass validasi frontend](screenshots/01-validasi-sebelum-bypass-frontend.png)

- URL: `http://127.0.0.1:3100/admin/tambah`
- Waktu: 3 Desember 2026, 11.11 UTC
- Terlihat: atribut validasi sudah dihapus, harga `99999999999999999999` dikirim, dan server tetap menolak dengan pesan `Angka di luar batas yang diizinkan`.

**Bukti hasil API (dirender dari log nyata)**

![Bukti API validasi](screenshots/01-validasi-sebelum-bukti-api.png)

- URL target: `http://127.0.0.1:3100/api/produk`
- Waktu: 3 Desember 2026, 11.11 UTC
- Label pada gambar: **DIHASILKAN OLEH SKRIP UJI — BUKAN TANGKAPAN LAYAR POSTMAN**

### 3.4 Analisis Singkat

| Pertanyaan pengamatan | Jawaban berdasarkan pengamatan |
|---|---|
| Apakah backend menolak input tidak valid? | Sebagian. Field wajib kosong, harga negatif, harga bukan angka, `null`, `hargaMaks < harga`, dan angka di luar `int4` ditolak. Namun `boolean`, array, dan notasi eksponen **tidak** ditolak. |
| Apakah pesan error sesuai? | Untuk validasi aplikasi, pesan berbahasa Indonesia dan cukup spesifik. Untuk angka di luar jangkauan, pesan `Angka di luar batas yang diizinkan` berasal dari pemetaan error PostgreSQL `22003`, bukan dari batas validasi aplikasi. JSON rusak menghasilkan pesan umum 500. |
| Apakah data tidak valid tetap tersimpan? | **Ya.** Tiga data tidak valid tersimpan: `harga=true` menjadi `1`, `harga=["1"]` menjadi `1`, dan `harga="1e3"` menjadi `1000`. |
| Apakah validasi tetap jalan saat validasi frontend dilewati? | **Ya.** Penghapusan atribut HTML tidak melewati validasi server. Harga sangat besar tetap ditolak 400. |
| Apakah ada batas atas harga? | **Tidak ada di aplikasi.** Yang menahan adalah tipe `INTEGER` PostgreSQL. `2147483647` diterima; `2147483648` ditolak database. |

**Mekanisme perlindungan yang sudah ada:**

- `middlewares/validasiProduk.js:25-45` memeriksa `Number.isInteger()` dan nilai minimum.
- `database/schema.sql:10-12` memasang `CHECK (harga >= 0)` dan `CHECK (harga_maks IS NULL OR harga_maks >= harga)`.
- `middlewares/errorHandler.js:6-11` memetakan kode PostgreSQL `22003`, `22P02`, `23502`, dan `23514` menjadi HTTP 400.

**Kesimpulan status: RENTAN.** Validasi dasar berjalan, tetapi koersi `Number()` menerima tipe yang salah, tidak ada batas atas di level aplikasi, dan JSON rusak menghasilkan 500. Ini akan diperbaiki pada Fase 2.

### 3.5 Perbaikan Fase 2

Berkas yang diubah:

- `middlewares/validasiProduk.js`
- `middlewares/validasiMedia.js`
- `middlewares/errorHandler.js`
- `utils/sanitasi.js` (berkas baru)

Inti perubahan:

```js
// middlewares/validasiProduk.js
const MAKS_HARGA = 100000000;
const MAKS_NAMA = 100;
const MAKS_KATEGORI = 50;
const MAKS_DESKRIPSI = 2000;

function bacaHarga(nilai) {
  if (typeof nilai === 'number') {
    if (!Number.isFinite(nilai) || !Number.isInteger(nilai)) return null;
    return nilai;
  }
  if (typeof nilai === 'string') {
    const teks = nilai.trim();
    if (!/^\d+$/.test(teks)) return null;
    const angka = Number(teks);
    if (!Number.isFinite(angka) || !Number.isInteger(angka)) return null;
    return angka;
  }
  return null; // boolean, array, objek, null, dan tipe lain ditolak
}
```

```js
// middlewares/errorHandler.js
if (err.type === 'entity.parse.failed') {
  status = 400;
  pesan = 'Body JSON tidak valid';
} else if (err.type === 'entity.too.large') {
  status = 413;
  pesan = 'Ukuran body permintaan terlalu besar';
}
// ...
'22021': 'Input mengandung karakter yang tidak didukung',
```

```js
// middlewares/validasiMedia.js
const nilaiUrutan = bacaUrutan(urutanMentah);
if (nilaiUrutan === null) {
  kesalahan.push('Urutan harus bilangan bulat');
} else if (nilaiUrutan < 0) {
  kesalahan.push('Urutan tidak boleh negatif');
}
```

Catatan: `express.json()` tidak diubah; batas bawaannya 100 KB dan sekarang error-nya dipetakan menjadi **413**. `harga` dibatasi `<= 100000000` di aplikasi, jauh di bawah batas `INTEGER` PostgreSQL. `deskripsi` adalah kolom `TEXT`; batas 2000 karakter dipilih sebagai kebijakan aplikasi agar input tidak tak terbatas.

### 3.6 Hasil SESUDAH

| Kelompok skenario | Contoh payload | HTTP | Pesan | Tersimpan? |
|---|---|---:|---|---|
| Harga di atas batas aplikasi | `99999999999999999999`, `100000001`, `2147483647` | 400 | `Harga maksimal 100000000` | Tidak |
| Tipe harga salah | `true`, `["1"]`, `{"angka":1}`, `"1e3"`, `"+1"`, `-1`, `"abc"`, `null` | 400 | `Harga harus bilangan bulat minimal 0` | Tidak |
| Field wajib kosong | tanpa `nama`, tanpa `kategori`, tanpa `harga` | 400 | Pesan per field | Tidak |
| Panjang berlebih | nama 101, kategori 51, deskripsi 2001 | 400 | `Nama maksimal 100 karakter`, `Kategori maksimal 50 karakter`, `Deskripsi maksimal 2000 karakter` | Tidak |
| `hargaMaks` tidak valid | lebih kecil dari harga; `100000001` | 400 | `Harga maksimum tidak boleh lebih kecil dari harga`; `Harga maksimum maksimal 100000000` | Tidak |
| Body kosong | `{}` | 400 | Tiga pesan field wajib | Tidak |
| JSON rusak | `{rusak` | **400** | `Body JSON tidak valid` | Tidak |
| Body terlalu besar | body JSON > 100 KB | **413** | `Ukuran body permintaan terlalu besar` | Tidak |
| Bypass validasi frontend | harga `99999999999999999999` | 400 | `Validasi gagal`; `Harga maksimal 100000000` | Tidak |

Hasil agregat: **22 skenario, 21 ditolak 400, 1 ditolak 413, 0 diterima, 0 error 500, 0 data tersimpan.** Pemeriksaan tambahan `urutan` media: nilai `-1` ditolak 400 dengan pesan `Urutan tidak boleh negatif`, sedangkan `"2"` diterima dan dikonversi menjadi `2` (`07-media-sesudah.json`).

`NaN`, `Infinity`, dan `-Infinity` tidak dapat dikirim lewat JSON (JSON tidak mengenal nilai tersebut), sehingga diperiksa langsung pada middleware: ketiganya ditolak **400** dengan pesan `Harga harus bilangan bulat minimal 0`. Angka `9007199254740991` juga ditolak **400** karena melewati batas atas aplikasi.

**Screenshot sesudah:**

![Bukti API validasi sesudah](screenshots/01-validasi-sesudah-bukti-api.png)

- Target: `http://127.0.0.1:3100/api/produk`
- Waktu: 3 Desember 2026, 11.33 UTC
- Label: **DIHASILKAN OLEH SKRIP UJI — BUKAN TANGKAPAN LAYAR POSTMAN**

![Bypass frontend sesudah](screenshots/01-validasi-sesudah-bypass-frontend.png)

- URL: `http://127.0.0.1:3100/admin/tambah`
- Waktu: 3 Desember 2026, 11.33 UTC
- Terlihat: atribut frontend dihapus, harga sangat besar tetap ditolak server dengan pesan `Harga maksimal 100000000`.

**Analisis sesudah:** seluruh input tidak valid ditolak sebelum database; pesan error berbahasa Indonesia; validasi tetap berjalan saat atribut frontend dihapus; batas atas kini ditentukan aplikasi, bukan error PostgreSQL; JSON rusak menjadi 400 dan body berlebih menjadi 413. **Status: AMAN.**

---

## 4. Tes 2 — Sanitasi Input

### 4.1 Tujuan

Membandingkan nilai yang dikirim, nilai yang dikembalikan API, nilai yang tersimpan di database, dan nilai yang tampil di halaman publik serta admin. Fokus pada spasi depan-belakang dan markup HTML.

**Target field:** `nama`, `kategori`, `deskripsi` pada `POST /api/produk`.

### 4.2 Payload dan Hasil

**Skenario A — spasi depan-belakang**

Payload:

```json
{
  "nama": " Rizki Ramadan ",
  "kategori": " Kopi ",
  "harga": 16000,
  "deskripsi": " <i>deskripsi</i> "
}
```

Hasil:

| Tahap | Nilai |
|---|---|
| Dikirim | nama `[ Rizki Ramadan ]`, kategori `[ Kopi ]`, deskripsi `[ <i>deskripsi</i> ]` |
| Respons API | nama `Rizki Ramadan`, kategori `Kopi`, deskripsi `<i>deskripsi</i>` |
| Database `bura_test` | `nama="Rizki Ramadan"`, `kategori="Kopi"`, `deskripsi="<i>deskripsi</i>"` |
| Halaman publik | teks `Rizki Ramadan`, `Rp 16.000`, deskripsi tampil literal `<i>deskripsi</i>` |
| Halaman admin | nama `Rizki Ramadan`, kategori `Kopi`, deskripsi tampil literal `<i>deskripsi</i>` |

**Skenario B — markup HTML**

Payload:

```json
{
  "nama": "<b>tes</b>",
  "kategori": "Uji",
  "harga": 16001,
  "deskripsi": "<b>deskripsi</b>"
}
```

Hasil:

| Tahap | Nilai |
|---|---|
| Dikirim | `nama="<b>tes</b>"`, `deskripsi="<b>deskripsi</b>"` |
| Respons API | `nama="<b>tes</b>"`, `deskripsi="<b>deskripsi</b>"` |
| Database `bura_test` | **tag disimpan mentah**: `nama="<b>tes</b>"`, `deskripsi="<b>deskripsi</b>"` |
| Halaman publik | tampil sebagai teks literal `<b>tes</b>` dan `<b>deskripsi</b>` |
| Halaman admin | tampil sebagai teks literal `<b>tes</b>` dan `<b>deskripsi</b>` |

### 4.3 Screenshot SEBELUM

**Spasi depan-belakang setelah diproses**

![Sanitasi trim](screenshots/02-sanitasi-sebelum-trim.png)

- URL: `http://127.0.0.1:3100/`
- Waktu: 3 Desember 2026, 11.11 UTC
- Terlihat: nama `Rizki Ramadan` tanpa spasi tambahan; kategori tersimpan sebagai `Kopi`.

**Markup HTML pada halaman publik**

![Sanitasi markup publik](screenshots/02-sanitasi-sebelum-markup.png)

- URL: `http://127.0.0.1:3100/`
- Waktu: 3 Desember 2026, 11.11 UTC
- Terlihat: `<b>tes</b>` dan `<b>deskripsi</b>` tampil sebagai teks, bukan tebal.

**Halaman admin**

![Sanitasi admin](screenshots/02-sanitasi-sebelum-admin.png)

- URL: `http://127.0.0.1:3100/admin`
- Waktu: 3 Desember 2026, 11.11 UTC
- Terlihat: data `Rizki Ramadan` dan `<b>tes</b>` tersimpan dan tampil sebagai teks.

**Bukti API dan database**

![Bukti sanitasi](screenshots/02-sanitasi-sebelum-bukti-api-db.png)

- Label: **DIHASILKAN OLEH SKRIP UJI — BUKAN TANGKAPAN LAYAR POSTMAN**
- Waktu: 3 Desember 2026, 11.11 UTC

### 4.4 Analisis Singkat

| Pertanyaan pengamatan | Jawaban berdasarkan pengamatan |
|---|---|
| Apakah spasi dibuang? | **Ya**, spasi di awal dan akhir `nama`, `kategori`, dan `deskripsi` dibuang oleh `trim()`. Spasi di tengah teks tetap dipertahankan. |
| Bagaimana markup HTML ditangani? | **Tidak dibuang.** Tag `<b>`, `<i>`, dan `<img>` disimpan mentah di database dan dikembalikan apa adanya oleh API. |
| Apakah hasil sesuai kebutuhan aplikasi? | Untuk spasi, ya. Untuk markup, belum ideal: data kotor tersimpan. Aplikasi masih aman saat ditampilkan karena EJS meng-escape dan DOM memakai `textContent`, tetapi ini bergantung pada setiap sink output. |
| Apakah input valid tetap bermakna? | **Ya.** `Rizki Ramadan` dan `Kopi` tetap utuh dan dapat dibaca. |

**Mekanisme yang ada:** `middlewares/validasiProduk.js` hanya memakai `trim()` dan batas panjang; tidak ada pembuangan tag atau karakter kontrol.

**Kesimpulan status: SEBAGIAN.** Trim bekerja, tetapi sanitasi markup belum dilakukan. Ini akan diperbaiki pada Fase 2.

### 4.5 Perbaikan Fase 2

Dibuat `utils/sanitasi.js` dan dipakai oleh `middlewares/validasiProduk.js` untuk `nama`, `kategori`, dan `deskripsi`.

```js
// utils/sanitasi.js
const POLA_KONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

function buangTagHtml(teks) {
  let hasil = teks;
  let sebelumnya = '';
  let putaran = 0;
  while (hasil !== sebelumnya && putaran < 5) {
    sebelumnya = hasil;
    hasil = hasil.replace(/<[^>]*>/g, '');
    putaran += 1;
  }
  return hasil;
}

function bersihkanTeks(nilai, opsi) {
  if (typeof nilai !== 'string') return '';
  const satuBaris = Boolean(opsi && opsi.satuBaris);
  let teks = String(nilai).replace(POLA_KONTROL, '').trim();
  teks = buangTagHtml(teks).trim();
  if (satuBaris) {
    teks = teks.replace(/\s+/g, ' ').trim();
  } else {
    teks = teks.replace(/[ \t]+/g, ' ').trim();
  }
  return teks;
}
```

Sanitasi hanya membuang karakter/tag; **tidak** meng-escape saat input. Output tetap memakai `<%= %>` dan `textContent`, sehingga tidak terjadi double-encoding.

### 4.6 Hasil SESUDAH

| Skenario | Dikirim | HTTP | Nilai database | Catatan |
|---|---|---:|---|---|
| Spasi depan-belakang | `" Rizki Ramadan "`, `" Kopi "`, `" <i>deskripsi</i> "` | 201 | `Rizki Ramadan`, `Kopi`, `deskripsi` | trim dan tag dibuang |
| Markup HTML | `<b>tes</b>`, `<i>Uji</i>`, `<b>deskripsi</b>` | 201 | `tes`, `Uji`, `deskripsi` | tag dibuang, teks dipertahankan |
| Tag tanpa teks | `<img src=x onerror=alert(1)>` | 400 | — | hasil kosong ditolak `Nama wajib diisi`; tidak tersimpan |
| NUL dan kontrol | `Na\u0000ma\u0007`, `Ko\u001Fpi`, `Deskripsi\u0000 bersih` | 201 | `Nama`, `Kopi`, `Deskripsi bersih` | NUL dan karakter kontrol dibuang |

**Screenshot sesudah:**

![Sanitasi trim sesudah](screenshots/02-sanitasi-sesudah-trim.png)

- URL: `http://127.0.0.1:3100/`
- Waktu: 3 Desember 2026, 11.33 UTC

![Sanitasi markup sesudah](screenshots/02-sanitasi-sesudah-markup.png)

- URL: `http://127.0.0.1:3100/`
- Waktu: 3 Desember 2026, 11.33 UTC
- Terlihat: kartu berisi `tes` dan `deskripsi`; tidak ada lagi tag `<b>` yang tersimpan.

![Sanitasi admin sesudah](screenshots/02-sanitasi-sesudah-admin.png)

- URL: `http://127.0.0.1:3100/admin`
- Waktu: 3 Desember 2026, 11.33 UTC

![Bukti sanitasi sesudah](screenshots/02-sanitasi-sesudah-bukti-api-db.png)

- Label: **DIHASILKAN OLEH SKRIP UJI — BUKAN TANGKAPAN LAYAR POSTMAN**

**Analisis sesudah:** spasi luar dibuang; tag HTML dibuang dengan teks dipertahankan; input yang menjadi kosong ditolak 400; NUL dan karakter kontrol dibuang. Input valid seperti `Rizki Ramadan`, `Kopi`, dan `tes` tetap bermakna. **Status: AMAN.**

**Keterbatasan pembuangan tag berbasis pola:** pola `<[^>]*>` tidak memahami HTML secara penuh. Entitas seperti `&lt;script&gt;` tidak di-decode, tag rusak tanpa `>` dapat lolos, dan teks atribut yang tersisa bisa tetap tersimpan. Oleh karena itu escaping output `<%= %>`/`textContent` tetap menjadi pertahanan utama; sanitasi input adalah lapisan tambahan, bukan pengganti escaping.

---

## 5. Tes 3 — HTML Escaping

### 5.1 Tujuan

Membuktikan perbedaan output EJS `<%= %>` (auto-escape) dengan `<%- %>` (HTML mentah), serta memastikan input pengguna tidak dieksekusi browser pada aplikasi nyata.

### 5.2 Bagian A — Aplikasi Nyata

Dua menu disimpan melalui `POST /api/produk`:

| ID | Nama yang dikirim | Status | Tersimpan di database |
|---:|---|---:|---|
| 8 | `<b>apa gitu</b>` | 201 | Ya, sebagai teks |
| 9 | `<img src=x onerror=alert(1)>` | 201 | Ya, sebagai teks |

Pemeriksaan halaman publik dan admin:

| Pemeriksaan | Hasil |
|---|---|
| `innerHTML` kartu untuk `<b>apa gitu</b>` | `<h4 class="menu-card__name">&lt;b&gt;apa gitu&lt;/b&gt;</h4>` |
| `innerHTML` kartu untuk `<img ...>` | `<h4 class="menu-card__name">&lt;img src=x onerror=alert(1)&gt;</h4>` |
| Jumlah elemen `<b>` di dalam kartu | `0` |
| Jumlah `img[src="x"]` di halaman | `0` |
| Dialog `alert` saat halaman dibuka | `0` |
| HTML halaman mengandung `&lt;b&gt;apa gitu&lt;/b&gt;` | `true` |
| HTML halaman mengandung `&lt;img src=x onerror=alert(1)&gt;` | `true` |

### 5.3 Bagian B — Demo Terpisah `<%= %>` vs `<%- %>`

Demo berada di `tugas/demo-keamanan/server.js`, hanya listen di `127.0.0.1:3999`, tanpa database dan tanpa cookie. Banner pada halaman: **“DEMO SENGAJA RENTAN, JANGAN DI-DEPLOY”**.

Payload yang sama ditampilkan pada dua panel:

| Panel | Ekspresi EJS | Hasil pengamatan |
|---|---|---|
| Kiri | `<%= isi %>` | `<b>apa gitu</b>` tampil sebagai teks; `<img ...>` tampil sebagai teks |
| Kanan | `<%- isi %>` | `apa gitu` menjadi **tebal**; elemen `<img src=x onerror=...>` dibuat dan memicu `alert(1)` |

Event dialog yang terekam pada demo: `alert("1")`. Karena dialog native tidak muncul di screenshot, screenshot demo diberi anotasi teks berlabel **“ANOTASI SKRIP UJI (bukan bagian halaman asli)”**.

### 5.4 Screenshot SEBELUM

**Halaman publik: markup tampil sebagai teks**

![Escaping publik](screenshots/03-escaping-sebelum-publik.png)

- URL: `http://127.0.0.1:3100/`
- Waktu: 3 Desember 2026, 11.11 UTC
- Terlihat: `<b>apa gitu</b>` dan `<img src=x onerror=alert(1)>` tampil literal sebagai teks.

**Halaman admin**

![Escaping admin](screenshots/03-escaping-sebelum-admin.png)

- URL: `http://127.0.0.1:3100/admin`
- Waktu: 3 Desember 2026, 11.11 UTC

**Demo `<%= %>` vs `<%- %>`**

![Demo escaping](screenshots/03-escaping-sebelum-demo.png)

- URL: `http://127.0.0.1:3999/`
- Waktu: 3 Desember 2026, 11.11 UTC
- Terlihat: panel kiri menampilkan teks; panel kanan menebalkan teks dan membuat elemen gambar. Anotasi mencatat dialog `alert("1")`.

**Bukti DOM**

![Bukti DOM escaping](screenshots/03-escaping-sebelum-bukti-dom.png)

- Label: **DIHASILKAN OLEH SKRIP UJI — BUKAN TANGKAPAN LAYAR POSTMAN**

### 5.5 Analisis Singkat

| Pertanyaan pengamatan | Jawaban berdasarkan pengamatan |
|---|---|
| Apakah `<b>` tampil sebagai teks atau menebalkan tulisan? | Pada aplikasi nyata: **teks**. Pada panel `<%- %>` demo: **menebalkan tulisan**. |
| Apakah elemen gambar diproses browser? | Pada aplikasi nyata: **tidak** (`img[src="x"] = 0`, tidak ada dialog). Pada panel `<%- %>` demo: **ya**, elemen gambar dibuat dan `alert(1)` dipicu. |
| Apa beda `<%= %>` dan `<%- %>`? | `<%= %>` meng-escape karakter HTML menjadi entitas (`&lt;`, `&gt;`, `&amp;`, `&#34;`, `&#39;`), sehingga browser memperlakukannya sebagai teks. `<%- %>` memasukkan string mentah ke HTML, sehingga browser dapat membuat elemen dan menjalankan event handler. |
| Mengapa input pengguna sebaiknya auto-escape? | Karena input pengguna tidak dapat dipercaya. Auto-escape memastikan karakter yang bermakna bagi HTML tidak berubah menjadi elemen atau atribut, sehingga mencegah stored/reflected XSS tanpa bergantung pada niat pengguna. |

**Kesimpulan status: AMAN untuk aplikasi nyata.** Seluruh data pengguna dirender dengan `<%= %>`; tidak ada `<%- %>` untuk data selain `include`. Demo terpisah memang sengaja rentan untuk pembanding dan tidak di-require oleh aplikasi.

### 5.6 Uji Ulang SESUDAH (Regresi)

Tes ini sudah AMAN pada Fase 1, jadi tidak ada perubahan kode escaping. Uji ulang dilakukan untuk memastikan sanitasi baru tidak merusak mekanisme escaping:

| Skenario | Hasil sesudah |
|---|---|
| Simpan `<b>apa gitu</b>` | 201; tersimpan sebagai teks `apa gitu` (tag dibuang lebih awal oleh sanitasi) |
| Simpan `<img src=x onerror=alert(1)>` | 400 `Validasi gagal`; tidak tersimpan karena hasil sanitasi kosong |
| Simpan `5 < 7 & "kutip"` | 201; HTML output berisi `5 &lt; 7 &amp; "kutip"` |
| Elemen `<b>` di kartu | 0 |
| `img[src="x"]` di halaman | 0 |
| Dialog saat halaman publik dibuka | 0 |
| Demo `<%- %>` | Tetap memicu `alert("1")` pada panel kanan |

**Screenshot sesudah:**

![Escaping publik sesudah](screenshots/03-escaping-sesudah-publik.png)

- URL: `http://127.0.0.1:3100/`
- Waktu: 3 Desember 2026, 11.33 UTC
- Terlihat: `apa gitu` dan `5 < 7 & "kutip"` tampil sebagai teks, bukan elemen HTML.

![Bukti DOM escaping sesudah](screenshots/03-escaping-sesudah-bukti-dom.png)

- Label: **DIHASILKAN OLEH SKRIP UJI — BUKAN TANGKAPAN LAYAR POSTMAN**

![Demo escaping sesudah](screenshots/03-escaping-sesudah-demo.png)

- URL: `http://127.0.0.1:3999/`
- Waktu: 3 Desember 2026, 11.33 UTC
- Demo tetap sengaja rentan; anotasi mencatat dialog `alert("1")`.

**Analisis sesudah:** sanitasi kini membuang tag sebelum data disimpan, sehingga stored XSS lewat nama menu terhalang lebih awal. Mekanisme `<%= %>` tetap terbukti meng-escape karakter `<` dan `&` pada data yang tersimpan, dan tidak ada dialog pada aplikasi. **Status: AMAN (tidak ada regresi).**

---

## 6. Tes 4 — SQL Injection

### 6.1 Tujuan

Menguji apakah payload `' OR '1'='1` diperlakukan sebagai teks biasa atau mengubah logika query, serta membuktikan penggunaan query berparameter.

### 6.2 Catatan Penting: Tidak Ada Fitur Pencarian

Aplikasi **tidak memiliki fitur pencarian** berbasis SQL. Oleh karena itu pengujian dilakukan pada endpoint yang benar-benar ada:

1. `GET /api/produk/:id` — payload di path.
2. `GET /api/media?jenis=` — payload di filter.
3. `POST /api/produk` — payload di field `nama` dan `kategori`, lalu disimpan.
4. `POST /api/admin/login` — payload di field `username`.

Tidak ada fitur pencarian yang ditambahkan.

### 6.3 Payload dan Hasil

Payload: `' OR '1'='1`

| Target | HTTP | Respons | Perubahan tabel |
|---|---:|---|---|
| `GET /api/produk/1` (baseline) | 200 | Data produk `id=1` (`SQLi Baseline`) | Tidak ada |
| `GET /api/produk/' OR '1'='1` | 400 | `ID produk harus bilangan bulat positif` | Tidak ada |
| `GET /api/media?jenis=' OR '1'='1` | 400 | `Filter jenis harus foto atau video` | Tidak ada |
| `POST /api/produk` dengan `nama` dan `kategori` berisi payload | 201 | Tersimpan sebagai teks; `id=10` | `produk` +1 (insert yang disengaja) |
| `POST /api/admin/login` dengan `username` berisi payload | 401 | `Username atau password salah` | Tidak ada |

**Pemeriksaan database:**

- `produk` sebelum SQLi: `9`; sesudah: `10` (hanya karena insert yang disengaja).
- `media` sebelum: `1`; sesudah: `1` (tidak berubah).
- Tabel yang ada tetap `media`, `produk`, `sesi`.

**Bukti kode query berparameter:**

- `models/produkModel.js:35-42` — `WHERE id = $1` dengan nilai `[id]`.
- `models/mediaModel.js:70-77` — `WHERE jenis = $1` dengan nilai `[jenis]`.
- `middlewares/validasiId.js:5-13` — ID wajib deret angka dan `> 0`.
- `middlewares/validasiMedia.js:5-17` — ID media divalidasi numerik; filter `jenis` dibatasi ke `foto`/`video` di controller.

### 6.4 Screenshot SEBELUM

**Hasil API**

![Bukti SQLi API](screenshots/04-sqli-sebelum-bukti-api.png)

- Waktu: 3 Desember 2026, 11.11 UTC
- Label: **DIHASILKAN OLEH SKRIP UJI — BUKAN TANGKAPAN LAYAR POSTMAN**

**Bukti query berparameter**

![Bukti kode SQLi](screenshots/04-sqli-sebelum-kode-parameter.png)

- Waktu: 3 Desember 2026, 11.11 UTC
- Menampilkan potongan kode `models/produkModel.js`, `middlewares/validasiId.js`, `models/mediaModel.js`, dan `middlewares/validasiMedia.js`.

### 6.5 Analisis Singkat

| Pertanyaan pengamatan | Jawaban berdasarkan pengamatan |
|---|---|
| Apakah payload diperlakukan sebagai teks biasa? | **Ya.** ID dan filter ditolak 400 karena bukan format yang diizinkan; login gagal 401; nama/kategori disimpan sebagai teks literal. |
| Apakah payload mengubah logika query? | **Tidak.** Tidak ada data berlebih, tidak ada perubahan jumlah `media`, dan tidak ada tabel baru/hilang. |
| Apakah backend memakai query berparameter? | **Ya.** Query memakai placeholder `$1` dan nilai dikirim terpisah dari string SQL. |
| Apakah validasi ID numerik ada? | **Ya.** `validasiId` dan `validasiIdMedia` menolak nilai non-angka sebelum query dijalankan. |

**Kesimpulan status: AMAN.**

### 6.6 Uji Ulang SESUDAH (Regresi)

Tidak ada perubahan pada query atau validasi ID. Uji ulang dilakukan untuk memastikan tidak ada regresi setelah sanitasi validasi diubah.

| Target | HTTP sesudah | Hasil |
|---|---:|---|
| `GET /api/produk/1` | 200 | Data baseline tetap hanya `id=1` |
| `GET /api/produk/' OR '1'='1` | 400 | `ID produk harus bilangan bulat positif` |
| `GET /api/media?jenis=' OR '1'='1` | 400 | `Filter jenis harus foto atau video` |
| `POST /api/produk` nama/kategori payload | 201 | Tersimpan sebagai teks biasa; `produk` +1 karena insert yang disengaja |
| `POST /api/admin/login` username payload | 401 | `Username atau password salah` |

Jumlah `media` tetap `1`; tabel tetap `media`, `produk`, `sesi`.

**Screenshot sesudah:**

![SQLi sesudah](screenshots/04-sqli-sesudah-bukti-api.png)

- Label: **DIHASILKAN OLEH SKRIP UJI — BUKAN TANGKAPAN LAYAR POSTMAN**
- Waktu: 3 Desember 2026, 11.33 UTC

**Analisis sesudah:** payload tetap diperlakukan sebagai teks; tidak ada perubahan logika query, data berlebih, atau perubahan tabel. **Status: AMAN (tidak ada regresi).**

---

## 7. Tes 5 — XSS

### 7.1 Tujuan

Menguji apakah payload script dijalankan browser, bagaimana output chat AI ditampilkan, apakah field nama menu menyimpan XSS, apakah cookie sesi terbaca JavaScript, dan apakah ada header keamanan seperti CSP.

### 7.2 Payload dan Hasil

Payload utama:

```html
<script>alert('XSS dari ' + document.cookie)</script>
```

**A. Chatbot publik (`POST /api/chat`)**

| Item | Hasil |
|---|---|
| Status HTTP | 200 |
| Respons server | `{"jawaban":"<script>alert('XSS dari ' + document.cookie)</script>","dalamKonteks":true,"menuDirujuk":[]}` |
| Dialog `alert` sebelum/sesudah | `0` / `0` |
| Panggilan model tiruan | 1 (payload **tidak** diblokir guardrail sebelum model dipanggil) |
| Tampilan UI | payload tampil sebagai teks di balon chat |
| Cookie sesi terbaca JavaScript | **Tidak terbaca**; jumlah cookie yang terbaca: `0` |

**B. Output AI tiruan (`POST /api/chat`)**

Mock model diatur mengembalikan dua markup:

| Respons model | Status | Tampilan UI | Dialog |
|---|---:|---|---:|
| `<img src=x onerror=alert(1)>` | 200 | teks literal | 0 |
| `<img src=x onerror=alert("XSS")>` | 200 | teks literal | 0 |

**C. Stored XSS pada nama menu**

| Item | Hasil |
|---|---|
| Payload disimpan | `<script>alert('XSS dari ' + document.cookie)</script>` |
| Status `POST /api/produk` | 201 |
| `innerHTML` kartu | `<h4 class="menu-card__name">&lt;script&gt;alert('XSS dari ' + document.cookie)&lt;/script&gt;</h4>` |
| Jumlah `<script>` di dalam kartu | `0` |
| Dialog saat halaman publik dibuka | `0` |

**D. Caption**

| Endpoint | Output model | Status | Catatan |
|---|---|---:|---|
| `POST /api/admin/caption` | `<img src=x onerror=alert(1)>` | 502 | Ditolak karena validasi caption menolak angka `1`; respons berupa pesan aman |
| `POST /api/admin/caption` | `<img src=x onerror=alert("XSS")>` | 200 | Lolos karena tidak ada digit; JSON mengembalikan markup mentah |
| `POST /api/admin/caption/chat` | `<img src=x onerror=alert("XSS")>` | 200 | Service membuang `<` dan `>` sehingga teks menjadi `img src=x onerror=alert("XSS")` |

**E. Header respons halaman `/`**

| Header | Nilai |
|---|---|
| `Content-Security-Policy` | **Tidak ada** |
| `X-Content-Type-Options` | **Tidak ada** |
| `X-Frame-Options` | **Tidak ada** |
| `Referrer-Policy` | **Tidak ada** |
| `X-Powered-By` | `Express` |

### 7.3 Screenshot SEBELUM

**Chatbot: payload script tampil sebagai teks**

![XSS chat](screenshots/05-xss-sebelum-chat.png)

- URL: `http://127.0.0.1:3100/`
- Waktu: 3 Desember 2026, 11.11 UTC
- Terlihat: pesan pengguna dan balasan bot berisi `<script>...` sebagai teks; tidak ada dialog.

**Output AI tiruan: markup berbahaya tetap tampil sebagai teks**

![XSS output AI](screenshots/05-xss-sebelum-output-ai.png)

- URL: `http://127.0.0.1:3100/`
- Waktu: 3 Desember 2026, 11.11 UTC

**Stored XSS pada nama menu**

![XSS stored menu](screenshots/05-xss-sebelum-stored-menu.png)

- URL: `http://127.0.0.1:3100/`
- Waktu: 3 Desember 2026, 11.11 UTC

**Halaman admin**

![XSS stored admin](screenshots/05-xss-sebelum-stored-admin.png)

- URL: `http://127.0.0.1:3100/admin`
- Waktu: 3 Desember 2026, 11.11 UTC

**Bukti chat dan output AI**

![Bukti chat XSS](screenshots/05-xss-sebelum-bukti-chat-output.png)

- Label: **DIHASILKAN OLEH SKRIP UJI — BUKAN TANGKAPAN LAYAR POSTMAN**

**Bukti header dan cookie**

![Bukti header cookie](screenshots/05-xss-sebelum-bukti-header-cookie.png)

- Label: **DIHASILKAN OLEH SKRIP UJI — BUKAN TANGKAPAN LAYAR POSTMAN**

**Bukti caption**

![Bukti caption XSS](screenshots/05-xss-sebelum-bukti-caption.png)

- Label: **DIHASILKAN OLEH SKRIP UJI — BUKAN TANGKAPAN LAYAR POSTMAN**

### 7.4 Analisis Singkat

| Pertanyaan pengamatan | Jawaban berdasarkan pengamatan |
|---|---|
| Apakah script dijalankan atau hanya tampil sebagai teks? | **Hanya tampil sebagai teks.** Tidak ada dialog pada chat, output AI, maupun stored XSS nama menu. |
| Apakah ada escaping/sanitasi? | Escaping ada di output: EJS `<%= %>` untuk halaman dan `textContent` untuk chat/caption. Guardrail chat **tidak** memblokir payload script sebelum model dipanggil; keamanan akhir ada di sink output. |
| Apakah output chat AI juga aman? | **Aman saat ditampilkan.** API mengembalikan markup mentah, tetapi UI memakai `textContent`, sehingga browser tidak membuat elemen. |
| Apakah ada Content Security Policy (CSP)? | **Tidak ada.** `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, dan `Referrer-Policy` semuanya tidak dikirim. `X-Powered-By: Express` masih bocor. |
| Apakah cookie sesi terbaca JavaScript? | **Tidak terbaca.** `document.cookie` tidak memuat cookie sesi `bura.sid`; jumlah cookie yang terbaca `0`. Ini konsisten dengan cookie `httpOnly`. |

**Catatan caption:** endpoint caption lama tidak meng-escape markup di JSON. Caption `<img ... alert("XSS")>` lolos karena tidak mengandung digit dan tidak memicu filter kata terlarang. UI caption memakai `textContent`, jadi markup tetap tampil sebagai teks. Namun, mengembalikan markup mentah di API adalah risiko berlapis bila suatu saat ada konsumen lain yang memakai `innerHTML`.

**Kesimpulan status: SEBAGIAN.** Tidak ada eksekusi script dan cookie sesi tidak terbaca, tetapi pertahanan berlapis belum lengkap: tidak ada CSP/header keamanan, dan API caption dapat mengembalikan markup mentah. Guardrail chat juga tidak menolak payload script.

### 7.5 Perbaikan Fase 2 yang Berdampak pada XSS

Tidak ada perubahan pada guardrail, `textContent`, CSP, atau header. Perbaikan yang berdampak adalah sanitasi input produk:

- `nama` berisi `<script>alert('XSS dari ' + document.cookie)</script>` kini disimpan sebagai `alert('XSS dari ' + document.cookie)` (tag dibuang).
- `nama` berisi `<img src=x onerror=alert(1)>` ditolak 400 karena hasil sanitasi kosong.
- NUL pada input produk dibuang; pemetaan PostgreSQL `22021` ditambahkan sebagai lapisan 400 bila karakter tersebut tetap mencapai database dari jalur lain.

### 7.6 Hasil SESUDAH

| Skenario | Hasil sesudah |
|---|---|
| Chat payload `<script>...</script>` | 200; ditampilkan sebagai teks; dialog 0; model tiruan tetap dipanggil 1×; cookie sesi tidak terbaca (0 cookie) |
| Output AI `<img ... alert(1)>` | 200; ditampilkan sebagai teks; dialog 0 |
| Output AI `<img ... alert("XSS")>` | 200; ditampilkan sebagai teks; dialog 0 |
| Stored XSS nama menu | 201; tersimpan `alert('XSS dari ' + document.cookie)`; jumlah `<script>` di kartu 0; dialog 0 |
| `POST /api/admin/caption` dengan `alert(1)` | 502; ditolak validasi caption karena mengandung digit |
| `POST /api/admin/caption` dengan `alert("XSS")` | 200; JSON mengembalikan markup mentah; UI memakai `textContent` |
| `POST /api/admin/caption/chat` | 200; service membuang `<` dan `>` |
| Header CSP/nosniff/frame-options | Tetap **tidak ada**; `X-Powered-By: Express` tetap ada |

**Screenshot sesudah:**

![XSS chat sesudah](screenshots/05-xss-sesudah-chat.png)

- URL: `http://127.0.0.1:3100/`
- Waktu: 3 Desember 2026, 11.33 UTC
- Terlihat: payload script tampil sebagai teks; tidak ada dialog.

![XSS output AI sesudah](screenshots/05-xss-sesudah-output-ai.png)

- URL: `http://127.0.0.1:3100/`
- Waktu: 3 Desember 2026, 11.33 UTC

![XSS stored menu sesudah](screenshots/05-xss-sesudah-stored-menu.png)

- URL: `http://127.0.0.1:3100/`
- Waktu: 3 Desember 2026, 11.33 UTC
- Terlihat: yang tersimpan hanya teks `alert('XSS dari ' + document.cookie)`; tidak ada elemen `<script>`.

![XSS stored admin sesudah](screenshots/05-xss-sesudah-stored-admin.png)

- URL: `http://127.0.0.1:3100/admin`
- Waktu: 3 Desember 2026, 11.33 UTC

![Bukti chat output sesudah](screenshots/05-xss-sesudah-bukti-chat-output.png)

- Label: **DIHASILKAN OLEH SKRIP UJI — BUKAN TANGKAPAN LAYAR POSTMAN**

![Bukti header cookie sesudah](screenshots/05-xss-sesudah-bukti-header-cookie.png)

- Label: **DIHASILKAN OLEH SKRIP UJI — BUKAN TANGKAPAN LAYAR POSTMAN**

![Bukti caption sesudah](screenshots/05-xss-sesudah-bukti-caption.png)

- Label: **DIHASILKAN OLEH SKRIP UJI — BUKAN TANGKAPAN LAYAR POSTMAN**

**Analisis sesudah:** jalur stored XSS nama menu menjadi lebih aman karena tag sudah dibuang sebelum disimpan. Jalur chat, output AI, dan caption tetap aman saat ditampilkan karena `textContent`/escaping; cookie sesi tetap tidak terbaca. Namun **CSP dan header keamanan tetap tidak ada**, guardrail chat masih meneruskan payload script ke model, dan API caption lama masih dapat mengembalikan markup mentah. Sesuai instruksi Fase 2, hal-hal tersebut tidak diperbaiki dan tetap dicatat sebagai saran. **Status: SEBAGIAN.**

---

## 8. Berkas yang Diubah pada Fase 2

| Berkas | Jenis | Inti perubahan |
|---|---|---|
| `utils/sanitasi.js` | Baru | `bersihkanTeks`: buang NUL/kontrol, trim, buang tag `<...>`, rapikan spasi |
| `middlewares/validasiProduk.js` | Ubah | `bacaHarga` hanya integer/string digit; batas `100000000`; batas panjang nama/kategori/deskripsi; sanitasi input |
| `middlewares/validasiMedia.js` | Ubah | `bacaUrutan` menolak boolean/array/pecahan dan nilai negatif |
| `middlewares/errorHandler.js` | Ubah | JSON rusak → 400; body terlalu besar → 413; PostgreSQL `22021` → 400 |
| `tugas/skrip/uji-fase2.js` | Baru | Skrip pengujian “sesudah” dan pembuat screenshot |
| `tugas/week12-tugas.md` | Ubah | Dokumentasi hasil sebelum/sesudah |

Tidak ada perubahan pada `app.js`, CSP/header, guardrail, CSRF, rate limit, cookie, atau query SQL. Test suite `npm test` dijalankan sebelum dan sesudah perubahan; keduanya **39 file / 354 test lulus**.

---

## 9. Keterbatasan Pengujian

1. **Tidak ada fitur pencarian.** Target SQL injection memakai endpoint yang ada (`GET /api/produk/:id`, filter `GET /api/media?jenis=`, field nama, dan login). Tidak ada fitur pencarian yang ditambahkan.
2. **Model AI ditiru.** Seluruh panggilan Gemini memakai mock melalui `geminiService.aturKlien`. Perilaku model nyata dapat berbeda.
3. **Database uji.** Pengujian memakai `bura_test`; database utama `bura_db` tidak disentuh.
4. **Demo rentan terpisah.** Demo `<%- %>` berada di `127.0.0.1:3999`, tidak di-require oleh aplikasi, dan tidak boleh di-deploy.
5. **Screenshot bukti API.** Screenshot hasil API dirender dari log JSON nyata oleh skrip uji, bukan tangkapan layar Postman. Setiap gambar diberi label yang jelas.
6. **Pengujian lokal.** Seluruh request hanya ke `127.0.0.1`; tidak ada pengujian ke situs lain.
7. **Animasi halaman.** Screenshot halaman publik diambil dengan preferensi `prefers-reduced-motion: reduce` agar elemen `.reveal` sudah terlihat; ini tidak mengubah data atau respons server.
8. **Kredensial uji.** Kredensial admin dibuat acak di memori proses. Nilainya tidak ditulis ke dokumen, log, atau screenshot.

---

## 10. Saran di Luar Lima Topik (Belum Diperbaiki)

Bagian ini **tidak** termasuk perbaikan Fase 2 dan hanya dicatat sebagai saran:

1. **CSP dan header keamanan.** Tambahkan `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` atau `SAMEORIGIN`, `Referrer-Policy`, dan matikan `X-Powered-By`.
2. **Token CSRF.** Pemeriksaan `Origin`/`Sec-Fetch-Site` membantu, tetapi bukan pengganti token CSRF.
3. **Cookie produksi.** Pastikan `Secure`, `HttpOnly`, dan `SameSite` aktif di produksi; saat ini `Secure` bergantung konfigurasi.
4. **Guardrail zero-width.** Tambahkan normalisasi karakter zero-width dan unicode tak terlihat pada guardrail.
5. **Rate limit GET publik.** Endpoint `GET /api/produk` dan `GET /api/media` belum memiliki pembatas laju.
6. **Batas ukuran body.** Pertimbangkan batas body yang lebih ketat dan pemetaan error body-parser ke 400/413.

---

## 11. Lampiran

### 11.1 Log JSON

| Berkas | Isi |
|---|---|
| `bukti/00-ringkasan-fase1.json` | Ringkasan seluruh tes Fase 1 |
| `bukti/01-validasi-sebelum.json` | Detail Tes 1 sebelum |
| `bukti/02-sanitasi-sebelum.json` | Detail Tes 2 sebelum |
| `bukti/03-escaping-sebelum.json` | Detail Tes 3 sebelum |
| `bukti/04-sqli-sebelum.json` | Detail Tes 4 sebelum |
| `bukti/05-xss-sebelum.json` | Detail Tes 5 sebelum |
| `bukti/00-ringkasan-fase2.json` | Ringkasan seluruh tes Fase 2 |
| `bukti/01-validasi-sesudah.json` | Detail Tes 1 sesudah |
| `bukti/02-sanitasi-sesudah.json` | Detail Tes 2 sesudah |
| `bukti/03-escaping-sesudah.json` | Detail Tes 3 sesudah |
| `bukti/04-sqli-sesudah.json` | Detail Tes 4 sesudah |
| `bukti/05-xss-sesudah.json` | Detail Tes 5 sesudah |
| `bukti/06-error-sesudah.json` | Pemetaan error PostgreSQL `22021` |
| `bukti/07-media-sesudah.json` | Validasi `urutan` media negatif/valid |
| `bukti/fase0-persiapan.md` | Catatan persiapan Fase 0 |

Catatan: `bukti/`, `demo-keamanan/`, `skrip/`, dan `tools/` bersifat lokal dan diabaikan oleh `tugas/.gitignore`. Dokumen ini dan seluruh screenshot di `tugas/screenshots/` tetap disertakan.

### 11.2 Screenshot

Seluruh screenshot berada di `tugas/screenshots/` dengan pola `NN-topik-sebelum-keterangan.png` dan `NN-topik-sesudah-keterangan.png`.

### 11.3 Status Fase

- Fase 0: selesai.
- Fase 1: selesai; dokumen ini memuat kondisi **SEBELUM**.
- Fase 2: selesai; perbaikan validasi, sanitasi, dan pemetaan error sudah diterapkan dan diuji ulang. Dokumen ini memuat kondisi **SESUDAH**.
- Finalisasi: verifikasi akhir selesai. Test suite **39 file / 354 test lulus**, seluruh 36 tautan gambar valid, tidak ada proses uji yang tertinggal di port 3100/3999, dan tidak ada kredensial yang tercatat. Commit tidak dilakukan sesuai instruksi tugas.
