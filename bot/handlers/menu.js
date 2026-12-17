// Handler perintah menu bot Telegram: /menu, /harga, /cari, /kategori,
// /termurah, /termahal, /stok, dan /media. Seluruh data dibaca lewat menuService.
const menuService = require('../../services/menuService');
const { formatRentangHarga } = require('../../utils/formatter');
const {
  escapeHtml,
  labelStatus,
  potongTeksTampil,
} = require('../../utils/telegramFormat');
const { balasPesan, bacaArgumenWajib, jawabCallback } = require('./bantuan');

// Batas jumlah hasil pencarian yang ditampilkan
const MAKS_HASIL_CARI = 10;
const MAKS_DAFTAR_HABIS = 30;
const MAKS_MEDIA_TERBARU = 3;

// Format harga satu menu dengan aman
function teksHarga(menu) {
  return formatRentangHarga(menu.harga, menu.hargaMaks);
}

// Menyusun satu baris ringkas menu
function barisRingkas(menu, denganKategori) {
  const kategori = denganKategori ? ` (${escapeHtml(menu.kategori || '-')})` : '';
  return `- <b>${escapeHtml(menu.nama || '-')}</b>${kategori}: ${escapeHtml(teksHarga(menu))} (${labelStatus(menu.tersedia)})`;
}

// Menyusun tombol inline kategori dengan callback_data berbasis indeks
function tombolKategoriInline(daftar) {
  const barisTombol = [];
  let barisSekarang = [];
  daftar.forEach(function (item, indeks) {
    barisSekarang.push({
      text: `${item.kategori} (${item.jumlah})`,
      callback_data: `menu:${indeks}`,
    });
    if (barisSekarang.length === 2) {
      barisTombol.push(barisSekarang);
      barisSekarang = [];
    }
  });
  if (barisSekarang.length > 0) {
    barisTombol.push(barisSekarang);
  }
  return { inline_keyboard: barisTombol };
}

// /menu tanpa argumen: ringkasan kategori dan tombol pilihan
async function kirimRingkasanMenu(ctx) {
  const daftar = await menuService.ringkasanKategori();
  if (!Array.isArray(daftar) || daftar.length === 0) {
    return balasPesan(ctx, 'Belum ada data menu.');
  }

  const total = daftar.reduce(function (jumlah, item) {
    return jumlah + (Number(item.jumlah) || 0);
  }, 0);
  const baris = [
    '<b>Ringkasan Menu Bura Bura Coffee</b>',
    `Total: ${total} menu dalam ${daftar.length} kategori`,
    '',
  ];
  daftar.forEach(function (item, indeks) {
    const adaHarga =
      item.hargaMin !== null &&
      item.hargaMin !== undefined &&
      item.hargaMaks !== null &&
      item.hargaMaks !== undefined;
    const keteranganHarga = adaHarga
      ? ` (${escapeHtml(formatRentangHarga(item.hargaMin, item.hargaMaks))})`
      : '';
    baris.push(
      `${indeks + 1}. ${escapeHtml(item.kategori || '-')} - ${Number(item.jumlah) || 0} menu${keteranganHarga}`
    );
  });
  baris.push('', 'Pilih kategori pada tombol di bawah ini:');
  return balasPesan(ctx, baris.join('\n'), {
    reply_markup: tombolKategoriInline(daftar),
  });
}

// /menu <kategori>: daftar menu pada kategori yang cocok sebagian
async function kirimMenuKategori(ctx, argumenMentah) {
  if (!argumenMentah) {
    return kirimRingkasanMenu(ctx);
  }

  const kata = await bacaArgumenWajib(
    ctx,
    argumenMentah,
    'Gunakan: /menu &lt;kategori&gt;'
  );
  if (kata === null) {
    return;
  }

  const hasil = await menuService.cariKategori(kata);
  if (!Array.isArray(hasil) || hasil.length === 0) {
    return balasPesan(ctx, `Menu untuk kategori "${escapeHtml(kata)}" tidak ditemukan.`);
  }

  const baris = [
    `<b>Menu kategori "${escapeHtml(kata)}"</b> (${hasil.length})`,
    '',
  ];
  hasil.forEach(function (menu) {
    baris.push(barisRingkas(menu, true));
  });
  return balasPesan(ctx, baris.join('\n'));
}

