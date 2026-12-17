// Menguji alur /habis dan /ada beserta callback konfirmasi di memori.
// Mengapa: perubahan status hanya boleh terjadi setelah admin menekan Ya,
// konfirmasi kedaluwarsa setelah 2 menit, dan callback non-admin ditolak.
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const telegramConfig = requireCjs('../../config/telegram');
const menuService = requireCjs('../../services/menuService');
const keamanan = requireCjs('../../bot/handlers/keamanan');
const umum = requireCjs('../../bot/handlers/umum');
const ketersediaan = requireCjs('../../bot/handlers/ketersediaan');
const callback = requireCjs('../../bot/handlers/callback');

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

function buatCtxPesan({ chatId = 12345, fromId = 777, text = '' } = {}) {
  return {
    reply: vi.fn().mockResolvedValue({ message_id: 1 }),
    message: {
      message_id: 1,
      date: 0,
      chat: { id: chatId, type: 'private' },
      from: { id: fromId, is_bot: false, first_name: 'Pengguna' },
      text,
    },
  };
}

function buatCtxCallback({ chatId = 12345, fromId = 777, data = '' } = {}) {
  return {
    reply: vi.fn().mockResolvedValue({ message_id: 2 }),
    answerCallbackQuery: vi.fn().mockResolvedValue(true),
    callbackQuery: {
      id: 'cb-1',
      from: { id: fromId, is_bot: false, first_name: 'Pengguna' },
      chat_instance: 'x',
      data,
      message: {
        message_id: 9,
        date: 0,
        chat: { id: chatId, type: 'private' },
        text: 'pesan',
      },
    },
  };
}

function ambilTeksReply(ctx) {
  return ctx.reply.mock.calls
    .map(function (panggilan) {
      return panggilan[0].text;
    })
    .join('\n');
}

function menuContoh(ubah) {
  return {
    id: 3,
    nama: 'Matcha',
    kategori: 'Non Coffee',
    harga: 28000,
    hargaMaks: null,
    deskripsi: 'Matcha & Milk',
    foto: null,
    tersedia: true,
    ...ubah,
  };
}

function tombolKonfirmasi(ctx) {
  const parameter = ctx.reply.mock.calls[ctx.reply.mock.calls.length - 1][0];
  return parameter.reply_markup.inline_keyboard[0];
}

function ambilTokenDariTombol(tombol) {
  const cocok = String(tombol[0].callback_data).match(/^konf:([^:]+):ya$/);
  return cocok ? cocok[1] : null;
}

beforeEach(function () {
  keamanan.resetThrottle();
  ketersediaan.resetKonfirmasi();
  aturEnv();
  vi.spyOn(menuService, 'cariNama').mockResolvedValue([]);
  vi.spyOn(menuService, 'ambilBerdasarkanId').mockResolvedValue(null);
  vi.spyOn(menuService, 'setTersedia').mockResolvedValue(null);
});

