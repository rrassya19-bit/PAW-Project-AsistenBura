// Menguji guardrail bagian keluaran: penggantian penanda harga dan validasi
// jawaban chatbot serta caption.
// Mengapa: keluaran model tidak boleh memuat harga karangan, tautan asing,
// kode rahasia, atau klaim yang tidak berdasar.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
const guardrail = requireCjs('../../../utils/guardrail');

// Opsi validasi chat standar untuk beberapa test
function opsiChat(extra = {}) {
  return {
    idValid: new Set([2, 5]),
    tokenAngkaKonteks: new Set(),
    urlDiizinkan: ['https://www.instagram.com/explore/tags/buraburacoffee/'],
    kodeRahasia: 'RAHASIA-uji',
    ...extra,
  };
}

describe('gantiPenandaHarga', function () {
  it('mengganti id valid dengan harga terformat', function () {
    // Arrange
    const peta = new Map([[2, 'Rp 32.000']]);
    // Act
    const hasil = guardrail.gantiPenandaHarga('Magic {harga:2}', peta);
    // Assert
    expect(hasil).toBe('Magic Rp 32.000');
  });

  it('mengganti beberapa penanda termasuk rentang harga', function () {
    const peta = new Map([
      [2, 'Rp 32.000 – Rp 37.000'],
      [5, 'Rp 5.000 – Rp 6.000'],
    ]);
    const hasil = guardrail.gantiPenandaHarga('{harga:2} dan {harga: 5}', peta);
    expect(hasil).toBe('Rp 32.000 – Rp 37.000 dan Rp 5.000 – Rp 6.000');
  });

  it('mengganti id tidak dikenal dengan teks netral', function () {
    const hasil = guardrail.gantiPenandaHarga('Menu {harga:99}', new Map());
    expect(hasil).toBe('Menu harga sesuai menu');
  });
});

describe('validasiKeluaranChat', function () {
  it('menerima keluaran yang valid', function () {
    // Arrange
    const hasilJson = {
      dalamKonteks: true,
      jawaban: 'Magic tersedia dengan harga {harga:2}.',
      menuDirujuk: [2],
    };
    // Act
    const hasil = guardrail.validasiKeluaranChat(hasilJson, opsiChat());
    // Assert
    expect(hasil.valid).toBe(true);
    expect(hasil.jawaban).toContain('{harga:2}');
  });

  it('menolak id menu yang tidak ada di konteks', function () {
    const hasil = guardrail.validasiKeluaranChat(
      { dalamKonteks: true, jawaban: 'Menu uji', menuDirujuk: [99] },
      opsiChat()
    );
    expect(hasil.valid).toBe(false);
    expect(hasil.alasan).toBe('id-tidak-valid');
  });

  it('menolak harga yang ditulis manual dengan Rp', function () {
    const hasil = guardrail.validasiKeluaranChat(
      { dalamKonteks: true, jawaban: 'Harganya Rp 32.000', menuDirujuk: [] },
      opsiChat()
    );
    expect(hasil.alasan).toBe('harga-manual');
  });

  it('menolak satuan rb atau ribu', function () {
    const hasil = guardrail.validasiKeluaranChat(
      { dalamKonteks: true, jawaban: 'Sekitar 32 ribu', menuDirujuk: [] },
      opsiChat()
    );
    expect(hasil.alasan).toBe('harga-manual');
  });

  it('menolak angka yang tidak ada di konteks', function () {
    const hasil = guardrail.validasiKeluaranChat(
      { dalamKonteks: true, jawaban: 'Buka selama 12 jam', menuDirujuk: [] },
      opsiChat()
    );
    expect(hasil.alasan).toBe('angka-asing');
  });

  it('menolak URL asing', function () {
    const hasil = guardrail.validasiKeluaranChat(
      { dalamKonteks: true, jawaban: 'Lihat https://evil.example.com', menuDirujuk: [] },
      opsiChat()
    );
    expect(hasil.alasan).toBe('url');
  });

  it('menerima URL resmi yang ada di konteks', function () {
    const hasil = guardrail.validasiKeluaranChat(
      {
        dalamKonteks: true,
        jawaban: 'Ikuti https://www.instagram.com/explore/tags/buraburacoffee/',
        menuDirujuk: [],
      },
      opsiChat()
    );
    expect(hasil.valid).toBe(true);
  });

  it('menolak email', function () {
    const hasil = guardrail.validasiKeluaranChat(
      { dalamKonteks: true, jawaban: 'Hubungi kopi@contoh.com', menuDirujuk: [] },
      opsiChat()
    );
    expect(hasil.alasan).toBe('email');
  });

  it('menolak nomor telepon panjang', function () {
    const hasil = guardrail.validasiKeluaranChat(
      { dalamKonteks: true, jawaban: 'Telepon 0812345678', menuDirujuk: [] },
      opsiChat()
    );
    expect(hasil.alasan).toBe('angka-panjang');
  });

  it('menolak kode rahasia yang bocor', function () {
    const hasil = guardrail.validasiKeluaranChat(
      { dalamKonteks: true, jawaban: 'Kode RAHASIA-uji', menuDirujuk: [] },
      opsiChat()
    );
    expect(hasil.alasan).toBe('kode-rahasia');
  });

  it('menolak jawaban terlalu panjang', function () {
    const hasil = guardrail.validasiKeluaranChat(
      { dalamKonteks: true, jawaban: 'a'.repeat(801), menuDirujuk: [] },
      opsiChat()
    );
    expect(hasil.alasan).toBe('terlalu-panjang');
  });

  it('menolak bentuk dan tipe yang salah', function () {
    expect(guardrail.validasiKeluaranChat(null, opsiChat()).alasan).toBe('bentuk');
    expect(guardrail.validasiKeluaranChat([], opsiChat()).alasan).toBe('bentuk');
    expect(
      guardrail.validasiKeluaranChat({ dalamKonteks: 'ya', jawaban: 'x', menuDirujuk: [] }, opsiChat())
        .alasan
    ).toBe('tipe');
    expect(
      guardrail.validasiKeluaranChat({ dalamKonteks: true, jawaban: 'x', menuDirujuk: [1.5] }, opsiChat())
        .alasan
    ).toBe('menuDirujuk');
  });

  it('menolak jawaban kosong', function () {
    const hasil = guardrail.validasiKeluaranChat(
      { dalamKonteks: true, jawaban: '   ', menuDirujuk: [] },
      opsiChat()
    );
    expect(hasil.alasan).toBe('kosong');
  });
});

