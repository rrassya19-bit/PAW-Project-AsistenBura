// Menguji controllers/produkController dengan model ditiru.
// Mengapa: status HTTP dan bentuk respons adalah kontrak API yang dipakai UI.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';
import { buatReq, buatRes, buatNext } from '../../fixtures/http.js';
import { daftarProduk, produkBaru } from '../../fixtures/produk.js';

const requireCjs = createRequire(import.meta.url);
const produkController = requireCjs('../../../controllers/produkController');
const produkModel = requireCjs('../../../models/produkModel');

beforeEach(function () {
  vi.spyOn(produkModel, 'ambilSemua').mockResolvedValue(daftarProduk);
  vi.spyOn(produkModel, 'ambilBerdasarkanId').mockResolvedValue(daftarProduk[1]);
  vi.spyOn(produkModel, 'tambah').mockResolvedValue(daftarProduk[0]);
  vi.spyOn(produkModel, 'ubah').mockResolvedValue(daftarProduk[0]);
  vi.spyOn(produkModel, 'hapus').mockResolvedValue(daftarProduk[0]);
});

afterEach(function () {
  vi.restoreAllMocks();
});

describe('produkController.daftar', function () {
  it('mengembalikan seluruh produk dengan status 200', async function () {
    const res = buatRes();
    await produkController.daftar(buatReq(), res, buatNext());
    expect(res.catatan.status).toBe(200);
    expect(res.catatan.body).toEqual(daftarProduk);
  });

  it('meneruskan galat model ke next', async function () {
    const galat = new Error('db');
    produkModel.ambilSemua.mockRejectedValue(galat);
    const next = buatNext();
    await produkController.daftar(buatReq(), buatRes(), next);
    expect(next).toHaveBeenCalledWith(galat);
  });
});

describe('produkController.detail', function () {
  it('mengembalikan produk yang ditemukan', async function () {
    const req = buatReq({ tambahan: { idProduk: 2 } });
    const res = buatRes();
    await produkController.detail(req, res, buatNext());
    expect(produkModel.ambilBerdasarkanId).toHaveBeenCalledWith(2);
    expect(res.catatan.status).toBe(200);
  });

  it('membalas 404 bila produk tidak ditemukan', async function () {
    produkModel.ambilBerdasarkanId.mockResolvedValue(null);
    const req = buatReq({ tambahan: { idProduk: 99 } });
    const res = buatRes();
    await produkController.detail(req, res, buatNext());
    expect(res.catatan.status).toBe(404);
    expect(res.catatan.body.pesan).toBe('Produk tidak ditemukan');
  });
});

describe('produkController.buat', function () {
  it('membuat produk dan membalas 201', async function () {
    const req = buatReq({ tambahan: { produkTervalidasi: produkBaru } });
    const res = buatRes();
    await produkController.buat(req, res, buatNext());
    expect(produkModel.tambah).toHaveBeenCalledWith(produkBaru);
    expect(res.catatan.status).toBe(201);
  });
});

describe('produkController.ubah', function () {
  it('mengubah produk yang ada', async function () {
    const req = buatReq({ tambahan: { idProduk: 1, produkTervalidasi: produkBaru } });
    const res = buatRes();
    await produkController.ubah(req, res, buatNext());
    expect(produkModel.ubah).toHaveBeenCalledWith(1, produkBaru);
    expect(res.catatan.status).toBe(200);
  });

  it('membalas 404 bila produk yang diubah tidak ada', async function () {
    produkModel.ubah.mockResolvedValue(null);
    const req = buatReq({ tambahan: { idProduk: 99, produkTervalidasi: produkBaru } });
    const res = buatRes();
    await produkController.ubah(req, res, buatNext());
    expect(res.catatan.status).toBe(404);
  });
});

describe('produkController.hapus', function () {
  it('menghapus produk dan mengembalikan data terhapus', async function () {
    const req = buatReq({ tambahan: { idProduk: 1 } });
    const res = buatRes();
    await produkController.hapus(req, res, buatNext());
    expect(res.catatan.status).toBe(200);
    expect(res.catatan.body.pesan).toBe('Produk berhasil dihapus');
    expect(res.catatan.body.data).toEqual(daftarProduk[0]);
  });

  it('membalas 404 bila produk yang dihapus tidak ada', async function () {
    produkModel.hapus.mockResolvedValue(null);
    const req = buatReq({ tambahan: { idProduk: 99 } });
    const res = buatRes();
    await produkController.hapus(req, res, buatNext());
    expect(res.catatan.status).toBe(404);
  });
});
