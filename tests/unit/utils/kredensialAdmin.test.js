// Menguji utils/kredensialAdmin: pemeriksaan kredensial dan kesiapan konfigurasi.
// Mengapa: kesalahan di sini bisa membuka area admin atau menolak admin sah.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const kredensialAdmin = requireCjs('../../../utils/kredensialAdmin');

// Nilai lingkungan dikembalikan setelah tiap test agar tidak bocor
const nilaiAwal = {
  ADMIN_USER: process.env.ADMIN_USER,
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  SESSION_SECRET: process.env.SESSION_SECRET,
};

function pasangLingkunganValid() {
  process.env.ADMIN_USER = 'admin-uji';
  process.env.ADMIN_PASSWORD = 'sandi-uji-1234567';
  process.env.SESSION_SECRET = 'a'.repeat(48);
}

beforeEach(function () {
  pasangLingkunganValid();
  kredensialAdmin.setelUlangLogKonfigurasi();
});

afterEach(function () {
  process.env.ADMIN_USER = nilaiAwal.ADMIN_USER;
  process.env.ADMIN_PASSWORD = nilaiAwal.ADMIN_PASSWORD;
  process.env.SESSION_SECRET = nilaiAwal.SESSION_SECRET;
});

describe('cekKredensial', function () {
  it('menerima username dan password yang benar', function () {
    expect(kredensialAdmin.cekKredensial('admin-uji', 'sandi-uji-1234567')).toBe(true);
  });

  it('menolak password yang salah', function () {
    expect(kredensialAdmin.cekKredensial('admin-uji', 'salah')).toBe(false);
  });

  it('menolak username yang salah', function () {
    expect(kredensialAdmin.cekKredensial('bukan-admin', 'sandi-uji-1234567')).toBe(false);
  });

  it('mengabaikan perbedaan huruf besar kecil pada username', function () {
    expect(kredensialAdmin.cekKredensial('ADMIN-UJI', 'sandi-uji-1234567')).toBe(true);
  });

  it('membuang spasi di ujung username dan password', function () {
    // Password tidak di-trim oleh kode sumber, jadi spasi di ujung harus ditolak
    expect(kredensialAdmin.cekKredensial('  admin-uji  ', 'sandi-uji-1234567')).toBe(true);
    expect(kredensialAdmin.cekKredensial('admin-uji', ' sandi-uji-1234567 ')).toBe(false);
  });

  it('tidak melempar saat panjang nilai berbeda', function () {
    expect(function () {
      kredensialAdmin.cekKredensial('a', 'b');
    }).not.toThrow();
    expect(kredensialAdmin.cekKredensial('a', 'b')).toBe(false);
  });
});

describe('periksaKonfigurasi', function () {
  it('menyatakan siap bila seluruh variabel valid', function () {
    // Act
    const status = kredensialAdmin.periksaKonfigurasi();
    // Assert
    expect(status.siap).toBe(true);
    expect(status.alasan).toBe('');
    expect(status.sandiPendek).toBe(false);
  });

  it('melaporkan ADMIN_USER kosong', function () {
    process.env.ADMIN_USER = '';
    const status = kredensialAdmin.periksaKonfigurasi();
    expect(status.siap).toBe(false);
    expect(status.masalah).toContain('ADMIN_USER kosong');
  });

  it('melaporkan ADMIN_PASSWORD kosong', function () {
    process.env.ADMIN_PASSWORD = '';
    const status = kredensialAdmin.periksaKonfigurasi();
    expect(status.masalah).toContain('ADMIN_PASSWORD kosong');
  });

  it('melaporkan SESSION_SECRET kosong', function () {
    process.env.SESSION_SECRET = '';
    const status = kredensialAdmin.periksaKonfigurasi();
    expect(status.masalah).toContain('SESSION_SECRET kosong');
  });

  it('membedakan rahasia 31 dan 32 karakter', function () {
    process.env.SESSION_SECRET = 'x'.repeat(31);
    expect(kredensialAdmin.periksaKonfigurasi().siap).toBe(false);

    process.env.SESSION_SECRET = 'x'.repeat(32);
    expect(kredensialAdmin.periksaKonfigurasi().siap).toBe(true);
  });

  it('menandai sandi pendek di bawah sepuluh karakter', function () {
    process.env.ADMIN_PASSWORD = 'pendek';
    const status = kredensialAdmin.periksaKonfigurasi();
    expect(status.sandiPendek).toBe(true);
    expect(status.siap).toBe(true);
  });
});

describe('catatKonfigurasiBelumSiap', function () {
  it('mencatat paling banyak sekali dalam satu menit', function () {
    // Arrange
    vi.useFakeTimers();
    const log = vi.spyOn(console, 'log').mockImplementation(function () {});
    const status = { alasan: 'ADMIN_USER kosong' };
    // Act: panggilan kedua dalam jendela yang sama tidak dicatat
    kredensialAdmin.catatKonfigurasiBelumSiap({ method: 'GET', originalUrl: '/admin' }, status);
    kredensialAdmin.catatKonfigurasiBelumSiap({ method: 'GET', originalUrl: '/admin' }, status);
    // Assert
    expect(log).toHaveBeenCalledTimes(1);
    // Act: setelah lebih dari 60 detik, pencatatan boleh lagi
    vi.advanceTimersByTime(60001);
    kredensialAdmin.catatKonfigurasiBelumSiap({ method: 'GET', originalUrl: '/admin' }, status);
    expect(log).toHaveBeenCalledTimes(2);
  });
});
