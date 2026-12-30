import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApp, openDb, hashPw } from './app.js';

const db = openDb(process.env.DB_FILE ?? 'siagaku.sqlite');
const pw = process.env.ADMIN_PASSWORD;
if (pw && pw.length >= 12) db.prepare("INSERT OR IGNORE INTO users(email,pass,role) VALUES('admin@siagaku.test',?,'admin')").run(hashPw(pw));
if (process.env.NODE_ENV !== 'production') {
  const demo = db.prepare('INSERT INTO users(email,pass,role,location_id) VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET pass=excluded.pass');
  demo.run('admin@siagaku.test', hashPw('Demo12345'), 'admin', null);
  demo.run('operator@siagaku.test', hashPw('Demo12345'), 'operator_bpbd', 1);
  demo.run('warga@siagaku.test', hashPw('Demo12345'), 'warga', 1);
  // posko contoh untuk mengisi grafik dasbor, hanya bila tabel masih kosong
  if (!db.prepare('SELECT 1 FROM shelters').get()) {
    const add = db.prepare('INSERT INTO shelters(location_id,name,status,capacity,verified_at) VALUES(?,?,?,?,?)');
    const rows: [number, string, string, number, number][] = [
      [1, 'Balai Desa Contoh', 'Buka', 150, 2], [1, 'SD Contoh 1', 'Siaga', 120, 5], [1, 'Masjid Contoh Sungai', 'Buka', 80, 30],
      [2, 'GOR Contoh Lereng', 'Buka', 200, 3], [2, 'Aula Contoh', 'Tutup', 60, 72],
      [3, 'Kantor Kelurahan Contoh', 'Siaga', 100, 48], [3, 'SMP Contoh Kota', 'Buka', 250, 1],
    ];
    for (const [loc, name, status, cap, hoursAgo] of rows) add.run(loc, name, status, cap, new Date(Date.now() - hoursAgo * 3600_000).toISOString().slice(0, 16) + ' UTC');
  }
}
const app = createApp(db, process.env.NODE_ENV === 'production');
// contoh jalur dan aturan tindakan, hanya untuk pengembangan dan bila tabel kosong
if (process.env.NODE_ENV !== 'production') {
  if (!db.prepare('SELECT 1 FROM routes').get())
    db.exec(`INSERT INTO routes(location_id,name,meeting_point,length_m,status) VALUES
      (1,'Jalur Contoh Utara','Lapangan Contoh',650,'Aman'),(2,'Jalur Contoh Bukit','Balai Contoh',900,'Terhambat'),(3,'Jalur Contoh Pasar','Alun-alun Contoh',400,'Aman')`);
  if (!db.prepare('SELECT 1 FROM actions').get())
    db.exec(`INSERT INTO actions(hazard,phase,instruction) VALUES
      ('Banjir','Sebelum','Siapkan tas siaga dan simpan dokumen di tempat tinggi.'),('Banjir','Saat','Matikan listrik bila aman dan pindah ke tempat lebih tinggi.'),
      ('Gempa','Saat','Merunduk, lindungi kepala, dan berpegangan sampai guncangan berhenti.'),('Longsor','Saat','Menjauh dari arah luncuran dan cari tempat yang stabil.')`);
}
app.use('/*', serveStatic({ root: './public' }));
serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 8787) }, (i) => console.log(`http://localhost:${i.port}`));
