// Model produk: seluruh operasi dan query database untuk tabel produk
const { query } = require('../config/database');

// Mengubah kolom snake_case dari database menjadi camelCase untuk JSON
function petakanBaris(baris) {
  if (!baris) {
    return null;
  }

  return {
    id: baris.id,
    nama: baris.nama,
    kategori: baris.kategori,
    harga: baris.harga,
    hargaMaks: baris.harga_maks,
    deskripsi: baris.deskripsi,
    foto: baris.foto || null,
    tersedia: baris.tersedia,
    dibuatPada: baris.created_at,
    diubahPada: baris.updated_at,
  };
}

// Mengambil semua produk, diurutkan berdasarkan id
async function ambilSemua() {
  const hasil = await query(
    `SELECT id, nama, kategori, harga, harga_maks, deskripsi, foto, tersedia, created_at, updated_at
     FROM produk
     ORDER BY id ASC`
  );
  return hasil.rows.map(petakanBaris);
}

// Mengambil satu produk berdasarkan id
async function ambilBerdasarkanId(id) {
  const hasil = await query(
    `SELECT id, nama, kategori, harga, harga_maks, deskripsi, foto, tersedia, created_at, updated_at
     FROM produk
     WHERE id = $1`,
    [id]
  );
  return petakanBaris(hasil.rows[0]);
}

// Menambah produk baru dan mengembalikan baris yang dibuat
async function tambah(data) {
  const hasil = await query(
    `INSERT INTO produk (nama, kategori, harga, harga_maks, deskripsi, foto, tersedia)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, nama, kategori, harga, harga_maks, deskripsi, foto, tersedia, created_at, updated_at`,
    [
      data.nama,
      data.kategori,
      data.harga,
      data.hargaMaks,
      data.deskripsi,
      data.foto,
      data.tersedia,
    ]
  );
  return petakanBaris(hasil.rows[0]);
}

// Mengubah produk berdasarkan id; null bila id tidak ditemukan
async function ubah(id, data) {
  const hasil = await query(
    `UPDATE produk
     SET nama = $1,
         kategori = $2,
         harga = $3,
         harga_maks = $4,
         deskripsi = $5,
         foto = $6,
         tersedia = $7,
         updated_at = NOW()
     WHERE id = $8
     RETURNING id, nama, kategori, harga, harga_maks, deskripsi, foto, tersedia, created_at, updated_at`,
    [
      data.nama,
      data.kategori,
      data.harga,
      data.hargaMaks,
      data.deskripsi,
      data.foto,
      data.tersedia,
      id,
    ]
  );
  return petakanBaris(hasil.rows[0]);
}

// Menghapus produk berdasarkan id; mengembalikan baris yang dihapus atau null
async function hapus(id) {
  const hasil = await query('DELETE FROM produk WHERE id = $1 RETURNING *', [id]);
  return petakanBaris(hasil.rows[0]);
}

// Mengambil daftar kategori unik untuk pilihan pada form
async function ambilKategori() {
  const hasil = await query('SELECT DISTINCT kategori FROM produk ORDER BY kategori ASC');
  return hasil.rows.map((baris) => baris.kategori);
}

// Melarikan karakter khusus pola LIKE/ILIKE agar dicari sebagai teks biasa
function escapePolaLike(teks) {
  return String(teks === null || teks === undefined ? '' : teks)
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_');
}

// Membungkus kata kunci menjadi pola "mengandung" yang sudah dilindungi
function polaMengandung(kata) {
  return '%' + escapePolaLike(kata) + '%';
}

// Mencari produk berdasarkan potongan nama tanpa membedakan huruf besar kecil
async function cariBerdasarkanNama(kata) {
  const hasil = await query(
    `SELECT id, nama, kategori, harga, harga_maks, deskripsi, foto, tersedia, created_at, updated_at
     FROM produk
     WHERE nama ILIKE $1 ESCAPE '\\'
     ORDER BY nama ASC, id ASC`,
    [polaMengandung(kata)]
  );
  return hasil.rows.map(petakanBaris);
}

// Mencari produk berdasarkan nama atau deskripsi
async function cariBerdasarkanNamaAtauDeskripsi(kata) {
  const hasil = await query(
    `SELECT id, nama, kategori, harga, harga_maks, deskripsi, foto, tersedia, created_at, updated_at
     FROM produk
     WHERE nama ILIKE $1 ESCAPE '\\' OR COALESCE(deskripsi, '') ILIKE $1 ESCAPE '\\'
     ORDER BY nama ASC, id ASC`,
    [polaMengandung(kata)]
  );
  return hasil.rows.map(petakanBaris);
}

