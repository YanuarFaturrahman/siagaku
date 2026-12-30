// Menu tambahan untuk admin. Memakai $, esc, api, say, head, PAGES, locs, pos, logs dari admin.html.
let data={routes:[],actions:[],locations:[],accounts:[]},quake=null,find='',current=null;
const HAZ=['Banjir','Gempa','Longsor'],isAdmin=()=>me.role==='admin';
const opt=a=>a.map(x=>Array.isArray(x)?x:[x,x]);
const locOpt=()=>locs.map(l=>[l.id,l.n]);
const lvOpt=()=>LV.map((l,i)=>[i,l]);
const badge=(t,c)=>`<span class="badge ${c}">${esc(t)}</span>`;
const tone={Buka:'ok',Aman:'ok',Siaga:'warn',Terhambat:'warn',Tutup:'bad',Ditutup:'bad',Tinggi:'bad',Sedang:'warn',Rendah:'ok'};
const tag=t=>badge(t,tone[t]||'');
const count=(a,id)=>a.filter(x=>x.location_id===id).length;
const ROLE={admin:'Admin',operator_bpbd:'Operator BPBD',warga:'Warga'};

// Definisi halaman tabel: kolom, isian formulir, dan alamat API
const RES={
 posko:{title:'Data Posko',sub:'Daftar posko pengungsian di seluruh wilayah.',add:'Tambah Posko',api:'shelters',rows:()=>pos,
  cols:[['Nama posko',s=>`<b>${esc(s.name)}</b>`],['Wilayah',s=>region(s.location_id)],['Status',s=>tag(s.status)],['Kapasitas',s=>+s.capacity],['Verifikasi',s=>esc(s.verified_at)+(stale(s)?' '+badge('lebih dari 24 jam','warn'):'')]],
  fields:()=>[['location_id','Wilayah',locOpt(),1],['name','Nama posko','text'],['status','Status',opt(['Buka','Siaga','Tutup'])],['capacity','Kapasitas (orang)','number']]},
 wilayah:{title:'Wilayah & Risiko',sub:'Data master wilayah dan tingkat bahayanya.',add:'Tambah Wilayah',api:'locations',rows:()=>data.locations,
  cols:[['Nama wilayah',l=>`<b>${esc(l.name)}</b>`],['Banjir',l=>tag(LV[l.flood])],['Gempa',l=>tag(LV[l.quake])],['Longsor',l=>tag(LV[l.slide])],['Posko',l=>count(pos,l.id)],['Jalur',l=>count(data.routes,l.id)]],
  fields:()=>[['name','Nama wilayah','text'],['flood','Bahaya banjir',lvOpt(),1],['quake','Bahaya gempa',lvOpt(),1],['slide','Bahaya longsor',lvOpt(),1]]},
 jalur:{title:'Jalur Evakuasi',sub:'Rute menuju titik kumpul. Tampil di halaman warga.',add:'Tambah Jalur',api:'routes',rows:()=>data.routes,
  cols:[['Nama jalur',r=>`<b>${esc(r.name)}</b>`],['Wilayah',r=>region(r.location_id)],['Titik kumpul',r=>esc(r.meeting_point)],['Panjang',r=>(+r.length_m).toLocaleString('id-ID')+' m'],['Kondisi',r=>tag(r.status)]],
  fields:()=>[['location_id','Wilayah',locOpt(),1],['name','Nama jalur','text'],['meeting_point','Titik kumpul','text'],['length_m','Panjang (meter)','number'],['status','Kondisi',opt(['Aman','Terhambat','Ditutup'])]]},
 tindakan:{title:'Aturan Tindakan',sub:'Panduan sebelum, saat, dan sesudah bencana. Tampil di halaman warga.',add:'Tambah Aturan',api:'actions',rows:()=>data.actions,
  cols:[['Bahaya',a=>`<b>${esc(a.hazard)}</b>`],['Tahap',a=>esc(a.phase)],['Instruksi',a=>esc(a.instruction)]],
  fields:()=>[['hazard','Bahaya',opt(HAZ)],['phase','Tahap',opt(['Sebelum','Saat','Sesudah'])],['instruction','Instruksi','textarea']]},
 akun:{title:'Manajemen Akun',sub:'Akun, peran, dan wilayah tugas.',add:'Tambah Akun',api:'accounts',rows:()=>data.accounts,
  cols:[['Email',u=>`<b>${esc(u.email)}</b>`],['Peran',u=>badge(ROLE[u.role],u.role==='admin'?'warn':'')],['Wilayah',u=>u.location_id?region(u.location_id):'Semua']],
  fields:u=>[['email','Email','email'],['role','Peran',Object.entries(ROLE)],['location_id','Wilayah tugas',[['','Semua wilayah'],...locOpt()],1],['password',u.id?'Kata sandi baru (kosongkan jika tetap)':'Kata sandi (min. 12 karakter)','password']]}
};
const resRows=r=>{const list=r.rows().filter(x=>JSON.stringify(Object.values(x)).concat(x.location_id?region(x.location_id):'').toLowerCase().includes(find));
 const btn=(a,id,i,l)=>`<button class="ic ${a}" data-act="${a}" data-id="${+id}" aria-label="${l}" title="${l}"><i class="bi bi-${i}" aria-hidden="true"></i></button>`;
 return table([...r.cols.map(c=>c[0]),'Aksi'],list.map(x=>tr([...r.cols.map(c=>c[1](x)),`<span class="acts">${btn('edit',x.id,'pencil','Ubah')}${btn('del',x.id,'trash','Hapus')}</span>`])))+`<p class="mu">${list.length} data</p>`};
