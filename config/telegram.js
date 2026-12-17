// Konfigurasi Telegram: satu-satunya tempat membaca variabel lingkungan Telegram.
// Nilai token dan Chat ID tidak pernah dicetak ke log, view, atau respons.

// Membersihkan spasi dan tanda kutip pembungkus pada nilai lingkungan
function nilaiBersih(nilai) {
  let teks = typeof nilai === 'string' ? nilai.trim() : '';
  if (teks.length >= 2) {
    const awal = teks[0];
    const akhir = teks[teks.length - 1];
    if ((awal === '"' && akhir === '"') || (awal === "'" && akhir === "'")) {
      teks = teks.slice(1, -1).trim();
    }
  }
  return teks;
}

// Menyusun objek konfigurasi dari process.env; dotenv sudah dimuat di app.js
function bacaKonfigurasi() {
  const flag = nilaiBersih(process.env.TELEGRAM_BOT_ENABLED).toLowerCase();
  return {
    // Token bot dari BotFather; kosong berarti bot nonaktif
    token: nilaiBersih(process.env.TELEGRAM_BOT_TOKEN),
    // Chat ID admin pengelola; kosong berarti mode setup
    chatId: nilaiBersih(process.env.TELEGRAM_CHAT_ID),
    // false menonaktifkan bot walaupun token dan Chat ID terisi
    aktif: flag !== 'false',
  };
}

// Objek konfigurasi dipakai bersama oleh bot dan layanan notifikasi
const konfigurasi = bacaKonfigurasi();

// Mode bot: nonaktif, setup (token ada tetapi Chat ID kosong), atau lengkap
function mode() {
  if (!konfigurasi.aktif) {
    return 'nonaktif';
  }
  if (!konfigurasi.token) {
    return 'nonaktif';
  }
  if (!konfigurasi.chatId) {
    return 'setup';
  }
  return 'lengkap';
}

// Alasan bot nonaktif untuk pesan log yang aman
function alasanNonaktif() {
  if (!konfigurasi.aktif) {
    return 'dimatikan';
  }
  if (!konfigurasi.token) {
    return 'token_kosong';
  }
  return null;
}

// Notifikasi hanya aktif pada mode lengkap
function siap() {
  return mode() === 'lengkap';
}

// Token hanya diberikan pemanggil internal saat bot memang aktif
function tokenAktif() {
  return mode() === 'nonaktif' ? '' : konfigurasi.token;
}

// Chat ID admin hanya tersedia pada mode lengkap
function chatIdAktif() {
  return mode() === 'lengkap' ? konfigurasi.chatId : '';
}

// Memuat ulang nilai dari lingkungan; dipakai pengujian tanpa memuat ulang proses
function muatUlang() {
  Object.assign(konfigurasi, bacaKonfigurasi());
  return konfigurasi;
}

module.exports = {
  konfigurasi,
  mode,
  alasanNonaktif,
  siap,
  tokenAktif,
  chatIdAktif,
  muatUlang,
};
