# Daftar Screenshot Week 14 - Integrasi Telegram Bot

Folder ini berisi 19 screenshot untuk laporan `tugas/week14-tugas.md`. Simpan setiap berkas dengan nama yang sama persis seperti tabel di bawah.

## Catatan pengambilan

- Gunakan menu uji bernama **Menu Uji Telegram** saat mencoba notifikasi tambah, ubah, hapus, dan perubahan ketersediaan. Hapus menu uji tersebut setelah selesai.
- Tutup, potong, atau sensor token bot dan seluruh rahasia lain, termasuk password database, password admin, `SESSION_SECRET`, dan kunci Gemini. Jangan pernah menampilkan token di screenshot, terminal, atau laporan.
- Jangan menjalankan dua instance aplikasi saat pengambilan screenshot. Satu token hanya boleh dipakai satu proses long polling. Uji konflik 409 dilakukan terpisah tanpa screenshot.
- Ambil screenshot mode setup dan mode lengkap pada sesi berbeda. Ubah `.env`, lalu mulai ulang server.
- Jangan mengubah atau mengunggah berkas `.env`. Berkas tersebut sudah diabaikan Git.
- Isi kolom hasil pada tabel pengujian manual di laporan hanya setelah langkah benar-benar dicoba.

## Tabel screenshot