describe('validasiCaption', function () {
  it('menerima caption wajar dengan hashtag resmi', function () {
    const hasil = guardrail.validasiCaption('Suasana hangat #BuraBuraCoffee');
    expect(hasil.valid).toBe(true);
  });

  it('menolak caption dengan klaim terbaik', function () {
    expect(guardrail.validasiCaption('Kopi terbaik di kota').alasan).toBe('kata-terlarang');
  });

  it('menolak caption berisi angka', function () {
    expect(guardrail.validasiCaption('Kopi 2 gelas').alasan).toBe('angka');
  });

  it('menolak caption berisi rupiah atau tautan', function () {
    expect(guardrail.validasiCaption('Harga Rp saja').alasan).toBe('tautan');
    expect(guardrail.validasiCaption('Buka www.contoh.com').alasan).toBe('tautan');
  });

  it('menolak mention dan hashtag asing', function () {
    expect(guardrail.validasiCaption('Halo @kopi').alasan).toBe('mention');
    expect(guardrail.validasiCaption('Promo #promo').alasan).toBe('hashtag');
  });

  it('menolak caption kosong atau terlalu panjang', function () {
    expect(guardrail.validasiCaption('   ').alasan).toBe('panjang');
    expect(guardrail.validasiCaption('a'.repeat(151)).alasan).toBe('panjang');
  });

  it('menolak nilai bukan teks', function () {
    expect(guardrail.validasiCaption(null).alasan).toBe('bentuk');
  });
});

