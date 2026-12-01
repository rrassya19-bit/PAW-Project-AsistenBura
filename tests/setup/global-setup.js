// Setup global: menyiapkan database uji bura_test sekali sebelum semua test.
// Skema diterapkan persis seperti instalasi baru: schema.sql lalu seluruh
// migrasi berurutan. Seluruh langkah idempotent sehingga aman dijalankan ulang.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import {
  bersihkanFolderAset,
  bersihkanFolderUsang,
  siapkanLingkunganUji,
} from './lingkungan.js';

// require bawaan Node dipakai untuk driver pg
const requireCjs = createRequire(import.meta.url);
const { Client } = requireCjs('pg');

// Akar proyek dihitung dari lokasi berkas ini
const akarProyek = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Membaca daftar migrasi dengan urutan nama berkas yang sama seperti migrasi.js
function ambilMigrasi() {
  const folder = path.join(akarProyek, 'database', 'migrasi');
  if (!fs.existsSync(folder)) {
    return [];
  }
  return fs
    .readdirSync(folder)
    .filter((nama) => nama.toLowerCase().endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b, 'id', { numeric: true }))
    .map((nama) => path.join(folder, nama));
}

// Menjalankan satu berkas SQL pada klien yang sudah terhubung
async function jalankanBerkas(klien, lokasi) {
  const isi = fs.readFileSync(lokasi, 'utf8');
  await klien.query(isi);
}

// Membuat database uji bila belum ada lalu menerapkan skema dan migrasi
export default async function globalSetup() {
  // Folder sementara dari run lama dibersihkan lebih dulu
  bersihkanFolderUsang();

  // Lingkungan dipasang lebih dulu agar DB_HOST dan DB_PORT terbaca dari .env
  const { namaDatabase } = siapkanLingkunganUji();

  // Koneksi administratif memakai database bawaan "postgres"
  const dasar = {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
  };

  // Membuat database uji bila belum tersedia
  const admin = new Client({ ...dasar, database: 'postgres' });
  try {
    await admin.connect();
  } catch (galat) {
    throw new Error(
      `Tidak dapat terhubung ke PostgreSQL (${dasar.host}:${dasar.port}). ` +
        `Pastikan server PostgreSQL menyala dan kredensial .env benar. Penyebab: ${galat.message}`
    );
  }

  try {
    const ada = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [namaDatabase]);
    if (ada.rowCount === 0) {
      try {
        // Nama database sudah dipastikan berakhiran "_test" oleh penjaga
        await admin.query(`CREATE DATABASE "${namaDatabase}"`);
      } catch (galat) {
        throw new Error(
          `Database "${namaDatabase}" belum ada dan tidak dapat dibuat. ` +
            `Pastikan pengguna PostgreSQL berhak membuat database. Penyebab: ${galat.message}`
        );
      }
    }
  } finally {
    await admin.end();
  }

  // Skema dan migrasi diterapkan pada database uji
  const klien = new Client({ ...dasar, database: namaDatabase });
  try {
    await klien.connect();
  } catch (galat) {
    throw new Error(
      `Database uji "${namaDatabase}" tidak dapat dibuka. Penyebab: ${galat.message}`
    );
  }

  try {
    // Skema dasar dibuat lebih dulu
    await jalankanBerkas(klien, path.join(akarProyek, 'database', 'schema.sql'));
    // Seluruh migrasi dijalankan berurutan; semuanya idempotent
    for (const lokasi of ambilMigrasi()) {
      await jalankanBerkas(klien, lokasi);
    }
  } finally {
    await klien.end();
  }

  // Folder aset milik proses globalSetup tidak dipakai worker test
  bersihkanFolderAset();
}
