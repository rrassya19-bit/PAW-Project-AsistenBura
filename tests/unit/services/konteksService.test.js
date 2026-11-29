// Menguji services/konteksService: penyusunan konteks dari model dan cache.
// Mengapa: konteks adalah satu-satunya sumber kebenaran chatbot; salah format
// membuat harga dan ketersediaan menu salah dibaca model.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const konteksService = requireCjs('../../../services/konteksService');
const produkModel = requireCjs('../../../models/produkModel');
const mediaModel = requireCjs('../../../models/mediaModel');

// Data model tiruan untuk seluruh test
const produkTiruan = [
  {
    id: 2,
    nama: 'Magic',
    kategori: 'Espresso',
    harga: 32000,
    hargaMaks: 37000,
    deskripsi: 'Ristretto &  Milk',
    tersedia: true,
  },
  {
    id: 3,
    nama: 'Matcha',
    kategori: 'Non Coffee',
    harga: 28000,
    hargaMaks: null,
    deskripsi: '',
    tersedia: false,
  },
];

const mediaTiruan = [{ jenis: 'foto' }, { jenis: 'foto' }, { jenis: 'video' }];

beforeEach(function () {
  konteksService.kosongkanCache();
  vi.spyOn(produkModel, 'ambilSemua').mockResolvedValue(produkTiruan);
  vi.spyOn(mediaModel, 'ambilSemua').mockResolvedValue(mediaTiruan);
});

afterEach(function () {
  konteksService.kosongkanCache();
});

describe('bangunKonteks', function () {
  it('menyusun baris menu dengan harga, ketersediaan, dan deskripsi', async function () {
    // Act
    const konteks = await konteksService.bangunKonteks();
    // Assert
    expect(konteks.teks).toContain(
      '[id=2] Magic | kategori: Espresso | harga: 32000-37000 | tersedia: ya | deskripsi: Ristretto & Milk'
    );
    expect(konteks.teks).toContain(
      '[id=3] Matcha | kategori: Non Coffee | harga: 28000 | tersedia: tidak | deskripsi: -'
    );
    expect(konteks.petaHarga.get(2)).toBe('Rp 32.000 – Rp 37.000');
    expect(konteks.idValid.has(2)).toBe(true);
    expect(konteks.idValid.has(3)).toBe(true);
    expect(konteks.jumlahProduk).toBe(2);
    expect(konteks.jumlahFoto).toBe(2);
    expect(konteks.jumlahVideo).toBe(1);
  });

  it('mengumpulkan token angka dari jam buka dan jumlah data', async function () {
    // Act
    const konteks = await konteksService.bangunKonteks();
    // Assert: jam "07.00 – 22.00" dan jumlah menu/foto/video
    expect(konteks.tokenAngkaKonteks.has('07')).toBe(true);
    expect(konteks.tokenAngkaKonteks.has('22')).toBe(true);
    expect(konteks.tokenAngkaKonteks.has('2')).toBe(true);
  });

  it('memakai cache selama 60 detik lalu membangun ulang', async function () {
    // Arrange
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    // Act: panggilan kedua masih memakai cache
    await konteksService.bangunKonteks();
    await konteksService.bangunKonteks();
    // Assert
    expect(produkModel.ambilSemua).toHaveBeenCalledTimes(1);
    // Act: setelah 60 detik cache kedaluwarsa
    vi.advanceTimersByTime(60001);
    await konteksService.bangunKonteks();
    expect(produkModel.ambilSemua).toHaveBeenCalledTimes(2);
  });

  it('kosongkanCache memaksa pembangunan ulang', async function () {
    // Arrange
    await konteksService.bangunKonteks();
    // Act
    konteksService.kosongkanCache();
    await konteksService.bangunKonteks();
    // Assert
    expect(produkModel.ambilSemua).toHaveBeenCalledTimes(2);
  });
});
