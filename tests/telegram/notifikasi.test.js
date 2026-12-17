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
  it('menyusun pesan menu baru lengkap dengan rentang harga dan sumber bawaan', function () {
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
    expect(teks).toContain('<b>MENU BARU DITAMBAHKAN</b>');
    expect(teks).toContain('Nama: Kopi &lt;Baru&gt; &amp; Manis');
    expect(teks).toContain('Kategori: Teh &amp; Kopi');
    expect(teks).toContain('Harga: Rp 27.000 – Rp 30.000');
    expect(teks).toContain('Status: Habis');
    expect(teks).toContain('Sumber: Halaman admin');
    expect(teks).toContain(`Waktu: ${WAKTU_TEKS}`);
  });

  it('menerima sumber Telegram dan nilai kosong tanpa melempar', function () {
    const teks = format.formatMenuBaru(null, { sumber: 'Telegram', waktu: 'tidak-valid' });
    expect(teks).toContain('Nama: -');
    expect(teks).toContain('Kategori: -');
    expect(teks).toContain('Status: Habis');
    expect(teks).toContain('Sumber: Telegram');
    expect(teks).toContain('Waktu: ');
  });
});

describe('formatMenuDiubah', function () {
  it('hanya menampilkan field yang benar-benar berubah', function () {
    const teks = format.formatMenuDiubah(
      LAMA,
      { ...LAMA, hargaMaks: 30000, tersedia: false },
      { waktu: WAKTU }
    );
    expect(teks).toContain('<b>MENU DIUBAH</b>');
    expect(teks).toContain('Nama: Kopi Lama');
    expect(teks).toContain('Harga: Rp 25.000 -> Rp 25.000 – Rp 30.000');
    expect(teks).toContain('Status: Tersedia -> Habis');
    expect(teks).toContain('Sumber: Halaman admin');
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
    expect(teks).toContain('Nama: Kopi Lama -> Kopi &lt;Baru&gt;');
    expect(teks).toContain('Kategori: Kopi -> Teh &amp; Kopi');
    expect(teks).toContain('Deskripsi: Deskripsi lama -> Deskripsi &lt;baru&gt; &amp; enak');
    expect(teks).toContain('Foto: - -> /media/menu/foto.png');
    expect(teks).toContain('Sumber: Telegram');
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
    expect(teks).toContain('Deskripsi: ' + potongLama + ' -> ' + potongBaru);
    expect(teks).not.toContain('L'.repeat(101));
    expect(teks).not.toContain('B'.repeat(101));
  });

  it('tanpa perubahan hanya memuat nama, sumber, dan waktu', function () {
    const teks = format.formatMenuDiubah(LAMA, { ...LAMA }, { waktu: WAKTU });
    expect(teks).toContain('Nama: Kopi Lama');
    expect(teks).toContain('Sumber: Halaman admin');
    expect(teks).toContain(`Waktu: ${WAKTU_TEKS}`);
    for (const label of ['Kategori:', 'Harga:', 'Deskripsi:', 'Foto:', 'Status:']) {
      expect(teks).not.toContain(label);
    }
  });

  it('meng-escape sumber dan menangani objek kosong', function () {
    const teks = format.formatMenuDiubah(null, null, {
      sumber: '<admin> & co',
      waktu: WAKTU,
    });
    expect(teks).toContain('Nama: -');
    expect(teks).toContain('Sumber: &lt;admin&gt; &amp; co');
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
    expect(teks).toContain('<b>MENU DIHAPUS</b>');
    expect(teks).toContain('Nama: Matcha &lt;Spesial&gt;');
    expect(teks).toContain('Kategori: Non &amp; Coffee');
    expect(teks).toContain('Harga terakhir: Rp 28.000 – Rp 32.000');
    expect(teks).toContain('Sumber: Halaman admin');
    expect(teks).toContain(`Waktu: ${WAKTU_TEKS}`);
  });

  it('menerima sumber Telegram dan data kosong', function () {
    const teks = format.formatMenuDihapus(null, { sumber: 'Telegram' });
    expect(teks).toContain('Nama: -');
    expect(teks).toContain('Kategori: -');
    expect(teks).toContain('Harga terakhir: Rp');
    expect(teks).toContain('Sumber: Telegram');
  });
});
