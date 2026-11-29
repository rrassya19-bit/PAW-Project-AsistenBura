// Menguji services/geminiService dengan klien tiruan dan timer palsu.
// Mengapa: seluruh galat Gemini harus dinormalisasi ke kode aman, retry dibatasi,
// dan pesan galat tidak boleh memuat API key.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const geminiService = requireCjs('../../../services/geminiService');
const gemini = requireCjs('../../../config/gemini');

// Nilai timeout awal dipulihkan setelah tiap test
const timeoutAwal = gemini.konfigurasi.timeoutMs;

// Menjalankan promise sambil mengendalikan timer palsu tanpa unhandled rejection
async function selesaikan(janji, lamaMs) {
  const hasil = janji.then(
    (nilai) => ({ ok: true, nilai }),
    (galat) => ({ ok: false, galat })
  );
  await vi.advanceTimersByTimeAsync(lamaMs);
  return hasil;
}

// Permintaan standar untuk service
function permintaan() {
  return { instruksiSistem: 'sistem', konten: [], konfigurasi: {} };
}

beforeEach(function () {
  geminiService.setelUlang();
  gemini.konfigurasi.timeoutMs = 1000;
});

afterEach(function () {
  gemini.konfigurasi.timeoutMs = timeoutAwal;
  geminiService.setelUlang();
});

describe('hasilkanKonten', function () {
  it('mengembalikan teks dari respons yang valid', async function () {
    // Arrange
    const klien = {
      models: {
        generateContent: vi.fn().mockResolvedValue({
          text: 'jawaban',
          candidates: [{ finishReason: 'STOP' }],
        }),
      },
    };
    geminiService.aturKlien(klien);
    // Act
    const hasil = await geminiService.hasilkanKonten(permintaan());
    // Assert
    expect(hasil).toBe('jawaban');
    expect(klien.models.generateContent).toHaveBeenCalledTimes(1);
  });

  it('menolak saat Gemini belum dikonfigurasi', async function () {
    // Arrange
    const apiAwal = gemini.konfigurasi.apiKey;
    const modelAwal = gemini.konfigurasi.model;
    gemini.konfigurasi.apiKey = '';
    gemini.konfigurasi.model = '';
    // Act & Assert
    await expect(geminiService.hasilkanKonten(permintaan())).rejects.toMatchObject({
      kode: geminiService.KODE.KUNCI_BELUM_ADA,
    });
    // Restore
    gemini.konfigurasi.apiKey = apiAwal;
    gemini.konfigurasi.model = modelAwal;
  });

  it('mengulang sekali saat kuota habis lalu berhasil', async function () {
    // Arrange
    vi.useFakeTimers();
    const generateContent = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('quota'), { status: 429 }))
      .mockResolvedValueOnce({ text: 'ok', candidates: [{ finishReason: 'STOP' }] });
    geminiService.aturKlien({ models: { generateContent } });
    // Act
    const hasil = await selesaikan(geminiService.hasilkanKonten(permintaan()), 400);
    // Assert
    expect(hasil.ok).toBe(true);
    expect(hasil.nilai).toBe('ok');
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it('membatasi percobaan ulang galat 5xx menjadi tiga panggilan', async function () {
    // Arrange
    vi.useFakeTimers();
    const generateContent = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('server'), { status: 503 }));
    geminiService.aturKlien({ models: { generateContent } });
    // Act
    const hasil = await selesaikan(geminiService.hasilkanKonten(permintaan()), 1000);
    // Assert
    expect(hasil.ok).toBe(false);
    expect(hasil.galat.kode).toBe(geminiService.KODE.GALAT_LAYANAN);
    expect(generateContent).toHaveBeenCalledTimes(3);
  });

  it('mengubah batas waktu menjadi kode TIMEOUT dengan timer palsu', async function () {
    // Arrange
    vi.useFakeTimers();
    const generateContent = vi.fn(function (payload) {
      return new Promise(function (resolve, reject) {
        payload.config.abortSignal.addEventListener('abort', function () {
          const galat = new Error('aborted');
          galat.name = 'AbortError';
          reject(galat);
        });
      });
    });
    geminiService.aturKlien({ models: { generateContent } });
    // Act
    const hasil = await selesaikan(geminiService.hasilkanKonten(permintaan()), 1000);
    // Assert
    expect(hasil.ok).toBe(false);
    expect(hasil.galat.kode).toBe(geminiService.KODE.TIMEOUT);
  });

  it('menolak respons kosong', async function () {
    geminiService.aturKlien({
      models: { generateContent: vi.fn().mockResolvedValue({ candidates: [] }) },
    });
    await expect(geminiService.hasilkanKonten(permintaan())).rejects.toMatchObject({
      kode: geminiService.KODE.KOSONG,
    });
  });

  it('memetakan finishReason SAFETY menjadi DIBLOKIR', async function () {
    geminiService.aturKlien({
      models: {
        generateContent: vi
          .fn()
          .mockResolvedValue({ text: 'x', candidates: [{ finishReason: 'SAFETY' }] }),
      },
    });
    await expect(geminiService.hasilkanKonten(permintaan())).rejects.toMatchObject({
      kode: geminiService.KODE.DIBLOKIR,
    });
  });

  it('memetakan finishReason MAX_TOKENS menjadi TERPOTONG', async function () {
    geminiService.aturKlien({
      models: {
        generateContent: vi
          .fn()
          .mockResolvedValue({ text: 'x', candidates: [{ finishReason: 'MAX_TOKENS' }] }),
      },
    });
    await expect(geminiService.hasilkanKonten(permintaan())).rejects.toMatchObject({
      kode: geminiService.KODE.TERPOTONG,
    });
  });

  it('memetakan promptFeedback blokir menjadi DIBLOKIR', async function () {
    geminiService.aturKlien({
      models: {
        generateContent: vi.fn().mockResolvedValue({
          promptFeedback: { blockReason: 'SAFETY' },
          candidates: [],
        }),
      },
    });
    await expect(geminiService.hasilkanKonten(permintaan())).rejects.toMatchObject({
      kode: geminiService.KODE.DIBLOKIR,
    });
  });

  it('memetakan status 401 menjadi KUNCI_BELUM_ADA', async function () {
    geminiService.aturKlien({
      models: {
        generateContent: vi
          .fn()
          .mockRejectedValue(Object.assign(new Error('unauthorized'), { status: 401 })),
      },
    });
    await expect(geminiService.hasilkanKonten(permintaan())).rejects.toMatchObject({
      kode: geminiService.KODE.KUNCI_BELUM_ADA,
    });
  });

  it('tidak membocorkan API key pada pesan galat', async function () {
    // Arrange
    vi.useFakeTimers();
    const kunci = process.env.GEMINI_API_KEY;
    const generateContent = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error(`gagal dengan kunci ${kunci}`), { status: 503 }));
    geminiService.aturKlien({ models: { generateContent } });
    // Act
    const hasil = await selesaikan(geminiService.hasilkanKonten(permintaan()), 1000);
    // Assert
    expect(hasil.ok).toBe(false);
    expect(hasil.galat.message).not.toContain(kunci);
  });
});
