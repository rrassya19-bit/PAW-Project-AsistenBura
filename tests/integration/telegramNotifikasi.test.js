// Test integrasi notifikasi Telegram untuk perubahan menu lewat rute web dan bot.
// Mengapa: kontrak HTTP harus tetap sama apakah pengiriman berhasil, gagal, atau
// belum selesai, dan notifikasi hanya boleh terkirim setelah data benar-benar tersimpan.
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { createRequire } from 'node:module';
import { app, request, masukAdmin } from '../setup/aplikasi.js';
import { kosongkanTabel, isiProduk, hitungBaris } from '../setup/dbTest.js';
import { daftarProduk, produkBaru } from '../fixtures/produk.js';

const requireCjs = createRequire(import.meta.url);
const telegramConfig = requireCjs('../../config/telegram');
const telegramService = requireCjs('../../services/telegramService');
const produkModel = requireCjs('../../models/produkModel');
const umum = requireCjs('../../bot/handlers/umum');
const callback = requireCjs('../../bot/handlers/callback');
const ketersediaan = requireCjs('../../bot/handlers/ketersediaan');

const KUNCI = ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'TELEGRAM_BOT_ENABLED'];
const awal = {};
for (const kunci of KUNCI) {
  awal[kunci] = process.env[kunci];
}

const TOKEN_PALSU = '000000:TOKEN_PALSU_UNTUK_TES';
const CHAT_ADMIN = '123456789';

function aturEnv() {
  process.env.TELEGRAM_BOT_TOKEN = TOKEN_PALSU;
  process.env.TELEGRAM_CHAT_ID = CHAT_ADMIN;
  process.env.TELEGRAM_BOT_ENABLED = 'true';
  telegramConfig.muatUlang();
}

function buatApi(perilaku) {
  return {
    sendMessage: vi.fn(perilaku || (() => Promise.resolve({ message_id: 1 }))),
  };
}

async function tungguSampai(kondisi, batasMs) {
  const batas = Date.now() + (batasMs || 2000);
  while (!kondisi()) {
    if (Date.now() > batas) {
      throw new Error('Kondisi tidak tercapai tepat waktu');
    }
    await new Promise(function (selesai) {
      setTimeout(selesai, 10);
    });
  }
}

function buatCtxPesan(teks) {
  return {
    reply: vi.fn().mockResolvedValue({ message_id: 1 }),
    message: {
      message_id: 1,
      date: 0,
      chat: { id: Number(CHAT_ADMIN), type: 'private' },
      from: { id: 777, is_bot: false, first_name: 'Admin' },
      text: teks,
    },
  };
}

function buatCtxCallback(data) {
  return {
    reply: vi.fn().mockResolvedValue({ message_id: 2 }),
    answerCallbackQuery: vi.fn().mockResolvedValue(true),
    callbackQuery: {
      id: 'cb-1',
      from: { id: 777, is_bot: false, first_name: 'Admin' },
      chat_instance: 'x',
      data,
      message: {
        message_id: 9,
        date: 0,
        chat: { id: Number(CHAT_ADMIN), type: 'private' },
        text: 'pesan',
      },
    },
  };
}

beforeEach(async function () {
  vi.spyOn(console, 'log').mockImplementation(function () {});
  telegramService.setelUlang();
  ketersediaan.resetKonfirmasi();
  aturEnv();
  await kosongkanTabel();
  await isiProduk(daftarProduk);
});

afterEach(function () {
  telegramService.setelUlang();
  ketersediaan.resetKonfirmasi();
  vi.restoreAllMocks();
});

afterAll(function () {
  for (const kunci of KUNCI) {
    if (awal[kunci] === undefined) {
      delete process.env[kunci];
    } else {
      process.env[kunci] = awal[kunci];
    }
  }
  telegramConfig.muatUlang();
});

