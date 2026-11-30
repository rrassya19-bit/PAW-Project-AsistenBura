// Pembantu test integrasi: memuat app Express dan agen dengan cookie sesi.
// Mengapa: rute admin membutuhkan sesi nyata, jadi login dilakukan lewat agen
// supertest agar cookie `bura.sid` tersimpan otomatis.
import request from 'supertest';
import { createRequire } from 'node:module';
import { kredensialAdmin } from '../fixtures/admin.js';

// require bawaan Node dipakai agar app yang dimuat sama dengan proses server
const requireCjs = createRequire(import.meta.url);
const app = requireCjs('../../app.js');

// Agen baru tanpa sesi
function agenBaru() {
  return request.agent(app);
}

// Login API lalu kembalikan agen yang sudah memiliki cookie sesi admin
async function masukAdmin() {
  const agen = agenBaru();
  await agen.post('/api/admin/login').send(kredensialAdmin).expect(200);
  return agen;
}

export { app, request, agenBaru, masukAdmin };
