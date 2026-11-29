// Berkas percobaan awal (spike) sementara. Membuktikan teknik tiruan yang
// berfungsi pada project CommonJS ini sebelum test sungguhan ditulis.
import { createRequire } from 'node:module';
import { describe, it, expect, vi } from 'vitest';

// Instance require yang sama dengan require bawaan Node di kode sumber
const requireCjs = createRequire(import.meta.url);

// Lingkungan minimal agar modul konfigurasi tidak memakai nilai produksi
process.env.DB_NAME = 'bura_test';
process.env.GEMINI_API_KEY = 'kunci-palsu-untuk-uji';
process.env.GEMINI_MODEL = 'model-palsu';

describe('spike teknik tiruan', function () {
  it('(i) dapat memuat modul CJS', function () {
    const { buatSlug } = requireCjs('../../utils/slug');
    expect(buatSlug('Filter (Seasonal)')).toBe('filter-seasonal');
  });

  it('(ii) vi.spyOn(pool, query) memengaruhi model', async function () {
    const { pool } = requireCjs('../../config/database');
    const produkModel = requireCjs('../../models/produkModel');
    const spy = vi.spyOn(pool, 'query').mockResolvedValue({ rows: [] });

    const hasil = await produkModel.ambilSemua();

    expect(spy).toHaveBeenCalled();
    expect(hasil).toEqual([]);
  });

  it('(iii) vi.spyOn(model) memengaruhi controller', async function () {
    const produkModel = requireCjs('../../models/produkModel');
    const produkController = requireCjs('../../controllers/produkController');
    const contoh = [{ id: 1, nama: 'Magic' }];
    const spy = vi.spyOn(produkModel, 'ambilSemua').mockResolvedValue(contoh);
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };

    await produkController.daftar({}, res, function () {});

    expect(spy).toHaveBeenCalledTimes(1);
    expect(res.json).toHaveBeenCalledWith(contoh);
  });

  it('(iv) geminiService.aturKlien berfungsi', async function () {
    const geminiService = requireCjs('../../services/geminiService');
    const generateContent = vi.fn().mockResolvedValue({
      text: '{"ok":true}',
      candidates: [{ finishReason: 'STOP' }],
    });
    geminiService.aturKlien({ models: { generateContent } });

    const teks = await geminiService.hasilkanKonten({
      instruksiSistem: 'sistem',
      konten: [{ role: 'user', parts: [{ text: 'halo' }] }],
      konfigurasi: {},
    });

    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(teks).toBe('{"ok":true}');
    geminiService.setelUlang();
  });

  it('(v) instance modul sama dengan yang dipegang kode sumber', async function () {
    const produkModel = requireCjs('../../models/produkModel');
    const konteksService = requireCjs('../../services/konteksService');
    const spy = vi.spyOn(produkModel, 'ambilSemua').mockResolvedValue([]);
    vi.spyOn(requireCjs('../../models/mediaModel'), 'ambilSemua').mockResolvedValue([]);

    await konteksService.bangunKonteks();

    expect(spy).toHaveBeenCalled();
    konteksService.kosongkanCache();
  });
});

