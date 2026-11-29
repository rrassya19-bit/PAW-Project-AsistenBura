// Menguji utils/kelompokKategori: pengelompokan produk per kategori.
// Mengapa: urutan dan id jangkar kategori dipakai navigasi menu di beranda.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const { kelompokkanProduk } = requireCjs('../../../utils/kelompokKategori');

describe('kelompokkanProduk', function () {
  it('mengelompokkan produk sesuai urutan kemunculan kategori', function () {
    // Arrange
    const daftar = [
      { id: 1, nama: 'A', kategori: 'Kopi' },
      { id: 2, nama: 'B', kategori: 'Non Coffee' },
      { id: 3, nama: 'C', kategori: 'Kopi' },
    ];
    // Act
    const hasil = kelompokkanProduk(daftar);
    // Assert
    expect(hasil.map((item) => item.nama)).toEqual(['Kopi', 'Non Coffee']);
    expect(hasil[0].produk.map((item) => item.id)).toEqual([1, 3]);
    expect(hasil[0].jumlah).toBe(2);
    expect(hasil[1].jumlah).toBe(1);
  });

  it('membuat id jangkar dan nomor urut dua digit', function () {
    // Arrange
    const daftar = [{ id: 1, nama: 'A', kategori: 'Espresso & Filter' }];
    // Act
    const hasil = kelompokkanProduk(daftar);
    // Assert
    expect(hasil[0].id).toBe('kategori-espresso-filter-1');
    expect(hasil[0].nomor).toBe('01');
  });

  it('mengembalikan daftar kosong untuk masukan kosong', function () {
    expect(kelompokkanProduk([])).toEqual([]);
  });

  it('tetap mengelompokkan produk tanpa kategori', function () {
    // Arrange
    const daftar = [{ id: 1, nama: 'A' }];
    // Act
    const hasil = kelompokkanProduk(daftar);
    // Assert
    expect(hasil).toHaveLength(1);
    expect(hasil[0].produk).toHaveLength(1);
    expect(hasil[0].jumlah).toBe(1);
  });
});
