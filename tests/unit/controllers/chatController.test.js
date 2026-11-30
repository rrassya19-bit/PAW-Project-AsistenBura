// Menguji controllers/chatController dengan service ditiru.
// Mengapa: setiap kode galat Gemini harus dipetakan ke status HTTP yang tepat
// agar UI dapat menampilkan pesan yang benar.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';
import { buatReq, buatRes, buatNext } from '../../fixtures/http.js';

const requireCjs = createRequire(import.meta.url);
const chatController = requireCjs('../../../controllers/chatController');
const chatService = requireCjs('../../../services/chatService');
const geminiService = requireCjs('../../../services/geminiService');
const instruksi = requireCjs('../../../config/instruksi');

beforeEach(function () {
  vi.spyOn(chatService, 'jawab').mockResolvedValue({
    jawaban: 'Halo, selamat datang.',
    dalamKonteks: true,
    menuDirujuk: [],
  });
});

afterEach(function () {
  vi.restoreAllMocks();
});

function galatGemini(kode) {
  return new geminiService.GalatGemini(kode, 'uji');
}

describe('chatController.kirim', function () {
  it('mengirim jawaban service sebagai JSON', async function () {
    // Arrange
    const req = buatReq({ tambahan: { pesanChat: 'Halo' } });
    const res = buatRes();
    // Act
    await chatController.kirim(req, res, buatNext());
    // Assert
    expect(chatService.jawab).toHaveBeenCalledWith({ pesan: 'Halo', ip: '127.0.0.1' });
    expect(res.catatan.body.jawaban).toBe('Halo, selamat datang.');
  });

  it('memetakan KUNCI_BELUM_ADA menjadi 503', async function () {
    chatService.jawab.mockRejectedValue(galatGemini(geminiService.KODE.KUNCI_BELUM_ADA));
    const res = buatRes();
    await chatController.kirim(buatReq({ tambahan: { pesanChat: 'Halo' } }), res, buatNext());
    expect(res.catatan.status).toBe(503);
  });

  it('memetakan KUOTA_HABIS menjadi 429', async function () {
    chatService.jawab.mockRejectedValue(galatGemini(geminiService.KODE.KUOTA_HABIS));
    const res = buatRes();
    await chatController.kirim(buatReq({ tambahan: { pesanChat: 'Halo' } }), res, buatNext());
    expect(res.catatan.status).toBe(429);
  });

  it('memetakan TIMEOUT menjadi 504', async function () {
    chatService.jawab.mockRejectedValue(galatGemini(geminiService.KODE.TIMEOUT));
    const res = buatRes();
    await chatController.kirim(buatReq({ tambahan: { pesanChat: 'Halo' } }), res, buatNext());
    expect(res.catatan.status).toBe(504);
  });

  it('memetakan galat Gemini lain menjadi 502 dengan pesan umum', async function () {
    chatService.jawab.mockRejectedValue(galatGemini(geminiService.KODE.KOSONG));
    const res = buatRes();
    await chatController.kirim(buatReq({ tambahan: { pesanChat: 'Halo' } }), res, buatNext());
    expect(res.catatan.status).toBe(502);
    expect(res.catatan.body.pesan).toBe(instruksi.PESAN_GAGAL_UMUM);
  });

  it('meneruskan galat non-Gemini ke error handler', async function () {
    const galat = new Error('database');
    chatService.jawab.mockRejectedValue(galat);
    const next = buatNext();
    await chatController.kirim(buatReq({ tambahan: { pesanChat: 'Halo' } }), buatRes(), next);
    expect(next).toHaveBeenCalledWith(galat);
  });
});
