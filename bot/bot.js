// Pengelola bot Telegram: singleton per token, long polling, dan penghentian rapi.
// Modul ini tidak pernah memulai polling saat di-require; app.js memanggil mulai()
// hanya dari titik masuk server yang memanggil listen().
const { Bot, NetworkError, TimeoutError } = require('node-telegram-bot-api');
const telegramConfig = require('../config/telegram');
const { pesanGalatAman } = require('../utils/telegramFormat');
const daftarPerintah = require('./daftarPerintah');
const keamanan = require('./handlers/keamanan');
const umum = require('./handlers/umum');
const callback = require('./handlers/callback');

// Pengaturan polling dan log
const TIMEOUT_POLLING_DETIK = 30;
const JEDA_LOG_GANGGUAN_MS = 60 * 1000;
const JEDA_ULANG_DEFAULT_MS = 1000;

// Instance bot yang sedang aktif di proses ini; singleton per token
let aktif = null;

// Memasang penanganan error, penjaga callback, dan router pesan pada bot
function pasangPenanganan(bot) {
  bot.catch(function (galat) {
    console.error(
      '[telegram] galat saat memproses pembaruan: ' +
        pesanGalatAman(galat, telegramConfig.konfigurasi.token)
    );
  });

  // Callback query juga diperiksa hak aksesnya sebelum diteruskan
  bot.use(keamanan.penjagaCallback);

  // Router pesan teks; pesan non-perintah diabaikan oleh handler
  bot.on('message', async function (ctx) {
    await umum.tanganiPesan(ctx);
  });

  // Router tombol inline; penjagaCallback sudah menyaring non-admin lebih dulu
  bot.on('callback_query', async function (ctx) {
    await callback.tanganiCallback(ctx);
  });
}

// Mendaftarkan daftar perintah bot untuk chat admin tanpa menunda polling;
// galat hanya dicatat aman dan tidak pernah menggagalkan startup bot.
function daftarkanPerintahBot(bot, chatId) {
  try {
    if (!bot || !bot.api || typeof bot.api.setMyCommands !== 'function') {
      return;
    }
    const hasil = bot.api.setMyCommands({
      commands: daftarPerintah.daftarBotCommand(),
      scope: { type: 'chat', chat_id: chatId },
    });
    if (hasil && typeof hasil.catch === 'function') {
      hasil.catch(function (galat) {
        console.error(
          '[telegram] gagal mendaftarkan daftar perintah: ' +
            pesanGalatAman(galat, telegramConfig.konfigurasi.token)
        );
      });
    }
  } catch (galat) {
    console.error(
      '[telegram] gagal mendaftarkan daftar perintah: ' +
        pesanGalatAman(galat, telegramConfig.konfigurasi.token)
    );
  }
}

// Mengambil kode status HTTP/API dari galat tanpa membaca objek mentahnya
function kodeGalat(galat) {
  if (galat && typeof galat === 'object') {
    if (typeof galat.errorCode === 'number') {
      return galat.errorCode;
    }
    if (typeof galat.status === 'number') {
      return galat.status;
    }
  }
  return 0;
}

// Menentukan apakah galat bersifat sementara dan boleh diulang
function galatSementara(galat) {
  if (galat instanceof NetworkError || galat instanceof TimeoutError) {
    return true;
  }
  if (galat && typeof galat === 'object') {
    if (galat.code === 'EFETCH' || galat.code === 'ETIMEOUT') {
      return true;
    }
  }
  const kode = kodeGalat(galat);
  return kode === 429 || kode >= 500;
}

// Mencatat gangguan jaringan maksimal satu baris log per menit
function catatGangguan(instansi) {
  const sekarang = Date.now();
  if (
    instansi.waktuLogGangguan === null ||
    sekarang - instansi.waktuLogGangguan >= JEDA_LOG_GANGGUAN_MS
  ) {
    instansi.waktuLogGangguan = sekarang;
    console.error('[telegram] gangguan jaringan saat polling, mencoba lagi.');
  }
}

