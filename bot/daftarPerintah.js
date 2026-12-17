// Daftar tunggal perintah bot Telegram untuk /help, /start, dispatcher, dan setMyCommands.
// Setiap perintah yang tampil di bantuan wajib memiliki handler di bot/handlers/umum.js.

// Kelompok perintah ditampilkan berurutan pada panel bantuan dengan maksimal satu contoh per kelompok
const kelompok = [
  {
    emoji: '📋',
    judul: 'Menu',
    contoh: '/harga dirty latte',
    perintah: [
      { nama: 'menu', deskripsi: 'Ringkasan kategori dan daftar menu' },
      { nama: 'kategori', deskripsi: 'Daftar kategori dan jumlah menu' },
      { nama: 'cari', deskripsi: 'Cari menu berdasarkan nama atau deskripsi' },
      { nama: 'harga', deskripsi: 'Cari harga menu berdasarkan nama' },
      { nama: 'termurah', deskripsi: 'Daftar menu termurah' },
      { nama: 'termahal', deskripsi: 'Daftar menu termahal' },
    ],
  },
  {
    emoji: '📦',
    judul: 'Stok',
    contoh: '/habis matcha',
    perintah: [
      { nama: 'stok', deskripsi: 'Ringkasan ketersediaan menu' },
      { nama: 'habis', deskripsi: 'Tandai menu habis setelah konfirmasi' },
      { nama: 'ada', deskripsi: 'Tandai menu tersedia setelah konfirmasi' },
    ],
  },
  {
    emoji: '📊',
    judul: 'Sistem',
    contoh: '/status',
    perintah: [
      { nama: 'status', deskripsi: 'Status bot, database, dan server' },
      { nama: 'media', deskripsi: 'Ringkasan media dan media terbaru' },
      { nama: 'id', deskripsi: 'Tampilkan Chat ID pengirim' },
    ],
  },
  {
    emoji: 'ℹ️',
    judul: 'Info',
    contoh: '',
    perintah: [
      { nama: 'start', deskripsi: 'Sapaan dan ringkasan perintah pengelola' },
      { nama: 'help', deskripsi: 'Daftar lengkap perintah dan contoh' },
    ],
  },
];

// Daftar datar seluruh perintah yang tersedia
const semua = kelompok.reduce(function (kumpulan, item) {
  return kumpulan.concat(item.perintah);
}, []);

// Himpunan nama perintah untuk pemeriksaan dispatcher dan pengujian
const namaSemua = new Set(
  semua.map(function (item) {
    return item.nama;
  })
);

// Format daftar perintah untuk parameter setMyCommands Telegram (tanpa garis miring)
function daftarBotCommand() {
  return semua.map(function (item) {
    return {
      command: item.nama,
      description: item.deskripsi.slice(0, 256),
    };
  });
}

module.exports = {
  kelompok,
  semua,
  namaSemua,
  daftarBotCommand,
};
