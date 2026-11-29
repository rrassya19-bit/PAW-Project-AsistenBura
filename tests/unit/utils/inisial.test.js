// Menguji utils/inisial: pengambilan maksimal dua huruf awal nama.
// Mengapa: inisial dipakai sebagai placeholder gambar produk.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const { ambilInisial } = requireCjs('../../../utils/inisial');

describe('ambilInisial', function () {
  it('mengambil satu huruf dari satu kata', function () {
    expect(ambilInisial('Magic')).toBe('M');
  });

  it('mengambil huruf awal dua kata pertama', function () {
    expect(ambilInisial('Boring Dirty')).toBe('BD');
  });

  it('mengabaikan kata setelah dua kata pertama', function () {
    expect(ambilInisial('Ready To Drink Now')).toBe('RT');
  });

  it('mengembalikan tanda tanya untuk nama kosong', function () {
    expect(ambilInisial('')).toBe('?');
    expect(ambilInisial('   ')).toBe('?');
  });
});
