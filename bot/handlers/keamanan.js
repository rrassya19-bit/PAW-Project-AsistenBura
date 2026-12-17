// Pemeriksaan akses bot Telegram: hanya Chat ID admin yang boleh memakai perintah.
// Semua log hanya memuat ID pengirim, tidak pernah isi pesan atau data menu.
const telegramConfig = require('../../config/telegram');

// Pesan untuk /start dari bukan admin; tidak boleh memuat data atau daftar perintah
const PESAN_KHUSUS_PENGELOLA = 'Bot ini khusus pengelola Bura Bura Coffee';

// Pesan penolakan untuk perintah selain /start dan /id dari bukan admin
const PESAN_TOLAK_PERINTAH = 'Maaf, perintah ini khusus pengelola.';

// Batas waktu balasan penolakan yang sama per pengirim
const JEDA_TOLAK_MS = 30 * 1000;

// Waktu terakhir penolakan dikirim per ID pengirim
const riwayatTolak = new Map();

// Admin ditentukan hanya dari kesamaan Chat ID dengan TELEGRAM_CHAT_ID
function adalahAdmin(chatId) {
  if (chatId === null || chatId === undefined) {
    return false;
  }
  const idAdmin = telegramConfig.konfigurasi.chatId;
  if (!idAdmin) {
    return false;
  }
  return String(chatId) === String(idAdmin);
}

// Menentukan apakah penolakan untuk pengirim ini boleh dibalas sekarang
function bolehBalasTolak(idPengirim, sekarang) {
  const waktu = typeof sekarang === 'number' ? sekarang : Date.now();
  const kunci = String(idPengirim === null || idPengirim === undefined ? 'tanpa-id' : idPengirim);
  const terakhir = riwayatTolak.get(kunci);
  if (terakhir !== undefined && waktu - terakhir < JEDA_TOLAK_MS) {
    return false;
  }
  riwayatTolak.set(kunci, waktu);

  // Membersihkan catatan lama agar Map tidak terus membesar
  if (riwayatTolak.size > 500) {
    for (const [kunciLama, waktuLama] of riwayatTolak) {
      if (waktu - waktuLama >= JEDA_TOLAK_MS) {
        riwayatTolak.delete(kunciLama);
      }
    }
  }
  return true;
}

// Mengosongkan pembatas penolakan; dipakai pengujian
function resetThrottle() {
  riwayatTolak.clear();
}

// Middleware penjaga callback query: callback dari bukan admin ditolak tanpa data
async function penjagaCallback(ctx, next) {
  const callback = ctx.callbackQuery;
  if (!callback) {
    return next();
  }

  const pesan = callback.message;
  const chatId = pesan && pesan.chat ? pesan.chat.id : undefined;
  if (adalahAdmin(chatId)) {
    return next();
  }

  const idPengirim = callback.from ? callback.from.id : undefined;
  console.log(
    `[telegram] callback ditolak untuk pengirim ${String(
      idPengirim === undefined || idPengirim === null ? 'tidak-diketahui' : idPengirim
    )}`
  );

  // Menjawab callback tanpa membocorkan isi tombol atau data
  try {
    if (typeof ctx.answerCallbackQuery === 'function') {
      await ctx.answerCallbackQuery({ text: PESAN_TOLAK_PERINTAH });
    }
  } catch (galat) {
    // Galat jaringan diabaikan; objek galat tidak dicetak
  }
}

module.exports = {
  PESAN_KHUSUS_PENGELOLA,
  PESAN_TOLAK_PERINTAH,
  JEDA_TOLAK_MS,
  adalahAdmin,
  bolehBalasTolak,
  resetThrottle,
  penjagaCallback,
};
