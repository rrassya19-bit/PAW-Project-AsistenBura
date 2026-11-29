// Pembuat objek req, res, dan next palsu untuk unit test middleware/controller.
import { vi } from 'vitest';

// Membuat request palsu dengan header dan properti yang dapat diatur
export function buatReq(opsi = {}) {
  const header = opsi.header || {};
  const req = {
    method: opsi.method || 'GET',
    path: opsi.path || '/',
    originalUrl: opsi.originalUrl || opsi.path || '/',
    url: opsi.originalUrl || opsi.path || '/',
    params: opsi.params || {},
    query: opsi.query || {},
    body: opsi.body || {},
    ip: opsi.ip || '127.0.0.1',
    socket: { remoteAddress: opsi.ip || '127.0.0.1' },
    session: opsi.session,
    file: opsi.file,
    ...opsi.tambahan,
  };
  // req.get membaca header dengan nama tanpa membedakan huruf besar kecil
  req.get = vi.fn(function (nama) {
    const kunci = Object.keys(header).find(function (item) {
      return item.toLowerCase() === String(nama).toLowerCase();
    });
    return kunci === undefined ? undefined : header[kunci];
  });
  return req;
}

// Membuat response palsu yang mencatat status, body, dan header
export function buatRes() {
  const catatan = {
    status: null,
    body: undefined,
    redirect: null,
    render: null,
    send: undefined,
    header: {},
    cookie: null,
    cookieDihapus: null,
    listener: {},
  };

  const res = {
    headersSent: false,
    statusCode: 200,
    locals: {},
    // Metode response mengembalikan res agar dapat dirangkai
    status: vi.fn(function (kode) {
      catatan.status = kode;
      res.statusCode = kode;
      return res;
    }),
    json: vi.fn(function (data) {
      catatan.body = data;
      return res;
    }),
    send: vi.fn(function (data) {
      catatan.send = data;
      return res;
    }),
    redirect: vi.fn(function (kode, tujuan) {
      catatan.redirect = { kode, tujuan };
      return res;
    }),
    render: vi.fn(function (view, data) {
      catatan.render = { view, data };
      return res;
    }),
    set: vi.fn(function (nama, nilai) {
      catatan.header[nama] = nilai;
      return res;
    }),
    cookie: vi.fn(function (nama, nilai) {
      catatan.cookie = { nama, nilai };
      return res;
    }),
    clearCookie: vi.fn(function (nama, opsi) {
      catatan.cookieDihapus = { nama, opsi };
      return res;
    }),
    on: vi.fn(function (peristiwa, fungsi) {
      catatan.listener[peristiwa] = fungsi;
      return res;
    }),
    catatan,
  };

  return res;
}

// Membuat fungsi next palsu yang mencatat galat yang diteruskan
export function buatNext() {
  return vi.fn();
}
