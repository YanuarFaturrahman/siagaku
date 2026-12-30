// Halaman warga
const $=s=>document.querySelector(s),root=document.documentElement,esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},put=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
try{root.classList.toggle('light',localStorage.getItem('theme')==='light')}catch{}
$('#theme').onclick=()=>{const l=root.classList.toggle('light');try{localStorage.setItem('theme',l?'light':'dark')}catch{}};
$('#date').textContent=new Date().toLocaleDateString('id-ID',{dateStyle:'full'});

const H=['Banjir','Gempa','Longsor'],HI=['water','activity','triangle'],LV=['Belum ada data','Rendah','Sedang','Tinggi'],LC=['#475569','#047857','#a16207','#be123c'];
const PH=['Sebelum','Saat','Sesudah'];
const ACT=[
 [['Simpan dokumen dalam wadah kedap air di tempat tinggi.','Kenali rute ke titik kumpul.'],['Mengungsi ke tempat tinggi.','Jangan berjalan atau berkendara menerobos arus.','Matikan listrik hanya bila Anda kering dan aman.'],['Pulang setelah dinyatakan boleh.','Periksa listrik sebelum menyalakannya.','Jangan pakai air tercemar.']],
 [['Kaitkan lemari ke dinding.','Tentukan tempat berlindung di tiap ruangan.'],['Merunduk, lindungi kepala, dan bertahan.','Jangan lari saat guncangan.','Di pantai, bila gempa kuat atau lama, segera ke tempat tinggi setelah guncangan berhenti.'],['Waspadai gempa susulan.','Keluar dengan hati-hati.','Jauhi bangunan retak.']],
 [['Periksa retakan tanah dan pohon miring.','Sepakati tanda kapan keluarga harus pergi.'],['Saat hujan lama atau terdengar gemuruh, segera menjauh.','Bergerak ke samping dari jalur longsoran.'],['Jangan mendekati area longsor.','Waspadai longsor susulan.']]];
const ITEMS={'Tas siaga':['Air minum dan makanan untuk 3 hari','Senter, baterai, peluit','Kotak P3K','Salinan dokumen penting','Daftar nomor keluarga'],'Balita':['Popok, susu, dan makanan balita'],'Lansia':['Obat rutin dan pendamping evakuasi'],'Difabel':['Alat bantu dan pendamping evakuasi'],'Hewan peliharaan':['Pakan dan kandang angkut']};
const CALLS=[['112','Panggilan Darurat','telephone'],['119','Ambulans','heart-pulse'],['113','Pemadam Kebakaran','fire'],['110','Polisi','shield'],['115','Basarnas (pencarian dan pertolongan)','life-preserver'],['117','BNPB (kebencanaan)','exclamation-triangle']];
const QUIZ=[
 ['Saat gempa terjadi dan Anda di dalam ruangan, apa yang dilakukan?',['Lari keluar secepatnya','Merunduk, lindungi kepala, bertahan','Berdiri di dekat jendela'],1,'Lari saat guncangan berisiko jatuh atau tertimpa.'],
 ['Jalan menuju posko tergenang dan berarus. Pilihan Anda?',['Terobos dengan motor','Berjalan sambil berpegangan','Cari jalur lain atau tempat tinggi'],2,'Jangan menerobos arus, baik berjalan maupun berkendara.'],
 ['Kapan listrik rumah boleh dimatikan saat banjir?',['Hanya bila Anda kering dan aman','Kapan saja, walau berdiri di air','Tidak perlu dimatikan'],0,'Menyentuh panel listrik dalam keadaan basah berbahaya.'],
 ['Terdengar gemuruh dari lereng saat hujan lama. Apa tindakannya?',['Keluar untuk melihat','Menjauh ke samping dari jalur longsor','Menunggu di rumah sampai reda'],1,'Segera menjauh ke samping dari jalur longsoran.'],
 ['Di pantai, gempa terasa kuat dan lama. Setelah berhenti?',['Menunggu sirene','Melihat air laut','Segera ke tempat tinggi'],2,'Guncangan kuat atau lama adalah tanda untuk segera mengungsi.']];

let LOC=[],GUIDE={routes:[],actions:[]},me=null,quake,msg='';
let sel=get('loc',0),done=get('done',[]),fam=get('fam',[]),plan=get('plan',{meet:'',alt:'',contacts:[]}),logistik=get('logistik',{orang:4,hari:3}),best=get('quizBest',0);
let tab=0,emergency=null,steps=[],filter='Semua',find='',quiz={i:0,score:0,pick:null};

