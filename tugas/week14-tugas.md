# Integrasi Telegram Bot pada Aplikasi Asisten Bura

**Aplikasi:** Asisten Bura (Bura Bura Coffee)  
**Nama/NIM:** Ahmad Rassya Maulana / 20250140157

## 1. Identitas

- Nama: Ahmad Rassya Maulana
- NIM: 20250140157
- Repositori: https://github.com/rrassya19-bit/PAW-Project-AsistenBura
- Tanggal pengujian: 19 Desember 2026 (Asia/Jakarta)
- Lingkungan uji: Node.js v26.13.0, npm 11.20.0, Express 5.3.0, `node-telegram-bot-api` 2.5.0, Vitest 5.1.2, dan PostgreSQL dengan driver `pg` 8.23.1.
- Daftar screenshot: [screenshots/week14/DAFTAR-SCREENSHOT.md](screenshots/week14/DAFTAR-SCREENSHOT.md)
- Status screenshot: 19 dari 22 screenshot wajib sudah tersedia sebagai tangkapan nyata di `screenshots/week14/`, ditambah 32 gambar pendukung `tambahan-*` (total 51 gambar, belum termasuk berkas metadata `._*`). Screenshot `01`, `03`, dan `08` belum diambil karena alasan keamanan/akses yang dijelaskan di bawah dan masing-masing sudah diberi langkah manual. Beberapa gambar wajib merupakan gabungan potongan tangkapan nyata yang diberi keterangan jujur pada gambar dan laporan: `02` (dua tangkapan popup daftar perintah), `15` (dua tangkapan `/stok` dan `/media`), dan `18` (tiga potongan notifikasi halaman admin). Gambar `12` menampilkan hasil tombol kategori; hasil `/menu kopi` yang tidak ditemukan dan padanan positif `/menu coffee` disertakan sebagai gambar tambahan.

Saya mengerjakan integrasi ini dalam lima tahap. Tahap pertama menyiapkan konfigurasi, formatter, layanan pengiriman, dan siklus hidup bot. Tahap kedua sampai keempat menambahkan notifikasi menu, perintah admin, dan pengujian. Tahap kelima menyusun dokumentasi dan daftar screenshot. Setelah itu saya menyempurnakan format HTML yang seragam, panel `/help` dan `/start`, tombol aksi `/menu`, pendaftaran perintah lewat `setMyCommands`, notifikasi pertanyaan chatbot belum terjawab, notifikasi login admin gagal berulang, serta hardening perintah. Seluruh rahasia pada laporan ini ditulis sebagai placeholder. Saya tidak pernah menyalin token asli ke kode, log, atau laporan.

## 2. Pembuatan Bot dan Konfigurasi

Langkah pembuatan bot di Telegram:

1. Saya membuka Telegram lalu mencari `@BotFather`.
2. Saya mengirim `/newbot`, mengisi nama bot, dan mengisi username yang berakhiran `bot`.
3. BotFather menampilkan token. Saya menyalin token hanya ke `.env` dan tidak pernah menampilkannya di screenshot atau log.
4. Saya mengisi `TELEGRAM_BOT_TOKEN` di `.env` dan membiarkan `TELEGRAM_CHAT_ID` kosong. Setelah server berjalan dalam mode setup, saya mengirim `/id` ke bot.
5. Saya menyalin Chat ID dari balasan `/id` ke `TELEGRAM_CHAT_ID`, lalu mulai ulang server.
6. Pada mode lengkap, `bot/bot.js` mendaftarkan 14 perintah secara otomatis lewat `setMyCommands` dengan scope chat admin. Saya tidak perlu mengirim `/setcommands` manual ke BotFather.

**Screenshot 1 (`01-botfather-buat-bot.png`, belum diambil).** Bot sudah dibuat sebelum sesi pengujian ini, dan membuka riwayat BotFather berisiko menampilkan token asli. Sesuai ketentuan, token tidak boleh tampil, jadi screenshot tidak diambil ulang. Langkah manual: buka `@BotFather`, kirim `/newbot`, isi nama dan username bot, lalu ambil tangkapan pesan berhasil dibuat dengan bagian token disensor.

![Daftar 14 perintah bot pada popup Telegram](screenshots/week14/02-botfather-daftar-perintah.png)

**Screenshot 2.** Daftar perintah yang terdaftar otomatis lewat `setMyCommands` pada chat admin, terlihat dari popup `/` di Telegram. Karena satu bidikan Telegram hanya memuat 10 baris, gambar ini adalah gabungan dua tangkapan nyata layar Telegram (10 perintah atas dan 4 perintah lanjutan setelah scroll) dan diberi catatan pada bagian bawah gambar. Ke-14 perintah tampil: `menu`, `kategori`, `cari`, `harga`, `termurah`, `termahal`, `stok`, `habis`, `ada`, `status`, `media`, `id`, `start`, dan `help`. Pengikatan perintah hanya terjadi di mode lengkap dan tidak memengaruhi mode setup maupun nonaktif; `/setcommands` tidak dikirim manual.

Variabel lingkungan baru hanya tiga. Contohnya ada di `.env.example` dengan placeholder, bukan token asli. Nilai contoh untuk dokumentasi (bukan kredensial sebenarnya):

```env
TELEGRAM_BOT_TOKEN=000000:TOKEN_PALSU_UNTUK_DOKUMENTASI
TELEGRAM_CHAT_ID=123456789
TELEGRAM_BOT_ENABLED=true
```

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | Ya untuk mengaktifkan bot | Token dari BotFather. Kosong berarti bot nonaktif. |
| `TELEGRAM_CHAT_ID` | Ya untuk mode lengkap | Chat ID admin pengelola. Kosong dengan token terisi berarti mode setup. |
| `TELEGRAM_BOT_ENABLED` | Tidak | Bila bernilai `false`, bot dan notifikasi nonaktif walaupun token dan Chat ID terisi. Nilai lain atau tidak diisi membuat bot aktif selama token tersedia. |

**Screenshot 3 (`03-env-variabel-telegram.png`, belum diambil).** Berkas `.env` tidak dibaca dan tidak ditampilkan sesuai instruksi, dan `.env` juga tidak diubah selama pengujian. Nilai contoh di atas hanya placeholder untuk dokumentasi. Langkah manual: buka `.env` di editor, gulir ke bagian tiga variabel Telegram, lalu ambil tangkapan dengan nilai token dan Chat ID disensor serta rahasia lain di luar layar.

Mode bot yang saya terapkan:

| Mode | Syarat | Perilaku |
| --- | --- | --- |
| Nonaktif | Token kosong atau `TELEGRAM_BOT_ENABLED=false` | Bot tidak mulai. Aplikasi tetap berjalan normal. Log menampilkan satu baris alasan yang aman. Notifikasi mati. |
| Setup | Token terisi, Chat ID kosong, dan tidak dimatikan | Long polling aktif. Bot hanya melayani `/start` dan `/id`. Log memuat frasa `kirim /id ke bot untuk mengetahui Chat ID` dan menyebut notifikasi dimatikan. `setMyCommands` tidak dipanggil. |
| Lengkap | Token dan Chat ID terisi serta tidak dimatikan | Semua 14 perintah admin aktif. Notifikasi perubahan menu, pertanyaan chatbot belum terjawab, dan login admin gagal berulang dikirim ke Chat ID admin. `setMyCommands` dipanggil untuk chat admin. |

Saat `NODE_ENV=test`, bot selalu nonaktif. Saya juga menambahkan penjaga di layanan notifikasi agar pengujian otomatis tidak pernah memanggil Telegram sungguhan.

![Log server mode setup](screenshots/week14/04-terminal-mode-setup.png)

**Screenshot 4.** Log server pada mode setup. Pengujian dilakukan dengan override lingkungan sementara `TELEGRAM_CHAT_ID= npm start` agar `.env` tidak diubah; log menampilkan `Telegram: bot aktif dalam mode setup. Silakan kirim /id ke bot untuk mengetahui Chat ID. Notifikasi dimatikan.` dan tidak memanggil `setMyCommands`.

![Balasan /id berisi Chat ID](screenshots/week14/05-bot-id.png)

**Screenshot 5.** Balasan `/id` pada mode setup: `Chat ID Anda: 6985229485`. Tangkapan dipotong hanya pada bagian perintah `/id` dan balasannya agar tidak menampilkan data menu.

![Log server mode lengkap](screenshots/week14/06-terminal-mode-lengkap.png)

**Screenshot 6.** Log server pada mode lengkap dengan long polling aktif: `Telegram: bot aktif (long polling). Notifikasi admin aktif.` bersama log server, sesi admin, Gemini, database, dan status API. Tidak ada token, Chat ID, atau rahasia yang tampil.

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

- Perintah masuk dari long polling ke `bot/handlers/umum.js`. Router memakai peta handler eksplisit untuk 14 perintah, memeriksa hak admin dengan lookup aman `Object.prototype.hasOwnProperty.call`, lalu meneruskan perintah ke handler menu, ketersediaan, atau status. Perintah yang tidak dikenal dibalas `Perintah tidak dikenal. Ketik /help untuk melihat daftar perintah.`, sedangkan nama seperti `/constructor` atau `/toString` tidak pernah dianggap handler.
- Handler hanya memanggil `services/menuService.js`. Handler tidak menulis SQL dan tidak mengakses database langsung.
- Perubahan menu dari web maupun bot melewati `services/menuService.js`. Setelah model berhasil menyimpan, layanan menyusun teks dengan `utils/telegramFormat.js` lalu memanggil `services/telegramService.js`.
- Semua balasan perintah memakai parse mode HTML dengan gaya yang sama dari `utils/telegramFormat.js`: judul tebal dengan satu emoji per judul atau kategori, baris label dan nilai yang di-escape, baris kosong antarbagian, serta harga yang selalu melewati `formatHarga`/`formatRentangHarga`. Nilai dinamis dari database atau pengguna selalu di-escape.
- `services/telegramService.js` adalah satu-satunya jalur kirim pesan ke admin. Antrean berjalan berurutan dengan jeda minimal 350 ms, kapasitas 50 item, dan batas waktu 5 detik per pengiriman. Modul ini juga mengirim notifikasi pertanyaan chatbot belum terjawab dengan kuota 5 per jam.
- `services/chatService.js` memberi tahu admin saat jawaban model berada di luar data menu (`hasilJson.dalamKonteks !== true`) tanpa menunggu pengiriman Telegram. `middlewares/batasLogin.js` tetap memakai pembatas login lama dan menambahkan notifikasi login gagal berulang 5 kali dalam 10 menit, sekali per periode.
- `bot/bot.js` memanggil `setMyCommands` hanya pada mode lengkap dengan scope `{ type: 'chat', chat_id: TELEGRAM_CHAT_ID }`. Daftar perintah berasal dari `bot/daftarPerintah.js`. Pemanggilan bersifat fire-and-forget; kegagalannya hanya dicatat aman tanpa token dan tidak menggagalkan polling.
- Callback tombol inline dari `/menu`, pilihan menu, dan konfirmasi `/habis`/`/ada` juga diperiksa admin. Data callback kategori berbasis indeks, bukan nama kategori mentah. Tombol aksi `/menu` (`Stok`, `Status`, `Kembali`) selalu memeriksa admin dan menjawab callback query.
- Pesan panjang dipecah menjadi beberapa bagian maksimal 4096 karakter dengan pemecah HTML-aware yang menutup dan membuka ulang tag pada setiap potongan serta tidak memotong entitas HTML di tengah.
- `models/produkModel.js` dan `models/mediaModel.js` menyimpan seluruh query baru. Semua query baru memakai parameter `$1` dan seterusnya. Pencarian `ILIKE` melarikan `%`, `_`, dan `\` dengan `ESCAPE '\'`.

