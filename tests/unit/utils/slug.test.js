// Menguji utils/slug: pembuatan slug aman dari nama menu.
// Mengapa: slug dipakai untuk nama berkas foto dan id jangkar kategori.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const { buatSlug } = requireCjs('../../../utils/slug');

describe('buatSlug', function () {
  it('menghilangkan tanda kurung dan spasi pada contoh ketentuan', function () {
    // Arrange & Act & Assert
    expect(buatSlug('Filter (Seasonal)')).toBe('filter-seasonal');
    expect(buatSlug('ESP-19')).toBe('esp-19');
    expect(buatSlug('Ready-To-Drink')).toBe('ready-to-drink');
  });

  it('membuang tanda diakritik pada huruf beraksen', function () {
    expect(buatSlug('Café Crème')).toBe('cafe-creme');
  });

  it('mengubah ampersand menjadi kata dan', function () {
    expect(buatSlug('Kopi & Susu')).toBe('kopi-dan-susu');
  });

  it('merapikan spasi ganda dan strip di ujung', function () {
    expect(buatSlug('  --Hello   World--  ')).toBe('hello-world');
  });

  it('mengembalikan teks kosong bila tidak ada huruf atau angka', function () {
    expect(buatSlug('!!!')).toBe('');
  });
});
