// Menguji services/menuService sebagai satu sumber baca/tulis menu dan notifikasi.
// Mengapa: notifikasi hanya boleh dikirim setelah simpan berhasil, tidak menahan
// respons HTTP, dan tidak pernah menggagalkan operasi menu.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';
import { daftarProduk } from '../../fixtures/produk.js';

const requireCjs = createRequire(import.meta.url);
const menuService = requireCjs('../../../services/menuService');
const produkModel = requireCjs('../../../models/produkModel');
const mediaModel = requireCjs('../../../models/mediaModel');
const telegramService = requireCjs('../../../services/telegramService');
const { formatWaktu } = requireCjs('../../../utils/formatter');

// Waktu tetap agar teks notifikasi dapat diperiksa persis
const WAKTU = new Date('2026-02-03T04:05:06Z');

let kirimKeAdmin;

beforeEach(function () {
  kirimKeAdmin = vi.spyOn(telegramService, 'kirimKeAdmin').mockResolvedValue(true);
});

afterEach(function () {
  vi.restoreAllMocks();
});

describe('pembacaan menu didelegasikan ke model', function () {
  it('meneruskan seluruh fungsi baca ke produkModel dan mediaModel', async function () {
    const panggilan = [];
    const daftar = [
      ['ambilSemua', [], 'ambilSemua', daftarProduk],
      ['ambilBerdasarkanId', [2], 'ambilBerdasarkanId', daftarProduk[1]],
      ['ambilKategori', [], 'ambilKategori', ['Kopi']],
      ['cariNama', ['dirty'], 'cariBerdasarkanNama', [daftarProduk[0]]],
      ['cariMenu', ['susu'], 'cariBerdasarkanNamaAtauDeskripsi', [daftarProduk[1]]],
      ['menuKategoriTepat', ['Non Coffee'], 'ambilBerdasarkanKategori', [daftarProduk[2]]],
      ['cariKategori', ['kopi'], 'cariKategori', [daftarProduk[0]]],
      ['ringkasanKategori', [], 'ambilRingkasanKategori', [{ kategori: 'Kopi', jumlah: 1 }]],
      ['ringkasanKetersediaan', [], 'ambilRingkasanKetersediaan', { total: 5, tersedia: 4, habis: 1 }],
      ['daftarHabis', [30], 'ambilProdukHabis', [daftarProduk[2]]],
      ['termurah', [5], 'ambilTermurah', [daftarProduk[4]]],
      ['termahal', [5], 'ambilTermahal', [daftarProduk[0]]],
      ['hitungMenu', [], 'hitungSemua', 5],
    ];
    for (const [namaLayanan, argumen, namaModel, hasil] of daftar) {
      vi.spyOn(produkModel, namaModel).mockResolvedValue(hasil);
      const nilai = await menuService[namaLayanan](...argumen);
      expect(nilai).toEqual(hasil);
      expect(produkModel[namaModel]).toHaveBeenCalledWith(...argumen);
      panggilan.push(namaLayanan);
    }

    vi.spyOn(mediaModel, 'ambilRingkasan').mockResolvedValue({ total: 3, foto: 2, video: 1 });
    expect(await menuService.ringkasanMedia()).toEqual({ total: 3, foto: 2, video: 1 });
    expect(mediaModel.ambilRingkasan).toHaveBeenCalledTimes(1);

    vi.spyOn(mediaModel, 'ambilTerbaru').mockResolvedValue([{ id: 1 }]);
    expect(await menuService.mediaTerbaru(3)).toEqual([{ id: 1 }]);
    expect(mediaModel.ambilTerbaru).toHaveBeenCalledWith(3);

    expect(panggilan).toHaveLength(13);
    expect(kirimKeAdmin).not.toHaveBeenCalled();
  });
});

