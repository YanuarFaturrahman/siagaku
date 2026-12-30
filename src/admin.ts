// Endpoint khusus admin. Dipasang setelah middleware sesi di app.ts.
import type { Context, Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';

type Tools = { log: (u: string, a: string, d: unknown) => void; hashPw: (p: string) => string; checkPw: (p: string, h: string) => boolean; sha: (s: string) => string };

const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const level = z.number().int().min(0).max(3);
const RESOURCES = {
  locations: { label: 'wilayah', table: 'locations', schema: z.object({ name: text(3, 100), flood: level, quake: level, slide: level }) },
  routes: { label: 'jalur evakuasi', table: 'routes', schema: z.object({ location_id: z.number().int(), name: text(3, 100), meeting_point: text(3, 100), length_m: z.number().int().min(1).max(100000), status: z.enum(['Aman', 'Terhambat', 'Ditutup']) }) },
  actions: { label: 'aturan tindakan', table: 'actions', schema: z.object({ hazard: z.enum(['Banjir', 'Gempa', 'Longsor']), phase: z.enum(['Sebelum', 'Saat', 'Sesudah']), instruction: text(5, 300) }) },
};
const Account = z.object({ email: z.email().max(200), role: z.enum(['admin', 'operator_bpbd', 'warga']), location_id: z.number().int().nullable(), password: z.union([z.literal(''), z.string().min(12).max(200)]) });
const Row = z.object({ location_id: z.number().int(), name: text(3, 100), status: z.enum(['Buka', 'Siaga', 'Tutup']), capacity: z.number().int().min(0).max(100000) });

export function adminRoutes(app: Hono<any>, db: DatabaseSync, t: Tools) {
  db.exec(`
  CREATE TABLE IF NOT EXISTS routes(id INTEGER PRIMARY KEY, location_id INT REFERENCES locations(id), name TEXT, meeting_point TEXT, length_m INT, status TEXT);
  CREATE TABLE IF NOT EXISTS actions(id INTEGER PRIMARY KEY, hazard TEXT, phase TEXT, instruction TEXT);`);
  const isAdmin = (c: Context) => (c.get('user') as any).role === 'admin';
  const me = (c: Context) => c.get('user') as { id: number; email: string };
  const deny = (c: Context) => c.json({ error: 'Ditolak' }, 403);
  const body = async <T>(c: Context, s: z.ZodType<T>) => s.safeParse(await c.req.json().catch(() => null));
  const hasLocation = (id: number) => !!db.prepare('SELECT 1 FROM locations WHERE id=?').get(id);
  const find = (table: string, id: string) => db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(Number(id)) as any;

  for (const [path, r] of Object.entries(RESOURCES)) {
    const base = `/api/admin/${path}`;
    app.get(base, (c) => isAdmin(c) ? c.json(db.prepare(`SELECT * FROM ${r.table} ORDER BY id`).all()) : deny(c));
    app.on(['POST', 'PUT'], [base, `${base}/:id`], async (c) => {
      if (!isAdmin(c)) return deny(c);
      const b = await body(c, r.schema as z.ZodType<Record<string, string | number>>);
      if (!b.success || ('location_id' in b.data && !hasLocation(Number(b.data.location_id)))) return c.json({ error: 'Data tidak valid' }, 400);
      const id = c.req.param('id');
      if ((c.req.method === 'PUT') !== !!id) return c.json({ error: 'Tidak ditemukan' }, 404);
      const old = id ? find(r.table, id) : undefined;
      if (id && !old) return c.json({ error: 'Tidak ditemukan' }, 404);
      const keys = Object.keys(b.data), values = Object.values(b.data); // kunci berasal dari skema, bukan dari pengguna
      if (old) db.prepare(`UPDATE ${r.table} SET ${keys.map((k) => `${k}=?`)} WHERE id=?`).run(...values, old.id);
      else db.prepare(`INSERT INTO ${r.table}(${keys}) VALUES(${keys.map(() => '?')})`).run(...values);
      t.log(me(c).email, `${old ? 'ubah' : 'tambah'} ${r.label}`, { before: old, after: b.data });
      return c.json({ ok: true }, old ? 200 : 201);
    });
    app.delete(`${base}/:id`, (c) => {
      if (!isAdmin(c)) return deny(c);
      const old = find(r.table, c.req.param('id'));
      if (!old) return c.json({ error: 'Tidak ditemukan' }, 404);
      if (r.table === 'locations' && db.prepare('SELECT 1 FROM shelters WHERE location_id=?1 UNION SELECT 1 FROM routes WHERE location_id=?1 UNION SELECT 1 FROM users WHERE location_id=?1').get(old.id))
        return c.json({ error: 'Wilayah masih dipakai posko, jalur, atau akun' }, 409);
      db.prepare(`DELETE FROM ${r.table} WHERE id=?`).run(old.id);
      t.log(me(c).email, `hapus ${r.label}`, { before: old });
      return c.json({ ok: true });
    });
  }

  app.delete('/api/admin/shelters/:id', (c) => {
    if (!isAdmin(c)) return deny(c);
    const old = find('shelters', c.req.param('id'));
    if (!old) return c.json({ error: 'Tidak ditemukan' }, 404);
    db.prepare('DELETE FROM shelters WHERE id=?').run(old.id);
    t.log(me(c).email, 'hapus posko', { before: old });
    return c.json({ ok: true });
  });

  // impor posko: semua baris valid atau tidak ada yang masuk
  app.post('/api/admin/import', async (c) => {
    if (!isAdmin(c)) return deny(c);
    const b = await body(c, z.array(Row).min(1).max(500));
    if (!b.success || !b.data.every((x) => hasLocation(x.location_id))) return c.json({ error: 'Ada baris yang tidak valid' }, 400);
    const now = new Date().toISOString().slice(0, 16) + ' UTC';
    // satu perintah INSERT bersifat atomik, baik di SQLite lokal maupun Turso
    db.prepare(`INSERT INTO shelters(location_id,name,status,capacity,verified_at) VALUES ${b.data.map(() => '(?,?,?,?,?)').join(',')}`)
      .run(...b.data.flatMap((x) => [x.location_id, x.name, x.status, x.capacity, now]));
    t.log(me(c).email, 'impor posko', { count: b.data.length });
    return c.json({ count: b.data.length }, 201);
  });

  app.get('/api/admin/accounts', (c) => isAdmin(c) ? c.json(db.prepare('SELECT id,email,role,location_id FROM users ORDER BY id').all()) : deny(c));
  app.on(['POST', 'PUT'], ['/api/admin/accounts', '/api/admin/accounts/:id'], async (c) => {
    if (!isAdmin(c)) return deny(c);
    const b = await body(c, Account);
    const id = c.req.param('id');
    if ((c.req.method === 'PUT') !== !!id) return c.json({ error: 'Tidak ditemukan' }, 404);
    if (!b.success || (!id && !b.data.password)) return c.json({ error: 'Data tidak valid (kata sandi minimal 12 karakter)' }, 400);
    const d = b.data, old = id ? find('users', id) : undefined;
    if (id && !old) return c.json({ error: 'Tidak ditemukan' }, 404);
    if (d.role === 'operator_bpbd' && d.location_id === null) return c.json({ error: 'Operator wajib punya wilayah' }, 400);
    if (d.location_id !== null && !hasLocation(d.location_id)) return c.json({ error: 'Wilayah tidak ada' }, 400);
    if (old?.id === me(c).id && d.role !== 'admin') return c.json({ error: 'Tidak bisa menurunkan peran sendiri' }, 400);
    if (old?.id === me(c).id && d.password) return c.json({ error: 'Ganti sandi sendiri lewat menu Akun & Kata Sandi' }, 400);
    if (db.prepare('SELECT 1 FROM users WHERE email=? AND id!=?').get(d.email, old?.id ?? 0)) return c.json({ error: 'Email sudah dipakai' }, 409);
    if (old) {
      db.prepare('UPDATE users SET email=?,role=?,location_id=?,pass=? WHERE id=?').run(d.email, d.role, d.location_id, d.password ? t.hashPw(d.password) : old.pass, old.id);
      if (d.password) db.prepare('DELETE FROM sessions WHERE user_id=?').run(old.id);
    } else db.prepare('INSERT INTO users(email,pass,role,location_id) VALUES(?,?,?,?)').run(d.email, t.hashPw(d.password), d.role, d.location_id);
    t.log(me(c).email, old ? 'ubah akun' : 'tambah akun', { email: d.email, role: d.role });
    return c.json({ ok: true }, old ? 200 : 201);
  });
  app.delete('/api/admin/accounts/:id', (c) => {
    if (!isAdmin(c)) return deny(c);
    const old = find('users', c.req.param('id'));
    if (!old) return c.json({ error: 'Tidak ditemukan' }, 404);
    if (old.id === me(c).id) return c.json({ error: 'Tidak bisa menghapus akun sendiri' }, 400);
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(old.id);
    db.prepare('DELETE FROM users WHERE id=?').run(old.id);
    t.log(me(c).email, 'hapus akun', { email: old.email });
    return c.json({ ok: true });
  });

  app.post('/api/admin/password', async (c) => {
    if (!isAdmin(c)) return deny(c);
    const b = await body(c, z.object({ current: z.string().max(200), next: z.string().min(12).max(200) }));
    if (!b.success) return c.json({ error: 'Kata sandi baru minimal 12 karakter' }, 400);
    const u = find('users', String(me(c).id));
    if (!t.checkPw(b.data.current, u.pass)) return c.json({ error: 'Kata sandi lama salah' }, 400);
    db.prepare('UPDATE users SET pass=? WHERE id=?').run(t.hashPw(b.data.next), u.id);
    db.prepare('DELETE FROM sessions WHERE user_id=? AND token!=?').run(u.id, t.sha(getCookie(c, 'sid')!));
    t.log(u.email, 'ganti kata sandi', {});
    return c.json({ ok: true });
  });
}
