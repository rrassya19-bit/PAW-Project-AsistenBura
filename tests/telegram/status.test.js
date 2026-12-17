// Menguji handler /status bot Telegram tanpa membocorkan rahasia atau host.
// Mengapa: perintah status menampilkan data server, sehingga isi pesan harus
// terbatas pada uptime, database, jumlah data, Gemini, polling, dan Node.
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { createRequire } from 'node:module';
import os from 'node:os';

const requireCjs = createRequire(import.meta.url);
const database = requireCjs('../../config/database');
const gemini = requireCjs('../../config/gemini');
const menuService = requireCjs('../../services/menuService');
const botTelegram = requireCjs('../../bot/bot');
const status = requireCjs('../../bot/handlers/status');

const KUNCI = [
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_CHAT_ID',
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'ADMIN_PASSWORD',
  'DB_PASSWORD',
];
const awal = {};
for (const kunci of KUNCI) {
  awal[kunci] = process.env[kunci];
}

const TOKEN_PALSU = '000000:TOKEN_PALSU_UNTUK_TES';

function buatCtx() {
  return {
    reply: vi.fn().mockResolvedValue({ message_id: 1 }),
    message: {
      message_id: 1,
      date: 0,
      chat: { id: 12345, type: 'private' },
      from: { id: 777, is_bot: false, first_name: 'Admin' },
      text: '/status',
    },
  };
}

function aturRahasia() {
  process.env.TELEGRAM_BOT_TOKEN = TOKEN_PALSU;
  process.env.GEMINI_API_KEY = 'kunci-gemini-rahasia';
  process.env.GEMINI_MODEL = 'model-rahasia';
  process.env.ADMIN_PASSWORD = 'sandi-admin-rahasia';
  process.env.DB_PASSWORD = 'sandi-db-rahasia';
}

beforeEach(function () {
  aturRahasia();
  vi.spyOn(database.pool, 'query').mockResolvedValue({ rows: [{ now: new Date() }] });
  vi.spyOn(menuService, 'hitungMenu').mockResolvedValue(12);
  vi.spyOn(menuService, 'ringkasanMedia').mockResolvedValue({ total: 7, foto: 5, video: 2 });
  vi.spyOn(gemini, 'siap').mockReturnValue(true);
});

afterEach(function () {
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
  gemini.muatUlang();
});

describe('formatDurasi', function () {
  it('menyusun jam, menit, dan detik dengan rapi', function () {
    expect(status.formatDurasi(0)).toBe('0 detik');
    expect(status.formatDurasi(45)).toBe('45 detik');
    expect(status.formatDurasi(125)).toBe('2 menit 5 detik');
    expect(status.formatDurasi(3725)).toBe('1 jam 2 menit 5 detik');
    expect(status.formatDurasi(-5)).toBe('0 detik');
    expect(status.formatDurasi('tidak-valid')).toBe('0 detik');
  });
});

describe('/status', function () {
  it('menampilkan seluruh ringkasan tanpa token, sandi, kunci, atau nama host', async function () {
    const ctx = buatCtx();
    await status.tanganiStatus(ctx);

    expect(ctx.reply).toHaveBeenCalledTimes(1);
    const parameter = ctx.reply.mock.calls[0][0];
    expect(parameter.parse_mode).toBe('HTML');
    expect(parameter.disable_web_page_preview).toBe(true);
    expect(parameter.link_preview_options).toEqual({ is_disabled: true });
    const teks = parameter.text;
    expect(teks).toContain('📊 <b>Status Asisten Bura</b>');
    expect(teks).toContain('Status Asisten Bura');
    expect(teks).toContain('Uptime: ');
    expect(teks).toContain('Database: Terhubung (');
    expect(teks).toContain('Jumlah menu: 12');
    expect(teks).toContain('Jumlah media: 7');
    expect(teks).toContain('Gemini: Ya');
    expect(teks).toContain('Polling Telegram: Tidak berjalan');
    expect(teks).toContain(`Node.js: ${process.version}`);

    for (const rahasia of [
      TOKEN_PALSU,
      'kunci-gemini-rahasia',
      'model-rahasia',
      'sandi-admin-rahasia',
      'sandi-db-rahasia',
      os.hostname(),
    ]) {
      if (rahasia) {
        expect(teks).not.toContain(rahasia);
      }
    }
  });

  it('melaporkan database terputus, Gemini tidak siap, dan polling berjalan', async function () {
    const error = vi.spyOn(console, 'error').mockImplementation(function () {});
    database.pool.query.mockRejectedValue(new Error('koneksi putus'));
    gemini.siap.mockReturnValue(false);
    vi.spyOn(botTelegram, 'sedangPolling').mockReturnValue(true);

    const ctx = buatCtx();
    await status.tanganiStatus(ctx);
    const teks = ctx.reply.mock.calls[0][0].text;
    expect(teks).toContain('Database: Terputus');
    expect(teks).toContain('Gemini: Tidak');
    expect(teks).toContain('Polling Telegram: Berjalan');
    expect(teks).not.toContain('koneksi putus');
    expect(error).toHaveBeenCalled();
  });

  it('mengganti jumlah menu dan media dengan tanda strip bila query gagal', async function () {
    menuService.hitungMenu.mockRejectedValue(new Error('gagal hitung'));
    menuService.ringkasanMedia.mockRejectedValue(new Error('gagal media'));

    const ctx = buatCtx();
    await status.tanganiStatus(ctx);
    const teks = ctx.reply.mock.calls[0][0].text;
    expect(teks).toContain('Jumlah menu: -');
    expect(teks).toContain('Jumlah media: -');
  });

  it('memakai tanda strip bila ringkasan media kosong', async function () {
    menuService.ringkasanMedia.mockResolvedValue(null);
    const ctx = buatCtx();
    await status.tanganiStatus(ctx);
    expect(ctx.reply.mock.calls[0][0].text).toContain('Jumlah media: -');
  });
});
