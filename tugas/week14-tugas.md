# Integrasi Telegram Bot pada Aplikasi Asisten Bura

**Aplikasi:** Asisten Bura (Bura Bura Coffee)  
**Nama/NIM:** Ahmad Rassya Maulana / 20250140157

## 1. Identitas

- Nama: Ahmad Rassya Maulana
- NIM: 20250140157
- Repositori: https://github.com/rrassya19-bit/PAW-Project-AsistenBura
- Tanggal pengujian: [ISI TANGGAL] (Asia/Jakarta)
- Lingkungan uji: Node.js v26.13.0, npm 11.20.0, Express 5.3.0, `node-telegram-bot-api` 2.5.0, Vitest 5.1.2, dan PostgreSQL dengan driver `pg` 8.23.1.
- Daftar screenshot: [screenshots/week14/DAFTAR-SCREENSHOT.md](screenshots/week14/DAFTAR-SCREENSHOT.md)
- Status screenshot: saat laporan diperbarui, folder `screenshots/week14/` belum berisi berkas gambar apa pun (hanya `DAFTAR-SCREENSHOT.md`), sehingga laporan ini tidak menyisipkan gambar. Nomor dan keterangan screenshot di bawah adalah rencana sesuai daftar.

Saya mengerjakan integrasi ini dalam lima tahap. Tahap pertama menyiapkan konfigurasi, formatter, layanan pengiriman, dan siklus hidup bot. Tahap kedua sampai keempat menambahkan notifikasi menu, perintah admin, dan pengujian. Tahap kelima menyusun dokumentasi dan daftar screenshot. Setelah itu saya menyempurnakan format HTML yang seragam, panel `/help` dan `/start`, tombol aksi `/menu`, pendaftaran perintah lewat `setMyCommands`, notifikasi pertanyaan chatbot belum terjawab, notifikasi login admin gagal berulang, serta hardening perintah. Seluruh rahasia pada laporan ini ditulis sebagai placeholder. Saya tidak pernah menyalin token asli ke kode, log, atau laporan.

## 2. Pembuatan Bot dan Konfigurasi

Langkah pembuatan bot di Telegram:

1. Saya membuka Telegram lalu mencari `@BotFather`.
2. Saya mengirim `/newbot`, mengisi nama bot, dan mengisi username yang berakhiran `bot`.
3. BotFather menampilkan token. Saya menyalin token hanya ke `.env` dan tidak pernah menampilkannya di screenshot atau log.
4. Saya mengisi `TELEGRAM_BOT_TOKEN` di `.env` dan membiarkan `TELEGRAM_CHAT_ID` kosong. Setelah server berjalan dalam mode setup, saya mengirim `/id` ke bot.
5. Saya menyalin Chat ID dari balasan `/id` ke `TELEGRAM_CHAT_ID`, lalu mulai ulang server.
6. Pada mode lengkap, `bot/bot.js` mendaftarkan 14 perintah secara otomatis lewat `setMyCommands` dengan scope chat admin. Saya tidak perlu mengirim `/setcommands` manual ke BotFather.

Screenshot 1. Bot berhasil dibuat lewat BotFather. Token sudah ditutup.

Screenshot 2. Daftar perintah yang terdaftar otomatis lewat `setMyCommands` pada chat admin. Pengikatan perintah hanya terjadi di mode lengkap dan tidak memengaruhi mode setup maupun nonaktif.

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

Screenshot 3. Variabel Telegram pada `.env`. Token dan nilai rahasia disensor.

Mode bot yang saya terapkan:

| Mode | Syarat | Perilaku |
| --- | --- | --- |
| Nonaktif | Token kosong atau `TELEGRAM_BOT_ENABLED=false` | Bot tidak mulai. Aplikasi tetap berjalan normal. Log menampilkan satu baris alasan yang aman. Notifikasi mati. |
| Setup | Token terisi, Chat ID kosong, dan tidak dimatikan | Long polling aktif. Bot hanya melayani `/start` dan `/id`. Log memuat frasa `kirim /id ke bot untuk mengetahui Chat ID` dan menyebut notifikasi dimatikan. `setMyCommands` tidak dipanggil. |
| Lengkap | Token dan Chat ID terisi serta tidak dimatikan | Semua 14 perintah admin aktif. Notifikasi perubahan menu, pertanyaan chatbot belum terjawab, dan login admin gagal berulang dikirim ke Chat ID admin. `setMyCommands` dipanggil untuk chat admin. |