describe('notifikasi dari rute web', function () {
  it('mengirim MENU BARU DITAMBAHKAN setelah POST berhasil', async function () {
    const api = buatApi();
    telegramService.aturApiTiruan(api);
    const agen = await masukAdmin();

    await agen.post('/api/produk').send(produkBaru).expect(201);
    await tungguSampai(function () {
      return api.sendMessage.mock.calls.length >= 1;
    });

    expect(api.sendMessage).toHaveBeenCalledTimes(1);
    const parameter = api.sendMessage.mock.calls[0][0];
    expect(parameter.chat_id).toBe(CHAT_ADMIN);
    expect(parameter.parse_mode).toBe('HTML');
    expect(parameter.disable_web_page_preview).toBe(true);
    expect(parameter.link_preview_options).toEqual({ is_disabled: true });
    expect(parameter.text).toContain('<b>MENU BARU DITAMBAHKAN</b>');
    expect(parameter.text).toContain('Nama: Uji Latte');
    expect(parameter.text).toContain('Kategori: Coffee Milk Based');
    expect(parameter.text).toContain('Harga: Rp 27.000 – Rp 30.000');
    expect(parameter.text).toContain('Status: Tersedia');
    expect(parameter.text).toContain('Sumber: Halaman admin');
    expect(parameter.text).toContain('Waktu: ');
    expect(parameter.text).not.toContain(TOKEN_PALSU);
  });

  it('tidak mengirim notifikasi pada 400, 404, dan 500', async function () {
    const api = buatApi();
    telegramService.aturApiTiruan(api);
    const agen = await masukAdmin();
    const error = vi.spyOn(console, 'error').mockImplementation(function () {});

    await agen.post('/api/produk').send({ nama: '', harga: -1 }).expect(400);
    await agen.put('/api/produk/999').send(produkBaru).expect(404);
    await agen.delete('/api/produk/999').expect(404);

    vi.spyOn(produkModel, 'tambah').mockRejectedValueOnce(new Error('database mati'));
    const gagal = await agen.post('/api/produk').send(produkBaru).expect(500);
    expect(gagal.body.pesan).toBe('Terjadi kesalahan pada server');

    await new Promise(function (selesai) {
      setTimeout(selesai, 30);
    });
    expect(api.sendMessage).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
    expect(await hitungBaris('produk')).toBe(daftarProduk.length);
  });

  it('mengirim MENU DIUBAH hanya dengan field yang berubah setelah PUT berhasil', async function () {
    const api = buatApi();
    telegramService.aturApiTiruan(api);
    const agen = await masukAdmin();
    const data = {
      nama: 'Magic',
      kategori: 'Espresso & Filter Coffee',
      harga: 33000,
      hargaMaks: 37000,
      deskripsi: 'Ristretto & Milk / Distilled Milk',
      foto: '/media/menu/magic.png',
      tersedia: true,
    };

    await agen.put('/api/produk/2').send(data).expect(200);
    await tungguSampai(function () {
      return api.sendMessage.mock.calls.length >= 1;
    });

    const teks = api.sendMessage.mock.calls[0][0].text;
    expect(teks).toContain('<b>MENU DIUBAH</b>');
    expect(teks).toContain('Nama: Magic');
    expect(teks).toContain('Harga: Rp 32.000 – Rp 37.000 -> Rp 33.000 – Rp 37.000');
    expect(teks).toContain('Sumber: Halaman admin');
    expect(teks).toContain('Waktu: ');
    expect(teks).not.toContain('Kategori:');
    expect(teks).not.toContain('Deskripsi:');
    expect(teks).not.toContain('Foto:');
    expect(teks).not.toContain('Status:');
  });

  it('mengirim MENU DIHAPUS setelah DELETE berhasil', async function () {
    const api = buatApi();
    telegramService.aturApiTiruan(api);
    const agen = await masukAdmin();

    await agen.delete('/api/produk/2').expect(200);
    await tungguSampai(function () {
      return api.sendMessage.mock.calls.length >= 1;
    });

    const teks = api.sendMessage.mock.calls[0][0].text;
    expect(teks).toContain('<b>MENU DIHAPUS</b>');
    expect(teks).toContain('Nama: Magic');
    expect(teks).toContain('Kategori: Espresso &amp; Filter Coffee');
    expect(teks).toContain('Harga terakhir: Rp 32.000 – Rp 37.000');
    expect(teks).toContain('Sumber: Halaman admin');
    expect(teks).toContain('Waktu: ');
    expect(await hitungBaris('produk')).toBe(daftarProduk.length - 1);
  });

  it('status dan body respons sama saat pengiriman gagal maupun berhasil', async function () {
    const peringatan = vi.spyOn(console, 'warn').mockImplementation(function () {});
    const apiGagal = buatApi(function () {
      return Promise.reject(
        new Error(`gagal https://api.telegram.org/bot${TOKEN_PALSU}/sendMessage`)
      );
    });
    telegramService.aturApiTiruan(apiGagal);
    const agenGagal = await masukAdmin();

    const resGagal = await agenGagal.post('/api/produk').send(produkBaru).expect(201);
    await tungguSampai(function () {
      return peringatan.mock.calls.length >= 1;
    });
    const teksPeringatan = peringatan.mock.calls.flat().join(' ');
    expect(teksPeringatan).toContain('[telegram] gagal mengirim notifikasi');
    expect(teksPeringatan).toContain('[TOKEN]');
    expect(teksPeringatan).not.toContain(TOKEN_PALSU);

    await kosongkanTabel();
    await isiProduk(daftarProduk);
    telegramService.setelUlang();
    const apiSukses = buatApi();
    telegramService.aturApiTiruan(apiSukses);
    const agenSukses = await masukAdmin();

    const resSukses = await agenSukses.post('/api/produk').send(produkBaru).expect(201);
    await tungguSampai(function () {
      return apiSukses.sendMessage.mock.calls.length >= 1;
    });

    function tanpaWaktu(body) {
      const salinan = { ...body };
      delete salinan.dibuatPada;
      delete salinan.diubahPada;
      return salinan;
    }
    expect(resSukses.status).toBe(resGagal.status);
    expect(tanpaWaktu(resSukses.body)).toEqual(tanpaWaktu(resGagal.body));
  });

  it('tidak menunggu pengiriman yang belum selesai sebelum membalas HTTP', async function () {
    const kirim = vi
      .spyOn(telegramService, 'kirimKeAdmin')
      .mockReturnValue(new Promise(function () {}));
    const agen = await masukAdmin();

    const res = await agen.post('/api/produk').send(produkBaru).expect(201);
    expect(res.body.nama).toBe(produkBaru.nama);
    expect(kirim).toHaveBeenCalledTimes(1);
    expect(await hitungBaris('produk')).toBe(daftarProduk.length + 1);
  });
});