const cur=()=>LOC[sel]||LOC[0],head=(t,s)=>`<h1>${t}</h1><p class="mu">${s}</p>`,card=(t,b,c='')=>`<div class="card ${c}"><h3>${t}</h3>${b}</div>`;
const icon=n=>`<i class="bi bi-${n}" aria-hidden="true"></i>`;
const pick=()=>`<div class="card pickbar"><label>${icon('geo-alt')} Lokasi <select id="loc">${LOC.map((l,i)=>`<option value="${i}" ${l===cur()?'selected':''}>${esc(l.n)}</option>`).join('')}</select></label><button class="pri" id="gps">Pakai lokasi saya</button><span class="mu" role="status">${esc(msg)}</span></div>`;
const items=()=>Object.keys(ITEMS).filter(k=>k==='Tas siaga'||fam.includes(k)).flatMap(k=>ITEMS[k]);
const score=()=>{const a=items(),bag=a.filter(x=>done.includes(x)).length/a.length,p=[plan.meet,plan.alt,plan.contacts.length].filter(Boolean).length/3,q=best/QUIZ.length;return {bag,p,q,all:Math.round((bag*.5+p*.3+q*.2)*100)}};
const ring=(v,label)=>`<div class="ring" style="--v:${v}" role="img" aria-label="${label} ${v} persen"><b>${v}%</b></div>`;
const meter=(label,v)=>`<div class="meter"><span>${label}</span><progress max="100" value="${Math.round(v*100)}" aria-label="${label}"></progress><b>${Math.round(v*100)}%</b></div>`;
const hazards=()=>`<div class="stats">${H.map((n,i)=>`<button class="stat" data-haz="${i}" style="background:${LC[cur().h[i]]}">${icon(HI[i])}<span>${n}<b>${LV[cur().h[i]]}</b><small>Lihat panduan</small></span></button>`).join('')}</div>`;
const routes=()=>GUIDE.routes.filter(r=>r.location_id===cur().id);
const quakeBody=()=>{const g=quake?.data;return g?`<p class="big">M ${esc(g.Magnitude)}</p><p><b>${esc(g.Wilayah)}</b></p><p class="mu">${esc(g.Tanggal)} ${esc(g.Jam)} · kedalaman ${esc(g.Kedalaman)}</p><p>${esc(g.Potensi)}</p>`:quake===undefined?'<p class="mu">Memuat…</p>':'<p class="mu">Belum tersedia. Cek <a href="https://www.bmkg.go.id" target="_blank" rel="noopener">bmkg.go.id</a>.</p>'};