// Handler /menu
async function tanganiMenu(ctx, argumenMentah) {
  return kirimMenuKategori(ctx, argumenMentah || '');
}

// Handler callback tombol kategori /menu
async function tanganiCallbackMenu(ctx, indeksTeks) {
  if (!/^\d+$/.test(String(indeksTeks || ''))) {
    await jawabCallback(ctx, 'Kategori tidak tersedia.');
    return balasPesan(ctx, 'Kategori tidak tersedia. Silakan buka /menu lagi.');
  }

  const daftar = await menuService.ringkasanKategori();
  const indeks = Number(indeksTeks);
  if (!Array.isArray(daftar) || !daftar[indeks]) {
    await jawabCallback(ctx, 'Kategori tidak tersedia.');
    return balasPesan(ctx, 'Kategori tidak tersedia. Silakan buka /menu lagi.');
  }

  const item = daftar[indeks];
  const daftarMenu = await menuService.menuKategoriTepat(item.kategori);
  await jawabCallback(ctx, `Menampilkan kategori ${String(item.kategori).slice(0, 40)}.`);

  if (!Array.isArray(daftarMenu) || daftarMenu.length === 0) {
    return balasPesan(ctx, `Kategori "${escapeHtml(item.kategori)}" belum memiliki menu.`);
  }

  const baris = [
    `<b>Menu kategori ${escapeHtml(item.kategori)}</b> (${daftarMenu.length})`,
    '',
  ];
  daftarMenu.forEach(function (menu) {
    baris.push(barisRingkas(menu, false));
  });
  return balasPesan(ctx, baris.join('\n'));
}

// /harga <nama>: detail untuk satu hasil, daftar singkat untuk 2-5, minta lebih spesifik bila banyak
async function tanganiHarga(ctx, argumenMentah) {
  const kata = await bacaArgumenWajib(
    ctx,
    argumenMentah,
    'Gunakan: /harga &lt;nama menu&gt;'
  );
  if (kata === null) {
    return;
  }

  const hasil = await menuService.cariNama(kata);
  if (!Array.isArray(hasil) || hasil.length === 0) {
    return balasPesan(ctx, `Menu dengan nama "${escapeHtml(kata)}" tidak ditemukan.`);
  }

  if (hasil.length === 1) {
    const menu = hasil[0];
    const baris = [
      `<b>${escapeHtml(menu.nama || '-')}</b>`,
      `Kategori: ${escapeHtml(menu.kategori || '-')}`,
      `Harga: ${escapeHtml(teksHarga(menu))}`,
      `Status: ${labelStatus(menu.tersedia)}`,
      `Deskripsi: ${escapeHtml(potongTeksTampil(menu.deskripsi, 300))}`,
    ];
    return balasPesan(ctx, baris.join('\n'));
  }

  if (hasil.length <= 5) {
    const baris = [
      `<b>Ditemukan ${hasil.length} menu untuk "${escapeHtml(kata)}"</b>`,
      '',
    ];
    hasil.forEach(function (menu) {
      baris.push(`${escapeHtml(menu.nama || '-')}: ${escapeHtml(teksHarga(menu))} (${labelStatus(menu.tersedia)})`);
    });
    return balasPesan(ctx, baris.join('\n'));
  }

  return balasPesan(
    ctx,
    `Ditemukan ${hasil.length} menu untuk "${escapeHtml(kata)}". ` +
      'Silakan gunakan nama yang lebih spesifik.'
  );
}