## 4. Fungsi Bersama dan Logika Tunggal

Saya memusatkan logika menu di `services/menuService.js`. Jalur web lama dan bot memakai fungsi yang sama. Dengan cara ini notifikasi dan aturan baca-tulis tidak ditulis dua kali.

| Modul atau fungsi | Peran | Dipakai oleh |
| --- | --- | --- |
| `services/menuService.js` | Satu sumber baca dan tulis menu. Fungsi baca: `ambilSemua`, `ambilBerdasarkanId`, `ambilKategori`, `cariNama`, `cariMenu`, `menuKategoriTepat`, `cariKategori`, `ringkasanKategori`, `ringkasanKetersediaan`, `daftarHabis`, `termurah`, `termahal`, `hitungMenu`, `ringkasanMedia`, `mediaTerbaru`. Fungsi tulis: `tambah`, `ubah`, `hapus`, `setTersedia`. | `controllers/produkController.js`, `controllers/pageController.js`, `controllers/adminController.js`, `services/konteksService.js`, dan seluruh handler bot. |
| `services/menuService.js` bagian tulis | Memanggil model lebih dulu. Notifikasi dikirim tanpa menunggu hanya bila hasil simpan ada. `ubah` membaca data lama untuk membandingkan field. `setTersedia` hanya memberi notifikasi bila status benar-benar berubah. Opsi `sumber` bawaan `Halaman admin`, sedangkan bot memakai `Telegram`. | Rute web dan handler `/habis` serta `/ada`. |
| `models/produkModel.js` | Query baru: `escapePolaLike`, `cariBerdasarkanNama`, `cariBerdasarkanNamaAtauDeskripsi`, `ambilBerdasarkanKategori`, `cariKategori`, `ambilRingkasanKategori`, `ambilRingkasanKetersediaan`, `ambilProdukHabis`, `ambilTermurah`, `ambilTermahal`, `setTersedia`, `hitungSemua`. | `services/menuService.js` |
| `models/mediaModel.js` | Query baru: `ambilRingkasan` dan `ambilTerbaru`. | `services/menuService.js` |
| `services/telegramService.js` | Satu-satunya jalur kirim ke admin. Antrean berurutan, jeda 350 ms, batas 50 item, batas waktu 5 detik, galat disamarkan, dan penjaga `NODE_ENV=test`. Menyediakan `kirimKeAdmin` dan `kirimPertanyaanBelumTerjawab` (maksimal 5 per jam, kelebihan dihitung dan disebut pada notifikasi berikutnya, reset lewat `setelUlang`). | `services/menuService.js`, `services/chatService.js`, `middlewares/batasLogin.js` |
| `services/chatService.js` | Memanggil `beritahuPertanyaanBelumTerjawab` secara fire-and-forget hanya pada cabang `hasilJson.dalamKonteks !== true`; galat sinkron maupun promise yang ditolak tidak pernah menggagalkan jawaban. | `controllers/chatController.js` dan `services/telegramService.js` |
| `middlewares/batasLogin.js` | Pembatas login lama tetap 5 kegagalan per 15 menit per IP dan username. Pelacak global terpisah untuk notifikasi 5 kegagalan dalam 10 menit, dikirim sekali per periode 10 menit lewat `telegramService.kirimKeAdmin` tanpa data sensitif. | `controllers/authController.js`, `routes/adminRoutes.js`, dan `services/telegramService.js` |
| `utils/telegramFormat.js` | `escapeHtml`, `formatJudul`, `formatHarga`, `formatBaris`, `formatPerubahan`, `samarkanToken`, `pesanGalatAman`, `potongPesan`, `pecahPesan` (HTML-aware), `labelStatus`, `potongTeksTampil`, `formatWaktuNotifikasi`, `formatMenuBaru`, `formatMenuDiubah`, `formatMenuDihapus`, `formatPertanyaanBelumTerjawab`, `formatLoginGagalBerulang`. | Handler bot, layanan Telegram, layanan menu, layanan chat, pembatas login, dan `app.js`. |
| `config/telegram.js` | Satu-satunya pembaca `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, dan `TELEGRAM_BOT_ENABLED`. | `bot/bot.js`, `services/telegramService.js`, handler, dan `utils`. |
| `bot/daftarPerintah.js` | Sumber tunggal 4 kelompok perintah (`Menu`, `Stok`, `Sistem`, `Info`), 14 perintah, maksimal satu contoh per kelompok, dan `daftarBotCommand()` untuk `setMyCommands`. | `bot/handlers/umum.js` dan `bot/bot.js`. |
| `bot/bot.js` | Singleton per token, long polling, penanganan 409/401, log gangguan sekali per menit, penghentian rapi, dan pendaftaran `setMyCommands` hanya untuk chat admin pada mode lengkap. | `app.js` dan handler `/status`. |
| `bot/handlers/keamanan.js` | Pemeriksaan admin berbasis Chat ID, kalimat penolakan non-admin, pembatas 30 detik, dan penjaga callback. | `bot/bot.js`, `bot/handlers/umum.js`, `bot/handlers/callback.js`. |
| `bot/handlers/bantuan.js` | Parsing perintah termasuk `@username_bot`, pembersihan argumen maksimal 50 karakter, balasan HTML terpecah aman, `jawabCallback`, dan `bacaArgumenWajib` dengan baris contoh `Ketik ...` untuk argumen kosong atau terlalu panjang. | Seluruh handler bot. |
| `utils/formatter.js` | `formatRupiah`, `formatRentangHarga`, dan `formatWaktu`. | Dipakai ulang oleh `utils/telegramFormat.js` dan handler bot. |

Tidak ada SQL di folder `bot/`, `controllers/`, dan `services/`. Query hanya ada di folder `models/` dan skrip lama yang memang sudah memakai `pool` langsung.

## 5. Aturan dan Contoh Notifikasi

Notifikasi perubahan menu hanya dikirim setelah model berhasil menyimpan data. Notifikasi tidak dikirim saat validasi gagal (400), data tidak ditemukan (404), atau terjadi galat server (500). Pengiriman berjalan di luar jalur respons HTTP. Status dan body respons tetap sama apakah pengiriman berhasil, gagal, atau masih menunggu.

Alur notifikasi perubahan menu dari web sampai Telegram:

1. Request web lolos validasi dan autentikasi lalu masuk ke controller.
2. Controller memanggil `services/menuService.js` (`tambah`, `ubah`, `hapus`, atau `setTersedia`).
3. `menuService` memanggil `models/produkModel.js` untuk menyimpan perubahan ke PostgreSQL.
4. Setelah model berhasil menyimpan, `menuService` menyusun teks HTML dengan `utils/telegramFormat.js` lalu memanggil `services/telegramService.js` (`kirimKeAdmin`) secara fire-and-forget.
5. `telegramService` memasukkan pesan ke antrean dan mengirim `sendMessage` ke Telegram Bot API untuk Chat ID admin.
6. Respons HTTP dikembalikan tanpa menunggu Telegram. Bila pengiriman gagal, data tetap tersimpan dan log hanya mencatat peringatan aman tanpa token.

Aturan pengiriman:

- Semua notifikasi bersifat fire-and-forget. `menuService`, `chatService`, dan `batasLogin` tidak menunggu selesainya pengiriman sebelum mengembalikan hasil ke controller.
- Seluruh galat pengiriman ditangkap. Log hanya berupa satu baris peringatan yang sudah disamarkan. Token dengan pola angka:karakter panjang diganti `[TOKEN]`.
- Batas waktu satu pengiriman 5 detik. Antrean berurutan dengan jeda minimal 350 ms antar pengiriman. Kapasitas 50 item. Bila penuh, pesan terbaru dibuang dan peringatan dicatat.
- Baris kosong memisahkan bagian judul, isi, dan keterangan. Judul memakai satu emoji dan tebal; nama menu ditebalkan; sumber dan waktu ditulis miring.
- Teks memakai parse mode HTML. Semua nilai dinamis di-escape untuk `&`, `<`, dan `>`.
- Pengiriman memakai `disable_web_page_preview: true` dan `link_preview_options: { is_disabled: true }`.
- Pesan panjang dipecah maksimal 4096 karakter per bagian tanpa memotong tag HTML atau entitas di tengah. Setiap potongan menutup dan membuka ulang tag yang sedang terbuka sehingga HTML tetap seimbang. Teks polos tanpa HTML mempertahankan perilaku lama.
- Harga dan rentang harga memakai `formatHarga` yang memanggil `formatRentangHarga`/`formatRupiah`. Waktu memakai `formatWaktu` dari `utils/formatter.js`.
- `formatMenuBaru` memakai judul `✅ <b>Menu Baru</b>`, `formatMenuDiubah` memakai `✏️ <b>Menu Diubah</b>`, dan `formatMenuDihapus` memakai `🗑️ <b>Menu Dihapus</b>`.
- `database/seed.js`, `scripts/impor-media.js`, `scripts/isi-foto.js`, dan `scripts/saring-hero.js` menulis langsung ke model atau SQL, jadi tidak memicu notifikasi. `scripts/uji-admin.js`, `scripts/uji-chat.js`, dan `scripts/uji-caption.js` menetapkan `TELEGRAM_BOT_ENABLED=false` sebelum memuat aplikasi. Pengujian Vitest dilindungi penjaga `NODE_ENV=test`.

Contoh isi notifikasi menu baru:

```text
✅ <b>Menu Baru</b>

<b>Menu Uji Telegram</b>
Kategori: Non Coffee
Harga: Rp 25.000 – Rp 28.000
Status: Tersedia

<i>Sumber: Halaman admin</i>
<i>Waktu: 17 Desember 2026 pukul 14.05</i>
```

Contoh isi notifikasi menu diubah:

```text
✏️ <b>Menu Diubah</b>

<b>Menu Uji Telegram</b>
Harga: <s>Rp 25.000 – Rp 28.000</s> → <b>Rp 26.000 – Rp 28.000</b>
Status: <s>Tersedia</s> → <b>Habis</b>

<i>Sumber: Telegram</i>
<i>Waktu: 17 Desember 2026 pukul 14.10</i>
```

Contoh isi notifikasi menu dihapus:

```text
🗑️ <b>Menu Dihapus</b>

<b>Menu Uji Telegram</b>
Kategori: Non Coffee
Harga terakhir: Rp 26.000 – Rp 28.000

