// Menguji utils/mediaBerkas: nama berkas aman, path publik, dan resolusi path.
// Mengapa: kesalahan resolusi bisa membuka path traversal ke luar folder aset.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const requireCjs = createRequire(import.meta.url);
const mediaBerkas = requireCjs('../../../utils/mediaBerkas');

describe('akarAset', function () {
  it('memakai ASET_DIR sementara dari lingkungan uji', function () {
    expect(mediaBerkas.akarAset).toBe(path.resolve(process.env.ASET_DIR));
  });
});

describe('buatNamaBerkas', function () {
  it('membuat nama dari slug judul dan ekstensi huruf kecil', function () {
    // Act
    const nama = mediaBerkas.buatNamaBerkas('Judul Uji', 'FOTO.JPG');
    // Assert
    expect(nama.startsWith('judul-uji-')).toBe(true);
    expect(nama.endsWith('.jpg')).toBe(true);
  });

  it('membuat nama unik untuk dua panggilan', function () {
    const satu = mediaBerkas.buatNamaBerkas('Judul', 'a.png');
    const dua = mediaBerkas.buatNamaBerkas('Judul', 'a.png');
    expect(satu).not.toBe(dua);
  });

  it('memakai nama asli bila judul kosong', function () {
    const nama = mediaBerkas.buatNamaBerkas('', 'Nama Asli.PNG');
    expect(nama.startsWith('nama-asli-')).toBe(true);
  });

  it('memakai awalan media bila tidak ada nama sama sekali', function () {
    const nama = mediaBerkas.buatNamaBerkas('', '');
    expect(nama.startsWith('media-')).toBe(true);
  });
});

describe('jalurPublikUntukBerkas', function () {
  it('mengubah lokasi absolut menjadi path /media', function () {
    const lokasi = path.join(mediaBerkas.akarAset, 'galeri', 'a b.png');
    expect(mediaBerkas.jalurPublikUntukBerkas(lokasi)).toBe('/media/galeri/a%20b.png');
  });
});

describe('resolusiBerkasMedia', function () {
  it('menerima berkas valid di folder galeri', function () {
    // Act
    const hasil = mediaBerkas.resolusiBerkasMedia('/media/galeri/a.png');
    // Assert
    expect(hasil).toBe(path.join(mediaBerkas.akarAset, 'galeri', 'a.png'));
  });

  it('menerima berkas valid di folder video dan akar aset', function () {
    expect(mediaBerkas.resolusiBerkasMedia('/media/video/a.mp4')).toBe(
      path.join(mediaBerkas.akarAset, 'video', 'a.mp4')
    );
    expect(mediaBerkas.resolusiBerkasMedia('/media/a.png')).toBe(
      path.join(mediaBerkas.akarAset, 'a.png')
    );
  });

  it('menolak path traversal dengan ..', function () {
    expect(mediaBerkas.resolusiBerkasMedia('/media/../rahasia.txt')).toBeNull();
    expect(mediaBerkas.resolusiBerkasMedia('/media/galeri/../../rahasia.txt')).toBeNull();
  });

  it('menolak folder menu dan folder lain di luar daftar aman', function () {
    expect(mediaBerkas.resolusiBerkasMedia('/media/menu/a.png')).toBeNull();
    expect(mediaBerkas.resolusiBerkasMedia('/media/lain/a.png')).toBeNull();
  });

  it('menolak backslash, karakter nol, dan path bukan /media', function () {
    expect(mediaBerkas.resolusiBerkasMedia('/media/galeri\\a.png')).toBeNull();
    expect(mediaBerkas.resolusiBerkasMedia('/media/galeri/a\0.png')).toBeNull();
    expect(mediaBerkas.resolusiBerkasMedia('/bukan/a.png')).toBeNull();
  });

  it('menolak persen encoding yang rusak', function () {
    expect(mediaBerkas.resolusiBerkasMedia('/media/%E0%A4%A')).toBeNull();
  });

  it('menolak nilai bukan teks', function () {
    expect(mediaBerkas.resolusiBerkasMedia(null)).toBeNull();
  });
});

describe('hapusBerkasBilaAda', function () {
  it('menghapus berkas yang ada tanpa melempar', function () {
    // Arrange
    const lokasi = path.join(process.env.ASET_DIR, 'uji-hapus.txt');
    fs.writeFileSync(lokasi, 'uji');
    // Act
    mediaBerkas.hapusBerkasBilaAda(lokasi);
    // Assert
    expect(fs.existsSync(lokasi)).toBe(false);
  });

  it('mengabaikan nilai kosong', function () {
    expect(function () {
      mediaBerkas.hapusBerkasBilaAda(null);
    }).not.toThrow();
  });
});
