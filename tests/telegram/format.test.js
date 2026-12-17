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

describe('formatJudul, formatHarga, formatBaris, dan formatPerubahan', function () {
  it('formatJudul menambahkan emoji dan menebalkan teks yang di-escape', function () {
    expect(format.formatJudul('☕', 'Menu <Kopi> & Teh')).toBe(
      '☕ <b>Menu &lt;Kopi&gt; &amp; Teh</b>'
    );
    expect(format.formatJudul('', 'Polos')).toBe('<b>Polos</b>');
    expect(format.formatJudul(null, 'Tanpa Emoji')).toBe('<b>Tanpa Emoji</b>');
  });

  it('formatHarga memakai format rupiah dan rentang untuk nilai valid', function () {
    expect(format.formatHarga(25000)).toBe('Rp 25.000');
    expect(format.formatHarga(25000, 30000)).toBe('Rp 25.000 – Rp 30.000');
    expect(format.formatHarga('25000', '30000')).toBe('Rp 25.000 – Rp 30.000');
    expect(format.formatHarga(0)).toBe('Rp 0');
  });

  it('formatHarga menampilkan strip untuk nilai kosong atau bukan angka', function () {
    for (const nilai of [null, undefined, '', 'abc', NaN]) {
      expect(format.formatHarga(nilai)).toBe('-');
    }
    expect(format.formatHarga(null, 30000)).toBe('-');
    expect(format.formatHarga(undefined, 30000)).toBe('-');
  });

  it('formatBaris meng-escape label dan nilai serta menerima nilai kosong', function () {
    expect(format.formatBaris('Nama', 'Kopi <Panas> & Manis')).toBe(
      'Nama: Kopi &lt;Panas&gt; &amp; Manis'
    );
    expect(format.formatBaris('Catatan', null)).toBe('Catatan: ');
    expect(format.formatBaris('<Label>', 'Isi')).toBe('&lt;Label&gt;: Isi');
  });

  it('formatPerubahan mencoret nilai lama dan menebalkan nilai baru yang aman', function () {
    expect(format.formatPerubahan('Lama & <x>', 'Baru > y')).toBe(
      '<s>Lama &amp; &lt;x&gt;</s> → <b>Baru &gt; y</b>'
    );
    expect(format.formatPerubahan(null, undefined)).toBe('<s></s> → <b></b>');
  });
});

describe('pecahPesan untuk teks HTML', function () {
  function bersihkanTag(teks) {
    return teks.replace(/<\/?[a-zA-Z][^>]*>/g, '');
  }

  it('membungkus ulang tag tebal pada setiap bagian dan menjaga batas', function () {
    const isi = 'a'.repeat(90);
    const bagian = format.pecahPesan(`<b>${isi}</b>`, 50);
    expect(bagian.length).toBeGreaterThan(1);
    for (const potongan of bagian) {
      expect(potongan.length).toBeLessThanOrEqual(50);
      expect(potongan.startsWith('<b>')).toBe(true);
      expect(potongan.endsWith('</b>')).toBe(true);
    }
    expect(bagian.map(bersihkanTag).join('')).toBe(isi);
  });

  it('menutup dan membuka ulang tag bertingkat secara berurutan', function () {
    const isi = 'b'.repeat(80);
    const bagian = format.pecahPesan(`<b><i>${isi}</i></b>`, 40);
    expect(bagian.length).toBeGreaterThan(1);
    for (const potongan of bagian) {
      expect(potongan.length).toBeLessThanOrEqual(40);
      expect(potongan.startsWith('<b><i>')).toBe(true);
      expect(potongan.endsWith('</i></b>')).toBe(true);
      expect(potongan.indexOf('</i>')).toBeLessThan(potongan.indexOf('</b>'));
    }
    expect(bagian.map(bersihkanTag).join('')).toBe(isi);
  });

  it('tidak memotong entitas HTML di tengah', function () {
    const isi = 'Kopi &amp; Teh &lt;Panas&gt; ';
    const panjang = isi.repeat(8);
    const bagian = format.pecahPesan(panjang, 40);
    expect(bagian.length).toBeGreaterThan(1);
    for (const potongan of bagian) {
      expect(potongan.length).toBeLessThanOrEqual(40);
      expect(potongan.replace(/&(?:amp|lt|gt);/g, '')).not.toContain('&');
    }
    expect(bagian.join('')).toBe(panjang);
  });

  it('memecah pada batas baris tanpa memotong tag dan tetap seimbang', function () {
    const baris = [];
    for (let i = 0; i < 8; i += 1) {
      baris.push(`<b>Baris ${i}</b> ${'x'.repeat(12)}`);
    }
    const sumber = baris.join('\n');
    const bagian = format.pecahPesan(sumber, 50);
    expect(bagian.length).toBeGreaterThan(1);
    for (const potongan of bagian) {
      expect(potongan.length).toBeLessThanOrEqual(50);
      expect((potongan.match(/<b>/g) || []).length).toBe(
        (potongan.match(/<\/b>/g) || []).length
      );
    }
    expect(bagian.join('')).toBe(sumber);
  });

  it('tidak mengubah teks HTML yang muat dalam satu bagian', function () {
    const pendek = '<b>Halo &amp; selamat datang</b>';
    expect(format.pecahPesan(pendek, 100)).toEqual([pendek]);
  });

  it('perilaku teks polos tanpa HTML tetap seperti sebelumnya', function () {
    const bagian = format.pecahPesan('a'.repeat(120), 50);
    expect(bagian.length).toBe(3);
    for (const potongan of bagian) {
      expect(potongan.length).toBeLessThanOrEqual(50);
    }
    expect(bagian[0].endsWith('...')).toBe(true);
    expect(bagian[2].endsWith('...')).toBe(false);
  });
});
