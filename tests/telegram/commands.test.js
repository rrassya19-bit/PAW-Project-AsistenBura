// Menguji handler perintah menu bot Telegram tanpa jaringan dan tanpa database.
// Mengapa: format HTML, escape nilai dinamis, batas hasil, tombol kategori,
// dan validasi argumen adalah kontrak perintah admin.
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const telegramConfig = requireCjs('../../config/telegram');
const menuService = requireCjs('../../services/menuService');
const keamanan = requireCjs('../../bot/handlers/keamanan');
const umum = requireCjs('../../bot/handlers/umum');
const perintahMenu = requireCjs('../../bot/handlers/menu');
const daftarPerintah = requireCjs('../../bot/daftarPerintah');
const callback = requireCjs('../../bot/handlers/callback');
const database = requireCjs('../../config/database');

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
    id: 2,
    nama: 'Magic',
    kategori: 'Espresso & Filter Coffee',
    harga: 32000,
    hargaMaks: 37000,
    deskripsi: 'Ristretto & Milk',
    foto: null,
    tersedia: true,
    ...ubah,
  };
}

const KATEGORI_CONTOH = [
  { kategori: 'Kopi & Teh', jumlah: 2, hargaMin: 20000, hargaMaks: 35000 },
  { kategori: 'Non Coffee', jumlah: 1, hargaMin: 28000, hargaMaks: 28000 },
  { kategori: 'Makanan <Panas>', jumlah: 1, hargaMin: 15000, hargaMaks: 15000 },
];

beforeEach(function () {
  keamanan.resetThrottle();
  aturEnv();
  vi.spyOn(menuService, 'ringkasanKategori').mockResolvedValue(KATEGORI_CONTOH);
  vi.spyOn(menuService, 'cariKategori').mockResolvedValue([]);
  vi.spyOn(menuService, 'menuKategoriTepat').mockResolvedValue([]);
  vi.spyOn(menuService, 'cariNama').mockResolvedValue([]);
  vi.spyOn(menuService, 'cariMenu').mockResolvedValue([]);
  vi.spyOn(menuService, 'ringkasanKetersediaan').mockResolvedValue({
    total: 0,
    tersedia: 0,
    habis: 0,
  });
  vi.spyOn(menuService, 'daftarHabis').mockResolvedValue([]);
  vi.spyOn(menuService, 'termurah').mockResolvedValue([]);
  vi.spyOn(menuService, 'termahal').mockResolvedValue([]);
  vi.spyOn(menuService, 'ringkasanMedia').mockResolvedValue({ total: 0, foto: 0, video: 0 });
  vi.spyOn(menuService, 'mediaTerbaru').mockResolvedValue([]);
  vi.spyOn(menuService, 'hitungMenu').mockResolvedValue(4);
  vi.spyOn(database.pool, 'query').mockResolvedValue({ rows: [{ now: new Date() }] });
});

