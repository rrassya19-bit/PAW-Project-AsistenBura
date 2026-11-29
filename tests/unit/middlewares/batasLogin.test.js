// Menguji middlewares/batasLogin dengan timer palsu.
// Mengapa: percobaan login berulang harus dibatasi, tetapi admin sah harus
// bisa masuk lagi setelah jendela waktu lewat.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createRequire } from 'node:module';
import { buatReq, buatRes, buatNext } from '../../fixtures/http.js';

const requireCjs = createRequire(import.meta.url);
const batasLogin = requireCjs('../../../middlewares/batasLogin');

beforeEach(function () {
  batasLogin.setelUlangBatasLogin();
});

describe('batasLogin', function () {
  it('menolak percobaan ke-6 dengan JSON dan Retry-After', function () {
    // Arrange
    vi.useFakeTimers();
    const req = buatReq({ ip: '10.1.0.1', body: { username: 'admin-uji' } });
    for (let i = 0; i < 5; i += 1) {
      batasLogin.catatGagal(req, 'admin-uji');
    }
    const reqApi = buatReq({
      ip: '10.1.0.1',
      originalUrl: '/api/admin/login',
      body: { username: 'admin-uji' },
    });
    const res = buatRes();
    const next = buatNext();
    // Act
    batasLogin(reqApi, res, next);
    // Assert
    expect(next).not.toHaveBeenCalled();
    expect(res.catatan.status).toBe(429);
    expect(res.catatan.body.pesan).toContain('Terlalu banyak percobaan');
    expect(res.catatan.header['Retry-After']).toBeDefined();
  });

  it('merender halaman login untuk percobaan berlebih pada halaman', function () {
    // Arrange
    vi.useFakeTimers();
    const req = buatReq({ ip: '10.1.0.2', body: { username: 'admin-uji' } });
    for (let i = 0; i < 5; i += 1) {
      batasLogin.catatGagal(req, 'admin-uji');
    }
    const reqHalaman = buatReq({
      ip: '10.1.0.2',
      originalUrl: '/admin/login',
      body: { username: 'admin-uji' },
    });
    const res = buatRes();
    // Act
    batasLogin(reqHalaman, res, buatNext());
    // Assert
    expect(res.catatan.status).toBe(429);
    expect(res.catatan.render.view).toBe('admin/login');
  });

  it('catatSukses mengatur ulang hitungan username', function () {
    // Arrange
    vi.useFakeTimers();
    const req = buatReq({ ip: '10.1.0.3', body: { username: 'admin-uji' } });
    for (let i = 0; i < 4; i += 1) {
      batasLogin.catatGagal(req, 'admin-uji');
    }
    // Act
    batasLogin.catatSukses('admin-uji');
    const next = buatNext();
    batasLogin(req, buatRes(), next);
    // Assert
    expect(next).toHaveBeenCalled();
  });

  it('membuka kembali setelah jendela 15 menit lewat', function () {
    // Arrange
    vi.useFakeTimers();
    const req = buatReq({ ip: '10.1.0.4', body: { username: 'admin-uji' } });
    for (let i = 0; i < 5; i += 1) {
      batasLogin.catatGagal(req, 'admin-uji');
    }
    const resTolak = buatRes();
    batasLogin(req, resTolak, buatNext());
    // Act
    vi.advanceTimersByTime(15 * 60 * 1000 + 1);
    const next = buatNext();
    batasLogin(req, buatRes(), next);
    // Assert
    expect(resTolak.catatan.status).toBe(429);
    expect(next).toHaveBeenCalled();
  });
});
