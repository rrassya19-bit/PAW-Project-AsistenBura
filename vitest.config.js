// Konfigurasi Vitest untuk proyek CommonJS Bura Bura Coffee.
//
// TEKNIK TIRUAN YANG DIPILIH (hasil percobaan awal Tahap 2):
// 1. Seluruh modul aplikasi dimuat dengan createRequire(import.meta.url) agar
//    instance modul sama persis dengan yang dipakai kode sumber lewat require
//    bawaan Node. Import ESM biasa dapat menghasilkan salinan modul berbeda.
// 2. vi.mock tidak dipakai karena tidak menjangkau require CJS. Dependensi
//    diganti dengan vi.spyOn pada objek ekspor (model/service) dan pada
//    pool.query untuk lapisan database.
// 3. Klien Gemini disuntikkan lewat geminiService.aturKlien(klienPalsu).
module.exports = {
  test: {
    // Lingkungan Node karena aplikasi berjalan di server Express
    environment: 'node',
    // Semua berkas test berada di tests/**/*.test.js
    include: ['tests/**/*.test.js'],
    // Setup per berkas test: lingkungan, blokir jaringan, restore mocks
    setupFiles: ['tests/setup/test-setup.js'],
    // Setup global sekali sebelum semua test: menyiapkan database bura_test
    globalSetup: ['tests/setup/global-setup.js'],
    // Berkas test berjalan berurutan dan terisolasi agar database test serta
    // keadaan global modul (cache, rate limit) tidak saling mengganggu
    fileParallelism: false,
    pool: 'forks',
    isolate: true,
    maxWorkers: 1,
    // Batas waktu test dan hook dibuat longgar untuk operasi database lokal
    testTimeout: 15000,
    hookTimeout: 30000,
    // Beri waktu afterAll menutup pool dan store sesi sebelum worker berhenti
    teardownTimeout: 10000,
    // Cakupan kode sumber aplikasi; berkas di luar daftar tidak dihitung
    coverage: {
      provider: 'v8',
      include: [
        'app.js',
        'config/**/*.js',
        'controllers/**/*.js',
        'middlewares/**/*.js',
        'models/**/*.js',
        'routes/**/*.js',
        'services/**/*.js',
        'utils/**/*.js',
      ],
      // Hanya berkas non-logika yang dikecualikan dari pengukuran
      exclude: [
        'scripts/**',
        'database/**',
        'views/**',
        'assets/**',
        'tests/**',
        'coverage/**',
      ],
      reporter: ['text', 'html', 'json-summary'],
      reportsDirectory: './coverage',
      // Ambang minimal agar penurunan cakupan langsung terlihat saat CI lokal
      thresholds: {
        statements: 80,
        branches: 80,
        functions: 80,
        lines: 80,
      },
    },
  },
};
