// Handler perintah umum bot Telegram: /start, /id, /help, dan router perintah admin.
// Semua balasan memakai parse mode HTML dan tanpa pratinjau tautan.
const telegramConfig = require('../../config/telegram');
const { escapeHtml, pecahPesan } = require('../../utils/telegramFormat');
const keamanan = require('./keamanan');
const bantuan = require('./bantuan');
const perintahMenu = require('./menu');
const perintahKetersediaan = require('./ketersediaan');
const perintahStatus = require('./status');

// Pesan admin yang belum dikenal
const PESAN_TIDAK_DIKENAL = 'Perintah tidak dikenal. Ketik /help untuk melihat daftar perintah.';

// Bagian pembantu dipertahankan di ekspor agar kontrak pengujian lama tetap sama
const parsePerintah = bantuan.parsePerintah;
const bersihkanArgumen = bantuan.bersihkanArgumen;
const balasPesan = bantuan.balasPesan;

// Teks sapaan untuk admin
function teksStartAdmin() {
  return [
    'Halo, pengelola Bura Bura Coffee.',
    '',
    'Bot siap membantu memantau menu dan notifikasi perubahan.',
    '',
    'Perintah utama:',
    '/help - daftar lengkap perintah',
    '/menu - ringkasan kategori menu',
    '/harga &lt;nama&gt; - cari harga menu',
    '/stok - status ketersediaan menu',
    '/status - status bot dan server',
  ].join('\n');
}

// Teks bantuan lengkap untuk admin
function teksBantuan() {
  return [
    'Daftar perintah pengelola Bura Bura Coffee:',
    '',
    '/start - sapaan dan ringkasan perintah',
    '/help - daftar lengkap perintah dan contoh',
    '/id - tampilkan Chat ID Anda',
    '/menu - ringkasan kategori dan jumlah menu',
    '/menu &lt;kategori&gt; - daftar menu pada kategori',
    '/harga &lt;nama&gt; - cari harga menu berdasarkan nama',
    '/cari &lt;kata&gt; - cari menu berdasarkan nama atau deskripsi',
    '/kategori - daftar kategori dan jumlah menu',
    '/termurah [n] - daftar n menu termurah (1-15, bawaan 5)',
    '/termahal [n] - daftar n menu termahal (1-15, bawaan 5)',
    '/stok - ringkasan ketersediaan menu',
    '/media - ringkasan media dan tiga media terbaru',
    '/status - status bot, database, dan server',
    '/habis &lt;nama&gt; - tandai menu habis setelah konfirmasi',
    '/ada &lt;nama&gt; - tandai menu tersedia setelah konfirmasi',
    '',
    'Contoh:',
    '/harga dirty latte',
    '/menu kopi',
    '/habis matcha',
  ].join('\n');
}

// Teks balasan /id; hanya menampilkan Chat ID
function teksId(chatId) {
  return `Chat ID Anda: <code>${escapeHtml(String(chatId))}</code>`;
}

// Mengarahkan perintah admin yang dikenali ke handler masing-masing
function jalankanPerintahAdmin(ctx, perintah) {
  const argumen = perintah.argumenMentah;
  switch (perintah.nama) {
    case 'help':
      return balasPesan(ctx, teksBantuan());
    case 'menu':
      return perintahMenu.tanganiMenu(ctx, argumen);
    case 'harga':
      return perintahMenu.tanganiHarga(ctx, argumen);
    case 'cari':
      return perintahMenu.tanganiCari(ctx, argumen);
    case 'kategori':
      return perintahMenu.tanganiKategori(ctx);
    case 'termurah':
      return perintahMenu.tanganiTermurah(ctx, argumen);
    case 'termahal':
      return perintahMenu.tanganiTermahal(ctx, argumen);
    case 'stok':
      return perintahMenu.tanganiStok(ctx);
    case 'media':
      return perintahMenu.tanganiMedia(ctx);
    case 'status':
      return perintahStatus.tanganiStatus(ctx);
    case 'habis':
      return perintahKetersediaan.tanganiHabis(ctx, argumen);
    case 'ada':
      return perintahKetersediaan.tanganiAda(ctx, argumen);
    default:
      return balasPesan(ctx, PESAN_TIDAK_DIKENAL);
  }
}

// Handler seluruh pesan teks masuk; pesan non-perintah diabaikan
async function tanganiPesan(ctx) {
  const pesan = ctx.message;
  if (!pesan || typeof pesan.text !== 'string') {
    return;
  }

  const teks = pesan.text.trim();
  if (!teks.startsWith('/')) {
    return;
  }

  const perintah = parsePerintah(teks);
  if (!perintah) {
    return;
  }

  // Bila bot dipanggil dengan sebutan @bot lain di grup, abaikan
  if (perintah.sebutanBot && ctx.me && ctx.me.username) {
    if (perintah.sebutanBot.toLowerCase() !== String(ctx.me.username).toLowerCase()) {
      return;
    }
  }

  const mode = telegramConfig.mode();
  if (mode === 'nonaktif') {
    return;
  }

  const chatId = pesan.chat ? pesan.chat.id : undefined;
  const idPengirim = pesan.from ? pesan.from.id : undefined;

  // Mode setup hanya melayani /start dan /id untuk umum
  if (mode === 'setup') {
    if (perintah.nama === 'start') {
      return balasPesan(ctx, keamanan.PESAN_KHUSUS_PENGELOLA);
    }
    if (perintah.nama === 'id') {
      if (chatId === undefined || chatId === null) {
        return;
      }
      return balasPesan(ctx, teksId(chatId));
    }
    return;
  }

  // /id bersifat publik dan hanya menampilkan ID obrolan pengirim
  if (perintah.nama === 'id') {
    if (chatId === undefined || chatId === null) {
      return;
    }
    return balasPesan(ctx, teksId(chatId));
  }

  const admin = keamanan.adalahAdmin(chatId);

  // /start untuk bukan admin hanya kalimat khusus tanpa data atau perintah
  if (perintah.nama === 'start') {
    if (!admin) {
      return balasPesan(ctx, keamanan.PESAN_KHUSUS_PENGELOLA);
    }
    return balasPesan(ctx, teksStartAdmin());
  }

  // Perintah selain /start dan /id hanya untuk admin
  if (!admin) {
    const idUntukThrottle =
      idPengirim === undefined || idPengirim === null ? chatId : idPengirim;
    if (!keamanan.bolehBalasTolak(idUntukThrottle)) {
      return;
    }
    // Log hanya memuat ID pengirim, bukan isi pesan
    console.log(
      `[telegram] perintah ditolak untuk pengirim ${String(
        idUntukThrottle === undefined || idUntukThrottle === null ? 'tidak-diketahui' : idUntukThrottle
      )}`
    );
    return balasPesan(ctx, keamanan.PESAN_TOLAK_PERINTAH);
  }

  return jalankanPerintahAdmin(ctx, perintah);
}

module.exports = {
  PESAN_TIDAK_DIKENAL,
  parsePerintah,
  bersihkanArgumen,
  balasPesan,
  teksStartAdmin,
  teksBantuan,
  teksId,
  tanganiPesan,
  pecahPesan,
};