const PAGES={
 beranda:['UTAMA','Beranda','house',()=>{const s=score(),h=new Date().getHours();return `<div class="ban"><h1>Selamat ${h<11?'pagi':h<15?'siang':h<18?'sore':'malam'}</h1><p>Siap sebelum bencana. Kenali bahaya di sekitar, lalu kerjakan langkahnya.</p><a class="btn pri" href="#darurat">${icon('exclamation-octagon')} Mode darurat</a></div>`+pick()+hazards()+
  `<div class="cols">`+card('Skor kesiapan Anda',`<div class="flex">${ring(s.all,'Skor kesiapan')}<div class="grow">${meter('Tas siaga',s.bag)}${meter('Rencana keluarga',s.p)}${meter('Kuis',s.q)}</div></div>`)+card('Gempa terbaru',quakeBody()+'<a href="#gempa">Selengkapnya →</a>')+`</div><div class="tiles">`+
  [['daftar','backpack','Isi tas siaga'],['keluarga','people','Susun rencana keluarga'],['jalur','signpost-split','Lihat jalur evakuasi'],['posko','house-check','Cari posko'],['kuis','patch-question','Uji pengetahuan']].map(([k,i,t])=>`<a class="tile" href="#${k}">${icon(i)}<span>${t}</span></a>`).join('')+'</div>'}],
 cek:['UTAMA','Cek Risiko','shield-exclamation',()=>head('Cek Risiko','Tekan kartu bahaya untuk membuka panduannya.')+pick()+hazards()+card('Perbandingan tingkat bahaya',H.map((n,i)=>`<div class="meter"><span>${n}</span><span class="track"><i style="width:${cur().h[i]/3*100}%;background:${LC[cur().h[i]]}"></i></span><b>${LV[cur().h[i]]}</b></div>`).join(''))+(cur().h.includes(0)?'<p class="mu">Data yang belum ada bukan berarti aman.</p>':'')+`<button data-do="copy">${icon('clipboard')} Salin ringkasan</button> <span id="copied" class="mu" role="status"></span><textarea id="txt" hidden readonly rows="8" style="width:100%" aria-label="Ringkasan risiko"></textarea>`],
 rencana:['KESIAPSIAGAAN','Rencana Tindakan','list-check',()=>head('Rencana Tindakan',esc(cur().n))+`<div class="tabs" role="tablist">${H.map((n,i)=>`<button role="tab" aria-selected="${i===tab}" data-tab="${i}">${icon(HI[i])} ${n}</button>`).join('')}</div><div class="cols three">${PH.map((p,j)=>card(p+(j===1?' terjadi':''),'<ul>'+ACT[tab][j].concat(GUIDE.actions.filter(a=>a.hazard===H[tab]&&a.phase===p&&!ACT[tab][j].includes(a.instruction)).map(a=>a.instruction)).map(t=>`<li>${esc(t)}</li>`).join('')+'</ul>')).join('')}</div><button data-do="print">${icon('printer')} Cetak / simpan PDF</button>`],
 daftar:['KESIAPSIAGAAN','Daftar Persiapan','backpack',()=>{const all=items(),n=all.filter(x=>done.includes(x)).length;const box=(k,v,a)=>`<label class="c"><input type="checkbox" data-k="${k}" value="${v}" ${a.includes(v)?'checked':''}>${v}</label>`;
  return head('Daftar Persiapan','Tersimpan di perangkat ini.')+card('Anggota rumah',`<div class="chips">${Object.keys(ITEMS).slice(1).map(k=>box('fam',k,fam)).join('')}</div>`)+card(`${n} dari ${all.length} siap`,`<div class="flex">${ring(Math.round(n/all.length*100),'Tas siaga')}<div class="grow">${all.map(x=>box('done',x,done)).join('')}</div></div>`)+'<button data-do="reset">Kosongkan centang</button>'}],
 keluarga:['KESIAPSIAGAAN','Rencana Keluarga','people',()=>head('Rencana Keluarga','Sepakati bersama. Hanya tersimpan di perangkat ini.')+`<div class="cols">`+card('Titik kumpul',`<form id="meet"><label>Titik kumpul utama<input name="meet" value="${esc(plan.meet)}" maxlength="100" placeholder="Mis. lapangan dekat rumah"></label><label>Titik kumpul cadangan<input name="alt" value="${esc(plan.alt)}" maxlength="100"></label><button class="pri">Simpan</button></form>`)+card('Kontak keluarga',`<form id="contact" class="row"><input name="name" placeholder="Nama" aria-label="Nama kontak" maxlength="50" required><input name="phone" type="tel" placeholder="Nomor HP" aria-label="Nomor HP" pattern="[0-9+ \\-]{3,20}" required><button class="pri">Tambah</button></form>${plan.contacts.map((c,i)=>`<div class="line"><span><b>${esc(c.name)}</b><br><a href="tel:${esc(c.phone.replace(/[^0-9+]/g,''))}">${esc(c.phone)}</a></span><button data-del="${i}" aria-label="Hapus ${esc(c.name)}">${icon('trash')}</button></div>`).join('')||'<p class="mu">Belum ada kontak.</p>'}`)+'</div><button data-do="print">Cetak kartu keluarga</button>'],
 logistik:['KESIAPSIAGAAN','Hitung Logistik','calculator',()=>head('Hitung Kebutuhan Logistik','Perkiraan persediaan untuk keluarga Anda.')+card('Keluarga Anda',[['orang','Jumlah orang',1,20],['hari','Lama persediaan (hari)',1,14]].map(([k,l,a,b])=>`<label>${l}: <b id="o-${k}">${logistik[k]}</b><input type="range" data-r="${k}" min="${a}" max="${b}" value="${logistik[k]}"></label>`).join(''))+`<div id="need">${need()}</div>`],
 posko:['LOKASI','Posko','house-check',()=>head('Posko',esc(cur().n)+' · data contoh')+pick()+`<div class="row"><input id="find" placeholder="Cari nama posko" aria-label="Cari posko" value="${esc(find)}">${['Semua','Buka','Siaga'].map(x=>`<button data-f="${x}" aria-pressed="${x===filter}">${x}</button>`).join('')}</div><div id="list" class="cols">${shelterList()}</div>`],
 jalur:['LOKASI','Jalur Evakuasi','signpost-split',()=>head('Jalur Evakuasi',esc(cur().n)+' · data contoh')+pick()+`<div class="cols">${routes().map(r=>card(esc(r.name),`<p><span class="badge ${r.status==='Aman'?'ok':r.status==='Ditutup'?'bad':'warn'}">${esc(r.status)}</span></p><div class="path">${icon('geo')}<span>Lokasi Anda</span><i></i>${icon('flag')}<span>${esc(r.meeting_point)}</span></div><p class="mu">Sekitar ${(+r.length_m).toLocaleString('id-ID')} m · perkiraan ${Math.max(1,Math.round(r.length_m/60))} menit berjalan</p>${r.status==='Ditutup'?'<p><b>Jangan gunakan jalur ini.</b></p>':''}`)).join('')||card('Belum ada jalur','Tanyakan jalur dan titik kumpul ke RT/RW atau BPBD setempat.')}</div>`],
 darurat:['SAAT DARURAT','Mode Darurat','exclamation-octagon',()=>{if(emergency===null)return head('Mode Darurat','Pilih kejadian yang sedang berlangsung.')+`<div class="stats">${H.map((n,i)=>`<button class="stat big-btn" data-em="${i}" style="background:#be123c">${icon(HI[i])}<span><b>${n}</b></span></button>`).join('')}</div><a class="btn pri" href="tel:112">${icon('telephone')} Telepon 112</a> <button data-do="whistle">${icon('volume-up')} Bunyikan peluit</button>`;
  const list=ACT[emergency][1].concat(GUIDE.actions.filter(a=>a.hazard===H[emergency]&&a.phase==='Saat'&&!ACT[emergency][1].includes(a.instruction)).map(a=>a.instruction));
  return head(H[emergency]+': lakukan sekarang','Tekan langkah yang sudah dikerjakan.')+list.map((t,i)=>`<button class="step ${steps.includes(i)?'done':''}" data-step="${i}" aria-pressed="${steps.includes(i)}"><b>${steps.includes(i)?'✓':i+1}</b><span>${esc(t)}</span></button>`).join('')+`<div class="row"><a class="btn pri" href="tel:112">${icon('telephone')} Telepon 112</a><button data-do="whistle">${icon('volume-up')} Bunyikan peluit</button><button data-do="back">Ganti kejadian</button></div>`}],
 kontak:['SAAT DARURAT','Kontak Darurat','telephone',()=>head('Kontak Darurat','Tekan untuk menelepon. Ketersediaan layanan bisa berbeda tiap daerah.')+`<div class="tiles">${CALLS.map(([n,l,i])=>`<a class="tile" href="tel:${n}">${icon(i)}<b>${n}</b><span>${l}</span></a>`).join('')}</div>`],
 kuis:['BELAJAR','Kuis Siaga','patch-question',()=>{if(quiz.i>=QUIZ.length)return head('Kuis Siaga','Selesai.')+card('Hasil Anda',`<div class="flex">${ring(Math.round(quiz.score/QUIZ.length*100),'Nilai')}<div><p><b>${quiz.score} dari ${QUIZ.length}</b> benar</p><p class="mu">Nilai terbaik: ${best} dari ${QUIZ.length}</p><button class="pri" data-do="again">Ulangi</button></div></div>`);
  const [q,o,a,why]=QUIZ[quiz.i],p=quiz.pick;return head('Kuis Siaga',`Soal ${quiz.i+1} dari ${QUIZ.length}`)+card(q,o.map((t,i)=>`<button class="opt ${p===null?'':i===a?'right':i===p?'wrong':''}" data-ans="${i}" ${p===null?'':'disabled'}>${esc(t)}${p===null?'':i===a?' ✓':i===p?' ✗':''}</button>`).join('')+(p===null?'':`<p role="status"><b>${p===a?'Benar.':'Belum tepat.'}</b> ${why}</p><button class="pri" data-do="next">Lanjut</button>`))}],
 gempa:['INFORMASI','Gempa Terbaru','activity',()=>head('Gempa Terbaru','Sumber: BMKG.')+card('Informasi terakhir',quakeBody())+'<button data-do="quake">Muat ulang</button>'],
 tentang:['INFORMASI','Tentang','info-circle',()=>head('Tentang SiagaKu','Bukan kanal peringatan resmi dan tidak memprediksi gempa.')+card('Sumber dan batasan','Daftar lokasi, posko, dan jalur adalah contoh. Teks panduan dan kuis masih draf dan perlu ditinjau BPBD atau ahli. Rujukan resmi: <a href="https://inarisk.bnpb.go.id" target="_blank" rel="noopener">InaRISK</a> dan <a href="https://www.bmkg.go.id" target="_blank" rel="noopener">BMKG</a>.')+'<a href="/tentang.html">Halaman tentang aplikasi →</a>']};

