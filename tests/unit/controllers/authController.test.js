// Menguji controllers/authController: login, logout, dan status sesi.
// Mengapa: pengalihan "next" yang tidak aman bisa menjadi open redirect dan
// sesi admin adalah satu-satunya gerbang area admin.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';
import { buatReq, buatRes, buatNext } from '../../fixtures/http.js';
import { kredensialAdmin, kredensialSalah } from '../../fixtures/admin.js';

const requireCjs = createRequire(import.meta.url);
const authController = requireCjs('../../../controllers/authController');
const batasLogin = requireCjs('../../../middlewares/batasLogin');
const kredensial = requireCjs('../../../utils/kredensialAdmin');
const config = requireCjs('../../../config');

// Nilai lingkungan dipulihkan setelah tiap test
const passwordAwal = process.env.ADMIN_PASSWORD;

// Membuat sesi palsu dengan regenerate/save/destroy yang langsung selesai
function sesiPalsu() {
  return {
    regenerate: vi.fn(function (cb) {
      cb();
    }),
    save: vi.fn(function (cb) {
      cb();
    }),
    destroy: vi.fn(function (cb) {
      cb();
    }),
  };
}

beforeEach(function () {
  process.env.ADMIN_PASSWORD = passwordAwal;
  batasLogin.setelUlangBatasLogin();
  kredensial.setelUlangLogKonfigurasi();
  vi.spyOn(console, 'log').mockImplementation(function () {});
});

afterEach(function () {
  process.env.ADMIN_PASSWORD = passwordAwal;
});

describe('authController.amankanNext', function () {
  it('menolak tujuan eksternal dan berputar balik', function () {
    const daftar = [
      'https://evil.example.com',
      '//evil.example.com',
      'javascript:alert(1)',
      '/admin/login',
      '/admin/logout?x=1',
      '/bukan-admin',
      '/admin\\..\\x',
      '',
      null,
    ];
    daftar.forEach(function (nilai) {
      expect(authController.amankanNext(nilai)).toBe('/admin');
    });
  });

  it('menerima tujuan internal area admin', function () {
    expect(authController.amankanNext('/admin/foto')).toBe('/admin/foto');
    expect(authController.amankanNext('/admin?tab=media')).toBe('/admin?tab=media');
  });
});

describe('authController.halamanLogin', function () {
  it('merender form login dengan next yang aman', function () {
    const req = buatReq({ query: { next: '/admin/foto' } });
    const res = buatRes();
    authController.halamanLogin(req, res);
    expect(res.catatan.render.view).toBe('admin/login');
    expect(res.catatan.render.data.next).toBe('/admin/foto');
  });

  it('mengalihkan ke admin bila sesi masih aktif', function () {
    const req = buatReq({
      session: { adminId: 1, username: kredensialAdmin.username, mulai: Date.now() },
    });
    const res = buatRes();
    authController.halamanLogin(req, res);
    expect(res.catatan.redirect.kode).toBe('/admin');
  });

  it('membalas 503 bila konfigurasi belum siap', function () {
    process.env.ADMIN_PASSWORD = '';
    kredensial.setelUlangLogKonfigurasi();
    const res = buatRes();
    authController.halamanLogin(buatReq(), res);
    expect(res.catatan.status).toBe(503);
    expect(res.catatan.render.data.belumDikonfigurasi).toBe(true);
  });
});

describe('authController.masuk', function () {
  it('menolak kata sandi salah dengan 401 tanpa membuat sesi', function () {
    const req = buatReq({ body: kredensialSalah, session: sesiPalsu() });
    const res = buatRes();
    authController.masuk(req, res, buatNext());
    expect(res.catatan.status).toBe(401);
    expect(res.catatan.render.data.galat).toBe('Username atau password salah');
    expect(req.session.regenerate).not.toHaveBeenCalled();
  });

  it('membuat sesi baru dan mengalihkan ke tujuan aman', function () {
    // Arrange
    const req = buatReq({
      body: { ...kredensialAdmin, next: '/admin/foto' },
      session: sesiPalsu(),
    });
    const res = buatRes();
    // Act
    authController.masuk(req, res, buatNext());
    // Assert
    expect(req.session.regenerate).toHaveBeenCalled();
    expect(req.session.save).toHaveBeenCalled();
    expect(req.session.adminId).toBe(1);
    expect(res.catatan.redirect.kode).toBe('/admin/foto');
  });

  it('mengabaikan next eksternal dan kembali ke /admin', function () {
    const req = buatReq({
      body: { ...kredensialAdmin, next: 'https://evil.example.com' },
      session: sesiPalsu(),
    });
    const res = buatRes();
    authController.masuk(req, res, buatNext());
    expect(res.catatan.redirect.kode).toBe('/admin');
  });

  it('membalas 503 bila konfigurasi belum siap', function () {
    process.env.ADMIN_PASSWORD = '';
    kredensial.setelUlangLogKonfigurasi();
    const res = buatRes();
    authController.masuk(buatReq({ body: kredensialAdmin, session: sesiPalsu() }), res, buatNext());
    expect(res.catatan.status).toBe(503);
  });
});

describe('authController.keluar', function () {
  it('menghancurkan sesi dan menghapus cookie', function () {
    const req = buatReq({ session: sesiPalsu() });
    const res = buatRes();
    authController.keluar(req, res, buatNext());
    expect(req.session.destroy).toHaveBeenCalled();
    expect(res.catatan.cookieDihapus.nama).toBe(config.session.namaCookie);
    expect(res.catatan.redirect.kode).toBe('/admin/login?keluar=1');
  });
});

describe('authController.masukApi', function () {
  it('membalas JSON sukses saat kredensial benar', function () {
    const req = buatReq({ body: kredensialAdmin, session: sesiPalsu() });
    const res = buatRes();
    authController.masukApi(req, res, buatNext());
    expect(res.catatan.body).toEqual({
      success: true,
      data: { username: kredensialAdmin.username },
    });
  });

  it('membalas 401 JSON saat kredensial salah', function () {
    const res = buatRes();
    authController.masukApi(buatReq({ body: kredensialSalah, session: sesiPalsu() }), res, buatNext());
    expect(res.catatan.status).toBe(401);
  });

  it('membalas 503 JSON bila konfigurasi belum siap', function () {
    process.env.ADMIN_PASSWORD = '';
    kredensial.setelUlangLogKonfigurasi();
    const res = buatRes();
    authController.masukApi(buatReq({ body: kredensialAdmin, session: sesiPalsu() }), res, buatNext());
    expect(res.catatan.status).toBe(503);
  });
});

describe('authController.keluarApi', function () {
  it('menghancurkan sesi dan membalas sukses', function () {
    const req = buatReq({ session: sesiPalsu() });
    const res = buatRes();
    authController.keluarApi(req, res, buatNext());
    expect(res.catatan.body).toEqual({ success: true });
  });
});

describe('authController.sesi', function () {
  it('mengembalikan username bila sesi aktif', function () {
    const req = buatReq({
      session: { adminId: 1, username: kredensialAdmin.username, mulai: Date.now() },
    });
    const res = buatRes();
    authController.sesi(req, res);
    expect(res.catatan.body.data.username).toBe(kredensialAdmin.username);
  });

  it('membalas 401 bila belum masuk', function () {
    const res = buatRes();
    authController.sesi(buatReq(), res);
    expect(res.catatan.status).toBe(401);
  });
});
