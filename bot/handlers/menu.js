// Handler perintah menu bot Telegram: /menu, /harga, /cari, /kategori,
// /termurah, /termahal, /stok, dan /media. Seluruh data dibaca lewat menuService.
const menuService = require('../../services/menuService');
const { formatRentangHarga } = require('../../utils/formatter');
const {
  escapeHtml,
  formatJudul,
  formatHarga,
  formatBaris,
  labelStatus,
  potongTeksTampil,
} = require('../../utils/telegramFormat');
const keamanan = require('./keamanan');
const perintahStatus = require('./status');
const { balasPesan, bacaArgumenWajib, jawabCallback } = require('./bantuan');

// Batas jumlah hasil pencarian yang ditampilkan
const MAKS_HASIL_CARI = 10;
const MAKS_DAFTAR_HABIS = 30;
const MAKS_MEDIA_TERBARU = 3;

// Format harga satu menu dengan util bersama
function teksHarga(menu) {
  return formatHarga(menu.harga, menu.hargaMaks);
}

// Mengambil Chat ID dari callback query untuk pemeriksaan admin
function idChatCallback(ctx) {
  const callback = ctx && ctx.callbackQuery;
  const pesan = callback && callback.message;
  return pesan && pesan.chat ? pesan.chat.id : undefined;
}

// Menyusun satu baris ringkas menu
function barisRingkas(menu, denganKategori) {
  const kategori = denganKategori ? ` (${escapeHtml(menu.kategori || '-')})` : '';
  return `- <b>${escapeHtml(menu.nama || '-')}</b>${kategori}: ${escapeHtml(teksHarga(menu))} (${labelStatus(menu.tersedia)})`;
}

// Menyusun tombol inline kategori dengan callback_data berbasis indeks
// ditambah baris tombol aksi Stok, Status, dan Kembali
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
  barisTombol.push([
    { text: 'Stok', callback_data: 'menu:stok' },
    { text: 'Status', callback_data: 'menu:status' },
    { text: 'Kembali', callback_data: 'menu:kembali' },
  ]);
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
    formatJudul('☕', 'Menu Bura Bura Coffee'),
    `${total} menu · ${daftar.length} kategori`,
  ];
  daftar.forEach(function (item) {
    const adaHarga =
      item.hargaMin !== null &&
      item.hargaMin !== undefined &&
      item.hargaMaks !== null &&
      item.hargaMaks !== undefined;
    const keteranganHarga = adaHarga
      ? escapeHtml(formatRentangHarga(item.hargaMin, item.hargaMaks))
      : '-';
    baris.push('');
    baris.push(
      `${formatJudul('☕', item.kategori || '-')} · ${Number(item.jumlah) || 0} menu`
    );
    baris.push(keteranganHarga);
  });
  baris.push('', '<i>Ketuk kategori di bawah untuk melihat isinya.</i>');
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
    'Gunakan: /menu &lt;kategori&gt;',
    '/menu kopi'
  );
  if (kata === null) {
    return;
  }

  const hasil = await menuService.cariKategori(kata);
  if (!Array.isArray(hasil) || hasil.length === 0) {
    return balasPesan(ctx, `Menu untuk kategori "${escapeHtml(kata)}" tidak ditemukan.`);
  }

  const baris = [
    `${formatJudul('☕', `Menu kategori "${kata}"`)} · ${hasil.length} menu`,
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

// Handler callback tombol /menu: cek admin, jawab callback, lalu tampilkan isi
async function tanganiCallbackMenu(ctx, dataMentah) {
  // Setiap klik tombol wajib melewati pemeriksaan admin di sini
  if (!keamanan.adalahAdmin(idChatCallback(ctx))) {
    await jawabCallback(ctx, keamanan.PESAN_TOLAK_PERINTAH);
    return;
  }

  const data = String(dataMentah === undefined || dataMentah === null ? '' : dataMentah).trim();

  if (data === 'stok') {
    await jawabCallback(ctx, 'Menampilkan ringkasan stok.');
    return tanganiStok(ctx);
  }
  if (data === 'status') {
    await jawabCallback(ctx, 'Menampilkan status bot.');
    return perintahStatus.tanganiStatus(ctx);
  }
  if (data === 'kembali') {
    await jawabCallback(ctx, 'Kembali ke ringkasan menu.');
    return kirimRingkasanMenu(ctx);
  }

  if (!/^\d+$/.test(data)) {
    await jawabCallback(ctx, 'Kategori tidak tersedia.');
    return balasPesan(ctx, 'Kategori tidak tersedia. Silakan buka /menu lagi.');
  }

  const daftar = await menuService.ringkasanKategori();
  const indeks = Number(data);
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
    `${formatJudul('☕', `Menu kategori ${item.kategori}`)} · ${daftarMenu.length} menu`,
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
    'Gunakan: /harga &lt;nama menu&gt;',
    '/harga dirty latte'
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
      formatJudul('☕', menu.nama || '-'),
      '',
      formatBaris('Kategori', menu.kategori || '-'),
      formatBaris('Harga', teksHarga(menu)),
      formatBaris('Status', labelStatus(menu.tersedia)),
      formatBaris('Deskripsi', potongTeksTampil(menu.deskripsi, 300)),
    ];
    return balasPesan(ctx, baris.join('\n'));
  }

  if (hasil.length <= 5) {
    const baris = [
      formatJudul('☕', `Ditemukan ${hasil.length} menu untuk "${kata}"`),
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
    'Gunakan: /cari &lt;kata kunci&gt;',
    '/cari latte'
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
    formatJudul('🔎', `Hasil pencarian "${kata}" · ${hasil.length} hasil`),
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

  const baris = [formatJudul('📋', 'Daftar kategori menu'), ''];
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
      `Jumlah harus bilangan bulat 1 sampai 15.\nGunakan: /${jenis} [jumlah]\nKetik /${jenis} 5`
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
  const baris = [formatJudul('📉', `${daftar.length} menu ${judul}`), ''];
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
    formatJudul('📦', 'Ringkasan stok menu'),
    '',
    formatBaris('Total', total),
    formatBaris('Tersedia', tersedia),
    formatBaris('Habis', habis),
    '',
  ];

  if (habis === 0) {
    baris.push('Semua menu tersedia.');
    return balasPesan(ctx, baris.join('\n'));
  }

  const daftarHabis = await menuService.daftarHabis(MAKS_DAFTAR_HABIS);
  const tampil = Array.isArray(daftarHabis) ? daftarHabis : [];
  baris.push(`${formatJudul('📦', 'Menu habis')} (${habis}):`);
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
    formatJudul('🖼️', 'Ringkasan media'),
    '',
    formatBaris('Foto', foto),
    formatBaris('Video', video),
    formatBaris('Total', total),
    '',
  ];

  const terbaru = await menuService.mediaTerbaru(MAKS_MEDIA_TERBARU);
  const tampil = Array.isArray(terbaru) ? terbaru.slice(0, MAKS_MEDIA_TERBARU) : [];
  if (tampil.length === 0) {
    baris.push('Belum ada media.');
  } else {
    baris.push(formatJudul('🖼️', `${MAKS_MEDIA_TERBARU} media terbaru`));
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
