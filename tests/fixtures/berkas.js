// Fixture berkas biner: PNG 1x1 valid, JPEG dan WebP minimal dengan tanda
// tangan byte yang benar, serta teks yang diganti nama .jpg.

// PNG 1x1 transparan valid (signature + IHDR + IDAT + IEND)
export const bufferPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

// JPEG minimal: tanda awal FF D8 FF dan penutup FF D9
export const bufferJpeg = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
]);

// WebP minimal: RIFF + ukuran + WEBP + potongan VP8L
export const bufferWebp = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x1a, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.from('VP8L', 'ascii'),
  Buffer.from([0x0d, 0x00, 0x00, 0x00, 0x2f, 0x00, 0x00, 0x00, 0x00]),
]);

// Berkas teks biasa yang akan diberi nama .jpg untuk menguji pemalsuan
export const bufferTeksPalsu = Buffer.from('ini bukan gambar, hanya teks biasa', 'utf8');

export default { bufferPng, bufferJpeg, bufferWebp, bufferTeksPalsu };