// Menunggu jeda yang dapat dibatalkan saat bot dihentikan
function tidur(ms, instansi) {
  if (instansi.dihentikan) {
    return Promise.resolve();
  }
  return new Promise(function (selesai) {
    let batal = null;
    const timer = setTimeout(function () {
      if (instansi.batalTidur === batal) {
        instansi.batalTidur = null;
      }
      selesai();
    }, ms);
    batal = function () {
      clearTimeout(timer);
      if (instansi.batalTidur === batal) {
        instansi.batalTidur = null;
      }
      selesai();
    };
    instansi.batalTidur = batal;
  });
}

// Menjalankan long polling dengan pengulangan untuk galat sementara saat inisialisasi
async function jalankanLoop(instansi, opsiPolling, opsiMulai) {
  const jedaUlangMs =
    typeof opsiMulai.jedaUlangMs === 'number' && opsiMulai.jedaUlangMs >= 0
      ? opsiMulai.jedaUlangMs
      : JEDA_ULANG_DEFAULT_MS;

  try {
    while (!instansi.dihentikan) {
      try {
        await instansi.bot.startPolling(undefined, opsiPolling);
        if (!instansi.dihentikan && !instansi.alasanBerhenti) {
          // Sumber pembaruan berhenti sendiri tanpa perintah penghentian
          instansi.alasanBerhenti = 'berhenti';
        }
        break;
      } catch (galat) {
        if (instansi.dihentikan) {
          break;
        }

        const kode = kodeGalat(galat);

        // 409: proses lain memakai token yang sama; cukup dicatat sekali lalu berhenti
        if (kode === 409) {
          if (!instansi.alasanBerhenti) {
            instansi.alasanBerhenti = 'konflik';
            console.error('Telegram: ada proses lain memakai token ini. Polling dihentikan.');
          }
          break;
        }

        // 401: token tidak valid; log tidak boleh memuat token
        if (kode === 401) {
          if (!instansi.alasanBerhenti) {
            instansi.alasanBerhenti = 'token_tidak_valid';
            console.error('Telegram: token tidak valid. Polling dihentikan.');
          }
          break;
        }

        // Galat jaringan/5xx/429 di luar loop polling (misalnya saat getMe) diulang terbatas log
        if (galatSementara(galat)) {
          catatGangguan(instansi);
          await tidur(jedaUlangMs, instansi);
          continue;
        }

        // Galat lain yang tidak dapat diulang: log aman lalu berhenti
        if (!instansi.alasanBerhenti) {
          instansi.alasanBerhenti = 'galat';
          console.error(
            '[telegram] polling berhenti karena galat: ' +
              pesanGalatAman(galat, instansi.token)
          );
        }
        break;
      }
    }
  } finally {
    instansi.selesai = true;
  }
}

// Mengembalikan status ringkas bot tanpa token atau Chat ID
function status() {
  return {
    mode: telegramConfig.mode(),
    berjalan: Boolean(aktif && !aktif.dihentikan && !aktif.selesai),
    alasanBerhenti: aktif ? aktif.alasanBerhenti : null,
  };
}

// Menandai apakah polling sedang berjalan
function sedangPolling() {
  return status().berjalan;
}

// Mengembalikan janji loop polling aktif; dipakai pengujian dan penghentian
function janjiPolling() {
  return aktif && aktif.janji ? aktif.janji : Promise.resolve();
}

