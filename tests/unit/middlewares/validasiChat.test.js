// Menguji middlewares/validasiChat dan validasiCaption.
// Mengapa: pesan dan permintaan caption harus dibatasi sebelum memanggil model.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { buatReq, buatRes, buatNext } from '../../fixtures/http.js';

const requireCjs = createRequire(import.meta.url);
const { validasiChat, MAKS_PESAN } = requireCjs('../../../middlewares/validasiChat');
const { validasiCaption, MAKS_CATATAN } = requireCjs('../../../middlewares/validasiCaption');

describe('validasiChat', function () {
  it('meneruskan pesan yang sudah dipangkas', function () {
    // Arrange
    const req = buatReq({ body: { pesan: '  halo  ' } });
    const res = buatRes();
    const next = buatNext();
    // Act
    validasiChat(req, res, next);
    // Assert
    expect(next).toHaveBeenCalled();
    expect(req.pesanChat).toBe('halo');
  });

  it('menolak pesan bukan teks', function () {
    const req = buatReq({ body: { pesan: 123 } });
    const res = buatRes();
    validasiChat(req, res, buatNext());
    expect(res.catatan.status).toBe(400);
    expect(res.catatan.body.pesan).toBe('Pesan wajib berupa teks');
  });

  it('menolak pesan kosong', function () {
    const req = buatReq({ body: { pesan: '   ' } });
    const res = buatRes();
    validasiChat(req, res, buatNext());
    expect(res.catatan.body.pesan).toBe('Pesan tidak boleh kosong');
  });

  it('menolak pesan melebihi batas', function () {
    const req = buatReq({ body: { pesan: 'a'.repeat(MAKS_PESAN + 1) } });
    const res = buatRes();
    validasiChat(req, res, buatNext());
    expect(res.catatan.status).toBe(400);
    expect(res.catatan.body.pesan).toContain(String(MAKS_PESAN));
  });
});

describe('validasiCaption', function () {
  it('meneruskan mediaId dan catatan yang bersih', function () {
    const req = buatReq({ body: { mediaId: '3', catatan: '  cahaya pagi  ' } });
    const res = buatRes();
    const next = buatNext();
    validasiCaption(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(req.captionTervalidasi).toEqual({ mediaId: 3, catatan: 'cahaya pagi' });
  });

  it('menolak mediaId tidak valid', function () {
    ['abc', '0', '-2', '1.5'].forEach(function (mediaId) {
      const req = buatReq({ body: { mediaId } });
      const res = buatRes();
      validasiCaption(req, res, buatNext());
      expect(res.catatan.status).toBe(400);
    });
  });

  it('menolak catatan bukan teks', function () {
    const req = buatReq({ body: { mediaId: 1, catatan: 123 } });
    const res = buatRes();
    validasiCaption(req, res, buatNext());
    expect(res.catatan.body.pesan).toBe('Catatan harus berupa teks');
  });

  it('menolak catatan melebihi batas', function () {
    const req = buatReq({ body: { mediaId: 1, catatan: 'a'.repeat(MAKS_CATATAN + 1) } });
    const res = buatRes();
    validasiCaption(req, res, buatNext());
    expect(res.catatan.status).toBe(400);
  });
});