describe('menuService.tambah', function () {
  it('menyimpan lalu mengirim notifikasi HTML yang sudah di-escape', async function () {
    const produk = {
      ...daftarProduk[0],
      nama: 'Kopi <Panas> & Manis',
      kategori: 'Teh & Kopi',
      harga: 27000,
      hargaMaks: 30000,
      tersedia: true,
    };
    vi.spyOn(produkModel, 'tambah').mockResolvedValue(produk);

    const hasil = await menuService.tambah(produk, { waktu: WAKTU });

    expect(hasil).toBe(produk);
    expect(produkModel.tambah).toHaveBeenCalledWith(produk);
    expect(kirimKeAdmin).toHaveBeenCalledTimes(1);
    const teks = kirimKeAdmin.mock.calls[0][0];
    expect(teks).toContain('✅ <b>Menu Baru</b>');
    expect(teks).toContain('<b>Kopi &lt;Panas&gt; &amp; Manis</b>');
    expect(teks).toContain('Kategori: Teh &amp; Kopi');
    expect(teks).toContain('Harga: Rp 27.000 – Rp 30.000');
    expect(teks).toContain('Status: Tersedia');
    expect(teks).toContain('<i>Sumber: Halaman admin</i>');
    expect(teks).toContain(`<i>Waktu: ${formatWaktu(WAKTU)}</i>`);
  });

  it('memakai sumber Telegram bila diberikan dan tidak mengirim saat hasil null', async function () {
    const produk = daftarProduk[0];
    vi.spyOn(produkModel, 'tambah').mockResolvedValueOnce(produk);
    await menuService.tambah(produk, { sumber: 'Telegram', waktu: WAKTU });
    expect(kirimKeAdmin.mock.calls[0][0]).toContain('<i>Sumber: Telegram</i>');

    vi.spyOn(produkModel, 'tambah').mockResolvedValueOnce(null);
    expect(await menuService.tambah(produk)).toBeNull();
    expect(kirimKeAdmin).toHaveBeenCalledTimes(1);
  });

  it('tidak mengirim notifikasi bila model gagal dan meneruskan galat', async function () {
    vi.spyOn(produkModel, 'tambah').mockRejectedValue(new Error('database mati'));
    await expect(menuService.tambah(daftarProduk[0])).rejects.toThrow('database mati');
    expect(kirimKeAdmin).not.toHaveBeenCalled();
  });

  it('tidak menunggu notifikasi yang belum selesai dan tetap mengembalikan hasil', async function () {
    vi.spyOn(produkModel, 'tambah').mockResolvedValue(daftarProduk[0]);
    kirimKeAdmin.mockReturnValue(new Promise(function () {}));
    const hasil = await menuService.tambah(daftarProduk[0]);
    expect(hasil).toBe(daftarProduk[0]);
    expect(kirimKeAdmin).toHaveBeenCalledTimes(1);
  });

  it('tetap berhasil saat notifikasi menolak atau melempar sinkron', async function () {
    vi.spyOn(produkModel, 'tambah').mockResolvedValue(daftarProduk[0]);
    kirimKeAdmin.mockReturnValueOnce(Promise.reject(new Error('jaringan putus')));
    expect(await menuService.tambah(daftarProduk[0])).toBe(daftarProduk[0]);

    kirimKeAdmin.mockImplementationOnce(function () {
      throw new Error('meledak');
    });
    expect(await menuService.tambah(daftarProduk[0])).toBe(daftarProduk[0]);
  });
});

describe('menuService.ubah', function () {
  it('mengirim hanya field yang benar-benar berubah', async function () {
    const lama = { ...daftarProduk[1] };
    const baru = { ...daftarProduk[1], harga: 35000, tersedia: false };
    vi.spyOn(produkModel, 'ambilBerdasarkanId').mockResolvedValue(lama);
    vi.spyOn(produkModel, 'ubah').mockResolvedValue(baru);

    const hasil = await menuService.ubah(2, baru, { waktu: WAKTU });

    expect(hasil).toBe(baru);
    expect(produkModel.ambilBerdasarkanId).toHaveBeenCalledWith(2);
    expect(produkModel.ubah).toHaveBeenCalledWith(2, baru);
    expect(kirimKeAdmin).toHaveBeenCalledTimes(1);
    const teks = kirimKeAdmin.mock.calls[0][0];
    expect(teks).toContain('✏️ <b>Menu Diubah</b>');
    expect(teks).toContain('<b>Magic</b>');
    expect(teks).toContain(
      'Harga: <s>Rp 32.000 – Rp 37.000</s> → <b>Rp 35.000 – Rp 37.000</b>'
    );
    expect(teks).toContain('Status: <s>Tersedia</s> → <b>Habis</b>');
    expect(teks).toContain('<i>Sumber: Halaman admin</i>');
    expect(teks).not.toContain('Kategori:');
    expect(teks).not.toContain('Deskripsi:');
    expect(teks).not.toContain('Foto:');
  });

  it('tidak mengirim notifikasi saat produk tidak ditemukan atau model gagal', async function () {
    vi.spyOn(produkModel, 'ambilBerdasarkanId').mockResolvedValue(null);
    vi.spyOn(produkModel, 'ubah').mockResolvedValueOnce(null);
    expect(await menuService.ubah(99, { nama: 'X' })).toBeNull();
    expect(kirimKeAdmin).not.toHaveBeenCalled();

    vi.spyOn(produkModel, 'ubah').mockRejectedValueOnce(new Error('gagal ubah'));
    await expect(menuService.ubah(2, { nama: 'X' })).rejects.toThrow('gagal ubah');
    expect(kirimKeAdmin).not.toHaveBeenCalled();
  });
});

