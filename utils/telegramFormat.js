// Utilitas format pesan Telegram: escape HTML, samarkan token, pecah pesan,
// penyusun tampilan bersama, dan penyusun notifikasi admin.
// Berkas ini murni fungsi tanpa koneksi jaringan atau akses lingkungan.
const { formatRentangHarga, formatWaktu } = require('./formatter');

// Batas panjang satu pesan Telegram
const BATAS_PESAN = 4096;

// Batas panjang deskripsi yang ditampilkan pada notifikasi perubahan
const BATAS_DESKRIPSI_NOTIFIKASI = 100;

// Batas panjang pertanyaan yang ditampilkan pada notifikasi chatbot
const BATAS_PERTANYAAN = 300;

// Pola token bot Telegram: deretan angka, titik dua, lalu karakter token panjang
const POLA_TOKEN = /\d+:[A-Za-z0-9_-]{10,}/g;

// Pola penanda bahwa teks memuat tag HTML atau entitas yang tidak boleh terpotong
const POLA_HTML = /<[a-zA-Z/!][^>]*>|&(?:[a-zA-Z]+|#\d+|#x[0-9a-fA-F]+);/;

// Pola pemecahan token HTML: tag utuh, entitas utuh, teks biasa, atau karakter tunggal
const POLA_TOKEN_HTML = /<[^>]*>|&(?:[a-zA-Z]+|#\d+|#x[0-9a-fA-F]+);|[^<&]+|[<&]/g;

// Daftar tag HTML Telegram yang tidak memiliki pasangan penutup
const TAG_TANPA_PENUTUP = new Set(['br']);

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

// Menyusun judul bagian dengan emoji secukupnya dan judul berhuruf tebal
function formatJudul(emoji, teks) {
  const awalan = emoji ? `${emoji} ` : '';
  return `${awalan}<b>${escapeHtml(teks)}</b>`;
}

// Memformat harga menu memakai util formatter yang sudah ada
function formatHarga(harga, hargaMaks) {
  // Harga kosong ditampilkan sebagai tanda strip agar tidak menjadi NaN
  if (harga === null || harga === undefined || harga === '') {
    return '-';
  }
  const angka = Number(harga);
  // Nilai yang bukan angka dianggap tidak memiliki harga
  if (!Number.isFinite(angka)) {
    return '-';
  }
  return formatRentangHarga(angka, hargaMaks);
}

// Menyusun satu baris label dan nilai yang seluruhnya di-escape
function formatBaris(label, nilai) {
  return `${escapeHtml(label)}: ${escapeHtml(nilai)}`;
}

// Menyusun nilai lama yang dicoret dan nilai baru yang ditebalkan
function formatPerubahan(nilaiLama, nilaiBaru) {
  return `<s>${escapeHtml(nilaiLama)}</s> → <b>${escapeHtml(nilaiBaru)}</b>`;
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

// Memeriksa apakah token adalah tag HTML utuh
function adalahTag(token) {
  return (
    typeof token === 'string' &&
    token.length >= 3 &&
    token.startsWith('<') &&
    token.endsWith('>')
  );
}

// Memeriksa apakah token adalah entitas HTML utuh
function adalahEntitas(token) {
  return (
    typeof token === 'string' &&
    token.length >= 3 &&
    token.startsWith('&') &&
    token.endsWith(';')
  );
}

// Mengambil nama tag huruf kecil dari token pembuka atau penutup
function namaTag(token) {
  const cocok = String(token).match(/^<\s*\/?\s*([a-zA-Z][a-zA-Z0-9-]*)/);
  return cocok ? cocok[1].toLowerCase() : '';
}

// Menentukan apakah token adalah tag pembuka yang memerlukan pasangan penutup
function apakahTagPembuka(token) {
  if (!adalahTag(token)) {
    return false;
  }
  if (/^<\s*\//.test(token) || /\/\s*>$/.test(token)) {
    return false;
  }
  const nama = namaTag(token);
  return nama !== '' && !TAG_TANPA_PENUTUP.has(nama);
}

// Memperbarui tumpukan tag terbuka setelah satu token tag dibaca
function perbaruiTumpukan(tumpukan, token) {
  if (!adalahTag(token)) {
    return tumpukan;
  }
  if (apakahTagPembuka(token)) {
    const nama = namaTag(token);
    return tumpukan.concat([
      {
        nama,
        buka: token,
        tutup: `</${nama}>`,
      },
    ]);
  }
  if (/^<\s*\//.test(token)) {
    const nama = namaTag(token);
    for (let i = tumpukan.length - 1; i >= 0; i -= 1) {
      if (tumpukan[i].nama === nama) {
        const salinan = tumpukan.slice();
        salinan.splice(i, 1);
        return salinan;
      }
    }
  }
  return tumpukan;
}

// Menyusun seluruh tag penutup untuk tumpukan tag terbuka
function tutupTumpukan(tumpukan) {
  return tumpukan
    .slice()
    .reverse()
    .map(function (item) {
      return item.tutup;
    })
    .join('');
}

// Menyusun seluruh tag pembuka ulang untuk tumpukan tag terbuka
function bukaTumpukan(tumpukan) {
  return tumpukan
    .map(function (item) {
      return item.buka;
    })
    .join('');
}

// Memecah teks HTML panjang tanpa memotong tag atau entitas dan menutup tag tiap bagian
function pecahPesanHtml(sumber, limit) {
  const hasil = [];
  let buffer = '';
  let tumpukan = [];

  // Isi buffer dianggap nyata bila lebih panjang dari tag pembuka hasil pembukaan ulang
  const adaIsi = function () {
    return buffer.length > bukaTumpukan(tumpukan).length;
  };

  // Menyimpan buffer saat ini sebagai bagian yang sudah ditutup tag-nya
  const flush = function () {
    if (!adaIsi()) {
      return;
    }
    hasil.push(buffer + tutupTumpukan(tumpukan));
    buffer = bukaTumpukan(tumpukan);
  };

  // Menambah teks biasa dengan memotong tepat pada kapasitas yang tersisa
  const tambahTeks = function (teks) {
    let sisa = String(teks);
    while (sisa.length > 0) {
      let ruang = limit - buffer.length - tutupTumpukan(tumpukan).length;
      if (ruang <= 0) {
        if (adaIsi()) {
          flush();
          continue;
        }
        ruang = 1;
      }
      const ambil = sisa.slice(0, ruang);
      buffer += ambil;
      sisa = sisa.slice(ruang);
      if (sisa.length > 0) {
        flush();
      }
    }
  };

  // Menambah entitas utuh tanpa pernah memotongnya di tengah
  const tambahEntitas = function (token) {
    let ruang = limit - buffer.length - tutupTumpukan(tumpukan).length;
    if (token.length > ruang && adaIsi()) {
      flush();
      ruang = limit - buffer.length - tutupTumpukan(tumpukan).length;
    }
    if (token.length <= ruang) {
      buffer += token;
    } else {
      tambahTeks(token);
    }
  };

  // Menambah tag utuh dan memperbarui tumpukan tag yang masih terbuka
  const tambahTag = function (token) {
    let tumpukanBaru = perbaruiTumpukan(tumpukan, token);
    let ukuran =
      buffer.length + token.length + tutupTumpukan(tumpukanBaru).length;
    if (ukuran > limit && adaIsi()) {
      flush();
      tumpukanBaru = perbaruiTumpukan(tumpukan, token);
      ukuran =
        buffer.length + token.length + tutupTumpukan(tumpukanBaru).length;
    }
    buffer += token;
    tumpukan = tumpukanBaru;
  };

  const daftarBaris = sumber.split('\n');
  for (let i = 0; i < daftarBaris.length; i += 1) {
    const baris = daftarBaris[i];
    if (i > 0 && buffer.length > 0) {
      // Utamakan pindah bagian pada batas baris bila baris berikutnya tidak muat
      const perkiraan = buffer.length + 1 + baris.length + tutupTumpukan(tumpukan).length;
      if (perkiraan > limit && adaIsi()) {
        flush();
      }
      tambahTeks('\n');
    }

    const tokenBaris = baris.match(POLA_TOKEN_HTML) || [];
    for (const token of tokenBaris) {
      if (adalahTag(token)) {
        tambahTag(token);
      } else if (adalahEntitas(token)) {
        tambahEntitas(token);
      } else {
        tambahTeks(token);
      }
    }
  }

  if (buffer.length > 0) {
    hasil.push(buffer + tutupTumpukan(tumpukan));
  }
  return hasil.length > 0 ? hasil : [''];
}

// Memecah teks polos lama per baris/paragraf agar perilaku lama tetap sama
function pecahPesanPolos(sumber, limit) {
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

// Memecah teks panjang menjadi beberapa bagian <= batas; HTML dipecah tanpa merusak tag
function pecahPesan(teks, batas) {
  const sumber = typeof teks === 'string' ? teks : String(teks === null || teks === undefined ? '' : teks);
  const limit = Number.isInteger(batas) && batas >= 10 ? batas : BATAS_PESAN;
  if (sumber.length <= limit) {
    return [sumber];
  }
  if (POLA_HTML.test(sumber)) {
    return pecahPesanHtml(sumber, limit);
  }
  return pecahPesanPolos(sumber, limit);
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
    '✅ <b>Menu Baru</b>',
    '',
    `<b>${escapeHtml(data.nama || '-')}</b>`,
    formatBaris('Kategori', data.kategori || '-'),
    formatBaris('Harga', formatHarga(data.harga, data.hargaMaks)),
    formatBaris('Status', labelStatus(data.tersedia)),
    '',
    `<i>${formatBaris('Sumber', sumber)}</i>`,
    `<i>${formatBaris('Waktu', waktu)}</i>`,
  ].join('\n');
}

// Menyusun notifikasi perubahan menu; hanya field yang benar-benar berubah ditampilkan
function formatMenuDiubah(lama, baru, opsi) {
  const sebelum = lama && typeof lama === 'object' ? lama : {};
  const sesudah = baru && typeof baru === 'object' ? baru : {};
  const pengaturan = opsi && typeof opsi === 'object' ? opsi : {};
  const sumber = pengaturan.sumber || 'Halaman admin';
  const waktu = formatWaktuNotifikasi(pengaturan.waktu);
  const baris = ['✏️ <b>Menu Diubah</b>', ''];

  // Nama selalu ditampilkan sebagai identitas; bila berubah tampilkan keduanya
  const namaLama = String(sebelum.nama === null || sebelum.nama === undefined ? '' : sebelum.nama);
  const namaBaru = String(sesudah.nama === null || sesudah.nama === undefined ? '' : sesudah.nama);
  if (namaLama !== namaBaru) {
    baris.push(`Nama: ${formatPerubahan(namaLama || '-', namaBaru || '-')}`);
  } else {
    baris.push(`<b>${escapeHtml(namaBaru || '-')}</b>`);
  }

  const kategoriLama = String(sebelum.kategori === null || sebelum.kategori === undefined ? '' : sebelum.kategori);
  const kategoriBaru = String(sesudah.kategori === null || sesudah.kategori === undefined ? '' : sesudah.kategori);
  if (kategoriLama !== kategoriBaru) {
    baris.push(
      `Kategori: ${formatPerubahan(kategoriLama || '-', kategoriBaru || '-')}`
    );
  }

  const hargaLama = formatHarga(sebelum.harga, sebelum.hargaMaks);
  const hargaBaru = formatHarga(sesudah.harga, sesudah.hargaMaks);
  if (hargaLama !== hargaBaru) {
    baris.push(`Harga: ${formatPerubahan(hargaLama, hargaBaru)}`);
  }

  const deskripsiLama = String(sebelum.deskripsi === null || sebelum.deskripsi === undefined ? '' : sebelum.deskripsi);
  const deskripsiBaru = String(sesudah.deskripsi === null || sesudah.deskripsi === undefined ? '' : sesudah.deskripsi);
  if (deskripsiLama !== deskripsiBaru) {
    baris.push(
      'Deskripsi: ' +
        formatPerubahan(
          potongTeksTampil(deskripsiLama, BATAS_DESKRIPSI_NOTIFIKASI),
          potongTeksTampil(deskripsiBaru, BATAS_DESKRIPSI_NOTIFIKASI)
        )
    );
  }

  const fotoLama = String(sebelum.foto === null || sebelum.foto === undefined ? '' : sebelum.foto);
  const fotoBaru = String(sesudah.foto === null || sesudah.foto === undefined ? '' : sesudah.foto);
  if (fotoLama !== fotoBaru) {
    baris.push(`Foto: ${formatPerubahan(fotoLama || '-', fotoBaru || '-')}`);
  }

  if (Boolean(sebelum.tersedia) !== Boolean(sesudah.tersedia)) {
    baris.push(
      `Status: ${formatPerubahan(labelStatus(sebelum.tersedia), labelStatus(sesudah.tersedia))}`
    );
  }

  baris.push('', `<i>${formatBaris('Sumber', sumber)}</i>`, `<i>${formatBaris('Waktu', waktu)}</i>`);
  return baris.join('\n');
}

// Menyusun notifikasi penghapusan menu
function formatMenuDihapus(produk, opsi) {
  const data = produk && typeof produk === 'object' ? produk : {};
  const pengaturan = opsi && typeof opsi === 'object' ? opsi : {};
  const sumber = pengaturan.sumber || 'Halaman admin';
  const waktu = formatWaktuNotifikasi(pengaturan.waktu);

  return [
    '🗑️ <b>Menu Dihapus</b>',
    '',
    `<b>${escapeHtml(data.nama || '-')}</b>`,
    formatBaris('Kategori', data.kategori || '-'),
    formatBaris('Harga terakhir', formatHarga(data.harga, data.hargaMaks)),
    '',
    `<i>${formatBaris('Sumber', sumber)}</i>`,
    `<i>${formatBaris('Waktu', waktu)}</i>`,
  ].join('\n');
}

// Menyusun notifikasi pertanyaan chatbot yang belum terjawab
function formatPertanyaanBelumTerjawab(pesan, opsi) {
  const pengaturan = opsi && typeof opsi === 'object' ? opsi : {};
  const waktu = formatWaktuNotifikasi(pengaturan.waktu);
  const isi = potongTeksTampil(pesan, BATAS_PERTANYAAN);
  const kelebihan = Math.max(0, Math.floor(Number(pengaturan.kelebihan) || 0));
  const baris = [
    '❓ <b>Pertanyaan Belum Terjawab</b>',
    '',
    `Pertanyaan: ${escapeHtml(isi)}`,
    `<i>Waktu: ${escapeHtml(waktu)}</i>`,
  ];
  if (kelebihan > 0) {
    baris.push(
      '',
      `<i>Catatan: ${kelebihan} pertanyaan belum terjawab sebelumnya tidak dikirim karena batas 5 per jam.</i>`
    );
  }
  return baris.join('\n');
}

// Menyusun notifikasi login admin yang gagal berulang dalam periode singkat
function formatLoginGagalBerulang(opsi) {
  const pengaturan = opsi && typeof opsi === 'object' ? opsi : {};
  const jumlah = Math.max(1, Math.floor(Number(pengaturan.jumlah) || 5));
  const waktu = formatWaktuNotifikasi(pengaturan.waktu);
  return [
    '🚨 <b>Login Admin Gagal Berulang</b>',
    '',
    `Terdeteksi <b>${jumlah}</b> percobaan login gagal dalam 10 menit.`,
    '',
    `<i>Waktu: ${escapeHtml(waktu)}</i>`,
  ].join('\n');
}

module.exports = {
  BATAS_PESAN,
  BATAS_DESKRIPSI_NOTIFIKASI,
  BATAS_PERTANYAAN,
  escapeHtml,
  formatJudul,
  formatHarga,
  formatBaris,
  formatPerubahan,
  samarkanToken,
  pesanGalatAman,
  potongPesan,
  pecahPesan,
  labelStatus,
  potongTeksTampil,
  formatWaktuNotifikasi,
  formatMenuBaru,
  formatMenuDiubah,
  formatMenuDihapus,
  formatPertanyaanBelumTerjawab,
  formatLoginGagalBerulang,
};
