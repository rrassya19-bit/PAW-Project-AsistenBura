// Menguji siklus hidup bot Telegram: mode, singleton, 409/401, dan long polling.
// Semua pengujian memakai bot tiruan atau fetch palsu; tidak ada panggilan jaringan.
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const { Bot } = requireCjs('node-telegram-bot-api');
const telegramConfig = requireCjs('../../config/telegram');
const botTelegram = requireCjs('../../bot/bot');
const keamanan = requireCjs('../../bot/handlers/keamanan');

const KUNCI = ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'TELEGRAM_BOT_ENABLED'];
const awal = {};
for (const kunci of KUNCI) {
  awal[kunci] = process.env[kunci];
}

const TOKEN_PALSU = '000000:TOKEN_PALSU_UNTUK_TES';
const TOKEN_PALSU_LAIN = '111111:TOKEN_PALSU_LAIN_12345';

function aturEnv({ token = TOKEN_PALSU, chatId = '12345', enabled = 'true' } = {}) {
  process.env.TELEGRAM_BOT_TOKEN = token;
  process.env.TELEGRAM_CHAT_ID = chatId;
  process.env.TELEGRAM_BOT_ENABLED = enabled;
  telegramConfig.muatUlang();
}

function buatBotPalsu(hasilStart) {
  const bot = {
    middleware: [],
    handlerPesan: [],
    catchHandler: null,
    pollOptions: null,
    startCalls: 0,
    stopCalls: 0,
    selesaikanStart: null,
    use(fn) {
      this.middleware.push(fn);
      return this;
    },
    on(jenis, fn) {
      if (jenis === 'message') {
        this.handlerPesan.push(fn);
      }
      return this;
    },
    catch(fn) {
      this.catchHandler = fn;
      return this;
    },
    startPolling(source, options) {
      this.startCalls += 1;
      this.pollOptions = options;
      if (typeof hasilStart === 'function') {
        return hasilStart(this);
      }
      return new Promise((resolve) => {
        this.selesaikanStart = resolve;
      });
    },
    stop() {
      this.stopCalls += 1;
      if (this.selesaikanStart) {
        this.selesaikanStart();
      }
    },
    isRunning() {
      return false;
    },
  };
  return bot;
}

function responsJson(objek, status) {
  return {
    status: status || 200,
    ok: !status || (status >= 200 && status < 300),
    text: async function () {
      return JSON.stringify(objek);
    },
  };
}

function namaMetode(url) {
  const bagian = String(url).split('/');
  return bagian[bagian.length - 1];
}

function infoBot() {
  return {
    ok: true,
    result: { id: 1, is_bot: true, first_name: 'Uji', username: 'bot_uji' },
  };
}

function fetchGetUpdatesMenunggu(init) {
  return new Promise(function (resolve, reject) {
    const batal = function () {
      const galat = new Error('aborted');
      galat.name = 'AbortError';
      reject(galat);
    };
    if (init.signal.aborted) {
      batal();
      return;
    }
    init.signal.addEventListener('abort', batal, { once: true });
  });
}

async function tungguSampai(kondisi, batasMs) {
  const batas = Date.now() + (batasMs || 1000);
  while (!kondisi()) {
    if (Date.now() > batas) {
      throw new Error('Kondisi tidak tercapai tepat waktu');
    }
    await new Promise(function (selesai) {
      setTimeout(selesai, 5);
    });
  }
}

beforeEach(async function () {
  keamanan.resetThrottle();
  aturEnv();
  await botTelegram.hentikan();
});