// /cari <kata>: cari nama dan deskripsi, tampilkan maksimal 10 hasil
async function tanganiCari(ctx, argumenMentah) {
  const kata = await bacaArgumenWajib(
    ctx,
    argumenMentah,
    'Gunakan: /cari &lt;kata kunci&gt;'
  );
  if (kata === null) {
    return;
  }

  const hasil = await menuService.cariMenu(kata);
  if (!Array.isArray(hasil) || hasil.length === 0) {
    return balasPesan(ctx, `Menu dengan kata kunci "${escapeHtml(kata)}" tidak ditemukan.`);
  }

  const tampil = hasil.slice(0, MAKS_HASIL_CARI);
  const baris = [
    `<b>Hasil pencarian "${escapeHtml(kata)}"</b> (${hasil.length})`,
    '',
  ];
  tampil.forEach(function (menu, indeks) {
    baris.push(
      `${indeks + 1}. <b>${escapeHtml(menu.nama || '-')}</b> ` +
        `(${escapeHtml(menu.kategori || '-')}) - ${escapeHtml(teksHarga(menu))} (${labelStatus(menu.tersedia)})`
    );
    baris.push(`   Deskripsi: ${escapeHtml(potongTeksTampil(menu.deskripsi, 200))}`);
  });
  if (hasil.length > MAKS_HASIL_CARI) {
    baris.push('', `Menampilkan ${MAKS_HASIL_CARI} dari ${hasil.length} hasil.`);
  }
  return balasPesan(ctx, baris.join('\n'));
}

// /kategori: daftar kategori beserta jumlah menu
async function tanganiKategori(ctx) {
  const daftar = await menuService.ringkasanKategori();
  if (!Array.isArray(daftar) || daftar.length === 0) {
    return balasPesan(ctx, 'Belum ada kategori menu.');
  }

  const baris = ['<b>Daftar kategori menu</b>', ''];
  daftar.forEach(function (item) {
    baris.push(`- ${escapeHtml(item.kategori || '-')}: ${Number(item.jumlah) || 0} menu`);
  });
  return balasPesan(ctx, baris.join('\n'));
}

// Membaca jumlah opsional 1-15 untuk /termurah dan /termahal
function bacaJumlahOpsional(argumenMentah) {
  const mentah = typeof argumenMentah === 'string' ? argumenMentah.trim() : '';
  if (!mentah) {
    return { ok: true, nilai: 5 };
  }
  const bersih = mentah
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!/^\d+$/.test(bersih)) {
    return { ok: false, nilai: 0 };
  }
  const angka = Number(bersih);
  if (!Number.isInteger(angka) || angka < 1 || angka > 15) {
    return { ok: false, nilai: 0 };
  }
  return { ok: true, nilai: angka };
}

// Menyusun daftar menu termurah atau termahal
async function kirimDaftarHarga(ctx, argumenMentah, jenis) {
  const jumlah = bacaJumlahOpsional(argumenMentah);
  if (!jumlah.ok) {
    return balasPesan(
      ctx,
      `Jumlah harus bilangan bulat 1 sampai 15.\nGunakan: /${jenis} [jumlah]`
    );
  }

  const daftar =
    jenis === 'termurah'
      ? await menuService.termurah(jumlah.nilai)
      : await menuService.termahal(jumlah.nilai);
  if (!Array.isArray(daftar) || daftar.length === 0) {
    return balasPesan(ctx, 'Belum ada data menu.');
  }

  const judul = jenis === 'termurah' ? 'termurah' : 'termahal';
  const baris = [`<b>${daftar.length} menu ${judul}</b>`, ''];
  daftar.forEach(function (menu, indeks) {
    baris.push(
      `${indeks + 1}. <b>${escapeHtml(menu.nama || '-')}</b> - ` +
        `${escapeHtml(teksHarga(menu))} (${escapeHtml(menu.kategori || '-')})`
    );
  });
  return balasPesan(ctx, baris.join('\n'));
}

// Handler /termurah
async function tanganiTermurah(ctx, argumenMentah) {
  return kirimDaftarHarga(ctx, argumenMentah, 'termurah');
}

// Handler /termahal
async function tanganiTermahal(ctx, argumenMentah) {
  return kirimDaftarHarga(ctx, argumenMentah, 'termahal');
}

