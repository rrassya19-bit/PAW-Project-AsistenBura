// Test integrasi autentikasi admin memakai app Express dan sesi nyata.
// Mengapa: alur cookie, pengalihan, dan perlindungan rute admin hanya terbukti
// benar saat dijalankan lewat seluruh middleware.
import { describe, it, expect, beforeEach } from 'vitest';
import { createRequire } from 'node:module';
import { app, request, agenBaru } from '../setup/aplikasi.js';
import { kosongkanTabel } from '../setup/dbTest.js';
import { kredensialAdmin, kredensialSalah } from '../fixtures/admin.js';

const requireCjs = createRequire(import.meta.url);
const batasLogin = requireCjs('../../middlewares/batasLogin');

beforeEach(async function () {
  batasLogin.setelUlangBatasLogin();
  await kosongkanTabel();
});

describe('halaman login', function () {
  it('menampilkan form login untuk pengunjung', async function () {
    const res = await request(app).get('/admin/login').expect(200);
    expect(res.text).toContain('Masuk Admin');
  });

  it('mengalihkan area admin ke login dengan next aman', async function () {
    const res = await request(app).get('/admin').expect(302);
    expect(res.headers.location).toBe('/admin/login?next=%2Fadmin');
  });
});

describe('login API', function () {
  it('menolak kata sandi salah', async function () {
    const res = await request(app).post('/api/admin/login').send(kredensialSalah).expect(401);
    expect(res.body.pesan).toBe('Username atau password salah');
  });

  it('menolak permintaan lintas situs', async function () {
    await request(app)
      .post('/api/admin/login')
      .set('Sec-Fetch-Site', 'cross-site')
      .send(kredensialAdmin)
      .expect(403);
  });

  it('menerima kredensial benar lalu sesi aktif', async function () {
    // Arrange
    const agen = agenBaru();
    // Act
    const masuk = await agen.post('/api/admin/login').send(kredensialAdmin).expect(200);
    // Assert
    expect(masuk.body.success).toBe(true);
    const sesi = await agen.get('/api/admin/sesi').expect(200);
    expect(sesi.body.data.username).toBe(kredensialAdmin.username);
  });

  it('melaporkan 401 tanpa sesi', async function () {
    const res = await request(app).get('/api/admin/sesi').expect(401);
    expect(res.body.pesan).toBe('Login admin diperlukan');
  });

  it('logout menghapus sesi', async function () {
    // Arrange
    const agen = agenBaru();
    await agen.post('/api/admin/login').send(kredensialAdmin).expect(200);
    // Act
    const keluar = await agen.post('/api/admin/logout').expect(200);
    // Assert
    expect(keluar.body).toEqual({ success: true });
    await agen.get('/api/admin/sesi').expect(401);
  });
});

describe('login halaman', function () {
  it('mengalihkan ke tujuan internal setelah berhasil', async function () {
    // Arrange
    const agen = agenBaru();
    // Act
    const res = await agen
      .post('/admin/login')
      .type('form')
      .send({ ...kredensialAdmin, next: '/admin/foto' })
      .expect(302);
    // Assert
    expect(res.headers.location).toBe('/admin/foto');
    await agen.get('/admin').expect(200);
  });

  it('mengabaikan next eksternal', async function () {
    const agen = agenBaru();
    const res = await agen
      .post('/admin/login')
      .type('form')
      .send({ ...kredensialAdmin, next: 'https://evil.example.com' })
      .expect(302);
    expect(res.headers.location).toBe('/admin');
  });

  it('mengalihkan halaman login ke admin bila sudah masuk', async function () {
    // Arrange
    const agen = agenBaru();
    await agen.post('/api/admin/login').send(kredensialAdmin).expect(200);
    // Act
    const res = await agen.get('/admin/login').expect(302);
    // Assert
    expect(res.headers.location).toBe('/admin');
  });
});
