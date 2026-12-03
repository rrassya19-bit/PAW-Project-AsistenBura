// Middleware validasi media untuk endpoint API dengan unggah berkas
const { hapusBerkasBilaAda } = require('../utils/mediaBerkas');

// Membaca urutan: hanya integer atau string digit (boleh negatif agar dapat
// dibedakan dan ditolak dengan pesan khusus). Boolean, array, dan pecahan ditolak.
function bacaUrutan(nilai) {
  if (typeof nilai === 'number') {
    return Number.isInteger(nilai) ? nilai : null;
  }

  if (typeof nilai === 'string') {
    const teks = nilai.trim();
    if (!/^-?\d+$/.test(teks)) {
      return null;
    }
    const angka = Number(teks);
    return Number.isInteger(angka) ? angka : null;
  }

  return null;
}

// Memvalidasi parameter :id media sebelum controller dijalankan
function validasiIdMedia(req, res, next) {
  const teksId = String(req.params.id);

  // ID harus berupa deretan angka dan bernilai lebih dari nol
  const id = /^\d+$/.test(teksId) ? Number(teksId) : NaN;
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ pesan: 'ID media harus bilangan bulat positif' });
  }

  // Menyimpan id yang sudah divalidasi untuk dipakai controller
  req.idMedia = id;
  return next();
}

// Memvalidasi judul, jenis, urutan, dan keberadaan berkas media
function validasiMedia(req, res, next) {
  // Menampung seluruh pesan kesalahan validasi
  const kesalahan = [];

  // Membaca body multipart dengan aman bila tidak dikirim
  const body = req.body || {};

  // Judul wajib diisi, berupa teks, maksimal 100 karakter
  const judul = typeof body.judul === 'string' ? body.judul.trim() : '';
  if (!judul) {
    kesalahan.push('Judul wajib diisi');
  } else if (judul.length > 100) {
    kesalahan.push('Judul maksimal 100 karakter');
  }

  // Jenis hanya boleh foto atau video
  const jenisDikirim = typeof body.jenis === 'string' ? body.jenis.trim() : '';
  let jenis = null;
  if (jenisDikirim) {
    if (jenisDikirim !== 'foto' && jenisDikirim !== 'video') {
      kesalahan.push('Jenis harus foto atau video');
    } else {
      jenis = jenisDikirim;
    }
  }

  // POST wajib menyebutkan jenis, sedangkan PUT boleh mengikuti baris lama
  if (req.method === 'POST' && !jenis) {
    kesalahan.push('Jenis wajib diisi');
  }

  // Urutan harus bilangan bulat tidak negatif dan default nol bila dikosongkan
  const urutanMentah = body.urutan;
  let urutan = 0;
  if (!(urutanMentah === '' || urutanMentah === null || urutanMentah === undefined)) {
    const nilaiUrutan = bacaUrutan(urutanMentah);
    if (nilaiUrutan === null) {
      kesalahan.push('Urutan harus bilangan bulat');
    } else if (nilaiUrutan < 0) {
      kesalahan.push('Urutan tidak boleh negatif');
    } else {
      urutan = nilaiUrutan;
    }
  }

  // Penanda hero bersifat opsional; nilai kosong dianggap false
  const heroMentah = body.hero;
  let hero = false;

  if (heroMentah !== undefined && heroMentah !== null) {
    const heroTeks = String(heroMentah).trim().toLowerCase();

    if (heroTeks === 'true' || heroTeks === 'on' || heroTeks === '1') {
      hero = true;
    } else if (heroTeks !== '' && heroTeks !== 'false' && heroTeks !== '0') {
      kesalahan.push('Nilai hero harus true atau false');
    }
  }

  // Caption opsional, berupa teks maksimal 300 karakter
  const captionMentah = typeof body.caption === 'string' ? body.caption.trim() : '';
  if (captionMentah.length > 300) {
    kesalahan.push('Caption maksimal 300 karakter');
  }

  // Berkas baru yang sudah lolos pemeriksaan middleware unggah
  const berkasBaru = req.berkasMedia || null;

  // POST wajib menyertakan berkas
  if (req.method === 'POST' && !berkasBaru) {
    kesalahan.push('Berkas wajib diunggah');
  }

  // Jenis yang dikirim harus cocok dengan jenis berkas baru
  if (jenis && berkasBaru && jenis !== berkasBaru.jenis) {
    kesalahan.push('Jenis media tidak cocok dengan berkas');
  }

  // Bila jenis tidak dikirim pada PUT, jenis diambil dari berkas baru
  if (!jenis && berkasBaru) {
    jenis = berkasBaru.jenis;
  }

  // Hero hanya boleh dipakai foto, bukan video
  if (hero && jenis === 'video') {
    if (berkasBaru) {
      hapusBerkasBilaAda(berkasBaru.path);
    }
    return res.status(400).json({ pesan: 'hero hanya untuk foto' });
  }

  // Validasi gagal: berkas baru dibersihkan agar tidak menjadi berkas yatim
  if (kesalahan.length > 0) {
    if (berkasBaru) {
      hapusBerkasBilaAda(berkasBaru.path);
    }
    return res.status(400).json({ pesan: 'Validasi gagal', kesalahan });
  }

  // Meneruskan data yang sudah dibersihkan ke controller
  req.mediaTervalidasi = { judul, jenis, urutan, hero, caption: captionMentah };
  return next();
}

module.exports = { validasiMedia, validasiIdMedia };