const title=(t,s,btn='')=>`<div class="title"><div>${head(t,s)}</div>${btn}</div>`;
const resPage=k=>()=>{const r=RES[k];current=r;return title(r.title,r.sub,`<button class="pri" data-act="add">+ ${r.add}</button>`)+`<div class="row"><input id="find" placeholder="Cari…" aria-label="Cari" value="${esc(find)}">${k==='posko'?'<button data-act="csvposko">Ekspor CSV</button>':''}</div><div id="rows">${resRows(r)}</div>`};

function modal(html){const d=$('#dlg');d.innerHTML=html;d.showModal()}
function editor(x={}){const r=current;
 modal(`<form id="edit" data-id="${x.id||''}"><h3>${x.id?'Ubah data':r.add}</h3>${r.fields(x).map(([n,label,type,num])=>{const v=x[n]??'';
  const input=Array.isArray(type)?`<select name="${n}" ${num?'data-num':''}>${type.map(([a,b])=>`<option value="${esc(a)}" ${String(a)===String(v)?'selected':''}>${esc(b)}</option>`).join('')}</select>`
  :type==='textarea'?`<textarea name="${n}" rows="3" minlength="5" maxlength="300" required>${esc(v)}</textarea>`
  :`<input name="${n}" type="${type}" value="${type==='password'?'':esc(v)}" ${type==='number'?'data-num min="0" required':type==='password'?`autocomplete="new-password" minlength="12" ${x.id?'':'required'}`:'required'}>`;
  return `<label>${label}${input}</label>`}).join('')}<p class="err" role="alert"></p><div class="end"><button type="button" data-act="close">Batal</button><button class="pri">Simpan</button></div></form>`)}

