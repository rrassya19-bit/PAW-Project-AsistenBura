// Test integrasi halaman admin: proteksi sesi dan render halaman utama.
// Mengapa: halaman admin memakai data database dan template yang hanya terlihat
// benar saat diminta lewat HTTP dengan sesi nyata.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { app, request, masukAdmin } from '../setup/aplikasi.js';
import { kosongkanTabel, isiProduk, isiMedia } from '../setup/dbTest.js';
import { daftarProduk } from '../fixtures/produk.js';
import { daftarMedia } from '../fixtures/media.js';

// Nilai lingkungan asli dipulihkan setelah test konfigurasi belum siap
const adminUserAsli = process.env.ADMIN_USER;
const adminPasswordAsli = process.env.ADMIN_PASSWORD;

// Mengembalikan variabel lingkungan tanpa menyisakan string "undefined"
function pulihkanEnv(nama, nilai) {
  if (nilai === undefined) {
    delete process.env[nama];
    return;
  }
  process.env[nama] = nilai;
}

beforeEach(async function () {
  vi.spyOn(console, 'log').mockImplementation(function () {});
  await kosongkanTabel();
  await isiProduk(daftarProduk);
  await isiMedia(daftarMedia);
});

afterEach(function () {
  pulihkanEnv('ADMIN_USER', adminUserAsli);
  pulihkanEnv('ADMIN_PASSWORD', adminPasswordAsli);
});

describe('proteksi halaman admin', function () {
  it('mengalihkan tamu ke login dengan tujuan awal', async function () {
    // Act
    const res = await request(app).get('/admin').expect(302);
    // Assert
    expect(res.headers.location).toBe('/admin/login?next=%2Fadmin');
  });

  it('membalas 503 bila konfigurasi admin belum siap', async function () {
    // Arrange
    process.env.ADMIN_USER = '';
    process.env.ADMIN_PASSWORD = '';
    // Act
    const res = await request(app).get('/admin').expect(503);
    // Assert
    expect(res.text).toContain('Akses admin belum dikonfigurasi');
  });
});

describe('halaman produk admin', function () {
  it('merender daftar menu dan tombol tambah', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act
    const res = await agen.get('/admin').expect(200);
    // Assert
    expect(res.text).toContain('Kelola menu Bura Bura.');
    expect(res.text).toContain('Tambah Menu');
    expect(res.text).toContain(daftarProduk[0].nama);
  });

  it('merender form tambah produk', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act
    const res = await agen.get('/admin/tambah').expect(200);
    // Assert
    expect(res.text).toContain('Tambah Produk');
    expect(res.text).toContain('id="form-produk"');
  });

  it('merender form ubah produk yang ada', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act
    const res = await agen.get('/admin/1/ubah').expect(200);
    // Assert
    expect(res.text).toContain('Ubah Produk');
    expect(res.text).toContain('data-id="1"');
  });

  it('membalas 404 untuk id produk yang tidak ada atau tidak valid', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act & Assert
    await agen.get('/admin/999/ubah').expect(404);
    await agen.get('/admin/abc/ubah').expect(404);
  });
});

describe('halaman media admin', function () {
  it('merender daftar foto dan video', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act
    const foto = await agen.get('/admin/foto').expect(200);
    const video = await agen.get('/admin/video').expect(200);
    // Assert
    expect(foto.text).toContain('Kelola foto Bura Bura.');
    expect(video.text).toContain('Kelola video Bura Bura.');
  });

  it('merender form tambah foto dan video', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act
    const foto = await agen.get('/admin/foto/tambah').expect(200);
    const video = await agen.get('/admin/video/tambah').expect(200);
    // Assert
    expect(foto.text).toContain('Tambah Foto');
    expect(video.text).toContain('Tambah Video');
  });

  it('merender form ubah sesuai jenis media', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act
    const foto = await agen.get('/admin/foto/1/ubah').expect(200);
    const video = await agen.get('/admin/video/3/ubah').expect(200);
    // Assert
    expect(foto.text).toContain('Ubah Foto');
    expect(video.text).toContain('Ubah Video');
  });

  it('membalas 404 bila jenis media tidak cocok atau id tidak ada', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act & Assert
    await agen.get('/admin/foto/3/ubah').expect(404);
    await agen.get('/admin/video/1/ubah').expect(404);
    await agen.get('/admin/foto/999/ubah').expect(404);
  });
});

describe('halaman caption admin', function () {
  it('merender halaman AI Caption', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act
    const res = await agen.get('/admin/caption').expect(200);
    // Assert
    expect(res.text).toContain('AI Caption');
    expect(res.text).toContain('data-caption-chat');
  });
});
