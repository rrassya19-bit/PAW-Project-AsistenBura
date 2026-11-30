// Menguji services/captionService dengan model dan Gemini ditiru.
// Mengapa: media hilang, format foto salah, dan caption tidak aman harus
// ditolak sebelum sampai ke admin.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { bufferPng, bufferJpeg } from '../../fixtures/berkas.js';

const requireCjs = createRequire(import.meta.url);
const captionService = requireCjs('../../../services/captionService');
const geminiService = requireCjs('../../../services/geminiService');
const mediaModel = requireCjs('../../../models/mediaModel');
const mediaBerkas = requireCjs('../../../utils/mediaBerkas');

// Tiga caption yang lolos aturan guardrail
const CAPTION_AMAN = [
  'Suasana hangat untuk menikmati sore.',
  'Secangkir kopi dan ruang yang tenang.',
  'Mampir dan nikmati waktu yang lambat.',
];

// Berkas uji dibuat di folder sementara ASET_DIR lalu dihapus lagi
let berkasUji = [];

function tulisBerkas(nama, isi) {
  fs.mkdirSync(mediaBerkas.folderFoto, { recursive: true });
  const lokasi = path.join(mediaBerkas.folderFoto, nama);
  fs.writeFileSync(lokasi, isi);
  berkasUji.push(lokasi);
  return '/media/galeri/' + nama;
}

beforeEach(function () {
  vi.spyOn(console, 'log').mockImplementation(function () {});
  geminiService.setelUlang();
  vi.spyOn(mediaModel, 'ambilBerdasarkanId').mockResolvedValue(null);
  vi.spyOn(geminiService, 'hasilkanKonten').mockResolvedValue(
    JSON.stringify({ caption: CAPTION_AMAN })
  );
});

afterEach(function () {
  berkasUji.forEach(function (lokasi) {
    try {
      fs.unlinkSync(lokasi);
    } catch (galat) {
      // Berkas mungkin sudah dihapus test
    }
  });
  berkasUji = [];
  geminiService.setelUlang();
});

