import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, openDb, hashPw, classify } from './app.js';

const db = openDb(':memory:');
db.prepare("INSERT INTO users(email,pass,role,location_id) VALUES('op@x.test',?,'operator_bpbd',1)").run(hashPw('rahasia-panjang-1'));
const app = createApp(db);
const send = (url: string, body: unknown, cookie = '') => app.request(url, { method: 'POST', headers: { 'x-requested-with': 'fetch', 'content-type': 'application/json', cookie }, body: JSON.stringify(body) });

test('klasifikasi: kosong bukan rendah', () => assert.deepEqual(['NoData', '0.1', '0.5', '0.9'].map(classify), [0, 1, 2, 3]));
test('admin butuh login', async () => assert.equal((await app.request('/api/admin/shelters')).status, 401));
test('operator dibatasi wilayah', async () => {
  const cookie = (await send('/api/auth/login', { email: 'op@x.test', password: 'rahasia-panjang-1' })).headers.get('set-cookie')!.split(';')[0]!;
  const s = { name: 'Balai Uji', status: 'Buka', capacity: 50 };
  assert.equal((await send('/api/admin/shelters', { ...s, location_id: 1 }, cookie)).status, 201);
  assert.equal((await send('/api/admin/shelters', { ...s, location_id: 2 }, cookie)).status, 403);
  const locs = (await (await app.request('/api/locations')).json()) as any[];
  assert.equal(locs[0].p.length, 1);
});
test('lokasi di luar Indonesia ditolak', async () => assert.equal((await send('/api/risk', { lat: 40, lon: 0 })).status, 400));

test('menu admin: hanya admin, data divalidasi, akun sendiri aman', async () => {
  db.prepare("INSERT INTO users(email,pass,role) VALUES('adm@x.test',?,'admin')").run(hashPw('rahasia-panjang-2'));
  const login = async (email: string, password: string) => (await send('/api/auth/login', { email, password })).headers.get('set-cookie')!.split(';')[0]!;
  const admin = await login('adm@x.test', 'rahasia-panjang-2'), op = await login('op@x.test', 'rahasia-panjang-1');
  const del = (url: string, cookie: string) => app.request(url, { method: 'DELETE', headers: { 'x-requested-with': 'fetch', cookie } });
  const route = { location_id: 2, name: 'Jalur Uji', meeting_point: 'Lapangan', length_m: 100, status: 'Aman' };
  for (const p of ['routes', 'actions', 'locations', 'accounts']) assert.equal((await app.request(`/api/admin/${p}`, { headers: { cookie: op } })).status, 403);
  assert.equal((await send('/api/admin/routes', route, op)).status, 403);
  assert.equal((await send('/api/admin/routes', route, admin)).status, 201);
  assert.equal((await send('/api/admin/routes', { ...route, location_id: 99 }, admin)).status, 400);
  assert.equal((await del('/api/admin/locations/2', admin)).status, 409);
  assert.equal((await del('/api/admin/shelters/1', op)).status, 403);
  const me = db.prepare("SELECT id FROM users WHERE email='adm@x.test'").get() as { id: number };
  assert.equal((await del(`/api/admin/accounts/${me.id}`, admin)).status, 400);
  const list = await (await app.request('/api/admin/accounts', { headers: { cookie: admin } })).text();
  assert.ok(!list.includes('pass'));
  const row = { location_id: 1, name: 'Posko Impor', status: 'Buka', capacity: 5 };
  const count = () => (db.prepare('SELECT COUNT(*) n FROM shelters').get() as { n: number }).n;
  const before = count();
  assert.equal((await send('/api/admin/import', [row, { ...row, location_id: 99 }], admin)).status, 400);
  assert.equal(count(), before);
  assert.equal((await send('/api/admin/password', { current: 'salah', next: 'sandi-baru-panjang' }, admin)).status, 400);
});

test('halaman warga mengarahkan pengunjung baru ke login', async () => {
  for (const url of ['/', '/index.html']) {
    const r = await app.request(url);
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), '/login.html');
  }
});
