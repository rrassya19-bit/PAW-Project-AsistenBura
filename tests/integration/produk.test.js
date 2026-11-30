// Test integrasi CRUD produk lewat rute Express dan database bura_test.
// Mengapa: membuktikan validasi, autentikasi, dan query SQL bekerja bersama.
import { describe, it, expect, beforeEach } from 'vitest';
import { app, request, masukAdmin } from '../setup/aplikasi.js';
import { kosongkanTabel, isiProduk, hitungBaris } from '../setup/dbTest.js';
import { daftarProduk, produkBaru } from '../fixtures/produk.js';

beforeEach(async function () {
  await kosongkanTabel();
  await isiProduk(daftarProduk);
});

describe('membaca produk', function () {
  it('mengembalikan seluruh produk terurut', async function () {
    const res = await request(app).get('/api/produk').expect(200);
    expect(res.body).toHaveLength(daftarProduk.length);
    expect(res.body[0].nama).toBe(daftarProduk[0].nama);
    expect(res.body[1].hargaMaks).toBe(37000);
  });

  it('mengembalikan satu produk berdasarkan id', async function () {
    const res = await request(app).get('/api/produk/2').expect(200);
    expect(res.body.nama).toBe('Magic');
  });

  it('membalas 404 untuk id yang tidak ada', async function () {
    const res = await request(app).get('/api/produk/999').expect(404);
    expect(res.body.pesan).toBe('Produk tidak ditemukan');
  });

  it('menolak id bukan angka dengan 400', async function () {
    await request(app).get('/api/produk/abc').expect(400);
  });
});

describe('menulis produk', function () {
  it('menolak permintaan tanpa sesi admin', async function () {
    await request(app).post('/api/produk').send(produkBaru).expect(401);
  });

  it('menolak body yang tidak valid', async function () {
    const agen = await masukAdmin();
    const res = await agen.post('/api/produk').send({ nama: '', harga: -1 }).expect(400);
    expect(res.body.pesan).toBe('Validasi gagal');
    expect(res.body.kesalahan.length).toBeGreaterThan(0);
  });

  it('membuat produk baru dan menyimpannya', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act
    const res = await agen.post('/api/produk').send(produkBaru).expect(201);
    // Assert
    expect(res.body.nama).toBe(produkBaru.nama);
    expect(await hitungBaris('produk')).toBe(daftarProduk.length + 1);
  });

  it('mengubah produk yang ada', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act
    const res = await agen
      .put('/api/produk/2')
      .send({ ...produkBaru, nama: 'Magic Baru' })
      .expect(200);
    // Assert
    expect(res.body.nama).toBe('Magic Baru');
    const detail = await request(app).get('/api/produk/2').expect(200);
    expect(detail.body.nama).toBe('Magic Baru');
  });

  it('membalas 404 saat mengubah produk yang tidak ada', async function () {
    const agen = await masukAdmin();
    await agen.put('/api/produk/999').send(produkBaru).expect(404);
  });

  it('menghapus produk lalu menghilangkannya dari daftar', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act
    const res = await agen.delete('/api/produk/2').expect(200);
    // Assert
    expect(res.body.pesan).toBe('Produk berhasil dihapus');
    await request(app).get('/api/produk/2').expect(404);
    expect(await hitungBaris('produk')).toBe(daftarProduk.length - 1);
  });

  it('membalas 404 saat menghapus produk yang tidak ada', async function () {
    const agen = await masukAdmin();
    await agen.delete('/api/produk/999').expect(404);
  });
});
