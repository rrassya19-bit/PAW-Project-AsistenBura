// Menguji middlewares/batasLogin dengan timer palsu.
// Mengapa: percobaan login berulang harus dibatasi, tetapi admin sah harus
// bisa masuk lagi setelah jendela waktu lewat.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createRequire } from 'node:module';
import { buatReq, buatRes, buatNext } from '../../fixtures/http.js';

const requireCjs = createRequire(import.meta.url);
const batasLogin = requireCjs('../../../middlewares/batasLogin');
const telegramService = requireCjs('../../../services/telegramService');

const TOKEN_PALSU = '000000:TOKEN_PALSU_UNTUK_TES';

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

describe('notifikasi login admin gagal berulang', function () {
  it('mengirim satu notifikasi pada kegagalan ke-5 tanpa data sensitif', function () {
    // Arrange
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-02-03T04:05:06Z'));
    const kirim = vi.spyOn(telegramService, 'kirimKeAdmin').mockResolvedValue(true);
    const req = buatReq({
      ip: '10.3.0.1',
      body: { username: 'admin-rahasia', password: 'sandi-rahasia' },
    });

    // Act: empat kegagalan pertama belum memicu notifikasi
    for (let i = 0; i < 4; i += 1) {
      batasLogin.catatGagal(req, 'admin-rahasia');
    }
    expect(kirim).not.toHaveBeenCalled();

    // Kegagalan ke-5 memicu satu notifikasi
    batasLogin.catatGagal(req, 'admin-rahasia');
    expect(kirim).toHaveBeenCalledTimes(1);

    // Assert isi dan batas
    expect(batasLogin.BATAS_NOTIFIKASI_GAGAL).toBe(5);
    expect(batasLogin.JENDELA_NOTIFIKASI_MS).toBe(10 * 60 * 1000);
    const teks = kirim.mock.calls[0][0];
    expect(teks).toContain('🚨 <b>Login Admin Gagal Berulang</b>');
    expect(teks).toContain('Terdeteksi <b>5</b> percobaan login gagal dalam 10 menit.');
    expect(teks).toContain('<i>Waktu: ');
    for (const rahasia of ['admin-rahasia', 'sandi-rahasia', TOKEN_PALSU, 'cookie']) {
      expect(teks).not.toContain(rahasia);
    }
  });

  it('hanya mengirim sekali per periode 10 menit lalu boleh lagi setelah periode lewat', async function () {
    // Arrange
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-02-03T04:05:06Z'));
    const kirim = vi.spyOn(telegramService, 'kirimKeAdmin').mockResolvedValue(true);
    const req = buatReq({ ip: '10.3.0.2', body: { username: 'admin-uji' } });

    // Act: 5 kegagalan memicu notifikasi pertama
    for (let i = 0; i < 5; i += 1) {
      batasLogin.catatGagal(req, 'admin-uji');
    }
    expect(kirim).toHaveBeenCalledTimes(1);

    // Kegagalan tambahan dalam periode yang sama tidak mengirim lagi
    for (let i = 0; i < 5; i += 1) {
      batasLogin.catatGagal(req, 'admin-uji');
    }
    expect(kirim).toHaveBeenCalledTimes(1);

    // Setelah jendela 10 menit lewat, 5 kegagalan baru memicu notifikasi kedua
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    for (let i = 0; i < 4; i += 1) {
      batasLogin.catatGagal(req, 'admin-uji');
    }
    expect(kirim).toHaveBeenCalledTimes(1);
    batasLogin.catatGagal(req, 'admin-uji');
    expect(kirim).toHaveBeenCalledTimes(2);
  });

  it('kegagalan promise atau galat sinkron Telegram tidak mengganggu login', async function () {
    // Arrange: promise ditolak
    const kirim = vi
      .spyOn(telegramService, 'kirimKeAdmin')
      .mockRejectedValue(new Error('Telegram mati'));
    const req = buatReq({ ip: '10.3.0.3', body: { username: 'admin-uji' } });

    // Act & Assert: tidak melempar
    for (let i = 0; i < 5; i += 1) {
      expect(function () {
        batasLogin.catatGagal(req, 'admin-uji');
      }).not.toThrow();
    }
    expect(kirim).toHaveBeenCalledTimes(1);
    await Promise.resolve();

    // Arrange: galat sinkron
    batasLogin.setelUlangBatasLogin();
    kirim.mockReset();
    kirim.mockImplementation(function () {
      throw new Error('galat sinkron');
    });
    // Act & Assert
    for (let i = 0; i < 5; i += 1) {
      expect(function () {
        batasLogin.catatGagal(req, 'admin-uji');
      }).not.toThrow();
    }
    expect(kirim).toHaveBeenCalledTimes(1);
  });

  it('setelUlangBatasLogin membersihkan pelacak notifikasi', function () {
    // Arrange
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-02-03T04:05:06Z'));
    const kirim = vi.spyOn(telegramService, 'kirimKeAdmin').mockResolvedValue(true);
    const req = buatReq({ ip: '10.3.0.4', body: { username: 'admin-uji' } });

    // Act: notifikasi pertama
    for (let i = 0; i < 5; i += 1) {
      batasLogin.catatGagal(req, 'admin-uji');
    }
    expect(kirim).toHaveBeenCalledTimes(1);

    // Reset lalu 5 kegagalan baru harus bisa mengirim notifikasi lagi
    batasLogin.setelUlangBatasLogin();
    for (let i = 0; i < 4; i += 1) {
      batasLogin.catatGagal(req, 'admin-uji');
    }
    expect(kirim).toHaveBeenCalledTimes(1);
    batasLogin.catatGagal(req, 'admin-uji');
    expect(kirim).toHaveBeenCalledTimes(2);
  });
});
