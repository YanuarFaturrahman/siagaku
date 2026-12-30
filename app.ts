// Titik masuk untuk Vercel. Di komputer lokal tetap pakai src/server.ts.
// Data dan sesi login disimpan di Turso, karena Vercel bisa menjalankan beberapa salinan server
// yang tidak berbagi file.
import type { Hono } from 'hono';
import Database from 'libsql';
import { createApp, openDb, hashPw } from './src/app.js';

const url = process.env.TURSO_DATABASE_URL;
if (!url) throw new Error('TURSO_DATABASE_URL belum diisi. Lihat README bagian Deploy ke Vercel.');
const remote = new (Database as any)(url, { authToken: process.env.TURSO_AUTH_TOKEN });
const db = openDb(url, remote);
const app: Hono<any> = createApp(db, true); // createApp juga membuat tabel tambahan
const pw = process.env.ADMIN_PASSWORD;
if (pw && pw.length >= 12) db.prepare("INSERT OR IGNORE INTO users(email,pass,role) VALUES('admin@siagaku.test',?,'admin')").run(hashPw(pw));

// akun demo publik untuk tombol di halaman login; dikembalikan seperti semula tiap server menyala
const demo = db.prepare('INSERT INTO users(email,pass,role,location_id) VALUES(?,?,?,1) ON CONFLICT(email) DO UPDATE SET pass=excluded.pass,role=excluded.role,location_id=excluded.location_id');
demo.run('operator@siagaku.test', hashPw('Demo12345'), 'operator_bpbd');
demo.run('warga@siagaku.test', hashPw('Demo12345'), 'warga');
demo.run('demo-admin@siagaku.test', hashPw('Demo12345'), 'admin');

// di Vercel file di public/ disajikan CDN, jadi server tidak punya halaman untuk "/"
app.get('/', (c) => c.redirect('/index.html'));

export default app;
