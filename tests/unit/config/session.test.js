// Menguji konfigurasi sesi: validasi rahasia dan objek yang diekspor.
// Mengapa: rahasia pendek melemahkan tanda tangan cookie admin, sedangkan
// middleware dan store harus tersedia agar sesi dapat dipakai route.
import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const config = requireCjs('../../../config/index');
const sesi = requireCjs('../../../config/session');

// Nilai asli dipulihkan agar mutasi test tidak bocor ke test lain
const rahasiaAsli = config.session.secret;

afterEach(function () {
  config.session.secret = rahasiaAsli;
});

describe('rahasiaValid', function () {
  it('menerima rahasia tepat 32 karakter', function () {
    // Arrange
    config.session.secret = 'x'.repeat(32);
    // Act
    const hasil = sesi.rahasiaValid();
    // Assert
    expect(hasil).toBe(true);
  });

  it('menolak rahasia yang terlalu pendek', function () {
    // Arrange
    config.session.secret = 'x'.repeat(31);
    // Act
    const hasil = sesi.rahasiaValid();
    // Assert
    expect(hasil).toBe(false);
  });

  it('menolak rahasia kosong dan bukan teks', function () {
    // Arrange & Act
    config.session.secret = '   ';
    const kosong = sesi.rahasiaValid();
    config.session.secret = null;
    const bukanTeks = sesi.rahasiaValid();
    // Assert
    expect(kosong).toBe(false);
    expect(bukanTeks).toBe(false);
  });
});

describe('ekspor konfigurasi sesi', function () {
  it('menyediakan middleware dan store dengan close', function () {
    // Assert
    expect(typeof sesi.sessionMiddleware).toBe('function');
    expect(sesi.store).toBeTruthy();
    expect(typeof sesi.store.close).toBe('function');
  });
});
