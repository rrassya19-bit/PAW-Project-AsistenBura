// Menguji middlewares/validasiProduk dan validasiId.
// Mengapa: validasi ini mencegah data produk tidak masuk akal masuk database.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { buatReq, buatRes, buatNext } from '../../fixtures/http.js';

const requireCjs = createRequire(import.meta.url);
const validasiProduk = requireCjs('../../../middlewares/validasiProduk');
const validasiId = requireCjs('../../../middlewares/validasiId');

describe('validasiProduk', function () {
  it('meneruskan data bersih ke controller', function () {
    // Arrange
    const req = buatReq({
      body: {
        nama: '  Magic  ',
        kategori: ' Espresso ',
        harga: '32000',
        hargaMaks: '37000',
        deskripsi: ' enak ',
        foto: '/media/menu/magic.png',
        tersedia: 'on',
      },
    });
    const res = buatRes();
    const next = buatNext();
    // Act
    validasiProduk(req, res, next);
    // Assert
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.produkTervalidasi).toEqual({
      nama: 'Magic',
      kategori: 'Espresso',
      harga: 32000,
      hargaMaks: 37000,
      deskripsi: 'enak',
      foto: '/media/menu/magic.png',
      tersedia: true,
    });
  });

  it('menolak nama, kategori kosong, dan harga negatif', function () {
    // Arrange
    const req = buatReq({ body: { nama: '', kategori: '', harga: -1 } });
    const res = buatRes();
    const next = buatNext();
    // Act
    validasiProduk(req, res, next);
    // Assert
    expect(next).not.toHaveBeenCalled();
    expect(res.catatan.status).toBe(400);
    expect(res.catatan.body.pesan).toBe('Validasi gagal');
    expect(res.catatan.body.kesalahan).toContain('Nama wajib diisi');
    expect(res.catatan.body.kesalahan).toContain('Kategori wajib diisi');
    expect(res.catatan.body.kesalahan).toContain('Harga harus bilangan bulat minimal 0');
  });

  it('menolak harga maksimum lebih kecil dari harga', function () {
    const req = buatReq({
      body: { nama: 'A', kategori: 'B', harga: 30000, hargaMaks: 20000 },
    });
    const res = buatRes();
    validasiProduk(req, res, buatNext());
    expect(res.catatan.status).toBe(400);
    expect(res.catatan.body.kesalahan).toContain(
      'Harga maksimum tidak boleh lebih kecil dari harga'
    );
  });

  it('menolak foto dengan skema berbahaya', function () {
    const req = buatReq({
      body: { nama: 'A', kategori: 'B', harga: 1000, foto: 'javascript:alert(1)' },
    });
    const res = buatRes();
    validasiProduk(req, res, buatNext());
    expect(res.catatan.status).toBe(400);
    expect(res.catatan.body.kesalahan.join(' ')).toContain('Foto harus berupa URL https');
  });

  it('menerima foto URL https dan path /media', function () {
    const req = buatReq({
      body: { nama: 'A', kategori: 'B', harga: 1000, foto: 'https://contoh.com/a.png' },
    });
    const res = buatRes();
    const next = buatNext();
    validasiProduk(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(req.produkTervalidasi.foto).toBe('https://contoh.com/a.png');
  });

  it('menolak deskripsi bukan teks dan tersedia tidak dikenal', function () {
    const req = buatReq({
      body: { nama: 'A', kategori: 'B', harga: 1000, deskripsi: 123, tersedia: 'mungkin' },
    });
    const res = buatRes();
    validasiProduk(req, res, buatNext());
    expect(res.catatan.status).toBe(400);
    expect(res.catatan.body.kesalahan).toContain('Deskripsi harus berupa teks');
    expect(res.catatan.body.kesalahan).toContain('Tersedia harus bernilai boolean');
  });

  it('menolak harga bukan angka', function () {
    const req = buatReq({ body: { nama: 'A', kategori: 'B', harga: 'abc' } });
    const res = buatRes();
    validasiProduk(req, res, buatNext());
    expect(res.catatan.body.kesalahan).toContain('Harga harus bilangan bulat minimal 0');
  });
});

describe('validasiId', function () {
  it('menerima id angka positif', function () {
    const req = buatReq({ params: { id: '5' } });
    const res = buatRes();
    const next = buatNext();
    validasiId(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(req.idProduk).toBe(5);
  });

  it('menolak id bukan angka, nol, dan negatif', function () {
    ['abc', '0', '-1', '1.5'].forEach(function (id) {
      const req = buatReq({ params: { id } });
      const res = buatRes();
      const next = buatNext();
      validasiId(req, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res.catatan.status).toBe(400);
    });
  });
});