// /stok: ringkasan ketersediaan dan daftar menu habis maksimal 30
async function tanganiStok(ctx) {
  const ringkasan = await menuService.ringkasanKetersediaan();
  const total = Number(ringkasan && ringkasan.total) || 0;
  const tersedia = Number(ringkasan && ringkasan.tersedia) || 0;
  const habis = Number(ringkasan && ringkasan.habis) || 0;

  if (total === 0) {
    return balasPesan(ctx, 'Belum ada data menu.');
  }

  const baris = [
    '<b>Ringkasan stok menu</b>',
    `Total: ${total}`,
    `Tersedia: ${tersedia}`,
    `Habis: ${habis}`,
    '',
  ];

  if (habis === 0) {
    baris.push('Semua menu tersedia.');
    return balasPesan(ctx, baris.join('\n'));
  }

  const daftarHabis = await menuService.daftarHabis(MAKS_DAFTAR_HABIS);
  const tampil = Array.isArray(daftarHabis) ? daftarHabis : [];
  baris.push(`<b>Menu habis</b> (${habis}):`);
  tampil.forEach(function (menu, indeks) {
    baris.push(
      `${indeks + 1}. ${escapeHtml(menu.nama || '-')} (${escapeHtml(menu.kategori || '-')}) - ` +
        escapeHtml(teksHarga(menu))
    );
  });
  if (tampil.length < habis) {
    baris.push(`... dan ${habis - tampil.length} menu lainnya.`);
  }
  return balasPesan(ctx, baris.join('\n'));
}

// Mengambil nama berkas aman dari path URL tanpa pernah menampilkan path server
function namaBerkasTampil(berkas) {
  let teks = String(berkas === null || berkas === undefined ? '' : berkas);
  teks = teks.split(/[?#]/)[0];
  let bagian = teks.split(/[\\/]/).pop() || '';
  try {
    bagian = decodeURIComponent(bagian);
  } catch (galat) {
    // Nama berkas dengan persen tidak valid ditampilkan apa adanya
  }
  bagian = bagian.split(/[\\/]/).pop() || '';
  bagian = bagian.replace(/[\u0000-\u001F\u007F]/g, '');
  return bagian || '-';
}

// /media: jumlah foto/video dan tiga media terbaru dengan nama berkas aman
async function tanganiMedia(ctx) {
  const ringkasan = await menuService.ringkasanMedia();
  const total = Number(ringkasan && ringkasan.total) || 0;
  const foto = Number(ringkasan && ringkasan.foto) || 0;
  const video = Number(ringkasan && ringkasan.video) || 0;

  const baris = [
    '<b>Ringkasan media</b>',
    `Foto: ${foto}`,
    `Video: ${video}`,
    `Total: ${total}`,
    '',
  ];

  const terbaru = await menuService.mediaTerbaru(MAKS_MEDIA_TERBARU);
  const tampil = Array.isArray(terbaru) ? terbaru.slice(0, MAKS_MEDIA_TERBARU) : [];
  if (tampil.length === 0) {
    baris.push('Belum ada media.');
  } else {
    baris.push(`<b>${MAKS_MEDIA_TERBARU} media terbaru</b>`);
    tampil.forEach(function (item, indeks) {
      baris.push(
        `${indeks + 1}. [${escapeHtml(item.jenis || '-')}] ${escapeHtml(item.judul || '-')} - ` +
          escapeHtml(namaBerkasTampil(item.berkas))
      );
    });
  }
  return balasPesan(ctx, baris.join('\n'));
}

module.exports = {
  MAKS_HASIL_CARI,
  MAKS_DAFTAR_HABIS,
  MAKS_MEDIA_TERBARU,
  namaBerkasTampil,
  bacaJumlahOpsional,
  tanganiMenu,
  tanganiCallbackMenu,
  tanganiHarga,
  tanganiCari,
  tanganiKategori,
  tanganiTermurah,
  tanganiTermahal,
  tanganiStok,
  tanganiMedia,
};
