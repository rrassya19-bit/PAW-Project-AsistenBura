// Handler perintah /habis dan /ada beserta alur konfirmasi di memori.
// Konfirmasi berlaku 2 menit; token yang tidak dikenal (misalnya setelah
// server dimulai ulang) dianggap kedaluwarsa.
const menuService = require('../../services/menuService');
const {
  escapeHtml,
  formatJudul,
  formatHarga,
  formatBaris,
  labelStatus,
} = require('../../utils/telegramFormat');
const { balasPesan, bacaArgumenWajib, jawabCallback } = require('./bantuan');

// Lama berlaku konfirmasi dalam memori
const JEDA_KEDALUWARSA_MS = 2 * 60 * 1000;
const MAKS_PILIHAN = 5;
const MAKS_KONFIRMASI = 500;

// Peta token konfirmasi ke data perubahan yang menunggu tombol Ya/Batal
const daftarKonfirmasi = new Map();
let nomorUrut = 0;

// Menghapus konfirmasi yang sudah kedaluwarsa agar Map tidak membesar
function bersihkanKedaluwarsa(sekarang) {
  for (const [token, item] of daftarKonfirmasi) {
    if (sekarang > item.kedaluwarsa) {
      daftarKonfirmasi.delete(token);
    }
  }
}

// Menyimpan konfirmasi baru lalu mengembalikan token unik
function simpanKonfirmasi(menu, nilai) {
  const sekarang = Date.now();
  bersihkanKedaluwarsa(sekarang);
  if (daftarKonfirmasi.size >= MAKS_KONFIRMASI) {
    const tokenTerlama = daftarKonfirmasi.keys().next().value;
    if (tokenTerlama !== undefined) {
      daftarKonfirmasi.delete(tokenTerlama);
    }
  }
  nomorUrut += 1;
  const token = `${sekarang.toString(36)}${nomorUrut.toString(36)}`;
  daftarKonfirmasi.set(token, {
    menuId: menu.id,
    nama: menu.nama,
    nilai: Boolean(nilai),
    kedaluwarsa: sekarang + JEDA_KEDALUWARSA_MS,
  });
  return token;
}

// Mengambil sekaligus menghapus konfirmasi berdasarkan token
function ambilKonfirmasi(token) {
  const kunci = String(token || '');
  const item = daftarKonfirmasi.get(kunci);
  if (!item) {
    return null;
  }
  daftarKonfirmasi.delete(kunci);
  if (Date.now() > item.kedaluwarsa) {
    return null;
  }
  return item;
}

// Mengosongkan seluruh konfirmasi; dipakai pengujian
function resetKonfirmasi() {
  daftarKonfirmasi.clear();
  nomorUrut = 0;
}

// Jumlah konfirmasi aktif untuk pengujian
function jumlahKonfirmasi() {
  return daftarKonfirmasi.size;
}

// Tombol konfirmasi Ya/Batal untuk satu menu
function tombolKonfirmasi(token) {
  return {
    inline_keyboard: [
      [
        { text: 'Ya', callback_data: `konf:${token}:ya` },
        { text: 'Batal', callback_data: `konf:${token}:batal` },
      ],
    ],
  };
}

// Mengirim tawaran konfirmasi untuk satu menu
async function tawarkanKonfirmasi(ctx, menu, nilai) {
  if (Boolean(menu.tersedia) === Boolean(nilai)) {
    return balasPesan(
      ctx,
      `Menu "${escapeHtml(menu.nama || '-')}" sudah berstatus ${labelStatus(nilai)}. Tidak ada perubahan.`
    );
  }

  const token = simpanKonfirmasi(menu, nilai);
  const baris = [
    formatJudul('📝', 'Konfirmasi perubahan status menu:'),
    '',
    formatBaris('Nama', menu.nama || '-'),
    formatBaris('Kategori', menu.kategori || '-'),
    formatBaris('Harga', formatHarga(menu.harga, menu.hargaMaks)),
    formatBaris('Status sekarang', labelStatus(menu.tersedia)),
    formatBaris('Status baru', labelStatus(nilai)),
    '',
    'Pilih Ya untuk melanjutkan atau Batal.',
  ];
  return balasPesan(ctx, baris.join('\n'), {
    reply_markup: tombolKonfirmasi(token),
  });
}

// Menampilkan pilihan menu bila hasil pencarian lebih dari satu (maksimal 5 tombol)
async function tawarkanPilihan(ctx, hasil, nilai, kata) {
  const pilihan = hasil.slice(0, MAKS_PILIHAN);
  const aksi = nilai ? 'ada' : 'habis';
  const baris = [
    formatJudul('❓', `Ditemukan ${hasil.length} menu untuk "${kata}".`),
    `Pilih menu yang ingin ditandai ${labelStatus(nilai)}:`,
  ];
  if (hasil.length > MAKS_PILIHAN) {
    baris.push(`Menampilkan ${MAKS_PILIHAN} pilihan pertama.`);
  }
  const barisTombol = pilihan.map(function (menu) {
    const nama = String(menu.nama || '-').slice(0, 60);
    return [{ text: nama, callback_data: `pilih:${aksi}:${menu.id}` }];
  });
  return balasPesan(ctx, baris.join('\n'), {
    reply_markup: { inline_keyboard: barisTombol },
  });
}

