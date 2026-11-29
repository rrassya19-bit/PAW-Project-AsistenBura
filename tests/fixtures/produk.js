// Fixture produk untuk test: lima contoh dengan variasi harga maksimum,
// ketersediaan, kategori, dan foto agar banyak cabang logika tercakup.
export const daftarProduk = [
  {
    id: 1,
    nama: 'Boring Dirty',
    kategori: 'Espresso & Filter Coffee',
    harga: 45000,
    hargaMaks: null,
    deskripsi: 'Ristretto & Special Distilled Milk',
    foto: null,
    tersedia: true,
  },
  {
    id: 2,
    nama: 'Magic',
    kategori: 'Espresso & Filter Coffee',
    harga: 32000,
    hargaMaks: 37000,
    deskripsi: 'Ristretto & Milk / Distilled Milk',
    foto: '/media/menu/magic.png',
    tersedia: true,
  },
  {
    id: 3,
    nama: 'Matcha',
    kategori: 'Non Coffee',
    harga: 28000,
    hargaMaks: null,
    deskripsi: 'Matcha & Milk',
    foto: null,
    tersedia: false,
  },
  {
    id: 4,
    nama: 'Ready-To-Drink',
    kategori: 'Tea & Others',
    harga: 30000,
    hargaMaks: null,
    deskripsi: 'Assorted Flavors',
    foto: null,
    tersedia: true,
  },
  {
    id: 5,
    nama: 'Extra Shot',
    kategori: 'Additional',
    harga: 5000,
    hargaMaks: 6000,
    deskripsi: 'Biaya tambahan',
    foto: null,
    tersedia: true,
  },
];

// Satu produk baru yang valid untuk pengujian pembuatan data
export const produkBaru = {
  nama: 'Uji Latte',
  kategori: 'Coffee Milk Based',
  harga: 27000,
  hargaMaks: 30000,
  deskripsi: 'Espresso & susu uji',
  foto: null,
  tersedia: true,
};

export default daftarProduk;
