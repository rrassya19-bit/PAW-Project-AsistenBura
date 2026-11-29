// Fixture media: dua foto (satu bertanda hero) dan satu video.
export const daftarMedia = [
  {
    id: 1,
    jenis: 'foto',
    judul: 'Suasana Ruang',
    berkas: '/media/galeri/suasana-ruang.png',
    caption: 'Sudut ruang yang tenang',
    urutan: 1,
    hero: true,
  },
  {
    id: 2,
    jenis: 'foto',
    judul: 'Signature Latte',
    berkas: '/media/galeri/signature-latte.png',
    caption: '',
    urutan: 2,
    hero: false,
  },
  {
    id: 3,
    jenis: 'video',
    judul: 'Proses Seduh',
    berkas: '/media/video/proses-seduh.mp4',
    caption: 'Seduh manual',
    urutan: 3,
    hero: false,
  },
];

export default daftarMedia;