function need(){const n=logistik.orang*logistik.hari;return `<div class="stats">${[['#2456d6','droplet',n*3+' L','Air minum'],['#047857','egg-fried',n*3+'','Porsi makan'],['#a16207','battery-half',Math.ceil(logistik.orang/2)+'','Senter']].map(([c,i,v,l])=>`<div class="stat" style="background:${c}">${icon(i)}<span><b>${v}</b>${l}</span></div>`).join('')}</div><p class="mu">Perkiraan kasar: 3 liter air dan 3 porsi makan per orang per hari, 1 senter per 2 orang. Sesuaikan untuk balita, lansia, dan kondisi khusus.</p>`}
function shelterList(){const a=cur().p.filter(x=>(filter==='Semua'||x[1]===filter)&&x[0].toLowerCase().includes(find.toLowerCase()));
 return a.map(x=>card(esc(x[0]),`<p><span class="badge ${x[1]==='Buka'?'ok':'warn'}">${esc(x[1])}</span> · kapasitas <b>${+x[3]}</b> orang</p><p class="mu">Diperbarui ${esc(x[2])}</p>`)).join('')||card('Tidak ada posko yang cocok','Tanyakan titik kumpul ke RT/RW atau BPBD setempat.')}
function copySummary(){const h=cur().h;
 const t=[`SiagaKu: ${cur().n}`,...H.map((n,i)=>`${n}: ${LV[h[i]]}`+(h[i]?` - ${ACT[i][0][0]}`:'')),...(h.includes(0)?['Data yang belum ada bukan berarti aman.']:[]),'Darurat: 112'].join('\n');
 const manual=()=>{const a=$('#txt');a.hidden=false;a.value=t;a.select();$('#copied').textContent='Salin teks di bawah ini.'};
 navigator.clipboard?navigator.clipboard.writeText(t).then(()=>$('#copied').textContent='Tersalin',manual):manual()}