afterEach(async function () {
  vi.useRealTimers();
  await botTelegram.hentikan();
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

describe('mode nonaktif dan pengujian', function () {
  it('token kosong mencetak satu baris log dan tidak membuat bot', async function () {
    aturEnv({ token: '' });
    const log = vi.spyOn(console, 'log').mockImplementation(function () {});
    const buatBot = vi.fn();

    const hasil = await botTelegram.mulai({ izinkanSaatUji: true, buatBot });
    expect(hasil.aktif).toBe(false);
    expect(hasil.alasan).toBe('token_kosong');
    expect(buatBot).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toContain('TELEGRAM_BOT_TOKEN kosong');
    expect(botTelegram.status().berjalan).toBe(false);
  });

  it('TELEGRAM_BOT_ENABLED=false menonaktifkan bot walau token terisi', async function () {
    aturEnv({ enabled: 'false' });
    const log = vi.spyOn(console, 'log').mockImplementation(function () {});
    const buatBot = vi.fn();

    const hasil = await botTelegram.mulai({ izinkanSaatUji: true, buatBot });
    expect(hasil.aktif).toBe(false);
    expect(hasil.alasan).toBe('dimatikan');
    expect(buatBot).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toContain('TELEGRAM_BOT_ENABLED=false');
  });

  it('selalu nonaktif saat NODE_ENV=test tanpa opsi pengujian', async function () {
    const buatBot = vi.fn();
    const hasil = await botTelegram.mulai({ buatBot });
    expect(hasil.aktif).toBe(false);
    expect(hasil.alasan).toBe('pengujian');
    expect(buatBot).not.toHaveBeenCalled();
  });
});

describe('mode setup dan lengkap', function () {
  it('mode setup menyalakan polling dan log menyebut cara mengetahui Chat ID', async function () {
    aturEnv({ chatId: '' });
    const log = vi.spyOn(console, 'log').mockImplementation(function () {});
    const bot = buatBotPalsu();

    const hasil = await botTelegram.mulai({ izinkanSaatUji: true, buatBot: () => bot });

    expect(hasil.mode).toBe('setup');
    expect(hasil.aktif).toBe(true);
    expect(hasil.berjalan).toBe(true);
    const teksLog = log.mock.calls.flat().join('\n');
    expect(teksLog).toContain('kirim /id ke bot untuk mengetahui Chat ID');
    expect(teksLog).toContain('Notifikasi dimatikan');
    expect(teksLog).not.toContain(TOKEN_PALSU);
    expect(bot.startCalls).toBe(1);
    expect(bot.pollOptions.timeout).toBe(30);
    expect(bot.pollOptions.retry).toBe(true);
    expect(bot.pollOptions.maxConflictRetries).toBe(0);
    expect(bot.pollOptions.allowedUpdates).toContain('message');
    expect(bot.pollOptions.allowedUpdates).toContain('callback_query');
    expect(typeof bot.pollOptions.onError).toBe('function');
    expect(bot.middleware.length).toBe(1);
    expect(bot.handlerPesan.length).toBe(1);

    await botTelegram.hentikan();
    expect(bot.stopCalls).toBe(1);
    expect(botTelegram.status().berjalan).toBe(false);
  });

  it('singleton per token tidak membuat instance kedua', async function () {
    vi.spyOn(console, 'log').mockImplementation(function () {});
    const bot = buatBotPalsu();
    const buatBot = vi.fn(function () {
      return bot;
    });

    const pertama = await botTelegram.mulai({ izinkanSaatUji: true, buatBot });
    const kedua = await botTelegram.mulai({ izinkanSaatUji: true, buatBot });

    expect(pertama.sudahAda).toBe(false);
    expect(kedua.sudahAda).toBe(true);
    expect(buatBot).toHaveBeenCalledTimes(1);
    expect(bot.startCalls).toBe(1);
    expect(botTelegram.sedangPolling()).toBe(true);
  });

  it('token berbeda menghentikan instance lama lalu membuat instance baru', async function () {
    vi.spyOn(console, 'log').mockImplementation(function () {});
    const botLama = buatBotPalsu();
    const botBaru = buatBotPalsu();
    const daftarBot = [botLama, botBaru];
    let indeks = 0;
    const buatBot = vi.fn(function () {
      const bot = daftarBot[indeks];
      indeks += 1;
      return bot;
    });

    await botTelegram.mulai({ izinkanSaatUji: true, buatBot });
    aturEnv({ token: TOKEN_PALSU_LAIN });
    const hasil = await botTelegram.mulai({ izinkanSaatUji: true, buatBot });

    expect(hasil.sudahAda).toBe(false);
    expect(buatBot).toHaveBeenCalledTimes(2);
    expect(botLama.stopCalls).toBe(1);
    expect(botBaru.startCalls).toBe(1);
  });
});

describe('pendaftaran daftar perintah bot', function () {
  it('mode lengkap memanggil setMyCommands untuk chat admin tanpa menunggu polling', async function () {
    vi.spyOn(console, 'log').mockImplementation(function () {});
    const setMyCommands = vi.fn().mockReturnValue(new Promise(function () {}));
    const bot = buatBotPalsu();
    bot.api = { setMyCommands };

    const hasil = await botTelegram.mulai({ izinkanSaatUji: true, buatBot: () => bot });

    expect(hasil.mode).toBe('lengkap');
    expect(hasil.berjalan).toBe(true);
    expect(setMyCommands).toHaveBeenCalledTimes(1);
    const parameter = setMyCommands.mock.calls[0][0];
    expect(parameter.commands.length).toBe(14);
    expect(parameter.commands.every((item) => !item.command.startsWith('/'))).toBe(true);
    expect(parameter.commands[0].command).toBe('menu');
    expect(parameter.scope).toEqual({ type: 'chat', chat_id: '12345' });
    expect(bot.startCalls).toBe(1);
    await botTelegram.hentikan();
  });

  it('mode setup tidak memanggil setMyCommands', async function () {
    vi.spyOn(console, 'log').mockImplementation(function () {});
    aturEnv({ chatId: '' });
    const setMyCommands = vi.fn().mockResolvedValue(true);
    const bot = buatBotPalsu();
    bot.api = { setMyCommands };

    const hasil = await botTelegram.mulai({ izinkanSaatUji: true, buatBot: () => bot });

    expect(hasil.mode).toBe('setup');
    expect(setMyCommands).not.toHaveBeenCalled();
    await botTelegram.hentikan();
  });

  it('bot tiruan tanpa api tetap berjalan normal', async function () {
    vi.spyOn(console, 'log').mockImplementation(function () {});
    const bot = buatBotPalsu();
    bot.api = undefined;

    const hasil = await botTelegram.mulai({ izinkanSaatUji: true, buatBot: () => bot });

    expect(hasil.aktif).toBe(true);
    expect(bot.startCalls).toBe(1);
    await botTelegram.hentikan();
  });

  it('penolakan setMyCommands hanya dicatat aman dan tidak menggagalkan polling', async function () {
    vi.spyOn(console, 'log').mockImplementation(function () {});
    const error = vi.spyOn(console, 'error').mockImplementation(function () {});
    const setMyCommands = vi
      .fn()
      .mockRejectedValue(new Error(`gagal mendaftarkan ${TOKEN_PALSU}`));
    const bot = buatBotPalsu();
    bot.api = { setMyCommands };

    const hasil = await botTelegram.mulai({ izinkanSaatUji: true, buatBot: () => bot });
    await tungguSampai(() => error.mock.calls.length >= 1, 1000);

    expect(hasil.aktif).toBe(true);
    expect(hasil.berjalan).toBe(true);
    expect(bot.startCalls).toBe(1);
    const log = error.mock.calls.flat().join('\n');
    expect(log).toContain('gagal mendaftarkan daftar perintah');
    expect(log).toContain('[TOKEN]');
    expect(log).not.toContain(TOKEN_PALSU);
    await botTelegram.hentikan();
  });

  it('galat sinkron setMyCommands ditangkap tanpa menggagalkan mulai', async function () {
    vi.spyOn(console, 'log').mockImplementation(function () {});
    const error = vi.spyOn(console, 'error').mockImplementation(function () {});
    const setMyCommands = vi.fn(function () {
      throw new Error(`galat sinkron ${TOKEN_PALSU}`);
    });
    const bot = buatBotPalsu();
    bot.api = { setMyCommands };

    const hasil = await botTelegram.mulai({ izinkanSaatUji: true, buatBot: () => bot });

    expect(hasil.aktif).toBe(true);
    expect(hasil.berjalan).toBe(true);
    expect(bot.startCalls).toBe(1);
    const log = error.mock.calls.flat().join('\n');
    expect(log).toContain('gagal mendaftarkan daftar perintah');
    expect(log).toContain('[TOKEN]');
    expect(log).not.toContain(TOKEN_PALSU);
    await botTelegram.hentikan();
  });
});

describe('penanganan galat polling', function () {
  it('409 menghentikan polling dan mencatat pesan sekali tanpa token', async function () {
    const error = vi.spyOn(console, 'error').mockImplementation(function () {});
    const bot = buatBotPalsu(function () {
      return Promise.reject({ errorCode: 409, message: `Conflict ${TOKEN_PALSU}` });
    });

    await botTelegram.mulai({ izinkanSaatUji: true, buatBot: () => bot });
    await botTelegram.janjiPolling();

    const teksLog = error.mock.calls.flat().join('\n');
    expect(teksLog.match(/ada proses lain memakai token ini/g)).toHaveLength(1);
    expect(teksLog).not.toContain(TOKEN_PALSU);
    expect(botTelegram.status().berjalan).toBe(false);
    expect(botTelegram.status().alasanBerhenti).toBe('konflik');
  });

  it('401 menghentikan polling dan mencatat token tidak valid tanpa token', async function () {
    const error = vi.spyOn(console, 'error').mockImplementation(function () {});
    const bot = buatBotPalsu(function () {
      return Promise.reject({ errorCode: 401, message: `401: Unauthorized bot${TOKEN_PALSU}` });
    });

    await botTelegram.mulai({ izinkanSaatUji: true, buatBot: () => bot });
    await botTelegram.janjiPolling();

    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0][0]).toBe('Telegram: token tidak valid. Polling dihentikan.');
    expect(error.mock.calls[0][0]).not.toContain(TOKEN_PALSU);
    expect(botTelegram.status().alasanBerhenti).toBe('token_tidak_valid');
  });

  it('gangguan jaringan dicatat maksimal sekali per menit', async function () {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const error = vi.spyOn(console, 'error').mockImplementation(function () {});
    const bot = buatBotPalsu();

    await botTelegram.mulai({ izinkanSaatUji: true, buatBot: () => bot });
    const onError = bot.pollOptions.onError;
    onError(new Error('jaringan putus satu'));
    onError(new Error('jaringan putus dua'));
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0][0]).not.toContain('jaringan putus');

    await vi.advanceTimersByTimeAsync(59999);
    onError(new Error('jaringan putus tiga'));
    expect(error).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    onError(new Error('jaringan putus empat'));
    expect(error).toHaveBeenCalledTimes(2);
  });

  it('galat sementara saat inisialisasi diulang tanpa membocorkan galat mentah', async function () {
    const error = vi.spyOn(console, 'error').mockImplementation(function () {});
    let panggilan = 0;
    const bot = buatBotPalsu(function () {
      panggilan += 1;
      if (panggilan === 1) {
        return Promise.reject({ code: 'EFETCH', message: `gagal ${TOKEN_PALSU}` });
      }
      return new Promise((resolve) => {
        bot.selesaikanStart = resolve;
      });
    });

    await botTelegram.mulai({
      izinkanSaatUji: true,
      jedaUlangMs: 5,
      buatBot: () => bot,
    });
    await tungguSampai(() => bot.startCalls === 2, 1000);

    const teksLog = error.mock.calls.flat().join('\n');
    expect(teksLog).toContain('gangguan jaringan');
    expect(teksLog).not.toContain(TOKEN_PALSU);
  });
});

