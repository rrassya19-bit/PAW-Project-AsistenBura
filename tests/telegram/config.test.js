// Menguji config/telegram: pemilihan mode dan pembersihan nilai lingkungan.
// Mengapa: mode menentukan bot berjalan, notifikasi aktif, dan perilaku /start.
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const telegramConfig = requireCjs('../../config/telegram');

const KUNCI = ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'TELEGRAM_BOT_ENABLED'];
const awal = {};
for (const kunci of KUNCI) {
  awal[kunci] = process.env[kunci];
}

const TOKEN_PALSU = '000000:TOKEN_PALSU_UNTUK_TES';

function aturEnv({ token, chatId, enabled }) {
  if (token === undefined) {
    delete process.env.TELEGRAM_BOT_TOKEN;
  } else {
    process.env.TELEGRAM_BOT_TOKEN = token;
  }
  if (chatId === undefined) {
    delete process.env.TELEGRAM_CHAT_ID;
  } else {
    process.env.TELEGRAM_CHAT_ID = chatId;
  }
  if (enabled === undefined) {
    delete process.env.TELEGRAM_BOT_ENABLED;
  } else {
    process.env.TELEGRAM_BOT_ENABLED = enabled;
  }
  telegramConfig.muatUlang();
}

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

describe('mode bot Telegram', function () {
  it('nonaktif bila token kosong', function () {
    aturEnv({ token: '', chatId: '12345', enabled: undefined });
    expect(telegramConfig.mode()).toBe('nonaktif');
    expect(telegramConfig.alasanNonaktif()).toBe('token_kosong');
    expect(telegramConfig.siap()).toBe(false);
    expect(telegramConfig.tokenAktif()).toBe('');
    expect(telegramConfig.chatIdAktif()).toBe('');
  });

  it('mode setup bila token ada tetapi Chat ID kosong', function () {
    aturEnv({ token: TOKEN_PALSU, chatId: '', enabled: undefined });
    expect(telegramConfig.mode()).toBe('setup');
    expect(telegramConfig.alasanNonaktif()).toBe(null);
    expect(telegramConfig.siap()).toBe(false);
    expect(telegramConfig.tokenAktif()).toBe(TOKEN_PALSU);
    expect(telegramConfig.chatIdAktif()).toBe('');
  });

  it('mode lengkap bila token dan Chat ID terisi', function () {
    aturEnv({ token: TOKEN_PALSU, chatId: '-10012345', enabled: undefined });
    expect(telegramConfig.mode()).toBe('lengkap');
    expect(telegramConfig.siap()).toBe(true);
    expect(telegramConfig.chatIdAktif()).toBe('-10012345');
  });

  it('TELEGRAM_BOT_ENABLED=false menonaktifkan bot walau token dan Chat ID ada', function () {
    aturEnv({ token: TOKEN_PALSU, chatId: '12345', enabled: 'false' });
    expect(telegramConfig.mode()).toBe('nonaktif');
    expect(telegramConfig.alasanNonaktif()).toBe('dimatikan');
    expect(telegramConfig.tokenAktif()).toBe('');
  });

  it('menerima penulisan FALSE dengan huruf besar', function () {
    aturEnv({ token: TOKEN_PALSU, chatId: '12345', enabled: 'FALSE' });
    expect(telegramConfig.mode()).toBe('nonaktif');
  });

  it('membersihkan spasi dan tanda kutip pembungkus', function () {
    aturEnv({
      token: `  "${TOKEN_PALSU}"  `,
      chatId: " '12345' ",
      enabled: 'true',
    });
    expect(telegramConfig.konfigurasi.token).toBe(TOKEN_PALSU);
    expect(telegramConfig.konfigurasi.chatId).toBe('12345');
    expect(telegramConfig.mode()).toBe('lengkap');
  });

  it('muatUlang memperbarui objek konfigurasi yang sama', function () {
    const referensi = telegramConfig.konfigurasi;
    aturEnv({ token: TOKEN_PALSU, chatId: '777', enabled: 'true' });
    expect(telegramConfig.konfigurasi).toBe(referensi);
    expect(telegramConfig.konfigurasi.chatId).toBe('777');
  });
});
