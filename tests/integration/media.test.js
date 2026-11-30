// Test integrasi media: baca publik, unggah admin, ubah, dan hapus.
// Mengapa: unggahan menyentuh disk, validasi tanda tangan berkas, dan
// pembersihan berkas yatim sehingga harus diuji lewat request nyata.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { app, request, masukAdmin } from '../setup/aplikasi.js';
import { kosongkanTabel, isiMedia, hitungBaris } from '../setup/dbTest.js';
import { daftarMedia } from '../fixtures/media.js';
import { bufferPng, bufferTeksPalsu } from '../fixtures/berkas.js';

const requireCjs = createRequire(import.meta.url);
const mediaBerkas = requireCjs('../../utils/mediaBerkas');

// Berkas hasil unggahan dibersihkan setelah tiap test
let berkasDibuat = [];

function catatBerkas(pathUrl) {
  const lokasi = mediaBerkas.resolusiBerkasMedia(pathUrl);
  if (lokasi) {
    berkasDibuat.push(lokasi);
  }
}

beforeEach(async function () {
  await kosongkanTabel();
  await isiMedia(daftarMedia);
});

afterEach(function () {
  berkasDibuat.forEach(function (lokasi) {
    try {
      fs.unlinkSync(lokasi);
    } catch (galat) {
      // Berkas mungkin sudah dihapus oleh endpoint
    }
  });
  berkasDibuat = [];
});

describe('membaca media', function () {
  it('mengembalikan seluruh media', async function () {
    const res = await request(app).get('/api/media').expect(200);
    expect(res.body).toHaveLength(daftarMedia.length);
  });

  it('memfilter media berdasarkan jenis', async function () {
    const res = await request(app).get('/api/media?jenis=foto').expect(200);
    expect(res.body).toHaveLength(2);
  });

  it('menolak filter jenis yang tidak dikenal', async function () {
    await request(app).get('/api/media?jenis=audio').expect(400);
  });

  it('mengembalikan detail dan 404 untuk media hilang', async function () {
    await request(app).get('/api/media/1').expect(200);
    await request(app).get('/api/media/999').expect(404);
  });

  it('menolak id bukan angka', async function () {
    await request(app).get('/api/media/abc').expect(400);
  });
});

describe('menulis media', function () {
  it('menolak unggahan tanpa sesi admin', async function () {
    await request(app)
      .post('/api/media')
      .field('jenis', 'foto')
      .field('judul', 'Uji')
      .attach('berkas', bufferPng, 'uji.png')
      .expect(401);
  });

  it('mengunggah foto PNG yang valid', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act
    const res = await agen
      .post('/api/media')
      .field('jenis', 'foto')
      .field('judul', 'Foto Uji Integrasi')
      .attach('berkas', bufferPng, 'uji.png')
      .expect(201);
    // Assert
    expect(res.body.jenis).toBe('foto');
    expect(res.body.berkas.startsWith('/media/galeri/')).toBe(true);
    const lokasi = mediaBerkas.resolusiBerkasMedia(res.body.berkas);
    expect(lokasi && fs.existsSync(lokasi)).toBe(true);
    catatBerkas(res.body.berkas);
    expect(await hitungBaris('media')).toBe(daftarMedia.length + 1);
  });

  it('menolak berkas teks yang dinamai PNG', async function () {
    const agen = await masukAdmin();
    await agen
      .post('/api/media')
      .field('jenis', 'foto')
      .field('judul', 'Palsu')
      .attach('berkas', bufferTeksPalsu, 'palsu.png')
      .expect(400);
  });

  it('menolak jenis yang tidak cocok dengan berkas', async function () {
    const agen = await masukAdmin();
    await agen
      .post('/api/media')
      .field('jenis', 'video')
      .field('judul', 'Salah Jenis')
      .attach('berkas', bufferPng, 'uji.png')
      .expect(400);
  });

  it('mengubah judul media tanpa mengganti berkas', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act
    const res = await agen
      .put('/api/media/2')
      .field('judul', 'Judul Baru')
      .field('urutan', '5')
      .expect(200);
    // Assert
    expect(res.body.judul).toBe('Judul Baru');
    expect(res.body.berkas).toBe(daftarMedia[1].berkas);
  });

  it('membalas 404 saat mengubah media yang tidak ada', async function () {
    const agen = await masukAdmin();
    await agen.put('/api/media/999').field('judul', 'Hilang').expect(404);
  });

  it('menghapus media dan barisnya', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act
    const res = await agen.delete('/api/media/3').expect(200);
    // Assert
    expect(res.body.pesan).toBe('Media berhasil dihapus');
    await request(app).get('/api/media/3').expect(404);
    expect(await hitungBaris('media')).toBe(daftarMedia.length - 1);
  });

  it('membalas 404 saat menghapus media yang tidak ada', async function () {
    const agen = await masukAdmin();
    await agen.delete('/api/media/999').expect(404);
  });
});
