// Menguji middlewares/validasiCaptionChat dan pembantu validasiGiliran.
// Mengapa: endpoint chat caption menerima field bebas dari admin sehingga
// bentuk dan panjangnya harus dibatasi.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { buatReq, buatRes, buatNext } from '../../fixtures/http.js';

const requireCjs = createRequire(import.meta.url);
const { validasiCaptionChat, validasiGiliran } = requireCjs(
  '../../../middlewares/validasiCaptionChat'
);

// Giliran riwayat yang valid
function giliranValid(instruksi = 'buat caption') {
  return { instruksi, caption: ['contoh'] };
}

describe('validasiGiliran', function () {
  it('menerima giliran yang berbentuk benar', function () {
    expect(validasiGiliran(giliranValid())).toBe(true);
  });

  it('menolak giliran bukan objek, instruksi panjang, dan caption salah', function () {
    expect(validasiGiliran(null)).toBe(false);
    expect(validasiGiliran([])).toBe(false);
    expect(validasiGiliran({ instruksi: 'a'.repeat(501), caption: [] })).toBe(false);
    expect(validasiGiliran({ instruksi: 'a', caption: 'bukan array' })).toBe(false);
    expect(validasiGiliran({ instruksi: 'a', caption: ['x', 'y', 'z', 'w'] })).toBe(false);
    expect(validasiGiliran({ instruksi: 'a', caption: [1] })).toBe(false);
  });
});

describe('validasiCaptionChat', function () {
  it('meneruskan instruksi yang dipangkas', function () {
    // Arrange
    const req = buatReq({ body: { instruksi: '  buat caption  ' } });
    const res = buatRes();
    const next = buatNext();
    // Act
    validasiCaptionChat(req, res, next);
    // Assert
    expect(next).toHaveBeenCalled();
    expect(req.captionChatTervalidasi).toEqual({ instruksi: 'buat caption', riwayat: [] });
  });

  it('menolak field yang tidak dikenali', function () {
    const req = buatReq({ body: { instruksi: 'a', lain: 'x' } });
    const res = buatRes();
    validasiCaptionChat(req, res, buatNext());
    expect(res.catatan.status).toBe(400);
    expect(res.catatan.body.pesan).toContain('Field');
  });

  it('menolak instruksi melebihi 500 karakter', function () {
    const req = buatReq({ body: { instruksi: 'a'.repeat(501) } });
    const res = buatRes();
    validasiCaptionChat(req, res, buatNext());
    expect(res.catatan.status).toBe(400);
  });

  it('menolak riwayat yang bukan JSON array', function () {
    const reqSalah = buatReq({ body: { instruksi: 'a', riwayat: '{rusak' } });
    const resSalah = buatRes();
    validasiCaptionChat(reqSalah, resSalah, buatNext());
    expect(resSalah.catatan.status).toBe(400);

    const reqObjek = buatReq({ body: { instruksi: 'a', riwayat: JSON.stringify({ a: 1 }) } });
    const resObjek = buatRes();
    validasiCaptionChat(reqObjek, resObjek, buatNext());
    expect(resObjek.catatan.status).toBe(400);
  });

  it('menolak giliran riwayat yang tidak valid', function () {
    const req = buatReq({
      body: { instruksi: 'a', riwayat: JSON.stringify([{ instruksi: 'a', caption: 'salah' }]) },
    });
    const res = buatRes();
    validasiCaptionChat(req, res, buatNext());
    expect(res.catatan.status).toBe(400);
  });

  it('memangkas riwayat menjadi tiga giliran terakhir', function () {
    // Arrange
    const riwayat = [
      giliranValid('satu'),
      giliranValid('dua'),
      giliranValid('tiga'),
      giliranValid('empat'),
    ];
    const req = buatReq({
      body: { instruksi: 'a', riwayat: JSON.stringify(riwayat) },
    });
    const res = buatRes();
    const next = buatNext();
    // Act
    validasiCaptionChat(req, res, next);
    // Assert
    expect(next).toHaveBeenCalled();
    expect(req.captionChatTervalidasi.riwayat).toHaveLength(3);
    expect(req.captionChatTervalidasi.riwayat[2].instruksi).toBe('empat');
  });

  it('menerima permintaan tanpa instruksi bila ada gambar', function () {
    const req = buatReq({ body: {}, tambahan: { file: { buffer: Buffer.from('x') } } });
    const res = buatRes();
    const next = buatNext();
    validasiCaptionChat(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(req.captionChatTervalidasi.instruksi).toBe('');
  });

  it('menolak permintaan tanpa gambar dan tanpa instruksi', function () {
    const req = buatReq({ body: {} });
    const res = buatRes();
    validasiCaptionChat(req, res, buatNext());
    expect(res.catatan.status).toBe(400);
    expect(res.catatan.body.pesan).toContain('Tulis permintaan');
  });
});
