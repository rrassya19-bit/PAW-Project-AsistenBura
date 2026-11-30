// Test integrasi halaman publik dan status API.
// Mengapa: template EJS merender data dari database; kesalahan nama variabel
// hanya terlihat saat halaman benar-benar diminta.
import { describe, it, expect, beforeEach } from 'vitest';
import { app, request } from '../setup/aplikasi.js';
import { kosongkanTabel, isiProduk, isiMedia } from '../setup/dbTest.js';
import { daftarProduk } from '../fixtures/produk.js';
import { daftarMedia } from '../fixtures/media.js';

beforeEach(async function () {
  await kosongkanTabel();
  await isiProduk(daftarProduk);
  await isiMedia(daftarMedia);
});

describe('halaman publik', function () {
  it('merender beranda dengan menu dari database', async function () {
    const res = await request(app).get('/').expect(200);
    expect(res.text).toContain('Bura Bura Coffee');
    expect(res.text).toContain(daftarProduk[0].nama);
  });

  it('merender halaman galeri', async function () {
    const res = await request(app).get('/galeri').expect(200);
    expect(res.text).toContain('Galeri');
  });

  it('merender halaman video', async function () {
    const res = await request(app).get('/video').expect(200);
    expect(res.text).toContain('Video');
  });

  it('merender halaman 404 untuk alamat tak dikenal', async function () {
    const res = await request(app).get('/tidak-ada-halaman-ini').expect(404);
    expect(res.text).toContain('tidak ditemukan');
  });
});

describe('status API', function () {
  it('melaporkan server dan database aktif', async function () {
    const res = await request(app).get('/api/status').expect(200);
    expect(res.body.status).toBe('aktif');
    expect(res.body.database).toBe('terhubung');
  });

  it('membalas 404 JSON untuk endpoint API tak dikenal', async function () {
    const res = await request(app).get('/api/tidak-ada').expect(404);
    expect(res.body.pesan).toBe('Endpoint tidak ditemukan');
  });
});
