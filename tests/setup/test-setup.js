// Setup per berkas test: menyiapkan lingkungan uji, memblokir jaringan keluar,
// dan mengembalikan seluruh mock setelah tiap test agar tidak bocor.
import { afterEach, vi } from 'vitest';
import { siapkanLingkunganUji } from './lingkungan.js';

// Lingkungan dipasang sebelum modul aplikasi dimuat oleh berkas test
siapkanLingkunganUji();

// Jaringan keluar diblokir agar tidak ada test yang menghubungi layanan nyata
globalThis.fetch = function fetchDiblokir() {
  throw new Error('Jaringan dinonaktifkan saat test');
};

// Seluruh mock, spy, dan timer palsu dikembalikan setelah tiap test
afterEach(function () {
  vi.restoreAllMocks();
  vi.useRealTimers();
});