describe('notifikasi dari bot Telegram dengan database uji', function () {
  it('/ada lalu tombol Ya mengubah database dan mengirim notifikasi bersumber Telegram', async function () {
    const api = buatApi();
    telegramService.aturApiTiruan(api);

    const ctxTawaran = buatCtxPesan('/ada matcha');
    await umum.tanganiPesan(ctxTawaran);
    const parameter = ctxTawaran.reply.mock.calls[0][0];
    expect(parameter.text).toContain('Konfirmasi perubahan status menu:');
    expect(parameter.text).toContain('Status sekarang: Habis');
    expect(parameter.text).toContain('Status baru: Tersedia');
    const tombolYa = parameter.reply_markup.inline_keyboard[0][0];
    expect(tombolYa.text).toBe('Ya');
    expect(tombolYa.callback_data.startsWith('konf:')).toBe(true);

    const ctxKonfirmasi = buatCtxCallback(tombolYa.callback_data);
    await callback.tanganiCallback(ctxKonfirmasi);

    expect(ctxKonfirmasi.answerCallbackQuery).toHaveBeenCalledWith({
      text: 'Status menu diperbarui.',
    });
    expect(ctxKonfirmasi.reply.mock.calls[0][0].text).toBe(
      'Menu "Matcha" berhasil ditandai Tersedia.'
    );
    expect(ketersediaan.jumlahKonfirmasi()).toBe(0);
    expect((await produkModel.ambilBerdasarkanId(3)).tersedia).toBe(true);

    await tungguSampai(function () {
      return api.sendMessage.mock.calls.length >= 1;
    });
    const teks = api.sendMessage.mock.calls[0][0].text;
    expect(teks).toContain('<b>MENU DIUBAH</b>');
    expect(teks).toContain('Nama: Matcha');
    expect(teks).toContain('Status: Habis -> Tersedia');
    expect(teks).toContain('Sumber: Telegram');
    expect(teks).toContain('Waktu: ');
    expect(teks).not.toContain('Harga:');
    expect(teks).not.toContain('Kategori:');
    expect(teks).not.toContain('Deskripsi:');
  });
});
