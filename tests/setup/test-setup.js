// Setup per berkas test. Pada Tahap 2 berkas ini masih minimal; pengaturan
// lingkungan uji lengkap ditambahkan pada Tahap 3.
import { afterEach, vi } from 'vitest';

// Jaringan keluar diblokir agar tidak ada test yang menghubungi layanan nyata
globalThis.fetch = function fetchDiblokir() {
  throw new Error('Jaringan dinonaktifkan saat test');
};

// Seluruh mock dan spy dikembalikan setelah tiap test agar tidak bocor
afterEach(function () {
  vi.restoreAllMocks();
});