const csvCell=v=>`"${String(v).replace(/^[=+@-]/,"'$&").replace(/"/g,'""')}"`;
function download(name,rows){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\n')],{type:'text/csv'}));a.download=name;a.click()}
function parseCsv(s){const out=[];let row=[],cell='',quoted=false;s=s.replace(/^\ufeff/,'');
 for(let i=0;i<s.length;i++){const c=s[i];
  if(quoted){if(c==='"'&&s[i+1]==='"'){cell+='"';i++}else if(c==='"')quoted=false;else cell+=c}
  else if(c==='"')quoted=true;else if(c===','||c===';'){row.push(cell);cell=''}
  else if(c==='\n'){row.push(cell);out.push(row);row=[];cell=''}else if(c!=='\r')cell+=c}
 if(cell||row.length){row.push(cell);out.push(row)}
 return out.filter(r=>r.some(v=>v.trim()))}
let pending=[];
function preview(text){const [,...lines]=parseCsv(text);
 pending=lines.map(([name='',wil='',status='',cap=''])=>{const l=locs.find(x=>x.n.toLowerCase()===wil.trim().toLowerCase());const n=Number(cap);
  const d={name:name.trim(),location_id:l?.id,status:status.trim(),capacity:n};
  d.error=d.name.length<3?'Nama terlalu pendek':!l?'Wilayah tidak dikenal':!['Buka','Siaga','Tutup'].includes(d.status)?'Status harus Buka, Siaga, atau Tutup':!cap.trim()||!Number.isInteger(n)||n<0||n>100000?'Kapasitas tidak valid':'';d.wil=wil;return d});
 const bad=pending.filter(d=>d.error).length;
 $('#preview').innerHTML=table(['Nama','Wilayah','Status','Kapasitas','Hasil cek'],pending.map(d=>tr([esc(d.name),esc(d.wil),esc(d.status),esc(d.capacity),d.error?badge(d.error,'bad'):badge('Siap','ok')])))+
  `<button class="pri" data-act="import" ${bad||!pending.length?'disabled':''}>Impor ${pending.length} posko</button> ${bad?`<span class="mu">Perbaiki ${bad} baris bermasalah dahulu.</span>`:''}`}

const summary=()=>locs.map(l=>{const a=pos.filter(s=>s.location_id===l.id);return [l.n,a.length,a.filter(s=>s.status==='Buka').length,a.filter(s=>s.status==='Buka').reduce((n,s)=>n+s.capacity,0),a.filter(stale).length,count(data.routes,l.id)]});
const SUM=['Wilayah','Posko','Buka','Kapasitas buka','Perlu verifikasi','Jalur'];
let logQ={text:'',action:''};
const logList=()=>logs.filter(x=>(!logQ.action||x.action===logQ.action)&&(x.user+x.action).toLowerCase().includes(logQ.text));
const logView=()=>table(['Waktu (UTC)','Pengguna','Aksi','Rincian'],logList().map(x=>tr([esc(x.at),esc(x.user),esc(x.action),`<button class="ic" data-act="detail" data-id="${+x.id}" title="Lihat rincian" aria-label="Lihat rincian"><i class="bi bi-eye" aria-hidden="true"></i></button>`])));

const extra={
 gempa:()=>{const g=quake?.data;return title('Info Gempa','Gempa terbaru dari BMKG.','<button data-act="quake">Muat ulang</button>')+(g?`<div class="stats">${[['#c81e46','Magnitudo',g.Magnitude],['#2456d6','Kedalaman',g.Kedalaman],['#047857','Tanggal',g.Tanggal],['#475569','Jam',g.Jam]].map(([c,l,v])=>`<div class="stat" style="background:${c}"><div><b>${esc(v)}</b>${l}</div></div>`).join('')}</div><div class="card"><h3>${esc(g.Wilayah)}</h3><p>${esc(g.Potensi)}</p><p class="mu">Koordinat ${esc(g.Coordinates)} · Sumber: BMKG</p></div>`:'<div class="card">Data BMKG belum tersedia. Periksa koneksi lalu muat ulang.</div>')},
 laporan:()=>title('Laporan','Rekap kesiapsiagaan per wilayah.','<span class="row"><button data-act="csvsum">Ekspor CSV</button><button class="pri" data-act="print">Cetak / PDF</button></span>')+table(SUM,summary().map(r=>tr(r.map(esc)))),
 impor:()=>title('Impor Data','Tambah banyak posko sekaligus dari berkas CSV.','<button data-act="template">Unduh templat</button>')+`<div class="card"><label>Berkas CSV (kolom: nama, wilayah, status, kapasitas)<input type="file" id="file" accept=".csv,text/csv"></label></div><div id="preview"></div>`,
 log:()=>title('Log Aktivitas','100 perubahan terakhir.','<button data-act="csvlog">Ekspor CSV</button>')+`<div class="row"><input id="logq" placeholder="Cari pengguna atau aksi" aria-label="Cari log" value="${esc(logQ.text)}"><select id="loga" aria-label="Saring aksi"><option value="">Semua aksi</option>${[...new Set(logs.map(x=>x.action))].map(a=>`<option ${a===logQ.action?'selected':''}>${esc(a)}</option>`).join('')}</select></div><div id="rows">${logView()}</div>`,
 sandi:()=>title('Akun & Kata Sandi','Ganti kata sandi akun Anda.')+`<form class="card narrow" id="pw"><p>Masuk sebagai <b>${esc(me.email)}</b></p><label>Kata sandi lama<input name="current" type="password" autocomplete="current-password" required></label><label>Kata sandi baru (min. 12 karakter)<input name="next" type="password" autocomplete="new-password" minlength="12" required></label><label>Ulangi kata sandi baru<input name="again" type="password" autocomplete="new-password" minlength="12" required></label><button class="pri">Simpan kata sandi</button></form>`
};

// Susun ulang menu. Operator tetap melihat halaman lamanya.
const base={...PAGES};Object.keys(PAGES).forEach(k=>delete PAGES[k]);
const adminOr=(k,fn)=>()=>isAdmin()?fn():base[k][2]();
Object.assign(PAGES,{
 dasbor:base.dasbor,
 posko:['KESIAPSIAGAAN','Data Posko',adminOr('posko',resPage('posko'))],
 verif:['KESIAPSIAGAAN','Verifikasi Cepat',base.verif[2]],
 jalur:['KESIAPSIAGAAN','Jalur Evakuasi',resPage('jalur'),1],
 gempa:['KESIAPSIAGAAN','Info Gempa',extra.gempa,1],
 wilayah:['DATA MASTER','Wilayah & Risiko',adminOr('wilayah',resPage('wilayah'))],
 tindakan:['DATA MASTER','Aturan Tindakan',resPage('tindakan'),1],
 impor:['DATA MASTER','Impor Data',extra.impor,1],
 laporan:['ADMINISTRASI','Laporan',extra.laporan,1],
 akun:['ADMINISTRASI','Manajemen Akun',resPage('akun'),1],
 log:['ADMINISTRASI','Log Aktivitas',extra.log,1],
 sandi:['AKUN','Akun & Kata Sandi',extra.sandi,1]});

async function loadAdmin(){if(!isAdmin())return;
 const keys=Object.keys(data),all=await Promise.all(keys.map(k=>api('/api/admin/'+k)));keys.forEach((k,i)=>data[k]=all[i])}
const loadQuake=async()=>{quake=await api('/api/quake');if(key()==='gempa')render()};
let timer;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>t.classList.remove('show'),2500)}
const reload=m=>load().then(()=>toast(m));

