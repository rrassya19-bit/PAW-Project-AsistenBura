// Menguji middlewares/validasiMedia dan validasiIdMedia.
// Mengapa: metadata media dan keberadaan berkas harus konsisten sebelum disimpan.
import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { buatReq, buatRes, buatNext } from '../../fixtures/http.js';

const requireCjs = createRequire(import.meta.url);
const { validasiMedia, validasiIdMedia } = requireCjs('../../../middlewares/validasiMedia');

// Berkas contoh yang harus dibersihkan setelah setiap test
let berkasDibuat = [];

// Membuat berkas sementara untuk menguji pembersihan berkas yatim
function buatBerkasSementara(nama) {
  const lokasi = path.join(process.env.ASET_DIR, nama);
  fs.writeFileSync(lokasi, 'uji');
  berkasDibuat.push(lokasi);
  return lokasi;
}

afterEach(function () {
  // Middleware mungkin sudah menghapus berkas; unlink dibuat toleran
  berkasDibuat.forEach(function (lokasi) {
    try {
      fs.unlinkSync(lokasi);
    } catch (galat) {
      // Berkas sudah dihapus oleh kode yang diuji
    }
  });
  berkasDibuat = [];
});

describe('validasiMedia', function () {
  it('meneruskan data media POST yang valid', function () {
    // Arrange
    const req = buatReq({
      method: 'POST',
      body: { judul: ' Foto ', jenis: 'foto', urutan: '2', hero: 'on', caption: ' x ' },
      tambahan: {
        berkasMedia: { jenis: 'foto', path: buatBerkasSementara('valid.png') },
      },
    });
    const res = buatRes();
    const next = buatNext();
    // Act
    validasiMedia(req, res, next);
    // Assert
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.mediaTervalidasi).toEqual({
      judul: 'Foto',
      jenis: 'foto',
      urutan: 2,
      hero: true,
      caption: 'x',
    });
  });

  it('menolak POST tanpa judul, jenis, dan berkas', function () {
    const req = buatReq({ method: 'POST', body: {} });
    const res = buatRes();
    const next = buatNext();
    validasiMedia(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.catatan.status).toBe(400);
    expect(res.catatan.body.kesalahan).toContain('Judul wajib diisi');
    expect(res.catatan.body.kesalahan).toContain('Jenis wajib diisi');
    expect(res.catatan.body.kesalahan).toContain('Berkas wajib diunggah');
  });

  it('menolak jenis di luar foto dan video', function () {
    const req = buatReq({
      method: 'POST',
      body: { judul: 'A', jenis: 'audio' },
      tambahan: { berkasMedia: { jenis: 'foto', path: buatBerkasSementara('a.png') } },
    });
    const res = buatRes();
    validasiMedia(req, res, buatNext());
    expect(res.catatan.body.kesalahan).toContain('Jenis harus foto atau video');
  });

  it('menolak hero untuk video dan menghapus berkas baru', function () {
    // Arrange
    const lokasi = buatBerkasSementara('video.mp4');
    const req = buatReq({
      method: 'POST',
      body: { judul: 'Video', jenis: 'video', hero: 'true' },
      tambahan: { berkasMedia: { jenis: 'video', path: lokasi } },
    });
    const res = buatRes();
    // Act
    validasiMedia(req, res, buatNext());
    // Assert
    expect(res.catatan.status).toBe(400);
    expect(res.catatan.body.pesan).toBe('hero hanya untuk foto');
    expect(fs.existsSync(lokasi)).toBe(false);
  });

  it('menolak urutan bukan bilangan bulat dan caption terlalu panjang', function () {
    const req = buatReq({
      method: 'POST',
      body: { judul: 'A', jenis: 'foto', urutan: '1.5', caption: 'x'.repeat(301) },
      tambahan: { berkasMedia: { jenis: 'foto', path: buatBerkasSementara('b.png') } },
    });
    const res = buatRes();
    validasiMedia(req, res, buatNext());
    expect(res.catatan.body.kesalahan).toContain('Urutan harus bilangan bulat');
    expect(res.catatan.body.kesalahan).toContain('Caption maksimal 300 karakter');
  });

  it('menolak jenis yang tidak cocok dengan berkas', function () {
    const req = buatReq({
      method: 'POST',
      body: { judul: 'A', jenis: 'video' },
      tambahan: { berkasMedia: { jenis: 'foto', path: buatBerkasSementara('c.png') } },
    });
    const res = buatRes();
    validasiMedia(req, res, buatNext());
    expect(res.catatan.body.kesalahan).toContain('Jenis media tidak cocok dengan berkas');
  });

  it('mengambil jenis dari berkas baru pada PUT tanpa jenis', function () {
    const req = buatReq({
      method: 'PUT',
      body: { judul: 'A' },
      tambahan: { berkasMedia: { jenis: 'foto', path: buatBerkasSementara('d.png') } },
    });
    const res = buatRes();
    const next = buatNext();
    validasiMedia(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(req.mediaTervalidasi.jenis).toBe('foto');
  });
});

describe('validasiIdMedia', function () {
  it('menerima id positif dan menyimpannya', function () {
    const req = buatReq({ params: { id: '7' } });
    const res = buatRes();
    const next = buatNext();
    validasiIdMedia(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(req.idMedia).toBe(7);
  });

  it('menolak id tidak valid', function () {
    const req = buatReq({ params: { id: 'x' } });
    const res = buatRes();
    const next = buatNext();
    validasiIdMedia(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.catatan.status).toBe(400);
  });
});
