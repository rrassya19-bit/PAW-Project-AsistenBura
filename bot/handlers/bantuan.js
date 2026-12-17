// Pembantu bersama handler bot: parsing perintah, pembersihan argumen, dan
// pengiriman balasan HTML tanpa pratinjau tautan.
const { escapeHtml, pecahPesan } = require('../../utils/telegramFormat');

// Mengurai teks pesan menjadi nama perintah dan argumen mentah
function parsePerintah(teks) {
  if (typeof teks !== 'string') {
    return null;
  }
  const dirapikan = teks.trim();
  if (!dirapikan.startsWith('/')) {
    return null;
  }
  const cocok = dirapikan.match(/^\/([A-Za-z0-9_]+)(?:@([A-Za-z0-9_]+))?(?:\s+([\s\S]*))?$/);
  if (!cocok) {
    return null;
  }
  return {
    nama: cocok[1].toLowerCase(),
    sebutanBot: cocok[2] || '',
    argumenMentah: (cocok[3] || '').trim(),
  };
}

// Membersihkan argumen perintah: buang karakter kontrol, rapikan spasi, batas 50 karakter
function bersihkanArgumen(argumenMentah) {
  if (typeof argumenMentah !== 'string') {
    return { ok: false, nilai: '', alasan: 'kosong' };
  }
  // Karakter kontrol non-spasi dibuang, spasi beruntun dirapikan menjadi satu
  const bersih = argumenMentah
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!bersih) {
    return { ok: false, nilai: '', alasan: 'kosong' };
  }
  if (bersih.length > 50) {
    return { ok: false, nilai: '', alasan: 'terlalu_panjang' };
  }
  return { ok: true, nilai: bersih, alasan: null };
}

// Mengirim balasan HTML; pesan panjang dipecah agar tidak melewati batas Telegram
async function balasPesan(ctx, teks, opsi) {
  const bagian = pecahPesan(teks);
  const tambahan = opsi && typeof opsi === 'object' ? opsi : {};
  for (let i = 0; i < bagian.length; i += 1) {
    const parameter = {
      text: bagian[i],
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      link_preview_options: { is_disabled: true },
    };
    // Tombol hanya dipasang pada potongan terakhir agar tidak terduplikasi
    if (tambahan.reply_markup && i === bagian.length - 1) {
      parameter.reply_markup = tambahan.reply_markup;
    }
    await ctx.reply(parameter);
  }
}

// Menjawab callback query dengan aman tanpa melempar bila jaringan gagal
async function jawabCallback(ctx, teks) {
  try {
    if (typeof ctx.answerCallbackQuery === 'function') {
      await ctx.answerCallbackQuery({ text: teks });
    }
  } catch (galat) {
    // Galat jaringan callback diabaikan; objek galat mentah tidak dicetak
  }
}

// Meminta argumen wajib; mengembalikan null bila tidak valid setelah membalas
async function bacaArgumenWajib(ctx, argumenMentah, penggunaan, contoh) {
  const bersih = bersihkanArgumen(argumenMentah);
  if (bersih.ok) {
    return bersih.nilai;
  }
  // Baris penggunaan lama dipertahankan; contoh konkret ditambahkan bila tersedia
  const baris = [];
  if (bersih.alasan === 'terlalu_panjang') {
    baris.push('Argumen terlalu panjang. Maksimal 50 karakter.');
  } else {
    baris.push('Argumen wajib diisi.');
  }
  if (penggunaan) {
    baris.push(String(penggunaan));
  }
  if (typeof contoh === 'string' && contoh.trim()) {
    baris.push(`Ketik ${escapeHtml(contoh.trim())}`);
  }
  await balasPesan(ctx, baris.join('\n'));
  return null;
}

module.exports = {
  parsePerintah,
  bersihkanArgumen,
  balasPesan,
  jawabCallback,
  bacaArgumenWajib,
};
