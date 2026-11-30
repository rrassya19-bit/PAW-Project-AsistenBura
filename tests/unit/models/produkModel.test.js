// Menguji models/produkModel dengan pool.query ditiru.
// Mengapa: query berparameter mencegah SQL injection dan pemetaan snake_case
// ke camelCase adalah kontrak data ke controller.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const produkModel = requireCjs('../../../models/produkModel');
const database = requireCjs('../../../config/database');

// Baris database dengan nama kolom snake_case
function barisProduk(ubah) {
  return {
    id: 2,
    nama: 'Magic',
    kategori: 'Espresso',
    harga: 32000,
    harga_maks: 37000,
    deskripsi: 'Ristretto',
    foto: '/media/menu/magic.png',
    tersedia: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-02T00:00:00Z',
    ...ubah,
  };
}

let query;

beforeEach(function () {
  query = vi.spyOn(database.pool, 'query').mockResolvedValue({ rows: [] });
});

afterEach(function () {
  vi.restoreAllMocks();
});

describe('produkModel.ambilSemua', function () {
  it('memetakan seluruh baris ke bentuk camelCase', async function () {
    // Arrange
    query.mockResolvedValue({ rows: [barisProduk()] });
    // Act
    const hasil = await produkModel.ambilSemua();
    // Assert
    expect(hasil[0]).toEqual({
      id: 2,
      nama: 'Magic',
      kategori: 'Espresso',
      harga: 32000,
      hargaMaks: 37000,
      deskripsi: 'Ristretto',
      foto: '/media/menu/magic.png',
      tersedia: true,
      dibuatPada: '2026-01-01T00:00:00Z',
      diubahPada: '2026-01-02T00:00:00Z',
    });
    expect(query.mock.calls[0][0]).toContain('FROM produk');
    expect(query.mock.calls[0][1]).toBeUndefined();
  });
});

describe('produkModel.ambilBerdasarkanId', function () {
  it('mengirim id sebagai parameter, bukan disisipkan ke SQL', async function () {
    // Arrange
    query.mockResolvedValue({ rows: [barisProduk()] });
    // Act
    const hasil = await produkModel.ambilBerdasarkanId(2);
    // Assert
    expect(hasil.id).toBe(2);
    expect(query.mock.calls[0][1]).toEqual([2]);
    expect(query.mock.calls[0][0]).not.toContain('WHERE id = 2');
  });

  it('mengembalikan null bila baris kosong', async function () {
    const hasil = await produkModel.ambilBerdasarkanId(99);
    expect(hasil).toBeNull();
  });
});

describe('produkModel.tambah', function () {
  it('mengirim tujuh parameter sesuai urutan kolom', async function () {
    // Arrange
    query.mockResolvedValue({ rows: [barisProduk()] });
    const data = {
      nama: "Uji'; DROP TABLE produk;--",
      kategori: 'Coffee',
      harga: 27000,
      hargaMaks: null,
      deskripsi: 'Aman',
      foto: null,
      tersedia: true,
    };
    // Act
    await produkModel.tambah(data);
    // Assert
    expect(query.mock.calls[0][1]).toEqual([
      data.nama,
      data.kategori,
      data.harga,
      data.hargaMaks,
      data.deskripsi,
      data.foto,
      data.tersedia,
    ]);
    expect(query.mock.calls[0][0]).not.toContain('DROP TABLE');
  });
});

describe('produkModel.ubah', function () {
  it('menempatkan id sebagai parameter terakhir', async function () {
    // Arrange
    query.mockResolvedValue({ rows: [barisProduk()] });
    const data = {
      nama: 'Magic',
      kategori: 'Espresso',
      harga: 32000,
      hargaMaks: null,
      deskripsi: '',
      foto: null,
      tersedia: false,
    };
    // Act
    await produkModel.ubah(7, data);
    // Assert
    const parameter = query.mock.calls[0][1];
    expect(parameter).toHaveLength(8);
    expect(parameter[7]).toBe(7);
  });

  it('mengembalikan null bila id tidak ditemukan', async function () {
    query.mockResolvedValue({ rows: [] });
    const hasil = await produkModel.ubah(99, { nama: 'x' });
    expect(hasil).toBeNull();
  });
});

describe('produkModel.hapus', function () {
  it('menghapus berdasarkan id berparameter', async function () {
    // Arrange
    query.mockResolvedValue({ rows: [barisProduk()] });
    // Act
    const hasil = await produkModel.hapus(2);
    // Assert
    expect(hasil.id).toBe(2);
    expect(query.mock.calls[0][0]).toContain('DELETE FROM produk WHERE id = $1');
    expect(query.mock.calls[0][1]).toEqual([2]);
  });
});

describe('produkModel.ambilKategori', function () {
  it('mengembalikan daftar kategori unik', async function () {
    query.mockResolvedValue({ rows: [{ kategori: 'Espresso' }, { kategori: 'Non Coffee' }] });
    const hasil = await produkModel.ambilKategori();
    expect(hasil).toEqual(['Espresso', 'Non Coffee']);
  });
});
