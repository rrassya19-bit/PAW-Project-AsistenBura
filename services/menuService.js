// Layanan menu: satu sumber logika baca dan tulis menu untuk bot Telegram
// dan jalur web. Penulisan memanggil model lalu mengirim notifikasi setelah
// data benar-benar tersimpan.
const produkModel = require('../models/produkModel');
const mediaModel = require('../models/mediaModel');
const telegramService = require('./telegramService');
const {
  formatMenuBaru,
  formatMenuDiubah,
  formatMenuDihapus,
} = require('../utils/telegramFormat');

// Menentukan sumber perubahan untuk teks notifikasi
function pilihanSumber(opsi) {
  if (opsi && typeof opsi === 'object' && typeof opsi.sumber === 'string' && opsi.sumber.trim()) {
    return opsi.sumber.trim();
  }
  return 'Halaman admin';
}

// Menentukan waktu notifikasi; pengujian dapat menyuntikkan waktu tetap
function pilihanWaktu(opsi) {
  if (opsi && typeof opsi === 'object' && opsi.waktu) {
    return opsi.waktu;
  }
  return new Date();
}

// Mengirim notifikasi tanpa menunggu dan tanpa pernah menggagalkan proses menu
function kirimNotifikasiAman(teks) {
  try {
    const janji = telegramService.kirimKeAdmin(teks);
    if (janji && typeof janji.catch === 'function') {
      janji.catch(function () {
        // Seluruh galat pengiriman sudah ditangani telegramService
      });
    }
  } catch (galat) {
    // Kegagalan notifikasi tidak boleh memengaruhi hasil simpan menu
  }
}

// Mengambil seluruh menu
async function ambilSemua() {
  return produkModel.ambilSemua();
}

// Mengambil satu menu berdasarkan id
async function ambilBerdasarkanId(id) {
  return produkModel.ambilBerdasarkanId(id);
}

// Mengambil daftar kategori unik
async function ambilKategori() {
  return produkModel.ambilKategori();
}

// Mencari menu berdasarkan potongan nama
async function cariNama(kata) {
  return produkModel.cariBerdasarkanNama(kata);
}

// Mencari menu berdasarkan nama atau deskripsi
async function cariMenu(kata) {
  return produkModel.cariBerdasarkanNamaAtauDeskripsi(kata);
}

// Mengambil menu pada kategori yang sama persis
async function menuKategoriTepat(kategori) {
  return produkModel.ambilBerdasarkanKategori(kategori);
}

// Mencari menu dengan kategori yang mengandung kata kunci
async function cariKategori(kata) {
  return produkModel.cariKategori(kata);
}

// Ringkasan jumlah dan kisaran harga per kategori
async function ringkasanKategori() {
  return produkModel.ambilRingkasanKategori();
}

// Ringkasan jumlah menu tersedia dan habis
async function ringkasanKetersediaan() {
  return produkModel.ambilRingkasanKetersediaan();
}

// Daftar menu habis dengan batas jumlah
async function daftarHabis(batas) {
  return produkModel.ambilProdukHabis(batas);
}

// Daftar menu termurah
async function termurah(batas) {
  return produkModel.ambilTermurah(batas);
}

// Daftar menu termahal
async function termahal(batas) {
  return produkModel.ambilTermahal(batas);
}

// Jumlah seluruh menu
async function hitungMenu() {
  return produkModel.hitungSemua();
}

// Ringkasan jumlah foto dan video
async function ringkasanMedia() {
  return mediaModel.ambilRingkasan();
}

// Media terbaru dengan batas jumlah
async function mediaTerbaru(batas) {
  return mediaModel.ambilTerbaru(batas);
}

// Menambah menu baru lalu mengirim notifikasi setelah berhasil
async function tambah(data, opsi) {
  const hasil = await produkModel.tambah(data);
  if (hasil) {
    kirimNotifikasiAman(
      formatMenuBaru(hasil, {
        sumber: pilihanSumber(opsi),
        waktu: pilihanWaktu(opsi),
      })
    );
  }
  return hasil;
}

// Mengubah menu; notifikasi hanya memuat field yang benar-benar berubah
async function ubah(id, data, opsi) {
  const lama = await produkModel.ambilBerdasarkanId(id);
  const hasil = await produkModel.ubah(id, data);
  if (hasil) {
    kirimNotifikasiAman(
      formatMenuDiubah(lama || hasil, hasil, {
        sumber: pilihanSumber(opsi),
        waktu: pilihanWaktu(opsi),
      })
    );
  }
  return hasil;
}

// Menghapus menu lalu mengirim notifikasi setelah berhasil
async function hapus(id, opsi) {
  const hasil = await produkModel.hapus(id);
  if (hasil) {
    kirimNotifikasiAman(
      formatMenuDihapus(hasil, {
        sumber: pilihanSumber(opsi),
        waktu: pilihanWaktu(opsi),
      })
    );
  }
  return hasil;
}

// Mengubah status ketersediaan menu lalu memberi notifikasi bila status berubah
async function setTersedia(id, nilai, opsi) {
  const lama = await produkModel.ambilBerdasarkanId(id);
  if (!lama) {
    return null;
  }
  const hasil = await produkModel.setTersedia(id, Boolean(nilai));
  if (!hasil) {
    return null;
  }
  if (Boolean(lama.tersedia) !== Boolean(hasil.tersedia)) {
    kirimNotifikasiAman(
      formatMenuDiubah(lama, hasil, {
        sumber: pilihanSumber(opsi),
        waktu: pilihanWaktu(opsi),
      })
    );
  }
  return hasil;
}

module.exports = {
  ambilSemua,
  ambilBerdasarkanId,
  ambilKategori,
  cariNama,
  cariMenu,
  menuKategoriTepat,
  cariKategori,
  ringkasanKategori,
  ringkasanKetersediaan,
  daftarHabis,
  termurah,
  termahal,
  hitungMenu,
  ringkasanMedia,
  mediaTerbaru,
  tambah,
  ubah,
  hapus,
  setTersedia,
};
