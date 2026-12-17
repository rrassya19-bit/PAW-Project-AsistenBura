// Menguji penyusun notifikasi menu di utils/telegramFormat.
// Mengapa: notifikasi Telegram wajib HTML aman, hanya memuat field berubah,
// dan memotong deskripsi panjang menjadi 100 karakter.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const format = requireCjs('../../utils/telegramFormat');
const formatter = requireCjs('../../utils/formatter');

const WAKTU = new Date('2026-02-03T04:05:06Z');
const WAKTU_TEKS = formatter.formatWaktu(WAKTU);

const LAMA = {
  id: 1,
  nama: 'Kopi Lama',
  kategori: 'Kopi',
  harga: 25000,
  hargaMaks: null,
  deskripsi: 'Deskripsi lama',
  foto: null,
  tersedia: true,
};

describe('labelStatus dan potongTeksTampil', function () {
  it('mengubah boolean menjadi label status', function () {
    expect(format.labelStatus(true)).toBe('Tersedia');
    expect(format.labelStatus(false)).toBe('Habis');
  });

  it('merapikan spasi, mengembalikan tanda strip, dan memotong dengan elipsis', function () {
    expect(format.potongTeksTampil(null, 20)).toBe('-');
    expect(format.potongTeksTampil('   ', 20)).toBe('-');
    expect(format.potongTeksTampil('  kopi   susu  ', 20)).toBe('kopi susu');
    const panjang = 'a'.repeat(120);
    const hasil = format.potongTeksTampil(panjang, 10);
    expect(hasil).toHaveLength(10);
    expect(hasil.endsWith('...')).toBe(true);
  });
});

describe('formatMenuBaru', function () {
  it('menyusun pesan menu baru lengkap dengan judul, nama tebal, dan sumber italic', function () {
    const teks = format.formatMenuBaru(
      {
        nama: 'Kopi <Baru> & Manis',
        kategori: 'Teh & Kopi',
        harga: 27000,
        hargaMaks: 30000,
        tersedia: false,
      },
      { waktu: WAKTU }
    );
    expect(teks).toContain('✅ <b>Menu Baru</b>');
    expect(teks).toContain('<b>Kopi &lt;Baru&gt; &amp; Manis</b>');
    expect(teks).toContain('Kategori: Teh &amp; Kopi');
    expect(teks).toContain('Harga: Rp 27.000 – Rp 30.000');
    expect(teks).toContain('Status: Habis');
    expect(teks).toContain('<i>Sumber: Halaman admin</i>');
    expect(teks).toContain(`<i>Waktu: ${WAKTU_TEKS}</i>`);
  });

  it('menerima sumber Telegram dan nilai kosong tanpa melempar', function () {
    const teks = format.formatMenuBaru(null, { sumber: 'Telegram', waktu: 'tidak-valid' });
    expect(teks).toContain('<b>-</b>');
    expect(teks).toContain('Kategori: -');
    expect(teks).toContain('Harga: -');
    expect(teks).toContain('Status: Habis');
    expect(teks).toContain('<i>Sumber: Telegram</i>');
    expect(teks).toContain('<i>Waktu: ');
  });
});

describe('formatMenuDiubah', function () {
  it('hanya menampilkan field yang benar-benar berubah dengan format coret dan tebal', function () {
    const teks = format.formatMenuDiubah(
      LAMA,
      { ...LAMA, hargaMaks: 30000, tersedia: false },
      { waktu: WAKTU }
    );
    expect(teks).toContain('✏️ <b>Menu Diubah</b>');
    expect(teks).toContain('<b>Kopi Lama</b>');
    expect(teks).toContain(
      'Harga: <s>Rp 25.000</s> → <b>Rp 25.000 – Rp 30.000</b>'
    );
    expect(teks).toContain('Status: <s>Tersedia</s> → <b>Habis</b>');
    expect(teks).toContain('<i>Sumber: Halaman admin</i>');
    expect(teks).toContain(`<i>Waktu: ${WAKTU_TEKS}</i>`);
    expect(teks).not.toContain('Nama:');
    expect(teks).not.toContain('Kategori:');
    expect(teks).not.toContain('Deskripsi:');
    expect(teks).not.toContain('Foto:');
  });

  it('menampilkan perubahan nama, kategori, deskripsi, dan foto dengan aman', function () {
    const baru = {
      ...LAMA,
      nama: 'Kopi <Baru>',
      kategori: 'Teh & Kopi',
      deskripsi: 'Deskripsi <baru> & enak',
      foto: '/media/menu/foto.png',
    };
    const teks = format.formatMenuDiubah(LAMA, baru, { sumber: 'Telegram', waktu: WAKTU });
    expect(teks).toContain(
      'Nama: <s>Kopi Lama</s> → <b>Kopi &lt;Baru&gt;</b>'
    );
    expect(teks).toContain(
      'Kategori: <s>Kopi</s> → <b>Teh &amp; Kopi</b>'
    );
    expect(teks).toContain(
      'Deskripsi: <s>Deskripsi lama</s> → <b>Deskripsi &lt;baru&gt; &amp; enak</b>'
    );
    expect(teks).toContain('Foto: <s>-</s> → <b>/media/menu/foto.png</b>');
    expect(teks).toContain('<i>Sumber: Telegram</i>');
  });

  it('memotong deskripsi menjadi 100 karakter total termasuk elipsis', function () {
    const lamaPanjang = 'L'.repeat(150);
    const baruPanjang = 'B'.repeat(150);
    const teks = format.formatMenuDiubah(
      { ...LAMA, deskripsi: lamaPanjang },
      { ...LAMA, deskripsi: baruPanjang }
    );
    const potongLama = 'L'.repeat(97) + '...';
    const potongBaru = 'B'.repeat(97) + '...';
    expect(teks).toContain(
      `Deskripsi: <s>${potongLama}</s> → <b>${potongBaru}</b>`
    );
    expect(teks).not.toContain('L'.repeat(101));
    expect(teks).not.toContain('B'.repeat(101));
  });

  it('tanpa perubahan hanya memuat nama tebal, sumber, dan waktu', function () {
    const teks = format.formatMenuDiubah(LAMA, { ...LAMA }, { waktu: WAKTU });
    expect(teks).toContain('<b>Kopi Lama</b>');
    expect(teks).toContain('<i>Sumber: Halaman admin</i>');
    expect(teks).toContain(`<i>Waktu: ${WAKTU_TEKS}</i>`);
    expect(teks).not.toContain('Nama:');
    for (const label of ['Kategori:', 'Harga:', 'Deskripsi:', 'Foto:', 'Status:']) {
      expect(teks).not.toContain(label);
    }
  });

  it('menganggap harga null dan undefined sama sehingga tidak dilaporkan berubah', function () {
    const teks = format.formatMenuDiubah(
      { ...LAMA, harga: null, hargaMaks: null },
      { ...LAMA, harga: null, hargaMaks: undefined },
      { waktu: WAKTU }
    );
    expect(teks).not.toContain('Harga:');
  });

  it('meng-escape sumber dan menangani objek kosong', function () {
    const teks = format.formatMenuDiubah(null, null, {
      sumber: '<admin> & co',
      waktu: WAKTU,
    });
    expect(teks).toContain('<b>-</b>');
    expect(teks).toContain('<i>Sumber: &lt;admin&gt; &amp; co</i>');
  });
});