Saat `NODE_ENV=test`, bot selalu nonaktif. Saya juga menambahkan penjaga di layanan notifikasi agar pengujian otomatis tidak pernah memanggil Telegram sungguhan.

Screenshot 4. Log server pada mode setup.

Screenshot 5. Balasan `/id` yang menampilkan Chat ID pengirim.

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

Screenshot 7. Balasan `/start` untuk admin dengan panel kelompok perintah.

Screenshot 8. Balasan `/start` untuk non-admin.

Screenshot 9. Perintah non-admin ditolak tanpa data.

Screenshot 10. Panel kelompok perintah dan daftar 14 perintah pada `/help`.

Screenshot 11. Ringkasan kategori `/menu` dengan tombol kategori serta tombol aksi `Stok`, `Status`, dan `Kembali`.

Screenshot 12. Hasil tombol kategori dan `/menu kopi`.

Screenshot 13. Hasil `/harga` dan `/cari`.

Screenshot 14. Hasil `/kategori`, `/termurah`, dan `/termahal`.

Screenshot 15. Hasil `/stok` dan `/media`.

Screenshot 16. Hasil `/status` tanpa rahasia.

Alur `/habis` dan `/ada`:

- Satu hasil pencarian menampilkan konfirmasi berjudul `📝 <b>Konfirmasi perubahan status menu:</b>` berisi nama, kategori, harga, status sekarang, status baru, dan tombol `Ya` serta `Batal`.
- Lebih dari satu hasil menampilkan tombol pilihan maksimal lima menu. Admin memilih satu menu lalu mendapat konfirmasi.
- Bila menu sudah berstatus yang diminta, bot memberi tahu tanpa mengubah data.
- Tombol `Ya` memanggil `menuService.setTersedia(id, nilai, { sumber: 'Telegram' })`. Setelah berhasil, bot membalas dan mengirim notifikasi `✏️ <b>Menu Diubah</b>` dengan `Status: <s>...</s> → <b>...</b>` serta `Sumber: Telegram`.
- Konfirmasi disimpan di memori selama 2 menit. Setelah kedaluwarsa atau setelah server mulai ulang, tombol lama dibalas dengan frasa `konfirmasi kedaluwarsa`.
- Harga tidak dapat diubah dan menu tidak dapat dihapus lewat Telegram. Bot juga tidak menyimpan riwayat percakapan dan tidak memiliki `/caption` atau `/tanyabot`.

Screenshot 17. Konfirmasi ketersediaan dan notifikasi `✏️ Menu Diubah` dengan `Sumber: Telegram`.

Screenshot 18. Notifikasi `✅ Menu Baru`, `✏️ Menu Diubah`, dan `🗑️ Menu Dihapus` dari halaman admin.

Screenshot 19. Tombol konfirmasi lama menghasilkan pesan kedaluwarsa.

Screenshot 20. Tombol aksi `Stok`, `Status`, dan `Kembali` pada `/menu`.

Screenshot 21. Notifikasi `❓ Pertanyaan Belum Terjawab` dari chatbot.

Screenshot 22. Notifikasi `🚨 Login Admin Gagal Berulang` tanpa data sensitif.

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

Tabel berikut saya isi setelah langkah benar-benar saya coba di Telegram dan aplikasi. Kolom hasil hanya berisi placeholder sampai pengujian selesai. Daftar screenshot yang dipakai ada di [screenshots/week14/DAFTAR-SCREENSHOT.md](screenshots/week14/DAFTAR-SCREENSHOT.md).

