// Router callback query bot Telegram: memeriksa admin, meneruskan tombol
// kategori menu dan konfirmasi ketersediaan, lalu menjawab callback.
const telegramConfig = require('../../config/telegram');
const { pesanGalatAman } = require('../../utils/telegramFormat');
const keamanan = require('./keamanan');
const bantuan = require('./bantuan');
const perintahMenu = require('./menu');
const perintahKetersediaan = require('./ketersediaan');

// Handler seluruh callback query; hanya admin yang diproses
async function tanganiCallback(ctx) {
  const callback = ctx && ctx.callbackQuery;
  if (!callback) {
    return;
  }

  const pesan = callback.message;
  const chatId = pesan && pesan.chat ? pesan.chat.id : undefined;
  if (!keamanan.adalahAdmin(chatId)) {
    const idPengirim = callback.from ? callback.from.id : undefined;
    console.log(
      `[telegram] callback ditolak untuk pengirim ${String(
        idPengirim === undefined || idPengirim === null ? 'tidak-diketahui' : idPengirim
      )}`
    );
    await bantuan.jawabCallback(ctx, keamanan.PESAN_TOLAK_PERINTAH);
    return;
  }

  const data = typeof callback.data === 'string' ? callback.data : '';
  try {
    if (data.startsWith('menu:')) {
      return await perintahMenu.tanganiCallbackMenu(ctx, data.slice('menu:'.length));
    }
    if (data.startsWith('pilih:')) {
      const bagian = data.split(':');
      return await perintahKetersediaan.tanganiPilih(ctx, bagian[1], bagian[2]);
    }
    if (data.startsWith('konf:')) {
      const bagian = data.split(':');
      return await perintahKetersediaan.tanganiKonfirmasi(ctx, bagian[1], bagian[2]);
    }
    return await bantuan.jawabCallback(ctx, 'Tombol tidak dikenali.');
  } catch (galat) {
    console.error(
      '[telegram] galat saat memproses tombol: ' +
        pesanGalatAman(galat, telegramConfig.konfigurasi.token)
    );
    return bantuan.jawabCallback(ctx, 'Terjadi kesalahan.');
  }
}

module.exports = { tanganiCallback };
