# Integrasi Telegram Bot pada Aplikasi Asisten Bura

**Aplikasi:** Asisten Bura (Bura Bura Coffee)  
**Nama/NIM:** [ISI NAMA] / [ISI NIM]

## 1. Identitas

- Nama: [ISI NAMA]
- NIM: [ISI NIM]
- Repositori: https://github.com/rrassya19-bit/PAW-Project-AsistenBura
- Tanggal pengujian: [ISI TANGGAL] (Asia/Jakarta)
- Lingkungan uji: Node.js v26.13.0, npm 11.20.0, Express 5.3.0, `node-telegram-bot-api` 2.5.0, Vitest 5.1.2, dan PostgreSQL dengan driver `pg` 8.23.1.
- Daftar screenshot: [screenshots/week14/DAFTAR-SCREENSHOT.md](screenshots/week14/DAFTAR-SCREENSHOT.md)

Saya mengerjakan integrasi ini dalam lima tahap. Tahap pertama menyiapkan konfigurasi, formatter, layanan pengiriman, dan siklus hidup bot. Tahap kedua sampai keempat menambahkan notifikasi menu, perintah admin, dan pengujian. Tahap kelima menyusun dokumentasi dan daftar screenshot. Seluruh rahasia pada laporan ini ditulis sebagai placeholder. Saya tidak pernah menyalin token asli ke kode, log, atau laporan.

## 2. Pembuatan Bot dan Konfigurasi

Langkah pembuatan bot di Telegram:

1. Saya membuka Telegram lalu mencari `@BotFather`.
2. Saya mengirim `/newbot`, mengisi nama bot, dan mengisi username yang berakhiran `bot`.
3. BotFather menampilkan token. Saya menyalin token hanya ke `.env` dan tidak pernah menampilkannya di screenshot atau log.
4. Saya mengirim `/setcommands` ke BotFather agar menu perintah tampil di Telegram. Daftar yang saya kirim memuat 14 perintah yang tersedia di kode.
5. Saya mengisi `TELEGRAM_BOT_TOKEN` di `.env` dan membiarkan `TELEGRAM_CHAT_ID` kosong. Setelah server berjalan dalam mode setup, saya mengirim `/id` ke bot.
6. Saya menyalin Chat ID dari balasan `/id` ke `TELEGRAM_CHAT_ID`, lalu mulai ulang server.

![BotFather membuat bot](screenshots/week14/01-botfather-buat-bot.png)

Screenshot 1. Bot berhasil dibuat lewat BotFather. Token sudah ditutup.

![BotFather daftar perintah](screenshots/week14/02-botfather-daftar-perintah.png)

Screenshot 2. Daftar perintah yang dikirim ke BotFather.

Variabel lingkungan baru hanya tiga. Contohnya ada di `.env.example` dengan placeholder, bukan token asli.

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | Ya untuk mengaktifkan bot | Token dari BotFather. Kosong berarti bot nonaktif. |
| `TELEGRAM_CHAT_ID` | Ya untuk mode lengkap | Chat ID admin pengelola. Kosong dengan token terisi berarti mode setup. |
| `TELEGRAM_BOT_ENABLED` | Tidak | Bila bernilai `false`, bot dan notifikasi nonaktif walaupun token dan Chat ID terisi. Nilai lain atau tidak diisi membuat bot aktif selama token tersedia. |

![Variabel Telegram di .env](screenshots/week14/03-env-variabel-telegram.png)

Screenshot 3. Variabel Telegram pada `.env`. Token dan nilai rahasia disensor.

Mode bot yang saya terapkan:

| Mode | Syarat | Perilaku |
| --- | --- | --- |
| Nonaktif | Token kosong atau `TELEGRAM_BOT_ENABLED=false` | Bot tidak mulai. Aplikasi tetap berjalan normal. Log menampilkan satu baris alasan yang aman. Notifikasi mati. |
| Setup | Token terisi, Chat ID kosong, dan tidak dimatikan | Long polling aktif. Bot hanya melayani `/start` dan `/id`. Log memuat frasa `kirim /id ke bot untuk mengetahui Chat ID` dan menyebut notifikasi dimatikan. |
| Lengkap | Token dan Chat ID terisi serta tidak dimatikan | Semua 14 perintah admin aktif. Notifikasi perubahan menu dikirim ke Chat ID admin. |

Saat `NODE_ENV=test`, bot selalu nonaktif. Saya juga menambahkan penjaga di layanan notifikasi agar pengujian otomatis tidak pernah memanggil Telegram sungguhan.

![Terminal mode setup](screenshots/week14/04-terminal-mode-setup.png)

Screenshot 4. Log server pada mode setup.

![Balasan /id](screenshots/week14/05-bot-id.png)

Screenshot 5. Balasan `/id` yang menampilkan Chat ID pengirim.

![Terminal mode lengkap](screenshots/week14/06-terminal-mode-lengkap.png)

Screenshot 6. Log server pada mode lengkap dengan long polling aktif.

