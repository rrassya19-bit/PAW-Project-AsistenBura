// Test integrasi caption media lama: validasi, pemetaan galat, dan Gemini tiruan.
// Mengapa: endpoint ini memanggil model dan harus memetakan setiap galat ke
// status HTTP yang benar tanpa pernah memanggil layanan nyata.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createRequire } from 'node:module';
import { app, request, masukAdmin } from '../setup/aplikasi.js';
import { kosongkanTabel, isiMedia } from '../setup/dbTest.js';
import { daftarMedia } from '../fixtures/media.js';
import { contohCaptionValid } from '../fixtures/gemini.js';

const requireCjs = createRequire(import.meta.url);
const geminiService = requireCjs('../../services/geminiService');
const captionService = requireCjs('../../services/captionService');
const batasLaju = requireCjs('../../middlewares/batasLaju');

// Tiga caption aman untuk jalur sukses
const CAPTION_AMAN = [
  'Suasana hangat untuk menikmati sore.',
  'Secangkir kopi dan ruang yang tenang.',
  'Mampir dan nikmati waktu yang lambat.',
];

beforeEach(async function () {
  vi.spyOn(console, 'log').mockImplementation(function () {});
  batasLaju.setelUlangBatasLaju();
  geminiService.setelUlang();
  await kosongkanTabel();
  await isiMedia(daftarMedia);
});

describe('POST /api/admin/caption', function () {
  it('menolak permintaan tanpa sesi admin', async function () {
    // Act & Assert
    await request(app).post('/api/admin/caption').send({ mediaId: 3 }).expect(401);
  });

  it('menolak mediaId yang tidak valid', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act & Assert
    await agen.post('/api/admin/caption').send({ mediaId: 'abc' }).expect(400);
  });

  it('membalas 404 bila media tidak ada', async function () {
    // Arrange
    const agen = await masukAdmin();
    // Act
    const res = await agen.post('/api/admin/caption').send({ mediaId: 999 }).expect(404);
    // Assert
    expect(res.body.pesan).toBe('Media tidak ditemukan');
  });

  it('membuat tiga caption dari Gemini tiruan', async function () {
    // Arrange
    const agen = await masukAdmin();
    vi.spyOn(geminiService, 'hasilkanKonten').mockResolvedValue(
      contohCaptionValid().text
    );
    // Act
    const res = await agen.post('/api/admin/caption').send({ mediaId: 3 }).expect(200);
    // Assert
    expect(res.body.caption).toEqual(CAPTION_AMAN);
  });

  it('membalas 502 bila keluaran model tidak aman', async function () {
    // Arrange
    const agen = await masukAdmin();
    vi.spyOn(geminiService, 'hasilkanKonten').mockResolvedValue(
      JSON.stringify({
        caption: [CAPTION_AMAN[0], CAPTION_AMAN[1], 'Kopi terbaik di kota.'],
      })
    );
    // Act & Assert
    await agen.post('/api/admin/caption').send({ mediaId: 3 }).expect(502);
  });

  it('membalas 400 bila foto tidak dapat dibaca', async function () {
    // Arrange
    const agen = await masukAdmin();
    vi.spyOn(captionService, 'sarankan').mockRejectedValue(
      new captionService.GalatCaption(
        captionService.KODE_CAPTION.FOTO_TIDAK_TERBACA,
        'Foto tidak dapat dibaca.'
      )
    );
    // Act
    const res = await agen.post('/api/admin/caption').send({ mediaId: 1 }).expect(400);
    // Assert
    expect(res.body.pesan).toBe('Foto tidak dapat dibaca.');
  });

  it('membalas 429 bila kuota Gemini habis', async function () {
    // Arrange
    const agen = await masukAdmin();
    vi.spyOn(geminiService, 'hasilkanKonten').mockRejectedValue(
      new geminiService.GalatGemini(geminiService.KODE.KUOTA_HABIS, 'kuota habis')
    );
    // Act
    const res = await agen.post('/api/admin/caption').send({ mediaId: 3 }).expect(429);
    // Assert
    expect(res.body.pesan).toContain('sibuk');
  });

  it('membalas 502 untuk galat Gemini lain', async function () {
    // Arrange
    const agen = await masukAdmin();
    vi.spyOn(geminiService, 'hasilkanKonten').mockRejectedValue(
      new geminiService.GalatGemini('GALAT_LAIN', 'galat tidak dikenal')
    );
    // Act
    const res = await agen.post('/api/admin/caption').send({ mediaId: 3 }).expect(502);
    // Assert
    expect(res.body.pesan).toBeDefined();
  });

  it('membalas 503 bila Gemini belum dikonfigurasi', async function () {
    // Arrange
    const agen = await masukAdmin();
    vi.spyOn(geminiService, 'hasilkanKonten').mockRejectedValue(
      new geminiService.GalatGemini(geminiService.KODE.KUNCI_BELUM_ADA, 'belum siap')
    );
    // Act
    const res = await agen.post('/api/admin/caption').send({ mediaId: 3 }).expect(503);
    // Assert
    expect(res.body.pesan).toContain('belum dikonfigurasi');
  });

  it('membalas 504 bila Gemini melewati batas waktu', async function () {
    // Arrange
    const agen = await masukAdmin();
    vi.spyOn(geminiService, 'hasilkanKonten').mockRejectedValue(
      new geminiService.GalatGemini(geminiService.KODE.TIMEOUT, 'waktu habis')
    );
    // Act
    const res = await agen.post('/api/admin/caption').send({ mediaId: 3 }).expect(504);
    // Assert
    expect(res.body.pesan).toContain('batas waktu');
  });
});