<i>Sumber: Halaman admin</i>
<i>Waktu: 17 Desember 2026 pukul 14.15</i>
```

Aturan khusus `Menu Diubah`:

- Nama selalu ditampilkan tebal. Bila nama berubah, teks menampilkan nama lama dan nama baru dengan format `<s>lama</s> → <b>baru</b>`.
- Hanya field yang benar-benar berubah yang ditampilkan: kategori, harga, deskripsi, foto, dan status. Setiap perubahan memakai format `<s>nilai lama</s> → <b>nilai baru</b>`.
- Deskripsi dipotong menjadi 100 karakter total termasuk `...` pada sisi lama dan baru.
- Perubahan status dari `/habis` atau `/ada` memakai `Sumber: Telegram`. Perubahan dari halaman admin memakai `Sumber: Halaman admin`.
- Sumber dan waktu ditampilkan dalam baris miring `<i>...</i>`.

Aturan notifikasi pertanyaan chatbot belum terjawab:

- Notifikasi dikirim dari `services/chatService.js` hanya pada cabang `hasilJson.dalamKonteks !== true`, yaitu saat model menyatakan jawaban berada di luar data menu. Cabang ini berada setelah model dipanggil dan sebelum validasi keluaran.
- Notifikasi tidak dikirim untuk injeksi atau permintaan di luar topik yang dihentikan lebih awal oleh guardrail, galat teknis (misalnya batas waktu `504` atau layanan gagal), kuota Gemini habis (`429`), batas laju request (`429`), maupun keluaran yang gagal validasi.
- Isi pertanyaan dipotong maksimal 300 karakter total termasuk `...`. Waktu ditampilkan miring. Pratinjau tautan dimatikan dan template hanya memuat pertanyaan serta waktu.
- Maksimal 5 notifikasi per jam dalam jendela bergulir. Pertanyaan yang melebihi kuota dihitung dan jumlahnya disebut pada notifikasi berikutnya dengan kalimat `<i>Catatan: N pertanyaan belum terjawab sebelumnya tidak dikirim karena batas 5 per jam.</i>`. Kuota dan hitungan kelebihan disimpan di memori dan direset lewat `setelUlang`.
- Pengiriman tidak menunda respons `/api/chat`. Kegagalan Telegram tidak mengubah jawaban chatbot dan dicatat tanpa token.

Contoh isi notifikasi pertanyaan belum terjawab:

```text
❓ <b>Pertanyaan Belum Terjawab</b>

Pertanyaan: Apakah ada wifi?
<i>Waktu: 17 Desember 2026 pukul 14.20</i>
```

Contoh dengan pertanyaan yang terlewat sebelumnya:

```text
❓ <b>Pertanyaan Belum Terjawab</b>

Pertanyaan: Apakah ada parkir?
<i>Waktu: 17 Desember 2026 pukul 14.35</i>

<i>Catatan: 2 pertanyaan belum terjawab sebelumnya tidak dikirim karena batas 5 per jam.</i>
```

Aturan notifikasi login admin gagal berulang:

- Pembatas login lama tidak berubah: 5 kegagalan per 15 menit per IP dan username tetap menghasilkan `429`. Pelacak notifikasi terpisah menghitung kegagalan secara global dalam jendela 10 menit.
- Saat mencapai 5 kegagalan dalam 10 menit, bot mengirim satu notifikasi `🚨 <b>Login Admin Gagal Berulang</b>` yang memuat jumlah percobaan dan waktu miring.
- Notifikasi hanya dikirim sekali per periode 10 menit. Kegagalan ke-6 dan seterusnya tidak mengirim notifikasi baru sampai periode berlalu.
- Isi notifikasi tidak memuat username, password, cookie sesi, token, atau data sensitif lain. Pengiriman fire-and-forget tidak mengubah respons `401`/`429` dan kegagalan Telegram tidak menggagalkan login.

Contoh isi notifikasi login gagal berulang:

```text
🚨 <b>Login Admin Gagal Berulang</b>

Terdeteksi <b>5</b> percobaan login gagal dalam 10 menit.