## 3. Arsitektur Integrasi

Integrasi Telegram memakai long polling. Tidak ada webhook, endpoint webhook, atau ngrok. Modul bot tidak memulai polling saat di-require. Polling hanya dimulai dari `app.js` ketika berkas itu dijalankan langsung dan memanggil `listen`.

```text
Telegram Bot API
       |
       | long polling (getUpdates)
       v
bot/bot.js --> bot/handlers/*.js --> services/menuService.js
                                           |
                                           +--> models/produkModel.js  --> PostgreSQL
                                           +--> models/mediaModel.js   --> PostgreSQL
                                           |
                                           +--> utils/telegramFormat.js
                                                   |
                                                   v
                                          services/telegramService.js --> Telegram Bot API (sendMessage)

Express routes --> controllers/* --> services/menuService.js --> models/* --> PostgreSQL
app.js (entry server) --> bot/bot.js (mulai)
config/telegram.js --> variabel lingkungan Telegram
```

Penjelasan alur:

- Perintah masuk dari long polling ke `bot/handlers/umum.js`. Router memeriksa hak admin lalu meneruskan perintah ke handler menu, ketersediaan, atau status.
- Handler hanya memanggil `services/menuService.js`. Handler tidak menulis SQL dan tidak mengakses database langsung.
- Perubahan menu dari web maupun bot melewati `services/menuService.js`. Setelah model berhasil menyimpan, layanan menyusun teks dengan `utils/telegramFormat.js` lalu memanggil `services/telegramService.js`.
- `services/telegramService.js` adalah satu-satunya jalur kirim pesan ke admin. Antrean berjalan berurutan dengan jeda minimal 350 ms, kapasitas 50 item, dan batas waktu 5 detik per pengiriman.
- Callback tombol inline dari `/menu`, pilihan menu, dan konfirmasi `/habis`/`/ada` juga diperiksa admin. Data callback kategori berbasis indeks, bukan nama kategori mentah.
- `models/produkModel.js` dan `models/mediaModel.js` menyimpan seluruh query baru. Semua query baru memakai parameter `$1` dan seterusnya. Pencarian `ILIKE` melarikan `%`, `_`, dan `\` dengan `ESCAPE '\'`.

## 4. Fungsi Bersama dan Logika Tunggal

Saya memusatkan logika menu di `services/menuService.js`. Jalur web lama dan bot memakai fungsi yang sama. Dengan cara ini notifikasi dan aturan baca-tulis tidak ditulis dua kali.

