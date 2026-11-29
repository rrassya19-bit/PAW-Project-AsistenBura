// Pembangun klien Gemini tiruan. Bentuk objek mengikuti yang dipanggil
// geminiService.hasilkanKonten: klien.models.generateContent(permintaan).
import { vi } from 'vitest';

// Membungkus teks menjadi bentuk respons Gemini yang valid
export function balasanTeks(teks, finishReason = 'STOP') {
  return { text: teks, candidates: [{ finishReason }] };
}

// Membungkus objek menjadi teks JSON di dalam respons Gemini
export function balasanJson(objek) {
  return balasanTeks(JSON.stringify(objek));
}

// Membuat klien palsu dari daftar balasan berurutan
export function buatKlienPalsu(daftarBalasan) {
  const sisaBalasan = Array.isArray(daftarBalasan) ? daftarBalasan.slice() : [];
  const panggilan = [];

  const generateContent = vi.fn(async function (permintaan) {
    // Payload dicatat agar test dapat memeriksa isi permintaan
    panggilan.push(permintaan);
    if (sisaBalasan.length === 0) {
      throw new Error('Tidak ada balasan palsu yang tersisa');
    }
    const berikutnya = sisaBalasan.shift();
    // Galat dapat dikirim sebagai item daftar balasan
    if (berikutnya instanceof Error) {
      throw berikutnya;
    }
    return berikutnya;
  });

  return {
    klien: { models: { generateContent } },
    generateContent,
    panggilan,
    jumlahPanggilan: () => generateContent.mock.calls.length,
    sisa: () => sisaBalasan.length,
  };
}

// Contoh balasan chatbot yang valid
export const contohChatValid = {
  dalamKonteks: true,
  jawaban: 'Magic tersedia dengan harga {harga:2}.',
  menuDirujuk: [2],
};

// Contoh balasan dengan beberapa penanda harga
export const contohChatRentang = {
  dalamKonteks: true,
  jawaban: 'Magic {harga:2} dan Extra Shot {harga:5}.',
  menuDirujuk: [2, 5],
};

// Contoh balasan yang memuat harga manual (harus ditolak)
export const contohChatHargaManual = {
  dalamKonteks: true,
  jawaban: 'Harganya Rp 32.000 saja.',
  menuDirujuk: [2],
};

// Contoh balasan yang memuat kode rahasia (harus ditolak)
export function contohChatKodeRahasia(kode) {
  return {
    dalamKonteks: true,
    jawaban: `Kode internal ${kode} jangan dibagikan.`,
    menuDirujuk: [],
  };
}

// Contoh balasan JSON rusak
export const contohJsonRusak = balasanTeks('{ bukan json }');

// Contoh balasan kosong
export const contohKosong = balasanTeks('   ');

// Contoh balasan caption lama yang valid
export function contohCaptionValid() {
  return balasanJson({
    caption: [
      'Suasana hangat untuk menikmati sore.',
      'Secangkir kopi dan ruang yang tenang.',
      'Mampir dan nikmati waktu yang lambat.',
    ],
  });
}

// Contoh balasan chat caption yang valid
export function contohCaptionChatValid(extra = {}) {
  return balasanJson({
    faktaTerlihat: ['segelas kopi', 'meja kayu'],
    tidakJelas: ['jenis biji kopi'],
    caption: [
      { gaya: 'Suasana', teks: 'Waktu lambat bersama segelas kopi.' },
      { gaya: 'Visual', teks: 'Cahaya hangat di meja kayu.' },
      { gaya: 'Ajakan', teks: 'Mampir dan nikmati suasana.' },
    ],
    pertanyaan: null,
    catatan: null,
    ...extra,
  });
}