| No | Skenario | Langkah | Hasil yang diharapkan | Hasil |
| --- | --- | --- | --- | --- |
| 1 | Membuat bot dan mendaftarkan perintah otomatis | Buat bot lewat BotFather. Isi token dan Chat ID sampai mode lengkap, mulai ulang server, lalu buka daftar perintah di chat admin untuk memeriksa hasil `setMyCommands`. Ambil screenshot 01 dan 02. | Bot dibuat dan 14 perintah terdaftar otomatis hanya untuk chat admin lewat `setMyCommands`. Token tidak terlihat di screenshot. | [ISI HASIL SETELAH DICOBA] |
| 2 | Konfigurasi `.env` dan mode nonaktif | Isi variabel Telegram dengan token dan Chat ID asli, lalu coba token kosong dan `TELEGRAM_BOT_ENABLED=false`. Ambil screenshot 03. | Token kosong atau `false` membuat bot nonaktif dengan satu baris log. Aplikasi tetap melayani halaman dan API. | [ISI HASIL SETELAH DICOBA] |
| 3 | Mode setup dan `/id` | Kosongkan Chat ID, jalankan `npm run dev`, kirim `/id` ke bot. Ambil screenshot 04 dan 05. | Log memuat `kirim /id ke bot untuk mengetahui Chat ID`. `/id` membalas Chat ID. Perintah lain tidak melayani data dan `setMyCommands` tidak dipanggil. | [ISI HASIL SETELAH DICOBA] |
| 4 | Mode lengkap dan long polling | Isi Chat ID, atur `TELEGRAM_BOT_ENABLED=true`, mulai ulang satu proses server. Ambil screenshot 06. | Log menyebut bot aktif long polling dan notifikasi admin aktif. `setMyCommands` terdaftar untuk chat admin. Hanya satu proses berjalan. | [ISI HASIL SETELAH DICOBA] |
| 5 | `/start` admin | Kirim `/start` dari Chat ID admin. Ambil screenshot 07. | Bot membalas sapaan pengelola dan panel `🤖 Panel Pengelola` berisi 4 kelompok perintah dengan maksimal satu contoh per kelompok. | [ISI HASIL SETELAH DICOBA] |
| 6 | `/start` non-admin | Kirim `/start` dari akun atau chat non-admin. Ambil screenshot 08. | Bot hanya membalas `Bot ini khusus pengelola Bura Bura Coffee`. | [ISI HASIL SETELAH DICOBA] |
| 7 | Penolakan non-admin dan pembatas 30 detik | Kirim `/menu` dari non-admin, lalu kirim lagi dalam 30 detik. Ambil screenshot 09. | Balasan pertama `Maaf, perintah ini khusus pengelola.` Balasan kedua dalam 30 detik diabaikan. Tidak ada data menu. | [ISI HASIL SETELAH DICOBA] |
| 8 | `/help` admin | Kirim `/help` dari admin. Ambil screenshot 10. | Panel kelompok tampil, lalu daftar lengkap 14 perintah beserta deskripsi. Tidak ada perintah yang belum tersedia. | [ISI HASIL SETELAH DICOBA] |
| 9 | `/menu`, tombol kategori, dan `/menu <kategori>` | Kirim `/menu`, tekan satu tombol kategori, lalu kirim `/menu kopi`. Ambil screenshot 11 dan 12. | Ringkasan berjudul `☕ Menu Bura Bura Coffee` dengan jumlah menu/kategori, rentang harga, footer miring, tombol kategori, dan tombol aksi tampil. Tombol kategori menampilkan menu kategori. `/menu kopi` mencocokkan sebagian tanpa membedakan huruf besar kecil. | [ISI HASIL SETELAH DICOBA] |
| 10 | `/harga` dan `/cari` | Coba `/harga` dengan hasil 0, 1, 2 sampai 5, dan lebih dari 5. Coba `/cari` dan payload `' OR '1'='1`. Ambil screenshot 13. | Bentuk balasan sesuai jumlah hasil. Harga terformat. Pencarian maksimal 10 hasil. Payload diperlakukan teks biasa dan tidak ditemukan. | [ISI HASIL SETELAH DICOBA] |
| 11 | `/kategori`, `/termurah`, dan `/termahal` | Kirim `/kategori`, `/termurah 3`, `/termahal 3`, lalu coba nilai `0`, `16`, dan `abc`. Ambil screenshot 14. | Kategori dan jumlah tampil. Urutan harga benar. Nilai di luar 1 sampai 15 ditolak dengan pesan penggunaan. | [ISI HASIL SETELAH DICOBA] |
| 12 | `/stok` dan `/media` | Pastikan ada menu habis dan beberapa media, lalu kirim `/stok` dan `/media`. Ambil screenshot 15. | Ringkasan stok dan daftar habis maksimal 30 tampil. Ringkasan media dan tiga media terbaru hanya menampilkan nama berkas aman. | [ISI HASIL SETELAH DICOBA] |
| 13 | `/status` | Kirim `/status` dari admin. Ambil screenshot 16. | Judul `📊 Status Asisten Bura`, uptime, database, jumlah menu, jumlah media, Gemini, polling, dan versi Node tampil. Tidak ada token, sandi, kunci API, atau nama host. | [ISI HASIL SETELAH DICOBA] |
| 14 | `/habis` dan `/ada` | Buat menu uji, coba pencarian banyak hasil sampai tombol pilihan, lalu satu hasil sampai konfirmasi `Ya` dan `Batal`. Coba juga menu yang statusnya sudah sama. Ambil screenshot 17. | Tombol pilihan maksimal lima. Konfirmasi berjudul `📝`. `Ya` mengubah status dan mengirim `✏️ Menu Diubah` dengan `Status: <s>...</s> → <b>...</b>` serta `Sumber: Telegram`. Status sama memberi info tanpa perubahan. | [ISI HASIL SETELAH DICOBA] |
| 15 | Notifikasi halaman admin | Tambah, ubah, dan hapus menu `Menu Uji Telegram` lewat halaman admin. Ambil screenshot 18, lalu pastikan menu uji sudah terhapus. | Bot menerima `✅ Menu Baru`, `✏️ Menu Diubah` hanya field berubah dengan format coret dan tebal, serta `🗑️ Menu Dihapus`. Sumber dan waktu tampil miring. Setelah itu menu uji sudah dihapus. | [ISI HASIL SETELAH DICOBA] |
| 16 | Konfirmasi kedaluwarsa | Buat konfirmasi `/habis`, tunggu lebih dari 2 menit atau mulai ulang server, lalu tekan `Ya`. Ambil screenshot 19. | Bot membalas frasa `konfirmasi kedaluwarsa`. Status menu tidak berubah. | [ISI HASIL SETELAH DICOBA] |
| 17 | Konflik 409 tanpa screenshot | Jalankan proses kedua dengan token yang sama di terminal lain, amati log, lalu hentikan proses kedua. Lakukan di luar sesi screenshot. | Proses kedua mencatat sekali `ada proses lain memakai token ini` lalu polling berhenti. Token tidak tercetak. | [ISI HASIL SETELAH DICOBA] |
| 18 | Token tidak valid (401) | Jalankan proses uji dengan token palsu sementara di lingkungan proses, amati log, lalu hentikan. | Log mencatat `token tidak valid` tanpa nilai token. Aplikasi web tetap hidup. | [ISI HASIL SETELAH DICOBA] |
| 19 | Penghentian rapi | Hentikan server dengan `SIGINT` atau `SIGTERM`. | Bot dihentikan, server menutup koneksi dan database, log `Server dihentikan` tampil, lalu proses berhenti dengan sinyal yang sama. | [ISI HASIL SETELAH DICOBA] |
| 20 | Skrip seed dan uji tidak mengirim notifikasi | Periksa log saat menjalankan tes otomatis dan skrip yang berjalan di dalam proses. Untuk `npm run uji` terhadap server terpisah, jalankan server uji dengan `TELEGRAM_BOT_ENABLED=false`. | Tidak ada notifikasi Telegram yang terkirim dari seed, tes otomatis, atau skrip uji dalam proses. | [ISI HASIL SETELAH DICOBA] |
| 21 | Tombol aksi `/menu` | Kirim `/menu` dari admin, lalu tekan tombol `Stok`, `Status`, dan `Kembali` satu per satu. Ambil screenshot 20. | Setiap klik dijawab callback dan menampilkan ringkasan stok, status bot, atau ringkasan menu kembali. Callback non-admin ditolak tanpa data. | [ISI HASIL SETELAH DICOBA] |
| 22 | Notifikasi pertanyaan chatbot belum terjawab | Kirim pertanyaan ke chatbot yang jawabannya di luar data menu, misalnya `Apakah ada wifi?`, lalu amati chat admin. Coba lebih dari 5 pertanyaan dalam satu jam dan pertanyaan berikutnya setelah kuota tersedia. Ambil screenshot 21. | Bot mengirim `❓ Pertanyaan Belum Terjawab` berisi pertanyaan maksimal 300 karakter dan waktu miring tanpa pratinjau tautan. Maksimal 5 notifikasi per jam; kelebihan disebut sebagai catatan pada notifikasi berikutnya. | [ISI HASIL SETELAH DICOBA] |
| 23 | Notifikasi login admin gagal berulang | Lakukan 5 percobaan login admin dengan kredensial salah dalam 10 menit, lalu satu percobaan lagi. Amati chat admin. Ambil screenshot 22. | Bot mengirim satu `🚨 Login Admin Gagal Berulang` berisi jumlah percobaan dan waktu tanpa username, password, cookie, atau token. Percobaan ke-6 tetap dibatasi `429` tanpa notifikasi baru selama periode 10 menit. | [ISI HASIL SETELAH DICOBA] |
| 24 | Hardening perintah tanpa screenshot | Dari admin, kirim `/menu@username_bot`, `/menu@bot_lain`, `/harga` tanpa argumen, `/stok`, `/status`, dan `/tidakada`. | `/menu@username_bot` diproses, `/menu@bot_lain` diabaikan, perintah tanpa argumen yang valid dibalas, argumen kosong memberi contoh `Ketik /harga dirty latte`, dan perintah tak dikenal membalas dengan arahan `/help`. | [ISI HASIL SETELAH DICOBA] |