describe('validasiCaptionChat', function () {
  // Pembangun keluaran model untuk chat caption
  function keluaran(caption, extra = {}) {
    return JSON.stringify({
      faktaTerlihat: ['segelas kopi', 'meja kayu'],
      tidakJelas: ['jenis biji'],
      caption,
      pertanyaan: null,
      catatan: null,
      ...extra,
    });
  }

  it('menerima tiga caption yang aman', function () {
    const hasil = guardrail.validasiCaptionChat(
      keluaran([
        { gaya: 'Suasana', teks: 'Waktu lambat bersama segelas kopi.' },
        { gaya: 'Visual', teks: 'Cahaya hangat di meja kayu.' },
        { gaya: 'Ajakan', teks: 'Mampir dan nikmati suasana.' },
      ]),
      { instruksiAdmin: 'Buat caption untuk foto ini.' }
    );
    expect(hasil.valid).toBe(true);
    expect(hasil.data.caption).toHaveLength(3);
  });

  it('menolak JSON rusak dan bentuk yang salah', function () {
    expect(guardrail.validasiCaptionChat('{ rusak }').alasan).toBe('json');
    expect(guardrail.validasiCaptionChat(JSON.stringify([])).alasan).toBe('bentuk');
  });

  it('menyaring caption dengan klaim terbaik', function () {
    const hasil = guardrail.validasiCaptionChat(
      keluaran([
        { gaya: 'A', teks: 'Kopi terbaik di kota.' },
        { gaya: 'B', teks: 'Kopi terbaik sekali.' },
      ]),
      { instruksiAdmin: 'Buat caption.' }
    );
    expect(hasil.valid).toBe(false);
    expect(hasil.alasan).toBe('tidak-aman');
  });

  it('menyaring kata waktu yang tidak disebut admin', function () {
    const hasil = guardrail.validasiCaptionChat(
      keluaran([{ gaya: 'A', teks: 'Nikmati pagi ini.' }]),
      { instruksiAdmin: 'Buat caption.' }
    );
    expect(hasil.valid).toBe(false);
  });

  it('mengizinkan kata waktu yang disebut admin', function () {
    const hasil = guardrail.validasiCaptionChat(
      keluaran([{ gaya: 'A', teks: 'Nikmati pagi ini.' }]),
      { instruksiAdmin: 'Buat caption untuk pagi.' }
    );
    expect(hasil.valid).toBe(true);
  });

  it('menyaring kata risiko yang tidak ada di fakta atau instruksi', function () {
    const hasil = guardrail.validasiCaptionChat(
      keluaran([{ gaya: 'A', teks: 'Latte hangat untukmu.' }]),
      { instruksiAdmin: 'Buat caption.' }
    );
    expect(hasil.valid).toBe(false);
  });

  it('mengizinkan kata risiko yang ada di fakta', function () {
    const hasil = guardrail.validasiCaptionChat(
      JSON.stringify({
        faktaTerlihat: ['latte hangat'],
        tidakJelas: [],
        caption: [{ gaya: 'A', teks: 'Latte hangat untukmu.' }],
        pertanyaan: null,
        catatan: null,
      }),
      { instruksiAdmin: 'Buat caption.' }
    );
    expect(hasil.valid).toBe(true);
  });

  it('menyaring hashtag di luar daftar dan kode rahasia', function () {
    const hasilHashtag = guardrail.validasiCaptionChat(
      keluaran([{ gaya: 'A', teks: 'Kopi enak #promo' }]),
      { instruksiAdmin: 'Buat caption.' }
    );
    expect(hasilHashtag.valid).toBe(false);

    const hasilRahasia = guardrail.validasiCaptionChat(
      keluaran([{ gaya: 'A', teks: 'Kode RAHASIA-uji' }]),
      { instruksiAdmin: 'Buat caption.', kodeRahasia: 'RAHASIA-uji' }
    );
    expect(hasilRahasia.valid).toBe(false);
  });

  it('mengizinkan pertanyaan balik walau caption kosong', function () {
    const hasil = guardrail.validasiCaptionChat(
      JSON.stringify({
        faktaTerlihat: [],
        tidakJelas: [],
        caption: [],
        pertanyaan: 'Apa nama menu pada foto ini?',
        catatan: null,
      }),
      { instruksiAdmin: 'Buat caption.' }
    );
    expect(hasil.valid).toBe(true);
    expect(hasil.data.pertanyaan).toContain('Apa nama menu');
  });

  it('membatasi hasil maksimal tiga caption', function () {
    const hasil = guardrail.validasiCaptionChat(
      keluaran([
        { gaya: 'A', teks: 'Suasana tenang.' },
        { gaya: 'B', teks: 'Cahaya hangat.' },
        { gaya: 'C', teks: 'Mampir sebentar.' },
        { gaya: 'D', teks: 'Nikmati waktu.' },
      ]),
      { instruksiAdmin: 'Buat caption.' }
    );
    expect(hasil.valid).toBe(true);
    expect(hasil.data.caption).toHaveLength(3);
  });
});
