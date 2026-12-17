// Menguji services/telegramService tanpa jaringan memakai klien API tiruan.
// Mengapa: antrean, batas waktu, batas kapasitas, dan sensor token harus tepat.
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const telegramConfig = requireCjs('../../config/telegram');
const telegramService = requireCjs('../../services/telegramService');

const KUNCI = ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'TELEGRAM_BOT_ENABLED'];
const awal = {};
for (const kunci of KUNCI) {
  awal[kunci] = process.env[kunci];
}

const TOKEN_PALSU = '000000:TOKEN_PALSU_UNTUK_TES';

function aturEnv({ token = TOKEN_PALSU, chatId = '123456789', enabled = 'true' } = {}) {
  process.env.TELEGRAM_BOT_TOKEN = token;
  process.env.TELEGRAM_CHAT_ID = chatId;
  process.env.TELEGRAM_BOT_ENABLED = enabled;
  telegramConfig.muatUlang();
}

function buatApiPalsu(perilaku) {
  return {
    sendMessage: vi.fn(perilaku || (() => Promise.resolve({ message_id: 1 }))),
  };
}

beforeEach(function () {
  telegramService.setelUlang();
  aturEnv();
});

afterEach(function () {
  telegramService.setelUlang();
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

describe('konstanta antrean', function () {
  it('memakai jeda 350 ms, kapasitas 50, dan batas waktu 5 detik', function () {
    expect(telegramService.JEDA_MIN_MS).toBe(350);
    expect(telegramService.MAKS_ANTREAN).toBe(50);
    expect(telegramService.BATAS_WAKTU_MS).toBe(5000);
  });
});

describe('mode dan validasi', function () {
  it('tidak mengirim saat mode setup atau nonaktif', async function () {
    const api = buatApiPalsu();
    telegramService.aturApiTiruan(api);

    aturEnv({ chatId: '' });
    expect(await telegramService.kirimKeAdmin('halo')).toBe(false);

    aturEnv({ enabled: 'false' });
    expect(await telegramService.kirimKeAdmin('halo')).toBe(false);

    aturEnv({ token: '' });
    expect(await telegramService.kirimKeAdmin('halo')).toBe(false);
    expect(api.sendMessage).not.toHaveBeenCalled();
  });

  it('menolak teks kosong tanpa memanggil API', async function () {
    const api = buatApiPalsu();
    telegramService.aturApiTiruan(api);
    expect(await telegramService.kirimKeAdmin('   ')).toBe(false);
    expect(await telegramService.kirimKeAdmin(null)).toBe(false);
    expect(api.sendMessage).not.toHaveBeenCalled();
  });
});

describe('pengiriman pesan', function () {
  it('mengirim HTML ke Chat ID admin dengan pratinjau dimatikan', async function () {
    const api = buatApiPalsu();
    telegramService.aturApiTiruan(api);

    const hasil = await telegramService.kirimKeAdmin('<b>Halo</b>');
    expect(hasil).toBe(true);
    expect(api.sendMessage).toHaveBeenCalledTimes(1);

    const panggilan = api.sendMessage.mock.calls[0];
    expect(panggilan[0]).toEqual({
      chat_id: '123456789',
      text: '<b>Halo</b>',
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      link_preview_options: { is_disabled: true },
    });
    expect(panggilan[1]).toBeInstanceOf(AbortSignal);
  });

  it('tidak melempar saat API gagal dan menyamarkan token pada peringatan', async function () {
    const peringatan = vi.spyOn(console, 'warn').mockImplementation(function () {});
    const api = buatApiPalsu(function () {
      return Promise.reject(
        new Error(`POST https://api.telegram.org/bot${TOKEN_PALSU}/sendMessage gagal`)
      );
    });
    telegramService.aturApiTiruan(api);

    const kirim = telegramService.kirimKeAdmin('isi notifikasi rahasia');
    await expect(kirim).resolves.toBe(false);

    expect(peringatan).toHaveBeenCalledTimes(1);
    const teksLog = peringatan.mock.calls.flat().join(' ');
    expect(teksLog).toContain('[telegram] gagal mengirim notifikasi');
    expect(teksLog).toContain('[TOKEN]');
    expect(teksLog).not.toContain(TOKEN_PALSU);
    expect(teksLog).not.toContain('TOKEN_PALSU');
    expect(teksLog).not.toContain('isi notifikasi rahasia');
  });

  it('menghentikan pengiriman setelah batas waktu 5 detik dan mencatat peringatan', async function () {
    vi.useFakeTimers();
    const peringatan = vi.spyOn(console, 'warn').mockImplementation(function () {});
    const api = buatApiPalsu(function () {
      // Sengaja tidak pernah selesai dan mengabaikan AbortSignal
      return new Promise(function () {});
    });
    telegramService.aturApiTiruan(api);

    const janji = telegramService.kirimKeAdmin('pesan yang terlalu lama');
    const hasil = janji.then(function (nilai) {
      return { nilai };
    });

    await vi.advanceTimersByTimeAsync(4999);
    expect(api.sendMessage).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    const selesai = await hasil;

    expect(selesai.nilai).toBe(false);
    expect(peringatan).toHaveBeenCalledTimes(1);
    const teksLog = peringatan.mock.calls.flat().join(' ');
    expect(teksLog).toContain('Batas waktu pengiriman Telegram habis');
    expect(teksLog).not.toContain('pesan yang terlalu lama');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('memberi jeda minimal 350 ms dan mengirim berurutan', async function () {
    vi.useFakeTimers();
    const waktuKirim = [];
    const api = buatApiPalsu(function () {
      waktuKirim.push(Date.now());
      return Promise.resolve({ message_id: waktuKirim.length });
    });
    telegramService.aturApiTiruan(api);

    const semua = Promise.all([
      telegramService.kirimKeAdmin('satu'),
      telegramService.kirimKeAdmin('dua'),
      telegramService.kirimKeAdmin('tiga'),
    ]);

    await vi.advanceTimersByTimeAsync(0);
    expect(waktuKirim.length).toBe(1);

    await vi.advanceTimersByTimeAsync(300);
    expect(waktuKirim.length).toBe(1);

    await vi.advanceTimersByTimeAsync(60);
    expect(waktuKirim.length).toBe(2);

    await vi.advanceTimersByTimeAsync(330);
    expect(waktuKirim.length).toBe(2);

    await vi.advanceTimersByTimeAsync(20);
    expect(waktuKirim.length).toBe(3);

    const hasil = await semua;
    expect(hasil).toEqual([true, true, true]);
    expect(waktuKirim[1] - waktuKirim[0]).toBeGreaterThanOrEqual(350);
    expect(waktuKirim[2] - waktuKirim[1]).toBeGreaterThanOrEqual(350);
    expect(api.sendMessage).toHaveBeenCalledTimes(3);
  });

  it('membuang pesan terbaru dan memberi peringatan saat antrean penuh', async function () {
    vi.useFakeTimers();
    const peringatan = vi.spyOn(console, 'warn').mockImplementation(function () {});
    let selesaikanPertama = null;
    const pertamaDitunda = new Promise(function (selesai) {
      selesaikanPertama = selesai;
    });
    let panggilan = 0;
    const api = buatApiPalsu(function () {
      panggilan += 1;
      if (panggilan === 1) {
        return pertamaDitunda;
      }
      return Promise.resolve({ message_id: panggilan });
    });
    telegramService.aturApiTiruan(api);

    const janji = [];
    for (let i = 0; i < 50; i += 1) {
      janji.push(telegramService.kirimKeAdmin(`notifikasi ${i}`));
    }
    // Satu sedang dikirim dan 49 menunggu di antrean
    expect(telegramService.statusAntrean()).toEqual({
      panjang: 49,
      sedangProses: true,
      sedangMengirim: true,
    });

    const ditolak = await telegramService.kirimKeAdmin('notifikasi ke-51');
    expect(ditolak).toBe(false);
    expect(peringatan).toHaveBeenCalledTimes(1);
    expect(peringatan.mock.calls.flat().join(' ')).toContain('antrean notifikasi penuh');
    expect(peringatan.mock.calls.flat().join(' ')).not.toContain('notifikasi ke-51');

    // Menyelesaikan seluruh antrean yang masih diterima
    selesaikanPertama({ message_id: 1 });
    await vi.advanceTimersByTimeAsync(350 * 50 + 100);
    const hasil = await Promise.all(janji);
    expect(hasil.every(Boolean)).toBe(true);
    expect(api.sendMessage).toHaveBeenCalledTimes(50);
  });

  it('memecah pesan panjang menjadi beberapa bagian', async function () {
    const api = buatApiPalsu();
    telegramService.aturApiTiruan(api);
    const panjang = 'a'.repeat(4500);
    const hasil = await telegramService.kirimKeAdmin(panjang);
    expect(hasil).toBe(true);
    expect(api.sendMessage).toHaveBeenCalledTimes(2);
    for (const panggilan of api.sendMessage.mock.calls) {
      expect(panggilan[0].text.length).toBeLessThanOrEqual(4096);
    }
  });
});
