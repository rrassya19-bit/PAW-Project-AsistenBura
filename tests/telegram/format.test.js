// Menguji utils/telegramFormat: escape HTML, sensor token, dan pemecahan pesan.
// Mengapa: nilai dinamis dan token tidak boleh merusak HTML atau bocor ke log.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const format = requireCjs('../../utils/telegramFormat');

const TOKEN_PALSU = '000000:TOKEN_PALSU_UNTUK_TES';

describe('escapeHtml', function () {
  it('mengubah ampersand, kurang dari, dan lebih dari', function () {
    expect(format.escapeHtml('Kopi & <Teh> > 0')).toBe('Kopi &amp; &lt;Teh&gt; &gt; 0');
  });

  it('menerima angka dan menangani nilai kosong', function () {
    expect(format.escapeHtml(18000)).toBe('18000');
    expect(format.escapeHtml(null)).toBe('');
    expect(format.escapeHtml(undefined)).toBe('');
  });

  it('tidak mengubah tanda kutip karena tidak wajib pada HTML Telegram', function () {
    expect(format.escapeHtml('"Espresso"')).toBe('"Espresso"');
  });
});

describe('samarkanToken', function () {
  it('menyamarkan token berpola angka:karakter panjang', function () {
    const teks = `Gagal memanggil https://api.telegram.org/bot${TOKEN_PALSU}/getMe`;
    const hasil = format.samarkanToken(teks);
    expect(hasil).not.toContain(TOKEN_PALSU);
    expect(hasil).toContain('[TOKEN]');
  });

  it('menyamarkan beberapa token sekaligus', function () {
    const teks = '123456:ABCDEFGHIJKLMNOP dan 987654:ZYXWVUTSRQPONMLK';
    const hasil = format.samarkanToken(teks);
    expect(hasil).toBe('[TOKEN] dan [TOKEN]');
  });

  it('menyamarkan nilai token tambahan yang bentuknya tidak lazim', function () {
    const hasil = format.samarkanToken('nilai rahasia pendek: abc', 'abc');
    expect(hasil).toBe('nilai rahasia pendek: [TOKEN]');
  });

  it('mengembalikan teks kosong dengan aman', function () {
    expect(format.samarkanToken(null)).toBe('');
    expect(format.samarkanToken(undefined)).toBe('');
  });
});

describe('pesanGalatAman', function () {
  it('mengambil message galat, menyamarkan token, dan tanpa baris baru', function () {
    const galat = new Error(`request gagal ke bot${TOKEN_PALSU}\nbaris kedua`);
    const hasil = format.pesanGalatAman(galat);
    expect(hasil).not.toContain(TOKEN_PALSU);
    expect(hasil).not.toContain('\n');
    expect(hasil).toContain('[TOKEN]');
    expect(hasil).not.toContain(' at ');
  });

  it('membatasi panjang pesan galat', function () {
    const hasil = format.pesanGalatAman('x'.repeat(500));
    expect(hasil.length).toBeLessThanOrEqual(300);
    expect(hasil.endsWith('...')).toBe(true);
  });

  it('tidak meneruskan objek mentah dan menangani nilai kosong', function () {
    const objek = { rahasia: TOKEN_PALSU };
    const hasil = format.pesanGalatAman(objek);
    expect(hasil).toBe('[object Object]');
    expect(format.pesanGalatAman(null)).toBe('galat tidak diketahui');
    expect(format.pesanGalatAman(new Error('   '))).toBe('galat tidak diketahui');
  });
});

describe('potongPesan', function () {
  it('mengembalikan teks apa adanya bila muat', function () {
    expect(format.potongPesan('halo', 100)).toBe('halo');
  });

  it('memotong pada batas paragraf dan menambah elipsis', function () {
    const paragraf1 = 'a'.repeat(60);
    const paragraf2 = 'b'.repeat(60);
    const hasil = format.potongPesan(paragraf1 + '\n\n' + paragraf2, 100);
    expect(hasil.length).toBeLessThanOrEqual(100);
    expect(hasil.endsWith('...')).toBe(true);
    expect(hasil.startsWith(paragraf1)).toBe(true);
    expect(hasil).not.toContain('b');
  });

  it('memotong paksa teks tanpa baris baru', function () {
    const hasil = format.potongPesan('x'.repeat(80), 50);
    expect(hasil.length).toBeLessThanOrEqual(50);
    expect(hasil.endsWith('...')).toBe(true);
  });
});

describe('pecahPesan', function () {
  it('mengembalikan satu bagian untuk pesan pendek', function () {
    expect(format.pecahPesan('halo')).toEqual(['halo']);
  });

  it('memecah pada batas baris tanpa melewati batas', function () {
    const baris = [];
    for (let i = 0; i < 12; i += 1) {
      baris.push(`baris ${i} ${'x'.repeat(20)}`);
    }
    const bagian = format.pecahPesan(baris.join('\n'), 100);
    expect(bagian.length).toBeGreaterThan(1);
    for (const potongan of bagian) {
      expect(potongan.length).toBeLessThanOrEqual(100);
    }
    expect(bagian.join('\n')).toBe(baris.join('\n'));
  });

  it('memotong baris tunggal yang sangat panjang dengan elipsis', function () {
    const bagian = format.pecahPesan('a'.repeat(120), 50);
    expect(bagian.length).toBe(3);
    for (const potongan of bagian) {
      expect(potongan.length).toBeLessThanOrEqual(50);
    }
    expect(bagian[0].endsWith('...')).toBe(true);
    expect(bagian[1].endsWith('...')).toBe(true);
    expect(bagian[2].endsWith('...')).toBe(false);
  });

  it('memakai batas bawaan 4096 untuk teks pendek', function () {
    expect(format.BATAS_PESAN).toBe(4096);
    expect(format.pecahPesan('pendek', 5)).toEqual(['pendek']);
  });
});