## 10. Analisis dan Kesimpulan

### 10.1 Analisis

**Satu proses polling.** Long polling hanya boleh berjalan di satu proses untuk satu token. Singleton di `bot/bot.js` hanya berlaku di dalam satu proses Node. Bila dua instance aplikasi dijalankan dengan token yang sama, Telegram membalas 409. Proses yang kalah menghentikan polling dan mencatat `ada proses lain memakai token ini` sekali. Karena itu saya tidak menjalankan dua instance saat mengambil screenshot. Saat `node --watch` memulai ulang proses, saya menunggu proses lama berhenti sebelum menguji bot lagi.

**Chat ID grup memberi akses admin ke semua anggota.** Pemeriksaan admin hanya membandingkan `String(msg.chat.id)` dengan `String(TELEGRAM_CHAT_ID)`. Di grup, semua anggota memiliki `msg.chat.id` yang sama, yaitu ID grup. Bila `TELEGRAM_CHAT_ID` diisi ID grup, semua anggota grup lolos pemeriksaan admin. Mereka dapat menjalankan perintah admin, menekan tombol konfirmasi, dan menerima notifikasi. Callback query juga memakai `callback.message.chat.id`, sehingga aturannya sama. Saran saya, gunakan Chat ID obrolan pribadi admin. Bila grup memang dipakai, pastikan seluruh anggotanya dipercaya. Pemeriksaan tambahan berbasis ID pengirim tidak saya tambahkan karena aturan autentikasi yang disetujui hanya berbasis Chat ID.

