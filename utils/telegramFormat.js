// Utilitas format pesan Telegram: escape HTML, samarkan token, pecah pesan,
// dan penyusun teks notifikasi menu.
// Berkas ini murni fungsi tanpa koneksi jaringan atau akses lingkungan.
const { formatRentangHarga, formatWaktu } = require('./formatter');

// Batas panjang satu pesan Telegram
const BATAS_PESAN = 4096;

// Batas panjang deskripsi yang ditampilkan pada notifikasi perubahan
const BATAS_DESKRIPSI_NOTIFIKASI = 100;

// Pola token bot Telegram: deretan angka, titik dua, lalu karakter token panjang
const POLA_TOKEN = /\d+:[A-Za-z0-9_-]{10,}/g;

// Mengubah nilai dinamis menjadi teks aman untuk parse mode HTML Telegram
function escapeHtml(nilai) {
  if (nilai === null || nilai === undefined) {
    return '';
  }
  return String(nilai)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Menyensor token bot pada teks apa pun agar tidak pernah ikut tercetak di log
function samarkanToken(teks, tokenTambahan) {
  let hasil = typeof teks === 'string' ? teks : String(teks === null || teks === undefined ? '' : teks);
  // Pola umum token Telegram diganti lebih dulu
  hasil = hasil.replace(POLA_TOKEN, '[TOKEN]');
  // Nilai token dari lingkungan juga disamarkan bila bentuknya tidak lazim
  const token = typeof tokenTambahan === 'string' ? tokenTambahan.trim() : '';
  if (token) {
    hasil = hasil.split(token).join('[TOKEN]');
  }
  return hasil;
}

// Mengambil pesan galat yang pendek, satu baris, dan sudah disamarkan
function pesanGalatAman(galat, tokenTambahan) {
  let pesan = '';
  if (typeof galat === 'string') {
    pesan = galat;
  } else if (galat && typeof galat === 'object' && typeof galat.message === 'string') {
    // Hanya properti message yang dibaca; objek galat mentah tidak pernah dicetak
    pesan = galat.message;
  } else if (galat === null || galat === undefined) {
    pesan = 'galat tidak diketahui';
  } else {
    pesan = String(galat);
  }
  // Spasi dan baris baru dirapikan menjadi satu baris log
  pesan = pesan.replace(/\s+/g, ' ').trim();
  if (!pesan) {
    pesan = 'galat tidak diketahui';
  }
  // Sensor dilakukan sebelum pemotongan agar token tidak terpotong sebagian
  pesan = samarkanToken(pesan, tokenTambahan);
  if (pesan.length > 300) {
    pesan = pesan.slice(0, 297) + '...';
  }
  return pesan;
}

// Memotong satu teks agar muat dalam batas pesan; diutamakan pada batas paragraf/baris
function potongPesan(teks, batas) {
  const sumber = typeof teks === 'string' ? teks : String(teks === null || teks === undefined ? '' : teks);
  const limit = Number.isInteger(batas) && batas >= 10 ? batas : BATAS_PESAN;
  if (sumber.length <= limit) {
    return sumber;
  }
  // Ruang untuk tanda elipsis tiga karakter
  const ruang = limit - 3;
  let potongan = sumber.slice(0, ruang);
  const batasParagraf = potongan.lastIndexOf('\n\n');
  if (batasParagraf >= Math.floor(ruang / 2)) {
    potongan = potongan.slice(0, batasParagraf);
  } else {
    const batasBaris = potongan.lastIndexOf('\n');
    if (batasBaris >= Math.floor(ruang / 2)) {
      potongan = potongan.slice(0, batasBaris);
    }
  }
  potongan = potongan.replace(/\s+$/, '');
  return potongan + '...';
}

// Memecah teks panjang menjadi beberapa bagian <= batas, per baris/paragraf
function pecahPesan(teks, batas) {
  const sumber = typeof teks === 'string' ? teks : String(teks === null || teks === undefined ? '' : teks);
  const limit = Number.isInteger(batas) && batas >= 10 ? batas : BATAS_PESAN;
  if (sumber.length <= limit) {
    return [sumber];
  }

  const hasil = [];
  let buffer = '';
  let adaBuffer = false;

  // Menyimpan isi buffer saat ini sebagai satu bagian
  const simpanBuffer = function () {
    if (adaBuffer) {
      hasil.push(buffer);
      buffer = '';
      adaBuffer = false;
    }
  };

  const daftarBaris = sumber.split('\n');
  for (const baris of daftarBaris) {
    if (baris.length > limit) {
      // Baris tunggal yang lebih panjang dari batas dipotong paksa dengan elipsis
      simpanBuffer();
      let sisa = baris;
      while (sisa.length > limit) {
        hasil.push(sisa.slice(0, limit - 3) + '...');
        sisa = sisa.slice(limit - 3);
      }
      buffer = sisa;
      adaBuffer = true;
      continue;
    }

    if (!adaBuffer) {
      buffer = baris;
      adaBuffer = true;
      continue;
    }

    const calon = buffer + '\n' + baris;
    if (calon.length <= limit) {
      buffer = calon;
    } else {
      // Pindah ke bagian baru pada batas baris
      hasil.push(buffer);
      buffer = baris;
      adaBuffer = true;
    }
  }

  if (adaBuffer) {
    hasil.push(buffer);
  }
  return hasil.length > 0 ? hasil : [''];
}

// Mengubah nilai ketersediaan menjadi label pendek berbahasa Indonesia
function labelStatus(tersedia) {
  return tersedia ? 'Tersedia' : 'Habis';
}

// Memotong teks tampilan dengan elipsis; total panjang tidak melebihi batas
function potongTeksTampil(nilai, batas) {
  const teks = String(nilai === null || nilai === undefined ? '' : nilai)
    .replace(/\s+/g, ' ')
    .trim();
  if (!teks) {
    return '-';
  }
  const limit = Number.isInteger(batas) && batas >= 4 ? batas : BATAS_DESKRIPSI_NOTIFIKASI;
  if (teks.length <= limit) {
    return teks;
  }
  return teks.slice(0, limit - 3) + '...';
}

// Memformat waktu notifikasi dengan aman; waktu tidak valid diganti waktu sekarang
function formatWaktuNotifikasi(waktu) {
  let tanggal = waktu instanceof Date ? waktu : waktu ? new Date(waktu) : new Date();
  if (Number.isNaN(tanggal.getTime())) {
    tanggal = new Date();
  }
  return formatWaktu(tanggal);
}

// Menyusun notifikasi penambahan menu baru
function formatMenuBaru(produk, opsi) {
  const data = produk && typeof produk === 'object' ? produk : {};
  const pengaturan = opsi && typeof opsi === 'object' ? opsi : {};
  const sumber = pengaturan.sumber || 'Halaman admin';
  const waktu = formatWaktuNotifikasi(pengaturan.waktu);

  return [
    '<b>MENU BARU DITAMBAHKAN</b>',
    `Nama: ${escapeHtml(data.nama || '-')}`,
    `Kategori: ${escapeHtml(data.kategori || '-')}`,
    `Harga: ${escapeHtml(formatRentangHarga(data.harga, data.hargaMaks))}`,
    `Status: ${labelStatus(data.tersedia)}`,
    `Sumber: ${escapeHtml(sumber)}`,
    `Waktu: ${escapeHtml(waktu)}`,
  ].join('\n');
}

// Menyusun notifikasi perubahan menu; hanya field yang benar-benar berubah ditampilkan
function formatMenuDiubah(lama, baru, opsi) {
  const sebelum = lama && typeof lama === 'object' ? lama : {};
  const sesudah = baru && typeof baru === 'object' ? baru : {};
  const pengaturan = opsi && typeof opsi === 'object' ? opsi : {};
  const sumber = pengaturan.sumber || 'Halaman admin';
  const waktu = formatWaktuNotifikasi(pengaturan.waktu);
  const baris = ['<b>MENU DIUBAH</b>'];

  // Nama selalu ditampilkan sebagai identitas menu; bila berubah tampilkan keduanya
  const namaLama = String(sebelum.nama === null || sebelum.nama === undefined ? '' : sebelum.nama);
  const namaBaru = String(sesudah.nama === null || sesudah.nama === undefined ? '' : sesudah.nama);
  if (namaLama !== namaBaru) {
    baris.push(`Nama: ${escapeHtml(namaLama || '-')} -> ${escapeHtml(namaBaru || '-')}`);
  } else {
    baris.push(`Nama: ${escapeHtml(namaBaru || '-')}`);
  }

  const kategoriLama = String(sebelum.kategori === null || sebelum.kategori === undefined ? '' : sebelum.kategori);
  const kategoriBaru = String(sesudah.kategori === null || sesudah.kategori === undefined ? '' : sesudah.kategori);
  if (kategoriLama !== kategoriBaru) {
    baris.push(`Kategori: ${escapeHtml(kategoriLama || '-')} -> ${escapeHtml(kategoriBaru || '-')}`);
  }

  const hargaLama = formatRentangHarga(sebelum.harga, sebelum.hargaMaks);
  const hargaBaru = formatRentangHarga(sesudah.harga, sesudah.hargaMaks);
  const maksLama =
    sebelum.hargaMaks === null || sebelum.hargaMaks === undefined || sebelum.hargaMaks === ''
      ? null
      : Number(sebelum.hargaMaks);
  const maksBaru =
    sesudah.hargaMaks === null || sesudah.hargaMaks === undefined || sesudah.hargaMaks === ''
      ? null
      : Number(sesudah.hargaMaks);
  if (Number(sebelum.harga) !== Number(sesudah.harga) || maksLama !== maksBaru) {
    baris.push(`Harga: ${escapeHtml(hargaLama)} -> ${escapeHtml(hargaBaru)}`);
  }

  const deskripsiLama = String(sebelum.deskripsi === null || sebelum.deskripsi === undefined ? '' : sebelum.deskripsi);
  const deskripsiBaru = String(sesudah.deskripsi === null || sesudah.deskripsi === undefined ? '' : sesudah.deskripsi);
  if (deskripsiLama !== deskripsiBaru) {
    baris.push(
      `Deskripsi: ${escapeHtml(potongTeksTampil(deskripsiLama, BATAS_DESKRIPSI_NOTIFIKASI))} -> ` +
        escapeHtml(potongTeksTampil(deskripsiBaru, BATAS_DESKRIPSI_NOTIFIKASI))
    );
  }

  const fotoLama = String(sebelum.foto === null || sebelum.foto === undefined ? '' : sebelum.foto);
  const fotoBaru = String(sesudah.foto === null || sesudah.foto === undefined ? '' : sesudah.foto);
  if (fotoLama !== fotoBaru) {
    baris.push(`Foto: ${escapeHtml(fotoLama || '-')} -> ${escapeHtml(fotoBaru || '-')}`);
  }

  if (Boolean(sebelum.tersedia) !== Boolean(sesudah.tersedia)) {
    baris.push(`Status: ${labelStatus(sebelum.tersedia)} -> ${labelStatus(sesudah.tersedia)}`);
  }

  baris.push(`Sumber: ${escapeHtml(sumber)}`);
  baris.push(`Waktu: ${escapeHtml(waktu)}`);
  return baris.join('\n');
}

// Menyusun notifikasi penghapusan menu
function formatMenuDihapus(produk, opsi) {
  const data = produk && typeof produk === 'object' ? produk : {};
  const pengaturan = opsi && typeof opsi === 'object' ? opsi : {};
  const sumber = pengaturan.sumber || 'Halaman admin';
  const waktu = formatWaktuNotifikasi(pengaturan.waktu);

  return [
    '<b>MENU DIHAPUS</b>',
    `Nama: ${escapeHtml(data.nama || '-')}`,
    `Kategori: ${escapeHtml(data.kategori || '-')}`,
    `Harga terakhir: ${escapeHtml(formatRentangHarga(data.harga, data.hargaMaks))}`,
    `Sumber: ${escapeHtml(sumber)}`,
    `Waktu: ${escapeHtml(waktu)}`,
  ].join('\n');
}

module.exports = {
  BATAS_PESAN,
  BATAS_DESKRIPSI_NOTIFIKASI,
  escapeHtml,
  samarkanToken,
  pesanGalatAman,
  potongPesan,
  pecahPesan,
  labelStatus,
  potongTeksTampil,
  formatMenuBaru,
  formatMenuDiubah,
  formatMenuDihapus,
};
