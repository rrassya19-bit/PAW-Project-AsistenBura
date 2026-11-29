// Pembantu database untuk test integrasi dan model.
// Seluruh fungsi menolak bekerja bila database efektif bukan database uji.
import { createRequire } from 'node:module';

// require bawaan Node dipakai agar pool sama dengan yang dipakai aplikasi
const requireCjs = createRequire(import.meta.url);
const { pool } = requireCjs('../../config/database');

// Daftar tabel yang boleh dihitung; mencegah nama tabel dari luar daftar
const TABEL_DIIZINKAN = new Set(['produk', 'media', 'sesi']);

// Penjaga: hanya database berakhiran "_test" yang boleh disentuh
function pastikanDatabaseUji() {
  const nama = String(process.env.DB_NAME || '');
  if (!nama.endsWith('_test')) {
    throw new Error(
      `Pembantu test menolak bekerja: database efektif "${nama}" bukan database uji.`
    );
  }
}

// Mengosongkan tabel uji dan mengembalikan sequence ke awal
export async function kosongkanTabel() {
  pastikanDatabaseUji();
  await pool.query('TRUNCATE produk, media, sesi RESTART IDENTITY CASCADE');
}

// Mengisi tabel produk dari daftar fixture, lalu menyamakan sequence
export async function isiProduk(daftar) {
  pastikanDatabaseUji();
  for (const produk of daftar) {
    await pool.query(
      `INSERT INTO produk (id, nama, kategori, harga, harga_maks, deskripsi, foto, tersedia)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        produk.id,
        produk.nama,
        produk.kategori,
        produk.harga,
        produk.hargaMaks ?? null,
        produk.deskripsi ?? null,
        produk.foto ?? null,
        produk.tersedia ?? true,
      ]
    );
  }
  await pool.query(
    `SELECT setval(pg_get_serial_sequence('produk', 'id'), (SELECT COALESCE(MAX(id), 1) FROM produk))`
  );
}

// Mengisi tabel media dari daftar fixture, lalu menyamakan sequence
export async function isiMedia(daftar) {
  pastikanDatabaseUji();
  for (const media of daftar) {
    await pool.query(
      `INSERT INTO media (id, jenis, judul, berkas, caption, urutan, hero)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        media.id,
        media.jenis,
        media.judul,
        media.berkas,
        media.caption ?? null,
        media.urutan ?? 0,
        media.hero === true,
      ]
    );
  }
  await pool.query(
    `SELECT setval(pg_get_serial_sequence('media', 'id'), (SELECT COALESCE(MAX(id), 1) FROM media))`
  );
}

// Menghitung baris satu tabel yang sudah diizinkan
export async function hitungBaris(tabel) {
  pastikanDatabaseUji();
  if (!TABEL_DIIZINKAN.has(tabel)) {
    throw new Error(`Tabel "${tabel}" tidak diizinkan untuk dihitung.`);
  }
  const hasil = await pool.query(`SELECT COUNT(*)::int AS jumlah FROM ${tabel}`);
  return hasil.rows[0].jumlah;
}

// Menutup store sesi dan pool database setelah seluruh test selesai
export async function tutupKoneksi() {
  pastikanDatabaseUji();
  try {
    // Store sesi ditutup agar timer pembersihnya berhenti
    const { store } = requireCjs('../../config/session');
    if (store && typeof store.close === 'function') {
      await store.close();
    }
  } catch (galat) {
    // Store mungkin belum pernah dibuat; penutupan tetap dilanjutkan
  }
  await pool.end();
}
