// Utilitas sanitasi teks masukan pengguna.
// Tujuan: membuang karakter kontrol dan tag HTML tanpa meng-escape isi.
// Escaping tetap dilakukan di lapisan output (EJS <%= %> / textContent).

// Karakter kontrol C0 dan C1 dibuang, tetapi tab, newline, dan carriage return
// dipertahankan karena masih berguna pada deskripsi multi-baris.
const POLA_KONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

// Membuang karakter kontrol dari sebuah teks
function buangKontrol(teks) {
  return String(teks).replace(POLA_KONTROL, '');
}

// Membuang tag HTML berbasis pola <...> sambil mempertahankan teks di antaranya.
// Pola ini tidak memahami HTML secara penuh; lihat keterbatasan di dokumen tugas.
function buangTagHtml(teks) {
  let hasil = teks;
  let sebelumnya = '';
  let putaran = 0;

  // Pengulangan terbatas membantu tag bersarang sederhana, tanpa loop tak berujung.
  while (hasil !== sebelumnya && putaran < 5) {
    sebelumnya = hasil;
    hasil = hasil.replace(/<[^>]*>/g, '');
    putaran += 1;
  }

  return hasil;
}

// Membersihkan teks: buang kontrol, trim, buang tag, lalu rapikan spasi.
// Opsi satuBaris dipakai untuk nama dan kategori agar tidak mengandung newline.
function bersihkanTeks(nilai, opsi) {
  if (typeof nilai !== 'string') {
    return '';
  }

  const satuBaris = Boolean(opsi && opsi.satuBaris);
  let teks = buangKontrol(nilai).trim();
  teks = buangTagHtml(teks).trim();

  if (satuBaris) {
    teks = teks.replace(/\s+/g, ' ').trim();
  } else {
    teks = teks.replace(/[ \t]+/g, ' ').trim();
  }

  return teks;
}

module.exports = { bersihkanTeks, buangKontrol, buangTagHtml };