describe('formatMenuDihapus', function () {
  it('menyusun pesan penghapusan dengan harga terakhir dan escape HTML', function () {
    const teks = format.formatMenuDihapus(
      {
        nama: 'Matcha <Spesial>',
        kategori: 'Non & Coffee',
        harga: 28000,
        hargaMaks: 32000,
      },
      { sumber: 'Halaman admin', waktu: WAKTU }
    );
    expect(teks).toContain('🗑️ <b>Menu Dihapus</b>');
    expect(teks).toContain('<b>Matcha &lt;Spesial&gt;</b>');
    expect(teks).toContain('Kategori: Non &amp; Coffee');
    expect(teks).toContain('Harga terakhir: Rp 28.000 – Rp 32.000');
    expect(teks).toContain('<i>Sumber: Halaman admin</i>');
    expect(teks).toContain(`<i>Waktu: ${WAKTU_TEKS}</i>`);
  });

  it('menerima sumber Telegram dan data kosong', function () {
    const teks = format.formatMenuDihapus(null, { sumber: 'Telegram' });
    expect(teks).toContain('<b>-</b>');
    expect(teks).toContain('Kategori: -');
    expect(teks).toContain('Harga terakhir: -');
    expect(teks).toContain('<i>Sumber: Telegram</i>');
  });
});

describe('formatPertanyaanBelumTerjawab', function () {
  it('menyusun notifikasi dengan pertanyaan maksimal 300 karakter dan waktu', function () {
    const teks = format.formatPertanyaanBelumTerjawab('Kopi <rahasia> & enak?', {
      waktu: WAKTU,
    });
    expect(teks).toContain('❓ <b>Pertanyaan Belum Terjawab</b>');
    expect(teks.toLowerCase()).toContain('belum terjawab');
    expect(teks).toContain('Pertanyaan: Kopi &lt;rahasia&gt; &amp; enak?');
    expect(teks).toContain(`<i>Waktu: ${WAKTU_TEKS}</i>`);
    expect(teks).not.toContain('Catatan:');

    const panjang = 'x'.repeat(400);
    const teksPanjang = format.formatPertanyaanBelumTerjawab(panjang, { waktu: WAKTU });
    expect(teksPanjang).toContain('x'.repeat(297) + '...');
    expect(teksPanjang).not.toContain('x'.repeat(301));
  });

  it('menyebut jumlah pertanyaan yang terlewat pada notifikasi berikutnya', function () {
    const teks = format.formatPertanyaanBelumTerjawab('Ada wifi?', {
      waktu: WAKTU,
      kelebihan: 3,
    });
    expect(teks).toContain(
      '3 pertanyaan belum terjawab sebelumnya tidak dikirim karena batas 5 per jam.'
    );
  });
});

describe('formatLoginGagalBerulang', function () {
  it('menyusun peringatan login gagal berulang tanpa data sensitif', function () {
    const teks = format.formatLoginGagalBerulang({ jumlah: 5, waktu: WAKTU });
    expect(teks).toContain('🚨 <b>Login Admin Gagal Berulang</b>');
    expect(teks).toContain('Terdeteksi <b>5</b> percobaan login gagal dalam 10 menit.');
    expect(teks).toContain(`<i>Waktu: ${WAKTU_TEKS}</i>`);
  });

  it('memakai jumlah bawaan 5 untuk input kosong', function () {
    const teks = format.formatLoginGagalBerulang(null);
    expect(teks).toContain('🚨 <b>Login Admin Gagal Berulang</b>');
    expect(teks).toContain('<b>5</b> percobaan login gagal');
  });
});