// Memulai bot long polling; idempoten untuk token yang sama
async function mulai(opsi) {
  const pengaturan = opsi && typeof opsi === 'object' ? opsi : {};

  // Bot selalu nonaktif saat pengujian kecuali pengujian unit memaksa lewat opsi
  if (process.env.NODE_ENV === 'test' && pengaturan.izinkanSaatUji !== true) {
    return { aktif: false, mode: telegramConfig.mode(), alasan: 'pengujian', berjalan: false };
  }

  try {
    const mode = telegramConfig.mode();
    if (mode === 'nonaktif') {
      const alasan = telegramConfig.alasanNonaktif();
      if (alasan === 'dimatikan') {
        console.log('Telegram: bot nonaktif (TELEGRAM_BOT_ENABLED=false).');
      } else {
        console.log('Telegram: bot nonaktif (TELEGRAM_BOT_TOKEN kosong).');
      }
      return { aktif: false, mode, alasan, berjalan: false };
    }

    const token = telegramConfig.konfigurasi.token;

    // Singleton: token sama memakai instance yang sudah ada
    if (aktif && aktif.token === token) {
      return {
        aktif: true,
        mode,
        berjalan: status().berjalan,
        sudahAda: true,
      };
    }

    // Token berbeda berarti instance lama harus dihentikan lebih dulu
    if (aktif) {
      await hentikan();
    }

    const bot =
      typeof pengaturan.buatBot === 'function'
        ? pengaturan.buatBot(token)
        : new Bot(token);
    if (!bot) {
      throw new Error('Bot Telegram tidak dapat dibuat');
    }

    pasangPenanganan(bot);

    const instansi = {
      token,
      bot,
      dihentikan: false,
      selesai: false,
      alasanBerhenti: null,
      waktuLogGangguan: null,
      batalTidur: null,
      janji: null,
    };
    aktif = instansi;

    if (mode === 'setup') {
      console.log(
        'Telegram: bot aktif dalam mode setup. Silakan kirim /id ke bot untuk mengetahui Chat ID. Notifikasi dimatikan.'
      );
    } else {
      console.log('Telegram: bot aktif (long polling). Notifikasi admin aktif.');
      // Daftar perintah hanya dipasang untuk chat admin pada mode lengkap
      daftarkanPerintahBot(bot, telegramConfig.konfigurasi.chatId);
    }

    const opsiPolling = {
      timeout: TIMEOUT_POLLING_DETIK,
      allowedUpdates: ['message', 'callback_query'],
      retry: true,
      // Konflik 409 langsung dihentikan, bukan diulang berkali-kali
      maxConflictRetries: 0,
      onError: function () {
        catatGangguan(instansi);
      },
    };
    if (typeof pengaturan.jedaPollingMs === 'number' && pengaturan.jedaPollingMs >= 0) {
      opsiPolling.retryDelayMs = pengaturan.jedaPollingMs;
    }

    instansi.janji = jalankanLoop(instansi, opsiPolling, pengaturan);

    return { aktif: true, mode, berjalan: true, sudahAda: false };
  } catch (galat) {
    console.error(
      '[telegram] gagal memulai bot: ' +
        pesanGalatAman(galat, telegramConfig.konfigurasi.token)
    );
    return { aktif: false, mode: telegramConfig.mode(), alasan: 'galat', berjalan: false };
  }
}

// Menghentikan polling dengan rapi lalu membersihkan instance aktif
async function hentikan() {
  const instansi = aktif;
  if (!instansi) {
    return;
  }
  aktif = null;
  instansi.dihentikan = true;

  if (typeof instansi.batalTidur === 'function') {
    instansi.batalTidur();
  }
  try {
    if (instansi.bot && typeof instansi.bot.stop === 'function') {
      instansi.bot.stop();
    }
  } catch (galat) {
    // Penghentian tetap dilanjutkan; objek galat mentah tidak dicetak
  }
  try {
    if (instansi.janji) {
      await instansi.janji;
    }
  } catch (galat) {
    // Galat saat penghentian sudah ditangani di dalam loop
  }
}

module.exports = {
  mulai,
  hentikan,
  status,
  sedangPolling,
  janjiPolling,
  // Konstanta dipakai pengujian
  JEDA_LOG_GANGGUAN_MS,
};
