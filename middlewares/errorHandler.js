// Middleware untuk menangani semua error yang diteruskan next(err)
const fs = require('fs');
const path = require('path');

// Daftar kode error PostgreSQL yang dipetakan menjadi kesalahan pengguna (400)
const kesalahanPengguna = {
  '22P02': 'Format data tidak sesuai',
  '22003': 'Angka di luar batas yang diizinkan',
  '22021': 'Input mengandung karakter yang tidak didukung',
  '23502': 'Data wajib belum diisi',
  '23514': 'Nilai data tidak memenuhi ketentuan',
};

// 4 argumen wajib agar Express mengenali middleware ini sebagai error handler
function errorHandler(err, req, res, next) {
  // Bila response sudah terkirim, teruskan ke handler bawaan Express
  if (res.headersSent) {
    return next(err);
  }

  // Status awal dianggap kesalahan server
  let status = 500;
  let pesan = 'Terjadi kesalahan pada server';

  // Kesalahan body-parser: JSON rusak menjadi 400, body terlalu besar menjadi 413
  if (err.type === 'entity.parse.failed') {
    status = 400;
    pesan = 'Body JSON tidak valid';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    pesan = 'Ukuran body permintaan terlalu besar';
  } else if (err.name === 'MulterError') {
    // Kesalahan multer dipetakan ke status yang sesuai untuk unggahan
    if (err.code === 'LIMIT_FILE_SIZE') {
      status = 413;
      pesan = 'Ukuran berkas melebihi batas unggah';
    } else {
      status = 400;
      pesan = 'Berkas tidak dapat diproses';
    }
  } else if (Object.prototype.hasOwnProperty.call(kesalahanPengguna, err.code)) {
    // Kode error PostgreSQL tertentu dianggap kesalahan input pengguna
    status = 400;
    pesan = kesalahanPengguna[err.code];
  }

  // Detail internal cukup dicatat di terminal, tidak dibocorkan ke klien.
  // Pesan body-parser tidak dicetak mentah karena dapat memuat cuplikan body.
  const pesanLog =
    err.type === 'entity.parse.failed' || err.type === 'entity.too.large'
      ? 'body permintaan tidak valid'
      : err.message;
  console.error('Error ditangani:', pesanLog);

  // Request API dibalas JSON
  if (req.path.startsWith('/api')) {
    return res.status(status).json({ pesan });
  }

  // Request halaman dirender dengan template error bila tersedia
  const berkasError = path.join(__dirname, '..', 'views', 'error.ejs');
  if (fs.existsSync(berkasError)) {
    return res.status(status).render('error', { judul: 'Terjadi Kesalahan', halaman: '', status, pesan });
  }

  // Cadangan sederhana bila template belum dibuat
  return res.status(status).send(pesan);
}

module.exports = errorHandler;
