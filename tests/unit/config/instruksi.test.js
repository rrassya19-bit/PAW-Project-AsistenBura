// Menguji config/instruksi: pembangun instruksi sistem untuk chatbot dan caption.
// Mengapa: penanda yang tersisa atau rahasia yang tidak tersisip dapat membuat
// model berperilaku salah atau membocorkan kode rahasia.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const instruksi = requireCjs('../../../config/instruksi');

describe('konstanta pesan', function () {
  it('seluruh pesan standar tidak kosong', function () {
    expect(instruksi.PESAN_TOLAK_TOPIK.length).toBeGreaterThan(0);
    expect(instruksi.PESAN_TIDAK_ADA_DATA.length).toBeGreaterThan(0);
    expect(instruksi.PESAN_ATURAN.length).toBeGreaterThan(0);
    expect(instruksi.PESAN_GAGAL_UMUM.length).toBeGreaterThan(0);
  });
});

describe('bangunInstruksiChat', function () {
  it('mengisi nama kafe, konteks, dan kode rahasia tanpa penanda tersisa', function () {
    // Arrange
    const kode = 'RAHASIA-abc';
    // Act
    const hasil = instruksi.bangunInstruksiChat({
      namaKafe: 'Bura Bura Coffee',
      konteks: 'DAFTAR MENU\n[id=1] Kopi',
      kodeRahasia: kode,
    });
    // Assert
    expect(hasil).toContain('Bura Bura Coffee');
    expect(hasil).toContain('[id=1] Kopi');
    expect(hasil).toContain(kode);
    expect(hasil).not.toContain('{NAMA_KAFE}');
    expect(hasil).not.toContain('{KONTEKS}');
    expect(hasil).not.toContain('{KODE_RAHASIA}');
  });
});

describe('bangunInstruksiCaption', function () {
  it('mengisi jenis, judul, dan catatan admin', function () {
    // Act
    const hasil = instruksi.bangunInstruksiCaption({
      namaKafe: 'Bura Bura Coffee',
      jenis: 'foto',
      judul: 'Suasana Ruang',
      catatan: 'Cahaya pagi',
    });
    // Assert
    expect(hasil).toContain('foto');
    expect(hasil).toContain('Suasana Ruang');
    expect(hasil).toContain('Cahaya pagi');
    expect(hasil).not.toContain('{JENIS}');
    expect(hasil).not.toContain('{JUDUL}');
    expect(hasil).not.toContain('{CATATAN}');
  });

  it('mengganti catatan kosong dengan teks netral', function () {
    const hasil = instruksi.bangunInstruksiCaption({
      namaKafe: 'Bura Bura Coffee',
      jenis: 'video',
      judul: 'Proses Seduh',
      catatan: '   ',
    });
    expect(hasil).toContain('tidak ada');
    expect(hasil).not.toContain('{CATATAN}');
  });
});

describe('bangunInstruksiCaptionChat', function () {
  it('mengisi batas karakter dan kode rahasia', function () {
    // Act
    const hasil = instruksi.bangunInstruksiCaptionChat({
      namaKafe: 'Bura Bura Coffee',
      maksKarakter: 200,
      kodeRahasia: 'RAHASIA-xyz',
    });
    // Assert
    expect(hasil).toContain('200');
    expect(hasil).toContain('RAHASIA-xyz');
    expect(hasil).not.toContain('{MAKS_KARAKTER}');
    expect(hasil).not.toContain('{KODE_RAHASIA}');
    expect(hasil).not.toContain('{NAMA_KAFE}');
  });

  it('memakai batas 150 bila nilai tidak valid', function () {
    const hasil = instruksi.bangunInstruksiCaptionChat({
      namaKafe: 'Bura Bura Coffee',
      maksKarakter: -1,
      kodeRahasia: 'x',
    });
    expect(hasil).toContain('150');
  });
});
