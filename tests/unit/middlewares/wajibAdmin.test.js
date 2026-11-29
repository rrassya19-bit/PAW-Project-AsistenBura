// Menguji middlewares/wajibAdmin: pengaman area admin berbasis sesi.
// Mengapa: kesalahan di sini bisa membuka halaman admin tanpa login.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';
import { buatReq, buatRes, buatNext } from '../../fixtures/http.js';

const requireCjs = createRequire(import.meta.url);
const wajibAdmin = requireCjs('../../../middlewares/wajibAdmin');
const kredensialAdmin = requireCjs('../../../utils/kredensialAdmin');

// Nilai lingkungan dipulihkan setelah tiap test
const passwordAwal = process.env.ADMIN_PASSWORD;

beforeEach(function () {
  process.env.ADMIN_PASSWORD = passwordAwal;
  kredensialAdmin.setelUlangLogKonfigurasi();
});

afterEach(function () {
  process.env.ADMIN_PASSWORD = passwordAwal;
});

describe('wajibAdmin', function () {
  it('meloloskan sesi valid dan memasang no-store', function () {
    // Arrange
    const req = buatReq({
      path: '/admin',
      session: { adminId: 1, username: 'admin-uji', mulai: Date.now() },
    });
    const res = buatRes();
    const next = buatNext();
    // Act
    wajibAdmin(req, res, next);
    // Assert
    expect(next).toHaveBeenCalled();
    expect(res.catatan.header['Cache-Control']).toBe('no-store');
    expect(req.admin.username).toBe('admin-uji');
  });

  it('mengalihkan halaman tanpa sesi ke login dengan next aman', function () {
    // Arrange
    const req = buatReq({ path: '/admin/foto', originalUrl: '/admin/foto' });
    const res = buatRes();
    const next = buatNext();
    // Act
    wajibAdmin(req, res, next);
    // Assert
    expect(next).not.toHaveBeenCalled();
    expect(res.catatan.redirect.kode).toBe(302);
    expect(res.catatan.redirect.tujuan).toBe('/admin/login?next=%2Fadmin%2Ffoto');
  });

  it('membalas 401 JSON untuk endpoint API tanpa sesi', function () {
    const req = buatReq({ path: '/api/produk', originalUrl: '/api/produk' });
    const res = buatRes();
    wajibAdmin(req, res, buatNext());
    expect(res.catatan.status).toBe(401);
    expect(res.catatan.body.pesan).toBe('Login admin diperlukan');
  });

  it('menolak sesi yang lewat 8 jam dan menghancurkan sesi', function () {
    // Arrange
    const destroy = vi.fn(function (cb) {
      cb();
    });
    const req = buatReq({
      path: '/admin',
      session: { adminId: 1, mulai: Date.now() - 8 * 60 * 60 * 1000 - 1, destroy },
    });
    const res = buatRes();
    // Act
    wajibAdmin(req, res, buatNext());
    // Assert
    expect(destroy).toHaveBeenCalled();
    expect(res.catatan.redirect.kode).toBe(302);
  });

  it('membalas 503 saat konfigurasi admin belum siap', function () {
    // Arrange
    process.env.ADMIN_PASSWORD = '';
    const reqApi = buatReq({ path: '/api/produk', originalUrl: '/api/produk' });
    const resApi = buatRes();
    // Act
    wajibAdmin(reqApi, resApi, buatNext());
    // Assert
    expect(resApi.catatan.status).toBe(503);
    expect(resApi.catatan.body.pesan).toBe('Akses admin belum dikonfigurasi');

    const reqHalaman = buatReq({ path: '/admin', originalUrl: '/admin' });
    const resHalaman = buatRes();
    wajibAdmin(reqHalaman, resHalaman, buatNext());
    expect(resHalaman.catatan.status).toBe(503);
    expect(resHalaman.catatan.render.view).toBe('admin/login');
    expect(resHalaman.catatan.render.data.belumDikonfigurasi).toBe(true);
  });
});