<i>Waktu: 17 Desember 2026 pukul 14.40</i>
```

## 6. Daftar Perintah Bot

Bot memiliki 14 perintah yang tersedia. Empat perintah analitik tidak dibuat karena skema database tidak memiliki tabel atau model log pertanyaan. Saya tidak mengubah skema dan tidak membuat `services/pertanyaanService.js`.

| No | Perintah | Akses | Fungsi dan perilaku |
| --- | --- | --- | --- |
| 1 | `/start` | Publik | Admin mendapat sapaan `Halo, pengelola Bura Bura Coffee.` dan panel `🤖 <b>Panel Pengelola</b>` berisi 4 kelompok perintah (`Menu`, `Stok`, `Sistem`, `Info`) dengan maksimal satu baris `Contoh:` per kelompok. Non-admin hanya mendapat kalimat `Bot ini khusus pengelola Bura Bura Coffee` tanpa data atau daftar perintah. |
| 2 | `/help` | Admin | Menampilkan panel `🤖 <b>Panel Pengelola</b>` yang sama seperti `/start`, lalu bagian `📖 <b>Daftar perintah</b>` berisi daftar lengkap 14 perintah beserta deskripsinya. Tidak ada perintah yang belum tersedia. |
| 3 | `/id` | Publik | Menampilkan Chat ID pengirim saja dalam format `<code>`. Berguna saat mode setup. |
| 4 | `/menu` dan `/menu <kategori>` | Admin | Tanpa argumen menampilkan `☕ <b>Menu Bura Bura Coffee</b>`, baris `34 menu · 6 kategori`, lalu setiap kategori dalam format `☕ <b>Kategori</b> · N menu` dengan rentang harga `Rp 25.000 – Rp 45.000` (atau `-`), diakhiri footer miring `Ketuk kategori di bawah untuk melihat isinya.`. Tombol inline memuat tombol kategori `menu:<indeks>` dan baris aksi `Stok` (`menu:stok`), `Status` (`menu:status`), `Kembali` (`menu:kembali`). Setiap klik diperiksa admin dan selalu dijawab `answerCallbackQuery`. Dengan argumen mencari kategori sebagian tanpa membedakan huruf besar kecil, lalu menampilkan menu kategori yang cocok. |
| 5 | `/harga <nama>` | Admin | Satu hasil berupa detail menu berjudul tebal dengan emoji. Dua sampai lima hasil berupa daftar ringkas. Lebih dari lima hasil meminta nama lebih spesifik. Nol hasil memberi pesan tidak ditemukan. |
| 6 | `/cari <kata>` | Admin | Mencari nama atau deskripsi. Hasil maksimal 10 menu dengan nama dan deskripsi yang dipotong 200 karakter. Sisa hasil disebutkan. |
| 7 | `/kategori` | Admin | Menampilkan daftar kategori beserta jumlah menu dengan judul `📋 <b>Daftar kategori menu</b>`. |
| 8 | `/termurah [n]` | Admin | Menampilkan n menu termurah dengan judul `📉 <b>N menu termurah</b>`. n harus bilangan bulat 1 sampai 15. Bawaan 5. |
| 9 | `/termahal [n]` | Admin | Menampilkan n menu termahal dengan judul `📉 <b>N menu termahal</b>`. n harus bilangan bulat 1 sampai 15. Bawaan 5. |
| 10 | `/stok` | Admin | Menampilkan judul `📦 <b>Ringkasan stok menu</b>`, jumlah total, tersedia, dan habis. Bila ada menu habis, tampil daftar maksimal 30 menu dan sisa jumlahnya. |
| 11 | `/media` | Admin | Menampilkan judul `🖼️ <b>Ringkasan media</b>` berisi jumlah foto, video, dan total. Menampilkan tiga media terbaru dengan nama berkas aman yang sudah di-escape. Path server tidak pernah ditampilkan. |
| 12 | `/status` | Admin | Menampilkan judul `📊 <b>Status Asisten Bura</b>`, uptime, status dan ping database, jumlah menu, jumlah media, status Gemini (Ya/Tidak), status polling Telegram, dan versi Node.js. Tidak memuat token, password, kunci API, atau nama host. |
| 13 | `/habis <nama>` | Admin | Mencari menu lalu menandai habis setelah konfirmasi berjudul `📝 <b>Konfirmasi perubahan status menu:</b>`. |
| 14 | `/ada <nama>` | Admin | Mencari menu lalu menandai tersedia setelah konfirmasi berjudul `📝 <b>Konfirmasi perubahan status menu:</b>`. |

Gaya tampilan bersama: setiap judul memakai satu emoji dan teks tebal, nilai dinamis dari database atau pengguna di-escape, antarbagian dipisah baris kosong, status memakai label `Tersedia`/`Habis`, dan harga selalu memakai `formatHarga`/`formatRentangHarga`. Ketika hasil pencarian ganda dibutuhkan, judul tawaran memakai `❓ <b>Ditemukan N menu untuk "..."</b>`.

Pendaftaran perintah lewat `setMyCommands`:

- Daftar perintah diambil dari `bot/daftarPerintah.js` (`daftarBotCommand()`) yang berisi 14 perintah tanpa garis miring beserta deskripsi maksimal 256 karakter.
- `bot/bot.js` memanggil `setMyCommands` dengan scope `{ type: 'chat', chat_id: TELEGRAM_CHAT_ID }`, sehingga hanya chat admin yang mendapat daftar perintah. Mode setup dan nonaktif tidak memanggil `setMyCommands`.
- Pemanggilan berjalan fire-and-forget setelah bot aktif. Penolakan promise maupun galat sinkron hanya dicatat lewat pesan aman tanpa token dan tidak menggagalkan polling.

Aturan akses, argumen, dan router:

- Admin ditentukan hanya dari kesamaan `String(msg.chat.id) === String(TELEGRAM_CHAT_ID)`.
- `/start` dan `/id` boleh dipakai publik. Perintah lain dari non-admin dibalas `Maaf, perintah ini khusus pengelola.` maksimal sekali per 30 detik per pengirim dan tidak menyentuh data.
- Pesan non-perintah dari non-admin diabaikan. Callback query selalu diperiksa admin. Log hanya mencatat ID pengirim, bukan isi pesan.
- Argumen di-trim, karakter kontrol dibuang, spasi beruntun dirapikan, dan panjang maksimal 50 karakter. Argumen kosong atau terlalu panjang dibalas pesan penggunaan ditambah baris contoh konkret `Ketik ...`, misalnya `Ketik /harga dirty latte`, `Ketik /cari latte`, `Ketik /menu kopi`, `Ketik /habis matcha`, `Ketik /ada matcha`, `Ketik /termurah 5`, dan `Ketik /termahal 5`.
- Seluruh 14 perintah di `/help` memiliki handler. Perintah yang tidak dikenal dibalas `Perintah tidak dikenal. Ketik /help untuk melihat daftar perintah.`. Nama properti bawaan objek seperti `/constructor`, `/toString`, atau `/hasOwnProperty` diperlakukan sebagai perintah tidak dikenal karena lookup memakai `Object.prototype.hasOwnProperty.call`.
- Perintah dengan sebutan bot, misalnya `/menu@username_bot`, diproses bila username cocok dengan bot sendiri dan diabaikan bila menyebut bot lain.
- Input seperti `' OR '1'='1` diperlakukan sebagai teks biasa. Query berparameter membuat input itu tidak menemukan data dan tidak mengubah tabel.

Alur tombol aksi `/menu`:

- `Stok`: menjawab callback `Menampilkan ringkasan stok.` lalu menampilkan ringkasan `/stok`.
- `Status`: menjawab callback `Menampilkan status bot.` lalu menampilkan `/status`.
- `Kembali`: menjawab callback `Kembali ke ringkasan menu.` lalu mengirim ulang ringkasan `/menu`.
- Callback dari bukan admin ditolak dengan `Maaf, perintah ini khusus pengelola.` tanpa menampilkan data.

![Balasan /start untuk admin](screenshots/week14/07-bot-start-admin.png)

**Screenshot 7.** Balasan `/start` untuk admin dengan sapaan pengelola dan panel `🤖 Panel Pengelola` berisi kelompok Menu, Stok, Sistem, dan Info dengan satu baris `Contoh:` per kelompok.

**Screenshot 8 (`08-bot-start-nonadmin.png`, belum diambil).** Tidak ada akun/chat non-admin yang dapat dibuka dengan aman karena daftar chat berisi data pribadi orang lain dan tidak boleh difoto. Perilaku `/start` non-admin diverifikasi lewat tes otomatis (`Bot ini khusus pengelola Bura Bura Coffee`). Langkah manual: masuk ke akun non-admin yang tepercaya, kirim `/start` ke bot, lalu ambil tangkapan hanya balasan bot tanpa data pribadi lain.

![Penolakan perintah non-admin](screenshots/week14/09-bot-perintah-nonadmin-ditolak.png)

**Screenshot 9.** Perintah non-admin ditolak tanpa data. Tangkapan diambil dari chat admin saat server dijalankan dengan override `TELEGRAM_CHAT_ID=1`, sehingga bot memperlakukan chat admin sebagai non-admin. `/menu` pertama dibalas `Maaf, perintah ini khusus pengelola.` (22.46), lalu `/menu` kedua dalam 30 detik tidak dibalas.

![Panel /help admin](screenshots/week14/10-bot-help-admin.png)

**Screenshot 10.** Panel kelompok perintah dan daftar lengkap 14 perintah pada `/help`.

![Ringkasan /menu admin](screenshots/week14/11-bot-menu-ringkasan.png)

**Screenshot 11.** Ringkasan `/menu` berisi `☕ Menu Bura Bura Coffee`, `33 menu · 6 kategori`, rentang harga tiap kategori, footer miring, tombol kategori, serta tombol aksi `Stok`, `Status`, dan `Kembali`.

![Daftar menu dari tombol kategori](screenshots/week14/12-bot-menu-kategori.png)

**Screenshot 12.** Daftar menu dari tombol inline kategori `Coffee Milk Based (5)`: lima menu beserta harga dan status tampil. Data database berbahasa Inggris, sehingga `/menu kopi` membalas `Menu untuk kategori "kopi" tidak ditemukan.` (bukti di bawah) dan padanan positifnya `/menu coffee` menampilkan 27 menu.

![Tangkapan /menu kopi](screenshots/week14/tambahan-12c-bot-menu-kopi.png)

**Tambahan 12c.** Tangkapan nyata `/menu kopi` pada pukul 22.29 yang membalas tidak ditemukan.

![Tangkapan /menu coffee](screenshots/week14/tambahan-12b-bot-menu-coffee.png)

**Tambahan 12b.** Tangkapan nyata `/menu coffee` pada pukul 22.30 yang menampilkan 27 menu beserta kategori, harga, dan status.

![Hasil /harga dan /cari](screenshots/week14/13-bot-harga-dan-cari.png)

**Screenshot 13.** Hasil `/harga matcha` (detail Menu Matcha, Non Coffee, Rp 28.000, Tersedia), `/harga kopi` (tidak ditemukan karena data berbahasa Inggris), dan `/cari susu` (tidak ditemukan). Pada berkas tambahan tersedia `/harga butter` dengan 2 hasil ringkas (tambahan 13b), `/cari milk` dengan 13 hasil dan 10 ditampilkan (tambahan 13c), serta uji payload injeksi (tambahan 10c).

![Tangkapan /harga butter](screenshots/week14/tambahan-13b-harga-butter-2-hasil.png)

**Tambahan 13b.** Tangkapan nyata `/harga butter` dengan dua hasil ringkas.

![Tangkapan /cari milk](screenshots/week14/tambahan-13c-cari-milk-10-hasil.png)

**Tambahan 13c.** Tangkapan nyata `/cari milk`: 13 hasil ditemukan dan maksimal 10 ditampilkan.

![Hasil /kategori, /termurah, /termahal](screenshots/week14/14-bot-kategori-termurah-termahal.png)

**Screenshot 14.** Hasil `/kategori` (6 kategori berisi total 33 menu), `/termurah 3` (Extra Sugar Rp 3.000, Extra Shot Rp 5.000, Oatside Rp 6.000), dan `/termahal 3` (Boring Dirty Rp 45.000, Montblanc Rp 37.000, Dirty Rp 35.000).

![Validasi termurah 0](screenshots/week14/tambahan-11b-termurah-0.png)

**Tambahan 11b.** Validasi `/termurah 0`: `Jumlah harus bilangan bulat 1 sampai 15.` beserta contoh `Ketik /termurah 5`.

![Validasi termurah 16](screenshots/week14/tambahan-11c-termurah-16.png)

**Tambahan 11c.** Validasi `/termurah 16`: pesan penggunaan yang sama.

![Validasi termurah abc](screenshots/week14/tambahan-11d-termurah-abc.png)

**Tambahan 11d.** Validasi `/termurah abc`: pesan penggunaan yang sama.

![Hasil /stok dan /media](screenshots/week14/15-bot-stok-dan-media.png)

**Screenshot 15.** Gabungan dua tangkapan nyata chat bot Telegram (diberi catatan pada bagian bawah gambar): `/stok` pukul 22.41 saat `Menu Uji Telegram` habis (Total 34, Tersedia 33, Habis 1, daftar menu habis) dan `/media` pukul 22.33 (Foto 75, Video 5, Total 80, tiga media terbaru berupa nama berkas aman tanpa path server). Tangkapan penuh `/media` tersimpan sebagai gambar tambahan di bawah.

![Tangkapan penuh /media](screenshots/week14/tambahan-15-bot-media.png)

**Tambahan 15.** Tangkapan layar penuh `/media` asli.

![Hasil /status](screenshots/week14/16-bot-status.png)

**Screenshot 16.** Hasil `/status` tanpa rahasia: `📊 Status Asisten Bura`, Uptime 7 menit 6 detik, Database Terhubung (1 ms), Jumlah menu 33, Jumlah media 80, Gemini Ya, Polling Telegram Berjalan, dan Node.js v26.13.0.

Alur `/habis` dan `/ada`:

- Satu hasil pencarian menampilkan konfirmasi berjudul `📝 <b>Konfirmasi perubahan status menu:</b>` berisi nama, kategori, harga, status sekarang, status baru, dan tombol `Ya` serta `Batal`.
- Lebih dari satu hasil menampilkan tombol pilihan maksimal lima menu. Admin memilih satu menu lalu mendapat konfirmasi.
- Bila menu sudah berstatus yang diminta, bot memberi tahu tanpa mengubah data.
- Tombol `Ya` memanggil `menuService.setTersedia(id, nilai, { sumber: 'Telegram' })`. Setelah berhasil, bot membalas dan mengirim notifikasi `✏️ <b>Menu Diubah</b>` dengan `Status: <s>...</s> → <b>...</b>` serta `Sumber: Telegram`.
- Konfirmasi disimpan di memori selama 2 menit. Setelah kedaluwarsa atau setelah server mulai ulang, tombol lama dibalas dengan frasa `konfirmasi kedaluwarsa`.
- Harga tidak dapat diubah dan menu tidak dapat dihapus lewat Telegram. Bot juga tidak menyimpan riwayat percakapan dan tidak memiliki `/caption` atau `/tanyabot`.

![Konfirmasi ketersediaan Telegram](screenshots/week14/17-bot-ketersediaan-telegram.png)

**Screenshot 17.** Konfirmasi ketersediaan dan notifikasi `✏️ Menu Diubah` dengan `Status: Tersedia → Habis`, `Sumber: Telegram`, dan waktu 19 Desember 2026 pukul 22.40.

![Notifikasi halaman admin](screenshots/week14/18-notifikasi-halaman-admin.png)

**Screenshot 18.** Gabungan tiga potongan tangkapan nyata chat bot Telegram (diberi catatan pada bagian bawah gambar) untuk notifikasi dari halaman admin: `✅ Menu Baru` (22.38), `✏️ Menu Diubah` hanya pada field harga yang berubah dalam format coret dan tebal (22.39), serta `🗑️ Menu Dihapus` (22.43). Berkas potongan individualnya ada di tambahan 18a, 18b, dan 18c.

![Notifikasi Menu Baru](screenshots/week14/tambahan-18a-notif-menu-baru.png)

**Tambahan 18a.** Potongan tangkapan nyata notifikasi `✅ Menu Baru`.

![Notifikasi Menu Diubah](screenshots/week14/tambahan-18b-notif-menu-diubah.png)

**Tambahan 18b.** Potongan tangkapan nyata notifikasi `✏️ Menu Diubah` dari halaman admin.

![Notifikasi Menu Dihapus](screenshots/week14/tambahan-18c-notif-menu-dihapus.png)

**Tambahan 18c.** Potongan tangkapan nyata notifikasi `🗑️ Menu Dihapus`.

![Konfirmasi kedaluwarsa](screenshots/week14/19-konfirmasi-kedaluwarsa.png)

**Screenshot 19.** Tombol `Ya` lama pada konfirmasi `/habis Matcha` diklik setelah 221 detik (>2 menit) dan dibalas `Maaf, konfirmasi kedaluwarsa. Silakan ulangi perintah.` pukul 23.02. Status Matcha tidak berubah (`Tersedia`, harga Rp 28.000). Menu uji sudah dihapus sehingga pengujian memakai Matcha yang tidak diubah statusnya. Tangkapan konfirmasi sebelum diklik ada di tambahan 19a.

![Konfirmasi sebelum tombol diklik](screenshots/week14/tambahan-19a-konfirmasi-sebelum-klik.png)

**Tambahan 19a.** Konfirmasi `/habis Matcha` sebelum tombol `Ya` diklik.

![Tombol aksi kembali](screenshots/week14/20-bot-tombol-aksi-menu.png)

**Screenshot 20.** Tombol aksi `/menu` bagian `Kembali`: callback dijawab dengan toast `Kembali ke ringkasan menu.` lalu ringkasan menu dikirim ulang. Balasan `Stok` dan `Status` ada di gambar tambahan di bawah.

![Tombol aksi Stok](screenshots/week14/tambahan-20-bot-tombol-stok.png)

**Tambahan 20a.** Tombol `Stok`: callback dijawab `Menampilkan ringkasan stok.` lalu ringkasan stok tampil (Total 33, Tersedia 33, Habis 0 saat itu).

![Tombol aksi Status](screenshots/week14/tambahan-20-bot-tombol-status.png)

**Tambahan 20b.** Tombol `Status`: callback dijawab `Menampilkan status bot.` lalu ringkasan status tampil.

![Notifikasi pertanyaan chatbot](screenshots/week14/21-notifikasi-pertanyaan-chatbot.png)

**Screenshot 21.** Notifikasi `❓ Pertanyaan Belum Terjawab` dari chatbot: `Pertanyaan: Apakah ada wifi?`, waktu miring 19 Desember 2026 pukul 22.44, tanpa pratinjau tautan.

![Notifikasi login gagal berulang](screenshots/week14/22-notifikasi-login-gagal.png)

**Screenshot 22.** Notifikasi `🚨 Login Admin Gagal Berulang` tanpa data sensitif: `Terdeteksi 5 percobaan login gagal dalam 10 menit.` dan waktu miring pukul 22.55. Tidak memuat username, password, cookie sesi, token, atau isi form login.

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
- Mode setup menyalakan polling untuk `/start` dan `/id` serta mematikan notifikasi. Mode lengkap menyalakan polling, notifikasi admin, dan pendaftaran perintah lewat `setMyCommands` untuk chat admin.
- `setMyCommands` dipanggil fire-and-forget setelah log mode lengkap tercetak. Penolakan promise maupun galat sinkron dicatat lewat `pesanGalatAman` tanpa token dan tidak menghentikan polling. Bila fake bot tidak memiliki `api`, pemanggilan dilewati dengan aman.
- Saat `SIGINT`, `SIGTERM`, atau `SIGUSR2`, server menghentikan bot lebih dulu, menutup koneksi HTTP, menutup pool database, mencetak `Server dihentikan`, melepas penangan sinyal, lalu mengirim ulang sinyal yang sama ke proses sendiri.
- Kode 409 dari Telegram berarti ada proses lain yang memakai token yang sama. Polling dihentikan dan log mencatat sekali `Telegram: ada proses lain memakai token ini. Polling dihentikan.`
- Kode 401 berarti token tidak valid. Polling dihentikan dan log mencatat `Telegram: token tidak valid. Polling dihentikan.` tanpa menampilkan token.
- Gangguan jaringan atau galat sementara diulang oleh pustaka long polling. Log gangguan dibatasi maksimal satu baris per menit. Galat sementara saat inisialisasi diulang dengan jeda, dan objek galat mentah tidak pernah dicetak.
- Seluruh pesan galat melewati `pesanGalatAman`. Pola token disamarkan menjadi `[TOKEN]`, panjang pesan dibatasi, dan baris baru dirapikan.

## 8. Pengujian Otomatis

Saya menjalankan seluruh suite dengan `npm test` atau `npx vitest run`. Hasil akhir: 52 berkas lulus dan 581 tes lulus. `npm audit` juga melaporkan `found 0 vulnerabilities`.

| Tahap | Berkas uji | Tes | Perubahan |
| --- | --- | --- | --- |
| Baseline Fase 0 | 39 | 354 | Sebelum perubahan Week 14 |
| Setelah Fase 1 | 44 | 423 | +5 berkas, +69 tes |
| Setelah Fase 2 sampai 4 | 52 | 536 | +8 berkas, +113 tes dari Fase 1 |
| Setelah hardening dan notifikasi lanjutan | 52 | 581 | +45 tes tanpa berkas uji baru |

Total kenaikan dari baseline adalah 13 berkas uji dan 227 tes. Seluruh tes lama tetap lulus. Kontrak HTTP lama, validasi, sanitasi, middleware, login, chatbot, guardrail, caption, media, pembatas laju, dan header tidak berubah.

Berkas uji baru:

| Berkas | Cakupan utama |
| --- | --- |
| `tests/telegram/config.test.js` | Mode nonaktif, setup, lengkap, `TELEGRAM_BOT_ENABLED=false`, pembersihan kutip, dan muat ulang konfigurasi. |
| `tests/telegram/format.test.js` | Escape HTML, penyamaran token, pesan galat aman, pemotongan pesan, pemecahan pesan 4096 karakter HTML-aware (tag dibungkus ulang, tag bertingkat, entitas utuh, batas baris, teks polos lama), serta `formatJudul`, `formatHarga`, `formatBaris`, dan `formatPerubahan`. |
| `tests/telegram/telegramService.test.js` | Antrean berurutan, jeda 350 ms, batas 50, batas waktu 5 detik, HTML tanpa pratinjau, peringatan tersamar, serta notifikasi pertanyaan belum terjawab (maksimal 5 per jam, kelebihan disebut pada notifikasi berikutnya, mode non-lengkap, kegagalan aman, reset). |
| `tests/telegram/handlers.test.js` | Parsing perintah termasuk `@username_bot`, argumen 50 karakter, akses admin, `/start` non-admin, `/id`, panel kelompok `/help` dan `/start` dengan maksimal satu contoh per kelompok, daftar 14 perintah, pembatas 30 detik, mode setup, dan penjaga callback. |
| `tests/telegram/bot.test.js` | Log nonaktif, mode setup dan lengkap, singleton per token, 409, 401, retry jaringan, batas log per menit, integrasi pustaka dengan fetch palsu, serta `setMyCommands` hanya chat admin mode lengkap, tidak dipanggil di setup, dan galatnya dicatat aman tanpa token. |
| `tests/unit/models/produkModelQuery.test.js` | Parameter `$1`, `ESCAPE '\'`, pemetaan hasil, batas default, ringkasan, dan `setTersedia`. |
| `tests/unit/services/menuService.test.js` | Delegasi baca, notifikasi hanya setelah simpan berhasil, field berubah saja, `Sumber: Telegram`, status sama tanpa notifikasi, dan notifikasi tidak memblokir. |
| `tests/telegram/notifikasi.test.js` | Escape HTML, format baru `✅ Menu Baru`, `✏️ Menu Diubah` dengan `<s>...</s> → <b>...</b>`, `🗑️ Menu Dihapus`, batas deskripsi 100 karakter, format `❓ Pertanyaan Belum Terjawab`, dan format `🚨 Login Admin Gagal Berulang`. |
| `tests/telegram/commands.test.js` | `/menu` beserta callback indeks dan tombol aksi `Stok`/`Status`/`Kembali`, callback non-admin ditolak, `/menu@username_bot`, `/harga`, `/cari`, `/kategori`, `/termurah`, `/termahal`, `/stok`, `/media`, argumen beserta contoh `Ketik ...`, input injeksi, cakupan seluruh 14 nama perintah tanpa `Perintah tidak dikenal`, penolakan `/constructor`/`/toString`/`/hasOwnProperty`, dan non-admin tanpa data. |
| `tests/telegram/ketersediaan.test.js` | `/habis` dan `/ada`, konfirmasi Ya/Batal berjudul `📝`, saran `Ketik /habis matcha` dan `Ketik /ada matcha`, pilihan maksimal lima, token sekali pakai, kedaluwarsa 2 menit, frasa `konfirmasi kedaluwarsa`, status sama, dan callback non-admin. |
| `tests/telegram/status.test.js` | Judul `📊 Status Asisten Bura`, isi `/status`, database terhubung/terputus, Gemini, polling, fallback `-`, dan tidak ada token, sandi, kunci, atau nama host. |
| `tests/integration/telegramMenuQuery.test.js` | Query nyata di database `_test`: `%`, `_`, `\`, payload injeksi, kategori, ringkasan, batas, urutan, ketersediaan, dan media terbaru. |
| `tests/integration/telegramNotifikasi.test.js` | Notifikasi menu format baru setelah POST/PUT/DELETE, tidak ada notifikasi pada 400/404/500, respons HTTP sama saat kirim gagal atau berhasil, respons tidak menunggu antrean, `/ada` sampai tombol `Ya` mengubah database dengan `Sumber: Telegram`, notifikasi chatbot lewat `/api/chat` (HTML, fire-and-forget, kegagalan aman, tidak dikirim untuk injeksi/luar topik/validasi gagal/504/429 kuota/429 batas laju), dan notifikasi login gagal berulang lewat `/api/admin/login` (5 kegagalan menghasilkan satu notifikasi tanpa data sensitif, percobaan ke-6 tetap 429 tanpa notifikasi baru, respons tidak menunggu, kegagalan Telegram aman). |

Cakupan tes yang diperluas pada berkas lama:

- `tests/unit/services/chatService.test.js`: notifikasi fire-and-forget saat `dalamKonteks !== true`, aman bila notifikasi gagal atau melempar, dan tidak dikirim untuk injeksi, luar topik, galat teknis, serta validasi gagal.
- `tests/unit/middlewares/batasLogin.test.js`: notifikasi login gagal berulang pada kegagalan ke-5, tanpa username/password/cookie/token, sekali per periode 10 menit, aman saat promise ditolak atau galat sinkron, dan reset pelacak lewat `setelUlangBatasLogin`.
- `tests/telegram/status.test.js`: memastikan judul `/status` memakai format HTML baru.
- `tests/unit/services/menuService.test.js`: menyesuaikan pemeriksaan notifikasi menu ke format HTML baru.

Prinsip pengujian:

- Semua tes otomatis memakai tiruan atau fetch palsu. Tidak ada panggilan ke Telegram sungguhan. `tests/setup/test-setup.js` memblokir `fetch` global.
- Tes integrasi memakai database `_test` yang sudah menjadi konvensi proyek. Tidak ada akses ke database produksi.
- Penjaga `NODE_ENV=test` di `telegramService` dan `bot/bot.js` memastikan tes tidak mengirim notifikasi atau menyalakan polling, kecuali API tiruan disuntikkan secara eksplisit.
- Pengujian memeriksa token sebagai placeholder dan memastikan token tersebut tidak muncul di log, balasan, atau pesan peringatan.

## 9. Pengujian Manual

Tabel berikut sudah diisi berdasarkan pengujian nyata pada 19 Desember 2026 (WIB) di Telegram, halaman web, dan lingkungan server lokal. Semua nilai rahasia ditulis sebagai placeholder atau tidak ditampilkan. Daftar screenshot yang dipakai ada di [screenshots/week14/DAFTAR-SCREENSHOT.md](screenshots/week14/DAFTAR-SCREENSHOT.md).

| No | Skenario | Langkah | Hasil yang diharapkan | Hasil |
| --- | --- | --- | --- | --- |
| 1 | Membuat bot dan mendaftarkan perintah otomatis | Buat bot lewat BotFather. Isi token dan Chat ID sampai mode lengkap, mulai ulang server, lalu buka daftar perintah di chat admin untuk memeriksa hasil `setMyCommands`. Ambil screenshot 01 dan 02. | Bot dibuat dan 14 perintah terdaftar otomatis hanya untuk chat admin lewat `setMyCommands`. Token tidak terlihat di screenshot. | Bot sudah dibuat sebelum sesi ini; saya tidak membuat ulang lewat BotFather karena riwayatnya berisiko menampilkan token, sehingga screenshot 01 belum diambil. Di chat admin, popup `/` menampilkan 14 perintah hasil `setMyCommands` (gabungan dua tangkapan nyata pada screenshot 02): `/menu`, `/kategori`, `/cari`, `/harga`, `/termurah`, `/termahal`, `/stok`, `/habis`, `/ada`, `/status`, `/media`, `/id`, `/start`, `/help`. Tidak ada token yang tampil dan `/setcommands` tidak dikirim manual. |
| 2 | Konfigurasi `.env` dan mode nonaktif | Isi variabel Telegram dengan token dan Chat ID asli, lalu coba token kosong dan `TELEGRAM_BOT_ENABLED=false`. Ambil screenshot 03. | Token kosong atau `false` membuat bot nonaktif dengan satu baris log. Aplikasi tetap melayani halaman dan API. | Diuji nyata tanpa mengubah `.env` memakai override env sementara: `TELEGRAM_BOT_ENABLED=false npm start` mencatat satu baris `Telegram: bot nonaktif (TELEGRAM_BOT_ENABLED=false).`; `TELEGRAM_BOT_TOKEN= npm start` mencatat `Telegram: bot nonaktif (TELEGRAM_BOT_TOKEN kosong).` Pada kedua kasus `/api/status` tetap `aktif` dan database `terhubung`. Screenshot 03 tidak diambil karena `.env` dilarang dibuka/ditampilkan. |
| 3 | Mode setup dan `/id` | Kosongkan Chat ID, jalankan `npm run dev`, kirim `/id` ke bot. Ambil screenshot 04 dan 05. | Log memuat `kirim /id ke bot untuk mengetahui Chat ID`. `/id` membalas Chat ID. Perintah lain tidak melayani data dan `setMyCommands` tidak dipanggil. | Override `TELEGRAM_CHAT_ID= npm start` (tanpa mengubah `.env`) menghasilkan log `Telegram: bot aktif dalam mode setup. Silakan kirim /id ke bot untuk mengetahui Chat ID. Notifikasi dimatikan.` dan tidak memanggil `setMyCommands`. `/id` dibalas `Chat ID Anda: 6985229485` (screenshot 05). Penolakan perintah lain di mode setup tidak diuji manual ulang; perilakunya dicakup tes `tests/telegram/handlers.test.js`. |
| 4 | Mode lengkap dan long polling | Isi Chat ID, atur `TELEGRAM_BOT_ENABLED=true`, mulai ulang satu proses server. Ambil screenshot 06. | Log menyebut bot aktif long polling dan notifikasi admin aktif. `setMyCommands` terdaftar untuk chat admin. Hanya satu proses berjalan. | Server normal `npm start` berjalan sebagai satu proses `node app.js` dan mencatat `Server berjalan di http://localhost:3000`, `Sesi admin: siap`, `Gemini: siap`, `Database terhubung`, `Telegram: bot aktif (long polling). Notifikasi admin aktif.` `setMyCommands` terdaftar untuk chat admin, terbukti dari daftar 14 perintah pada screenshot 02. Sempat ada instance lama yang memicu log 409 sekali; instance itu dihentikan sehingga hanya satu proses tersisa. |
| 5 | `/start` admin | Kirim `/start` dari Chat ID admin. Ambil screenshot 07. | Bot membalas sapaan pengelola dan panel `🤖 Panel Pengelola` berisi 4 kelompok perintah dengan maksimal satu contoh per kelompok. | `/start` dari Chat ID admin membalas sapaan `Halo, pengelola Bura Bura Coffee.` dan `Bot siap membantu memantau menu dan notifikasi perubahan.` Panel `🤖 Panel Pengelola` tampil dengan kelompok Menu, Stok, Sistem, dan Info, masing-masing satu baris `Contoh:` (screenshot 07). |
| 6 | `/start` non-admin | Kirim `/start` dari akun atau chat non-admin. Ambil screenshot 08. | Bot hanya membalas `Bot ini khusus pengelola Bura Bura Coffee`. | Tidak diuji manual dari akun/chat non-admin terpisah dan screenshot 08 tidak diambil karena tidak membuka akun atau chat lain. Perilaku `/start` non-admin diverifikasi lewat tes otomatis (`Bot ini khusus pengelola Bura Bura Coffee`); pada pengujian override `TELEGRAM_CHAT_ID=1`, chat admin diperlakukan sebagai non-admin untuk `/menu` (screenshot 09). |
| 7 | Penolakan non-admin dan pembatas 30 detik | Kirim `/menu` dari non-admin, lalu kirim lagi dalam 30 detik. Ambil screenshot 09. | Balasan pertama `Maaf, perintah ini khusus pengelola.` Balasan kedua dalam 30 detik diabaikan. Tidak ada data menu. | Dengan override `TELEGRAM_CHAT_ID=1 npm start` di chat admin, `/menu` pertama dibalas `Maaf, perintah ini khusus pengelola.` pukul 22.46 dan `/menu` kedua dalam 30 detik diabaikan tanpa balasan (screenshot 09). Tangkapan diambil dari chat admin dalam konteks non-admin karena Chat ID server sengaja diset 1. Tidak ada data menu yang tampil. |
| 8 | `/help` admin | Kirim `/help` dari admin. Ambil screenshot 10. | Panel kelompok tampil, lalu daftar lengkap 14 perintah beserta deskripsi. Tidak ada perintah yang belum tersedia. | `/help` dari admin menampilkan `🤖 Panel Pengelola` (4 kelompok, satu contoh per kelompok) lalu `📖 Daftar perintah` berisi 14 perintah lengkap beserta deskripsi; tidak ada perintah yang belum tersedia (screenshot 10). |
| 9 | `/menu`, tombol kategori, dan `/menu <kategori>` | Kirim `/menu`, tekan satu tombol kategori, lalu kirim `/menu kopi`. Ambil screenshot 11 dan 12. | Ringkasan berjudul `☕ Menu Bura Bura Coffee` dengan jumlah menu/kategori, rentang harga, footer miring, tombol kategori, dan tombol aksi tampil. Tombol kategori menampilkan menu kategori. `/menu kopi` mencocokkan sebagian tanpa membedakan huruf besar kecil. | `/menu` menampilkan `☕ Menu Bura Bura Coffee`, `33 menu · 6 kategori`, rentang harga tiap kategori, footer `Ketuk kategori di bawah untuk melihat isinya.`, tombol 6 kategori, serta aksi `Stok`, `Status`, `Kembali` (screenshot 11). Tombol `Coffee Milk Based (5)` menampilkan toast `Menampilkan kategori Coffee Milk Based.` lalu daftar 5 menu beserta harga dan status (screenshot 12). `/menu kopi` tidak menemukan kategori karena data database berbahasa Inggris (tambahan 12c); padanan positif `/menu coffee` menampilkan 27 menu (tambahan 12b). |
| 10 | `/harga` dan `/cari` | Coba `/harga` dengan hasil 0, 1, 2 sampai 5, dan lebih dari 5. Coba `/cari` dan payload `' OR '1'='1`. Ambil screenshot 13. | Bentuk balasan sesuai jumlah hasil. Harga terformat. Pencarian maksimal 10 hasil. Payload diperlakukan teks biasa dan tidak ditemukan. | `/harga matcha` menampilkan detail Matcha, Non Coffee, Rp 28.000, Tersedia (screenshot 13). `/harga kopi` dibalas `Menu dengan nama "kopi" tidak ditemukan.` `/harga butter` menghasilkan 2 menu ringkas (tambahan 13b). `/harga a` menghasilkan 14 menu dan meminta nama lebih spesifik. `/cari susu` tidak ditemukan (screenshot 13); `/cari milk` menemukan 13 menu dan menampilkan 10 (tambahan 13c). Payload `' OR '1'='1` lewat `/cari` diperlakukan teks biasa dan dibalas tidak ditemukan (tambahan 10c). Harga selalu terformat Rupiah. |
| 11 | `/kategori`, `/termurah`, dan `/termahal` | Kirim `/kategori`, `/termurah 3`, `/termahal 3`, lalu coba nilai `0`, `16`, dan `abc`. Ambil screenshot 14. | Kategori dan jumlah tampil. Urutan harga benar. Nilai di luar 1 sampai 15 ditolak dengan pesan penggunaan. | `/kategori` menampilkan 6 kategori beserta jumlah menu (Additional 3, Coffee Milk Based 5, Coffee Non Milk Based 1, Espresso & Filter Coffee 14, Non Coffee 7, Tea & Others 3). `/termurah 3` menampilkan Extra Sugar Rp 3.000, Extra Shot Rp 5.000, Oatside Rp 6.000; `/termahal 3` menampilkan Boring Dirty Rp 45.000, Montblanc Rp 37.000, Dirty Rp 35.000 (screenshot 14). Nilai `0`, `16`, dan `abc` ditolak dengan pesan `Jumlah harus bilangan bulat 1 sampai 15.` beserta contoh `Ketik /termurah 5` (tambahan 11b, 11c, 11d). |
| 12 | `/stok` dan `/media` | Pastikan ada menu habis dan beberapa media, lalu kirim `/stok` dan `/media`. Ambil screenshot 15. | Ringkasan stok dan daftar habis maksimal 30 tampil. Ringkasan media dan tiga media terbaru hanya menampilkan nama berkas aman. | `/stok` saat `Menu Uji Telegram` habis menampilkan Total 34, Tersedia 33, Habis 1, dan daftar habis berisi menu uji tersebut (screenshot 15 bagian atas, 22.41). `/media` menampilkan Foto 75, Video 5, Total 80, dan 3 media terbaru berupa nama berkas aman tanpa path server (screenshot 15 bagian bawah, 22.33; tangkapan penuh di tambahan 15). Setelah menu uji dihapus, `/stok` kembali Total 33, Tersedia 33, Habis 0. |
| 13 | `/status` | Kirim `/status` dari admin. Ambil screenshot 16. | Judul `📊 Status Asisten Bura`, uptime, database, jumlah menu, jumlah media, Gemini, polling, dan versi Node tampil. Tidak ada token, sandi, kunci API, atau nama host. | `/status` menampilkan `📊 Status Asisten Bura`: Uptime 7 menit 6 detik, Database Terhubung (1 ms), Jumlah menu 33, Jumlah media 80, Gemini Ya, Polling Telegram Berjalan, dan Node.js v26.13.0 (screenshot 16). Tidak ada token, sandi, kunci API, nama host, atau path server. |
| 14 | `/habis` dan `/ada` | Buat menu uji, coba pencarian banyak hasil sampai tombol pilihan, lalu satu hasil sampai konfirmasi `Ya` dan `Batal`. Coba juga menu yang statusnya sudah sama. Ambil screenshot 17. | Tombol pilihan maksimal lima. Konfirmasi berjudul `📝`. `Ya` mengubah status dan mengirim `✏️ Menu Diubah` dengan `Status: <s>...</s> → <b>...</b>` serta `Sumber: Telegram`. Status sama memberi info tanpa perubahan. | Menu `Menu Uji Telegram` dibuat lewat web lalu `/habis Menu Uji Telegram` menampilkan konfirmasi `📝 Konfirmasi perubahan status menu:` dengan tombol `Ya` dan `Batal`; setelah `Ya`, status Tersedia berubah menjadi Habis dan notifikasi `✏️ Menu Diubah` tampil dengan `Status: Tersedia → Habis`, `Sumber: Telegram`, pukul 22.40 (screenshot 17). `/ada Menu Uji Telegram` lalu `Ya` mengubah Habis menjadi Tersedia dengan notifikasi serupa pukul 22.42. `/ada matcha` saat Matcha sudah Tersedia dibalas `Menu "Matcha" sudah berstatus Tersedia. Tidak ada perubahan.` `/habis dirty` menampilkan tombol pilihan `Boring Dirty` dan `Dirty` (maksimal lima) tanpa mengubah data (tambahan 10c dan 14b). |
| 15 | Notifikasi halaman admin | Tambah, ubah, dan hapus menu `Menu Uji Telegram` lewat halaman admin. Ambil screenshot 18, lalu pastikan menu uji sudah terhapus. | Bot menerima `✅ Menu Baru`, `✏️ Menu Diubah` hanya field berubah dengan format coret dan tebal, serta `🗑️ Menu Dihapus`. Sumber dan waktu tampil miring. Setelah itu menu uji sudah dihapus. | Lewat halaman admin: tambah `Menu Uji Telegram` (Non Coffee, Rp 25.000–Rp 28.000, deskripsi `Menu pengujian Week 14`) menghasilkan `✅ Menu Baru` pukul 22.38; ubah harga menjadi Rp 26.000–Rp 28.000 menghasilkan `✏️ Menu Diubah` hanya pada field harga dengan format coret dan tebal, `Sumber: Halaman admin`, pukul 22.39; hapus menu menghasilkan `🗑️ Menu Dihapus` dengan harga terakhir Rp 26.000–Rp 28.000 pukul 22.43 (screenshot 18 adalah gabungan tiga potongan tangkapan nyata; potongan individual di tambahan 18a–18c). Bukti form dan daftar web ada di tambahan web 01–06. Setelah itu daftar kembali 33 produk dan tidak ada menu bernama Uji. |
| 16 | Konfirmasi kedaluwarsa | Buat konfirmasi `/habis`, tunggu lebih dari 2 menit atau mulai ulang server, lalu tekan `Ya`. Ambil screenshot 19. | Bot membalas frasa `konfirmasi kedaluwarsa`. Status menu tidak berubah. | Konfirmasi `/habis Matcha` dibuat pukul 22.58 (tambahan 19a). Tombol `Ya` diklik pukul 23.02 setelah 221 detik (>2 menit) dan bot membalas `Maaf, konfirmasi kedaluwarsa. Silakan ulangi perintah.`; pengecekan `/api/produk` menunjukkan Matcha tetap `tersedia: true` dengan harga Rp 28.000 (screenshot 19). Menu uji sudah dihapus sehingga pengujian memakai Matcha yang tidak diubah statusnya. |
| 17 | Konflik 409 tanpa screenshot | Jalankan proses kedua dengan token yang sama di terminal lain, amati log, lalu hentikan proses kedua. Lakukan di luar sesi screenshot. | Proses kedua mencatat sekali `ada proses lain memakai token ini` lalu polling berhenti. Token tidak tercetak. | Saat instance `npm run start` lama masih berjalan dan proses `TELEGRAM_CHAT_ID=1 npm start` dijalankan dengan token yang sama, log proses baru mencatat sekali `Telegram: ada proses lain memakai token ini. Polling dihentikan.` dan polling berhenti; token tidak tercetak. Instance lama kemudian dihentikan sehingga hanya satu proses yang berjalan. |
| 18 | Token tidak valid (401) | Jalankan proses uji dengan token palsu sementara di lingkungan proses, amati log, lalu hentikan. | Log mencatat `token tidak valid` tanpa nilai token. Aplikasi web tetap hidup. | Dengan override env sementara `TELEGRAM_BOT_TOKEN=000000:TOKEN_PALSU_UNTUK_DOKUMENTASI npm start` (nilai palsu, `.env` tidak diubah), log mencatat `[telegram] gagal mendaftarkan daftar perintah: 401: Unauthorized: invalid token specified` lalu `Telegram: token tidak valid. Polling dihentikan.` tanpa mencetak nilai token; `/api/status` tetap `aktif` dan database `terhubung`. Server lalu dihentikan dan dijalankan kembali normal. |
| 19 | Penghentian rapi | Hentikan server dengan `SIGINT` atau `SIGTERM`. | Bot dihentikan, server menutup koneksi dan database, log `Server dihentikan` tampil, lalu proses berhenti dengan sinyal yang sama. | Setiap pergantian mode dan penghentian server memakai `SIGINT` (Ctrl-C); log menampilkan `Server dihentikan`, proses berhenti, dan port 3000 bebas kembali sebelum server dijalankan ulang. Bot dihentikan lebih dulu sebelum koneksi HTTP dan database ditutup. |
| 20 | Skrip seed dan uji tidak mengirim notifikasi | Periksa log saat menjalankan tes otomatis dan skrip yang berjalan di dalam proses. Untuk `npm run uji` terhadap server terpisah, jalankan server uji dengan `TELEGRAM_BOT_ENABLED=false`. | Tidak ada notifikasi Telegram yang terkirim dari seed, tes otomatis, atau skrip uji dalam proses. | Saya tidak menjalankan ulang seed atau skrip uji pada sesi manual ini. Berdasarkan konfigurasi dan suite otomatis, tes memakai fetch palsu dan penjaga `NODE_ENV=test`, sedangkan skrip uji memakai `TELEGRAM_BOT_ENABLED=false`; tidak ada notifikasi Telegram tak terduga yang muncul di chat bot selama sesi pengujian manual. |
| 21 | Tombol aksi `/menu` | Kirim `/menu` dari admin, lalu tekan tombol `Stok`, `Status`, dan `Kembali` satu per satu. Ambil screenshot 20. | Setiap klik dijawab callback dan menampilkan ringkasan stok, status bot, atau ringkasan menu kembali. Callback non-admin ditolak tanpa data. | Tombol `Stok` menjawab callback `Menampilkan ringkasan stok.` lalu menampilkan ringkasan stok (tambahan 20a); `Status` menjawab `Menampilkan status bot.` lalu menampilkan status (tambahan 20b); `Kembali` menjawab `Kembali ke ringkasan menu.` lalu mengirim ulang ringkasan `/menu` (screenshot 20). Penolakan callback non-admin diverifikasi lewat tes otomatis. |
| 22 | Notifikasi pertanyaan chatbot belum terjawab | Kirim pertanyaan ke chatbot yang jawabannya di luar data menu, misalnya `Apakah ada wifi?`, lalu amati chat admin. Coba lebih dari 5 pertanyaan dalam satu jam dan pertanyaan berikutnya setelah kuota tersedia. Ambil screenshot 21. | Bot mengirim `❓ Pertanyaan Belum Terjawab` berisi pertanyaan maksimal 300 karakter dan waktu miring tanpa pratinjau tautan. Maksimal 5 notifikasi per jam; kelebihan disebut sebagai catatan pada notifikasi berikutnya. | Pertanyaan `Apakah ada wifi?` lewat form chatbot halaman utama menghasilkan HTTP 200 `{"jawaban":"Maaf, informasi itu belum tersedia di website ini.","dalamKonteks":false,"menuDirujuk":[]}` dan chat admin menerima `❓ Pertanyaan Belum Terjawab` berisi `Pertanyaan: Apakah ada wifi?` dengan waktu miring 19 Desember 2026 pukul 22.44 tanpa pratinjau tautan (screenshot 21). Uji lebih dari 5 pertanyaan dalam satu jam dan kuota setelahnya tidak diulang manual; perilakunya dicakup tes `tests/telegram/telegramService.test.js`. |
| 23 | Notifikasi login admin gagal berulang | Lakukan 5 percobaan login admin dengan kredensial salah dalam 10 menit, lalu satu percobaan lagi. Amati chat admin. Ambil screenshot 22. | Bot mengirim satu `🚨 Login Admin Gagal Berulang` berisi jumlah percobaan dan waktu tanpa username, password, cookie, atau token. Percobaan ke-6 tetap dibatasi `429` tanpa notifikasi baru selama periode 10 menit. | Lima percobaan login salah lewat form admin (`/admin/login`) semuanya HTTP 401; setelah percobaan ke-5 chat admin menerima `🚨 Login Admin Gagal Berulang` berisi `Terdeteksi 5 percobaan login gagal dalam 10 menit.` pukul 22.55 tanpa username, password, atau token (screenshot 22). Percobaan ke-6 dibalas HTTP 429 dan tidak ada notifikasi baru. Setelah itu login admin terkunci sementara sehingga tidak dipakai lagi untuk pengujian tersisa. |
| 24 | Hardening perintah tanpa screenshot | Dari admin, kirim `/menu@username_bot`, `/menu@bot_lain`, `/harga` tanpa argumen, `/stok`, `/status`, dan `/tidakada`. | `/menu@username_bot` diproses, `/menu@bot_lain` diabaikan, perintah tanpa argumen yang valid dibalas, argumen kosong memberi contoh `Ketik /harga dirty latte`, dan perintah tak dikenal membalas dengan arahan `/help`. | `/stok` dan `/status` tanpa argumen dibalas normal (screenshot 15 dan 16), `/menu` normal (screenshot 11). `/harga` tanpa argumen dibalas `Argumen wajib diisi. Gunakan: /harga <nama menu> Ketik /harga dirty latte` (tambahan 24a). `/tidakada` dan `/constructor` dibalas `Perintah tidak dikenal. Ketik /help untuk melihat daftar perintah.` (tambahan 24b dan 24c). `/menu@bot_lain` diabaikan tanpa balasan (tambahan 24d). `/menu@username_bot` tidak diuji manual karena username bot belum diketahui; perilakunya dicakup tes `tests/telegram/commands.test.js`. |

