// Menguji middlewares/periksaAsal sebagai pengganti token CSRF sederhana.
// Mengapa: permintaan tulis lintas situs harus ditolak.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { buatReq, buatRes, buatNext } from '../../fixtures/http.js';

const requireCjs = createRequire(import.meta.url);
const periksaAsal = requireCjs('../../../middlewares/periksaAsal');

describe('periksaAsal', function () {
  it('menolak POST lintas situs lewat Sec-Fetch-Site', function () {
    // Arrange
    const req = buatReq({ method: 'POST', header: { 'Sec-Fetch-Site': 'cross-site' } });
    const res = buatRes();
    const next = buatNext();
    // Act
    periksaAsal(req, res, next);
    // Assert
    expect(next).not.toHaveBeenCalled();
    expect(res.catatan.status).toBe(403);
  });

  it('menolak Origin dengan host berbeda', function () {
    const req = buatReq({
      method: 'POST',
      header: { Origin: 'https://evil.example.com', Host: 'localhost:3000' },
    });
    const res = buatRes();
    periksaAsal(req, res, buatNext());
    expect(res.catatan.status).toBe(403);
  });

  it('meloloskan Origin dengan host yang sama', function () {
    const req = buatReq({
      method: 'POST',
      header: { Origin: 'http://localhost:3000', Host: 'localhost:3000' },
    });
    const res = buatRes();
    const next = buatNext();
    periksaAsal(req, res, next);
    expect(next).toHaveBeenCalled();
  });

  it('meloloskan permintaan tanpa header asal', function () {
    const req = buatReq({ method: 'POST' });
    const res = buatRes();
    const next = buatNext();
    periksaAsal(req, res, next);
    expect(next).toHaveBeenCalled();
  });

  it('melewati pemeriksaan untuk metode GET', function () {
    const req = buatReq({
      method: 'GET',
      header: { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.example.com' },
    });
    const res = buatRes();
    const next = buatNext();
    periksaAsal(req, res, next);
    expect(next).toHaveBeenCalled();
  });

  it('menolak Origin yang tidak dapat diurai', function () {
    const req = buatReq({
      method: 'POST',
      header: { Origin: 'bukan-url', Host: 'localhost' },
    });
    const res = buatRes();
    periksaAsal(req, res, buatNext());
    expect(res.catatan.status).toBe(403);
  });
});