afterEach(function () {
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

describe('/menu', function () {
  it('menampilkan ringkasan kategori dengan tombol berbasis indeks', async function () {
    const ctx = buatCtxPesan({ text: '/menu' });
    await umum.tanganiPesan(ctx);

    expect(ctx.reply).toHaveBeenCalledTimes(1);
    const parameter = ctx.reply.mock.calls[0][0];
    expect(parameter.parse_mode).toBe('HTML');
    expect(parameter.disable_web_page_preview).toBe(true);
    expect(parameter.link_preview_options).toEqual({ is_disabled: true });
    expect(parameter.text).toContain('☕ <b>Menu Bura Bura Coffee</b>');
    expect(parameter.text).toContain('4 menu · 3 kategori');
    expect(parameter.text).toContain('☕ <b>Kopi &amp; Teh</b> · 2 menu');
    expect(parameter.text).toContain('Rp 20.000 – Rp 35.000');
    expect(parameter.text).toContain('☕ <b>Makanan &lt;Panas&gt;</b> · 1 menu');
    expect(parameter.text).toContain(
      '<i>Ketuk kategori di bawah untuk melihat isinya.</i>'
    );
    expect(parameter.reply_markup).toEqual({
      inline_keyboard: [
        [
          { text: 'Kopi & Teh (2)', callback_data: 'menu:0' },
          { text: 'Non Coffee (1)', callback_data: 'menu:1' },
        ],
        [{ text: 'Makanan <Panas> (1)', callback_data: 'menu:2' }],
        [
          { text: 'Stok', callback_data: 'menu:stok' },
          { text: 'Status', callback_data: 'menu:status' },
          { text: 'Kembali', callback_data: 'menu:kembali' },
        ],
      ],
    });
  });

  it('membalas pesan kosong saat belum ada kategori', async function () {
    menuService.ringkasanKategori.mockResolvedValue([]);
    const ctx = buatCtxPesan({ text: '/menu' });
    await umum.tanganiPesan(ctx);
    expect(ambilTeksReply(ctx)).toBe('Belum ada data menu.');
    expect(ctx.reply.mock.calls[0][0].reply_markup).toBeUndefined();
  });

  it('/menu <kategori> mencari sebagian tanpa membedakan huruf besar kecil', async function () {
    menuService.cariKategori.mockResolvedValue([menuContoh({ nama: 'Kopi <Spesial> & Manis' })]);
    const ctx = buatCtxPesan({ text: '/menu kopi' });
    await umum.tanganiPesan(ctx);

    expect(menuService.cariKategori).toHaveBeenCalledWith('kopi');
    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('Menu kategori "kopi"');
    expect(teks).toContain('Kopi &lt;Spesial&gt; &amp; Manis');
    expect(teks).toContain('Rp 32.000 – Rp 37.000');
    expect(teks).toContain('Tersedia');
  });

  it('meng-escape kategori yang tidak ditemukan', async function () {
    const ctx = buatCtxPesan({ text: '/menu <tidakada>' });
    await umum.tanganiPesan(ctx);
    expect(ambilTeksReply(ctx)).toContain('Menu untuk kategori "&lt;tidakada&gt;" tidak ditemukan.');
  });

  it('menolak argumen lebih dari 50 karakter dengan pesan penggunaan dan contoh', async function () {
    const ctx = buatCtxPesan({ text: '/menu ' + 'a'.repeat(51) });
    await umum.tanganiPesan(ctx);
    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('Maksimal 50 karakter');
    expect(teks).toContain('Gunakan: /menu');
    expect(teks).toContain('Ketik /menu kopi');
    expect(menuService.cariKategori).not.toHaveBeenCalled();
  });

  it('callback admin menampilkan menu kategori berdasarkan indeks', async function () {
    menuService.menuKategoriTepat.mockResolvedValue([
      menuContoh({ nama: 'Matcha', kategori: 'Non Coffee' }),
    ]);
    const ctx = buatCtxCallback({ data: 'menu:1' });
    await perintahMenu.tanganiCallbackMenu(ctx, '1');

    expect(menuService.menuKategoriTepat).toHaveBeenCalledWith('Non Coffee');
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({
      text: 'Menampilkan kategori Non Coffee.',
    });
    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('Menu kategori Non Coffee');
    expect(teks).toContain('Matcha');
  });

  it('callback dengan indeks tidak tersedia dijawab aman tanpa data', async function () {
    const ctx = buatCtxCallback({ data: 'menu:9' });
    await perintahMenu.tanganiCallbackMenu(ctx, '9');
    expect(menuService.menuKategoriTepat).not.toHaveBeenCalled();
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({ text: 'Kategori tidak tersedia.' });
    expect(ambilTeksReply(ctx)).toContain('Kategori tidak tersedia. Silakan buka /menu lagi.');

    const ctxHuruf = buatCtxCallback({ data: 'menu:abc' });
    await perintahMenu.tanganiCallbackMenu(ctxHuruf, 'abc');
    expect(ctxHuruf.answerCallbackQuery).toHaveBeenCalledWith({ text: 'Kategori tidak tersedia.' });
  });

  it('callback kategori kosong memberi tahu belum ada menu', async function () {
    menuService.menuKategoriTepat.mockResolvedValue([]);
    const ctx = buatCtxCallback({ data: 'menu:0' });
    await perintahMenu.tanganiCallbackMenu(ctx, '0');
    expect(ambilTeksReply(ctx)).toContain('belum memiliki menu');
  });

  it('tombol aksi menu menjawab callback lalu menampilkan stok, status, atau ringkasan', async function () {
    menuService.ringkasanKetersediaan.mockResolvedValue({ total: 4, tersedia: 4, habis: 0 });

    const ctxStok = buatCtxCallback({ data: 'menu:stok' });
    await callback.tanganiCallback(ctxStok);
    expect(ctxStok.answerCallbackQuery).toHaveBeenCalledWith({
      text: 'Menampilkan ringkasan stok.',
    });
    const teksStok = ambilTeksReply(ctxStok);
    expect(teksStok).toContain('📦 <b>Ringkasan stok menu</b>');
    expect(teksStok).toContain('Semua menu tersedia.');

    const ctxStatus = buatCtxCallback({ data: 'menu:status' });
    await callback.tanganiCallback(ctxStatus);
    expect(ctxStatus.answerCallbackQuery).toHaveBeenCalledWith({
      text: 'Menampilkan status bot.',
    });
    expect(ambilTeksReply(ctxStatus)).toContain('📊 <b>Status Asisten Bura</b>');

    const ctxKembali = buatCtxCallback({ data: 'menu:kembali' });
    await callback.tanganiCallback(ctxKembali);
    expect(ctxKembali.answerCallbackQuery).toHaveBeenCalledWith({
      text: 'Kembali ke ringkasan menu.',
    });
    expect(ambilTeksReply(ctxKembali)).toContain('☕ <b>Menu Bura Bura Coffee</b>');
    const parameter = ctxKembali.reply.mock.calls[0][0];
    expect(parameter.reply_markup.inline_keyboard.at(-1)).toEqual([
      { text: 'Stok', callback_data: 'menu:stok' },
      { text: 'Status', callback_data: 'menu:status' },
      { text: 'Kembali', callback_data: 'menu:kembali' },
    ]);
  });

  it('callback menu dari bukan admin ditolak tanpa menampilkan data', async function () {
    const ctx = buatCtxCallback({ chatId: 99999, fromId: 555, data: 'menu:kembali' });
    await perintahMenu.tanganiCallbackMenu(ctx, 'kembali');
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({
      text: 'Maaf, perintah ini khusus pengelola.',
    });
    expect(ctx.reply).not.toHaveBeenCalled();
    expect(menuService.ringkasanKategori).not.toHaveBeenCalled();
    expect(menuService.ringkasanKetersediaan).not.toHaveBeenCalled();
  });

  it('menerima /menu dengan sebutan bot sendiri dan mengabaikan sebutan bot lain', async function () {
    const ctxSendiri = buatCtxPesan({ text: '/menu@bura_bot' });
    ctxSendiri.me = { username: 'bura_bot' };
    await umum.tanganiPesan(ctxSendiri);
    expect(ctxSendiri.reply).toHaveBeenCalledTimes(1);
    expect(ambilTeksReply(ctxSendiri)).toContain('☕ <b>Menu Bura Bura Coffee</b>');

    const ctxLain = buatCtxPesan({ text: '/menu@bot_lain' });
    ctxLain.me = { username: 'bura_bot' };
    await umum.tanganiPesan(ctxLain);
    expect(ctxLain.reply).not.toHaveBeenCalled();
  });
});

describe('/harga', function () {
  it('memberi pesan penggunaan dan contoh saat argumen kosong', async function () {
    const ctx = buatCtxPesan({ text: '/harga   ' });
    await umum.tanganiPesan(ctx);
    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('Argumen wajib diisi.');
    expect(teks).toContain('Gunakan: /harga &lt;nama menu&gt;');
    expect(teks).toContain('Ketik /harga dirty latte');
    expect(menuService.cariNama).not.toHaveBeenCalled();
  });

  it('membersihkan karakter kontrol dan spasi ganda sebelum mencari', async function () {
    const ctx = buatCtxPesan({ text: '/harga  kopi\u0007   susu  ' });
    await umum.tanganiPesan(ctx);
    expect(menuService.cariNama).toHaveBeenCalledWith('kopi susu');
  });

  it('menampilkan detail satu menu dengan HTML aman', async function () {
    const deskripsiPanjang = 'x'.repeat(350);
    menuService.cariNama.mockResolvedValue([
      menuContoh({
        nama: 'Kopi <Panas> & Manis',
        kategori: 'Teh & Kopi',
        deskripsi: deskripsiPanjang,
      }),
    ]);
    const ctx = buatCtxPesan({ text: '/harga magic' });
    await umum.tanganiPesan(ctx);

    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('<b>Kopi &lt;Panas&gt; &amp; Manis</b>');
    expect(teks).toContain('Kategori: Teh &amp; Kopi');
    expect(teks).toContain('Harga: Rp 32.000 – Rp 37.000');
    expect(teks).toContain('Status: Tersedia');
    expect(teks).toContain('Deskripsi: ' + 'x'.repeat(297) + '...');
  });

  it('menampilkan daftar ringkas untuk dua sampai lima hasil', async function () {
    menuService.cariNama.mockResolvedValue([
      menuContoh({ id: 1, nama: 'Kopi Satu', harga: 20000, hargaMaks: null }),
      menuContoh({ id: 2, nama: 'Kopi Dua', tersedia: false }),
    ]);
    const ctx = buatCtxPesan({ text: '/harga kopi' });
    await umum.tanganiPesan(ctx);

    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('Ditemukan 2 menu untuk "kopi"');
    expect(teks).toContain('Kopi Satu: Rp 20.000 (Tersedia)');
    expect(teks).toContain('Kopi Dua: Rp 32.000 – Rp 37.000 (Habis)');
  });

  it('meminta nama lebih spesifik saat hasil lebih dari lima', async function () {
    const banyak = [];
    for (let i = 1; i <= 6; i += 1) {
      banyak.push(menuContoh({ id: i, nama: `Kopi ${i}` }));
    }
    menuService.cariNama.mockResolvedValue(banyak);
    const ctx = buatCtxPesan({ text: '/harga kopi' });
    await umum.tanganiPesan(ctx);
    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('Ditemukan 6 menu untuk "kopi"');
    expect(teks).toContain('Silakan gunakan nama yang lebih spesifik.');
    expect(teks).not.toContain('Kopi 6');
  });

  it('memperlakukan payload injeksi sebagai teks pencarian biasa', async function () {
    const ctx = buatCtxPesan({ text: "/harga ' OR '1'='1" });
    await umum.tanganiPesan(ctx);
    expect(menuService.cariNama).toHaveBeenCalledWith("' OR '1'='1");
    expect(ambilTeksReply(ctx)).toContain('tidak ditemukan');
  });

  it('membalas argumen terlalu panjang', async function () {
    const ctx = buatCtxPesan({ text: '/harga ' + 'x'.repeat(51) });
    await umum.tanganiPesan(ctx);
    expect(ambilTeksReply(ctx)).toContain('Argumen terlalu panjang. Maksimal 50 karakter.');
    expect(menuService.cariNama).not.toHaveBeenCalled();
  });
});

describe('/cari', function () {
  it('membatasi hasil menjadi 10 dan menjelaskan sisanya', async function () {
    const banyak = [];
    for (let i = 1; i <= 12; i += 1) {
      banyak.push(
        menuContoh({
          id: i,
          nama: `Menu ${i}`,
          deskripsi: `Deskripsi <${i}> & enak`,
          hargaMaks: null,
        })
      );
    }
    menuService.cariMenu.mockResolvedValue(banyak);
    const ctx = buatCtxPesan({ text: '/cari menu' });
    await umum.tanganiPesan(ctx);

    expect(menuService.cariMenu).toHaveBeenCalledWith('menu');
    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('Hasil pencarian "menu"');
    expect(teks).toContain('Menampilkan 10 dari 12 hasil.');
    expect(teks).toContain('1. <b>Menu 1</b>');
    expect(teks).toContain('10. <b>Menu 10</b>');
    expect(teks).toContain('Deskripsi &lt;1&gt; &amp; enak');
    expect(teks).not.toContain('Menu 11');
  });

  it('memotong deskripsi hasil menjadi 200 karakter dan meng-escape', async function () {
    menuService.cariMenu.mockResolvedValue([
      menuContoh({ nama: 'A & B', deskripsi: 'd'.repeat(220) }),
    ]);
    const ctx = buatCtxPesan({ text: '/cari a' });
    await umum.tanganiPesan(ctx);
    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('A &amp; B');
    expect(teks).toContain('Deskripsi: ' + 'd'.repeat(197) + '...');
  });

  it('menolak argumen kosong dan membalas hasil kosong', async function () {
    const ctxKosong = buatCtxPesan({ text: '/cari' });
    await umum.tanganiPesan(ctxKosong);
    expect(ambilTeksReply(ctxKosong)).toContain('Gunakan: /cari &lt;kata kunci&gt;');
    expect(ambilTeksReply(ctxKosong)).toContain('Ketik /cari latte');

    const ctxKosong2 = buatCtxPesan({ text: '/cari tidakada' });
    await umum.tanganiPesan(ctxKosong2);
    expect(ambilTeksReply(ctxKosong2)).toContain(
      'Menu dengan kata kunci "tidakada" tidak ditemukan.'
    );
  });
});

describe('/kategori', function () {
  it('menampilkan kategori dan jumlah menu dengan escape', async function () {
    const ctx = buatCtxPesan({ text: '/kategori' });
    await umum.tanganiPesan(ctx);
    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('Daftar kategori menu');
    expect(teks).toContain('Kopi &amp; Teh: 2 menu');
    expect(teks).toContain('Makanan &lt;Panas&gt;: 1 menu');
  });

  it('membalas saat belum ada kategori', async function () {
    menuService.ringkasanKategori.mockResolvedValue([]);
    const ctx = buatCtxPesan({ text: '/kategori' });
    await umum.tanganiPesan(ctx);
    expect(ambilTeksReply(ctx)).toBe('Belum ada kategori menu.');
  });
});

describe('/termurah dan /termahal', function () {
  it('memakai bawaan 5 dan batas n yang valid', async function () {
    await umum.tanganiPesan(buatCtxPesan({ text: '/termurah' }));
    expect(menuService.termurah).toHaveBeenCalledWith(5);

    await umum.tanganiPesan(buatCtxPesan({ text: '/termahal 15' }));
    expect(menuService.termahal).toHaveBeenCalledWith(15);

    await umum.tanganiPesan(buatCtxPesan({ text: '/termurah 1' }));
    expect(menuService.termurah).toHaveBeenLastCalledWith(1);
  });

  it('menolak n di luar 1-15 atau bukan angka bulat', async function () {
    for (const teks of ['/termurah 0', '/termurah 16', '/termahal abc', '/termurah 2.5', '/termahal -1']) {
      const ctx = buatCtxPesan({ text: teks });
      await umum.tanganiPesan(ctx);
      expect(ambilTeksReply(ctx)).toContain('Jumlah harus bilangan bulat 1 sampai 15.');
    }
    expect(menuService.termurah).not.toHaveBeenCalled();
    expect(menuService.termahal).not.toHaveBeenCalled();
  });

  it('menampilkan daftar harga dengan nama ter-escape', async function () {
    menuService.termurah.mockResolvedValue([
      menuContoh({ nama: 'Extra <Shot> & Manis', harga: 5000, hargaMaks: 6000, kategori: 'Additional' }),
    ]);
    menuService.termahal.mockResolvedValue([
      menuContoh({ nama: 'Boring Dirty', harga: 45000, hargaMaks: null }),
    ]);

    const ctxMurah = buatCtxPesan({ text: '/termurah 1' });
    await umum.tanganiPesan(ctxMurah);
    const teksMurah = ambilTeksReply(ctxMurah);
    expect(teksMurah).toContain('1 menu termurah');
    expect(teksMurah).toContain('Extra &lt;Shot&gt; &amp; Manis');
    expect(teksMurah).toContain('Rp 5.000 – Rp 6.000');

    const ctxMahal = buatCtxPesan({ text: '/termahal 1' });
    await umum.tanganiPesan(ctxMahal);
    expect(ambilTeksReply(ctxMahal)).toContain('Boring Dirty');
    expect(ambilTeksReply(ctxMahal)).toContain('Rp 45.000');
  });

  it('membalas saat data menu kosong', async function () {
    const ctx = buatCtxPesan({ text: '/termurah 3' });
    await umum.tanganiPesan(ctx);
    expect(ambilTeksReply(ctx)).toBe('Belum ada data menu.');
  });
});

describe('/stok', function () {
  it('membalas saat belum ada menu', async function () {
    const ctx = buatCtxPesan({ text: '/stok' });
    await umum.tanganiPesan(ctx);
    expect(ambilTeksReply(ctx)).toBe('Belum ada data menu.');
    expect(menuService.daftarHabis).not.toHaveBeenCalled();
  });

  it('menyatakan semua tersedia tanpa mengambil daftar habis', async function () {
    menuService.ringkasanKetersediaan.mockResolvedValue({ total: 5, tersedia: 5, habis: 0 });
    const ctx = buatCtxPesan({ text: '/stok' });
    await umum.tanganiPesan(ctx);
    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('Total: 5');
    expect(teks).toContain('Tersedia: 5');
    expect(teks).toContain('Habis: 0');
    expect(teks).toContain('Semua menu tersedia.');
    expect(menuService.daftarHabis).not.toHaveBeenCalled();
  });

  it('menampilkan daftar habis maksimal 30 dan sisa item', async function () {
    menuService.ringkasanKetersediaan.mockResolvedValue({ total: 35, tersedia: 3, habis: 32 });
    const daftar = [];
    for (let i = 1; i <= 30; i += 1) {
      daftar.push(
        menuContoh({
          id: i,
          nama: `Habis <${i}>`,
          kategori: 'Non & Coffee',
          hargaMaks: null,
          tersedia: false,
        })
      );
    }
    menuService.daftarHabis.mockResolvedValue(daftar);
    const ctx = buatCtxPesan({ text: '/stok' });
    await umum.tanganiPesan(ctx);

    expect(menuService.daftarHabis).toHaveBeenCalledWith(30);
    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('Menu habis</b> (32)');
    expect(teks).toContain('Habis &lt;1&gt; (Non &amp; Coffee)');
    expect(teks).toContain('Habis &lt;30&gt;');
    expect(teks).toContain('... dan 2 menu lainnya.');
  });
});

describe('/media', function () {
  it('menampilkan ringkasan dan tiga media terbaru dengan nama berkas aman', async function () {
    menuService.ringkasanMedia.mockResolvedValue({ total: 5, foto: 4, video: 1 });
    menuService.mediaTerbaru.mockResolvedValue([
      {
        jenis: 'foto',
        judul: 'Foto <Satu> & Dua',
        berkas: '/var/www/rahasia/galeri/foto%20satu.png?token=abc',
      },
      { jenis: 'video', judul: 'Video Dua', berkas: 'C:\\server\\rahasia\\video.mp4' },
      { jenis: 'foto', judul: 'Foto Tiga', berkas: '/media/galeri/../../etc/passwd#bagian' },
      { jenis: 'foto', judul: 'Foto Empat', berkas: '/media/galeri/tidak-tampil.png' },
    ]);

    const ctx = buatCtxPesan({ text: '/media' });
    await umum.tanganiPesan(ctx);

    expect(menuService.mediaTerbaru).toHaveBeenCalledWith(3);
    const teks = ambilTeksReply(ctx);
    expect(teks).toContain('Ringkasan media');
    expect(teks).toContain('Foto: 4');
    expect(teks).toContain('Video: 1');
    expect(teks).toContain('Total: 5');
    expect(teks).toContain('3 media terbaru');
    expect(teks).toContain('Foto &lt;Satu&gt; &amp; Dua');
    expect(teks).toContain('foto satu.png');
    expect(teks).toContain('video.mp4');
    expect(teks).toContain('passwd');
    expect(teks).not.toContain('tidak-tampil');
    for (const rahasia of ['rahasia', '/var', 'www', 'C:\\', 'server', '/media/', 'token=abc', '#bagian']) {
      expect(teks).not.toContain(rahasia);
    }
  });

  it('membalas saat belum ada media', async function () {
    const ctx = buatCtxPesan({ text: '/media' });
    await umum.tanganiPesan(ctx);
    expect(ambilTeksReply(ctx)).toContain('Belum ada media.');
  });

  it('namaBerkasTampil menangani path, query, persen tidak valid, dan nilai kosong', function () {
    expect(perintahMenu.namaBerkasTampil('/media/galeri/foto.png?x=1#y')).toBe('foto.png');
    expect(perintahMenu.namaBerkasTampil('%2Fetc%2Fpasswd')).toBe('passwd');
    expect(perintahMenu.namaBerkasTampil('/media/%ZZ.png')).toBe('%ZZ.png');
    expect(perintahMenu.namaBerkasTampil(null)).toBe('-');
    expect(perintahMenu.namaBerkasTampil(undefined)).toBe('-');
  });
});

describe('bacaJumlahOpsional', function () {
  it('membaca angka valid dan menolak nilai lain', function () {
    expect(perintahMenu.bacaJumlahOpsional('')).toEqual({ ok: true, nilai: 5 });
    expect(perintahMenu.bacaJumlahOpsional('3')).toEqual({ ok: true, nilai: 3 });
    expect(perintahMenu.bacaJumlahOpsional('\u0007 4 ')).toEqual({ ok: true, nilai: 4 });
    expect(perintahMenu.bacaJumlahOpsional('0').ok).toBe(false);
    expect(perintahMenu.bacaJumlahOpsional('16').ok).toBe(false);
    expect(perintahMenu.bacaJumlahOpsional('abc').ok).toBe(false);
    expect(perintahMenu.bacaJumlahOpsional('2.5').ok).toBe(false);
  });
});

describe('cakupan seluruh perintah di panel bantuan', function () {
  it('setiap nama di daftarPerintah memiliki handler dan tidak dianggap perintah tidak dikenal', async function () {
    const permintaan = {
      menu: '/menu',
      kategori: '/kategori',
      cari: '/cari matcha',
      harga: '/harga matcha',
      termurah: '/termurah',
      termahal: '/termahal',
      stok: '/stok',
      habis: '/habis matcha',
      ada: '/ada matcha',
      status: '/status',
      media: '/media',
      id: '/id',
      start: '/start',
      help: '/help',
    };
    const daftarNama = Array.from(daftarPerintah.namaSemua);
    expect(daftarNama.length).toBe(14);

    for (const nama of daftarNama) {
      const teks = permintaan[nama];
      expect(teks).toBeTruthy();
      const ctx = buatCtxPesan({ chatId: 12345, text: teks });
      await umum.tanganiPesan(ctx);
      expect(ctx.reply).toHaveBeenCalledTimes(1);
      const balasan = ambilTeksReply(ctx);
      expect(balasan).not.toContain('Perintah tidak dikenal');
      expect(balasan.length).toBeGreaterThan(0);
      expect(balasan).not.toContain(TOKEN_PALSU);
    }
  });

  it('nama properti bawaan objek seperti /constructor dan /toString ditolak dengan arahan /help', async function () {
    for (const teks of ['/constructor', '/toString', '/hasOwnProperty']) {
      const ctx = buatCtxPesan({ chatId: 12345, text: teks });
      await umum.tanganiPesan(ctx);
      expect(ctx.reply).toHaveBeenCalledTimes(1);
      const balasan = ambilTeksReply(ctx);
      expect(balasan).toContain('Perintah tidak dikenal');
      expect(balasan).toContain('/help');
    }
  });
});

describe('pembatasan non-admin untuk perintah baru', function () {
  it('tidak memanggil layanan menu dan hanya membalas kalimat penolakan', async function () {
    vi.spyOn(console, 'log').mockImplementation(function () {});
    for (const teks of ['/stok', '/media', '/kategori', '/termurah', '/habis matcha']) {
      keamanan.resetThrottle();
      const ctx = buatCtxPesan({ chatId: 99999, fromId: 555, text: teks });
      await umum.tanganiPesan(ctx);
      expect(ctx.reply).toHaveBeenCalledTimes(1);
      expect(ambilTeksReply(ctx)).toBe('Maaf, perintah ini khusus pengelola.');
    }
    expect(menuService.ringkasanKetersediaan).not.toHaveBeenCalled();
    expect(menuService.ringkasanMedia).not.toHaveBeenCalled();
    expect(menuService.ringkasanKategori).not.toHaveBeenCalled();
    expect(menuService.termurah).not.toHaveBeenCalled();
    expect(menuService.cariNama).not.toHaveBeenCalled();
  });
});