**Hardening router perintah.** Saya memeriksa jalur perintah yang diklaim sempat membalas `Perintah tidak dikenal` untuk `/stok`, `/status`, `/menu`, dan `/harga` tanpa argumen. Pada kode yang saya periksa, `parsePerintah` sudah menerima perintah tanpa argumen dan `@username_bot`, dan seluruh 14 perintah sudah memiliki handler sehingga gejala itu tidak dapat saya reproduksi. Sebagai pengaman, router sekarang memakai `PETA_HANDLER` eksplisit dan lookup `Object.prototype.hasOwnProperty.call`, ditambah tes yang menjalankan seluruh 14 nama perintah tanpa argumen, `/menu@username_bot`, serta penolakan nama properti bawaan seperti `/constructor`. Perilaku perintah valid tetap sama.

**Tampilan dan pemecahan pesan HTML.** Seluruh handler memakai util bersama `utils/telegramFormat.js` untuk judul, harga, baris label-nilai, dan perubahan nilai. Nilai dinamis selalu di-escape sebelum disisipkan ke HTML. Pemecahan pesan di atas 4096 karakter mengenali tag dan entitas HTML, menutup tag yang terbuka di akhir potongan, lalu membukanya kembali di awal potongan berikutnya. Dengan begitu pesan panjang tidak menghasilkan tag rusak atau terpotong di tengah entitas.

