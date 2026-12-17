// Handler perintah umum bot Telegram: /start, /id, /help, dan router perintah admin.
// Semua balasan memakai parse mode HTML dan tanpa pratinjau tautan.
const telegramConfig = require('../../config/telegram');
const { escapeHtml, pecahPesan } = require('../../utils/telegramFormat');
const daftarPerintah = require('../daftarPerintah');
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

// Menyusun satu kelompok perintah panel: baris perintah dan maksimal satu contoh
function barisKelompok(kelompok) {
  const namaPerintah = kelompok.perintah
    .map(function (item) {
      return `/${item.nama}`;
    })
    .join(' ');
  const baris = [`${kelompok.emoji} <b>${escapeHtml(kelompok.judul)}</b>: ${namaPerintah}`];
  if (kelompok.contoh) {
    baris.push(`Contoh: ${escapeHtml(kelompok.contoh)}`);
  }
  return baris.join('\n');
}

// Menyusun blok seluruh kelompok perintah untuk panel pengelola
function blokKelompok() {
  return daftarPerintah.kelompok.map(barisKelompok).join('\n\n');
}

// Teks sapaan singkat untuk admin
function teksStartAdmin() {
  return [
    'Halo, pengelola Bura Bura Coffee.',
    '',
    'Bot siap membantu memantau menu dan notifikasi perubahan.',
    '',
    '🤖 <b>Panel Pengelola</b>',
    '',
    blokKelompok(),
  ].join('\n');
}

// Teks bantuan lengkap untuk admin: panel kelompok lalu daftar 14 perintah
function teksBantuan() {
  const baris = [
    '🤖 <b>Panel Pengelola</b>',
    '',
    blokKelompok(),
    '',
    '📖 <b>Daftar perintah</b>',
  ];
  daftarPerintah.semua.forEach(function (item) {
    baris.push(`/${item.nama} - ${escapeHtml(item.deskripsi)}`);
  });
  return baris.join('\n');
}

// Teks balasan /id; hanya menampilkan Chat ID
function teksId(chatId) {
  return `Chat ID Anda: <code>${escapeHtml(String(chatId))}</code>`;
}

// Peta handler eksplisit untuk seluruh perintah yang tampil di panel bantuan
const PETA_HANDLER = {
  start: function (ctx) {
    return balasPesan(ctx, teksStartAdmin());
  },
  help: function (ctx) {
    return balasPesan(ctx, teksBantuan());
  },
  id: function (ctx) {
    const pesan = ctx.message;
    const chatId = pesan && pesan.chat ? pesan.chat.id : undefined;
    // Chat tanpa ID tidak dapat dibalas
    if (chatId === undefined || chatId === null) {
      return undefined;
    }
    return balasPesan(ctx, teksId(chatId));
  },
  menu: function (ctx, argumen) {
    return perintahMenu.tanganiMenu(ctx, argumen);
  },
  kategori: function (ctx) {
    return perintahMenu.tanganiKategori(ctx);
  },
  cari: function (ctx, argumen) {
    return perintahMenu.tanganiCari(ctx, argumen);
  },
  harga: function (ctx, argumen) {
    return perintahMenu.tanganiHarga(ctx, argumen);
  },
  termurah: function (ctx, argumen) {
    return perintahMenu.tanganiTermurah(ctx, argumen);
  },
  termahal: function (ctx, argumen) {
    return perintahMenu.tanganiTermahal(ctx, argumen);
  },
  stok: function (ctx) {
    return perintahMenu.tanganiStok(ctx);
  },
  habis: function (ctx, argumen) {
    return perintahKetersediaan.tanganiHabis(ctx, argumen);
  },
  ada: function (ctx, argumen) {
    return perintahKetersediaan.tanganiAda(ctx, argumen);
  },
  status: function (ctx) {
    return perintahStatus.tanganiStatus(ctx);
  },
  media: function (ctx) {
    return perintahMenu.tanganiMedia(ctx);
  },
};

// Mengarahkan perintah admin yang dikenali ke handler masing-masing
function jalankanPerintahAdmin(ctx, perintah) {
  const nama = perintah && typeof perintah.nama === 'string' ? perintah.nama : '';
  // Lookup aman agar nama seperti constructor atau toString tidak pernah dianggap handler
  if (!Object.prototype.hasOwnProperty.call(PETA_HANDLER, nama)) {
    return balasPesan(ctx, PESAN_TIDAK_DIKENAL);
  }
  const argumen = perintah.argumenMentah;
  return PETA_HANDLER[nama](ctx, argumen);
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
  jalankanPerintahAdmin,
  tanganiPesan,
  pecahPesan,
};