### 9.1 Bukti screenshot tambahan

Semua gambar berikut adalah tangkapan nyata dari sesi pengujian 19 Desember 2026 dan disimpan dengan awalan `tambahan-` agar tidak mengubah penomoran 22 screenshot wajib.

![Bukti injeksi dan status sama](screenshots/week14/tambahan-10c-injeksi-dan-status-sama.png)

**Tambahan 10c.** `/cari ' OR '1'='1` diperlakukan sebagai teks biasa dan tidak ditemukan; `/ada matcha` saat Matcha sudah Tersedia memberi info tanpa perubahan.

![Bukti pilihan banyak habis](screenshots/week14/tambahan-14b-pilihan-banyak-habis-dirty.png)

**Tambahan 14b.** `/habis dirty` menampilkan tombol pilihan `Boring Dirty` dan `Dirty` tanpa mengubah data sebelum admin memilih dan mengonfirmasi.

![Hardening harga tanpa argumen](screenshots/week14/tambahan-24a-harga-tanpa-argumen.png)

**Tambahan 24a.** `/harga` tanpa argumen dibalas petunjuk `Argumen wajib diisi.` beserta contoh `Ketik /harga dirty latte`.

![Hardening perintah tidak dikenal](screenshots/week14/tambahan-24b-perintah-tidak-dikenal.png)

