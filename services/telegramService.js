// Layanan pengiriman notifikasi Telegram ke admin.
// Satu-satunya jalur kirim ke admin: antrean berurutan, jeda minimal 350 ms,
// batas antrean 50, batas waktu 5 detik, dan seluruh galat disamarkan.
const { Api } = require('node-telegram-bot-api');
const telegramConfig = require('../config/telegram');
const { pecahPesan, pesanGalatAman } = require('../utils/telegramFormat');

// Pengaturan antrean dan batas waktu pengiriman
const JEDA_MIN_MS = 350;
const MAKS_ANTREAN = 50;
const BATAS_WAKTU_MS = 5000;

// Keadaan antrean di memori proses
let antrean = [];
let sedangProses = false;
let sedangMengirim = false;
let waktuKirimTerakhir = 0;
let timerJeda = null;
let batalJeda = null;
let generasi = 0;

// Klien API Telegram; dapat diganti tiruan saat pengujian
let apiTiruan = null;
let apiAsli = null;

// Mengambil klien API; dibuat malas agar tidak ada koneksi sebelum dibutuhkan
function ambilApi() {
  if (apiTiruan) {
    return apiTiruan;
  }
  if (!apiAsli) {
    apiAsli = new Api(telegramConfig.konfigurasi.token, {
      timeoutMs: BATAS_WAKTU_MS,
      maxRetries: 0,
    });
  }
  return apiAsli;
}

// Menunggu jeda antrean yang dapat dibatalkan saat pengujian atau penghentian
function jedaAntrean(ms) {
  return new Promise(function (selesai) {
    const timer = setTimeout(function () {
      timerJeda = null;
      batalJeda = null;
      selesai();
    }, ms);
    timerJeda = timer;
    batalJeda = function () {
      clearTimeout(timer);
      timerJeda = null;
      batalJeda = null;
      selesai();
    };
  });
}

// Mencatat kegagalan pengiriman dengan peringatan yang sudah disamarkan
function catatGagal(galat) {
  console.warn(
    '[telegram] gagal mengirim notifikasi: ' +
      pesanGalatAman(galat, telegramConfig.konfigurasi.token)
  );
}

// Mengirim satu potongan pesan dengan batas waktu 5 detik; tidak pernah melempar
async function kirimSatu(teks) {
  let timerBatas = null;
  const pengendali = new AbortController();
  let selesaiBatas = null;

  // Promise batas waktu tetap selesai walaupun API palsu mengabaikan AbortSignal
  const batasWaktu = new Promise(function (selesai) {
    selesaiBatas = selesai;
    timerBatas = setTimeout(function () {
      pengendali.abort();
      selesai({ waktuHabis: true });
    }, BATAS_WAKTU_MS);
  });

  try {
    const api = ambilApi();
    const permintaan = {
      chat_id: telegramConfig.konfigurasi.chatId,
      text: teks,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      link_preview_options: { is_disabled: true },
    };
    const janjiKirim = Promise.resolve().then(function () {
      return api.sendMessage(permintaan, pengendali.signal);
    });
    // Rejection selalu ditangani agar tidak menjadi unhandled rejection saat timeout
    const terbungkus = janjiKirim.then(
      function () {
        return { ok: true };
      },
      function (galat) {
        return { ok: false, galat };
      }
    );

    const hasil = await Promise.race([terbungkus, batasWaktu]);
    if (hasil.waktuHabis) {
      console.warn('[telegram] gagal mengirim notifikasi: Batas waktu pengiriman Telegram habis');
      return false;
    }
    if (!hasil.ok) {
      catatGagal(hasil.galat);
      return false;
    }
    return true;
  } catch (galat) {
    catatGagal(galat);
    return false;
  } finally {
    if (timerBatas !== null) {
      clearTimeout(timerBatas);
    }
    // Menghilangkan referensi fungsi penyelesai batas waktu
    selesaiBatas = null;
  }
}

