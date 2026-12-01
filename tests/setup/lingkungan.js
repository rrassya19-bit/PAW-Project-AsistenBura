// Menyiapkan variabel lingkungan khusus pengujian sebelum modul aplikasi dimuat.
// Nilai rahasia dibuat di dalam proses dan tidak pernah dicetak. Database yang
// dipakai wajib berakhiran "_test" agar database utama bura_db tidak tersentuh.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// require bawaan Node dipakai agar dotenv dimuat sebagai CommonJS biasa
const requireCjs = createRequire(import.meta.url);

// Akar proyek dihitung dari lokasi berkas ini (tests/setup/lingkungan.js)
const akarProyek = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Folder sementara hanya dihapus bila dibuat oleh helper ini, bukan oleh pemilik
let folderDibuat = false;
let folderAktif = null;

// Menghapus folder aset sementara milik proses test saat ini
export function bersihkanFolderAset() {
  if (!folderDibuat || !folderAktif) {
    return;
  }

  const lokasi = folderAktif;
  folderDibuat = false;
  folderAktif = null;

  try {
    // Hanya folder yang dibuat helper ini yang disentuh
    fs.rmSync(lokasi, { recursive: true, force: true });
  } catch (galat) {
    console.error('Gagal menghapus folder aset uji:', galat.message);
  }

  // Variabel lingkungan dikosongkan agar berkas test berikutnya membuat folder baru
  if (process.env.ASET_DIR === lokasi) {
    delete process.env.ASET_DIR;
  }
}

// Menghapus folder bura-uji-* usang yang lebih tua dari sepuluh menit
export function bersihkanFolderUsang() {
  const batas = Date.now() - 10 * 60 * 1000;
  const dasar = os.tmpdir();
  let jumlah = 0;

  let daftar = [];
  try {
    daftar = fs.readdirSync(dasar, { withFileTypes: true });
  } catch (galat) {
    console.error('Gagal membaca folder temp:', galat.message);
    return 0;
  }

  for (const entri of daftar) {
    // Hanya direktori dengan awalan khusus test yang boleh dihapus
    if (!entri.isDirectory() || !entri.name.startsWith('bura-uji-')) {
      continue;
    }

    const lokasi = path.join(dasar, entri.name);
    try {
      const info = fs.statSync(lokasi);
      if (info.mtimeMs < batas) {
        fs.rmSync(lokasi, { recursive: true, force: true });
        jumlah += 1;
      }
    } catch (galat) {
      // Folder yang sedang dipakai proses lain dilewati
    }
  }

  if (jumlah > 0) {
    console.log(`[test] Membersihkan ${jumlah} folder bura-uji-* usang.`);
  }
  return jumlah;
}

// Jaring pengaman bila afterAll tidak sempat berjalan
process.once('exit', bersihkanFolderAset);

// Menyiapkan lingkungan uji; aman dipanggil berulang dalam satu proses
export function siapkanLingkunganUji() {
  // Mode test dipakai kode sumber untuk menonaktifkan hal yang tidak perlu
  process.env.NODE_ENV = 'test';

  // Nama database hanya diisi bila belum ditentukan agar penjaga tetap bekerja:
  // bila pemilik sengaja menyetel DB_NAME=bura_db, test harus menolak berjalan.
  if (!process.env.DB_NAME) {
    process.env.DB_NAME = 'bura_test';
  }

  // Rahasia sesi acak 48 byte hex dibuat di proses, bukan dari .env
  process.env.SESSION_SECRET = crypto.randomBytes(48).toString('hex');

  // Kredensial admin khusus pengujian
  process.env.ADMIN_USER = 'admin-uji';
  process.env.ADMIN_PASSWORD = 'sandi-uji-1234567';

  // Cookie tidak memakai secure karena supertest berjalan lewat HTTP lokal
  process.env.COOKIE_SECURE = 'false';

  // Gemini selalu memakai kunci palsu; klien asli tidak pernah dibuat di test
  process.env.GEMINI_API_KEY = 'kunci-palsu-untuk-uji';
  process.env.GEMINI_MODEL = 'model-palsu';

  // Folder aset sementara agar unggahan media tidak menyentuh assets produksi
  if (!process.env.ASET_DIR || !fs.existsSync(process.env.ASET_DIR)) {
    process.env.ASET_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bura-uji-'));
    folderDibuat = true;
    folderAktif = process.env.ASET_DIR;
  }
  fs.mkdirSync(process.env.ASET_DIR, { recursive: true });

  // dotenv hanya mengisi variabel yang belum ada, misalnya DB_HOST dan DB_PORT
  requireCjs('dotenv').config({
    path: path.join(akarProyek, '.env'),
    quiet: true,
  });

  // PENJAGA: database efektif wajib berakhiran "_test"
  const namaDatabase = String(process.env.DB_NAME || '');
  if (!namaDatabase.endsWith('_test')) {
    throw new Error(
      `Pengujian dihentikan: database efektif "${namaDatabase}" bukan database uji. ` +
        'Gunakan nama yang berakhiran "_test" (misalnya bura_test).'
    );
  }

  // Nilai yang aman dikembalikan untuk pembantu test
  return { namaDatabase, folderAset: process.env.ASET_DIR };
}