| No | Nama berkas | Langkah | Wajib tampil | Wajib tidak tampil |
| --- | --- | --- | --- | --- |
| 1 | `01-botfather-buat-bot.png` | Buka @BotFather, kirim `/newbot`, isi nama dan username bot. Ambil screenshot pesan bot berhasil dibuat. | Percakapan BotFather dan konfirmasi bot berhasil dibuat. | Token bot asli atau potongan token yang dapat dibaca. |
| 2 | `02-botfather-daftar-perintah.png` | Kirim `/setcommands` ke BotFather, lalu tempel daftar 14 perintah: `start`, `help`, `id`, `menu`, `harga`, `cari`, `kategori`, `termurah`, `termahal`, `stok`, `media`, `status`, `habis`, `ada`. | Daftar perintah yang dikirim ke BotFather dan konfirmasi tersimpan. | Token bot, rahasia aplikasi, dan data pribadi lain. |
| 3 | `03-env-variabel-telegram.png` | Buka berkas `.env` di editor, tampilkan bagian bawah yang memuat tiga variabel Telegram. Sensor nilai token dan Chat ID bila perlu. | Nama `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, dan `TELEGRAM_BOT_ENABLED` beserta nilai contoh atau nilai tersamar. | Token asli, password database, password admin, `SESSION_SECRET`, dan `GEMINI_API_KEY`. |
| 4 | `04-terminal-mode-setup.png` | Isi token bot, kosongkan `TELEGRAM_CHAT_ID`, atur `TELEGRAM_BOT_ENABLED=true` (atau hapus barisnya), lalu jalankan `npm run dev`. Ambil screenshot log startup. | Log `Telegram: bot aktif dalam mode setup. Silakan kirim /id ke bot untuk mengetahui Chat ID. Notifikasi dimatikan.` | Token bot dan isi `.env` lain. |
| 5 | `05-bot-id.png` | Pada mode setup, kirim `/id` ke bot dari akun atau grup yang akan dijadikan admin. | Balasan `Chat ID Anda: ...` yang menampilkan Chat ID pengirim. | Token bot dan data menu. |
| 6 | `06-terminal-mode-lengkap.png` | Isi `TELEGRAM_BOT_TOKEN` dan `TELEGRAM_CHAT_ID`, atur `TELEGRAM_BOT_ENABLED=true`, lalu mulai ulang server. Pastikan hanya satu proses berjalan. | Log `Telegram: bot aktif (long polling). Notifikasi admin aktif.` dan log server/database. | Token bot, isi Chat ID bila ingin disamarkan, dan rahasia lain. |
| 7 | `07-bot-start-admin.png` | Kirim `/start` dari Chat ID admin pada mode lengkap. | Sapaan pengelola Bura Bura Coffee dan ringkasan perintah utama. | Token bot. |
| 8 | `08-bot-start-nonadmin.png` | Kirim `/start` dari akun atau chat non-admin. | Hanya kalimat `Bot ini khusus pengelola Bura Bura Coffee`. | Data menu, daftar perintah, Chat ID admin, dan token. |
| 9 | `09-bot-perintah-nonadmin-ditolak.png` | Kirim `/menu` dari non-admin, lalu kirim satu perintah lagi dalam 30 detik. | Balasan pertama `Maaf, perintah ini khusus pengelola.` dan perintah kedua dalam 30 detik tidak dibalas. | Data menu, status stok, harga, dan token. |
| 10 | `10-bot-help-admin.png` | Kirim `/help` dari Chat ID admin. | Daftar 14 perintah yang tersedia beserta contoh. Tidak ada perintah yang tidak tersedia. | Perintah `/caption`, `/tanyabot`, `/ringkasan`, `/pertanyaan`, `/belumterjawab`, `/populer`, dan token. |
| 11 | `11-bot-menu-ringkasan.png` | Kirim `/menu` dari Chat ID admin. | Ringkasan kategori, jumlah menu, rentang harga, dan tombol inline kategori. | Token dan path server. |
| 12 | `12-bot-menu-kategori.png` | Tekan salah satu tombol inline kategori pada pesan `/menu`, lalu kirim `/menu kopi` untuk mencoba pencarian kategori sebagian tanpa membedakan huruf besar kecil. | Daftar menu dari tombol kategori dan daftar menu dari `/menu kopi`, termasuk harga serta status. | Token dan query SQL mentah. |
| 13 | `13-bot-harga-dan-cari.png` | Kirim `/harga matcha`, `/harga kopi`, dan `/cari susu` dari admin. | Detail satu menu, daftar ringkas untuk 2-5 hasil atau permintaan nama lebih spesifik untuk lebih dari 5 hasil, hasil `/cari` maksimal 10 beserta deskripsi. | Token, pesan galat mentah, dan data rahasia. |
| 14 | `14-bot-kategori-termurah-termahal.png` | Kirim `/kategori`, `/termurah 3`, dan `/termahal 3` dari admin. | Daftar kategori beserta jumlah menu, tiga menu termurah, dan tiga menu termahal dengan harga terformat. | Token dan data rahasia. |
| 15 | `15-bot-stok-dan-media.png` | Siapkan minimal satu menu habis dan beberapa media, lalu kirim `/stok` dan `/media` dari admin. | Ringkasan stok, daftar menu habis maksimal 30, ringkasan jumlah foto/video, dan tiga media terbaru dengan nama berkas aman. | Path server lengkap, query string, token, dan data rahasia. |
| 16 | `16-bot-status.png` | Kirim `/status` dari admin saat server berjalan dan database terhubung. | Uptime, status database dan ping, jumlah menu, jumlah media, status Gemini (Ya/Tidak), status polling Telegram, dan versi Node.js. | Token, password database, password admin, `GEMINI_API_KEY`, `SESSION_SECRET`, nama host, dan isi `.env`. |
| 17 | `17-bot-ketersediaan-telegram.png` | Siapkan menu uji, kirim `/habis Menu Uji Telegram` atau `/ada Menu Uji Telegram`, lalu tekan tombol `Ya` setelah memeriksa konfirmasi. Tampilkan juga pesan notifikasi `MENU DIUBAH` yang diterima admin. | Pilihan atau konfirmasi `Ya`/`Batal`, pesan berhasil, dan notifikasi `MENU DIUBAH` dengan `Status: ...` serta `Sumber: Telegram`. | Token, data menu asli yang tidak perlu, dan data rahasia. |
| 18 | `18-notifikasi-halaman-admin.png` | Dari halaman admin, tambah menu bernama `Menu Uji Telegram`, ubah salah satu field, lalu hapus menu tersebut. Ambil screenshot chat bot yang memuat ketiga notifikasi. | Notifikasi `MENU BARU DITAMBAHKAN`, `MENU DIUBAH` hanya dengan field yang berubah, dan `MENU DIHAPUS`. Semua memuat `Sumber: Halaman admin` dan `Waktu`. Setelah itu menu uji sudah dihapus. | Token, data rahasia, dan markup HTML mentah yang rusak. |
| 19 | `19-konfirmasi-kedaluwarsa.png` | Buat konfirmasi `/habis Menu Uji Telegram`, tunggu lebih dari 2 menit atau mulai ulang server, lalu tekan tombol `Ya`. | Balasan yang memuat frasa `konfirmasi kedaluwarsa` dan status menu tidak berubah. | Token dan data rahasia. |
