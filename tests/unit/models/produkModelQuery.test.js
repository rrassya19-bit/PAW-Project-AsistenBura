// Menguji query baru produkModel dan mediaModel untuk bot Telegram dengan pool.query ditiru.
// Mengapa: pencarian ILIKE wajib berparameter, melarikan %, _, dan \, serta memakai batas aman.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const produkModel = requireCjs('../../../models/produkModel');
const mediaModel = requireCjs('../../../models/mediaModel');
const database = requireCjs('../../../config/database');

// Baris produk snake_case untuk pengujian pemetaan
function barisProduk(ubah) {
  return {
    id: 2,
    nama: 'Magic',
    kategori: 'Espresso',
    harga: 32000,
    harga_maks: 37000,
    deskripsi: 'Ristretto',
    foto: null,
    tersedia: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-02T00:00:00Z',
    ...ubah,
  };
}

// Baris media snake_case untuk pengujian pemetaan
function barisMedia(ubah) {
  return {
    id: 1,
    jenis: 'foto',
    judul: 'Suasana',
    berkas: '/media/galeri/suasana.png',
    caption: null,
    urutan: 1,
    hero: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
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

describe('produkModel.escapePolaLike', function () {
  it('melarikan persen, garis bawah, dan garis miring terbalik', function () {
    expect(produkModel.escapePolaLike('100%_x\\y')).toBe('100\\%\\_x\\\\y');
  });

  it('mengubah nilai kosong menjadi teks kosong', function () {
    expect(produkModel.escapePolaLike(null)).toBe('');
    expect(produkModel.escapePolaLike(undefined)).toBe('');
  });
});

describe('produkModel.cariBerdasarkanNama', function () {
  it('memakai ILIKE berparameter dengan ESCAPE dan pola mengandung', async function () {
    query.mockResolvedValue({ rows: [barisProduk()] });
    const hasil = await produkModel.cariBerdasarkanNama('Magic');
    expect(hasil).toHaveLength(1);
    expect(hasil[0].hargaMaks).toBe(37000);
    const teksSql = query.mock.calls[0][0];
    expect(teksSql).toContain('nama ILIKE $1');
    expect(teksSql).toContain("ESCAPE '\\'");
    expect(query.mock.calls[0][1]).toEqual(['%Magic%']);
  });

  it('melarikan karakter khusus dan tidak menyisipkan input ke teks SQL', async function () {
    await produkModel.cariBerdasarkanNama("100%_x\\' OR '1'='1");
    const teksSql = query.mock.calls[0][0];
    expect(query.mock.calls[0][1]).toEqual(["%100\\%\\_x\\\\' OR '1'='1%"]);
    expect(teksSql).not.toContain("OR '1'='1");
    expect(teksSql).not.toContain('100%');
  });
});

describe('produkModel.cariBerdasarkanNamaAtauDeskripsi', function () {
  it('mencari pada nama dan deskripsi dengan satu parameter aman', async function () {
    query.mockResolvedValue({ rows: [barisProduk()] });
    const hasil = await produkModel.cariBerdasarkanNamaAtauDeskripsi('100%');
    expect(hasil[0].id).toBe(2);
    const teksSql = query.mock.calls[0][0];
    expect(teksSql).toContain('nama ILIKE $1');
    expect(teksSql).toContain("COALESCE(deskripsi, '') ILIKE $1");
    expect(query.mock.calls[0][1]).toEqual(['%100\\%%']);
  });
});

describe('produkModel.ambilBerdasarkanKategori', function () {
  it('mencocokkan kategori sama persis lewat parameter', async function () {
    query.mockResolvedValue({ rows: [barisProduk({ kategori: 'Non Coffee' })] });
    const hasil = await produkModel.ambilBerdasarkanKategori('Non Coffee');
    expect(hasil[0].kategori).toBe('Non Coffee');
    expect(query.mock.calls[0][0]).toContain('WHERE kategori = $1');
    expect(query.mock.calls[0][1]).toEqual(['Non Coffee']);
  });
});

describe('produkModel.cariKategori', function () {
  it('memakai ILIKE berparameter dengan escape pola', async function () {
    query.mockResolvedValue({ rows: [barisProduk()] });
    await produkModel.cariKategori('Esp_%');
    expect(query.mock.calls[0][0]).toContain('kategori ILIKE $1');
    expect(query.mock.calls[0][1]).toEqual(['%Esp\\_\\%%']);
  });
});

describe('produkModel ringkasan dan daftar', function () {
  it('memetakan ringkasan kategori', async function () {
    query.mockResolvedValue({
      rows: [{ kategori: 'Kopi', jumlah: 3, harga_min: 20000, harga_maks: 35000 }],
    });
    const hasil = await produkModel.ambilRingkasanKategori();
    expect(hasil).toEqual([
      { kategori: 'Kopi', jumlah: 3, hargaMin: 20000, hargaMaks: 35000 },
    ]);
  });

  it('mengembalikan angka ringkasan ketersediaan dan nol saat kosong', async function () {
    query.mockResolvedValueOnce({ rows: [{ total: 5, tersedia: 3, habis: 2 }] });
    expect(await produkModel.ambilRingkasanKetersediaan()).toEqual({
      total: 5,
      tersedia: 3,
      habis: 2,
    });

    query.mockResolvedValueOnce({ rows: [] });
    expect(await produkModel.ambilRingkasanKetersediaan()).toEqual({
      total: 0,
      tersedia: 0,
      habis: 0,
    });
  });

  it('mengambil produk habis dengan batas parameter dan bawaan 30', async function () {
    query.mockResolvedValue({ rows: [barisProduk({ tersedia: false })] });
    const hasil = await produkModel.ambilProdukHabis(5);
    expect(hasil[0].tersedia).toBe(false);
    expect(query.mock.calls[0][0]).toContain('WHERE tersedia = FALSE');
    expect(query.mock.calls[0][1]).toEqual([5]);

    await produkModel.ambilProdukHabis();
    expect(query.mock.calls[1][1]).toEqual([30]);

    await produkModel.ambilProdukHabis(0);
    expect(query.mock.calls[2][1]).toEqual([30]);
  });

  it('mengurutkan termurah dan termahal dengan batas aman', async function () {
    query.mockResolvedValue({ rows: [barisProduk()] });
    await produkModel.ambilTermurah();
    expect(query.mock.calls[0][0]).toContain('ORDER BY harga ASC');
    expect(query.mock.calls[0][1]).toEqual([5]);

    await produkModel.ambilTermurah(3);
    expect(query.mock.calls[1][1]).toEqual([3]);

    await produkModel.ambilTermahal(7);
    expect(query.mock.calls[2][0]).toContain('ORDER BY harga DESC');
    expect(query.mock.calls[2][1]).toEqual([7]);

    await produkModel.ambilTermahal('x');
    expect(query.mock.calls[3][1]).toEqual([5]);
  });

  it('mengubah ketersediaan dengan parameter boolean dan id', async function () {
    query.mockResolvedValue({ rows: [barisProduk({ tersedia: false })] });
    const hasil = await produkModel.setTersedia(9, 0);
    expect(hasil.tersedia).toBe(false);
    expect(query.mock.calls[0][0]).toContain('UPDATE produk');
    expect(query.mock.calls[0][1]).toEqual([false, 9]);

    query.mockResolvedValue({ rows: [] });
    expect(await produkModel.setTersedia(99, true)).toBeNull();
  });

  it('menghitung seluruh produk sebagai angka', async function () {
    query.mockResolvedValueOnce({ rows: [{ jumlah: 12 }] });
    expect(await produkModel.hitungSemua()).toBe(12);
    query.mockResolvedValueOnce({ rows: [] });
    expect(await produkModel.hitungSemua()).toBe(0);
  });
});

describe('mediaModel ringkasan dan media terbaru', function () {
  it('memetakan ringkasan jumlah media dan aman saat kosong', async function () {
    query.mockResolvedValueOnce({ rows: [{ total: 5, foto: 4, video: 1 }] });
    expect(await mediaModel.ambilRingkasan()).toEqual({ total: 5, foto: 4, video: 1 });

    query.mockResolvedValueOnce({ rows: [] });
    expect(await mediaModel.ambilRingkasan()).toEqual({ total: 0, foto: 0, video: 0 });
  });

  it('mengambil media terbaru dengan urutan waktu lalu id dan batas', async function () {
    query.mockResolvedValue({ rows: [barisMedia({ caption: null })] });
    const hasil = await mediaModel.ambilTerbaru(2);
    expect(hasil[0].caption).toBe('');
    expect(hasil[0].dibuatPada).toBe('2026-01-01T00:00:00Z');
    expect(query.mock.calls[0][0]).toContain('ORDER BY created_at DESC, id DESC');
    expect(query.mock.calls[0][1]).toEqual([2]);

    await mediaModel.ambilTerbaru();
    expect(query.mock.calls[1][1]).toEqual([3]);

    await mediaModel.ambilTerbaru(-1);
    expect(query.mock.calls[2][1]).toEqual([3]);
  });
});
