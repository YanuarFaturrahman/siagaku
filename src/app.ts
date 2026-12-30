import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { secureHeaders } from 'hono/secure-headers';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { adminRoutes } from './admin.js';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
export const hashPw = (p: string, salt = randomBytes(16).toString('hex')) => `${salt}:${scryptSync(p, salt, 32).toString('hex')}`;
const checkPw = (p: string, h: string) => timingSafeEqual(Buffer.from(hashPw(p, h.split(':')[0])), Buffer.from(h));
const Shelter = z.object({ location_id: z.number().int(), name: z.string().trim().min(3).max(100), status: z.enum(['Buka', 'Siaga', 'Tutup']), capacity: z.number().int().min(0).max(100000) });

// db boleh diisi koneksi lain yang API-nya sama (mis. libsql untuk Turso)
export function openDb(file: string, db: DatabaseSync = new DatabaseSync(file)) {
  db.exec(`
  CREATE TABLE IF NOT EXISTS locations(id INTEGER PRIMARY KEY, name TEXT, flood INT, quake INT, slide INT);
  CREATE TABLE IF NOT EXISTS shelters(id INTEGER PRIMARY KEY, location_id INT REFERENCES locations(id), name TEXT, status TEXT, capacity INT, verified_at TEXT);
  CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE, pass TEXT, role TEXT, location_id INT);
  CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INT, expires INT);
  CREATE TABLE IF NOT EXISTS logs(id INTEGER PRIMARY KEY, user TEXT, action TEXT, detail TEXT, at TEXT DEFAULT CURRENT_TIMESTAMP);`);
  if (!db.prepare('SELECT 1 FROM locations').get())
    db.exec(`INSERT INTO locations VALUES(1,'Desa Contoh Sungai',3,2,1),(2,'Desa Contoh Lereng',1,2,3),(3,'Kelurahan Contoh Kota',2,2,0)`);
  return db;
}

type User = { id: number; email: string; role: 'admin' | 'operator_bpbd'; location_id: number | null };
const LAYERS = ['INDEKS_BAHAYA_BANJIR', 'INDEKS_BAHAYA_GEMPABUMI', 'INDEKS_BAHAYA_TANAHLONGSOR'];
export const classify = (v: unknown) => { const n = Number.parseFloat(String(v)); return !(n >= 0 && n <= 1) ? 0 : n <= 0.333 ? 1 : n <= 0.666 ? 2 : 3; };

async function inarisk(layer: string, lat: number, lon: number) {
  const q = new URLSearchParams({ f: 'json', geometryType: 'esriGeometryPoint', geometry: JSON.stringify({ x: lon, y: lat, spatialReference: { wkid: 4326 } }) });
  try {
    const r = await fetch(`https://gis.bnpb.go.id/server/rest/services/inarisk/${layer}/ImageServer/identify?${q}`, { signal: AbortSignal.timeout(8000) });
    return classify(((await r.json()) as { value?: string }).value);
  } catch { return 0; }
}

