// Menguji middlewares/batasLaju dengan timer palsu.
// Mengapa: pembatas laju melindungi kuota Gemini dari spam dan harus pulih
// setelah jendela waktu lewat.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';
import { buatReq, buatRes, buatNext } from '../../fixtures/http.js';

const requireCjs = createRequire(import.meta.url);
const { batasChat, batasCaption, setelUlangBatasLaju } = requireCjs(
  '../../../middlewares/batasLaju'
);
const gemini = requireCjs('../../../config/gemini');

// Nilai konfigurasi awal dipulihkan setelah tiap test
const awal = { ...gemini.konfigurasi };

beforeEach(function () {
  setelUlangBatasLaju();
  Object.assign(gemini.konfigurasi, awal);
});

afterEach(function () {
  Object.assign(gemini.konfigurasi, awal);
});

describe('batasChat', function () {
  it('membatasi jumlah pertanyaan per menit', function () {
    // Arrange
    vi.useFakeTimers();
    gemini.konfigurasi.chatPerMenit = 2;
    gemini.konfigurasi.chatPerHari = 100;
    gemini.konfigurasi.chatGlobalPerHari = 100;
    const req = buatReq({ ip: '10.0.0.1' });
    const next1 = buatNext();
    const next2 = buatNext();
    const next3 = buatNext();
    // Act
    batasChat(req, buatRes(), next1);
    batasChat(req, buatRes(), next2);
    const res3 = buatRes();
    batasChat(req, res3, next3);
    // Assert
    expect(next1).toHaveBeenCalled();
    expect(next2).toHaveBeenCalled();
    expect(next3).not.toHaveBeenCalled();
    expect(res3.catatan.status).toBe(429);
    expect(res3.catatan.header['Retry-After']).toBeDefined();
  });

  it('membuka jendela baru setelah satu menit', function () {
    // Arrange
    vi.useFakeTimers();
    gemini.konfigurasi.chatPerMenit = 1;
    gemini.konfigurasi.chatPerHari = 100;
    gemini.konfigurasi.chatGlobalPerHari = 100;
    const req = buatReq({ ip: '10.0.0.2' });
    batasChat(req, buatRes(), buatNext());
    // Act: permintaan kedua ditolak, lalu setelah 60 detik diizinkan
    const resTolak = buatRes();
    batasChat(req, resTolak, buatNext());
    vi.advanceTimersByTime(60000);
    const nextBaru = buatNext();
    batasChat(req, buatRes(), nextBaru);
    // Assert
    expect(resTolak.catatan.status).toBe(429);
    expect(nextBaru).toHaveBeenCalled();
  });

  it('membatasi jumlah pertanyaan harian per IP', function () {
    // Arrange
    vi.useFakeTimers();
    gemini.konfigurasi.chatPerMenit = 100;
    gemini.konfigurasi.chatPerHari = 1;
    gemini.konfigurasi.chatGlobalPerHari = 100;
    const req = buatReq({ ip: '10.0.0.3' });
    batasChat(req, buatRes(), buatNext());
    // Act
    const res = buatRes();
    batasChat(req, res, buatNext());
    // Assert
    expect(res.catatan.status).toBe(429);
    expect(res.catatan.body.pesan).toContain('harian');
  });

  it('membatasi kuota global harian', function () {
    // Arrange
    vi.useFakeTimers();
    gemini.konfigurasi.chatPerMenit = 100;
    gemini.konfigurasi.chatPerHari = 100;
    gemini.konfigurasi.chatGlobalPerHari = 1;
    batasChat(buatReq({ ip: '10.0.0.4' }), buatRes(), buatNext());
    // Act
    const res = buatRes();
    batasChat(buatReq({ ip: '10.0.0.5' }), res, buatNext());
    // Assert
    expect(res.catatan.status).toBe(429);
  });

  it('setelUlangBatasLaju mengosongkan seluruh hitungan', function () {
    // Arrange
    vi.useFakeTimers();
    gemini.konfigurasi.chatPerMenit = 1;
    gemini.konfigurasi.chatPerHari = 100;
    gemini.konfigurasi.chatGlobalPerHari = 100;
    const req = buatReq({ ip: '10.0.0.6' });
    batasChat(req, buatRes(), buatNext());
    const resTolak = buatRes();
    batasChat(req, resTolak, buatNext());
    // Act
    setelUlangBatasLaju();
    const nextBaru = buatNext();
    batasChat(req, buatRes(), nextBaru);
    // Assert
    expect(resTolak.catatan.status).toBe(429);
    expect(nextBaru).toHaveBeenCalled();
  });
});

describe('batasCaption', function () {
  it('membatasi permintaan caption per menit', function () {
    // Arrange
    vi.useFakeTimers();
    gemini.konfigurasi.captionPerMenit = 2;
    const req = buatReq({ ip: '10.0.1.1' });
    // Act
    batasCaption(req, buatRes(), buatNext());
    batasCaption(req, buatRes(), buatNext());
    const res = buatRes();
    batasCaption(req, res, buatNext());
    // Assert
    expect(res.catatan.status).toBe(429);
    expect(res.catatan.body.pesan).toContain('caption');
  });
});
