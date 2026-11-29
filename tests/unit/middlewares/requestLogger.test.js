// Menguji middlewares/requestLogger.
// Mengapa: log akses harus memuat method, path, status, dan durasi tanpa
// membocorkan isi body permintaan.
import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';
import { buatReq, buatRes } from '../../fixtures/http.js';

const requireCjs = createRequire(import.meta.url);
const requestLogger = requireCjs('../../../middlewares/requestLogger');

describe('requestLogger', function () {
  it('mencatat method, path, status, dan durasi saat respons selesai', function () {
    // Arrange
    const log = vi.spyOn(console, 'log').mockImplementation(function () {});
    const req = buatReq({ method: 'GET', originalUrl: '/uji?x=1' });
    const res = buatRes();
    res.statusCode = 201;
    const next = vi.fn();
    // Act
    requestLogger(req, res, next);
    res.catatan.listener.finish();
    // Assert
    expect(next).toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
    const baris = log.mock.calls[0][0];
    expect(baris).toContain('GET');
    expect(baris).toContain('/uji?x=1');
    expect(baris).toContain('201');
    expect(baris).toContain('ms');
  });

  it('tidak mencatat isi body permintaan', function () {
    // Arrange
    const log = vi.spyOn(console, 'log').mockImplementation(function () {});
    const req = buatReq({
      method: 'POST',
      originalUrl: '/api/chat',
      body: { pesan: 'rahasia-pengguna' },
    });
    const res = buatRes();
    res.statusCode = 200;
    // Act
    requestLogger(req, res, vi.fn());
    res.catatan.listener.finish();
    // Assert
    expect(String(log.mock.calls[0][0])).not.toContain('rahasia-pengguna');
  });
});