export function createApp(db: DatabaseSync, secure = false) {
  const app = new Hono<{ Variables: { user: User } }>();
  const fails = new Map<string, number[]>();
  const log = (u: string, a: string, d: unknown) => db.prepare('INSERT INTO logs(user,action,detail) VALUES(?,?,?)').run(u, a, JSON.stringify(d));
  app.use(secureHeaders());
  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    if (c.req.method !== 'GET' && c.req.header('x-requested-with') !== 'fetch') return c.json({ error: 'Ditolak' }, 403);
    await next();
  });
  app.get('/api/health', (c) => c.json({ status: 'ok' }));
  // halaman warga hanya untuk yang sudah masuk; selainnya diarahkan ke login
  app.on('GET', ['/', '/index.html'], async (c, next) => {
    if (!db.prepare('SELECT 1 FROM sessions WHERE token=? AND expires>?').get(sha(getCookie(c, 'sid') ?? ''), Date.now())) return c.redirect('/login.html');
    c.header('Cache-Control', 'no-store');
    await next();
  });
  app.get('/api/guide', (c) => c.json({ routes: db.prepare('SELECT * FROM routes').all(), actions: db.prepare('SELECT * FROM actions').all() }));
  app.get('/api/locations', (c) => c.json(db.prepare('SELECT * FROM locations').all().map((l: any) => ({
    n: l.name, id: l.id, h: [l.flood, l.quake, l.slide], al: '',
    p: db.prepare("SELECT * FROM shelters WHERE location_id=? AND status!='Tutup'").all(l.id).map((s: any) => [s.name, s.status, s.verified_at, s.capacity]),
  }))));
  app.post('/api/risk', async (c) => {
    const b = z.object({ lat: z.number().min(-11).max(6.5), lon: z.number().min(95).max(141.1) }).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: 'Lokasi di luar Indonesia' }, 400);
    return c.json({ h: await Promise.all(LAYERS.map((l) => inarisk(l, b.data.lat, b.data.lon))) });
  });
  let quake: { at: number; data: unknown } | undefined;
  app.get('/api/quake', async (c) => {
    if (!quake || Date.now() - quake.at > 60_000) {
      try {
        const r = await fetch('https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json', { signal: AbortSignal.timeout(8000) });
        quake = { at: Date.now(), data: ((await r.json()) as any).Infogempa.gempa };
      } catch { /* pakai cache lama */ }
    }
    return c.json({ source: 'BMKG', fetchedAt: quake?.at ?? null, data: quake?.data ?? null });
  });
  app.post('/api/auth/login', async (c) => {
    const b = z.object({ email: z.email(), password: z.string().max(200) }).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: 'Email atau kata sandi salah' }, 401);
    const recent = (fails.get(b.data.email) ?? []).filter((t) => Date.now() - t < 60_000);
    if (recent.length >= 5) return c.json({ error: 'Terlalu banyak percobaan' }, 429);
    const u = db.prepare('SELECT * FROM users WHERE email=?').get(b.data.email) as any;
    if (!u || !checkPw(b.data.password, u.pass)) { fails.set(b.data.email, [...recent, Date.now()]); return c.json({ error: 'Email atau kata sandi salah' }, 401); }
    const token = randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha(token), u.id, Date.now() + 8 * 3600_000);
    setCookie(c, 'sid', token, { httpOnly: true, sameSite: 'Lax', secure, path: '/', maxAge: 8 * 3600 });
    return c.json({ role: u.role });
  });
  app.use('/api/admin/*', async (c, next) => {
    const u = db.prepare('SELECT u.id,u.email,u.role,u.location_id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?').get(sha(getCookie(c, 'sid') ?? ''), Date.now()) as User | undefined;
    if (!u) return c.json({ error: 'Silakan masuk' }, 401);
    // warga tidak boleh mengakses data petugas
    if ((u.role as string) === 'warga' && !/\/(me|logout)$/.test(c.req.path)) return c.json({ error: 'Ditolak' }, 403);
    // admin demo publik: boleh mencoba fitur, tetapi tidak boleh mengubah akun atau kata sandi
    if (u.email === 'demo-admin@siagaku.test' && c.req.method !== 'GET' && /\/(accounts|password)(\/|$)/.test(c.req.path)) return c.json({ error: 'Akun demo tidak bisa mengubah akun atau kata sandi' }, 403);
    c.set('user', u); await next();
  });
  const allowed = (u: User, loc: number) => u.role === 'admin' || u.location_id === loc;
  app.post('/api/admin/logout', (c) => { db.prepare('DELETE FROM sessions WHERE token=?').run(sha(getCookie(c, 'sid')!)); deleteCookie(c, 'sid'); return c.json({ ok: true }); });
  app.get('/api/admin/users', (c) => c.var.user.role === 'admin' ? c.json(db.prepare('SELECT u.email,u.role,l.name AS region FROM users u LEFT JOIN locations l ON l.id=u.location_id').all()) : c.json({ error: 'Ditolak' }, 403));
  app.get('/api/admin/me', (c) => c.json(c.var.user));
  app.get('/api/admin/shelters', (c) => { const u = c.var.user; return c.json(db.prepare('SELECT * FROM shelters').all().filter((s: any) => allowed(u, s.location_id))); });
  app.get('/api/admin/logs', (c) => c.var.user.role === 'admin' ? c.json(db.prepare('SELECT * FROM logs ORDER BY id DESC LIMIT 100').all()) : c.json({ error: 'Ditolak' }, 403));
  app.on(['POST', 'PUT'], ['/api/admin/shelters', '/api/admin/shelters/:id'], async (c) => {
    const b = Shelter.safeParse(await c.req.json().catch(() => null));
    if (!b.success || !db.prepare('SELECT 1 FROM locations WHERE id=?').get(b.data.location_id)) return c.json({ error: 'Data tidak valid' }, 400);
    const u = c.var.user, d = b.data, id = c.req.param('id');
    const old = id ? (db.prepare('SELECT * FROM shelters WHERE id=?').get(Number(id)) as any) : undefined;
    if (id && !old) return c.json({ error: 'Tidak ditemukan' }, 404);
    if (!allowed(u, d.location_id) || (old && !allowed(u, old.location_id))) return c.json({ error: 'Di luar wilayah Anda' }, 403);
    const v = [d.location_id, d.name, d.status, d.capacity, new Date().toISOString().slice(0, 16) + ' UTC'];
    if (old) db.prepare('UPDATE shelters SET location_id=?,name=?,status=?,capacity=?,verified_at=? WHERE id=?').run(...v, old.id);
    else db.prepare('INSERT INTO shelters(location_id,name,status,capacity,verified_at) VALUES(?,?,?,?,?)').run(...v);
    log(u.email, old ? 'ubah posko' : 'tambah posko', { before: old, after: d });
    return c.json({ ok: true }, old ? 200 : 201);
  });
  adminRoutes(app, db, { log, hashPw, checkPw, sha });
  return app;
}
