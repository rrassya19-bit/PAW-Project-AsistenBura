// Handler perintah /status: uptime, ping database, jumlah data, Gemini,
// polling bot, dan versi Node tanpa membocorkan rahasia atau nama host.
const { cekKoneksi } = require('../../config/database');
const gemini = require('../../config/gemini');
const menuService = require('../../services/menuService');
const {
  formatJudul,
  formatBaris,
} = require('../../utils/telegramFormat');
const { balasPesan } = require('./bantuan');

// Mengubah detik uptime menjadi teks singkat
function formatDurasi(detik) {
  const total = Math.max(0, Math.floor(Number(detik) || 0));
  const jam = Math.floor(total / 3600);
  const menit = Math.floor((total % 3600) / 60);
  const sisaDetik = total % 60;
  const bagian = [];
  if (jam > 0) {
    bagian.push(`${jam} jam`);
  }
  if (menit > 0 || jam > 0) {
    bagian.push(`${menit} menit`);
  }
  bagian.push(`${sisaDetik} detik`);
  return bagian.join(' ');
}

// Mengambil status polling bot secara malas agar tidak terjadi require melingkar
function statusPollingBot() {
  try {
    const botTelegram = require('../../bot/bot');
    return botTelegram.sedangPolling() ? 'Berjalan' : 'Tidak berjalan';
  } catch (galat) {
    return 'Tidak diketahui';
  }
}

// Handler /status
async function tanganiStatus(ctx) {
  const mulai = Date.now();
  let databaseTerhubung = false;
  try {
    databaseTerhubung = await cekKoneksi();
  } catch (galat) {
    databaseTerhubung = false;
  }
  const lamaPing = Math.max(0, Date.now() - mulai);

  let jumlahMenu = '-';
  try {
    jumlahMenu = await menuService.hitungMenu();
  } catch (galat) {
    jumlahMenu = '-';
  }

  let jumlahMedia = '-';
  try {
    const ringkasanMedia = await menuService.ringkasanMedia();
    jumlahMedia = ringkasanMedia && ringkasanMedia.total !== undefined ? ringkasanMedia.total : '-';
  } catch (galat) {
    jumlahMedia = '-';
  }

  const baris = [
    formatJudul('📊', 'Status Asisten Bura'),
    '',
    formatBaris('Uptime', formatDurasi(process.uptime())),
    formatBaris(
      'Database',
      databaseTerhubung ? `Terhubung (${lamaPing} ms)` : 'Terputus'
    ),
    formatBaris('Jumlah menu', String(jumlahMenu)),
    formatBaris('Jumlah media', String(jumlahMedia)),
    formatBaris('Gemini', gemini.siap() ? 'Ya' : 'Tidak'),
    formatBaris('Polling Telegram', statusPollingBot()),
    formatBaris('Node.js', process.version),
  ];
  return balasPesan(ctx, baris.join('\n'));
}

module.exports = {
  formatDurasi,
  tanganiStatus,
};