function whistle(){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;const c=new A(),o=c.createOscillator(),g=c.createGain();o.frequency.value=3000;g.gain.value=0;o.connect(g).connect(c.destination);let t=c.currentTime;
 for(const d of [1,1,1,3,3,3,1,1,1]){g.gain.setValueAtTime(.5,t);t+=d*.15;g.gain.setValueAtTime(0,t);t+=.15}o.start();o.stop(t);o.onended=()=>c.close()}

const key=()=>PAGES[location.hash.slice(1)]?location.hash.slice(1):'beranda';
function render(){const k=key();let g='';
 $('#menu').innerHTML='<div class="logo"><img src="logo.svg" alt="" width="36" height="36"><span>Siaga<em>Ku</em></span></div>'+Object.entries(PAGES).map(([id,p])=>{const h=p[0]!==g?`<small>${g=p[0]}</small>`:'';return h+`<a href="#${id}" class="${id===k?'on':''}" ${id===k?'aria-current="page"':''}>${icon(p[2])}${p[1]}</a>`}).join('')+(me&&me.role!=='warga'?`<small>PETUGAS</small><a href="/admin.html">${icon('speedometer2')}Panel petugas</a>`:'');
 $('#view').innerHTML=PAGES[k][3]();
 document.querySelectorAll('#bar a').forEach(a=>a.classList.toggle('on',a.hash==='#'+k))}