describe('captionService.sarankan', function () {
  it('menolak media yang tidak ada', async function () {
    await expect(captionService.sarankan({ mediaId: 99 })).rejects.toMatchObject({
      kode: captionService.KODE_CAPTION.MEDIA_TIDAK_ADA,
    });
  });

  it('menghasilkan tiga caption untuk video tanpa melampirkan gambar', async function () {
    // Arrange
    mediaModel.ambilBerdasarkanId.mockResolvedValue({
      id: 1,
      jenis: 'video',
      judul: 'Proses seduh',
      berkas: '/media/video/proses.mp4',
    });
    // Act
    const hasil = await captionService.sarankan({ mediaId: 1, catatan: 'fokus ke suasana' });
    // Assert
    expect(hasil.caption).toHaveLength(3);
    const payload = geminiService.hasilkanKonten.mock.calls[0][0];
    expect(payload.konten[0].parts).toHaveLength(1);
    expect(payload.konten[0].parts[0].text).toContain('tiga pilihan caption');
    expect(payload.instruksiSistem).toContain('fokus ke suasana');
  });

  it('melampirkan foto sebagai inlineData untuk media foto', async function () {
    // Arrange
    const berkas = tulisBerkas('suasana.png', bufferPng);
    mediaModel.ambilBerdasarkanId.mockResolvedValue({
      id: 2,
      jenis: 'foto',
      judul: 'Suasana',
      berkas,
    });
    // Act
    await captionService.sarankan({ mediaId: 2 });
    // Assert
    const bagian = geminiService.hasilkanKonten.mock.calls[0][0].konten[0].parts;
    expect(bagian[0].inlineData.mimeType).toBe('image/png');
    expect(bagian[0].inlineData.data.length).toBeGreaterThan(0);
  });

  it('menolak foto yang berkasnya tidak ada', async function () {
    mediaModel.ambilBerdasarkanId.mockResolvedValue({
      id: 3,
      jenis: 'foto',
      judul: 'Hilang',
      berkas: '/media/galeri/tidak-ada.png',
    });
    await expect(captionService.sarankan({ mediaId: 3 })).rejects.toMatchObject({
      kode: captionService.KODE_CAPTION.FOTO_TIDAK_TERBACA,
    });
  });

  it('menolak path foto yang keluar dari folder aset', async function () {
    mediaModel.ambilBerdasarkanId.mockResolvedValue({
      id: 4,
      jenis: 'foto',
      judul: 'Traversal',
      berkas: '/media/../rahasia.png',
    });
    await expect(captionService.sarankan({ mediaId: 4 })).rejects.toMatchObject({
      kode: captionService.KODE_CAPTION.FOTO_TIDAK_TERBACA,
    });
  });

  it('menolak format foto yang tidak didukung', async function () {
    // Arrange
    const berkas = tulisBerkas('animasi.gif', bufferPng);
    mediaModel.ambilBerdasarkanId.mockResolvedValue({
      id: 5,
      jenis: 'foto',
      judul: 'Gif',
      berkas,
    });
    // Act & Assert
    await expect(captionService.sarankan({ mediaId: 5 })).rejects.toMatchObject({
      kode: captionService.KODE_CAPTION.FORMAT_TIDAK_DIDUKUNG,
    });
  });

  it('menolak foto yang melebihi 3 MB', async function () {
    // Arrange: buffer sedikit di atas batas
    const besar = Buffer.alloc(3 * 1024 * 1024 + 1);
    const berkas = tulisBerkas('besar.jpg', besar);
    mediaModel.ambilBerdasarkanId.mockResolvedValue({
      id: 6,
      jenis: 'foto',
      judul: 'Besar',
      berkas,
    });
    // Act & Assert
    await expect(captionService.sarankan({ mediaId: 6 })).rejects.toMatchObject({
      kode: captionService.KODE_CAPTION.TERLALU_BESAR,
    });
  });

  it('menolak bila caption aman kurang dari tiga', async function () {
    // Arrange: satu caption memakai kata terlarang
    geminiService.hasilkanKonten.mockResolvedValue(
      JSON.stringify({ caption: [CAPTION_AMAN[0], CAPTION_AMAN[1], 'Kopi terbaik di kota.'] })
    );
    mediaModel.ambilBerdasarkanId.mockResolvedValue({
      id: 7,
      jenis: 'video',
      judul: 'Video',
      berkas: '/media/video/v.mp4',
    });
    // Act & Assert
    await expect(captionService.sarankan({ mediaId: 7 })).rejects.toMatchObject({
      kode: captionService.KODE_CAPTION.KELUARAN_TIDAK_VALID,
    });
  });

  it('menolak keluaran yang bukan JSON', async function () {
    geminiService.hasilkanKonten.mockResolvedValue('bukan json');
    mediaModel.ambilBerdasarkanId.mockResolvedValue({
      id: 8,
      jenis: 'video',
      judul: 'Video',
      berkas: '/media/video/v.mp4',
    });
    await expect(captionService.sarankan({ mediaId: 8 })).rejects.toMatchObject({
      kode: captionService.KODE_CAPTION.KELUARAN_TIDAK_VALID,
    });
  });

  it('menerima foto jpeg yang valid', async function () {
    // Arrange
    const berkas = tulisBerkas('menu.jpeg', bufferJpeg);
    mediaModel.ambilBerdasarkanId.mockResolvedValue({
      id: 9,
      jenis: 'foto',
      judul: 'Menu',
      berkas,
    });
    // Act
    const hasil = await captionService.sarankan({ mediaId: 9 });
    // Assert
    expect(hasil.caption).toHaveLength(3);
    const bagian = geminiService.hasilkanKonten.mock.calls[0][0].konten[0].parts;
    expect(bagian[0].inlineData.mimeType).toBe('image/jpeg');
  });
});
