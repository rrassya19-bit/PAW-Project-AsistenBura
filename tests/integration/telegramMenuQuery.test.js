// Test integrasi query menu dan media bot terhadap database bura_test.
// Mengapa: perilaku ESCAPE ILIKE dengan %, _, \, dan payload injeksi hanya
// terbukti benar saat dijalankan pada PostgreSQL nyata.
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { createRequire } from 'node:module';
import {
  kosongkanTabel,
  isiProduk,
  isiMedia,
  hitungBaris,
  tutupKoneksi,
} from '../setup/dbTest.js';

const requireCjs = createRequire(import.meta.url);
const produkModel = requireCjs('../../models/produkModel');
const mediaModel = requireCjs('../../models/mediaModel');

// Produk uji dengan karakter khusus pola LIKE dan deskripsi berisi markup
const produkKhusus = [
  {
    id: 1,
    nama: 'Kopi 100% Arabika',
    kategori: 'Kopi Spesial',
    harga: 30000,
    hargaMaks: null,
    deskripsi: 'Biji pilihan',
    tersedia: true,
  },
  {
    id: 2,
    nama: 'Kopi Susu Gula Aren',
    kategori: 'Kopi Spesial',
    harga: 25000,
    hargaMaks: 28000,
    deskripsi: 'Manis & creamy',
    tersedia: false,
  },
  {
    id: 3,
    nama: 'Matcha Latte',
    kategori: 'Non Coffee',
    harga: 28000,
    hargaMaks: null,
    deskripsi: 'Teh hijau <b>Jepang</b> & susu',
    tersedia: true,
  },
  {
    id: 4,
    nama: 'Kopi_Satu',
    kategori: 'Kopi Spesial',
    harga: 22000,
    hargaMaks: null,
    deskripsi: 'Dengan garis bawah',
    tersedia: true,
  },
  {
    id: 5,
    nama: 'Kopi\\Miring',
    kategori: 'Lainnya',
    harga: 40000,
    hargaMaks: null,
    deskripsi: null,
    tersedia: false,
  },
];

// Media uji dengan tiga foto dan satu video
const mediaKhusus = [
  { id: 1, jenis: 'foto', judul: 'Foto Satu', berkas: '/media/galeri/satu.png', urutan: 1 },
  { id: 2, jenis: 'foto', judul: 'Foto Dua', berkas: '/media/galeri/dua.png', urutan: 2 },
  { id: 3, jenis: 'video', judul: 'Video Satu', berkas: '/media/video/satu.mp4', urutan: 3 },
  { id: 4, jenis: 'foto', judul: 'Foto Tiga', berkas: '/media/galeri/tiga.png', urutan: 4 },
];

beforeEach(async function () {
  await kosongkanTabel();
  await isiProduk(produkKhusus);
  await isiMedia(mediaKhusus);
});

afterAll(async function () {
  await tutupKoneksi();
});

