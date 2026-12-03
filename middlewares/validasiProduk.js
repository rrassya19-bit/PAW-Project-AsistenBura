// Middleware validasi body produk untuk request POST dan PUT
const { bersihkanTeks } = require('../utils/sanitasi');

// Batas aplikasi yang selaras dengan tipe kolom database.
// Harga dibatasi jauh di bawah batas INTEGER PostgreSQL agar tidak bergantung
// pada error database untuk menolak angka yang tidak masuk akal.
const MAKS_HARGA = 100000000;
const MAKS_NAMA = 100;
const MAKS_KATEGORI = 50;
const MAKS_DESKRIPSI = 2000;

// Membaca harga: hanya integer atau string digit murni.
// Boolean, array, objek, notasi eksponen, tanda plus/minus, NaN, dan Infinity
// ditolak karena tidak lolos pemeriksaan tipe/pola.
function bacaHarga(nilai) {
  if (typeof nilai === 'number') {
    if (!Number.isFinite(nilai) || !Number.isInteger(nilai)) {
      return null;
    }
    return nilai;
  }

  if (typeof nilai === 'string') {
    const teks = nilai.trim();
    if (!/^\d+$/.test(teks)) {
      return null;
    }
    const angka = Number(teks);
    if (!Number.isFinite(angka) || !Number.isInteger(angka)) {
      return null;
    }
    return angka;
  }

  return null;
}

function validasiProduk(req, res, next) {
  // Menampung seluruh pesan kesalahan validasi
  const kesalahan = [];

  // Membaca body dengan aman bila tidak dikirim
  const body = req.body || {};

  // Validasi nama: wajib, teks bersih, maksimal 100 karakter
  const nama = bersihkanTeks(body.nama, { satuBaris: true });
  if (!nama) {
    kesalahan.push('Nama wajib diisi');
  } else if (nama.length > MAKS_NAMA) {
    kesalahan.push(`Nama maksimal ${MAKS_NAMA} karakter`);
  }

  // Validasi kategori: wajib, teks bersih, maksimal 50 karakter
  const kategori = bersihkanTeks(body.kategori, { satuBaris: true });
  if (!kategori) {
    kesalahan.push('Kategori wajib diisi');
  } else if (kategori.length > MAKS_KATEGORI) {
    kesalahan.push(`Kategori maksimal ${MAKS_KATEGORI} karakter`);
  }

  // Validasi harga: hanya integer atau string digit murni, dengan batas aplikasi
  const harga = bacaHarga(body.harga);
  if (harga === null || harga < 0) {
    kesalahan.push('Harga harus bilangan bulat minimal 0');
  } else if (harga > MAKS_HARGA) {
    kesalahan.push(`Harga maksimal ${MAKS_HARGA}`);
  }

  // Validasi harga maksimum: boleh kosong, jika diisi harus bilangan bulat >= harga
  const hargaMaksMentah = body.hargaMaks;
  let hargaMaks = null;
  if (!(hargaMaksMentah === '' || hargaMaksMentah === null || hargaMaksMentah === undefined)) {
    const nilaiMaks = bacaHarga(hargaMaksMentah);
    if (nilaiMaks === null || nilaiMaks < 0) {
      kesalahan.push('Harga maksimum harus bilangan bulat minimal 0');
    } else if (nilaiMaks > MAKS_HARGA) {
      kesalahan.push(`Harga maksimum maksimal ${MAKS_HARGA}`);
    } else {
      hargaMaks = nilaiMaks;
      if (harga !== null && harga >= 0 && harga <= MAKS_HARGA && hargaMaks < harga) {
        kesalahan.push('Harga maksimum tidak boleh lebih kecil dari harga');
      }
    }
  }

  // Validasi deskripsi: opsional, teks bersih, maksimal 2000 karakter
  let deskripsi = null;
  if (!(body.deskripsi === '' || body.deskripsi === null || body.deskripsi === undefined)) {
    if (typeof body.deskripsi !== 'string') {
      kesalahan.push('Deskripsi harus berupa teks');
    } else {
      deskripsi = bersihkanTeks(body.deskripsi) || null;
      if (deskripsi && deskripsi.length > MAKS_DESKRIPSI) {
        kesalahan.push(`Deskripsi maksimal ${MAKS_DESKRIPSI} karakter`);
      }
    }
  }

  // Validasi foto: opsional, boleh kosong, berupa path /media/... atau URL https
  let foto = null;
  if (!(body.foto === '' || body.foto === null || body.foto === undefined)) {
    if (typeof body.foto !== 'string') {
      kesalahan.push('Foto harus berupa teks');
    } else {
      const fotoTeks = body.foto.trim();

      if (fotoTeks.length > 255) {
        kesalahan.push('Foto maksimal 255 karakter');
      } else if (fotoTeks.length > 0) {
        const urlHttps = /^https:\/\/[^\s]+$/i.test(fotoTeks);
        const pathMedia =
          /^\/media\/[A-Za-z0-9._\-\/]+$/.test(fotoTeks) &&
          fotoTeks.indexOf('..') === -1;

        if (!urlHttps && !pathMedia) {
          kesalahan.push(
            'Foto harus berupa URL https:// atau path /media/... tanpa karakter terlarang'
          );
        } else {
          foto = fotoTeks;
        }
      }
    }
  }

  // Validasi tersedia: boolean, default true bila tidak dikirim
  let tersedia = true;
  if (!(body.tersedia === undefined || body.tersedia === null)) {
    if (typeof body.tersedia === 'boolean') {
      tersedia = body.tersedia;
    } else if (body.tersedia === 'true' || body.tersedia === 'on' || body.tersedia === '1') {
      tersedia = true;
    } else if (body.tersedia === 'false' || body.tersedia === 'off' || body.tersedia === '0') {
      tersedia = false;
    } else {
      kesalahan.push('Tersedia harus bernilai boolean');
    }
  }

  // Menghentikan proses bila ada kesalahan validasi
  if (kesalahan.length > 0) {
    return res.status(400).json({ pesan: 'Validasi gagal', kesalahan });
  }

  // Meneruskan data yang sudah dibersihkan dan dikonversi ke controller
  req.produkTervalidasi = { nama, kategori, harga, hargaMaks, deskripsi, foto, tersedia };
  return next();
}

module.exports = validasiProduk;