afterEach(function () {
  ketersediaan.resetKonfirmasi();
  keamanan.resetThrottle();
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

describe('perintah /habis dan /ada', function () {
  it('meminta argumen dan menolak argumen terlalu panjang', async function () {
    const kosong = buatCtxPesan({ text: '/habis' });
    await umum.tanganiPesan(kosong);
    const teksKosong = ambilTeksReply(kosong);
    expect(teksKosong).toContain('Gunakan: /habis &lt;nama menu&gt;');
    expect(teksKosong).toContain('Ketik /habis matcha');

    const kosongAda = buatCtxPesan({ text: '/ada' });
    await umum.tanganiPesan(kosongAda);
    const teksKosongAda = ambilTeksReply(kosongAda);
    expect(teksKosongAda).toContain('Gunakan: /ada &lt;nama menu&gt;');
    expect(teksKosongAda).toContain('Ketik /ada matcha');

    const panjang = buatCtxPesan({ text: '/ada ' + 'a'.repeat(51) });
    await umum.tanganiPesan(panjang);
    const teksPanjang = ambilTeksReply(panjang);
    expect(teksPanjang).toContain('Maksimal 50 karakter');
    expect(teksPanjang).toContain('Ketik /ada matcha');
    expect(menuService.cariNama).not.toHaveBeenCalled();
  });

  it('membalas saat menu tidak ditemukan', async function () {
    const ctx = buatCtxPesan({ text: '/habis tidakada' });
    await umum.tanganiPesan(ctx);
    expect(ambilTeksReply(ctx)).toContain('Menu dengan nama "tidakada" tidak ditemukan.');
    expect(ketersediaan.jumlahKonfirmasi()).toBe(0);
  });

  it('satu hasil menampilkan konfirmasi Ya/Batal dengan status sekarang dan baru', async function () {
    menuService.cariNama.mockResolvedValue([menuContoh({ nama: 'Matcha <Panas> & Manis' })]);
    const ctx = buatCtxPesan({ text: '/habis matcha' });
    await umum.tanganiPesan(ctx);

    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('📝 <b>Konfirmasi perubahan status menu:</b>');
    expect(teks).toContain('Nama: Matcha &lt;Panas&gt; &amp; Manis');
    expect(teks).toContain('Kategori: Non Coffee');
    expect(teks).toContain('Harga: Rp 28.000');
    expect(teks).toContain('Status sekarang: Tersedia');
    expect(teks).toContain('Status baru: Habis');

    const tombol = tombolKonfirmasi(ctx);
    expect(tombol.map(function (item) { return item.text; })).toEqual(['Ya', 'Batal']);
    const token = ambilTokenDariTombol(tombol);
    expect(token).toBeTruthy();
    expect(tombol[1].callback_data).toBe(`konf:${token}:batal`);
    expect(ketersediaan.jumlahKonfirmasi()).toBe(1);
    expect(menuService.setTersedia).not.toHaveBeenCalled();
  });

  it('memberi tahu tanpa perubahan bila status sudah sama', async function () {
    menuService.cariNama.mockResolvedValue([menuContoh({ tersedia: false })]);
    const ctxHabis = buatCtxPesan({ text: '/habis matcha' });
    await umum.tanganiPesan(ctxHabis);
    expect(ambilTeksReply(ctxHabis)).toBe(
      'Menu "Matcha" sudah berstatus Habis. Tidak ada perubahan.'
    );
    expect(ctxHabis.reply.mock.calls[0][0].reply_markup).toBeUndefined();
    expect(ketersediaan.jumlahKonfirmasi()).toBe(0);

    menuService.cariNama.mockResolvedValue([menuContoh({ tersedia: true })]);
    const ctxAda = buatCtxPesan({ text: '/ada matcha' });
    await umum.tanganiPesan(ctxAda);
    expect(ambilTeksReply(ctxAda)).toBe(
      'Menu "Matcha" sudah berstatus Tersedia. Tidak ada perubahan.'
    );
  });

  it('/ada menawarkan perubahan dari Habis ke Tersedia', async function () {
    menuService.cariNama.mockResolvedValue([menuContoh({ tersedia: false })]);
    const ctx = buatCtxPesan({ text: '/ada matcha' });
    await umum.tanganiPesan(ctx);
    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('📝 <b>Konfirmasi perubahan status menu:</b>');
    expect(teks).toContain('Status sekarang: Habis');
    expect(teks).toContain('Status baru: Tersedia');
    expect(ketersediaan.jumlahKonfirmasi()).toBe(1);
  });

  it('beberapa hasil menampilkan tombol pilihan maksimal lima', async function () {
    const hasil = [];
    for (let i = 1; i <= 6; i += 1) {
      hasil.push(menuContoh({ id: i, nama: `Kopi ${i}` }));
    }
    menuService.cariNama.mockResolvedValue(hasil);
    const ctx = buatCtxPesan({ text: '/habis kopi' });
    await umum.tanganiPesan(ctx);

    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('Ditemukan 6 menu untuk "kopi".');
    expect(teks).toContain('Menampilkan 5 pilihan pertama.');
    const parameter = ctx.reply.mock.calls[0][0];
    const tombol = parameter.reply_markup.inline_keyboard;
    expect(tombol).toHaveLength(5);
    expect(tombol[0][0]).toEqual({ text: 'Kopi 1', callback_data: 'pilih:habis:1' });
    expect(tombol[4][0].callback_data).toBe('pilih:habis:5');
    expect(ketersediaan.jumlahKonfirmasi()).toBe(0);
  });
});

describe('callback pilih menu', function () {
  it('admin memilih menu lalu mendapat konfirmasi baru', async function () {
    const menu = menuContoh();
    menuService.ambilBerdasarkanId.mockResolvedValue(menu);
    const ctx = buatCtxCallback({ data: 'pilih:habis:3' });
    await callback.tanganiCallback(ctx);

    expect(menuService.ambilBerdasarkanId).toHaveBeenCalledWith(3);
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({ text: 'Silakan konfirmasi.' });
    expect(ambilTeksReply(ctx)).toContain('Konfirmasi perubahan status menu:');
    expect(ketersediaan.jumlahKonfirmasi()).toBe(1);
    expect(menuService.setTersedia).not.toHaveBeenCalled();
  });

  it('admin memilih menu yang sudah sesuai status mendapat info tanpa perubahan', async function () {
    menuService.ambilBerdasarkanId.mockResolvedValue(menuContoh({ tersedia: false }));
    const ctx = buatCtxCallback({ data: 'pilih:habis:3' });
    await callback.tanganiCallback(ctx);
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({ text: 'Sudah Habis.' });
    expect(ambilTeksReply(ctx)).toContain('sudah berstatus Habis. Tidak ada perubahan.');
    expect(ketersediaan.jumlahKonfirmasi()).toBe(0);
  });

  it('menolak aksi atau id tidak valid dan menu yang hilang', async function () {
    const aksiSalah = buatCtxCallback({ data: 'pilih:hapus:3' });
    await callback.tanganiCallback(aksiSalah);
    expect(aksiSalah.answerCallbackQuery).toHaveBeenCalledWith({ text: 'Pilihan tidak valid.' });

    const idHuruf = buatCtxCallback({ data: 'pilih:habis:abc' });
    await callback.tanganiCallback(idHuruf);
    expect(idHuruf.answerCallbackQuery).toHaveBeenCalledWith({ text: 'Pilihan tidak valid.' });

    const idNol = buatCtxCallback({ data: 'pilih:ada:0' });
    await callback.tanganiCallback(idNol);
    expect(idNol.answerCallbackQuery).toHaveBeenCalledWith({ text: 'Pilihan tidak valid.' });

    menuService.ambilBerdasarkanId.mockResolvedValue(null);
    const hilang = buatCtxCallback({ data: 'pilih:habis:99' });
    await callback.tanganiCallback(hilang);
    expect(hilang.answerCallbackQuery).toHaveBeenCalledWith({ text: 'Menu tidak ditemukan.' });
    expect(menuService.setTersedia).not.toHaveBeenCalled();
  });
});

describe('callback konfirmasi Ya/Batal', function () {
  async function buatKonfirmasi() {
    menuService.cariNama.mockResolvedValue([menuContoh()]);
    const ctxMulai = buatCtxPesan({ text: '/habis matcha' });
    await umum.tanganiPesan(ctxMulai);
    return ambilTokenDariTombol(tombolKonfirmasi(ctxMulai));
  }

  it('Ya memanggil setTersedia dengan sumber Telegram lalu membalas berhasil', async function () {
    const token = await buatKonfirmasi();
    const menu = menuContoh();
    const hasil = menuContoh({ tersedia: false });
    menuService.ambilBerdasarkanId.mockResolvedValue(menu);
    menuService.setTersedia.mockResolvedValue(hasil);

    const ctx = buatCtxCallback({ data: `konf:${token}:ya` });
    await callback.tanganiCallback(ctx);

    expect(menuService.ambilBerdasarkanId).toHaveBeenCalledWith(3);
    expect(menuService.setTersedia).toHaveBeenCalledWith(3, false, { sumber: 'Telegram' });
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({ text: 'Status menu diperbarui.' });
    expect(ambilTeksReply(ctx)).toBe('Menu "Matcha" berhasil ditandai Habis.');
    expect(ketersediaan.jumlahKonfirmasi()).toBe(0);

    // Token sekali pakai: mengulang tombol yang sama dianggap kedaluwarsa
    const ctxUlang = buatCtxCallback({ data: `konf:${token}:ya` });
    await callback.tanganiCallback(ctxUlang);
    expect(ctxUlang.answerCallbackQuery).toHaveBeenCalledWith({
      text: 'Maaf, konfirmasi kedaluwarsa.',
    });
    expect(ambilTeksReply(ctxUlang)).toContain('konfirmasi kedaluwarsa');
    expect(menuService.setTersedia).toHaveBeenCalledTimes(1);
  });

  it('Batal membatalkan tanpa memanggil setTersedia', async function () {
    const token = await buatKonfirmasi();
    const ctx = buatCtxCallback({ data: `konf:${token}:batal` });
    await callback.tanganiCallback(ctx);
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({ text: 'Dibatalkan.' });
    expect(ambilTeksReply(ctx)).toBe('Perubahan dibatalkan.');
    expect(menuService.setTersedia).not.toHaveBeenCalled();
    expect(ketersediaan.jumlahKonfirmasi()).toBe(0);
  });

  it('menolak aksi konfirmasi tidak dikenal', async function () {
    const token = await buatKonfirmasi();
    const ctx = buatCtxCallback({ data: `konf:${token}:hapus` });
    await callback.tanganiCallback(ctx);
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({ text: 'Pilihan tidak valid.' });
    expect(ambilTeksReply(ctx)).toBe('Pilihan tidak valid.');
    expect(menuService.setTersedia).not.toHaveBeenCalled();
  });

  it('memberi tahu bila status sudah berubah saat Ya ditekan', async function () {
    const token = await buatKonfirmasi();
    menuService.ambilBerdasarkanId.mockResolvedValue(menuContoh({ tersedia: false }));
    const ctx = buatCtxCallback({ data: `konf:${token}:ya` });
    await callback.tanganiCallback(ctx);
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({ text: 'Sudah Habis.' });
    expect(ambilTeksReply(ctx)).toContain('sudah berstatus Habis. Tidak ada perubahan.');
    expect(menuService.setTersedia).not.toHaveBeenCalled();
  });

  it('memberi tahu bila menu hilang atau gagal diperbarui saat Ya ditekan', async function () {
    const tokenHilang = await buatKonfirmasi();
    menuService.ambilBerdasarkanId.mockResolvedValue(null);
    const ctxHilang = buatCtxCallback({ data: `konf:${tokenHilang}:ya` });
    await callback.tanganiCallback(ctxHilang);
    expect(ctxHilang.answerCallbackQuery).toHaveBeenCalledWith({ text: 'Menu tidak ditemukan.' });
    expect(menuService.setTersedia).not.toHaveBeenCalled();

    const tokenGagal = await buatKonfirmasi();
    menuService.ambilBerdasarkanId.mockResolvedValue(menuContoh());
    menuService.setTersedia.mockResolvedValue(null);
    const ctxGagal = buatCtxCallback({ data: `konf:${tokenGagal}:ya` });
    await callback.tanganiCallback(ctxGagal);
    expect(ctxGagal.answerCallbackQuery).toHaveBeenCalledWith({ text: 'Menu tidak ditemukan.' });
  });

  it('konfirmasi kedaluwarsa setelah 2 menit dan token tak dikenal dianggap kedaluwarsa', async function () {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const token = await buatKonfirmasi();
    await vi.advanceTimersByTimeAsync(ketersediaan.JEDA_KEDALUWARSA_MS + 1);

    const ctx = buatCtxCallback({ data: `konf:${token}:ya` });
    await callback.tanganiCallback(ctx);
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({
      text: 'Maaf, konfirmasi kedaluwarsa.',
    });
    expect(ambilTeksReply(ctx)).toContain('konfirmasi kedaluwarsa');
    expect(menuService.setTersedia).not.toHaveBeenCalled();

    // Simulasi mulai ulang proses: peta konfirmasi kosong
    ketersediaan.resetKonfirmasi();
    const ctxRestart = buatCtxCallback({ data: 'konf:token-lama:ya' });
    await callback.tanganiCallback(ctxRestart);
    expect(ambilTeksReply(ctxRestart)).toContain('konfirmasi kedaluwarsa');
    expect(menuService.setTersedia).not.toHaveBeenCalled();
  });

  it('konfirmasi yang sudah lewat masa berlaku dibersihkan saat tawaran baru dibuat', async function () {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    await buatKonfirmasi();
    expect(ketersediaan.jumlahKonfirmasi()).toBe(1);
    await vi.advanceTimersByTimeAsync(ketersediaan.JEDA_KEDALUWARSA_MS + 1);
    await buatKonfirmasi();
    expect(ketersediaan.jumlahKonfirmasi()).toBe(1);
  });
});

describe('keamanan callback dan galat', function () {
  it('callback non-admin ditolak tanpa data dan log hanya memuat ID pengirim', async function () {
    const log = vi.spyOn(console, 'log').mockImplementation(function () {});
    const ctx = buatCtxCallback({ chatId: 99999, fromId: 555, data: 'pilih:habis:3' });
    await callback.tanganiCallback(ctx);

    expect(ctx.reply).not.toHaveBeenCalled();
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({
      text: 'Maaf, perintah ini khusus pengelola.',
    });
    expect(menuService.ambilBerdasarkanId).not.toHaveBeenCalled();
    expect(menuService.setTersedia).not.toHaveBeenCalled();
    const teksLog = log.mock.calls.flat().join(' ');
    expect(teksLog).toContain('555');
    expect(teksLog).not.toContain('pilih:habis:3');
    expect(teksLog).not.toContain(TOKEN_PALSU);
  });

  it('callback tanpa chat dianggap bukan admin', async function () {
    const ctx = buatCtxCallback({ data: 'menu:0' });
    delete ctx.callbackQuery.message;
    await callback.tanganiCallback(ctx);
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({
      text: 'Maaf, perintah ini khusus pengelola.',
    });
  });

  it('tombol tidak dikenal dari admin dijawab singkat', async function () {
    const ctx = buatCtxCallback({ data: 'dataasing:1' });
    await callback.tanganiCallback(ctx);
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({ text: 'Tombol tidak dikenali.' });
  });

  it('galat layanan disamarkan tanpa token dan callback tetap dijawab', async function () {
    const error = vi.spyOn(console, 'error').mockImplementation(function () {});
    menuService.ambilBerdasarkanId.mockRejectedValue(
      new Error(`gagal https://api.telegram.org/bot${TOKEN_PALSU}/x`)
    );
    const ctx = buatCtxCallback({ data: 'pilih:habis:3' });
    await callback.tanganiCallback(ctx);

    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({ text: 'Terjadi kesalahan.' });
    const teksLog = error.mock.calls.flat().join(' ');
    expect(teksLog).toContain('[TOKEN]');
    expect(teksLog).not.toContain(TOKEN_PALSU);
  });

  it('ctx tanpa callbackQuery tidak melakukan apa pun', async function () {
    await callback.tanganiCallback({});
  });
});