describe('pencarian produk di PostgreSQL', function () {
  it('mencari nama tanpa membedakan huruf besar kecil', async function () {
    const hasil = await produkModel.cariBerdasarkanNama('KOPI');
    const id = hasil.map(function (item) {
      return item.id;
    });
    expect(id).toHaveLength(4);
    expect(id).toEqual(expect.arrayContaining([1, 2, 4, 5]));
  });

  it('memperlakukan persen, garis bawah, dan backslash sebagai teks biasa', async function () {
    const persen = await produkModel.cariBerdasarkanNama('%');
    expect(persen.map(function (item) { return item.id; })).toEqual([1]);

    const garisBawah = await produkModel.cariBerdasarkanNama('_');
    expect(garisBawah.map(function (item) { return item.id; })).toEqual([4]);

    const backslash = await produkModel.cariBerdasarkanNama('\\');
    expect(backslash.map(function (item) { return item.id; })).toEqual([5]);
  });

  it('memperlakukan payload injeksi sebagai teks biasa dan tidak mengubah tabel', async function () {
    const payload = "' OR '1'='1";
    expect(await produkModel.cariBerdasarkanNama(payload)).toEqual([]);
    expect(await produkModel.cariBerdasarkanNamaAtauDeskripsi(payload)).toEqual([]);
    expect(await produkModel.cariKategori(payload)).toEqual([]);
    expect(await produkModel.cariKategori('%')).toEqual([]);
    expect(await hitungBaris('produk')).toBe(produkKhusus.length);
  });

  it('mencari pada nama atau deskripsi', async function () {
    const hasil = await produkModel.cariBerdasarkanNamaAtauDeskripsi('creamy');
    expect(hasil.map(function (item) { return item.id; })).toEqual([2]);

    const susu = await produkModel.cariBerdasarkanNamaAtauDeskripsi('susu');
    expect(susu.map(function (item) { return item.id; })).toEqual(
      expect.arrayContaining([2, 3])
    );

    const markup = await produkModel.cariBerdasarkanNamaAtauDeskripsi('<b>Jepang</b>');
    expect(markup.map(function (item) { return item.id; })).toEqual([3]);
  });

  it('mencari kategori sebagian dan mengambil kategori tepat', async function () {
    const sebagian = await produkModel.cariKategori('kopi');
    expect(sebagian.map(function (item) { return item.id; })).toEqual(
      expect.arrayContaining([1, 2, 4])
    );
    expect(sebagian).toHaveLength(3);

    const tepat = await produkModel.ambilBerdasarkanKategori('Kopi Spesial');
    expect(tepat).toHaveLength(3);
    expect(await produkModel.ambilBerdasarkanKategori('kopi spesial')).toEqual([]);
  });

  it('menyusun ringkasan kategori dan ketersediaan', async function () {
    const kategori = await produkModel.ambilRingkasanKategori();
    const kopi = kategori.find(function (item) {
      return item.kategori === 'Kopi Spesial';
    });
    expect(kopi).toEqual({
      kategori: 'Kopi Spesial',
      jumlah: 3,
      hargaMin: 22000,
      hargaMaks: 30000,
    });

    expect(await produkModel.ambilRingkasanKetersediaan()).toEqual({
      total: 5,
      tersedia: 3,
      habis: 2,
    });
  });

  it('mengambil daftar habis, termurah, termahal, dan jumlah', async function () {
    expect(await produkModel.ambilProdukHabis(1)).toHaveLength(1);
    const habis = await produkModel.ambilProdukHabis(30);
    expect(habis).toHaveLength(2);
    expect(habis.every(function (item) { return item.tersedia === false; })).toBe(true);

    const termurah = await produkModel.ambilTermurah(3);
    expect(termurah.map(function (item) { return item.id; })).toEqual([4, 2, 3]);

    const termahal = await produkModel.ambilTermahal(2);
    expect(termahal.map(function (item) { return item.id; })).toEqual([5, 1]);

    expect(await produkModel.hitungSemua()).toBe(5);
  });

  it('mengubah ketersediaan hanya pada produk yang dimaksud', async function () {
    const hasil = await produkModel.setTersedia(1, false);
    expect(hasil.tersedia).toBe(false);
    const baris = await produkModel.ambilBerdasarkanId(1);
    expect(baris.tersedia).toBe(false);
    const lain = await produkModel.ambilBerdasarkanId(3);
    expect(lain.tersedia).toBe(true);
  });
});

describe('ringkasan dan media terbaru di PostgreSQL', function () {
  it('menghitung foto, video, dan total media', async function () {
    expect(await mediaModel.ambilRingkasan()).toEqual({ total: 4, foto: 3, video: 1 });
  });

  it('mengambil tiga media terbaru dengan batas berparameter', async function () {
    const hasil = await mediaModel.ambilTerbaru(3);
    expect(hasil).toHaveLength(3);
    expect(hasil[0].id).toBe(4);
    expect(hasil[0].caption).toBe('');
  });
});