**Tambahan 24b.** `/tidakada` dibalas `Perintah tidak dikenal. Ketik /help untuk melihat daftar perintah.`

![Hardening perintah constructor](screenshots/week14/tambahan-24c-perintah-constructor.png)

**Tambahan 24c.** `/constructor` diperlakukan sebagai perintah tidak dikenal, bukan properti bawaan objek.

![Hardening bot lain diabaikan](screenshots/week14/tambahan-24d-bot-lain-diabaikan.png)

**Tambahan 24d.** `/menu@bot_lain` diabaikan tanpa balasan.

![Log step 4 tanpa token](screenshots/week14/tambahan-log-step4-tanpa-token.png)

**Tambahan log step 4.** Log server saat `TELEGRAM_CHAT_ID=1 npm start` dan menu `Menu Uji Restart` ditambah lalu dihapus: `POST /api/produk -> 201`, `DELETE /api/produk/147 -> 200`, dan kegagalan notifikasi `400: Bad Request: chat not found` tanpa token.

**Bukti alur halaman admin.** Rangkaian tangkapan layar web di bawah ini diambil dari browser Playwright headful yang sudah login sebagai admin. Menu uji yang dipakai adalah `Menu Uji Telegram` (id 146) dan dihapus di akhir alur.

![Form tambah menu uji](screenshots/week14/tambahan-web-01-form-tambah.png)

