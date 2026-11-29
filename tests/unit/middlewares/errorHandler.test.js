// Menguji middlewares/errorHandler dan notFound.
// Mengapa: galat database harus menjadi 400 yang ramah, sedangkan galat tak
// dikenal tidak boleh membocorkan detail internal.
import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { buatReq, buatRes, buatNext } from '../../fixtures/http.js';

const requireCjs = createRequire(import.meta.url);
const errorHandler = requireCjs('../../../middlewares/errorHandler');
const notFound = requireCjs('../../../middlewares/notFound');

describe('errorHandler', function () {
  it('memetakan kode PostgreSQL pengguna menjadi 400', function () {
    // Arrange
    const daftar = [
      ['22P02', 'Format data tidak sesuai'],
      ['22003', 'Angka di luar batas yang diizinkan'],
      ['23502', 'Data wajib belum diisi'],
      ['23514', 'Nilai data tidak memenuhi ketentuan'],
    ];
    // Act & Assert
    daftar.forEach(function ([kode, pesan]) {
      const req = buatReq({ path: '/api/produk' });
      const res = buatRes();
      const galat = Object.assign(new Error('internal'), { code: kode });
      errorHandler(galat, req, res, buatNext());
      expect(res.catatan.status).toBe(400);
      expect(res.catatan.body.pesan).toBe(pesan);
    });
  });

  it('menyembunyikan detail galat tak dikenal pada API', function () {
    // Arrange
    const log = vi.spyOn(console, 'error').mockImplementation(function () {});
    const req = buatReq({ path: '/api/produk' });
    const res = buatRes();
    // Act
    errorHandler(new Error('rahasia internal'), req, res, buatNext());
    // Assert
    expect(res.catatan.status).toBe(500);
    expect(res.catatan.body.pesan).toBe('Terjadi kesalahan pada server');
    expect(JSON.stringify(res.catatan.body)).not.toContain('rahasia internal');
    expect(log).toHaveBeenCalled();
  });

  it('merender halaman galat untuk request halaman', function () {
    // Arrange
    vi.spyOn(console, 'error').mockImplementation(function () {});
    const req = buatReq({ path: '/' });
    const res = buatRes();
    // Act
    errorHandler(new Error('x'), req, res, buatNext());
    // Assert
    expect(res.catatan.status).toBe(500);
    expect(res.catatan.render.view).toBe('error');
    expect(res.catatan.render.data.status).toBe(500);
  });

  it('memakai cadangan teks bila template galat tidak ada', function () {
    // Arrange
    vi.spyOn(console, 'error').mockImplementation(function () {});
    vi.spyOn(fs, 'existsSync').mockReturnValue(false);
    const req = buatReq({ path: '/' });
    const res = buatRes();
    // Act
    errorHandler(new Error('x'), req, res, buatNext());
    // Assert
    expect(res.catatan.send).toBe('Terjadi kesalahan pada server');
  });

  it('memetakan MulterError ukuran berkas menjadi 413', function () {
    // Arrange
    vi.spyOn(console, 'error').mockImplementation(function () {});
    const galat = Object.assign(new Error('terlalu besar'), {
      name: 'MulterError',
      code: 'LIMIT_FILE_SIZE',
    });
    const res = buatRes();
    // Act
    errorHandler(galat, buatReq({ path: '/api/media' }), res, buatNext());
    // Assert
    expect(res.catatan.status).toBe(413);
  });

  it('memetakan MulterError lain menjadi 400', function () {
    vi.spyOn(console, 'error').mockImplementation(function () {});
    const galat = Object.assign(new Error('field'), {
      name: 'MulterError',
      code: 'LIMIT_UNEXPECTED_FILE',
    });
    const res = buatRes();
    errorHandler(galat, buatReq({ path: '/api/media' }), res, buatNext());
    expect(res.catatan.status).toBe(400);
  });

  it('meneruskan ke handler bawaan bila header sudah terkirim', function () {
    // Arrange
    const req = buatReq({ path: '/api/produk' });
    const res = buatRes();
    res.headersSent = true;
    const next = buatNext();
    const galat = new Error('x');
    // Act
    errorHandler(galat, req, res, next);
    // Assert
    expect(next).toHaveBeenCalledWith(galat);
  });
});

describe('notFound', function () {
  it('membalas JSON 404 untuk endpoint API', function () {
    // Arrange
    const req = buatReq({ path: '/api/tidak-ada' });
    const res = buatRes();
    // Act
    notFound(req, res);
    // Assert
    expect(res.catatan.status).toBe(404);
    expect(res.catatan.body.pesan).toBe('Endpoint tidak ditemukan');
  });

  it('merender halaman 404 untuk request halaman', function () {
    const req = buatReq({ path: '/tidak-ada' });
    const res = buatRes();
    notFound(req, res);
    expect(res.catatan.status).toBe(404);
    expect(res.catatan.render.view).toBe('404');
  });

  it('memakai cadangan teks bila template 404 tidak ada', function () {
    vi.spyOn(fs, 'existsSync').mockReturnValue(false);
    const req = buatReq({ path: '/tidak-ada' });
    const res = buatRes();
    notFound(req, res);
    expect(res.catatan.status).toBe(404);
    expect(res.catatan.send).toBe('Halaman tidak ditemukan');
  });
});
