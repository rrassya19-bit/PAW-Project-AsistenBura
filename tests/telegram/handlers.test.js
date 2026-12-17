// Menguji keamanan dan handler umum bot Telegram tanpa jaringan.
// Mengapa: akses admin, pembatas 30 detik, dan /start non-admin harus ketat.
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const telegramConfig = requireCjs('../../config/telegram');
const keamanan = requireCjs('../../bot/handlers/keamanan');
const umum = requireCjs('../../bot/handlers/umum');

const KUNCI = ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'TELEGRAM_BOT_ENABLED'];
const awal = {};
for (const kunci of KUNCI) {
  awal[kunci] = process.env[kunci];
}

const TOKEN_PALSU = '000000:TOKEN_PALSU_UNTUK_TES';
const ADMIN_ID = '12345';

function aturEnv({ token = TOKEN_PALSU, chatId = ADMIN_ID, enabled = 'true' } = {}) {
  process.env.TELEGRAM_BOT_TOKEN = token;
  process.env.TELEGRAM_CHAT_ID = chatId;
  process.env.TELEGRAM_BOT_ENABLED = enabled;
  telegramConfig.muatUlang();
}

function buatCtxPesan({ chatId = 12345, fromId = 777, text = '', namaBot = null } = {}) {
  const reply = vi.fn().mockResolvedValue({ message_id: 1 });
  return {
    reply,
    me: namaBot ? { username: namaBot } : undefined,
    message: {
      message_id: 1,
      date: 0,
      chat: { id: chatId, type: 'private' },
      from: { id: fromId, is_bot: false, first_name: 'Pengguna' },
      text,
    },
  };
}

function ambilTeksReply(ctx) {
  return ctx.reply.mock.calls.map(function (panggilan) {
    return panggilan[0].text;
  }).join('\n');
}

const BARIS_MENU = '📋 <b>Menu</b>: /menu /kategori /cari /harga /termurah /termahal';
const BARIS_STOK = '📦 <b>Stok</b>: /stok /habis /ada';
const BARIS_SISTEM = '📊 <b>Sistem</b>: /status /media /id';
const BARIS_INFO = 'ℹ️ <b>Info</b>: /start /help';

function barisContoh(teks) {
  return teks.split('\n').filter(function (baris) {
    return baris.startsWith('Contoh:');
  });
}

beforeEach(function () {
  keamanan.resetThrottle();
  aturEnv();
});