**Tambahan web 01.** Form tambah `Menu Uji Telegram` (Non Coffee, Rp 25.000–Rp 28.000, deskripsi `Menu pengujian Week 14`).

![Daftar setelah tambah](screenshots/week14/tambahan-web-02-daftar-setelah-tambah.png)

**Tambahan web 02.** Daftar admin setelah tambah: baris id 146 `Menu Uji Telegram` tampil dan jumlah produk menjadi 34.

![Form ubah harga](screenshots/week14/tambahan-web-03-form-ubah-harga.png)

**Tambahan web 03.** Form ubah menu dengan harga diubah menjadi Rp 26.000.

![Daftar setelah ubah](screenshots/week14/tambahan-web-04-daftar-setelah-ubah.png)

**Tambahan web 04.** Daftar admin setelah ubah: harga `Menu Uji Telegram` menjadi Rp 26.000 – Rp 28.000.

![Daftar setelah hapus](screenshots/week14/tambahan-web-05-daftar-setelah-hapus.png)

**Tambahan web 05.** Daftar admin setelah hapus: jumlah produk kembali 33 dan `Menu Uji Telegram` tidak ada lagi.

![Daftar setelah hapus bagian bawah](screenshots/week14/tambahan-web-06-daftar-setelah-hapus-bawah.png)