// Mengambil produk dengan kategori yang sama persis
async function ambilBerdasarkanKategori(kategori) {
  const hasil = await query(
    `SELECT id, nama, kategori, harga, harga_maks, deskripsi, foto, tersedia, created_at, updated_at
     FROM produk
     WHERE kategori = $1
     ORDER BY nama ASC, id ASC`,
    [kategori]
  );
  return hasil.rows.map(petakanBaris);
}

// Mencari produk yang kategorinya mengandung kata kunci
async function cariKategori(kata) {
  const hasil = await query(
    `SELECT id, nama, kategori, harga, harga_maks, deskripsi, foto, tersedia, created_at, updated_at
     FROM produk
     WHERE kategori ILIKE $1 ESCAPE '\\'
     ORDER BY kategori ASC, nama ASC, id ASC`,
    [polaMengandung(kata)]
  );
  return hasil.rows.map(petakanBaris);
}

// Ringkasan jumlah dan kisaran harga setiap kategori
async function ambilRingkasanKategori() {
  const hasil = await query(
    `SELECT kategori,
            COUNT(*)::int AS jumlah,
            MIN(harga)::int AS harga_min,
            MAX(COALESCE(harga_maks, harga))::int AS harga_maks
     FROM produk
     GROUP BY kategori
     ORDER BY kategori ASC`
  );
  return hasil.rows.map((baris) => ({
    kategori: baris.kategori,
    jumlah: baris.jumlah,
    hargaMin: baris.harga_min,
    hargaMaks: baris.harga_maks,
  }));
}

// Ringkasan jumlah menu tersedia dan habis
async function ambilRingkasanKetersediaan() {
  const hasil = await query(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE tersedia = TRUE)::int AS tersedia,
            COUNT(*) FILTER (WHERE tersedia = FALSE)::int AS habis
     FROM produk`
  );
  const baris = hasil.rows[0] || {};
  return {
    total: Number(baris.total) || 0,
    tersedia: Number(baris.tersedia) || 0,
    habis: Number(baris.habis) || 0,
  };
}

// Mengambil daftar produk yang sedang habis dengan batas jumlah
async function ambilProdukHabis(batas) {
  const limit = Number.isInteger(batas) && batas > 0 ? batas : 30;
  const hasil = await query(
    `SELECT id, nama, kategori, harga, harga_maks, deskripsi, foto, tersedia, created_at, updated_at
     FROM produk
     WHERE tersedia = FALSE
     ORDER BY kategori ASC, nama ASC, id ASC
     LIMIT $1`,
    [limit]
  );
  return hasil.rows.map(petakanBaris);
}

// Mengambil sejumlah produk dengan harga termurah
async function ambilTermurah(batas) {
  const limit = Number.isInteger(batas) && batas > 0 ? batas : 5;
  const hasil = await query(
    `SELECT id, nama, kategori, harga, harga_maks, deskripsi, foto, tersedia, created_at, updated_at
     FROM produk
     ORDER BY harga ASC, id ASC
     LIMIT $1`,
    [limit]
  );
  return hasil.rows.map(petakanBaris);
}

// Mengambil sejumlah produk dengan harga termahal
async function ambilTermahal(batas) {
  const limit = Number.isInteger(batas) && batas > 0 ? batas : 5;
  const hasil = await query(
    `SELECT id, nama, kategori, harga, harga_maks, deskripsi, foto, tersedia, created_at, updated_at
     FROM produk
     ORDER BY harga DESC, id ASC
     LIMIT $1`,
    [limit]
  );
  return hasil.rows.map(petakanBaris);
}

// Mengubah hanya kolom ketersediaan produk
async function setTersedia(id, nilai) {
  const hasil = await query(
    `UPDATE produk
     SET tersedia = $1,
         updated_at = NOW()
     WHERE id = $2
     RETURNING id, nama, kategori, harga, harga_maks, deskripsi, foto, tersedia, created_at, updated_at`,
    [Boolean(nilai), id]
  );
  return petakanBaris(hasil.rows[0]);
}

// Menghitung seluruh produk
async function hitungSemua() {
  const hasil = await query('SELECT COUNT(*)::int AS jumlah FROM produk');
  const baris = hasil.rows[0] || {};
  return Number(baris.jumlah) || 0;
}

module.exports = {
  ambilSemua,
  ambilBerdasarkanId,
  tambah,
  ubah,
  hapus,
  ambilKategori,
  escapePolaLike,
  cariBerdasarkanNama,
  cariBerdasarkanNamaAtauDeskripsi,
  ambilBerdasarkanKategori,
  cariKategori,
  ambilRingkasanKategori,
  ambilRingkasanKetersediaan,
  ambilProdukHabis,
  ambilTermurah,
  ambilTermahal,
  setTersedia,
  hitungSemua,
};