afterEach(function () {
  keamanan.resetThrottle();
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

describe('parsePerintah', function () {
  it('mengurai perintah tanpa argumen', function () {
    expect(umum.parsePerintah('/start')).toEqual({
      nama: 'start',
      sebutanBot: '',
      argumenMentah: '',
    });
  });

  it('mengurai perintah dengan sebutan bot dan argumen', function () {
    expect(umum.parsePerintah('/HARGA@BotKu  Dirty   Latte ')).toEqual({
      nama: 'harga',
      sebutanBot: 'BotKu',
      argumenMentah: 'Dirty   Latte',
    });
  });

  it('menolak teks yang bukan perintah atau perintah tidak valid', function () {
    expect(umum.parsePerintah('halo')).toBe(null);
    expect(umum.parsePerintah('/')).toBe(null);
    expect(umum.parsePerintah('/start@')).toBe(null);
    expect(umum.parsePerintah(null)).toBe(null);
  });
});

describe('bersihkanArgumen', function () {
  it('merapikan spasi, membuang karakter kontrol, dan mempertahankan isi', function () {
    const hasil = umum.bersihkanArgumen('  kopi\u0000\t\u0007susu \n panas  ');
    expect(hasil).toEqual({ ok: true, nilai: 'kopi susu panas', alasan: null });
  });

  it('menolak argumen kosong', function () {
    expect(umum.bersihkanArgumen('   \n\t ')).toEqual({
      ok: false,
      nilai: '',
      alasan: 'kosong',
    });
    expect(umum.bersihkanArgumen(null).alasan).toBe('kosong');
  });

  it('menolak argumen lebih dari 50 karakter', function () {
    const hasil = umum.bersihkanArgumen('a'.repeat(51));
    expect(hasil.ok).toBe(false);
    expect(hasil.alasan).toBe('terlalu_panjang');
    expect(hasil.nilai).toBe('');
    expect(umum.bersihkanArgumen('a'.repeat(50)).ok).toBe(true);
  });
});

describe('pemeriksaan admin', function () {
  it('membandingkan Chat ID sebagai teks terhadap TELEGRAM_CHAT_ID', function () {
    expect(keamanan.adalahAdmin(12345)).toBe(true);
    expect(keamanan.adalahAdmin('12345')).toBe(true);
    expect(keamanan.adalahAdmin(99999)).toBe(false);
    expect(keamanan.adalahAdmin(undefined)).toBe(false);
    expect(keamanan.adalahAdmin(null)).toBe(false);
  });

  it('tidak ada admin bila Chat ID belum dikonfigurasi', function () {
    aturEnv({ chatId: '' });
    expect(keamanan.adalahAdmin(12345)).toBe(false);
  });
});

describe('/start, /id, /help', function () {
  it('/start bukan admin hanya membalas kalimat khusus tanpa data atau perintah', async function () {
    const ctx = buatCtxPesan({ chatId: 99999, text: '/start' });
    await umum.tanganiPesan(ctx);

    expect(ctx.reply).toHaveBeenCalledTimes(1);
    const parameter = ctx.reply.mock.calls[0][0];
    expect(parameter.text).toBe('Bot ini khusus pengelola Bura Bura Coffee');
    expect(parameter.parse_mode).toBe('HTML');
    expect(parameter.disable_web_page_preview).toBe(true);
    expect(parameter.link_preview_options).toEqual({ is_disabled: true });
    expect(parameter.text).not.toContain('/');
    expect(parameter.text).not.toContain(TOKEN_PALSU);
  });

  it('/start admin menampilkan sapaan dan ringkasan perintah', async function () {
    const ctx = buatCtxPesan({ chatId: 12345, text: '/start' });
    await umum.tanganiPesan(ctx);

    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('Halo, pengelola Bura Bura Coffee.');
    expect(teks).toContain('/help');
    expect(teks).toContain('/menu');
    expect(teks).toContain('/stok');
    expect(teks).not.toContain(TOKEN_PALSU);
  });

  it('/help admin menyusun panel kelompok dengan maksimal satu contoh per kelompok', async function () {
    const ctx = buatCtxPesan({ chatId: 12345, text: '/help' });
    await umum.tanganiPesan(ctx);
    const teks = ambilTeksReply(ctx);

    expect(teks.startsWith('🤖 <b>Panel Pengelola</b>')).toBe(true);
    expect(teks).toContain(BARIS_MENU);
    expect(teks).toContain(BARIS_STOK);
    expect(teks).toContain(BARIS_SISTEM);
    expect(teks).toContain(BARIS_INFO);
    expect(barisContoh(teks)).toEqual([
      'Contoh: /harga dirty latte',
      'Contoh: /habis matcha',
      'Contoh: /status',
    ]);

    const kelompok = teks.split('\n\n').filter(function (blok) {
      return (
        blok.startsWith('📋') ||
        blok.startsWith('📦') ||
        blok.startsWith('📊') ||
        blok.startsWith('ℹ️')
      );
    });
    expect(kelompok.length).toBe(4);
    for (const blok of kelompok) {
      expect(barisContoh(blok).length).toBeLessThanOrEqual(1);
    }

    expect(teks).toContain('📖 <b>Daftar perintah</b>');
    expect(teks).toContain('/harga - Cari harga menu berdasarkan nama');
    expect(teks).not.toContain(TOKEN_PALSU);
  });

  it('/start admin memakai panel kelompok yang sama dengan maksimal satu contoh', async function () {
    const ctx = buatCtxPesan({ chatId: 12345, text: '/start' });
    await umum.tanganiPesan(ctx);
    const teks = ambilTeksReply(ctx);

    expect(teks).toContain('Halo, pengelola Bura Bura Coffee.');
    expect(teks).toContain('🤖 <b>Panel Pengelola</b>');
    expect(teks).toContain(BARIS_MENU);
    expect(teks).toContain(BARIS_STOK);
    expect(teks).toContain(BARIS_SISTEM);
    expect(teks).toContain(BARIS_INFO);
    expect(barisContoh(teks)).toEqual([
      'Contoh: /harga dirty latte',
      'Contoh: /habis matcha',
      'Contoh: /status',
    ]);
    expect(teks).not.toContain('📖 <b>Daftar perintah</b>');
    expect(teks).not.toContain(TOKEN_PALSU);
  });

  it('/id publik hanya menampilkan Chat ID pengirim', async function () {
    const ctx = buatCtxPesan({ chatId: 99999, text: '/id' });
    await umum.tanganiPesan(ctx);

    expect(ctx.reply).toHaveBeenCalledTimes(1);
    const parameter = ctx.reply.mock.calls[0][0];
    expect(parameter.text).toContain('99999');
    expect(parameter.text).not.toContain('/menu');
    expect(parameter.text).not.toContain('/start');
    expect(parameter.parse_mode).toBe('HTML');
    expect(parameter.disable_web_page_preview).toBe(true);
  });

  it('/help admin menampilkan daftar lengkap tanpa perintah yang tidak tersedia', async function () {
    const ctx = buatCtxPesan({ chatId: 12345, text: '/help' });
    await umum.tanganiPesan(ctx);

    const teks = ambilTeksReply(ctx);
    for (const perintah of [
      '/start',
      '/help',
      '/id',
      '/menu',
      '/harga',
      '/cari',
      '/kategori',
      '/termurah',
      '/termahal',
      '/stok',
      '/media',
      '/status',
      '/habis',
      '/ada',
    ]) {
      expect(teks).toContain(perintah);
    }
    expect(teks).not.toContain('/ringkasan');
    expect(teks).not.toContain('/populer');
    expect(teks).toContain('/harga dirty latte');
  });

  it('perintah bukan admin ditolak maksimal sekali per 30 detik per pengirim', async function () {
    vi.useFakeTimers();
    const log = vi.spyOn(console, 'log').mockImplementation(function () {});

    const ctxPertama = buatCtxPesan({ chatId: 99999, fromId: 555, text: '/harga rahasia menu' });
    await umum.tanganiPesan(ctxPertama);
    expect(ctxPertama.reply).toHaveBeenCalledTimes(1);
    expect(ambilTeksReply(ctxPertama)).toBe('Maaf, perintah ini khusus pengelola.');
    expect(ctxPertama.reply.mock.calls[0][0].text).not.toContain('rahasia');

    // Pengirim yang sama dalam 30 detik tidak dibalas lagi
    const ctxKedua = buatCtxPesan({ chatId: 99999, fromId: 555, text: '/stok' });
    await umum.tanganiPesan(ctxKedua);
    expect(ctxKedua.reply).not.toHaveBeenCalled();

    // Pengirim lain tetap mendapat penolakan
    const ctxLain = buatCtxPesan({ chatId: 88888, fromId: 556, text: '/menu' });
    await umum.tanganiPesan(ctxLain);
    expect(ctxLain.reply).toHaveBeenCalledTimes(1);

    // Setelah 30 detik pengirim pertama boleh dibalas lagi
    await vi.advanceTimersByTimeAsync(30000);
    const ctxKetiga = buatCtxPesan({ chatId: 99999, fromId: 555, text: '/stok' });
    await umum.tanganiPesan(ctxKetiga);
    expect(ctxKetiga.reply).toHaveBeenCalledTimes(1);

    // Log hanya memuat ID pengirim, bukan isi pesan
    const teksLog = log.mock.calls.flat().join('\n');
    expect(teksLog).toContain('555');
    expect(teksLog).not.toContain('rahasia');
    expect(teksLog).not.toContain('/harga');
    expect(teksLog).not.toContain(TOKEN_PALSU);
  });

  it('pesan bukan perintah diabaikan untuk admin maupun bukan admin', async function () {
    const ctxAdmin = buatCtxPesan({ chatId: 12345, text: 'halo bot' });
    await umum.tanganiPesan(ctxAdmin);
    expect(ctxAdmin.reply).not.toHaveBeenCalled();

    const log = vi.spyOn(console, 'log').mockImplementation(function () {});
    const ctxBukan = buatCtxPesan({ chatId: 99999, text: 'halo bot rahasia' });
    await umum.tanganiPesan(ctxBukan);
    expect(ctxBukan.reply).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it('perintah tak dikenal dari admin mendapat petunjuk /help', async function () {
    const ctx = buatCtxPesan({ chatId: 12345, text: '/tidakada' });
    await umum.tanganiPesan(ctx);
    expect(ambilTeksReply(ctx)).toContain('Perintah tidak dikenal');
    expect(ambilTeksReply(ctx)).toContain('/help');
  });

  it('sebutan @bot lain diabaikan, sebutan bot sendiri diproses', async function () {
    const ctxLain = buatCtxPesan({ chatId: 12345, text: '/help@bot_lain', namaBot: 'bot_uji' });
    await umum.tanganiPesan(ctxLain);
    expect(ctxLain.reply).not.toHaveBeenCalled();

    const ctxSendiri = buatCtxPesan({ chatId: 12345, text: '/help@BOT_UJI', namaBot: 'bot_uji' });
    await umum.tanganiPesan(ctxSendiri);
    expect(ctxSendiri.reply).toHaveBeenCalledTimes(1);
  });
});

describe('mode setup dan nonaktif', function () {
  it('mode setup hanya melayani /start dan /id', async function () {
    aturEnv({ chatId: '' });

    const ctxStart = buatCtxPesan({ chatId: 777, text: '/start' });
    await umum.tanganiPesan(ctxStart);
    expect(ambilTeksReply(ctxStart)).toBe('Bot ini khusus pengelola Bura Bura Coffee');

    const ctxId = buatCtxPesan({ chatId: 777, text: '/id' });
    await umum.tanganiPesan(ctxId);
    expect(ambilTeksReply(ctxId)).toContain('777');

    const ctxHelp = buatCtxPesan({ chatId: 777, text: '/help' });
    await umum.tanganiPesan(ctxHelp);
    expect(ctxHelp.reply).not.toHaveBeenCalled();

    const ctxMenu = buatCtxPesan({ chatId: 777, text: '/menu' });
    await umum.tanganiPesan(ctxMenu);
    expect(ctxMenu.reply).not.toHaveBeenCalled();
  });

  it('mode nonaktif mengabaikan semua perintah', async function () {
    aturEnv({ enabled: 'false' });
    const ctxStart = buatCtxPesan({ chatId: 12345, text: '/start' });
    await umum.tanganiPesan(ctxStart);
    expect(ctxStart.reply).not.toHaveBeenCalled();

    const ctxId = buatCtxPesan({ chatId: 12345, text: '/id' });
    await umum.tanganiPesan(ctxId);
    expect(ctxId.reply).not.toHaveBeenCalled();
  });
});

describe('penjagaCallback', function () {
  it('menolak callback dari bukan admin tanpa meneruskan ke handler', async function () {
    const log = vi.spyOn(console, 'log').mockImplementation(function () {});
    const next = vi.fn().mockResolvedValue(undefined);
    const ctx = {
      callbackQuery: {
        id: 'cb-1',
        from: { id: 555, is_bot: false, first_name: 'Orang' },
        data: 'data-rahasia',
        chat_instance: 'x',
        message: { message_id: 9, date: 0, chat: { id: 99999, type: 'group' } },
      },
      answerCallbackQuery: vi.fn().mockResolvedValue({}),
    };

    await keamanan.penjagaCallback(ctx, next);

    expect(next).not.toHaveBeenCalled();
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({
      text: 'Maaf, perintah ini khusus pengelola.',
    });
    const teksLog = log.mock.calls.flat().join(' ');
    expect(teksLog).toContain('555');
    expect(teksLog).not.toContain('data-rahasia');
    expect(teksLog).not.toContain(TOKEN_PALSU);
  });

  it('meneruskan callback admin ke handler berikutnya', async function () {
    const next = vi.fn().mockResolvedValue(undefined);
    const ctx = {
      callbackQuery: {
        id: 'cb-2',
        from: { id: 777, is_bot: false, first_name: 'Admin' },
        data: 'menu:1',
        chat_instance: 'x',
        message: { message_id: 10, date: 0, chat: { id: 12345, type: 'private' } },
      },
      answerCallbackQuery: vi.fn().mockResolvedValue({}),
    };

    await keamanan.penjagaCallback(ctx, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(ctx.answerCallbackQuery).not.toHaveBeenCalled();
  });

  it('menolak callback tanpa pesan atau chat yang dapat diperiksa', async function () {
    const next = vi.fn().mockResolvedValue(undefined);
    const ctx = {
      callbackQuery: {
        id: 'cb-3',
        from: { id: 555, is_bot: false, first_name: 'Orang' },
        data: 'tanpa-chat',
        chat_instance: 'x',
      },
      answerCallbackQuery: vi.fn().mockResolvedValue({}),
    };

    await keamanan.penjagaCallback(ctx, next);
    expect(next).not.toHaveBeenCalled();
    expect(ctx.answerCallbackQuery).toHaveBeenCalledTimes(1);
  });

  it('meneruskan update non-callback apa adanya', async function () {
    const next = vi.fn().mockResolvedValue(undefined);
    await keamanan.penjagaCallback({ message: { chat: { id: 12345 } } }, next);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