document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act,id=+b.dataset.id;
 if(a==='add')editor();
 if(a==='edit')editor(current.rows().find(x=>x.id===id));
 if(a==='close')$('#dlg').close();
 if(a==='del')modal(`<h3>Hapus data ini?</h3><p class="mu">Tindakan ini tidak dapat dibatalkan.</p><p class="err" role="alert"></p><div class="end"><button data-act="close">Batal</button><button class="danger" data-act="confirm" data-id="${id}">Hapus</button></div>`);
 if(a==='confirm')api(`/api/admin/${current.api}/${id}`,'DELETE').then(()=>{$('#dlg').close();return reload('Data dihapus')}).catch(x=>$('#dlg .err').textContent=x.message);
 if(a==='detail'){const x=logs.find(l=>l.id===id);let d=x.detail;try{d=JSON.stringify(JSON.parse(d),null,2)}catch{}modal(`<h3>${esc(x.action)}</h3><p class="mu">${esc(x.user)} · ${esc(x.at)} UTC</p><pre>${esc(d)}</pre><div class="end"><button data-act="close">Tutup</button></div>`)}
 if(a==='print')print();
 if(a==='quake')loadQuake().then(()=>toast('Diperbarui')).catch(say);
 if(a==='csvsum')download('laporan.csv',[SUM,...summary()]);
 if(a==='csvlog')download('log.csv',[['Waktu','Pengguna','Aksi'],...logList().map(x=>[x.at,x.user,x.action])]);
 if(a==='csvposko')download('posko.csv',[['Posko','Wilayah','Status','Kapasitas','Verifikasi'],...pos.map(s=>[s.name,locs.find(l=>l.id===s.location_id)?.n,s.status,s.capacity,s.verified_at])]);
 if(a==='template')download('templat-posko.csv',[['nama','wilayah','status','kapasitas'],['Balai Warga Contoh',locs[0].n,'Buka',100]]);
 if(a==='import'){b.disabled=true;api('/api/admin/import','POST',pending.map(({name,location_id,status,capacity})=>({name,location_id,status,capacity}))).then(r=>{location.hash='posko';return reload(r.count+' posko diimpor')}).catch(say)}});
document.addEventListener('input',e=>{if(e.target.id==='find'){find=e.target.value.toLowerCase();$('#rows').innerHTML=resRows(current)}
 if(e.target.id==='logq'){logQ.text=e.target.value.toLowerCase();$('#rows').innerHTML=logView()}});
document.addEventListener('change',e=>{if(e.target.id==='loga'){logQ.action=e.target.value;$('#rows').innerHTML=logView()}
 if(e.target.id==='file'&&e.target.files[0])e.target.files[0].text().then(preview).catch(say)});
document.addEventListener('submit',e=>{const f=e.target;
 if(f.id==='edit'){e.preventDefault();const d=Object.fromEntries(new FormData(f)),id=f.dataset.id;
  f.querySelectorAll('[data-num]').forEach(i=>d[i.name]=i.value===''?null:+i.value);
  api(`/api/admin/${current.api}${id?'/'+id:''}`,id?'PUT':'POST',d).then(()=>{$('#dlg').close();return reload('Tersimpan')}).catch(x=>f.querySelector('.err').textContent=x.message)}
 if(f.id==='pw'){e.preventDefault();const d=Object.fromEntries(new FormData(f));
  if(d.next!==d.again)return toast('Ulangan kata sandi tidak sama');
  api('/api/admin/password','POST',{current:d.current,next:d.next}).then(()=>{f.reset();toast('Kata sandi diganti')}).catch(x=>toast(x.message))}});
addEventListener('hashchange',()=>{find='';$('.body').scrollTop=0;if(key()==='gempa')loadQuake().catch(say)});
load().then(()=>key()==='gempa'&&loadQuake()).catch(e=>{say(e);$('#view').innerHTML=''});