| Modul atau fungsi | Peran | Dipakai oleh |
| --- | --- | --- |
| `services/menuService.js` | Satu sumber baca dan tulis menu. Fungsi baca: `ambilSemua`, `ambilBerdasarkanId`, `ambilKategori`, `cariNama`, `cariMenu`, `menuKategoriTepat`, `cariKategori`, `ringkasanKategori`, `ringkasanKetersediaan`, `daftarHabis`, `termurah`, `termahal`, `hitungMenu`, `ringkasanMedia`, `mediaTerbaru`. Fungsi tulis: `tambah`, `ubah`, `hapus`, `setTersedia`. | `controllers/produkController.js`, `controllers/pageController.js`, `controllers/adminController.js`, `services/konteksService.js`, dan seluruh handler bot. |
| `services/menuService.js` bagian tulis | Memanggil model lebih dulu. Notifikasi dikirim tanpa menunggu hanya bila hasil simpan ada. `ubah` membaca data lama untuk membandingkan field. `setTersedia` hanya memberi notifikasi bila status benar-benar berubah. Opsi `sumber` bawaan `Halaman admin`, sedangkan bot memakai `Telegram`. | Rute web dan handler `/habis` serta `/ada`. |
| `models/produkModel.js` | Query baru: `escapePolaLike`, `cariBerdasarkanNama`, `cariBerdasarkanNamaAtauDeskripsi`, `ambilBerdasarkanKategori`, `cariKategori`, `ambilRingkasanKategori`, `ambilRingkasanKetersediaan`, `ambilProdukHabis`, `ambilTermurah`, `ambilTermahal`, `setTersedia`, `hitungSemua`. | `services/menuService.js` |
| `models/mediaModel.js` | Query baru: `ambilRingkasan` dan `ambilTerbaru`. | `services/menuService.js` |
| `services/telegramService.js` | Satu-satunya jalur kirim ke admin. Antrean berurutan, jeda 350 ms, batas 50 item, batas waktu 5 detik, galat disamarkan, dan penjaga `NODE_ENV=test`. | `services/menuService.js` |
| `utils/telegramFormat.js` | `escapeHtml`, `samarkanToken`, `pesanGalatAman`, `potongPesan`, `pecahPesan`, `labelStatus`, `potongTeksTampil`, `formatMenuBaru`, `formatMenuDiubah`, `formatMenuDihapus`. | Handler bot, layanan Telegram, notifikasi menu, dan `app.js`. |
| `config/telegram.js` | Satu-satunya pembaca `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, dan `TELEGRAM_BOT_ENABLED`. | `bot/bot.js`, `services/telegramService.js`, handler, dan `utils`. |
| `bot/bot.js` | Singleton per token, long polling, penanganan 409/401, log gangguan sekali per menit, dan penghentian rapi. | `app.js` dan handler `/status`. |
| `bot/handlers/keamanan.js` | Pemeriksaan admin berbasis Chat ID, kalimat penolakan non-admin, pembatas 30 detik, dan penjaga callback. | `bot/bot.js`, `bot/handlers/umum.js`, `bot/handlers/callback.js`. |
| `utils/formatter.js` | `formatRupiah`, `formatRentangHarga`, dan `formatWaktu`. | Dipakai ulang oleh `utils/telegramFormat.js` dan handler bot. |

Tidak ada SQL di folder `bot/`, `controllers/`, dan `services/`. Query hanya ada di folder `models/` dan skrip lama yang memang sudah memakai `pool` langsung.

## 5. Aturan dan Contoh Notifikasi

Notifikasi hanya dikirim setelah model berhasil menyimpan data. Notifikasi tidak dikirim saat validasi gagal (400), data tidak ditemukan (404), atau terjadi galat server (500). Pengiriman berjalan di luar jalur respons HTTP. Status dan body respons tetap sama apakah pengiriman berhasil, gagal, atau masih menunggu.

Aturan pengiriman:

- Pengiriman bersifat fire-and-forget. `menuService` tidak menunggu selesainya pengiriman sebelum mengembalikan hasil ke controller.
- Seluruh galat pengiriman ditangkap. Log hanya berupa satu baris peringatan yang sudah disamarkan. Token dengan pola angka:karakter panjang diganti `[TOKEN]`.
- Batas waktu satu pengiriman 5 detik. Antrean berurutan dengan jeda minimal 350 ms antar pengiriman. Kapasitas 50 item. Bila penuh, pesan terbaru dibuang dan peringatan dicatat.
- Teks memakai parse mode HTML. Semua nilai dinamis di-escape untuk `&`, `<`, dan `>`.
- Pengiriman memakai `disable_web_page_preview: true` dan `link_preview_options: { is_disabled: true }`.
- Pesan panjang dipecah per paragraf atau baris agar tidak melebihi 4096 karakter. Teks yang dipotong diberi tanda `...`.
- Harga, rentang harga, dan waktu memakai `formatRupiah`, `formatRentangHarga`, dan `formatWaktu` dari `utils/formatter.js`.
- `database/seed.js`, `scripts/impor-media.js`, `scripts/isi-foto.js`, dan `scripts/saring-hero.js` menulis langsung ke model atau SQL, jadi tidak memicu notifikasi. `scripts/uji-admin.js`, `scripts/uji-chat.js`, dan `scripts/uji-caption.js` menetapkan `TELEGRAM_BOT_ENABLED=false` sebelum memuat aplikasi. Pengujian Vitest dilindungi penjaga `NODE_ENV=test`.

Contoh isi notifikasi:

```text
<b>MENU BARU DITAMBAHKAN</b>
Nama: Menu Uji Telegram
Kategori: Non Coffee
Harga: Rp 25.000 – Rp 28.000
Status: Tersedia
Sumber: Halaman admin
Waktu: 17 Desember 2026 pukul 14.05
```

```text
<b>MENU DIUBAH</b>
Nama: Menu Uji Telegram
Harga: Rp 25.000 – Rp 28.000 -> Rp 26.000 – Rp 28.000
Status: Tersedia -> Habis
Sumber: Telegram
Waktu: 17 Desember 2026 pukul 14.10
```

```text
<b>MENU DIHAPUS</b>
Nama: Menu Uji Telegram
Kategori: Non Coffee
Harga terakhir: Rp 26.000 – Rp 28.000
Sumber: Halaman admin
Waktu: 17 Desember 2026 pukul 14.15
```

Aturan khusus `MENU DIUBAH`:

- Nama selalu ditampilkan. Bila nama berubah, teks menampilkan nama lama dan nama baru.
- Hanya field yang benar-benar berubah yang ditampilkan: kategori, harga, deskripsi, foto, dan status.
- Deskripsi dipotong menjadi 100 karakter total termasuk `...` pada sisi lama dan baru.
- Perubahan status dari `/habis` atau `/ada` memakai `Sumber: Telegram`. Perubahan dari halaman admin memakai `Sumber: Halaman admin`.

## 6. Daftar Perintah Bot

Bot memiliki 14 perintah yang tersedia. Empat perintah analitik tidak dibuat karena skema database tidak memiliki tabel atau model log pertanyaan. Saya tidak mengubah skema dan tidak membuat `services/pertanyaanService.js`.

| No | Perintah | Akses | Fungsi dan perilaku |
| --- | --- | --- | --- |
| 1 | `/start` | Publik | Admin mendapat sapaan dan ringkasan perintah. Non-admin hanya mendapat kalimat `Bot ini khusus pengelola Bura Bura Coffee` tanpa data atau daftar perintah. |
| 2 | `/help` | Admin | Menampilkan daftar lengkap 14 perintah dan contoh. Tidak ada perintah yang belum tersedia. |
| 3 | `/id` | Publik | Menampilkan Chat ID pengirim saja. Berguna saat mode setup. |
| 4 | `/menu` dan `/menu <kategori>` | Admin | Tanpa argumen menampilkan ringkasan kategori, jumlah menu, rentang harga, dan tombol inline kategori berbasis indeks. Dengan argumen mencari kategori sebagian tanpa membedakan huruf besar kecil, lalu menampilkan menu kategori yang cocok. |
| 5 | `/harga <nama>` | Admin | Satu hasil berupa detail menu. Dua sampai lima hasil berupa daftar ringkas. Lebih dari lima hasil meminta nama lebih spesifik. Nol hasil memberi pesan tidak ditemukan. |
| 6 | `/cari <kata>` | Admin | Mencari nama atau deskripsi. Hasil maksimal 10 menu dengan nama dan deskripsi yang dipotong 200 karakter. Sisa hasil disebutkan. |
| 7 | `/kategori` | Admin | Menampilkan daftar kategori beserta jumlah menu. |
| 8 | `/termurah [n]` | Admin | Menampilkan n menu termurah. n harus bilangan bulat 1 sampai 15. Bawaan 5. |
| 9 | `/termahal [n]` | Admin | Menampilkan n menu termahal. n harus bilangan bulat 1 sampai 15. Bawaan 5. |
| 10 | `/stok` | Admin | Menampilkan jumlah total, tersedia, dan habis. Bila ada menu habis, tampil daftar maksimal 30 menu dan sisa jumlahnya. |
| 11 | `/media` | Admin | Menampilkan jumlah foto, video, dan total. Menampilkan tiga media terbaru dengan nama berkas aman yang sudah di-escape. Path server tidak pernah ditampilkan. |
| 12 | `/status` | Admin | Menampilkan uptime, status dan ping database, jumlah menu, jumlah media, status Gemini (Ya/Tidak), status polling Telegram, dan versi Node.js. Tidak memuat token, password, kunci API, atau nama host. |
| 13 | `/habis <nama>` | Admin | Mencari menu lalu menandai habis setelah konfirmasi. |
| 14 | `/ada <nama>` | Admin | Mencari menu lalu menandai tersedia setelah konfirmasi. |

Aturan akses dan argumen:

- Admin ditentukan hanya dari kesamaan `String(msg.chat.id) === String(TELEGRAM_CHAT_ID)`.
- `/start` dan `/id` boleh dipakai publik. Perintah lain dari non-admin dibalas `Maaf, perintah ini khusus pengelola.` maksimal sekali per 30 detik per pengirim dan tidak menyentuh data.
- Pesan non-perintah dari non-admin diabaikan. Callback query selalu diperiksa admin. Log hanya mencatat ID pengirim, bukan isi pesan.
- Argumen di-trim, karakter kontrol dibuang, spasi beruntun dirapikan, dan panjang maksimal 50 karakter. Argumen kosong atau terlalu panjang dibalas pesan penggunaan.
- Input seperti `' OR '1'='1` diperlakukan sebagai teks biasa. Query berparameter membuat input itu tidak menemukan data dan tidak mengubah tabel.

![Mulai admin](screenshots/week14/07-bot-start-admin.png)

Screenshot 7. Balasan `/start` untuk admin.

![Mulai non-admin](screenshots/week14/08-bot-start-nonadmin.png)

Screenshot 8. Balasan `/start` untuk non-admin.

![Perintah non-admin ditolak](screenshots/week14/09-bot-perintah-nonadmin-ditolak.png)

Screenshot 9. Perintah non-admin ditolak tanpa data.

![Bantuan admin](screenshots/week14/10-bot-help-admin.png)

Screenshot 10. Daftar perintah pada `/help`.

![Ringkasan menu](screenshots/week14/11-bot-menu-ringkasan.png)

Screenshot 11. Ringkasan kategori dan tombol inline `/menu`.

![Menu kategori](screenshots/week14/12-bot-menu-kategori.png)

Screenshot 12. Hasil tombol kategori dan `/menu kopi`.

![Harga dan pencarian](screenshots/week14/13-bot-harga-dan-cari.png)

Screenshot 13. Hasil `/harga` dan `/cari`.

![Kategori termurah termahal](screenshots/week14/14-bot-kategori-termurah-termahal.png)

Screenshot 14. Hasil `/kategori`, `/termurah`, dan `/termahal`.

![Stok dan media](screenshots/week14/15-bot-stok-dan-media.png)

Screenshot 15. Hasil `/stok` dan `/media`.

![Status bot](screenshots/week14/16-bot-status.png)

Screenshot 16. Hasil `/status` tanpa rahasia.

Alur `/habis` dan `/ada`:

- Satu hasil pencarian menampilkan konfirmasi berisi nama, kategori, harga, status sekarang, status baru, dan tombol `Ya` serta `Batal`.
- Lebih dari satu hasil menampilkan tombol pilihan maksimal lima menu. Admin memilih satu menu lalu mendapat konfirmasi.
- Bila menu sudah berstatus yang diminta, bot memberi tahu tanpa mengubah data.
- Tombol `Ya` memanggil `menuService.setTersedia(id, nilai, { sumber: 'Telegram' })`. Setelah berhasil, bot membalas dan mengirim notifikasi standar `MENU DIUBAH` dengan `Sumber: Telegram`.
- Konfirmasi disimpan di memori selama 2 menit. Setelah kedaluwarsa atau setelah server mulai ulang, tombol lama dibalas dengan frasa `konfirmasi kedaluwarsa`.
- Harga tidak dapat diubah dan menu tidak dapat dihapus lewat Telegram. Bot juga tidak menyimpan riwayat percakapan dan tidak memiliki `/caption` atau `/tanyabot`.

![Ketersediaan lewat Telegram](screenshots/week14/17-bot-ketersediaan-telegram.png)

Screenshot 17. Konfirmasi ketersediaan dan notifikasi dengan `Sumber: Telegram`.

![Notifikasi halaman admin](screenshots/week14/18-notifikasi-halaman-admin.png)

Screenshot 18. Notifikasi tambah, ubah, dan hapus dari halaman admin.

![Konfirmasi kedaluwarsa](screenshots/week14/19-konfirmasi-kedaluwarsa.png)

Screenshot 19. Tombol konfirmasi lama menghasilkan pesan kedaluwarsa.

Perintah yang tidak dibuat:

| Perintah | Alasan |
| --- | --- |
| `/ringkasan` | Tidak ada skema atau model log pertanyaan di database. |
| `/pertanyaan` | Tidak ada data pertanyaan yang tersimpan. |
| `/belumterjawab` | Tidak ada data pertanyaan yang tersimpan. |
| `/populer` | Tidak ada data pertanyaan yang tersimpan. |

## 7. Long Polling, Singleton, dan Penghentian

Bot hanya memakai long polling. Tidak ada kode webhook. Modul `bot/bot.js` tidak memulai polling saat di-require. Hanya `app.js` yang memanggil `botTelegram.mulai()` di dalam callback `listen`, dan `app.js` hanya menjalankan server bila `require.main === module`. Skrip uji yang memuat `app` lalu memanggil `listen` sendiri tidak menyalakan bot.

Aturan siklus hidup:

- Singleton per token di dalam satu proses. Bila `mulai()` dipanggil lagi dengan token yang sama, instance lama dipakai. Bila token berbeda, instance lama dihentikan lebih dulu.
- Mode setup menyalakan polling untuk `/start` dan `/id` serta mematikan notifikasi. Mode lengkap menyalakan polling dan notifikasi admin.
- Saat `SIGINT`, `SIGTERM`, atau `SIGUSR2`, server menghentikan bot lebih dulu, menutup koneksi HTTP, menutup pool database, mencetak `Server dihentikan`, melepas penangan sinyal, lalu mengirim ulang sinyal yang sama ke proses sendiri.
- Kode 409 dari Telegram berarti ada proses lain yang memakai token yang sama. Polling dihentikan dan log mencatat sekali `Telegram: ada proses lain memakai token ini. Polling dihentikan.`
- Kode 401 berarti token tidak valid. Polling dihentikan dan log mencatat `Telegram: token tidak valid. Polling dihentikan.` tanpa menampilkan token.
- Gangguan jaringan atau galat sementara diulang oleh pustaka long polling. Log gangguan dibatasi maksimal satu baris per menit. Galat sementara saat inisialisasi diulang dengan jeda, dan objek galat mentah tidak pernah dicetak.
- Seluruh pesan galat melewati `pesanGalatAman`. Pola token disamarkan menjadi `[TOKEN]`, panjang pesan dibatasi, dan baris baru dirapikan.

## 8. Pengujian Otomatis

Saya menjalankan seluruh suite dengan `npm test` atau `npx vitest run`. Hasil akhir: 52 berkas lulus dan 536 tes lulus. `npm audit` juga melaporkan `found 0 vulnerabilities`.

| Tahap | Berkas uji | Tes | Perubahan |
| --- | --- | --- | --- |
| Baseline Fase 0 | 39 | 354 | Sebelum perubahan Week 14 |
| Setelah Fase 1 | 44 | 423 | +5 berkas, +69 tes |
| Setelah Fase 2 sampai 4 | 52 | 536 | +8 berkas, +113 tes dari Fase 1 |

Total kenaikan dari baseline adalah 13 berkas uji dan 182 tes. Seluruh tes lama tetap lulus. Kontrak HTTP lama, validasi, sanitasi, middleware, login, chatbot, guardrail, caption, media, pembatas laju, dan header tidak berubah.

Berkas uji baru:

| Berkas | Cakupan utama |
| --- | --- |
| `tests/telegram/config.test.js` | Mode nonaktif, setup, lengkap, `TELEGRAM_BOT_ENABLED=false`, pembersihan kutip, dan muat ulang konfigurasi. |
| `tests/telegram/format.test.js` | Escape HTML, penyamaran token, pesan galat aman, pemotongan pesan, dan pemecahan pesan 4096 karakter. |
| `tests/telegram/telegramService.test.js` | Antrean berurutan, jeda 350 ms, batas 50, batas waktu 5 detik, HTML tanpa pratinjau, dan peringatan tersamar. |
| `tests/telegram/handlers.test.js` | Parsing perintah, argumen 50 karakter, akses admin, `/start` non-admin, `/id`, `/help`, pembatas 30 detik, mode setup, dan penjaga callback. |
| `tests/telegram/bot.test.js` | Log nonaktif, mode setup dan lengkap, singleton per token, 409, 401, retry jaringan, batas log per menit, dan integrasi pustaka dengan fetch palsu. |
| `tests/unit/models/produkModelQuery.test.js` | Parameter `$1`, `ESCAPE '\'`, pemetaan hasil, batas default, ringkasan, dan `setTersedia`. |
| `tests/unit/services/menuService.test.js` | Delegasi baca, notifikasi hanya setelah simpan berhasil, field berubah saja, `Sumber: Telegram`, status sama tanpa notifikasi, dan notifikasi tidak memblokir. |
| `tests/telegram/notifikasi.test.js` | Escape HTML, format `MENU BARU DITAMBAHKAN`, `MENU DIUBAH`, `MENU DIHAPUS`, dan batas deskripsi 100 karakter. |
| `tests/telegram/commands.test.js` | `/menu` beserta callback indeks, `/harga`, `/cari`, `/kategori`, `/termurah`, `/termahal`, `/stok`, `/media`, argumen, input injeksi, dan non-admin tanpa data. |
| `tests/telegram/ketersediaan.test.js` | `/habis` dan `/ada`, konfirmasi Ya/Batal, pilihan maksimal lima, token sekali pakai, kedaluwarsa 2 menit, frasa `konfirmasi kedaluwarsa`, status sama, dan callback non-admin. |
| `tests/telegram/status.test.js` | Isi `/status`, database terhubung/terputus, Gemini, polling, fallback `-`, dan tidak ada token, sandi, kunci, atau nama host. |
| `tests/integration/telegramMenuQuery.test.js` | Query nyata di database `_test`: `%`, `_`, `\`, payload injeksi, kategori, ringkasan, batas, urutan, ketersediaan, dan media terbaru. |
| `tests/integration/telegramNotifikasi.test.js` | Notifikasi setelah POST/PUT/DELETE, tidak ada notifikasi pada 400/404/500, respons HTTP sama saat kirim gagal atau berhasil, respons tidak menunggu antrean, dan `/ada` sampai tombol `Ya` mengubah database dengan `Sumber: Telegram`. |

Prinsip pengujian:

- Semua tes otomatis memakai tiruan atau fetch palsu. Tidak ada panggilan ke Telegram sungguhan. `tests/setup/test-setup.js` memblokir `fetch` global.
- Tes integrasi memakai database `_test` yang sudah menjadi konvensi proyek. Tidak ada akses ke database produksi.
- Penjaga `NODE_ENV=test` di `telegramService` dan `bot/bot.js` memastikan tes tidak mengirim notifikasi atau menyalakan polling.
- Pengujian memeriksa token sebagai placeholder dan memastikan token tersebut tidak muncul di log, balasan, atau pesan peringatan.

## 9. Pengujian Manual

Tabel berikut saya isi setelah langkah benar-benar saya coba di Telegram dan aplikasi. Kolom hasil hanya berisi placeholder sampai pengujian selesai. Daftar screenshot yang dipakai ada di [screenshots/week14/DAFTAR-SCREENSHOT.md](screenshots/week14/DAFTAR-SCREENSHOT.md).

| No | Skenario | Langkah | Hasil yang diharapkan | Hasil |
| --- | --- | --- | --- | --- |
| 1 | Membuat bot dan mendaftarkan perintah | Buat bot lewat BotFather, lalu kirim `/setcommands` dengan 14 perintah. Ambil screenshot 01 dan 02. | Bot dibuat dan daftar perintah tersimpan. Token tidak terlihat di screenshot. | [ISI HASIL SETELAH DICOBA] |
| 2 | Konfigurasi `.env` dan mode nonaktif | Isi variabel Telegram dengan token dan Chat ID asli, lalu coba token kosong dan `TELEGRAM_BOT_ENABLED=false`. Ambil screenshot 03. | Token kosong atau `false` membuat bot nonaktif dengan satu baris log. Aplikasi tetap melayani halaman dan API. | [ISI HASIL SETELAH DICOBA] |
| 3 | Mode setup dan `/id` | Kosongkan Chat ID, jalankan `npm run dev`, kirim `/id` ke bot. Ambil screenshot 04 dan 05. | Log memuat `kirim /id ke bot untuk mengetahui Chat ID`. `/id` membalas Chat ID. Perintah lain tidak melayani data. | [ISI HASIL SETELAH DICOBA] |
| 4 | Mode lengkap dan long polling | Isi Chat ID, atur `TELEGRAM_BOT_ENABLED=true`, mulai ulang satu proses server. Ambil screenshot 06. | Log menyebut bot aktif long polling dan notifikasi admin aktif. Hanya satu proses berjalan. | [ISI HASIL SETELAH DICOBA] |
| 5 | `/start` admin | Kirim `/start` dari Chat ID admin. Ambil screenshot 07. | Bot membalas sapaan pengelola dan ringkasan perintah utama. | [ISI HASIL SETELAH DICOBA] |
| 6 | `/start` non-admin | Kirim `/start` dari akun atau chat non-admin. Ambil screenshot 08. | Bot hanya membalas `Bot ini khusus pengelola Bura Bura Coffee`. | [ISI HASIL SETELAH DICOBA] |
| 7 | Penolakan non-admin dan pembatas 30 detik | Kirim `/menu` dari non-admin, lalu kirim lagi dalam 30 detik. Ambil screenshot 09. | Balasan pertama `Maaf, perintah ini khusus pengelola.` Balasan kedua dalam 30 detik diabaikan. Tidak ada data menu. | [ISI HASIL SETELAH DICOBA] |
| 8 | `/help` admin | Kirim `/help` dari admin. Ambil screenshot 10. | Menampilkan 14 perintah yang tersedia dan contoh. Tidak ada perintah yang belum tersedia. | [ISI HASIL SETELAH DICOBA] |
| 9 | `/menu`, tombol kategori, dan `/menu <kategori>` | Kirim `/menu`, tekan satu tombol kategori, lalu kirim `/menu kopi`. Ambil screenshot 11 dan 12. | Ringkasan kategori dan tombol tampil. Tombol menampilkan menu kategori. `/menu kopi` mencocokkan sebagian tanpa membedakan huruf besar kecil. | [ISI HASIL SETELAH DICOBA] |
| 10 | `/harga` dan `/cari` | Coba `/harga` dengan hasil 0, 1, 2 sampai 5, dan lebih dari 5. Coba `/cari` dan payload `' OR '1'='1`. Ambil screenshot 13. | Bentuk balasan sesuai jumlah hasil. Harga terformat. Pencarian maksimal 10 hasil. Payload diperlakukan teks biasa dan tidak ditemukan. | [ISI HASIL SETELAH DICOBA] |
| 11 | `/kategori`, `/termurah`, dan `/termahal` | Kirim `/kategori`, `/termurah 3`, `/termahal 3`, lalu coba nilai `0`, `16`, dan `abc`. Ambil screenshot 14. | Kategori dan jumlah tampil. Urutan harga benar. Nilai di luar 1 sampai 15 ditolak dengan pesan penggunaan. | [ISI HASIL SETELAH DICOBA] |
| 12 | `/stok` dan `/media` | Pastikan ada menu habis dan beberapa media, lalu kirim `/stok` dan `/media`. Ambil screenshot 15. | Ringkasan stok dan daftar habis maksimal 30 tampil. Ringkasan media dan tiga media terbaru hanya menampilkan nama berkas aman. | [ISI HASIL SETELAH DICOBA] |
| 13 | `/status` | Kirim `/status` dari admin. Ambil screenshot 16. | Uptime, database, jumlah menu, jumlah media, Gemini, polling, dan versi Node tampil. Tidak ada token, sandi, kunci API, atau nama host. | [ISI HASIL SETELAH DICOBA] |
| 14 | `/habis` dan `/ada` | Buat menu uji, coba pencarian banyak hasil sampai tombol pilihan, lalu satu hasil sampai konfirmasi `Ya` dan `Batal`. Coba juga menu yang statusnya sudah sama. Ambil screenshot 17. | Tombol pilihan maksimal lima. `Ya` mengubah status dan mengirim `MENU DIUBAH` dengan `Sumber: Telegram`. Status sama memberi info tanpa perubahan. | [ISI HASIL SETELAH DICOBA] |
| 15 | Notifikasi halaman admin | Tambah, ubah, dan hapus menu `Menu Uji Telegram` lewat halaman admin. Ambil screenshot 18, lalu pastikan menu uji sudah terhapus. | Bot menerima `MENU BARU DITAMBAHKAN`, `MENU DIUBAH` hanya field berubah, dan `MENU DIHAPUS`. Semua memuat `Sumber: Halaman admin` dan `Waktu`. | [ISI HASIL SETELAH DICOBA] |
| 16 | Konfirmasi kedaluwarsa | Buat konfirmasi `/habis`, tunggu lebih dari 2 menit atau mulai ulang server, lalu tekan `Ya`. Ambil screenshot 19. | Bot membalas frasa `konfirmasi kedaluwarsa`. Status menu tidak berubah. | [ISI HASIL SETELAH DICOBA] |
| 17 | Konflik 409 tanpa screenshot | Jalankan proses kedua dengan token yang sama di terminal lain, amati log, lalu hentikan proses kedua. Lakukan di luar sesi screenshot. | Proses kedua mencatat sekali `ada proses lain memakai token ini` lalu polling berhenti. Token tidak tercetak. | [ISI HASIL SETELAH DICOBA] |
| 18 | Token tidak valid (401) | Jalankan proses uji dengan token palsu sementara di lingkungan proses, amati log, lalu hentikan. | Log mencatat `token tidak valid` tanpa nilai token. Aplikasi web tetap hidup. | [ISI HASIL SETELAH DICOBA] |
| 19 | Penghentian rapi | Hentikan server dengan `SIGINT` atau `SIGTERM`. | Bot dihentikan, server menutup koneksi dan database, log `Server dihentikan` tampil, lalu proses berhenti dengan sinyal yang sama. | [ISI HASIL SETELAH DICOBA] |
| 20 | Skrip seed dan uji tidak mengirim notifikasi | Periksa log saat menjalankan tes otomatis dan skrip yang berjalan di dalam proses. Untuk `npm run uji` terhadap server terpisah, jalankan server uji dengan `TELEGRAM_BOT_ENABLED=false`. | Tidak ada notifikasi Telegram yang terkirim dari seed, tes otomatis, atau skrip uji dalam proses. | [ISI HASIL SETELAH DICOBA] |

## 10. Analisis dan Kesimpulan

### 10.1 Analisis

**Satu proses polling.** Long polling hanya boleh berjalan di satu proses untuk satu token. Singleton di `bot/bot.js` hanya berlaku di dalam satu proses Node. Bila dua instance aplikasi dijalankan dengan token yang sama, Telegram membalas 409. Proses yang kalah menghentikan polling dan mencatat `ada proses lain memakai token ini` sekali. Karena itu saya tidak menjalankan dua instance saat mengambil screenshot. Saat `node --watch` memulai ulang proses, saya menunggu proses lama berhenti sebelum menguji bot lagi.

**Chat ID grup memberi akses admin ke semua anggota.** Pemeriksaan admin hanya membandingkan `String(msg.chat.id)` dengan `String(TELEGRAM_CHAT_ID)`. Di grup, semua anggota memiliki `msg.chat.id` yang sama, yaitu ID grup. Bila `TELEGRAM_CHAT_ID` diisi ID grup, semua anggota grup lolos pemeriksaan admin. Mereka dapat menjalankan perintah admin, menekan tombol konfirmasi, dan menerima notifikasi. Callback query juga memakai `callback.message.chat.id`, sehingga aturannya sama. Saran saya, gunakan Chat ID obrolan pribadi admin. Bila grup memang dipakai, pastikan seluruh anggotanya dipercaya. Pemeriksaan tambahan berbasis ID pengirim tidak saya tambahkan karena aturan autentikasi yang disetujui hanya berbasis Chat ID.

**Batasan integrasi.** Empat perintah analitik tidak tersedia karena skema database belum memiliki log pertanyaan dan perubahan skema dilarang. Konfirmasi `/habis` dan `/ada` disimpan di memori, sehingga hilang saat server mulai ulang. Pesan lama akan dibalas dengan frasa `konfirmasi kedaluwarsa`. Pengiriman notifikasi dapat gagal bila jaringan putus atau Telegram bermasalah, tetapi kegagalan itu tidak mengubah respons web. Antrean notifikasi juga disimpan di memori proses, jadi tidak dibagi antar-proses. Bot tidak menyediakan ubah harga, hapus menu, riwayat percakapan, `/caption`, atau `/tanyabot`.

**Keamanan dan konsistensi.** Token hanya dibaca dari lingkungan lewat `config/telegram.js` dan tidak pernah dicetak. Semua teks dinamis di-escape. Query pencarian memakai parameter dan melarikan wildcard `%` serta `_`. Jalur web dan bot memakai `menuService`, sehingga aturan notifikasi hanya ada di satu tempat. Kontrak HTTP lama tetap sama dan dibuktikan oleh seluruh tes lama yang masih lulus.

### 10.2 Kesimpulan

Saya telah menyelesaikan integrasi Telegram Bot untuk Asisten Bura. Bot berjalan dengan long polling, mendukung mode nonaktif, setup, dan lengkap, serta memakai singleton per token. Notifikasi perubahan menu hanya dikirim setelah data berhasil disimpan dan tidak mengganggu respons HTTP. Sebanyak 14 perintah admin tersedia, dengan pemeriksaan hak akses berbasis Chat ID, pembatasan argumen, dan konfirmasi ketersediaan di memori. Seluruh 536 tes lulus dari baseline 354 tes, `npm audit` bersih, tidak ada SQL di `bot/`, `controllers/`, dan `services/`, serta tidak ada kode webhook. Dokumentasi screenshot dan panduan pengujian manual sudah disiapkan untuk dilengkapi setelah pengujian di Telegram sungguhan.