// Alur bersama /habis dan /ada
async function cariDanTawarkan(ctx, argumenMentah, nilai, namaPerintah) {
  const kata = await bacaArgumenWajib(
    ctx,
    argumenMentah,
    `Gunakan: /${namaPerintah} &lt;nama menu&gt;`,
    `/${namaPerintah} matcha`
  );
  if (kata === null) {
    return;
  }

  const hasil = await menuService.cariNama(kata);
  if (!Array.isArray(hasil) || hasil.length === 0) {
    return balasPesan(ctx, `Menu dengan nama "${escapeHtml(kata)}" tidak ditemukan.`);
  }
  if (hasil.length === 1) {
    return tawarkanKonfirmasi(ctx, hasil[0], nilai);
  }
  return tawarkanPilihan(ctx, hasil, nilai, kata);
}

// Handler /habis <nama>
async function tanganiHabis(ctx, argumenMentah) {
  return cariDanTawarkan(ctx, argumenMentah, false, 'habis');
}

// Handler /ada <nama>
async function tanganiAda(ctx, argumenMentah) {
  return cariDanTawarkan(ctx, argumenMentah, true, 'ada');
}

// Callback tombol pilihan menu dari hasil pencarian ganda
async function tanganiPilih(ctx, aksi, idTeks) {
  const nilai = aksi === 'ada' ? true : aksi === 'habis' ? false : null;
  if (nilai === null || !/^\d+$/.test(String(idTeks || ''))) {
    await jawabCallback(ctx, 'Pilihan tidak valid.');
    return balasPesan(ctx, 'Pilihan tidak valid.');
  }

  const id = Number(idTeks);
  if (!Number.isInteger(id) || id <= 0) {
    await jawabCallback(ctx, 'Pilihan tidak valid.');
    return balasPesan(ctx, 'Pilihan tidak valid.');
  }

  const menu = await menuService.ambilBerdasarkanId(id);
  if (!menu) {
    await jawabCallback(ctx, 'Menu tidak ditemukan.');
    return balasPesan(ctx, 'Menu tidak ditemukan.');
  }

  if (Boolean(menu.tersedia) === Boolean(nilai)) {
    await jawabCallback(ctx, `Sudah ${labelStatus(nilai)}.`);
    return balasPesan(
      ctx,
      `Menu "${escapeHtml(menu.nama || '-')}" sudah berstatus ${labelStatus(nilai)}. Tidak ada perubahan.`
    );
  }

  await jawabCallback(ctx, 'Silakan konfirmasi.');
  return tawarkanKonfirmasi(ctx, menu, nilai);
}

// Callback tombol Ya/Batal pada konfirmasi
async function tanganiKonfirmasi(ctx, token, aksi) {
  const item = ambilKonfirmasi(token);
  if (!item) {
    await jawabCallback(ctx, 'Maaf, konfirmasi kedaluwarsa.');
    return balasPesan(ctx, 'Maaf, konfirmasi kedaluwarsa. Silakan ulangi perintah.');
  }

  if (aksi === 'batal') {
    await jawabCallback(ctx, 'Dibatalkan.');
    return balasPesan(ctx, 'Perubahan dibatalkan.');
  }

  if (aksi !== 'ya') {
    await jawabCallback(ctx, 'Pilihan tidak valid.');
    return balasPesan(ctx, 'Pilihan tidak valid.');
  }

  const menu = await menuService.ambilBerdasarkanId(item.menuId);
  if (!menu) {
    await jawabCallback(ctx, 'Menu tidak ditemukan.');
    return balasPesan(ctx, 'Menu tidak ditemukan.');
  }

  if (Boolean(menu.tersedia) === Boolean(item.nilai)) {
    await jawabCallback(ctx, `Sudah ${labelStatus(item.nilai)}.`);
    return balasPesan(
      ctx,
      `Menu "${escapeHtml(menu.nama || '-')}" sudah berstatus ${labelStatus(item.nilai)}. Tidak ada perubahan.`
    );
  }

  const hasil = await menuService.setTersedia(menu.id, item.nilai, { sumber: 'Telegram' });
  if (!hasil) {
    await jawabCallback(ctx, 'Menu tidak ditemukan.');
    return balasPesan(ctx, 'Menu tidak ditemukan.');
  }

  await jawabCallback(ctx, 'Status menu diperbarui.');
  return balasPesan(
    ctx,
    `Menu "${escapeHtml(hasil.nama || item.nama || '-')}" berhasil ditandai ${labelStatus(item.nilai)}.`
  );
}

module.exports = {
  JEDA_KEDALUWARSA_MS,
  MAKS_PILIHAN,
  tanganiHabis,
  tanganiAda,
  tanganiPilih,
  tanganiKonfirmasi,
  resetKonfirmasi,
  jumlahKonfirmasi,
};
