// Menguji models/mediaModel dengan pool.query ditiru.
// Mengapa: getAll menyusun data tampilan publik (hero, marquee, poster) yang
// rawan salah saat pemetaan kolom berubah.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const mediaModel = requireCjs('../../../models/mediaModel');
const database = requireCjs('../../../config/database');

// Baris media dengan nama kolom snake_case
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

describe('mediaModel.ambilSemua', function () {
  it('memfilter jenis dengan parameter dan memetakan caption kosong', async function () {
    // Arrange
    query.mockResolvedValue({ rows: [barisMedia({ caption: null, hero: true })] });
    // Act
    const hasil = await mediaModel.ambilSemua('foto');
    // Assert
    expect(hasil[0].caption).toBe('');
    expect(hasil[0].hero).toBe(true);
    expect(query.mock.calls[0][0]).toContain('WHERE jenis = $1');
    expect(query.mock.calls[0][1]).toEqual(['foto']);
  });

  it('tidak memakai parameter saat jenis tidak dikirim', async function () {
    query.mockResolvedValue({ rows: [barisMedia()] });
    await mediaModel.ambilSemua();
    expect(query.mock.calls[0][1]).toBeUndefined();
  });
});

describe('mediaModel.ambilBerdasarkanId', function () {
  it('mengembalikan null bila media tidak ditemukan', async function () {
    const hasil = await mediaModel.ambilBerdasarkanId(99);
    expect(hasil).toBeNull();
    expect(query.mock.calls[0][1]).toEqual([99]);
  });
});

describe('mediaModel.ambilFotoHero', function () {
  it('hanya memakai baris bertanda hero', async function () {
    // Arrange
    query.mockResolvedValue({
      rows: [barisMedia({ id: 5, hero: true, berkas: '/media/galeri/headquarters.png' })],
    });
    // Act
    const hasil = await mediaModel.ambilFotoHero();
    // Assert
    expect(hasil).toHaveLength(1);
    expect(query.mock.calls[0][0]).toContain('hero = TRUE');
  });
});

describe('mediaModel.tambah', function () {
  it('mengirim enam parameter dengan caption null dan hero boolean', async function () {
    // Arrange
    query.mockResolvedValue({ rows: [barisMedia()] });
    const data = { jenis: 'foto', judul: 'Baru', berkas: '/media/galeri/baru.png', urutan: 2 };
    // Act
    await mediaModel.tambah(data);
    // Assert
    expect(query.mock.calls[0][1]).toEqual([
      'foto',
      'Baru',
      '/media/galeri/baru.png',
      null,
      2,
      false,
    ]);
  });
});

describe('mediaModel.ubah', function () {
  it('menempatkan id sebagai parameter terakhir', async function () {
    query.mockResolvedValue({ rows: [barisMedia()] });
    await mediaModel.ubah(3, { judul: 'Ubah', berkas: '/media/galeri/u.png', hero: true });
    const parameter = query.mock.calls[0][1];
    expect(parameter[5]).toBe(3);
    expect(parameter[4]).toBe(true);
  });
});

describe('mediaModel.hapus', function () {
  it('mengembalikan data terhapus', async function () {
    query.mockResolvedValue({ rows: [barisMedia({ id: 4 })] });
    const hasil = await mediaModel.hapus(4);
    expect(hasil.id).toBe(4);
  });
});

describe('mediaModel.cekAdaBerkas', function () {
  it('bernilai true bila baris ditemukan', async function () {
    query.mockResolvedValue({ rows: [{ id: 1 }] });
    const hasil = await mediaModel.cekAdaBerkas('/media/galeri/a.png');
    expect(hasil).toBe(true);
  });

  it('bernilai false bila tidak ada baris', async function () {
    const hasil = await mediaModel.cekAdaBerkas('/media/galeri/a.png');
    expect(hasil).toBe(false);
  });
});

describe('mediaModel.berkasDirujuk', function () {
  it('bernilai true bila dipakai media atau produk', async function () {
    query.mockResolvedValue({ rows: [{ media: 0, produk: 1 }] });
    const hasil = await mediaModel.berkasDirujuk('/media/galeri/a.png');
    expect(hasil).toBe(true);
  });

  it('bernilai false bila tidak dipakai keduanya', async function () {
    query.mockResolvedValue({ rows: [{ media: 0, produk: 0 }] });
    const hasil = await mediaModel.berkasDirujuk('/media/galeri/a.png');
    expect(hasil).toBe(false);
  });
});

describe('mediaModel.getAll', function () {
  it('menyusun foto, video, hero, dan marquee dari query terpisah', async function () {
    // Arrange: implementasi query bergantung pada SQL yang dikirim
    query.mockImplementation(function (teks, parameter) {
      if (teks.includes('hero = TRUE')) {
        return Promise.resolve({
          rows: [barisMedia({ id: 1, hero: true, berkas: '/media/galeri/headquarters.png', judul: 'Headquarters' })],
        });
      }
      if (teks.includes('jenis = $1') && parameter[0] === 'foto') {
        return Promise.resolve({
          rows: [
            barisMedia({ id: 1, hero: true, berkas: '/media/galeri/headquarters.png', judul: 'Headquarters' }),
            barisMedia({ id: 2, berkas: '/media/galeri/signature-latte.png', judul: 'Signature Latte' }),
            barisMedia({ id: 3, berkas: '/media/galeri/pastry.png', judul: 'Pastry' }),
          ],
        });
      }
      if (teks.includes('jenis = $1') && parameter[0] === 'video') {
        return Promise.resolve({
          rows: [
            barisMedia({
              id: 4,
              jenis: 'video',
              judul: 'Proses Seduh',
              berkas: '/media/video/proses.mp4',
              urutan: 4,
            }),
          ],
        });
      }
      return Promise.resolve({ rows: [] });
    });
    // Act
    const hasil = await mediaModel.getAll();
    // Assert
    expect(hasil.totalFoto).toBe(3);
    expect(hasil.totalVideo).toBe(1);
    expect(hasil.marquee).toHaveLength(3);
    expect(hasil.hero.src).toBe('/media/galeri/headquarters.png');
    expect(hasil.slideHero).toEqual(['/media/galeri/headquarters.png']);
    expect(hasil.videos[0].poster).toBe('/media/galeri/signature-latte.png');
    expect(hasil.koleksi.map(function (item) { return item.nama; })).toContain('Ruang');
  });
});