describe('menuService.hapus', function () {
  it('mengirim notifikasi setelah berhasil menghapus', async function () {
    const produk = daftarProduk[2];
    vi.spyOn(produkModel, 'hapus').mockResolvedValue(produk);

    const hasil = await menuService.hapus(3, { waktu: WAKTU });

    expect(hasil).toBe(produk);
    const teks = kirimKeAdmin.mock.calls[0][0];
    expect(teks).toContain('🗑️ <b>Menu Dihapus</b>');
    expect(teks).toContain('<b>Matcha</b>');
    expect(teks).toContain('Kategori: Non Coffee');
    expect(teks).toContain('Harga terakhir: Rp 28.000');
    expect(teks).toContain('<i>Sumber: Halaman admin</i>');
    expect(teks).toContain(`<i>Waktu: ${formatWaktu(WAKTU)}</i>`);
  });

  it('tidak mengirim notifikasi saat hasil null atau model melempar', async function () {
    vi.spyOn(produkModel, 'hapus').mockResolvedValueOnce(null);
    expect(await menuService.hapus(99)).toBeNull();
    expect(kirimKeAdmin).not.toHaveBeenCalled();

    vi.spyOn(produkModel, 'hapus').mockRejectedValueOnce(new Error('gagal hapus'));
    await expect(menuService.hapus(2)).rejects.toThrow('gagal hapus');
    expect(kirimKeAdmin).not.toHaveBeenCalled();
  });
});

describe('menuService.setTersedia', function () {
  it('memperbarui status dan mengirim notifikasi dengan sumber Telegram', async function () {
    const lama = { ...daftarProduk[2], tersedia: true };
    const baru = { ...daftarProduk[2], tersedia: false };
    vi.spyOn(produkModel, 'ambilBerdasarkanId').mockResolvedValue(lama);
    vi.spyOn(produkModel, 'setTersedia').mockResolvedValue(baru);

    const hasil = await menuService.setTersedia(3, false, {
      sumber: 'Telegram',
      waktu: WAKTU,
    });

    expect(hasil).toBe(baru);
    expect(produkModel.setTersedia).toHaveBeenCalledWith(3, false);
    expect(kirimKeAdmin).toHaveBeenCalledTimes(1);
    const teks = kirimKeAdmin.mock.calls[0][0];
    expect(teks).toContain('✏️ <b>Menu Diubah</b>');
    expect(teks).toContain('<b>Matcha</b>');
    expect(teks).toContain('Status: <s>Tersedia</s> → <b>Habis</b>');
    expect(teks).toContain('<i>Sumber: Telegram</i>');
    expect(teks).not.toContain('Harga:');
    expect(teks).not.toContain('Kategori:');
  });

  it('tidak mengirim notifikasi bila status sama, menu tidak ada, atau hasil null', async function () {
    vi.spyOn(produkModel, 'ambilBerdasarkanId').mockResolvedValueOnce({
      ...daftarProduk[2],
      tersedia: false,
    });
    vi.spyOn(produkModel, 'setTersedia').mockResolvedValueOnce({
      ...daftarProduk[2],
      tersedia: false,
    });
    await menuService.setTersedia(3, false);
    expect(kirimKeAdmin).not.toHaveBeenCalled();

    vi.spyOn(produkModel, 'ambilBerdasarkanId').mockResolvedValueOnce(null);
    expect(await menuService.setTersedia(99, true)).toBeNull();
    expect(produkModel.setTersedia).toHaveBeenCalledTimes(1);

    vi.spyOn(produkModel, 'ambilBerdasarkanId').mockResolvedValueOnce(daftarProduk[2]);
    vi.spyOn(produkModel, 'setTersedia').mockResolvedValueOnce(null);
    expect(await menuService.setTersedia(3, true)).toBeNull();
    expect(kirimKeAdmin).not.toHaveBeenCalled();
  });
});