**Batasan integrasi dan notifikasi.** Empat perintah analitik tidak tersedia karena skema database belum memiliki log pertanyaan dan perubahan skema dilarang. Konfirmasi `/habis` dan `/ada` disimpan di memori, sehingga hilang saat server mulai ulang. Pesan lama akan dibalas dengan frasa `konfirmasi kedaluwarsa`. Kuota notifikasi chatbot 5 per jam, hitungan kelebihan, antrean pengiriman, dan pelacak login gagal berulang juga disimpan di memori proses sehingga direset saat server mulai ulang dan tidak dibagi antar-proses. Pengiriman notifikasi dapat gagal bila jaringan putus atau Telegram bermasalah, tetapi kegagalan itu tidak mengubah respons web. Notifikasi pertanyaan chatbot hanya dipicu cabang `dalamKonteks !== true`; pertanyaan yang ditolak guardrail, galat teknis, kuota Gemini habis, batas laju, atau keluaran tidak valid tidak menghasilkan notifikasi. Isi pertanyaan dipotong 300 karakter dan tanpa pratinjau tautan. Notifikasi login gagal berulang dikirim sekali per periode 10 menit tanpa username, password, cookie, atau token. Bot tidak menyediakan ubah harga, hapus menu, riwayat percakapan, `/caption`, atau `/tanyabot`.

**Keamanan dan konsistensi.** Token hanya dibaca dari lingkungan lewat `config/telegram.js` dan tidak pernah dicetak. Semua teks dinamis di-escape. Query pencarian memakai parameter dan melarikan wildcard `%` serta `_`. Jalur web dan bot memakai `menuService`, sehingga aturan notifikasi hanya ada di satu tempat. Pendaftaran perintah lewat `setMyCommands` dibatasi pada scope chat admin di mode lengkap, dan kegagalannya dicatat aman tanpa token. Kontrak HTTP lama tetap sama dan dibuktikan oleh seluruh tes lama yang masih lulus.

### 10.2 Analisis Kendala

- **Chat ID belum cocok.** Menurut laporan penguji, bot awalnya menolak perintah karena Chat ID yang dipakai belum sama dengan `TELEGRAM_CHAT_ID`. Pemeriksaan admin hanya meloloskan `String(msg.chat.id) === String(TELEGRAM_CHAT_ID)`, sehingga Chat ID harus diambil lewat `/id` pada mode setup, dicocokkan, lalu server dimulai ulang.
- **Beberapa command sempat dibalas `Perintah tidak dikenal`.** Menurut laporan penguji, gejala ini sempat terjadi. Status akhirnya (sudah normal atau masih terjadi) belum dikonfirmasi. Pada kode yang diperiksa, seluruh 14 perintah memiliki handler dan tes regresi lulus; router memakai `PETA_HANDLER` eksplisit dan `Object.prototype.hasOwnProperty.call`.
- **Hasil uji manual belum lengkap.** Tanggal pengujian dan kolom hasil pada tabel manual belum diisi karena data hasil definitif belum diberikan. Bagian ini tidak mengarang status berhasil atau gagal.

### 10.3 Kesimpulan

Saya telah menyelesaikan integrasi Telegram Bot untuk Asisten Bura. Bot berjalan dengan long polling, mendukung mode nonaktif, setup, dan lengkap, memakai singleton per token, dan mendaftarkan 14 perintah lewat `setMyCommands` hanya untuk chat admin pada mode lengkap. Semua balasan memakai parse mode HTML dengan util format bersama, nilai dinamis di-escape, dan pemecahan pesan HTML-aware. Notifikasi perubahan menu, pertanyaan chatbot belum terjawab (maksimal 5 per jam dengan laporan kelebihan), dan login admin gagal berulang (5 kegagalan dalam 10 menit, sekali per periode tanpa data sensitif) dikirim fire-and-forget tanpa mengganggu respons web. Sebanyak 14 perintah admin tersedia, dengan pemeriksaan hak akses berbasis Chat ID, pembatasan argumen beserta contoh `Ketik ...`, tombol aksi `/menu`, dan konfirmasi ketersediaan di memori. Seluruh 581 tes lulus dari baseline 354 tes, `npm audit` bersih, tidak ada SQL di `bot/`, `controllers/`, dan `services/`, serta tidak ada kode webhook. Dokumentasi screenshot dan panduan pengujian manual sudah disiapkan untuk dilengkapi setelah pengujian di Telegram sungguhan.