// Memproses antrean satu per satu dengan jeda minimal antar pengiriman
async function prosesAntrean(generasiProses) {
  if (sedangProses) {
    return;
  }
  sedangProses = true;

  try {
    while (generasiProses === generasi && antrean.length > 0) {
      // Jeda dihitung dari selesainya pengiriman sebelumnya
      const sisaJeda = JEDA_MIN_MS - (Date.now() - waktuKirimTerakhir);
      if (waktuKirimTerakhir > 0 && sisaJeda > 0) {
        await jedaAntrean(sisaJeda);
        if (generasiProses !== generasi) {
          return;
        }
      }

      const item = antrean.shift();
      if (!item) {
        break;
      }
      sedangMengirim = true;
      let berhasil = false;
      try {
        berhasil = await kirimSatu(item.teks);
      } finally {
        sedangMengirim = false;
        waktuKirimTerakhir = Date.now();
      }
      item.selesai(berhasil);
    }
  } finally {
    if (generasiProses === generasi) {
      sedangProses = false;
    }
  }
}

// Memasukkan satu potongan pesan ke antrean; buang yang terbaru bila penuh
function antrikanSatu(teks) {
  const tertunda = antrean.length + (sedangMengirim ? 1 : 0);
  if (tertunda >= MAKS_ANTREAN) {
    console.warn('[telegram] antrean notifikasi penuh, pesan terbaru dibuang');
    return Promise.resolve(false);
  }

  return new Promise(function (selesai) {
    antrean.push({ teks, selesai });
    const generasiSaatIni = generasi;
    // Memulai pemrosesan tanpa menunggu agar pemanggil tidak terblokir
    prosesAntrean(generasiSaatIni).catch(function () {
      // Seluruh galat pengiriman sudah ditangani di kirimSatu
    });
  });
}

// Mengirim notifikasi HTML ke admin; fire-and-forget dan tidak pernah melempar
function kirimKeAdmin(teks) {
  // Saat pengujian otomatis tanpa klien tiruan, jangan pernah memanggil Telegram nyata
  if (process.env.NODE_ENV === 'test' && !apiTiruan) {
    return Promise.resolve(false);
  }
  // Notifikasi hanya aktif ketika token dan Chat ID admin sama-sama terisi
  if (telegramConfig.mode() !== 'lengkap') {
    return Promise.resolve(false);
  }
  if (typeof teks !== 'string' || teks.trim() === '') {
    return Promise.resolve(false);
  }

  // Pesan panjang dipecah per paragraf/baris sesuai batas Telegram
  const bagian = pecahPesan(teks);
  const janji = bagian.map(function (potongan) {
    return antrikanSatu(potongan);
  });
  return Promise.all(janji).then(function (hasil) {
    return hasil.every(Boolean);
  });
}

// Menyuntikkan klien API tiruan untuk pengujian tanpa jaringan
function aturApiTiruan(apiPalsu) {
  apiTiruan = apiPalsu || null;
}

// Mengembalikan service ke keadaan awal dan membatalkan sisa antrean
function setelUlang() {
  generasi += 1;
  if (typeof batalJeda === 'function') {
    batalJeda();
  } else if (timerJeda !== null) {
    clearTimeout(timerJeda);
  }
  timerJeda = null;
  batalJeda = null;
  const sisa = antrean;
  antrean = [];
  sedangProses = false;
  sedangMengirim = false;
  waktuKirimTerakhir = 0;
  for (const item of sisa) {
    item.selesai(false);
  }
  apiTiruan = null;
  apiAsli = null;
}

// Status antrean untuk pengujian
function statusAntrean() {
  return {
    panjang: antrean.length,
    sedangProses,
    sedangMengirim,
  };
}

module.exports = {
  JEDA_MIN_MS,
  MAKS_ANTREAN,
  BATAS_WAKTU_MS,
  kirimKeAdmin,
  aturApiTiruan,
  setelUlang,
  statusAntrean,
};