describe('integrasi pustaka dengan fetch palsu', function () {
  it('409 dari getUpdates menghentikan polling lewat pustaka dan dicatat sekali', async function () {
    const error = vi.spyOn(console, 'error').mockImplementation(function () {});
    let panggilanGetUpdates = 0;
    const fetchPalsu = async function (url) {
      const metode = namaMetode(url);
      if (metode === 'getMe') {
        return responsJson(infoBot());
      }
      if (metode === 'setMyCommands') {
        return responsJson({ ok: true, result: true });
      }
      if (metode === 'getUpdates') {
        panggilanGetUpdates += 1;
        return responsJson({
          ok: false,
          error_code: 409,
          description: 'Conflict: terminated by other getUpdates request',
        });
      }
      throw new Error(`metode tidak terduga: ${metode}`);
    };

    await botTelegram.mulai({
      izinkanSaatUji: true,
      buatBot: (token) => new Bot(token, { fetch: fetchPalsu, maxRetries: 0 }),
    });
    await botTelegram.janjiPolling();

    expect(panggilanGetUpdates).toBe(1);
    const teksLog = error.mock.calls.flat().join('\n');
    expect(teksLog.match(/ada proses lain memakai token ini/g)).toHaveLength(1);
    expect(teksLog).not.toContain(TOKEN_PALSU);
    expect(botTelegram.status().berjalan).toBe(false);
  });

  it('401 dari getMe menghentikan polling tanpa menyebut token', async function () {
    const error = vi.spyOn(console, 'error').mockImplementation(function () {});
    let panggilanGetUpdates = 0;
    const fetchPalsu = async function (url) {
      const metode = namaMetode(url);
      if (metode === 'getMe') {
        return responsJson({ ok: false, error_code: 401, description: 'Unauthorized' }, 401);
      }
      if (metode === 'setMyCommands') {
        return responsJson({ ok: true, result: true });
      }
      panggilanGetUpdates += 1;
      return responsJson({ ok: true, result: [] });
    };

    await botTelegram.mulai({
      izinkanSaatUji: true,
      buatBot: (token) => new Bot(token, { fetch: fetchPalsu, maxRetries: 0 }),
    });
    await botTelegram.janjiPolling();

    expect(panggilanGetUpdates).toBe(0);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0][0]).toBe('Telegram: token tidak valid. Polling dihentikan.');
    expect(error.mock.calls[0][0]).not.toContain(TOKEN_PALSU);
  });

  it('galat jaringan diulang oleh long polling pustaka dengan satu baris log', async function () {
    const error = vi.spyOn(console, 'error').mockImplementation(function () {});
    let panggilanGetUpdates = 0;
    const fetchPalsu = async function (url, init) {
      const metode = namaMetode(url);
      if (metode === 'getMe') {
        return responsJson(infoBot());
      }
      if (metode === 'setMyCommands') {
        return responsJson({ ok: true, result: true });
      }
      if (metode === 'getUpdates') {
        panggilanGetUpdates += 1;
        if (panggilanGetUpdates <= 2) {
          throw new TypeError('fetch failed');
        }
        return fetchGetUpdatesMenunggu(init);
      }
      throw new Error(`metode tidak terduga: ${metode}`);
    };

    await botTelegram.mulai({
      izinkanSaatUji: true,
      jedaPollingMs: 5,
      buatBot: (token) => new Bot(token, { fetch: fetchPalsu, maxRetries: 0 }),
    });
    await tungguSampai(() => panggilanGetUpdates >= 3, 1000);

    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0][0]).toContain('gangguan jaringan');
    expect(error.mock.calls[0][0]).not.toContain(TOKEN_PALSU);
    await botTelegram.hentikan();
    expect(botTelegram.status().berjalan).toBe(false);
  });

  it('pesan dan callback diproses lewat Bot asli dengan fetch palsu', async function () {
    vi.spyOn(console, 'log').mockImplementation(function () {});
    const permintaan = [];
    const permintaanPerintah = [];
    const fetchPalsu = async function (url, init) {
      const metode = namaMetode(url);
      if (metode === 'getMe') {
        return responsJson(infoBot());
      }
      if (metode === 'setMyCommands') {
        const body = new URLSearchParams(init.body.toString());
        permintaanPerintah.push({
          commands: JSON.parse(body.get('commands')),
          scope: JSON.parse(body.get('scope')),
        });
        return responsJson({ ok: true, result: true });
      }
      if (metode === 'getUpdates') {
        return fetchGetUpdatesMenunggu(init);
      }
      if (metode === 'sendMessage' || metode === 'answerCallbackQuery') {
        const body = new URLSearchParams(init.body.toString());
        permintaan.push({ metode, body: Object.fromEntries(body.entries()) });
        if (metode === 'sendMessage') {
          return responsJson({
            ok: true,
            result: {
              message_id: 5,
              date: 0,
              chat: { id: 12345, type: 'private' },
              text: 'ok',
            },
          });
        }
        return responsJson({ ok: true, result: true });
      }
      throw new Error(`metode tidak terduga: ${metode}`);
    };

    let botNyata = null;
    await botTelegram.mulai({
      izinkanSaatUji: true,
      buatBot: (token) => {
        botNyata = new Bot(token, { fetch: fetchPalsu, maxRetries: 0 });
        return botNyata;
      },
    });

    await botNyata.handleUpdate({
      update_id: 1,
      message: {
        message_id: 1,
        date: 0,
        chat: { id: 12345, type: 'private' },
        from: { id: 777, is_bot: false, first_name: 'Admin' },
        text: '/start',
      },
    });

    expect(permintaanPerintah.length).toBe(1);
    expect(permintaanPerintah[0].commands.length).toBe(14);
    expect(permintaanPerintah[0].commands[0].command).toBe('menu');
    expect(permintaanPerintah[0].commands.every((item) => !item.command.startsWith('/'))).toBe(
      true
    );
    expect(permintaanPerintah[0].scope).toEqual({ type: 'chat', chat_id: '12345' });

    expect(permintaan.length).toBe(1);
    expect(permintaan[0].metode).toBe('sendMessage');
    expect(permintaan[0].body.chat_id).toBe('12345');
    expect(permintaan[0].body.parse_mode).toBe('HTML');
    expect(permintaan[0].body.disable_web_page_preview).toBe('true');
    expect(permintaan[0].body.link_preview_options).toBe(
      JSON.stringify({ is_disabled: true })
    );
    expect(permintaan[0].body.text).toContain('Halo, pengelola Bura Bura Coffee.');

    // Callback dari bukan admin dijawab penolakan tanpa data
    permintaan.length = 0;
    await botNyata.handleUpdate({
      update_id: 2,
      callback_query: {
        id: 'cb-uji',
        from: { id: 555, is_bot: false, first_name: 'Orang' },
        chat_instance: 'x',
        data: 'data-rahasia',
        message: {
          message_id: 9,
          date: 0,
          chat: { id: 99999, type: 'group' },
          text: 'pesan',
        },
      },
    });
    expect(permintaan.length).toBe(1);
    expect(permintaan[0].metode).toBe('answerCallbackQuery');
    expect(permintaan[0].body.callback_query_id).toBe('cb-uji');
    expect(permintaan[0].body.text).toBe('Maaf, perintah ini khusus pengelola.');

    await botTelegram.hentikan();
  });
});