const nav=open=>{document.body.classList.toggle('nav',open);$('#burger').setAttribute('aria-expanded',open)};
$('#burger').onclick=$('#more').onclick=()=>nav(!document.body.classList.contains('nav'));
$('#shade').onclick=()=>nav(false);
$('#menu').addEventListener('click',e=>{if(e.target.closest('a'))nav(false)});
addEventListener('keydown',e=>{if(e.key==='Escape')nav(false)});
const loadQuake=()=>fetch('/api/quake').then(r=>r.json()).then(q=>quake=q).catch(()=>quake=null).then(()=>{if(['beranda','gempa'].includes(key()))render()});
function gps(){const fail=t=>{msg=t;render()};if(!navigator.geolocation)return fail('GPS tidak tersedia');msg='Mencari lokasi…';render();
 navigator.geolocation.getCurrentPosition(async p=>{try{const r=await fetch('/api/risk',{method:'POST',headers:{'x-requested-with':'fetch','content-type':'application/json'},body:JSON.stringify({lat:p.coords.latitude,lon:p.coords.longitude})}),j=await r.json();if(!r.ok)throw Error(j.error);LOC=LOC.filter(l=>!l.gps);LOC.push({n:'Lokasi saya (InaRISK)',h:j.h,p:[],gps:1});sel=LOC.length-1;msg='Perkiraan wilayah, sambungan belum teruji';render()}catch(x){fail(x.message)}},()=>fail('Izin lokasi ditolak'))}

$('#view').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(b.id==='gps')return gps();
 if(d.haz){tab=+d.haz;return location.hash='rencana'}
 if(d.tab)tab=+d.tab;
 else if(d.f)filter=d.f;
 else if(d.em){emergency=+d.em;steps=[]}
 else if(d.step){const i=+d.step;steps=steps.includes(i)?steps.filter(x=>x!==i):[...steps,i]}
 else if(d.del){plan.contacts.splice(+d.del,1);put('plan',plan)}
 else if(d.ans){quiz.pick=+d.ans;if(quiz.pick===QUIZ[quiz.i][2])quiz.score++}
 else if(d.do==='next'){quiz.i++;quiz.pick=null;if(quiz.i>=QUIZ.length&&quiz.score>best){best=quiz.score;put('quizBest',best)}}
 else if(d.do==='again')quiz={i:0,score:0,pick:null};
 else if(d.do==='back')emergency=null;
 else if(d.do==='reset'){done=[];put('done',done)}
 else if(d.do==='print')return print();
 else if(d.do==='whistle')return whistle();
 else if(d.do==='copy')return copySummary();
 else if(d.do==='quake'){quake=undefined;render();return loadQuake()}
 else return;
 render()});
$('#view').addEventListener('change',e=>{if(e.target.id==='loc'){sel=+e.target.value;put('loc',sel);return render()}
 const k=e.target.dataset.k;if(!k)return;let a=k==='fam'?fam:done;a=e.target.checked?[...a,e.target.value]:a.filter(x=>x!==e.target.value);k==='fam'?fam=a:done=a;put(k,a);render()});
$('#view').addEventListener('input',e=>{const r=e.target.dataset.r;
 if(r){logistik[r]=+e.target.value;put('logistik',logistik);$('#o-'+r).textContent=logistik[r];$('#need').innerHTML=need()}
 if(e.target.id==='find'){find=e.target.value;$('#list').innerHTML=shelterList()}});
$('#view').addEventListener('submit',e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));
 if(e.target.id==='meet'){plan.meet=d.meet.trim();plan.alt=d.alt.trim()}
 if(e.target.id==='contact')plan.contacts.push({name:d.name.trim(),phone:d.phone.trim()});
 put('plan',plan);render()});
$('#out').onclick=()=>fetch('/api/admin/logout',{method:'POST',headers:{'x-requested-with':'fetch'}}).then(()=>location.replace('/login.html'));
addEventListener('hashchange',()=>{nav(false);$('.body').scrollTop=0;scrollTo(0,0);LOC.length&&render()});

Promise.all([fetch('/api/admin/me'),fetch('/api/locations'),fetch('/api/guide')]).then(async([u,l,g])=>{
 if(u.status===401)return location.replace('/login.html');
 me=await u.json();LOC=await l.json();GUIDE=await g.json();$('#who').textContent=me.email;$('#av').textContent=me.email.slice(0,2).toUpperCase();render();loadQuake()
}).catch(()=>$('#view').textContent='Data tidak dapat dimuat. Darurat: 112');