**Tambahan web 06.** Bagian bawah daftar setelah hapus untuk memastikan tidak ada baris id 146 atau menu uji tersisa.

![Form pertanyaan chatbot](screenshots/week14/tambahan-web-07-chat-pertanyaan.png)

**Tambahan web 07.** Pertanyaan `Apakah ada wifi?` diketik di form chatbot halaman utama.

![Jawaban chatbot di luar data](screenshots/week14/tambahan-web-08-chat-jawaban.png)

**Tambahan web 08.** Jawaban chatbot `Maaf, informasi itu belum tersedia di website ini.` di halaman web.

![Form menu uji restart](screenshots/week14/tambahan-web-09-step4-form.png)

**Tambahan web 09.** Form tambah `Menu Uji Restart` saat server berjalan dengan `TELEGRAM_CHAT_ID=1` untuk menguji notifikasi yang gagal terkirim.

![Daftar menu uji restart](screenshots/week14/tambahan-web-10-step4-tersimpan.png)

**Tambahan web 10.** `Menu Uji Restart` (id 147) tetap tersimpan di database dengan total 34 produk meskipun notifikasi Telegram gagal terkirim.

![Daftar setelah hapus restart](screenshots/week14/tambahan-web-11-step4-setelah-hapus.png)

**Tambahan web 11.** Daftar admin setelah `Menu Uji Restart` dihapus: total kembali 33 produk dan tidak ada menu uji tersisa.

## 10. Analisis dan Kesimpulan

### 10.1 Analisis

**Satu proses polling.** Long polling hanya boleh berjalan di satu proses untuk satu token. Singleton di `bot/bot.js` hanya berlaku di dalam satu proses Node. Bila dua instance aplikasi dijalankan dengan token yang sama, Telegram membalas 409. Proses yang kalah menghentikan polling dan mencatat `ada proses lain memakai token ini` sekali. Karena itu saya tidak menjalankan dua instance saat mengambil screenshot. Saat `node --watch` memulai ulang proses, saya menunggu proses lama berhenti sebelum menguji bot lagi.

**Chat ID grup memberi akses admin ke semua anggota.** Pemeriksaan admin hanya membandingkan `String(msg.chat.id)` dengan `String(TELEGRAM_CHAT_ID)`. Di grup, semua anggota memiliki `msg.chat.id` yang sama, yaitu ID grup. Bila `TELEGRAM_CHAT_ID` diisi ID grup, semua anggota grup lolos pemeriksaan admin. Mereka dapat menjalankan perintah admin, menekan tombol konfirmasi, dan menerima notifikasi. Callback query juga memakai `callback.message.chat.id`, sehingga aturannya sama. Saran saya, gunakan Chat ID obrolan pribadi admin. Bila grup memang dipakai, pastikan seluruh anggotanya dipercaya. Pemeriksaan tambahan berbasis ID pengirim tidak saya tambahkan karena aturan autentikasi yang disetujui hanya berbasis Chat ID.

**Hardening router perintah.** Saya memeriksa jalur perintah yang diklaim sempat membalas `Perintah tidak dikenal` untuk `/stok`, `/status`, `/menu`, dan `/harga` tanpa argumen. Pada kode yang saya periksa, `parsePerintah` sudah menerima perintah tanpa argumen dan `@username_bot`, dan seluruh 14 perintah sudah memiliki handler sehingga gejala itu tidak dapat saya reproduksi. Sebagai pengaman, router sekarang memakai `PETA_HANDLER` eksplisit dan lookup `Object.prototype.hasOwnProperty.call`, ditambah tes yang menjalankan seluruh 14 nama perintah tanpa argumen, `/menu@username_bot`, serta penolakan nama properti bawaan seperti `/constructor`. Perilaku perintah valid tetap sama.

**Tampilan dan pemecahan pesan HTML.** Seluruh handler memakai util bersama `utils/telegramFormat.js` untuk judul, harga, baris label-nilai, dan perubahan nilai. Nilai dinamis selalu di-escape sebelum disisipkan ke HTML. Pemecahan pesan di atas 4096 karakter mengenali tag dan entitas HTML, menutup tag yang terbuka di akhir potongan, lalu membukanya kembali di awal potongan berikutnya. Dengan begitu pesan panjang tidak menghasilkan tag rusak atau terpotong di tengah entitas.

**Batasan integrasi dan notifikasi.** Empat perintah analitik tidak tersedia karena skema database belum memiliki log pertanyaan dan perubahan skema dilarang. Konfirmasi `/habis` dan `/ada` disimpan di memori, sehingga hilang saat server mulai ulang. Pesan lama akan dibalas dengan frasa `konfirmasi kedaluwarsa`. Kuota notifikasi chatbot 5 per jam, hitungan kelebihan, antrean pengiriman, dan pelacak login gagal berulang juga disimpan di memori proses sehingga direset saat server mulai ulang dan tidak dibagi antar-proses. Pengiriman notifikasi dapat gagal bila jaringan putus atau Telegram bermasalah, tetapi kegagalan itu tidak mengubah respons web. Notifikasi pertanyaan chatbot hanya dipicu cabang `dalamKonteks !== true`; pertanyaan yang ditolak guardrail, galat teknis, kuota Gemini habis, batas laju, atau keluaran tidak valid tidak menghasilkan notifikasi. Isi pertanyaan dipotong 300 karakter dan tanpa pratinjau tautan. Notifikasi login gagal berulang dikirim sekali per periode 10 menit tanpa username, password, cookie, atau token. Bot tidak menyediakan ubah harga, hapus menu, riwayat percakapan, `/caption`, atau `/tanyabot`.

**Keamanan dan konsistensi.** Token hanya dibaca dari lingkungan lewat `config/telegram.js` dan tidak pernah dicetak. Semua teks dinamis di-escape. Query pencarian memakai parameter dan melarikan wildcard `%` serta `_`. Jalur web dan bot memakai `menuService`, sehingga aturan notifikasi hanya ada di satu tempat. Pendaftaran perintah lewat `setMyCommands` dibatasi pada scope chat admin di mode lengkap, dan kegagalannya dicatat aman tanpa token. Kontrak HTTP lama tetap sama dan dibuktikan oleh seluruh tes lama yang masih lulus.

### 10.2 Analisis Kendala

- **Perbedaan bahasa data dan perintah contoh.** `/menu kopi`, `/harga kopi`, dan `/cari susu` tidak menemukan data karena nama dan kategori di database berbahasa Inggris, sedangkan padanan `/menu coffee`, `/harga butter`, dan `/cari milk` berhasil. Saya tidak mengubah kode atau data dalam sesi dokumentasi ini. Saran: tambahkan pemetaan sinonim Indonesia–Inggris atau selaraskan contoh bantuan dengan bahasa data.
- **Keterbatasan screenshot yang tidak bisa diambil.** `01` tidak diambil karena riwayat BotFather berisiko menampilkan token; `03` tidak diambil karena `.env` dilarang dibaca/ditampilkan; `08` tidak diambil karena tidak ada akun/chat non-admin yang aman untuk dibuka. Langkah manual untuk ketiganya sudah ditulis di laporan. Screenshot `02`, `15`, dan `18` merupakan gabungan potongan tangkapan nyata yang dilabeli jujur karena batas layar; `09` diambil dengan konteks `TELEGRAM_CHAT_ID=1`; `12` memakai hasil tombol kategori dengan bukti `/menu kopi` dan `/menu coffee` di gambar tambahan.
- **Pembatas login admin.** Lima percobaan login salah berhasil memicu notifikasi `🚨 Login Admin Gagal Berulang`, tetapi percobaan berikutnya dibatasi `429`, sehingga sesi admin di browser ikut terkunci sementara. Semua pengujian web (tambah, ubah, hapus menu uji, chatbot, dan notifikasi) sudah selesai sebelum terkunci, dan data uji sudah dibersihkan: total menu kembali 33, tidak ada menu bernama Uji, dan Matcha tetap Tersedia.
- **Cakupan manual dan otomatis.** Mode nonaktif (`TELEGRAM_BOT_ENABLED=false` dan token kosong), mode setup, mode lengkap, konflik `409`, token tidak valid `401`, penghentian `SIGINT`, dan konfirmasi kedaluwarsa diuji nyata memakai override lingkungan sementara tanpa mengubah `.env`. Beberapa skenario tidak diulang manual: `/menu@username_bot` karena username bot belum diketahui, `/start` dan callback non-admin dari akun terpisah, kuota lebih dari 5 pertanyaan chatbot per jam, serta seed/skrip; skenario tersebut tercakup tes otomatis pada bagian 8.
- **Riwayat lama di layar Telegram.** Riwayat chat bot masih memuat pesan dari tanggal sebelumnya; semua hasil uji pada laporan ini memakai pesan bertanggal 19 Desember 2026 pukul 22.xx–23.xx WIB. Tangkapan juga dipotong pada area percakapan bot tanpa menampilkan daftar chat, nama orang lain, atau data pribadi.

### 10.3 Kesimpulan

Saya telah menyelesaikan integrasi Telegram Bot untuk Asisten Bura. Bot berjalan dengan long polling, mendukung mode nonaktif, setup, dan lengkap, memakai singleton per token, dan mendaftarkan 14 perintah lewat `setMyCommands` hanya untuk chat admin pada mode lengkap. Semua balasan memakai parse mode HTML dengan util format bersama, nilai dinamis di-escape, dan pemecahan pesan HTML-aware. Notifikasi perubahan menu, pertanyaan chatbot belum terjawab (maksimal 5 per jam dengan laporan kelebihan), dan login admin gagal berulang (5 kegagalan dalam 10 menit, sekali per periode tanpa data sensitif) dikirim fire-and-forget tanpa mengganggu respons web. Sebanyak 14 perintah admin tersedia, dengan pemeriksaan hak akses berbasis Chat ID, pembatasan argumen beserta contoh `Ketik ...`, tombol aksi `/menu`, dan konfirmasi ketersediaan di memori. Seluruh 581 tes lulus dari baseline 354 tes, `npm audit` bersih, tidak ada SQL di `bot/`, `controllers/`, dan `services/`, serta tidak ada kode webhook. Pengujian manual nyata pada 19 Desember 2026 (WIB) membuktikan mode nonaktif, setup, lengkap, penolakan non-admin, seluruh perintah admin, tombol aksi `/menu`, notifikasi tambah/ubah/hapus, notifikasi chatbot dan login gagal berulang, konfirmasi kedaluwarsa, konflik 409, token tidak valid 401, dan penghentian rapi berjalan sesuai aturan; data uji sudah dihapus dan database kembali berisi 33 menu. Dari 22 screenshot wajib, 19 sudah tersedia sebagai tangkapan nyata dan 3 (`01`, `03`, `08`) masih memerlukan langkah manual karena batasan keamanan/akses yang dijelaskan di laporan.
