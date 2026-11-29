// Menguji utils/sesiAdmin: masa berlaku sesi admin.
// Mengapa: batas 8 jam melindungi area admin dari sesi yang terlalu lama.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const { sesiAdminAktif } = requireCjs('../../../utils/sesiAdmin');

// Waktu sekarang dipalsukan agar batas 8 jam dapat diuji tanpa menunggu
const SEKARANG = 1_700_000_000_000;
const DELAPAN_JAM = 8 * 60 * 60 * 1000;

afterEach(function () {
  vi.restoreAllMocks();
});

describe('sesiAdminAktif', function () {
  it('menganggap sesi aktif bila belum lewat 8 jam', function () {
    // Arrange
    vi.spyOn(Date, 'now').mockReturnValue(SEKARANG);
    const sesi = { adminId: 1, mulai: SEKARANG - DELAPAN_JAM + 1000 };
    // Act & Assert
    expect(sesiAdminAktif(sesi)).toBe(true);
  });

  it('menolak sesi yang tepat lewat 8 jam', function () {
    // Arrange
    vi.spyOn(Date, 'now').mockReturnValue(SEKARANG);
    const sesi = { adminId: 1, mulai: SEKARANG - DELAPAN_JAM - 1 };
    // Act & Assert
    expect(sesiAdminAktif(sesi)).toBe(false);
  });

  it('menolak permintaan tanpa sesi', function () {
    expect(sesiAdminAktif(null)).toBe(false);
    expect(sesiAdminAktif(undefined)).toBe(false);
    expect(sesiAdminAktif({})).toBe(false);
  });

  it('menolak sesi dengan waktu mulai tidak valid', function () {
    expect(sesiAdminAktif({ adminId: 1, mulai: 'bukan-angka' })).toBe(false);
  });
});
