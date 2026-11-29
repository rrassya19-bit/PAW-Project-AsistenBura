// Menguji utils/formatter: format rupiah, rentang harga, dan waktu.
// Mengapa: format harga dipakai di halaman publik dan admin sehingga salah
// format langsung terlihat pengguna.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

// Instance require yang sama dengan kode sumber CommonJS
const requireCjs = createRequire(import.meta.url);
const { formatRupiah, formatRentangHarga, formatWaktu } = requireCjs('../../../utils/formatter');

describe('formatRupiah', function () {
  it('memformat angka ribuan dengan pemisah titik', function () {
    // Arrange & Act
    const hasil = formatRupiah(18000);
    // Assert
    expect(hasil).toBe('Rp 18.000');
  });

  it('memformat nol dan angka desimal', function () {
    expect(formatRupiah(0)).toBe('Rp 0');
    expect(formatRupiah(1500.5)).toContain('Rp');
  });

  it('menerima angka dalam bentuk teks', function () {
    expect(formatRupiah('25000')).toBe('Rp 25.000');
  });
});

describe('formatRentangHarga', function () {
  it('menampilkan rentang bila harga maksimum lebih besar', function () {
    // Arrange & Act
    const hasil = formatRentangHarga(32000, 37000);
    // Assert
    expect(hasil).toBe('Rp 32.000 – Rp 37.000');
  });

  it('menampilkan satu harga bila maksimum sama dengan harga', function () {
    expect(formatRentangHarga(30000, 30000)).toBe('Rp 30.000');
  });

  it('menampilkan satu harga bila maksimum kosong', function () {
    expect(formatRentangHarga(30000, null)).toBe('Rp 30.000');
    expect(formatRentangHarga(30000, undefined)).toBe('Rp 30.000');
  });

  it('menampilkan satu harga bila maksimum lebih kecil', function () {
    expect(formatRentangHarga(30000, 20000)).toBe('Rp 30.000');
  });
});

describe('formatWaktu', function () {
  it('memformat tanggal ke zona Asia/Jakarta dalam bahasa Indonesia', function () {
    // Arrange: 03.30 UTC sama dengan 10.30 WIB
    const tanggal = new Date('2026-01-15T03:30:00Z');
    // Act
    const hasil = formatWaktu(tanggal);
    // Assert
    expect(hasil).toContain('Januari');
    expect(hasil).toContain('2026');
    expect(hasil).toContain('15');
  });
});
