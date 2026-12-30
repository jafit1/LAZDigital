/* ============ STATE & HELPER ============ */
var TOKEN = localStorage.getItem('laz_token') || '';
var ME=null, SETTINGS={}, PERM_META={modules:[],actions:[]}, CACHE={};
var BULAN=['','Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
/* Ikon unggah kecil untuk kotak pilih berkas — sengaja inline supaya tidak
   ada permintaan berkas tambahan dan warnanya ikut tema lewat currentColor. */
var IKON_UNGGAH = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 9l5-5 5 5"/><path d="M12 4v12"/></svg>';
/* Pemuat sebaris di dalam halaman. Bentuknya sama persis dengan layar muat
   pembuka — dulu keduanya berbeda (lima kotak di sini, tulisan beriak di
   sana), dan dua penanda "sedang memuat" yang berlainan di satu aplikasi
   membuat orang mengira keduanya menandakan hal yang berbeda. */
/* Loader sebaris di konten: logo diam. Loading yang BERGERAK hanya
   motion graphic pada selubung sibuk/boot (LZLogo.muat/muatKecil) —
   dua animasi bersamaan terbaca sebagai loading ganda (14 Des 2026). */
var BOXES_SPINNER = '<div class="loader-wrap">' + (window.LZLogo ? '<span class="lz-logo-svg lz-logo-statis" aria-hidden="true">' + LZLogo.svg() + '</span>' : '') + '</div>';

/* "INGAT SAYA" TANPA MENYIMPAN SANDI.
   Dulu yang disimpan di sini adalah username DAN sandi asli (laz_creds, cuma
   dibungkus base64), lalu dikirim ulang tiap sesi 12 jam habis. Siapa pun
   yang membuka DevTools di komputer bersama, atau satu skrip lewat celah XSS,
   bisa membaca sandinya, dan sandi itu tidak bisa dicabut dari server.
   Sekarang yang disimpan hanya token ingat dari server (laz_ingat): acak,
   berlaku 30 hari, bisa dicabut, dan mati sendiri saat sandi diganti.
   Username disimpan terpisah (laz_user) hanya untuk mengisi kotak masuk.
   Dijaga oleh tools/test_ingat_saya.js dan tools/test_ingat_saya_ui.js. */
function getIngat(){ try{ return localStorage.getItem('laz_ingat')||''; }catch(e){ return ''; } }
function setIngat(t){ try{ if(t) localStorage.setItem('laz_ingat',t); else localStorage.removeItem('laz_ingat'); }catch(e){} }
function lupakanIngat(){ setIngat(''); hapusCredsWarisan(); }
/* Sandi warisan dibaca SEKALI untuk ditukar dengan token ingat, lalu
   langsung dihapus sebelum permintaannya berangkat, apa pun hasilnya. Tanpa
   penukaran ini, semua amil yang mencentang "Ingat saya" terlempar ke layar
   masuk pada hari pembaruan naik. */
function _credsWarisan(){ try{ var s=localStorage.getItem('laz_creds'); if(!s) return null; try{ return JSON.parse(decodeURIComponent(escape(atob(s)))); }catch(e){ return JSON.parse(atob(s)); } }catch(e){ return null; } }
function hapusCredsWarisan(){ try{ localStorage.removeItem('laz_creds'); }catch(e){} }
function punyaIngat(){ return !!getIngat() || !!_credsWarisan(); }
var _reloginPromise=null;
/* true hanya kalau server MENOLAK token ingat dengan tegas (ok:false).
   Dibedakan dari gagal jaringan karena akibatnya bertolak belakang: yang
   ditolak harus keluar, yang terputus cukup diberi tahu. Tanpa pembedaan ini,
   permintaan yang putus saat halaman dimuat ulang (atau sinyal HP yang hilang
   sedetik) berujung pada doLogout(), dan doLogout() mencabut token ingat di
   server. Uji tools/test_ingat_saya_ui.js menangkapnya: 2 dari 6 percobaan
   berakhir di layar masuk dengan token yang sudah dicabut. */
var _reloginDitolak=false;
function reloginSilently(){
  if(_reloginPromise) return _reloginPromise;
  _reloginDitolak=false;
  var ti=getIngat(), badan=null;
  if(ti){ badan={fn:'loginIngat',args:[ti]}; }
  else {
    var lama=_credsWarisan(); hapusCredsWarisan();
    if(!lama||!lama.u||!lama.p) return Promise.resolve(false);
    try{ localStorage.setItem('laz_user',lama.u); }catch(e){}
    badan={fn:'login',args:[lama.u,lama.p,true]};
  }
  _reloginPromise = fetch('/api/rpc',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(badan)})
    .then(function(r){return r.json();})
    .then(function(j){ var r=j&&j.result;
      if(r&&r.ok&&r.token){ TOKEN=r.token; localStorage.setItem('laz_token',TOKEN); ME=r.user; if(r.ingat) setIngat(r.ingat); return true; }
      /* Hanya penolakan yang tegas (ok:false) yang membuang token ingat.
         Galat jaringan atau basis data sibuk bukan alasan melupakan orang. */
      if(r&&r.ok===false){ _reloginDitolak=true; if(ti) setIngat(''); }
      return false; })
    .catch(function(){ return false; });
  _reloginPromise.finally(function(){ setTimeout(function(){ _reloginPromise=null; },0); });
  return _reloginPromise;
}
/* Daftar besar diminta dalam bentuk padat (nama kolom sekali, baris sebagai larik): 15.000
   baris Penghimpunan 7,72 MB menjadi 3,78 MB, di bawah batas respons Vercel 4,5 MB. Nama
   fungsinya tetap sama; servernya yang mengalihkan (api/rpc.js, engine.FN_PADAT). Jawaban
   yang sudah berupa larik (server lama, tiruan server di uji) dilewatkan apa adanya. */
var _FN_PADAT={apiListPenghimpunan:1,apiListPentasyarufan:1};
function _bongkarPadat(h){
  if(!h || !Array.isArray(h.kolom) || !Array.isArray(h.baris)) return h;
  var k=h.kolom, n=k.length, b=h.baris, out=new Array(b.length);
  for(var i=0;i<b.length;i++){
    var r=b[i], o={};
    for(var c=0;c<n;c++){ var v=r[c]; o[k[c]]=(v===undefined?'':v); }
    out[i]=o;
  }
  return out;
}
function gas(fn){ return function(){ var a=[].slice.call(arguments); return _rpcCall(fn,a,false); }; }
function _rpcCall(fn,args,retried){
  __barShow();
  return fetch('/api/rpc',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(_FN_PADAT[fn]?{fn:fn,args:args,padat:1}:{fn:fn,args:args})})
    .then(function(r){return r.json();})
    .then(function(j){ __barHide(); if(j&&j.__error){ throw new Error(j.__error); } return _bongkarPadat(j.result); })
    .catch(function(e){
      var m=(e&&e.message)||String(e);
      if(!retried && m.indexOf('AUTH:')>=0 && fn!=='login' && fn!=='logout' && fn!=='loginIngat' && punyaIngat() && TOKEN){
        return reloginSilently().then(function(ok){
          if(!ok) throw e;
          var na=args.slice(); if(na.length && (na[0]===null || typeof na[0]==='string')) na[0]=TOKEN;
          return _rpcCall(fn,na,true);
        });
      }
      __barHide(); throw e;
    }); }function el(id){
  var modal = document.getElementById('modalBody');
  if (modal && document.getElementById('modalBg') && document.getElementById('modalBg').classList.contains('show')) {
    var found = modal.querySelector('#' + id);
    if (found) return found;
  }
  return document.getElementById(id);
}
function rp(n){return 'Rp '+(Number(n)||0).toLocaleString('id-ID');}
/* Angka pendek untuk kartu dan sumbu grafik: "Rp 1,24 M", "Rp 723 jt".
   Angka penuh dipakai di judul (title) supaya tidak ada yang hilang. */
function ringkasAngka(n){
  var x=Number(n)||0, neg=x<0?'-':'', a=Math.abs(x);
  function f(v,suf){ var s=(Math.round(v*10)/10).toFixed(1).replace('.',',').replace(/,0$/,''); return neg+s+' '+suf; }
  if(a>=1e12)return f(a/1e12,'T');
  if(a>=1e9)return f(a/1e9,'M');
  if(a>=1e6)return f(a/1e6,'jt');
  if(a>=1e3)return f(a/1e3,'rb');
  return neg+Math.round(a).toLocaleString('id-ID');
}
function rpRingkas(n){ return 'Rp '+ringkasAngka(n); }
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
/* fdate dipanggil sekali per baris tabel. toLocaleDateString membuat pemformat tanggal baru tiap panggilan; di 15 ribu baris itu saja sekitar 1 detik.
   Tanggalnya sendiri hanya beberapa ratus nilai berbeda, jadi hasilnya diingat. */
var _FDATE={}, _FDATE_N=0;
function fdate(d){if(!d)return '-';var k=String(d);var v=_FDATE[k];if(v)return v;try{v=new Date(d).toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'});}catch(e){return d;}
  if(_FDATE_N>3000){_FDATE={};_FDATE_N=0;}_FDATE[k]=v;_FDATE_N++;return v;}
function today(){return new Date().toISOString().slice(0,10);}
function toast(m,err){var t=el('toast');t.textContent=m;t.className='toast show'+(err?' err':'');setTimeout(function(){t.className='toast';},2800);}
function handleErr(e){var m=(e&&e.message)||String(e);if(m.indexOf('AUTH:')>=0){ if(punyaIngat()){ reloginSilently().then(function(ok){ if(ok){toast('Sesi disegarkan, silakan ulangi');} else if(!_reloginDitolak&&getIngat()){toast('Koneksi ke server terputus. Coba lagi sebentar.',true);} else {lupakanIngat();toast('Sesi berakhir, login ulang',true);doLogout();} }); } else { toast('Sesi berakhir, login ulang',true); doLogout(); } return; } toast(m.replace(/^(IZIN:|Error:)\s*/,''),true);}

/* Ikon navigasi: satu keluarga SVG garis (stroke currentColor) supaya seragam.
   Sebelumnya campur karakter teks (◫ ↓ ▤ ☰) dengan emoji berwarna (👤), dan
   "☰" bentrok dengan tombol ciutkan sidebar — dua arti untuk gambar yang sama. */
function navIcon(paths){
  return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" '
    + 'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>';
}
var NAV_ICONS={
  dashboard: navIcon('<rect x="3" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.8"/>'),
  penghimpunan: navIcon('<path d="M12 3v11"/><path d="m7.5 9.5 4.5 4.5 4.5-4.5"/><path d="M4 18.5h16"/>'),
  pentasyarufan: navIcon('<path d="M12 21V10"/><path d="m7.5 14.5 4.5-4.5 4.5 4.5"/><path d="M4 5.5h16"/>'),
  donatur: navIcon('<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>'),
  /* Lembar dokumennya sengaja lebih lebar dan lebih pendek daripada bentuk
     kertas yang sebenarnya (14x16, bukan 12x18). Alasannya kelurusan, bukan
     selera: ikon disamakan lewat sisi terpanjangnya, jadi bentuk yang jangkung
     akan menyusut lebarnya dan tepi kirinya masuk ke dalam. Dengan bentuk lama
     ikon ini melesat 3 px ke kanan dari sebelas ikon lainnya, dan deretan itu
     terbaca tidak rapi. Diukur di tools/ukur-sisi.js. */
  laporan: navIcon('<path d="M5 4h9l5 5v11H5z"/><path d="M14 4v5h5"/><path d="M8.5 13h7"/><path d="M8.5 16.5h7"/>'),
  users: navIcon('<circle cx="9.5" cy="8" r="3.2"/><path d="M3.5 19.5a6 6 0 0 1 12 0"/><path d="M16.5 5.2a3.2 3.2 0 0 1 0 5.6"/><path d="M18 14.4a6 6 0 0 1 3 5.1"/>'),
  settings: navIcon('<circle cx="12" cy="12" r="3.2"/><path d="M19.4 14.5a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1v.3a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-2.8-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H3.4a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.1-2.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3.4a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7h.3a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.5 1z"/>'),
  panel: navIcon('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9.5 4v16"/>'),
  log: navIcon('<path d="M12 8v4l2.5 2.5"/><circle cx="12" cy="12" r="8.5"/>'),
  saldo: navIcon('<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18"/><path d="M16 15h2"/>')
,
  kll:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V8l7-5 7 5v13"/><path d="M9 21v-6h6v6"/></svg>',
  saldoDaerahRinci: navIcon('<path d="M4 20h16M6 20V9m6 11V4m6 16v-7"/><path d="M3 9h7M9 4h7M15 13h6"/>'),
  saldoKantorRinci: navIcon('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10M15 10v10"/>'),
  kodeAksesKL: navIcon('<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M12 14v3"/>'),
  umpkl: navIcon('<path d="M4 5.5h16v13H4z"/><path d="M8 9.5h8M8 12.5h5"/><path d="M8 15.5h8"/>'),
  broadcast: navIcon('<path d="M4 11.5a7.5 7.5 0 1 1 3.2 6.15L3.5 20l1-3.4A7.4 7.4 0 0 1 4 11.5z"/><path d="M8.5 10.5h7"/><path d="M8.5 13.5h4.5"/>'),
  fundraising: navIcon('<path d="M12 20s-7-4.3-7-9.2A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.8C19 15.7 12 20 12 20z"/>'),
  ai: navIcon('<path d="M11 3.5 12.7 8.3 17.5 10 12.7 11.7 11 16.5 9.3 11.7 4.5 10 9.3 8.3z"/><path d="M17.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>'),
  media: navIcon('<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="2"/><path d="M3.5 17.5 9 12.5l3.5 3 3-2.5 5 4.5"/>'),
  surat: navIcon('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>'),
  pengajuan: navIcon('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10"/><path d="M7 12h10"/><path d="M7 16h6"/>')};
/* `grup` mengelompokkan menu di sidebar saat dilebarkan (permintaan pemilik,
   9 Desember 2026, mengikuti susunan desain dasbor). Saat sidebar ciut judul
   grup disembunyikan CSS, jadi bilah ikon tetap seringkas sebelumnya.
   Pengelompokan hanya digambar kalau urutan menu masih bawaan: setelah pemilik
   menyusun sendiri, sebuah judul grup bisa muncul dua kali dan itu menyesatkan. */
var MENU=[
  /* Susunan mengikuti gambar acuan pemilik (9 Desember 2026): Log Aktivitas
     pindah ke Transaksi, Surat dan Pengajuan pindah ke Administrasi. Judul
     "Ikhtisar" dihapus karena gambar tidak memisahkan Dashboard dari grup
     pertama. */
  {id:'dashboard',label:'Dashboard',ic:NAV_ICONS.dashboard,mod:'dashboard'},
  {id:'penghimpunan',label:'Penghimpunan',ic:NAV_ICONS.penghimpunan,mod:'penghimpunan',grup:'Transaksi'},
  {id:'pentasyarufan',label:'Pentasyarufan',ic:NAV_ICONS.pentasyarufan,mod:'pentasyarufan',grup:'Transaksi'},
  {id:'donatur',label:'Donatur',ic:NAV_ICONS.donatur,mod:'penghimpunan',grup:'Transaksi'},
  {id:'laporan',label:'Laporan',ic:NAV_ICONS.laporan,mod:'laporan',grup:'Transaksi'},
  {id:'log',label:'Log Aktivitas',ic:NAV_ICONS.log,mod:'log',grup:'Transaksi'},
  {id:'saldo',label:'Saldo Kas & Bank',ic:NAV_ICONS.saldo,mod:'saldo',grup:'Kas & Saldo'},
  {id:'kll',label:'Saldo KLL & ULL',ic:NAV_ICONS.kll,mod:'saldokll',grup:'Kas & Saldo'},
  {id:'saldoDaerahRinci',label:'Saldo Daerah Bantul (Rinci)',ic:NAV_ICONS.saldoDaerahRinci,mod:'saldoDaerahRinci',grup:'Kas & Saldo'},
  {id:'saldoKantorRinci',label:'Saldo KLL & ULL (Rinci)',ic:NAV_ICONS.saldoKantorRinci,mod:'saldoKantorRinci',grup:'Kas & Saldo'},
  {id:'umpkl',label:'UMP & LPJ KL/UL',ic:NAV_ICONS.umpkl,mod:'pentasyarufan',grup:'Kas & Saldo'},
  {id:'fundraising',label:'Fundraising',ic:NAV_ICONS.fundraising,mod:'fundraising',url:'/fund.html',grup:'Program & Konten'},
  {id:'broadcast',label:'Broadcast',ic:NAV_ICONS.broadcast,mod:'broadcast',url:'/blast.html',grup:'Program & Konten'},
  {id:'media',label:'Media & Desain',ic:NAV_ICONS.media,mod:'media',url:'/media.html',grup:'Program & Konten'},
  {id:'ai',label:'AI Asisten',ic:NAV_ICONS.ai,mod:'ai',url:'/ai.html',grup:'Program & Konten'},
  {id:'surat',label:'Surat',ic:NAV_ICONS.surat,mod:'surat',url:'/surat.html',grup:'Administrasi'},
  {id:'pengajuan',label:'Pengajuan',ic:NAV_ICONS.pengajuan,mod:'pengajuan',url:'/pengajuan.html',grup:'Administrasi'},
  {id:'users',label:'Manajemen User',ic:NAV_ICONS.users,mod:'users',grup:'Administrasi'},
  {id:'settings',label:'Pengaturan',ic:NAV_ICONS.settings,mod:'settings',grup:'Administrasi'},
  {id:'kodeAksesKL',label:'Kode Akses KL',ic:NAV_ICONS.kodeAksesKL,mod:'settings',grup:'Administrasi'}
];
/* Kembarannya can() di api/_engine.js, termasuk jembatan MODUL_ASAL-nya.
   Izin 'dashboard' dulu membuka tiga menu sekaligus; sekarang Saldo Kas &
   Bank dan Saldo KLL & ULL punya izinnya sendiri. Akun lama belum punya
   kunci itu, jadi selama kuncinya belum pernah ada, izin asalnya yang
   dipakai. Tanpa ini menunya hilang dari bilah kiri walau servernya masih
   mengizinkan, dan itu terbaca sebagai fitur yang raib. */
var MODUL_ASAL={saldo:'dashboard',saldokll:'dashboard',saldodaerah:'saldokll',saldoDaerahRinci:'saldokll',saldoKantorRinci:'saldokll',pengajuan:'surat'};
function canDo(mod,act){
  if(!ME)return false;
  if(ME.role==='superadmin')return true;
  var p=ME.permissions||{};
  if(!p[mod]&&MODUL_ASAL[mod]&&p[MODUL_ASAL[mod]])return !!p[MODUL_ASAL[mod]][act];
  return !!(p[mod]&&p[mod][act]);
}

/* ============ MASTER DATA (cascading) ============ */
var JENIS_TOP=['Zakat','Infak','Sedekah','Wakaf','Kurban','Fidyah','DSKL','Amil'];
var SUBJENIS={
  'Zakat':['Zakat Mal','Zakat Fitrah','Zakat Profesi/Penghasilan','Zakat Perdagangan','Zakat Pertanian','Zakat Emas & Perak','Zakat Simpanan','Bagi Hasil Bank'],
  'Infak':['Infak Umum','Infak Terikat','Bagi Hasil Bank'],
  'Sedekah':['Sedekah Umum','Sedekah Terikat','Bagi Hasil Bank'],
  'Wakaf':['Wakaf Uang','Wakaf Melalui Uang','Bagi Hasil Bank'],
  'Kurban':['Kurban'],'Fidyah':['Fidyah'],
  'DSKL':['CSR Perusahaan','Bagi Hasil Bank','Dana Sosial Lainnya'],
  'Amil':['Amil','Hak Amil Zakat','Hak Amil Infak','Bagi Hasil Bank']
};
var PILAR=['Pendidikan','Kesehatan','Ekonomi & Pemberdayaan','Dakwah & Advokasi','Sosial Kemanusiaan','Keagamaan','Lingkungan'];
var KATEGORI_TERIKAT=['Kesehatan','Pendidikan','Sosial Dakwah','Kemanusiaan','Keagamaan','DAM','Fidyah','Qurban'];
var METODE=['Cash/Tunai','Transfer Bank','QRIS','E-Wallet','Debit/Kartu'];
var TIPE_DONATUR=['Perorangan','Lembaga/Perusahaan','Hamba Allah','Kantor Layanan (KLL)','Unit Layanan (ULL)'];
var FUNDRAISING_OPTIONS=['Lazismu Daerah Bantul','Kantor','Qris','Sherli','Renata','Ariya','Nur Yulianto','Muzakki'];

/* Daftar fundraising diambil dari server (bisa ditambah di menu Pengaturan).
   FUNDRAISING_OPTIONS hanya cadangan bila daftar server belum termuat. */
function frDaftar(){
  var d = (window.CACHE && CACHE.fundraising) || [];
  return d.length ? d : FUNDRAISING_OPTIONS;
}

/* Dropdown fundraiser — wajib dipilih. Nilai lama yang sudah tidak ada di
   daftar tetap ditampilkan supaya mengedit transaksi lama tidak menghapusnya.
   Nama fundraising yang melekat ke akun (kunci 'fundraisingAkun' di settings,
   dibaca apiPemakaianFundraising sebagai `akun`) mengunci pilihan ke namanya
   sendiri: akun Sherli hanya bisa mengisi sebagai Sherli. */
function frNamaTerkunci(){
  if (!ME || ME.role === 'superadmin') return '';
  var ak = (window.FR_AKUN) || {};
  var namaSaya = String((ME && ME.nama) || '').trim().toLowerCase();
  if (!namaSaya) return '';
  var kunci = Object.keys(ak);
  for (var i = 0; i < kunci.length; i++) {
    if (kunci[i].toLowerCase() === namaSaya) return kunci[i];
  }
  return '';
}
function frInput(id, val){
  val = String(val==null?'':val).trim();
  var kunci = frNamaTerkunci();
  if (kunci) {
    return '<select id="'+id+'" disabled><option selected>'+esc(kunci)+'</option></select>'
      + '<input type="hidden" id="'+id+'_kunci" value="'+esc(kunci)+'">';
  }
  var opts = frDaftar().slice();
  if(val && !opts.some(function(n){ return String(n).toLowerCase()===val.toLowerCase(); })) opts.unshift(val);
  return '<select id="'+id+'">'
    + '<option value="">- pilih fundraiser / sumber -</option>'
    + opts.map(function(n){
        var sel = (String(n).toLowerCase()===val.toLowerCase()) ? ' selected' : '';
        return '<option value="'+esc(n)+'"'+sel+'>'+esc(n)+'</option>';
      }).join('')
    + '</select>';
}
function cleanFR(fr) {
  if (!fr || fr === '-' || fr.toLowerCase() === 'tanpa fundraising') return 'Lazismu Daerah Bantul';
  return fr;
}

function isTransferMethod(m){ m=(m||'').toLowerCase(); return m.indexOf('transfer')>=0||m.indexOf('qris')>=0||m.indexOf('wallet')>=0||m.indexOf('debit')>=0||m.indexOf('bank')>=0; }

/* ============ BOOTSTRAP ============ */
/* Mulai saat halaman selesai diparse, BUKAN saat peristiwa load. load menunggu semua
   sub-sumber daya, termasuk stylesheet huruf dari Google dan pustaka Excel; satu server
   luar yang lambat menunda apiBootstrap dan layar pembuka ikut menunggu. setTimeout 0:
   sisa app.js (LZ, MENU, dst.) harus selesai dievaluasi dulu. */
function _mulaiBoot(){
  /* Layar pembuka tidak punya batas waktu sendiri — ia hilang saat datanya
     siap. Yang dipantau cuma: kalau kelamaan, beri keterangan. */
  try{ LZ.bootPantau(); }catch(e){}
  /* Wilayah geser tabel bisa difokus keyboard (audit axe 11 Des 2026,
     scrollable-region-focusable): konten yang hanya bisa digeser mouse/
     sentuh tidak terjangkau Tab. Setiap halaman dirender ulang lewat
     innerHTML, jadi tabindex dipasang lewat pengamat satu kali di sini,
     bukan menyebar ke semua templat tabel. */
  try{
    if(!window.__geserFokus){
      window.__geserFokus = true;
      var cocokGeser = function(el){
        return el.classList && (el.classList.contains('tabel-geser') || el.classList.contains('rm-geser') || el.classList.contains('wc-b')
          || (el.parentElement && el.parentElement.classList.contains('table-wrap')));
      };
      var sikatGeser = function(akar){
        if(!akar || !akar.querySelectorAll) return;
        var daftar = Array.prototype.slice.call(akar.querySelectorAll('.tabel-geser,.rm-geser,.wc-b,.table-wrap>div'));
        if(akar.nodeType === 1 && akar.matches && akar.matches('.tabel-geser,.rm-geser,.wc-b,.table-wrap>div')) daftar.push(akar);
        daftar.forEach(function(el){
          if(el.hasAttribute('tabindex') || !cocokGeser(el)) return;
          if(el.classList.contains('tabel-geser') || el.classList.contains('rm-geser') || el.classList.contains('wc-b')
            || el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2) el.tabIndex = 0;
        });
      };
      new MutationObserver(function(daftar){
        daftar.forEach(function(m){
          m.addedNodes.forEach(function(n){ if(n.nodeType === 1) sikatGeser(n); });
        });
      }).observe(document.getElementById('content') || document.body, { childList: true, subtree: true });
      sikatGeser(document.body);
    }
  }catch(e){}
  /* Layar logo beranimasi muncul SETIAP muat halaman, termasuk muat ulang dan
     hard refresh yang sudah punya token. Dulu pemicunya window.__muatSetelahLogin
     yang hanya dipasang di jalur login formulir, jadi membuka halaman dengan
     token yang sudah ada tidak pernah memunculkannya (permintaan pemilik
     13 Oktober 2026). thwart:true membuat penutup MENUNGGU sampai aplikasi
     benar-benar siap, lalu .selesai() dipanggil dari startApp() dan
     showLogin(). Tanpa itu penutup akan hilang seketika setelah muncul. */
  _tampilLayarLogo();
  /* Sandi warisan ditukar lebih dulu, walau sesinya masih hidup. Kalau
     menunggu sesi habis, sandi itu masih tinggal di peramban sampai 12 jam. */
  var tukar = (!getIngat() && _credsWarisan()) ? reloginSilently() : Promise.resolve();
  tukar.then(function(){
    if(TOKEN){ gas('apiBootstrap')(TOKEN).then(function(b){ME=b.user;SETTINGS=b.settings;startApp();}).catch(function(){ tryAutoLogin(); }); }
    else { tryAutoLogin(); }
  });
}
/* Dipanggil sekali saja per muat halaman, bukan dari startApp() langsung,
   karena startApp() juga dijalankan lagi setelah profil disimpan. Layar logo
   tidak boleh muncul dua kali dalam satu muat halaman. */
var _layarLogoSudah=false, _layarLogoTangan=null;
function _tampilLayarLogo(paksa){
  /* Tanpa paksa: sekali saja per muat halaman. Dengan paksa: dipakai setelah
     tombol Masuk ditekan, supaya layar logo tetap muncul di jalur itu seperti
     sebelumnya, walau di awal muat halaman sudah pernah tampil. */
  if(_layarLogoSudah && !paksa) return;
  _layarLogoSudah=true;
  try{ if(window.LZLogo) _layarLogoTangan=LZLogo.muat({tahan:true}); }catch(e){}
}
/* Dipanggil begitu layar masuk atau aplikasi siap. Aman dipanggil beberapa
   kali: penutup yang sudah menutup mengabaikan panggilan kedua. */
function _layarLogoSelesai(){
  try{ if(_layarLogoTangan&&_layarLogoTangan.selesai) _layarLogoTangan.selesai(); }catch(e){}
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){ setTimeout(_mulaiBoot,0); }); else setTimeout(_mulaiBoot,0);
function tryAutoLogin(){
  if(!punyaIngat()){ showLogin(); return; }
  reloginSilently().then(function(ok){
    if(ok){ gas('apiBootstrap')(TOKEN).then(function(b){ME=b.user;SETTINGS=b.settings;startApp();}).catch(function(){ showLogin(); }); }
    else showLogin();
  });
}
function showLogin(){ try{ LZ.bootSelesai(); }catch(e){} el('boot').classList.add('hidden'); el('appView').classList.add('hidden'); el('loginView').classList.remove('hidden'); _layarLogoSelesai(); try{ var nu=localStorage.getItem('laz_user')||''; if(nu&&el('lUser')&&!el('lUser').value){ el('lUser').value=nu; if(el('lRemember'))el('lRemember').checked=true; } }catch(e){} }
function doLogin(ev){ev.preventDefault();var b=el('loginBtn');b.disabled=true;b.textContent='Memproses...';el('loginErr').textContent='';
  var u=el('lUser').value.trim(), p=el('lPass').value;
  var remember=el('lRemember')?el('lRemember').checked:true;
  gas('login')(u,p,remember).then(function(r){
    if(!r.ok){
      el('loginErr').textContent=r.msg;
      /* Akun terkunci sementara: tombol ikut dikunci dengan hitung mundur,
         supaya petugas tahu harus menunggu, bukan mengulang-ulang. */
      if(r.terkunci>0){
        var sisa=r.terkunci; b.disabled=true;
        var iv=setInterval(function(){ sisa--; if(sisa<=0){clearInterval(iv);b.disabled=false;b.textContent='Masuk';el('loginErr').textContent='';return;}
          b.textContent='Tunggu '+(sisa>=60?Math.ceil(sisa/60)+' mnt':sisa+' dtk'); },1000);
        b.textContent='Tunggu '+(sisa>=60?Math.ceil(sisa/60)+' mnt':sisa+' dtk');
        return;
      }
      b.disabled=false;b.textContent='Masuk';return;
    }
    TOKEN=r.token;localStorage.setItem('laz_token',TOKEN);ME=r.user;
    hapusCredsWarisan();
    if(remember&&r.ingat){ setIngat(r.ingat); try{localStorage.setItem('laz_user',u);}catch(e){} } else { setIngat(''); try{localStorage.removeItem('laz_user');}catch(e){} }
    return gas('apiBootstrap')(TOKEN).then(function(bs){SETTINGS=bs.settings;_tampilLayarLogo(true);startApp();});
  }).catch(function(e){el('loginErr').textContent=(e.message||e);b.disabled=false;b.textContent='Masuk';});
  return false;}
/* Token ingat dicabut di server, bukan cuma dihapus dari peramban: salinan
   yang mungkin sudah tersalin ke tempat lain ikut mati. keepalive supaya
   permintaannya tidak dibatalkan oleh location.reload(), dan tunggu paling
   lama 1,5 detik supaya jaringan lambat tidak menahan orang di layar. */
function doLogout(){
  var ti=getIngat(), t=TOKEN;
  var kirim = (t||ti) ? fetch('/api/rpc',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({fn:'logout',args:[t,ti]})}).catch(function(){}) : Promise.resolve();
  localStorage.removeItem('laz_token'); lupakanIngat(); TOKEN=''; ME=null;
  Promise.race([kirim, new Promise(function(r){ setTimeout(r,1500); })]).then(function(){ location.reload(); });
}
/* Muat daftar fundraising sekali dan simpan di CACHE; dipakai dropdown pada
   formulir Penghimpunan & Pentasyarufan. Gagal memuat tidak menghentikan app —
   frDaftar() otomatis jatuh ke daftar bawaan. */
function muatFundraising(paksa){
  if(!paksa && CACHE.fundraising && CACHE.fundraising.length) return Promise.resolve(CACHE.fundraising);
  return gas('apiListFundraising')(TOKEN).then(function(rows){
    CACHE.fundraising = rows || []; return CACHE.fundraising;
  }).catch(function(){ return CACHE.fundraising || []; });
}
/* Peta nama fundraising -> akun. Dibutuhkan formulir supaya akun yang punya
   nama terikat mengunci pilihannya. Gagal memuat tidak menghentikan app —
   formulir tetap bisa diisi manual, server tetap memaksa namanya sendiri. */
function muatFrAkun(){
  return gas('apiPemakaianFundraising')(TOKEN).then(function(d){
    window.FR_AKUN = (d && d.akun) || {};
    if (d && d.daftar) CACHE.fundraising = d.daftar;
    return window.FR_AKUN;
  }).catch(function(){ window.FR_AKUN = window.FR_AKUN || {}; return window.FR_AKUN; });
}
function startApp(){
  try{ LZ.bootSelesai(); }catch(e){}
  el('boot').classList.add('hidden');el('loginView').classList.add('hidden');el('appView').classList.remove('hidden');
  /* Layar logo sudah dimunculkan oleh _mulaiBoot() di awal muat halaman; di
     sini hanya penutupnya yang boleh lepas. */
  _layarLogoSelesai();
  muatFundraising();
  muatFrAkun();
  // Default sidebar ciut (ikon saja); klik logo untuk melebarkan.
  if (localStorage.getItem('sidebar_collapsed') !== 'false') {
    el('appView').classList.add('collapsed');
  }
  applyTheme(localStorage.getItem('laz_theme')||SETTINGS.theme||'light');
  applyBranding();
  el('uName').textContent=ME.nama;el('uRole').textContent=ME.role==='superadmin'?'Superadmin':ME.role;
  var av=el('uAvatar');var foto=SETTINGS['uf_'+ME.id]||'';
  if(foto){av.style.backgroundImage='url('+foto+')';av.textContent='';}else{av.style.backgroundImage='';av.textContent=(ME.nama||'?').charAt(0).toUpperCase();}
  function buildNav(){
    gambarNav();
    /* Halaman broadcast berdiri di berkas HTML sendiri, jadi menunya kembali ke
       sini lewat /?hal=<id>. Tanpa ini, klik "Penghimpunan" dari broadcast
       selalu mendarat di Dashboard. */
    var minta='';
    try{ minta=(new URLSearchParams(location.search)).get('hal')||''; }catch(e){}
    var tujuan=MENU.find(function(m){return m.id===minta && !m.url && (!m.mod||canDo(m.mod,'view'));});
    if(minta){ try{ history.replaceState(null,'',location.pathname); }catch(e){} }
    /* Halaman pertama mengikuti urutan menu milik akun ini: menu yang ia
       taruh paling atas itulah yang dibuka sesudah masuk. */
    var first=tujuan||menuTerlihat().find(function(m){return !m.url;});
    go(first?first.id:'dashboard');
  }
  gas('apiGetPermissionMeta')(TOKEN).then(function(meta){PERM_META=meta||{modules:[],actions:[]};buildNav();}).catch(function(){buildNav();});
}
/* ============ URUTAN MENU KIRI ============
   Permintaan pemilik (1 Oktober 2026): tiap akun boleh menyusun sendiri
   urutan menu kirinya, ditarik ke atas/bawah atau lewat tombol panah (untuk
   layar sentuh). Tersimpan di server (Settings um_<id>) supaya ikut ke
   perangkat lain. Yang disimpan hanya id menu yang terlihat; menu yang
   belum disebut (izin baru, menu baru) menyusul di belakang dengan urutan
   bawaan, jadi tidak pernah ada menu yang hilang karena urutan lama. */
function urutanMenuSaya(){
  try{ var v=JSON.parse((SETTINGS&&ME&&SETTINGS['um_'+ME.id])||'[]'); return Array.isArray(v)?v:[]; }catch(e){ return []; }
}
function _urutMenu(daftar, urutan){
  var pos={}; (urutan||[]).forEach(function(id,i){ if(!(id in pos)) pos[id]=i; });
  return daftar.map(function(m,i){ return {m:m,i:i}; }).sort(function(a,b){
    var pa=(a.m.id in pos)?pos[a.m.id]:1e6+a.i, pb=(b.m.id in pos)?pos[b.m.id]:1e6+b.i;
    return pa-pb;
  }).map(function(x){ return x.m; });
}
function _menuBoleh(m){ return !m.mod||canDo(m.mod,'view'); }
function menuTerlihat(){ return _urutMenu(MENU, urutanMenuSaya()).filter(_menuBoleh); }
var IKON_ATUR_MENU=navIcon('<path d="M8 4v16"/><path d="M5 7l3-3 3 3"/><path d="M16 20V4"/><path d="M13 17l3 3 3-3"/>');
/* Link Harian dulu hanya ikon di kepala dasbor. Di kepala baru (mengikuti
   gambar acuan) tempatnya dipakai tombol aksi, jadi pintunya pindah ke sini:
   menu kiri tetap satu-satunya tempat yang selalu terlihat di semua layar. */
var IKON_LINK_HARIAN_NAV=navIcon('<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>');
function gambarNav(){
  var nav=el('nav'); if(!nav) return;
  var aktif=(nav.querySelector('.tn-item.active')||{}).id||'';
  /* Judul grup hanya untuk urutan bawaan: urutan pilihan pemilik bisa
     memecah satu grup jadi dua bagian, dan judul yang muncul dua kali
     membuat menu terbaca seperti dua kelompok berbeda. */
  var berkelompok = !(urutanMenuSaya()||[]).length;
  var grupTerakhir='';
  nav.innerHTML='';
  menuTerlihat().forEach(function(m){
    if(berkelompok && m.grup && m.grup!==grupTerakhir){
      grupTerakhir=m.grup;
      var g=document.createElement('div');g.className='tn-grup';g.textContent=m.grup;
      nav.appendChild(g);
    }
    var d=document.createElement('button');d.className='tn-item';d.id='nav_'+m.id;d.title=m.label;d.setAttribute('aria-label',m.label);
    d.innerHTML='<span class="ic">'+m.ic+'</span><span class="tn-tip">'+m.label+'</span>';
    d.onclick=function(){if(m.url){location.href=m.url;}else{go(m.id);}};   // klik menu = langsung buka halamannya, sidebar tidak ikut melebar
    if(d.id===aktif) d.classList.add('active');
    nav.appendChild(d);
  });
  /* Link Harian ditaruh SEBELUM tombol Atur urutan: tombol itu harus tetap
     menjadi anak terakhir bilah (diuji test_tampilan_kll_menu), dan id-nya
     sengaja tidak berawalan nav_ supaya tidak ikut terbaca sebagai butir
     menu yang bisa diurutkan (urutanNav memakai nav_*). */
  if(canDo('dashboard','view')){
    var lh=document.createElement('button');lh.type='button';lh.className='tn-item tn-atur';lh.id='linkHarianNav';
    lh.title='Link Harian (donatur dan KLL/ULL)';lh.setAttribute('aria-label','Link Harian (donatur dan KLL/ULL)');
    lh.innerHTML='<span class="ic">'+IKON_LINK_HARIAN_NAV+'</span><span class="tn-tip">Link Harian</span>';
    lh.onclick=openLinkHarian;
    nav.appendChild(lh);
  }
  var a=document.createElement('button');a.type='button';a.className='tn-item tn-atur';a.id='nav_atur_urutan';
  a.title='Atur urutan menu';a.setAttribute('aria-label','Atur urutan menu');
  a.innerHTML='<span class="ic">'+IKON_ATUR_MENU+'</span><span class="tn-tip">Atur urutan menu</span>';
  a.onclick=bukaAturMenu;
  nav.appendChild(a);
}
var UM_DRAF=[];
function bukaAturMenu(){
  UM_DRAF=menuTerlihat().map(function(m){ return m.id; });
  openModal('Atur urutan menu',
    '<div class="um-ket">Tarik pegangan atau pakai panah. Menu teratas dibuka pertama sesudah masuk.</div><div class="um-daftar" id="umDaftar"></div>',
    '<button type="button" class="btn btn-ghost" id="umAwal">Kembalikan urutan awal</button>'
    +'<button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>'
    +'<button type="button" class="btn btn-primary" id="umSimpan">Simpan</button>');
  el('umAwal').onclick=function(){ UM_DRAF=MENU.filter(_menuBoleh).map(function(m){ return m.id; }); _umGambar(); };
  el('umSimpan').onclick=simpanUrutanMenu;
  _umGambar();
}
function _umGambar(){
  var w=el('umDaftar'); if(!w) return;
  var peta={}; MENU.forEach(function(m){ peta[m.id]=m; });
  w.innerHTML=UM_DRAF.map(function(id,i){
    var m=peta[id]; if(!m) return '';
    return '<div class="um-baris" data-id="'+esc(id)+'">'
      +'<span class="um-pegang" title="Tarik untuk memindah" aria-label="Tarik untuk memindah"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg></span>'
      +'<span class="um-ic">'+m.ic+'</span><span class="um-nama">'+esc(m.label)+'</span>'
      +'<button type="button" class="icon-btn um-naik" title="Naikkan" aria-label="Naikkan"'+(i===0?' disabled':'')+'>&#8593;</button>'
      +'<button type="button" class="icon-btn um-turun" title="Turunkan" aria-label="Turunkan"'+(i===UM_DRAF.length-1?' disabled':'')+'>&#8595;</button>'
      +'</div>';
  }).join('');
  w.querySelectorAll('.um-baris').forEach(function(b){
    var id=b.getAttribute('data-id');
    b.querySelector('.um-naik').onclick=function(){ _umGeser(id,-1); };
    b.querySelector('.um-turun').onclick=function(){ _umGeser(id,1); };
    b.querySelector('.um-pegang').onpointerdown=function(e){ _umTarik(e,b); };
  });
}
function _umGeser(id, arah){
  var i=UM_DRAF.indexOf(id), j=i+arah;
  if(i<0||j<0||j>=UM_DRAF.length) return;
  UM_DRAF.splice(i,1); UM_DRAF.splice(j,0,id); _umGambar();
}
/* Tarik pakai pointer event, bukan drag-and-drop HTML5: yang terakhir tidak
   jalan di layar sentuh. Pendengarnya di document (bukan setPointerCapture
   pada pegangan) karena barisnya dipindah di DOM selama ditarik, dan
   memindah elemen melepas tangkapan pointernya. */
function _umTarik(e, baris){
  e.preventDefault();
  var w=el('umDaftar'); baris.classList.add('ditarik');
  function gerak(ev){
    var lain=[].slice.call(w.querySelectorAll('.um-baris')).filter(function(x){ return x!==baris; });
    var sebelum=null;
    for(var i=0;i<lain.length;i++){ var r=lain[i].getBoundingClientRect(); if(ev.clientY<r.top+r.height/2){ sebelum=lain[i]; break; } }
    if(sebelum){ if(baris.nextElementSibling!==sebelum) w.insertBefore(baris,sebelum); }
    else if(w.lastElementChild!==baris) w.appendChild(baris);
  }
  function lepas(){
    document.removeEventListener('pointermove',gerak); document.removeEventListener('pointerup',lepas); document.removeEventListener('pointercancel',lepas);
    baris.classList.remove('ditarik');
    UM_DRAF=[].slice.call(w.querySelectorAll('.um-baris')).map(function(x){ return x.getAttribute('data-id'); });
    _umGambar();
  }
  document.addEventListener('pointermove',gerak); document.addEventListener('pointerup',lepas); document.addEventListener('pointercancel',lepas);
}
function simpanUrutanMenu(){
  var bawaan=MENU.filter(_menuBoleh).map(function(m){ return m.id; });
  /* Sama dengan bawaan = tidak menyimpan apa-apa, supaya menu baru kelak
     tetap muncul di tempat aslinya untuk akun yang tidak pernah mengatur. */
  var kirim=(JSON.stringify(UM_DRAF)===JSON.stringify(bawaan))?[]:UM_DRAF.slice();
  gas('apiUpdateMyProfile')(TOKEN,{urutanMenu:kirim}).then(function(){
    SETTINGS['um_'+ME.id]=kirim.length?JSON.stringify(kirim):'';
    closeModal(); gambarNav(); toast('Urutan menu tersimpan');
  }).catch(handleErr);
}

function applyTheme(t){t=(t==='dark')?'dark':'light';document.documentElement.setAttribute('data-theme',t);localStorage.setItem('laz_theme',t);}
/* v8: versi lama menimpa seluruh isi #brandBox, sehingga tombol toggle (☰)
   ikut terhapus, dan nama lembaga ditulis sebagai <span> polos tanpa class —
   jadi tidak bisa disembunyikan saat sidebar diciutkan dan teksnya membungkus
   menutupi logo. Sekarang identitas dan tombol toggle dipisah rapi. */
/* "Lazismu Bantul" -> "LB", "Lazismu" -> "LZ". Dipakai untuk lencana ringkas
   di sidebar ciut dan sebagai pengganti kalau logo belum diunggah. */
function inisialLembaga(nama){
  var kata=String(nama||'').replace(/[^A-Za-z0-9 ]/g,' ').split(/\s+/).filter(Boolean);
  if(!kata.length) return 'LZ';
  if(kata.length===1) return kata[0].slice(0,2).toUpperCase();
  return (kata[0].charAt(0)+kata[1].charAt(0)).toUpperCase();
}
function applyBranding(){
  var logo=SETTINGS.logoData||'';
  var nm=SETTINGS.namaLembaga||'LAZ Digital';
  var b=el('brandBox'),tb=el('tbBrand');
  if(b){
    /* Logo bilah menu = logo SVG Lazismu Bantul dari js/lz-logo.js (pemilik, 5 Oktober 2026), bergerak hanya saat
       pertama kali sebuah menu dibuka. Kalau sudah terpasang, cukup keterangannya yang diperbarui: menulis ulang
       innerHTML memutus animasi yang mungkin sedang berjalan, dan applyBranding dipanggil lagi tepat sesudah masuk
       (bersamaan dengan menu pertama) serta tiap Pengaturan disimpan. Logo unggahan di Pengaturan tetap dipakai
       kwitansi, kop cetak, dan halaman publik; cabang lama di bawah hanya cadangan kalau lz-logo.js gagal dimuat. */
    var adaSvg=b.querySelector('.lz-logo-svg');
    if(window.LZLogo&&adaSvg){adaSvg.setAttribute('aria-label',nm);}
    else if(window.LZLogo){
      b.innerHTML='<button class="tn-brand-id" type="button" onclick="toggleSidebar()"'
        + ' title="Klik untuk membuka / menutup menu" aria-label="Buka atau tutup menu">'
        + LZLogo.html(nm) + '</button>';
    } else {
      /* Satu logo saja. Dulu lencana inisial ikut dipasang sebagai pengganti saat
         sidebar ciut, dan CSS yang memilih salah satunya — hasilnya saat diciutkan
         yang terlihat cuma dua huruf, bukan logonya. Sekarang logonya yang
         dikecilkan (lihat styles.css bagian logo sidebar); inisial hanya dipakai
         kalau lembaga memang belum mengunggah logo. */
      var ident = logo
        ? '<img class="logo-img" src="'+logo+'" alt="'+esc(nm)+'">'
        : '<span class="logo">'+esc(inisialLembaga(nm))+'</span><span class="brand-name">'+esc(nm)+'</span>';
      // Logo merangkap tombol buka/tutup menu — tidak ada tombol panel terpisah lagi.
      b.innerHTML = '<button class="tn-brand-id" type="button" onclick="toggleSidebar()"'
        + ' title="Klik untuk membuka / menutup menu" aria-label="Buka atau tutup menu">'
        + ident + '</button>';
    }
  }
  if(tb) tb.innerHTML = logo ? '<img src="'+logo+'" alt="logo">' : esc(nm);
}
function closeSidebar(){
  var app=el('appView')||document.querySelector('.app');
  if(app) app.classList.remove('menu-open');
  document.body.classList.remove('menu-open');
  var sc=document.getElementById('navScrim');
  if(sc) sc.classList.remove('show');
}
var PROF_FOTO=null;
function openProfile(){
  var foto=SETTINGS['uf_'+ME.id]||'';PROF_FOTO=null;
  var b='<div style="text-align:center;margin-bottom:18px"><div class="avatar" id="pfPrev" style="width:88px;height:88px;font-size:32px;margin:0 auto 12px;'+(foto?'background-image:url('+foto+')':'')+'">'+(foto?'':(ME.nama||'?').charAt(0).toUpperCase())+'</div><label class="btn btn-sm" style="cursor:pointer">'+SVG_ICONS.kamera+' Ganti Foto<input type="file" accept="image/*" style="display:none" onchange="onProfFoto(event)"></label></div>'+
  '<div class="field"><label>Nama Lengkap</label><input id="pf_nama" value="'+esc(ME.nama)+'"></div>'+
  '<div class="field"><label>Username</label><input value="'+esc(ME.username||'')+'" disabled></div>'+
  '<div class="divider"></div><div class="muted" style="font-size:12.5px;font-weight:600;margin-bottom:10px">Ubah Password (opsional)</div>'+
  '<div class="field"><label>Password Lama</label><input type="password" id="pf_old"></div>'+
  '<div class="row"><div class="field" style="flex:1"><label>Password Baru</label><input type="password" id="pf_new"></div><div class="field" style="flex:1"><label>Ulangi Baru</label><input type="password" id="pf_new2"></div></div>';
  openModal('Pengaturan User', b, '<button class="btn btn-ghost" onclick="closeModal()">Batal</button><button class="btn btn-primary" onclick="saveProfile()">Simpan</button>');
}
function onProfFoto(e){var f=e.target.files[0];if(!f)return;resizeImg(f,160,function(data){PROF_FOTO=data;var p=el('pfPrev');p.style.backgroundImage='url('+data+')';p.textContent='';},'jpeg');}
function saveProfile(){
  var nama=el('pf_nama').value.trim();var old=el('pf_old').value;var n1=el('pf_new').value;var n2=el('pf_new2').value;
  if(!nama)return toast('Nama wajib diisi');
  if(n1&&n1!==n2)return toast('Password baru tidak sama');
  var d={nama:nama};if(PROF_FOTO)d.foto=PROF_FOTO;if(n1){d.oldPassword=old;d.newPassword=n1;}
  gas('apiUpdateMyProfile')(TOKEN,d).then(function(){ME.nama=nama;if(PROF_FOTO)SETTINGS['uf_'+ME.id]=PROF_FOTO;PROF_FOTO=null;closeModal();startApp();toast('Profil tersimpan');}).catch(handleErr);
}
function resizeImg(file,max,cb,fmt){var r=new FileReader();r.onload=function(ev){var img=new Image();img.onload=function(){var w=img.width,h=img.height;if(w>h){if(w>max){h=h*max/w;w=max;}}else{if(h>max){w=w*max/h;h=max;}}var c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(img,0,0,w,h);cb(c.toDataURL(fmt==='jpeg'?'image/jpeg':'image/png',0.85));};img.src=ev.target.result;};r.readAsDataURL(file);}
/* Hitungan "pindah tab ringan". Selama > 0, permintaan yang lahir dari
   perpindahan tab tidak memunculkan selubung logo penuh: bilah tipis di atas
   dan transisi halaman (view-anim / swap-in) sudah cukup. Dipasang di
   go(), setLapTab(), dan rmSetMode(). */
var __ringan = 0, __panggilanRingan = [];
function __ringanMulai(){ __ringan++; }
function __ringanSelesai(){ if(__ringan>0) __ringan--; }

function go(view){
  __ringanMulai();
  try { _goInti(view); } finally { __ringanSelesai(); }
}
function _goInti(view){window.REK_HOST='';window.LAY_HOST='';document.querySelectorAll('.tn-item').forEach(function(n){n.classList.remove('active');});var a=el('nav_'+view);if(a)a.classList.add('active');
  /* Menu cepat HP menyala mengikuti halaman yang sedang dibuka. Saldo KLL
     ikut menyorot tab Saldo karena masih satu keluarga kas. */
  var petaTab={dashboard:'dashboard',penghimpunan:'penghimpunan',pentasyarufan:'pentasyarufan',saldo:'saldo',kll:'saldo',donatur:'donatur'};
  document.querySelectorAll('#hpTabbar .hp-tab').forEach(function(b){b.classList.toggle('on',b.getAttribute('data-tab')===(petaTab[view]||''));});
  closeSidebar();window.__viewAnim=true;var c=el('content');if(c){c.classList.remove('view-anim','view-enter');c.classList.add('view-leaving');}({dashboard:viewDashboard,penghimpunan:viewPenghimpunan,pentasyarufan:viewPentasyarufan,saldo:viewSaldo,kll:viewKll,saldoDaerahRinci:viewSaldoDaerahRinci,saldoKantorRinci:viewSaldoKantorRinci,umpkl:viewUmpKL,donatur:viewDonatur,laporan:viewLaporan,rekening:viewRekening,layanan:viewLayanan,users:viewUsers,settings:viewSettings,kodeAksesKL:viewKodeAksesKL,log:viewLog}[view]||viewDashboard)();window.__goGulir=(window.__goGulir||function(){try{window.scrollTo({top:0,behavior:'smooth'});}catch(e){window.scrollTo(0,0);}})();}

/* ============ SALDO RINCI PER KONSOLIDASI / POS DANA ============
   Angka pembuka diambil dari sheet Analisa [2025] DATA-transaksi.xlsx
   kolom Saldo Kas Akhir. Sengaja memakai halaman sendiri supaya rincian
   Daerah tidak menyembunyikan rincian KLL/ULL, dan sebaliknya. */
function _saldoRinciHeader(judul, gol){
  var hari = window.SALDO_RINCI_SAMPAI || today();
  var pil = gol ? '<select id="srGol" style="height:34px;width:auto;min-width:100px"><option value="kll"'+(gol==='kll'?' selected':'')+'>KLL</option><option value="ull"'+(gol==='ull'?' selected':'')+'>ULL</option></select>' : '';
  return '<div class="page-head"><div><h1>'+judul+'</h1>'
    + '<div class="desc">Saldo awal = Saldo Kas Akhir sheet Analisa 2025. Hak amil dipindah ke dana Amil kantor yang sama.</div></div></div>'
    + '<div class="card" style="margin-bottom:14px">'
    + '<div class="toolbar" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:0;border:0">'
    + '<label class="muted" style="font-size:12px">Posisi sampai</label>'
    + '<input type="date" id="srSampai" value="'+esc(hari)+'" max="'+today()+'" style="height:34px;width:auto">'+pil
    + '<button class="btn btn-primary btn-sm" onclick="saldoRinciMuat('+(gol?JSON.stringify(gol):"'daerah'")+')">Tampilkan</button>'
    + '</div></div><div id="srHasil"><div class="muted" style="padding:16px">Memuat saldo...</div></div>';
}
function viewSaldoDaerahRinci(){
  var c=el('content'); if(!c) return;
  c.innerHTML=_saldoRinciHeader('Saldo Lazismu Daerah Bantul per Dana', null);
  if(typeof enhanceDatePickers==='function') enhanceDatePickers(c);
  saldoRinciMuat('daerah');
}
function viewSaldoKantorRinci(){
  var c=el('content'); if(!c) return;
  c.innerHTML=_saldoRinciHeader('Saldo KLL & ULL per Dana', window.SALDO_RINCI_GOL || 'kll');
  if(typeof enhanceSelects==='function') enhanceSelects(c);
  if(typeof enhanceDatePickers==='function') enhanceDatePickers(c);
  saldoRinciMuat(window.SALDO_RINCI_GOL || 'kll');
}
function saldoRinciMuat(gol){
  var tgl=el('srSampai');
  if(tgl && /^\d{4}-\d{2}-\d{2}$/.test(tgl.value)) window.SALDO_RINCI_SAMPAI=tgl.value;
  var p=el('srGol'); if(p){window.SALDO_RINCI_GOL=p.value;gol=p.value;}
  var sampai=window.SALDO_RINCI_SAMPAI || today();
  var fn=gol==='daerah'?'apiSaldoDaerahRinci':'apiSaldoKantorRinci';
  var args=gol==='daerah'?[TOKEN,sampai]:[TOKEN,sampai,gol];
  gas(fn).apply(null,args).then(function(d){
    var host=el('srHasil'); if(!host) return;
    var h='<div class="card"><h2>Ringkasan</h2>'
      + '<div class="desc">'+esc(d.sumber||'')+' · posisi '+esc(d.sampai||'')+'</div>'
      + '<div style="display:flex;gap:18px;flex-wrap:wrap;margin:6px 0 14px">'
      + '<div><div class="muted" style="font-size:11px">Saldo pembuka 2025</div><div style="font-size:18px;font-weight:700">'+rp(d.pembuka)+'</div></div>'
      + '<div><div class="muted" style="font-size:11px">Saldo berjalan</div><div style="font-size:18px;font-weight:700;color:var(--green)">'+rp(d.total)+'</div></div>'
      + '<div><div class="muted" style="font-size:11px">Jumlah entitas</div><div style="font-size:18px;font-weight:700">'+((d.daftar||[]).length)+'</div></div>'
      + '</div>';
    (d.daftar||[]).forEach(function(k){
      h+='<div style="border-top:1px solid var(--border);padding:12px 0">'
        + '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap">'
        + '<div style="font-weight:700">'+esc(k.nama)+'</div><div style="font-weight:700;color:'+(k.total<0?'var(--red)':'var(--green)')+'">'+rp(k.total)+'</div></div>'
        + '<div class="tabel-geser" style="margin-top:8px"><table class="lap-table saldo-tabel"><thead><tr><th>Pos dana</th><th class="num">Pembuka</th><th class="num">Himpun</th><th class="num">Hak amil</th><th class="num">Penyaluran</th><th class="num">Sisa UMP</th><th class="num">Amil masuk</th><th class="num">Saldo akhir</th></tr></thead><tbody>';
      (k.dana||[]).forEach(function(x){
        h+='<tr><td>'+esc(x.dana.replace(/_/g,' '))+'</td><td class="num">'+rp(x.awal)+'</td><td class="num">'+rp(x.himpun)+'</td>'
          + '<td class="num">'+rp(x.amil)+'</td><td class="num">'+rp(x.salur)+'</td><td class="num">'+rp(x.sisaUmk)+'</td>'
          + '<td class="num">'+rp(x.amilMasuk)+'</td>'
          + '<td class="num" style="font-weight:700;color:'+(x.akhir<0?'var(--red)':'')+'">'+rp(x.akhir)+'</td></tr>';
      });
      h+='</tbody></table></div></div>';
    });
    h+='</div>';
    host.innerHTML=h;
  }).catch(handleErr);
}

/* ============ KODE AKSES SALDO KL ============
   Satu link publik untuk semua KL. Kode dibuat di sini, lalu diekspor
   dan dikirim ke contact person masing-masing. */
function viewKodeAksesKL(){
  var c=el('content'); if(!c) return;
  c.innerHTML='<div class="page-head"><div><h1>Kode Akses Saldo KL</h1>'
    + '<div class="desc">Satu link untuk semua KL. Tiap KL hanya bisa membuka saldonya sendiri dengan kodenya.</div></div></div>'
    + '<div class="card">'
    + '<div class="toolbar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:0 0 12px">'
    + '<button class="btn btn-primary btn-sm" onclick="buatKodeKL()">Buat / perbarui semua kode</button>'
    + '<button class="btn btn-sm" onclick="eksporKodeKL()">Unduh CSV</button>'
    + '<button class="btn btn-sm" onclick="cetakKartuKL()">Cetak kartu akses</button>'
    + '<button class="btn btn-sm" onclick="salinLinkKL()">Salin link publik</button>'
    + '<button class="btn btn-sm" onclick="salinLinkUmpKL()">Salin link UMP &amp; LPJ</button>'
    + '<span class="muted" id="kodeKLInfo" style="font-size:12px"></span></div>'
    + '<div id="kodeKLTabel" style="margin-top:12px"><div class="muted">Memuat kode...</div></div></div>';
  muatKodeKL();
}
function muatKodeKL(){
  gas('apiDaftarKodeAksesKL')(TOKEN).then(function(d){
    var host=el('kodeKLTabel'); if(!host) return;
    var daftar=d.daftar||[], h='<div class="tabel-geser"><table><thead><tr><th>Kantor</th><th>Kode akses</th><th>Status</th><th>Kartu</th></tr></thead><tbody>';
    daftar.forEach(function(x,i){
      h+='<tr><td>'+esc(x.nama)+'</td><td style="font-family:monospace;font-weight:700">'+esc(x.kode)+'</td>'
        + '<td>'+(x.aktif===false?'<span style="color:var(--red)">Nonaktif</span>':'<span style="color:var(--green)">Aktif</span>')+'</td>'
        + '<td><button type="button" class="btn btn-xs btn-ghost" onclick="cetakKartuKL('+i+')">Cetak kartu</button></td></tr>';
    });
    h+='</tbody></table></div>';
    host.innerHTML=h;
    var info=el('kodeKLInfo'); if(info) info.textContent=daftar.length+' kantor';
    window.KODE_KL=daftar;
  }).catch(handleErr);
}
function buatKodeKL(){
  gas('apiBuatKodeAksesKL')(TOKEN).then(function(d){
    toast('Kode dibuat untuk '+d.jumlah+' kantor'); muatKodeKL();
  }).catch(handleErr);
}
function eksporKodeKL(){
  var d=(window.KODE_KL||[]).slice().sort(function(a,b){return String(a.nama).localeCompare(String(b.nama),'id');});
  if(!d.length){toast('Belum ada kode',true);return;}
  /* Excel berbahasa Indonesia memakai titik koma sebagai pemisah kolom.
     Memakai koma membuat semua field masuk satu kolom, nama KL melekat
     pada kodenya. Semua field dikutip supaya koma di dalam nama aman. */
  function sel(v){ return '"'+String(v==null?'':v).replace(/"/g,'""')+'"'; }
  var link=location.origin+'/saldo-kl.html';
  var baris=['Nama KL;Kode;Status;Link Saldo'];
  d.forEach(function(x){
    baris.push([sel(String(x.nama||'').trim()),sel(x.kode||''),sel(x.aktif===false?'Nonaktif':'Aktif'),sel(link)].join(';'));
  });
  var b=new Blob(['\ufeff'+baris.join('\r\n')],{type:'text/csv;charset=utf-8;'});
  var a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download='kode-akses-kl.csv'; a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);},1000);
  toast('CSV diunduh - 4 kolom terpisah');
}
function salinLinkKL(){
  var link=location.origin+'/saldo-kl.html';
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(function(){toast('Link tersalin');});
  else toast(link);
}
function salinLinkUmpKL(){
  var link=location.origin+'/ump-kl';
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(function(){toast('Link UMP & LPJ tersalin');});
  else toast(link);
}

/* ===== UMP & LPJ KLL/ULL (pemilik, 29 Desember 2026) =====
   KL/UL mengajukan UMP dan mengisi LPJ di /saldo-kl.html dengan kode akses.
   Di sini admin melihat semua pengajuan, memeriksa rincian/nota,
   memverifikasi, mengunduh PDF, dan mengunduh data Excel. */
var UMP_ADMIN = null, UMP_ADMIN_STATUS = 'semua', UMP_ADMIN_CARI = '';
var UMP_STATUS_LABEL = { draf: 'Draf', dikirim: 'Dikirim', diverifikasi: 'Diverifikasi' };
var UMP_DANA_LABEL = { zakat: 'Zakat', infak_umum: 'Infak Umum', infak_terikat: 'Infak Terikat', amil: 'Amil' };

function _umpAdminCari(id){
  var list = (UMP_ADMIN && UMP_ADMIN.daftar) || [];
  for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
  return null;
}
function _umpAdminDanaLabel(kode, pilar){
  var l = UMP_DANA_LABEL[kode] || kode || '-';
  if (kode === 'infak_terikat' && pilar) l += ' - ' + pilar;
  return l;
}
function _umpAdminBadge(status){
  var s = String(status || 'draf');
  var kelas = s === 'diverifikasi' ? 'badge green' : (s === 'dikirim' ? 'badge blue' : 'badge grey');
  return '<span class="' + kelas + '">' + esc(UMP_STATUS_LABEL[s] || s) + '</span>';
}
/* Kartu ringkas untuk JUMLAH (bukan rupiah): _kartuKll selalu memberi awalan
   "Rp" lewat _rpW, sehingga jumlah 1 terbaca "Rp 1". Teks nilai di sini apa adanya. */
function _kartuUmp(label, warna, ikon, teksNilai){
  return '<div class="kpi-v2" style="--kpi-accent:' + warna + '"><div class="kpi-v2-top"><div class="kpi-v2-label">' + label + '</div>'
    + '<div class="kpi-v2-icon" style="background:' + warna + '">' + ikon + '</div></div>'
    + '<div class="kpi-v2-value">' + teksNilai + '</div><div class="kpi-v2-bottom"></div></div>';
}
function _umpAdminFormRows(rec){
  var f = rec && rec.formulir; if (!f) return [];
  var U = window.LZUmp || {};
  var pilar = U.PILAR || [], biaya = U.BIAYA || [], asnaf = U.ASNAF_ZAKAT || [];
  var out = [];
  if (f.form && f.form.a) (f.a || []).forEach(function(r, i){
    if (Number(r && r.jumlah) > 0) out.push({ form: 'F-08-A', uraian: (asnaf[i] || ('Asnaf ' + (i + 1))) + (r.pilar ? ' - ' + r.pilar : ''), jumlah: Number(r.jumlah) });
  });
  if (f.form && f.form.b) (f.b || []).forEach(function(r, i){
    if (Number(r && r.jumlah) > 0) out.push({ form: 'F-08-B', uraian: (pilar[i] || ('Pilar ' + (i + 1))) + (r.asnaf ? ' · asnaf ' + r.asnaf : '') + (r.rincian ? ' · ' + r.rincian : ''), jumlah: Number(r.jumlah) });
  });
  if (f.form && f.form.c) (f.c || []).forEach(function(r, i){
    if (Number(r && r.jumlah) > 0) out.push({ form: 'F-08-C', uraian: (pilar[i] || ('Pilar ' + (i + 1))) + (r.asnaf ? ' · asnaf ' + r.asnaf : '') + (r.rincian ? ' · ' + r.rincian : ''), jumlah: Number(r.jumlah) });
  });
  if (f.form && f.form.d) (f.d || []).forEach(function(r, i){
    if (Number(r && r.jumlah) > 0) out.push({ form: 'F-08-D', uraian: (biaya[i] || ('Pos ' + (i + 1))) + (r.rincian ? ' · ' + r.rincian : ''), jumlah: Number(r.jumlah) });
  });
  return out;
}
function viewUmpKL(){
  var c = el('content'); if (!c) return;
  c.innerHTML = '<div class="page-head"><div><h1>UMP &amp; LPJ KL/UL</h1>'
    + '<div class="desc">Pengajuan uang muka program (F-08 A/B/C/D) dan laporan pertanggungjawaban (LPJ) dari seluruh KLL/ULL</div></div></div>'
    + '<div id="umpAdminBody"><div class="muted" style="padding:20px 0">Memuat...</div></div>';
  umpAdminMuat();
}
function umpAdminMuat(){
  return gas('apiUmpAdminDaftar')(TOKEN).then(function(d){
    UMP_ADMIN = d;
    renderUmpAdmin();
  }).catch(handleErr);
}
function umpAdminSaring(){
  var s = el('umpAdminStatus'); UMP_ADMIN_STATUS = s ? s.value : 'semua';
  var q = el('umpAdminCari'); UMP_ADMIN_CARI = q ? q.value : '';
  renderUmpAdmin();
}
function umpAdminSetelLama(cek){
  gas('apiUmpAdminSetelan')(TOKEN, { tampilkanLama: !!cek }).then(function(r){
    if (UMP_ADMIN) UMP_ADMIN.tampilkanLama = !!r.tampilkanLama;
    toast(r.tampilkanLama ? 'Data 2026 ditampilkan di halaman KL/UL' : 'Data 2026 disembunyikan di halaman KL/UL');
    renderUmpAdmin();
  }).catch(function(e){ handleErr(e); renderUmpAdmin(); });
}
function renderUmpAdmin(){
  var host = el('umpAdminBody'); if (!host || !UMP_ADMIN) return;
  var d = UMP_ADMIN, semua = d.daftar || [];
  var q = String(UMP_ADMIN_CARI || '').toLowerCase().trim();
  var list = semua.filter(function(r){
    if (UMP_ADMIN_STATUS !== 'semua' && String(r.status) !== UMP_ADMIN_STATUS) return false;
    if (!q) return true;
    return [r.nomor, r.kantor, r.pemohon, r.tipe, r.status].join(' ').toLowerCase().indexOf(q) >= 0;
  });
  var jumlah = function(f){ return semua.filter(f).length; };
  var totalDiajukan = semua.reduce(function(a, r){ return a + (Number(r.nominalDiajukan) || 0); }, 0);
  var totalLpj = semua.reduce(function(a, r){ return a + (Number(r.totalRincian) || 0); }, 0);
  var bolehSetel = canDo('settings', 'edit');
  var bolehVerif = canDo('pentasyarufan', 'create') || canDo('pentasyarufan', 'edit');

  var h = '<div class="card" style="padding:12px 14px;margin-bottom:12px;display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap">'
    + '<label style="display:flex;gap:8px;align-items:center;font-size:13px;font-weight:600;margin:0;cursor:pointer;flex:1 1 320px">'
    + '<input type="checkbox" id="umpAdminSetelLama"' + (d.tampilkanLama ? ' checked' : '') + (bolehSetel ? '' : ' disabled') + ' onchange="umpAdminSetelLama(this.checked)">'
    + ' Tampilkan data UangMuka dan LPJ 2026 di halaman KL/UL</label>'
    + '<span class="muted" style="font-size:11.5px;line-height:1.5">Berlaku untuk semua kantor. Data 2026 hanya arsip; pengajuan dan LPJ baru dimulai 2027.</span>'
    + (bolehSetel ? '' : '<span class="muted" style="font-size:11.5px">Butuh izin ubah Pengaturan.</span>')
    + '</div>';

  h += '<div class="kpis-v2 saldo-kpi" style="margin-bottom:12px">'
    + _kartuUmp('Pengajuan UMP', '#3b82f6', SVG_ICONS.arrowDown, String(semua.length))
    + _kartuUmp('Menunggu Verifikasi', 'var(--accent)', SVG_ICONS.arrowUp, String(jumlah(function(r){ return r.status === 'dikirim'; })))
    + _kartuUmp('Total Diajukan', 'var(--green)', SVG_ICONS.wallet, _rpW(totalDiajukan))
    + _kartuUmp('Total Realisasi LPJ', '#8b5cf6', SVG_ICONS.wallet, _rpW(totalLpj))
    + '</div>';

  h += '<div class="card" style="padding:12px 14px;margin-bottom:12px">'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">'
    + '<div class="field" style="margin:0;min-width:150px"><label for="umpAdminStatus">Status</label>'
    + '<select id="umpAdminStatus" onchange="umpAdminSaring()">'
    + ['semua', 'draf', 'dikirim', 'diverifikasi'].map(function(s){ return '<option value="' + s + '"' + (UMP_ADMIN_STATUS === s ? ' selected' : '') + '>' + (s === 'semua' ? 'Semua' : UMP_STATUS_LABEL[s]) + '</option>'; }).join('')
    + '</select></div>'
    + '<div class="field" style="margin:0;min-width:200px;flex:1 1 220px"><label for="umpAdminCari">Cari nomor, kantor, pemohon</label>'
    + '<input id="umpAdminCari" value="' + esc(UMP_ADMIN_CARI) + '" autocomplete="off"></div>'
    + '<button type="button" class="btn btn-sm" style="height:36px" onclick="umpAdminSaring()">Terapkan</button>'
    + '<button type="button" class="btn btn-primary btn-sm" style="height:36px" onclick="umpAdminUnduhData()">Unduh Data (Excel)</button>'
    + '<span class="muted" style="font-size:11.5px;margin-left:auto">Draf ' + jumlah(function(r){ return r.status === 'draf'; }) + ' · Dikirim ' + jumlah(function(r){ return r.status === 'dikirim'; }) + ' · Diverifikasi ' + jumlah(function(r){ return r.status === 'diverifikasi'; }) + '</span>'
    + '</div></div>';

  if (!list.length) {
    h += '<div class="card muted" style="padding:22px;text-align:center">Belum ada pengajuan UMP yang cocok.</div>';
  } else {
    h += '<div class="tabel-geser"><table><thead><tr>'
      + '<th>Nomor</th><th>Tanggal</th><th>Kantor</th><th>Sumber</th><th style="text-align:right">Diajukan</th>'
      + '<th style="text-align:right">Realisasi LPJ</th><th style="text-align:right">Sisa</th><th>Status</th><th>Aksi</th>'
      + '</tr></thead><tbody>';
    list.forEach(function(r){
      var sisa = Math.max(0, (Number(r.nominalDiajukan) || 0) - (Number(r.totalRincian) || 0));
      h += '<tr>'
        + '<td style="white-space:nowrap"><b>' + esc(r.nomor || r.id) + '</b><div class="muted" style="font-size:10.5px">' + esc(r.tipe || '') + ' · ' + ((r.rincian || []).length) + ' rincian</div></td>'
        + '<td style="white-space:nowrap">' + esc(r.tanggal || '-') + '</td>'
        + '<td>' + esc(r.kantor || '-') + '</td>'
        + '<td style="white-space:nowrap">' + (r.sumber === 'uangmuka' ? ('Uang Muka<br><span class="muted" style="font-size:10.5px">' + esc((r.uangMuka && r.uangMuka.tanggal) || '') + '</span>') : 'Pengajuan F-08') + '</td>'
        + '<td style="text-align:right;white-space:nowrap">' + rp(r.nominalDiajukan) + '</td>'
        + '<td style="text-align:right;white-space:nowrap">' + rp(r.totalRincian) + '</td>'
        + '<td style="text-align:right;white-space:nowrap">' + rp(sisa) + '</td>'
        + '<td>' + _umpAdminBadge(r.status) + '</td>'
        + '<td style="white-space:nowrap">'
        + '<button type="button" class="btn btn-xs btn-ghost" onclick="umpAdminDetail(\'' + esc(r.id) + '\')">Detail</button> '
        + '<button type="button" class="btn btn-xs btn-ghost" onclick="umpAdminPdf(\'' + esc(r.id) + '\')">PDF LPJ</button> '
        + (r.status === 'dikirim' && bolehVerif ? '<button type="button" class="btn btn-xs btn-primary" onclick="umpAdminVerifikasi(\'' + esc(r.id) + '\')">Verifikasi</button>' : '')
        + '</td></tr>';
    });
    h += '</tbody></table></div>';
  }
  host.innerHTML = h;
}
function _umpAdminHtmlPasang(label, nilai){
  return '<div style="min-width:0"><div class="muted" style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em">' + esc(label) + '</div><div style="font-size:13px;font-weight:600;overflow-wrap:anywhere">' + nilai + '</div></div>';
}
function umpAdminDetail(id){
  var rec = _umpAdminCari(id); if (!rec) { toast('Data tidak ditemukan', true); return; }
  var h = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px 16px;margin-bottom:12px">'
    + _umpAdminHtmlPasang('Nomor', esc(rec.nomor || rec.id))
    + _umpAdminHtmlPasang('Kantor', esc(rec.kantor || '-') + ' (' + esc(rec.tipe || '') + ')')
    + _umpAdminHtmlPasang('Tanggal Pengajuan', esc(rec.tanggal || '-'))
    + _umpAdminHtmlPasang('Pemohon', esc(rec.pemohon || '-'))
    + _umpAdminHtmlPasang('Sumber Nominal', rec.sumber === 'uangmuka' ? ('Uang Muka ' + esc((rec.uangMuka && rec.uangMuka.tanggal) || '')) : 'Pengajuan F-08')
    + _umpAdminHtmlPasang('Nominal Diajukan', rp(rec.nominalDiajukan))
    + _umpAdminHtmlPasang('Total Realisasi LPJ', rp(rec.totalRincian))
    + _umpAdminHtmlPasang('Sisa Belum Di-LPJ', rp(Math.max(0, (Number(rec.nominalDiajukan) || 0) - (Number(rec.totalRincian) || 0))))
    + _umpAdminHtmlPasang('Status', _umpAdminBadge(rec.status))
    + _umpAdminHtmlPasang('Dikirim', esc(rec.dikirim || '-'))
    + _umpAdminHtmlPasang('Diverifikasi', rec.diverifikasi ? (esc(rec.diverifikasi) + (rec.diverifikasiOleh ? ' oleh ' + esc(rec.diverifikasiOleh) : '')) : '-')
    + '</div>';
  if (rec.sumber === 'uangmuka' && rec.uangMuka) {
    h += '<div class="card" style="padding:10px 12px;margin-bottom:12px;font-size:12.5px;line-height:1.6">'
      + '<b>Dari Uang Muka tercatat:</b> ' + esc(rec.uangMuka.tanggal || '-') + ' · ' + esc(_umpAdminDanaLabel(String(rec.uangMuka.dana || '').toLowerCase(), '')) + ' · ' + rp(rec.uangMuka.nominal)
      + '<br>' + esc(rec.uangMuka.keterangan || '-') + (rec.uangMuka.akun ? ' · ' + esc(rec.uangMuka.akun) : '') + '</div>';
  }
  var formRows = _umpAdminFormRows(rec);
  if (formRows.length) {
    h += '<div style="font-weight:700;font-size:13px;margin:10px 0 6px">Formulir Pengajuan (F-08)</div>'
      + '<div class="tabel-geser"><table><thead><tr><th>Formulir</th><th>Uraian</th><th style="text-align:right">Jumlah</th></tr></thead><tbody>';
    formRows.forEach(function(x){
      h += '<tr><td>' + esc(x.form) + '</td><td>' + esc(x.uraian) + '</td><td style="text-align:right;white-space:nowrap">' + rp(x.jumlah) + '</td></tr>';
    });
    h += '</tbody></table></div>';
  }
  var rinc = rec.rincian || [];
  h += '<div style="font-weight:700;font-size:13px;margin:14px 0 6px">Rincian Penggunaan LPJ (' + rinc.length + ' baris)</div>';
  if (!rinc.length) h += '<div class="muted">Belum ada rincian penggunaan.</div>';
  else {
    h += '<div class="tabel-geser"><table><thead><tr><th>No</th><th>Tanggal</th><th>Uraian</th><th>Sumber Dana</th><th style="text-align:right">Nominal</th></tr></thead><tbody>';
    rinc.forEach(function(r, i){
      var nota = r.nota || [], foto = r.foto || [];
      h += '<tr><td>' + (i + 1) + '</td><td style="white-space:nowrap">' + esc(r.tanggal || '-') + '</td>'
        + '<td style="min-width:140px">' + esc(r.uraian || '-') + '</td>'
        + '<td>' + esc(_umpAdminDanaLabel(r.dana, r.pilar)) + '</td>'
        + '<td style="text-align:right;white-space:nowrap">' + rp(r.nominal) + '</td></tr>';
      if (nota.length || foto.length) {
        h += '<tr><td></td><td colspan="4" style="padding-top:0">'
          + nota.map(function(f){ return '<button type="button" class="btn btn-xs btn-ghost" style="text-align:left;margin:2px 4px 2px 0" onclick="umpAdminBerkas(\'' + esc(f.id) + '\')">Nota: ' + esc(f.nama || 'berkas') + '</button>'; }).join('')
          + foto.map(function(f){ return '<button type="button" class="btn btn-xs btn-ghost" style="text-align:left;margin:2px 4px 2px 0" onclick="umpAdminBerkas(\'' + esc(f.id) + '\')">Foto: ' + esc(f.nama || 'berkas') + '</button>'; }).join('')
          + '</td></tr>';
      }
    });
    h += '</tbody></table></div>';
  }
  if (rec.verifikasi && rec.verifikasi.baris && rec.verifikasi.baris.length) {
    h += '<div style="font-weight:700;font-size:13px;margin:14px 0 6px">Baris Pentasyarufan Hasil Verifikasi</div>'
      + '<div class="tabel-geser"><table><thead><tr><th>No Bukti</th><th>Section</th><th>Program</th><th style="text-align:right">Jumlah</th></tr></thead><tbody>';
    rec.verifikasi.baris.forEach(function(b){
      h += '<tr><td style="white-space:nowrap">' + esc(b.noBukti || '-') + '</td><td>' + esc(b.section || '-') + '</td><td>' + esc(b.program || '-') + '</td><td style="text-align:right;white-space:nowrap">' + rp(b.jumlah) + '</td></tr>';
    });
    h += '</tbody></table></div>';
  }
  var kaki = '<button type="button" class="btn btn-ghost" onclick="closeModal()">Tutup</button>'
    + (rec.formulir ? '<button type="button" class="btn" onclick="umpAdminF08(\'' + esc(rec.id) + '\')">Unduh Formulir F-08</button>' : '')
    + '<button type="button" class="btn btn-primary" onclick="umpAdminPdf(\'' + esc(rec.id) + '\')">Unduh PDF LPJ</button>';
  openModal('Detail UMP & LPJ ' + (rec.nomor || ''), h, kaki);
}
function umpAdminBerkas(id){
  gas('apiUmpAdminBerkasAmbil')(TOKEN, id).then(function(b){
    var bin = atob(String(b.isi || ''));
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    var blob = new Blob([arr], { type: b.mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener');
    setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
  }).catch(handleErr);
}
function _umpAdminMuatGambar(src){
  return new Promise(function(ok){
    if (!src) return ok(null);
    var im = new Image(); im.onload = function(){ ok(im); }; im.onerror = function(){ ok(null); }; im.src = src;
  });
}
function _umpAdminUnduhBlob(blob, nama){
  var a = document.createElement('a'), u = URL.createObjectURL(blob);
  a.href = u; a.download = nama; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(u); }, 30000);
}
function umpAdminPdf(id){
  var rec = _umpAdminCari(id); if (!rec) return;
  if (!window.UmpLPJ || !window.LZPdf) { toast('Pembuat PDF belum termuat, coba lagi sebentar', true); return; }
  toast('Menyiapkan PDF LPJ...');
  try{ if(window.LZ && LZ.sibukMulai) LZ.sibukMulai(); }catch(e){}
  window.UmpLPJ.buatPdf(rec, {
    ambilBerkas: function(bid){ return gas('apiUmpAdminBerkasAmbil')(TOKEN, bid); },
    ttdGambar: (rec.formulir && rec.formulir.ttd && rec.formulir.ttd.jenis === 'digital') ? rec.formulir.ttd.gambar : ''
  }).then(function(blob){
    _umpAdminUnduhBlob(blob, window.UmpLPJ.namaBerkas(rec));
    try{ if(window.LZ && LZ.sibukSelesai) LZ.sibukSelesai(); }catch(e){}
    toast('PDF LPJ berhasil dibuat dan diunduh');
  }).catch(function(e){
    try{ if(window.LZ && LZ.sibukSelesai) LZ.sibukSelesai(); }catch(x){}
    handleErr(e);
  });
}
function umpAdminF08(id){
  var rec = _umpAdminCari(id); if (!rec || !rec.formulir) return;
  if (!window.LZUmp || !window.LZPdf) { toast('Pembuat PDF belum termuat, coba lagi sebentar', true); return; }
  var s = window.LZUmp.bersihkan(JSON.parse(JSON.stringify(rec.formulir)));
  toast('Menyiapkan PDF Formulir F-08...');
  try{ if(window.LZ && LZ.sibukMulai) LZ.sibukMulai(); }catch(e){}
  _umpAdminMuatGambar(s.ttd && s.ttd.jenis === 'digital' ? s.ttd.gambar : '').then(function(img){
    var hal = window.LZUmp.halamanKanvas(s, function(w, h){ var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, img);
    return window.LZPdf.buat(hal.map(function(c){ return c.toDataURL('image/jpeg', 0.92); }), { lebar: 595.28, tinggi: 841.89, margin: 0 });
  }).then(function(blob){
    _umpAdminUnduhBlob(blob, window.LZUmp.namaBerkas(s));
    try{ if(window.LZ && LZ.sibukSelesai) LZ.sibukSelesai(); }catch(e){}
    toast('PDF Formulir F-08 berhasil dibuat dan diunduh');
  }).catch(function(e){
    try{ if(window.LZ && LZ.sibukSelesai) LZ.sibukSelesai(); }catch(x){}
    handleErr(e);
  });
}
function umpAdminVerifikasi(id){
  if (window.__umpVerifSibuk) return;
  var rec = _umpAdminCari(id); if (!rec) return;
  var n = (rec.rincian || []).length;
  confirmDialog({
    title: 'Verifikasi LPJ?',
    message: 'LPJ ' + (rec.nomor || '') + ' (' + (rec.kantor || '') + ') akan diverifikasi. ' + n + ' baris rincian senilai ' + rp(rec.totalRincian) + ' akan dicatat ke Pentasyarufan sebagai UMP LPJ sesuai dananya.',
    okText: 'Verifikasi', cancelText: 'Batal'
  }).then(function(ok){
    if (!ok) return;
    window.__umpVerifSibuk = true;
    toast('Memverifikasi LPJ ' + (rec.nomor || '') + '...');
    gas('apiUmpAdminVerifikasi')(TOKEN, id).then(function(){
      window.__umpVerifSibuk = false;
      toast('LPJ berhasil diverifikasi dan dicatat ke Pentasyarufan');
      return umpAdminMuat();
    }).catch(function(e){
      window.__umpVerifSibuk = false;
      handleErr(e);
    });
  });
}
function umpAdminUnduhData(){
  if (!UMP_ADMIN) return;
  if (!siapXLSX()) return;
  var semua = UMP_ADMIN.daftar || [];
  var aoaP = [['Nomor','Tanggal Pengajuan','Kantor','Tipe','Sumber','UangMuka Tanggal','UangMuka Dana','UangMuka Nominal','Pemohon','Nominal Diajukan','Total LPJ','Sisa Belum Di-LPJ','Jumlah Rincian','Status','Dibuat','Dikirim','Diverifikasi','Diverifikasi Oleh']];
  var aoaR = [['Nomor Pengajuan','Kantor','Status LPJ','No','Tanggal Rincian','Uraian','Sumber Dana','Pilar','Nominal','Nama Nota','Nama Foto','No Bukti Pentasyarufan']];
  semua.forEach(function(r){
    aoaP.push([
      r.nomor || r.id, r.tanggal || '', r.kantor || '', r.tipe || '', r.sumber === 'uangmuka' ? 'Uang Muka' : 'Pengajuan F-08',
      (r.uangMuka && r.uangMuka.tanggal) || '', (r.uangMuka && r.uangMuka.dana) || '', (r.uangMuka && Number(r.uangMuka.nominal)) || '',
      r.pemohon || '', Number(r.nominalDiajukan) || 0, Number(r.totalRincian) || 0,
      Math.max(0, (Number(r.nominalDiajukan) || 0) - (Number(r.totalRincian) || 0)),
      (r.rincian || []).length, UMP_STATUS_LABEL[r.status] || r.status || '', r.dibuat || '', r.dikirim || '', r.diverifikasi || '', r.diverifikasiOleh || ''
    ]);
    var petaV = {};
    ((r.verifikasi && r.verifikasi.baris) || []).forEach(function(b){ petaV[String(b.rincianId)] = b.noBukti || ''; });
    (r.rincian || []).forEach(function(x, i){
      aoaR.push([
        r.nomor || r.id, r.kantor || '', UMP_STATUS_LABEL[r.status] || r.status || '', i + 1, x.tanggal || '', x.uraian || '',
        UMP_DANA_LABEL[x.dana] || x.dana || '', x.pilar || '', Number(x.nominal) || 0,
        (x.nota || []).map(function(f){ return f.nama || ''; }).join('; '),
        (x.foto || []).map(function(f){ return f.nama || ''; }).join('; '),
        petaV[String(x.id)] || ''
      ]);
    });
  });
  var wb = window.XLSX.utils.book_new();
  window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(aoaP), 'Pengajuan UMP');
  window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(aoaR), 'Rincian LPJ');
  window.XLSX.writeFile(wb, 'UMP-LPJ-KL-UL_' + today() + '.xlsx');
  toast('Data UMP dan LPJ diunduh sebagai Excel');
}

/* ===== KARTU AKSES KL UNTUK DICETAK =====
   Memakai warna web (oranye #ea6a1e, krem #F7F4F2, tinta #241F1C) supaya
   kartu hasil cetak terasa satu keluarga dengan laman publik. Mode gelap
   sengaja tidak diikuti: kertas tetap dicetak terang dan terbaca. */
function _kkQr(url,size){
  var host=document.createElement('div');
  if(typeof window.QRCode==='function'){
    window.QRCode(url,{size:size,colorDark:'#ea6a1e',colorLight:'#ffffff'}).renderToElement(host);
  }
  var img=host.querySelector('img');
  return img?img.outerHTML:'<span class="kk-qr-teks">'+esc(url)+'</span>';
}
function htmlKartuKL(daftar){
  var link=location.origin+'/saldo-kl.html';
  return (daftar||[]).map(function(x){
    return '<article class="kk">'
      +'<div class="kk-top"><img src="'+location.origin+'/ikon/lazismu.svg" alt="">'
      +'<div><b>LAZISMU DAERAH BANTUL</b><span>Kartu akses saldo kantor layanan</span></div></div>'
      +'<h3>'+esc(x.nama||'')+'</h3>'
      +'<div class="kk-bawah"><div class="kk-kiri"><span class="kk-lb">KODE AKSES</span>'
      +'<strong class="kk-kode">'+esc(x.kode||'')+'</strong>'
      +'<p>Pindai QR atau buka link untuk melihat saldo, setoran, dan UMP kantor ini.</p>'
      +'<div class="kk-link">'+esc(link)+'</div></div>'
      +'<div class="kk-qr">'+_kkQr(link,104)+'</div></div>'
      +'<div class="kk-foot">Kode bersifat pribadi untuk masing-masing kantor.</div></article>';
  }).join('');
}
function cetakKartuKL(i){
  var semua=window.KODE_KL||[];
  var pilih=(i===undefined||i===null)
    ? semua.filter(function(x){return x.aktif!==false;})
    : [semua[Number(i)]].filter(Boolean);
  if(!pilih.length){toast('Belum ada kartu untuk dicetak',true);return;}
  var w=window.open('','_blank');
  if(!w){toast('Izinkan popup untuk mencetak kartu',true);return;}
  var css=[
    '@page{size:A4 portrait;margin:10mm}',
    '*{box-sizing:border-box}',
    'body{margin:0;background:#F7F4F2;color:#241F1C;font-family:Inter,system-ui,-apple-system,sans-serif}',
    '.bar{position:sticky;top:0;z-index:2;display:flex;gap:8px;align-items:center;padding:10px 14px;background:#241F1C;color:#F6F0EC;font-size:13px;font-weight:600}',
    '.bar button{margin-left:auto;border:0;border-radius:8px;padding:8px 14px;background:#ea6a1e;color:#fff;font:700 12px Inter,system-ui,sans-serif;cursor:pointer}',
    '.bar span{font-size:11px;font-weight:500;color:#D5CAC4}',
    '.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8mm;padding:10mm}',
    '.kk{position:relative;overflow:hidden;background:#fff;border:1px solid #E6DED9;border-radius:12px;padding:10px 11px;box-shadow:0 1px 2px rgba(0,0,0,.05);break-inside:avoid}',
    '.kk:before{content:"";position:absolute;left:0;right:0;top:0;height:4px;background:linear-gradient(90deg,#ea6a1e,#f7931e)}',
    '.kk-top{display:flex;align-items:center;gap:8px;padding-bottom:7px;border-bottom:1px solid #EFE8E4}',
    '.kk-top img{width:25px;height:25px;object-fit:contain}',
    '.kk-top b{display:block;font:800 8.5px Inter,system-ui,sans-serif;color:#ea6a1e;letter-spacing:.08em}',
    '.kk-top span{display:block;font:600 7.5px Inter,system-ui,sans-serif;color:#968D87;margin-top:2px}',
    '.kk h3{font:800 12.5px/1.3 "Plus Jakarta Sans",Inter,system-ui,sans-serif;margin:8px 0 7px;min-height:32px;color:#241F1C}',
    '.kk-bawah{display:flex;gap:8px;align-items:center;justify-content:space-between}',
    '.kk-kiri{flex:1;min-width:0}',
    '.kk-lb{display:block;font:700 7px Inter,system-ui,sans-serif;color:#968D87;letter-spacing:.12em}',
    '.kk-kode{display:block;font:800 13px ui-monospace,SFMono-Regular,monospace;color:#241F1C;letter-spacing:.04em;margin-top:2px}',
    '.kk-kiri p{font:500 7.5px/1.5 Inter,system-ui,sans-serif;color:#6F645D;margin:6px 0}',
    '.kk-link{font:600 7px ui-monospace,monospace;color:#968D87;overflow-wrap:anywhere}',
    '.kk-qr{flex:none;width:104px;height:104px;background:#fff;border:1px solid #E6DED9;border-radius:8px;display:flex;align-items:center;justify-content:center}',
    '.kk-qr img{width:96px!important;height:96px!important;border:0!important;border-radius:0!important;margin:0!important}',
    '.kk-qr-teks{font:700 8px ui-monospace,monospace;color:#241F1C;overflow-wrap:anywhere}',
    '.kk-foot{margin-top:8px;padding-top:6px;border-top:1px dashed #E6DED9;font:600 7px Inter,system-ui,sans-serif;color:#968D87}',
    '@media print{.bar{display:none}body{background:#fff}.grid{padding:0;gap:6mm}}'
  ].join('\n');
  w.document.write('<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">'
    +'<title>Kartu akses kantor layanan</title><style>'+css+'</style></head><body>'
    +'<div class="bar">Kartu akses kantor layanan <span>'+pilih.length+' kartu - 2 kartu per halaman A4</span>'
    +'<button type="button" onclick="print()">Cetak</button></div>'
    +'<div class="grid">'+htmlKartuKL(pilih)+'</div></body></html>');
  w.document.close(); w.focus();
  setTimeout(function(){ try{w.print();}catch(e){} },700);
}

/* ============ MODAL ============ */
function openModal(t,b,f){el('modalTitle').textContent=t;el('modalBody').innerHTML=b;el('modalFoot').innerHTML=f||'';el('modalBg').classList.add('show');}
function closeModal(){
  document.body.classList.remove('jrb-modal-open');
  document.documentElement.classList.remove('jrb-modal-open');
  el('modalBg').classList.remove('show');
  var mc=el('modalCard'); if(mc) mc.classList.remove('form-modal','import-modal','user-modal');
}
el('modalBg').addEventListener('click',function(e){if(e.target===el('modalBg'))closeModal();});

/* ============ DASHBOARD ============ */
function _dashR(){ var r = window.DASH_RENTANG || {}; return { dari:r.dari||'', sampai:r.sampai||'' }; }
/* Preset periode di kepala dasbor (gambar acuan pemilik, 9 Desember 2026).
   Nilainya disimpan sebagai jumlah hari, bukan label, supaya tombol yang
   menyala bisa dihitung ulang dari tanggal hari ini setiap kali dasbor
   dibuka dan tidak ada tombol yang berbohong setelah sebulan. */
var DASH_PRESET_HARI = { '30':'30 hari', '90':'3 bulan', '180':'6 bulan', '365':'1 tahun' };
function dashPresetTersimpan(){
  try{ var v = String(localStorage.getItem('lz_dash_preset') || ''); return DASH_PRESET_HARI[v] ? v : ''; }
  catch(e){ return ''; }
}
function simpanDashPreset(v){
  try{ if (v) localStorage.setItem('lz_dash_preset', String(v)); else localStorage.removeItem('lz_dash_preset'); }
  catch(e){}
}
function dashRentangHari(hari){
  var n = Number(hari) || 0;
  if (!n) return null;
  /* Tanggal WIB, bukan UTC: antara pukul 00.00 dan 07.00 WIB tanggal UTC masih
     kemarin dan preset "30 hari" akan meleset sehari. */
  var kini = new Date(Date.now() + 7 * 3600e3);
  var sampai = kini.toISOString().slice(0, 10);
  var dari = new Date(kini.getTime() - (n - 1) * 864e5).toISOString().slice(0, 10);
  return { dari: dari, sampai: sampai };
}
function dashPreset(hari){
  simpanDashPreset(hari);
  window.DASH_RENTANG = dashRentangHari(hari);
  window.DASH_SELECTED_MONTH = 'Semua';
  window.DASH_SELECTED_PEKAN = 'Semua';
  window.DASH_SELECTED_HARI = 'Semua';
  viewDashboard();
}
function viewDashboard(){
  if (typeof window.DASH_SELECTED_MONTH === 'undefined') {
    window.DASH_SELECTED_MONTH = getCurrentMonthString();
    window.DASH_SELECTED_PEKAN = 'Semua';
    window.DASH_SELECTED_HARI = 'Semua';
  }
  var monthEl = el('dashFilterMonth');
  var pekanEl = el('dashFilterPekan');
  if (monthEl) window.DASH_SELECTED_MONTH = monthEl.value;
  if (pekanEl) window.DASH_SELECTED_PEKAN = pekanEl.value;
  if (_RT['dash_rt']) window.DASH_RENTANG = rentangNilai('dash_rt');
  /* Preset periode yang terakhir dipilih dipulihkan saat dasbor dibuka,
     supaya pilihan 3/6/12 bulan tidak hilang begitu halaman dimuat ulang.
     Bulan & pekan sengaja tidak diubah: rentang yang aktif sudah mengalahkan
     keduanya di mesin (buildDashboard). */
  if (!window.DASH_RENTANG && !_RT['dash_rt']) {
    var ph = dashPresetTersimpan();
    if (ph) window.DASH_RENTANG = dashRentangHari(ph);
  }

  Promise.all([
    gas('apiDashboard')(TOKEN, window.DASH_SELECTED_MONTH, window.DASH_SELECTED_PEKAN, dashArgHari()),
    gas('apiGetRAPBData')(TOKEN, new Date().getFullYear()).catch(function(){ return null; }),
    canDo('penghimpunan','view') ? gas('apiDashboardTindakLanjut')(TOKEN, window.DASH_SELECTED_MONTH, dashArgHari()).catch(function(){ return null; }) : Promise.resolve(null)
  ]).then(function(res){
    var d = res[0];
    d.rapb = res[1];
    d.tindakLanjut = res[2];
    CACHE.dash = d;
    renderDashboard(d);
  }).catch(handleErr);
}
/* Rentang tanggal dikirim sebagai {dari,sampai}; kalau kosong dipakai
   saringan tanggal tunggal seperti versi lama. */
function dashArgHari(){
  var r = window.DASH_RENTANG || {};
  if (r.dari && r.sampai) return { dari:r.dari, sampai:r.sampai };
  return window.DASH_SELECTED_HARI || 'Semua';
}
function applyDashFilter(){
  var monthEl = el('dashFilterMonth');
  var pekanEl = el('dashFilterPekan');
  window.DASH_SELECTED_MONTH = monthEl ? monthEl.value : 'Semua';
  window.DASH_SELECTED_PEKAN = pekanEl ? pekanEl.value : 'Semua';
  if (_RT['dash_rt']) window.DASH_RENTANG = rentangNilai('dash_rt');
  /* Memilih bulan/pekan membatalkan preset: kalau tidak, tombol preset tetap
     menyala padahal angkanya sudah bukan rentang preset itu. */
  simpanDashPreset('');
  viewDashboard();
}
/* Memilih rentang membuat saringan bulan & minggu tidak lagi relevan,
   jadi keduanya dikembalikan ke "Semua" supaya tampilan tidak menyesatkan. */
function dashSetRentang(a, b){
  window.DASH_RENTANG = { dari:a, sampai:b };
  if (a && b){ window.DASH_SELECTED_MONTH = 'Semua'; window.DASH_SELECTED_PEKAN = 'Semua'; }
  window.DASH_SELECTED_HARI = 'Semua';
  simpanDashPreset('');
  viewDashboard();
}
function resetDashFilter(){
  window.DASH_SELECTED_MONTH = getCurrentMonthString();
  window.DASH_SELECTED_PEKAN = 'Semua';
  window.DASH_SELECTED_HARI = 'Semua';
  window.DASH_RENTANG = null;
  simpanDashPreset('');
  viewDashboard();
}
/* ===== SATU CHIP UNTUK SELURUH PERIODE =====
   Sebelumnya tiga kendali berjajar: bulan, pekan, dan rentang tanggal. Di HP
   ketiganya jatuh ke baris sendiri-sendiri dan mendorong angka dasbor ke bawah
   layar. Sekarang ketiganya tetap ada, hanya dilipat ke dalam satu chip —
   tertutup satu tombol, terbuka satu bar. */

function dashPeriodeLabel(d) {
  var r = d.selectedRentang;
  /* Rentang tanggal mengesampingkan bulan & pekan, jadi kalau ia aktif dialah
     yang disebut. Menyebut keduanya akan menunjukkan dua periode berbeda
     untuk satu angka yang sama. */
  if (r && r.dari && r.sampai) {
    return (typeof rtLabel === 'function') ? rtLabel(r.dari, r.sampai) : 'Rentang tanggal';
  }
  var bulan = d.selectedMonth && d.selectedMonth !== 'Semua'
    ? formatMonthYear(d.selectedMonth) : 'Semua Waktu';
  var pekan = d.selectedPekan && d.selectedPekan !== 'Semua' ? ' \u00B7 Pekan ' + d.selectedPekan : '';
  return bulan + pekan;
}

/* Yang tertulis di chip cuma angka bulannya. Keterangan lengkapnya tetap ada
   — di atribut title, dan terutama di dalam panel begitu chip diklik.

   TAHUNNYA DITULIS KALAU BUKAN TAHUN BERJALAN.
   "9" di tahun ini tidak perlu dijelaskan. "9" yang ternyata September tahun
   lalu wajib dijelaskan, dan itu justru keadaan yang paling berbahaya: angka
   dasbor terbaca sebagai angka bulan ini padahal bukan. */
function dashPeriodeAngka(d) {
  var r = d.selectedRentang;
  if (r && r.dari && r.sampai) return 'Rentang';
  if (!d.selectedMonth || d.selectedMonth === 'Semua') return 'Semua';
  var bagian = String(d.selectedMonth).split('-');
  var angka = String(Number(bagian[1]));
  if (bagian[0] !== String(new Date().getFullYear())) angka += '/' + bagian[0].slice(2);
  return angka + (d.selectedPekan && d.selectedPekan !== 'Semua' ? ' \u00B7 P' + d.selectedPekan : '');
}

function dashPeriodePanel(d, opsiBulan, rentangAktif) {
  var terbuka = window.DASH_PERIODE_BUKA === true;
  var pilihBulan = d.selectedMonth || 'Semua';
  var pilihPekan = d.selectedPekan || 'Semua';
  var adaRentang = !!rentangAktif;

  var chipBulan = opsiBulan.map(function (o) {
    var aktif = !adaRentang && pilihBulan === o.value;
    return '<button type="button" class="pr-chip' + (aktif ? ' aktif' : '') + '"'
      + ' onclick="handleMonthClick(\'' + esc(o.value) + '\')">' + esc(o.label) + '</button>';
  }).join('');

  var chipPekan = '';
  if (pilihBulan !== 'Semua') {
    var rentangHari = ['', ' (1\u20137)', ' (8\u201314)', ' (15\u201321)', ' (22\u201328)', ' (29\u201331)'];
    chipPekan = '<button type="button" class="pr-chip' + (!adaRentang && pilihPekan === 'Semua' ? ' aktif' : '') + '"'
      + ' onclick="handlePekanClick(\'Semua\')">Semua Pekan</button>';
    for (var w = 1; w <= 5; w++) {
      chipPekan += '<button type="button" class="pr-chip' + (!adaRentang && pilihPekan === String(w) ? ' aktif' : '') + '"'
        + ' onclick="handlePekanClick(\'' + w + '\')" title="Pekan ' + w + rentangHari[w] + '">' + w + '</button>';
    }
  }

  return '<div class="dh-periode-panel' + (terbuka ? ' buka' : '') + '" id="dashPeriodePanel">'
    + '<div class="pr-baris"><span class="pr-label">Bulan</span><div class="pr-chips">' + chipBulan + '</div></div>'
    + (chipPekan ? '<div class="pr-baris"><span class="pr-label">Pekan</span><div class="pr-chips">' + chipPekan + '</div></div>' : '')
    + '<div class="pr-baris"><span class="pr-label">Rentang</span>'
      + '<div class="pr-chips pr-rentang">'
        + '<div class="dash-rt">' + rentangHTML('dash_rt', adaRentang ? rentangAktif.dari : '', adaRentang ? rentangAktif.sampai : '', { rapat: true, kosong: 'Pilih Tanggal' }) + '</div>'
        + (adaRentang ? '<button type="button" class="pr-chip pr-hapus" onclick="dashHapusRentang()">Hapus rentang</button>' : '')
      + '</div></div>'
    /* Dikatakan, bukan dibiarkan ditebak: begitu rentang dipilih, chip bulan
       dan pekan di atas tidak lagi berpengaruh, dan itu tidak terlihat dari
       mana pun kecuali ditulis. */
    + (adaRentang ? '<div class="pr-catatan">Rentang tanggal sedang dipakai \u2014 pilihan bulan dan pekan dikesampingkan.</div>' : '')
    + '</div>';
}

/* Dikosongkan jadi null, bukan { dari:'', sampai:'' }. Objek kosong lolos dari
   sebagian pemeriksaan dan menyisakan keadaan "ada rentang tapi tidak ada
   tanggalnya" — keadaan yang tidak pernah dimaksudkan ada. */
function dashHapusRentang() {
  if (typeof event !== 'undefined' && event) event.stopPropagation();
  window.DASH_RENTANG = null;
  viewDashboard();
}

function toggleDashPeriode() {
  if (typeof event !== 'undefined' && event) event.stopPropagation();
  window.DASH_PERIODE_BUKA = !window.DASH_PERIODE_BUKA;
  var panel = el('dashPeriodePanel');
  var btn = el('dashPeriodeBtn');
  if (panel) panel.classList.toggle('buka', window.DASH_PERIODE_BUKA);
  if (btn) btn.setAttribute('aria-expanded', String(!!window.DASH_PERIODE_BUKA));
}

/* Menu "lainnya": tutup dulu, baru jalankan. Kalau terbalik, menunya masih
   menggantung di atas layar yang sudah berganti isi. */
function dashMenuPilih(fn) {
  if (typeof event !== 'undefined' && event) event.stopPropagation();
  document.querySelectorAll('.dropdown-popover').forEach(function (p) { p.classList.add('hidden'); });
  if (typeof fn === 'function') fn();
}

function renderDashboard(d){
  window.DASH=d;
  var pubBtn=canDo('dashboard','view')?'<button class="btn btn-ghost" onclick="openLinkHarian()">\uD83D\uDCC5 Link Harian</button>':'';
  var editBtn='<button class="btn '+(window.DASH_EDIT?'btn-primary':'btn-ghost')+'" id="dashEditBtn" onclick="toggleDashEdit()">'+(window.DASH_EDIT?'\u2705 Selesai':'\u2699\uFE0F Atur Layout')+'</button>';
  var hr=new Date().getHours();var salam=hr<11?'Selamat pagi':hr<15?'Selamat siang':hr<19?'Selamat sore':'Selamat malam';
  var h='<div class="dash-hero"><div class="dash-hero-in"><div><h1 class="dh-greet">'+salam+', '+esc((ME&&ME.nama||'').split(' ')[0]||'Sahabat')+' \uD83D\uDC4B</h1><div class="dh-sub">Ringkasan amanah '+esc(SETTINGS.namaLembaga||'Lembaga Amil Zakat')+' \u2014 '+new Date().toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'})+'</div></div><div style="display:flex;gap:10px;flex-wrap:wrap">'+editBtn+pubBtn+'</div></div></div>';
  // Month and Date Filter Controls (moved below public link for better UX)
  var monthsOpts = (d.availableMonths||[]).map(function(m){return '<option value="'+m+'" '+(m===window.DASH_SELECTED_MONTH?'selected':'')+'>'+formatMonthYear(m)+'</option>';}).join('');
  var filterControls = '<div class="dash-filters" style="display:flex;flex-wrap:wrap;gap:10px;margin:16px 0;padding:12px 16px;background:var(--surface2);border:1px solid var(--border);border-radius:12px;align-items:flex-end">' +
    '<div class="field" style="margin:0;min-width:180px"><label style="font-size:11.5px;margin-bottom:4px;font-weight:600">\uD83D\uDCC5 Bulan</label>' +
    '<select id="dashFilterMonth" onchange="applyDashFilter()" style="padding:8px 12px;font-size:13px;width:100%"><option value="Semua" '+(window.DASH_SELECTED_MONTH==='Semua'?'selected':'')+'>Semua Waktu</option>'+monthsOpts+'</select></div>' +
    '<div class="field" style="margin:0;min-width:150px"><label style="font-size:11.5px;margin-bottom:4px;font-weight:600">\uD83D\uDCC6 Minggu</label>' +
    '<select id="dashFilterPekan" onchange="applyDashFilter()" style="padding:8px 12px;font-size:13px;width:100%"><option value="Semua" '+(window.DASH_SELECTED_PEKAN==='Semua'?'selected':'')+'>Semua</option><option value="1" '+(window.DASH_SELECTED_PEKAN==='1'?'selected':'')+'>Minggu 1 (1-7)</option><option value="2" '+(window.DASH_SELECTED_PEKAN==='2'?'selected':'')+'>Minggu 2 (8-14)</option><option value="3" '+(window.DASH_SELECTED_PEKAN==='3'?'selected':'')+'>Minggu 3 (15-21)</option><option value="4" '+(window.DASH_SELECTED_PEKAN==='4'?'selected':'')+'>Minggu 4 (22-28)</option><option value="5" '+(window.DASH_SELECTED_PEKAN==='5'?'selected':'')+'>Minggu 5 (29-31)</option></select></div>' +
    '<div class="field" style="margin:0;min-width:210px"><label style="font-size:11.5px;margin-bottom:4px;font-weight:600">\uD83D\uDCCD Rentang Tanggal</label>' +
    rentangHTML('dash_rt', _dashR().dari, _dashR().sampai, {rapat:true, kosong:'Semua tanggal'}) + '</div>' +
    '<div class="field" style="margin:0;flex:1;text-align:right"><button class="btn btn-ghost btn-sm" onclick="resetDashFilter()">\u21BA Reset Filter</button></div>' +
    '</div>';
  h+=filterControls;
  h+='<div class="kpi-row">'+
     kpiCard('totalHimpun','Total Penghimpunan',rp(d.totalHimpun),'\uD83D\uDCB0','up',d.transaksiHimpun+' transaksi')+
     kpiCard('totalTasyaruf','Total Pentasyarufan',rp(d.totalTasyaruf),'\uD83E\uDD32','down',d.transaksiTasyaruf+' penyaluran')+
     kpiCard('saldo','Saldo Dana',rp(d.saldo),'\u25CE','flat','Dana tersedia')+
     kpiCard('donatur','Donatur & Mustahik',(d.jumlahDonatur)+' / '+(d.jumlahMustahik),'\u2665','flat','orang terbantu')+
     '</div>';
  var lay=getDashLayout();
  var W={
    tren:{t:'Tren 12 Bulan',b:sparkChart(d.series)+'<div class="legend"><span><i style="background:var(--accent)"></i>Penghimpunan</span><span><i style="background:var(--blue)"></i>Pentasyarufan</span></div>'},
    jenis:{t:'Penghimpunan per Jenis Dana',b:previewBars(d.byJenis)},
    ashnaf:{t:'Pentasyarufan per Ashnaf',b:previewBars(d.byAshnaf)},
    program:{t:'Dana per Program',b:previewBars(d.byProgram)},
    fundraising:{t:'Capaian Fundraising',b:previewBars(d.byFundraising)},
    rhimpun:{t:'Penghimpunan Terbaru',b:miniList((d.recentHimpun||[]).slice(0,4),'himpun')},
    rtasyaruf:{t:'Pentasyarufan Terbaru',b:miniList((d.recentTasyaruf||[]).slice(0,4),'tasyaruf')}
  };
  var edit=window.DASH_EDIT?' editing':'';
  var cells=lay.order.filter(function(k){return W[k];}).map(function(k){
    var hidden=lay.vis[k]===false; if(hidden&&!window.DASH_EDIT)return '';
    var size=(lay.size&&lay.size[k])||'half';
    var tools=window.DASH_EDIT?('<div class="w-tools"><button class="w-btn" onclick="dashMove(\''+k+'\',-1)" title="Pindah ke kiri/atas">\u25C4</button><button class="w-btn" onclick="dashMove(\''+k+'\',1)" title="Pindah ke kanan/bawah">\u25BA</button><button class="w-btn" onclick="dashSetSize(\''+k+'\')" title="Ubah ukuran (1/2 atau penuh)">'+(size==='full'?'\u25AC':'\u25AA')+'</button><button class="w-btn wb-del" onclick="dashToggleVis(\''+k+'\')" title="Sembunyikan/Tampilkan">'+(hidden?'\uD83D\uDC41':'\u2715')+'</button></div>'):'';
    var clickAttr=window.DASH_EDIT?'':' onclick="openDashDetail(\''+k+'\')"';
    return '<div class="dash-widget '+(size==='full'?'span-2':'span-1')+(hidden?' is-hidden':'')+'" draggable="'+(window.DASH_EDIT?'true':'false')+'" data-key="'+k+'" ondragstart="dashDragStart(event)" ondragover="dashDragOver(event)" ondrop="dashDrop(event)" ondragend="dashDragEnd(event)"><div class="card dash-card'+(window.DASH_EDIT?'':' clickable')+'"'+clickAttr+'>'+tools+'<h3>'+W[k].t+(window.DASH_EDIT?'':' <span class="more">Detail \u203A</span>')+'</h3>'+W[k].b+'</div></div>';
  });
  h+='<div class="dash-grid'+edit+'" id="dashGrid">'+cells.join('')+'</div>';
  if(window.DASH_EDIT)h+='<div class="dash-edit-hint">\uD83D\uDCA1 Mode Atur Layout aktif \u2014 geser kartu untuk menyusun ulang, gunakan \u25AA/\u25AC untuk ukuran, \u2715 untuk sembunyikan. Klik <b>Selesai</b> untuk menyimpan.</div>';
  el('content').innerHTML=h;
  var _r = _dashR();
  rentangPasang('dash_rt', { dari:_r.dari, sampai:_r.sampai, bolehKosong:true,
    kosong:'Semua tanggal', onTerap:dashSetRentang });
}
function sCard(key,l,v,ic,a){return '<div class="stat" onclick="openDashDetail(\''+key+'\')"><div class="lbl">'+l+' <span class="ic">'+ic+'</span></div><div class="val'+(a?' accent':'')+'">'+v+'</div><div class="tap">Ketuk untuk detail ›</div></div>';}
function previewBars(obj){var k=Object.keys(obj||{});if(!k.length)return '<div class="muted" style="padding:12px 0">Belum ada data.</div>';k.sort(function(a,b){return obj[b]-obj[a];});var mx=obj[k[0]]||1;return k.slice(0,3).map(function(x){return '<div class="bar-row"><div class="name">'+esc(x)+'<span class="num">'+rp(obj[x])+'</span></div><div class="bar-track"><div class="bar-fill" style="width:'+(obj[x]/mx*100)+'%"></div></div></div>';}).join('')+(k.length>3?'<div class="muted" style="font-size:12px;margin-top:6px">+'+(k.length-3)+' lainnya…</div>':'');}
function openDashDetail(key){var d=window.DASH||{};var t='',c='';
  if(key==='saldo'){t='Ringkasan Dana';c='<div class="opt-row"><div class="ot">Total Penghimpunan</div><div style="color:var(--green);font-weight:700">'+rp(d.totalHimpun)+'</div></div><div class="opt-row"><div class="ot">Total Pentasyarufan</div><div style="color:var(--amber);font-weight:700">'+rp(d.totalTasyaruf)+'</div></div><div class="opt-row"><div class="ot">Saldo Dana</div><div style="color:var(--accent);font-weight:700">'+rp(d.saldo)+'</div></div>';}
  else if(key==='donatur'){t='Donatur';c='<div class="opt-row"><div class="ot">Jumlah Donatur</div><div style="font-weight:700">'+d.jumlahDonatur+' orang</div></div>'+barChart(d.byJenis);}
  else if(key==='mustahik'){t='Mustahik';c='<div class="opt-row"><div class="ot">Jumlah Mustahik</div><div style="font-weight:700">'+d.jumlahMustahik+' orang</div></div>'+barChart(d.byAshnaf);}
  else if(key==='tren'){t='Tren 12 Bulan';c=sparkChart(d.series)+'<div class="legend"><span><i style="background:var(--accent)"></i>Penghimpunan</span><span><i style="background:var(--blue)"></i>Pentasyarufan</span></div>';}
  else if(key==='jenis'){t='Penghimpunan per Jenis Dana';c=barChart(d.byJenis);}
  else if(key==='ashnaf'){t='Pentasyarufan per Ashnaf';c=barChart(d.byAshnaf);}
  else if(key==='program'){t='Dana per Program';c=barChart(d.byProgram);}
  else if(key==='fundraising'){t='Capaian Fundraising';c=barChart(d.byFundraising);}
  else if(key==='rhimpun'){t='Penghimpunan Terbaru';c=miniList(d.recentHimpun,'himpun');}
  else if(key==='rtasyaruf'){t='Pentasyarufan Terbaru';c=miniList(d.recentTasyaruf,'tasyaruf');}
  openModal(t,c,'<button class="btn btn-primary" onclick="closeModal()">Tutup</button>');
}
function getDashLayout(){var def={order:['tren','jenis','ashnaf','program','rhimpun','rtasyaruf'],vis:{},size:{tren:'full'}};try{var raw=localStorage.getItem('laz_dashlayout')||SETTINGS.dashLayout||'';if(raw){var s=JSON.parse(raw);if(s&&s.order)return {order:s.order,vis:s.vis||{},size:s.size||{}};}}catch(e){}return def;}
function saveDashLayout(lay){try{localStorage.setItem('laz_dashlayout',JSON.stringify(lay));}catch(e){}if(canDo('settings','edit')){try{gas('apiSaveSettings')(TOKEN,{dashLayout:JSON.stringify(lay)});}catch(e){}}}
function kpiCard(key,label,val,ic,trend,sub){var tc=trend==='up'?'kpi-up':trend==='down'?'kpi-down':'kpi-flat';var ta=trend==='up'?'\u25B2':trend==='down'?'\u25BC':'\u25CF';return '<div class="kpi-card '+tc+'" onclick="openDashDetail(\''+key+'\')"><div class="kpi-ic">'+ic+'</div><div class="kpi-main"><div class="kpi-lbl">'+label+'</div><div class="kpi-val">'+val+'</div><div class="kpi-sub"><span class="kpi-chip">'+ta+'</span> '+sub+'</div></div></div>';}
function toggleDashEdit(){window.DASH_EDIT=!window.DASH_EDIT;if(!window.DASH_EDIT)toast('Tata letak dashboard disimpan \u2713');renderDashboard(window.DASH);}
function dashSetSize(k){var lay=getDashLayout();lay.size=lay.size||{};lay.size[k]=(lay.size[k]==='full')?'half':'full';saveDashLayout(lay);renderDashboard(window.DASH);}
function dashMove(k,dir){var lay=getDashLayout();var o=lay.order.slice();var i=o.indexOf(k);if(i<0)return;var j=i+dir;if(j<0||j>=o.length)return;var t=o[i];o[i]=o[j];o[j]=t;lay.order=o;saveDashLayout(lay);renderDashboard(window.DASH);}
function dashToggleVis(k){var lay=getDashLayout();lay.vis=lay.vis||{};lay.vis[k]=(lay.vis[k]===false)?true:false;saveDashLayout(lay);renderDashboard(window.DASH);}
var _dragKey=null;
function dashDragStart(e){var w=e.target.closest('.dash-widget');if(!w)return;_dragKey=w.getAttribute('data-key');w.classList.add('dragging');try{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',_dragKey);}catch(x){}}
function dashDragOver(e){e.preventDefault();var w=e.target.closest('.dash-widget');if(!w||w.getAttribute('data-key')===_dragKey)return;document.querySelectorAll('.dash-widget.drop-target').forEach(function(n){n.classList.remove('drop-target');});w.classList.add('drop-target');}
function dashDrop(e){e.preventDefault();var w=e.target.closest('.dash-widget');if(!w||!_dragKey)return;var target=w.getAttribute('data-key');if(target===_dragKey)return;var lay=getDashLayout();var o=lay.order.slice();var fi=o.indexOf(_dragKey),ti=o.indexOf(target);if(fi<0||ti<0)return;o.splice(fi,1);o.splice(ti,0,_dragKey);lay.order=o;saveDashLayout(lay);renderDashboard(window.DASH);}
function dashDragEnd(e){_dragKey=null;document.querySelectorAll('.dash-widget.dragging,.dash-widget.drop-target').forEach(function(n){n.classList.remove('dragging');n.classList.remove('drop-target');});}
function statCard(l,v,ic,a){return '<div class="stat'+(a?' accent':'')+'"><div class="lbl">'+l+'</div><div class="val">'+v+'</div><div class="ic">'+ic+'</div></div>';}
function barChart(obj){var k=Object.keys(obj||{});if(!k.length)return '<div class="muted" style="padding:20px 0">Belum ada data.</div>';k.sort(function(a,b){return obj[b]-obj[a];});var max=Math.max.apply(null,k.map(function(x){return obj[x];}))||1;return k.slice(0,8).map(function(x){return '<div class="bar-row"><div class="name" title="'+esc(x)+'">'+esc(x)+'</div><div class="bar-track"><div class="bar-fill" style="width:'+(obj[x]/max*100)+'%"></div></div><div class="num">'+rp(obj[x])+'</div></div>';}).join('');}
function sparkChart(series){if(!series||!series.length)return '<div class="muted" style="padding:20px 0">Belum ada data.</div>';var max=Math.max.apply(null,series.map(function(s){return Math.max(s.himpun,s.tasyaruf);}))||1;return '<div class="spark">'+series.map(function(s){return '<div class="col"><div class="b1" style="height:'+(s.himpun/max*100)+'%" title="'+rp(s.himpun)+'"></div><div class="b2" style="height:'+(s.tasyaruf/max*100)+'%" title="'+rp(s.tasyaruf)+'"></div><div class="lab">'+s.bulan.slice(2)+'</div></div>';}).join('')+'</div>';}
function miniList(arr,type){if(!arr||!arr.length)return '<div class="muted">Belum ada data.</div>';return arr.map(function(r){var nm=type==='himpun'?(r.namaDonatur||r.program):(r.namaPenerima||r.program);var tag=type==='himpun'?(r.jenisDana||''):(r.ashnaf||'');return '<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid var(--border)"><div><div style="font-weight:600;font-size:13.5px">'+esc(nm||'-')+'</div><div class="muted" style="font-size:11.5px">'+esc(tag)+' • '+fdate(r.tanggal)+'</div></div><div style="font-weight:700;font-size:13.5px;color:'+(type==='himpun'?'var(--green)':'var(--amber)')+'">'+rp(r.jumlah)+'</div></div>';}).join('');}

/* ============ PUBLIC LINK ============ */
function openPublicLink(){gas('apiGetPublicLinkInfo')(TOKEN).then(function(info){if(info&&info.token){info.url=location.origin+'/public.html?token='+info.token;}var b='<p class="muted" style="margin-bottom:16px">Bagikan dashboard ringkasan (read-only) ke publik. Data pribadi otomatis disembunyikan.</p>';
  if(info.enabled&&info.url){b+='<div class="field"><label>Link Dashboard Publik (Aktif)</label><div class="link-box"><input id="pubUrl" readonly value="'+esc(info.url)+'"><button class="btn btn-sm btn-primary" onclick="copyPub()">Salin</button></div></div><a class="btn btn-ghost btn-sm" href="'+esc(info.url)+'" target="_blank" style="margin-top:8px">Buka di tab baru ↗</a>';}
  else b+='<p class="muted">Link publik belum dibuat.</p>';
  /* Menyalakan/mematikan tautan butuh izin ubah Pengaturan di server; tombolnya
     disembunyikan dari yang tidak punya supaya tidak berujung pesan IZIN. */
  var f=canDo('settings','edit')?((info.enabled?'<button class="btn btn-danger" onclick="disablePub()">Nonaktifkan</button>':'')+'<button class="btn btn-primary" onclick="genPub()">'+(info.enabled?'Buat Ulang Link':'Aktifkan & Buat Link')+'</button>'):'';
  if(!canDo('settings','edit')&&!info.enabled) b+='<p class="muted" style="margin-top:8px">Minta admin yang berwenang atas Pengaturan untuk menyalakannya.</p>';
  openModal('Link Dashboard Publik',b,f);}).catch(handleErr);}
/* ============ LINK PENGHIMPUNAN HARIAN ============
   Dua link baca-saja (pemilik, 2 Oktober 2026), terpisah dari Dashboard
   Publik: untuk donatur (semua donasi per hari, dengan nama) dan untuk
   KLL/ULL (setoran kantor saja). Dilayani public/harian.html. */
var LH_KET = {
  donatur: { judul: 'Untuk Donatur', isi: 'Semua donasi per hari: nama donatur, nominal, jenis dana, fundraiser, dan metode. Nama "Hamba Allah"/NN tetap tanpa nama. Setoran KLL/ULL diberi tanda kantornya.' },
  kantor: { judul: 'Untuk KLL & ULL', isi: 'Satu link untuk semua kantor: setoran KLL/ULL per hari dan ringkasan per kantor bulan berjalan. Donatur perorangan tidak tampil.' }
};
function openLinkHarian(){
  gas('apiInfoLinkHarian')(TOKEN).then(function(info){
    var bolehUbah = canDo('settings','edit');
    var kartu = function(j){
      var x = info[j] || {};
      var url = x.url ? location.origin + x.url : (x.token ? location.origin + '/harian.html?t=' + x.token : '');
      var urlUmp = location.origin + (x.kode ? '/u/' + x.kode : '/ump.html?t=' + x.token);
      return '<div class="lh-admin-kartu"><div class="lh-admin-h"><b>' + LH_KET[j].judul + '</b>'
        + '<span class="badge ' + (x.aktif ? 'green' : '') + '">' + (x.aktif ? 'Aktif' : 'Belum aktif') + '</span></div>'
        + '<div class="muted lh-admin-k">' + LH_KET[j].isi + '</div>'
        + (x.aktif ? '<div class="link-box"><input id="lhUrl_' + j + '" readonly value="' + esc(url) + '">'
          + '<button class="btn btn-sm btn-primary" onclick="salinLinkHarian(\'' + j + '\')">Salin</button></div>' : '')
        + '<div class="lh-admin-a">'
        + (x.aktif ? '<a class="btn btn-sm" href="' + esc(url) + '" target="_blank" rel="noopener">Buka</a>' : '')
        + (bolehUbah ? '<button class="btn btn-sm" onclick="buatLinkHarian(\'' + j + '\')">' + (x.aktif ? 'Buat ulang' : 'Aktifkan') + '</button>' : '')
        + (bolehUbah && x.aktif ? '<button class="btn btn-sm lh-admin-mati" onclick="matikanLinkHarian(\'' + j + '\')">Matikan</button>' : '')
        + '</div>'
        /* Pengajuan UMP (26 Oktober 2026) memakai token link KLL/ULL yang sama. */
        + (j === 'kantor' && x.aktif ? '<div class="muted lh-admin-k" style="margin-top:10px">Pengajuan UMP untuk KL/ULL (formulir F-08-C dan F-08-D, isian tersimpan di browser masing-masing):</div>'
          + '<div class="link-box"><input id="lhUrl_ump" readonly value="' + esc(urlUmp) + '">'
          + '<button class="btn btn-sm btn-primary" onclick="salinLinkHarian(\'ump\')">Salin</button></div>'
          + '<div class="muted lh-admin-k" style="margin-top:8px">Pengajuan &amp; LPJ UMP baru (pakai kode akses KL yang sama dengan saldo):</div>'
          + '<div class="link-box"><input id="lhUrl_umpkl" readonly value="' + esc(location.origin + '/ump-kl') + '">'
          + '<button class="btn btn-sm btn-primary" onclick="salinLinkHarian(\'umpkl\')">Salin</button></div>' : '')
        + '</div>';
    };
    var b = '<p class="muted" style="margin:0 0 12px;font-size:12.5px">Alamatnya pendek (…/h/abcd1234), jadi enak dikirim lewat WhatsApp atau ditempel di kartu. '
      + 'Halaman memperbarui sendiri tiap 15 detik dan bisa memilih tanggal lain. '
      + 'Telepon, alamat, email, keterangan, dan nomor kwitansi tidak pernah ditampilkan. "Buat ulang" mematikan alamat lama.</p>'
      + kartu('donatur') + kartu('kantor')
      + (bolehUbah ? '' : '<p class="muted" style="font-size:12px">Menyalakan atau mematikan link butuh izin ubah Pengaturan.</p>');
    openModal('Link Penghimpunan Harian', b, '<button class="btn btn-ghost" onclick="closeModal()">Tutup</button>');
  }).catch(handleErr);
}
function buatLinkHarian(j){
  var lanjut = function(){ gas('apiBuatLinkHarian')(TOKEN, j).then(function(){ toast('Link dibuat'); openLinkHarian(); }).catch(handleErr); };
  var el_ = el('lhUrl_' + j);
  if (el_ && el_.value) confirmDialog({ title: 'Buat ulang link?', message: 'Alamat lama akan berhenti bekerja. Siapa pun yang memegangnya perlu dikirimi alamat baru.', okText: 'Buat ulang', cancelText: 'Batal' }).then(function(ok){ if (ok) lanjut(); }); else lanjut();
}
function matikanLinkHarian(j){
  confirmDialog({ title: 'Matikan link?', message: 'Siapa pun yang memegang alamatnya tidak bisa membukanya lagi.', okText: 'Matikan', cancelText: 'Batal', danger: true }).then(function(ok){
    if (!ok) return;
    gas('apiMatikanLinkHarian')(TOKEN, j).then(function(){ toast('Link dimatikan'); openLinkHarian(); }).catch(handleErr);
  });
}
function salinLinkHarian(j){
  var i = el('lhUrl_' + j); if (!i) return;
  var v = i.value;
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(function(){ toast('Link disalin'); }, function(){ i.select(); document.execCommand('copy'); toast('Link disalin'); });
  else { i.select(); document.execCommand('copy'); toast('Link disalin'); }
}
function genPub(){gas('apiGeneratePublicLink')(TOKEN).then(function(){toast('Link publik dibuat');openPublicLink();}).catch(handleErr);}
function disablePub(){gas('apiDisablePublicLink')(TOKEN).then(function(){toast('Link dinonaktifkan');closeModal();}).catch(handleErr);}
function copyPub(){var i=el('pubUrl');i.select();document.execCommand('copy');toast('Link disalin');}

/* ============ PENGHIMPUNAN ============ */
function viewPenghimpunan(){
  Promise.all([gas('apiListPenghimpunan')(TOKEN),gas('apiListRekeningPublic')(TOKEN),gas('apiListLayananPublic')(TOKEN)])
   .then(function(res){
     var sorted = res[0].slice().sort(_urutTerbaru);
     CACHE.himpun=sorted;CACHE.rekening=res[1];CACHE.layanan=res[2];renderPenghimpunan(sorted);
   }).catch(handleErr);
}
function renderPenghimpunan(rows){
  var h='<div class="page-head"><div><h1>Input Penghimpunan</h1><div class="desc">Catat penerimaan dana</div></div></div>';
  if(canDo('penghimpunan','create'))h+='<div class="card form-card">'
    +'<div class="form-card-h"><h2>Form Penerimaan Dana</h2>'
      +'<div class="form-card-aksi">'
      /* Tombol kamera: langsung membuka kamera dengan bingkai kwitansi.
         Fotonya menemani formulir saat mengisi, tidak ikut tersimpan. */
      +'<button class="btn btn-sm btn-ghost" type="button" onclick="scanBuka()" title="Buka kamera dan paskan kwitansi di bingkai">'+SVG_ICONS.kamera+' Scan Kwitansi</button>'
      +'<span class="form-hint">Ctrl + Enter untuk menyimpan</span></div></div>'
    +'<div class="himpun-kerja" id="himpunKerja"><div class="scan-panel" id="scanPanel"></div>'
      +'<div id="himpunFormHost"></div></div>'
    +'<div class="form-actions"><button class="btn btn-ghost" onclick="formHimpun(\'\',\'himpunFormHost\')">'+SVG_ICONS.putar+' Reset</button>'
    +'<button class="btn btn-primary" onclick="saveHimpun(\'\')">Simpan Penerimaan</button></div></div>';
  var delBtn = canDo('penghimpunan','delete') ? '<button class="btn btn-sm btn-ghost" style="color:var(--red);border-color:rgba(229,72,77,0.3);margin-left:8px" onclick="openDeleteByDateModal(\'himpun\')">'+SVG_ICONS.sampah+' Hapus Rentang Tanggal</button>' : '';
  h+='<div class="table-wrap"><div class="toolbar"><button class="btn btn-sm btn-ghost" onclick="openImportModal(\'himpun\')">'+SVG_ICONS.unggah+' Impor Data</button><button class="btn btn-sm btn-ghost" onclick="openImportJurnalBerkas()">'+SVG_ICONS.unggah+' Impor Jurnal per Berkas</button><button class="btn btn-sm btn-ghost" onclick="LZJurnalBank.bukaModal()">'+SVG_ICONS.unggah+' Jurnal Rekening Koran</button>'+(kwBisaSinkron()?'<button class="btn btn-sm btn-ghost" title="Simpan nomor WhatsApp donatur ke kontak Broadcast. Yang sudah ada tidak digandakan." onclick="kwSinkronSemua()">'+SVG_ICONS.kirim+' Sinkron Kontak ke Broadcast</button>':'')+delBtn+'</div>';
  
  var filterHtml = '<div class="filter-panel" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:12px;padding:12px;background:var(--surface2);border-radius:10px;border:1px solid var(--border)">' +
    '<div class="field" style="margin:0"><label for="himpunTable_search" style="font-size:11px;margin-bottom:4px;font-weight:600">Cari Donatur / Kwitansi</label><input type="text" id="himpunTable_search" placeholder="Cari... (mis. belum dikirim)" oninput="applyFilters(\'himpunTable\')" style="padding:6px 10px;font-size:12.5px"></div>' +
    '<div class="field" style="margin:0"><label style="font-size:11px;margin-bottom:4px;font-weight:600">Rentang Tanggal</label>' + rentangHTML('himpunTable_rt', '', '', {rapat:true, kosong:'Semua tanggal'}) + '</div>' +
    '<div class="field" style="margin:0"><label for="himpunTable_filter_type" style="font-size:11px;margin-bottom:4px;font-weight:600">Jenis Dana</label>' +
      '<select id="himpunTable_filter_type" onchange="applyFilters(\'himpunTable\')" style="padding:6px 10px;font-size:12.5px">' +
        '<option value="">Semua</option>' +
        '<option value="Zakat">Zakat</option>' +
        '<option value="Infak">Infak</option>' +
        '<option value="Shadaqah">Shadaqah</option>' +
        '<option value="Kemanusiaan">Kemanusiaan</option>' +
        '<option value="Wakaf">Wakaf</option>' +
        '<option value="Lainnya">Lainnya</option>' +
      '</select>' +
    '</div>' +
    '<div class="field" style="margin:0"><label for="himpunTable_filter_method" style="font-size:11px;margin-bottom:4px;font-weight:600">Metode</label>' +
      '<select id="himpunTable_filter_method" onchange="applyFilters(\'himpunTable\')" style="padding:6px 10px;font-size:12.5px">' +
        '<option value="">Semua</option>' +
        '<option value="Cash/Tunai">Cash/Tunai</option>' +
        '<option value="Transfer Bank">Transfer Bank</option>' +
        '<option value="QRIS">QRIS</option>' +
      '</select>' +
    '</div>' +
    '<div class="field" style="margin:0"><label for="himpunTable_filter_fr" style="font-size:11px;margin-bottom:4px;font-weight:600">Fundraising</label><input type="text" id="himpunTable_filter_fr" placeholder="Nama FR..." oninput="applyFilters(\'himpunTable\')" style="padding:6px 10px;font-size:12.5px"></div>' +
  '</div>';
  
  h+= filterHtml;
  h+='<div style="overflow:auto"><table id="himpunTable"><thead><tr><th>No. Kwitansi</th><th>Tanggal</th><th>Donatur</th><th>Jenis / Detail</th><th>Metode</th><th>Jumlah</th><th>Kwitansi WA</th><th><span class="sr-only">Aksi</span></th></tr></thead><tbody>';
  if(!rows.length)h+='<tr><td colspan="8"><div class="empty"><div class="big">'+SVG_ICONS.bsrKosong+'</div>Belum ada penghimpunan.</div></td></tr>';
  var baris=[];
  HIMPUN_IDX={};
  rows.forEach(function(r){var e=himpunBaris(r);baris.push(e);HIMPUN_IDX[r.id]=e;});
  h+='</tbody></table></div></div>';el('content').innerHTML=h;
  rtPasangFilter('himpunTable');
  if(window.DASH_TINDAK_CARI){var awalCari=el('himpunTable_search');if(awalCari){awalCari.value=window.DASH_TINDAK_CARI;window.DASH_TINDAK_CARI='';}}
  tabelBertahap('himpunTable', baris, 8);
  if(awalCari)applyFilters('himpunTable');
  kwMuatStatus();
  if(canDo('penghimpunan','create'))formHimpun('','himpunFormHost');
}
function setupSearchDropdown(inputId, menuId, suggestions, onSelect) {
  var input = el(inputId);
  var menu = el(menuId);
  if (!input || !menu) return;
  function renderMenu(filterText) {
    var txt = (filterText || '').toLowerCase();
    var filtered = suggestions.filter(function(s) {
      return s.toLowerCase().indexOf(txt) >= 0;
    });
    if (filtered.length === 0) {
      menu.innerHTML = '<div style="padding:8px 12px;color:var(--muted);font-style:italic">Tidak ada hasil cocok</div>';
      return;
    }
    menu.innerHTML = filtered.map(function(item) {
      return '<div class="item" data-value="' + esc(item) + '">' + esc(item) + '</div>';
    }).join('');
    var items = menu.querySelectorAll('.item');
    items.forEach(function(item) {
      item.addEventListener('click', function(e) {
        e.stopPropagation();
        var val = this.getAttribute('data-value');
        input.value = val;
        menu.classList.add('hidden');
        if (onSelect) onSelect(val);
        input.dispatchEvent(new Event('input'));
      });
    });
  }
  input.addEventListener('focus', function() {
    renderMenu(this.value);
    menu.classList.remove('hidden');
  });
  input.addEventListener('input', function() {
    renderMenu(this.value);
    menu.classList.remove('hidden');
  });
  function closeOnOutsideClick(e) {
    if (!input.contains(e.target) && !menu.contains(e.target)) {
      menu.classList.add('hidden');
    }
  }
  if (input._closeListener) {
    document.removeEventListener('click', input._closeListener);
  }
  document.addEventListener('click', closeOnOutsideClick);
  input._closeListener = closeOnOutsideClick;
}
function formHimpun(id,host){
  var r=id?CACHE.himpun.find(function(x){return x.id===id;}):{};
  var jenis=r.jenisDana||'Infak';

  var sec1 = fsec(1,'Transaksi','Kapan diterima dan dana jenis apa',
      fld(2,'Tanggal <b class="req">*</b>','<input type="date" id="f_tanggal" value="'+(r.tanggal||today())+'">',{for:'f_tanggal'})
    + fld(2,'Jenis Dana <b class="req">*</b>',selOpt('f_jenisDana',JENIS_TOP,jenis,'onJenisChange()'))
    + fld(3,'Detail / Sub Jenis <b class="req">*</b>','<span id="subWrap">'+selOpt('f_subJenis',SUBJENIS[jenis]||[],r.subJenis)+'</span>')
    + fld(2,'No. Kwitansi','<input id="f_noKwitansi" value="'+esc(r.noKwitansi||'')+'" placeholder="Otomatis" '+(id?'':'readonly')+'>')
    + fld(3,'Program / Peruntukan','<input id="f_program" value="'+esc(r.program||'')+'" placeholder="cth: Beasiswa Yatim">')
    + '<div class="fld" id="pilarWrap" data-col="4" style="display:none"><label>Pilar Infak Terikat <b class="req">*</b></label>'+selOpt('f_pilar',KATEGORI_TERIKAT,r.pilar)+'</div>'
  );

  var sec2 = fsec(2,'Donatur','Identitas muzakki — nama bisa dipilih dari riwayat',
      fld(2,'Tipe Donatur',selOpt('f_tipeDonatur',TIPE_DONATUR,r.tipeDonatur,'onTipeChange()'))
    + fld(3,'Nama Donatur (Muzakki) <b class="req">*</b>',
        '<div class="custom-dropdown" id="donaturDropdown">'
        + '<input id="f_namaDonatur" placeholder="Ketik nama donatur..." value="'+esc(r.namaDonatur||'')+'" autocomplete="off">'
        + '<div class="custom-dropdown-menu hidden" id="donaturMenu"></div></div>')
    + fld(2,'Telepon / WA','<input id="f_telepon" value="'+esc(r.telepon||'')+'" placeholder="08...">')
    + fld(2,'Email','<input id="f_email" value="'+esc(r.email||'')+'" placeholder="opsional">')
    + fld(3,'Alamat','<input id="f_alamat" value="'+esc(r.alamat||'')+'" placeholder="opsional">')
    + '<div class="fld" id="layWrap" data-col="4" style="display:none"><label>Pilih Kantor / Unit Layanan</label><span id="laySel"></span></div>'
  );

  var sec3 = fsec(3,'Nominal & Pembayaran','Isi jumlah, lalu pilih cara pembayarannya',
      moneyField('f_jumlah',r.jumlah,'Jumlah <b class="req">*</b>')
    + fld(2,'Metode <b class="req">*</b>',selOpt('f_metode',METODE,r.metode,'onMetodeChange()'))
    + fld(2,'Status',selOpt('f_statusBayar',['Lunas','Pending'],r.statusBayar||'Lunas'))
    + fld(4,'Fundraising <b class="req">*</b>',frInput('f_fundraising',r.fundraising||''))
    + '<div class="fld" id="rekWrap" data-col="4" style="display:none"><label>Rekening Tujuan</label><span id="rekSel"></span></div>'
    + fld(8,'Keterangan','<textarea id="f_keterangan" rows="2" placeholder="Catatan tambahan...">'+esc(r.keterangan||'')+'</textarea>',{cls:'fld-note'})
  );

  var b='<div class="fform">'+sec1+sec2+sec3+'</div>';

  if(host){el(host).innerHTML=b; if(typeof scanGambarPanel==='function') scanGambarPanel();}
  else{
    openModal(id?'Edit Penghimpunan':'Catat Penghimpunan',b,'<button class="btn btn-ghost" onclick="closeModal()">Batal</button><button class="btn btn-primary" onclick="saveHimpun(\''+(id||'')+'\')">Simpan</button>');
    var mc=el('modalCard'); if(mc) mc.classList.add('form-modal');   // modal lebih lega untuk form 12 kolom
  }
  
  var uniqueNames = [];
  (CACHE.himpun || []).forEach(function(x) {
    if (x.namaDonatur && x.namaDonatur !== 'NN' && x.namaDonatur !== 'Setor Tunai' && uniqueNames.indexOf(x.namaDonatur) === -1) {
      uniqueNames.push(x.namaDonatur);
    }
  });
  uniqueNames = ['NN', 'Bagi Hasil Bank', 'Pengembalian UMP'].concat(uniqueNames.slice(0, 100));
  bindMoney('f_jumlah');
  setupSearchDropdown('f_namaDonatur', 'donaturMenu', uniqueNames, function(val) {
    if (val === 'NN') {
      var tipeSel = el('f_tipeDonatur');
      if (tipeSel) {
        tipeSel.value = 'Hamba Allah';
      }
    }
  });

  el('f_rekeningId_val')&&0;
  onJenisChange(r.subJenis); onSubChange(r.pilar); onMetodeChange(r.rekeningId); onTipeChange(r.layananId);
}
function onJenisChange(keepSub){var j=el('f_jenisDana').value;el('subWrap').innerHTML=selOpt('f_subJenis',SUBJENIS[j]||[],keepSub,'onSubChange()');onSubChange();var w=el('rekWrap');if(w&&w.style.display!=='none'){var sel=el('f_rekeningId')?el('f_rekeningId').value:'';el('rekSel').innerHTML=rekOptions(sel,j);}}
function onSubChange(keepPilar){
  var s=(el('f_subJenis')&&el('f_subJenis').value)||'';
  var w=el('pilarWrap');
  if(w){
    if(s.toLowerCase().indexOf('terikat')>=0||s.toLowerCase().indexOf('pilar')>=0){
      w.style.display='';
      if(keepPilar)el('f_pilar').value=keepPilar;
    }else w.style.display='none';
  }
}
function onMetodeChange(keepRek){
  var m=el('f_metode').value;
  var w=el('rekWrap');
  if(isTransferMethod(m)){
    w.style.display='';
    el('rekSel').innerHTML=rekOptions(keepRek);
  } else {
    w.style.display='none';
  }
  if (m === 'QRIS') {
    if (el('f_namaDonatur') && !el('f_namaDonatur').value) {
      el('f_namaDonatur').value = 'NN';
    }
    if (el('f_tipeDonatur')) {
      el('f_tipeDonatur').value = 'Hamba Allah';
    }
  }
}
function onTipeChange(keepLay){var tp=el('f_tipeDonatur').value;var w=el('layWrap');var tipe=tp.indexOf('KLL')>=0?'KLL':(tp.indexOf('ULL')>=0?'ULL':'');if(tipe){w.style.display='';el('laySel').innerHTML=layOptions(tipe,keepLay);}else w.style.display='none';}
function rekOptions(sel,jDana){var list=CACHE.rekening||[];if(!jDana&&el('f_jenisDana'))jDana=el('f_jenisDana').value;var m=el('f_metode')?el('f_metode').value:'';if(m==='QRIS'){list=list.filter(function(r){var num=String(r.nomor||'');return num.endsWith('742')||num.endsWith('510')||num.endsWith('511');});}else if(jDana){var jd=jDana.toLowerCase();list=list.filter(function(r){var fg=String(r.fundGroup||'').toLowerCase();var rNo=String(r.nomor||'');if(fg===jd)return true;if(jd==='zakat'&&fg==='zakat')return true;if(jd==='zakat'&&(rNo.indexOf('9004')>=0||rNo.indexOf('880')>=0))return true;if(jd==='dskl'&&fg==='amil')return true;if(jd==='amil'&&(fg==='amil'||fg==='umum'))return true;var isInfakLike=(jd==='infak'||jd==='sedekah'||jd==='wakaf'||jd==='kurban'||jd==='fidyah');var isRekInfakLike=(fg==='infak'||fg==='sedekah'||fg==='wakaf'||fg==='kurban'||fg==='umum');if(isInfakLike&&isRekInfakLike)return true;return false;});}var semua=CACHE.rekening||[];
  // Jangan pernah mengunci pengguna: kalau filter kelompok dana tidak menyisakan rekening,
  // tampilkan seluruh rekening aktif. Rekening kosong = transaksi bank tidak terbaca dashboard.
  var lain=semua.filter(function(r){return list.indexOf(r)<0;});
  function opt(r,pre){var label=(pre||'')+r.namaBank+' '+r.nomor+' ('+(r.fundGroup||'Umum')+')';return '<option value="'+esc(r.id)+'" '+(String(sel)===String(r.id)?'selected':'')+'>'+esc(label)+'</option>';}
  if(!list.length){if(!semua.length)return '<select id="f_rekeningId"><option value="">(Belum ada rekening terdaftar)</option></select>';return '<select id="f_rekeningId"><option value="">- pilih -</option>'+semua.map(function(r){return opt(r,'');}).join('')+'</select>';}
  return '<select id="f_rekeningId">'+'<option value="">- pilih -</option>'+list.map(function(r){return opt(r,'');}).join('')+lain.map(function(r){return opt(r,'· ');}).join('')+'</select>';}
function layOptions(tipe,sel){var list=(CACHE.layanan||[]).filter(function(l){return l.tipe===tipe;});if(!list.length)return '<select id="f_layananId"><option value="">(Belum ada '+tipe+' — tambah di menu KLL/ULL)</option></select>';return '<select id="f_layananId" onchange="onLayPick()">'+'<option value="">- pilih -</option>'+list.map(function(l){return '<option value="'+esc(l.id)+'" data-nama="'+esc(l.nama)+'" '+(String(sel)===String(l.id)?'selected':'')+'>'+esc((l.kode?l.kode+' - ':'')+l.nama)+'</option>';}).join('')+'</select>';}
function onLayPick(){var s=el('f_layananId');var o=s.options[s.selectedIndex];if(o&&o.dataset.nama)el('f_namaDonatur').value=o.dataset.nama;}
function saveHimpun(id){
  var d={tanggal:el('f_tanggal').value,noKwitansi:el('f_noKwitansi').value,jenisDana:el('f_jenisDana').value,subJenis:el('f_subJenis')?el('f_subJenis').value:'',
    pilar:(el('pilarWrap').style.display!=='none'&&el('f_pilar'))?el('f_pilar').value:'',program:el('f_program').value,
    tipeDonatur:el('f_tipeDonatur').value,namaDonatur:el('f_namaDonatur').value,
    layananId:(el('layWrap').style.display!=='none'&&el('f_layananId'))?el('f_layananId').value:'',
    telepon:el('f_telepon').value,email:el('f_email').value,alamat:el('f_alamat').value,jumlah:parseRupiah(el('f_jumlah').value),
    metode:el('f_metode').value,statusBayar:el('f_statusBayar').value,
    rekeningId:(el('rekWrap').style.display!=='none'&&el('f_rekeningId'))?el('f_rekeningId').value:'',keterangan:el('f_keterangan').value,
    /* Dropdown terkunci (akun punya nama terikat) menyimpan nilainya di input tersembunyi. */
    fundraising:(el('f_fundraising_kunci')?el('f_fundraising_kunci').value:(el('f_fundraising')?el('f_fundraising').value:''))};
  if(d.rekeningId){var rk=(CACHE.rekening||[]).find(function(x){return x.id===d.rekeningId;});if(rk){d.bank=rk.namaBank;d.atasNama=rk.atasNama;}}
  clearFieldErrors('.fform');
  var bad=false;
  if(!d.namaDonatur){markFieldError('f_namaDonatur','Nama donatur wajib diisi');bad=true;}
  if(!d.jumlah){markFieldError('f_jumlah','Jumlah wajib diisi');bad=true;}
  if(!d.fundraising){markFieldError('f_fundraising','Fundraising wajib dipilih');bad=true;}
  if(bad){toast('Lengkapi field yang ditandai',true);return;}
  if(id)d.id=id;
  gas('apiSavePenghimpunan')(TOKEN,d).then(function(saved){closeModal();/* kwitansi penuntun dilepas — tugasnya sudah selesai */if(typeof scanLepas==='function')scanLepas();toast('Penghimpunan tersimpan');viewPenghimpunan();if(!id)setTimeout(function(){if(kwBisaKirim()){kwPopup(saved.id,{baru:true});return;}confirmDialog({title:'Berhasil Disimpan',message:'Cetak kwitansi sekarang?',okText:'Cetak Sekarang',cancelText:'Nanti Saja',icon:SVG_ICONS.dlgBeres}).then(function(__ok){if(__ok)cetakKwitansi(saved.id);});},300);}).catch(handleErr);
}
function delHimpun(id){uiConfirm('Hapus data ini?').then(function(__ok){if(!__ok)return;gas('apiDeletePenghimpunan')(TOKEN,id).then(function(){toast('Terhapus');viewPenghimpunan();}).catch(handleErr);});}

/* ============ KWITANSI ============ */
function terbilang(n){n=Math.floor(Math.abs(Number(n))||0);var s=['','satu','dua','tiga','empat','lima','enam','tujuh','delapan','sembilan','sepuluh','sebelas'];function t(x){if(x<12)return s[x];if(x<20)return t(x-10)+' belas';if(x<100)return t(Math.floor(x/10))+' puluh'+(x%10?' '+t(x%10):'');if(x<200)return 'seratus'+(x%100?' '+t(x%100):'');if(x<1000)return t(Math.floor(x/100))+' ratus'+(x%100?' '+t(x%100):'');if(x<2000)return 'seribu'+(x%1000?' '+t(x%1000):'');if(x<1000000)return t(Math.floor(x/1000))+' ribu'+(x%1000?' '+t(x%1000):'');if(x<1000000000)return t(Math.floor(x/1000000))+' juta'+(x%1000000?' '+t(x%1000000):'');return t(Math.floor(x/1000000000))+' miliar'+(x%1000000000?' '+t(x%1000000000):'');}if(n===0)return 'nol';return t(n).replace(/\s+/g,' ').trim();}
function cetakKwitansi(id){gas('apiGetKwitansi')(TOKEN,id).then(function(res){kwBukaCetak(res.data,res.settings);}).catch(handleErr);}
function buildKwitansiHTML(d,s){
  var det=(d.subJenis||d.jenisDana)+((String(d.subJenis).toLowerCase().indexOf('pilar')>=0&&d.pilar)?' - '+d.pilar:'');
  /* Kode acak (10 huruf pertama id) ikut di QR: tanpa kode itu, halaman
     publik hanya menyatakan kwitansi sah tanpa menampilkan nominal, supaya
     nomor kwitansi yang berurutan tidak bisa disisir untuk melihat donasi. */
  var verifyUrl = window.location.origin + '/public.html?kwitansi=' + encodeURIComponent(d.noKwitansi || d.id)
    + (d.noKwitansi && d.id ? '&kode=' + encodeURIComponent(String(d.id).slice(0, 10)) : '');
  var qrHtml = window.QRCode ? window.QRCode(verifyUrl, { size: 100, colorDark: '#ea6a1e' }).toHTML() : '';
  
  return docShell('Kwitansi '+esc(d.noKwitansi),
    headerHTML(s,'TANDA TERIMA / KWITANSI',d.noKwitansi)+
    '<table class="kv">'+
      rowKV('Telah diterima dari',d.namaDonatur)+
      rowKV('Alamat',d.alamat||'-')+
      rowKV('Jenis Dana',d.jenisDana+' — '+det)+
      (d.program?rowKV('Program',d.program):'')+
      rowKV('Terbilang','<i>'+terbilang(d.jumlah)+' rupiah</i>')+
      rowKV('Metode',(d.metode||'-')+(d.bank?' ('+d.bank+')':''))+
      rowKV('Keterangan',d.keterangan||'-')+
    '</table>'+
    '<div style="display:flex;justify-content:space-between;align-items:center;margin:16px 0">'+
      '<div class="amount-box" style="margin:0;font-size:20px">'+rp(d.jumlah)+'</div>'+
      qrHtml+
    '</div>'+
    signHTML(s,d.petugas,'Penyetor','Petugas / Amil')+
    '<div class="note">Kwitansi ini sah sebagai bukti pembayaran yang dapat diverifikasi secara publik via QR Code. Jazakumullah khairan katsiran. ('+(d.statusBayar==='Pending'?'PENDING':'LUNAS')+')</div>'
  );
}

/* ============ KWITANSI KE WHATSAPP DONATUR ============
   Satu gambar kwitansi (js/lz-kwitansi.js) dipakai untuk dikirim, dilihat, dan dicetak. Pengirimannya lewat mesin
   Broadcast (api/blast.js: kwitansi.kirim): kontak donatur dicari lewat nomor dan TIDAK digandakan, pesan masuk antrean
   dengan jeda aman, statusnya dibaca dari pesan itu sendiri (Terkirim / Menunggu / Gagal). */
var HIMPUN_IDX={}, KWWA={};
function kwBisaKirim(){return canDo('broadcast','create');}
function kwBisaSinkron(){return canDo('broadcast','edit');}
function blastCall(tindakan,data){
  return fetch('/api/blast',{method:'POST',headers:{'Content-Type':'application/json','X-Laz-Token':TOKEN},body:JSON.stringify({tindakan:tindakan,data:data||{},token:TOKEN})})
    .then(function(r){return r.json().catch(function(){throw new Error('Balasan server tidak dikenali');});})
    .then(function(j){if(!j||!j.ok)throw new Error((j&&j.pesan)||'Gagal menghubungi Broadcast');return j;});
}
function kwNomorBersih(v){return String(v||'').replace(/[^0-9+]/g,'');}
function kwNomorSah(v){var n=kwNomorBersih(v).replace(/^\+/,'');return /^(0|62)?8[0-9]{8,12}$/.test(n)||/^[1-9][0-9]{8,16}$/.test(n);}
function kwBadge(r){
  var st=KWWA[r.id];
  if(st){
    var tl=st.waktu?(' pada '+fdate(String(st.waktu).slice(0,10))):'';
    var k={terkirim:['green','Terkirim'],menunggu:['amber','Menunggu'],gagal:['red','Gagal']}[st.status]||['grey','Belum dikirim'];
    return '<span class="badge '+k[0]+'" title="'+esc(k[1]+' ke '+(st.nomor||'')+tl)+'">'+k[1]+'</span>';
  }
  return '<span class="badge grey">'+(kwNomorBersih(r.telepon)?'Belum dikirim':'Belum dikirim (tanpa nomor)')+'</span>';
}
function kwTeks(r){var st=KWWA[r.id];return st?('wa kwitansi '+({terkirim:'terkirim',menunggu:'menunggu',gagal:'gagal'}[st.status]||'')):'wa kwitansi belum dikirim';}
function himpunBaris(r){
  var det=(r.subJenis||r.jenisDana)+((String(r.subJenis).toLowerCase().indexOf('pilar')>=0&&r.pilar)?(' — '+r.pilar):'');
  var frCleaned = cleanFR(r.fundraising);
  var frText = '<div class="muted" style="font-size:11px;margin-top:2px">FR: ' + esc(frCleaned) + '</div>';
  var wa = kwBisaKirim() ? '<button class="icon-btn" title="'+(KWWA[r.id]?'Kirim ulang kwitansi ke WhatsApp':'Kirim kwitansi ke WhatsApp')+'" onclick="kwPopup(\''+r.id+'\')">'+SVG_ICONS.kirim+'</button>' : '';
  var htr='<tr data-id="'+esc(r.id)+'" data-tanggal="'+esc(r.tanggal)+'" data-jenis="'+esc(r.jenisDana)+'" data-metode="'+esc(r.metode)+'" data-fr="'+esc(frCleaned)+'"><td><b>'+esc(r.noKwitansi)+'</b></td><td>'+fdate(r.tanggal)+'</td><td><b>'+esc(r.namaDonatur||'-')+'</b>'+frText+'</td><td><span class="badge blue">'+esc(r.jenisDana)+'</span><div class="muted" style="font-size:11px;margin-top:3px">'+esc(det)+'</div></td><td><span class="badge '+(isTransferMethod(r.metode)?'amber':'green')+'">'+esc(r.metode||'-')+'</span></td><td style="font-weight:700;color:var(--green)">'+rp(r.jumlah)+'</td><td class="kw-wa">'+kwBadge(r)+'</td><td><div class="actions-cell"><button class="icon-btn" title="Kwitansi" aria-label="Cetak kwitansi" onclick="cetakKwitansi(\''+r.id+'\')">'+SVG_ICONS.kwitansi+'</button>'+wa+(canDo('penghimpunan','edit')?'<button class="icon-btn" title="Ubah" aria-label="Ubah" onclick="formHimpun(\''+r.id+'\')">'+SVG_ICONS.pensil+'</button>':'')+(canDo('penghimpunan','delete')?'<button class="icon-btn" title="Hapus" aria-label="Hapus" onclick="delHimpun(\''+r.id+'\')">'+SVG_ICONS.sampah+'</button>':'')+'</div></td></tr>';
  return {r:r, h:htr, tg:String(r.tanggal||'').slice(0,10), jn:String(r.jenisDana||''), mt:String(r.metode||''), fr:String(frCleaned||'').toLowerCase(), c:[r.noKwitansi,fdate(r.tanggal),r.tanggal,r.namaDonatur||'-','FR: '+frCleaned,r.jenisDana,det,r.metode||'-',rp(r.jumlah),r.jumlah,kwTeks(r)].join(' ').toLowerCase()};
}
/* Hanya baris yang statusnya berubah digambar ulang (daftar bisa belasan ribu baris). */
function kwTerapkan(lama){
  var ids={},k;
  for(k in KWWA)ids[k]=1;
  for(k in (lama||{}))ids[k]=1;
  Object.keys(ids).forEach(function(id){
    var a=KWWA[id],b=(lama||{})[id];
    if(lama&&a&&b&&a.status===b.status&&a.nomor===b.nomor)return;
    var e=HIMPUN_IDX[id]; if(!e)return;
    var n=himpunBaris(e.r); e.h=n.h; e.c=n.c;
    var tr=document.querySelector('#himpunTable tbody tr[data-id="'+id+'"]');
    if(tr){var td=tr.querySelector('td.kw-wa'); if(td)td.innerHTML=kwBadge(e.r); var bt=tr.querySelector('.actions-cell .icon-btn[onclick^="kwPopup"]'); if(bt)bt.title=a?'Kirim ulang kwitansi ke WhatsApp':'Kirim kwitansi ke WhatsApp';}
  });
}
function kwMuatStatus(){
  if(!canDo('broadcast','view'))return Promise.resolve();
  var lama=KWWA;
  return blastCall('kwitansi.status').then(function(j){KWWA=j.peta||{};kwTerapkan(lama);}).catch(function(){/* Broadcast tidak terjangkau: kolom tetap "belum" */});
}
function kwPantau(){[4000,12000,30000].forEach(function(ms){setTimeout(function(){if(el('himpunTable'))kwMuatStatus();},ms);});}

/* Logo WhatsApp (gelembung dengan gagang telepon), satu warna mengikuti teks tombol. */
var KW_WA='<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.14-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35zM12.05 21.5h-.01a9.45 9.45 0 0 1-4.82-1.32l-.35-.2-3.58.94.96-3.49-.23-.36a9.43 9.43 0 0 1-1.45-5.03c0-5.21 4.24-9.45 9.46-9.45 2.52 0 4.9.99 6.68 2.77a9.4 9.4 0 0 1 2.76 6.68c0 5.21-4.24 9.46-9.42 9.46zM20.5 3.49A11.4 11.4 0 0 0 12.05 0C5.73 0 .58 5.15.58 11.47c0 2.02.53 3.99 1.53 5.73L.5 24l6.95-1.82a11.43 11.43 0 0 0 5.6 1.43h.01c6.32 0 11.47-5.15 11.47-11.47 0-3.06-1.19-5.94-3.35-8.1z" transform="translate(.4 0) scale(.98)"/></svg>';
function kwBukaCetak(d,s){
  var w=window.open('','_blank');
  d=Object.assign({},d,{__verifikasi:window.location.host+'/public.html?kwitansi='+encodeURIComponent(d.noKwitansi||d.id)});
  LZKwitansi.png(d,s).then(function(g){
    w.document.open();
    w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Kwitansi '+esc(d.noKwitansi)+'</title><style>@page{size:A5 landscape;margin:6mm}html,body{margin:0;background:#e9eaec}.bar{text-align:center;padding:10px;font:14px Arial}.bar a,.bar button{margin:0 4px;padding:8px 14px;border:1px solid #bbb;border-radius:8px;background:#fff;cursor:pointer;text-decoration:none;color:#222;font:14px Arial}img{display:block;width:100%;max-width:1000px;margin:0 auto;background:#fff}@media print{.bar{display:none}html,body{background:#fff}img{max-width:none;width:100%}}</style></head><body><div class="bar"><button onclick="print()">Cetak</button><a href="'+g.dataUrl+'" download="'+esc(g.nama)+'">Unduh gambar</a></div><img src="'+g.dataUrl+'" alt="Kwitansi"></body></html>');
    w.document.close();
  }).catch(function(e){try{w.close();}catch(x){}handleErr(e);});
}

function kwPopup(id,opsi){
  opsi=opsi||{};
  gas('apiGetKwitansi')(TOKEN,id).then(function(res){
    var d=res.data,s=Object.assign({},res.settings,{__linkDonatur:res.linkDonatur?location.origin+res.linkDonatur:''}),sudah=KWWA[id];
    if(!d){toast('Data penghimpunan tidak ditemukan',true);return;}
    if(!kwBisaKirim()){kwBukaCetak(d,s);return;}
    var st=sudah?({terkirim:'Sudah terkirim ke',menunggu:'Menunggu antrean ke',gagal:'Gagal terkirim ke'}[sudah.status]||'Dikirim ke'):'';
    var info=sudah?'<div class="kw-info kw-info-'+esc(sudah.status)+'">'+esc(st)+' <b>'+esc(sudah.nomor||'')+'</b>'+(sudah.waktu?' ('+esc(fdate(String(sudah.waktu).slice(0,10)))+')':'')+'</div>':'';
    var body='<div class="kw-pop">'+(opsi.baru?'<div class="kw-ok">Penghimpunan tersimpan.</div>':'')+info
      +'<div class="kw-prev"><img id="kwPrev" alt="Pratinjau kwitansi" onclick="this.classList.toggle(\'kw-besar\')"><div class="kw-prev-ket" id="kwPrevKet">Menyiapkan kwitansi...</div></div>'
      +'<div class="field"><label>Nomor WhatsApp</label><input id="kwNomor" inputmode="tel" placeholder="0812 3456 7890" value="'+esc(d.telepon||'')+'">'
      +'<div class="muted" style="font-size:11.5px;margin-top:4px">Otomatis tersimpan di kontak Broadcast, tanpa dobel.</div></div>'
      +'<div class="field"><label>Ucapan terima kasih</label><textarea id="kwTeks" rows="6"></textarea></div></div>';
    var foot='<button class="btn btn-ghost" id="kwTidak">Nanti</button><button class="btn btn-ghost" id="kwCetak">'+SVG_ICONS.cetak+' Cetak</button><button class="btn btn-primary" id="kwKirim">'+KW_WA+' '+(sudah?'Kirim ulang':'Kirim')+'</button>';
    openModal('Kirim kwitansi ke WhatsApp donatur',body,foot);
    var mc=el('modalCard'); if(mc)mc.classList.add('kw-modal');
    el('kwTeks').value=LZKwitansi.pesan(d,s);
    var dk=Object.assign({},d,{__verifikasi:window.location.host+'/public.html?kwitansi='+encodeURIComponent(d.noKwitansi||d.id)});
    var gambar=null;
    LZKwitansi.png(dk,s).then(function(g){gambar=g;el('kwPrev').src=g.dataUrl;el('kwPrevKet').textContent='Ketuk gambar untuk memperbesar ('+Math.round(g.base64.length*0.75/1024)+' KB).';}).catch(function(){var k=el('kwPrevKet');if(k)k.textContent='Pratinjau gagal dibuat.';});
    el('kwCetak').onclick=function(){kwBukaCetak(d,s);};
    el('kwTidak').onclick=function(){
      var n=el('kwNomor')?el('kwNomor').value:'';
      closeModal();
      /* Memilih "Tidak" tidak mengirim apa pun, tetapi nomor yang ada tetap disinkronkan ke kontak Broadcast. */
      if(kwNomorSah(n)&&kwBisaSinkron())blastCall('kontak.sinkronDonatur',{daftar:[{nama:d.namaDonatur,nomor:n,alamat:d.alamat}]}).catch(function(){});
    };
    el('kwKirim').onclick=function(){
      var nomor=el('kwNomor').value, teks=el('kwTeks').value.trim(), btn=el('kwKirim');
      clearFieldErrors('.kw-pop');
      if(!kwNomorSah(nomor)){markFieldError('kwNomor','Isi nomor WhatsApp yang sah, mis. 0812 3456 7890');return;}
      if(!teks){markFieldError('kwTeks','Pesan tidak boleh kosong');return;}
      if(!gambar){toast('Tunggu sebentar, kwitansi sedang disiapkan',true);return;}
      btn.disabled=true;btn.textContent='Mengirim...';
      blastCall('kwitansi.kirim',{penghimpunanId:id,nama:d.namaDonatur,nomor:nomor,alamat:d.alamat,teks:teks,base64:gambar.base64,tipe:gambar.tipe,namaBerkas:gambar.nama,paksa:!!sudah})
        .then(function(j){
          closeModal();toast(j.pesan||'Kwitansi masuk antrean WhatsApp');
          if(!j.sudah){var lama=KWWA;KWWA=Object.assign({},KWWA);KWWA[id]={status:'menunggu',waktu:new Date().toISOString(),nomor:nomor,percobaan:1};kwTerapkan(lama);kwPantau();
            /* Nomor yang baru diketik ikut disimpan di data penghimpunan bila sebelumnya kosong. */
            if(!kwNomorBersih(d.telepon)&&canDo('penghimpunan','edit')){gas('apiSavePenghimpunan')(TOKEN,Object.assign({},d,{telepon:nomor})).catch(function(){});}}
        })
        .catch(function(e){btn.disabled=false;btn.innerHTML=KW_WA+' '+(sudah?'Kirim ulang':'Kirim');toast(e.message,true);});
    };
  }).catch(handleErr);
}

function kwSinkronSemua(){
  var seen={},daftar=[];
  (CACHE.himpun||[]).forEach(function(r){
    var n=kwNomorBersih(r.telepon); if(!kwNomorSah(n))return;
    var k=n.replace(/^\+/,'').replace(/^0/,'62'); if(seen[k])return; seen[k]=1;
    daftar.push({nama:r.namaDonatur,nomor:n,alamat:r.alamat});
  });
  if(!daftar.length){toast('Belum ada donatur dengan nomor WhatsApp yang sah');return;}
  confirmDialog({title:'Sinkron Kontak ke Broadcast',message:'Simpan '+daftar.length.toLocaleString('id-ID')+' nomor donatur ke kontak Broadcast? Nomor yang sudah ada tidak digandakan.',okText:'Sinkronkan',cancelText:'Batal',icon:SVG_ICONS.dlgGabung}).then(function(ok){
    if(!ok)return;
    var tot={baru:0,sudahAda:0,tidakSah:0},i=0;
    (function lanjut(){
      if(i>=daftar.length){toast(tot.baru+' kontak baru, '+tot.sudahAda+' sudah ada (tidak digandakan), '+tot.tidakSah+' tidak sah.');return;}
      blastCall('kontak.sinkronDonatur',{daftar:daftar.slice(i,i+300)}).then(function(j){tot.baru+=j.baru;tot.sudahAda+=j.sudahAda;tot.tidakSah+=j.tidakSah;i+=300;lanjut();}).catch(function(e){toast(e.message,true);});
    })();
  });
}

/* ============ PENTASYARUFAN ============ */
var ASHNAF=['Fakir','Miskin','Amil','Muallaf','Riqab (Memerdekakan Budak)','Gharimin (Berhutang)','Fi Sabilillah','Ibnu Sabil'];
var BENTUK=['Uang Tunai','Transfer','Sembako','Beasiswa','Modal Usaha','Bantuan Kesehatan','Bantuan Pendidikan','Bantuan Bencana','Pembangunan','Lainnya'];
function viewPentasyarufan(){gas('apiListPentasyarufan')(TOKEN).then(function(rows){
    var sorted = rows.slice().sort(_urutTerbaru);
    CACHE.tasyaruf=sorted;renderPentasyarufan(sorted);
  }).catch(handleErr);}
function renderPentasyarufan(rows){
  var h='<div class="page-head"><div><h1>Input Pentasyarufan</h1><div class="desc">Catat penyaluran dana</div></div></div>';
  if(canDo('pentasyarufan','create'))h+='<div class="card form-card">'
    +'<div class="form-card-h"><h2>Form Penyaluran Dana</h2><span class="form-hint">Ctrl + Enter untuk menyimpan</span></div>'
    +'<div id="tasyarufFormHost"></div>'
    +'<div class="form-actions"><button class="btn btn-ghost" onclick="formTasyaruf(\'\',\'tasyarufFormHost\')">'+SVG_ICONS.putar+' Reset</button>'
    +'<button class="btn btn-primary" onclick="saveTasyaruf(\'\')">Simpan Penyaluran</button></div></div>';
  var delBtn = canDo('pentasyarufan','delete') ? '<button class="btn btn-sm btn-ghost" style="color:var(--red);border-color:rgba(229,72,77,0.3);margin-left:8px" onclick="openDeleteByDateModal(\'tasyaruf\')">'+SVG_ICONS.sampah+' Hapus Rentang Tanggal</button>' : '';
  h+='<div class="table-wrap"><div class="toolbar"><button class="btn btn-sm btn-ghost" onclick="openImportModal(\'tasyaruf\')">'+SVG_ICONS.unggah+' Impor Data</button><button class="btn btn-sm btn-ghost" onclick="openImportJurnalBerkas()">'+SVG_ICONS.unggah+' Impor Jurnal per Berkas</button><button class="btn btn-sm btn-ghost" onclick="LZJurnalBank.bukaModal()">'+SVG_ICONS.unggah+' Jurnal Rekening Koran</button>'+delBtn+'</div>';
  
  var filterHtml = '<div class="filter-panel" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:12px;padding:12px;background:var(--surface2);border-radius:10px;border:1px solid var(--border)">' +
    '<div class="field" style="margin:0"><label for="tasyTable_search" style="font-size:11px;margin-bottom:4px;font-weight:600">Cari Penerima / Bukti</label><input type="text" id="tasyTable_search" placeholder="Cari..." oninput="applyFilters(\'tasyTable\')" style="padding:6px 10px;font-size:12.5px"></div>' +
    '<div class="field" style="margin:0"><label style="font-size:11px;margin-bottom:4px;font-weight:600">Rentang Tanggal</label>' + rentangHTML('tasyTable_rt', '', '', {rapat:true, kosong:'Semua tanggal'}) + '</div>' +
    '<div class="field" style="margin:0"><label for="tasyTable_filter_type" style="font-size:11px;margin-bottom:4px;font-weight:600">Ashnaf</label>' +
      '<select id="tasyTable_filter_type" onchange="applyFilters(\'tasyTable\')" style="padding:6px 10px;font-size:12.5px">' +
        '<option value="">Semua</option>' +
        '<option value="Fakir">Fakir</option>' +
        '<option value="Miskin">Miskin</option>' +
        '<option value="Amil">Amil</option>' +
        '<option value="Muallaf">Muallaf</option>' +
        '<option value="Gharimin (Berhutang)">Gharimin</option>' +
        '<option value="Fi Sabilillah">Fi Sabilillah</option>' +
        '<option value="Ibnu Sabil">Ibnu Sabil</option>' +
      '</select>' +
    '</div>' +
    '<div class="field" style="margin:0"><label for="tasyTable_filter_method" style="font-size:11px;margin-bottom:4px;font-weight:600">Bentuk Bantuan</label>' +
      '<select id="tasyTable_filter_method" onchange="applyFilters(\'tasyTable\')" style="padding:6px 10px;font-size:12.5px">' +
        '<option value="">Semua</option>' +
        '<option value="Uang Tunai">Uang Tunai</option>' +
        '<option value="Transfer">Transfer</option>' +
        '<option value="Sembako">Sembako</option>' +
        '<option value="Lainnya">Lainnya</option>' +
      '</select>' +
    '</div>' +
    '<div class="field" style="margin:0"><label for="tasyTable_filter_fr" style="font-size:11px;margin-bottom:4px;font-weight:600">Fundraising</label><input type="text" id="tasyTable_filter_fr" placeholder="Nama FR..." oninput="applyFilters(\'tasyTable\')" style="padding:6px 10px;font-size:12.5px"></div>' +
  '</div>';
  
  h+= filterHtml;
  h+='<div style="overflow:auto"><table id="tasyTable"><thead><tr><th>No. Bukti</th><th>Tanggal</th><th>Penerima</th><th>Ashnaf</th><th>Program</th><th>Jumlah</th><th>Status</th><th><span class="sr-only">Aksi</span></th></tr></thead><tbody>';
  if(!rows.length)h+='<tr><td colspan="8"><div class="empty"><div class="big">'+SVG_ICONS.bsrKosong+'</div>Belum ada pentasyarufan.</div></td></tr>';
  var baris=[];
  rows.forEach(function(r){
    var frCleaned = cleanFR(r.fundraising);
    var frText = '<div class="muted" style="font-size:11px;margin-top:2px">FR: ' + esc(frCleaned) + '</div>';
    var htr='<tr data-tanggal="'+esc(r.tanggal)+'" data-jenis="'+esc(r.ashnaf)+'" data-metode="'+esc(r.bentukBantuan)+'" data-fr="'+esc(frCleaned)+'"><td><b>'+esc(r.noBukti)+'</b></td><td>'+fdate(r.tanggal)+'</td><td><b>'+esc(r.namaPenerima||'-')+'</b>'+frText+'</td><td><span class="badge purple">'+esc(r.ashnaf)+'</span></td><td>'+esc(r.program||'-')+'</td><td style="font-weight:700;color:var(--amber)">'+rp(r.jumlah)+'</td><td>'+statusBadge(r.statusSalur||'Tersalur')+'</td><td><div class="actions-cell"><button class="icon-btn" title="Cetak bukti" aria-label="Cetak bukti" onclick="cetakBukti(\''+r.id+'\')">'+SVG_ICONS.kwitansi+'</button>'+(canDo('pentasyarufan','edit')?'<button class="icon-btn" title="Ubah" aria-label="Ubah" onclick="formTasyaruf(\''+r.id+'\')">'+SVG_ICONS.pensil+'</button>':'')+(canDo('pentasyarufan','delete')?'<button class="icon-btn" title="Hapus" aria-label="Hapus" onclick="delTasyaruf(\''+r.id+'\')">'+SVG_ICONS.sampah+'</button>':'')+'</div></td></tr>';
    baris.push({h:htr, tg:String(r.tanggal||'').slice(0,10), jn:String(r.ashnaf||''), mt:String(r.bentukBantuan||''), fr:String(frCleaned||'').toLowerCase(), c:[r.noBukti,fdate(r.tanggal),r.tanggal,r.namaPenerima||'-','FR: '+frCleaned,r.ashnaf,r.program||'-',rp(r.jumlah),r.jumlah,r.statusSalur||'Tersalur'].join(' ').toLowerCase()});
  });
  h+='</tbody></table></div></div>';el('content').innerHTML=h;
  rtPasangFilter('tasyTable');
  tabelBertahap('tasyTable', baris, 8);
  if(canDo('pentasyarufan','create'))formTasyaruf('','tasyarufFormHost');}
function statusBadge(s){s=s||'Lunas';var c=s==='Lunas'||s==='Tersalur'?'green':(s==='Pending'?'amber':'blue');return '<span class="badge '+c+'">'+esc(s)+'</span>';}
function formTasyaruf(id,host){
  var r=id?CACHE.tasyaruf.find(function(x){return x.id===id;}):{};

  var sec1 = fsec(1,'Penyaluran','Kapan disalurkan, untuk golongan dan program apa',
      fld(2,'Tanggal <b class="req">*</b>','<input type="date" id="f_tanggal" value="'+(r.tanggal||today())+'">')
    + fld(2,'No. Bukti','<input id="f_noBukti" value="'+esc(r.noBukti||'')+'" placeholder="Otomatis" '+(id?'':'readonly')+'>')
    + fld(2,'Ashnaf <b class="req">*</b>',selOpt('f_ashnaf',ASHNAF,r.ashnaf))
    + fld(2,'Sumber Dana',selOpt('f_sumberDana',JENIS_TOP,r.sumberDana))
    + fld(2,'Bentuk Bantuan',selOpt('f_bentukBantuan',BENTUK,r.bentukBantuan))
    + fld(2,'Program','<input id="f_program" value="'+esc(r.program||'')+'" placeholder="cth: Bedah Rumah">')
  );

  var sec2 = fsec(2,'Penerima','Identitas mustahik penerima manfaat',
      fld(3,'Nama Penerima (Mustahik) <b class="req">*</b>',
        '<div class="custom-dropdown" id="penerimaDropdown">'
        + '<input id="f_namaPenerima" placeholder="Ketik nama penerima..." value="'+esc(r.namaPenerima||'')+'" autocomplete="off">'
        + '<div class="custom-dropdown-menu hidden" id="penerimaMenu"></div></div>')
    + fld(2,'NIK','<input id="f_nik" value="'+esc(r.nik||'')+'" placeholder="opsional">')
    + fld(2,'Telepon / WA','<input id="f_telepon" value="'+esc(r.telepon||'')+'" placeholder="08...">')
    + fld(5,'Alamat','<input id="f_alamat" value="'+esc(r.alamat||'')+'" placeholder="opsional">')
  );

  var sec3 = fsec(3,'Nominal & Penyaluran','Nilai bantuan dan cara penyerahannya',
      moneyField('f_jumlah',r.jumlah,'Jumlah / Nilai <b class="req">*</b>')
    + fld(2,'Metode',selOpt('f_metode',METODE,r.metode))
    + fld(2,'Status',selOpt('f_statusSalur',['Tersalur','Pending'],r.statusSalur||'Tersalur'))
    + fld(4,'Fundraising <b class="req">*</b>',frInput('f_fundraising',r.fundraising||''))
    + fld(8,'Keterangan','<textarea id="f_keterangan" rows="2" placeholder="Catatan tambahan...">'+esc(r.keterangan||'')+'</textarea>',{cls:'fld-note'})
  );

  var b='<div class="fform">'+sec1+sec2+sec3+'</div>';

  if(host){el(host).innerHTML=b;}
  else{
    openModal(id?'Edit Pentasyarufan':'Catat Pentasyarufan',b,'<button class="btn btn-ghost" onclick="closeModal()">Batal</button><button class="btn btn-primary" onclick="saveTasyaruf(\''+(id||'')+'\')">Simpan</button>');
    var mc2=el('modalCard'); if(mc2) mc2.classList.add('form-modal');
  }

  var uniquePenerima = [];
  (CACHE.tasyaruf || []).forEach(function(x) {
    if (x.namaPenerima && x.namaPenerima !== 'Lazismu Daerah Bantul' && uniquePenerima.indexOf(x.namaPenerima) === -1) {
      uniquePenerima.push(x.namaPenerima);
    }
  });
  uniquePenerima = ['Lazismu Daerah Bantul'].concat(uniquePenerima.slice(0, 100));
  setupSearchDropdown('f_namaPenerima', 'penerimaMenu', uniquePenerima);
  bindMoney('f_jumlah');
}
function saveTasyaruf(id){var f=['tanggal','noBukti','ashnaf','sumberDana','program','namaPenerima','nik','telepon','alamat','jumlah','bentukBantuan','metode','statusSalur','keterangan','fundraising'];var d={};f.forEach(function(k){d[k]=el('f_'+k)?el('f_'+k).value:'';});
  d.jumlah=parseRupiah(d.jumlah);
  clearFieldErrors('.fform');
  var bad=false;
  if(!d.namaPenerima){markFieldError('f_namaPenerima','Nama penerima wajib diisi');bad=true;}
  if(!d.jumlah){markFieldError('f_jumlah','Jumlah wajib diisi');bad=true;}
  if(!d.fundraising){markFieldError('f_fundraising','Fundraising wajib dipilih');bad=true;}
  if(bad){toast('Lengkapi field yang ditandai',true);return;}
  if(id)d.id=id;
  gas('apiSavePentasyarufan')(TOKEN,d).then(function(saved){closeModal();toast('Tersimpan');viewPentasyarufan();if(!id)setTimeout(function(){confirmDialog({title:'Berhasil Disimpan',message:'Cetak bukti penyaluran?',okText:'Cetak Sekarang',cancelText:'Nanti Saja',icon:SVG_ICONS.dlgBeres}).then(function(__ok){if(__ok)cetakBukti(saved.id);});},300);}).catch(handleErr);}
function delTasyaruf(id){uiConfirm('Hapus data ini?').then(function(__ok){if(!__ok)return;gas('apiDeletePentasyarufan')(TOKEN,id).then(function(){toast('Terhapus');viewPentasyarufan();}).catch(handleErr);});}
function cetakBukti(id){gas('apiGetBuktiPentasyarufan')(TOKEN,id).then(function(res){printDoc(buildBuktiHTML(res.data,res.settings));}).catch(handleErr);}
function buildBuktiHTML(d,s){return docShell('Bukti Penyaluran '+esc(d.noBukti),headerHTML(s,'BUKTI PENYALURAN DANA',d.noBukti)+'<table class="kv">'+rowKV('Telah disalurkan kepada',d.namaPenerima)+rowKV('NIK',d.nik||'-')+rowKV('Alamat',d.alamat||'-')+rowKV('Golongan (Ashnaf)',d.ashnaf)+rowKV('Program / Bentuk',(d.program||'-')+' — '+(d.bentukBantuan||'-'))+rowKV('Sumber Dana',d.sumberDana||'-')+rowKV('Terbilang','<i>'+terbilang(d.jumlah)+' rupiah</i>')+rowKV('Keterangan',d.keterangan||'-')+'</table><div class="amount-box">'+rp(d.jumlah)+'</div>'+signHTML(s,d.petugas,'Penerima','Petugas / Amil')+'<div class="note">Bukti ini sah sebagai tanda penyaluran dana sesuai amanah muzakki dan ketentuan syariah.</div>');}

/* ============ DOC/PRINT ============ */
function docShell(title,inner){return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>'+title+'</title><style>@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap");*{box-sizing:border-box}body{font-family:Inter,sans-serif;color:#16161d;margin:0;padding:34px;background:#fff}.doc{max-width:720px;margin:0 auto;border:1px solid #e3e3e8;border-radius:14px;padding:34px 40px}.dh{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #16161d;padding-bottom:16px;margin-bottom:22px}.dh .lg{font-family:Space Grotesk;font-size:22px;font-weight:700}.dh .sm{font-size:12px;color:#6b6b76;margin-top:2px;max-width:330px}.dh .rt{text-align:right}.dh .rt .t{font-family:Space Grotesk;font-weight:700;font-size:15px;letter-spacing:1px}.dh .rt .no{font-size:13px;color:#444;margin-top:4px}table.kv{width:100%;border-collapse:collapse;margin-bottom:18px}table.kv td{padding:7px 0;font-size:14px;vertical-align:top}table.kv td:first-child{width:200px;color:#6b6b76}table.kv td:nth-child(2){width:14px;color:#6b6b76}.amount-box{display:inline-block;background:#f3f3f7;border:1px dashed #16161d;border-radius:10px;padding:10px 22px;font-family:Space Grotesk;font-weight:700;font-size:22px;margin-bottom:26px}.sign{display:flex;justify-content:space-between;margin-top:30px}.sign .col{text-align:center;width:45%;font-size:13px}.sign .sp{height:64px}.sign .nm{border-top:1px solid #16161d;padding-top:6px;font-weight:600}.note{margin-top:26px;font-size:11.5px;color:#6b6b76;border-top:1px solid #eee;padding-top:12px;font-style:italic}@media print{body{padding:0}.doc{border:none}.noprint{display:none}}.bar{text-align:center;margin-top:20px}.bar button{font-family:Inter;background:#16161d;color:#fff;border:none;padding:10px 22px;border-radius:999px;cursor:pointer;font-weight:600}</style></head><body><div class="doc">'+inner+'</div><div class="bar noprint"><button onclick="window.print()">'+SVG_ICONS.cetak+' Cetak / Simpan PDF</button></div></body></html>';}
function headerHTML(s,title,no){var logo=s.logoUrl?'<img src="'+esc(s.logoUrl)+'" style="height:48px;margin-bottom:8px">':'';return '<div class="dh"><div>'+logo+'<div class="lg">'+esc(s.namaLembaga||'Lembaga Amil Zakat')+'</div><div class="sm">'+esc(s.alamat||'')+(s.telepon?' • '+esc(s.telepon):'')+(s.email?' • '+esc(s.email):'')+'</div></div><div class="rt"><div class="t">'+title+'</div><div class="no">No: '+esc(no)+'<br>Tgl: '+fdate(new Date())+'</div></div></div>';}
function rowKV(k,v){return '<tr><td>'+esc(k)+'</td><td>:</td><td><b>'+v+'</b></td></tr>';}
function signHTML(s,petugas,lr,rr){return '';}
function printDoc(html){var w=window.open('','_blank');w.document.open();w.document.write(html);w.document.close();}

/* ============ REKENING ============ */
function viewRekening(){gas('apiListRekening')(TOKEN).then(function(rows){CACHE.rekening=rows;renderRekening(rows);}).catch(handleErr);}
function renderRekening(rows){var add=canDo('rekening','create')?'<button class="btn btn-primary" onclick="formRek()">+ Tambah Rekening</button>':'';
  var h='<div class="page-head"><div><h1>No. Rekening</h1><div class="desc">Rekening bank lembaga</div></div>'+add+'</div>';
  h+='<div class="table-wrap"><div style="overflow:auto"><table><thead><tr><th>Bank</th><th>No. Rekening</th><th>Atas Nama</th><th>Peruntukan</th><th>Status</th><th></th></tr></thead><tbody>';
  if(!rows.length)h+='<tr><td colspan="6"><div class="empty"><div class="big">▢</div>Belum ada rekening.</div></td></tr>';
  rows.forEach(function(r){h+='<tr><td><b>'+esc(r.namaBank)+'</b></td><td>'+esc(r.nomor)+'</td><td>'+esc(r.atasNama)+'</td><td>'+esc(r.fundGroup||'Umum')+'</td><td><span class="badge '+(String(r.aktif)!=='false'?'green':'amber')+'">'+(String(r.aktif)!=='false'?'Aktif':'Nonaktif')+'</span></td><td><div class="actions-cell">'+(canDo('rekening','edit')?'<button class="icon-btn" title="Ubah" aria-label="Ubah" onclick="formRek(\''+r.id+'\')">'+SVG_ICONS.pensil+'</button>':'')+(canDo('rekening','delete')?'<button class="icon-btn" title="Hapus" aria-label="Hapus" onclick="delRek(\''+r.id+'\')">'+SVG_ICONS.sampah+'</button>':'')+'</div></td></tr>';});
  h+='</tbody></table></div></div>';el(window.REK_HOST||'content').innerHTML=h;}
function formRek(id){var r=id?CACHE.rekening.find(function(x){return x.id===id;}):{};
  var b='<div class="row"><div class="field"><label>Nama Bank *</label><input id="r_namaBank" value="'+esc(r.namaBank||'')+'" placeholder="cth: BSI / BCA / Mandiri"></div><div class="field"><label>No. Rekening *</label><input id="r_nomor" value="'+esc(r.nomor||'')+'"></div></div><div class="field"><label>Atas Nama *</label><input id="r_atasNama" value="'+esc(r.atasNama||'')+'"></div><div class="row"><div class="field"><label>Peruntukan Dana</label>'+selOpt('r_fundGroup',['Umum','Zakat','Infak','Sedekah','Wakaf','Amil','Kurban','DSKL'],r.fundGroup||'Umum')+'</div><div class="field"><label>Status</label>'+selOpt('r_aktif',['true','false'],String(r.aktif!==false&&String(r.aktif)!=='false'))+'</div></div>';
  openModal(id?'Edit Rekening':'Tambah Rekening',b,'<button class="btn btn-ghost" onclick="closeModal()">Batal</button><button class="btn btn-primary" onclick="saveRek(\''+(id||'')+'\')">Simpan</button>');}
function saveRek(id){var d={namaBank:el('r_namaBank').value,nomor:el('r_nomor').value,atasNama:el('r_atasNama').value,fundGroup:el('r_fundGroup').value,aktif:el('r_aktif').value};if(!d.namaBank||!d.nomor||!d.atasNama){toast('Bank, nomor & atas nama wajib',true);return;}if(id)d.id=id;gas('apiSaveRekening')(TOKEN,d).then(function(){closeModal();toast('Rekening tersimpan');viewRekening();}).catch(handleErr);}
function delRek(id){uiConfirm('Hapus rekening ini?').then(function(__ok){if(!__ok)return;gas('apiDeleteRekening')(TOKEN,id).then(function(){toast('Terhapus');viewRekening();}).catch(handleErr);});}

/* ============ FUNDRAISING (daftar sumber) ============ */
function viewFundraising(){
  gas('apiPemakaianFundraising')(TOKEN).then(function(d){
    CACHE.fundraising = d.daftar || [];
    renderFundraising(d);
  }).catch(handleErr);
}
function renderFundraising(d){
  var rows = d.daftar || [], pakai = d.pemakaian || {}, akun = d.akun || {};
  var add = canDo('settings','edit')
    ? '<button class="btn btn-primary" onclick="formFr()">+ Tambah Fundraising</button>' : '';
  var h='<div class="page-head"><div><h1>Fundraising</h1><div class="desc">Nama sumber di formulir Penghimpunan. Setiap nama orang sebaiknya punya akun aktif supaya jelas siapa mengisi atas nama siapa.</div></div>'+add+'</div>';
  h+='<div class="table-wrap"><div style="overflow:auto"><table><thead><tr><th>Nama</th><th>Dipakai</th><th>Akun</th><th></th></tr></thead><tbody>';
  if(!rows.length) h+='<tr><td colspan="4"><div class="empty"><div class="big">▢</div>Belum ada nama fundraising.</div></td></tr>';
  rows.forEach(function(n){
    var c = pakai[n]||0;
    var ak = akun[n];
    var selAkun = ak
      ? '<span class="badge '+(ak.aktif?'green':'amber')+'">'+esc(ak.username)+(ak.aktif?'':' · nonaktif')+'</span>'
      : '<span class="muted">belum punya akun</span>';
    var tombolAkun = '';
    if (canDo('settings','edit')) {
      tombolAkun = ak
        ? '<button class="icon-btn" title="Lepas akun" onclick="lepasFrAkun(\''+esc(n).replace(/'/g,"\\'")+'\')">⛓‍💥</button>'
        : '<button class="icon-btn" title="Tautkan / buatkan akun" onclick="formFrAkun(\''+esc(n).replace(/'/g,"\\'")+'\')">👤</button>';
    }
    h+='<tr><td><b>'+esc(n)+'</b></td>'
      + '<td>'+(c?('<span class="badge green">'+c+' transaksi</span>'):'<span class="muted">belum dipakai</span>')+'</td>'
      + '<td>'+selAkun+'</td>'
      + '<td><div class="actions-cell">'+tombolAkun
      + (canDo('settings','edit')?'<button class="icon-btn" title="Ubah nama" onclick="formFr(\''+esc(n).replace(/'/g,"\\'")+'\')">'+SVG_ICONS.pensil+'</button>':'')
      + (canDo('settings','delete')?'<button class="icon-btn" title="Hapus" onclick="delFr(\''+esc(n).replace(/'/g,"\\'")+'\')">'+SVG_ICONS.sampah+'</button>':'')
      + '</div></td></tr>';
  });
  h+='</tbody></table></div></div>';
  h+='<div class="muted" style="font-size:12px;margin-top:10px">Mengubah nama ikut memperbarui transaksi lama. Menghapus hanya mengeluarkannya dari pilihan.</div>';
  el('setFrBody').innerHTML=h;
}
function formFr(nama){
  var edit = !!nama;
  var b='<div class="field"><label>Nama Fundraising *</label>'
    + '<input id="fr_nama" value="'+esc(nama||'')+'" placeholder="cth: Kantor / Qris / nama fundraiser" autocomplete="off"></div>'
    + (edit?'<div class="muted" style="font-size:12px">Transaksi lama yang memakai nama ini ikut diperbarui.</div>':'');
  openModal(edit?'Ubah Nama Fundraising':'Tambah Fundraising', b,
    '<button class="btn btn-ghost" onclick="closeModal()">Batal</button>'
    + '<button class="btn btn-primary" onclick="saveFr('+(edit?('\''+esc(nama).replace(/'/g,"\\'")+'\''):'\'\'')+')">Simpan</button>');
}
function saveFr(namaLama){
  var v=(el('fr_nama').value||'').trim();
  if(!v){ toast('Nama fundraising wajib diisi',true); return; }
  gas('apiSaveFundraising')(TOKEN, v, namaLama||'').then(function(r){
    closeModal();
    CACHE.fundraising = r.daftar || [];
    toast(r.transaksiDiperbarui ? ('Tersimpan, '+r.transaksiDiperbarui+' transaksi ikut diperbarui') : 'Fundraising tersimpan');
    CACHE.dash=null; viewFundraising();
  }).catch(handleErr);
}
function delFr(nama){
  uiConfirm('Hapus "'+nama+'" dari daftar fundraising?').then(function(__ok){
    if(!__ok) return;
    gas('apiDeleteFundraising')(TOKEN, nama).then(function(r){
      CACHE.fundraising = r.daftar || [];
      toast(r.masihDipakai ? ('Terhapus dari pilihan ('+r.masihDipakai+' transaksi lama tetap utuh)') : 'Terhapus');
      viewFundraising();
    }).catch(handleErr);
  });
}
/* Tautkan nama fundraising ke akun yang sudah ada, atau buatkan akun baru
   sekaligus. Sandi hanya wajib bila membuat akun baru. */
function formFrAkun(nama){
  var b='<div class="field"><label>Nama Fundraising</label><input value="'+esc(nama)+'" disabled></div>'
    + '<div class="field"><label>Username akun (kosongkan = disarankan dari nama)</label>'
    + '<input id="fra_username" placeholder="cth: sherli" autocomplete="off"></div>'
    + '<div class="field"><label>Sandi (wajib bila membuat akun baru)</label>'
    + '<input type="password" id="fra_password" placeholder="min 8 karakter, huruf + angka" autocomplete="new-password"></div>'
    + '<div class="muted" style="font-size:12px">Bila username cocok dengan akun yang sudah ada, nama ini dilekatkan ke akun itu. Bila tidak cocok, dibuatkan akun baru dengan izin paket fundraiser (mencatat penghimpunan, melihat donatur, modul fundraising; tanpa hapus, tanpa pengaturan, tanpa kelola user).</div>';
  openModal('Tautkan "'+nama+'" ke Akun', b,
    '<button class="btn btn-ghost" onclick="closeModal()">Batal</button>'
    + '<button class="btn btn-primary" onclick="saveFrAkun(\''+esc(nama).replace(/'/g,"\\'")+'\')">Simpan</button>');
}
function saveFrAkun(nama){
  var u = (el('fra_username').value||'').trim(), p = el('fra_password').value||'';
  gas('apiTautkanFundraising')(TOKEN, { nama: nama, username: u, password: p }).then(function(r){
    closeModal();
    var ak = (r && r.userId) ? '' : '';
    toast(u ? 'Nama "'+nama+'" dilekatkan ke akun.' : 'Akun baru dibuat untuk "'+nama+'". Catat sandinya, tidak bisa dilihat lagi.'+ak);
    CACHE.dash=null; viewFundraising();
  }).catch(handleErr);
}
function lepasFrAkun(nama){
  uiConfirm('Lepas "'+nama+'" dari akunnya? Akunnya tidak dihapus, hanya tidak lagi mengisi atas nama ini.').then(function(__ok){
    if(!__ok) return;
    gas('apiLepasFrAkun')(TOKEN, { nama: nama }).then(function(){
      toast('Tautan dilepas'); viewFundraising();
    }).catch(handleErr);
  });
}

/* ============ LAYANAN (KLL/ULL) ============ */
/* Nama lain kantor yang dipilih orang di layar impor ("ULL Masjid" dibaca
   sebagai ULL Masjid Baiturrahman Aceh). Bisa dilihat dan dihapus di sini
   kalau ternyata pilihannya keliru. */
function lihatAliasKantor(){
  gas('apiDaftarAliasKantor')(TOKEN).then(function(rows){
    var boleh = canDo('layanan','edit');
    var b = rows.length ? '<div class="tabel-geser"><table><thead><tr><th>Tertulis di jurnal</th><th>Dibaca sebagai</th><th>Dipilih oleh</th><th></th></tr></thead><tbody>'
      + rows.map(function(r){ return '<tr><td><b>' + esc(r.tertulis) + '</b></td><td>' + esc(r.daerah ? 'Milik Daerah (bukan kantor)' : r.sendiri ? 'Nama sendiri, kelompok ' + r.tipe + ', tidak didaftarkan' : r.tipe + ' ' + r.nama) + '</td><td class="muted">' + esc(r.oleh || '-') + '</td><td>'
        + (boleh ? '<button class="btn btn-mini btn-ghost" onclick="hapusAliasKantor(\'' + esc(String(r.tertulis).replace(/'/g, '')) + '\')">Hapus</button>' : '') + '</td></tr>'; }).join('')
      + '</tbody></table></div>'
      : '<div class="muted">Belum ada nama lain.</div>';
    openModal('Nama lain kantor dari jurnal', '<p class="muted" style="margin-bottom:10px;font-size:12.5px">Nama di jurnal yang tidak sama dengan daftar kantor, dan kantor yang dipilih untuknya. Dipakai otomatis setiap impor.</p>' + b,
      '<button class="btn btn-ghost" onclick="closeModal()">Tutup</button>');
  }).catch(handleErr);
}
function hapusAliasKantor(nama){
  gas('apiHapusAliasKantor')(TOKEN, nama).then(function(){ toast('Nama lain "' + nama + '" dihapus'); lihatAliasKantor(); }).catch(handleErr);
}
function viewLayanan(){gas('apiListLayanan')(TOKEN).then(function(rows){CACHE.layanan=rows;renderLayanan(rows);}).catch(handleErr);}
function renderLayanan(rows){var add=canDo('layanan','create')?'<button class="btn btn-primary" onclick="formLay()">+ Tambah KLL/ULL</button>':'';add='<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost" onclick="lihatAliasKantor()">Nama lain dari jurnal</button>'+add+'</div>';
  var h='<div class="page-head"><div><h1>Kantor / Unit Layanan</h1><div class="desc">Daftar Kantor Layanan (KLL) & Unit Layanan (ULL)</div></div>'+add+'</div>';
  h+='<div class="table-wrap"><div class="toolbar"><input class="search" placeholder="Cari nama / kode / wilayah..." oninput="filterTable(this.value,\'layTable\')"></div><div style="overflow:auto"><table id="layTable"><thead><tr><th>Tipe</th><th>Kode</th><th>Nama</th><th>Wilayah</th><th>Penanggung Jawab</th><th>Status</th><th></th></tr></thead><tbody>';
  if(!rows.length)h+='<tr><td colspan="7"><div class="empty"><div class="big">⌖</div>Belum ada KLL/ULL.</div></td></tr>';
  rows.forEach(function(r){h+='<tr><td><span class="badge '+(r.tipe==='KLL'?'blue':'purple')+'">'+esc(r.tipe)+'</span></td><td>'+esc(r.kode||'-')+'</td><td><b>'+esc(r.nama)+'</b></td><td>'+esc(r.wilayah||'-')+'</td><td>'+esc(r.penanggungJawab||'-')+'</td><td><span class="badge '+(String(r.aktif)!=='false'?'green':'amber')+'">'+(String(r.aktif)!=='false'?'Aktif':'Nonaktif')+'</span></td><td><div class="actions-cell">'+(canDo('layanan','edit')?'<button class="icon-btn" title="Ubah" aria-label="Ubah" onclick="formLay(\''+r.id+'\')">'+SVG_ICONS.pensil+'</button>':'')+(canDo('layanan','delete')?'<button class="icon-btn" title="Hapus" aria-label="Hapus" onclick="delLay(\''+r.id+'\')">'+SVG_ICONS.sampah+'</button>':'')+'</div></td></tr>';});
  h+='</tbody></table></div></div>';el(window.LAY_HOST||'content').innerHTML=h;}
function formLay(id){var r=id?CACHE.layanan.find(function(x){return x.id===id;}):{tipe:'KLL'};
  var b='<div class="row"><div class="field"><label>Tipe *</label>'+selOpt('l_tipe',['KLL','ULL'],r.tipe||'KLL')+'</div><div class="field"><label>Kode</label><input id="l_kode" value="'+esc(r.kode||'')+'" placeholder="cth: KLL-01"></div></div><div class="field"><label>Nama '+'*</label><input id="l_nama" value="'+esc(r.nama||'')+'" placeholder="cth: Pajangan / Masjid Aceh"></div><div class="row"><div class="field"><label>Wilayah</label><input id="l_wilayah" value="'+esc(r.wilayah||'')+'"></div><div class="field"><label>Penanggung Jawab</label><input id="l_penanggungJawab" value="'+esc(r.penanggungJawab||'')+'"></div></div><div class="row"><div class="field"><label>Telepon</label><input id="l_telepon" value="'+esc(r.telepon||'')+'"></div><div class="field"><label>Status</label>'+selOpt('l_aktif',['true','false'],String(r.aktif!==false&&String(r.aktif)!=='false'))+'</div></div><div class="muted" style="font-size:12px">KLL = Kantor Layanan, ULL = Unit Layanan.</div>';
  openModal(id?'Edit KLL/ULL':'Tambah KLL/ULL',b,'<button class="btn btn-ghost" onclick="closeModal()">Batal</button><button class="btn btn-primary" onclick="saveLay(\''+(id||'')+'\')">Simpan</button>');}
function saveLay(id){var d={tipe:el('l_tipe').value,kode:el('l_kode').value,nama:el('l_nama').value,wilayah:el('l_wilayah').value,penanggungJawab:el('l_penanggungJawab').value,telepon:el('l_telepon').value,aktif:el('l_aktif').value};if(!d.nama){toast('Nama wajib diisi',true);return;}if(id)d.id=id;gas('apiSaveLayanan')(TOKEN,d).then(function(){closeModal();toast('Tersimpan');viewLayanan();}).catch(handleErr);}
function delLay(id){uiConfirm('Hapus data ini?').then(function(__ok){if(!__ok)return;gas('apiDeleteLayanan')(TOKEN,id).then(function(){toast('Terhapus');viewLayanan();}).catch(handleErr);});}

/* ============ LAPORAN (Jurnal + Broadcast) ============ */
var LAP_TAB='himpun';   // tab pertama = rekap penghimpunan per layanan
function viewLaporan(){renderLaporanShell();}
/* ============================================================
   LAPORAN — REKAP PER KANTOR LAYANAN (v9)
   Filter bulan + pencarian layanan. Tiap layanan dibuka jadi
   rincian per pilar/ashnaf, dan tiap pilar bisa dibuka lagi
   menjadi daftar transaksi dengan filter fundraising.
   ============================================================ */
var LAP_SEL = null;                        // layanan yang terbuka
var LAP_PILAR = null;                      // baris tingkat-1 (sub jenis) yang terbuka
var LAP_SUB = null;                        // pilar yang terbuka di dalam sub jenis
var LAP_SORT = { key: 'tanggal', dir: -1 };
var LAP_Q = '';                            // cari transaksi
var LAP_QLAY = '';                         // cari nama KLL/ULL
var LAP_MONTH = 'all';                     // 'all' atau 'YYYY-MM'
var LAP_FR = 'all';                        // filter fundraising di detail pilar

function lapDec(v){ try { return decodeURIComponent(v); } catch(e) { return v; } }
function lapEnc(v){ return encodeURIComponent(String(v == null ? '' : v)); }

/* Tingkat pertama dikelompokkan menurut SUB JENIS (Infak Umum, Infak Terikat,
   Amil, Bagi Hasil Bank, Zakat Mal ...), bukan langsung pilar. Pilar baru
   muncul sebagai tingkat kedua ketika sub jenisnya dibuka — lihat lapPunyaPilar.

   Efek sampingnya disengaja: penerimaan Amil yang pilarnya tertulis
   "Lain-lain" kini masuk ke baris Amil, karena jenis dananya memang Amil. */
function lapPilarOf(r){
  var sub = String(r.subJenis || '').trim();
  if (sub) return sub;
  if (r.pilar && String(r.pilar).trim()) return String(r.pilar).trim();
  return String(r.jenisDana || 'Lainnya').trim();
}
/* Pilar sebenarnya, dipakai untuk rincian tingkat kedua. */
function lapPilarAsli(r){ return String(r.pilar || '').trim() || 'Tanpa pilar'; }
/* Sebuah kelompok layak dibuka per pilar bila isinya menyebar ke lebih dari
   satu pilar — dalam praktiknya Infak Terikat. Kelompok berpilar tunggal
   (mis. Amil) langsung ke daftar transaksi supaya tidak menambah klik. */
function lapPunyaPilar(rows){
  var s = {};
  rows.forEach(function(r){ var p = String(r.pilar || '').trim(); if (p) s[p] = 1; });
  return Object.keys(s).length > 1;
}
function lapKeyOf(r){
  return (window.__lapMode === 'salur') ? (r.ashnaf || 'Lainnya') : lapPilarOf(r);
}
function lapMonthKey(r){ return String(r.tanggal || '').slice(0, 7); }
function lapGroup(rows, keyFn){
  var g = {};
  rows.forEach(function(r){
    var k = keyFn(r) || 'Lainnya';
    if (!g[k]) g[k] = { total: 0, n: 0 };
    g[k].total += Number(r.jumlah) || 0;
    g[k].n++;
  });
  return g;
}
function lapSortedKeys(g){ return Object.keys(g).sort(function(a,b){ return g[b].total - g[a].total; }); }
function lapSum(rows){ return rows.reduce(function(a,r){ return a + (Number(r.jumlah)||0); }, 0); }

/* ---- data terfilter bulan ---- */
function lapRows(){
  var all = window.__lapAll || [];
  if (LAP_MONTH === 'all') return all;
  return all.filter(function(r){ return lapMonthKey(r) === LAP_MONTH; });
}

/* ---- kendali: filter bulan + cari layanan ---- */
function lapFilterBar(){
  var all = window.__lapAll || [];
  var months = {};
  all.forEach(function(r){ var m = lapMonthKey(r); if (m) months[m] = (months[m]||0) + 1; });
  var keys = Object.keys(months).sort().reverse();
  var opt = '<option value="all"' + (LAP_MONTH==='all'?' selected':'') + '>Semua Bulan</option>';
  keys.forEach(function(m){
    var p = m.split('-');
    var label = (BULAN[Number(p[1])] || p[1]) + ' ' + p[0];
    opt += '<option value="' + m + '"' + (LAP_MONTH===m?' selected':'') + '>' + label + '</option>';
  });
  return '<div class="lap-filter">'
    + '<div class="lap-filter-f"><label>Periode</label>'
    + '<select onchange="setLapMonth(this.value)">' + opt + '</select></div>'
    + '<div class="lap-filter-f grow"><label>Cari Kantor Layanan</label>'
    + '<input placeholder="Ketik nama KLL / ULL..." value="' + esc(LAP_QLAY) + '" oninput="setLapQLay(this.value)"></div>'
    + (LAP_MONTH!=='all'||LAP_QLAY ? '<button class="btn btn-sm lap-filter-reset" onclick="lapResetFilter()">Reset</button>' : '')
    + '</div>';
}
function setLapMonth(v){ LAP_MONTH = v; LAP_SEL = null; LAP_PILAR = null; LAP_SUB = null; lapRefreshAll(); }
function setLapQLay(v){ LAP_QLAY = v || ''; lapRefreshList(); }
function lapResetFilter(){ LAP_MONTH='all'; LAP_QLAY=''; LAP_SEL=null; LAP_PILAR=null; LAP_SUB=null; renderLapRekap(window.__lapMode||'himpun'); }

/* ---- ringkasan ---- */
function lapSummary(rows, mode){
  var sLay = 0, sDae = 0, nLay = {};
  rows.forEach(function(r){
    var k = getLayananNameForTx(r), v = Number(r.jumlah) || 0;
    if (k === LAYANAN_DAERAH) sDae += v; else { sLay += v; nLay[k] = 1; }
  });
  var total = sLay + sDae;
  var pct = total ? Math.round(sLay / total * 100) : 0;
  return '<div class="lap-sum">'
    + '<div class="lap-sum-card big"><div class="lap-sum-lbl">Total ' + (mode==='himpun'?'Penghimpunan':'Pentasyarufan') + '</div>'
    + '<div class="lap-sum-val">' + rp(total) + '</div>'
    + '<div class="lap-sum-sub">' + rows.length + ' transaksi</div></div>'
    + '<div class="lap-sum-card"><div class="lap-sum-lbl">Lewat KLL / ULL</div>'
    + '<div class="lap-sum-val">' + rp(sLay) + '</div>'
    + '<div class="lap-sum-sub">' + pct + '% &middot; ' + Object.keys(nLay).length + ' layanan</div></div>'
    + '<div class="lap-sum-card"><div class="lap-sum-lbl">Penghimpunan Daerah</div>'
    + '<div class="lap-sum-val">' + rp(sDae) + '</div>'
    + '<div class="lap-sum-sub">' + (100 - pct) + '% dari total</div></div>'
    + '</div>';
}

/* ---- daftar layanan ---- */
function lapLayananList(rows){
  var g = lapGroup(rows, function(r){ return getLayananNameForTx(r); });
  var keys = lapSortedKeys(g);
  var q = LAP_QLAY.toLowerCase().trim();
  if (q) {
    /* Cocokkan juga KODE layanan — petugas terbiasa mengetik "SDUA",
       sementara yang tampil sudah jadi nama resminya. */
    var master = CACHE.layanan || [];
    keys = keys.filter(function(k){
      if (k.toLowerCase().indexOf(q) >= 0) return true;
      var l = null;
      for (var i = 0; i < master.length; i++) {
        var lbl = (master[i].tipe ? master[i].tipe + ' ' : '') + master[i].nama;
        if (lbl === k) { l = master[i]; break; }
      }
      return !!(l && String(l.kode || '').toLowerCase().indexOf(q) >= 0);
    });
  }
  if (!keys.length) return '<div class="lap-empty">Tidak ada layanan yang cocok.</div>';
  var max = g[keys[0]] ? g[keys[0]].total : 0;
  var h = '<div class="lap-list">';
  keys.forEach(function(k){
    var it = g[k], isDae = (k === LAYANAN_DAERAH), open = (LAP_SEL === k);
    var w = max ? Math.round(it.total / max * 100) : 0;
    h += '<button class="lap-row' + (open?' open':'') + (isDae?' daerah':'') + '" onclick="setLapSel(\'' + lapEnc(k) + '\')">'
      + '<span class="lap-row-bar" style="width:' + w + '%"></span>'
      + '<span class="lap-row-name">' + esc(k) + '<em>' + it.n + ' transaksi</em></span>'
      + '<span class="lap-row-val">' + rp(it.total) + '</span>'
      + '<span class="lap-row-caret">' + (open?'&#9662;':'&#9656;') + '</span></button>';
    if (open) h += '<div class="lap-detail">' + lapDetail(rows, k) + '</div>';
  });
  return h + '</div>';
}

/* ---- rincian pilar / ashnaf sebuah layanan ---- */
function lapDetail(rows, name){
  var mode = window.__lapMode || 'himpun';
  var sub = rows.filter(function(r){ return getLayananNameForTx(r) === name; });
  var total = lapSum(sub);
  var g = lapGroup(sub, lapKeyOf);
  var keys = lapSortedKeys(g);

  var h = '<div class="lap-detail-head">'
    + '<div><b>' + (mode==='himpun'?'Rincian per jenis':'Rincian per ashnaf') + '</b>'
    + ' <span class="muted">&middot; ' + sub.length + ' transaksi</span></div>'
    + '<div class="lap-detail-total">' + rp(total) + '</div></div>'
    + '<table class="lap-table"><thead><tr>'
    + '<th>' + (mode==='himpun'?'Jenis Penerimaan':'Ashnaf') + '</th>'
    + '<th class="num">Transaksi</th><th class="num">Jumlah</th><th class="num">Porsi</th><th></th>'
    + '</tr></thead><tbody>';
  keys.forEach(function(k){
    var pct = total ? Math.round(g[k].total / total * 100) : 0;
    var open = (LAP_PILAR === k);
    var isiK = sub.filter(function(r){ return lapKeyOf(r) === k; });
    /* Hanya kelompok yang menyebar ke beberapa pilar (Infak Terikat) yang
       dibuka menjadi rincian pilar; sisanya langsung ke daftar transaksi. */
    var berpilar = (mode === 'himpun') && lapPunyaPilar(isiK);
    h += '<tr class="' + (open?'on':'') + '"><td>' + esc(k) + '</td>'
      + '<td class="num">' + g[k].n + '</td>'
      + '<td class="num strong">' + rp(g[k].total) + '</td>'
      + '<td class="num"><span class="lap-pct"><i style="width:' + pct + '%"></i></span>' + pct + '%</td>'
      + '<td class="num"><button class="lap-mini" onclick="setLapPilar(\'' + lapEnc(k) + '\')">'
      + (open ? 'Tutup' : (berpilar ? 'Pilar' : 'Detail')) + '</button></td></tr>';
    if (open) {
      h += '<tr class="lap-sub-row"><td colspan="5">'
        + (berpilar ? lapPilarTingkat2(isiK, k, mode) : lapPilarPanel(isiK, k, mode))
        + '</td></tr>';
    }
  });
  h += '</tbody><tfoot><tr><td>Total</td><td class="num">' + sub.length + '</td>'
    + '<td class="num strong">' + rp(total) + '</td><td class="num">100%</td><td></td></tr></tfoot></table>';
  return h;
}

/* ---- tingkat 2: pecahan pilar di dalam satu sub jenis (mis. Infak Terikat) ----
   Tiap pilar tetap bisa dibuka lagi menjadi daftar transaksi lengkap dengan
   filter fundraising, jadi fitur Detail tidak hilang, hanya turun satu tingkat. */
function lapPilarTingkat2(rows, subJenis, mode){
  var total = lapSum(rows);
  var g = lapGroup(rows, lapPilarAsli);
  var keys = lapSortedKeys(g);

  var h = '<div class="lap-pilar-head">'
    + '<div class="lap-pilar-t">' + esc(subJenis) + '</div>'
    + '<div class="lap-pilar-tot"><span>Total</span><b>' + rp(total) + '</b>'
    + '<em>' + rows.length + ' transaksi</em></div></div>'
    + '<table class="lap-table"><thead><tr><th>Pilar</th>'
    + '<th class="num">Transaksi</th><th class="num">Jumlah</th><th class="num">Porsi</th><th></th>'
    + '</tr></thead><tbody>';

  keys.forEach(function(k){
    var pct = total ? Math.round(g[k].total / total * 100) : 0;
    var open = (LAP_SUB === k);
    h += '<tr class="' + (open?'on':'') + '"><td>' + esc(k) + '</td>'
      + '<td class="num">' + g[k].n + '</td>'
      + '<td class="num strong">' + rp(g[k].total) + '</td>'
      + '<td class="num"><span class="lap-pct"><i style="width:' + pct + '%"></i></span>' + pct + '%</td>'
      + '<td class="num"><button class="lap-mini" onclick="setLapSub(\'' + lapEnc(k) + '\')">'
      + (open ? 'Tutup' : 'Detail') + '</button></td></tr>';
    if (open) {
      h += '<tr class="lap-sub-row"><td colspan="5">'
        + lapPilarPanel(rows.filter(function(r){ return lapPilarAsli(r) === k; }), k, mode)
        + '</td></tr>';
    }
  });

  h += '</tbody><tfoot><tr><td>Total</td><td class="num">' + rows.length + '</td>'
    + '<td class="num strong">' + rp(total) + '</td><td class="num">100%</td><td></td></tr></tfoot></table>';
  return h;
}

/* ---- isi satu pilar: filter fundraising + daftar transaksi ---- */
function lapPilarPanel(rows, pilar, mode){
  var frs = {};
  rows.forEach(function(r){ frs[cleanFR(r.fundraising)] = 1; });
  var frKeys = Object.keys(frs).sort();
  var opt = '<option value="all"' + (LAP_FR==='all'?' selected':'') + '>Semua Fundraising</option>';
  frKeys.forEach(function(f){ opt += '<option value="' + esc(f) + '"' + (LAP_FR===f?' selected':'') + '>' + esc(f) + '</option>'; });

  var list = rows.filter(function(r){ return LAP_FR === 'all' || cleanFR(r.fundraising) === LAP_FR; });
  var q = LAP_Q.toLowerCase().trim();
  if (q) list = list.filter(function(r){
    return [r.namaDonatur, r.namaPenerima, r.program, r.fundraising, r.metode].join(' ').toLowerCase().indexOf(q) >= 0;
  });
  var tot = lapSum(list);

  var head = '<div class="lap-pilar-head">'
    + '<div class="lap-pilar-t">' + esc(pilar) + '</div>'
    + '<div class="lap-pilar-ctl">'
    + '<select onchange="setLapFR(this.value)">' + opt + '</select>'
    + '<input placeholder="Cari nama / program..." value="' + esc(LAP_Q) + '" oninput="setLapQ(this.value)">'
    + '</div>'
    + '<div class="lap-pilar-tot"><span>Total tampil</span><b>' + rp(tot) + '</b>'
    + '<em>' + list.length + ' transaksi</em></div>'
    + '</div>';
  return head + lapDetailTable(list, mode);
}
function setLapPilar(enc){
  var k = lapDec(enc);
  LAP_PILAR = (LAP_PILAR === k) ? null : k;
  LAP_SUB = null;                       /* pindah sub jenis: tutup pilar yang terbuka */
  LAP_FR = 'all'; LAP_Q = '';
  lapRefreshList();
}
function setLapSub(enc){
  var k = lapDec(enc);
  LAP_SUB = (LAP_SUB === k) ? null : k;
  LAP_FR = 'all'; LAP_Q = '';
  lapRefreshList();
}
function setLapFR(v){ LAP_FR = v; lapRefreshList(); }
function setLapQ(v){ LAP_Q = v || ''; lapRefreshList(); }

/* ---- tabel transaksi ---- */
function lapDetailTable(list, mode){
  var k = LAP_SORT.key, dir = LAP_SORT.dir;
  list = list.slice().sort(function(a,b){
    var va, vb;
    if (k === 'jumlah') { va = Number(a.jumlah)||0; vb = Number(b.jumlah)||0; }
    else if (k === 'tanggal') { va = String(a.tanggal||''); vb = String(b.tanggal||''); }
    else { va = String(a[k]||'').toLowerCase(); vb = String(b[k]||'').toLowerCase(); }
    return va < vb ? -dir : va > vb ? dir : 0;
  });
  function th(key, label, cls){
    var on = (LAP_SORT.key === key);
    return '<th class="' + (cls||'') + ' sortable' + (on?' on':'') + '" onclick="setLapSort(\'' + key + '\')">'
      + label + '<span class="lap-arw">' + (on ? (LAP_SORT.dir>0?'&#9650;':'&#9660;') : '') + '</span></th>';
  }
  var cols = (mode === 'himpun')
    ? [th('tanggal','Tanggal'), th('namaDonatur','Donatur'), th('program','Program'),
       th('fundraising','Fundraising'), th('metode','Metode'), th('jumlah','Jumlah','num')]
    : [th('tanggal','Tanggal'), th('namaPenerima','Penerima'), th('program','Program'),
       th('fundraising','Fundraising'), th('metode','Metode'), th('jumlah','Jumlah','num')];
  var tot = lapSum(list);
  var h = '<div class="lap-table-wrap"><table class="lap-table sub"><thead><tr>' + cols.join('') + '</tr></thead><tbody>';
  if (!list.length) h += '<tr><td colspan="6" class="muted" style="text-align:center;padding:18px">Tidak ada transaksi cocok.</td></tr>';
  list.forEach(function(r){
    h += '<tr><td>' + fdate(r.tanggal) + '</td>'
      + '<td><b>' + esc((mode==='himpun' ? r.namaDonatur : r.namaPenerima) || '-') + '</b></td>'
      + '<td>' + esc(r.program || '-') + '</td>'
      + '<td>' + esc(cleanFR(r.fundraising)) + '</td>'
      + '<td>' + esc(r.metode || '-') + '</td>'
      + '<td class="num strong">' + rp(r.jumlah) + '</td></tr>';
  });
  h += '</tbody><tfoot><tr><td colspan="5">Total ' + list.length + ' transaksi</td>'
    + '<td class="num strong">' + rp(tot) + '</td></tr></tfoot></table></div>';
  return h;
}

/* ---- render parsial ---- */
function lapRefreshList(){
  var host = el('lapList');
  if (!host) { renderLaporanShell(); return; }
  host.innerHTML = lapLayananList(lapRows());
}
function lapRefreshAll(){
  var s = el('lapSum'), l = el('lapList');
  if (!s || !l) { renderLaporanShell(); return; }
  var rows = lapRows();
  s.innerHTML = lapSummary(rows, window.__lapMode || 'himpun');
  l.innerHTML = lapLayananList(rows);
}
function setLapSel(enc){
  var name = lapDec(enc);
  LAP_SEL = (LAP_SEL === name) ? null : name;
  LAP_PILAR = null; LAP_SUB = null; LAP_FR = 'all'; LAP_Q = '';
  lapRefreshList();
}
function setLapSort(key){
  if (LAP_SORT.key === key) LAP_SORT.dir = -LAP_SORT.dir;
  else LAP_SORT = { key: key, dir: (key==='jumlah'||key==='tanggal') ? -1 : 1 };
  lapRefreshList();
}

/* ---- pemuat tab ---- */
function renderLapRekap(mode){
  window.__lapMode = mode;
  var host = el('lapBody');
  if (!host) return;
  host.innerHTML = '<div class="lap-empty">Memuat data…</div>';
  var api = (mode === 'himpun') ? 'apiListPenghimpunan' : 'apiListPentasyarufan';
  var need = CACHE.layanan ? Promise.resolve(CACHE.layanan) : gas('apiListLayanan')(TOKEN);
  Promise.all([gas(api)(TOKEN), need]).then(function(res){
    var all = res[0] || [];
    CACHE.layanan = res[1] || [];
    if (mode === 'himpun') CACHE.himpun = all; else CACHE.tasyaruf = all;
    window.__lapAll = all;
    var rows = lapRows();
    host.innerHTML = '<div id="lapSum">' + lapSummary(rows, mode) + '</div>'
      + lapFilterBar()
      + '<div id="lapList" class="swap-in">' + lapLayananList(rows) + '</div>';
  }).catch(handleErr);
}

/* ================================================================
   REKAP MEMANJANG PENGHIMPUNAN (7 Desember 2026)
   ----------------------------------------------------------------
   Tabel memanjang ke kanan: baris jenis penerimaan, kolom bulan,
   kolom kecil jumlah jiwa di samping nominal. Saring satu KLL/ULL
   atau seluruh lembaga, atur rentang bulan, lalu bisa diunduh PDF
   (A4 melintang). Semua angkanya dari apiRekapMemanjang; layar ini
   tidak menghitung uang sendiri.
   ================================================================ */
/* Dua mode, satu skema. RM_MODE cuma memilih tabel yang dibaca server dan
   istilah yang dipakai layar; bentuk tabel, PDF, dan grafiknya sama persis
   supaya tidak ada dua jalur gambar yang harus dirawat terpisah. */
var RM_MODE = 'himpun';
var RM_DATA = null, RM_TAHUN = 0, RM_KANTOR = '', RM_DARI = 1, RM_SAMPAI = 12;
var RM_BLN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
var RM_BARIS = [
  { grup: 'ZAKAT' },
  { k: 'zakatPerorangan', inti: 'Zakat Perorangan' },
  { k: 'zakatBadan', inti: 'Zakat Perusahaan/Lembaga' },
  { k: 'zakatFitrah', inti: 'Zakat Fitrah' },
  { grup: 'INFAK' },
  { k: 'infakTerikat', inti: 'Infak Dengan Pembatasan' },
  { k: 'infakUmum', inti: 'Infak Tanpa Pembatasan' },
  { k: 'csr', inti: 'CSR' },
  { k: 'fidyah', inti: 'DSKL - Fidyah' },
  { k: 'qurban', inti: 'DSKL - Qurban' },
  { k: 'dsklLain', inti: 'DSKL - Lainnya' },
  { grup: 'LAINNYA' },
  { k: 'amil', inti: 'Amil' },
  { k: 'wakaf', inti: 'Wakaf' }
];
var RM_KOMPONEN = [
  { k: 'muzaki', label: 'A. Muzaki', salur: 'A. Penerima Zakat', tebal: 1 },
  { k: 'muzakiBadan', label: 'A.1. Muzaki Badan', salur: 'A.1. Badan / Lembaga', anak: 1 },
  { k: 'muzakiPerorangan', label: 'A.2. Muzaki Perorangan', salur: 'A.2. Perorangan', anak: 1 },
  { k: 'munfik', label: 'B. Munfik', salur: 'B. Penerima Infak', tebal: 1 },
  { k: 'munfikBadan', label: 'B.1. Munfik Badan', salur: 'B.1. Badan / Lembaga', anak: 1 },
  { k: 'munfikPerorangan', label: 'B.2. Munfik Perorangan', salur: 'B.2. Perorangan', anak: 1 },
  { k: 'mudhohi', label: 'C. Mudhohi / Shohibul', salur: 'C. Penerima Qurban', tebal: 1 },
  { k: 'mudhohiRinci', label: 'C.1. Mudhohi', salur: 'C.1. Penerima Qurban', anak: 1 }
];

function rmSalur() { return RM_MODE === 'salur'; }
/* Baris A memakai awalan yang berbeda. "Penyaluran Amil" terdengar seperti
   membelanjakan uang amil, padahal yang dimaksud hak amil yang disalurkan,
   jadi baris itu dibiarkan bernama "Hak Amil" di mode pentasyarufan. */
function rmLabelBaris(r) {
  if (rmSalur()) return r.k === 'amil' ? 'Penyaluran Hak Amil' : 'Penyaluran ' + r.inti;
  return 'Penerimaan ' + r.inti;
}
function rmLabelKomponen(r) { return (rmSalur() && r.salur) ? r.salur : r.label; }
function rmJudul() { return rmSalur() ? 'Rekap Bulanan Pentasyarufan' : 'Rekap Bulanan Penghimpunan'; }
function rmTotalTeks() { return rmSalur() ? 'TOTAL PENYALURAN' : 'TOTAL PENERIMAAN'; }
function rmSeluruhTeks() { return rmSalur() ? 'Seluruh penyaluran' : 'Seluruh penghimpunan'; }

function rmUang(n) { return n ? Number(n).toLocaleString('id-ID') : '–'; }

function rmSetMode(m) {
  m = (m === 'salur') ? 'salur' : 'himpun';
  if (m === 'salur' && !canDo('pentasyarufan', 'view')) return;
  if (m === 'himpun' && !canDo('penghimpunan', 'view')) return;
  if (m === RM_MODE) return;
  RM_MODE = m;
  /* Data lama tidak boleh nyangkut: kalau dibiarkan, tabel Pentasyarufan
     sempat menampilkan angka Penghimpunan sebelum jawaban server datang.
     Kalau tabelnya sedang tampil, mode baru langsung dimuatkan supaya
     pengguna tidak perlu menekan Tampilkan lagi. */
  var adaData = !!RM_DATA;
  RM_DATA = null; RM_KANTOR = '';
  renderMemanjangForm();
  if (adaData) { __ringanMulai(); try { loadRekapMemanjang(); } finally { __ringanSelesai(); } }
}

function rmSubmenu() {
  var b = '';
  function tombol(m, teks) {
    return '<button class="rm-subtab' + (RM_MODE === m ? ' on' : '') + '" onclick="rmSetMode(\'' + m + '\')">' + teks + '</button>';
  }
  /* Tab yang tidak boleh dibuka tidak ditampilkan sama sekali. Akun yang
     hanya punya izin pentasyarufan tetap bisa memakai halaman ini tanpa
     melihat pintu yang akan menolaknya. */
  if (canDo('penghimpunan', 'view')) b += tombol('himpun', 'Rekap Bulanan Penghimpunan');
  if (canDo('pentasyarufan', 'view')) b += tombol('salur', 'Rekap Bulanan Pentasyarufan');
  return '<div class="rm-subtabs">' + b + '</div>';
}

function renderMemanjangForm() {
  var host = el('lapBody');
  if (!host) return;
  /* Akun yang cuma punya satu izin langsung dibawa ke mode yang bisa dibuka. */
  if (RM_MODE === 'himpun' && !canDo('penghimpunan', 'view') && canDo('pentasyarufan', 'view')) RM_MODE = 'salur';
  if (RM_MODE === 'salur' && !canDo('pentasyarufan', 'view') && canDo('penghimpunan', 'view')) RM_MODE = 'himpun';
  if (!RM_TAHUN) RM_TAHUN = new Date().getFullYear();
  if (!CACHE.layanan) {
    host.innerHTML = rmSubmenu() + '<div class="lap-empty">Memuat daftar kantor…</div>';
    gas('apiListLayanan')(TOKEN).then(function (l) { CACHE.layanan = l || []; renderMemanjangForm(); }).catch(handleErr);
    return;
  }
  var nowY = new Date().getFullYear(), yopt = '';
  for (var y = nowY + 1; y >= nowY - 4; y--) yopt += '<option ' + (y === RM_TAHUN ? 'selected' : '') + '>' + y + '</option>';
  var kopt = '<option value=""' + (RM_KANTOR === '' ? ' selected' : '') + '>' + rmSeluruhTeks() + '</option>'
    + '<option value="__daerah"' + (RM_KANTOR === '__daerah' ? ' selected' : '') + '>Daerah sendiri</option>'
    + '<option value="__kl"' + (RM_KANTOR === '__kl' ? ' selected' : '') + '>Semua KL (KLL/ULL)</option>';
  (CACHE.layanan || []).forEach(function (l) {
    if (!l || String(l.aktif) === 'false') return;
    var val = (l.tipe === 'ULL' ? 'ULL ' : 'KLL ') + l.nama;
    kopt += '<option value="' + esc(val) + '"' + (RM_KANTOR === val ? ' selected' : '') + '>' + esc(val) + '</option>';
  });
  var mopt = function (pilih) {
    var o = '';
    for (var m = 1; m <= 12; m++) o += '<option value="' + m + '"' + (m === pilih ? ' selected' : '') + '>' + BULAN[m] + '</option>';
    return o;
  };
  var form = '<div class="fgrid">'
    + fld(12, 'Kantor', '<select id="rm_kantor">' + kopt + '</select>')
    + fld(4, 'Tahun', '<select id="rm_tahun">' + yopt + '</select>')
    + fld(4, 'Dari Bulan', '<select id="rm_dari">' + mopt(RM_DARI) + '</select>')
    + fld(4, 'Sampai Bulan', '<select id="rm_sampai">' + mopt(RM_SAMPAI) + '</select>')
    + '</div>';
  var acts = '<button class="btn btn-primary" onclick="loadRekapMemanjang()">Tampilkan</button>'
    + '<button class="btn" onclick="unduhRekapMemanjang()">' + SVG_ICONS.cetak + ' Unduh PDF</button>';
  var desc = rmSalur()
    ? 'Nominal penyaluran per bulan memanjang ke kanan; kolom kecil di sebelahnya berisi jumlah penerima. Sumbernya buku Pentasyarufan, kantor dibaca dari nama penerima atau program.'
    : 'Nominal per bulan memanjang ke kanan; kolom kecil di sebelahnya berisi jumlah muzaki / munfik / mudhohi. Bisa disaring satu KLL/ULL.';
  host.innerHTML = rmSubmenu()
    + '<div class="rm-atas">'
    + lapPanel(rmJudul(), desc, form, acts)
    + '<div id="rmGrafikSlot" class="rm-sisi">' + (RM_DATA ? '' : rmGrafikKosong()) + '</div>'
    + '</div>'
    + '<div id="rmHasil" class="lap-result"></div>';
  if (RM_DATA) rmRenderHasil();
}

function loadRekapMemanjang() {
  if (el('rm_kantor')) RM_KANTOR = el('rm_kantor').value;
  if (el('rm_tahun')) RM_TAHUN = Number(el('rm_tahun').value);
  if (el('rm_dari')) RM_DARI = Number(el('rm_dari').value);
  if (el('rm_sampai')) RM_SAMPAI = Number(el('rm_sampai').value);
  var host = el('rmHasil');
  if (host) host.innerHTML = '<div class="lap-empty">Memuat rekapitulasi…</div>';
  gas('apiRekapMemanjang')(TOKEN, { tahun: RM_TAHUN, kantor: RM_KANTOR, bulanDari: RM_DARI, bulanSampai: RM_SAMPAI, mode: RM_MODE })
    .then(function (d) { RM_DATA = d; rmRenderHasil(); })
    .catch(handleErr);
}

function rmKepala(namaKolom, dua, dari, sampai) {
  dari = dari || RM_DARI; sampai = sampai || RM_SAMPAI;
  var h = '<thead><tr><th class="rm-nama">' + namaKolom + '</th>';
  for (var m = dari - 1; m < sampai; m++) h += '<th class="rm-bln" colspan="' + (dua ? 2 : 1) + '">' + RM_BLN[m] + '</th>';
  h += '</tr>';
  if (dua) {
    h += '<tr><th class="rm-nama"></th>';
    for (var m2 = dari - 1; m2 < sampai; m2++) h += '<th class="rm-sub num">Rp</th><th class="rm-sub">jiwa</th>';
    h += '</tr>';
  }
  return h + '</thead>';
}

function rmTabelA(d, dari, sampai) {
  dari = dari || RM_DARI; sampai = sampai || RM_SAMPAI;
  var h = '<table class="rm-tabel">' + rmKepala('Komponen', true, dari, sampai) + '<tbody>';
  /* Jumlah per kelompok di bawah komponennya (pemilik, 11 Desember 2026):
     Zakat dijumlah dari tiga barisnya, begitu pula Infak dan Lainnya.
     Kolom jiwa kelompok Zakat memakai muzaki unik dari server supaya orang
     yang menyalurkan Mal dan Fitrah tidak terhitung dua kali; kelompok
     Infak menjumlah munfik dan mudhohi karena baris Qurban di dalamnya
     tidak punya kolom komponen sendiri di jawaban server. */
  var grupAktif = '', kunciGrup = [];
  var LABEL_JUMLAH = { 'ZAKAT': 'Jumlah Zakat', 'INFAK': 'Jumlah Infak', 'LAINNYA': 'Jumlah Lainnya' };
  function barisJumlah() {
    if (!grupAktif) return '';
    var out = '<tr class="rm-subtotal"><td class="rm-nama">' + (LABEL_JUMLAH[grupAktif] || ('Jumlah ' + grupAktif)) + '</td>';
    for (var m = dari - 1; m < sampai; m++) {
      var tot = 0, jw = 0;
      kunciGrup.forEach(function (k) {
        var c = (d.penerimaan[k] || [])[m];
        if (c) { tot += Number(c.n) || 0; jw += Number(c.j) || 0; }
      });
      var komp = d.komponen || {};
      if (grupAktif === 'ZAKAT' && komp.muzaki) jw = Number(komp.muzaki[m]) || 0;
      else if (grupAktif === 'INFAK' && komp.munfik) jw = (Number(komp.munfik[m]) || 0) + (Number((komp.mudhohi || [])[m]) || 0);
      out += '<td class="num">' + rmUang(tot) + '</td><td class="rm-jml">' + (jw || '–') + '</td>';
    }
    return out + '</tr>';
  }
  RM_BARIS.forEach(function (r) {
    if (r.grup) {
      h += barisJumlah();
      grupAktif = r.grup; kunciGrup = [];
      h += '<tr class="rm-grup"><td class="rm-nama">' + r.grup + '</td><td colspan="' + ((sampai - dari + 1) * 2) + '"></td></tr>';
      return;
    }
    kunciGrup.push(r.k);
    h += '<tr><td class="rm-nama rm-anak">' + rmLabelBaris(r) + '</td>';
    for (var m = dari - 1; m < sampai; m++) {
      var c = (d.penerimaan[r.k] || [])[m] || { n: 0, j: 0 };
      h += '<td class="num">' + rmUang(c.n) + '</td><td class="rm-jml">' + (c.j || '–') + '</td>';
    }
    h += '</tr>';
  });
  h += barisJumlah();
  h += '<tr class="rm-total"><td class="rm-nama">' + rmTotalTeks() + '</td>';
  for (var m3 = dari - 1; m3 < sampai; m3++) {
    var tot = 0;
    RM_BARIS.forEach(function (r2) { if (!r2.k) return; var c2 = (d.penerimaan[r2.k] || [])[m3]; if (c2) tot += Number(c2.n) || 0; });
    h += '<td class="num">' + rmUang(tot) + '</td><td class="rm-jml"><b>' + (((d.komponen || {}).total || [])[m3] || '–') + '</b></td>';
  }
  return h + '</tr></tbody></table>';
}

function rmTabelB(d, dari, sampai) {
  dari = dari || RM_DARI; sampai = sampai || RM_SAMPAI;
  var h = '<table class="rm-tabel">' + rmKepala('Komponen', false, dari, sampai) + '<tbody>';
  RM_KOMPONEN.forEach(function (r) {
    h += '<tr class="' + (r.anak ? 'rm-anak1' : '') + '"><td class="rm-nama' + (r.anak ? ' rm-anak' : '') + '">' + rmLabelKomponen(r) + '</td>';
    for (var m = dari - 1; m < sampai; m++) h += '<td class="num">' + (((d.komponen || {})[r.k] || [])[m] || '–') + '</td>';
    h += '</tr>';
  });
  h += '<tr class="rm-total"><td class="rm-nama">TOTAL</td>';
  for (var m2 = dari - 1; m2 < sampai; m2++) h += '<td class="num">' + (((d.komponen || {}).total || [])[m2] || '–') + '</td>';
  return h + '</tr></tbody></table>';
}

function rmTabelC(d, dari, sampai) {
  dari = dari || RM_DARI; sampai = sampai || RM_SAMPAI;
  if (!d.ashnafBoleh) return '<div class="lap-empty">Perlu izin pentasyarufan untuk melihat tabel ini.</div>';
  var h = '<table class="rm-tabel">' + rmKepala(rmSalur() ? 'Ashnaf' : 'Jenis Dana', false, dari, sampai) + '<tbody>';
  var daftar = ['Fakir', 'Miskin', 'Muallaf', 'Riqob', 'Ghorim', 'Sabilillah', 'Ibnu Sabil'];
  daftar.forEach(function (a) {
    h += '<tr class="rm-anak1"><td class="rm-nama rm-anak">' + a + '</td>';
    for (var m = dari - 1; m < sampai; m++) h += '<td class="num">' + rmUang(((d.ashnaf || {})[a] || [])[m]) + '</td>';
    h += '</tr>';
  });
  h += '<tr class="rm-total"><td class="rm-nama">TOTAL</td>';
  for (var m2 = dari - 1; m2 < sampai; m2++) {
    var tot = 0;
    daftar.forEach(function (a2) { tot += Number(((d.ashnaf || {})[a2] || [])[m2]) || 0; });
    h += '<td class="num">' + rmUang(tot) + '</td>';
  }
  return h + '</tr></tbody></table>';
}

function rmTabelD(d, dari, sampai) {
  dari = dari || RM_DARI; sampai = sampai || RM_SAMPAI;
  var prog = d.programTerikat || {};
  var nama = Object.keys(prog).sort(function (a, b) { return a.localeCompare(b); });
  if (!nama.length) return '<div class="lap-empty">' + (rmSalur()
    ? 'Belum ada penyaluran pada periode ini.'
    : 'Belum ada penerimaan infak dengan pembatasan pada periode ini.') + '</div>';
  var h = '<table class="rm-tabel">' + rmKepala('Program', false, dari, sampai) + '<tbody>';
  nama.forEach(function (p) {
    h += '<tr class="rm-anak1"><td class="rm-nama rm-anak">' + esc(p) + '</td>';
    for (var m = dari - 1; m < sampai; m++) h += '<td class="num">' + rmUang(prog[p][m]) + '</td>';
    h += '</tr>';
  });
  return h + '</tbody></table>';
}

function rmKartu(judul, sub, isi) {
  return '<div class="rm-kartu"><div class="rm-kartu-h"><span class="t">' + judul + '</span><span class="s">' + sub + '</span></div>'
    + '<div class="rm-geser">' + isi + '</div></div>';
}

/* Deret total per bulan dipakai grafik. Dihitung dari angka yang sudah
   dikirim server, bukan dari tabel DOM, supaya grafik tetap benar walau
   tabel sedang digeser atau satu kartu disembunyikan. */
function rmDeretTotal(d) {
  var a = [];
  for (var m = 0; m < 12; m++) {
    var t = 0;
    Object.keys(d.penerimaan || {}).forEach(function (k) {
      var c = (d.penerimaan[k] || [])[m];
      if (c) t += Number(c.n) || 0;
    });
    a.push(t);
  }
  return a;
}

function rmRupiah(n) {
  /* Dibulatkan ke rupiah penuh: pecahan sen membuat angka panjang dan
     sulit dibaca, apalagi di kartu grafik. */
  return 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
}

/* Ringkasan angka untuk label sumbu grafik. Satuan Indonesia dipakai apa
   adanya (M = miliar, jt = juta, rb = ribu): label harus muat di 50 px
   tanpa mengecilkan huruf sampai tak terbaca. */
function rmRingkas(n) {
  n = Number(n) || 0;
  if (n >= 1e9) return (Math.round(n / 1e8) / 10).toLocaleString('id-ID') + ' M';
  if (n >= 1e6) return (Math.round(n / 1e5) / 10).toLocaleString('id-ID') + ' jt';
  if (n >= 1e3) return Math.round(n / 1e3).toLocaleString('id-ID') + ' rb';
  return String(Math.round(n));
}

/* Garis halus tanpa lonjakan: titik kendali ditaruh mendatar di tengah dua
   titik, jadi kurva tidak pernah melewati nilai terendah/tertinggi aslinya
   (penting untuk angka uang, kurva yang melewati nol akan bohong). */
function rmHalus(pts) {
  if (!pts.length) return '';
  var d = 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
  for (var i = 1; i < pts.length; i++) {
    var a = pts[i - 1], b = pts[i], mx = ((a[0] + b[0]) / 2).toFixed(1);
    d += ' C' + mx + ',' + a[1].toFixed(1) + ' ' + mx + ',' + b[1].toFixed(1)
      + ' ' + b[0].toFixed(1) + ',' + b[1].toFixed(1);
  }
  return d;
}

function rmKartuGrafik(d) {
  var dari = d.bulanDari || 1, sampai = d.bulanSampai || 12;
  var deret = rmDeretTotal(d);
  var n = sampai - dari + 1;
  var maks = 0, liMaks = 0, total = 0;
  for (var i = 0; i < n; i++) {
    var v = deret[dari - 1 + i];
    total += v;
    if (v > maks) { maks = v; liMaks = i; }
  }
  var skala = Math.max(maks, 1);
  /* Lebar 460 sengaja jauh lebih lebar dari tinggi 130: kartu grafik kini
     memakai kolom lebar di kanan panel saringan, dan bentuk melebar
     membuat tingginya tidak menjulang melewati panel. */
  var W = 460, H = 130, kiri = 50, kanan = 10, atas = 12, bawah = 24;
  var pw = W - kiri - kanan, ph = H - atas - bawah;
  function px(i) { return n === 1 ? (kiri + pw / 2) : (kiri + (i / (n - 1)) * pw); }
  function py(v) { return atas + ph - (v / skala) * ph; }
  var pts = [];
  for (var k = 0; k < n; k++) pts.push([px(k), py(deret[dari - 1 + k])]);
  var garis = rmHalus(pts);
  var dasar = (atas + ph).toFixed(1);
  var area = garis + ' L' + px(n - 1).toFixed(1) + ',' + dasar + ' L' + px(0).toFixed(1) + ',' + dasar + ' Z';
  var warna = rmSalur() ? '#0f9d76' : '#ea6a1e';

  var grid = '';
  for (var g = 0; g <= 3; g++) {
    var gy = (atas + (g / 3) * ph).toFixed(1);
    grid += '<line x1="' + kiri + '" y1="' + gy + '" x2="' + (W - kanan) + '" y2="' + gy
      + '" stroke="rgba(100,116,139,' + (g === 3 ? '.2' : '.1') + ')" stroke-width="1"/>';
  }
  var sumbu = '<text class="rm-sumbu" x="' + (kiri - 7) + '" y="' + (atas + 4)
      + '" text-anchor="end">Rp ' + rmRingkas(skala) + '</text>'
    + '<text class="rm-sumbu" x="' + (kiri - 7) + '" y="' + (atas + ph + 3) + '" text-anchor="end">0</text>';

  var label = '';
  for (var b = 0; b < n; b++) {
    label += '<text class="rm-bln" x="' + px(b).toFixed(1) + '" y="' + (H - 8)
      + '" text-anchor="middle">' + RM_BLN[dari - 1 + b] + '</text>';
  }
  var titik = pts.map(function (p, idx) {
    return idx === liMaks ? ''
      : '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="1.9" fill="' + warna
        + '" stroke="#fff" stroke-width="1"/>';
  }).join('');
  var pMaks = pts[liMaks] || [kiri, atas];
  /* Titik tertinggi ditandai, tanpa teks angka di atasnya: angka itu sudah
     ada di kaki kartu, dan dua label "2 juta" berdampingan dengan sumbu
     kiri terbaca berisik. */
  var puncak = '<line x1="' + pMaks[0].toFixed(1) + '" y1="' + pMaks[1].toFixed(1)
      + '" x2="' + pMaks[0].toFixed(1) + '" y2="' + dasar + '" stroke="' + warna
      + '" stroke-opacity=".28" stroke-dasharray="2 3"/>'
    + '<circle cx="' + pMaks[0].toFixed(1) + '" cy="' + pMaks[1].toFixed(1)
      + '" r="4" fill="' + warna + '" stroke="#fff" stroke-width="2"/>';

  var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Grafik '
    + (rmSalur() ? 'penyaluran' : 'penghimpunan') + ' per bulan">'
    + '<defs><linearGradient id="rmGrad" x1="0" y1="0" x2="0" y2="1">'
    + '<stop offset="0%" stop-color="' + warna + '" stop-opacity=".28"/>'
    + '<stop offset="100%" stop-color="' + warna + '" stop-opacity="0"/>'
    + '</linearGradient></defs>'
    + grid + sumbu
    + '<path d="' + area + '" fill="url(#rmGrad)" stroke="none"/>'
    + '<path d="' + garis + '" fill="none" stroke="' + warna + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>'
    + titik + puncak + label + '</svg>';

  var periode = dari === sampai
    ? RM_BLN[dari - 1] + ' ' + d.tahun
    : RM_BLN[dari - 1] + ' – ' + RM_BLN[sampai - 1] + ' ' + d.tahun;
  return '<div class="rm-kartu rm-grafik-kartu">'
    + '<div class="rm-kartu-h"><span class="t">Pertumbuhan ' + (rmSalur() ? 'Pentasyarufan' : 'Penghimpunan') + '</span>'
    + '<span class="s">' + periode + '</span></div>'
    + '<div class="rm-grafik-isi">'
    + '<div class="rm-grafik-total">' + rmRupiah(total) + '</div>'
    + '<div class="rm-grafik-sub">total ' + (rmSalur() ? 'penyaluran' : 'penerimaan') + ' · rata-rata '
    + rmRupiah(total / n) + ' per bulan · tertinggi ' + RM_BLN[dari - 1 + liMaks] + ' ' + rmRupiah(maks) + '</div>'
    + svg
    + '</div></div>';
}

function rmGrafikKosong() {
  return '<div class="rm-kartu rm-grafik-kartu rm-grafik-kosong">'
    + '<div class="rm-kartu-h"><span class="t">Pertumbuhan ' + (rmSalur() ? 'Pentasyarufan' : 'Penghimpunan') + '</span>'
    + '<span class="s">belum ditampilkan</span></div>'
    + '<div class="rm-grafik-isi"><div class="lap-empty">Pilih periode lalu tekan Tampilkan.</div></div></div>';
}

function rmRenderHasil() {
  var host = el('rmHasil');
  if (!host || !RM_DATA) return;
  var d = RM_DATA;
  var kartu = rmKartu('A. ' + (rmSalur() ? 'Penyaluran per Jenis' : 'Penerimaan per Jenis'),
      rmSalur() ? 'Rp · jumlah penerima · geser ke kanan →' : 'Rp · jumlah jiwa · geser ke kanan →', rmTabelA(d))
    + rmKartu('B. ' + (rmSalur() ? 'Penerima Zakat / Infak / Qurban' : 'Komponen Muzaki / Munfik / Mudhohi'),
      'jumlah jiwa unik per bulan', rmTabelB(d))
    + rmKartu('C. ' + (rmSalur() ? 'Ashnaf Penerima' : 'Jenis Dana (Ashnaf)'),
      'penyaluran per ashnaf per bulan', rmTabelC(d))
    + rmKartu('D. ' + (rmSalur() ? 'Penyaluran per Program' : 'Infak Dengan Pembatasan — per Program'),
      rmSalur() ? 'dibaca dari kolom program jurnal' : 'dibaca dari keterangan jurnal', rmTabelD(d));
  /* Grafik pindah ke kanan panel saringan (lihat renderMemanjangForm), jadi
     tabel di bawahnya memakai lebar penuh. Dulu grafik menempel di kanan
     tabel dan memakan 320 px yang membuat tabel terhimpit. */
  host.innerHTML = kartu;
  var slot = el('rmGrafikSlot');
  if (slot) slot.innerHTML = rmKartuGrafik(d);
}

function unduhRekapMemanjang() {
  if (!RM_DATA) return toast('Tampilkan rekapitulasinya dulu, baru diunduh.', true);
  var d = RM_DATA;
  var mode = d.mode || RM_MODE;
  var salur = mode === 'salur';
  var kantorTeks = d.kantor === '__daerah' ? 'Daerah'
    : d.kantor === '__kl' ? 'Semua KL (KLL/ULL)'
    : (d.kantor || (salur ? 'Seluruh penyaluran' : 'Seluruh penghimpunan'));
  var periode = (d.bulanDari === d.bulanSampai)
    ? BULAN[d.bulanDari] + ' ' + d.tahun
    : BULAN[d.bulanDari] + ' – ' + BULAN[d.bulanSampai] + ' ' + d.tahun;
  /* Enam bulan per halaman: 12 bulan sekaligus membuat huruf terlalu kecil
     untuk dibaca di HP. Dengan 6 bulan, kolom tinggal separuh dan huruf bisa
     hampir dua kali lebih besar. */
  var perHal = 6, blok = '', pertama = true;
  function potong(judul, ket, fn) {
    for (var a = d.bulanDari; a <= d.bulanSampai; a += perHal) {
      var z = Math.min(a + perHal - 1, d.bulanSampai);
      var namaPeriode = (a === z) ? BULAN[a] : BULAN[a] + ' – ' + BULAN[z];
      blok += '<div class="blok-hal">'
        + (pertama ? '' : '<div class="jalan"><span>' + esc(kantorTeks) + '</span><span>' + namaPeriode + ' ' + d.tahun + '</span></div>')
        + '<div class="sec-h">' + judul + '<span class="sec-n">' + namaPeriode + (ket ? ' · ' + ket : '') + '</span></div>'
        + fn(d, a, z)
        + '</div>';
      pertama = false;
    }
  }
  potong('A. ' + (salur ? 'Penyaluran per Jenis' : 'Penerimaan per Jenis'), 'rupiah · jumlah jiwa', rmTabelA);
  potong('B. ' + (salur ? 'Penerima Zakat / Infak / Qurban' : 'Komponen Muzaki / Munfik / Mudhohi'), '', rmTabelB);
  potong('C. ' + (salur ? 'Ashnaf Penerima' : 'Jenis Dana (Ashnaf)'), '', rmTabelC);
  potong('D. ' + (salur ? 'Penyaluran per Program' : 'Infak Dengan Pembatasan — per Program'), '', rmTabelD);
  var isi = '<header class="kop">'
    + '<div><div class="lembaga">Lazismu Daerah Bantul</div>'
    + '<div class="sub">Rekap Bulanan ' + (salur ? 'Pentasyarufan' : 'Penghimpunan') + '</div></div>'
    + '<div class="kop-kanan sub">Dicetak ' + new Date().toLocaleDateString('id-ID') + '</div></header>'
    + '<div class="lingkup">'
    + '<div><span class="l">Kantor</span><span class="k">' + esc(kantorTeks) + '</span>'
    + (d.kantor ? '' : '<span class="ket">seluruh lembaga</span>') + '</div>'
    + '<div class="kanan"><span class="l">Periode</span><span class="p">' + periode + '</span></div>'
    + '</div>'
    + blok
    + '<div class="kaki">Jumlah jiwa dihitung unik per nama ' + (salur ? 'penerima' : 'donor')
    + ' per bulan. Sumber: buku besar Lazismu Daerah Bantul.</div>';
  var html = '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Rekap Bulanan ' + esc(kantorTeks) + ' ' + d.tahun + '</title><style>'
    + '@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap");'
    + '@page{size:A4 landscape;margin:10mm 9mm}'
    + '*{box-sizing:border-box}'
    + 'body{font-family:"Inter","Segoe UI",Arial,sans-serif;font-size:8.4pt;line-height:1.4;color:#232329;margin:0;padding:0;'
      + '-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    + '.kop{display:flex;justify-content:space-between;align-items:baseline;gap:16px;'
      + 'border-bottom:1.2pt solid #232329;padding-bottom:5px}'
    + '.lembaga{font-family:"Plus Jakarta Sans","Inter",sans-serif;font-size:9.5pt;font-weight:800;'
      + 'letter-spacing:1.2px;text-transform:uppercase}'
    + '.sub{font-size:8pt;color:#7a8089}'
    + '.kop-kanan{white-space:nowrap}'
    + '.lingkup{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin:9px 0 8px}'
    + '.lingkup .l{display:block;font-size:6.8pt;letter-spacing:1.1px;text-transform:uppercase;color:#9aa0a7;margin-bottom:1px}'
    + '.lingkup .k{font-family:"Plus Jakarta Sans","Inter",sans-serif;font-size:15pt;font-weight:800;letter-spacing:-.2px}'
    + '.lingkup .ket{font-size:8pt;color:#9aa0a7;margin-left:6px}'
    + '.lingkup .kanan{text-align:right}'
    + '.lingkup .p{font-size:10pt;font-weight:600;color:#3d4248}'
    + '.blok-hal + .blok-hal{break-before:page;page-break-before:always}'
    + '.jalan{display:flex;justify-content:space-between;font-size:6.8pt;color:#9aa0a7;'
      + 'text-transform:uppercase;letter-spacing:.9px;padding-bottom:3px;margin-bottom:8px;'
      + 'border-bottom:.35pt solid #eceef1}'
    + '.sec-h{font-family:"Plus Jakarta Sans","Inter",sans-serif;font-size:9.6pt;font-weight:700;'
      + 'margin:2px 0 5px;break-after:avoid}'
    + '.sec-n{font-family:"Inter",sans-serif;font-weight:400;font-size:7.4pt;color:#9aa0a7;margin-left:7px}'
    + 'table.rm-tabel{border-collapse:collapse;width:100%;margin-bottom:3px;font-size:8.7pt}'
    + 'table.rm-tabel thead{display:table-header-group}'
    + 'table.rm-tabel tr{break-inside:avoid}'
    + 'table.rm-tabel th,table.rm-tabel td{padding:3px 5px;border:0;border-bottom:.35pt solid #eceef1;white-space:nowrap}'
    + 'table.rm-tabel thead th{font-size:7.2pt;font-weight:600;color:#6b7178;letter-spacing:.3px;padding-top:0}'
    + 'table.rm-tabel thead tr:first-child th{border-bottom:.6pt solid #c9ced5}'
    + 'table.rm-tabel .rm-nama{text-align:left;min-width:42mm;color:#3d4248}'
    + 'table.rm-tabel .num{text-align:right;font-variant-numeric:tabular-nums;font-feature-settings:"tnum"}'
    + 'table.rm-tabel .rm-bln{text-align:center;border-left:.35pt solid #eceef1;font-weight:700;'
      + 'color:#3d4248;text-transform:uppercase;letter-spacing:.5px}'
    + 'table.rm-tabel .rm-sub{text-align:center;font-size:6.6pt;color:#9aa0a7;font-weight:400;text-transform:lowercase}'
    + 'table.rm-tabel .rm-jml{text-align:right;color:#8a9099;font-size:7pt;border-right:.35pt solid #f2f3f5}'
    + 'table.rm-tabel .rm-grup td{padding-top:9px;padding-bottom:2px;border-bottom:.35pt solid #d7dade;'
      + 'font-family:"Plus Jakarta Sans","Inter",sans-serif;font-size:7.3pt;font-weight:700;'
      + 'letter-spacing:1px;color:#5b6169;text-transform:uppercase}'
    + 'table.rm-tabel .rm-anak{padding-left:10px}'
    + 'table.rm-tabel .rm-total td{border-top:.7pt solid #232329;border-bottom:none;font-weight:700;padding-top:4px}'
    + 'table.rm-tabel .rm-subtotal td{font-weight:700;border-top:.5pt solid #c9ced5}'
    + '.kaki{margin-top:10px;font-size:6.8pt;color:#9aa0a7}'
    + '@media print{.bar{display:none}}'
    + '.bar{text-align:center;margin:14px 0 24px}'
    + '.bar button{font:inherit;font-weight:700;font-size:10pt;background:#232329;color:#fff;border:none;'
      + 'padding:9px 22px;border-radius:8px;cursor:pointer}'
    + '</style></head><body>' + isi
    + '<div class="bar"><button onclick="window.print()">Cetak / Simpan PDF</button></div></body></html>';
  printDoc(html);
}

function renderLaporanShell(){
  var tabs=[['himpun','Detail Penghimpunan'],['memanjang','Rekap Bulanan'],['salur','Detail Pentasyarufan'],
            ['harian','Cetak Harian'],['kwitansi','Cetak Kwitansi'],['a2','Formulir'],
            ['jurnal','Jurnal Penerimaan'],['closing','Closing Bulanan'],['broadcast','Broadcast WhatsApp']];
  var h='<div class="page-head"><div><h1>Laporan</h1><div class="desc">Rekap per kantor layanan, jurnal, dan broadcast</div></div></div>';
  h+='<div class="lap-tabs">'+tabs.map(function(t){
    return '<button class="lap-tab'+(LAP_TAB===t[0]?' on':'')+'" data-tab="'+t[0]+'" onclick="setLapTab(\''+t[0]+'\')">'+t[1]+'</button>';
  }).join('')+'</div>';
  h+='<div id="lapBody"></div>';
  el('content').innerHTML=h;
  if(LAP_TAB==='himpun')renderLapRekap('himpun');
  else if(LAP_TAB==='memanjang')renderMemanjangForm();
  else if(LAP_TAB==='salur')renderLapRekap('salur');
  else if(LAP_TAB==='harian')renderHarianForm();
  else if(LAP_TAB==='kwitansi')renderKwForm();
  else if(LAP_TAB==='a2')renderA2Form();
  else if(LAP_TAB==='jurnal')renderJurnalForm();
  else if(LAP_TAB==='closing')renderClosingForm();
  else renderBroadcastForm();
}
function setLapTab(t){
  __ringanMulai();
  try {
    LAP_TAB=t;
    var tabs=document.querySelectorAll('.lap-tabs .lap-tab');
    if(!tabs.length){renderLaporanShell();return;}
    tabs.forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-tab')===t); });
    var body=el('lapBody'); if(body){ body.classList.remove('swap-in'); void body.offsetWidth; body.classList.add('swap-in'); }
    if(t==='himpun')renderLapRekap('himpun');
    else if(t==='memanjang')renderMemanjangForm();
    else if(t==='salur')renderLapRekap('salur');
    else if(t==='harian')renderHarianForm();
    else if(t==='kwitansi')renderKwForm();
    else if(t==='a2')renderA2Form();
    else if(t==='jurnal')renderJurnalForm();
    else if(t==='closing')renderClosingForm();
    else renderBroadcastForm();
  } finally { __ringanSelesai(); }
}
/* Panel seragam untuk tab Jurnal & Broadcast, mengikuti gaya kartu Laporan. */
function lapPanel(title,desc,inner,actions){
  return '<div class="lap-panel">'
    + '<div class="lap-panel-h"><div class="lap-panel-hd">'
    + '<div class="lap-panel-t">'+title+'</div>'
    + (desc?'<div class="lap-panel-d">'+desc+'</div>':'')
    + '</div></div>'
    + '<div class="lap-panel-b">'+inner+'</div>'
    + (actions?'<div class="lap-panel-a">'+actions+'</div>':'')
    + '</div>';
}

var J_MODE = 'bulan';   /* 'bulan' = satu bulan penuh, 'rentang' = tanggal bebas */

function renderJurnalForm(){
  var now=new Date();
  var yopt='';for(var y=now.getFullYear()+1;y>=now.getFullYear()-3;y--)yopt+='<option '+(y===now.getFullYear()?'selected':'')+'>'+y+'</option>';
  var mopt='';for(var m=1;m<=12;m++)mopt+='<option value="'+m+'" '+((m-1)===now.getMonth()?'selected':'')+'>'+BULAN[m]+'</option>';

  var awalBln = new Date(now.getFullYear(), now.getMonth(), 1);
  var jDari = window.__jDari || rtIso(awalBln);
  var jSampai = window.__jSampai || today();

  var pilihMode = '<div class="j-mode">'
    + '<button type="button" class="j-mode-btn'+(J_MODE==='bulan'?' on':'')+'" onclick="jurnalMode(\'bulan\')">Per Bulan</button>'
    + '<button type="button" class="j-mode-btn'+(J_MODE==='rentang'?' on':'')+'" onclick="jurnalMode(\'rentang\')">Rentang Tanggal</button>'
    + '</div>';

  var form = pilihMode + '<div class="fgrid">'
    + (J_MODE==='bulan'
        ? fld(3,'Bulan','<select id="j_bulan">'+mopt+'</select>')
          + fld(3,'Tahun','<select id="j_tahun">'+yopt+'</select>')
        : fld(6,'Rentang Tanggal', rentangHTML('j_rt', jDari, jSampai)))
    + '</div>';

  var acts='<button class="btn" onclick="loadJurnal()">Lihat Laporan</button>'
    + '<button class="btn btn-primary" onclick="loadJurnalAndDownload()">Unduh Excel</button>'
    + '<button class="btn btn-ghost" onclick="LZJurnalBank.bukaModal()">'+SVG_ICONS.unggah+' Dari Rekening Koran</button>';
  el('lapBody').innerHTML = lapPanel('Jurnal Penerimaan',
      J_MODE==='bulan'
        ? 'Pilih periode, lalu tampilkan rinciannya atau unduh sebagai Excel (.xlsx) sesuai format standar Pusat.'
        : 'Klik kalender, pilih tanggal awal lalu tanggal akhir. Jurnal disusun persis untuk rentang itu.',
      form, acts)
    + '<div id="jurnalPreview" class="lap-result"></div>';

  /* Dropdown bulan/tahun dirapikan sendiri oleh enhancer global. */
  if (J_MODE==='rentang'){
    rentangPasang('j_rt', { dari:jDari, sampai:jSampai, onTerap:function(a,b){
      window.__jDari=a; window.__jSampai=b;
    }});
  }
}

function jurnalMode(m){
  if (J_MODE === m) return;
  J_MODE = m;
  renderJurnalForm();
}

/* Argumen untuk apiJurnalData sesuai mode yang sedang dipakai. */
function jurnalArg(){
  if (J_MODE === 'rentang'){
    var v = rentangNilai('j_rt');
    if (!v.dari || !v.sampai) return null;
    window.__jDari = v.dari; window.__jSampai = v.sampai;
    return [TOKEN, 0, 0, { dari:v.dari, sampai:v.sampai }];
  }
  return [TOKEN, el('j_tahun').value, el('j_bulan').value, null];
}

function loadJurnal(){
  var a = jurnalArg();
  if (!a){ toast('Lengkapi rentang tanggal',true); return; }
  el('jurnalPreview').innerHTML=BOXES_SPINNER;
  gas('apiJurnalData').apply(null,a).then(function(d){
    CACHE.jurnal=d;
    renderJurnalPreview(d);
  }).catch(handleErr);
}

function loadJurnalAndDownload(){
  var a = jurnalArg();
  if (!a){ toast('Lengkapi rentang tanggal',true); return; }
  el('jurnalPreview').innerHTML=BOXES_SPINNER;
  gas('apiJurnalData').apply(null,a).then(function(d){
    CACHE.jurnal=d;
    renderJurnalPreview(d);
    if(d.count>0) exportJurnalXlsx(d);
    else toast('Tidak ada transaksi pada periode ini',true);
  }).catch(handleErr);
}

/* Nominal di jurnal ditulis polos: tanpa "Rp" dan tanpa titik pemisah ribuan,
   supaya bisa langsung disalin ke berkas jurnal tanpa dirapikan lagi. */
function jn(n){ var v = Number(n); return isFinite(v) ? String(Math.round(v)) : ''; }

function renderJurnalPreview(d){
  if(!d.count){el('jurnalPreview').innerHTML='<div class="card empty"><div class="big">'+SVG_ICONS.bsrDokumen+'</div>Tidak ada penerimaan pada '+esc(d.periode)+'.</div>';return;}
  var h='<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:8px"><div><h3>'+esc(d.title)+'</h3><div class="muted" style="font-size:13px">'+esc(d.settings.namaLembaga||'')+' • Periode '+esc(d.periode)+' • '+d.count+' transaksi</div></div><div style="display:flex;gap:8px"><button class="btn btn-ghost btn-sm" style="border:1px solid var(--border)" onclick="copyAllJurnal()">'+SVG_ICONS.salin+' Salin Semua</button><button class="btn btn-primary btn-sm" onclick="exportJurnalXlsx(CACHE.jurnal)">'+SVG_ICONS.unduh+' Unduh .xlsx</button></div></div>';
  h+='<div class="jurnal-scroll"><table><thead><tr><th>Tanggal</th><th>Akun</th><th>Debit</th><th>Kredit</th><th>Keterangan</th></tr></thead><tbody>';
  d.sections.forEach(function(sec, idx){
    h+='<tr style="background:rgba(255,255,255,.03)"><td colspan="5" style="padding:10px 12px"><div style="display:flex;justify-content:space-between;align-items:center;width:100%"><span style="font-weight:700;font-family:var(--head);letter-spacing:.5px">'+esc(sec.title)+'</span><button class="btn btn-ghost btn-xs" onclick="copySectionJurnal('+idx+')" style="padding:2px 6px;font-size:11px;margin:0;border:1px solid var(--border);border-radius:4px;height:24px;line-height:20px;display:flex;align-items:center;gap:4px">'+SVG_ICONS.salin+' Salin Kategori</button></div></td></tr>';
    sec.lines.forEach(function(l){
      h+='<tr><td>'+esc(l.tanggal)+'</td><td>'+esc(l.akun)+'</td><td class="jnum">'+(l.debit!==''?jn(l.debit):'')+'</td><td class="jnum">'+(l.kredit!==''?jn(l.kredit):'')+'</td><td class="muted">'+esc(l.ket)+'</td></tr>';
    });
    h+='<tr><td></td><td style="font-weight:600">Subtotal</td><td colspan="2" class="jnum" style="font-weight:700;color:var(--green)">'+jn(sec.subtotal)+'</td><td></td></tr>';
  });
  h+='<tr><td></td><td style="font-weight:700;font-family:var(--head)">TOTAL PENERIMAAN</td><td colspan="2" class="jnum" style="font-weight:700;color:var(--accent);font-size:15px">'+jn(d.grandTotal)+'</td><td></td></tr>';
  h+='</tbody></table></div></div>';
  el('jurnalPreview').innerHTML=h;
}

function copySectionJurnal(idx) {
  if (!CACHE.jurnal || !CACHE.jurnal.sections || !CACHE.jurnal.sections[idx]) return;
  var sec = CACHE.jurnal.sections[idx];
  
  var lines = [];
  lines.push('Tanggal\tAkun\tDebit\tKredit\tKeterangan');
  
  sec.lines.forEach(function(l) {
    var row = [
      l.tanggal || '',
      l.akun || '',
      l.debit !== '' ? l.debit : '',
      l.kredit !== '' ? l.kredit : '',
      l.ket || ''
    ];
    lines.push(row.join('\t'));
  });
  
  var text = lines.join('\n');
  navigator.clipboard.writeText(text).then(function() {
    toast('Kategori "' + sec.title + '" berhasil disalin ke clipboard');
  }).catch(function(err) {
    toast('Gagal menyalin data', true);
  });
}

function copyAllJurnal() {
  if (!CACHE.jurnal || !CACHE.jurnal.sections) return;
  
  var lines = [];
  lines.push('Kategori\tTanggal\tAkun\tDebit\tKredit\tKeterangan');
  
  CACHE.jurnal.sections.forEach(function(sec) {
    sec.lines.forEach(function(l) {
      var row = [
        sec.title || '',
        l.tanggal || '',
        l.akun || '',
        l.debit !== '' ? l.debit : '',
        l.kredit !== '' ? l.kredit : '',
        l.ket || ''
      ];
      lines.push(row.join('\t'));
    });
  });
  
  var text = lines.join('\n');
  navigator.clipboard.writeText(text).then(function() {
    toast('Seluruh jurnal berhasil disalin ke clipboard');
  }).catch(function(err) {
    toast('Gagal menyalin data', true);
  });
}
function exportJurnalXlsx(d){ if(!siapXLSX()) return;
  var wb = XLSX.utils.book_new();
  
  function buildSheetData(viaType) {
    var aoa = [];
    aoa.push([]); // Row 0 empty
    
    var count = 0;
    d.sections.forEach(function(sec) {
      // Check via type based on title or via parameter if present
      var isKas = sec.title.indexOf('VIA KAS') >= 0;
      if ((viaType === 'KAS' && !isKas) || (viaType === 'BANK' && isKas)) {
        return;
      }
      
      if (count > 0) {
        aoa.push([]);
        aoa.push([]);
      }
      
      // Section header row
      aoa.push(['', sec.title, '', '', '']);
      
      // Transaction rows
      sec.lines.forEach(function(l) {
        var dateVal = l.tanggal;
        var parts = dateVal.split('/');
        if (parts.length === 3) {
          dateVal = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
        }
        aoa.push([
          dateVal,
          l.akun,
          l.debit === '' ? null : Number(l.debit),
          l.kredit === '' ? null : Number(l.kredit),
          l.ket
        ]);
      });
      count++;
    });
    
    return aoa;
  }
  
  var aoaTunai = buildSheetData('KAS');
  var aoaTransfer = buildSheetData('BANK');
  
  var wsTunai = XLSX.utils.aoa_to_sheet(aoaTunai, { cellDates: true });
  var wsTransfer = XLSX.utils.aoa_to_sheet(aoaTransfer, { cellDates: true });
  
  var cols = [{wch:14}, {wch:32}, {wch:15}, {wch:15}, {wch:38}];
  wsTunai['!cols'] = cols;
  wsTransfer['!cols'] = cols;
  
  function formatSheet(ws) {
    for (var key in ws) {
      if (!ws[key]) continue;
      if (ws[key].t === 'd') ws[key].z = 'dd/mm/yyyy';
      /* angka ditulis polos: tanpa pemisah ribuan dan tanpa simbol mata uang */
      else if (ws[key].t === 'n') ws[key].z = '0';
    }
  }
  formatSheet(wsTunai);
  formatSheet(wsTransfer);
  
  XLSX.utils.book_append_sheet(wb, wsTunai, 'Tunai');
  XLSX.utils.book_append_sheet(wb, wsTransfer, 'Transfer');
  
  XLSX.writeFile(wb, 'Jurnal Penerimaan ' + d.periode + '.xlsx');
  toast('File jurnal diunduh');
}
function renderBroadcastForm(){
  var e=today();var st=new Date();st.setDate(st.getDate()-6);var sStr=st.toISOString().slice(0,10);
  var form='<div class="fgrid">'
    + fld(6,'Rentang Tanggal', rentangHTML('bc_rt', sStr, e))
    + '</div>';
  var acts='<button class="btn btn-primary" onclick="loadBroadcast()">Buat Laporan</button>';
  el('lapBody').innerHTML = lapPanel('Broadcast WhatsApp',
      'Klik kalender, pilih tanggal awal lalu tanggal akhir. Sistem menyusun ringkasan siap kirim ke donatur.',
      form, acts)
    + '<div id="bcResult" class="lap-result"></div>';
  rentangPasang('bc_rt', { dari: sStr, sampai: e });
}
function loadBroadcast(){var v=rentangNilai('bc_rt'),s=v.dari,e=v.sampai;if(!s||!e){toast('Lengkapi rentang tanggal',true);return;}el('bcResult').innerHTML=BOXES_SPINNER;
  gas('apiBroadcastReport')(TOKEN,s,e).then(function(d){CACHE.bc=d;renderBroadcastResult(d);}).catch(handleErr);}
/* ================================================================
   TEKS BROADCAST
   ----------------------------------------------------------------
   Rincian dan totalnya dibangun dari daftar baris yang sama, lalu
   totalnya DIHITUNG dari baris-baris itu. Jadi apa yang dijumlahkan
   pembaca pasti sama dengan angka total yang tertulis.

   Kalau ternyata masih ada selisih dengan total dari server (mis.
   ada jenis dana baru yang belum dikenali), selisihnya dimunculkan
   sebagai baris "Lainnya" — bukan disembunyikan.
   ================================================================ */
var BC_LABEL_HIMPUN = [
  ['zakat',        'Zakat'],
  ['infakUmum',    'Infak / Sedekah Umum'],
  ['infakTerikat', 'Infak / Sedekah Terikat'],
  ['amil',         'Amil'],
  ['wakaf',        'Wakaf'],
  ['kurban',       'Kurban'],
  ['fidyah',       'Fidyah'],
  ['dskl',         'DSKL'],
  ['lainnya',      'Lainnya']
];
var BC_LABEL_SALUR = [
  ['zakat',   'Dana Zakat'],
  ['infak',   'Dana Infak / Sedekah'],
  ['amil',    'Dana Amil'],
  ['wakaf',   'Dana Wakaf'],
  ['kurban',  'Dana Kurban'],
  ['dskl',    'Dana DSKL'],
  ['lainnya', 'Dana Lainnya']
];
var BC_LABEL_UMP = [
  ['zakat',        'Zakat'],
  ['infakTerikat', 'Infak Terikat'],
  ['infakUmum',    'Infak Umum'],
  ['amil',         'Amil'],
  ['lainnya',      'Lainnya']
];

/* Ambil hanya pos yang ada isinya, lalu cocokkan jumlahnya dengan
   total dari server; sisa yang tidak terjelaskan ditambahkan sebagai
   baris tersendiri agar penjumlahannya selalu utuh. */
function bcBaris(peta, label, totalServer){
  var out = [];
  label.forEach(function(p){
    var v = Number((peta || {})[p[0]]) || 0;
    if (v !== 0) out.push({ label: p[1], nilai: v });
  });
  var jml = out.reduce(function(a,b){ return a + b.nilai; }, 0);
  var sisa = (Number(totalServer) || 0) - jml;
  if (sisa !== 0) out.push({ label: 'Lainnya (belum terklasifikasi)', nilai: sisa });
  return out;
}
function bcJumlah(baris){ return baris.reduce(function(a,b){ return a + b.nilai; }, 0); }

function buildBroadcastText(d){
  var s = d.settings || {};
  var nm = s.namaLembaga || 'Kantor Lazismu Daerah Bantul';

  var bH = bcBaris(d.himpunBreakdown, BC_LABEL_HIMPUN, d.totalHimpun);
  var bU = bcBaris(d.umpBreakdown,    BC_LABEL_UMP,    d.totalUmp);
  var bS = bcBaris(d.salurBreakdown,  BC_LABEL_SALUR,  d.totalSalurLangsung);

  var totH = bcJumlah(bH), totU = bcJumlah(bU), totS = bcJumlah(bS);
  var totSalur = totS + totU;

  function pos(x){ return '• ' + x.label + ' : *' + rp(x.nilai) + '*'; }

  var L = [];
  L.push('*Bismillahirrahmanirrahim*');
  L.push('');
  L.push('*Laporan Keuangan ' + nm + '*');
  L.push('*' + d.periodeRaw + '*');
  L.push('');

  L.push('*📥 PENERIMAAN DANA*');
  if (bH.length) bH.forEach(function(x){ L.push(pos(x)); });
  else L.push('• Tidak ada penerimaan pada periode ini');
  L.push('*Total Penerimaan : ' + rp(totH) + '*');
  L.push('_' + d.trxHimpun + ' transaksi dari ' + d.donatur + ' donatur_');
  L.push('');

  L.push('*📤 PENYALURAN DANA*');
  if (bS.length) bS.forEach(function(x){ L.push(pos(x)); });
  else L.push('• Tidak ada penyaluran langsung pada periode ini');
  L.push('*Subtotal Penyaluran : ' + rp(totS) + '*');
  L.push('');

  L.push('*💼 UANG MUKA PROGRAM*');
  if (bU.length) bU.forEach(function(x){ L.push(pos(x)); });
  else L.push('• Tidak ada uang muka program pada periode ini');
  L.push('*Subtotal Uang Muka : ' + rp(totU) + '*');
  L.push('');

  L.push('*Total Penyaluran : ' + rp(totSalur) + '*');
  L.push('_' + d.trxTasyaruf + ' transaksi kepada ' + d.mustahik + ' penerima_');
  L.push('');
  L.push('*Selisih Periode Ini : ' + rp(totH - totSalur) + '*');
  L.push('_penerimaan dikurangi penyaluran_');
  L.push('');
  L.push('Jazakumullahu khairan katsiran atas amanah yang telah dititipkan.');

  return L.join('\n');
}

function renderBroadcastResult(d){
  var txt = buildBroadcastText(d);
  var bH = bcBaris(d.himpunBreakdown, BC_LABEL_HIMPUN, d.totalHimpun);
  var bU = bcBaris(d.umpBreakdown,    BC_LABEL_UMP,    d.totalUmp);
  var bS = bcBaris(d.salurBreakdown,  BC_LABEL_SALUR,  d.totalSalurLangsung);
  var totH = bcJumlah(bH), totSalur = bcJumlah(bS) + bcJumlah(bU);
  var cek = d.cek || {himpun:0, tasyaruf:0};
  var cocok = (cek.himpun === 0 && cek.tasyaruf === 0
            && totH === d.totalHimpun && totSalur === d.totalTasyaruf);

  var h = '<div class="card">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">'
      + '<h3>Teks Broadcast (bisa diedit)</h3>'
      + '<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-sm" onclick="copyBC()">'+SVG_ICONS.salin+' Salin</button>'
      + '<button class="btn btn-primary btn-sm" onclick="waBC()">'+SVG_ICONS.kirim+' Kirim via WhatsApp</button></div>'
    + '</div>';

  /* Pemeriksaan penjumlahan ditampilkan terbuka: rincian yang dikirim
     harus benar-benar berjumlah sama dengan total tercatat. */
  h += '<div class="bc-cek ' + (cocok ? 'pas' : 'beda') + '">'
    + '<div class="bc-cek-b"><span>Rincian penerimaan</span><b>' + rp(totH) + '</b></div>'
    + '<div class="bc-cek-b"><span>Total tercatat</span><b>' + rp(d.totalHimpun) + '</b></div>'
    + '<div class="bc-cek-b"><span>Rincian penyaluran (langsung + uang muka)</span><b>' + rp(totSalur) + '</b></div>'
    + '<div class="bc-cek-b"><span>Total tercatat</span><b>' + rp(d.totalTasyaruf) + '</b></div>'
    + '<div class="bc-cek-k">' + (cocok
        ? 'Penjumlahan cocok — rincian pada teks sama persis dengan total transaksi periode ini.'
        : 'Ada selisih ' + rp(Math.abs((d.totalHimpun-totH)) + Math.abs((d.totalTasyaruf-totSalur)))
          + '. Selisihnya sudah dimunculkan sebagai baris tersendiri pada teks, bukan disembunyikan.')
    + '</div></div>';

  h += '<textarea id="bcText" style="min-height:360px;font-family:var(--sans);line-height:1.6">'+esc(txt)+'</textarea>';
  h += '<div class="muted" style="font-size:12px;margin-top:8px">Tanda * membuat teks tebal dan _ membuat miring di WhatsApp.</div></div>';
  el('bcResult').innerHTML = h;
}
function copyBC(){var t=el('bcText');t.select();document.execCommand('copy');toast('Teks disalin');}
function waBC(){var t=el('bcText').value;window.open('https://wa.me/?text='+encodeURIComponent(t),'_blank');}

/* ============ USERS ============ */
function viewUsers(){
  /* daftar KLL/ULL ikut dimuat supaya pilihan "batasi ke kantor" terisi */
  Promise.all([gas('apiListUsers')(TOKEN), gas('apiListLayanan')(TOKEN).catch(function(){return CACHE.layanan||[];})])
    .then(function(res){ CACHE.users=res[0]; CACHE.layanan=res[1]||[]; renderUsers(res[0]); }).catch(handleErr);
}
function renderUsers(rows){var add=canDo('users','create')?'<button class="btn btn-primary" onclick="formUser()">+ Tambah User</button>':'';
  var h='<div class="page-head"><div><h1>Manajemen User</h1><div class="desc">Akun dan hak aksesnya</div></div>'+add+'</div>';
  h+='<div class="table-wrap"><div style="overflow:auto"><table><thead><tr><th>Nama</th><th>Username</th><th>Role</th><th>Kantor</th><th>Status</th><th>Hak Akses</th><th><span class="sr-only">Aksi</span></th></tr></thead><tbody>';
  /* patokan sama dengan Rekening & KLL: apa pun selain 'false' berarti aktif,
     jadi nilai lama yang tersimpan sebagai boolean maupun teks sama-sama terbaca */
  rows.forEach(function(u){var act=String(u.aktif)!=='false';var pc=u.role==='superadmin'?'Semua akses':countPerm(u.permissions)+' izin';
    h+='<tr><td><b>'+esc(u.nama)+'</b></td><td>'+esc(u.username)+'</td><td>'+(u.role==='superadmin'?'<span class="badge purple">Superadmin</span>':'<span class="badge blue">'+esc(u.role||'staff')+'</span>')+'</td><td>'+(u.layanan?'<span class="badge amber">'+esc(u.layanan)+'</span>':'<span class="muted">semua</span>')+'</td><td><span class="badge '+(act?'green':'amber')+'">'+(act?'Aktif':'Nonaktif')+'</span></td><td class="muted">'+pc+'</td><td><div class="actions-cell">'+(canDo('users','edit')?'<button class="icon-btn" title="Ubah" aria-label="Ubah" onclick="formUser(\''+u.id+'\')">'+SVG_ICONS.pensil+'</button>':'')+(canDo('users','delete')?'<button class="icon-btn" title="Hapus" aria-label="Hapus" onclick="delUser(\''+u.id+'\')">'+SVG_ICONS.sampah+'</button>':'')+'</div></td></tr>';});
  h+='</tbody></table></div></div>';el('content').innerHTML=h;}
function countPerm(p){var n=0;p=p||{};Object.keys(p).forEach(function(m){Object.keys(p[m]||{}).forEach(function(a){if(p[m][a])n++;});});return n;}
/* Tabel izin per modul. Dulu menampilkan nama teknis apa adanya ("saldodaerah",
   "pentasyarufan") dengan empat kotak centang untuk semua modul, termasuk yang
   memang tidak punya aksi itu — mudah salah centang dan sulit dibaca orang non
   teknis. Sekarang tiap baris memakai nama manusia beserta penjelasan singkat,
   aksi yang tidak berlaku ditandai sebagai garis, dan ada tombol centang semua
   per baris. */
var AKSI_LABEL = { view:'Lihat', create:'Tambah', edit:'Ubah', delete:'Hapus' };
function permGrid(p){
  p = p || {};
  var meta = PERM_META || {};
  var aksi = meta.actions || [];
  var h = '<div class="perm-bar">Centang apa yang boleh dilakukan pengguna ini. '
    + 'Superadmin selalu boleh semuanya. '
    + '<button type="button" class="perm-semua" onclick="permSemua(true)">Centang semua</button>'
    + '<button type="button" class="perm-semua" onclick="permSemua(false)">Kosongkan</button></div>'
    + '<div class="tabel-geser"><table class="perm-table"><thead><tr><th>Yang boleh diakses</th>'
    + aksi.map(function(a){ return '<th>'+esc(AKSI_LABEL[a] || a)+'</th>'; }).join('')
    + '<th></th></tr></thead><tbody>';
  (meta.modules || []).forEach(function(m){
    var boleh = (meta.aksi && meta.aksi[m]) ? meta.aksi[m] : aksi;
    h += '<tr><td class="perm-m"><b>'+esc((meta.label && meta.label[m]) || m)+'</b>'
      + ((meta.ket && meta.ket[m]) ? '<div class="perm-ket">'+esc(meta.ket[m])+'</div>' : '')
      + '</td>';
    aksi.forEach(function(a){
      if (boleh.indexOf(a) < 0) { h += '<td class="perm-x">&ndash;</td>'; return; }
      var ck = (p[m] && p[m][a]) ? ' checked' : '';
      h += '<td><input type="checkbox" style="width:auto" data-mod="'+esc(m)+'" data-act="'+esc(a)+'"'+ck+'></td>';
    });
    h += '<td class="perm-b"><button type="button" class="perm-semua" onclick="permBaris(this,\''+esc(m)+'\')">semua</button></td></tr>';
  });
  h += '</tbody></table></div>';
  return h;
}
function permSemua(nilai){
  document.querySelectorAll('.perm-table input[type=checkbox]').forEach(function(c){ c.checked = !!nilai; });
}
function permBaris(btn, mod){
  var kotak = [].slice.call(document.querySelectorAll('.perm-table input[data-mod="'+mod+'"]'));
  var semua = kotak.every(function(c){ return c.checked; });
  kotak.forEach(function(c){ c.checked = !semua; });
}
function formUser(id){var u=id?CACHE.users.find(function(x){return x.id===id;}):{role:'staff',aktif:true,permissions:{}};
  var aktif=String(u.aktif)!=='false';
  /* Dua zona berdampingan: identitas akun di kiri, hak akses di kanan. Dulu
     semuanya bertumpuk dalam modal 560px sehingga tabel izinnya terpotong. */
  var kiri='<div class="uf-kiri">'
    +'<div class="uf-judul">Data akun</div>'
    +'<div class="field"><label>Nama Lengkap *</label><input id="u_nama" value="'+esc(u.nama||'')+'"></div>'
    +'<div class="field"><label>Username *</label><input id="u_username" value="'+esc(u.username||'')+'"></div>'
    +'<div class="field"><label>Password '+(id?'(kosongkan jika tetap)':'*')+'</label><input type="password" id="u_password" placeholder="'+(id?'••••••':'min 8 karakter, huruf + angka')+'"></div>'
    +'<div class="field"><label>Role</label>'+selOpt('u_role',(ME&&ME.role==='superadmin')||u.role==='superadmin'?['staff','admin','superadmin']:['staff','admin'],u.role)+'</div>'
    +'<div class="field"><label>Batasi ke kantor layanan</label><select id="u_layanan">'+_opsiLayananUser(u.layanan||'')+'</select>'
      +'<div class="muted" style="font-size:11px;margin-top:4px">Bila diisi, akun hanya melihat saldo kantor itu.</div></div>'
    /* Dulu dropdown berisi teks mentah "true"/"false" — tidak jelas artinya dan
       mudah tersimpan terbalik. Diganti sakelar berlabel. */
    +'<div class="uf-status"><div><div class="uf-status-j">Akun aktif</div>'
      +'<div class="uf-status-k">Kalau dimatikan, akun ini tidak bisa login.</div></div>'
      +'<span class="switch"><input type="checkbox" id="u_aktif"'+(aktif?' checked':'')+'><span class="slider"></span></span></div>'
    +'</div>';
  var kanan='<div class="uf-kanan">'
    +'<div class="uf-judul">Hak akses <span class="muted" style="font-weight:500">— diabaikan jika role Superadmin</span></div>'
    +permGrid(u.permissions)+'</div>';
  openModal(id?'Edit User':'Tambah User','<div class="uf-grid">'+kiri+kanan+'</div>',
    '<button class="btn btn-ghost" onclick="closeModal()">Batal</button><button class="btn btn-primary" onclick="saveUser(\''+(id||'')+'\')">Simpan</button>');
  var mc=el('modalCard'); if(mc) mc.classList.add('user-modal');}
function saveUser(id){var perm={};document.querySelectorAll('.perm-table input[type=checkbox]').forEach(function(c){var m=c.dataset.mod,a=c.dataset.act;perm[m]=perm[m]||{};perm[m][a]=c.checked;});var d={nama:el('u_nama').value,username:el('u_username').value.trim(),role:el('u_role').value,aktif:el('u_aktif').checked,layanan:(el('u_layanan')?el('u_layanan').value:''),permissions:perm};var pw=el('u_password').value;if(pw)d.password=pw;if(id)d.id=id;if(!d.nama||!d.username){toast('Nama & username wajib',true);return;}if(!id&&!pw){toast('Password wajib untuk user baru',true);return;}gas('apiSaveUser')(TOKEN,d).then(function(){closeModal();toast('User tersimpan');viewUsers();}).catch(handleErr);}
function delUser(id){uiConfirm('Hapus user ini?').then(function(__ok){if(!__ok)return;gas('apiDeleteUser')(TOKEN,id).then(function(){toast('User dihapus');viewUsers();}).catch(handleErr);});}

/* ============ SETTINGS ============ */
function viewSettings(){gas('apiGetSettings')(TOKEN).then(function(s){SETTINGS=s;renderSettings(s);}).catch(handleErr);}
var SET_TAB='lembaga';
function renderSettings(s){
  var h='<div class="page-head"><div><h1>Pengaturan</h1><div class="desc">Identitas lembaga, rekening, unit layanan & tampilan</div></div></div>';
  var tabSet=['lembaga|Identitas Lembaga','rekening|No. Rekening','layanan|KLL / ULL','fundraising|Fundraising','hakamil|Hak Amil','saldoawal|Saldo Awal','tampilan|Tampilan'];
  if(canDo('settings','edit')) tabSet.push('perawatan|Perawatan Data');
  h+='<div class="lap-tabs">'+tabSet.map(function(t){var p=t.split('|');return '<button class="lap-tab'+(SET_TAB===p[0]?' on':'')+'" data-tab="'+p[0]+'" onclick="setTab(\''+p[0]+'\')">'+p[1]+'</button>';}).join('')+'</div><div id="setBody"></div>';
  el('content').innerHTML=h;renderSetTab(s);
}
function setTab(t){
  SET_TAB=t;
  var tabs=document.querySelectorAll('.lap-tabs .lap-tab');
  if(!tabs.length){renderSettings(SETTINGS);return;}
  tabs.forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-tab')===t); });
  var body=el('setBody'); if(body){ body.classList.remove('swap-in'); void body.offsetWidth; body.classList.add('swap-in'); }
  renderSetTab(SETTINGS);
}
function renderSetTab(s){var host=el('setBody');if(!host)return;
  if(SET_TAB==='rekening'){host.innerHTML='<div id="setRekBody"></div>';window.REK_HOST='setRekBody';window.LAY_HOST='';viewRekening();}
  else if(SET_TAB==='layanan'){host.innerHTML='<div id="setLayBody"></div>';window.LAY_HOST='setLayBody';window.REK_HOST='';viewLayanan();}
  else if(SET_TAB==='fundraising'){window.REK_HOST='';window.LAY_HOST='';host.innerHTML='<div id="setFrBody"></div>';viewFundraising();}
  else if(SET_TAB==='hakamil'){window.REK_HOST='';window.LAY_HOST='';host.innerHTML='<div class="card set-panel"><h3>Hak Amil dari Setoran KLL/ULL</h3><p class="muted" style="font-size:12.5px;line-height:1.55;margin:6px 0 12px">Setiap setoran kantor layanan dipotong hak amil sesuai persentase di bawah ini; sisanya menjadi <b>saldo KLL</b>. Setoran dengan sub jenis atau pilar yang dikecualikan tidak dipotong sama sekali.</p><div id="haBody"><div class="muted" style="font-size:12.5px">Memuat...</div></div></div>';viewHakAmil();}
  else if(SET_TAB==='saldoawal'){window.REK_HOST='';window.LAY_HOST='';host.innerHTML=saldoAwalHTML();viewSaldoAwal();}
  else if(SET_TAB==='perawatan'){window.REK_HOST='';window.LAY_HOST='';host.innerHTML=perawatanHTML();rentangPasang('hr_rt',{dari:hrAwalBulan(),sampai:today(),onTerap:function(){hrReset();}});cadOtoMuat();}
  else {
    window.REK_HOST='';window.LAY_HOST='';
    host.innerHTML=(SET_TAB==='tampilan')?tampilanHTML(s):lembagaHTML(s);
    if(SET_TAB!=='tampilan' && typeof salamPreview==='function') salamPreview();
  }
}
function lembagaHTML(s){
  var logo = s.logoData || '';
  var logoBox = '<div class="upload-box" onclick="el(\'logoFile\').click()">'
    + (logo ? '<img class="logo-preview" src="' + logo + '">'
            : '<div class="set-logo-ph">Belum ada logo</div>')
    + '<div class="muted" style="font-size:12px;margin-top:8px">Klik untuk unggah (PNG / JPG)</div></div>'
    + '<input type="file" id="logoFile" accept="image/*" style="display:none" onchange="onLogoUpload(event)">'
    + (logo ? '<button class="btn btn-sm btn-ghost" style="width:100%;margin-top:10px" onclick="removeLogo()">Hapus Logo</button>' : '');

  var ident = '<div class="fgrid">'
    + fld(6,'Nama Lembaga','<input id="s_namaLembaga" value="' + esc(s.namaLembaga||'') + '">')
    + fld(6,'Singkatan','<input id="s_singkatan" value="' + esc(s.singkatan||'') + '">')
    + fld(12,'Alamat','<input id="s_alamat" value="' + esc(s.alamat||'') + '">')
    + fld(4,'Telepon','<input id="s_telepon" value="' + esc(s.telepon||'') + '">')
    + fld(4,'Email','<input id="s_email" value="' + esc(s.email||'') + '">')
    + fld(4,'Website','<input id="s_website" value="' + esc(s.website||'') + '">')
    + fld(6,'Legalitas di kwitansi (satu baris tiap teks)','<textarea id="s_kwSk" rows="4">' + esc(s.kwSk||LZKwitansi.skBawaan) + '</textarea>')
    + fld(6,'Ucapan terima kasih kwitansi (WhatsApp)','<textarea id="s_kwPesan" rows="4">' + esc(s.kwPesan||LZKwitansi.templateBawaan) + '</textarea><div class="fld-ket">Isi otomatis: {nama} {jumlah} {jenis} {nomor} {lembaga} {link}</div>')
    + '</div>';

  var salam = '<div class="fgrid">'
    + fld(6,'Judul Sambutan','<input id="s_salamJudul" value="' + esc(s.salamJudul || SALAM_DEFAULT) + '" oninput="salamPreview()">')
    + fld(6,'Baris Kedua','<input id="s_salamSub" value="' + esc(s.salamSub || SALAM_SUB_DEFAULT) + '" oninput="salamPreview()">')
    + '<div class="fld" data-col="12"><label>Pratinjau</label>'
    + '<div class="salam-prev"><div class="salam-prev-t" id="salamPrevT"></div>'
    + '<div class="salam-prev-s" id="salamPrevS"></div></div></div>'
    + '<div class="fld" data-col="12"><div class="salam-tags">'
    + ['{waktu}','{nama}','{namaLengkap}','{lembaga}','{tanggal}'].map(function(t){
        return '<button type="button" class="salam-tag" onclick="salamInsert(\'' + t + '\')">' + t + '</button>';
      }).join('')
    + '<span class="salam-hint">Klik untuk menyisipkan ke Judul Sambutan</span></div></div>'
    + '</div>';

  return '<div class="set-grid">'
    + '<div class="set-side">' + setPanel('Logo Lembaga','Tampil di sidebar, kwitansi, dan dokumen cetak', logoBox) + '</div>'
    + '<div class="set-wide">'
      + setPanel('Identitas','Dipakai pada kop kwitansi dan bukti penyaluran', ident,
          canDo('settings','edit') ? '<button class="btn btn-primary" onclick="saveSettings()">Simpan Identitas</button>' : '')
      + setPanel('Kalimat Sambutan','Tampil di bagian atas dashboard', salam,
          canDo('settings','edit') ? '<button class="btn btn-ghost" onclick="salamReset()">Kembalikan Bawaan</button>'
            + '<button class="btn btn-primary" onclick="saveSalam()">Simpan Sambutan</button>' : '')
    + '</div></div>';
}

function salamPreview(){
  var t = el('s_salamJudul'), u = el('s_salamSub');
  var pt = el('salamPrevT'), ps = el('salamPrevS');
  if (pt && t) pt.textContent = salamRender(t.value);
  if (ps && u) ps.textContent = salamRender(u.value);
}
function salamInsert(tag){
  var t = el('s_salamJudul'); if (!t) return;
  var a = t.selectionStart, b = t.selectionEnd;
  t.value = t.value.slice(0, a) + tag + t.value.slice(b);
  t.focus(); t.setSelectionRange(a + tag.length, a + tag.length);
  salamPreview();
}
function salamReset(){
  var t = el('s_salamJudul'), u = el('s_salamSub');
  if (t) t.value = SALAM_DEFAULT;
  if (u) u.value = SALAM_SUB_DEFAULT;
  salamPreview();
}
function saveSalam(){
  var d = { salamJudul: el('s_salamJudul') ? el('s_salamJudul').value : SALAM_DEFAULT,
            salamSub:   el('s_salamSub')   ? el('s_salamSub').value   : SALAM_SUB_DEFAULT };
  gas('apiSaveSettings')(TOKEN, d).then(function(res){
    SETTINGS = res; toast('Kalimat sambutan tersimpan');
  }).catch(handleErr);
}

/* panel pengaturan — bentuknya sama dengan panel di halaman Laporan */
function setPanel(title,desc,inner,actions){
  return '<div class="lap-panel set-panel">'
    + '<div class="lap-panel-h"><div class="lap-panel-t">'+title+'</div>'
    + (desc?'<div class="lap-panel-d">'+desc+'</div>':'')+'</div>'
    + '<div class="lap-panel-b">'+inner+'</div>'
    + (actions?'<div class="lap-panel-a">'+actions+'</div>':'')
    + '</div>';
}

function tampilanHTML(s){
  var th = localStorage.getItem('laz_theme') || s.theme || 'light';
  var lay = getDashLayout();

  var themeBox = '<div class="set-theme">'
    + '<button class="set-theme-opt' + (th==='light'?' on':'') + '" onclick="setTheme(\'light\')">'
    + '<span class="set-theme-prev light"></span><span class="set-theme-t">Terang</span>'
    + '<span class="set-theme-d">Latar terang, aksen coral</span></button>'
    + '<button class="set-theme-opt' + (th==='dark'?' on':'') + '" onclick="setTheme(\'dark\')">'
    + '<span class="set-theme-prev dark"></span><span class="set-theme-t">Gelap</span>'
    + '<span class="set-theme-d">Nyaman untuk malam hari</span></button>'
    + '</div>';

  /* Label widget diambil dari daftar WIDGETS supaya tidak ada yang tampil
     "undefined" ketika muncul widget yang belum terdaftar di peta lama. */
  var rows = lay.order.map(function(k){
    var w = (typeof WIDGETS !== 'undefined' && WIDGETS[k]) ? WIDGETS[k].t : k;
    return '<label class="set-switch"><span class="set-switch-t">' + esc(w) + '</span>'
      + '<span class="switch"><input type="checkbox" data-w="' + k + '" '
      + (lay.vis[k] !== false ? 'checked' : '') + ' onchange="saveDashLayout()"><span class="slider"></span></span></label>';
  }).join('');

  var h = '<div class="set-grid">'
    + '<div class="set-side">'
      + setPanel('Tema Tampilan','Berlaku untuk perangkat ini saja', themeBox)
      + (canDo('dashboard','view')
          ? setPanel('Link Publik','Bagikan ringkasan tanpa perlu login',
              '<button class="btn" style="width:100%" onclick="openPublicLink()">Kelola Link Publik</button>')
          : '')
    + '</div>'
    + '<div class="set-wide">'
      + setPanel('Widget Dashboard','Pilih kartu yang tampil di halaman dashboard','<div class="set-switch-list">' + rows + '</div>')
    + '</div></div>';
  return h;
}

function setTheme(t){applyTheme(t);applyBranding();if(canDo('settings','edit'))gas('apiSaveSettings')(TOKEN,{theme:t}).then(function(s){SETTINGS=s;}).catch(function(){});renderSetTab(SETTINGS);toast('Tema: '+(t==='dark'?'Gelap':'Terang'));}
function onLogoUpload(e){var f=e.target.files[0];if(!f)return;resizeImg(f,240,function(data){gas('apiSaveSettings')(TOKEN,{logoData:data}).then(function(s){SETTINGS=s;applyBranding();renderSetTab(s);toast('Logo tersimpan');}).catch(handleErr);});}
function removeLogo(){gas('apiSaveSettings')(TOKEN,{logoData:''}).then(function(s){SETTINGS=s;applyBranding();renderSetTab(s);toast('Logo dihapus');}).catch(handleErr);}
function saveDashLayout(){var def=getDashLayout();var vis={};document.querySelectorAll('[data-w]').forEach(function(c){vis[c.getAttribute('data-w')]=c.checked;});var obj={order:def.order,vis:vis};localStorage.setItem('laz_dashlayout',JSON.stringify(obj));if(canDo('settings','edit'))gas('apiSaveSettings')(TOKEN,{dashLayout:JSON.stringify(obj)}).then(function(s){SETTINGS=s;}).catch(function(){});toast('Layout disimpan');}
function saveSettings(){var d={};['namaLembaga','singkatan','alamat','telepon','email','website','salamJudul','salamSub','kwSk','kwPesan'].forEach(function(k){var e=el('s_'+k);if(e)d[k]=e.value;});if(d.kwSk===LZKwitansi.skBawaan)d.kwSk='';if(d.kwPesan===LZKwitansi.templateBawaan)d.kwPesan='';gas('apiSaveSettings')(TOKEN,d).then(function(s){SETTINGS=s;applyBranding();toast('Pengaturan disimpan');}).catch(handleErr);}

/* ============ SHARED ============ */
/* ============ HELPER FORM v8 (seksi, grid, input nominal) ============ */
function parseRupiah(v){ return Number(String(v==null?'':v).replace(/[^\d]/g,'')) || 0; }
function formatRibuan(v){
  var n = String(v==null?'':v).replace(/[^\d]/g,'');
  if(!n) return '';
  return n.replace(/\B(?=(\d{3})+(?!\d))/g,'.');
}
/* Bungkus satu kelompok field jadi seksi bernomor. */
function fsec(no,title,desc,inner){
  // v8-compact: judul & deskripsi seksi dihilangkan agar seluruh form muat
  // dalam satu layar; pemisahnya cukup garis tipis antar kelompok.
  return '<section class="fsec"><div class="fgrid">'+inner+'</div></section>';
}
/* Satu field. col = lebar dalam 12 kolom. */
function fld(col,label,control,opt){
  opt = opt || {};
  // Label dipasangkan ke kontrolnya otomatis dari id pertama di HTML
  // kontrol (input/select/textarea). Dulu hanya yang meminta opt.for yang
  // terpasang, sehingga label Pengaturan dan sebagian form melayang tanpa
  // hubungan (axe: label, 10 input di Pengaturan pada audit 11 Des 2026).
  var autoFor = opt.for || ((control || '').match(/<(?:input|select|textarea)[^>]*\bid="([^"]+)"/) || [])[1] || '';
  // satu atribut class saja — versi sebelumnya menulis class dua kali,
  // dan browser memakai yang pertama sehingga opt.cls selalu terabaikan
  return '<div class="fld'+(opt.cls?' '+opt.cls:'')+'"'
    + (opt.id?' id="'+opt.id+'"':'')
    + ' data-col="'+col+'"'
    + (opt.style?' style="'+opt.style+'"':'')
    + '><label'+(autoFor?' for="'+autoFor+'"':'')+'>'+label+'</label>'+control+'</div>';
}
/* Input nominal: prefix Rp, pemisah ribuan otomatis, pintasan nominal, terbilang. */
var QUICK_AMOUNTS=[[1000,'1rb'],[2000,'2rb'],[5000,'5rb'],[10000,'10rb'],[20000,'20rb'],[50000,'50rb'],[100000,'100rb'],[500000,'500rb'],[1000000,'1jt']];
function moneyField(id,val,label){
  var chips = QUICK_AMOUNTS.map(function(a){
    return '<button type="button" class="qchip" onclick="addMoney(\''+id+'\','+a[0]+')">+'+a[1]+'</button>';
  }).join('');
  return '<div class="fld money-fld" data-col="4">'
    + '<label for="'+id+'">'+label+'</label>'
    + '<div class="money-box"><span class="money-cur">Rp</span>'
    + '<input id="'+id+'" class="money-input" inputmode="numeric" autocomplete="off" placeholder="0" value="'+formatRibuan(val||'')+'">'
    + '<button type="button" class="money-clear" title="Kosongkan" onclick="setMoney(\''+id+'\',0)">&times;</button></div>'
    + '<div class="money-foot"><div class="qchips">'+chips+'</div>'
    + '<div class="money-words" id="'+id+'_words"></div></div></div>';
}
function updateMoneyWords(id){
  var inp=el(id), out=el(id+'_words'); if(!inp||!out) return;
  var n=parseRupiah(inp.value);
  out.textContent = n>0 ? (terbilang(n)+' rupiah') : '';
  out.classList.toggle('on', n>0);
}
function setMoney(id,n){
  var inp=el(id); if(!inp) return;
  inp.value = n>0 ? formatRibuan(n) : '';
  updateMoneyWords(id);
  inp.focus();
}
function addMoney(id,n){
  var inp=el(id); if(!inp) return;
  setMoney(id, parseRupiah(inp.value) + n);
}
function bindMoney(id){
  var inp=el(id); if(!inp) return;
  inp.addEventListener('input',function(){
    var atEnd = this.selectionStart === this.value.length;
    var v = formatRibuan(this.value);
    this.value = v;
    if(atEnd){ try{ this.setSelectionRange(v.length,v.length); }catch(e){} }
    updateMoneyWords(id);
  });
  updateMoneyWords(id);
}
/* Tandai field wajib yang kosong, langsung di tempatnya. */
function clearFieldErrors(hostSel){
  document.querySelectorAll((hostSel||'')+' .fld.err').forEach(function(n){n.classList.remove('err');});
}
function markFieldError(inputId,msg){
  var inp=el(inputId); if(!inp) return;
  var box=inp.closest('.fld'); if(!box) return;
  box.classList.add('err');
  var m=box.querySelector('.fld-msg');
  if(!m){ m=document.createElement('div'); m.className='fld-msg'; box.appendChild(m); }
  m.textContent=msg||'Wajib diisi';
  if(!window.__errScrolled){ window.__errScrolled=true; inp.focus(); box.scrollIntoView({block:'center',behavior:'smooth'});
    setTimeout(function(){window.__errScrolled=false;},600); }
}
/* Ctrl+Enter menyimpan form yang sedang terbuka. */
document.addEventListener('keydown',function(e){
  if(!(e.ctrlKey||e.metaKey) || e.key!=='Enter') return;
  var host=document.querySelector('.fform'); if(!host) return;
  var btn=document.querySelector('.form-actions .btn-primary');
  if(btn){ e.preventDefault(); btn.click(); }
});
function selOpt(id,opts,val,onchange){return '<select id="'+id+'"'+(onchange?' onchange="'+onchange+'"':'')+'>'+opts.map(function(o){return '<option value="'+esc(o)+'" '+(String(val)===String(o)?'selected':'')+'>'+esc(o)+'</option>';}).join('')+'</select>';}
function filterTable(q,tid){q=(q||'').toLowerCase();document.querySelectorAll('#'+tid+' tbody tr').forEach(function(r){r.style.display=r.textContent.toLowerCase().indexOf(q)>=0?'':'none';});}
/* Saringan tanggal pada tabel riwayat: satu kalender, boleh dikosongkan
   kembali ke "semua tanggal". */
function rtPasangFilter(tid){
  var v = rentangNilai(tid + '_rt');
  rentangPasang(tid + '_rt', {
    dari: v.dari, sampai: v.sampai, bolehKosong: true, kosong: 'Semua tanggal',
    onTerap: function(){ applyFilters(tid); }
  });
}

/* Pustaka Excel dimuat async dari salinan sendiri (lihat index.html). Hampir pasti sudah ada saat dipakai;
   kalau seseorang menekan Impor dalam detik pertama sebelum selesai diunduh, beri tahu, jangan galat. */
function siapXLSX(){ if(typeof XLSX!=='undefined') return true; toast('Pustaka Excel masih dimuat, coba lagi sebentar.', true); return false; }
/* ============ TABEL BERTAHAP ============
   Daftar Penghimpunan, Pentasyarufan, dan Donatur dulu menggambar SEMUA baris
   ke DOM, lalu tiap ketikan di kotak cari mengulang textContent dan style.display
   untuk semua baris itu. Diukur di 15.000 penghimpunan: 1,1 sampai 1,5 detik
   layar membeku per huruf yang diketik; membuka Pentasyarufan 5.000 baris
   membekukan layar 17 detik (tugas terpanjang 5,8 detik).

   Sekarang data dipegang sebagai larik di memori dan yang masuk DOM hanya
   TABEL_BATCH baris pertama dari yang cocok. Sisanya digambar saat baris
   penutup di dasar tabel terlihat (digulir) atau tombolnya ditekan. Teks cari
   sudah dihitung satu kali per baris (huruf kecil), jadi menyaring 15.000 baris
   cuma indexOf pada string, bukan membaca DOM. Hasil yang tampil sama dengan
   sebelumnya: urutannya tetap, yang cocok tetap yang cocok. */
var TABEL_BATCH = 100;
var TABEL = {};
var _TABEL_OBS = {};
function tabelBertahap(tid, baris, kolom){
  if(!baris || !baris.length) return;            /* kosong: pesan "belum ada" dari pemanggil dibiarkan */
  TABEL[tid] = { baris: baris, cocok: baris, tampil: TABEL_BATCH, kolom: kolom };
  tabelGambar(tid);
}
function _tabelPenutup(tid, tampil, total){
  var T = TABEL[tid];
  return '<tr class="tbl-lagi" data-tabel="'+tid+'"><td colspan="'+T.kolom+'"><span class="tbl-lagi-info">Menampilkan '
    + tampil.toLocaleString('id-ID') + ' dari ' + total.toLocaleString('id-ID') + '</span>'
    + '<button class="btn btn-sm btn-ghost" type="button" onclick="tabelLagi(\''+tid+'\')">Tampilkan '+TABEL_BATCH+' lagi</button></td></tr>';
}
function tabelGambar(tid){
  var T = TABEL[tid]; if(!T) return;
  var tb = document.querySelector('#'+tid+' tbody'); if(!tb) return;
  var n = Math.min(T.tampil, T.cocok.length), out = new Array(n);
  for(var i=0;i<n;i++) out[i] = T.cocok[i].h;
  var h = out.join('');
  if(!T.cocok.length) h = '<tr class="tbl-kosong"><td colspan="'+T.kolom+'"><div class="empty">Tidak ada data yang cocok dengan penyaringan.</div></td></tr>';
  else if(n < T.cocok.length) h += _tabelPenutup(tid, n, T.cocok.length);
  tb.innerHTML = h;
  _tabelPantau(tid);
}
function tabelLagi(tid){
  var T = TABEL[tid]; if(!T) return;
  var tb = document.querySelector('#'+tid+' tbody'); if(!tb) return;
  var dari = Math.min(T.tampil, T.cocok.length);
  T.tampil = dari + TABEL_BATCH;
  var sampai = Math.min(T.tampil, T.cocok.length), out = [];
  for(var i=dari;i<sampai;i++) out.push(T.cocok[i].h);
  var tutup = tb.querySelector('tr.tbl-lagi'); if(tutup) tutup.parentNode.removeChild(tutup);
  var h = out.join('');
  if(sampai < T.cocok.length) h += _tabelPenutup(tid, sampai, T.cocok.length);
  tb.insertAdjacentHTML('beforeend', h);
  _tabelPantau(tid);
}
/* Baris penutup yang sudah terlihat memuat batch berikutnya sendiri, jadi
   menggulir ke bawah terasa seperti daftar yang tidak ada habisnya. */
function _tabelPantau(tid){
  if(_TABEL_OBS[tid]){ try{ _TABEL_OBS[tid].disconnect(); }catch(e){} _TABEL_OBS[tid] = null; }
  if(typeof IntersectionObserver !== 'function') return;
  var tutup = document.querySelector('#'+tid+' tbody tr.tbl-lagi'); if(!tutup) return;
  var ob = new IntersectionObserver(function(es){
    if(es.some(function(e){ return e.isIntersecting; })){ ob.disconnect(); _TABEL_OBS[tid] = null; tabelLagi(tid); }
  }, { rootMargin: '600px 0px' });
  ob.observe(tutup);
  _TABEL_OBS[tid] = ob;
}
/* Urutan terbaru dulu (tanggal, lalu waktu dibuat). Dibandingkan sebagai teks
   ISO, sama hasilnya dengan membandingkan Date tetapi tanpa membuat empat objek
   Date tiap perbandingan (15.000 baris = lebih dari 800 ribu objek). */
function _urutTerbaru(a, b){
  var ta = String(a.tanggal||''), tb = String(b.tanggal||'');
  if(ta !== tb) return ta < tb ? 1 : -1;
  var da = String(a.dibuat||''), db = String(b.dibuat||'');
  return da < db ? 1 : (da > db ? -1 : 0);
}

function _tabelSaring(T, tid, q, rg, typeVal, methodVal, frVal) {
  T.cocok = T.baris.filter(function(b) {
    if (q && b.c.indexOf(q) < 0) return false;
    if (rg.dari && rg.sampai && !(b.tg >= rg.dari && b.tg <= rg.sampai)) return false;
    if (typeVal && b.jn !== typeVal) return false;
    if (methodVal && b.mt !== methodVal) return false;
    if (frVal && b.fr.indexOf(frVal) < 0) return false;
    return true;
  });
  T.tampil = TABEL_BATCH;
  tabelGambar(tid);
}

function applyFilters(tid) {
  var q = el(tid + '_search') ? el(tid + '_search').value.toLowerCase() : '';
  var rg = (typeof rentangNilai === 'function') ? rentangNilai(tid + '_rt') : {dari:'',sampai:''};
  var typeVal = el(tid + '_filter_type') ? el(tid + '_filter_type').value : '';
  var methodVal = el(tid + '_filter_method') ? el(tid + '_filter_method').value : '';
  var frVal = el(tid + '_filter_fr') ? el(tid + '_filter_fr').value.toLowerCase() : '';

  var T = TABEL[tid];
  if (T) {
    /* Tertunda sebentar: orang mengetik beberapa huruf berturutan, dan menyaring
       sesudah tiap huruf di HP yang lambat terukur 60 sampai 190 ms per huruf
       (CPU 4x lebih lambat, 15.000 baris). Kotak ketik sendiri tetap langsung. */
    clearTimeout(T.tunda);
    T.tunda = setTimeout(function(){ _tabelSaring(T, tid, q, rg, typeVal, methodVal, frVal); }, 80);
    return;
  }

  var rows = document.querySelectorAll('#' + tid + ' tbody tr');
  rows.forEach(function(row) {
    if (row.cells.length < 2) return;
    var textContent = row.textContent.toLowerCase();
    var rowDate = row.getAttribute('data-tanggal') || '';
    var rowJenis = row.getAttribute('data-jenis') || '';
    var rowMetode = row.getAttribute('data-metode') || '';
    var rowFr = row.getAttribute('data-fr') || '';

    var matchSearch = !q || textContent.indexOf(q) >= 0;
    var hariBaris = String(rowDate).slice(0,10);
    var matchDate = (!rg.dari || !rg.sampai)
      || (hariBaris >= rg.dari && hariBaris <= rg.sampai);
    var matchType = !typeVal || rowJenis === typeVal;
    var matchMethod = !methodVal || rowMetode === methodVal;
    var matchFr = !frVal || rowFr.toLowerCase().indexOf(frVal) >= 0;

    if (matchSearch && matchDate && matchType && matchMethod && matchFr) {
      row.style.display = '';
    } else {
      row.style.display = 'none';
    }
  });
}
function openPassword(){openModal('Ubah Password','<div class="field"><label>Password Lama</label><input type="password" id="p_old"></div><div class="field"><label>Password Baru</label><input type="password" id="p_new"></div><div class="field"><label>Konfirmasi Password Baru</label><input type="password" id="p_new2"></div>','<button class="btn btn-ghost" onclick="closeModal()">Batal</button><button class="btn btn-primary" onclick="savePassword()">Simpan</button>');}
function savePassword(){var o=el('p_old').value,n=el('p_new').value,n2=el('p_new2').value;if(n.length<8||!/[A-Za-z]/.test(n)||!/[0-9]/.test(n)){toast('Sandi minimal 8 karakter dan memuat huruf serta angka',true);return;}if(n!==n2){toast('Konfirmasi tidak cocok',true);return;}gas('apiChangeMyPassword')(TOKEN,o,n).then(function(){closeModal();toast('Password diubah');}).catch(handleErr);}



/* ============================================================
   LAYAR MUAT LAZISMU
   Dua peran, satu tampilan:
   - #boot dipasang di index.html dan sudah berdenyut sebelum app.js jalan.
   - selubung sibuk muncul HANYA bila sebuah proses ternyata lama. Menutupi
     layar untuk permintaan yang selesai 200 ms justru membuat aplikasi
     terasa berkedip-kedip, jadi ada ambang tunggu dulu.

   Tidak ada batas waktu yang menyembunyikan loader sendiri: selama masih ada
   yang ditunggu, denyutnya terus berulang. Yang lama diberi keterangan supaya
   petugas bisa membedakan "sedang jalan" dari "macet".
   ============================================================ */
var LZ = (function(){
  var AMBANG_TAMPIL = 900;      /* proses di bawah ini cukup bilah tipis saja */
  var AMBANG_LAMA   = 6000;     /* setelah ini diberi keterangan menenangkan */
  var AMBANG_SANGAT = 20000;

  var sibuk=null, tTampil=null, tLama=null, tLamaBoot=null, mulai=0;

  function buatSibuk(){
    if(sibuk) return sibuk;
    sibuk=document.createElement('div');
    sibuk.id='lzSibuk';
    /* lz--full dibutuhkan untuk posisinya (menutupi layar), lz--sibuk untuk
       tampilannya. Ukuran batangnya diatur .lz--sibuk, dan aturannya ditulis
       SESUDAH aturan .lz--full di styles.css — itulah yang membuat versi
       kecilnya menang meski keduanya sama khusus. */
    sibuk.className='lz lz--full lz--sibuk';
    sibuk.setAttribute('role','status');
    sibuk.setAttribute('aria-live','polite');
    sibuk.innerHTML='<span class="sibuk-logo"></span>'
      + '<div class="lz-lama" id="lzSibukLama"></div>';
    document.body.appendChild(sibuk);
    return sibuk;
  }

  function pesanLama(el, teks){
    if(!el) return;
    var k=el.closest ? el.closest('.lz') : null;
    el.textContent=teks||'';
    if(k) k.classList.toggle('lz-lama-tampil', !!teks);
  }

  function bersihkanTimer(){
    if(tTampil){ clearTimeout(tTampil); tTampil=null; }
    if(tLama){ clearTimeout(tLama); tLama=null; }
  }

  return {
    /* Dipanggil tiap permintaan mulai; hanya yang pertama yang memasang timer. */
    sibukMulai:function(){
      if(tTampil||(sibuk&&sibuk.classList.contains('tampil'))) return;
      mulai=Date.now();
      tTampil=setTimeout(function(){
        tTampil=null;
        var s=buatSibuk();
        s.classList.add('tampil');
        /* Motion graphic logo kecil — satu-satunya loading yang bergerak. */
        try{ if(window.LZLogo) LZLogo.muatKecil(s.querySelector('.sibuk-logo')||s); }catch(e){}
        tLama=setTimeout(function(){
          pesanLama(document.getElementById('lzSibukLama'),'Masih memuat — koneksinya sedang lambat.');
          tLama=setTimeout(function(){
            pesanLama(document.getElementById('lzSibukLama'),'Masih berjalan. Jangan tutup halaman ini.');
          }, AMBANG_SANGAT-AMBANG_LAMA);
        }, AMBANG_LAMA);
      }, AMBANG_TAMPIL);
    },
    sibukSelesai:function(){
      bersihkanTimer();
      if(sibuk){
        sibuk.classList.remove('tampil');
        pesanLama(document.getElementById('lzSibukLama'),'');
      }
    },
    /* Layar pembuka: disembunyikan oleh showLogin()/tampilApp(), tetapi kalau
       pembukaannya lama, diberi keterangan juga. */
    bootPantau:function(){
      tLamaBoot=setTimeout(function(){
        pesanLama(document.getElementById('bootLama'),'Masih memuat — koneksinya sedang lambat.');
      }, AMBANG_LAMA);
    },
    bootSelesai:function(){
      if(tLamaBoot){ clearTimeout(tLamaBoot); tLamaBoot=null; }
      pesanLama(document.getElementById('bootLama'),'');
    }
  };
})();

/* Tab yang tidak dilihat tidak perlu membakar baterai untuk animasi. */
document.addEventListener('visibilitychange',function(){
  document.querySelectorAll('.lz').forEach(function(n){
    n.classList.toggle('lz-jeda', document.hidden);
  });
});

/* ====== v4: loader, modal konfirmasi, animasi transisi ====== */
function __barEl(){ var b=document.getElementById('topbar-loader'); if(!b){ b=document.createElement('div'); b.id='topbar-loader'; document.body.appendChild(b);} return b; }
var __pending=0;
function __barShow(){
  __pending++;
  var ringan = __ringan > 0;
  __panggilanRingan.push(ringan);
  __barEl().classList.add('active');
  /* Selubung logo hanya untuk proses berat. Pindah tab (ringan) cukup
     transisi halaman dan bilah tipis, tanpa layar penuh yang berkedip. */
  if(!ringan){ try{ LZ.sibukMulai(); }catch(e){} }
}
function __barHide(){
  var ringan = __panggilanRingan.pop();
  __pending--;
  if(!ringan && __panggilanRingan.indexOf(false) < 0){ try{ LZ.sibukSelesai(); }catch(e){} }
  if(__pending<=0){ __pending=0; var b=__barEl(); b.style.width='100%'; setTimeout(function(){ b.classList.remove('active'); b.style.width=''; },250); }
}

function confirmDialog(opts){ opts=opts||{}; return new Promise(function(resolve){
  var ov=document.createElement('div'); ov.className='cd-overlay';
  var dg=opts.danger?' danger':'';
  /* opts.prompt: tindakan yang tidak bisa dibatalkan meminta kata kunci
     diketik lebih dulu, supaya tidak terjadi karena salah klik. */
  var minta = opts.prompt ? String(opts.prompt) : '';
  var isiPrompt = minta ? '<input class="cd-prompt" placeholder="Ketik ' + minta + '" autocomplete="off" spellcheck="false">' : '';
  ov.innerHTML='<div class="cd-card'+dg+'" role="dialog" aria-modal="true"><div class="cd-icon">'+(opts.icon||(opts.danger?SVG_ICONS.dlgAwas:SVG_ICONS.dlgTanya))+'</div><div class="cd-title">'+(opts.title||'Konfirmasi')+'</div><div class="cd-msg">'+(opts.message||'')+'</div>'+isiPrompt+'<div class="cd-actions"><button class="cd-cancel"></button><button class="cd-ok"></button></div></div>';
  document.body.appendChild(ov);
  var card=ov.querySelector('.cd-card');
  var inp=ov.querySelector('.cd-prompt');
  var siap=function(){ return !minta || (inp && inp.value.trim() === minta); };
  if(inp){
    ov.querySelector('.cd-ok').disabled=true;
    inp.addEventListener('input',function(){ ov.querySelector('.cd-ok').disabled=!siap(); });
  }
  ov.querySelector('.cd-cancel').textContent=opts.cancelText||'Batal';
  if(opts.cancelText==='') ov.querySelector('.cd-cancel').style.display='none';
  ov.querySelector('.cd-ok').textContent=opts.okText||'OK';
  function close(val){ card.classList.add('leaving'); ov.style.animation='cdFade .18s reverse forwards'; setTimeout(function(){ try{ov.remove();}catch(e){} resolve(val); },170); }
  ov.querySelector('.cd-ok').onclick=function(){ if(siap()) close(true); };
  ov.querySelector('.cd-cancel').onclick=function(){ close(false); };
  ov.addEventListener('mousedown',function(e){ if(e.target===ov) close(false); });
  function onKey(e){ if(e.key==='Escape'){ document.removeEventListener('keydown',onKey); close(false);} else if(e.key==='Enter'&&siap()){ document.removeEventListener('keydown',onKey); close(true);} }
  document.addEventListener('keydown',onKey);
  setTimeout(function(){ try{ (inp||ov.querySelector('.cd-ok')).focus(); }catch(e){} },60);
}); }
function uiConfirm(msg){ return confirmDialog({title:'Konfirmasi Hapus',message:msg,okText:'Hapus',cancelText:'Batal',danger:true}); }
function uiAlert(msg,title){ return confirmDialog({title:title||'Berhasil',message:msg,okText:'OK',cancelText:'',danger:false,icon:SVG_ICONS.dlgBeres}); }
/* v8: versi lama memantau elemen #view yang tidak pernah ada di halaman ini,
   sehingga setTimeout-nya berulang tiap 150ms selamanya tanpa hasil. Sekarang
   memantau #content yang benar: begitu isinya diganti oleh salah satu fungsi
   view (sinkron maupun setelah data API tiba), animasi masuk dijalankan.
   Inilah yang membuat perpindahan menu terasa menyatu — sebelumnya animasi
   dijalankan pada konten LAMA, lalu konten baru muncul mendadak tanpa animasi. */
(function(){
  var tries=0;
  function init(){
    var c=document.getElementById('content');
    if(!c){ if(++tries>60) return; setTimeout(init,200); return; }
    /* Animasi masuk hanya untuk PERPINDAHAN MENU. Sebelumnya observer ini
       menyalakan animasi setiap kali isi #content berubah — termasuk saat
       membuka dropdown, mengurutkan tabel, atau berpindah tab — sehingga
       seluruh layar berkedip seolah halaman dimuat ulang. */
    var obs=new MutationObserver(function(){
      if(window.DASH_EDIT) return;
      if(!window.__viewAnim) return;         // bukan perpindahan menu -> diam saja
      window.__viewAnim = false;
      c.classList.remove('view-leaving','view-anim','view-enter');
      void c.offsetWidth;
      c.classList.add('view-anim');
    });
    obs.observe(c,{childList:true});
  }
  init();
})();

/* ============ DEVICE DETECT + INTERACTIVE FX ============ */
function applyDeviceClass(){var w=window.innerWidth;var b=document.body;b.classList.toggle('is-mobile',w<760);b.classList.toggle('is-tablet',w>=760&&w<1100);b.classList.toggle('is-desktop',w>=1100);var coarse=window.matchMedia&&window.matchMedia('(pointer:coarse)').matches;b.classList.toggle('is-touch',!!coarse);}
window.addEventListener('resize',applyDeviceClass);
function initBgFx(){
  var cv=document.getElementById('bgfx');if(!cv)return;var ctx=cv.getContext('2d');var W,H,DPR;
  var coarse=window.matchMedia&&window.matchMedia('(pointer:coarse)').matches;
  var N=coarse?14:34;var pts=[];var mouse={x:-999,y:-999};
  function resize(){DPR=Math.min(window.devicePixelRatio||1,2);W=cv.width=innerWidth*DPR;H=cv.height=innerHeight*DPR;cv.style.width=innerWidth+'px';cv.style.height=innerHeight+'px';}
  resize();window.addEventListener('resize',resize);
  for(var i=0;i<N;i++)pts.push({x:Math.random()*W,y:Math.random()*H,vx:(Math.random()-.5)*.25*DPR,vy:(Math.random()-.5)*.25*DPR,r:(Math.random()*2+1)*DPR});
  window.addEventListener('mousemove',function(e){mouse.x=e.clientX*DPR;mouse.y=e.clientY*DPR;});
  window.addEventListener('mouseout',function(){mouse.x=-999;mouse.y=-999;});
  function accent(){return getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()||'#ea6a1e';}
  function loop(){
    ctx.clearRect(0,0,W,H);var col=accent();var link=120*DPR;
    for(var i=0;i<pts.length;i++){var p=pts[i];
      var dx=mouse.x-p.x,dy=mouse.y-p.y,d=Math.sqrt(dx*dx+dy*dy);
      if(d<160*DPR&&d>0.1){p.vx+=dx/d*0.02;p.vy+=dy/d*0.02;}
      p.vx*=0.96;p.vy*=0.96;p.x+=p.vx;p.y+=p.vy;
      if(p.x<0||p.x>W)p.vx*=-1;if(p.y<0||p.y>H)p.vy*=-1;
      p.x=Math.max(0,Math.min(W,p.x));p.y=Math.max(0,Math.min(H,p.y));
      ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fillStyle=col;ctx.globalAlpha=.35;ctx.fill();
      for(var j=i+1;j<pts.length;j++){var q=pts[j];var ddx=p.x-q.x,ddy=p.y-q.y,dd=Math.sqrt(ddx*ddx+ddy*ddy);if(dd<link){ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.strokeStyle=col;ctx.globalAlpha=.12*(1-dd/link);ctx.lineWidth=DPR;ctx.stroke();}}
    }
    ctx.globalAlpha=1;requestAnimationFrame(loop);
  }
  loop();
}
function initRipple(){
  document.addEventListener('click',function(e){
    var t=e.target.closest('button,.tn-item,.kpi-card,.card.clickable,.nav-item,.w-btn');if(!t)return;
    var rect=t.getBoundingClientRect();var rp=document.createElement('span');rp.className='ripple';
    var sz=Math.max(rect.width,rect.height);rp.style.width=rp.style.height=sz+'px';
    rp.style.left=(e.clientX-rect.left-sz/2)+'px';rp.style.top=(e.clientY-rect.top-sz/2)+'px';
    var pos=getComputedStyle(t).position;if(pos==='static')t.style.position='relative';
    t.appendChild(rp);setTimeout(function(){rp.remove();},650);
  },true);
}
window.addEventListener('load',function(){applyDeviceClass();try{initBgFx();}catch(e){}try{initRipple();}catch(e){}});

/* ============================================================
   DASHBOARD v6 + ANTIGRAVITY BACKGROUND (overrides above)
   ============================================================ */
/* v8: efek partikel canvas DIMATIKAN.
   Versi lama menjalankan loop requestAnimationFrame selamanya: 46 partikel
   digambar ulang tiap frame se-layar penuh dengan ctx.shadowBlur (operasi
   canvas paling mahal), plus listener mousemove yang memaksa repaint.
   Itu membakar CPU/GPU terus-menerus dan jadi penyebab utama UI terasa berat.
   Latar sekarang murni CSS (gradient fixed + pola titik) — biaya render nol. */
function initBgFx(){
  var c=document.getElementById('bgfx');
  if(c && c.parentNode) c.parentNode.removeChild(c);
}

/* ===== SVG ICON LIBRARY (Minimalist Vector Icons) ===== */
/* Status pembacaan berkas mutasi: dulu diawali emoji (✅/⚠️/❌) yang tampil
   berbeda di tiap sistem dan tidak sewarna tulisannya. Sekarang keping kecil
   berwarna — makna yang sama, tetapi menyatu dengan tampilan lain. */
/* Keterangan panel Pengaturan. Sembilan panel berisi paragraf 300-600 huruf
   yang ditumpuk pada satu halaman membuat halamannya jadi dinding teks,
   padahal penjelasan itu hanya dibaca sekali. Sekarang satu kalimat pendek
   yang selalu tampak, sisanya dilipat. */
function _ket(pendek, panjang){
  if(!panjang) return '<p class="set-ket">'+pendek+'</p>';
  return '<details class="set-det"><summary>'+pendek+' <span>selengkapnya</span></summary>'
    + '<div class="set-det-b">'+panjang+'</div></details>';
}

function _statChip(kelas, teks){ return '<span class="stat-chip '+kelas+'">'+esc(teks)+'</span>'; }
function _statGagal(t){ return _statChip('bad', t); }
function _statAwas(t){ return _statChip('warn', t); }
function _statBeres(t){ return _statChip('ok', t); }

var SVG_ICONS = {
  plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>',
  link: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>',
  sliders: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line><line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line><line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line><line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line><line x1="17" y1="16" x2="23" y2="16"></line></svg>',
  arrowUp: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"></line><polyline points="5 12 12 5 19 12"></polyline></svg>',
  arrowDown: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><polyline points="19 12 12 19 5 12"></polyline></svg>',
  wallet: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="3"></rect><path d="M16 12h.01"></path><path d="M2 10h20"></path></svg>',
  users: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>',
  target: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="6"></circle><circle cx="12" cy="12" r="2"></circle></svg>',
  close: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>',
  grip: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="5" r="1.2" fill="currentColor"></circle><circle cx="9" cy="12" r="1.2" fill="currentColor"></circle><circle cx="9" cy="19" r="1.2" fill="currentColor"></circle><circle cx="15" cy="5" r="1.2" fill="currentColor"></circle><circle cx="15" cy="12" r="1.2" fill="currentColor"></circle><circle cx="15" cy="19" r="1.2" fill="currentColor"></circle></svg>',
  resize: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>'
,
  /* ---- Ikon garis tambahan (gaya sama: 24x24, currentColor, tanpa isian).
     Emoji berwarna sebelumnya tampil berbeda-beda di tiap sistem operasi dan
     tidak pernah sewarna dengan tulisannya; ikon garis ini mengikuti warna
     dan ukuran teks di sekitarnya. ---- */
  unggah: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 9 12 4 17 9"/><line x1="12" y1="4" x2="12" y2="16"/></svg>',
  unduh: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 11 12 16 17 11"/><line x1="12" y1="4" x2="12" y2="16"/></svg>',
  pensil: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  sampah: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>',
  kwitansi: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3v18l2.5-1.5L9 21l2.5-1.5L14 21l2.5-1.5L19 21V3l-2.5 1.5L14 3l-2.5 1.5L9 3 6.5 4.5Z"/><line x1="8" y1="9" x2="15" y2="9"/><line x1="8" y1="13" x2="13" y2="13"/></svg>',
  cetak: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
  mata: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
  segarkan: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>',
  salin: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  simpan: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>',
  kirim: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>',
  putar: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
  kalender: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  kembali: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
  kamera: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2Z"/><circle cx="12" cy="13" r="4"/></svg>',
  /* ikon besar untuk keadaan kosong & dialog — memakai ukuran dari CSS induknya */
  bsrKosong: '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l9-4 9 4v10l-9 4-9-4Z"/><path d="M3 7l9 4 9-4M12 11v10"/></svg>',
  bsrCari: '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  bsrDokumen: '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>',
  bsrTukar: '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
  bsrBeres: '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="8.5 12.5 11 15 16 9.5"/></svg>',
  dlgTanya: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .9-1 1.6v.3"/><line x1="12" y1="17" x2="12" y2="17.01"/></svg>',
  dlgAwas: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12" y2="17.01"/></svg>',
  dlgBeres: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="8.5 12.5 11 15 16 9.5"/></svg>',
  dlgHapus: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>',
  dlgGabung: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3A5 5 0 0 0 13.5 3.5l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3A5 5 0 0 0 10.5 20.5l1.7-1.7"/></svg>',
  dlgAlat: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0 5.3 5.3l-8 8a2.8 2.8 0 0 1-4-4Z"/><path d="m18 2 4 4-2.5 2.5"/></svg>'
};

/* ===== DASHBOARD v7 RENDER (Tremor / Stripe Style) ===== */
var WIDGETS={
  rekening:{t:'Tunai & Non Tunai',dot:'#0ea5e9'},
  tren:{t:'Tren Arus Dana',dot:'#ea6a1e',sub:'Penghimpunan dan pentasyarufan per bulan'},
  jenis:{t:'Sebaran Dana',dot:'#ea6a1e'},
  pilar:{t:'Pilar Program',dot:'#10b981'},
  bank:{t:'Bank & Kas',dot:'#f43f5e'},
  ashnaf:{t:'Penyaluran Berdasarkan Ashnaf',dot:'#8b5cf6'},
  program:{t:'Penerimaan per Layanan',dot:'#3b82f6'},
  fundraising:{t:'Capaian Fundraising',dot:'#ec4899'},
  activity:{t:'Aktivitas Transaksi Terakhir',dot:'#059669'},
  rhimpun:{t:'Penghimpunan Terbaru',dot:'#10b981'},
  rtasyaruf:{t:'Pentasyarufan Terbaru',dot:'#ec4899'},
  rapb:{t:'Target & Realisasi RAPB 2026',dot:'#ea6a1e'},
  kll:{t:'Kantor Layanan',dot:'#f59e0b'}
};
/* Keterangan kecil di bawah judul kartu. Untuk Kantor Layanan isinya
   bergantung pada data yang benar-benar ada: saldo kalau akun berhak
   (payload membawa d.saldoLayanan), setoran kalau tidak — supaya angka
   setoran tidak pernah terbaca sebagai saldo. */
function widgetSub(id,d){
  if(id==='tren')return WIDGETS.tren.sub;
  if(id==='jenis')return 'Penerimaan dan penyaluran dana periode ini';
  if(id==='kll')return (d&&d.saldoLayanan)?'Saldo per kantor layanan':'Setoran per kantor layanan periode ini';
  if(id==='program')return 'Dana masuk per kantor layanan';
  return '';
}
function dashGreeting(){var h=new Date().getHours();return h<11?'Selamat pagi':h<15?'Selamat siang':h<19?'Selamat sore':'Selamat malam';}

/* ===== KALIMAT SAMBUTAN DASHBOARD (bisa diatur di Pengaturan) =====
   Placeholder yang dikenali:
     {waktu}    -> Selamat pagi / siang / sore / malam
     {nama}     -> nama depan pengguna yang login
     {namaLengkap}
     {lembaga}  -> nama lembaga
     {tanggal}  -> tanggal hari ini */
var SALAM_DEFAULT = '{waktu}, {nama}';
var SALAM_SUB_DEFAULT = '{tanggal} • Ringkasan amanah ZISWAF lembaga';

function salamRender(tpl, opt){
  opt = opt || {};
  var nmFull = opt.nama || (ME && ME.nama) || '';
  var nm = String(nmFull).split(' ')[0] || '';
  var lembaga = opt.lembaga || (SETTINGS && SETTINGS.namaLembaga) || '';
  var tgl = opt.tanggal || fdate(new Date());
  return String(tpl == null ? '' : tpl)
    .replace(/\{waktu\}/gi, dashGreeting())
    .replace(/\{namaLengkap\}/gi, nmFull)
    .replace(/\{nama\}/gi, nm)
    .replace(/\{lembaga\}/gi, lembaga)
    .replace(/\{tanggal\}/gi, tgl);
}
function salamText(){ return salamRender((SETTINGS && SETTINGS.salamJudul) || SALAM_DEFAULT); }
function salamSub(tglStr){
  return salamRender((SETTINGS && SETTINGS.salamSub) || SALAM_SUB_DEFAULT, { tanggal: tglStr });
}
function avColor(s){var p=['#ea6a1e','#f7931e','#8b5cf6','#3b82f6','#10b981','#ec4899','#0ea5e9','#f59e0b'];var n=0;s=s||'?';for(var i=0;i<s.length;i++)n+=s.charCodeAt(i);return p[n%p.length];}

function kpiSpark(series,key){
  if(!series||!series.length)return '';
  var vals=series.map(function(s){return s[key]||0;});
  var max=Math.max.apply(null,vals)||1,min=Math.min.apply(null,vals);
  var W=100,H=32,n=vals.length;
  var pts=vals.map(function(v,i){var x=(i/(n-1||1))*W;var y=H-2-((v-min)/((max-min)||1))*(H-4);return [x,y];});
  /* Garis halus, bukan patah-patah: bentuknya sama dengan grafik tren
     (rmHalus), jadi kartu angka dan grafik besar bercerita dengan bahasa
     garis yang sama. */
  var d=rmHalus(pts);
  var area=d+' L'+W+','+H+' L0,'+H+' Z';
  var col=key==='himpun'?'#f2704f':key==='tasyaruf'?'#4c7df0':'#8b5cf6';
  var gid='sg_'+key+'_'+Math.random().toString(36).slice(2,7);
  return '<svg class="kpi-v2-spark" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none"><defs><linearGradient id="'+gid+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+col+'" stop-opacity=".22"/><stop offset="1" stop-color="'+col+'" stop-opacity="0"/></linearGradient></defs><path d="'+area+'" fill="url(#'+gid+')"/><path d="'+d+'" fill="none" stroke="'+col+'" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>';
}

/* Kartu KPI: label, nominal, keterangan kecil, bar realisasi, dan grafik mini.
   `data-peran` membedakan dua arus dana (utama) dari dua kartu pendukung
   (kecil). Ukurannya diatur CSS, bukan di sini, supaya proporsi bisa diuji
   lewat getBoundingClientRect (permintaan pemilik, 9 Desember 2026).

   Rev. 10 (gambar acuan pemilik): tiap kartu menyebut target atau porsinya
   sendiri, punya bar, dan di mode Atur Layout punya pengatur lebar kolom.
   Angka target tetap dari RAPB; tidak ada angka contoh yang dipalsukan. */
function kpiCardV2(key,label,val,icon,accentColor,sparkHtml,opsi){
  opsi=opsi||{};
  var peran=(key==='himpun'||key==='tasyaruf')?'utama':'kecil';
  var sub=opsi.sub?'<div class="kpi-v2-sub">'+esc(opsi.sub)+'</div>':'';
  var meta=opsi.meta?'<div class="kpi-v2-meta">'+opsi.meta+'</div>':'';
  /* '' bukan null: nilai kosong yang digabung ke HTML akan tercetak sebagai
     kata "null" di bawah keterangan kartu. */
  var bar='';
  if(opsi.bar!=null){
    var lebarBar=Math.max(0,Math.min(100,Number(opsi.bar)||0));
    bar='<div class="kpi-v2-bar" role="img" aria-label="Realisasi '+lebarBar+' persen"><span style="width:'+lebarBar+'%"></span></div>';
  }
  var lebar=window.DASH_EDIT?('<div class="kpi-lebar" onclick="event.stopPropagation()">'
    +'<span>Lebar</span>'
    +'<button type="button" title="Sempitkan kolom" aria-label="Sempitkan kolom '+esc(label)+'" onclick="event.stopPropagation();dashKpiLebar(\''+key+'\',-1)">&minus;</button>'
    +'<b>'+(getKpiW()[key]||1)+'</b>'
    +'<button type="button" title="Lebarkan kolom" aria-label="Lebarkan kolom '+esc(label)+'" onclick="event.stopPropagation();dashKpiLebar(\''+key+'\',1)">+</button></div>'):'';
  return '<div class="kpi-v2" data-kpi="'+key+'" data-peran="'+peran+'" style="--kpi-accent:'+accentColor+'" onclick="openDashDetail(\''+key+'\')">'+
    '<div class="kpi-v2-top"><div class="kpi-v2-label">'+label+'</div>'+
    '<div class="kpi-v2-icon" style="background:'+accentColor+'">'+icon+'</div></div>'+
    '<div class="kpi-v2-value">'+val+'</div>'+
    sub+meta+bar+
    '<div class="kpi-v2-bottom">'+(sparkHtml||'')+'</div>'+lebar+'</div>';
}

function renderDonutChart(obj){
  var keys=Object.keys(obj||{});
  if(!keys.length)return '<div class="muted" style="padding:18px 0;text-align:center">Belum ada data.</div>';
  keys.sort(function(a,b){return obj[b]-obj[a];});
  var total=keys.reduce(function(s,k){return s+obj[k];},0)||1;
  var COLORS=['#ea6a1e','#3b82f6','#8b5cf6','#10b981','#f59e0b','#ec4899','#0ea5e9'];
  var R=58,cx=80,cy=80,sw=16;
  var circ=2*Math.PI*R;
  var offset=0;
  var paths='';var legends='';
  keys.slice(0,7).forEach(function(k,i){
    var pct=obj[k]/total;
    var dash=pct*circ;
    var gap=circ-dash;
    var col=COLORS[i%COLORS.length];
    paths+='<circle cx="'+cx+'" cy="'+cy+'" r="'+R+'" fill="none" stroke="'+col+'" stroke-width="'+sw+'" '+
      'stroke-dasharray="'+dash.toFixed(2)+' '+gap.toFixed(2)+'" stroke-dashoffset="-'+offset.toFixed(2)+'" '+
      'style="transform:rotate(-90deg);transform-origin:center;transition:stroke-dashoffset .8s ease '+(i*0.1)+'s"/>';
    offset+=dash;
    legends+='<div class="donut-legend-item"><div class="donut-legend-dot" style="background:'+col+'"></div>'+
      '<div class="donut-legend-name">'+esc(k)+'</div>'+
      '<div class="donut-legend-val">'+rp(obj[k])+'</div></div>';
  });
  return '<div class="donut-wrap">'+
    '<div class="donut-svg-wrap"><svg viewBox="0 0 160 160">'+paths+'</svg>'+
    '<div class="donut-center"><div class="donut-center-val">'+keys.length+'</div><div class="donut-center-lbl">Pos Dana</div></div></div>'+
    '<div class="donut-legend">'+legends+'</div></div>';
}

/* Keterangan grafik tren. Dulu selalu di bawah bidang gambar; sejak kartu
   punya kepala dua baris (gambar acuan pemilik), keterangannya pindah ke
   kepala kartu supaya bidang gambar dapat tinggi penuh. Fungsi ini dipakai
   kepala kartu, sedangkan detail modal tetap memakai areaChart bawaan. */
function areaLegend(){
  return '<div class="wc-leg"><span><i style="background:#ea6a1e"></i>Penghimpunan</span><span><i style="background:#3b82f6"></i>Pentasyarufan</span></div>';
}
function areaChart(series, denganLegenda){
  if(!series||!series.length)return '<div class="muted" style="padding:30px 0;text-align:center">Belum ada data.</div>';
  /* Grafik dibuat dari dua bagian: SVG khusus garis dan bidang (boleh
     direntangkan tanpa merusak huruf), lalu label bulan dan skala sebagai
     HTML di luarnya. Dulu semua label ada di dalam SVG yang direntangkan
     preserveAspectRatio="none", jadi hurufnya gepeng di layar HP. */
  var W=720,H=240,n=series.length;
  var maks=1,puncakI=0,puncakV=0;
  series.forEach(function(s,i){
    var v=Math.max(Number(s.himpun)||0,Number(s.tasyaruf)||0);
    if(v>puncakV){puncakV=v;puncakI=i;}
    if(v>maks)maks=v;
  });
  maks=maks*1.12;
  function px(i){return n===1?W/2:(i/(n-1))*W;}
  function py(v){return H-((v||0)/maks)*H;}
  function jalur(key){
    var pts=series.map(function(s,i){return [px(i),py(Number(s[key])||0)];});
    var d=rmHalus(pts);
    return {d:d,a:d+' L'+px(n-1).toFixed(1)+','+H+' L0,'+H+' Z'};
  }
  var h=jalur('himpun'), t=jalur('tasyaruf'), grid='';
  for(var g=0;g<=3;g++){
    var gy=(g/3*H).toFixed(1);
    grid+='<line x1="0" y1="'+gy+'" x2="'+W+'" y2="'+gy+'" vector-effect="non-scaling-stroke" stroke="rgba(150,141,135,'+(g===3?'.3':'.14')+')" stroke-width="1"/>';
  }
  var svg='<svg class="area-svg" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" aria-hidden="true">'
    +'<defs>'
    +'<linearGradient id="ah" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2704f" stop-opacity=".26"/><stop offset="1" stop-color="#f2704f" stop-opacity="0"/></linearGradient>'
    +'<linearGradient id="at" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4c7df0" stop-opacity=".2"/><stop offset="1" stop-color="#4c7df0" stop-opacity="0"/></linearGradient>'
    +'</defs>'
    +grid
    +'<path d="'+t.a+'" fill="url(#at)"/><path d="'+h.a+'" fill="url(#ah)"/>'
    +'<path d="'+t.d+'" fill="none" stroke="#4c7df0" stroke-width="2.2" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>'
    +'<path d="'+h.d+'" fill="none" stroke="#f2704f" stroke-width="2.4" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>'
    +'</svg>';
  var ylab='<div class="area-y" aria-hidden="true"><span>'+rmRingkas(maks)+'</span><span>'+rmRingkas(maks/2)+'</span><span>0</span></div>';
  /* Label bulan memakai singkatan Indonesia (Jan, Feb, ...) dari nomor
     bulan, bukan "26-01": tiga huruf muat di sel selebar ~25 px di HP,
     sedangkan lima karakter meluber keluar kartu. */
  var xlab='<div class="area-x" aria-hidden="true">'+series.map(function(s){
    var mi=parseInt(String(s.bulan||'').slice(5,7),10)-1;
    return '<span>'+esc((mi>=0&&mi<12)?RM_BLN[mi]:String(s.bulan||'').slice(2))+ '</span>';
  }).join('')+'</div>';
  /* Penanda puncak seperti kartu acuan v5: titik + nilai + nama bulannya.
     Hanya penanda, bukan tooltip; angkanya diambil dari deret yang sama. */
  var puncak=series[puncakI]||{};
  var pn=(Number(puncak.himpun)||0)>=(Number(puncak.tasyaruf)||0)?Number(puncak.himpun)||0:Number(puncak.tasyaruf)||0;
  var pctPuncak=px(puncakI)/W*100;
  /* Di tepi kanan/kiri label dijepit ke dalam bidang gambar, kalau tidak
     kotaknya menggantung keluar kartu dan terpotong layar. */
  var kelasPuncak=pctPuncak>82?' ujung-kanan':(pctPuncak<18?' ujung-kiri':'');
  var penanda='<div class="area-puncak'+kelasPuncak+'" style="left:'+pctPuncak.toFixed(2)+'%;top:'+(py(pn)/H*100).toFixed(2)+'%" aria-hidden="true">'
    +'<i></i><div class="area-puncak-lb"><b>'+rpRingkas(pn)+'</b><small>'+esc(formatMonthYear(puncak.bulan))+'</small></div></div>';
  /* Setiap bulan punya bidang sentuh nyata. Grafik sebelumnya hanya SVG
     dekoratif: pada HP tidak ada cara memilih bulan atau membandingkan dua
     arus. Bidang selebar satu sel ini memberi target sentuh yang nyaman
     tanpa mengubah bentuk garis. */
  /* Lebar bidang sentuh mengikuti jarak antar titik (100/(n-1) persen),
     bukan clamp(28px,8%,56px) yang tetap: di 390px titik berjarak ~23px
     sehingga bidang selebar 28px saling menimpa 58px total dan sentuhan
     di zona tumpang selalu memilih bulan sesudahnya (audit 14 Des 2026).
     Batas atas 56px tetap di CSS (.area-hit max-width). */
  var lebarHit=n>1?(100/(n-1)).toFixed(2)+'%':'100%';
  var hit='';
  series.forEach(function(s,i){
    var x=(px(i)/W*100).toFixed(2);
    hit+='<button type="button" class="area-hit" style="left:'+x+'%;width:'+lebarHit+'" data-bulan="'+esc(formatMonthYear(s.bulan))+'" data-himpun="'+esc(rp(Number(s.himpun)||0))+'" data-tasyaruf="'+esc(rp(Number(s.tasyaruf)||0))+'" onclick="areaChartPilih('+i+',this)" aria-label="Lihat data '+esc(formatMonthYear(s.bulan))+'"></button>';
  });
  return '<div class="area-wrap">'
    +'<div class="area-plot">'+ylab+'<div class="area-gambar">'+svg+penanda+hit+'<div class="area-tooltip" role="status" aria-live="polite"></div></div></div>'
    +xlab
    +'</div>'
    +(denganLegenda===false?'':'<div class="legend"><span><i style="background:#f2704f"></i>Penghimpunan</span><span><i style="background:#4c7df0"></i>Pentasyarufan</span></div>');
}
function areaChartPilih(index, tombol){
  var bidang=tombol && tombol.parentNode;
  if(!bidang)return;
  bidang.querySelectorAll('.area-hit.on').forEach(function(n){n.classList.remove('on');});
  tombol.classList.add('on');
  var tip=bidang.querySelector('.area-tooltip');
  if(!tip)return;
  /* Tooltip mengikuti titik yang dipilih, tetapi dijepit ke dalam kartu
     ketika pengguna menyentuh dua bulan terakhir. */
  if(tombol.offsetLeft > bidang.clientWidth * .68){ tip.style.left='auto'; tip.style.right='0'; }
  else { tip.style.left='0'; tip.style.right='auto'; }
  tip.innerHTML='<b>'+esc(tombol.getAttribute('data-bulan')||'')+'</b>'
    +'<span><i class="area-tip-dot himpun"></i>Penghimpunan <strong>'+esc(tombol.getAttribute('data-himpun')||'Rp 0')+'</strong></span>'
    +'<span><i class="area-tip-dot tasyaruf"></i>Pentasyarufan <strong>'+esc(tombol.getAttribute('data-tasyaruf')||'Rp 0')+'</strong></span>';
  tip.classList.add('tampil');
}
function barsWidget(obj){
  var k=Object.keys(obj||{});if(!k.length)return '<div class="muted" style="padding:18px 0;text-align:center">Belum ada data.</div>';
  k.sort(function(a,b){return obj[b]-obj[a];});
  return k.slice(0,8).map(function(x){
    return '<div class="bar-row" style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border2)"><div class="bar-lb" style="width:auto;flex:1;white-space:normal;overflow:visible;text-overflow:clip;font-size:13px;color:var(--text2)">'+esc(x)+'</div><div class="bar-vl" style="width:auto;text-align:right;flex:0 0 auto;font-weight:600;font-size:13px;color:var(--text)">'+rp(obj[x])+'</div></div>';
  }).join('');
}
function listWidget(arr,type){
  if(!arr||!arr.length)return '<div class="muted" style="padding:18px 0;text-align:center">Belum ada data.</div>';
  return arr.slice(0,6).map(function(r){
    var nm=(type==='himpun'?(r.namaDonatur||r.program):(r.namaPenerima||r.program))||'-';
    var tag=type==='himpun'?(r.jenisDana||''):(r.ashnaf||'');
    var col=avColor(nm);var ini=(nm.trim()[0]||'?').toUpperCase();
    return '<div class="lrow"><div class="lav" style="background:'+col+'">'+ini+'</div><div class="lmain"><div class="lnm">'+esc(nm)+'</div><div class="lsub">'+esc(tag)+' • '+fdate(r.tanggal)+'</div></div><div class="lamt">'+rp(r.jumlah)+'</div></div>';
  }).join('');
}
function formatMonthYear(ym) {
  if (!ym || ym === 'Semua') return 'Semua Waktu';
  var parts = ym.split('-');
  var y = parts[0];
  var m = parseInt(parts[1], 10);
  return BULAN[m] + ' ' + y;
}
function rekeningWidget(byRekening) {
  var cashTotal = 0;
  if (window.DASH && window.DASH.byBank && window.DASH.byBank['Tunai']) {
    cashTotal = window.DASH.byBank['Tunai'];
  }

  var nonTunai = { name: 'Non Tunai', penerimaan: 0, pentasyarufan: 0, accounts: [] };

  Object.keys(byRekening || {}).forEach(function(k) {
    var r = byRekening[k];
    var name = String(r.nama || '').toLowerCase();
    var grp = String(r.bankGroup || '').toLowerCase();
    var isT = name.indexOf('kas') >= 0 || name.indexOf('tunai') >= 0 || name.indexOf('cash') >= 0 ||
               grp.indexOf('kas') >= 0 || grp.indexOf('tunai') >= 0 || grp.indexOf('cash') >= 0;
    if (!isT) {
      nonTunai.penerimaan += (r.penerimaan || 0);
      nonTunai.pentasyarufan += (r.pentasyarufan || 0);
      /* Rekening yang tidak punya transaksi pada periode ini tidak ditampilkan. */
      if ((r.penerimaan || 0) > 0 || (r.pentasyarufan || 0) > 0) nonTunai.accounts.push(r);
    }
  });
  /* Yang transaksinya paling banyak di atas; seri dipecah dengan nominal. */
  nonTunai.accounts.sort(function(a, b) {
    return (b.trx || 0) - (a.trx || 0) || ((b.penerimaan || 0) + (b.pentasyarufan || 0)) - ((a.penerimaan || 0) + (a.pentasyarufan || 0));
  });

  var renderTunaiBlock = function() {
    var colorH = 'var(--green)';
    return '<div style="border:1px solid var(--border);border-radius:14px;padding:16px;background:var(--border2);margin-bottom:12px;box-shadow:0 1px 2px rgba(0,0,0,0.02)">' +
      '<div class="tn-baris" style="display:flex;justify-content:space-between;align-items:center">' +
        '<div>' +
          '<div style="font-weight:750;font-size:15px;color:var(--text);margin-bottom:4px">Tunai</div>' +
          '<div style="font-size:12px;color:var(--text2)">Total Kas Tunai Terhimpun</div>' +
        '</div>' +
        '<div class="tn-angka" style="text-align:right;white-space:nowrap;flex:0 0 auto;line-height:1.4">' +
          '<div style="font-size:13px;color:var(--text2)">Total Penerimaan: <span style="font-weight:700;color:' + colorH + '">' + rp(cashTotal) + '</span></div>' +
        '</div>' +
      '</div>' +
      '</div>';
  };

  var renderBlock = function(g, idSuffix) {
    var colorH = 'var(--green)';
    var colorS = 'var(--red)';
    var badgeId = 'tn_detail_' + idSuffix;

    var subHtml = '<div id="' + badgeId + '" style="display:none;background:var(--surface);border-radius:10px;padding:12px;margin-top:12px;flex-direction:column;gap:10px;border:1px solid var(--border)">';
    if (!g.accounts.length) {
      subHtml += '<div class="muted" style="font-size:12px;text-align:center;padding:12px 0">Belum ada transaksi non tunai pada periode ini.</div>';
    } else {
      g.accounts.forEach(function(acc) {
        subHtml += '<div style="border-bottom:1px solid var(--border2);padding-bottom:10px;margin-bottom:2px;last-child:margin-bottom:0;last-child:border-bottom:0;last-child:padding-bottom:0">' +
          '<div style="font-weight:600;font-size:13px;color:var(--text);margin-bottom:6px">' + esc(acc.nama) + (acc.trx ? ' <span class="muted" style="font-weight:500;font-size:11px">· ' + acc.trx + ' transaksi</span>' : '') + '</div>' +
          '<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text2);line-height:1.4">' +
            '<span>Penerimaan: <span style="color:' + colorH + ';font-weight:600">' + rp(acc.penerimaan) + '</span></span>' +
            '<span>Penyaluran: <span style="color:' + colorS + ';font-weight:600">' + rp(acc.pentasyarufan) + '</span></span>' +
          '</div>' +
          '</div>';
      });
    }
    subHtml += '</div>';

    return '<div style="border:1px solid var(--border);border-radius:14px;padding:16px;background:var(--border2);margin-bottom:12px;transition:all 0.2s;box-shadow:0 1px 2px rgba(0,0,0,0.02)" class="wc-row-clickable">' +
      '<div class="tn-baris" style="display:flex;justify-content:space-between;align-items:center;cursor:pointer" onclick="toggleBankDetail(\'' + badgeId + '\')">' +
        '<div>' +
          '<div style="font-weight:750;font-size:15px;color:var(--text);margin-bottom:4px">' + esc(g.name) + ' <span style="font-size:11px;color:var(--text2);font-weight:normal">▼</span></div>' +
          '<div style="font-size:12px;color:var(--text2)">' + g.accounts.length + ' rekening/kas</div>' +
        '</div>' +
        '<div class="tn-angka" style="text-align:right;white-space:nowrap;flex:0 0 auto;line-height:1.4">' +
          '<div style="font-size:12px;color:var(--text2);margin-bottom:3px">Penerimaan: <span style="font-weight:700;color:' + colorH + '">' + rp(g.penerimaan) + '</span></div>' +
          '<div style="font-size:12px;color:var(--text2)">Penyaluran: <span style="font-weight:700;color:' + colorS + '">' + rp(g.pentasyarufan) + '</span></div>' +
        '</div>' +
      '</div>' +
      subHtml +
      '</div>';
  };

  return renderTunaiBlock() + renderBlock(nonTunai, 'nontunai');
}

function setDashBankMode(mode) {
  window.DASH_BANK_MODE = mode;
  renderDashboard(window.DASH);
}

function toggleBankDetail(id) {
  var elDetail = el(id);
  if (elDetail) {
    elDetail.style.display = elDetail.style.display === 'none' ? 'flex' : 'none';
  }
}

function layananWidget(d) {
  var mode = window.DASH_LAYANAN_MODE || 'himpun';

  var toggleHtml = '<div class="lay-toggle">'
    + '<button class="lay-tg' + (mode === 'himpun' ? ' on' : '') + '" onclick="setDashLayananMode(\'himpun\')">Penerimaan</button>'
    + '<button class="lay-tg' + (mode === 'salur' ? ' on' : '') + '" onclick="setDashLayananMode(\'salur\')">Pentasyarufan</button>'
    + '</div>';

  var dataObj = (mode === 'himpun') ? d.byLayananHimpun : d.byLayananSalur;
  var keys = Object.keys(dataObj || {});

  var sumLay = 0, sumDaerah = 0, nLay = 0;
  keys.forEach(function(k){
    var v = dataObj[k] || 0;
    if (k === LAYANAN_DAERAH || k === 'Lazismu Daerah Bantul') sumDaerah += v;
    else { sumLay += v; if (v > 0) nLay++; }
  });
  var total = sumLay + sumDaerah;
  if (!total) return toggleHtml + '<div class="muted" style="padding:22px 0;text-align:center;font-size:13px">Belum ada data.</div>';

  var pctLay = Math.round(sumLay / total * 100);
  var pctDae = 100 - pctLay;

  /* Fokus ke angka dan proporsinya. Rincian per layanan pindah ke
     menu Laporan supaya widget ini tetap terbaca sekilas. */
  return toggleHtml
    + '<div class="lay-total"><div class="lay-total-lbl">Total ' + (mode === 'himpun' ? 'Penerimaan' : 'Pentasyarufan') + '</div>'
    + '<div class="lay-total-val">' + rp(total) + '</div></div>'
    + '<div class="lay-split">'
    + '<div class="lay-split-bar"><span class="lay-bar-a" style="width:' + pctLay + '%"></span>'
    + '<span class="lay-bar-b" style="width:' + pctDae + '%"></span></div>'
    + '<div class="lay-split-grid">'
    + '<div class="lay-box a"><div class="lay-box-lbl">KLL / ULL</div>'
    + '<div class="lay-box-val">' + rp(sumLay) + '</div>'
    + '<div class="lay-box-sub">' + pctLay + '% &middot; ' + nLay + ' layanan</div></div>'
    + '<div class="lay-box b"><div class="lay-box-lbl">Daerah</div>'
    + '<div class="lay-box-val">' + rp(sumDaerah) + '</div>'
    + '<div class="lay-box-sub">' + pctDae + '% dari total</div></div>'
    + '</div></div>'
    + '<button class="lay-more" onclick="go(\'laporan\')">Lihat rincian per layanan &rarr;</button>';
}

function setDashLayananMode(mode) {
  window.DASH_LAYANAN_MODE = mode;
  /* Ganti isi widget itu saja — merender ulang seluruh dashboard demi satu
     toggle membuat semua kartu berkedip. */
  var host = document.querySelector('.wc[data-id="program"] .wc-b');
  if (host) { host.innerHTML = layananWidget(window.DASH || {}); host.classList.remove('swap-in'); void host.offsetWidth; host.classList.add('swap-in'); }
  else renderDashboard(window.DASH);
}

/* Aturan penentuan KLL/ULL — HARUS sama persis dengan resolveLayananName()
   di api/_engine.js, kalau tidak angka di daftar dan di detail bisa berbeda. */
var LAYANAN_DAERAH = 'Penghimpunan Daerah';
function _layNorm(x){ return String(x==null?'':x).toLowerCase().replace(/\s+/g,' ').trim(); }
function _layWord(hay,needle){
  if(!hay||!needle) return false;
  var i=hay.indexOf(needle);
  while(i>=0){
    var b=i===0?' ':hay.charAt(i-1);
    var a=(i+needle.length>=hay.length)?' ':hay.charAt(i+needle.length);
    if(!/[a-z0-9]/.test(b)&&!/[a-z0-9]/.test(a)) return true;
    i=hay.indexOf(needle,i+1);
  }
  return false;
}
function _lbl(l){ return (l&&l.tipe?l.tipe+' ':'')+(l?l.nama:''); }
/* Kata yang jelas bukan bagian nama layanan — dipakai untuk memotong ekor
   kalimat seperti "KLL Srandakan pekan 2" menjadi "Srandakan". */
var _LAY_STOP = ['pekan','bulan','tanggal','tgl','infak','infaq','zakat','sedekah','shodaqoh',
  'wakaf','kurban','qurban','fidyah','terikat','umum','setoran','setor','transfer','tunai',
  'cash','qris','dari','an','a.n','atas','nama','via','bank','kas','donasi','sumbangan'];

/* Tangkap penanda "KLL <nama>" / "ULL <nama>" / "KL <nama>" dari teks asli
   (bukan versi lowercase) supaya kapitalisasi nama tetap seperti yang diketik. */
function _layFromPrefix(rawText){
  var m = String(rawText || '').match(/\b(KLL|ULL|KL)\b[\s:.\-]*([^|\n]{2,60})/i);
  if (!m) return null;
  var tipe = m[1].toUpperCase();
  if (tipe === 'KL') tipe = 'KLL';
  var words = String(m[2]).replace(/[^A-Za-z0-9'’. ]/g, ' ').split(/\s+/).filter(function(w){ return w; });
  var out = [];
  for (var i = 0; i < words.length && out.length < 4; i++) {
    var w = words[i];
    if (_LAY_STOP.indexOf(w.toLowerCase()) >= 0) break;   // ekor kalimat, berhenti
    if (/^\d+$/.test(w) && out.length) break;             // angka setelah nama = nominal/urutan
    out.push(w);
  }
  if (!out.length) return null;
  /* Samakan kapitalisasi supaya "kll sabrang" dan "KLL Sabrang" tidak menjadi
     dua baris berbeda di rekap. Singkatan yang sudah kapital (SDUA, SD)
     dibiarkan apa adanya. */
  out = out.map(function(w){
    return w === w.toLowerCase() ? (w.charAt(0).toUpperCase() + w.slice(1)) : w;
  });
  return { tipe: tipe, nama: out.join(' ') };
}

function getLayananNameForTx(r, layList, layMap){
  if (!r) return LAYANAN_DAERAH;
  layList = layList || (CACHE.layanan || []);
  if (!layMap) { layMap = {}; layList.forEach(function(l){ if(l&&l.id) layMap[l.id]=l; }); }

  // 1. Referensi eksplisit selalu menang — tidak perlu menebak dari teks.
  if (r.layananId && layMap && layMap[r.layananId]) return _lbl(layMap[r.layananId]);

  var raws = [r.namaDonatur, r.namaPenerima, r.program, r.keterangan]
    .map(function(x){ return String(x == null ? '' : x).trim(); })
    .filter(function(x){ return x.length > 0; });
  if (!raws.length) return LAYANAN_DAERAH;
  var rawBlob = raws.join(' | ');
  var blob = _layNorm(rawBlob);

  // 2. Penanda eksplisit KLL/ULL.
  var pre = _layFromPrefix(rawBlob);
  if (pre) {
    var cand = _layNorm(pre.nama);
    var hit = null;
    layList.forEach(function(l){
      var ln = _layNorm(l && l.nama);
      var kd = _layNorm(l && l.kode);
      // cocok lewat KODE (mis. "SDUA") atau lewat NAMA
      if (kd && kd.length >= 2 && (cand === kd || _layWord(cand, kd))) {
        if (!hit) hit = l;
        return;
      }
      if (!ln || ln.length < 3) return;
      if (_layWord(cand, ln) || cand.indexOf(ln) === 0 || ln.indexOf(cand) === 0) {
        if (!hit || ln.length > _layNorm(hit.nama).length) hit = l;
      }
    });
    if (hit) return _lbl(hit);
    /* Belum terdaftar di master Layanan pun tetap dihitung sebagai KLL/ULL —
       kalau dipaksa masuk "Penghimpunan Daerah", rekapnya justru salah. */
    return pre.tipe + ' ' + pre.nama;
  }

  // 2b. Data lama memakai "Lazismu Daerah Bantul" sebagai nama donatur bawaan.
  //     Itu artinya tingkat daerah — bukan KLL bernama "Bantul".
  if (/lazismu daerah|daerah bantul|penghimpunan daerah/.test(blob)) return LAYANAN_DAERAH;

  /* 3. Tipe donatur yang dipilih sendiri oleh petugas juga penanda tegas. */
  var td = _layNorm(r.tipeDonatur);
  if (td.indexOf('kantor layanan') >= 0 || td.indexOf('unit layanan') >= 0 || td === 'kll' || td === 'ull') {
    var tipeT = (td.indexOf('unit layanan') >= 0 || td === 'ull') ? 'ULL' : 'KLL';
    var namaT = String(r.namaDonatur || r.namaPenerima || '').trim();
    if (namaT) {
      var polos = namaT.replace(/^\s*(KLL|ULL|KL)\b[\s:.\-]*/i, '');
      var cT = _layNorm(polos);
      var hitT = null;
      layList.forEach(function(l){
        var ln = _layNorm(l && l.nama), kd = _layNorm(l && l.kode);
        if (kd && kd.length >= 2 && cT === kd) { if (!hitT) hitT = l; return; }
        if (!ln || ln.length < 3) return;
        if (cT === ln || _layWord(cT, ln)) {
          if (!hitT || ln.length > _layNorm(hitT.nama).length) hitT = l;
        }
      });
      if (hitT) return _lbl(hitT);
      return tipeT + ' ' + polos;
    }
  }

  /* 4. Tidak ada penanda KLL/ULL -> penghimpunan tingkat daerah.
        Nama layanan yang kebetulan muncul di dalam nama donatur TIDAK
        dihitung: "SMP N 2 Srandakan" adalah donatur tingkat daerah. */
  return LAYANAN_DAERAH;
}

function formatSubtext(r) {
  var jd = r.jenisDana || '';
  var sub = r.subJenis || '';
  var pil = r.pilar || '';
  var prog = r.program || '';
  
  var displayDana = jd;
  if (jd === 'Infak' && sub.toLowerCase().indexOf('terikat') >= 0) {
    displayDana = 'Infak Terikat';
  } else if (sub) {
    displayDana = sub;
  }
  
  var parts = [displayDana];
  if (pil && pil !== displayDana) {
    parts.push(pil);
  }
  if (prog && prog !== pil && prog !== displayDana) {
    parts.push(prog);
  }
  return parts.join(' - ');
}

function openLayananDetail(layName, mode) {
  var title = 'Detail ' + (mode === 'himpun' ? 'Penerimaan' : 'Penyaluran') + ' - ' + layName;
  var bodyHtml = '<div style="text-align:center;padding:25px 0">' + BOXES_SPINNER + '<div class="muted" style="margin-top:10px">Memuat rincian transaksi...</div></div>';
  openModal(title, bodyHtml, '<button class="btn btn-primary" onclick="closeModal()">Tutup</button>');
  
  var layPromise = CACHE.layanan ? Promise.resolve(CACHE.layanan) : gas('apiListLayanan')(TOKEN);
  var dataPromise = (mode === 'himpun') ? gas('apiListPenghimpunan')(TOKEN) : gas('apiListPentasyarufan')(TOKEN);
  
  Promise.all([layPromise, dataPromise]).then(function(res) {
    CACHE.layanan = res[0];
    var list = res[1];
    
    var filtered = list.filter(function(r) {
      if (window.DASH_SELECTED_MONTH && window.DASH_SELECTED_MONTH !== 'Semua') {
        if (!r.tanggal || r.tanggal.indexOf(window.DASH_SELECTED_MONTH) !== 0) return false;
      }
      
      var txLayName = getLayananNameForTx(r);
      return txLayName === layName;
    });
    
    if (!filtered.length) {
      el('modalBody').innerHTML = '<div class="muted" style="text-align:center;padding:24px 0">Tidak ada rincian transaksi ditemukan untuk rentang waktu terpilih.</div>';
      return;
    }
    
    var col = (mode === 'himpun') ? 'var(--green)' : 'var(--red)';
    var h = '<div style="max-height:400px;overflow-y:auto;padding-right:4px">' +
      '<table style="font-size:12px;width:100%;border-collapse:collapse" class="table-wrap">' +
      '<thead><tr style="border-bottom:2px solid var(--border)">' +
      '<th style="text-align:left;padding:8px">Tgl</th>' +
      '<th style="text-align:left;padding:8px">' + (mode === 'himpun' ? 'Donatur / Program' : 'Program / Keterangan') + '</th>' +
      '<th style="text-align:right;padding:8px">Jumlah</th>' +
      '</tr></thead><tbody>';
      
    filtered.forEach(function(r) {
      var name = '';
      if (mode === 'himpun') {
        var details = formatSubtext(r);
        name = '<b>' + esc(r.namaDonatur || 'KLL/ULL') + '</b>';
        if (details) {
          name += '<br><span style="font-size:11px;color:var(--muted);font-weight:normal">' + esc(details) + '</span>';
        }
      } else {
        name = '<b>' + esc(r.program) + '</b><br><span style="font-size:11px;color:var(--muted);font-weight:normal">' + esc(r.keterangan || '-') + '</span>';
      }
      h += '<tr style="border-bottom:1px solid var(--border2)">' +
        '<td style="padding:8px;white-space:nowrap">' + esc(r.tanggal) + '</td>' +
        '<td style="padding:8px;white-space:normal">' + name + '</td>' +
        '<td style="padding:8px;text-align:right;font-weight:600;color:' + col + '">' + rp(r.jumlah) + '</td>' +
        '</tr>';
    });
    h += '</tbody></table>';
    el('modalBody').innerHTML = h;
  }).catch(function(e) {
    el('modalBody').innerHTML = '<div style="color:var(--red);text-align:center;padding:20px">' + esc(e.message || e) + '</div>';
  });
}

function activityFeedWidget(d){
  var mode=window.DASH_ACTIVITY_MODE||'all';
  var tabs='<div class="activity-feed-tabs">'+
    '<button class="activity-feed-tab '+(mode==='all'?'active':'')+'" onclick="setDashActivityMode(\'all\')">Semua</button>'+
    '<button class="activity-feed-tab '+(mode==='himpun'?'active':'')+'" onclick="setDashActivityMode(\'himpun\')">Penerimaan</button>'+
    '<button class="activity-feed-tab '+(mode==='salur'?'active':'')+'" onclick="setDashActivityMode(\'salur\')">Penyaluran</button></div>';
  var items=[];
  if(mode==='all'||mode==='himpun'){
    (d.recentHimpun||[]).forEach(function(r){items.push({type:'himpun',name:r.namaDonatur||r.program||'-',tag:r.jenisDana||'',date:r.tanggal,amount:r.jumlah,status:r.statusBayar||'Lunas'});});
  }
  if(mode==='all'||mode==='salur'){
    (d.recentTasyaruf||[]).forEach(function(r){items.push({type:'salur',name:r.namaPenerima||r.program||'-',tag:r.ashnaf||'',date:r.tanggal,amount:r.jumlah,status:'Tersalurkan'});});
  }
  items.sort(function(a,b){return new Date(b.date||0)-new Date(a.date||0);});
  if(!items.length)return tabs+'<div class="muted" style="padding:20px 0;text-align:center">Belum ada transaksi.</div>';
  var rows=items.slice(0,8).map(function(it){
    var col=avColor(it.name);var ini=(it.name.trim()[0]||'?').toUpperCase();
    var amtCol=it.type==='himpun'?'color:#059669':'color:#3b82f6';
    var badgeCls=it.status==='Lunas'||it.status==='Tersalurkan'?'lunas':'pending';
    return '<div class="activity-row">'+
      '<div class="activity-avatar" style="background:'+col+'">'+ini+'</div>'+
      '<div class="activity-info"><div class="activity-name">'+esc(it.name)+'</div>'+
      '<div class="activity-meta"><span>'+esc(it.tag)+'</span><span>•</span><span>'+fdate(it.date)+'</span>'+
      '<span class="activity-badge '+badgeCls+'">'+esc(it.status)+'</span></div></div>'+
      '<div class="activity-amount" style="'+amtCol+'">'+rp(it.amount)+'</div></div>';
  }).join('');
  return tabs+'<div class="activity-feed">'+rows+'</div>';
}
function setDashActivityMode(m){window.DASH_ACTIVITY_MODE=m;renderDashboard(window.DASH);}

/* ============ POSISI SALDO (per dana, per akun, uang muka) ============
   Saldo per akun = saldo awal tahun + masuk - keluar sampai tanggal periode.
   Saldo dana = kas & bank + uang muka yang belum di-LPJ. */
/* Angka bertanda: nilai minus diberi KELAS, bukan warna langsung, supaya tiap
   tempat bisa menyesuaikan latarnya. Di kartu KPI berlatar oranye, merah tua
   di atas oranye praktis tidak terbaca — di sana kelas ini berubah menjadi
   keping putih dengan tulisan merah. */
function _rpW(n){ n=Number(n)||0; return n<0 ? '<span class="rp-neg">&minus; '+rp(Math.abs(n))+'</span>' : '<span class="rp-pos">'+rp(n)+'</span>'; }
function saldoWidget(sp, lengkap){
  if(!sp) return '<div class="muted" style="padding:14px 0;text-align:center">Belum ada data.</div>';
  var h='';
  h+='<div class="muted" style="font-size:12px;margin-bottom:8px">Posisi per <b>'+esc(fdate(sp.tanggal))+'</b> &middot; dihitung dari saldo awal '+esc(sp.tahun)+' + seluruh pergerakan sejak 1 Januari.</div>';
  if(!sp.adaSaldoAwal) h+='<div class="imp-note imp-warn" style="margin-bottom:10px">'+esc(sp.catatan)+' '+(canDo('settings','edit')?'<a href="#" onclick="go(\'settings\');setTimeout(function(){setTab(\'saldoawal\');},300);return false;">Isi sekarang &rarr;</a>':'')+'</div>';

  var urut=['Zakat','Infak','Amil','DSKL','Lainnya'].filter(function(k){return sp.perDana[k];});
  h+='<div style="overflow-x:auto"><table class="lap-table" style="margin-bottom:12px;min-width:420px"><thead><tr><th>Dana</th><th class="num">Kas &amp; Bank</th><th class="num">Uang muka belum LPJ</th><th class="num">Saldo dana</th></tr></thead><tbody>';
  urut.forEach(function(k){var d=sp.perDana[k];
    h+='<tr><td><b>'+esc(d.dana)+'</b></td><td class="num">'+_rpW(d.saldoKas)+'</td><td class="num">'+_rpW(d.ump||0)+'</td><td class="num strong">'+_rpW(d.saldoDana)+'</td></tr>';});
  h+='</tbody><tfoot><tr><td>Total</td><td class="num strong">'+_rpW(sp.totalKasBank)+'</td><td class="num">'+_rpW(sp.totalUmp)+'</td><td class="num strong">'+_rpW(sp.totalDana)+'</td></tr></tfoot></table></div>';
  if(sp.totalUmp<0) h+='<div class="muted" style="font-size:11.5px;margin:-6px 0 10px">Uang muka bernilai minus berarti LPJ tahun ini melebihi uang muka yang keluar tahun ini — isi <b>uang muka awal tahun</b> di Pengaturan &rarr; Saldo Awal.</div>';

  /* Di widget hanya akun bersaldo terbesar yang ditampilkan; daftar lengkap
     ada di rincian (klik judul kartu). */
  var semuaAkun=(sp.perAkun||[]);
  var tampil=lengkap?semuaAkun:semuaAkun.slice().sort(function(a,b){return Math.abs(b.saldo)-Math.abs(a.saldo);}).slice(0,5);
  h+='<div style="display:flex;justify-content:space-between;align-items:center;margin:6px 0"><div style="font-size:12px;font-weight:600">Per rekening &amp; kas'+(lengkap?'':' <span class="muted">(5 terbesar)</span>')+'</div>'
    +(lengkap?'':'<button class="lap-mini" onclick="openDashDetail(\'saldo\')">Lihat semua '+semuaAkun.length+' akun</button>')+'</div><div class="cad-daftar">';
  tampil.forEach(function(a){
    h+='<div class="cad-baris"><div class="cad-baris-n"><b>'+esc(a.label)+'</b>'+(a.tidakTerdaftar?' <span class="badge amber">tidak terdaftar</span>':'')+'<div class="muted" style="font-size:11px">'+esc(a.dana||'-')+' &middot; awal '+rp(a.awal)+' &middot; masuk '+rp(a.masuk)+' &middot; keluar '+rp(a.keluar)+'</div></div><div style="font-family:var(--head);font-weight:700;white-space:nowrap">'+_rpW(a.saldo)+'</div></div>';
  });
  h+='</div>';

  if(lengkap){
    var pl=(sp.ump&&sp.ump.perLayanan)||[];
    h+='<div style="font-size:12px;font-weight:600;margin:14px 0 6px">Uang muka per kantor / unit layanan (tahun '+esc(sp.tahun)+')</div>';
    if(!pl.length) h+='<div class="muted" style="font-size:12.5px">Belum ada uang muka tercatat.</div>';
    else{
      h+='<table class="lap-table"><thead><tr><th>Layanan</th><th>Dana</th><th class="num">Keluar</th><th class="num">LPJ</th><th class="num">Kembali</th><th class="num">Belum LPJ</th></tr></thead><tbody>';
      pl.forEach(function(x){h+='<tr><td>'+esc(x.layanan)+'</td><td>'+esc(x.dana)+'</td><td class="num">'+rp(x.keluar)+'</td><td class="num">'+rp(x.lpj)+'</td><td class="num">'+rp(x.kembali)+'</td><td class="num strong">'+_rpW(x.sisa)+'</td></tr>';});
      h+='</tbody></table>';
      h+='<div class="muted" style="font-size:11.5px;margin-top:6px">"Belum LPJ" minus pada satu layanan berarti LPJ-nya mencakup uang muka dari tahun lalu.</div>';
    }
  }
  return h;
}

/* ============ MENU SALDO KAS & BANK ============
   Posisi saldo per tanggal: ringkasan per dana, rekening dikelompokkan per
   bank (klik nama bank -> daftar rekeningnya), tiap rekening bisa dibuka lagi
   menampilkan buku mutasinya dengan saldo berjalan. Saldo yang dipegang
   KLL/ULL (uang muka belum LPJ) ditampilkan terpisah di bawahnya. */
var SALDO_TGL = '';
var SALDO_BUKA = {};          /* kode akun -> true bila buku mutasinya terbuka */
var SALDO_GRUP = {};          /* nama bank -> true bila daftar rekeningnya terbuka */

/* Kata "Bank" di depan nama tidak menambah informasi — dibuang saat ditampilkan. */
function _tanpaBank(nama){
  var s = String(nama == null ? '' : nama).replace(/\s+/g, ' ').trim();
  var t = s.replace(/^bank\s+/i, '').trim();
  return t || s;
}
/* Nama bank tanpa nomor rekening, dipakai sebagai judul kelompok. */
function _grupBank(a){
  if (a.jenis === 'kas') return 'Kas Tunai';
  var n = _tanpaBank(String(a.label || '').split(' - ')[0]);
  var l = n.toLowerCase();
  if (l.indexOf('bpd') >= 0) return 'BPD DIY Syariah';
  if (l.indexOf('bca') >= 0) return 'BCA';
  if (l.indexOf('bsi') >= 0 || l.indexOf('syariah mandiri') >= 0) return 'BSI';
  if (l.indexOf('bdw') >= 0) return 'BDW';
  if (l.indexOf('muam') >= 0) return 'Muamalat';
  if (l.indexOf('bukopin') >= 0) return 'Bukopin';
  if (l.indexOf('kum3') >= 0) return 'Kum3';
  if (l.indexOf('mandiri') >= 0) return 'Mandiri';
  if (l.indexOf('bni') >= 0) return 'BNI';
  if (l.indexOf('bri') >= 0) return 'BRI';
  if (l.indexOf('jateng') >= 0) return 'Jateng';
  var p = n.split(' ');
  return p.length > 2 ? p.slice(0, 2).join(' ') : n;
}
/* Nama rekening di dalam kelompoknya: nama banknya tidak diulang. */
function _namaDalamGrup(a, grup){
  var full = _tanpaBank(a.label || '');
  var pisah = full.split(' - ');
  var nama = pisah[0], nomor = pisah.slice(1).join(' - ');
  var sisa = nama.replace(new RegExp('^' + grup.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '').trim();
  if (a.jenis === 'kas') return esc(full);
  if (!nomor) return esc(sisa || full);
  return (sisa ? esc(sisa) + ' <span class="muted" style="font-weight:600">&middot;</span> ' : '') + esc(nomor);
}

function viewSaldo(){
  if(!SALDO_TGL) SALDO_TGL = today();
  var c = el('content');
  c.innerHTML = '<div class="page-head saldo-head"><div><h1>Saldo Kas &amp; Bank</h1><div class="desc">Posisi uang di tiap rekening dan kas</div></div>'
    + '<div class="saldo-head-alat">'
    + '<div class="field" style="margin:0;min-width:150px"><label>Posisi per tanggal</label><input type="date" id="saldoTgl" value="'+esc(SALDO_TGL)+'" max="'+today()+'" onchange="SALDO_TGL=this.value;SALDO_BUKA={};viewSaldo();"></div>'
    + (canDo('settings','edit') ? '<button class="btn btn-ghost" onclick="go(\'settings\');setTimeout(function(){setTab(\'saldoawal\');},300);">Saldo awal</button>' : '')
    + '</div></div><div id="saldoBody"><div class="muted" style="padding:20px 0">Memuat...</div></div>';
  gas('apiSaldo')(TOKEN, SALDO_TGL).then(function(sp){ window.SALDO_DATA = sp; renderSaldo(sp); }).catch(handleErr);
}

function renderSaldo(sp){
  var h = '';
  if(!sp.adaSaldoAwal) h += '<div class="imp-note imp-warn" style="margin-bottom:12px">'+esc(sp.catatan)+'</div>';
  h += '<div class="kpis-v2 saldo-kpi" style="margin-bottom:14px">'
    + '<div class="kpi-v2" style="--kpi-accent:#059669"><div class="kpi-v2-top"><div class="kpi-v2-label">Kas &amp; Bank</div><div class="kpi-v2-icon" style="background:#059669">'+SVG_ICONS.wallet+'</div></div><div class="kpi-v2-value">'+_rpW(sp.totalKasBank)+'</div><div class="kpi-v2-bottom"></div></div>'
    + '<div class="kpi-v2" style="--kpi-accent:#f59e0b"><div class="kpi-v2-top"><div class="kpi-v2-label">Dipegang KLL &amp; ULL</div><div class="kpi-v2-icon" style="background:#f59e0b">'+SVG_ICONS.arrowUp+'</div></div><div class="kpi-v2-value">'+_rpW(sp.totalUmp)+'</div><div class="kpi-v2-bottom"></div></div>'
    + '<div class="kpi-v2" style="--kpi-accent:#3b82f6"><div class="kpi-v2-top"><div class="kpi-v2-label">Saldo dana</div><div class="kpi-v2-icon" style="background:#3b82f6">'+SVG_ICONS.arrowDown+'</div></div><div class="kpi-v2-value">'+_rpW(sp.totalDana)+'</div><div class="kpi-v2-bottom"></div></div>'
    + '</div>';

  /* ---- per dana ---- */
  var urut = ['Zakat','Infak','Amil','DSKL','Lainnya'].filter(function(k){ return sp.perDana[k]; });
  var adaAwal = urut.some(function(k){ return Math.abs(sp.perDana[k].awal) > 0.5; });
  var jum = function(f){ return urut.reduce(function(a,k){ return a + (Number(sp.perDana[k][f])||0); }, 0); };
  h += '<div class="card sk-card"><div class="pub-card-t" style="margin-bottom:10px"><span class="dot" style="background:#3b82f6"></span>Per dana <span class="ket">posisi '+esc(fdate(sp.tanggal))+'</span></div>'
    + '<div class="tabel-geser"><table class="lap-table saldo-tabel"><thead><tr><th>Dana</th>'
    + (adaAwal ? '<th class="num">Saldo awal</th>' : '')
    + '<th class="num">Masuk</th><th class="num">Keluar</th><th class="num">Kas &amp; Bank</th><th class="num">KLL/ULL</th><th class="num">Saldo dana</th></tr></thead><tbody>';
  urut.forEach(function(k){ var d = sp.perDana[k];
    h += '<tr><td><b>'+esc(d.dana)+'</b></td>'
      + (adaAwal ? '<td class="num">'+rp(d.awal)+'</td>' : '')
      + '<td class="num" style="color:var(--green)">'+rp(d.masuk)+'</td><td class="num" style="color:var(--red)">'+rp(d.keluar)+'</td>'
      + '<td class="num strong">'+_rpW(d.saldoKas)+'</td><td class="num">'+_rpW(d.ump||0)+'</td><td class="num strong">'+_rpW(d.saldoDana)+'</td></tr>'; });
  h += '</tbody><tfoot><tr><td>Total</td>'
    + (adaAwal ? '<td class="num">'+rp(jum('awal'))+'</td>' : '')
    + '<td class="num">'+rp(jum('masuk'))+'</td><td class="num">'+rp(jum('keluar'))+'</td>'
    + '<td class="num strong">'+_rpW(sp.totalKasBank)+'</td><td class="num">'+_rpW(sp.totalUmp)+'</td><td class="num strong">'+_rpW(sp.totalDana)+'</td></tr></tfoot></table></div>'
    + (sp.totalUmp < 0 ? '<div class="muted" style="font-size:11.5px;margin-top:8px">Angka KLL/ULL minus berarti LPJ tahun ini melebihi uang muka yang keluar tahun ini — isi uang muka awal tahun di Pengaturan &rarr; Saldo Awal.</div>' : '')
    + '</div>';

  /* ---- per bank, rekeningnya muncul saat nama bank diklik ---- */
  var akun = (sp.perAkun||[]).filter(function(a){ return Math.abs(a.saldo) > 0.5 || a.masuk > 0 || a.keluar > 0; });
  var grup = {}, urutGrup = [];
  akun.forEach(function(a){
    var g = _grupBank(a);
    if(!grup[g]){ grup[g] = { nama:g, akun:[], saldo:0, masuk:0, keluar:0, kas:(a.jenis==='kas') }; urutGrup.push(g); }
    grup[g].akun.push(a); grup[g].saldo += a.saldo; grup[g].masuk += a.masuk; grup[g].keluar += a.keluar;
  });
  urutGrup.sort(function(x,y){ return grup[y].saldo - grup[x].saldo; });
  h += '<div class="card sk-card"><div class="pub-card-t" style="margin-bottom:4px"><span class="dot" style="background:#059669"></span>Per bank &amp; kas <span class="ket">'+urutGrup.length+' bank/kas &middot; '+akun.length+' rekening bersaldo</span></div>'
    + '<div class="muted" style="font-size:12px;margin-bottom:10px">Klik nama bank untuk melihat rekeningnya, lalu klik rekening untuk melihat rincian transaksinya. Rekening tanpa saldo dan tanpa pergerakan tidak ditampilkan.</div>';
  if(!urutGrup.length) h += '<div class="muted" style="padding:14px 0">Belum ada rekening bersaldo.</div>';
  urutGrup.forEach(function(g){
    var G = grup[g], buka = !!SALDO_GRUP[g];
    h += '<div class="saldo-grup'+(buka?' buka':'')+'">'
      + '<div class="cad-baris saldo-grup-h" onclick="saldoGrup(\''+esc(g).replace(/'/g,"\\'")+'\')">'
        + '<div class="cad-baris-n"><b>'+esc(G.nama)+'</b>'
          + '<div class="muted" style="font-size:11px">'+G.akun.length+' '+(G.kas?'kas':'rekening')+' &middot; masuk <span style="color:var(--green)">'+rp(G.masuk)+'</span> &middot; keluar <span style="color:var(--red)">'+rp(G.keluar)+'</span></div></div>'
        + '<div class="saldo-nilai"><div class="saldo-angka">'+_rpW(G.saldo)+'</div><span class="pub-lay-c"'+(buka?' style="transform:rotate(180deg)"':'')+'>&#9660;</span></div>'
      + '</div>';
    if(buka){
      h += '<div class="saldo-anak">';
      G.akun.slice().sort(function(a,b){ return b.saldo - a.saldo; }).forEach(function(a){
        var bukaA = !!SALDO_BUKA[a.kode], id = 'sb_'+a.kode.replace(/[^A-Za-z0-9]/g,'_');
        h += '<div class="cad-baris saldo-akun'+(bukaA?' buka':'')+'" onclick="saldoBuka(\''+esc(a.kode)+'\')">'
          + '<div class="cad-baris-n"><b>'+_namaDalamGrup(a, G.nama)+'</b>'+(a.tidakTerdaftar?' <span class="badge amber">belum terdaftar</span>':'')
            + '<div class="muted" style="font-size:11px">'+esc(a.dana||'-')+(Math.abs(a.awal)>0.5?' &middot; awal '+rp(a.awal):'')+' &middot; masuk <span style="color:var(--green)">'+rp(a.masuk)+'</span> &middot; keluar <span style="color:var(--red)">'+rp(a.keluar)+'</span></div></div>'
          + '<div class="saldo-nilai"><div class="saldo-angka">'+_rpW(a.saldo)+'</div><span class="pub-lay-c"'+(bukaA?' style="transform:rotate(180deg)"':'')+'>&#9660;</span></div></div>';
        if(bukaA) h += '<div id="'+id+'" class="saldo-buku"><div class="muted" style="font-size:12.5px;padding:10px">Memuat rincian...</div></div>';
      });
      h += '</div>';
    }
    h += '</div>';
  });
  h += '</div>';

  /* ---- saldo yang dipegang KLL & ULL (uang muka belum LPJ) ---- */
  var pl = (sp.ump && sp.ump.perLayanan) || [];
  window.SALDO_LAYANAN = pl;
  h += '<div class="card sk-card"><div class="pub-card-t" style="margin-bottom:4px"><span class="dot" style="background:#f59e0b"></span>Saldo di KLL &amp; ULL <span class="ket">'+pl.length+' kantor/unit layanan</span></div>'
    + '<div class="muted" style="font-size:12px;margin-bottom:10px">Uang muka program yang sudah diterima kantor layanan tetapi belum di-LPJ-kan — uangnya ada di KLL/ULL, bukan di rekening lembaga. Klik satu kantor untuk membuka rincian lengkapnya.</div>'
    + '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:10px">'
      + '<div class="field" style="margin:0;flex:1 1 240px;max-width:340px"><input id="saldoLayCari" placeholder="Cari nama KLL / ULL..." value="'+esc(SALDO_LAY_CARI)+'" oninput="saldoLayCari(this.value)"></div>'
      + '<button class="btn btn-ghost" onclick="go(\'kll\')">Buka menu Saldo KLL &amp; ULL</button></div>'
    + '<div id="saldoLayTabel"></div></div>';

  el('saldoBody').innerHTML = h;
  saldoLayGambar();
  Object.keys(SALDO_BUKA).forEach(function(k){ if(SALDO_BUKA[k]) saldoMuatBuku(k); });
}

/* Tabel saldo KLL/ULL di halaman Saldo: bisa dicari, tiap baris membuka
   menu Saldo KLL & ULL pada kantor tersebut. */
var SALDO_LAY_CARI = '';
function saldoLayCari(v){ SALDO_LAY_CARI = v; saldoLayGambar(); }
function saldoLayGambar(){
  var host = el('saldoLayTabel'); if(!host) return;
  var pl = window.SALDO_LAYANAN || [];
  var q = String(SALDO_LAY_CARI||'').toLowerCase().replace(/\s+/g,' ').trim();
  var pls = pl.slice().sort(function(a,b){ return b.sisa - a.sisa; });
  var tampil = q ? pls.filter(function(x){ return String(x.layanan||'').toLowerCase().indexOf(q) >= 0; }) : pls;
  if(!pls.length){ host.innerHTML = '<div class="muted" style="padding:14px 0">Belum ada uang muka pada tahun ini.</div>'; return; }
  if(!tampil.length){ host.innerHTML = '<div class="muted" style="padding:14px 0">Tidak ada kantor yang cocok dengan "'+esc(SALDO_LAY_CARI)+'".</div>'; return; }
  var h = (q ? '<div class="muted" style="font-size:12px;margin-bottom:8px">'+tampil.length+' dari '+pls.length+' kantor</div>' : '')
    + '<div class="tabel-geser"><table class="lap-table saldo-tabel"><thead><tr><th>Kantor / unit layanan</th><th>Dana</th><th class="num">Uang muka</th><th class="num">Sudah LPJ</th><th class="num">Dikembalikan</th><th class="num">Saldo dipegang</th></tr></thead><tbody>';
  tampil.forEach(function(x){
    h += '<tr class="lay-klik" onclick="go(\'kll\');setTimeout(function(){viewKll('+JSON.stringify(String(x.layanan)).replace(/"/g,'&quot;')+');},250)">'
      + '<td><b>'+esc(x.layanan)+'</b></td><td>'+esc(x.dana)+'</td><td class="num">'+rp(x.keluar)+'</td><td class="num">'+rp(x.lpj)+'</td><td class="num">'+rp(x.kembali)+'</td><td class="num strong">'+_rpW(x.sisa)+'</td></tr>';
  });
  h += '</tbody><tfoot><tr><td colspan="2">Total'+(q?' (yang tampil)':'')+'</td><td class="num">'+rp(tampil.reduce(function(a,x){return a+x.keluar;},0))+'</td><td class="num">'+rp(tampil.reduce(function(a,x){return a+x.lpj;},0))+'</td><td class="num">'+rp(tampil.reduce(function(a,x){return a+x.kembali;},0))+'</td><td class="num strong">'+_rpW(tampil.reduce(function(a,x){return a+x.sisa;},0))+'</td></tr></tfoot></table></div>'
    + '<div class="muted" style="font-size:11.5px;margin-top:6px">"Saldo dipegang" minus berarti LPJ-nya mencakup uang muka dari tahun sebelumnya.</div>';
  host.innerHTML = h;
}

function saldoGrup(nama){
  SALDO_GRUP[nama] = !SALDO_GRUP[nama];
  renderSaldo(window.SALDO_DATA);
}
function saldoBuka(kode){
  SALDO_BUKA[kode] = !SALDO_BUKA[kode];
  renderSaldo(window.SALDO_DATA);
}
function saldoMuatBuku(kode){
  var id = 'sb_'+kode.replace(/[^A-Za-z0-9]/g,'_');
  gas('apiMutasiAkun')(TOKEN, kode, '', SALDO_TGL).then(function(b){
    var host = el(id); if(!host) return;
    var h = '<div class="saldo-buku-h">'
      + '<div><b>'+esc(_tanpaBank(b.akun))+'</b> <span class="muted">&middot; '+esc(fdate(b.dari))+' s/d '+esc(fdate(b.sampai))+' &middot; '+b.jumlah+' transaksi</span></div>'
      + '<div class="muted">Saldo awal tahun <b>'+rp(b.awalTahun)+'</b> &middot; masuk <span style="color:var(--green)">'+rp(b.masuk)+'</span> &middot; keluar <span style="color:var(--red)">'+rp(b.keluar)+'</span> &middot; akhir <b>'+_rpW(b.saldoAkhir)+'</b></div></div>';
    if(!b.baris.length) h += '<div class="muted" style="padding:6px 12px 12px;font-size:12.5px">Tidak ada pergerakan pada rentang ini.</div>';
    else {
      h += '<div class="tabel-geser" style="padding:0 6px 8px"><table class="lap-table saldo-tabel"><thead><tr><th>Tanggal</th><th>Jenis</th><th>Keterangan</th><th class="num">Masuk</th><th class="num">Keluar</th><th class="num">Saldo</th></tr></thead><tbody>';
      h += '<tr><td colspan="5" class="muted">Saldo awal tahun</td><td class="num">'+_rpW(b.awalTahun)+'</td></tr>';
      b.baris.forEach(function(r){
        h += '<tr><td style="white-space:nowrap">'+esc(fdate(r.tanggal))+'</td><td><span class="badge '+(/Penerimaan/.test(r.jenis)?'green':/Penyaluran/.test(r.jenis)?'amber':/Uang muka/.test(r.jenis)?'purple':'blue')+'">'+esc(r.jenis)+'</span></td><td class="saldo-ket" title="'+esc(r.keterangan)+'">'+esc(r.keterangan)+(r.ref?' <span class="muted">('+esc(r.ref)+')</span>':'')+'</td>'
          + '<td class="num" style="color:var(--green)">'+(r.masuk?rp(r.masuk):'')+'</td><td class="num" style="color:var(--red)">'+(r.keluar?rp(r.keluar):'')+'</td><td class="num strong">'+_rpW(r.saldo)+'</td></tr>';
      });
      h += '</tbody></table>';
    }
    host.innerHTML = h;
  }).catch(function(e){ var host = el(id); if(host) host.innerHTML = '<div class="imp-note imp-warn" style="margin:8px">'+esc(e.message)+'</div>'; });
}

/* ============ PENGATURAN HAK AMIL ============ */
var HA_DATA = null;
function _opsiLayananUser(terpilih){
  var daftar = (CACHE.layanan || []).map(function(l){ return (l.tipe||'KLL')+' '+l.nama; });
  if(terpilih && daftar.indexOf(terpilih) < 0) daftar.push(terpilih);
  daftar.sort();
  return '<option value="">— semua kantor (admin daerah) —</option>'
    + daftar.map(function(n){ return '<option value="'+esc(n)+'"'+(n===terpilih?' selected':'')+'>'+esc(n)+'</option>'; }).join('');
}
function viewHakAmil(){
  gas('apiHakAmil')(TOKEN).then(function(d){ HA_DATA=d; renderHakAmil(d); })
    .catch(function(e){ var h=el('haBody'); if(h) h.innerHTML='<div class="imp-note imp-warn">'+esc(e.message)+'</div>'; });
}
function renderHakAmil(d){
  var host=el('haBody'); if(!host) return;
  var dana = ['Zakat','Infak','Sedekah','DSKL','Amil'];
  Object.keys(d.persen||{}).forEach(function(k){ if(dana.indexOf(k)<0) dana.push(k); });
  var h = '<table class="lap-table" style="max-width:420px"><thead><tr><th>Jenis dana</th><th class="num">Hak amil</th></tr></thead><tbody>';
  dana.forEach(function(k){
    h += '<tr><td><b>'+esc(k)+'</b></td><td class="num"><div style="display:flex;align-items:center;gap:6px;justify-content:flex-end">'
      + '<input id="ha_'+esc(k)+'" data-dana="'+esc(k)+'" class="ha-persen" inputmode="decimal" style="width:80px;text-align:right" value="'+esc(String(d.persen[k]!==undefined?d.persen[k]:0))+'"><span class="muted">%</span></div></td></tr>';
  });
  h += '</tbody></table>';
  h += '<div class="divider"></div><label style="font-size:12.5px;font-weight:600;display:block;margin-bottom:6px">Setoran yang TIDAK dipotong hak amil</label>'
    + '<p class="muted" style="font-size:12px;margin:0 0 8px">Tulis nama sub jenis atau pilarnya, satu per baris. Contoh: <i>Kemanusiaan</i> agar infak terikat kemanusiaan disalurkan utuh.</p>'
    + '<textarea id="ha_kecuali" rows="4" style="width:100%;max-width:420px">'+esc((d.kecuali||[]).join('\n'))+'</textarea>'
    + '<div style="margin-top:12px"><button class="btn btn-primary" onclick="haSimpan()">Simpan</button></div>';
  host.innerHTML = h;
}
function haSimpan(){
  var persen={}, salah='';
  document.querySelectorAll('#haBody .ha-persen').forEach(function(i){
    var v=Number(String(i.value).replace(',','.'));
    if(!isFinite(v)||v<0||v>100){ salah=i.dataset.dana; return; }
    persen[i.dataset.dana]=v;
  });
  if(salah){ toast('Persentase '+salah+' harus antara 0 dan 100',true); return; }
  var kec=String(el('ha_kecuali').value||'').split(/\n+/).map(function(x){return x.trim();}).filter(function(x){return x;});
  gas('apiSaveHakAmil')(TOKEN,{persen:persen,kecuali:kec}).then(function(){ toast('Pengaturan hak amil tersimpan'); viewHakAmil(); }).catch(handleErr);
}

/* ============ MENU SALDO KLL & ULL ============
   Alur uang tiap kantor layanan: setoran - hak amil = saldo KLL;
   saldo KLL - uang muka (+ yang dikembalikan) = sisa yang masih di daerah;
   uang muka - LPJ - dikembalikan = yang belum di-LPJ-kan (ada di KLL). */
var KLL_TGL = '';
var KLL_BULAN = '';          /* YYYY-MM untuk saringan per bulan; kosong = kumulatif s/d KLL_TGL */
var KLL_CARI = '';
var KLL_BUKA = '';            /* nama kantor yang rinciannya sedang dibuka */
var KLL_DATA = null;

function namaBulan(ym){
  var p = String(ym || '').split('-');
  return p.length === 2 ? (BULAN[Number(p[1])] || p[1]) + ' ' + p[0] : String(ym || '');
}

function _opsiBulanKll(){
  var thn = Number((KLL_TGL || today()).slice(0,4)) || new Date().getFullYear();
  var h = '<option value=""'+(KLL_BULAN===''?' selected':'')+'>Kumulatif s/d Tanggal</option>';
  for (var y = thn; y >= thn - 1; y--) {
    for (var m = 12; m >= 1; m--) {
      var ym = y + '-' + ('0' + m).slice(-2);
      if (ym > today().slice(0,7)) continue;
      h += '<option value="'+ym+'"'+(KLL_BULAN===ym?' selected':'')+'>'+BULAN[m]+' '+y+'</option>';
    }
  }
  return h;
}

function viewKll(fokus){
  if(!KLL_TGL) KLL_TGL = today();
  if(fokus) KLL_BUKA = fokus;
  var c = el('content');
  c.innerHTML = '<div class="page-head saldo-head"><div><h1>Saldo KLL &amp; ULL</h1><div class="desc">Setoran, hak amil, uang muka (UMP), dan kekurangan yang belum LPJ tiap kantor layanan</div></div>'
    + '<div class="saldo-head-alat" style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">'
    + '<div class="field" style="margin:0;min-width:170px"><label>Periode Bulanan</label><select id="kllBulan" onchange="KLL_BULAN=this.value;viewKll();">'+_opsiBulanKll()+'</select></div>'
    + (KLL_BULAN ? '' : '<div class="field" style="margin:0;min-width:145px"><label>Posisi per tanggal</label><input type="date" id="kllTgl" value="'+esc(KLL_TGL)+'" max="'+today()+'" onchange="KLL_TGL=this.value;viewKll();"></div>')
    + '<button class="btn btn-primary btn-sm" style="height:36px" onclick="cetakSaldoKll()">'+SVG_ICONS.cetak+' Ekspor PDF Saldo</button>'
    + (canDo('settings','edit') ? '<button class="btn btn-ghost btn-sm" style="height:36px" onclick="go(\'settings\');setTimeout(function(){setTab(\'hakamil\');},300);">Atur hak amil</button>' : '')
    + '</div></div><div id="kllBody"><div class="muted" style="padding:20px 0">Memuat...</div></div>';
  gas('apiSaldoLayanan')(TOKEN, KLL_TGL, KLL_BULAN).then(function(d){ KLL_DATA = d; renderKll(); }).catch(handleErr);
}

/* Saringan daftar kantor. Dipisah dari pencarian teks supaya keduanya bisa
   dipakai bersamaan: mis. ketik "sewon" sambil menyaring "belum LPJ". */
var KLL_TIPE = 'semua';      /* semua | KLL | ULL */
var KLL_STATUS = 'semua';    /* semua | bersaldo | belumlpj | nol */
var KLL_URUT = 'sisa';       /* sisa | setoran | belumlpj | nama */

function kllCari(v){ KLL_CARI = v; renderKll(true); }
function kllSaring(jenis, nilai){
  if(jenis === 'tipe') KLL_TIPE = nilai;
  else if(jenis === 'status') KLL_STATUS = nilai;
  else if(jenis === 'urut') KLL_URUT = nilai;
  renderKll(true);
}
function kllReset(){ KLL_CARI=''; KLL_TIPE='semua'; KLL_STATUS='semua'; KLL_URUT='sisa'; renderKll(); }

function _kllSaring(semua){
  var q = _norm2(KLL_CARI);
  var out = semua.filter(function(x){
    if(q && _norm2(x.layanan).indexOf(q) < 0) return false;
    if(KLL_TIPE !== 'semua' && x.tipe !== KLL_TIPE) return false;
    if(KLL_STATUS === 'bersaldo' && !(x.sisaSaldo > 0)) return false;
    if(KLL_STATUS === 'belumlpj' && !(x.belumLPJ > 0)) return false;
    if(KLL_STATUS === 'nol' && (x.sisaSaldo !== 0 || x.belumLPJ !== 0)) return false;
    return true;
  });
  var urut = {
    sisa:     function(a,b){ return b.sisaSaldo - a.sisaSaldo; },
    setoran:  function(a,b){ return b.himpun - a.himpun; },
    belumlpj: function(a,b){ return b.belumLPJ - a.belumLPJ; },
    nama:     function(a,b){ return _norm2(a.layanan) < _norm2(b.layanan) ? -1 : 1; }
  };
  return out.slice().sort(urut[KLL_URUT] || urut.sisa);
}

function _kllPil(jenis, nilai, label, aktif){
  return '<button type="button" class="kll-pil'+(aktif?' on':'')+'" onclick="kllSaring(\''+jenis+'\',\''+nilai+'\')">'+label+'</button>';
}

function renderKll(hanyaTabel){
  var d = KLL_DATA; if(!d) return;
  var semua = (d.daftar || []).filter(function(x){ return x.tipe !== 'Daerah'; });
  var baris = _kllSaring(semua);

  var h = '';
  if(!hanyaTabel){
    var pj = Object.keys(d.persen || {}).map(function(k){ return esc(k)+' '+(d.persen[k])+'%'; }).join(' · ');
    /* KPI memakai totalKll — hanya kantor layanan, tidak dicampur angka daerah,
       supaya judul kartunya benar-benar sesuai isinya. */
    var tk = d.totalKll || d.total;
    h += '<div class="kpis-v2 saldo-kpi" style="margin-bottom:14px">'
      + _kartuKll('Setoran KLL & ULL','#3b82f6',SVG_ICONS.arrowDown, tk.himpun)
      + _kartuKll('Hak amil','#8b5cf6',SVG_ICONS.arrowUp, tk.hakAmil)
      + _kartuKll('Sisa saldo','var(--green)',SVG_ICONS.wallet, tk.sisaSaldo, 'kll-kpi-sisa')
      + _kartuKll('Belum LPJ','var(--red)',SVG_ICONS.arrowUp, tk.belumLPJ, tk.belumLPJ > 0 ? 'kll-kpi-lpj' : '')
      + '</div>';

    /* Angka daerah adalah izin tersendiri; kalau tidak berizin, tidak dikirim
       server sama sekali sehingga bagian ini memang tidak ada. */
    h += '<div id="kllDaerah"></div>';

    /* Pemilik minta tanpa kalimat penjelasan panjang (1 Oktober 2026).
       Persen hak amil tetap bisa dilihat dengan menunjuk judul kartu. */
    var labelPeriode = d.bulan ? ('Bulan ' + namaBulan(d.bulan)) : ('per ' + fdate(d.tanggal));
    h += '<div class="card sk-card"><div class="pub-card-t" style="margin-bottom:12px" title="Hak amil: '+esc(pj||'belum diatur')+'"><span class="dot" style="background:#3b82f6"></span>'
      + (d.dibatasi ? 'Kantor: '+esc(d.dibatasi) : 'Kantor layanan')
      + ' <span class="ket">'+d.jumlahLayanan+' kantor &middot; '+esc(labelPeriode)+'</span></div>'
      + '<div class="kll-alat">'
      + '  <div class="kll-cari"><input id="kllCari" placeholder="Cari nama KLL / ULL..." value="'+esc(KLL_CARI)+'" oninput="kllCari(this.value)"></div>'
      + '  <div class="kll-saring">'
      + '    <span class="kll-saring-l">Jenis</span>'
      + _kllPil('tipe','semua','Semua', KLL_TIPE==='semua') + _kllPil('tipe','KLL','KLL', KLL_TIPE==='KLL') + _kllPil('tipe','ULL','ULL', KLL_TIPE==='ULL')
      + '  </div>'
      + '  <div class="kll-saring">'
      + '    <span class="kll-saring-l">Keadaan</span>'
      + _kllPil('status','semua','Semua', KLL_STATUS==='semua')
      + _kllPil('status','bersaldo','Masih ada saldo', KLL_STATUS==='bersaldo')
      + _kllPil('status','belumlpj','Belum LPJ', KLL_STATUS==='belumlpj')
      + _kllPil('status','nol','Sudah nol', KLL_STATUS==='nol')
      + '  </div>'
      + '  <div class="kll-saring">'
      + '    <label class="kll-saring-l" for="kllUrut">Urut</label>'
      + '    <select id="kllUrut" class="kll-urut" onchange="kllSaring(\'urut\',this.value)">'
      +        ['sisa|Sisa saldo terbesar','setoran|Setoran terbesar','belumlpj|Belum LPJ terbesar','nama|Nama A–Z']
             .map(function(o){ var v=o.split('|'); return '<option value="'+v[0]+'"'+(KLL_URUT===v[0]?' selected':'')+'>'+v[1]+'</option>'; }).join('')
      + '    </select>'
      + '  </div>'
      + '</div>'
      + '<div id="kllTabel"></div></div>';
    el('kllBody').innerHTML = h;
  }
  /* Bagian daerah digambar terpisah supaya bisa ikut terbuka/tertutup tanpa
     menggambar ulang seluruh halaman — sebelumnya mengklik kartunya tidak
     memunculkan apa-apa karena hanya tabel kantor yang digambar ulang. */
  if(el('kllDaerah')){
    el('kllDaerah').innerHTML = _kartuDaerah(d);
    if(DAERAH_BUKA) daerahMuat();
  }
  el('kllTabel').innerHTML = _tabelKll(baris, semua.length);
  if(KLL_BUKA) kllMuatRinci(KLL_BUKA);
}

/* ============ PENGHIMPUNAN DAERAH ============
   "Daerah" = seluruh dana yang di dalamnya tidak ada KLL maupun ULL. Berbeda
   dengan kantor layanan, daerah menyalurkan langsung tanpa uang muka — jadi
   alur "uang muka → LPJ" tidak berlaku di sini dan dulu justru menampilkan
   "belum LPJ" minus yang membingungkan. Yang ditampilkan sekarang: berapa
   terhimpun, berapa hak amilnya, dan dana siap salurnya dipecah per pilar. */
var DAERAH_BUKA = false;
var DAERAH_BULAN = '';
var DAERAH_PILAR = '';
var DAERAH_CARI = '';
var DAERAH_DATA = null;
var DAERAH_RINCI = false;
var _daerahTimer = null;

function _kartuDaerah(d){
  if(!(d && d.bolehDaerah && d.daerah)) return '';
  var dd = d.daerah;
  return '<div class="card sk-card kll-daerah'+(DAERAH_BUKA?' buka':'')+'">'
    + '<div class="cad-baris saldo-grup-h" onclick="daerahBuka()">'
      + '<div class="cad-baris-n"><b>Penghimpunan Daerah</b> <span class="badge">khusus</span>'
        + '<div class="muted" style="font-size:11px">setor '+rp(dd.himpun)+' &middot; amil '+rp(dd.hakAmil)+'</div></div>'
      + '<div class="saldo-nilai"><div style="text-align:right"><div class="saldo-angka">'+_rpW(dd.saldoKLL)+'</div>'
        + '<div class="muted" style="font-size:10.5px">siap salur</div></div>'
        + '<span class="pub-lay-c"'+(DAERAH_BUKA?' style="transform:rotate(180deg)"':'')+'>&#9660;</span></div>'
    + '</div>'
    + (DAERAH_BUKA ? '<div id="daerahIsi" class="daerah-isi"><div class="muted" style="font-size:12.5px;padding:12px">Memuat rincian...</div></div>' : '')
    + '</div>';
}

function daerahBuka(){
  DAERAH_BUKA = !DAERAH_BUKA;
  if(el('kllDaerah')) el('kllDaerah').innerHTML = _kartuDaerah(KLL_DATA);
  if(DAERAH_BUKA) daerahMuat();
}
function daerahSaring(jenis, nilai){
  if(jenis === 'bulan') DAERAH_BULAN = nilai;
  else if(jenis === 'pilar') DAERAH_PILAR = (DAERAH_PILAR === nilai ? '' : nilai);
  daerahMuat();
}
function daerahReset(){ DAERAH_BULAN=''; DAERAH_PILAR=''; DAERAH_CARI=''; daerahMuat(); }
function daerahRinci(){ DAERAH_RINCI = !DAERAH_RINCI; daerahGambar(); if(DAERAH_RINCI){ var c=el('daerahCari'); if(c) c.focus(); } }
/* Pencarian dijalankan di server: baris rincian yang dikirim dibatasi, jadi
   mencari di sisi peramban saja akan melewatkan baris yang tidak terkirim. */
function daerahCari(v){
  DAERAH_CARI = v;
  clearTimeout(_daerahTimer);
  _daerahTimer = setTimeout(function(){ daerahMuat(true); }, 350);
}

function daerahMuat(jagaFokus){
  var host = el('daerahIsi'); if(!host) return;
  if(!DAERAH_DATA) host.innerHTML = '<div class="muted" style="font-size:12.5px;padding:12px">Memuat rincian...</div>';
  gas('apiRincianDaerah')(TOKEN, KLL_TGL, DAERAH_BULAN, DAERAH_PILAR, DAERAH_CARI, 200).then(function(r){
    DAERAH_DATA = r;
    daerahGambar(jagaFokus);
  }).catch(function(e){
    var h = el('daerahIsi'); if(h) h.innerHTML = '<div class="imp-note imp-warn" style="margin:10px">'+esc(e.message||e)+'</div>';
  });
}

function daerahGambar(jagaFokus){
  var host = el('daerahIsi'), r = DAERAH_DATA; if(!host || !r) return;
  var namaBulan = function(b){ var x=b.split('-'); return BULAN[Number(x[1])]+' '+x[0]; };
  var adaSaring = DAERAH_BULAN || DAERAH_PILAR || DAERAH_CARI;

  var h = '<div class="daerah-alat">'
    + '<div class="kll-saring"><label class="kll-saring-l" for="daerahBulan">Bulan</label>'
    + '<select id="daerahBulan" class="kll-urut" onchange="daerahSaring(\'bulan\',this.value)">'
    + '<option value=""'+(DAERAH_BULAN?'':' selected')+'>Semua bulan '+r.tahun+'</option>'
    + (r.perBulan||[]).map(function(b){
        return '<option value="'+esc(b.bulan)+'"'+(DAERAH_BULAN===b.bulan?' selected':'')+'>'+esc(namaBulan(b.bulan))+' — '+rp(b.saldo)+'</option>';
      }).join('')
    + '</select></div>'
    + (adaSaring ? '<button class="kll-hapus" onclick="daerahReset()">hapus saringan</button>' : '')
    + '</div>';

  /* Tiga angka pokok. Saat satu bulan dipilih, angka bulan itu yang jadi
     pokok dan posisi kumulatifnya tetap disebut di bawahnya — dua pertanyaan
     yang berbeda ("bulan itu dapat berapa" dan "waktu itu ada berapa") sering
     tertukar kalau hanya satu yang ditampilkan. */
  var rk = r.ringkas;
  h += '<div class="daerah-kpi">'
    + _kotakDaerah('Setoran', rk.setoran, (DAERAH_BULAN?namaBulan(DAERAH_BULAN):'sejak awal '+r.tahun)+' · '+rk.n+' transaksi')
    + _kotakDaerah('Hak amil', rk.hakAmil, 'dipotong dari setoran', 'amil')
    + _kotakDaerah('Dana siap salur', rk.saldo, 'setelah hak amil', 'kuat')
    + '</div>';
  if(DAERAH_BULAN){
    h += '<div class="daerah-kum">Posisi s/d akhir '+esc(namaBulan(DAERAH_BULAN))+': setoran <b>'+rp(r.kumulatif.setoran)
      + '</b> &middot; hak amil <b>'+rp(r.kumulatif.hakAmil)+'</b> &middot; dana siap salur <b>'+rp(r.kumulatif.saldo)+'</b></div>';
  }

  /* Porsi tiap pilar. Diklik = ikut menyaring, jadi tabel dan angka pokok di
     atas langsung mengikuti pilar yang dipilih. */
  var pp = r.perPilar || [];
  if(pp.length){
    var maks = Math.max.apply(null, pp.map(function(x){ return Math.abs(x.saldo)||0; })) || 1;
    h += '<div class="daerah-j">Porsi dana siap salur per pilar'+(DAERAH_BULAN?' — '+esc(namaBulan(DAERAH_BULAN)):'')+'</div>'
      + '<div class="daerah-pilar">';
    pp.forEach(function(x){
      var on = _norm2(DAERAH_PILAR) === _norm2(x.pilar);
      h += '<button type="button" class="daerah-p'+(on?' on':'')+'" onclick="daerahSaring(\'pilar\','+JSON.stringify(x.pilar).replace(/"/g,'&quot;')+')">'
        + '<span class="daerah-p-n">'+esc(x.pilar)+(x.tipe==='jenis'?' <i>jenis</i>':'')+'</span>'
        + '<span class="daerah-p-v">'+rp(x.saldo)+'</span>'
        + '<span class="daerah-p-b"><i style="width:'+Math.max(3,Math.round(Math.abs(x.saldo)/maks*100))+'%"></i></span>'
        + '<span class="daerah-p-k">'+x.n+' trx &middot; amil '+rp(x.hakAmil)+'</span>'
        + '</button>';
    });
    h += '</div>';
  }

  /* Rincian baris disembunyikan sampai diminta — 2.800 baris tidak perlu
     tergambar hanya untuk melihat ringkasannya. */
  h += '<div class="daerah-rinci-h">'
    + '<button type="button" class="btn btn-sm btn-ghost" onclick="daerahRinci()">'+(DAERAH_RINCI?'Sembunyikan rincian':'Tampilkan rincian')+'</button>'
    + '<span class="muted" style="font-size:11.5px">'+r.totalBaris+' transaksi'+(DAERAH_PILAR?' pada '+esc(DAERAH_PILAR):'')+'</span>'
    + (DAERAH_RINCI ? '<input id="daerahCari" class="daerah-cari" placeholder="Cari donatur / keterangan..." value="'+esc(DAERAH_CARI)+'" oninput="daerahCari(this.value)">' : '')
    + '</div>';

  if(DAERAH_RINCI){
    if(!r.baris.length){
      h += '<div class="muted" style="padding:12px;font-size:12.5px">'+(DAERAH_CARI?'Tidak ada transaksi yang cocok dengan "'+esc(DAERAH_CARI)+'".':'Belum ada transaksi.')+'</div>';
    } else {
      if(DAERAH_CARI && r.totalCari) h += '<div class="daerah-kum">Hasil pencarian: <b>'+r.totalCari.n+'</b> transaksi &middot; setoran <b>'+rp(r.totalCari.setoran)+'</b> &middot; dana siap salur <b>'+rp(r.totalCari.saldo)+'</b></div>';
      h += _tab(['Tanggal','Jenis','Donatur','Jumlah','Hak amil','Bersih'],
        r.baris.map(function(x){ return ['<span style="white-space:nowrap">'+esc(fdate(x.tanggal))+'</span>',
          esc(x.jenis)+(x.pilar?' <span class="muted">'+esc(x.pilar)+'</span>':''),
          '<span class="saldo-ket">'+esc(x.donatur)+'</span>', rp(x.jumlah), rp(x.hakAmil), rp(x.bersih)]; }));
      if(r.dipotong) h += '<div class="muted" style="font-size:11.5px;padding:0 12px 10px">Menampilkan '+r.baris.length+' dari '+r.totalBaris+' transaksi. Persempit dengan saringan bulan/pilar atau ketik di kotak pencarian — pencarian menyisir seluruh transaksi, bukan hanya yang tampil.</div>';
    }
  }

  host.innerHTML = h;
  if(jagaFokus && DAERAH_RINCI){
    var c = el('daerahCari');
    if(c){ c.focus(); c.setSelectionRange(c.value.length, c.value.length); }
  }
}
function _kotakDaerah(label, nilai, ket, gaya){
  return '<div class="daerah-k'+(gaya?' '+gaya:'')+'"><div class="daerah-k-l">'+label+'</div>'
    + '<div class="daerah-k-v">'+_rpW(nilai)+'</div><div class="daerah-k-k">'+ket+'</div></div>';
}

function _kartuKll(label, warna, ikon, nilai, kelas){
  return '<div class="kpi-v2'+(kelas?' '+kelas:'')+'" style="--kpi-accent:'+warna+'"><div class="kpi-v2-top"><div class="kpi-v2-label">'+label+'</div>'
    + '<div class="kpi-v2-icon" style="background:'+warna+'">'+ikon+'</div></div>'
    + '<div class="kpi-v2-value">'+_rpW(nilai)+'</div><div class="kpi-v2-bottom"></div></div>';
}
function _norm2(x){ return String(x==null?'':x).toLowerCase().replace(/\s+/g,' ').trim(); }
function _idKll(n){ return 'kll_'+String(n).replace(/[^A-Za-z0-9]/g,'_'); }

function _tabelKll(baris, totalSemua){
  var adaSaring = KLL_CARI || KLL_TIPE!=='semua' || KLL_STATUS!=='semua';
  if(!baris.length){
    return '<div class="empty" style="padding:24px"><div class="big">'+SVG_ICONS.bsrCari+'</div>'
      + (adaSaring ? 'Tidak ada kantor yang cocok dengan saringan ini.<div style="margin-top:10px"><button class="btn btn-sm btn-ghost" onclick="kllReset()">Hapus saringan</button></div>'
                   : 'Belum ada data kantor layanan.') + '</div>';
  }
  var h = '<div class="kll-jml">Menampilkan <b>'+baris.length+'</b> dari '+totalSemua+' kantor'
    + (adaSaring ? ' <button class="kll-hapus" onclick="kllReset()">hapus saringan</button>' : '') + '</div>';
  /* Kepala kolom supaya angkanya sejajar dan mudah dibandingkan antar kantor —
     sebelumnya semua angka berdesakan dalam satu baris keterangan kecil. */
  h += '<div class="kll-kepala"><span>Kantor</span><span>Setoran</span><span>Hak amil</span>'
    + '<span>Uang muka</span><span>Belum LPJ</span><span>Sisa saldo</span><span></span></div>';
  baris.forEach(function(x){
    var buka = _norm2(KLL_BUKA) === _norm2(x.layanan);
    /* Belum LPJ diberi tanda merah HANYA kalau memang ada tunggakan, supaya
       merahnya tetap berarti. Sisa saldo hijau dan sedikit lebih besar:
       itu angka yang paling sering dicari. */
    var adaLpj = x.belumLPJ > 0;
    h += '<div class="saldo-grup'+(buka?' buka':'')+'">'
      + '<div class="kll-baris'+(buka?' buka':'')+(adaLpj?' ada-lpj':'')+'" onclick="kllBuka(\''+esc(x.layanan).replace(/'/g,"\\'")+'\')">'
        + '<div class="kll-nama"><b>'+esc(x.layanan)+'</b>'
          + '<span class="kll-tipe">'+esc(x.tipe)+'</span></div>'
        + '<div class="kll-n" data-l="Setoran">'+rp(x.himpun)+'</div>'
        + '<div class="kll-n" data-l="Hak amil">'+rp(x.hakAmil)+'</div>'
        + '<div class="kll-n" data-l="Uang muka">'+rp(x.umpKeluar)+'</div>'
        + '<div class="kll-n" data-l="Belum LPJ">'+(adaLpj ? '<span class="kll-lpj">'+rp(x.belumLPJ)+'</span>' : '<span class="muted">'+_rpW(x.belumLPJ)+'</span>')+'</div>'
        + '<div class="kll-n kuat sisa" data-l="Sisa saldo">'+_rpW(x.sisaSaldo)+'</div>'
        + '<span class="pub-lay-c"'+(buka?' style="transform:rotate(180deg)"':'')+'>&#9660;</span>'
      + '</div>';
    if(buka) h += '<div id="'+_idKll(x.layanan)+'" class="saldo-buku"><div class="muted" style="font-size:12.5px;padding:10px">Memuat rincian...</div></div>';
    h += '</div>';
  });
  return h;
}

function kllBuka(nama){
  KLL_BUKA = (_norm2(KLL_BUKA) === _norm2(nama)) ? '' : nama;
  renderKll(true);
}

function kllMuatRinci(nama){
  var host = el(_idKll(nama)); if(!host) return;
  gas('apiDetailSaldoLayanan')(TOKEN, nama, KLL_TGL, KLL_BULAN).then(function(d){
    var host2 = el(_idKll(nama)); if(!host2) return;
    var r = d.ringkas;
    var h = '<div class="kll-alur">'
      + _alur('Setoran', r.himpun)
      + _alurOp('&minus;') + _alur('Hak amil', r.hakAmil)
      + _alurOp('=') + _alur('Saldo KLL', r.saldoKLL, true)
      + _alurOp('&minus;') + _alur('Uang muka', r.umpKeluar - r.umpKembali)
      + _alurOp('=') + _alur('Sisa saldo', r.sisaSaldo, 'sisa')
      + '</div>'
      + '<div class="kll-lpj-baris">LPJ '+rp(r.lpj)+(r.umpKembali?' &middot; kembali '+rp(r.umpKembali):'')+(r.bebasAmil?' &middot; bebas amil '+rp(r.bebasAmil):'')
      + (r.belumLPJ > 0 ? ' <span class="kll-lpj">Belum LPJ '+rp(r.belumLPJ)+'</span>' : ' <span class="badge green">LPJ lunas</span>')+'</div>';

    h += _tabRinci('Setoran ('+d.setoran.length+')', d.setoran.length ?
      _tab(['Tanggal','Jenis','Donatur','Jumlah','Hak amil','Bersih'],
        d.setoran.map(function(x){ return ['<span style="white-space:nowrap">'+esc(fdate(x.tanggal))+'</span>',
          esc(x.jenis)+(x.pilar?' <span class="muted">'+esc(x.pilar)+'</span>':'')+(x.bebasAmil?' <span class="badge green">bebas amil</span>':''),
          '<span class="saldo-ket">'+esc(x.donatur)+'</span>', rp(x.jumlah), rp(x.hakAmil), rp(x.bersih)]; }),
        ['','','', rp(d.setoran.reduce(function(a,x){return a+x.jumlah;},0)), rp(d.setoran.reduce(function(a,x){return a+x.hakAmil;},0)), rp(d.setoran.reduce(function(a,x){return a+x.bersih;},0))]) : '');
    h += _tabRinci('Uang muka ('+d.uangMuka.length+')', d.uangMuka.length ?
      _tab(['Tanggal','Jenis','Dana','Keterangan','Jumlah'],
        d.uangMuka.map(function(x){ return ['<span style="white-space:nowrap">'+esc(fdate(x.tanggal))+'</span>',
          '<span class="badge '+(x.jenis==='Dikembalikan'?'green':'purple')+'">'+esc(x.jenis)+'</span>', esc(x.dana),
          '<span class="saldo-ket">'+esc(x.keterangan)+'</span>', rp(x.jumlah)]; })) : '');
    h += _tabRinci('LPJ / penyaluran ('+d.lpj.length+')', d.lpj.length ?
      _tab(['Tanggal','Program','Dana','Keterangan','Jumlah'],
        d.lpj.map(function(x){ return ['<span style="white-space:nowrap">'+esc(fdate(x.tanggal))+'</span>', esc(x.program), esc(x.dana),
          '<span class="saldo-ket">'+esc(x.keterangan)+'</span>', rp(x.jumlah)]; }),
        ['','','','', rp(d.lpj.reduce(function(a,x){return a+x.jumlah;},0))]) : '');
    host2.innerHTML = h;
  }).catch(function(e){ var h2 = el(_idKll(nama)); if(h2) h2.innerHTML = '<div class="imp-note imp-warn" style="margin:8px">'+esc(e.message)+'</div>'; });
}
function _alur(judul, nilai, gaya){
  return '<div class="kll-alur-k'+(gaya?' kuat':'')+(gaya==='sisa'?' sisa':'')+'"><div class="kll-alur-l">'+judul+'</div><div class="kll-alur-v">'+_rpW(nilai)+'</div></div>';
}
function _alurOp(op){ return '<div class="kll-alur-op">'+op+'</div>'; }
function _tabRinci(judul, isi){
  if(!isi) return '<div class="kll-rinci-j">'+judul+' <span class="muted">— belum ada</span></div>';
  return '<div class="kll-rinci-j">'+judul+'</div>'+isi;
}
function _tab(kol, baris, kaki){
  var num = function(i){ return i >= kol.length - (kol[kol.length-1]==='Bersih'?3:1) ? ' class="num"' : ''; };
  var h = '<div class="tabel-geser" style="padding:0 6px 10px"><table class="lap-table saldo-tabel"><thead><tr>';
  kol.forEach(function(k,i){ h += '<th'+(/jumlah|amil|bersih/i.test(k)?' class="num"':'')+'>'+k+'</th>'; });
  h += '</tr></thead><tbody>';
  baris.forEach(function(r){ h += '<tr>'+r.map(function(c,i){ return '<td'+(/^Rp/.test(String(c))?' class="num"':'')+'>'+c+'</td>'; }).join('')+'</tr>'; });
  h += '</tbody>'+(kaki?'<tfoot><tr>'+kaki.map(function(c){ return '<td'+(/^Rp/.test(String(c))?' class="num strong"':'')+'>'+(c||'')+'</td>'; }).join('')+'</tr></tfoot>':'')+'</table></div>';
  return h;
}

function cetakSaldoKll(){
  var d = KLL_DATA;
  if(!d){ toast('Data saldo KLL belum termuat', true); return; }
  var semua = (d.daftar || []).filter(function(x){ return x.tipe !== 'Daerah'; });
  var baris = _kllSaring(semua);
  var nm = (SETTINGS.namaLembaga || 'LAZISMU DAERAH BANTUL').toUpperCase();
  var periodeTeks = d.bulan ? ('BULAN ' + namaBulan(d.bulan).toUpperCase()) : ('POSISI PER ' + fdate(d.tanggal).toUpperCase());

  var sumHimpun = 0, sumAmil = 0, sumSaldoKll = 0, sumUmp = 0, sumLpj = 0, sumBelumLpj = 0, sumSisa = 0;
  var rowsHtml = baris.map(function(x, idx){
    var umpBersih = (Number(x.umpKeluar)||0) - (Number(x.umpKembali)||0);
    sumHimpun += Number(x.himpun)||0;
    sumAmil += Number(x.hakAmil)||0;
    sumSaldoKll += Number(x.saldoKLL)||0;
    sumUmp += umpBersih;
    sumLpj += Number(x.lpj)||0;
    sumBelumLpj += Number(x.belumLPJ)||0;
    sumSisa += Number(x.sisaSaldo)||0;
    return '<tr>'
      + '<td style="text-align:center">' + (idx + 1) + '</td>'
      + '<td><b>' + esc(x.layanan) + '</b></td>'
      + '<td style="text-align:center">' + esc(x.tipe) + '</td>'
      + '<td class="n">' + rpCetak(x.himpun) + '</td>'
      + '<td class="n">' + rpCetak(x.hakAmil) + '</td>'
      + '<td class="n">' + rpCetak(x.saldoKLL) + '</td>'
      + '<td class="n">' + rpCetak(umpBersih) + '</td>'
      + '<td class="n">' + rpCetak(x.lpj) + '</td>'
      + '<td class="n" style="' + (x.belumLPJ > 0 ? 'color:#b91c1c;font-weight:bold' : '') + '">' + rpCetak(x.belumLPJ) + '</td>'
      + '<td class="n" style="font-weight:bold;color:#0d7a4f">' + rpCetak(x.sisaSaldo) + '</td>'
      + '</tr>';
  }).join('');

  var docHtml = '<!doctype html><html><head><meta charset="utf-8"><title>Rekap Saldo KLL &amp; ULL - ' + esc(periodeTeks) + '</title><style>'
    + '@page{size:A4 landscape;margin:12mm}'
    + '*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#111;font-size:11px;margin:0}'
    + 'h1{font-size:15px;text-align:center;margin:0 0 3px}.sub{text-align:center;font-size:11.5px;color:#444;margin-bottom:14px;font-weight:bold}'
    + 'table{width:100%;border-collapse:collapse}'
    + 'th,td{border:1px solid #888;padding:5px 7px}'
    + 'thead th{background:#f0f0f0;font-size:10.5px;text-align:center;font-weight:bold}'
    + 'td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}'
    + 'tfoot td{background:#f7f7f7;font-weight:bold;border-top:2px solid #444}'
    + '</style></head><body>'
    + '<h1>LAPORAN SALDO KANTOR LAYANAN (KLL &amp; ULL) — ' + esc(nm) + '</h1>'
    + '<div class="sub">' + esc(periodeTeks) + ' (Setoran, UMP, dan Kekurangan Belum LPJ)</div>'
    + '<table><thead><tr>'
    + '<th style="width:28px">No</th><th>Kantor Layanan</th><th style="width:45px">Tipe</th>'
    + '<th>Setoran</th><th>Hak Amil</th><th>Saldo KLL</th><th>UMP Keluar</th><th>Sudah LPJ</th><th>Kekurangan Belum LPJ</th><th>Sisa Saldo</th>'
    + '</tr></thead><tbody>'
    + (rowsHtml || '<tr><td colspan="10" style="text-align:center;padding:16px">Tidak ada data kantor layanan.</td></tr>')
    + '</tbody><tfoot><tr>'
    + '<td colspan="3">TOTAL (' + baris.length + ' Kantor)</td>'
    + '<td class="n">' + rpCetak(sumHimpun) + '</td>'
    + '<td class="n">' + rpCetak(sumAmil) + '</td>'
    + '<td class="n">' + rpCetak(sumSaldoKll) + '</td>'
    + '<td class="n">' + rpCetak(sumUmp) + '</td>'
    + '<td class="n">' + rpCetak(sumLpj) + '</td>'
    + '<td class="n" style="color:#b91c1c">' + rpCetak(sumBelumLpj) + '</td>'
    + '<td class="n" style="color:#0d7a4f">' + rpCetak(sumSisa) + '</td>'
    + '</tr></tfoot></table>'
    + '<script>window.onload=function(){window.print();}<\/script>'
    + '</body></html>';

  printDoc(docHtml);
}

/* ============ SALDO AWAL (Pengaturan) ============ */
var SA_TAHUN = String(new Date().getFullYear());
function saldoAwalHTML(){
  return '<div class="card set-panel"><h3>Saldo Awal Tahun</h3>'
    + _ket('Isi saldo akhir 31 Desember tahun sebelumnya, sekali per tahun.',
        'Sejak itu sistem menghitung saldo berjalan sendiri dari penghimpunan, penyaluran, uang muka, dan transfer yang tercatat. '
    + 'Kalau ada uang muka program yang saat itu belum dipertanggungjawabkan (LPJ), isi juga jumlahnya per dana supaya angka uang muka tidak minus.')
    + '<div id="saBody"><div class="muted" style="font-size:12.5px">Memuat...</div></div></div>';
}
function viewSaldoAwal(tahun){
  if(tahun) SA_TAHUN=String(tahun);
  var host=el('saBody'); if(!host) return;
  gas('apiListSaldoAwal')(TOKEN, SA_TAHUN).then(function(d){ host.innerHTML=saldoAwalRender(d); (d.akun||[]).concat(d.ump||[]).forEach(function(b){ bindMoney('sa_'+b.kode.replace(/[^A-Za-z0-9]/g,'_')); }); saHitung(); })
    .catch(function(e){ host.innerHTML='<div class="imp-note imp-warn">'+esc(e.message)+'</div>'; });
}
function _saId(kode){ return 'sa_'+kode.replace(/[^A-Za-z0-9]/g,'_'); }
function saldoAwalRender(d){
  var th=Number(d.tahun), opsi='';
  for(var y=th+1;y>=th-4;y--) opsi+='<option value="'+y+'"'+(String(y)===String(d.tahun)?' selected':'')+'>'+y+(d.tahunTersedia.indexOf(String(y))>=0?' ✓':'')+'</option>';
  var h='<div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin-bottom:12px">'
    + '<div class="field" style="margin:0;min-width:140px"><label>Tahun</label><select onchange="viewSaldoAwal(this.value)">'+opsi+'</select></div>'
    + '<div class="muted" style="font-size:12px;padding-bottom:9px">Saldo per <b>1 Januari '+esc(d.tahun)+'</b> (= akhir 31 Desember '+(th-1)+')</div></div>';
  function baris(b){ return '<tr><td><b>'+esc(b.label)+'</b><div class="muted" style="font-size:11px">'+esc(b.dana)+'</div></td>'
    + '<td class="num"><div class="money-box" style="max-width:220px;margin-left:auto"><span class="money-cur">Rp</span><input id="'+_saId(b.kode)+'" class="money-input" inputmode="numeric" autocomplete="off" value="'+(b.nominal?formatRibuan(b.nominal):'')+'" oninput="saHitung()" data-kode="'+esc(b.kode)+'" data-jenis="'+esc(b.jenis)+'" data-dana="'+esc(b.dana)+'"></div></td></tr>'; }
  h+='<table class="lap-table"><thead><tr><th>Rekening bank</th><th class="num">Saldo awal</th></tr></thead><tbody>';
  (d.akun||[]).filter(function(b){return b.jenis==='rekening';}).forEach(function(b){h+=baris(b);});
  h+='</tbody></table>';
  h+='<table class="lap-table" style="margin-top:10px"><thead><tr><th>Kas tunai</th><th class="num">Saldo awal</th></tr></thead><tbody>';
  (d.akun||[]).filter(function(b){return b.jenis==='kas';}).forEach(function(b){h+=baris(b);});
  h+='</tbody></table>';
  h+='<table class="lap-table" style="margin-top:10px"><thead><tr><th>Uang muka program yang belum di-LPJ per 1 Januari</th><th class="num">Jumlah</th></tr></thead><tbody>';
  (d.ump||[]).forEach(function(b){h+=baris(b);});
  h+='</tbody></table>';
  h+='<div id="saTotal" style="margin:12px 0;font-size:13px"></div>';
  h+='<div style="display:flex;gap:10px;flex-wrap:wrap">'+(canDo('settings','edit')?'<button class="btn btn-primary" onclick="saSimpan()">Simpan saldo awal '+esc(d.tahun)+'</button>':'')+'</div>';
  return h;
}
function saHitung(){
  var kas=0,ump=0,perDana={};
  document.querySelectorAll('#saBody input[data-kode]').forEach(function(i){var n=parseRupiah(i.value)||0; if(i.dataset.jenis==='ump') ump+=n; else { kas+=n; perDana[i.dataset.dana]=(perDana[i.dataset.dana]||0)+n; }});
  var t=el('saTotal'); if(!t) return;
  t.innerHTML='Total kas &amp; bank <b>'+rp(kas)+'</b>'+(Object.keys(perDana).length?' <span class="muted">('+Object.keys(perDana).map(function(k){return k+' '+rp(perDana[k]);}).join(' · ')+')</span>':'')+' &middot; uang muka belum LPJ <b>'+rp(ump)+'</b> &middot; saldo dana <b>'+rp(kas+ump)+'</b>';
}
function saSimpan(){
  var baris=[];
  document.querySelectorAll('#saBody input[data-kode]').forEach(function(i){ baris.push({kode:i.dataset.kode,jenis:i.dataset.jenis,dana:i.dataset.dana,nominal:parseRupiah(i.value)||0}); });
  gas('apiSaveSaldoAwal')(TOKEN, SA_TAHUN, baris).then(function(r){ toast('Saldo awal '+r.tahun+' tersimpan ('+r.jumlah+' akun)'); CACHE.dash=null; viewSaldoAwal(); }).catch(handleErr);
}

/* ===== SEBARAN DANA (gambar acuan pemilik, 9 Desember 2026) =====
   Tab Penerimaan memakai byJenis, tab Penyaluran memakai byAshnaf. Keduanya
   sudah ada di payload dasbor, jadi tidak ada permintaan tambahan. Baris
   dibatasi empat teratas; sisanya digabung menjadi "Lainnya" supaya nominal
   dan porsinya tetap utuh, bukan dipotong.
   45% di tengah donat adalah porsi irisan terbesar, bukan angka contoh. */
function _sebaranBaris(obj, warna){
  var kunci=Object.keys(obj||{}).filter(function(k){return (Number(obj[k])||0)>0;});
  kunci.sort(function(a,b){return (obj[b]||0)-(obj[a]||0);});
  var total=kunci.reduce(function(s,k){return s+(Number(obj[k])||0);},0)||1;
  var baris=kunci.slice(0,4).map(function(k,i){return {nama:k,nilai:Number(obj[k])||0,warna:warna[i%warna.length]};});
  if(kunci.length>4){
    var sisa=kunci.slice(4).reduce(function(s,k){return s+(Number(obj[k])||0);},0);
    baris.push({nama:'Lainnya',nilai:sisa,warna:'#94a3b8'});
  }
  return {baris:baris,total:total};
}
function sebaranDanaWidget(d){
  var mode=window.DASH_SEBARAN_MODE||'himpun';
  var obj=(mode==='himpun'?d.byJenis:d.byAshnaf)||{};
  var tab='<div class="sebaran-tabs" role="tablist" aria-label="Jenis sebaran">'
    +'<button type="button" role="tab" aria-selected="'+(mode==='himpun')+'" class="sebaran-tab'+(mode==='himpun'?' on':'')+'" onclick="setDashSebaranMode(\'himpun\')">Penerimaan</button>'
    +'<button type="button" role="tab" aria-selected="'+(mode==='salur')+'" class="sebaran-tab'+(mode==='salur'?' on':'')+'" onclick="setDashSebaranMode(\'salur\')">Penyaluran</button>'
    +'</div>';
  var s=_sebaranBaris(obj,['#ea6a1e','#3b82f6','#f59e0b','#10b981','#8b5cf6']);
  if(!s.baris.length)return tab+'<div class="muted" style="padding:22px 0;text-align:center;font-size:13px">Belum ada data pada periode ini.</div>';
  var teratas=s.baris[0], porsiTeratas=Math.round(teratas.nilai/s.total*100);
  var R=44,cx=52,cy=52,sw=13,circ=2*Math.PI*R,offset=0,paths='';
  s.baris.forEach(function(b){
    var panjang=b.nilai/s.total*circ, sisa=circ-panjang;
    paths+='<circle cx="'+cx+'" cy="'+cy+'" r="'+R+'" fill="none" stroke="'+b.warna+'" stroke-width="'+sw+'" '
      +'stroke-dasharray="'+panjang.toFixed(2)+' '+sisa.toFixed(2)+'" stroke-dashoffset="-'+offset.toFixed(2)+'" '
      +'style="transform:rotate(-90deg);transform-origin:center"/>';
    offset+=panjang;
  });
  var rows=s.baris.map(function(b){
    var pct=Math.round(b.nilai/s.total*100);
    return '<tr><td><span class="sebaran-titik" style="background:'+b.warna+'"></span>'+esc(b.nama)+'</td>'
      +'<td class="num" title="'+esc(rp(b.nilai))+'">'+rpRingkas(b.nilai)+'</td>'
      +'<td class="num sebaran-porsi">'+pct+'%</td></tr>';
  }).join('');
  var donat='<div class="sebaran-donut" aria-label="Porsi '+esc(teratas.nama)+' '+porsiTeratas+' persen">'
    +'<svg viewBox="0 0 104 104" role="img">'+paths+'</svg>'
    +'<div class="sebaran-donut-tengah"><b>'+porsiTeratas+'%</b><span>'+esc(teratas.nama)+'</span></div></div>';
  return tab
    +'<div class="sebaran-isi">'
    +'<table class="sebaran-tabel"><thead><tr><th>POR DANA</th><th class="num">NOMINAL</th><th class="num">PORSI</th></tr></thead><tbody>'+rows+'</tbody></table>'
    +donat+'</div>';
}
function setDashSebaranMode(mode){
  window.DASH_SEBARAN_MODE=mode;
  var host=document.querySelector('.wc[data-id="jenis"] .wc-b');
  if(host){host.innerHTML=sebaranDanaWidget(window.DASH||{});host.classList.remove('swap-in');void host.offsetWidth;host.classList.add('swap-in');}
  else renderDashboard(window.DASH);
}

/* ===== KANTOR LAYANAN =====
   Kalau akun berhak atas Saldo KLL & ULL, payload dasbor membawa
   d.saldoLayanan dan kartu ini menampilkan saldo berjalan per kantor.
   Kalau tidak, yang ditampilkan setoran periode ini (data yang sama dengan
   widget Monitoring lama) dan judul kolomnya berubah menjadi SETORAN —
   supaya angka setoran tidak terbaca sebagai saldo. */
function saldoKllWidget(d){
  var saldo=d.saldoLayanan;
  var baris=[], judul='SETORAN', total=0, ket='';
  if(saldo&&saldo.daftar&&saldo.daftar.length){
    judul='SALDO';
    baris=saldo.daftar.map(function(x){return {nama:x.nama,nilai:Number(x.saldo)||0};});
    baris.sort(function(a,b){return b.nilai-a.nilai;});
    total=Number(saldo.total)||baris.reduce(function(s,x){return s+(x.nilai>0?x.nilai:0);},0);
    ket=(saldo.jumlah||baris.length)+' kantor';
  } else {
    var det=d.detailLayanan||{};
    Object.keys(det).forEach(function(k){
      if(k===LAYANAN_DAERAH)return;
      var v=(det[k]&&det[k].himpun)||{};
      if((Number(v.total)||0)>0)baris.push({nama:k,nilai:Number(v.total)||0});
    });
    baris.sort(function(a,b){return b.nilai-a.nilai;});
    total=baris.reduce(function(s,x){return s+x.nilai;},0);
  }
  if(!baris.length)return '<div class="muted" style="padding:22px 0;text-align:center;font-size:13px">Belum ada saldo kantor yang bisa ditampilkan.</div>';
  var rows=baris.slice(0,6).map(function(x){
    var porsi=total?Math.round(Math.max(0,x.nilai)/total*100):0;
    return '<tr onclick="go(\'kll\')" title="Buka Saldo KLL &amp; ULL"><td><b>'+esc(x.nama)+'</b></td>'
      +'<td class="num" title="'+esc(rp(x.nilai))+'">'+rpRingkas(x.nilai)+'</td>'
      +'<td class="num"><span class="kantor-porsi"><span style="width:'+porsi+'%"></span></span>'+porsi+'%</td></tr>';
  }).join('');
  var sisa=baris.length-6;
  return '<table class="kantor-tabel"><thead><tr><th>KANTOR</th><th class="num">'+judul+'</th><th class="num">PORSI</th></tr></thead><tbody>'+rows+'</tbody></table>'
    +(sisa>0?'<div class="kantor-lain">+' + sisa + ' kantor lain</div>':'')
    +(ket?'<div class="kantor-kaki">'+esc(ket)+' &middot; total '+esc(rpRingkas(total))+'</div>':'');
}

function widgetBody(id,d){
  if(id==='rekening')return rekeningWidget(d.byRekening);
  if(id==='tren')return areaChart(d.series,false);
  if(id==='jenis')return sebaranDanaWidget(d);
  if(id==='pilar')return barsWidget(d.byPilar);
  if(id==='bank')return barsWidget(d.byBank);
  if(id==='ashnaf')return barsWidget(d.byAshnaf);
  if(id==='program')return layananWidget(d);
  if(id==='fundraising')return barsWidget(d.byFundraising);
  if(id==='activity')return activityFeedWidget(d);
  if(id==='rapb')return renderRAPBWidget(d.rapb);
  if(id==='kll')return saldoKllWidget(d);
  if(id==='rhimpun')return listWidget(d.recentHimpun,'himpun');
  if(id==='rtasyaruf')return listWidget(d.recentTasyaruf,'tasyaruf');
  return '';
}

function getCurrentMonthString(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2);}

window.DASH_DROPDOWN_STEP = 'month';
window.DASH_TEMP_MONTH = '';

function onDashFilterChange(month, pekan, hari) {
  window.DASH_SELECTED_MONTH = month;
  window.DASH_SELECTED_PEKAN = pekan;
  window.DASH_SELECTED_HARI = hari;
  /* Memilih bulan / pekan mengesampingkan rentang tanggal, dan sebaliknya. */
  window.DASH_RENTANG = null;

  document.querySelectorAll('.dropdown-popover').forEach(function(p) {
    p.classList.add('hidden');
  });

  gas('apiDashboard')(TOKEN, month, pekan, hari).then(function(d){
    CACHE.dash=d;
    renderDashboard(d);
  }).catch(handleErr);
}

function handleMonthClick(mVal) {
  event.stopPropagation();
  onDashFilterChange(mVal, 'Semua', 'Semua');
}

function handlePekanClick(pVal) {
  event.stopPropagation();
  var mVal = (window.DASH && window.DASH.selectedMonth) || 'Semua';
  onDashFilterChange(mVal, pVal, 'Semua');
}

function handleDropdownBack() {
  event.stopPropagation();
}

function toggleCustomDropdown(popId) {
  event.stopPropagation();
  var pop = el(popId);
  if (pop) {
    var wasHidden = pop.classList.contains('hidden');
    document.querySelectorAll('.dropdown-popover').forEach(function(p) {
      p.classList.add('hidden');
    });
    if (wasHidden) pop.classList.remove('hidden');
  }
}

// Click outside to close custom dropdowns
document.addEventListener('click', function(e) {
  var openPopovers = document.querySelectorAll('.dropdown-popover:not(.hidden)');
  openPopovers.forEach(function(pop) {
    var dropdown = pop.closest('.custom-dropdown');
    if (!dropdown || !dropdown.contains(e.target)) {
      pop.classList.add('hidden');
    }
  });
});

function renderRAPBWidget(rapb) {
  if (!rapb || !rapb.targetHimpun) return '';
  var totalTarget=0,totalReal=0;
  var rows='';
  Object.keys(rapb.targetHimpun).forEach(function(k) {
    var tgt = rapb.targetHimpun[k] || 1;
    var rea = rapb.realisasiHimpun[k] || 0;
    totalTarget+=tgt;totalReal+=rea;
    var pct = Math.min(Math.round((rea / tgt) * 100), 100);
    var cls = pct>=80?'high':pct>=50?'mid':'low';
    rows += '<div class="rapb-bar-item">'+
      '<div class="rapb-bar-top"><span class="rapb-bar-label">' + esc(k) + '</span>'+
      '<span class="rapb-bar-pct '+cls+'">' + pct + '%</span></div>'+
      '<div class="rapb-bar-track"><div class="rapb-bar-fill '+cls+'" style="--target-width:'+pct+'%;width:'+pct+'%"></div></div>'+
      '<div class="rapb-bar-amounts"><span>'+rp(rea)+'</span><span>'+rp(tgt)+'</span></div></div>';
  });
  var overallPct=totalTarget?Math.round(totalReal/totalTarget*100):0;
  var gaugeCol=overallPct>=80?'#10b981':overallPct>=50?'#f59e0b':'#ef4444';
  var R2=40,circ2=2*Math.PI*R2,dash2=(overallPct/100)*circ2;
  var gaugeSvg='<svg class="rapb-gauge-svg" viewBox="0 0 100 100">'+
    '<circle cx="50" cy="50" r="'+R2+'" fill="none" stroke="rgba(100,116,139,.1)" stroke-width="8"/>'+
    '<circle cx="50" cy="50" r="'+R2+'" fill="none" stroke="'+gaugeCol+'" stroke-width="8" '+
    'stroke-dasharray="'+dash2.toFixed(2)+' '+(circ2-dash2).toFixed(2)+'" stroke-linecap="round" '+
    'style="transform:rotate(-90deg);transform-origin:center;transition:stroke-dasharray 1.5s ease"/>'+
    '<text x="50" y="47" text-anchor="middle" class="rapb-gauge-center">'+overallPct+'%</text>'+
    '<text x="50" y="62" text-anchor="middle" font-size="9" fill="'+gaugeCol+'" font-weight="600">Tercapai</text></svg>';
  /* Judul kartu dan lencana "Tahun ..." dihilangkan: widget ini kini selalu
     berada di dalam kartu dasbor ber-judul (.wc-h) atau modal ber-judul, dan
     dulu judulnya muncul DOA KALI bertumpuk. Yang tersisa gauge dan barisnya. */
  return '<div class="rapb-widget">'+
    '<div class="rapb-gauge-area">'+gaugeSvg+'<div class="rapb-bars">'+rows+'</div></div></div>';
}

function renderDashboard(d){
  window.DASH=d;
  var lay=getDashLayout();
  var canView=(typeof canDo!=='function')||canDo('dashboard','view');
  /* SATU DOCK, SATU CHIP, DUA IKON, SATU SAKELAR.
     Sebelumnya tujuh kendali dalam dua baris. Di layar HP keduanya memakan
     hampir sepertiga layar sebelum satu angka pun terlihat, padahal yang
     dicari orang saat membuka dasbor adalah angkanya, bukan tombolnya.

     Button Dock (uiverse.io/mithun2003/friendly-mayfly-77, pilihan pemilik
     9 Desember 2026): empat tombol kotak berwarna untuk empat pekerjaan yang
     paling sering dibuka, menggantikan dua tombol panah yang dulu berdiri
     sendiri. Isinya menu nyata, dan yang tidak berizin tidak digambar. */
  /* Link Publik, Link Harian, dan Atur Layout: dulu dilipat ke menu titik tiga, dan ikon di dalam menu itu menempel
     ke tulisannya. Pemilik (5 Oktober 2026): keluarkan, sisakan ikonnya saja. Sekarang tiga ikon sejajar dengan
     tombol catat dan tombol tema; namanya tetap ada di title dan aria-label. Link Harian (donatur dan KLL/ULL) ikut
     dikeluarkan: di dasbor ini ia sebelumnya tidak punya pintu sama sekali, hanya ada di renderDashboard lama.
     Ukuran ikon disamakan 18 px dengan ikon tombol di sebelahnya (SVG_ICONS memakai 14 px untuk menu). */
  /* Bukan ikon kalender: kalender sudah dipakai chip periode tepat di sebelahnya, dua ikon kembar terbaca sebagai
     dua tombol yang sama. Garis denyut = catatan yang diperbarui langsung. */
  var IKON_LINK_HARIAN='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>';
  var ikon18=function(svg){ return String(svg).replace(/width="\d+"/,'width="18"').replace(/height="\d+"/,'height="18"'); };
  var dashIkon=function(id,judul,svg,klik,aktif){
    return '<button type="button" class="dh-quick-btn dh-ikon dh-sekali'+(aktif?' primary':'')+'" id="'+id+'" onclick="'+klik+'" title="'+judul+'" aria-label="'+judul+'">'+ikon18(svg)+'</button>';
  };
  /* Button Dock: aksi nyata di kepala dasbor. Mengikuti gambar acuan pemilik
     (9 Desember 2026) isinya tiga: catat penghimpunan, catat pentasyarufan,
     dan surat. Pengajuan tidak ikut lagi karena sudah punya butir menu sendiri
     di Administrasi; menaruhnya di kepala membuat gambar tidak lagi sama. */
  var aksiDockIsi=[];
  if(canDo('penghimpunan','add'))aksiDockIsi.push({judul:'Catat Penghimpunan',kelas:'utama',ic:SVG_ICONS.arrowUp,klik:"go('penghimpunan');setTimeout(openModalAddPenghimpunan,200)"});
  if(canDo('pentasyarufan','add'))aksiDockIsi.push({judul:'Catat Pentasyarufan',kelas:'salur',ic:SVG_ICONS.arrowDown,klik:"go('pentasyarufan');setTimeout(openModalAddPentasyarufan,200)"});
  if(canDo('surat','view'))aksiDockIsi.push({judul:'Surat',kelas:'',ic:NAV_ICONS.surat,klik:"location.href='/surat.html'"});
  var aksiDock=aksiDockIsi.length?'<div class="dh-dock dh-sekali" role="group" aria-label="Aksi cepat">'+aksiDockIsi.map(function(b){
    return '<button type="button" class="dh-dock-btn '+b.kelas+'" onclick="'+b.klik+'" title="'+b.judul+'" aria-label="'+b.judul+'">'+ikon18(b.ic)+'</button>';
  }).join('')+'</div>':'';

  var menuBtn=(canView?dashIkon('dashLinkHarian','Link Harian (donatur dan KLL/ULL)',IKON_LINK_HARIAN,'openLinkHarian()'):'')
    + dashIkon('dashEditBtn',window.DASH_EDIT?'Selesai atur layout':'Atur Layout',SVG_ICONS.sliders,'toggleDashEdit()',window.DASH_EDIT);
  /* Tombol tema sama dengan modul lain (js/lz-tema.js): ikon matahari/bulan satu SVG, lingkaran melebar dari tombol. */
  var temaJudul=(document.documentElement.getAttribute('data-theme')==='dark')?'Ganti ke tema terang':'Ganti ke tema gelap';
  var temaBtn=window.LZTema?('<button type="button" class="dh-quick-btn dh-saklar kepala-tema dh-sekali" id="tombolTema" title="'+temaJudul+'" aria-label="'+temaJudul+'"><span class="dh-saklar-jalur" aria-hidden="true"><span class="dh-saklar-kenop"></span></span><span class="dh-saklar-ikon" aria-hidden="true">'+window.LZTema.svg()+'</span></button>'):'';
  var nm=(typeof ME!=='undefined'&&ME&&ME.nama)?ME.nama:'Admin';
  var today=new Date().toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'});

  var dropdownOptions = [{ value: 'Semua', label: 'Semua Waktu' }];
  if (d.availableMonths && d.availableMonths.length) {
    d.availableMonths.forEach(function(m) {
      dropdownOptions.push({ value: m, label: formatMonthYear(m) });
    });
  }
  

  /* Satu chip menggantikan tiga dropdown. Isinya tetap ketiganya, hanya
     dilipat: tertutup ia satu tombol, terbuka ia satu bar di bawah header —
     bar, bukan popover melayang, supaya kalender rentang di dalamnya tidak
     berebut dengan popover induknya dan tidak terpotong di layar sempit. */
  var periodeLengkap = dashPeriodeLabel(d);
  var periodeAngka = dashPeriodeAngka(d);
  var periodeChip = '<button type="button" class="dh-quick-btn dh-periode" id="dashPeriodeBtn"'
    + ' aria-expanded="false" aria-controls="dashPeriodePanel"'
    + ' title="Periode: ' + esc(periodeLengkap) + '" aria-label="Periode: ' + esc(periodeLengkap) + ', ' + esc(periodeAngka) + '"'
    + ' onclick="toggleDashPeriode()">'
    + SVG_ICONS.kalender
    + '<span class="dh-periode-teks" aria-hidden="true">' + esc(periodeAngka) + '</span>'
    + '<span class="dh-car" aria-hidden="true">\u25BE</span>'
    + '</button>';

  /* Pilih tanggal memakai kalender rentang: klik tanggal awal lalu akhir.
     Berdiri sendiri — begitu rentang dipilih, saringan bulan & pekan
     dikesampingkan (lihat dashSetRentang). Kosong = ikut bulan/pekan. */
  var _dr = (d.selectedRentang && d.selectedRentang.dari && d.selectedRentang.sampai) ? d.selectedRentang : null;
  var periodePanel = dashPeriodePanel(d, dropdownOptions, _dr);

  /* Segmen periode dari gambar acuan: satu baris tombol, satu menyala.
     Yang menyala dihitung dari pilihan tersimpan (jumlah hari), bukan dari
     label yang bisa basi. Di HP segmen ini disembunyikan dan chip periode
     yang mengambil alih — lima tombol tidak muat di 390 px. */
  var presetAktif = dashPresetTersimpan();
  var periodeSeg = '<div class="dh-seg" role="tablist" aria-label="Pilih periode">'
    + Object.keys(DASH_PRESET_HARI).map(function(hari){
        var on = presetAktif === hari;
        return '<button type="button" role="tab" class="dh-seg-opsi'+(on?' on':'')+'"'
          + ' aria-selected="'+(on?'true':'false')+'" onclick="dashPreset(\''+hari+'\')">'
          + DASH_PRESET_HARI[hari] + '</button>';
      }).join('')
    + '</div>';

  // Clean minimal header replacing heavy orange hero
  var hero='<div class="dh">' +
    '<div class="dh-content">' +
      '<div class="dh-row">' +
        '<div class="dh-greeting"><h1 class="dh-hi">'+esc(salamRender((SETTINGS&&SETTINGS.salamJudul)||SALAM_DEFAULT,{nama:nm}))+'</h1>'+
        '<div class="dh-sub">'+esc(salamSub(today))+'</div></div>'+
        '<div class="dh-acts">' +
          '<div class="dh-act-row">' + periodeSeg + aksiDock + periodeChip + '<span class="dh-pisah" aria-hidden="true"></span>' + menuBtn + temaBtn + '</div>' +
        '</div>' +
      '</div>' +
      periodePanel +
    '</div>' +
  '</div>';

  var saldoKas=d.saldo||0;
  var totalPeople=(d.jumlahDonatur||0)+' / '+(d.jumlahMustahik||0);

  /* Saldo Kas & Bank sengaja tidak ditampilkan di ringkasan dasbor.
     Angkanya tetap bisa dilihat lewat menu Saldo Kas & Bank, dan widget
     Bank & Kas / Tunai & Non Tunai bisa dinyalakan lagi dari Atur Layout. */

  /* EMPAT KPI ala gambar acuan (pemilik, 9 Desember 2026): dua arus dana
     dengan target, bar realisasi, dan grafik mini; dua kartu pendukung dengan
     porsinya sendiri. Semua angka berasal dari payload dasbor dan RAPB yang
     sudah ada — tidak ada angka contoh. Bila RAPB tidak tersedia, baris
     kembali menjadi tiga kartu (.is-tiga). */
  var _tt=0,_tr=0,_tpos=0;
  if(d.rapb&&d.rapb.targetHimpun){
    Object.keys(d.rapb.targetHimpun).forEach(function(k){_tt+=d.rapb.targetHimpun[k]||0;_tr+=(d.rapb.realisasiHimpun&&d.rapb.realisasiHimpun[k])||0;});
    _tpos=Object.keys(d.rapb.targetHimpun).length;
  }
  var rapbPct=_tt>0?Math.round(_tr/_tt*100)+'%':'';
  var pctHimpun=_tt>0?Math.min(100,(_tr/_tt)*100):0;
  var _penerimaan=Number(d.totalHimpun)||0, _salur=Number(d.totalTasyaruf)||0;
  var pctSalur=_penerimaan>0?(_salur/_penerimaan*100):0;
  var kpiCards=[
    kpiCardV2('himpun','Total Penghimpunan',rp(d.totalHimpun),SVG_ICONS.arrowUp,'#ea6a1e',kpiSpark(d.series,'himpun'),{
      sub:'Dari target '+(rapbPct?rpRingkas(_tt):'belum ditetapkan'),
      meta:rapbPct?('Realisasi '+Math.round(pctHimpun)+'% dari target'):'Target RAPB belum diisi',
      bar:rapbPct?pctHimpun:null
    }),
    kpiCardV2('tasyaruf','Total Pentasyarufan',rp(d.totalTasyaruf),SVG_ICONS.arrowDown,'#3b82f6',kpiSpark(d.series,'tasyaruf'),{
      sub:'Dari penerimaan '+rpRingkas(_penerimaan),
      meta:'Tersalur '+Math.round(pctSalur)+'% dari penerimaan',
      bar:Math.min(100,pctSalur)
    }),
    kpiCardV2('donatur','Donatur & Mustahik',totalPeople,SVG_ICONS.users,'#8b5cf6','',{
      sub:(Number(d.jumlahDonatur)||0).toLocaleString('id-ID')+' donatur tercatat',
      meta:(Number(d.jumlahMustahik)||0).toLocaleString('id-ID')+' mustahik terlayani'
    })
  ];
  var kpiKeys=['himpun','tasyaruf','donatur'];
  if(rapbPct){
    kpiCards.push(kpiCardV2('rapb','Target RAPB '+((d.rapb&&d.rapb.year)||new Date().getFullYear()),rapbPct,SVG_ICONS.target,'#9333ea','',{
      sub:'Target '+rpRingkas(_tt),
      meta:'Realisasi '+rapbPct+' dari '+_tpos+' pos',
      bar:pctHimpun
    }));
    kpiKeys.push('rapb');
  }
  var _kw=getKpiW();
  var kpis='<div class="kpis-v2 kpis-atur'+(rapbPct?'':' is-tiga')+'" style="--kpi-cols:'+
    kpiKeys.map(function(k){return (_kw[k]||1)+'fr';}).join(' ')+'">'+kpiCards.join('')+'</div>';

  var tindak=window.DASH_EDIT?'':dashTindakLanjut(d);
  var hint=window.DASH_EDIT?'<div class="edit-hint"><b>Mode Atur Layout Aktif</b> — Tarik <b>tepi atau sudut</b> kartu untuk mengubah lebar dan tinggi ke segala arah — klik ganda pada pegangan untuk mengembalikan ukuran asal. Seret header kartu (<b>⋮⋮</b>) untuk menyusun posisi, dan <b>✕</b> untuk menyembunyikan. Lebar tiap kolom kartu angka diatur dengan tombol &minus; / + di kartu itu.</div>':'';

  /* Berat grid (revisi 10, gambar acuan pemilik): grafik tren selebar konten
     di paling atas, lalu Sebaran Dana dan Kantor Layanan berdampingan 50/50,
     sesudah itu pasangan 38/62, empat kartu seperempat, dan RAPB penuh. */
  var ASYM={tren:'full',jenis:'half',kll:'half',activity:'full',pilar:'med',program:'large',ashnaf:'kuart',rapb:'full',bank:'half',rekening:'half',fundraising:'kuart',rhimpun:'kuart',rtasyaruf:'kuart'};
  var cells=lay.order.filter(function(id){return WIDGETS[id]&&(!lay.vis||lay.vis[id]!==false);}).filter(function(id){return id!=='rapb'||(d.rapb&&d.rapb.targetHimpun);}).map(function(id){
    var w=WIDGETS[id];
    var sz=(lay.size&&lay.size[id])||'md';
    var hz=(lay.height&&lay.height[id])||'auto';

    var asymWeight=ASYM[id]||'med';

    /* Panah pindah kiri/kanan dan pill 33/50/66/100% dihapus: posisi kini diatur
       dengan menyeret header, ukuran dengan menarik tepi/sudut kartu.
       Reset ukuran manual: klik ganda pada pegangan resize. */
    var ctr=window.DASH_EDIT?('<div class="wc-ctrls">' +
      '<button class="cbtn hide-btn" title="Sembunyikan kartu" onclick="event.stopPropagation();dashHide(\''+id+'\')">' + SVG_ICONS.close + '</button>' +
    '</div>'):'';
    
    /* Ukuran hasil tarik di komputer hanya berlaku di layar lebar. Gayanya sebaris dan ber-!important, jadi menang atas
       aturan HP di stylesheet (flex-basis:100% !important): kartu terukur 240 px di layar 390 dan tingginya terkunci,
       isinya meluber dan terpotong. Di bawah 1024 px ukuran tersimpan diabaikan (tidak dihapus, komputer tetap memakainya). */
    var dim=(dashSempit()?{}:(lay.dimensions&&lay.dimensions[id]))||{};
    var dimStyle='';
    // !important wajib: aturan .dgrid .wc di stylesheet juga memakai !important
    if(dim.pct)dimStyle+='flex: 0 0 calc('+dim.pct+'% - 16px) !important;';
    // tinggi hasil resize dipakai sebagai tinggi pasti, bukan sekadar minimum,
    // supaya kartu bisa dikecilkan lagi setelah pernah dibesarkan
    if(dim.height)dimStyle+='height: '+dim.height+'px !important;min-height: '+dim.height+'px !important;';
    var resizedAttr=(dim.pct||dim.height)?' data-resized="1"':'';

    // pegangan resize (8 arah) dipasang oleh wireDashResize()
    var dragHandle = window.DASH_EDIT ? '<span class="drag-handle" title="Tarik untuk memindahkan posisi">' + SVG_ICONS.grip + '</span>' : '';

    var wsub=widgetSub(id,d);
    var wleg=(id==='tren')?areaLegend():'';
    return '<div class="wc" data-asym="'+asymWeight+'" data-size="'+sz+'" data-height="'+hz+'" data-id="'+id+'"'+resizedAttr+' style="'+dimStyle+'" draggable="'+(window.DASH_EDIT?'true':'false')+'">'+
      '<div class="wc-h"><div class="wc-kepala"><div class="wc-t">'+dragHandle+'<span class="dot" style="background:'+w.dot+'"></span>'+w.t+'</div>'+
      (wsub?'<div class="wc-sub">'+esc(wsub)+'</div>':'')+'</div>'+wleg+ctr+'</div>'+
      '<div class="wc-b">'+widgetBody(id,d)+'</div></div>';
  }).join('');

  var hidden=lay.order.filter(function(id){return WIDGETS[id]&&lay.vis&&lay.vis[id]===false;});
  var hiddenBar=(window.DASH_EDIT&&hidden.length)?'<div class="edit-hint" style="background:rgba(100,116,139,.08);border-color:rgba(100,116,139,.2);color:var(--ink2)">Tersembunyi: '+hidden.map(function(id){return '<button class="cbtn" style="width:auto;padding:0 8px;margin:0 3px" onclick="dashShow(\''+id+'\')">+ '+WIDGETS[id].t+'</button>';}).join('')+'</div>':'';

  el('content').innerHTML='<div class="dash-wrap view-anim'+(window.DASH_EDIT?' dash-edit':'')+'">'+hero+kpis+tindak+hint+hiddenBar+'<div class="dgrid" id="dgrid">'+cells+'</div></div>';
  /* Opsi 10 di layar sempit: kartu non-inti terlipat jadi baris judul yang
     diketuk (pemilik, 25 Nov 2026) — sepuluh kartu penuh bersusun membuat
     halaman sangat panjang. Yang tetap terbuka: Tren Arus Dana, Pilar Program,
     dan Monitoring Kantor Layanan. Mode Atur Layout di HP tidak melipat,
     supaya kartu tetap bisa dilihat dan disusun. */
  if(dashSempit()&&!window.DASH_EDIT){
    var _grid=el('dgrid');
    if(_grid){
      _grid.classList.add('hp-lipat');
      var BUKA={tren:1,pilar:1,kll:1};
      _grid.querySelectorAll('.wc').forEach(function(w){
        if(BUKA[w.getAttribute('data-id')])w.classList.add('hp-buka');
        var h=w.querySelector('.wc-h');
        if(h)h.addEventListener('click',function(){w.classList.toggle('hp-buka');});
      });
    }
  }
  /* Kalender rekap dibangun ulang tiap render, jadi pemilih rentang dipasang lagi. */
  if (el('dash_rt_btn')){
    rentangPasang('dash_rt', {
      dari: _dr ? _dr.dari : '', sampai: _dr ? _dr.sampai : '',
      bolehKosong: true, kosong: 'Pilih Tanggal', onTerap: dashSetRentang
    });
  }
  /* Panel periode digambar ulang tiap kali dasbor dimuat ulang. Kalau
     keterbukaannya tidak dikembalikan, memilih bulan akan menutup panel tepat
     saat orang hendak memilih pekannya juga. */
  if (window.DASH_PERIODE_BUKA) {
    var _pp = el('dashPeriodePanel'); if (_pp) _pp.classList.add('buka');
    var _pb = el('dashPeriodeBtn'); if (_pb) _pb.setAttribute('aria-expanded', 'true');
  }
  if(window.DASH_EDIT){wireDashDrag();wireDashResize();}
  else { playAsymmetricalAnimation(); }
}

function dashTindakLanjut(d){
  var data=d.tindakLanjut;
  if(!data || !data.jumlah || !canDo('penghimpunan','view'))return '';
  var kantor=Object.keys(data.perKantor||{}).sort(function(a,b){return (data.perKantor[b]||0)-(data.perKantor[a]||0);});
  var periode=window.DASH_SELECTED_MONTH&&window.DASH_SELECTED_MONTH!=='Semua'?formatMonthYear(window.DASH_SELECTED_MONTH):'semua periode';
  var links='<a class="dash-tindak-link" href="javascript:void(0)" role="link" tabindex="0" onclick="dashBukaPending()" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();dashBukaPending()}"><span><b>'+Number(data.jumlah).toLocaleString('id-ID')+' transaksi belum lunas</b><small>Penghimpunan · '+esc(periode)+'</small></span><strong>'+Number(data.jumlah).toLocaleString('id-ID')+' item</strong><span aria-hidden="true">›</span></a>';
  if(canDo('saldokll','view'))kantor.forEach(function(n){links+='<a class="dash-tindak-link" href="javascript:void(0)" role="link" tabindex="0" onclick="dashBukaKantor('+JSON.stringify(n).replace(/"/g,'&quot;')+')"><span><b>'+esc(n)+'</b><small>Setoran belum lunas</small></span><strong>'+Number(data.perKantor[n]).toLocaleString('id-ID')+' item</strong><span aria-hidden="true">›</span></a>';});
  return '<section class="dash-tindak" aria-label="Pekerjaan yang perlu ditindaklanjuti"><div class="dash-tindak-kepala"><div><h3>Perlu ditindaklanjuti</h3><p>Setoran yang belum lunas pada periode terpilih</p></div><span>'+Number(data.jumlah).toLocaleString('id-ID')+' item</span></div><div class="dash-tindak-daftar">'+links+'</div></section>';
}
function dashBukaPending(){
  window.DASH_TINDAK_CARI='Pending';go('penghimpunan');
  setTimeout(function(){var q=el('himpunTable_search');if(q){q.value=window.DASH_TINDAK_CARI;applyFilters('himpunTable');q.focus();}},200);
}
function dashBukaKantor(nama){go('kll');setTimeout(function(){viewKll(nama);},200);}
function playAsymmetricalAnimation() {
  var grid = el('dgrid');
  if (!grid) return;
  
  var largeEls = grid.querySelectorAll('.wc[data-asym="large"], .asym-large');
  var medEls = grid.querySelectorAll('.wc[data-asym="med"], .asym-med');
  var kuartEls = grid.querySelectorAll('.wc[data-asym="kuart"], .asym-kuart');
  
  largeEls.forEach(function(el) {
    el.style.transition = 'none';
    el.style.opacity = '0';
    el.style.transform = 'translateY(10px)';
  });
  medEls.forEach(function(el) {
    el.style.transition = 'none';
    el.style.opacity = '0';
    el.style.transform = 'translateY(14px)';
  });
  
  requestAnimationFrame(function() {
    largeEls.forEach(function(el) {
      el.style.transition = 'transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.4s ease';
      el.style.opacity = '1';
      el.style.transform = 'translateY(0)';
    });
    
    setTimeout(function() {
      medEls.forEach(function(el) {
        el.style.transition = 'transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.4s ease';
        el.style.opacity = '1';
        el.style.transform = 'translateY(0)';
      });
    }, 100);

    setTimeout(function() {
      kuartEls.forEach(function(el) {
        el.style.transition = 'transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.4s ease';
        el.style.opacity = '1';
        el.style.transform = 'translateY(0)';
      });
    }, 150);
  });
}

/* ===== flexible layout ===== */
function dashSempit(){ try{ return window.matchMedia('(max-width:1023px)').matches; }catch(e){ return false; } }
/* Memutar layar atau mengubah lebar jendela melewati 1024 px: dasbor digambar ulang agar ukuran tersimpan dipakai atau dilepas. */
(function(){ try{ var mq=window.matchMedia('(max-width:1023px)'); var f=function(){ if(window.DASH && document.getElementById('dgrid') && !window.DASH_EDIT) renderDashboard(window.DASH); }; if(mq.addEventListener) mq.addEventListener('change',f); }catch(e){} })();
function getDashLayout(){
  /* Revisi 10 (gambar acuan pemilik, 9 Desember 2026): Sebaran Dana dan
     Kantor Layanan berdampingan 50/50 tepat di bawah grafik, jadi generasi
     tata naik ke VER 5. Tata tersimpan generasi lama DIBIARKAN pergi sekali
     (keputusan pemilik: tata baru berlaku untuk semua), lalu Atur Layout
     bekerja normal di atasnya. */
  var VER=5;
  var def={
    ver:VER,
    order:['tren','jenis','kll','pilar','program','ashnaf','fundraising','rhimpun','rtasyaruf','activity','rapb','bank','rekening'],
    vis:{bank:false,rekening:false},
    size:{rekening:'med',tren:'full',rapb:'full',jenis:'md',activity:'lg',pilar:'md',bank:'md',ashnaf:'md',program:'md',fundraising:'md',rhimpun:'md',rtasyaruf:'md',kll:'md'},
    height:{kll:'sm'},
    dimensions:{}
  };
  try{
    var raw=localStorage.getItem('laz_dashlayout')||(typeof SETTINGS!=='undefined'&&SETTINGS.dashLayout)||'';
    if(raw){
      var s=(typeof raw==='string')?JSON.parse(raw):raw;
      if(s&&s.order&&s.ver===VER){
        /* Widget yang baru ada di tata bawaan tapi belum ada di urutan
           tersimpan ditambahkan di akhir, bukan hilang. */
        def.order.forEach(function(k){ if(s.order.indexOf(k)<0)s.order.push(k); });
        s.size=s.size||{};s.height=s.height||{};s.dimensions=s.dimensions||{};s.vis=s.vis||{};
        return s;
      }
    }
  }catch(e){}
  return def;
}
/* Lebar kolom kartu angka (permintaan pemilik: tiap kolom bisa diatur).
   Bobot 1-4 disimpan sebagai fr pada grid, jadi angkanya tetap sebanding
   tanpa menghitung piksel, dan tata HP di bawah 1101 px tidak tersentuh
   karena aturan itu mengabaikan fr ini. */
function getKpiW(){
  var def={himpun:2,tasyaruf:2,donatur:1,rapb:1};
  try{
    var s=JSON.parse(localStorage.getItem('lz_kpi_w')||'{}')||{};
    Object.keys(def).forEach(function(k){ var v=Number(s[k]); if(v>=1&&v<=4) def[k]=Math.round(v); });
  }catch(e){}
  return def;
}
function dashKpiLebar(key,delta){
  var w=getKpiW();
  w[key]=Math.max(1,Math.min(4,(Number(w[key])||1)+delta));
  try{ localStorage.setItem('lz_kpi_w',JSON.stringify(w)); }catch(e){}
  renderDashboard(window.DASH);
}
function saveDashLayout(lay){
  try{localStorage.setItem('laz_dashlayout',JSON.stringify(lay));}catch(e){} 
  if(typeof SETTINGS!=='undefined') {
    SETTINGS.dashLayout=JSON.stringify(lay);
    var d = { dashLayout: JSON.stringify(lay) };
    gas('apiSaveSettings')(TOKEN, d).catch(function(err) {
      console.error('Simpan pengaturan layout gagal:', err);
    });
  }
}
function toggleDashEdit(){window.DASH_EDIT=!window.DASH_EDIT;renderDashboard(window.DASH);}
function dashSetSize(id,sz){
  var lay=getDashLayout();
  lay.size=lay.size||{};
  lay.size[id]=sz;
  if (lay.dimensions && lay.dimensions[id]) {
    delete lay.dimensions[id].pct;
  }
  saveDashLayout(lay);
  renderDashboard(window.DASH);
}
function dashSetHeight(id,hz){var lay=getDashLayout();lay.height=lay.height||{};lay.height[id]=hz;saveDashLayout(lay);renderDashboard(window.DASH);}
function dashMove(id,dir){
  var lay=getDashLayout();
  var o=lay.order.slice();
  var i=o.indexOf(id);
  if(i<0)return;
  var j=i+dir;
  if(j<0||j>=o.length)return;
  var t=o[i];o[i]=o[j];o[j]=t;
  lay.order=o;
  saveDashLayout(lay);
  renderDashboard(window.DASH);
}
function dashHide(id){var lay=getDashLayout();lay.vis=lay.vis||{};lay.vis[id]=false;saveDashLayout(lay);renderDashboard(window.DASH);}
function dashShow(id){var lay=getDashLayout();lay.vis=lay.vis||{};lay.vis[id]=true;saveDashLayout(lay);renderDashboard(window.DASH);}
function wireDashDrag(){
  var grid=el('dgrid');if(!grid)return;
  grid.querySelectorAll('.wc').forEach(function(card){
    /* Seluruh kartu bisa ditekan untuk menyeret — kepala, teks judul, atau
       padding kartu (kejadian dari anak seperti .wc-t mendengar di sini).
       Tombol (✕), isi kartu (.wc-b), dan pegangan resize (.rz) tetap
       dikecualikan oleh penjaga di bawah, jadi yang bisa menyeret hanya
       bagian "kulit" kartu. */
    var handle=card;
    if(!handle)return;
    handle.addEventListener('pointerdown',function(e){
      if(e.target.closest('.cbtn')||e.target.closest('.btn-dropdown')||e.target.closest('.dropdown-popover')||e.target.closest('button')||e.target.closest('a')||e.target.closest('.wc-b')||e.target.closest('.resize-handle')||e.target.closest('.rz')){
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      var rect=card.getBoundingClientRect();
      var offsetX=e.clientX-rect.left;
      var offsetY=e.clientY-rect.top;
      var placeholder=document.createElement('div');
      placeholder.className='wc wc-placeholder';
      placeholder.style.flex=card.style.flex||getComputedStyle(card).flex;
      placeholder.style.minHeight=(card.style.minHeight||rect.height)+'px';
      placeholder.style.height=rect.height+'px';
      card.classList.add('dragging-floating');
      card.style.position='fixed';
      card.style.left=rect.left+'px';
      card.style.top=rect.top+'px';
      card.style.width=rect.width+'px';
      card.style.height=rect.height+'px';
      card.style.zIndex='99999';
      card.style.pointerEvents='none';
      grid.insertBefore(placeholder,card);
      handle.setPointerCapture(e.pointerId);
      function onMove(ev){
        card.style.left=(ev.clientX-offsetX)+'px';
        card.style.top=(ev.clientY-offsetY)+'px';
        /* Dekat tepi atas/bawah layar: halaman ikut digulir, supaya kartu
           bisa dipindah ke baris yang jauh di luar layar tanpa melepas
           tekanan. Tanpa ini, seretan ke bawah "tidak bisa". */
        var vh=window.innerHeight;
        if(ev.clientY>vh-70)window.scrollBy(0,14);
        else if(ev.clientY<130)window.scrollBy(0,-14);
        /* Titik sisip dihitung dari posisi kartu-kartu STatis (bukan dari
           placeholder yang ikut berpindah). Penyisipan lama menebak dari
           tetangga terdekat yang posisinya berubah tiap mikro-gerakan, dan
           placeholder yang bergeser menggerakkan tetangga kembali - hasilnya
           placeholder bergetar bolak-balik (terukur 9 kali dalam 10 langkah)
           dan kartu tampak melompat-lompat. Sekarang: pilih slot STABIL dari
           sela tengah kartu statis; kalau slotnya sama dengan sebelumnya,
           JANGAN disentuh. */
        var statis=Array.prototype.filter.call(grid.querySelectorAll('.wc'),function(c){return c!==card&&c!==placeholder;});
        if(!statis.length)return;
        var px=ev.clientX, py=ev.clientY;
        /* Slot ditentukan kartu PERTAMA yang lintasannya (baris) memuat
           pointer, lalu berhenti - kartu di baris bawah tidak ikut mengangkat
           slot (dulu: "di kiri pointer" terus menaikkan slot sampai ke akhir
           grid, kartu terlempar ke bawah sendirian).
           - Kartu penuh (lebar >= 90% grid): bandingkan titik tengah Y.
           - Kartu dinding: bandingkan titik tengah X (kiri/kanan).
           Batasnya mulus: "sebelum kartu i" == "setelah kartu i-1", jadi
           pointer di sela dua kartu tidak membuat placeholder bergetar. */
        var slot=statis.length;
        for(var i=0;i<statis.length;i++){
          var r=statis[i].getBoundingClientRect();
          if(py<r.top){slot=i;break;}
          if(py<=r.bottom){
            var setelah=(r.width>=grid.clientWidth*0.9)?(py>r.top+r.height/2):(px>r.left+r.width/2);
            slot=setelah?i+1:i;
            break;
          }
        }
        /* Indeks placeholder saat ini di ruang STATis: berapa kartu statis
           yang berada di depannya. Sisipan memakai statis[slot] sebagai
           acuan - insertBefore ke grid.children melenceng satu bila
           placeholder ada di depan titik sisip. */
        var sekarang=0;
        for(var j=0;j<grid.children.length;j++){
          if(grid.children[j]===placeholder)break;
          if(statis.indexOf(grid.children[j])>=0)sekarang++;
        }
        if(slot!==sekarang){
          if(slot>=statis.length)grid.appendChild(placeholder);
          else grid.insertBefore(placeholder,statis[slot]);
        }
      }
      function onUp(ev){
        handle.removeEventListener('pointermove',onMove);
        handle.removeEventListener('pointerup',onUp);
        handle.removeEventListener('pointercancel',onUp);
        card.classList.remove('dragging-floating');
        card.style.position='';card.style.left='';card.style.top='';
        card.style.width='';card.style.height='';card.style.zIndex='';card.style.pointerEvents='';
        if(placeholder.parentNode){
          grid.insertBefore(card,placeholder);
          placeholder.parentNode.removeChild(placeholder);
        }
        var lay=getDashLayout();
        lay.order=Array.prototype.map.call(grid.querySelectorAll('.wc'),function(x){return x.getAttribute('data-id');});
        var hid=getDashLayout().order.filter(function(id){return lay.order.indexOf(id)<0;});
        lay.order=lay.order.concat(hid);
        saveDashLayout(lay);
      }
      handle.addEventListener('pointermove',onMove);
      handle.addEventListener('pointerup',onUp);
      handle.addEventListener('pointercancel',onUp);
    });
  });
}


/* Resize widget bebas ke 8 arah: 4 sisi (atas, bawah, kiri, kanan) + 4 sudut.
   Versi lama hanya punya satu pegangan di sudut kanan-bawah, dan tarikan
   vertikalnya tidak terasa karena CSS mengunci `.dgrid .wc{max-height:420px}`.
   Kartu yang sudah diubah ukurannya sekarang ditandai data-resized="1" supaya
   batas tinggi itu dilepas. */
var RESIZE_DIRS=['n','s','e','w','ne','nw','se','sw'];

function wireDashResize(){
  var grid=el('dgrid');if(!grid)return;
  grid.querySelectorAll('.wc').forEach(function(card){
    card.querySelectorAll('.rz').forEach(function(old){old.remove();});
    var id=card.getAttribute('data-id');

    RESIZE_DIRS.forEach(function(dir){
      var handle=document.createElement('span');
      handle.className='rz rz-'+dir;
      handle.setAttribute('title','Tarik untuk mengubah ukuran — klik ganda untuk mengembalikan ukuran asal');
      card.appendChild(handle);

      // klik ganda pada pegangan = kembalikan kartu ke ukuran otomatis
      handle.addEventListener('dblclick',function(e){
        e.preventDefault();e.stopPropagation();
        var lay=getDashLayout();
        if(lay.dimensions&&lay.dimensions[id])delete lay.dimensions[id];
        saveDashLayout(lay);
        renderDashboard(window.DASH);
      });

      handle.addEventListener('pointerdown',function(e){
        e.preventDefault();e.stopPropagation();
        var startX=e.clientX,startY=e.clientY;
        var gridRect=grid.getBoundingClientRect();
        var rect=card.getBoundingClientRect();
        var startW=rect.width,startH=rect.height;
        var minW=260,minH=140;
        var maxW=gridRect.width;
        var horiz=dir.indexOf('e')>-1||dir.indexOf('w')>-1;
        var vert=dir.indexOf('n')>-1||dir.indexOf('s')>-1;

        card.setAttribute('draggable','false');
        card.setAttribute('data-resized','1');
        card.classList.add('resizing');
        document.body.classList.add('rz-active');
        handle.setPointerCapture(e.pointerId);

        /* Aturan `.dgrid .wc{flex:1 1 340px !important; height:auto !important}`
           mengalahkan style inline biasa — itu sebabnya tarikan lebar dulu tidak
           berpengaruh sama sekali. Inline + !important yang menang. */
        function move(ev){
          var dx=ev.clientX-startX, dy=ev.clientY-startY;
          if(horiz){
            // sisi barat tumbuh saat kursor ditarik ke kiri
            var w=dir.indexOf('w')>-1 ? startW-dx : startW+dx;
            w=Math.max(minW,Math.min(maxW,w));
            card.style.setProperty('flex','0 0 calc('+((w/gridRect.width)*100).toFixed(2)+'% - 16px)','important');
          }
          if(vert){
            var h=dir.indexOf('n')>-1 ? startH-dy : startH+dy;
            h=Math.max(minH,h);
            card.style.setProperty('height',Math.round(h)+'px','important');
            card.style.setProperty('min-height',Math.round(h)+'px','important');
          }
        }
        function done(){
          handle.removeEventListener('pointermove',move);
          handle.removeEventListener('pointerup',done);
          handle.removeEventListener('pointercancel',done);
          card.classList.remove('resizing');
          document.body.classList.remove('rz-active');
          card.setAttribute('draggable','true');
          var gridNow=grid.getBoundingClientRect();
          var cardNow=card.getBoundingClientRect();
          var lay=getDashLayout();lay.dimensions=lay.dimensions||{};
          lay.dimensions[id]={
            pct:((cardNow.width/gridNow.width)*100).toFixed(1),
            height:Math.round(cardNow.height)
          };
          saveDashLayout(lay);
        }
        handle.addEventListener('pointermove',move);
        handle.addEventListener('pointerup',done);
        handle.addEventListener('pointercancel',done);
      });
    });
  });
}

/* ===== DASHBOARD v6 DETAIL POPUP ===== */
function openDashDetail(key){
  var d=window.DASH||{};var t='Detail',c='';
  function row(l,v,col){return '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid rgba(100,116,139,.12)"><span style="color:var(--ink2,#5b6470);font-size:13px">'+l+'</span><b style="font-size:14px'+(col?';color:'+col:'')+'">'+v+'</b></div>';}
  if(key==='rekening'){t='Saldo per Rekening';c=rekeningWidget(d.byRekening);}
  else if(key==='himpun'){t='Total Penghimpunan';c=row('Total terkumpul',rp(d.totalHimpun),'#0f9d6b')+row('Jumlah transaksi',(d.transaksiHimpun||0))+'<h4 style="margin:16px 0 6px;font-family:var(--head)">Rincian Jenis Dana</h4>'+barsWidget(d.byJenis);}
  else if(key==='tasyaruf'){t='Total Pentasyarufan';c=row('Total tersalurkan',rp(d.totalTasyaruf),'#e5484d')+row('Jumlah penyaluran',(d.transaksiTasyaruf||0))+'<h4 style="margin:16px 0 6px;font-family:var(--head)">Rincian Ashnaf</h4>'+barsWidget(d.byAshnaf);}
  else if(key==='saldo'){go('saldo');return;}
  else if(key==='orang'){t='Donatur & Mustahik';c=row('Jumlah Donatur',(d.jumlahDonatur||0))+row('Jumlah Mustahik',(d.jumlahMustahik||0));}
  else if(key==='tren'){t='Tren Arus Dana (12 bulan)';c=areaChart(d.series);}
  else if(key==='jenis'){t='Jenis Dana Terhimpun';c=barsWidget(d.byJenis);}
  else if(key==='bank'){t='Bank & Kas';c=barsWidget(d.byBank);}
  else if(key==='rapb'){t='Target & Realisasi RAPB '+((d.rapb&&d.rapb.year)||new Date().getFullYear());c=d.rapb?renderRAPBWidget(d.rapb):'<div class="muted" style="padding:20px 0;text-align:center">Belum ada data RAPB.</div>';}
  else if(key==='rhimpun'){t='Penghimpunan Terbaru';c=listWidget(d.recentHimpun,'himpun');}
  else if(key==='rtasyaruf'){t='Pentasyarufan Terbaru';c=listWidget(d.recentTasyaruf,'tasyaruf');}
  if(typeof openModal==='function')openModal(t,c,'<button class="btn btn-primary" onclick="closeModal()">Tutup</button>');
}
function initRipple(){}
 var IMPORT_TEMP_ROWS = [];
var IMPORT_TEMP_TYPE = '';

/* IMPOR JURNAL PER BERKAS (1 Oktober 2026). Satu berkas, satu jenis (Jurnal
   Kas atau Jurnal Bank), satu bulan. Dengan tahu bulan dan jenisnya, server
   bisa memeriksa hal yang dulu baru ketahuan saat rekap tidak cocok: tanggal
   di luar bulan, berkas bank yang cuma berisi sebagian seksi, berkas kas yang
   ternyata jurnal bank. Pratinjau, temuan, dan penyimpanannya memakai jalur
   impor yang sama dengan "Impor Data". */
var IMPORT_MODE = '';
function openImportJurnalBerkas() { openImportModal('himpun', 'berkas'); }
/* Pemilih sumber jurnal: berkas milik Owner, atau jurnal yang sudah masuk
   sistem (cukup pilih bulan, tanpa berkas). Permintaan pemilik 21 Oktober
   2026. Diletakkan di baris tab, bukan di baris pilihan, supaya tinggi
   bagian atas jendela tidak bertambah dan kotak "Telusuri" tetap sejajar
   dengan pilihan jenis/bulan/tahun/rekap. */
function imporSumberJurnalHTML() {
  return '<div class="imp-sumber">'
    + '<span class="imp-sumber-l">Sumber jurnal</span>'
    + '<button type="button" class="imp-sumber-btn on" id="impb_sumber_berkas" onclick="imporPilihSumber(\'berkas\')">Unggah berkas</button>'
    + '<button type="button" class="imp-sumber-btn" id="impb_sumber_sistem" onclick="imporPilihSumber(\'sistem\')">Jurnal dalam sistem</button>'
    + '<span class="imp-hint imp-sumber-ket" id="impb_sumber_ket">Berkas Excel dibaca sebagai jurnal.</span>'
    + '</div>';
}

function imporOpsiBerkasHTML() {
  var kini = new Date(), lalu = new Date(kini.getFullYear(), kini.getMonth() - 1, 1);
  var nb = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  var ob = nb.map(function(n, i){ var v = ('0' + (i + 1)).slice(-2); return '<option value="' + v + '"' + (i === lalu.getMonth() ? ' selected' : '') + '>' + n + '</option>'; }).join('');
  var ot = '';
  for (var y = kini.getFullYear() + 1; y >= kini.getFullYear() - 3; y--) ot += '<option value="' + y + '"' + (y === lalu.getFullYear() ? ' selected' : '') + '>' + y + '</option>';
  return '<div class="field"><label>Jenis berkas</label><select id="impb_jenis">'
    + '<option value="kas">Jurnal Kas (tunai)</option><option value="bank">Jurnal Bank (non tunai)</option></select></div>'
    + '<div class="field"><label>Bulan jurnal</label><select id="impb_bulan">' + ob + '</select></div>'
    + '<div class="field"><label>Tahun</label><select id="impb_tahun">' + ot + '</select></div>'
    + '<div class="field"><label>Rekap bulanan <span class="muted">(opsional)</span></label>'
    + '<button type="button" class="imp-rekap-btn" id="impb_rekap_btn" onclick="el(\'impb_rekap\').click()">Pilih berkas rekap</button>'
    + '<input type="file" id="impb_rekap" accept=".xlsx,.xls" style="display:none" onchange="onImporRekap(event)">'
    + '<div id="impb_rekap_info" class="imp-hint"></div></div>';
}
/* Sumber jurnal: berkas milik Owner, atau jurnal yang sudah tercatat di
   sistem (cukup pilih bulan, tanpa berkas). Permintaan pemilik 21 Oktober
   2026: kalau transaksinya sudah masuk sistem, berkasnya tidak wajib diunggah. */
var IMPOR_SUMBER = 'berkas';
function imporPilihSumber(s){
  IMPOR_SUMBER = s;
  ['berkas','sistem'].forEach(function(k){
    var b = el('impb_sumber_' + k);
    if (b) b.classList.toggle('on', k === s);
  });
  var ket = el('impb_sumber_ket');
  if (ket) ket.textContent = s === 'sistem'
    ? 'Disusun dari data yang sudah masuk sistem.'
    : 'Berkas Excel dibaca sebagai jurnal.';
  var berkas = el('group_import_file');
  if (berkas) berkas.classList.toggle('hidden', s === 'sistem');
  /* Mode sistem: kotak unggah dan tab sumber data tidak dipakai, jadi kelas ini
     membuat pilihan jenis/bulan/tahun/rekap memenuhi seluruh lebar. */
  var atas = el('impb_sumber_berkas') && el('impb_sumber_berkas').closest('.imp-atas');
  if (atas) atas.classList.toggle('imp-sistem', s === 'sistem');
  var info = el('importFileInfo');
  if (info && s === 'sistem') info.innerHTML = '';
}
/* Jurnal kas dan bank pemilik dibedakan dari judul seksi penerimaannya
   ("PENERIMAAN ZAKAT VIA BANK" / "... VIA KAS"). Seksi pengeluaran tidak
   dihitung: jurnal bank juga memuat "PENGELUARAN OPERASIONAL VIA KAS".
   Kalau seksinya tidak menjawab, nama berkas yang dipakai. */
function imporTebakJenis(baris, namaBerkas) {
  var nBank = 0, nKas = 0;
  (baris || []).forEach(function(r){
    var isi = r.filter(function(c){ return c !== ''; });
    if (isi.length !== 1) return;
    var t = String(isi[0]);
    if (!/^PENERIMAAN\b/i.test(t)) return;
    if (/\bVIA\s+BANK\b/i.test(t)) nBank++;
    else if (/\bVIA\s+KAS\b/i.test(t)) nKas++;
  });
  if (nBank > nKas) return 'bank';
  if (nKas > nBank) return 'kas';
  var n = String(namaBerkas || '');
  if (/bank/i.test(n)) return 'bank';
  if (/kas/i.test(n)) return 'kas';
  return '';
}
function imporOpsiBerkas() {
  if (IMPORT_MODE !== 'berkas' || !el('impb_jenis')) return null;
  return { jenis: el('impb_jenis').value, bulan: el('impb_tahun').value + '-' + el('impb_bulan').value };
}

function openImportModal(type, mode) {
  IMPORT_MODE = mode || '';
  /* Tab selalu mulai dari Unggah File. Tanpa reset ini, tab Tempel Teks atau
     Link yang terakhir dipakai tetap terbawa, sementara layar menampilkan
     Unggah File: tarik data malah meminta teks yang tidak diisi. */
  IMPORT_TAB = 'file';
  IMPORT_FILE_TSV = '';
  /* Sumber jurnal kembali ke berkas Owner tiap modal dibuka. */
  IMPOR_SUMBER = 'berkas';
  window.IMPORT_KONFIRM_SIMPAN = false;
  window.IMPORT_REKAP_SHEETS = null;
  IMPORT_TEMP_TYPE = type;
  IMPORT_TEMP_ROWS = [];
  window.IMPORT_TEMP_IS_JURNAL = false;
  window.IMPORT_TEMP_HIMPUN_ROWS = [];
  window.IMPORT_TEMP_SALUR_ROWS = [];
  
  var title = IMPORT_MODE === 'berkas' ? 'Impor Jurnal per Berkas'
    : (type === 'himpun' ? 'Import Penghimpunan Data' : 'Import Pentasyarufan Data');
  
  var bankOptions = '<option value="">(Deteksi Otomatis)</option>';
  if (type === 'himpun' && CACHE.rekening) {
    CACHE.rekening.forEach(function(r) {
      if (String(r.aktif) === 'true') {
        var label = r.namaBank + ' - ' + r.nomor + ' (' + (r.fundGroup || 'Umum') + ')';
        bankOptions += '<option value="' + esc(r.id) + '">' + esc(label) + '</option>';
      }
    });
  }
  
  /* Tata letak: bagian sumber data (unggah/tempel/link) dan pilihan bawaan
     dibuat sekecil mungkin — semuanya hanya pengantar. Ruang sisanya milik
     pratinjau, karena di situlah pengguna benar-benar memeriksa datanya. */
  var b = '<div class="imp-atas' + (IMPORT_MODE === 'berkas' ? ' imp-atas-berkas' : '') + '">' +
    '<div class="imp-atas-baris' + (IMPORT_MODE === 'berkas' ? ' imp-atas-baris-berkas' : '') + '">' +
    '<div class="lap-tabs imp-tabs">' +
    '<button class="lap-tab on" id="tab_import_file" onclick="setImportTab(\'file\')">Unggah File</button>' +
    '<button class="lap-tab" id="tab_import_text" onclick="setImportTab(\'text\')">Tempel Teks</button>' +
    '<button class="lap-tab" id="tab_import_link" onclick="setImportTab(\'link\')">Link Spreadsheet</button>' +
    '</div>' +
    (IMPORT_MODE === 'berkas' ? imporSumberJurnalHTML() : '') +
    '</div>' +
    '<div class="imp-baris">' +
    '<div id="group_import_file" class="imp-src">' +
    (IMPORT_MODE === 'berkas' ? '<div class="imp-src-l">Berkas jurnal</div>' : '') +
    '<div class="imp-drop" onclick="el(\'import_file\').click()" id="importDrop">' +
    '<span class="imp-drop-ic" aria-hidden="true">' + IKON_UNGGAH + '</span>' +
    '<span class="imp-drop-tx"><b>Pilih berkas Excel atau CSV</b>' +
    '<span class="imp-drop-d">Buku kas maupun jurnal berpasangan debet&ndash;kredit, keduanya dikenali otomatis</span></span>' +
    '<span class="imp-drop-btn">Telusuri</span>' +
    '</div>' +
    '<input type="file" id="import_file" accept=".xlsx,.xls,.csv" style="display:none" onchange="onImportFile(event)">' +
    '<div id="importFileInfo" class="imp-file-info"></div>' +
    '</div>' +
    '<div id="group_import_link" class="imp-src hidden">' +
    '<div class="field"><label>Link Spreadsheet / Excel *</label>' +
    '<input id="import_url" placeholder="https://docs.google.com/spreadsheets/d/.../edit?usp=sharing">' +
    '<div class="imp-hint">Google Sheets yang dibagikan publik (anyone with the link can view), atau URL langsung berkas .xlsx.</div></div>' +
    '</div>' +
    '<div id="group_import_text" class="imp-src hidden">' +
    '<div class="field"><label>Tempel data tabel di sini *</label>' +
    '<textarea id="import_text" rows="4" placeholder="Salin baris dari Google Sheets atau Excel, lalu tempel di sini.&#10;10/7/2026&#9;Sehono&#9;&#9;&#9;137.000&#9;Ariya"></textarea></div>' +
    '</div>' +
    '<div class="imp-opsi">' +
    (IMPORT_MODE === 'berkas' ? imporOpsiBerkasHTML() : '') +
    (IMPORT_MODE === 'berkas' ? '' :
    '<div class="field"><label>Metode pembayaran bawaan</label>' +
    '<select id="import_default_metode">' +
    '<option value="">(Deteksi otomatis)</option>' +
    '<option value="Cash/Tunai">Cash/Tunai</option>' +
    '<option value="Transfer Bank">Transfer Bank</option>' +
    '<option value="QRIS">QRIS</option>' +
    '</select>' +
    '</div>' +
    (type === 'himpun' ?
    '<div class="field"><label>Rekening bank bawaan</label>' +
    '<select id="import_default_rekening">' +
    bankOptions +
    '</select>' +
    '</div>' : '') +
    '<div class="field"><label>Nama fundraising bawaan <span class="muted">(opsional)</span></label>' +
    '<input id="import_default_fundraising" placeholder="Dipakai bila kolomnya kosong"></div>') +
    '</div>' +
    '</div>' +
    '</div>' +
    '<div id="importPreview"><div class="imp-kosong">Pratinjau data akan muncul di sini setelah berkas ditarik &amp; dianalisis.</div></div>';
  
  /* Batal di kiri, berbingkai. "Tarik & Analisis Data" tombol utama sampai
     pratinjau ada; sesudahnya "Simpan" yang utama dan tombol tarik turun jadi
     berbingkai biasa (diatur CSS lewat :has, tanpa mengubah kelas di JS). */
  var f = '<button class="btn imp-batal" onclick="closeModal()">Batal</button>' +
    '<div class="imp-kaki-info" id="imporKakiInfo"></div>' +
    '<button class="btn btn-primary" id="importTarikBtn" onclick="tarikImportData()">Tarik & Analisis Data</button>' +
    '<button class="btn btn-primary hidden" id="importSimpanBtn" onclick="simpanImportData()">Simpan Data</button>';

  openModal(title, b, f);
  var mc = el('modalCard');
  if (mc) mc.classList.add('import-modal');   // ukuran dikunci, tidak ikut berubah saat pindah tab
}

function setImportTab(tab) {
  IMPORT_TAB = tab;
  ['file','text','link'].forEach(function(t){
    var btn = el('tab_import_' + t), grp = el('group_import_' + t);
    if (btn) btn.classList.toggle('on', t === tab);
    if (grp) grp.classList.toggle('hidden', t !== tab);
  });
  el('importPreview').innerHTML = '<div class="imp-kosong">Pratinjau data akan muncul di sini setelah berkas ditarik &amp; dianalisis.</div>';
  el('importSimpanBtn').classList.add('hidden');
  var kaki = el('imporKakiInfo');
  if (kaki) { kaki.innerHTML = ''; kaki.className = 'imp-kaki-info'; }
}
var IMPORT_TAB = 'file';
var IMPORT_FILE_TSV = '';

/* Baca .xlsx / .xls / .csv di browser lalu ubah jadi TSV berheader,
   supaya jalur unggah file dan tempel teks memakai parser yang sama. */
function onImportFile(e){ if(!siapXLSX()) return;
  var f = e.target.files && e.target.files[0];
  if (!f) return;
  var info = el('importFileInfo');
  info.innerHTML = '<span class="muted">Membaca ' + esc(f.name) + '…</span>';
  var reader = new FileReader();
  reader.onload = function(ev){
    try {
      var wb = XLSX.read(new Uint8Array(ev.target.result), { type: 'array', cellDates: true });
      /* raw:true — tanggal tetap objek Date lalu kita tulis sendiri sebagai
         yyyy-mm-dd. Sebelumnya raw:false menyerahkan format ke Excel dan
         sering keluar "8/2/26"; tahun 2 digit membuat tanggal bisa tertukar
         hari-bulan dan jurnal tidak dikenali sama sekali. */
      var p2 = function(n){ return ('0' + n).slice(-2); };
      var sel = function(c){
        if (c == null) return '';
        if (c instanceof Date) {
          /* Maju 30 menit dulu baru diambil tanggalnya. Di zona WIB, SheetJS
             mengubah sel tanggal 1 Maret jadi Date 28 Februari 23:59:48 (sisa
             selisih jam lokal historis Jakarta), dan getDate() apa adanya
             membuat SEMUA baris jurnal mundur sehari: 86 dari 2.169 baris
             jurnal bank Jan-Sep 2026 pindah ke bulan sebelumnya. Jalur
             tautan Google Sheets tidak kena karena dibaca server UTC. Sel
             jurnal tidak pernah berjam 23:30 ke atas, jadi geseran ini aman. */
          var d = new Date(c.getTime() + 18e5);
          return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
        }
        if (typeof c === 'number') return String(c);
        return String(c).trim();
      };
      /* Workbook setahun biasanya satu sheet per bulan. Semua sheet yang
         tampak seperti jurnal (ada baris bertanggal berpasangan debet/kredit
         atau judul seksi) digabung; sheet rekap/catatan dilewati. */
      var tampakJurnal = function(rows){
        var adaTgl = 0, adaSeksi = false;
        rows.forEach(function(r){
          if (r.length >= 3 && /^\d{4}-\d{2}-\d{2}$/.test(String(r[0]||''))) adaTgl++;
          var isi = r.filter(function(c){ return c !== ''; });
          if (isi.length === 1 && /^(PENERIMAAN|BAGI HASIL|UMP|PENYALURAN|SETOR|TARIK|MUTASI|PENGELUARAN|BIAYA|OPERASIONAL|PENGEMBALIAN)/i.test(isi[0])) adaSeksi = true;
        });
        return adaTgl >= 2 && (adaSeksi || adaTgl >= 4);
      };
      var semua = [], sheetDibaca = [];
      wb.SheetNames.forEach(function(nm){
        var aoa = XLSX.utils.sheet_to_json(wb.Sheets[nm], { header: 1, raw: true, defval: '' })
          .map(function(r){ return r.map(sel); })
          .filter(function(r){ return r.some(function(c){ return c !== ''; }); });
        if (tampakJurnal(aoa)) { semua = semua.concat(aoa); sheetDibaca.push(nm); }
      });
      if (!sheetDibaca.length) {
        semua = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' })
          .map(function(r){ return r.map(sel); }).filter(function(r){ return r.some(function(c){ return c !== ''; }); });
        sheetDibaca = [wb.SheetNames[0]];
      }
      var baris = semua.map(function(r){ return r.join('\t'); });
      IMPORT_FILE_TSV = baris.join('\n');
      /* Jenis berkas mengikuti isinya. Pemilik pernah mengunggah jurnal bank
         dengan pilihan bawaan "Jurnal Kas": pencocokan rekap memilah
         penerimaan lewat kolom MELALUI, jadi hasilnya 538 temuan palsu
         (yang benar 61). Kalau sesudah ini dipilih ulang, pilihan orang
         yang dipakai. */
      var terbaca = IMPORT_MODE === 'berkas' ? imporTebakJenis(semua, f.name) : '';
      if (terbaca && el('impb_jenis') && el('impb_jenis').value !== terbaca) {
        el('impb_jenis').value = terbaca;
        if (window.tandaiPerluEnhance) window.tandaiPerluEnhance();
      }
      /* Ringkasan berkas ditulis sebagai keping kecil satu baris supaya tidak
         mendorong pratinjau ke bawah; daftar sheet cukup jadi tooltip. */
      info.innerHTML = '<span class="imp-chip"><b>' + esc(f.name) + '</b>'
        + '<span class="imp-chip-s">' + baris.length + ' baris</span>'
        + (terbaca ? '<span class="imp-chip-s">terbaca Jurnal ' + (terbaca === 'bank' ? 'Bank' : 'Kas') + '</span>' : '')
        + (wb.SheetNames.length > 1
            ? '<span class="imp-chip-s" title="' + esc(sheetDibaca.join(', ')) + '">' + sheetDibaca.length + '/' + wb.SheetNames.length + ' sheet</span>'
            : '')
        + '</span>';
      toast('File terbaca, klik "Tarik & Analisis Data"');
    } catch (err) {
      IMPORT_FILE_TSV = '';
      info.innerHTML = '<span style="color:var(--red)">Gagal membaca file: ' + esc(err.message || err) + '</span>';
    }
  };
  reader.onerror = function(){ info.innerHTML = '<span style="color:var(--red)">Gagal membaca file.</span>'; };
  reader.readAsArrayBuffer(f);
}

/* Pesan sumber kosong tampil di dalam modal. Toast berada di bawah lapisan
   modal (z-index 200 vs 10000), jadi pesannya tidak terlihat. */
function imporPesanKosong(msg) {
  var btn = el('importTarikBtn');
  btn.disabled = false; btn.textContent = 'Tarik & Analisis Data';
  el('importPreview').innerHTML = '<div style="color:var(--red);font-weight:600;text-align:center;padding:10px">' + esc(msg) + '</div>';
}

/* Bar di atas pratinjau: jumlah baris yang sudah ada di database, dan satu
   tombol untuk melewati semuanya. Centang "tetap simpan" per baris tetap ada. */
function imporBarDuplikat(jumlah) {
  if (!jumlah) return '';
  return '<div class="imp-note imp-tawar" id="imporBarDup"><div><b>' + jumlah + ' baris sudah ada di database</b> (sama persis). Dilewati otomatis kecuali dicentang.</div>'
    + '<button type="button" class="btn btn-sm" onclick="imporLewatiSemua()">Lewati semua yang sudah ada</button></div>';
}

function imporLewatiSemua() {
  var peta = { himpun: window.IMPORT_TEMP_HIMPUN_ROWS || [], salur: window.IMPORT_TEMP_SALUR_ROWS || [], regular: window.IMPORT_TEMP_ROWS || [] };
  Object.keys(peta).forEach(function(k) { peta[k].forEach(function(r) { if (r.isDuplicate) r._tetapSimpan = false; }); });
  document.querySelectorAll('input.import-dup-chk').forEach(function(c) { c.checked = false; });
  var bar = el('imporBarDup');
  if (bar) bar.innerHTML = '<div><b>Semua baris yang sudah ada dilewati.</b></div>';
}

function tarikImportData() {
  var isFile = (IMPORT_TAB === 'file');
  var isText = (IMPORT_TAB === 'text');
  var btn = el('importTarikBtn');
  btn.disabled = true;
  btn.textContent = 'Memproses...';
  el('importPreview').innerHTML = '<div style="text-align:center;padding:20px 0">' + BOXES_SPINNER + '<div class="muted" style="margin-top:10px;font-size:12.5px">Menganalisis data...</div></div>';
  
  var promise;
  /* Sumber "jurnal yang sudah masuk sistem": jurnalnya disusun server dari
     data yang tercatat, jadi tidak perlu berkas. Permintaan pemilik
     21 Oktober 2026. */
  if (IMPORT_MODE === 'berkas' && IMPOR_SUMBER === 'sistem') {
    var bl = el('impb_bulan') ? el('impb_bulan').value : '';
    var th = el('impb_tahun') ? el('impb_tahun').value : '';
    promise = gas('apiJurnalSistem')(TOKEN, Number(th), Number(bl)).then(function(j){
      if (!j || !j.tsv) throw new Error('Jurnal ' + (j && j.periode ? j.periode : 'bulan ini') + ' kosong: belum ada transaksi yang tercatat.');
      IMPORT_FILE_TSV = j.tsv;
      return gas('apiParseImportText')(TOKEN, j.tsv, IMPORT_TEMP_TYPE, imporOpsiBerkas());
    });
  } else if (isFile) {
    if (!IMPORT_FILE_TSV) {
      btn.disabled = false; btn.textContent = 'Tarik & Analisis Data';
      el('importPreview').innerHTML = '';
      return imporPesanKosong('Pilih file terlebih dahulu');
    }
    promise = gas('apiParseImportText')(TOKEN, IMPORT_FILE_TSV, IMPORT_TEMP_TYPE, imporOpsiBerkas());
  } else if (isText) {
    /* Buang baris kosong di ujung saja, JANGAN trim() biasa: baris judul seksi
       jurnal ditulis dengan kolom tanggal kosong ("\tPENERIMAAN ZAKAT VIA BANK"),
       sehingga trim() memakan tab pembuka baris pertama, kolomnya bergeser satu,
       dan seluruh seksi pertama ikut hilang saat ditempel. */
    var text = el('import_text').value.replace(/^(?:[ \t]*\r?\n)+/, '').replace(/\s+$/, '');
    if (!text) return imporPesanKosong('Masukkan teks data spreadsheet terlebih dahulu');
    promise = gas('apiParseImportText')(TOKEN, text, IMPORT_TEMP_TYPE, imporOpsiBerkas());
  } else {
    var url = el('import_url').value.trim();
    if (!url) return imporPesanKosong('Masukkan URL link spreadsheet/excel terlebih dahulu');
    promise = gas('apiParseImportUrl')(TOKEN, url, IMPORT_TEMP_TYPE, imporOpsiBerkas());
  }
  
  promise.then(function(res) {
    btn.disabled = false;
    btn.textContent = 'Tarik Ulang';
    
    if (res && res.success) {
      if (res.isJurnal || (res.isHeaderless && (res.transferValid || []).length)) {
        window.IMPORT_TEMP_IS_JURNAL = true;
        /* Disimpan supaya pratinjau bisa digambar ulang tanpa menarik dan
           menguraikan berkasnya lagi. Dipakai sesudah tanggal dibetulkan di
           layar Periksa Data. */
        window.IMPORT_TEMP_RES = res;
        IMPOR_JEJAK = {};
        IMPOR_LAIN_BUKA = false;
        window.IMPORT_TEMP_HIMPUN_ROWS = res.himpunValid;
        window.IMPORT_TEMP_SALUR_ROWS = res.salurValid;
        window.IMPORT_TEMP_UMP_ROWS = res.umpValid || [];
        window.IMPORT_TEMP_TRANSFER_ROWS = res.transferValid || [];
        window.IMPORT_TEMP_AKUN_ASING = res.akunAsing || [];
        
        window.IMPORT_KONFIRM_SIMPAN = false;
        IMPOR_PERIKSA_EDIT = '';
        imporGambarJurnal(res);
        if (IMPORT_MODE === 'berkas' && window.IMPORT_REKAP_SHEETS) imporSamakanRekap();
      } else {
        IMPORT_TEMP_ROWS = res.valid;
        /* Tanggal yang gagal dibaca ("206-10-11") ditandai server sebagai
           _tanggalTakTerbaca, bukan dibulatkan jadi tanggal yang tampak sah.
           Ditaruh paling atas dan jelas, supaya tidak baru ketahuan lewat
           galat database saat Simpan (pemilik, 15 Oktober 2026). */
        var tglRusak = (res.invalid || []).filter(function(r){ return r._tanggalTakTerbaca; });
        var h = tglRusak.length ? '<div class="imp-note imp-warn" style="margin-bottom:12px">'
          + '<b>' + tglRusak.length + ' baris tanggalnya tidak bisa dibaca</b> dan tidak ikut disimpan: '
          + tglRusak.slice(0, 5).map(function(r){ return '"' + esc(r.tanggal) + '"'; }).join(', ')
          + (tglRusak.length > 5 ? ', dst' : '') + '. Betulkan formatnya di berkas (contoh: 2026-10-11), lalu unggah ulang.'
          + '</div>' : '';
        h += '<div class="imp-stat">'
          + '<span class="imp-stat-i ok"><b>' + res.valid.length + '</b> baris valid</span>'
          + (res.invalid.length ? '<span class="imp-stat-i bad"><b>' + res.invalid.length + '</b> tidak valid, diabaikan</span>' : '')
          + '</div>';
        /* Format buku kas: jelaskan baris apa saja yang sengaja tidak diimpor. */
        if (res.isBukuKas) {
          h = '<details class="imp-note imp-det"><summary>Terbaca sebagai <b>buku kas</b></summary><div class="imp-det-b">'
            + 'Nominal diambil dari kolom <b>Debet</b>; '
            + '<b>' + (res.dilewatiSetor || 0) + '</b> baris setor tunai (nominal di kolom Kredit) dilewati'
            + ((res.dilewatiKosong || 0) ? ', ' + res.dilewatiKosong + ' baris tanpa nominal diabaikan' : '')
            + '. Fundraising hanya dipakai untuk transaksi tingkat daerah — transaksi KLL/ULL dicatat atas nama layanannya.'
            + '</div></details>' + h;
        }
        
        if (res.valid.length === 0) {
          h += '<div class="muted" style="text-align:center;padding:12px;border:1px dashed var(--border);border-radius:10px">Tidak ada baris valid. Periksa nama kolom (Tanggal, Nama, Jumlah).</div>';
          el('importSimpanBtn').classList.add('hidden');
        } else {
          h += imporBarDuplikat(res.valid.filter(function(r) { return r.isDuplicate; }).length);
          h += '<div class="imp-tblwrap"><table class="imp-tbl"><thead><tr>' +
            '<th>Tgl</th>' +
            '<th>' + (IMPORT_TEMP_TYPE === 'himpun' ? 'Donatur' : 'Penerima') + '</th>' +
            '<th>Jenis / Pilar</th>' +
            '<th>Jumlah</th>' +
            '<th>FR</th>' +
            '</tr></thead><tbody>';
          
          res.valid.forEach(function(r, idx) {
            var name = IMPORT_TEMP_TYPE === 'himpun' ? r.namaDonatur : r.namaPenerima;
            var cat = IMPORT_TEMP_TYPE === 'himpun' ? (r.jenisDana + (r.pilar ? ' / ' + r.pilar : '')) : r.ashnaf;
            var dupWarn = r.isDuplicate ? '<div style="margin-top:4px"><label style="display:inline-flex;align-items:center;gap:6px;font-size:10.5px;color:var(--red);cursor:pointer;font-weight:700"><input type="checkbox" class="import-dup-chk" data-type="regular" data-idx="' + idx + '" style="width:14px;height:14px;cursor:pointer;accent-color:var(--red)"> Transaksi serupa sudah ada, centang bila tetap ingin disimpan</label></div>' : '';
            var rowBg = r.isDuplicate ? ' style="background:rgba(239,68,68,0.08);color:var(--red)"' : '';
            h += '<tr' + rowBg + '>' +
              '<td>' + esc(r.tanggal) + '</td>' +
              '<td><b>' + esc(name) + '</b>' + dupWarn + '</td>' +
              '<td>' + esc(cat) + '</td>' +
              '<td style="font-weight:600;color:' + (r.isDuplicate ? 'var(--red)' : 'var(--green)') + '">' + rp(r.jumlah) + '</td>' +
              '<td class="muted">' + esc(cleanFR(r.fundraising)) + '</td>' +
              '</tr>';
          });
          h += '</tbody></table></div>';
          
          el('importSimpanBtn').classList.remove('hidden');
          el('importSimpanBtn').textContent = 'Simpan Data';
        }
        el('importPreview').innerHTML = h;
      }
    } else {
      el('importPreview').innerHTML = '<div style="color:var(--red);font-weight:600;text-align:center;padding:10px">' + esc(res.message || 'Gagal menganalisis file') + '</div>';
    }
  }).catch(function(e) {
    btn.disabled = false;
    btn.textContent = 'Tarik & Analisis Data';
    el('importPreview').innerHTML = '<div style="color:var(--red);font-weight:600;text-align:center;padding:10px">' + esc(e.message || e) + '</div>';
  });
}

/* Membetulkan tanggal satu baris, lalu menggambar ulang blok tanggalnya saja.

   Yang diubah objek barisnya SENDIRI di window.IMPORT_TEMP_*_ROWS, bukan
   salinan di daftar anomali: daftar itu cuma potret, dan yang dikirim ke
   server saat menyimpan adalah objek barisnya. Kalau yang diubah potretnya,
   layar memperlihatkan tanggal yang benar sementara yang tersimpan tetap
   yang salah, dan itu jenis kekeliruan yang tidak pernah ketahuan. */
function imporBetulkanTanggal(kunci, tgl) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(tgl || ''))) return toast('Tanggalnya belum lengkap', true);
  var res = window.IMPORT_TEMP_RES;
  if (!res) return;
  var p = String(kunci).split(':');
  var peta = {
    himpun: window.IMPORT_TEMP_HIMPUN_ROWS,
    salur: window.IMPORT_TEMP_SALUR_ROWS,
    ump: window.IMPORT_TEMP_UMP_ROWS,
    transfer: window.IMPORT_TEMP_TRANSFER_ROWS,
  };
  var baris = (peta[p[0]] || [])[Number(p[1])];
  if (!baris) return;
  baris.tanggal = tgl;
  baris.tglBeda = null;
  (res.anomaliTanggal || []).forEach(function(a){
    if (a.kumpulan === p[0] && Number(a.idx) === Number(p[1])) { a.beres = true; a.tglBaru = tgl; }
  });
  /* Digambar ulang seluruhnya (bukan blok tanggal saja), supaya hitungan
     "belum diputuskan" di judul bagian dan di kaki jendela ikut turun. */
  if (res.opsiBerkas) imporGambarUlang();
  else {
    var kotak = el('imporTanggalBlok');
    if (kotak) { kotak.outerHTML = '<div id="imporTanggalBlok">' + imporBlokTanggal(res) + '</div>'; imporPasangPerbaikanTanggal(); }
  }
  toast('Tanggal dibetulkan jadi ' + tglIndo(tgl));
}

function imporPasangPerbaikanTanggal() {
  document.querySelectorAll('.imp-tgl-cepat').forEach(function(b){
    b.onclick = function(){ imporBetulkanTanggal(b.getAttribute('data-k'), b.getAttribute('data-tgl')); };
  });
  document.querySelectorAll('.imp-tgl-isi').forEach(function(i){
    i.onchange = function(){ imporBetulkanTanggal(i.getAttribute('data-k'), i.value); };
  });
  if (window.tandaiPerluEnhance) window.tandaiPerluEnhance();
}
/* --- Periksa Data: dua blok yang bisa ditindaklanjuti ---------------------

   Keduanya menjawab pertanyaan yang sama, 'apa yang perlu saya periksa
   sebelum menyimpan', dan keduanya dulu tidak ada jawabannya di layar.  */

/* Tanggal debet dan kredit yang berbeda. Satu pasangan jurnal mencatat satu
   perpindahan uang, jadi dua tanggal berarti salah satunya salah ketik. */
function imporBlokTanggal(res) {
  var anom = (res.anomaliTanggal || []).filter(function(a){ return !a.beres; });
  var beres = (res.anomaliTanggal || []).filter(function(a){ return a.beres; }).length;
  if (!anom.length) {
    return beres ? '<div class="imp-note" style="margin-bottom:12px"><b>' + beres
      + ' tanggal sudah dibetulkan.</b> Yang tersimpan nanti tanggal yang baru.</div>' : '';
  }
  var h = '<details class="imp-note imp-warn imp-det" open><summary><b>' + anom.length
    + ' kemungkinan salah tanggal</b> &middot; tanggal debet dan kredit berbeda'
    + (beres ? ' &middot; ' + beres + ' sudah dibetulkan' : '') + '</summary>'
    + '<div class="imp-det-b"><div class="imp-tblwrap"><table class="imp-tbl"><thead><tr>'
    + '<th>Baris</th><th>Jenis</th><th>Nama</th><th>Jumlah</th><th>Debet</th><th>Kredit</th><th>Pakai tanggal</th>'
    + '</tr></thead><tbody>';
  anom.forEach(function(a) {
    var kunci = a.kumpulan + ':' + a.idx;
    h += '<tr>'
      /* Baris sumber di berkas Excel, bukan hanya nama/keterangan: dengan
         ribuan baris jurnal, mencari manual lewat nama saja sering tidak
         ketemu (pemilik, 15 Oktober 2026). */
      + '<td>' + (a.baris ? esc(a.baris) : '-') + '</td>'
      + '<td>' + esc(a.jenis) + '</td>'
      + '<td>' + esc(a.nama) + (a.keterangan ? '<div class="muted" style="font-size:10.5px">' + esc(a.keterangan.slice(0, 60)) + '</div>' : '') + '</td>'
      + '<td>' + rp(a.jumlah) + '</td>'
      + '<td style="color:var(--red);font-weight:700">' + esc(tglIndo(a.tglDebet)) + '</td>'
      + '<td style="color:var(--red);font-weight:700">' + esc(tglIndo(a.tglKredit)) + '</td>'
      + '<td style="white-space:nowrap">'
        + '<button type="button" class="cbtn imp-tgl-cepat" data-k="' + esc(kunci) + '" data-tgl="' + esc(a.tglDebet) + '" style="width:auto;padding:0 8px">Debet</button> '
        + '<button type="button" class="cbtn imp-tgl-cepat" data-k="' + esc(kunci) + '" data-tgl="' + esc(a.tglKredit) + '" style="width:auto;padding:0 8px">Kredit</button> '
        + '<input type="date" class="imp-tgl-isi" data-k="' + esc(kunci) + '" value="' + esc(a.tglDebet) + '" style="width:150px;display:inline-block">'
      + '</td></tr>';
  });
  return h + '</tbody></table></div></div></details>';
}

/* Baris sumber yang tidak ikut terbawa. Yang disengaja dipisahkan dari yang
   perlu diperiksa, supaya daftar yang benar-benar butuh perhatian tidak
   tenggelam di antara puluhan baris penyusutan yang memang dilewati. */
function imporBlokDilewati(res) {
  var d = res.dilewati || [];
  var sumber = res.jumlahBarisSumber || 0;
  var perlu = d.filter(function(x){ return !x.sengaja; });
  var sengaja = d.filter(function(x){ return x.sengaja; });
  if (!d.length) {
    return sumber ? '<div class="imp-note" style="margin-bottom:12px"><b>Seluruh '
      + sumber + ' baris berkas terbaca.</b> Tidak ada yang dilewati.</div>' : '';
  }
  var ringkas = {};
  sengaja.forEach(function(x){ ringkas[x.sebab] = (ringkas[x.sebab] || 0) + 1; });
  var h = '<details class="imp-note' + (perlu.length ? ' imp-warn' : '') + ' imp-det"' + (perlu.length ? ' open' : '')
    + '><summary><b>' + d.length + ' dari ' + sumber + ' baris tidak ikut terbawa</b>'
    + (perlu.length ? ' &middot; <b style="color:var(--red)">' + perlu.length + ' perlu diperiksa</b>' : ' &middot; semuanya memang begitu aturannya')
    + '</summary><div class="imp-det-b">';
  if (perlu.length) {
    h += '<div class="imp-tblwrap"><table class="imp-tbl"><thead><tr>'
      + '<th>Baris</th><th>Tanggal</th><th>Akun</th><th>Debet</th><th>Kredit</th><th>Sebab</th>'
      + '</tr></thead><tbody>'
      + perlu.slice(0, 40).map(function(x){
          return '<tr><td>' + x.baris + '</td><td>' + esc(x.tanggal || '-') + '</td>'
            + '<td>' + esc(x.akun || '-') + (x.keterangan ? '<div class="muted" style="font-size:10.5px">' + esc(x.keterangan.slice(0, 50)) + '</div>' : '') + '</td>'
            + '<td>' + (x.debet ? rp(x.debet) : '-') + '</td>'
            + '<td>' + (x.kredit ? rp(x.kredit) : '-') + '</td>'
            + '<td>' + esc(x.sebab) + '</td></tr>';
        }).join('')
      + '</tbody></table></div>'
      + (perlu.length > 40 ? '<div class="muted" style="margin-top:6px">… dan ' + (perlu.length - 40) + ' lagi</div>' : '');
  }
  var kunci = Object.keys(ringkas);
  if (kunci.length) {
    h += '<div style="margin-top:' + (perlu.length ? '10px' : '0') + '">'
      + kunci.map(function(k){ return '<div><b>' + ringkas[k] + ' baris</b> &middot; ' + esc(k) + '</div>'; }).join('')
      + '</div>';
  }
  return h + '</div></details>';
}
/* Pratinjau jurnal digambar lewat satu fungsi supaya bisa digambar ulang
   setelah orang menerapkan perbaikan di blok Temuan (kantor, tanggal,
   pilar, baris dilewati) tanpa menarik dan menguraikan berkasnya lagi. */
function imporGambarJurnal(res) {
  var totalValid = res.himpunValid.length + res.salurValid.length;
  var totalInvalid = res.himpunInvalid.length + res.salurInvalid.length;
  
  /* Penjelasan cara baca jurnal cukup satu baris; rinciannya dilipat
     supaya tidak memakan ruang pratinjau setiap kali impor dibuka. */
  /* Yang dicurigai belum sesuai ditaruh PALING ATAS, sebelum penjelasan apa pun
     (pemilik, 22 Oktober 2026), lengkap dengan nomor baris Excel dan tombol Ubah. */
  var h = imporPanelPeriksa(res)
    + '<details class="imp-note imp-det"><summary>Terbaca sebagai <b>jurnal penerimaan</b>'
    + ((res.bedaDana || 0) ? ' &middot; <b style="color:var(--red)">' + res.bedaDana + ' baris</b> beda jenis dana' : '')
    + '</summary>'
    + '<div class="imp-det-b">Jenis dana diambil dari <b>akun kredit</b> di baris pasangannya '
    + '(mis. &ldquo;Penerimaan Infak Terikat - Kemanusiaan&rdquo;), '
    + 'nama donatur diambil dari uraian setelah dibuang ekor jenis dananya. '
    + 'Transaksi KLL/ULL tercatat atas nama layanannya.'
    + ((res.bedaDana || 0) ? ' Baris yang menulis jenis dana berbeda dengan akun kreditnya ditandai di tabel bawah.' : '')
    + '</div></details>';

  /* SALAH TANGGAL BISA LANGSUNG DIBETULKAN DI SINI.
     Dulu daftar ini cuma memberi tahu lalu diam. Yang harus dilakukan
     orang sesudah membacanya: menutup impor, membuka Excel, mencari
     barisnya, membetulkan, menyimpan, lalu mengunggah ulang seluruh
     berkas tiga belas ribu baris. Sekarang tanggalnya diubah di tempat,
     dan yang disimpan nanti adalah yang sudah dibetulkan. */
  /* Rekap bulanan tidak wajib (pemilik, 1 Oktober 2026), tetapi mudah
     terlewat karena kolomnya ada di atas, jauh dari pratinjau. Selama jurnal
     dianalisis tanpa rekap, tawarannya muncul di sini; begitu rekap terbaca,
     tawarannya hilang sendiri. */
  h += imporBlokTemuan(res);
  h += imporBarDuplikat([].concat(res.himpunValid || [], res.salurValid || []).filter(function(r) { return r.isDuplicate; }).length);
  if (IMPORT_MODE === 'berkas' && !window.IMPORT_REKAP_SHEETS && el('impb_rekap')) {
    h += '<div class="imp-note imp-tawar" id="imporTawarRekap"><div><b>Punya rekap bulanan?</b> Cantumkan supaya angkanya disamakan dengan rekap. <span class="muted">Boleh dilewati.</span></div>'
      + '<button type="button" class="btn btn-sm" onclick="el(\'impb_rekap\').click()">Cantumkan rekap</button></div>';
  }
  h += imporBlokDilewati(res);
  h += imporBlokRingkasan(res);
  h += '<div class="imp-stat">'
    + '<span class="imp-stat-i ok"><b>' + res.himpunValid.length + '</b> penghimpunan</span>'
    + '<span class="imp-stat-i warn"><b>' + res.salurValid.length + '</b> pentasyarufan</span>'
    + (totalInvalid ? '<span class="imp-stat-i bad"><b>' + totalInvalid + '</b> tidak valid, diabaikan</span>' : '')
    + '<span class="imp-stat-i"><b>' + totalValid + '</b> baris akan disimpan</span>'
    + '</div>';
  /* Pergerakan kas: bukan penerimaan/penyaluran, tapi menggerakkan saldo rekening. */
  var nUmp = (res.umpValid || []).length, nTrf = (res.transferValid || []).length;
  if (nUmp || nTrf) {
    var umpKeluar = (res.umpValid || []).filter(function(x){ return x.jenis === 'keluar'; }).reduce(function(a,x){ return a + (Number(x.nominal)||0); }, 0);
    var umpKembali = (res.umpValid || []).filter(function(x){ return x.jenis === 'kembali'; }).reduce(function(a,x){ return a + (Number(x.nominal)||0); }, 0);
    var trfTotal = (res.transferValid || []).reduce(function(a,x){ return a + (Number(x.nominal)||0); }, 0);
    /* Setor, tarik, dan mutasi disebut satu per satu. Sebelumnya ringkasannya
       hanya menulis "transfer antar akun", sehingga pemilik tidak bisa melihat
       bahwa setor tunainya ikut terbaca dan ikut dicatat (21 Oktober 2026). */
    var trfJenis = function(jenis, label){
      var a = (res.transferValid || []).filter(function(x){ return x.jenis === jenis; });
      if (!a.length) return '';
      var n = a.reduce(function(s,x){ return s + (Number(x.nominal)||0); }, 0);
      return '<b>' + a.length + ' ' + label + '</b> (' + rp(n) + ')';
    };
    var rinciTrf = [trfJenis('setor','setor tunai'), trfJenis('tarik','tarik tunai'), trfJenis('mutasi','mutasi dana')]
      .filter(function(x){ return x; }).join(', ');
    h += '<div class="imp-note" style="margin-bottom:12px"><b>Pergerakan kas ikut dicatat</b> (tidak dihitung sebagai penghimpunan maupun penyaluran, hanya menggerakkan saldo rekening/kas): '
      + (nUmp ? '<b>' + nUmp + '</b> uang muka program (keluar ' + rp(umpKeluar) + (umpKembali ? ', kembali ' + rp(umpKembali) : '') + ')' : '')
      + (nUmp && nTrf ? ' dan ' : '')
      + (nTrf ? '<b>' + nTrf + '</b> perpindahan uang antar akun: ' + rinciTrf : '')
      + '.'
      + '</div>';
    /* Rinciannya, bukan cuma jumlahnya: saldo akhir hanya bisa dicocokkan kalau
       orang tahu Bara ke rekening mana setiap rupiah itu dipindahkan. */
    if (nTrf) {
      h += '<details class="imp-note imp-det" open style="margin:-6px 0 12px"><summary>Rincian pergerakan kas <span class="imp-chip-s">' + nTrf + ' baris</span></summary>'
        + '<div class="imp-tblwrap"><table class="imp-tbl"><thead><tr><th>Tgl</th><th>Jenis</th><th>Dari</th><th>Ke</th><th>Jumlah</th><th>Keterangan</th></tr></thead><tbody>'
        + res.transferValid.map(function(x){
            var dari = (x.dariKas || '') + (x.dariAkun ? ' &rarr; ' + x.dariAkun : '');
            var ke = (x.keKas || '') + (x.keAkun ? ' &rarr; ' + x.keAkun : '');
            var jenis = x.jenis === 'setor' ? 'Setor tunai' : (x.jenis === 'tarik' ? 'Tarik tunai' : 'Mutasi dana');
            return '<tr' + (x.akunDikenal === false ? ' style="background:rgba(239,68,68,.08)"' : '') + '>'
              + '<td>' + esc(x.tanggal) + '</td>'
              + '<td><b>' + jenis + '</b>' + (x.akunDikenal === false ? '<div style="font-size:10.5px;color:var(--red);font-weight:700">Rekening tujuan belum terdaftar</div>' : '') + '</td>'
              + '<td class="muted">' + esc(dari || '-') + '</td>'
              + '<td class="muted">' + esc(ke || '-') + '</td>'
              + '<td class="jnum" style="font-weight:600">' + rp(x.nominal) + '</td>'
              + '<td class="muted">' + esc(x.keterangan || '-') + '</td></tr>';
          }).join('')
        + '</tbody></table></div></details>';
    }
  }
  /* Rekening yang disebut jurnal tetapi belum ada di daftar rekening:
     uangnya tetap masuk, tetapi tidak menempel ke rekening manapun. */
  if (res.akunTakDikenal) {
    var _asing = res.akunAsing || [];
    h += '<div class="imp-note imp-warn" style="margin-bottom:12px"><b>' + res.akunTakDikenal + ' baris memakai rekening yang belum terdaftar.</b> '
      + (_asing.length ? 'Daftarkan dulu di Pengaturan &rarr; No. Rekening supaya saldonya masuk ke rekening yang benar:<div style="margin-top:6px">'
          + _asing.map(function(x){ return '<span class="badge amber" style="margin:2px 4px 2px 0">' + esc(x) + '</span>'; }).join('') + '</div>'
        : 'Saldonya akan masuk ke akun "tidak terdaftar".')
      + '</div>';
  }
  /* Baris penerimaan yang tidak menyebut rekening tujuan. Angkanya tetap
     dicatat, tapi saldo rekening hanya cocok bila pemilik memilih rekening
     bawaan di pengaturan impor di bawah pratinjau. */
  var tanpaRek = (res.himpunValid || []).filter(function(r){ return !r.bank && !r.rekeningId && !r.kasNama; });
  if (tanpaRek.length) {
    var nilaiTanpaRek = tanpaRek.reduce(function(a, r){ return a + (Number(r.jumlah) || 0); }, 0);
    h += '<div class="imp-note imp-warn" style="margin-bottom:12px"><b>' + tanpaRek.length + ' baris tanpa rekening tujuan</b> (' + rp(nilaiTanpaRek) + '). '
      + 'Uangnya tetap dicatat, tetapi saldo rekening hanya akan cocok bila Anda memilih rekening bawaan di pengaturan impor di bawah pratinjau. '
      + 'Kalau memang kas, biarkan; kalau masuk bank, pilih rekeningnya.</div>';
  }
    
  h += '<h4 class="imp-h4 ok">Penghimpunan (Penerimaan) <span>' + res.himpunValid.length + ' baris</span></h4>';
  if (res.himpunValid.length === 0) {
    h += '<div class="muted" style="padding:8px;font-size:12px">Tidak ada data penghimpunan.</div>';
  } else {
    /* Rekening tujuan dan nama fundraising jadi kolom sendiri. Tanpa kolom
       rekening, saldo akhir tidak bisa dicocokkan, dan salah saldo baru
       ketahuan saat tutup buku. */
    h += '<div class="imp-tblwrap"><table class="imp-tbl"><thead><tr>' +
      '<th>Tgl</th><th>Donatur</th><th>Jenis / Pilar</th><th>Akun Kredit</th><th>Rekening</th><th>Jumlah</th><th>Metode</th><th>FR</th>' +
      '</tr></thead><tbody>';
    res.himpunValid.forEach(function(r, idx) {
      if (r._batal) return;
      var dupWarn = r.isDuplicate ? '<div style="margin-top:4px"><label style="display:inline-flex;align-items:center;gap:6px;font-size:10.5px;color:var(--red);cursor:pointer;font-weight:700"><input type="checkbox" class="import-dup-chk" data-type="himpun" data-idx="' + idx + '" style="width:14px;height:14px;cursor:pointer;accent-color:var(--red)"> Transaksi serupa sudah ada, centang bila tetap ingin disimpan</label></div>' : '';
      var frWarn = r._frBerubah ? '<div style="margin-top:4px;font-size:10.5px;color:var(--blue);font-weight:700">FR berubah: ' + esc(cleanFR(r._frLama)) + ' → ' + esc(cleanFR(r.fundraising)) + ' (baris lama diperbarui)</div>' : '';
      var rowBg = r.isDuplicate ? ' style="background:rgba(239,68,68,0.08);color:var(--red)"' : (r._frBerubah ? ' style="background:rgba(59,130,246,0.08)"' : '');
      var bedaWarn = r.bedaDana ? '<div style="margin-top:3px;font-size:10.5px;color:var(--amber);font-weight:700">Uraian menyebut jenis dana lain, mengikuti akun kredit</div>' : '';
      if (r._lewati) { rowBg = ' style="opacity:.45"'; bedaWarn += '<div style="margin-top:3px;font-size:10.5px;font-weight:700">Dilewati, tidak ikut disimpan</div>'; }
      h += '<tr' + rowBg + '>' +
        '<td>' + esc(r.tanggal) + '</td>' +
        '<td><b>' + esc(r.namaDonatur) + '</b>' + dupWarn + frWarn + bedaWarn + '</td>' +
        '<td>' + esc(r.subJenis + (r.pilar ? ' / ' + r.pilar : '') + (r.program ? ' · ' + r.program : '')) + '</td>' +
        '<td class="muted">' + esc(r.akunKredit || '-') + '</td>' +
        '<td class="muted">' + esc(r.bank || '-') + '</td>' +
        '<td class="jnum" style="font-weight:600;color:' + (r.isDuplicate ? 'var(--red)' : 'var(--green)') + '">' + rp(r.jumlah) + '</td>' +
        '<td>' + esc(r.metode) + '</td>' +
        '<td class="muted">' + esc(cleanFR(r.fundraising)) + '</td>' +
        '</tr>';
    });
    h += '</tbody></table></div>';
  }
  
  h += '<h4 class="imp-h4 warn">Pentasyarufan (Penyaluran / Operasional) <span>' + res.salurValid.length + ' baris</span></h4>';
  if (res.salurValid.length === 0) {
    h += '<div class="muted" style="padding:8px;font-size:12px">Tidak ada data pentasyarufan.</div>';
  } else {
    h += '<div class="imp-tblwrap"><table class="imp-tbl"><thead><tr>' +
      '<th>Tgl</th><th>Penerima</th><th>Program</th><th>Jumlah</th><th>Metode</th><th>FR</th>' +
      '</tr></thead><tbody>';
    res.salurValid.forEach(function(r, idx) {
      if (r._batal) return;
      var dupWarn = r.isDuplicate ? '<div style="margin-top:4px"><label style="display:inline-flex;align-items:center;gap:6px;font-size:10.5px;color:var(--red);cursor:pointer;font-weight:700"><input type="checkbox" class="import-dup-chk" data-type="salur" data-idx="' + idx + '" style="width:14px;height:14px;cursor:pointer;accent-color:var(--red)"> Transaksi serupa sudah ada, centang bila tetap ingin disimpan</label></div>' : '';
      var frWarn = r._frBerubah ? '<div style="margin-top:4px;font-size:10.5px;color:var(--blue);font-weight:700">FR berubah: ' + esc(cleanFR(r._frLama)) + ' → ' + esc(cleanFR(r.fundraising)) + ' (baris lama diperbarui)</div>' : '';
      var rowBg = r.isDuplicate ? ' style="background:rgba(239,68,68,0.08);color:var(--red)"' : (r._frBerubah ? ' style="background:rgba(59,130,246,0.08)"' : '');
      if (r._lewati) { rowBg = ' style="opacity:.45"'; dupWarn += '<div style="margin-top:3px;font-size:10.5px;font-weight:700">Dilewati, tidak ikut disimpan</div>'; }
      h += '<tr' + rowBg + '>' +
        '<td>' + esc(r.tanggal) + '</td>' +
        '<td><b>' + esc(r.namaPenerima) + '</b>' + dupWarn + frWarn + '</td>' +
        '<td>' + esc(r.program) + '</td>' +
        '<td style="font-weight:600;color:' + (r.isDuplicate ? 'var(--red)' : 'var(--amber)') + '">' + rp(r.jumlah) + '</td>' +
        '<td>' + esc(r.metode) + '</td>' +
        '<td class="muted">' + esc(cleanFR(r.fundraising)) + '</td>' +
        '</tr>';
    });
    h += '</tbody></table></div>';
  }
  
  el('importSimpanBtn').classList.remove('hidden');
  /* "Data Jurnal" disembunyikan di HP: di lebar 390 tiga tombol berlabel
     lengkap butuh 355 px dari 300 px yang ada, dan Simpan turun sendirian. */
  el('importSimpanBtn').innerHTML = window.IMPORT_KONFIRM_SIMPAN ? 'Tetap simpan' : 'Simpan<span class="imp-panjang">&nbsp;Data Jurnal</span>';
  el('importPreview').innerHTML = h;
  imporPasangPerbaikanTanggal();
  imporPasangTemuan();
  imporPasangPeriksa();
  var lipat = el('imporLainBlok');
  if (lipat) lipat.addEventListener('toggle', function(){ IMPOR_LAIN_BUKA = lipat.open; });
  imporPerbaruiKaki();
  /* Centang "tetap simpan" untuk transaksi serupa disimpan di objek barisnya,
     supaya tidak hilang setiap kali pratinjau digambar ulang. */
  var petaDup = { himpun: window.IMPORT_TEMP_HIMPUN_ROWS || [], salur: window.IMPORT_TEMP_SALUR_ROWS || [] };
  document.querySelectorAll('input.import-dup-chk').forEach(function(c){
    var r = (petaDup[c.getAttribute('data-type')] || [])[Number(c.getAttribute('data-idx'))];
    if (!r) return;
    c.checked = !!r._tetapSimpan;
    c.onchange = function(){ r._tetapSimpan = c.checked; };
  });
}

/* ---- Temuan: hal yang perlu diputuskan sebelum menyimpan ----------------

   Daftarnya dibuat server (_temuanJurnal di _engine.js) lengkap dengan
   alamat baris dan usulan. Di sini orang memilih: terapkan usulan, pilih
   sendiri, atau biarkan. Yang diubah objek barisnya SENDIRI di
   window.IMPORT_TEMP_*_ROWS, alasannya sama dengan perbaikan tanggal: yang
   dikirim ke server saat menyimpan adalah objek itu, bukan potretnya. */
function imporPetaBaris() {
  return { himpun: window.IMPORT_TEMP_HIMPUN_ROWS || [], salur: window.IMPORT_TEMP_SALUR_ROWS || [],
           ump: window.IMPORT_TEMP_UMP_ROWS || [], transfer: window.IMPORT_TEMP_TRANSFER_ROWS || [] };
}
function imporPasangKantor(r, kumpulan, u) {
  var label = u.tipe + ' ' + u.nama;
  if (kumpulan === 'himpun') {
    r.layananId = u.layananId;
    r.namaDonatur = label;
    r.tipeDonatur = u.tipe === 'ULL' ? 'Unit Layanan (ULL)' : 'Kantor Layanan (KLL)';
    /* Fundraising dibaca dari kolom F jurnal. Nama kantor BUKAN fundraising,
       jadi tidak boleh menimpa nilai yang sudah ada (termasuk "Kantor" yang
       berarti Lazismu Daerah). */
    if (!r.fundraising) r.fundraising = label;
  } else if (kumpulan === 'salur') {
    if (!r.fundraising || r.fundraising === r.namaPenerima || /^(KLL|ULL)\s/i.test(r.fundraising)) r.fundraising = label;
    r.namaPenerima = label;
  } else if (kumpulan === 'ump') {
    r.layanan = label;
  }
}
/* "Bukan kantor, masuk Daerah": tanda KLL/ULL dibuang dari namanya.
   "KLL Kota Yogyakarta" jadi "Kota Yogyakarta", milik Penghimpunan Daerah. */
function imporJadikanDaerah(r, kumpulan) {
  var buang = function(x){ return String(x || '').replace(/^(KLL|ULL|KL|UL)\s+/i, '').trim(); };
  if (kumpulan === 'himpun') {
    r.layananId = '';
    r.tipeDonatur = 'Perorangan';
    r.namaDonatur = buang(r.namaDonatur);
    if (!r.fundraising) r.fundraising = r.namaDonatur;
  } else if (kumpulan === 'salur') {
    r.namaPenerima = buang(r.namaPenerima) || 'Lazismu Daerah Bantul';
    if (/^(KLL|ULL)\s/i.test(String(r.fundraising || ''))) r.fundraising = '';
  }
}
/* Menerapkan satu keputusan ke baris-barisnya. Mengembalikan jumlah baris
   yang berubah. u: usulan server atau pilihan orang. */
/* Jejak perubahan tiap temuan, supaya keputusan bisa dibatalkan ("Ubah")
   dan pilihan massal bisa menimpa atau mempertahankan pilihan sendiri
   (permintaan pemilik 2 Oktober 2026). Yang dicatat per kolom: nilai
   sebelum dan sesudah. Saat dibatalkan, kolom hanya dikembalikan kalau
   nilainya masih buatan temuan itu, sehingga dua temuan yang menyentuh
   baris yang sama (kantor dan pilar) tidak saling menghapus. */
var IMPOR_JEJAK = {};
function imporUbahBaris(t, u, peta) {
  peta = peta || imporPetaBaris();
  var jejak = { ubah: [], tambah: [] };
  /* typeof: tools/test_samakan_rekap.js mengambil fungsi ini sendirian. */
  if (t && t.id && typeof IMPOR_JEJAK !== 'undefined') IMPOR_JEJAK[t.id] = jejak;
  var catat = function(r, ubah){
    var lama = {}; Object.keys(r).forEach(function(k){ lama[k] = r[k]; });
    ubah();
    var kunci = {};
    Object.keys(lama).concat(Object.keys(r)).forEach(function(k){ if (lama[k] !== r[k]) kunci[k] = 1; });
    Object.keys(kunci).forEach(function(k){
      jejak.ubah.push({ r: r, k: k, ada: Object.prototype.hasOwnProperty.call(lama, k), sebelum: lama[k], sesudah: r[k] });
    });
  };
  var n = 0;
  /* Usulan dari "Samakan dengan Rekap": perubahan per baris (tiap baris bisa
     berbeda, misalnya tanggalnya masing-masing) dan baris baru yang hanya
     ada di rekap. Baris baru disalin, bukan dipakai bersama, supaya
     mengubahnya nanti tidak ikut mengubah usulannya. */
  if (u.perBaris || u.tambah) {
    (u.perBaris || []).forEach(function(x){
      var r = (peta[x.kumpulan] || [])[x.idx];
      if (!r) return;
      catat(r, function(){ Object.keys(x.ubah || {}).forEach(function(k){ r[k] = x.ubah[k]; }); });
      n++;
    });
    (u.tambah || []).forEach(function(x){
      var arr = peta[x.kumpulan];
      if (!arr) return;
      var baru = {};
      Object.keys(x.baris || {}).forEach(function(k){ baru[k] = x.baris[k]; });
      arr.push(baru);
      jejak.tambah.push(baru);
      n++;
    });
    return n;
  }
  (t.baris || []).forEach(function(b, i){
    var r = (peta[b.kumpulan] || [])[b.idx];
    if (!r) return;
    catat(r, function(){
      if (u.tanggal) { r.tanggal = u.tanggal; r.tglBeda = null; }
      if (u.pilar) r.pilar = u.pilar;
      if (u.lewati) r._lewati = true;
      if (u.lewatiKecualiPertama && i > 0) r._lewati = true;
      if (u.layananId) imporPasangKantor(r, b.kumpulan, u);
      if (u.daerah) imporJadikanDaerah(r, b.kumpulan);
    });
    n++;
  });
  return n;
}
/* Baris tambahan dari rekap tidak dibuang dari daftar saat dibatalkan,
   cukup ditandai: usulan temuan lain menunjuk baris lewat nomor urutnya, dan
   membuang satu baris akan menggeser nomor baris sesudahnya. */
function imporBatalkanTemuan(t) {
  var j = IMPOR_JEJAK[t.id];
  if (j) {
    j.ubah.slice().reverse().forEach(function(c){
      if (c.r[c.k] !== c.sesudah) return;
      if (c.ada) c.r[c.k] = c.sebelum; else delete c.r[c.k];
    });
    j.tambah.forEach(function(r){ r._batal = true; r._lewati = true; });
    delete IMPOR_JEJAK[t.id];
  }
  t.status = ''; t.statusTeks = ''; t.oleh = '';
  window.IMPORT_KONFIRM_SIMPAN = false;
}
function imporTombolTemuan(t) {
  var u = t.usulan || {};
  if (t.jenis === 'rekeningTakDikenal') return '<span class="muted">Daftarkan/cocokkan rekening dulu; baris transfer belum aman disimpan.</span>';
  var tb = function(aksi, teks, utama){ return '<button type="button" class="btn btn-mini' + (utama ? ' btn-primary' : ' imp-aksi-2') + ' imp-temu-aksi" data-t="' + esc(t.id) + '" data-aksi="' + aksi + '">' + esc(teks) + '</button>'; };
  switch (t.jenis) {
    case 'rekapKantor': case 'rekapDana': case 'rekapJumlah': case 'rekapTanggal':
      return tb('terap', 'Samakan dengan rekap', true) + tb('biar', 'Ikut jurnal');
    case 'rekapHanyaJurnal':
      return tb('terap', 'Lewati (ikut rekap)', true) + tb('biar', 'Tetap simpan');
    case 'rekapHanyaRekap':
      return tb('terap', 'Tambahkan dari rekap', true) + tb('biar', 'Jangan tambahkan');
    case 'rekapRancu':
      return tb('terap', 'Ikut rekap', true) + tb('biar', 'Ikut jurnal');
    case 'luarBulan':
      return (u.tanggal ? tb('terap', 'Pakai ' + tglIndo(u.tanggal), true) : '') + tb('biar', 'Biarkan ' + tglIndo((t.baris[0] || {}).tanggal || ''));
    case 'kantorTanpaAwalan':
      return tb('terap', 'Jadikan ' + u.label, true) + tb('biar', 'Biarkan di Daerah');
    case 'kantorTakTerdaftar':
      return '<select class="imp-temu-pilih" data-t="' + esc(t.id) + '">'
        + '<option value="">Pilih kantor yang dimaksud...</option>'
        + (t.pilihan || []).map(function(p){ return '<option value="' + esc(p.id) + '"' + (u.layananId === p.id ? ' selected' : '') + '>' + esc(p.label) + '</option>'; }).join('')
        + '</select>' + tb('pilih', 'Terapkan', true) + tb('biar', 'Biarkan apa adanya');
    case 'pilarTakCocok':
      return tb('terap', 'Ubah ke ' + u.pilar, true) + tb('biar', 'Biarkan');
    case 'nominalKecil':
      return tb('terap', 'Lewati baris ini', true) + tb('biar', 'Tetap simpan');
    case 'dobelDalamBerkas':
      return tb('terap', 'Simpan satu saja', true) + tb('biar', 'Semua memang berbeda');
    default:
      return tb('biar', 'Sudah saya periksa', true);
  }
}
function imporKartuTemuan(t) {
  var baris = (t.baris || []).slice(0, 6).map(function(b){
    return '<div class="imp-temu-r">' + esc(tglIndo(b.tanggal)) + ' &middot; ' + rp(b.jumlah)
      + ' &middot; ' + esc(b.keterangan || b.nama || '') + '</div>';
  }).join('') + ((t.baris || []).length > 6 ? '<div class="imp-temu-r">dan ' + (t.baris.length - 6) + ' baris lagi</div>' : '');
  var aksi = t.status
    ? '<div class="imp-temu-status' + (t.status === 'diterapkan' ? ' terap' : '') + '">'
      + '<span>' + esc(t.statusTeks || (t.status === 'diterapkan' ? 'Diterapkan' : 'Dibiarkan')) + '</span>'
      + (t.oleh === 'massal' ? '<span class="imp-temu-oleh">massal</span>' : '')
      + '<button type="button" class="btn btn-mini imp-aksi-2 imp-temu-ubah" data-t="' + esc(t.id) + '">Ubah</button></div>'
    : '<div class="imp-temu-baris">' + imporTombolTemuan(t) + '</div>';
  return '<div class="imp-temu' + (t.status ? ' selesai' : t.tingkat === 'perlu' ? ' perlu' : '') + '" data-t="' + esc(t.id) + '">'
    + '<div class="imp-temu-j">' + esc(t.judul) + '</div>'
    + '<div class="imp-temu-p">' + esc(t.pesan) + '</div>'
    + baris + aksi + '</div>';
}
/* ---- Fokus pemeriksaan (pemilik, 2 Oktober 2026) -------------------------

   "Kalau tidak mencantumkan rekap, pembacaan langsung fokus ke tanggal dan
   nama KLL atau ULL yang rancu atau belum sesuai, dan itu prioritasnya.
   Kalau ada file rekapan, fokus perbandingan antara keduanya."

   Dulu semua temuan berderet dalam satu kotak merah muda dengan urutan
   pembuatannya, jadi temuan tanggal dan kantor bercampur dengan pilar,
   nominal kecil, dan baris kembar. Sekarang temuan dikelompokkan, dan yang
   tampil di depan bergantung ada tidaknya rekap. Yang di luar fokus tetap
   ada (dilipat), dan tetap dihitung saat menyimpan: tidak ada temuan yang
   hilang hanya karena tidak sedang difokuskan. */
function imporKelompok(t) {
  if (String(t.id).charAt(0) === 'r') {
    switch (t.jenis) {
      case 'rekapRingkas': return 'ringkas';
      case 'rekapKantor': case 'rekapRancu': case 'kantorTakTerdaftar': return 'rKantor';
      case 'rekapJumlah': return 'rJumlah';
      case 'rekapDana': return 'rDana';
      case 'rekapHanyaRekap': return 'rRekap';
      case 'rekapHanyaJurnal': return 'rJurnal';
      case 'rekapTanggal': return 'rTanggal';
      default: return 'rCatatan';
    }
  }
  if (t.jenis === 'luarBulan') return 'tanggal';
  if (t.jenis === 'kantorTanpaAwalan' || t.jenis === 'kantorTakTerdaftar') return 'kantor';
  if (t.jenis === 'berkasTakLengkap' || t.jenis === 'jenisBerkas') return 'berkas';
  return 'lain';
}
var IMPOR_KEL_JUDUL = {
  berkas: 'Jenis dan kelengkapan berkas', tanggal: 'Tanggal', kantor: 'Nama KLL / ULL', lain: 'Pemeriksaan lain',
  rKantor: 'Beda kantor', rJumlah: 'Beda nominal', rDana: 'Beda jenis dana atau pilar', rRekap: 'Hanya ada di rekap',
  rJurnal: 'Hanya ada di jurnal', rTanggal: 'Beda tanggal', rCatatan: 'Catatan perbandingan'
};
function imporBelum(arr) { return (arr || []).filter(function(t){ return t.tingkat === 'perlu' && !t.status; }).length; }
function imporKelompokkan(res) {
  var kel = {};
  ((res && res.temuan) || []).forEach(function(t){ var k = imporKelompok(t); (kel[k] = kel[k] || []).push(t); });
  return kel;
}
/* Satu bagian bertajuk: judul, jumlah yang belum diputuskan, lalu kartunya. */
function imporBagian(kunci, daftar, ket, tambahan, kosong) {
  daftar = daftar || [];
  var n = imporBelum(daftar) + (kunci === 'tanggal' ? imporAnomTanggal() : 0);
  var ada = daftar.length || tambahan;
  var tanda = n ? '<span class="imp-kel-n">' + n + ' belum diputuskan</span>'
    : ada ? '<span class="imp-kel-n beres">Beres</span>' : '<span class="imp-kel-n beres">Tidak ada masalah</span>';
  return '<section class="imp-kel" data-kel="' + kunci + '"><div class="imp-kel-h"><span class="imp-kel-j">' + esc(IMPOR_KEL_JUDUL[kunci] || kunci) + '</span>' + tanda
    + (ket ? '<span class="imp-kel-k">' + esc(ket) + '</span>' : '') + '</div>'
    + (ada ? daftar.map(imporKartuTemuan).join('') + (tambahan || '') : (kosong ? '<div class="imp-kel-kosong">' + esc(kosong) + '</div>' : ''))
    + '</section>';
}
/* ---- Panel "Perlu diperiksa" di paling atas (pemilik, 22 Oktober 2026) ------
   "Kalau ada yang dicurigai belum sesuai tampilkan di bagian paling atas agar
   saya mudah mendeteksi dan juga bisa langsung mengubahnya manual."

   Dulu yang dicurigai tersebar: kartu temuan di fokus, "Pemeriksaan lain" yang
   terlipat, penanda kuning kecil di tabel, tabel tanggal. Kaki jendela hanya
   berkata "3 temuan belum diputuskan" tanpa menunjukkan letaknya. Sekarang semua
   baris yang disebut temuan (kecuali perbandingan rekap, yang punya bagian
   sendiri) dikumpulkan satu daftar di atas pratinjau, lengkap dengan nomor baris
   di Excel dan alasannya, dan tiap baris bisa diubah di tempat.

   Dua fungsi di bawah sengaja berdiri sendiri (tanpa menyentuh layar), supaya
   bisa diuji langsung. */
var IMPOR_PERIKSA_EDIT = '';
function imporKumpulCurigai(res, peta) {
  var peta2 = peta || {};
  var peta3 = {}, urut = [], umum = [];
  var layak = function(r) { return r && !r._lewati && !r._batal && !r._diperiksa && !r.isDuplicate; };
  var tambah = function(k, i, alasan, id, berat, anomali) {
    var r = (peta2[k] || [])[i];
    if (!layak(r)) return;
    var kunci = k + ':' + i;
    var it = peta3[kunci];
    if (!it) { it = peta3[kunci] = { kumpulan: k, idx: i, baris: r, alasan: [], temuan: [], berat: false, anomali: null }; urut.push(it); }
    if (alasan && it.alasan.indexOf(alasan) < 0) it.alasan.push(alasan);
    if (id && it.temuan.indexOf(id) < 0) it.temuan.push(id);
    if (berat) it.berat = true;
    if (anomali) it.anomali = anomali;
  };
  ((res && res.temuan) || []).forEach(function(t) {
    if (t.status || /^rekap/.test(String(t.jenis)) || String(t.id).charAt(0) === 'r') return;
    if (t.tingkat !== 'perlu' && t.tingkat !== 'info') return;
    if (!(t.baris || []).length) { if (t.tingkat === 'perlu') umum.push(t); return; }
    t.baris.forEach(function(b) { tambah(b.kumpulan, b.idx, t.judul, t.id, t.tingkat === 'perlu', null); });
  });
  ((res && res.anomaliTanggal) || []).forEach(function(a) {
    if (a.beres) return;
    tambah(a.kumpulan, a.idx, a.takTerbaca ? 'Tanggal tidak terbaca' : 'Tanggal debet dan kredit berbeda', null, true, a);
  });
  (peta2.himpun || []).forEach(function(r, i) {
    if (r && r.bedaDana) tambah('himpun', i, 'Uraian menyebut jenis dana lain, mengikuti akun kredit', null, false, null);
  });
  urut.sort(function(a, b) { return (b.berat ? 1 : 0) - (a.berat ? 1 : 0) || a.idx - b.idx; });
  return { baris: urut, umum: umum };
}
/* Menerapkan ubahan manual ke satu baris. SEMUA ATAU TIDAK SAMA SEKALI: bila satu
   isian tidak sah, tidak ada yang diubah dan alasannya ada di item.galat. Isian
   yang tidak dikirim tidak disentuh. Mengembalikan true bila diterapkan. */
function imporTerapkanManual(item, nilai, peta, res) {
  nilai = nilai || {};
  var k = item.kumpulan;
  var r = ((peta || {})[k] || [])[item.idx];
  item.galat = [];
  if (!r) { item.galat.push('Baris tidak ditemukan.'); return false; }
  var ada = function(n) { return Object.prototype.hasOwnProperty.call(nilai, n); };
  var salah = function(t) { item.galat.push(t); };
  var ubah = {};

  if (ada('tanggal')) {
    var tg = String(nilai.tanggal == null ? '' : nilai.tanggal).trim();
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tg);
    var sahTg = false;
    if (m) {
      var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      var dt = new Date(Date.UTC(y, mo - 1, d));
      sahTg = y >= 1900 && y <= 2200 && dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
    }
    if (sahTg) ubah.tanggal = tg; else salah('Tanggal tidak sah. Pakai bentuk tahun-bulan-tanggal, misalnya 2026-10-12.');
  }
  var kolomNama = k === 'himpun' ? 'namaDonatur' : k === 'salur' ? 'namaPenerima' : k === 'ump' ? 'layanan' : '';
  if (ada('nama') && kolomNama) {
    var nm = String(nilai.nama == null ? '' : nilai.nama).replace(/\s+/g, ' ').trim();
    if (!nm) salah('Nama tidak boleh kosong.');
    else if (nm.length > 120) salah('Nama terlalu panjang (maksimal 120 huruf).');
    else ubah[kolomNama] = nm;
  }
  var kolomJml = (k === 'ump' || k === 'transfer') ? 'nominal' : 'jumlah';
  if (ada('jumlah')) {
    var jm = typeof nilai.jumlah === 'number' ? nilai.jumlah : Number(String(nilai.jumlah == null ? '' : nilai.jumlah).replace(/[^\d]/g, ''));
    if (!isFinite(jm) || jm <= 0 || jm > 100000000000) salah('Jumlah harus lebih dari nol.');
    else ubah[kolomJml] = Math.round(jm);
  }
  if (k === 'himpun' && (ada('jenisDana') || ada('subJenis') || ada('pilar'))) {
    var jd = ada('jenisDana') ? String(nilai.jenisDana) : String(r.jenisDana || '');
    if (JENIS_TOP.indexOf(jd) < 0) {
      salah('Jenis dana tidak dikenal.');
    } else {
      var daftarSub = SUBJENIS[jd] || [];
      var sj = ada('subJenis') ? String(nilai.subJenis) : String(r.subJenis || '');
      if (daftarSub.indexOf(sj) < 0) {
        if (ada('subJenis')) salah('Sub jenis tidak cocok dengan jenis dana ' + jd + '.');
        else sj = daftarSub[0] || '';
      }
      var terikat = /terikat/i.test(sj);
      var pl = ada('pilar') ? String(nilai.pilar == null ? '' : nilai.pilar) : String(r.pilar || '');
      if (!terikat) pl = '';
      else if (ada('pilar') && pl && KATEGORI_TERIKAT.indexOf(pl) < 0 && PILAR.indexOf(pl) < 0 && pl !== r.pilar) salah('Pilar tidak dikenal.');
      ubah.jenisDana = jd; ubah.subJenis = sj; ubah.pilar = pl;
    }
  }
  /* Kantor: dipindah dengan fungsi yang sama dengan kartu temuan, jadi
     layananId, tipe donatur, dan nama ikut benar. Mengetik "KLL ..." di kolom
     nama saja tidak cukup: tipe donaturnya tetap Perorangan dan transaksinya
     tetap terhitung Daerah. */
  var kantorPilih = null;
  if (ada('kantor') && String(nilai.kantor == null ? '' : nilai.kantor) !== '' && k !== 'transfer') {
    if (nilai.kantor === '__DAERAH__') kantorPilih = { daerah: true };
    else {
      var kk = ((res && res.daftarKantor) || []).filter(function(x) { return x.id === nilai.kantor; })[0];
      if (!kk) salah('Kantor tidak ditemukan di daftar Layanan.');
      else kantorPilih = { layananId: kk.id, tipe: kk.tipe, nama: kk.nama };
    }
  }
  if (item.galat.length) return false;

  var diubah = Object.keys(ubah).length > 0 || !!kantorPilih;
  if (kantorPilih) {
    if (kantorPilih.daerah) imporJadikanDaerah(r, k); else imporPasangKantor(r, k, kantorPilih);
  }
  Object.keys(ubah).forEach(function(n) { r[n] = ubah[n]; });
  if (ubah.tanggal) {
    r.tglBeda = null;
    if (item.anomali) { item.anomali.beres = true; item.anomali.tglBaru = ubah.tanggal; }
  }
  if (r.bedaDana) r.bedaDana = false;
  /* Baris beranomali tanggal baru dianggap diperiksa setelah tanggalnya dipilih. */
  if (!item.anomali || item.anomali.beres) r._diperiksa = true;

  (item.temuan || []).forEach(function(id) {
    var t = ((res && res.temuan) || []).filter(function(x) { return x.id === id; })[0];
    if (!t || t.status) return;
    if (diubah) t._manual = true;
    var semua = (t.baris || []).length > 0 && t.baris.every(function(b) {
      var rr = ((peta || {})[b.kumpulan] || [])[b.idx];
      return !rr || rr._diperiksa || rr._lewati || rr._batal;
    });
    if (semua) {
      t.oleh = 'sendiri';
      t.status = t._manual ? 'diterapkan' : 'dibiarkan';
      t.statusTeks = t._manual ? 'Diperiksa dan diubah manual' : 'Diperiksa, dibiarkan apa adanya';
    }
  });
  return true;
}
function imporPeriksaNama(it) {
  var r = it.baris;
  return it.kumpulan === 'himpun' ? r.namaDonatur : it.kumpulan === 'salur' ? r.namaPenerima : it.kumpulan === 'ump' ? r.layanan
    : (r.jenis === 'setor' ? 'Setor tunai' : r.jenis === 'tarik' ? 'Tarik tunai' : 'Mutasi dana');
}
function imporPeriksaJenis(it) {
  var r = it.baris;
  if (it.kumpulan === 'himpun') return String(r.subJenis || r.jenisDana || '') + (r.pilar ? ' / ' + r.pilar : '');
  if (it.kumpulan === 'salur') return String(r.program || r.ashnaf || '');
  if (it.kumpulan === 'ump') return r.jenis === 'kembali' ? 'Uang muka kembali' : 'Uang muka keluar';
  return String(r.keterangan || '').slice(0, 40);
}
function imporPeriksaJumlah(it) {
  var r = it.baris;
  return r.jumlah != null ? r.jumlah : r.nominal;
}
function imporPilihanPk(daftar, val, kosong) {
  var h = kosong ? '<option value="">' + esc(kosong) + '</option>' : '';
  daftar.forEach(function(o) { h += '<option value="' + esc(o) + '"' + (String(o) === String(val) ? ' selected' : '') + '>' + esc(o) + '</option>'; });
  return h;
}
function imporPilarPk(val) {
  var u = [];
  KATEGORI_TERIKAT.concat(PILAR, val ? [val] : []).forEach(function(x) { if (x && u.indexOf(x) < 0) u.push(x); });
  return u;
}
function imporFormPeriksa(it) {
  var r = it.baris, k = it.kumpulan;
  var f = function(id, label, isi, kelas) {
    return '<label class="imp-pk-f' + (kelas ? ' ' + kelas : '') + '"' + (id ? ' id="' + id + '"' : '') + '><span>' + label + '</span>' + isi + '</label>';
  };
  var h = '<tr class="imp-periksa-form"><td colspan="7"><div class="imp-pk-grid">';
  h += f('', 'Tanggal', '<input type="date" id="pk_tgl" value="' + esc(String(r.tanggal || '').slice(0, 10)) + '">');
  if (k !== 'transfer') h += f('', 'Nama', '<input id="pk_nama" maxlength="120" data-awal="' + esc(imporPeriksaNama(it)) + '" value="' + esc(imporPeriksaNama(it)) + '">', 'lebar');
  var daftarKantor = (window.IMPORT_TEMP_RES && window.IMPORT_TEMP_RES.daftarKantor) || [];
  if (k !== 'transfer' && daftarKantor.length) {
    h += f('', 'Pindah ke kantor', '<select id="pk_kantor"><option value="">(tidak diubah)</option>'
      + '<option value="__DAERAH__">Daerah (bukan kantor)</option>'
      + daftarKantor.map(function(x) { return '<option value="' + esc(x.id) + '">' + esc(x.label) + '</option>'; }).join('') + '</select>', 'lebar');
  }
  h += f('', 'Jumlah (Rp)', '<input id="pk_jml" inputmode="numeric" value="' + esc(String(Math.round(Number(imporPeriksaJumlah(it)) || 0))) + '">');
  if (k === 'himpun') {
    var jd = JENIS_TOP.indexOf(r.jenisDana) >= 0 ? r.jenisDana : 'Infak';
    var sub = SUBJENIS[jd] || [];
    var sj = sub.indexOf(r.subJenis) >= 0 ? r.subJenis : sub[0];
    h += f('', 'Jenis dana', '<select id="pk_jenis" onchange="imporPeriksaJenisBerubah()">' + imporPilihanPk(JENIS_TOP, jd) + '</select>');
    h += f('pk_sub_w', 'Sub jenis', '<select id="pk_sub" onchange="imporPeriksaSubBerubah()">' + imporPilihanPk(sub, sj) + '</select>');
    h += f('pk_pilar_w', 'Pilar', '<select id="pk_pilar">' + imporPilihanPk(imporPilarPk(r.pilar), r.pilar, '(tanpa pilar)') + '</select>',
      /terikat/i.test(sj) ? '' : 'sembunyi');
  }
  h += '</div>';
  if (it.anomali) h += '<div class="imp-pk-hint">Tanggal debet ' + esc(it.anomali.tglDebet) + ', kredit ' + esc(it.anomali.tglKredit) + '. Pilih tanggal yang benar lalu simpan.</div>';
  h += '<div class="imp-pk-aksi"><button type="button" class="btn btn-mini btn-primary imp-periksa-simpan" data-k="' + esc(it.kumpulan + ':' + it.idx) + '">Simpan perubahan</button>'
    + '<button type="button" class="btn btn-mini imp-aksi-2 imp-periksa-batal">Batal</button></div></td></tr>';
  return h;
}
function imporPanelPeriksa(res) {
  if (!res) return '';
  var peta = imporPetaBaris();
  var kum = imporKumpulCurigai(res, peta);
  var n = kum.baris.length + kum.umum.length;
  var sudah = 0;
  ['himpun', 'salur', 'ump', 'transfer'].forEach(function(kk) { (peta[kk] || []).forEach(function(r) { if (r && r._diperiksa) sudah++; }); });
  if (!n) return sudah ? '<div class="imp-periksa beres" id="imporPeriksa"><b>Semua baris yang dicurigai sudah diperiksa.</b> ' + sudah + ' baris dicek atau diubah manual.</div>' : '';
  var BATAS = 40;
  var h = '<section class="imp-periksa" id="imporPeriksa" aria-label="Perlu diperiksa">'
    + '<div class="imp-periksa-h"><div class="imp-periksa-j">Perlu diperiksa <span class="imp-periksa-n">' + n + '</span></div>'
    + '<div class="imp-periksa-k">Baris di bawah ini mungkin belum sesuai. Ubah langsung di sini, atau tekan Sudah benar bila memang begitu. Yang sudah diperiksa hilang dari daftar.</div></div>';
  kum.umum.forEach(function(t) {
    h += '<div class="imp-periksa-umum"><b>' + esc(t.judul) + '</b> ' + esc(t.pesan || '') + '</div>';
  });
  if (kum.baris.length) {
    h += '<div class="imp-tblwrap"><table class="imp-tbl imp-periksa-tbl"><thead><tr>'
      + '<th>Baris Excel</th><th>Tanggal</th><th>Nama</th><th>Jenis</th><th>Jumlah</th><th>Kenapa dicurigai</th><th></th></tr></thead><tbody>';
    kum.baris.slice(0, BATAS).forEach(function(it) {
      var r = it.baris, key = it.kumpulan + ':' + it.idx, edit = IMPOR_PERIKSA_EDIT === key;
      var tombol = '<button type="button" class="btn btn-mini imp-aksi-2 imp-periksa-ubah" data-k="' + esc(key) + '">Ubah</button>'
        + (it.anomali ? '' : '<button type="button" class="btn btn-mini imp-aksi-2 imp-periksa-benar" data-k="' + esc(key) + '">Sudah benar</button>');
      h += '<tr' + (edit ? ' class="edit"' : '') + '>'
        + '<td class="imp-periksa-no">' + (r._baris ? esc(r._baris) : '-') + '</td>'
        + '<td class="imp-periksa-tgl">' + esc(r.tanggal) + '</td>'
        + '<td><b>' + esc(imporPeriksaNama(it)) + '</b></td>'
        + '<td>' + esc(imporPeriksaJenis(it)) + '</td>'
        + '<td class="jnum">' + rp(imporPeriksaJumlah(it)) + '</td>'
        + '<td class="imp-periksa-a' + (it.berat ? ' berat' : '') + '">' + it.alasan.map(function(a) { return esc(a); }).join('<br>') + '</td>'
        + '<td class="imp-periksa-t">' + tombol + '</td></tr>';
      if (edit) h += imporFormPeriksa(it);
    });
    h += '</tbody></table></div>';
    if (kum.baris.length > BATAS) h += '<div class="imp-periksa-lagi">dan ' + (kum.baris.length - BATAS) + ' baris lagi. Selesaikan yang di atas, daftarnya terisi otomatis.</div>';
  }
  return h + '</section>';
}
function imporBacaFormPeriksa(kumpulan) {
  var v = function(id) { var e = el(id); return e ? e.value : ''; };
  var n = {};
  if (el('pk_tgl')) n.tanggal = v('pk_tgl');
  /* Nama hanya dikirim bila benar-benar diketik ulang; kalau tidak, memilih kantor
     akan ditimpa lagi oleh nama lama yang tertera di kotak. */
  if (el('pk_nama') && v('pk_nama') !== el('pk_nama').getAttribute('data-awal')) n.nama = v('pk_nama');
  if (el('pk_kantor')) n.kantor = v('pk_kantor');
  if (el('pk_jml')) n.jumlah = Number(String(v('pk_jml')).replace(/[^\d]/g, ''));
  if (kumpulan === 'himpun' && el('pk_jenis')) { n.jenisDana = v('pk_jenis'); n.subJenis = v('pk_sub'); n.pilar = v('pk_pilar'); }
  return n;
}
function imporPeriksaJenisBerubah() {
  var j = el('pk_jenis') ? el('pk_jenis').value : '';
  var w = el('pk_sub_w');
  if (!w) return;
  /* Seluruh isi label diganti (bukan hanya opsinya), supaya pilihan yang sudah
     dirapikan menjadi dropdown kustom ikut terbuang dan dibuat ulang. */
  w.innerHTML = '<span>Sub jenis</span><select id="pk_sub" onchange="imporPeriksaSubBerubah()">' + imporPilihanPk(SUBJENIS[j] || [], '') + '</select>';
  imporPeriksaSubBerubah();
  if (window.tandaiPerluEnhance) window.tandaiPerluEnhance();
}
function imporPeriksaSubBerubah() {
  var terikat = /terikat/i.test(el('pk_sub') ? el('pk_sub').value : '');
  var w = el('pk_pilar_w');
  if (w) w.classList.toggle('sembunyi', !terikat);
}
function imporPeriksaTerapkan(key, dariForm) {
  var res = window.IMPORT_TEMP_RES;
  if (!res) return;
  var p = String(key).split(':'), peta = imporPetaBaris();
  var item = imporKumpulCurigai(res, peta).baris.filter(function(x) { return x.kumpulan === p[0] && String(x.idx) === p[1]; })[0];
  if (!item) { IMPOR_PERIKSA_EDIT = ''; return imporGambarUlang(); }
  var ok = imporTerapkanManual(item, dariForm ? imporBacaFormPeriksa(item.kumpulan) : {}, peta, res);
  if (!ok) return toast((item.galat || []).join(' '), true);
  IMPOR_PERIKSA_EDIT = '';
  window.IMPORT_KONFIRM_SIMPAN = false;
  imporGambarUlang();
}
function imporPasangPeriksa() {
  document.querySelectorAll('.imp-periksa-ubah').forEach(function(b) {
    b.onclick = function() { IMPOR_PERIKSA_EDIT = b.getAttribute('data-k'); imporGambarUlang(); };
  });
  document.querySelectorAll('.imp-periksa-benar').forEach(function(b) {
    b.onclick = function() { imporPeriksaTerapkan(b.getAttribute('data-k'), false); };
  });
  document.querySelectorAll('.imp-periksa-simpan').forEach(function(b) {
    b.onclick = function() { imporPeriksaTerapkan(b.getAttribute('data-k'), true); };
  });
  document.querySelectorAll('.imp-periksa-batal').forEach(function(b) {
    b.onclick = function() { IMPOR_PERIKSA_EDIT = ''; imporGambarUlang(); };
  });
  if (window.tandaiPerluEnhance) window.tandaiPerluEnhance();
}
function imporAnomTanggal() {
  var res = window.IMPORT_TEMP_RES;
  return ((res && res.anomaliTanggal) || []).filter(function(a){ return !a.beres; }).length;
}
/* Tabel jurnal lawan rekap. Sisi rekap dari server (angka tetap), sisi
   jurnal dihitung dari baris yang sedang di layar, jadi selisihnya mengecil
   setiap kali usulan diterapkan dan jadi "Sama" kalau sudah cocok. */
function imporTabelBanding(res, ringkas) {
  var A = ringkas && ringkas.angka;
  if (!A) return ringkas ? '<div class="imp-kel-kosong">' + esc(ringkas.pesan) + '</div>' : '';
  var R = ringkasImporJurnal(window.IMPORT_TEMP_HIMPUN_ROWS || res.himpunValid, window.IMPORT_TEMP_SALUR_ROWS || res.salurValid,
                             window.IMPORT_TEMP_UMP_ROWS || res.umpValid, window.IMPORT_TEMP_TRANSFER_ROWS || res.transferValid);
  var sel = function(j, r){
    var d = Math.round(j - r);
    return d === 0 ? '<td class="jnum imp-sama">Sama</td>' : '<td class="jnum imp-selisih">' + (d > 0 ? '+' : '&minus;') + rp(Math.abs(d)) + '</td>';
  };
  var baris = function(label, j, r, tebal){
    return '<tr' + (tebal ? ' class="imp-bd-total"' : '') + '><td>' + label + '</td><td class="jnum">' + rp(j) + '</td><td class="jnum">' + rp(r) + '</td>' + sel(j, r) + '</tr>';
  };
  var h = '<div class="imp-tblwrap imp-banding"><table class="imp-tbl"><thead><tr><th></th><th>Jurnal (sekarang)</th><th>Rekap</th><th>Selisih</th></tr></thead><tbody>';
  ['Daerah', 'KLL', 'ULL'].forEach(function(k){
    if (R.totalHimpun[k] || A.himpun[k]) h += baris('Penerimaan ' + k, R.totalHimpun[k], A.himpun[k]);
  });
  h += baris('Total penerimaan', R.totalHimpun.total, A.himpun.total, true);
  if (A.salur) h += baris('Penyaluran', R.totalSalur.total, A.salur.total, true);
  h += '</tbody></table></div>';
  /* Rincian per kantor: satu baris "Penerimaan KLL" menyembunyikan kantor
     mana yang sebenarnya beda dengan rekap (pemilik, 15 Oktober 2026). */
  var kJ = {}; (R.kantor || []).forEach(function(k){ kJ[k.label] = k.total; });
  var kR = (A.himpun && A.himpun.kantor) || {};
  var namaKantor = Object.keys(kJ).concat(Object.keys(kR)).filter(function(n, i, arr){ return arr.indexOf(n) === i; }).sort();
  if (namaKantor.length) {
    h += '<div class="imp-tblwrap imp-banding" style="margin-top:8px"><table class="imp-tbl"><thead><tr><th>Per kantor</th><th>Jurnal (sekarang)</th><th>Rekap</th><th>Selisih</th></tr></thead><tbody>'
      + namaKantor.map(function(n){ return baris(n, kJ[n] || 0, kR[n] || 0); }).join('')
      + '</tbody></table></div>';
  }
  var cat = [A.cocok + ' transaksi cocok'];
  if (!A.salur) cat.push('berkas ini tidak memuat penyaluran, jadi penyaluran rekap dibandingkan di berkas yang memuatnya');
  if (R.bagiHasil) cat.push('penerimaan jurnal termasuk bagi hasil bank ' + rp(R.bagiHasil));
  return h + '<div class="imp-banding-k">' + cat.join(' &middot; ') + '.</div>';
}
var IMPOR_LAIN_BUKA = false;
function imporBlokTemuan(res) {
  var semua = res.temuan || [];
  /* Impor jurnal lama (bukan per berkas) tidak punya bulan acuan, jadi tidak
     boleh mengaku "semua tanggal di dalam bulan berkas". */
  if (!res.opsiBerkas && !res.isHeaderless) return '<div id="imporTanggalBlok">' + imporBlokTanggal(res) + '</div>';
  var kel = imporKelompokkan(res);
  var adaRekap = !!(kel.ringkas && kel.ringkas.length);
  var h = '';
  if (adaRekap) {
    var rekap = imporTemuanRekap(res);
    var keRekap = imporRekapMassal(res).filter(function(t){ return t.status !== 'diterapkan'; }).length;
    var sendiri = rekap.filter(function(t){ return t.status && t.oleh === 'sendiri'; }).length;
    var belumR = imporBelum(rekap);
    h += '<div class="imp-fokus rekap" id="imporTemuanBlok"><div class="imp-fokus-h"><div>'
      + '<div class="imp-fokus-j">Perbandingan jurnal dengan rekap</div>'
      + '<div class="imp-fokus-k">Rekap bulanan jadi patokan. ' + (belumR ? belumR + ' perbedaan belum diputuskan.' : 'Semua perbedaan sudah diputuskan.') + '</div>'
      + '</div></div>'
      + imporTabelBanding(res, kel.ringkas[0]);
    if (rekap.length) {
      h += '<div class="imp-massal">'
        + '<div class="imp-massal-t">Semua perbedaan:</div>'
        + '<button type="button" class="btn btn-primary btn-sm" id="imporSamakanSemua" onclick="imporSamakanSemua()">Cocokkan ke rekap' + (keRekap ? ' (' + keRekap + ')' : '') + '</button>'
        + '<button type="button" class="btn btn-sm" id="imporSemuaJurnal" onclick="imporSemuaJurnal()">Sesuai jurnal</button>'
        + '<label class="imp-massal-c"><input type="checkbox" id="imporPertahankan"' + (IMPOR_PERTAHANKAN ? ' checked' : '')
        + ' onchange="IMPOR_PERTAHANKAN=this.checked;imporGambarUlang()"> Pertahankan yang sudah saya pilih sendiri' + (sendiri ? ' (' + sendiri + ')' : '') + '</label>'
        + '<div class="imp-massal-k">Beda kantor yang membingungkan dan penyaluran yang hanya ada di rekap tidak ikut "Cocokkan ke rekap"; putuskan satu per satu.</div>'
        + '</div>';
    }
    if (kel.berkas) h += imporBagian('berkas', kel.berkas);
    ['rKantor', 'rJumlah', 'rDana', 'rRekap', 'rJurnal', 'rTanggal', 'rCatatan'].forEach(function(k){
      if (kel[k] && kel[k].length) h += imporBagian(k, kel[k]);
    });
    if (!rekap.length) h += '<div class="imp-kel-kosong">Jurnal dan rekap sama, tidak ada perbedaan.</div>';
    h += '</div>';
    /* Pemeriksaan jurnal sendiri dilipat: sebagian besar ikut beres saat
       perbedaan dengan rekap diputuskan. */
    var jur = (kel.tanggal || []).concat(kel.kantor || [], kel.lain || []);
    var nJur = imporBelum(jur) + imporAnomTanggal();
    if (jur.length || imporAnomTanggal() || (res.anomaliTanggal || []).length) {
      h += '<details class="imp-note imp-det imp-lain" id="imporLainBlok"' + (IMPOR_LAIN_BUKA ? ' open' : '') + '><summary><b>Pemeriksaan jurnal sendiri</b>'
        + ' &middot; tanggal, nama kantor, pilar' + (nJur ? ' &middot; <b class="imp-merah">' + nJur + ' belum diputuskan</b>' : '') + '</summary><div class="imp-det-b">'
        + imporBagian('tanggal', kel.tanggal, '', '<div id="imporTanggalBlok">' + imporBlokTanggal(res) + '</div>')
        + (kel.kantor ? imporBagian('kantor', kel.kantor) : '')
        + (kel.lain ? imporBagian('lain', kel.lain) : '')
        + '</div></details>';
    }
    return h;
  }
  /* Tanpa rekap: tanggal dan nama KLL/ULL lebih dulu. */
  var nTgl = imporBelum(kel.tanggal) + imporAnomTanggal(), nKtr = imporBelum(kel.kantor);
  var chip = function(teks, n){ return '<span class="imp-fchip' + (n ? '' : ' beres') + '">' + teks + (n ? ' <b>' + n + '</b>' : ' &#10003;') + '</span>'; };
  h += '<div class="imp-fokus" id="imporTemuanBlok"><div class="imp-fokus-h"><div>'
    + '<div class="imp-fokus-j">Prioritas: tanggal dan nama KLL / ULL</div>'
    + '<div class="imp-fokus-k">Tanpa rekap, dua hal ini yang paling sering keliru dan langsung mengubah laporan bulan dan saldo kantor.</div>'
    + '</div><div class="imp-fchips">' + chip('Tanggal', nTgl) + chip('Nama kantor', nKtr) + '</div></div>';
  if (kel.berkas) h += imporBagian('berkas', kel.berkas);
  h += imporBagian('tanggal', kel.tanggal, 'di luar bulan berkas, atau debet dan kredit berbeda',
    (res.anomaliTanggal || []).length ? '<div id="imporTanggalBlok">' + imporBlokTanggal(res) + '</div>' : '',
    'Semua tanggal ada di dalam bulan berkas.');
  h += imporBagian('kantor', kel.kantor, 'rancu, tanpa tulisan KLL/ULL, atau belum terdaftar', '', 'Semua nama KLL/ULL terbaca dan terdaftar.');
  h += '</div>';
  var lain = kel.lain || [];
  if (lain.length) {
    var nLain = imporBelum(lain);
    h += '<details class="imp-note imp-det imp-lain" id="imporLainBlok"' + (IMPOR_LAIN_BUKA ? ' open' : '') + '><summary><b>Pemeriksaan lain</b> &middot; '
      + lain.length + ' temuan: pilar, nominal sangat kecil, baris kembar, rekening'
      + (nLain ? ' &middot; <b class="imp-merah">' + nLain + ' belum diputuskan</b>' : '') + '</summary><div class="imp-det-b">'
      + lain.map(imporKartuTemuan).join('') + '</div></details>';
  }
  return h;
}
/* Baris status di kaki jendela: apa yang masih tersisa, terlihat tanpa
   menggulir. Sebelumnya peringatan "belum diputuskan" dijejalkan ke label
   tombol Simpan ("Tetap simpan (3 temuan belum diputuskan)"), tombolnya
   melebar dua kali lipat dan baris tombol jadi tidak rata. */
function imporPerbaruiKaki() {
  var info = el('imporKakiInfo'), res = window.IMPORT_TEMP_RES;
  if (!info) return;
  if (!res || !window.IMPORT_TEMP_IS_JURNAL) { info.innerHTML = ''; info.className = 'imp-kaki-info'; return; }
  var kel = imporKelompokkan(res);
  var hitung = function(a){ return (a || []).filter(function(r){ return !r._lewati; }).length; };
  var nSimpan = hitung(window.IMPORT_TEMP_HIMPUN_ROWS) + hitung(window.IMPORT_TEMP_SALUR_ROWS);
  var semuaBelum = imporBelum(res.temuan) + imporAnomTanggal();
  var teks, kelas;
  if (window.IMPORT_KONFIRM_SIMPAN && semuaBelum) {
    teks = semuaBelum + ' temuan belum diputuskan. Klik "Tetap simpan" sekali lagi untuk menyimpan apa adanya.';
    kelas = 'bahaya';
  } else if (kel.ringkas && kel.ringkas[0] && kel.ringkas[0].angka) {
    var A = kel.ringkas[0].angka;
    var R = ringkasImporJurnal(window.IMPORT_TEMP_HIMPUN_ROWS, window.IMPORT_TEMP_SALUR_ROWS, window.IMPORT_TEMP_UMP_ROWS, window.IMPORT_TEMP_TRANSFER_ROWS);
    var d = Math.round(R.totalHimpun.total - A.himpun.total);
    var dS = A.salur ? Math.round(R.totalSalur.total - A.salur.total) : 0;
    var nR = imporBelum(imporTemuanRekap(res));
    teks = (d === 0 && dS === 0 ? 'Sama dengan rekap' : 'Selisih ' + (d ? 'penerimaan ' + (d > 0 ? '+' : '-') + rp(Math.abs(d)) : '') + (d && dS ? ', ' : '') + (dS ? 'penyaluran ' + (dS > 0 ? '+' : '-') + rp(Math.abs(dS)) : ''))
      + (nR ? ' &middot; ' + nR + ' belum diputuskan' : '');
    kelas = d === 0 && dS === 0 && !nR ? 'ok' : 'warn';
  } else {
    var nP = imporBelum(kel.tanggal) + imporAnomTanggal() + imporBelum(kel.kantor) + imporBelum(kel.berkas);
    teks = nP ? 'Tanggal dan nama kantor: ' + nP + ' belum diputuskan' : 'Tanggal dan nama kantor sudah beres';
    kelas = nP ? 'warn' : 'ok';
  }
  info.className = 'imp-kaki-info ' + kelas;
  info.innerHTML = '<span class="imp-kaki-dot"></span><span class="imp-kaki-t">' + teks + '<span class="imp-kaki-n"> &middot; ' + nSimpan + ' baris akan disimpan</span></span>';
}
/* Menggambar ulang pratinjau tanpa melompat ke atas. */
function imporGambarUlang() {
  var res = window.IMPORT_TEMP_RES;
  if (!res) return;
  var p = el('importPreview'), wadah = p;
  while (wadah && wadah !== document.body && !(wadah.scrollHeight > wadah.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(wadah).overflowY))) wadah = wadah.parentElement;
  var y = wadah ? wadah.scrollTop : 0;
  imporGambarJurnal(res);
  if (wadah) wadah.scrollTop = y;
}
function imporPutuskanTemuan(id, aksi) {
  var res = window.IMPORT_TEMP_RES;
  var t = ((res && res.temuan) || []).filter(function(x){ return x.id === id; })[0];
  if (!t) return;
  if (aksi === 'biar') {
    t.status = 'dibiarkan';
    t.statusTeks = 'Dibiarkan apa adanya';
    t.oleh = 'sendiri';
    return imporGambarUlang();
  }
  var u = t.usulan || {};
  if (aksi === 'pilih') {
    var sel = document.querySelector('select.imp-temu-pilih[data-t="' + id + '"]');
    var pid = sel ? sel.value : '';
    var p = (t.pilihan || []).filter(function(x){ return x.id === pid; })[0];
    if (!p) return toast('Pilih dulu kantor yang dimaksud', true);
    u = p.id === '__DAERAH__' ? { daerah: true, label: 'Daerah' }
      : p.id === '__SENDIRI__' ? { sendiri: true, label: t.nama }
      : { layananId: p.id, tipe: p.tipe, nama: p.nama, label: p.label };
  }
  var n = imporUbahBaris(t, u);
  t.status = 'diterapkan';
  t.oleh = 'sendiri';
  t.statusTeks = u.sendiri ? 'Tetap "' + t.nama + '", dihitung kelompok ' + String(t.nama).split(' ')[0] + ' tanpa didaftarkan'
    : u.tambah ? 'Ditambahkan dari rekap'
    : u.perBaris ? 'Disamakan dengan rekap (' + n + ' baris)'
    : u.label ? 'Dipindah ke ' + u.label + ' (' + n + ' baris)'
    : u.tanggal ? 'Tanggal jadi ' + tglIndo(u.tanggal)
    : u.pilar ? 'Pilar jadi ' + u.pilar
    : u.lewatiKecualiPertama ? 'Disimpan satu, ' + (n - 1) + ' baris dilewati'
    : u.lewati ? 'Dilewati, tidak ikut disimpan' : 'Diterapkan';
  /* Kantor yang dipilih untuk nama tak terdaftar diingat di server, supaya
     impor bulan berikutnya langsung membacanya dengan benar. */
  if (t.jenis === 'kantorTakTerdaftar' && t.nama && (u.layananId || u.daerah || u.sendiri)) {
    if (canDo('layanan', 'edit')) {
      gas('apiSimpanAliasKantor')(TOKEN, t.nama, u.daerah ? '__DAERAH__' : u.sendiri ? '__SENDIRI__' : u.layananId).then(function(){
        toast('"' + t.nama + '" akan dibaca sebagai ' + u.label + ' di impor berikutnya');
      }).catch(handleErr);
    } else {
      t.statusTeks += '. Hanya untuk impor ini, karena mengingatnya butuh izin ubah Layanan.';
    }
  }
  imporGambarUlang();
}
/* ---- Samakan dengan Rekap -------------------------------------------------

   Pemilik memutuskan rekap bulanannya jadi patokan (1 Oktober 2026), tetapi
   jurnal tetap diimpor karena hanya jurnal yang memuat setor tunai, mutasi,
   dan biaya admin bank. Rekap dibaca di peramban dengan pembaca sel yang
   sama dengan jurnal (tanggal tidak mundur), lalu server mencocokkannya
   dengan baris jurnal yang sedang di layar (apiSamakanRekap). */
function onImporRekap(e) { if(!siapXLSX()) return;
  var f = e.target.files && e.target.files[0];
  if (!f) return;
  var info = el('impb_rekap_info');
  info.textContent = 'Membaca ' + f.name + '...';
  var reader = new FileReader();
  reader.onload = function(ev){
    try {
      var wb = XLSX.read(new Uint8Array(ev.target.result), { type: 'array', cellDates: true });
      var sel = imporPembacaSel();
      window.IMPORT_REKAP_SHEETS = wb.SheetNames.map(function(nm){
        return { nama: nm, rows: XLSX.utils.sheet_to_json(wb.Sheets[nm], { header: 1, raw: true, defval: '' }).map(function(r){ return r.map(sel); }) };
      });
      info.textContent = 'Rekap terbaca (' + wb.SheetNames.length + ' sheet).';
      var tombolRekap = el('impb_rekap_btn');
      if (tombolRekap) { tombolRekap.textContent = f.name; tombolRekap.title = 'Klik untuk mengganti rekap'; tombolRekap.classList.add('ada'); }
      if (window.IMPORT_TEMP_RES && window.IMPORT_TEMP_IS_JURNAL) imporSamakanRekap();
      else toast('Rekap terbaca. Klik "Tarik & Analisis Data" untuk jurnalnya.');
    } catch (err) {
      window.IMPORT_REKAP_SHEETS = null;
      info.textContent = 'Gagal membaca rekap: ' + (err.message || err);
    }
  };
  reader.readAsArrayBuffer(f);
}
/* Pembaca sel yang sama persis dengan onImportFile, supaya tanggal rekap
   diperlakukan sama dengan tanggal jurnal. */
function imporPembacaSel() {
  var p2 = function(n){ return ('0' + n).slice(-2); };
  return function(c){
    if (c == null) return '';
    if (c instanceof Date) {
      var d = new Date(c.getTime() + 18e5);
      return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
    }
    if (typeof c === 'number') return String(c);
    return String(c).trim();
  };
}
function imporSamakanRekap() {
  var res = window.IMPORT_TEMP_RES;
  if (!res || !window.IMPORT_REKAP_SHEETS) return;
  var info = el('impb_rekap_info');
  if (info) info.textContent = 'Mencocokkan jurnal dengan rekap...';
  var peta = imporPetaBaris();
  gas('apiSamakanRekap')(TOKEN, peta, window.IMPORT_REKAP_SHEETS, imporOpsiBerkas() || {}).then(function(h){
    res.temuan = (res.temuan || []).filter(function(t){ return String(t.id).charAt(0) !== 'r'; }).concat(h.temuan || []);
    window.IMPORT_KONFIRM_SIMPAN = false;
    if (info) info.textContent = 'Rekap dicocokkan: ' + ((h.temuan || []).length - 1) + ' temuan.';
    imporGambarUlang();
  }).catch(function(err){
    if (info) info.textContent = 'Gagal mencocokkan rekap: ' + (err && err.message || err);
    handleErr(err);
  });
}
/* Pilihan massal untuk temuan rekap (pemilik, 2 Oktober 2026): "Cocokkan ke
   rekap", "Sesuai jurnal", dan "Pertahankan yang sudah saya pilih sendiri".
   Yang dipilih lewat tombol per temuan bertanda oleh:'sendiri'; selama
   kotak itu tercentang, pilihan massal tidak menyentuhnya. */
var IMPOR_PERTAHANKAN = true;
function imporTemuanRekap(res) {
  return ((res && res.temuan) || []).filter(function(t){ return /^rekap/.test(t.jenis) && t.jenis !== 'rekapRingkas'; });
}
function imporBolehMassal(t) { return !(IMPOR_PERTAHANKAN && t.status && t.oleh === 'sendiri'); }
function imporRekapMassal(res) {
  return imporTemuanRekap(res).filter(function(t){
    return t.jenis !== 'rekapRancu' && !t.tanya && t.usulan && imporBolehMassal(t);
  });
}
function imporSamakanSemua() {
  var res = window.IMPORT_TEMP_RES;
  if (!res) return;
  var n = 0;
  imporRekapMassal(res).forEach(function(t){
    if (t.status === 'diterapkan' && t.oleh === 'massal') return;
    if (t.status) imporBatalkanTemuan(t);
    var k = imporUbahBaris(t, t.usulan);
    t.status = 'diterapkan'; t.oleh = 'massal';
    t.statusTeks = t.usulan.tambah ? 'Ditambahkan dari rekap' : t.usulan.lewati ? 'Dilewati, ikut rekap' : 'Disamakan dengan rekap (' + k + ' baris)';
    n++;
  });
  /* Catatan rekap tidak butuh keputusan lagi setelah semuanya disamakan. */
  imporTemuanRekap(res).forEach(function(t){
    if (!t.status && !t.usulan) { t.status = 'dibiarkan'; t.statusTeks = 'Sudah dibaca'; t.oleh = 'massal'; }
  });
  (res.temuan || []).forEach(function(t){ if (!t.status && t.jenis === 'rekapRingkas') { t.status = 'dibiarkan'; t.statusTeks = 'Sudah dibaca'; } });
  window.IMPORT_KONFIRM_SIMPAN = false;
  toast(n + ' temuan dicocokkan ke rekap');
  imporGambarUlang();
}
function imporSemuaJurnal() {
  var res = window.IMPORT_TEMP_RES;
  if (!res) return;
  var n = 0;
  imporTemuanRekap(res).forEach(function(t){
    if (!imporBolehMassal(t)) return;
    if (t.status === 'dibiarkan') { if (t.oleh !== 'sendiri') t.oleh = 'massal'; return; }
    if (t.status) imporBatalkanTemuan(t);
    t.status = 'dibiarkan'; t.oleh = 'massal';
    t.statusTeks = t.jenis === 'rekapHanyaJurnal' ? 'Tetap disimpan, ikut jurnal'
      : t.jenis === 'rekapHanyaRekap' ? 'Tidak ditambahkan, ikut jurnal'
      : t.usulan ? 'Ikut jurnal' : 'Sudah dibaca';
    n++;
  });
  (res.temuan || []).forEach(function(t){ if (!t.status && t.jenis === 'rekapRingkas') { t.status = 'dibiarkan'; t.statusTeks = 'Sudah dibaca'; } });
  window.IMPORT_KONFIRM_SIMPAN = false;
  toast(n + ' temuan mengikuti jurnal');
  imporGambarUlang();
}
function imporPasangTemuan() {
  document.querySelectorAll('.imp-temu-aksi').forEach(function(b){
    b.onclick = function(){ imporPutuskanTemuan(b.getAttribute('data-t'), b.getAttribute('data-aksi')); };
  });
  document.querySelectorAll('.imp-temu-ubah').forEach(function(b){
    b.onclick = function(){
      var res = window.IMPORT_TEMP_RES, id = b.getAttribute('data-t');
      var t = ((res && res.temuan) || []).filter(function(x){ return x.id === id; })[0];
      if (!t) return;
      var alias = t.jenis === 'kantorTakTerdaftar' && t.status === 'diterapkan';
      imporBatalkanTemuan(t);
      if (alias) toast('Pilihan dibatalkan. Nama lain yang sudah diingat bisa dihapus di Layanan, "Nama lain dari jurnal".');
      imporGambarUlang();
    };
  });
  if (window.tandaiPerluEnhance) window.tandaiPerluEnhance();
}

/* ---- Ringkasan sebelum disimpan -------------------------------------------

   Aturan pemilik (1 Oktober 2026): transaksi milik KLL/ULL kalau tercatat
   atas nama kantor (tipe donatur KLL/ULL), selain itu milik Lazismu Daerah.
   Penyaluran dipisah per program apa adanya, tidak digabung ke pilar.
   Biaya administrasi bank, uang muka, dan perpindahan uang tidak dihitung
   sebagai penyaluran, sama dengan laporan Closing. Baris yang dilewati
   tidak ikut dihitung. */
function ringkasImporJurnal(himpun, salur, ump, transfer) {
  var KAT = ['Daerah', 'KLL', 'ULL'];
  var nol = function(){ return { Daerah: 0, KLL: 0, ULL: 0, total: 0, n: 0 }; };
  var tambah = function(peta, kunci, kat, j){ var o = peta[kunci] || (peta[kunci] = nol()); o[kat] += j; o.total += j; o.n++; };
  var urut = function(peta){ return Object.keys(peta).map(function(k){ var o = peta[k]; o.label = k; return o; }).sort(function(a, b){ return b.total - a.total; }); };
  var out = { himpun: [], salur: [], kantor: [], totalHimpun: nol(), totalSalur: nol(), bagiHasil: 0, adminBank: 0,
              umpKeluar: 0, umpKembali: 0, transfer: 0 };
  var pH = {}, pS = {}, pK = {};
  (himpun || []).forEach(function(r){
    if (r._lewati) return;
    var j = Number(r.jumlah) || 0;
    var t = String(r.tipeDonatur || '');
    var kat = /ULL/.test(t) ? 'ULL' : /KLL/.test(t) ? 'KLL' : 'Daerah';
    var bh = /bagi hasil/i.test(String(r.subJenis || ''));
    var label = bh ? 'Bagi hasil bank'
      : r.subJenis === 'Infak Terikat' ? 'Infak Terikat ' + (r.pilar || '(tanpa pilar)')
      : r.jenisDana === 'Amil' ? 'Amil' : (r.subJenis || r.jenisDana || 'Lainnya');
    if (bh) out.bagiHasil += j;
    tambah(pH, label, kat, j);
    out.totalHimpun[kat] += j; out.totalHimpun.total += j; out.totalHimpun.n++;
    if (kat !== 'Daerah') tambah(pK, r.namaDonatur || '(tanpa nama)', kat, j);
  });
  (salur || []).forEach(function(r){
    if (r._lewati) return;
    var j = Number(r.jumlah) || 0;
    if (/^BIAYA ADMINISTRASI BANK$/i.test(String(r.section || '')) || /administrasi bank/i.test(String(r.program || ''))) { out.adminBank += j; return; }
    var nm = String(r.namaPenerima || '');
    var kat = /^ULL\s/i.test(nm) ? 'ULL' : /^KLL\s/i.test(nm) ? 'KLL' : 'Daerah';
    tambah(pS, r.program || r.ashnaf || 'Lainnya', kat, j);
    out.totalSalur[kat] += j; out.totalSalur.total += j; out.totalSalur.n++;
    if (kat !== 'Daerah') { var o = pK[nm] || (pK[nm] = nol()); o.salur = (o.salur || 0) + j; }
  });
  (ump || []).forEach(function(r){ if (r._lewati) return; var j = Number(r.nominal) || 0; if (r.jenis === 'kembali') out.umpKembali += j; else out.umpKeluar += j; });
  (transfer || []).forEach(function(r){ if (!r._lewati) out.transfer += Number(r.nominal) || 0; });
  out.himpun = urut(pH); out.salur = urut(pS); out.kantor = urut(pK);
  out.kategori = KAT;
  return out;
}
function imporBlokRingkasan(res) {
  var R = ringkasImporJurnal(window.IMPORT_TEMP_HIMPUN_ROWS || res.himpunValid, window.IMPORT_TEMP_SALUR_ROWS || res.salurValid,
                             window.IMPORT_TEMP_UMP_ROWS || res.umpValid, window.IMPORT_TEMP_TRANSFER_ROWS || res.transferValid);
  var angka = function(n){ return '<td class="jnum">' + (n ? rp(n) : '-') + '</td>'; };
  var tabel = function(baris, total, judulKolom){
    var h = '<div class="imp-tblwrap"><table class="imp-tbl"><thead><tr><th>' + judulKolom + '</th><th>Daerah</th><th>KLL</th><th>ULL</th><th>Total</th></tr></thead><tbody>';
    baris.forEach(function(b){ h += '<tr><td>' + esc(b.label) + '</td>' + angka(b.Daerah) + angka(b.KLL) + angka(b.ULL) + angka(b.total) + '</tr>'; });
    h += '<tr style="font-weight:700"><td>Total</td>' + angka(total.Daerah) + angka(total.KLL) + angka(total.ULL) + angka(total.total) + '</tr>';
    return h + '</tbody></table></div>';
  };
  var luar = ((res.temuan || []).filter(function(t){ return t.jenis === 'luarBulan' && t.status !== 'diterapkan'; })).length;
  var h = '<details class="imp-note imp-det" open style="margin-bottom:12px"><summary><b>Ringkasan</b> &middot; penghimpunan ' + rp(R.totalHimpun.total)
    + ' &middot; penyaluran ' + rp(R.totalSalur.total) + '</summary><div class="imp-det-b">';
  if (luar) h += '<div style="margin-bottom:8px;color:var(--red);font-weight:700">' + luar + ' transaksi masih bertanggal di luar bulan berkas dan ikut dihitung di sini.</div>';
  h += '<div style="font-weight:700;margin:4px 0">Penghimpunan per jenis dana dan pilar</div>';
  h += tabel(R.himpun, R.totalHimpun, 'Jenis / pilar');
  h += '<div class="muted" style="font-size:11.5px;margin:4px 0 10px">Penghimpunan Daerah tanpa bagi hasil bank (seperti di laporan Closing): <b>' + rp(R.totalHimpun.Daerah - R.bagiHasil) + '</b>. '
    + 'Daerah = keterangan tanpa KLL, ULL, KL, UL, Kantor Layanan, atau Unit Layanan.</div>';
  h += '<div style="font-weight:700;margin:4px 0">Penyaluran per program</div>';
  h += R.salur.length ? tabel(R.salur, R.totalSalur, 'Program') : '<div class="muted" style="font-size:12px">Tidak ada penyaluran di berkas ini.</div>';
  if (R.kantor.length) {
    h += '<div style="font-weight:700;margin:10px 0 4px">Per kantor</div><div class="imp-tblwrap"><table class="imp-tbl"><thead><tr><th>Kantor</th><th>Penghimpunan</th><th>Penyaluran</th></tr></thead><tbody>'
      + R.kantor.map(function(k){ return '<tr><td>' + esc(k.label) + '</td>' + angka(k.total) + angka(k.salur || 0) + '</tr>'; }).join('')
      + '</tbody></table></div>';
  }
  var lain = [];
  if (R.umpKeluar) lain.push('uang muka keluar ' + rp(R.umpKeluar));
  if (R.umpKembali) lain.push('uang muka kembali ' + rp(R.umpKembali));
  if (R.transfer) lain.push('perpindahan uang (setor, tarik, mutasi) ' + rp(R.transfer));
  if (R.adminBank) lain.push('biaya administrasi bank ' + rp(R.adminBank));
  if (lain.length) h += '<div class="muted" style="font-size:11.5px;margin-top:8px">Tidak dihitung sebagai penyaluran: ' + lain.join(', ') + '.</div>';
  return h + '</div></details>';
}

function simpanImportData() {
  var isJurnal = window.IMPORT_TEMP_IS_JURNAL;
  var isHeaderless = !!(window.IMPORT_TEMP_RES && window.IMPORT_TEMP_RES.isHeaderless);
  var isJurnalAtauHeaderlessTransfer = isJurnal || (isHeaderless && (window.IMPORT_TEMP_TRANSFER_ROWS || []).length > 0);
  var rowsHimpun = isJurnal ? window.IMPORT_TEMP_HIMPUN_ROWS : IMPORT_TEMP_ROWS;
  var rowsSalur = isJurnal ? window.IMPORT_TEMP_SALUR_ROWS : [];
  
  if (!rowsHimpun.length && !rowsSalur.length) return;

  /* Temuan yang belum diputuskan tidak menghalangi, tetapi tidak boleh
     terlewat tanpa sengaja: klik pertama hanya mengingatkan. */
  if (isJurnalAtauHeaderlessTransfer && window.IMPORT_TEMP_RES && !window.IMPORT_KONFIRM_SIMPAN) {
    var belum = imporBelum(window.IMPORT_TEMP_RES.temuan) + imporAnomTanggal();
    if (belum) {
      window.IMPORT_KONFIRM_SIMPAN = true;
      el('importSimpanBtn').textContent = 'Tetap simpan';
      imporPerbaruiKaki();
      var blok = el('imporPeriksa') || el('imporTemuanBlok');
      if (blok && blok.scrollIntoView) blok.scrollIntoView({ block: 'start', behavior: 'smooth' });
      return toast(belum + ' temuan belum diputuskan. Klik sekali lagi kalau memang ingin menyimpan apa adanya.', true);
    }
  }
  
  if (rowsHimpun && rowsHimpun.length) {
    if (isJurnalAtauHeaderlessTransfer) {
      rowsHimpun = rowsHimpun.filter(function(r, idx) {
        if (r._lewati) return false;
        if (r.isDuplicate) {
          var chk = document.querySelector('input.import-dup-chk[data-type="himpun"][data-idx="' + idx + '"]');
          return !!r._tetapSimpan || !!(chk && chk.checked);
        }
        return true;
      });
    } else if (IMPORT_TEMP_TYPE === 'himpun') {
      rowsHimpun = rowsHimpun.filter(function(r, idx) {
        if (r.isDuplicate) {
          var chk = document.querySelector('input.import-dup-chk[data-type="regular"][data-idx="' + idx + '"]');
          return chk && chk.checked;
        }
        return true;
      });
    }
  }
  
  if (rowsSalur && rowsSalur.length) {
    if (isJurnal) {
      rowsSalur = rowsSalur.filter(function(r, idx) {
        if (r._lewati) return false;
        if (r.isDuplicate) {
          var chk = document.querySelector('input.import-dup-chk[data-type="salur"][data-idx="' + idx + '"]');
          return !!r._tetapSimpan || !!(chk && chk.checked);
        }
        return true;
      });
    } else if (IMPORT_TEMP_TYPE === 'salur') {
      rowsSalur = rowsSalur.filter(function(r, idx) {
        if (r.isDuplicate) {
          var chk = document.querySelector('input.import-dup-chk[data-type="regular"][data-idx="' + idx + '"]');
          return chk && chk.checked;
        }
        return true;
      });
    }
  }
  
  if (!rowsHimpun.length && !rowsSalur.length) {
    return toast('Tidak ada data baru/terverifikasi untuk disimpan', true);
  }
  
  var defaultFR = el('import_default_fundraising') ? el('import_default_fundraising').value.trim() : '';
  var defaultMetode = el('import_default_metode') ? el('import_default_metode').value : '';
  var defaultRekeningId = el('import_default_rekening') ? el('import_default_rekening').value : '';
  
  if (rowsHimpun && rowsHimpun.length) {
    rowsHimpun.forEach(function(r) {
      if (defaultFR && !r.fundraising && !r._frUpdateId) r.fundraising = defaultFR;
      if (defaultMetode) r.metode = defaultMetode;
      if (defaultRekeningId && CACHE.rekening) {
        var rObj = CACHE.rekening.find(function(x) { return x.id === defaultRekeningId; });
        if (rObj) {
          r.rekeningId = rObj.id;
          r.bank = rObj.namaBank + ' - ' + rObj.nomor + ' (' + rObj.atasNama + ')';
        }
      }
    });
  }
  
  if (rowsSalur && rowsSalur.length) {
    rowsSalur.forEach(function(r) {
      if (defaultFR && !r.fundraising && !r._frUpdateId) r.fundraising = defaultFR;
      if (defaultMetode) r.metode = defaultMetode;
      if (defaultRekeningId && CACHE.rekening) {
        var rObj = CACHE.rekening.find(function(x) { return x.id === defaultRekeningId; });
        if (rObj) {
          r.rekeningId = rObj.id;
          r.bank = rObj.namaBank + ' - ' + rObj.nomor + ' (' + rObj.atasNama + ')';
        }
      }
    });
  }
  
  var btn = el('importSimpanBtn');
  btn.disabled = true;
  btn.textContent = 'Menyimpan...';
  
  if (isJurnalAtauHeaderlessTransfer) {
    /* Penanda milik layar (berawalan _) tidak ikut dikirim. */
    var bersih = function(rows){ return (rows || []).filter(function(r){ return !r._lewati; }).map(function(r){
      var o = {}; Object.keys(r).forEach(function(k){ if (k.charAt(0) !== '_') o[k] = r[k]; }); return o; }); };
    var rowsUmp = bersih(window.IMPORT_TEMP_UMP_ROWS), rowsTrf = bersih(window.IMPORT_TEMP_TRANSFER_ROWS);
    rowsHimpun = bersih(rowsHimpun); rowsSalur = bersih(rowsSalur);
    var p1 = rowsHimpun.length ? gas('apiSaveImportedData')(TOKEN, rowsHimpun, 'himpun') : Promise.resolve({ count: 0 });
    var p2 = rowsSalur.length ? gas('apiSaveImportedData')(TOKEN, rowsSalur, 'salur') : Promise.resolve({ count: 0 });
    var p3 = rowsUmp.length ? gas('apiSaveImportedData')(TOKEN, rowsUmp, 'ump') : Promise.resolve({ count: 0 });
    var p4 = rowsTrf.length ? gas('apiSaveImportedData')(TOKEN, rowsTrf, 'transfer') : Promise.resolve({ count: 0 });
    
    Promise.all([p1, p2, p3, p4]).then(function(res) {
      closeModal();
      var totalSaved = (res[0].count || 0) + (res[1].count || 0);
      var gerak = (res[2].count || 0) + (res[3].count || 0);
      /* Uang muka yang ditolak gerbang saldo tidak ikut tersimpan. Diberitahukan
         terbuka, bukan dilebur ke dalam angka "berhasil". */
      var tolakUmp = (res[2] && res[2].ditolak) || [];
      var warnUmp = (res[2] && res[2].peringatan) || [];
      if (tolakUmp.length) {
        var rincian = tolakUmp.slice(0, 3).map(function(x) { return x.layanan + ' ' + rp(x.nominal); }).join('; ');
        toast(tolakUmp.length + ' uang muka ditolak, saldo kantor tidak cukup: ' + rincian + (tolakUmp.length > 3 ? '; dan ' + (tolakUmp.length - 3) + ' lainnya' : ''), true);
        var kotak = document.createElement('div');
        kotak.className = 'imp-tolak-ump';
        var barisTolak = function(x) {
          return '<div>' + esc(String(x.tanggal || '')) + ' &middot; ' + esc(String(x.layanan || '')) + ' &middot; ' + rp(x.nominal)
            + '<br><span class="muted">' + esc(String(x.pesan || '')) + '</span></div>';
        };
        kotak.innerHTML = '<b>Uang muka tidak disimpan (' + tolakUmp.length + ')</b>'
          + tolakUmp.map(barisTolak).join('')
          + (warnUmp.length ? '<b class="imp-tolak-ump-kepala">Perlu diperiksa (' + warnUmp.length + ')</b>' + warnUmp.map(barisTolak).join('') : '')
          + '<button type="button" class="btn btn-sm" onclick="this.parentNode.remove()">Tutup</button>';
        document.body.appendChild(kotak);
        CACHE.dash = null;
        if (IMPORT_TEMP_TYPE === 'himpun') viewPenghimpunan();
        else viewPentasyarufan();
        return;
      }
      toast(totalSaved + ' data Jurnal berhasil diimpor' + (gerak ? ' + ' + gerak + ' pergerakan kas' : '') + '!');
      CACHE.dash = null;
      if (IMPORT_TEMP_TYPE === 'himpun') viewPenghimpunan();
      else viewPentasyarufan();
    }).catch(function(e) {
      btn.disabled = false;
      btn.textContent = 'Simpan Ulang';
      handleErr(e);
    });
  } else {
    gas('apiSaveImportedData')(TOKEN, rowsHimpun, IMPORT_TEMP_TYPE).then(function(res) {
      closeModal();
      toast(res.count + ' data berhasil diimpor!');
      if (IMPORT_TEMP_TYPE === 'himpun') viewPenghimpunan();
      else viewPentasyarufan();
    }).catch(function(e) {
      btn.disabled = false;
      btn.textContent = 'Simpan Ulang';
      handleErr(e);
    });
  }
}

function openDeleteByDateModal(type) {
  var title = type === 'himpun' ? 'Hapus Penghimpunan via Rentang Tanggal' : 'Hapus Pentasyarufan via Rentang Tanggal';
  var b = '<p class="muted" style="margin-bottom:12px;color:var(--red);font-size:12.5px;line-height:1.5"><b>Peringatan:</b> tindakan ini akan menghapus semua data transaksi secara permanen pada rentang tanggal yang dipilih.</p>' +
    '<div class="row">' +
    '<div class="field"><label>Tanggal Mulai *</label><input type="date" id="del_start_date"></div>' +
    '<div class="field"><label>Tanggal Selesai *</label><input type="date" id="del_end_date"></div>' +
    '</div>';
  
  var f = '<button class="btn btn-ghost" onclick="closeModal()">Batal</button>' +
    '<button class="btn btn-primary" style="background:var(--red-solid);border-color:var(--red-solid)" onclick="eksekusiHapusRentangTanggal(\'' + type + '\')">Ya, Hapus Data</button>';
  
  openModal(title, b, f);
}

function eksekusiHapusRentangTanggal(type) {
  var start = el('del_start_date').value;
  var end = el('del_end_date').value;
  if (!start || !end) return toast('Tanggal mulai dan selesai wajib diisi', true);
  
  uiConfirm('Apakah Anda benar-benar yakin ingin menghapus semua data transaksi dari tanggal ' + fdate(start) + ' sampai ' + fdate(end) + '?').then(function(ok) {
    if (!ok) return;
    
    var body = el('modalBody');
    var footer = el('modalFoot');
    body.innerHTML = '<div style="text-align:center;padding:30px 0">' + BOXES_SPINNER + '<div class="muted" style="margin-top:12px">Sedang menghapus data transaksi... Mohon tunggu.</div></div>';
    footer.innerHTML = '';
    
    gas('apiDeleteByDateRange')(TOKEN, type, start, end).then(function(res) {
      closeModal();
      uiAlert(res.count + ' data transaksi berhasil dihapus!', 'Berhasil').then(function() {
        if (type === 'himpun') viewPenghimpunan();
        else viewPentasyarufan();
      });
    }).catch(function(e) {
      closeModal();
      handleErr(e);
    });
  });
}

/* ================================================================
   DAFTAR PILIHAN (dropdown) — dipasang di <body>, bukan di dalam kartu
   ----------------------------------------------------------------
   Sebelumnya daftar pilihan diletakkan di dalam kartu induknya dengan
   position:absolute. Kartu Laporan (.lap-panel) memakai overflow:hidden,
   jadi daftarnya terpotong di tepi kartu — hanya satu dua pilihan yang
   terlihat dan sulit dipilih. Sekarang daftarnya dipindah ke <body>
   dengan position:fixed, diikatkan ke tombolnya lewat koordinat layar,
   sehingga tidak ada pembungkus yang bisa memotongnya. Tingginya juga
   menyesuaikan ruang yang benar-benar tersedia, dan membuka ke atas
   bila ruang di bawah sempit.
   ================================================================ */
/* ============================================================
   PEMILIH RENTANG TANGGAL
   Satu tombol, satu kalender. Klik pertama menetapkan tanggal awal,
   klik kedua tanggal akhir — tidak perlu dua kotak tanggal terpisah.
   ============================================================ */
var _RT = {};

function rtIso(d){
  return d.getFullYear() + '-' + ('0'+(d.getMonth()+1)).slice(-2) + '-' + ('0'+d.getDate()).slice(-2);
}
function rtUrai(s){
  var p = String(s||'').split('-');
  if (p.length < 3) return null;
  var d = new Date(Number(p[0]), Number(p[1])-1, Number(p[2]));
  return isNaN(d.getTime()) ? null : d;
}
var RT_BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
var RT_HARI  = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];

/* "5 – 20 Agustus 2026" bila sebulan, "28 Jul – 3 Agu 2026" bila beda bulan. */
function rtLabel(dari, sampai){
  var a = rtUrai(dari), b = rtUrai(sampai);
  if (!a || !b) return 'Pilih rentang tanggal';
  var sng = function(d){ return RT_BULAN[d.getMonth()].slice(0,3); };
  if (dari === sampai) return a.getDate() + ' ' + RT_BULAN[a.getMonth()] + ' ' + a.getFullYear();
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth())
    return a.getDate() + ' – ' + b.getDate() + ' ' + RT_BULAN[b.getMonth()] + ' ' + b.getFullYear();
  if (a.getFullYear() === b.getFullYear())
    return a.getDate() + ' ' + sng(a) + ' – ' + b.getDate() + ' ' + sng(b) + ' ' + b.getFullYear();
  return a.getDate() + ' ' + sng(a) + ' ' + a.getFullYear() + ' – ' + b.getDate() + ' ' + sng(b) + ' ' + b.getFullYear();
}

function rentangHTML(id, dari, sampai, opsi){
  opsi = opsi || {};
  var kls = 'rt' + (opsi.rapat ? ' rt-rapat' : '');
  var teks = (dari && sampai) ? rtLabel(dari, sampai) : (opsi.kosong || 'Pilih rentang tanggal');
  return '<div class="'+kls+'" id="'+id+'_wrap">'
    + '<button type="button" class="rt-btn'+((dari&&sampai)?'':' rt-hampa')+'" id="'+id+'_btn" aria-haspopup="dialog">'
    + '<span class="rt-ic" aria-hidden="true">'+SVG_ICONS.kalender+'</span>'
    + '<span class="rt-teks" id="'+id+'_teks">'+esc(teks)+'</span>'
    + '<span class="rt-car" aria-hidden="true">▾</span>'
    + '</button></div>';
}

function rentangNilai(id){
  var s = _RT[id] || {};
  return { dari: s.dari || '', sampai: s.sampai || '' };
}

function rentangPasang(id, opsi){
  opsi = opsi || {};
  var btn = el(id + '_btn');
  if (!btn) return;

  var lama = _RT[id];
  if (lama && lama.pop && lama.pop.parentNode) lama.pop.parentNode.removeChild(lama.pop);

  var pop = document.createElement('div');
  pop.className = 'dropdown-popover datepicker-enhanced-popover rt-pop hidden';

  var s = _RT[id] = {
    dari: opsi.dari || '', sampai: opsi.sampai || '',
    tahap: 'awal', bayang: '', pop: pop, btn: btn,
    onTerap: opsi.onTerap || null,
    bolehKosong: opsi.bolehKosong === true,
    kosong: opsi.kosong || 'Semua tanggal'
  };
  var awal = rtUrai(s.dari) || new Date();
  s.lihat = new Date(awal.getFullYear(), awal.getMonth(), 1);

  pop.addEventListener('mousedown', function(e){ e.stopPropagation(); });
  pop.addEventListener('click', function(e){ e.stopPropagation(); });

  btn.addEventListener('click', function(e){
    e.stopPropagation();
    var tertutup = pop.classList.contains('hidden');
    popTutupSemua(pop);
    if (!tertutup){ pop.classList.add('hidden'); return; }
    s.tahap = 'awal'; s.bayang = '';
    var a = rtUrai(s.dari) || new Date();
    s.lihat = new Date(a.getFullYear(), a.getMonth(), 1);
    rtGambar(id);
    popBuka(btn, pop);
  });

  rtGambar(id);
  rtTeksBaru(id);
}

function rtTeksBaru(id){
  var s = _RT[id]; if (!s) return;
  var isi = !!(s.dari && s.sampai);
  var t = el(id + '_teks');
  if (t) t.textContent = isi ? rtLabel(s.dari, s.sampai) : (s.bolehKosong ? s.kosong : 'Pilih rentang tanggal');
  if (s.btn) s.btn.classList.toggle('rt-hampa', !isi);
}

/* Kosongkan pilihan — dipakai saringan yang boleh "semua tanggal". */
function rtHapus(id){
  var s = _RT[id]; if (!s) return;
  s.dari = ''; s.sampai = ''; s.tahap = 'awal'; s.bayang = '';
  rtGambar(id); rtTeksBaru(id);
  s.pop.classList.add('hidden');
  if (s.onTerap) s.onTerap('', '');
}

function rtGambar(id){
  var s = _RT[id]; if (!s) return;
  var v = s.lihat;
  var thn = v.getFullYear(), bln = v.getMonth();
  var pertama = new Date(thn, bln, 1);
  var jmlHari = new Date(thn, bln + 1, 0).getDate();
  var geser = pertama.getDay();
  var hariIni = rtIso(new Date());

  var lo = s.dari, hi = s.sampai;
  if (s.tahap === 'akhir' && s.dari && s.bayang){
    lo = s.dari < s.bayang ? s.dari : s.bayang;
    hi = s.dari < s.bayang ? s.bayang : s.dari;
  }

  var h = '<div class="rt-preset">'
    + '<button type="button" class="rt-chip" onclick="rtPreset(\''+id+'\',\'7\')">7 hari</button>'
    + '<button type="button" class="rt-chip" onclick="rtPreset(\''+id+'\',\'30\')">30 hari</button>'
    + '<button type="button" class="rt-chip" onclick="rtPreset(\''+id+'\',\'bln\')">Bulan ini</button>'
    + '<button type="button" class="rt-chip" onclick="rtPreset(\''+id+'\',\'blnLalu\')">Bulan lalu</button>'
    + '<button type="button" class="rt-chip" onclick="rtPreset(\''+id+'\',\'thn\')">Tahun ini</button>'
    + '</div>';

  h += '<div class="rt-head">'
    + '<button type="button" class="rt-nav" onclick="rtGeser(\''+id+'\',-1)" aria-label="Bulan sebelumnya">‹</button>'
    + '<div class="rt-judul">'+RT_BULAN[bln]+' '+thn+'</div>'
    + '<button type="button" class="rt-nav" onclick="rtGeser(\''+id+'\',1)" aria-label="Bulan berikutnya">›</button>'
    + '</div>';

  h += '<div class="rt-hari">' + RT_HARI.map(function(x){ return '<span>'+x+'</span>'; }).join('') + '</div>';
  h += '<div class="rt-grid">';
  for (var i = 0; i < geser; i++) h += '<span class="rt-kosong"></span>';
  for (var d = 1; d <= jmlHari; d++){
    var iso = thn + '-' + ('0'+(bln+1)).slice(-2) + '-' + ('0'+d).slice(-2);
    h += '<button type="button" class="rt-sel' + (iso === hariIni ? ' kini' : '') + '" data-iso="'+iso+'"'
      + ' onclick="rtKlik(\''+id+'\',\''+iso+'\')" onmouseenter="rtBayang(\''+id+'\',\''+iso+'\')">'+d+'</button>';
  }
  h += '</div>';

  h += '<div class="rt-kaki">'
    + '<span class="rt-info" id="'+id+'_info"></span>'
    + (s.bolehKosong ? '<button type="button" class="rt-hapus" onclick="rtHapus(\''+id+'\')">Semua</button>' : '')
    + '<button type="button" class="rt-terap" onclick="rtTutup(\''+id+'\')">Selesai</button>'
    + '</div>';

  s.pop.innerHTML = h;
  rtTandai(id);
  if (!s.pop.classList.contains('hidden')) popUkur(s.btn, s.pop);
}

/* Menandai ujung dan pita rentang dengan mengubah kelas pada tombol yang
   SUDAH ada. Versi awal membangun ulang seluruh kalender tiap kali kursor
   pindah hari — transisi CSS jadi tidak pernah sempat berjalan dan geraknya
   patah-patah. Sekarang yang berubah hanya kelasnya. */
function rtTandai(id){
  var s = _RT[id]; if (!s || !s.pop) return;
  var lo = s.dari, hi = s.sampai;
  if (s.tahap === 'akhir' && s.dari && s.bayang){
    lo = s.dari < s.bayang ? s.dari : s.bayang;
    hi = s.dari < s.bayang ? s.bayang : s.dari;
  }
  var hariIni = rtIso(new Date());
  s.pop.querySelectorAll('.rt-sel').forEach(function(b){
    var iso = b.getAttribute('data-iso');
    var k = ['rt-sel'];
    if (iso === hariIni) k.push('kini');
    if (lo && hi && iso > lo && iso < hi) k.push('dalam');
    if (lo && hi && iso === lo && iso === hi) k.push('tunggal');
    else if (iso === lo) k.push('ujung awal');
    else if (iso === hi) k.push('ujung akhir');
    var baru = k.join(' ');
    if (b.className !== baru) b.className = baru;
  });
  var info = s.pop.querySelector('#' + id + '_info');
  if (info){
    info.innerHTML = s.tahap === 'akhir' ? 'Pilih <b>tanggal akhir</b>'
      : (s.dari && s.sampai) ? esc(rtLabel(s.dari, s.sampai))
      : 'Klik <b>tanggal awal</b>';
  }
}

function rtGeser(id, delta){
  var s = _RT[id]; if (!s) return;
  s.lihat = new Date(s.lihat.getFullYear(), s.lihat.getMonth() + delta, 1);
  rtGambar(id);
}

function rtBayang(id, iso){
  var s = _RT[id]; if (!s || s.tahap !== 'akhir' || !s.dari) return;
  if (s.bayang === iso) return;
  s.bayang = iso;
  rtTandai(id);
}

function rtKlik(id, iso){
  var s = _RT[id]; if (!s) return;
  if (s.tahap === 'awal'){
    s.dari = iso; s.sampai = ''; s.bayang = iso; s.tahap = 'akhir';
    rtTandai(id); rtTeksBaru(id);
    return;
  }
  /* Klik kedua: urutan tanggal dirapikan sendiri bila terbalik. */
  if (iso < s.dari){ s.sampai = s.dari; s.dari = iso; }
  else s.sampai = iso;
  s.tahap = 'awal'; s.bayang = '';
  rtTandai(id); rtTeksBaru(id);
  /* jeda pendek supaya pita rentang sempat terlihat sebelum menutup */
  setTimeout(function(){ rtSelesai(id); }, 180);
}

function rtPreset(id, jenis){
  var s = _RT[id]; if (!s) return;
  var n = new Date(), a, b;
  if (jenis === '7'){ b = n; a = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 6); }
  else if (jenis === '30'){ b = n; a = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 29); }
  else if (jenis === 'bln'){ a = new Date(n.getFullYear(), n.getMonth(), 1); b = new Date(n.getFullYear(), n.getMonth()+1, 0); }
  else if (jenis === 'blnLalu'){ a = new Date(n.getFullYear(), n.getMonth()-1, 1); b = new Date(n.getFullYear(), n.getMonth(), 0); }
  else { a = new Date(n.getFullYear(), 0, 1); b = new Date(n.getFullYear(), 11, 31); }
  s.dari = rtIso(a); s.sampai = rtIso(b);
  s.tahap = 'awal'; s.bayang = '';
  s.lihat = new Date(a.getFullYear(), a.getMonth(), 1);
  rtGambar(id); rtTeksBaru(id);
  rtSelesai(id);
}

function rtTutup(id){
  var s = _RT[id]; if (!s) return;
  /* "Selesai" ditekan saat baru satu tanggal terpilih: dianggap satu hari. */
  if (s.tahap === 'akhir' && s.dari && !s.sampai){
    s.sampai = s.dari; s.tahap = 'awal'; s.bayang = '';
    rtGambar(id); rtTeksBaru(id);
  }
  s.pop.classList.add('hidden');
  if (s.dari && s.sampai && s.onTerap) s.onTerap(s.dari, s.sampai);
}

function rtSelesai(id){
  var s = _RT[id]; if (!s) return;
  s.pop.classList.add('hidden');
  if (s.onTerap) s.onTerap(s.dari, s.sampai);
}

var _POP_DAFTAR = [];

function popUkur(btn, pop){
  var r = btn.getBoundingClientRect();
  var vw = window.innerWidth, vh = window.innerHeight;
  /* Kalender tidak boleh dipotong lalu digulir — bentuknya harus utuh,
     jadi tingginya dibiarkan apa adanya dan letaknya yang digeser. */
  var kaku = pop.classList.contains('datepicker-enhanced-popover');

  var minLebar = pop.classList.contains('rt-pop') ? 304 : (kaku ? 268 : 210);
  var lebar = Math.min(Math.max(r.width, minLebar), vw - 16);
  var kiri  = Math.min(Math.max(8, r.left), Math.max(8, vw - lebar - 8));

  pop.style.position = 'fixed';
  pop.style.width = lebar + 'px';
  pop.style.left = kiri + 'px';
  pop.style.right = 'auto';
  pop.style.margin = '0';

  if (kaku){
    pop.style.setProperty('max-height', 'none', 'important');
    var perlu = Math.min(pop.offsetHeight || 340, vh - 16);
    var atas = r.bottom + 6;
    if (atas + perlu > vh - 8) atas = r.top - 6 - perlu;        // coba buka ke atas
    if (atas < 8) atas = Math.max(8, vh - perlu - 8);           // masih mepet: rapatkan ke tepi layar
    pop.style.bottom = 'auto';
    pop.style.top = atas + 'px';
    pop.style.transformOrigin = (atas < r.top ? 'bottom left' : 'top left');
    return;
  }

  var ruangBawah = vh - r.bottom - 14;
  var ruangAtas  = r.top - 14;
  var keAtas = (ruangBawah < 240 && ruangAtas > ruangBawah);
  var tinggi = Math.max(150, Math.min(420, keAtas ? ruangAtas : ruangBawah));

  pop.style.setProperty('max-height', tinggi + 'px', 'important');
  if (keAtas){
    pop.style.top = 'auto';
    pop.style.bottom = (vh - r.top + 6) + 'px';
    pop.style.transformOrigin = 'bottom left';
  } else {
    pop.style.bottom = 'auto';
    pop.style.top = (r.bottom + 6) + 'px';
    pop.style.transformOrigin = 'top left';
  }

  var cari = pop.querySelector('.dropdown-search');
  var sec  = pop.querySelector('.dropdown-section');
  if (sec) sec.style.setProperty('max-height', Math.max(90, tinggi - (cari ? 52 : 10)) + 'px', 'important');
}

function popTutupSemua(kecuali){
  document.querySelectorAll('.select-enhanced-popover, .datepicker-enhanced-popover').forEach(function(p){
    if (p !== kecuali) p.classList.add('hidden');
  });
}

function popDaftarkan(btn, pop){
  var ada = false;
  _POP_DAFTAR.forEach(function(x){ if (x.pop === pop) ada = true; });
  if (!ada) _POP_DAFTAR.push({ btn: btn, pop: pop });
}

function popBuka(btn, pop){
  if (pop.parentNode !== document.body) document.body.appendChild(pop);
  popDaftarkan(btn, pop);
  pop.classList.remove('hidden');
  popUkur(btn, pop);
}

/* Buang daftar yatim: tombol pemiliknya sudah hilang dari halaman
   (mis. panel di-render ulang) supaya tidak menumpuk di <body>. */
function popBersihkan(){
  for (var i = _POP_DAFTAR.length - 1; i >= 0; i--){
    var x = _POP_DAFTAR[i];
    if (!document.body.contains(x.btn)){
      if (x.pop.parentNode) x.pop.parentNode.removeChild(x.pop);
      _POP_DAFTAR.splice(i, 1);
    }
  }
}

(function(){
  function ikuti(){
    for (var i = _POP_DAFTAR.length - 1; i >= 0; i--){
      var x = _POP_DAFTAR[i];
      if (!document.body.contains(x.btn)) continue;
      if (!x.pop.classList.contains('hidden')) popUkur(x.btn, x.pop);
    }
  }
  window.addEventListener('scroll', ikuti, true);
  window.addEventListener('resize', ikuti);
  document.addEventListener('keydown', function(e){
    if (e.key === 'Escape') popTutupSemua(null);
  });
})();

/* Sorot pilihan dengan panah atas/bawah lalu Enter. */
function popSorot(pop, arah){
  var items = [].slice.call(pop.querySelectorAll('.dropdown-item')).filter(function(it){ return it.style.display !== 'none'; });
  if (!items.length) return;
  var kini = -1;
  items.forEach(function(it, i){ if (it.classList.contains('sorot')) kini = i; });
  if (kini < 0) items.forEach(function(it, i){ if (it.classList.contains('active')) kini = i; });
  var next = kini + arah;
  if (next < 0) next = items.length - 1;
  if (next >= items.length) next = 0;
  items.forEach(function(it){ it.classList.remove('sorot'); });
  items[next].classList.add('sorot');
  items[next].scrollIntoView({ block: 'nearest' });
}
function popPilihSorotan(pop){
  var it = pop.querySelector('.dropdown-item.sorot') ||
           [].slice.call(pop.querySelectorAll('.dropdown-item')).filter(function(x){ return x.style.display !== 'none'; })[0];
  if (it) it.click();
}

function enhanceSelects(containerId) {
  var parent = containerId ? (typeof containerId === 'string' ? el(containerId) : containerId) : document;
  if (!parent) return;

  popBersihkan();

  var wrappers = parent.querySelectorAll('.select-enhanced');
  wrappers.forEach(function(w) {
    var sel = w.nextSibling;
    if (!sel || sel.tagName !== 'SELECT') {
      if (w.__pop && w.__pop.parentNode) w.__pop.parentNode.removeChild(w.__pop);
      w.remove();
    }
  });

  var selects = parent.querySelectorAll('select');
  selects.forEach(function(sel) {
    if (sel.id === 'f_rekeningId' && sel.options.length <= 1 && sel.options[0] && sel.options[0].value === '') {
      return;
    }

    var prev = sel.previousSibling;
    if (prev && prev.classList && prev.classList.contains('select-enhanced')) {
      var popLama = prev.__pop;
      var popItems = popLama ? popLama.querySelectorAll('.dropdown-item') : [];
      if (popLama && popItems.length === sel.options.length) {
        /* isi masih sama — cukup segarkan label & tanda pilihan */
        var btnText = prev.querySelector('.select-enhanced-btn span');
        if (btnText && sel.options[sel.selectedIndex]) {
          btnText.textContent = sel.options[sel.selectedIndex].textContent;
        }
        popItems.forEach(function(item, idx) {
          item.classList.toggle('active', sel.selectedIndex === idx);
          item.classList.remove('sorot');
        });
        return;
      }
      if (popLama && popLama.parentNode) popLama.parentNode.removeChild(popLama);
      prev.remove();
    }

    sel.style.display = 'none';

    var container = document.createElement('div');
    container.className = 'custom-dropdown select-enhanced';

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-dropdown select-enhanced-btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');

    var btnText = document.createElement('span');
    btnText.className = 'sel-teks';
    btnText.textContent = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].textContent : '- pilih -';
    btn.appendChild(btnText);

    var chevron = document.createElement('span');
    chevron.className = 'sel-chev';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>';
    btn.appendChild(chevron);

    var popover = document.createElement('div');
    popover.className = 'dropdown-popover select-enhanced-popover sel-pop hidden';
    popover.setAttribute('role', 'listbox');

    var searchInput = null;
    if (sel.options.length > 6 || sel.id === 'f_rekeningId') {
      var searchDiv = document.createElement('div');
      searchDiv.className = 'dropdown-search';
      searchInput = document.createElement('input');
      searchInput.type = 'text';
      searchInput.placeholder = 'Cari…';
      searchInput.className = 'dropdown-search-input';
      searchInput.addEventListener('click', function(e) { e.stopPropagation(); });
      searchDiv.appendChild(searchInput);
      popover.appendChild(searchDiv);
    }

    var section = document.createElement('div');
    section.className = 'dropdown-section';

    for (var i = 0; i < sel.options.length; i++) {
      var opt = sel.options[i];
      var item = document.createElement('div');
      item.className = 'dropdown-item' + (sel.selectedIndex === i ? ' active' : '');
      item.setAttribute('role', 'option');
      item.textContent = opt.textContent;
      item.setAttribute('data-value', opt.value);

      item.addEventListener('click', (function(oIdx, text) {
        return function(e) {
          e.stopPropagation();
          sel.selectedIndex = oIdx;
          btnText.textContent = text;
          var evt = document.createEvent('HTMLEvents');
          evt.initEvent('change', true, true);
          sel.dispatchEvent(evt);
          if (sel.onchange) sel.onchange();
          popover.classList.add('hidden');
          btn.setAttribute('aria-expanded', 'false');
          section.querySelectorAll('.dropdown-item').forEach(function(x, k){
            x.classList.toggle('active', k === oIdx);
            x.classList.remove('sorot');
          });
        };
      })(i, opt.textContent));

      section.appendChild(item);
    }

    if (searchInput) {
      searchInput.addEventListener('input', function(e) {
        var q = e.target.value.toLowerCase().trim();
        var terlihat = 0;
        section.querySelectorAll('.dropdown-item').forEach(function(item) {
          var cocok = item.textContent.toLowerCase().indexOf(q) >= 0;
          item.style.display = cocok ? '' : 'none';
          item.classList.remove('sorot');
          if (cocok) terlihat++;
        });
        var kosong = popover.querySelector('.dropdown-kosong');
        if (!terlihat) {
          if (!kosong) {
            kosong = document.createElement('div');
            kosong.className = 'dropdown-kosong';
            kosong.textContent = 'Tidak ada yang cocok';
            section.appendChild(kosong);
          }
          kosong.style.display = '';
        } else if (kosong) { kosong.style.display = 'none'; }
      });
      searchInput.addEventListener('keydown', function(e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); popSorot(popover, 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); popSorot(popover, -1); }
        else if (e.key === 'Enter') { e.preventDefault(); popPilihSorotan(popover); }
      });
    }

    popover.appendChild(section);
    container.appendChild(btn);
    container.__pop = popover;

    sel.parentNode.insertBefore(container, sel);

    btn.addEventListener('keydown', function(e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (popover.classList.contains('hidden')) btn.click();
        else popSorot(popover, e.key === 'ArrowDown' ? 1 : -1);
      } else if (e.key === 'Enter' && !popover.classList.contains('hidden')) {
        e.preventDefault(); popPilihSorotan(popover);
      }
    });

    btn.addEventListener('click', function(e) {
      e.stopPropagation();
      var tertutup = popover.classList.contains('hidden');
      popTutupSemua(popover);
      if (!tertutup) {
        popover.classList.add('hidden');
        btn.setAttribute('aria-expanded', 'false');
        return;
      }
      popBuka(btn, popover);
      btn.setAttribute('aria-expanded', 'true');
      section.querySelectorAll('.dropdown-item').forEach(function(x){
        x.classList.remove('sorot');
        x.style.display = '';
      });
      var kosong = popover.querySelector('.dropdown-kosong');
      if (kosong) kosong.style.display = 'none';
      /* pilihan yang sedang aktif ditaruh di tengah daftar supaya jelas
         masih ada pilihan di atas maupun di bawahnya */
      var aktif = section.querySelector('.dropdown-item.active');
      if (aktif) aktif.scrollIntoView({ block: 'center' });
      if (searchInput) {
        searchInput.value = '';
        setTimeout(function(){ searchInput.focus(); }, 30);
      }
    });
  });
}

/* v8: dulu blok ini memindai SELURUH DOM tiap 250ms (4x per detik, selamanya)
   walau tidak ada yang berubah — sumber jank yang konstan, terasa saat mengetik
   dan scroll. Sekarang scan hanya jalan kalau DOM benar-benar berubah:
   MutationObserver menandai "kotor", tick 800ms yang mengerjakannya, observer
   dilepas selama proses agar perubahan buatannya sendiri tidak memicu loop. */
var __enhDirty = true, __enhObs = null;
function runEnhancers() {
  if (document.hidden || !__enhDirty) return;
  __enhDirty = false;
  if (__enhObs) __enhObs.disconnect();
  try {
    enhanceSelects();
    enhanceDatePickers();
  } catch(e) {}
  if (__enhObs && document.body) {
    __enhObs.observe(document.body, { childList: true, subtree: true });
  }
}
(function() {
  function start() {
    __enhObs = new MutationObserver(function() { __enhDirty = true; });
    __enhObs.observe(document.body, { childList: true, subtree: true });
    runEnhancers();
  }
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);

  setInterval(runEnhancers, 800);
  // jaring pengaman: paksa satu scan tiap 5 detik kalau ada perubahan yang terlewat
  setInterval(function() { __enhDirty = true; }, 5000);
  document.addEventListener('visibilitychange', function() {
    if (!document.hidden) { __enhDirty = true; runEnhancers(); }
  });
})();

function formatIndoDate(dStr) {
  if (!dStr) return '- pilih tanggal -';
  var parts = dStr.split('T')[0].split('-');
  if (parts.length === 3) {
    var day = Number(parts[2]);
    var month = Number(parts[1]);
    var year = Number(parts[0]);
    return day + ' ' + (BULAN[month] || '') + ' ' + year;
  }
  return dStr;
}

function renderCalendarGrid(container, selectedDateStr, currentViewDate, onSelect) {
  var viewYear = currentViewDate.getFullYear();
  var viewMonth = currentViewDate.getMonth();
  
  var selected = selectedDateStr ? new Date(selectedDateStr) : null;
  
  var header = document.createElement('div');
  header.className = 'calendar-header';
  header.style.display = 'flex';
  header.style.alignItems = 'center';
  header.style.justifyContent = 'space-between';
  header.style.padding = '10px 14px';
  header.style.borderBottom = '1px solid var(--border)';
  
  var prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'calendar-nav-btn';
  prevBtn.innerHTML = '‹';
  prevBtn.onclick = function(e) {
    e.stopPropagation();
    currentViewDate.setMonth(viewMonth - 1);
    rebuild();
  };
  
  var title = document.createElement('div');
  title.className = 'calendar-title';
  title.style.fontWeight = '700';
  title.style.fontSize = '13.5px';
  title.textContent = (BULAN[viewMonth + 1] || '') + ' ' + viewYear;
  title.style.cursor = 'pointer';
  title.onclick = function(e) {
    e.stopPropagation();
    renderYearPicker(container, selectedDateStr, currentViewDate, onSelect);
  };
  
  var nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'calendar-nav-btn';
  nextBtn.innerHTML = '›';
  nextBtn.onclick = function(e) {
    e.stopPropagation();
    currentViewDate.setMonth(viewMonth + 1);
    rebuild();
  };
  
  header.appendChild(prevBtn);
  header.appendChild(title);
  header.appendChild(nextBtn);
  
  var grid = document.createElement('div');
  grid.className = 'calendar-grid';
  grid.style.display = 'grid';
  grid.style.gridTemplateColumns = 'repeat(7, 1fr)';
  grid.style.gap = '4px';
  grid.style.padding = '10px';
  
  var weekdays = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  weekdays.forEach(function(day) {
    var cell = document.createElement('div');
    cell.className = 'calendar-weekday';
    cell.textContent = day;
    cell.style.textAlign = 'center';
    cell.style.fontSize = '11px';
    cell.style.fontWeight = '600';
    cell.style.color = 'var(--muted)';
    cell.style.padding = '4px 0';
    grid.appendChild(cell);
  });
  
  var firstDayIdx = new Date(viewYear, viewMonth, 1).getDay();
  var daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  
  var prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
  for (var i = firstDayIdx - 1; i >= 0; i--) {
    var cell = document.createElement('div');
    cell.className = 'calendar-cell calendar-cell-muted';
    cell.textContent = prevMonthDays - i;
    cell.style.textAlign = 'center';
    cell.style.padding = '6px 0';
    cell.style.fontSize = '12px';
    cell.style.opacity = '0.3';
    grid.appendChild(cell);
  }
  
  for (var day = 1; day <= daysInMonth; day++) {
    var cell = document.createElement('div');
    cell.className = 'calendar-cell';
    cell.textContent = day;
    cell.style.textAlign = 'center';
    cell.style.padding = '6px 0';
    cell.style.fontSize = '12px';
    cell.style.borderRadius = '6px';
    cell.style.cursor = 'pointer';
    cell.style.fontWeight = '500';
    cell.style.color = 'var(--text)';
    
    var cellDateStr = viewYear + '-' + ('0' + (viewMonth + 1)).slice(-2) + '-' + ('0' + day).slice(-2);
    
    if (selected && selected.getFullYear() === viewYear && selected.getMonth() === viewMonth && selected.getDate() === day) {
      cell.className += ' calendar-cell-selected';
      cell.style.background = 'var(--accent)';
      cell.style.color = '#fff';
      cell.style.fontWeight = '700';
    }
    
    cell.onclick = (function(dStr) {
      return function(e) {
        e.stopPropagation();
        onSelect(dStr);
      };
    })(cellDateStr);
    
    grid.appendChild(cell);
  }
  
  container.innerHTML = '';
  container.appendChild(header);
  container.appendChild(grid);
  
  function rebuild() {
    renderCalendarGrid(container, selectedDateStr, currentViewDate, onSelect);
  }
}

function renderYearPicker(container, selectedDateStr, currentViewDate, onSelect) {
  var header = document.createElement('div');
  header.className = 'calendar-header';
  header.style.display = 'flex';
  header.style.alignItems = 'center';
  header.style.justifyContent = 'space-between';
  header.style.padding = '10px 14px';
  header.style.borderBottom = '1px solid var(--border)';
  
  var title = document.createElement('div');
  title.style.fontWeight = '700';
  title.style.fontSize = '13.5px';
  title.textContent = 'Pilih Tahun';
  
  var backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'calendar-nav-btn';
  backBtn.innerHTML = '←';
  backBtn.onclick = function(e) {
    e.stopPropagation();
    renderCalendarGrid(container, selectedDateStr, currentViewDate, onSelect);
  };
  
  header.appendChild(title);
  header.appendChild(backBtn);
  
  var grid = document.createElement('div');
  grid.style.display = 'grid';
  grid.style.gridTemplateColumns = 'repeat(4, 1fr)';
  grid.style.gap = '8px';
  grid.style.padding = '12px';
  grid.style.maxHeight = '180px';
  grid.style.overflowY = 'auto';
  
  var curYear = new Date().getFullYear();
  for (var y = curYear + 5; y >= curYear - 10; y--) {
    var cell = document.createElement('div');
    cell.textContent = y;
    cell.style.textAlign = 'center';
    cell.style.padding = '8px 0';
    cell.style.fontSize = '13px';
    cell.style.cursor = 'pointer';
    cell.style.borderRadius = '6px';
    cell.style.color = 'var(--text)';
    
    if (y === currentViewDate.getFullYear()) {
      cell.style.background = 'var(--accent-soft)';
      cell.style.color = 'var(--accent-d)';
      cell.style.fontWeight = '700';
    }
    
    cell.onclick = (function(yr) {
      return function(e) {
        e.stopPropagation();
        currentViewDate.setFullYear(yr);
        renderCalendarGrid(container, selectedDateStr, currentViewDate, onSelect);
      };
    })(y);
    
    grid.appendChild(cell);
  }
  
  container.innerHTML = '';
  container.appendChild(header);
  container.appendChild(grid);
}

function enhanceDatePickers(containerId) {
  var parent = containerId ? (typeof containerId === 'string' ? el(containerId) : containerId) : document;
  if (!parent) return;
  
  var wrappers = parent.querySelectorAll('.datepicker-enhanced');
  wrappers.forEach(function(w) {
    var inp = w.nextSibling;
    if (!inp || inp.tagName !== 'INPUT' || inp.type !== 'date') {
      if (w.__pop && w.__pop.parentNode) w.__pop.parentNode.removeChild(w.__pop);
      w.remove();
    }
  });

  var dateInputs = parent.querySelectorAll('input[type="date"]');
  dateInputs.forEach(function(inp) {
    var prev = inp.previousSibling;
    if (prev && prev.classList && prev.classList.contains('datepicker-enhanced')) {
      var btnText = prev.querySelector('.datepicker-enhanced-btn span');
      if (btnText) {
        btnText.textContent = formatIndoDate(inp.value);
      }
      return;
    }
    
    inp.style.display = 'none';
    
    var container = document.createElement('div');
    container.className = 'custom-dropdown datepicker-enhanced';
    container.__pop = null;
    container.style.width = '100%';
    
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-dropdown datepicker-enhanced-btn';
    btn.style.width = '100%';
    btn.style.justifyContent = 'space-between';
    
    btn.style.background = 'var(--surface)';
    btn.style.border = '1px solid var(--border)';
    btn.style.color = 'var(--text)';
    btn.style.padding = '10px 12px';
    btn.style.borderRadius = '10px';
    btn.style.fontSize = '14px';
    btn.style.fontWeight = '500';
    btn.style.minWidth = '0';
    
    var btnText = document.createElement('span');
    btnText.textContent = formatIndoDate(inp.value);
    btn.appendChild(btnText);
    
    var calendarIcon = document.createElement('span');
    calendarIcon.innerHTML = SVG_ICONS.kalender;
    calendarIcon.style.fontSize = '13px';
    calendarIcon.style.opacity = '0.6';
    btn.appendChild(calendarIcon);
    
    var popover = document.createElement('div');
    popover.className = 'dropdown-popover datepicker-enhanced-popover hidden';
    popover.style.width = '260px';
    popover.style.left = '0';
    popover.style.right = 'auto';
    popover.style.boxSizing = 'border-box';
    popover.style.padding = '0';
    popover.style.background = 'var(--surface)';
    popover.style.border = '1px solid var(--border)';
    
    container.appendChild(btn);
    container.__pop = popover;

    inp.parentNode.insertBefore(container, inp);

    var currentViewDate = inp.value ? new Date(inp.value) : new Date();
    
    btn.addEventListener('click', function(e) {
      e.stopPropagation();
      var isHidden = popover.classList.contains('hidden');
      document.querySelectorAll('.datepicker-enhanced-popover, .select-enhanced-popover').forEach(function(p) {
        p.classList.add('hidden');
      });
      if (isHidden) {
        popBuka(btn, popover);   /* kalender ikut dipasang di <body> agar tidak terpotong kartu */
        renderCalendarGrid(popover, inp.value, currentViewDate, function(selectedDateStr) {
          inp.value = selectedDateStr;
          btnText.textContent = formatIndoDate(selectedDateStr);
          
          var evt = document.createEvent('HTMLEvents');
          evt.initEvent('change', true, true);
          inp.dispatchEvent(evt);
          if (inp.onchange) inp.onchange();
          
          popover.classList.add('hidden');
        });
        /* Tinggi kalender baru diketahui setelah gridnya digambar, dan berubah
           lagi saat ganti bulan (5 atau 6 baris), jadi letaknya dihitung ulang
           supaya kotaknya selalu utuh di layar. */
        popUkur(btn, popover);
        if (!popover.__ukurTerpasang) {
          popover.__ukurTerpasang = true;
          popover.addEventListener('click', function(){
            setTimeout(function(){
              if (!popover.classList.contains('hidden')) popUkur(btn, popover);
            }, 0);
          });
        }
      }
    });
  });
}

/* Klik di luar menutup daftar. Daftar sekarang berada di <body>, jadi
   pengecekan tidak bisa lagi lewat .closest('.custom-dropdown') dari
   popovernya — yang diperiksa adalah letak klik itu sendiri. */
document.addEventListener('click', function(e) {
  if (e.target.closest && e.target.closest('.select-enhanced-popover, .datepicker-enhanced-popover, .custom-dropdown, .rt')) return;
  popTutupSemua(null);
});

/* ============ MUTASI BANK ============ */
window.MUTASI_PARSED_ROWS = [];

function viewMutasi() {
  // tanpa spinner: konten lama tetap tampil meredup & blur sampai data tiba
  gas('apiListMutasi')(TOKEN).then(function(rows) {
    renderMutasi(rows);
  }).catch(handleErr);
}

function renderMutasi(rows) {
  var totalD = 0, totalK = 0;
  rows.forEach(function(r) {
    if (r.tipe === 'D') totalD += Number(r.nominal) || 0;
    else totalK += Number(r.nominal) || 0;
  });

  var h = '<div class="page-head">' +
    '  <div>' +
    '    <h1>Mutasi Rekening Bank</h1>' +
    '    <div class="desc">Riwayat mutasi bank yang pernah diimpor</div>' +
    '  </div>' +
    '  <button class="btn btn-primary" onclick="openImportMutasiModal()">'+SVG_ICONS.unggah+' Impor Berkas Mutasi</button>' +
    '</div>';

  h += '<div class="stats" style="grid-template-columns: repeat(auto-fit, minmax(240px, 1fr))">' +
    '  <div class="stat"><div class="lbl">Total Penarikan (Debet)</div><div class="val" style="color:var(--red)">' + rp(totalD) + '</div></div>' +
    '  <div class="stat"><div class="lbl">Total Penerimaan (Kredit)</div><div class="val" style="color:var(--green)">' + rp(totalK) + '</div></div>' +
    '  <div class="stat"><div class="lbl">Total Transaksi</div><div class="val">' + rows.length + ' Baris</div></div>' +
    '</div>';

  h += '<div class="table-wrap">' +
    '  <div class="toolbar">' +
    '    <div class="field" style="margin:0;flex:1"><label for="mutasi_search" class="sr-only">Cari deskripsi mutasi</label><input type="text" id="mutasi_search" placeholder="Cari deskripsi..." aria-label="Cari deskripsi mutasi" oninput="filterMutasiTable()" style="padding:6px 10px;font-size:12.5px"></div>' +
    '  </div>' +
    '  <div style="overflow:auto">' +
    '    <table id="mutasiTable">' +
    '      <thead>' +
    '        <tr>' +
    '          <th>Tanggal</th>' +
    '          <th>Keterangan / Deskripsi</th>' +
    '          <th>Tipe</th>' +
    '          <th>Nominal</th>' +
    '          <th>Tanggal Impor</th>' +
    '        </tr>' +
    '      </thead>' +
    '      <tbody>';

  if (rows.length === 0) {
    h += '<tr><td colspan="5"><div class="empty"><div class="big">'+SVG_ICONS.bsrTukar+'</div>Belum ada data mutasi terimpor. Silakan import berkas baru.</div></td></tr>';
  } else {
    rows.forEach(function(r) {
      var badge = r.tipe === 'D' ? '<span class="badge red">DEBET (Keluar)</span>' : '<span class="badge green">KREDIT (Masuk)</span>';
      var amtColor = r.tipe === 'D' ? 'color:var(--red)' : 'color:var(--green)';
      h += '<tr class="mutasi-row"><td>' + fdate(r.tanggal) + '</td><td><b>' + esc(r.deskripsi) + '</b></td><td>' + badge + '</td><td style="font-weight:700;' + amtColor + '">' + rp(r.nominal) + '</td><td class="muted">' + fdate(r.dibuat) + '</td></tr>';
    });
  }

  h += '      </tbody>' +
    '    </table>' +
    '  </div>' +
    '</div>';

  el('content').innerHTML = h;
}

function filterMutasiTable() {
  var q = el('mutasi_search').value.toLowerCase();
  var rows = document.querySelectorAll('.mutasi-row');
  rows.forEach(function(row) {
    var txt = row.textContent.toLowerCase();
    row.style.display = txt.indexOf(q) >= 0 ? '' : 'none';
  });
}

function openImportMutasiModal() {
  // Dynamically load mammoth, tesseract, and pdf.js if not already loaded
  if (!window.mammoth) {
    var s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js';
    document.head.appendChild(s);
  }
  if (!window.pdfjsLib) {
    var s2 = document.createElement('script');
    s2.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.min.js';
    document.head.appendChild(s2);
  }
  if (!window.Tesseract) {
    var s3 = document.createElement('script');
    s3.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js';
    document.head.appendChild(s3);
  }

  window.MUTASI_PARSED_ROWS = [];

  var rekList = CACHE.rekening || [];
  var rekOpts = rekList.map(function(r) {
    return '<option value="' + esc(r.id) + '">' + esc(r.namaBank + ' ' + r.nomor + ' (' + r.atasNama + ')') + '</option>';
  }).join('');

  var frList = frDaftar();
  var frOpts = frList.map(function(f) {
    var val = typeof f === 'string' ? f : f.nama;
    return '<option value="' + esc(val) + '">' + esc(val) + '</option>';
  }).join('');

  /* Bentuknya disamakan dengan modal impor jurnal: pengantar dipadatkan
     jadi satu blok tipis, sisanya milik pratinjau baris mutasi. */
  var b = '<div class="imp-atas">' +
    '<div class="imp-drop" onclick="el(\'mutasi_file_input\').click()">' +
    '<span class="imp-drop-ic" aria-hidden="true">' + IKON_UNGGAH + '</span>' +
    '<span class="imp-drop-tx"><b>Pilih berkas mutasi bank</b>' +
    '<span class="imp-drop-d">Teks, CSV, PDF, Word, Excel, atau foto buku tabungan (dibaca dengan OCR)</span></span>' +
    '<span class="imp-drop-btn">Telusuri</span>' +
    '</div>' +
    '<input type="file" id="mutasi_file_input" accept=".txt,.csv,.pdf,.docx,.xlsx,.png,.jpg,.jpeg" onchange="processMutasiFile()" style="display:none">' +
    '<div class="imp-opsi imp-opsi-2">' +
    '  <div class="field"><label>Rekening bawaan</label>' +
    '    <select id="import_default_rekening">' + rekOpts + '</select></div>' +
    '  <div class="field"><label>Fundraising bawaan</label>' +
    '    <select id="import_default_fundraising">' + frOpts + '</select></div>' +
    '</div>' +
    '</div>' +
    '<div id="mutasiParseStatus" class="imp-stat-baris"></div>' +
    '<div id="mutasiPreview"><div class="imp-kosong">Baris mutasi akan muncul di sini setelah berkas dibaca.</div></div>';

  var f = '<button class="btn btn-ghost" onclick="closeModal()">Batal</button>' +
    '<button class="btn btn-primary hidden" id="mutasiSimpanBtn" onclick="saveMutasiImport()">'+SVG_ICONS.simpan+' Simpan Mutasi</button>';

  openModal('Import Mutasi Bank (Multi-format)', b, f);
  var mc = el('modalCard');
  if (mc) mc.classList.add('import-modal', 'mutasi-modal');
}

function processMutasiFile() { if(!siapXLSX()) return;
  var fileInp = el('mutasi_file_input');
  if (!fileInp || !fileInp.files.length) return;
  var file = fileInp.files[0];

  el('mutasiParseStatus').innerHTML = '⏳ Sedang memproses & mengekstrak data berkas...';
  el('mutasiPreview').innerHTML = '';
  el('mutasiSimpanBtn').classList.add('hidden');

  var reader = new FileReader();

  if (file.name.endsWith('.txt')) {
    reader.onload = function(e) {
      var text = e.target.result;
      handleMutasiTextParsed(text);
    };
    reader.readAsText(file);
  } 
  else if (file.name.endsWith('.csv')) {
    reader.onload = function(e) {
      var text = e.target.result;
      handleMutasiCSV(text);
    };
    reader.readAsText(file);
  } 
  else if (file.name.endsWith('.docx')) {
    reader.onload = function(e) {
      var arrayBuffer = e.target.result;
      window.mammoth.extractRawText({ arrayBuffer: arrayBuffer }).then(function(result) {
        handleMutasiTextParsed(result.value);
      }).catch(function(err) {
        el('mutasiParseStatus').innerHTML = _statGagal('Gagal membaca dokumen Word: ' + err.message);
      });
    };
    reader.readAsArrayBuffer(file);
  } 
  else if (file.name.endsWith('.pdf')) {
    reader.onload = function(e) {
      var typedarray = new Uint8Array(e.target.result);
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';
      window.pdfjsLib.getDocument(typedarray).promise.then(function(pdf) {
        var maxPages = pdf.numPages;
        var countPromises = [];
        for (var j = 1; j <= maxPages; j++) {
          countPromises.push(pdf.getPage(j).then(function(page) {
            return page.getTextContent().then(function(textContent) {
              return textContent.items.map(function(item) {
                return item.str;
              }).join(' ');
            });
          }));
        }
        Promise.all(countPromises).then(function(texts) {
          handleMutasiTextParsed(texts.join('\n'));
        });
      }).catch(function(err) {
        el('mutasiParseStatus').innerHTML = _statGagal('Gagal membaca berkas PDF: ' + err.message);
      });
    };
    reader.readAsArrayBuffer(file);
  } 
  else if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
    reader.onload = function(e) {
      try {
        var data = new Uint8Array(e.target.result);
        var workbook = XLSX.read(data, { type: 'array' });
        var sheetName = workbook.SheetNames[0];
        var sheet = workbook.Sheets[sheetName];
        var rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
        var text = rows.map(function(r) { return r.join(' '); }).join('\n');
        handleMutasiTextParsed(text);
      } catch (err) {
        el('mutasiParseStatus').innerHTML = _statGagal('Gagal membaca Excel: ' + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  } 
  else if (file.type.startsWith('image/')) {
    reader.onload = function(e) {
      el('mutasiParseStatus').innerHTML = '⏳ Menjalankan OCR pada gambar (ini perlu waktu)...';
      window.Tesseract.recognize(e.target.result, 'ind', {
        logger: function(m) {
          if (m.status === 'recognizing') {
            el('mutasiParseStatus').innerHTML = '⏳ OCR Gambar: ' + Math.round(m.progress * 100) + '% selesai';
          }
        }
      }).then(function(result) {
        handleMutasiTextParsed(result.data.text);
      }).catch(function(err) {
        el('mutasiParseStatus').innerHTML = _statGagal('Gagal membaca gambar (OCR): ' + err.message);
      });
    };
    reader.readAsDataURL(file);
  } else {
    el('mutasiParseStatus').innerHTML = _statGagal('Format berkas tidak didukung.');
  }
}

function handleMutasiTextParsed(text) {
  var extracted = extractMutasiFromText(text);
  window.MUTASI_PARSED_ROWS = extracted;

  if (extracted.length === 0) {
    el('mutasiParseStatus').innerHTML = _statAwas('Berkas terbaca, tetapi tidak ada baris mutasi rekening yang cocok.');
    el('mutasiPreview').innerHTML = '<div style="padding:16px;text-align:center;color:var(--muted)">Teks Terbaca:<pre style="text-align:left;font-size:11px;margin-top:10px;overflow:auto;max-height:100px">' + esc(text) + '</pre></div>';
    return;
  }

  el('mutasiParseStatus').innerHTML = _statBeres(extracted.length + ' transaksi terbaca.');
  el('mutasiSimpanBtn').classList.remove('hidden');

  var h = '<table style="font-size:12px;width:100%"><thead><tr><th>Tanggal</th><th>Deskripsi</th><th>Tipe</th><th>Nominal</th></tr></thead><tbody>';
  extracted.forEach(function(r) {
    var tipe = r.tipe === 'D' ? '<span style="color:var(--red);font-weight:600">DEBET</span>' : '<span style="color:var(--green);font-weight:600">KREDIT</span>';
    h += '<tr><td>' + r.tanggal + '</td><td>' + esc(r.deskripsi) + '</td><td>' + tipe + '</td><td style="font-weight:700">' + rp(r.nominal) + '</td></tr>';
  });
  h += '</tbody></table>';
  el('mutasiPreview').innerHTML = h;
}

function extractMutasiFromText(text) {
  var rows = [];
  var lines = text.split('\n');
  var regexDate = /(\d{2}[\/\-]\d{2}[\/\-]\d{2,4})/;
  
  lines.forEach(function(line) {
    var lineClean = line.trim();
    if (!lineClean) return;
    
    var mDate = lineClean.match(regexDate);
    if (!mDate) return;
    var tglRaw = mDate[1];
    
    var tglParts = tglRaw.split(/[\/\-]/);
    var tgl = '';
    if (tglParts.length === 3) {
      var d = tglParts[0], m = tglParts[1], y = tglParts[2];
      if (y.length === 2) y = '20' + y;
      tgl = y + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2);
    } else {
      tgl = today();
    }
    
    var contentLine = lineClean.replace(tglRaw, '').trim();
    
    var tipe = 'K';
    var lower = contentLine.toLowerCase();
    if (lower.indexOf('db') >= 0 || lower.indexOf('debet') >= 0 || lower.indexOf('debit') >= 0 || lower.indexOf(' dr') >= 0 || lower.endsWith('d') || lower.endsWith('db')) {
      tipe = 'D';
    } else if (lower.indexOf('cr') >= 0 || lower.indexOf('kredit') >= 0 || lower.endsWith('k') || lower.endsWith('cr')) {
      tipe = 'K';
    }
    
    var amt = 0;
    var matches = contentLine.match(/([\d\.,]+)/g);
    if (matches && matches.length > 0) {
      var candidates = [];
      matches.forEach(function(m) {
        var num = parseFloat(m.replace(/\./g, '').replace(',', '.'));
        if (num > 0 && m.indexOf('/') === -1 && m.indexOf('-') === -1) {
          candidates.push(num);
        }
      });
      if (candidates.length > 0) {
        amt = candidates[candidates.length - 1];
      }
    }
    
    var deskripsi = contentLine.replace(/([\d\.,]+)/g, '').replace(/(db|cr|debet|kredit| dr| cr| d| k)$/i, '').trim();
    // Clean redundant spaces and dividers
    deskripsi = deskripsi.replace(/^-|^\s*-\s*|\s*-\s*$/g, '').trim();
    if (!deskripsi) deskripsi = 'Transaksi Mutasi';
    
    if (tgl && amt > 0) {
      rows.push({
        tanggal: tgl,
        deskripsi: deskripsi,
        tipe: tipe,
        nominal: amt
      });
    }
  });
  
  return rows;
}

function saveMutasiImport() {
  var rows = [];
  var trs = document.querySelectorAll('.mutasi-preview-row');
  var defaultRekeningId = el('import_default_rekening') ? el('import_default_rekening').value : '';
  var defaultFundraising = el('import_default_fundraising') ? el('import_default_fundraising').value : 'Lazismu Daerah Bantul';

  trs.forEach(function(tr) {
    var checked = tr.querySelector('.mutasi-row-check').checked;
    if (!checked) return;

    var tanggal = tr.querySelector('.mutasi-row-date').value;
    var deskripsi = tr.querySelector('.mutasi-row-desc').value.trim();
    var tipe = tr.querySelector('.mutasi-row-type').value; // "HIMPUN" or "SALUR"
    var nominal = parseFloat(tr.querySelector('.mutasi-row-amount').value) || 0;

    if (tanggal && deskripsi && nominal > 0) {
      rows.push({
        tanggal: tanggal,
        deskripsi: deskripsi,
        tipe: tipe,
        nominal: nominal,
        rekeningId: defaultRekeningId,
        fundraising: defaultFundraising
      });
    }
  });

  if (rows.length === 0) {
    toast('Pilih minimal satu transaksi untuk diimpor', true);
    return;
  }

  el('mutasiSimpanBtn').disabled = true;
  el('mutasiSimpanBtn').textContent = 'Menyimpan...';

  gas('apiImportMutasiToRecords')(TOKEN, rows).then(function(res) {
    closeModal();
    toast('Mutasi disimpan: ' + res.imported + ' baru ditambahkan ke pembukuan, ' + res.skipped + ' dilewati/duplikat');
    if (typeof viewPenghimpunan === 'function') viewPenghimpunan();
  }).catch(function(err) {
    el('mutasiSimpanBtn').disabled = false;
    el('mutasiSimpanBtn').innerHTML = SVG_ICONS.simpan + ' Simpan Mutasi';
    handleErr(err);
  });
}

function toggleSelectAllMutasi() {
  var chkAll = el('mutasi_select_all');
  if (!chkAll) return;
  var checks = document.querySelectorAll('.mutasi-row-check');
  checks.forEach(function(c) {
    c.checked = chkAll.checked;
  });
}

function handleMutasiCSV(text) {
  var extracted = extractMutasiFromCSV(text);
  
  if (extracted.length === 0) {
    var normalizedText = text.replace(/[,;]/g, ' ');
    extracted = extractMutasiFromText(normalizedText);
  }
  
  renderMutasiPreview(extracted, text);
}

function handleMutasiTextParsed(text) {
  var extracted = extractMutasiFromText(text);
  renderMutasiPreview(extracted, text);
}

function renderMutasiPreview(extracted, rawText) {
  window.MUTASI_PARSED_ROWS = extracted;
  
  if (extracted.length === 0) {
    el('mutasiParseStatus').innerHTML = _statAwas('Berkas terbaca, tetapi tidak ada baris mutasi rekening yang cocok.');
    el('mutasiPreview').innerHTML = '<div style="padding:16px;text-align:center;color:var(--muted)">Teks Terbaca:<pre style="text-align:left;font-size:11px;margin-top:10px;overflow:auto;max-height:100px">' + esc(rawText) + '</pre></div>';
    return;
  }

  el('mutasiParseStatus').innerHTML = _statBeres(extracted.length + ' transaksi terbaca — periksa dan sesuaikan sebelum disimpan.');
  el('mutasiSimpanBtn').classList.remove('hidden');

  var h = '<table style="font-size:12px;width:100%">' +
    '  <thead>' +
    '    <tr>' +
    '      <th style="width:30px;text-align:center"><input type="checkbox" id="mutasi_select_all" checked onchange="toggleSelectAllMutasi()"></th>' +
    '      <th style="width:130px">Tanggal</th>' +
    '      <th>Deskripsi / Keterangan</th>' +
    '      <th style="width:180px">Tipe Transaksi</th>' +
    '      <th style="width:110px">Nominal</th>' +
    '    </tr>' +
    '  </thead>' +
    '  <tbody>';

  var donaturs = window.LIST_DONATUR || [];

  extracted.forEach(function(r, idx) {
    var selectHimpun = r.tipe === 'K' ? 'selected' : '';
    var selectSalur = r.tipe === 'D' ? 'selected' : '';
    
    var matchedDonatur = '';
    if (donaturs.length && r.deskripsi) {
      var dDesc = String(r.deskripsi).toLowerCase();
      for (var i = 0; i < donaturs.length; i++) {
        var dName = String(donaturs[i].nama || '').trim();
        if (dName.length > 3 && dDesc.indexOf(dName.toLowerCase()) >= 0) {
          matchedDonatur = dName;
          break;
        }
      }
    }
    
    var autoMatchBadge = matchedDonatur ? '<div style="font-size:10.5px;color:#15803d;margin-top:2px;font-weight:600;display:flex;align-items:center;gap:4px">Cocok otomatis: <span>' + esc(matchedDonatur) + '</span></div>' : '';

    h += '<tr class="mutasi-preview-row" data-idx="' + idx + '">' +
      '  <td style="text-align:center"><input type="checkbox" class="mutasi-row-check" checked></td>' +
      '  <td><input type="date" class="mutasi-row-date" value="' + r.tanggal + '" style="padding:4px;font-size:12px;width:120px"></td>' +
      '  <td><input type="text" class="mutasi-row-desc" value="' + esc(r.deskripsi) + '" style="padding:4px;font-size:12px;width:95%">' + autoMatchBadge + '</td>' +
      '  <td>' +
      '    <select class="mutasi-row-type" style="padding:4px;font-size:12px;width:100%">' +
      '      <option value="HIMPUN" ' + selectHimpun + '>Penghimpunan (Uang Masuk)</option>' +
      '      <option value="SALUR" ' + selectSalur + '>Pentasyarufan (Uang Keluar)</option>' +
      '    </select>' +
      '  </td>' +
      '  <td><input type="number" class="mutasi-row-amount" value="' + r.nominal + '" style="padding:4px;font-size:12px;width:90px;font-weight:700"></td>' +
      '</tr>';
  });

  h += '</tbody></table>';
  el('mutasiPreview').innerHTML = h;
}

function parseCSV(text) {
  var lines = text.split(/\r?\n/);
  var result = [];
  lines.forEach(function(line) {
    var row = [];
    var inQuotes = false;
    var current = '';
    for (var i = 0; i < line.length; i++) {
      var char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        row.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    row.push(current);
    result.push(row);
  });
  return result;
}

function parseExcelOrCSVDate(dateStr) {
  if (!dateStr) return null;
  var s = dateStr.trim().replace(/^"|"$/g, '');
  
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  
  var parts = s.split(/[-/]/);
  if (parts.length === 3) {
    var d = parseInt(parts[0], 10);
    var mStr = parts[1].toLowerCase();
    var y = parseInt(parts[2], 10);
    
    var months = {
      jan:1, feb:2, mar:3, apr:4, mei:5, may:5, jun:6, jul:7, agt:8, aug:8, sep:9, okt:10, oct:10, nov:11, des:12, dec:12
    };
    
    var m = months[mStr.substring(0, 3)] || parseInt(mStr, 10);
    if (d > 0 && m > 0 && y > 0) {
      if (y < 100) y = 2000 + y;
      return y + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2);
    }
  }
  
  var parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }
  return null;
}

function extractMutasiFromCSV(text) {
  var lines = parseCSV(text);
  var headers = null;
  var colIdx = { tgl: -1, ket: -1, deb: -1, kre: -1, tipe: -1, amt: -1 };
  
  for (var i = 0; i < lines.length; i++) {
    var row = lines[i];
    var isHeader = false;
    for (var j = 0; j < row.length; j++) {
      var cell = String(row[j]).toLowerCase().trim();
      if (cell.indexOf('tgl') >= 0 || cell.indexOf('tanggal') >= 0 || cell.indexOf('date') >= 0 || cell === 'tgl') {
        colIdx.tgl = j;
        isHeader = true;
      }
      if (cell.indexOf('keterangan') >= 0 || cell.indexOf('desc') >= 0 || cell.indexOf('uraian') >= 0 || cell === 'keterangan') {
        colIdx.ket = j;
      }
      if (cell.indexOf('debit') >= 0 || cell.indexOf('debet') >= 0 || cell === 'debit') {
        colIdx.deb = j;
      }
      if (cell.indexOf('kredit') >= 0 || cell === 'kredit') {
        colIdx.kre = j;
      }
      if (cell === 'tipe' || cell === 'type' || cell === 'mutasi' || cell === 'status') {
        colIdx.tipe = j;
      }
      if (cell.indexOf('nominal') >= 0 || cell.indexOf('jumlah') >= 0 || cell.indexOf('amount') >= 0 || cell === 'jumlah') {
        colIdx.amt = j;
      }
    }
    if (isHeader && (colIdx.ket >= 0 || colIdx.deb >= 0 || colIdx.amt >= 0)) {
      headers = row;
      lines = lines.slice(i + 1);
      break;
    }
  }
  
  if (!headers && lines.length > 0) {
    for (var i = 0; i < lines.length; i++) {
      var dateVal = parseExcelOrCSVDate(lines[i][0]);
      if (dateVal) {
        colIdx.tgl = 0;
        colIdx.ket = 1;
        if (lines[i].length > 4) {
          colIdx.deb = 2;
          colIdx.kre = 3;
        } else {
          colIdx.amt = 2;
          colIdx.tipe = 3;
        }
        lines = lines.slice(i);
        headers = [];
        break;
      }
    }
  }
  
  var rows = [];
  if (colIdx.tgl >= 0) {
    lines.forEach(function(row) {
      if (row.length <= colIdx.tgl) return;
      var tglStr = row[colIdx.tgl];
      var tgl = parseExcelOrCSVDate(tglStr);
      if (!tgl) return;
      
      var desc = colIdx.ket >= 0 ? String(row[colIdx.ket]).replace(/^"|"$/g, '').trim() : 'Transaksi Mutasi';
      var nominal = 0;
      var tipe = 'K';
      
      var debVal = 0, kreVal = 0;
      if (colIdx.deb >= 0 && colIdx.deb < row.length) {
        debVal = parseFloat(String(row[colIdx.deb]).replace(/[^\d.-]/g, '')) || 0;
      }
      if (colIdx.kre >= 0 && colIdx.kre < row.length) {
        kreVal = parseFloat(String(row[colIdx.kre]).replace(/[^\d.-]/g, '')) || 0;
      }
      
      if (debVal > 0) {
        nominal = debVal;
        tipe = 'D';
      } else if (kreVal > 0) {
        nominal = kreVal;
        tipe = 'K';
      } else if (colIdx.amt >= 0 && colIdx.amt < row.length) {
        nominal = parseFloat(String(row[colIdx.amt]).replace(/[^\d.-]/g, '')) || 0;
        if (colIdx.tipe >= 0 && colIdx.tipe < row.length) {
          var tStr = String(row[colIdx.tipe]).toLowerCase();
          if (tStr.indexOf('db') >= 0 || tStr.indexOf('debit') >= 0 || tStr.indexOf('keluar') >= 0 || tStr === 'd') {
            tipe = 'D';
          }
        }
      }
      
      if (nominal > 0) {
        rows.push({
          tanggal: tgl,
          deskripsi: desc,
          tipe: tipe,
          nominal: nominal
        });
      }
    });
  }
  return rows;
}

/* Selama transisi lebar sidebar, backdrop-filter dimatikan lewat class .nav-anim
   (lihat blok 15 di styles.css) — menghitung ulang blur tiap frame adalah
   penyebab utama animasinya tersendat. */
function markNavAnim() {
  var app = el('appView');
  if (!app) return;
  app.classList.add('nav-anim');
  clearTimeout(window.__navAnimTimer);
  window.__navAnimTimer = setTimeout(function () {
    app.classList.remove('nav-anim');
  }, 340);
}

/* Pilihan buka/ciut disimpan SETELAH animasinya selesai, bukan di saat yang
   sama dengan pergantian class. localStorage.setItem menulis ke cakram secara
   sinkron: ia menahan utas tampilan beberapa milidetik, dan milidetik itu
   jatuh tepat di frame pertama animasi — frame yang paling terasa kalau
   tersendat. Ditunda, penyimpanannya jatuh di saat layar sudah diam. */
function simpanSisiNanti(ciut) {
  clearTimeout(window.__navSimpanTimer);
  window.__navSimpanTimer = setTimeout(function () {
    try { localStorage.setItem('sidebar_collapsed', ciut ? 'true' : 'false'); } catch (e) {}
  }, 360);
}

function toggleSidebar() {
  var app = el('appView');
  if (app) {
    if (window.innerWidth < 1024) {
      var buka = !app.classList.contains('menu-open');
      app.classList.toggle('menu-open', buka);
      document.body.classList.toggle('menu-open', buka);
      var scrim = document.getElementById('navScrim');
      if (scrim) scrim.classList.toggle('show', buka);
    } else {
      markNavAnim();
      app.classList.toggle('collapsed');
      simpanSisiNanti(app.classList.contains('collapsed'));
    }
  }
}

/* Klik ikon menu saat sidebar ciut ikut melebarkannya, supaya labelnya terbaca.
   Kalau sudah lebar, tidak melakukan apa-apa (klik menu tetap murni navigasi). */
function expandSidebar() {
  var app = el('appView');
  if (app && app.classList.contains('collapsed')) {
    markNavAnim();
    app.classList.remove('collapsed');
    simpanSisiNanti(false);
  }
}

function collapseSidebar() {
  var app = el('appView');
  if (app && !app.classList.contains('collapsed')) {
    markNavAnim();
    app.classList.add('collapsed');
    simpanSisiNanti(true);
  }
}

/* Klik di area konten menutup sidebar kembali (perilaku drawer).
   Dikecualikan: klik di dalam sidebar itu sendiri, dan di dalam modal /
   dropdown yang mengambang — menutup sidebar di tengah dialog terasa acak.
   Di bawah 1024px sidebar berubah jadi topbar horizontal, jadi dilewati. */
(function () {
  if (window.__sidebarOutsideClick) return;
  window.__sidebarOutsideClick = true;
  document.addEventListener('click', function (e) {
    var app = document.getElementById('appView');
    if (!app || app.classList.contains('hidden') || app.classList.contains('collapsed')) return;
    if (window.innerWidth < 1024) return;
    if (e.target.closest('.topnav')) return;
    if (e.target.closest('.modal-bg, .cd-overlay, .dropdown-popover, .custom-dropdown-menu, .select-enhanced-popover, .datepicker-enhanced-popover')) return;
    collapseSidebar();
  });

  /* Esc menutupnya juga. Bilah yang menutupi isi halaman harus punya jalan
     keluar dari papan ketik — bukan cuma dari tetikus. Tidak dijalankan kalau
     ada modal terbuka: di sana Esc sudah punya arti sendiri. */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (window.innerWidth < 1024) return;
    var app = document.getElementById('appView');
    if (!app || app.classList.contains('hidden') || app.classList.contains('collapsed')) return;
    if (document.querySelector('.modal-bg.show, .modal-bg.open')) return;
    collapseSidebar();
  });
})();

function viewDonatur() {
  // tanpa spinner: konten lama tetap tampil meredup & blur sampai data tiba
  
  var layPromise = CACHE.layanan ? Promise.resolve(CACHE.layanan) : gas('apiListLayanan')(TOKEN);
  var crmPromise = gas('apiGetDonaturAnalytics')(TOKEN);
  
  Promise.all([layPromise, crmPromise]).then(function(res) {
    CACHE.layanan = res[0];
    window.LIST_DONATUR = res[1];
    renderDonatur(res[1]);
  }).catch(function() {
    gas('apiListDonatur')(TOKEN).then(function(d) {
      window.LIST_DONATUR = d;
      renderDonatur(d);
    }).catch(handleErr);
  });
}

/* ---- Sinkronkan donatur dari transaksi penghimpunan yang sudah tersimpan ----
   Dipakai untuk data lama yang terlanjur diimpor sebelum pendaftaran otomatis
   ada. Selalu tampilkan pratinjau dulu supaya jelas apa yang akan ditambahkan. */
function sinkronDonaturPeriksa() {
  toast('Memeriksa data penghimpunan...');
  gas('apiSinkronDonatur')(TOKEN, false).then(function(r) {
    if (!r.baru) {
      uiAlert
        ? uiAlert('Semua donatur sudah terdaftar. Tidak ada yang perlu ditambahkan.')
        : toast('Semua donatur sudah terdaftar');
      return;
    }
    var daftar = (r.contoh || []).map(function(x) {
      return '<li><b>' + esc(x.nama) + '</b> <span class="muted">· ' + esc(x.kategori) + '</span></li>';
    }).join('');
    var b = '<div style="font-size:13.5px;line-height:1.7">'
      + 'Ditemukan <b>' + r.baru + ' donatur</b> dari ' + r.totalTransaksi + ' transaksi penghimpunan '
      + 'yang belum terdaftar di database donatur.'
      + '<div style="margin-top:10px;padding:11px 13px;border-radius:10px;background:var(--surface2);font-size:12.5px">'
      + 'Dilewati: <b>' + r.dilewatiLayanan + '</b> transaksi KLL/ULL (kantor sendiri, bukan penyumbang) '
      + 'dan <b>' + r.dilewatiAnonim + '</b> transaksi tanpa nama (NN / Hamba Allah).'
      + '</div>'
      + (daftar ? '<div style="margin-top:12px;font-weight:600;font-size:12.5px">Contoh:</div><ul style="margin:6px 0 0 18px;padding:0;font-size:12.5px">' + daftar + '</ul>' : '')
      + '</div>';
    openModal('Sinkronkan Donatur', b,
      '<button class="btn btn-ghost" onclick="closeModal()">Batal</button>'
      + '<button class="btn btn-primary" onclick="sinkronDonaturJalankan()">Tambahkan ' + r.baru + ' Donatur</button>');
  }).catch(handleErr);
}

function sinkronDonaturJalankan() {
  gas('apiSinkronDonatur')(TOKEN, true).then(function(r) {
    closeModal();
    toast(r.baru + ' donatur ditambahkan'
      + (r.dilengkapi ? ', ' + r.dilengkapi + ' dilengkapi' : ''));
    viewDonatur();
  }).catch(handleErr);
}

function renderDonatur(rows) {
  var h = '<div class="page-head">' +
    '  <div>' +
    '    <h1>Database Donatur</h1>' +
    '    <div class="desc">Tercatat otomatis dari penghimpunan; KLL/ULL tidak dihitung donatur</div>' +
    '  </div>' +
    '  <div style="display:flex;gap:8px;flex-wrap:wrap">' +
    (canDo('penghimpunan','edit') ? '  <button class="btn btn-ghost" onclick="sinkronDonaturPeriksa()">'+SVG_ICONS.segarkan+' Sinkronkan dari Penghimpunan</button>' : '') +
    '  <button class="btn btn-primary" onclick="openImportDonaturModal()">'+SVG_ICONS.unggah+' Impor Donatur</button>' +
    '  </div>' +
    '</div>';

  h += '<div class="table-wrap">' +
    '  <div class="toolbar" id="donaturToolbar" style="display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap;margin-bottom:12px">' +
    '    <div class="field" style="margin:0;flex:2;min-width:200px"><label style="font-size:11px;font-weight:600;margin-bottom:4px;display:block">Nama / Telepon</label><input type="text" id="donatur_search" placeholder="Cari..." oninput="filterDonaturTable()" style="padding:8px 12px;font-size:13px;width:100%;box-sizing:border-box"></div>' +
    '    <div class="field" style="margin:0;flex:1;min-width:150px">' +
    '      <label style="font-size:11px;font-weight:600;margin-bottom:4px;display:block">Kategori Donatur</label>' +
    '      <select id="donatur_filter_kategori" onchange="onDonaturKategoriChange()" style="padding:8px 12px;font-size:13px;width:100%;box-sizing:border-box">' +
    '        <option value="">Semua Kategori</option>' +
    '        <option value="Perorangan">Perorangan</option>' +
    '        <option value="Lembaga/Perusahaan">Lembaga/Perusahaan</option>' +
    '        <option value="Hamba Allah">Hamba Allah</option>' +
    '      </select>' +
    '    </div>' +
    '    <div class="field" id="kll_ull_dropdown_container" style="display:none;margin:0;flex:1;min-width:180px;position:relative">' +
    '      <label style="font-size:11px;font-weight:600;margin-bottom:4px;display:block">Pilih Kantor/Unit Layanan</label>' +
    '      <button id="kll_ull_multi_btn" class="btn btn-ghost" onclick="toggleKllUllDropdown(event)" style="padding:8px 12px;font-size:13px;width:100%;text-align:left;border:1px solid var(--border);border-radius:6px;display:flex;justify-content:space-between;align-items:center;background:var(--surface);box-sizing:border-box">' +
    '        <span>Pilih Layanan (Semua)</span>' +
    '        <span style="font-size:10px">▼</span>' +
    '      </button>' +
    '      <div id="kll_ull_popover" class="hidden" style="position:absolute;top:100%;left:0;right:0;background:var(--surface);border:1px solid var(--border);border-radius:8px;box-shadow:0 10px 25px -5px rgba(0,0,0,0.18);padding:10px;z-index:10000;margin-top:4px;box-sizing:border-box;min-width:240px">' +
    '        <input type="text" id="kll_ull_search" placeholder="Cari..." oninput="onKllUllSearchInput()" style="padding:6px 10px;font-size:12.5px;width:100%;box-sizing:border-box;margin-bottom:8px;border:1px solid var(--border);border-radius:4px;background:var(--surface2);color:var(--text)">' +
    '        <div id="kll_ull_options_list" style="max-height:170px;overflow-y:auto;display:flex;flex-direction:column;gap:4px"></div>' +
    '      </div>' +
    '    </div>' +
    '  </div>';

  h += '  <div style="overflow:auto">' +
    '    <table id="donaturTable">' +
    '      <thead>' +
    '        <tr>' +
    '          <th>Nama Donatur</th>' +
    '          <th>Status CRM</th>' +
    '          <th>Kategori</th>' +
    '          <th>Telepon/WA</th>' +
    '          <th>Total Donasi (LTV)</th>' +
    '          <th>Frekuensi</th>' +
    '          <th>Terakhir Donasi</th>' +
    '          <th style="width:80px;text-align:center">Aksi</th>' +
    '        </tr>' +
    '      </thead>' +
    '      <tbody id="donaturTableBody">';
    
  var baris = [];
  if (rows.length === 0) {
    h += '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:24px">Belum ada donatur terdaftar</td></tr>';
  } else {
    rows.sort(function(a, b) { return (b.totalDonasi || 0) - (a.totalDonasi || 0); });
    rows.forEach(function(r) {
      var stBadgeClass = 'blue';
      if (r.status === 'Aktif') stBadgeClass = 'green';
      else if (r.status === 'Pasif') stBadgeClass = 'amber';
      else if (r.status === 'Dormant') stBadgeClass = 'red';
      
      var vipBadge = r.isVip ? '<span class="badge amber" style="margin-left:4px">VIP</span>' : '';
      var rutinBadge = r.isRutin ? '<span class="badge green" style="margin-left:4px">Rutin</span>' : '';

      var htr = '<tr class="donatur-row" data-kategori="' + esc(r.kategori) + '" data-layanan="' + esc((r.layanan || []).join('|').toLowerCase()) + '">' +
        '  <td style="font-weight:600" class="donatur-name-cell">' + esc(r.nama) + vipBadge + rutinBadge + '</td>' +
        '  <td><span class="badge ' + stBadgeClass + '">' + esc(r.status || 'Baru') + '</span></td>' +
        '  <td><span class="badge">' + esc(r.kategori) + '</span></td>' +
        '  <td>' + esc(r.telepon || '-') + '</td>' +
        '  <td style="font-weight:700;color:var(--accent-d)">' + rp(r.totalDonasi || 0) + '</td>' +
        '  <td>' + (r.jumlahTransaksi || 0) + ' x</td>' +
        '  <td>' + (r.terakhirDonasi ? fdate(r.terakhirDonasi) : '-') + '</td>' +
        '  <td style="text-align:center"><button class="btn btn-ghost btn-sm" onclick="openDonaturDetail(\'' + encodeURIComponent(r.nama) + '\')">'+SVG_ICONS.mata+' Detail</button></td>' +
        '</tr>';
      baris.push({h:htr, kt:String(r.kategori||''), ly:(r.layanan||[]).join('|').toLowerCase().split('|'), c:[r.nama,r.isVip?'VIP':'',r.isRutin?'Rutin':'',r.status||'Baru',r.kategori,r.telepon||'-',rp(r.totalDonasi||0),(r.jumlahTransaksi||0)+' x',r.terakhirDonasi?fdate(r.terakhirDonasi):'-','Detail'].join(' ').toLowerCase()});
    });
  }
  
  h += '      </tbody>' +
    '    </table>' +
    '  </div>' +
    '</div>';
    
  el('content').innerHTML = h;
  tabelBertahap('donaturTable', baris, 8);
}

function onDonaturKategoriChange() {
  var kat = el('donatur_filter_kategori').value;
  var container = el('kll_ull_dropdown_container');
  var optionsList = el('kll_ull_options_list');
  var pop = el('kll_ull_popover');
  
  if (pop) pop.classList.add('hidden');
  
  if (kat === 'Kantor Layanan (KLL)' || kat === 'Unit Layanan (ULL)') {
    var tipe = kat === 'Kantor Layanan (KLL)' ? 'KLL' : 'ULL';
    
    var layData = CACHE.layanan || [];
    if ((!layData || layData.length === 0) && !window.__layananFetched) {
      window.__layananFetched = true;
      gas('apiListLayanan')(TOKEN).then(function(data) {
        CACHE.layanan = data || [];
        onDonaturKategoriChange();
      }).catch(handleErr);
      return;
    }
    
    var list = layData.filter(function(l) {
      var tVal = String(l.tipe || l.Tipe || '').trim().toUpperCase();
      return tVal === tipe.toUpperCase();
    });
    
    var html = '<label class="kll-ull-option-label" style="display:flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer;user-select:none;padding:6px 8px;border-radius:4px;transition:background 0.2s;font-weight:600;border-bottom:1px solid var(--border2);margin-bottom:4px">' +
      '  <input type="checkbox" id="kll_ull_select_all" style="width:14px;height:14px;margin:0;padding:0;cursor:pointer;flex-shrink:0" checked onchange="toggleKllUllSelectAll()"> Semua' +
      '</label>';
    
    if (list.length === 0) {
      html += '<span style="font-size:12px;color:var(--muted);padding:8px;display:block">Belum ada data ' + tipe + '</span>';
    } else {
      html += list.map(function(l) {
        return '<label class="kll-ull-option-label" style="display:flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer;user-select:none;padding:6px 8px;border-radius:4px;transition:background 0.2s">' +
          '  <input type="checkbox" class="kll-ull-chk" value="' + esc(l.nama) + '" checked style="width:14px;height:14px;margin:0;padding:0;cursor:pointer;flex-shrink:0" onchange="onKllUllCheckboxChange()"> ' + esc(l.nama) +
          '</label>';
      }).join('');
    }
    
    optionsList.innerHTML = html;
    container.style.display = 'block';
    updateKllUllButtonText();
  } else {
    container.style.display = 'none';
    optionsList.innerHTML = '';
  }
  filterDonaturTable();
}

function onKllUllCheckboxChange() {
  var chks = document.querySelectorAll('.kll-ull-chk');
  var checkedChks = document.querySelectorAll('.kll-ull-chk:checked');
  var allChk = el('kll_ull_select_all');
  if (allChk) {
    allChk.checked = (chks.length > 0 && chks.length === checkedChks.length);
  }
  updateKllUllButtonText();
  filterDonaturTable();
}

function toggleKllUllSelectAll() {
  var allChk = el('kll_ull_select_all');
  var state = allChk ? allChk.checked : false;
  var chks = document.querySelectorAll('.kll-ull-chk');
  chks.forEach(function(c) {
    c.checked = state;
  });
  updateKllUllButtonText();
  filterDonaturTable();
}

function updateKllUllButtonText() {
  var chks = document.querySelectorAll('.kll-ull-chk:checked');
  var total = document.querySelectorAll('.kll-ull-chk').length;
  var btnSpan = el('kll_ull_multi_btn') ? el('kll_ull_multi_btn').querySelector('span') : null;
  if (!btnSpan) return;
  
  if (total === 0) {
    btnSpan.textContent = 'Tidak Ada Layanan';
  } else if (chks.length === 0) {
    btnSpan.textContent = '0 Terpilih';
  } else if (chks.length === total) {
    btnSpan.textContent = 'Pilih Layanan (Semua)';
  } else {
    btnSpan.textContent = 'Pilih Layanan (' + chks.length + ' terpilih)';
  }
}

function onKllUllSearchInput() {
  var q = el('kll_ull_search').value.toLowerCase();
  var labels = document.querySelectorAll('.kll-ull-option-label');
  labels.forEach(function(lbl) {
    if (lbl.querySelector('#kll_ull_select_all')) return;
    var txt = lbl.textContent.toLowerCase();
    lbl.style.display = txt.indexOf(q) >= 0 ? 'flex' : 'none';
  });
}

function toggleKllUllDropdown(e) {
  if (e) e.stopPropagation();
  var pop = el('kll_ull_popover');
  var btn = el('kll_ull_dropdown_btn');
  if (pop) {
    var willOpen = pop.classList.contains('hidden');
    document.querySelectorAll('.select-enhanced-popover:not(.hidden), .datepicker-enhanced-popover:not(.hidden)').forEach(function(p) { p.classList.add('hidden'); });
    
    if (willOpen && btn) {
      var rect = btn.getBoundingClientRect();
      var spaceBelow = window.innerHeight - rect.bottom;
      var spaceAbove = rect.top;
      
      if (spaceBelow < 240 && spaceAbove > spaceBelow) {
        pop.style.top = 'auto';
        pop.style.bottom = '100%';
        pop.style.marginTop = '0';
        pop.style.marginBottom = '6px';
      } else {
        pop.style.top = '100%';
        pop.style.bottom = 'auto';
        pop.style.marginTop = '6px';
        pop.style.marginBottom = '0';
      }
    }
    
    pop.classList.toggle('hidden');
    if (willOpen) {
      var searchInput = el('kll_ull_search');
      if (searchInput) {
        searchInput.value = '';
        onKllUllSearchInput();
        searchInput.focus();
      }
    }
  }
}

function filterDonaturTable() {
  var T = TABEL['donaturTable']; if (!T) return;
  clearTimeout(T.tunda);
  T.tunda = setTimeout(_donaturSaring, 80);       /* lihat catatan di applyFilters */
}
function _donaturSaring() {
  var q = el('donatur_search') ? el('donatur_search').value.toLowerCase() : '';
  var kat = el('donatur_filter_kategori') ? el('donatur_filter_kategori').value : '';
  var T = TABEL['donaturTable'];
  if (!T) return;

  var checkedLayanan = [];
  var totalLayanan = document.querySelectorAll('.kll-ull-chk').length;
  var pakaiLayanan = (kat === 'Kantor Layanan (KLL)' || kat === 'Unit Layanan (ULL)');
  if (pakaiLayanan) {
    document.querySelectorAll('.kll-ull-chk:checked').forEach(function(c) {
      checkedLayanan.push(c.value.toLowerCase());
    });
  }
  var allSelected = pakaiLayanan && totalLayanan > 0 && (checkedLayanan.length === totalLayanan);

  T.cocok = T.baris.filter(function(b) {
    if (q && b.c.indexOf(q) < 0) return false;
    if (kat && b.kt !== kat) return false;
    /* Batasi berdasarkan Kantor/Unit Layanan hanya jika master layanan tersedia
       DAN pengguna memilih sebagian layanan (bukan semua, bukan kosong).
       Dicocokkan dengan asosiasi layanan asli donatur, bukan nama donatur. */
    if (pakaiLayanan && totalLayanan > 0 && !allSelected && checkedLayanan.length > 0) {
      for (var j = 0; j < checkedLayanan.length; j++) {
        if (b.ly.indexOf(checkedLayanan[j]) >= 0) return true;
      }
      return false;
    }
    return true;
  });
  T.tampil = TABEL_BATCH;
  tabelGambar('donaturTable');
}

function openImportDonaturModal() {
  var b = '<div class="field">' +
    '  <label style="font-weight:600">Tempel Daftar Donatur</label>' +
    '  <div class="desc" style="margin-bottom:8px;font-size:12px;color:var(--muted)">Format per baris: <code>Nama, Kategori, Telepon, Alamat</code> atau <code>Nama - Telepon - Alamat</code>.<br>Kategori otomatis dinormalisasi ke Perorangan/Lembaga/KLL/ULL.</div>' +
    '  <textarea id="import_donatur_text" rows="8" placeholder="Contoh:\nAhmad Solikin, Perorangan, 08123456789, Jl. Bantul\nLazismu Piyungan, Kantor Layanan (KLL), 08998765432, Piyungan" style="font-family:monospace;font-size:12px;padding:8px;width:100%"></textarea>' +
    '</div>';
    
  var f = '<button class="btn btn-ghost" onclick="closeModal()">Batal</button>' +
    '<button class="btn btn-primary" id="importDonaturSaveBtn" onclick="saveImportedDonaturText()">'+SVG_ICONS.unggah+' Impor Data</button>';
    
  openModal('Impor Database Donatur', b, f);
}

function saveImportedDonaturText() {
  var text = el('import_donatur_text').value;
  if (!text.trim()) {
    toast('Teks input kosong', true);
    return;
  }
  
  el('importDonaturSaveBtn').disabled = true;
  el('importDonaturSaveBtn').textContent = 'Mengimpor...';
  
  gas('apiImportDonaturText')(TOKEN, text).then(function(res) {
    closeModal();
    toast('Berhasil mengimpor ' + res.count + ' donatur baru');
    viewDonatur();
  }).catch(function(err) {
    el('importDonaturSaveBtn').disabled = false;
    el('importDonaturSaveBtn').innerHTML = SVG_ICONS.unggah + ' Impor Data';
    handleErr(err);
  });
}

function cleanDonaturNameJS(name) {
  if (!name) return '';
  var s = String(name).trim();
  s = s.replace(/^nn\s*[-.]*\s*/i, '').trim();
  var prefixes = [
    /^(infak umum|infak terikat|zakat profesi|zakat fitrah|zakat mal|penerimaan zakat|penerimaan infak|penerimaan|setor tunai|mutasi)\s*[-.:]*\s*/i
  ];
  var changed = true;
  while (changed) {
    changed = false;
    for (var i = 0; i < prefixes.length; i++) {
      if (prefixes[i].test(s)) {
        s = s.replace(prefixes[i], '').trim();
        changed = true;
      }
    }
  }
  return s;
}

function openDonaturDetail(namaEncoded) {
  var nama = decodeURIComponent(namaEncoded);
  var donatur = window.LIST_DONATUR.find(function(d) { return d.nama === nama; });
  if (!donatur) return;
  
  var pPromise = CACHE.penghimpunan ? Promise.resolve(CACHE.penghimpunan) : gas('apiListPenghimpunan')(TOKEN);
  
  toast('Memuat riwayat donasi...');
  pPromise.then(function(list) {
    CACHE.penghimpunan = list;
    var cleanTarget = cleanDonaturNameJS(nama).toLowerCase();
    var txs = list.filter(function(tx) {
      var rawName = String(tx.namaDonatur || '').trim().toLowerCase();
      var cName = cleanDonaturNameJS(tx.namaDonatur).toLowerCase();
      if (rawName === nama.toLowerCase() || cName === cleanTarget) return true;
      if (cleanTarget && cName && (cName.indexOf(cleanTarget) >= 0 || cleanTarget.indexOf(cName) >= 0)) return true;
      return false;
    });
    
    var profileHtml = '<div style="margin-bottom:16px;background:var(--surface2);padding:12px;border-radius:8px;border:1px solid var(--border)">' +
      '  <p style="margin: 4px 0"><strong>Nama:</strong> ' + esc(donatur.nama) + '</p>' +
      '  <p style="margin: 4px 0"><strong>Kategori:</strong> ' + esc(donatur.kategori) + '</p>' +
      '  <p style="margin: 4px 0"><strong>Telepon/WA:</strong> ' + esc(donatur.telepon || '-') + '</p>' +
      '  <p style="margin: 4px 0"><strong>Alamat:</strong> ' + esc(donatur.alamat || '-') + '</p>' +
      '  <p style="margin: 4px 0"><strong>Total Donasi:</strong> <strong style="color:var(--accent)">' + rp(donatur.totalDonasi) + '</strong></p>' +
      '</div>';
      
    var tableHtml = '<h4>Riwayat Penghimpunan (' + txs.length + ' Transaksi)</h4>' +
      '<div style="max-height:220px;overflow-y:auto;border:1px solid var(--border);border-radius:4px;margin-top:8px">' +
      '  <table style="font-size:12px;width:100%">' +
      '    <thead>' +
      '      <tr>' +
      '        <th>Tanggal</th>' +
      '        <th>Kuitansi</th>' +
      '        <th>Dana/Program</th>' +
      '        <th>Jumlah</th>' +
      '        <th>Metode</th>' +
      '      </tr>' +
      '    </thead>' +
      '    <tbody>';
      
    if (txs.length === 0) {
      tableHtml += '<tr><td colspan="5" style="text-align:center;color:var(--muted)">Belum ada transaksi</td></tr>';
    } else {
      txs.forEach(function(tx) {
        var detailDana = tx.jenisDana;
        if (tx.pilar) detailDana += ' (' + tx.pilar + ')';
        detailDana += ' - ' + tx.program;
        tableHtml += '<tr>' +
          '  <td>' + tx.tanggal + '</td>' +
          '  <td>' + esc(tx.noKwitansi) + '</td>' +
          '  <td>' + esc(detailDana) + '</td>' +
          '  <td style="font-weight:700">' + rp(tx.jumlah) + '</td>' +
          '  <td>' + esc(tx.metode) + '</td>' +
          '</tr>';
      });
    }
    
    tableHtml += '    </tbody>' +
      '  </table>' +
      '</div>';
      
    openModal('Detail Donatur: ' + esc(donatur.nama), profileHtml + tableHtml, '<button class="btn btn-primary" onclick="closeModal()">Tutup</button>');
  }).catch(handleErr);
}

document.addEventListener('click', function(e) {
  var container = el('kll_ull_dropdown_container');
  var pop = el('kll_ull_popover');
  if (container && pop && !pop.classList.contains('hidden')) {
    if (!container.contains(e.target)) {
      pop.classList.add('hidden');
    }
  }
});

/* ================================================================
   LOG AKTIVITAS
   Menjawab dua pertanyaan: siapa yang membuka apa, dan siapa yang
   menambah / mengubah / menghapus data — beserta kolom mana yang
   berubah dari nilai apa ke nilai apa.
   ================================================================ */
var LOG_FILTER = { cari:'', username:'', jenis:'', dari:'', sampai:'', batas:200 };

var LOG_AKSI_META = {
  login:            ['Masuk',              'green'],
  logout:           ['Keluar',             'grey'],
  login_gagal:      ['Gagal masuk',        'red'],
  create:           ['Tambah',             'green'],
  edit:             ['Ubah',               'amber'],
  delete:           ['Hapus',              'red'],
  import:           ['Impor',              'blue'],
  buka:             ['Buka halaman',       'grey'],
  perbaikan_data_lama: ['Perbaikan data',  'amber'],
  hapus_log:        ['Bersihkan log',      'red']
};

function logLabel(aksi){
  aksi = String(aksi || '');
  if (LOG_AKSI_META[aksi]) return LOG_AKSI_META[aksi];
  var kepala = aksi.split('_')[0];
  var meta = LOG_AKSI_META[kepala];
  var ekor = aksi.slice(kepala.length + 1).replace(/_/g, ' ');
  if (meta) return [meta[0] + (ekor ? ' ' + ekor : ''), meta[1]];
  return [aksi.replace(/_/g, ' '), 'grey'];
}

function viewLog(){
  var el0 = el('log_cari');
  if (el0) {
    LOG_FILTER.cari = el0.value;
    LOG_FILTER.username = (el('log_user')||{}).value || '';
    LOG_FILTER.jenis = (el('log_jenis')||{}).value || '';
    LOG_FILTER.dari = (el('log_dari')||{}).value || '';
    LOG_FILTER.sampai = (el('log_sampai')||{}).value || '';
  }
  gas('apiListAudit')(TOKEN, LOG_FILTER).then(renderLog).catch(handleErr);
}

function logRefresh(){
  var host = el('logBody');
  if (!host) { viewLog(); return; }
  LOG_FILTER.cari = (el('log_cari')||{}).value || '';
  LOG_FILTER.username = (el('log_user')||{}).value || '';
  LOG_FILTER.jenis = (el('log_jenis')||{}).value || '';
  LOG_FILTER.dari = (el('log_dari')||{}).value || '';
  LOG_FILTER.sampai = (el('log_sampai')||{}).value || '';
  host.classList.add('lap-memuat');
  gas('apiListAudit')(TOKEN, LOG_FILTER).then(function(d){
    host.classList.remove('lap-memuat');
    host.innerHTML = logTabel(d);
  }).catch(function(e){ host.classList.remove('lap-memuat'); handleErr(e); });
}

function logReset(){
  LOG_FILTER = { cari:'', username:'', jenis:'', dari:'', sampai:'', batas:200 };
  viewLog();
}

function renderLog(d){
  var opsiUser = '<option value="">Semua pengguna</option>' + (d.users||[]).map(function(u){
    return '<option value="'+esc(u)+'"'+(LOG_FILTER.username===u?' selected':'')+'>'+esc(u)+'</option>';
  }).join('');
  var opsiJenis = [['','Semua aktivitas'],['akses','Akses & sesi'],['ubah','Perubahan data']].map(function(o){
    return '<option value="'+o[0]+'"'+(LOG_FILTER.jenis===o[0]?' selected':'')+'>'+o[1]+'</option>';
  }).join('');

  var h = '<div class="page-head"><div><h1>Log Aktivitas</h1>'
    + '<div class="desc">Riwayat siapa mengubah apa</div></div>'
    + '</div>';

  h += '<div class="lap-filter">'
    + '<div class="lap-filter-f grow"><label for="log_cari">Cari</label><input id="log_cari" value="'+esc(LOG_FILTER.cari)+'" placeholder="nama, aksi, nomor bukti, IP…" oninput="logKetik()"></div>'
    + '<div class="lap-filter-f"><label for="log_user">Pengguna</label><select id="log_user" onchange="logRefresh()">'+opsiUser+'</select></div>'
    + '<div class="lap-filter-f"><label for="log_jenis">Jenis</label><select id="log_jenis" onchange="logRefresh()">'+opsiJenis+'</select></div>'
    + '<div class="lap-filter-f"><label for="log_dari">Dari tanggal</label><input type="date" id="log_dari" value="'+esc(LOG_FILTER.dari)+'" onchange="logRefresh()"></div>'
    + '<div class="lap-filter-f"><label for="log_sampai">Sampai tanggal</label><input type="date" id="log_sampai" value="'+esc(LOG_FILTER.sampai)+'" onchange="logRefresh()"></div>'
    + '<button class="btn btn-ghost lap-filter-reset" onclick="logReset()">Reset</button>'
    + '</div>';

  h += '<div id="logBody">' + logTabel(d) + '</div>';
  el('content').innerHTML = h;
}

var _logKetikTimer = null;
function logKetik(){
  clearTimeout(_logKetikTimer);
  _logKetikTimer = setTimeout(logRefresh, 280);
}

function logTabel(d){
  var rows = d.rows || [];
  var h = '<div class="log-info">Menampilkan <b>'+rows.length+'</b> dari <b>'+d.total+'</b> catatan yang cocok'
    + ' &middot; tersimpan '+d.tersimpan+' catatan (batas '+d.batasSimpan+', yang terlama otomatis dibuang)</div>';

  h += '<div class="table-wrap"><div style="overflow:auto"><table class="log-tabel"><thead><tr>'
    + '<th>Waktu</th><th>Pengguna</th><th>Aktivitas</th><th>Rincian</th><th>Asal</th>'
    + '</tr></thead><tbody>';

  if (!rows.length) {
    h += '<tr><td colspan="5"><div class="empty"><div class="big">'+SVG_ICONS.bsrDokumen+'</div>Tidak ada catatan yang cocok dengan filter ini.</div></td></tr>';
  } else {
    rows.forEach(function(r){
      var m = logLabel(r.aksi);
      var waktu = '-';
      try {
        var t = new Date(r.waktu);
        waktu = t.toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'})
              + ' <span class="muted">' + t.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'}) + '</span>';
      } catch(e) {}
      var rincian = '';
      if (r.detail)  rincian += '<div class="log-detail">'+esc(r.detail)+'</div>';
      if (r.ringkas) rincian += '<div class="log-ringkas">'+esc(r.ringkas)+'</div>';
      if (!rincian)  rincian = '<span class="muted">—</span>';
      h += '<tr>'
        + '<td class="log-waktu">'+waktu+'</td>'
        + '<td><b>'+esc(r.username||'-')+'</b></td>'
        + '<td><span class="badge '+m[1]+'">'+esc(m[0])+'</span></td>'
        + '<td>'+rincian+'</td>'
        + '<td class="log-asal"><div>'+esc(r.ip||'-')+'</div>'
          + (r.ua ? '<div class="muted" title="'+esc(r.ua)+'">'+esc(ringkasPeramban(r.ua))+'</div>' : '')
        + '</td>'
        + '</tr>';
    });
  }
  h += '</tbody></table></div></div>';
  return h;
}

/* "Mozilla/5.0 (Windows NT 10.0…) Chrome/140" -> "Chrome di Windows" */
function ringkasPeramban(ua){
  var s = String(ua||'');
  var mesin = /Windows/i.test(s) ? 'Windows'
            : /Android/i.test(s) ? 'Android'
            : /iPhone|iPad|iOS/i.test(s) ? 'iOS'
            : /Mac OS X|Macintosh/i.test(s) ? 'Mac'
            : /Linux/i.test(s) ? 'Linux' : '';
  var app = /Edg\//i.test(s) ? 'Edge'
          : /OPR\/|Opera/i.test(s) ? 'Opera'
          : /Chrome\//i.test(s) ? 'Chrome'
          : /Firefox\//i.test(s) ? 'Firefox'
          : /Safari\//i.test(s) ? 'Safari' : 'Peramban';
  return app + (mesin ? ' di ' + mesin : '');
}

/* Penghapus log sudah tidak ada: log audit bersifat tetap, dan tombolnya
   dulu hanya memberi rasa aman palsu kepada orang yang sedang diawasi. */

/* ================================================================
   PERAWATAN DATA — perbaikan sekali jalan
   ================================================================ */
function perawatanHTML(){
  return cadanganHTML() + cadanganOtomatisHTML() + namaKantorHTML() + dobelHTML() + hapusRentangHTML() + kosongkanHTML() + setorTunaiHTML()
    + '<div class="card set-panel">'
    + '<h3>Perbaikan Data Lama</h3>'
    + _ket('Menyisir pilar yang keliru dan tautan KLL/ULL yang tidak berdasar pada data lama.',
        'Aturan rekap dan pilar sudah diperbaiki, tetapi baris yang sudah terlanjur tersimpan masih membawa nilai lama. '
    + 'Alat ini menyisirnya tanpa perlu impor ulang. Dua hal yang disentuh:<br>'
    + '<b>1.</b> Pilar yang jelas keliru — mis. <i>Donasi NTT</i> yang masuk Sosial Dakwah, seharusnya Kemanusiaan. '
    + 'Peruntukan yang tidak dikenali dibiarkan apa adanya supaya pilar dari jurnal tidak ikut tertimpa.<br>'
    + '<b>2.</b> Tautan KLL/ULL yang tidak berdasar — mis. donatur <i>SMP N 2 Srandakan</i> yang tertaut ke KLL Srandakan '
    + 'padahal keterangannya tidak menyebut KLL sama sekali.<br>'
    + 'Nominal, tanggal, dan nama donatur tidak pernah diubah.')
    
    + '<div style="display:flex;gap:10px;flex-wrap:wrap">'
    + '<button class="btn btn-primary" onclick="perbaikanPeriksa()">Periksa dulu</button>'
    + '<button class="btn btn-ghost hidden" id="btnTerapkanPerbaikan" onclick="perbaikanTerapkan()">Terapkan perbaikan</button>'
    + '</div>'
    + '<div id="perbaikanHasil" style="margin-top:16px"></div>'
    + '</div>';
}

/* ===== NAMA KANTOR LAYANAN YANG BERCABANG =====
   Nama KLL/ULL di jurnal ditulis tangan. Satu huruf meleset sudah cukup
   untuk melahirkan kantor bayangan yang membawa sebagian dana kantor
   aslinya, dan itu langsung salah karena angkanya dipakai membagi hak
   kantor layanan. Panel ini menampilkannya dan menggabungkannya. */
function namaKantorHTML(){
  return '<div class="card set-panel">'
    + '<h3>Periksa Nama Kantor Layanan</h3>'
    + _ket('Menemukan kantor bayangan akibat salah ketik nama KLL/ULL, lalu menggabungkannya.',
        'Nama KLL/ULL di jurnal ditulis tangan, jadi salah ketik satu huruf sudah cukup untuk melahirkan '
    + '<b>kantor bayangan</b> — mis. <i>KLL Banguntapaan Utara</i> berdiri sendiri di samping <i>KLL Banguntapan Utara</i>, '
    + 'membawa sebagian LPJ atau setoran yang seharusnya menjadi milik kantor aslinya. '
    + 'Alat ini mendaftar semua nama yang benar-benar muncul di data, menandai yang belum ada di menu Layanan, '
    + 'dan menawarkan padanan terdekatnya. <b>Menggabungkan menulis ulang barisnya</b>, jadi ejaannya bersih untuk selamanya.')
    
    + '<button class="btn btn-primary" onclick="namaKantorPeriksa()">Periksa nama kantor</button>'
    + '<div id="namaKantorHasil" style="margin-top:16px"></div>'
    + '</div>';
}
function namaKantorPeriksa(){
  var host = el('namaKantorHasil');
  host.innerHTML = BOXES_SPINNER;
  /* true = simpan patokan. Pemeriksaan berikutnya lalu bisa mengatakan apa
     yang berubah sejak sekarang, termasuk kwitansi yang dibetulkan tangan. */
  gas('apiPeriksaLayanan')(TOKEN, true).then(function(d){
    window.__namaKantor = d;
    host.innerHTML = namaKantorHasilHTML(d);
  }).catch(function(e){ host.innerHTML = ''; handleErr(e); });
}
/* Tombol untuk membuka baris asli di balik sebuah nama. Angka saja tidak
   cukup untuk memutuskan: yang menentukan sebuah uang muka sebenarnya milik
   kantor mana adalah keterangannya, bukan jumlahnya. */
function btnLihat(nama){
  return '<button class="btn btn-sm btn-ghost" title="Lihat transaksinya" onclick="rincianKantor('
    + JSON.stringify(String(nama)).replace(/"/g, '&quot;') + ')">Lihat</button>';
}
function rincianKantor(nama){
  gas('apiRincianLayananNama')(TOKEN, nama, 300).then(function(r){
    var total = r.jumlah.himpun + r.jumlah.ump + r.jumlah.lpj;
    var labelSumber = { himpun: 'Setoran', ump: 'Uang muka', lpj: 'LPJ' };
    var h = '<div class="imp-stat">'
      + '<span class="imp-stat-i"><b>' + total + '</b> baris</span>'
      + '<span class="imp-stat-i' + (r.terdaftar ? ' ok' : ' warn') + '">'
        + (r.terdaftar ? 'terdaftar di menu Layanan' : 'belum terdaftar di menu Layanan') + '</span>'
      + (r.jumlah.himpun ? '<span class="imp-stat-i">setoran ' + r.jumlah.himpun + ' &middot; Rp ' + rpCetak(r.nominal.himpun) + '</span>' : '')
      + (r.jumlah.ump ? '<span class="imp-stat-i">uang muka ' + r.jumlah.ump + ' &middot; Rp ' + rpCetak(r.nominal.ump) + '</span>' : '')
      + (r.jumlah.lpj ? '<span class="imp-stat-i">LPJ ' + r.jumlah.lpj + ' &middot; Rp ' + rpCetak(r.nominal.lpj) + '</span>' : '')
      + '</div>';
    /* Ejaan mentahnya ditaruh di atas: kalau semua barisnya tertulis "ULL
       Masjid Aceh ...", asal kantornya sudah hampir terjawab di sini, tanpa
       perlu membaca seluruh tabel di bawahnya. */
    if ((r.ejaanMentah || []).length) {
      h += '<h4 class="imp-h4">Yang benar-benar tertulis di barisnya</h4><div class="imp-tblwrap">'
        + '<table class="imp-tbl"><thead><tr><th>Tertulis</th><th class="r">Baris</th></tr></thead><tbody>';
      r.ejaanMentah.forEach(function(e){
        h += '<tr><td>' + esc(e.nama) + '</td><td class="r jnum">' + e.n + '</td></tr>';
      });
      h += '</tbody></table></div>';
    }
    if (!total) {
      h += '<div class="empty" style="padding:22px">Tidak ada baris di bawah nama ini. Mungkin sudah dibetulkan.</div>';
    } else {
      h += '<h4 class="imp-h4">Transaksinya</h4><div class="imp-tblwrap"><table class="imp-tbl"><thead><tr>'
        + '<th>Tanggal</th><th>Jenis</th><th>Bukti</th><th>Tertulis</th><th>Dana</th>'
        + '<th>Program</th><th>Keterangan</th><th class="r">Nominal</th></tr></thead><tbody>';
      r.baris.forEach(function(x){
        h += '<tr><td>' + esc(x.tanggal) + '</td>'
          + '<td>' + esc(labelSumber[x.sumber] || x.sumber) + '</td>'
          + '<td>' + esc(x.bukti || '\u2014') + '</td>'
          + '<td>' + esc(x.nama || '\u2014') + '</td>'
          + '<td>' + esc(x.dana || '\u2014') + (x.rinci ? '<div class="perm-ket">' + esc(x.rinci) + '</div>' : '') + '</td>'
          + '<td>' + esc(x.program || '\u2014') + '</td>'
          + '<td>' + esc(x.keterangan || '\u2014')
            + (x.fundraising ? '<div class="perm-ket">FR: ' + esc(x.fundraising) + '</div>' : '') + '</td>'
          + '<td class="r jnum">' + rpCetak(x.jumlah) + '</td></tr>';
      });
      h += '</tbody></table></div>';
      if (r.terpotong) h += '<p class="muted" style="font-size:12px">' + r.terpotong + ' baris lagi tidak ditampilkan.</p>';
    }
    openModal('Transaksi di bawah "' + nama + '"', h,
      '<button class="btn" onclick="closeModal()">Tutup</button>');
    var mc = el('modalCard'); if (mc) mc.classList.add('import-modal');
  }).catch(handleErr);
}

/* Apa yang berubah sejak pemeriksaan terakhir. Dipakai untuk melihat apakah
   kwitansi yang barusan disunting tangan memang sudah mengenai sasaran. */
function perubahanKantorHTML(p){
  if (!p) return '';
  var waktu = p.waktu ? new Date(p.waktu).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  if (!p.adaPerubahan) {
    return '<p class="muted" style="font-size:12px;margin:0 0 10px">Tidak ada yang berubah sejak pemeriksaan terakhir'
      + (waktu ? ' (' + esc(waktu) + ')' : '') + '.</p>';
  }
  var h = '<h4 class="imp-h4 ok">Berubah sejak pemeriksaan terakhir'
    + (waktu ? ' <span>' + esc(waktu) + '</span>' : '') + '</h4>'
    + '<div class="imp-tblwrap"><table class="imp-tbl"><thead><tr>'
    + '<th>Nama</th><th>Keadaan</th><th class="r">Baris</th><th></th></tr></thead><tbody>';
  p.beres.forEach(function(x){
    h += '<tr><td><b>' + esc(x.nama) + '</b></td>'
      + '<td><span class="imp-stat-i ok">sudah bersih</span></td>'
      + '<td class="r jnum">' + x.baris + ' &rarr; 0</td><td></td></tr>';
  });
  p.bergeser.forEach(function(x){
    h += '<tr><td><b>' + esc(x.nama) + '</b></td>'
      + '<td><span class="imp-stat-i warn">jumlah barisnya berubah</span></td>'
      + '<td class="r jnum">' + x.dari + ' &rarr; ' + x.ke + '</td>'
      + '<td class="r">' + btnLihat(x.nama) + '</td></tr>';
  });
  p.baru.forEach(function(x){
    h += '<tr><td><b>' + esc(x.nama) + '</b></td>'
      + '<td><span class="imp-stat-i bad">baru muncul</span></td>'
      + '<td class="r jnum">' + x.baris + '</td>'
      + '<td class="r">' + btnLihat(x.nama) + '</td></tr>';
  });
  return h + '</tbody></table></div>';
}

function namaKantorHasilHTML(d){
  var asing = (d.daftar || []).filter(function(x){ return !x.terdaftar; });
  var rapi = d.dirapikan || [];
  var mirip = d.mirip || [];
  var kembar = d.kembar || [];
  var h = '<div class="imp-stat">'
    + '<span class="imp-stat-i"><b>' + d.total + '</b> nama kantor di data</span>'
    + '<span class="imp-stat-i ok"><b>' + d.terdaftar + '</b> terdaftar di menu Layanan</span>'
    + (asing.length ? '<span class="imp-stat-i bad"><b>' + asing.length + '</b> belum terdaftar</span>' : '')
    + (mirip.length ? '<span class="imp-stat-i warn"><b>' + mirip.length + '</b> pasangan nama mirip</span>' : '')
    + (kembar.length ? '<span class="imp-stat-i bad"><b>' + kembar.length + '</b> pasangan nama bertumpuk</span>' : '')
    + (rapi.length ? '<span class="imp-stat-i warn"><b>' + rapi.length + '</b> ejaan masih salah di dalam data</span>' : '')
    + '</div>';

  h += perubahanKantorHTML(d.perubahan);

  /* Pasangan nama yang mirip satu sama lain. Penggabungan otomatis sengaja
     ketat supaya tidak pernah menyatukan dua kantor yang memang berbeda —
     sisanya diputuskan manusia, dengan jumlah baris sebagai petunjuk. */
  if (mirip.length) {
    h += '<h4 class="imp-h4 warn">Nama yang mirip satu sama lain <span>' + mirip.length + ' pasangan</span></h4>'
      + '<p class="muted" style="font-size:12px;margin:0 0 8px">Timpangnya jumlah baris adalah petunjuk terkuat: '
      + 'satu baris berdampingan dengan ratusan baris hampir pasti salah ketik, bukan kantor kedua. '
      + '<b>Periksa dulu sebelum menggabungkan</b> — kantor yang namanya memang bersaudara (mis. Sedayu dan Sedayu 2) juga bisa muncul di sini.</p>'
      + '<div class="imp-tblwrap"><table class="imp-tbl"><thead><tr>'
      + '<th>Diduga salah ketik</th><th class="r">Baris</th><th class="r">Nilai</th>'
      + '<th>Kemungkinan maksudnya</th><th class="r">Baris</th><th>Dugaan</th><th></th></tr></thead><tbody>';
    mirip.forEach(function(x){
      var warna = x.yakin === 'tinggi' ? 'bad' : x.yakin === 'sedang' ? 'warn' : '';
      h += '<tr><td><b>' + esc(x.sedikit) + '</b></td>'
        + '<td class="r jnum">' + x.nSedikit + '</td>'
        + '<td class="r jnum">' + rpCetak(x.nominal) + '</td>'
        + '<td>' + esc(x.banyak) + '</td>'
        + '<td class="r jnum">' + x.nBanyak + '</td>'
        + '<td><span class="imp-stat-i ' + warna + '">' + esc(x.yakin) + '</span></td>'
        + '<td class="r">' + btnLihat(x.sedikit) + '<button class="btn btn-sm btn-ghost" onclick="gabungKantor('
        + JSON.stringify(x.sedikit).replace(/"/g, '&quot;') + ',' + JSON.stringify(x.banyak).replace(/"/g, '&quot;') + ')">Gabungkan</button></td></tr>';
    });
    h += '</tbody></table></div>';
  }

  /* Nama yang bertumpuk: satu nama menjadi awalan nama lain, atau dua nama
     yang sama persis kecuali awalan KLL/ULL-nya. Ini bukan salah ketik, jadi
     tidak pernah muncul di daftar di atas — padahal akibatnya lebih parah
     karena data satu kantor terbelah ke beberapa baris rekap. */
  if (kembar.length) {
    h += '<h4 class="imp-h4 bad">Nama yang bertumpuk <span>' + kembar.length + ' pasangan</span></h4>'
      + '<p class="muted" style="font-size:12px;margin:0 0 8px">Satu nama menjadi awalan nama lain, atau dua nama yang sama persis kecuali awalannya. '
      + 'Pencocokan memilih padanan <b>terpanjang</b> yang cocok, jadi setoran, uang muka, dan LPJ satu kantor bisa terbelah ke beberapa baris rekap &mdash; '
      + 'satu kantor lalu tampak bersaldo positif besar tanpa LPJ, satunya minus besar tanpa uang muka. '
      + '<b>Periksa dulu:</b> kantor yang memang bersaudara (mis. Sedayu dan Sedayu 2) juga berbentuk awalan.</p>'
      + '<div class="imp-tblwrap"><table class="imp-tbl"><thead><tr>'
      + '<th>Nama</th><th class="r">Baris</th><th class="r">Nilai</th>'
      + '<th>Bertumpuk dengan</th><th class="r">Baris</th><th>Sebab</th><th></th></tr></thead><tbody>';
    kembar.forEach(function(x){
      var sebab = x.sebab === 'beda-awalan' ? 'hanya beda awalan KLL/ULL' : 'satu jadi awalan yang lain';
      h += '<tr><td><b>' + esc(x.sedikit) + '</b>'
        + (x.terdaftarSedikit ? '' : ' <span class="imp-stat-i warn">belum terdaftar</span>') + '</td>'
        + '<td class="r jnum">' + x.nSedikit + '</td>'
        + '<td class="r jnum">' + rpCetak(x.nominal) + '</td>'
        + '<td>' + esc(x.banyak) + '</td>'
        + '<td class="r jnum">' + x.nBanyak + '</td>'
        + '<td><span class="imp-stat-i ' + (x.yakin === 'tinggi' ? 'bad' : x.yakin === 'sedang' ? 'warn' : '') + '">'
        + 'dugaan ' + esc(x.yakin) + ' &middot; ' + sebab
        + (x.diMaster ? ' &middot; dua-duanya terdaftar' : '') + '</span></td>'
        + '<td class="r">' + btnLihat(x.sedikit) + '<button class="btn btn-sm btn-ghost" onclick="gabungKantor('
        + JSON.stringify(x.sedikit).replace(/"/g, '&quot;') + ',' + JSON.stringify(x.banyak).replace(/"/g, '&quot;') + ')">Gabungkan</button></td></tr>';
    });
    h += '</tbody></table></div>';
    if (kembar.some(function(x){ return x.diMaster; })) {
      h += '<p class="muted" style="font-size:12px;margin:8px 0 0">Pasangan bertanda <b>dua-duanya terdaftar</b> berarti kembarnya ada di menu Layanan itu sendiri. '
        + 'Menggabungkan hanya menulis ulang baris datanya; kantor bayangannya tetap ada di menu Layanan dan akan menarik data lagi. '
        + 'Sesudah digabung, hapus kantor yang tidak dipakai lewat menu <b>Kantor Layanan</b>.</p>';
    }
  }

  h += gabungManualHTML(d);

  if (!asing.length && !rapi.length && !mirip.length && !kembar.length) {
    return h + '<div class="empty" style="padding:26px"><div class="big">'+SVG_ICONS.bsrBeres+'</div>'
      + 'Semua nama kantor sudah cocok dengan menu Layanan. Tidak ada kantor bayangan.</div>';
  }

  if (asing.length) {
    h += '<h4 class="imp-h4 warn">Belum ada di menu Layanan <span>' + asing.length + ' nama</span></h4>'
      + '<div class="imp-tblwrap"><table class="imp-tbl"><thead><tr>'
      + '<th>Nama di data</th><th class="r">Setoran</th><th class="r">Uang muka</th><th class="r">LPJ</th>'
      + '<th>Kemungkinan maksudnya</th><th></th></tr></thead><tbody>';
    asing.forEach(function(x){
      h += '<tr><td><b>' + esc(x.nama) + '</b></td>'
        + '<td class="r jnum">' + (x.nHimpun ? rpCetak(x.himpun) : '—') + '</td>'
        + '<td class="r jnum">' + (x.nUmp ? rpCetak(x.ump) : '—') + '</td>'
        + '<td class="r jnum">' + (x.nLpj ? rpCetak(x.lpj) : '—') + '</td>'
        + '<td>' + (x.usul ? '<b>' + esc(x.usul) + '</b><div class="sub muted" style="font-size:11px">' + esc(x.alasan) + '</div>'
                           : '<span class="muted">tidak ada yang mirip</span>') + '</td>'
        + '<td class="r">' + btnLihat(x.nama) + (x.usul
            ? '<button class="btn btn-sm btn-ghost" onclick="gabungKantor(' + JSON.stringify(x.nama).replace(/"/g, '&quot;') + ',' + JSON.stringify(x.usul).replace(/"/g, '&quot;') + ')">Gabungkan</button>'
            : '<span class="muted" style="font-size:11px">daftarkan di menu Layanan</span>') + '</td></tr>';
    });
    h += '</tbody></table></div>';
  }

  if (rapi.length) {
    h += '<h4 class="imp-h4">Ejaan yang sudah dirapikan otomatis <span>' + rapi.length + ' ejaan</span></h4>'
      + '<p class="muted" style="font-size:12px;margin:0 0 8px">Rekapnya sudah benar karena namanya dicocokkan saat ditampilkan, '
      + 'tetapi ejaan salahnya masih tersimpan di barisnya dan akan muncul lagi kalau menu Layanan berubah. '
      + 'Menggabungkan akan membetulkannya di data.</p>'
      + '<div class="imp-tblwrap"><table class="imp-tbl"><thead><tr>'
      + '<th>Tertulis di data</th><th>Dibaca sebagai</th><th class="r">Baris</th><th></th></tr></thead><tbody>';
    rapi.forEach(function(x){
      h += '<tr><td>' + esc(x.mentah) + '</td><td><b>' + esc(x.jadi) + '</b></td>'
        + '<td class="r jnum">' + x.n + '</td>'
        + '<td class="r">' + btnLihat(x.mentah) + '<button class="btn btn-sm btn-ghost" onclick="gabungKantor('
        + JSON.stringify(x.mentah).replace(/"/g, '&quot;') + ',' + JSON.stringify(x.jadi).replace(/"/g, '&quot;') + ')">Betulkan</button></td></tr>';
    });
    h += '</tbody></table></div>';
  }
  return h;
}
/* ===== GABUNG MANUAL =====
   Ada kasus yang tidak boleh ditebak mesin sama sekali. Contohnya sebuah ULL
   yang secara administrasi memang harus dilebur ke KLL induknya: namanya
   tidak mirip, bentuknya tidak bertumpuk, dan usulan otomatis sengaja tidak
   pernah menyeberangkan ULL ke KLL supaya tidak ada uang yang pindah jenis
   kantor diam-diam. Keputusan seperti itu milik orang, jadi disediakan
   formulirnya — dengan pratinjau yang sama persis sebelum apa pun ditulis. */
function gabungManualHTML(d){
  var nama = d.semuaNama || [];
  if (nama.length < 2) return '';
  var opsi = function(id){
    return '<select id="' + id + '"><option value="">-- pilih kantor --</option>'
      + nama.map(function(x){
          return '<option value="' + esc(x.nama) + '">' + esc(x.nama)
            + ' (' + x.baris + ' baris' + (x.terdaftar ? '' : ', belum terdaftar') + ')</option>';
        }).join('') + '</select>';
  };
  return '<h4 class="imp-h4">Gabungkan sendiri</h4>'
    + '<p class="muted" style="font-size:12px;margin:0 0 8px">Untuk yang tidak muncul di daftar di atas, misalnya ULL yang memang harus dilebur ke KLL induknya. '
    + 'Pratinjaunya sama: berapa baris dan berapa nilainya ditampilkan dulu sebelum ada yang ditulis ulang.</p>'
    + '<div class="fgrid" style="align-items:end">'
      + '<div class="fld" data-col="5"><label for="gkDari">Kantor yang dilebur</label>' + opsi('gkDari') + '</div>'
      + '<div class="fld" data-col="5"><label for="gkKe">Dilebur ke</label>' + opsi('gkKe') + '</div>'
      + '<div class="fld" data-col="2"><label>&nbsp;</label>'
        + '<div style="display:flex;gap:6px;flex-wrap:wrap">'
          + '<button class="btn btn-sm btn-ghost" onclick="rincianKantorPilihan()">Lihat</button>'
          + '<button class="btn btn-primary" onclick="gabungKantorManual()">Gabungkan</button></div></div>'
    + '</div>';
}
function rincianKantorPilihan(){
  var dari = el('gkDari') ? el('gkDari').value : '';
  if (!dari) { toast('Pilih dulu kantor yang mau dilihat.', true); return; }
  rincianKantor(dari);
}
function gabungKantorManual(){
  var dari = el('gkDari') ? el('gkDari').value : '';
  var ke = el('gkKe') ? el('gkKe').value : '';
  if (!dari || !ke) { toast('Pilih kantor asal dan tujuannya dulu.', true); return; }
  if (dari === ke) { toast('Kantor asal dan tujuan sama.', true); return; }
  gabungKantor(dari, ke);
}
function gabungKantor(dari, ke){
  gas('apiGabungLayanan')(TOKEN, dari, ke, false).then(function(d){
    if (!d.jumlah) { toast('Tidak ada baris yang cocok — mungkin sudah dibetulkan.', true); return namaKantorPeriksa(); }
    var rinc = [];
    if (d.rincian.himpun) rinc.push(d.rincian.himpun + ' setoran (Rp ' + rpCetak(d.nominal.himpun) + ')');
    if (d.rincian.ump) rinc.push(d.rincian.ump + ' uang muka (Rp ' + rpCetak(d.nominal.ump) + ')');
    if (d.rincian.lpj) rinc.push(d.rincian.lpj + ' LPJ (Rp ' + rpCetak(d.nominal.lpj) + ')');
    return confirmDialog({
      title: 'Gabungkan kantor layanan?',
      message: '<b>' + esc(dari) + '</b> &rarr; <b>' + esc(ke) + '</b><br>'
        + rinc.join(', ') + ' akan ditulis ulang atas nama kantor tujuan.<br><br>'
        + 'Nominal, tanggal, dan program tidak diubah — hanya nama kantornya. Tercatat di Log Aktivitas.',
      okText: 'Ya, gabungkan', cancelText: 'Batal', icon: SVG_ICONS.dlgGabung
    }).then(function(setuju){
      if (!setuju) return;
      return gas('apiGabungLayanan')(TOKEN, dari, ke, true).then(function(r){
        toast((r.terubah || 0) + ' baris digabungkan ke ' + ke);
        CACHE.dash = null;
        namaKantorPeriksa();
      });
    });
  }).catch(handleErr);
}

/* ===== TRANSAKSI KEMBAR ===== */
function dobelHTML(){
  return '<div class="card set-panel">'
    + '<h3>Periksa Transaksi Kembar</h3>'
    + _ket('Menemukan baris identik akibat impor terjalan dua kali, lalu membuang salinannya.',
        'Impor yang tidak sengaja dijalankan dua kali, atau berkas yang memuat bulan yang sama dua kali, '
    + 'meninggalkan baris kembar persis — dan totalnya jadi dobel tanpa kelihatan. '
    + 'Yang dicocokkan adalah isi yang menentukan uangnya: <b>tanggal, nominal, nama, akun, dan keterangan</b>. '
    + 'Baris pertama dipertahankan, salinannya dibuang. Transaksi yang kebetulan bernilai sama tetapi beda tanggal '
    + 'atau beda keterangan <b>tidak</b> ikut terhapus.')
    
    + '<div style="display:flex;gap:10px;flex-wrap:wrap">'
    + '<button class="btn btn-primary" onclick="dobelPeriksa()">Periksa dulu</button>'
    + '<button class="btn btn-danger hidden" id="btnHapusDobel" onclick="dobelKonfirmasi()">Hapus salinan berlebih</button>'
    + '</div>'
    + '<div id="dobelHasil" style="margin-top:16px"></div>'
    + '</div>';
}
function dobelPeriksa(){
  var host = el('dobelHasil');
  host.innerHTML = BOXES_SPINNER;
  el('btnHapusDobel').classList.add('hidden');
  gas('apiPeriksaDobel')(TOKEN, false).then(function(d){
    window.__dobel = d;
    host.innerHTML = dobelHasilHTML(d);
    if (d.jumlah > 0) el('btnHapusDobel').classList.remove('hidden');
  }).catch(function(e){ host.innerHTML = ''; handleErr(e); });
}
function dobelHasilHTML(d){
  if (!d.jumlah) {
    return '<div class="empty" style="padding:26px"><div class="big">'+SVG_ICONS.bsrBeres+'</div>'
      + 'Tidak ada transaksi kembar. Data Anda bersih.</div>';
  }
  var h = '<div class="imp-note imp-warn">Ditemukan <b>' + rpCetak(d.jumlah) + '</b> baris kembar senilai <b>Rp '
    + rpCetak(d.nominal) + '</b>. Angka laporan Anda sekarang lebih besar sebanyak itu.</div>';
  h += '<div class="imp-stat">' + (d.perTabel || []).filter(function(x){ return x.jumlah; }).map(function(x){
    return '<span class="imp-stat-i bad"><b>' + x.jumlah + '</b> ' + esc(x.tabel) + ' &middot; Rp ' + rpCetak(x.nominal) + '</span>';
  }).join('') + '</div>';
  if (d.contoh && d.contoh.length){
    h += '<div class="imp-tblwrap"><table class="imp-tbl"><thead><tr>'
      + '<th>Tabel</th><th>Tanggal</th><th>Nama</th><th>Keterangan</th><th class="r">Jumlah</th></tr></thead><tbody>';
    d.contoh.forEach(function(c){
      h += '<tr><td>' + esc(c.tabel) + '</td><td>' + esc(tglIndo(c.tanggal)) + '</td><td>' + esc(c.nama)
        + '</td><td class="muted">' + esc(c.keterangan) + '</td><td class="r jnum">' + rpCetak(c.jumlah) + '</td></tr>';
    });
    h += '</tbody></table></div>';
  }
  return h;
}
function dobelKonfirmasi(){
  var d = window.__dobel;
  if (!d || !d.jumlah) return;
  confirmDialog({
    title: 'Hapus salinan berlebih?',
    message: '<b>' + rpCetak(d.jumlah) + ' baris</b> kembar (Rp ' + rpCetak(d.nominal) + ') akan dihapus. '
      + 'Satu baris asli untuk tiap transaksi tetap disimpan. Tidak bisa dibatalkan — unduh cadangan dulu bila perlu.',
    okText: 'Ya, hapus', cancelText: 'Batal', icon: SVG_ICONS.dlgHapus, danger: true
  }).then(function(setuju){
    if (!setuju) return;
    var host = el('dobelHasil');
    host.innerHTML = BOXES_SPINNER;
    gas('apiPeriksaDobel')(TOKEN, true).then(function(r){
      el('btnHapusDobel').classList.add('hidden');
      window.__dobel = null;
      host.innerHTML = '<div class="imp-note">Selesai. <b>' + rpCetak(r.terhapus || 0) + '</b> baris kembar dihapus. '
        + 'Tercatat di Log Aktivitas.</div>';
      toast((r.terhapus || 0) + ' baris kembar dihapus');
      CACHE.dash = null;
    }).catch(function(e){ host.innerHTML = ''; handleErr(e); });
  });
}

/* ===== KOSONGKAN DATA TRANSAKSI ===== */
function kosongkanHTML(){
  if (!ME || ME.role !== 'superadmin') return '';
  return '<div class="card set-panel">'
    + '<h3>Kosongkan Data Transaksi</h3>'
    + _ket('Menghapus seluruh transaksi untuk impor ulang dari nol; data induk tetap utuh.',
        'Kalau data sudah terlanjur bertumpuk dan menambalnya satu per satu lebih repot daripada mengulang, '
    + 'seluruh <b>penghimpunan, pentasyarufan, uang muka, transfer, dan mutasi</b> bisa dikosongkan sekaligus, '
    + 'lalu impor jurnal diulang dari berkas yang memang sudah rapi.<br>'
    + 'Yang <b>tetap utuh</b>: pengguna, rekening, kantor layanan, fundraising, hak amil, saldo awal, dan seluruh pengaturan — '
    + 'jadi impor ulang langsung jatuh ke tempat yang benar.<br>'
    + '<b>Cadangan keadaan sebelumnya otomatis diunduh</b> sebelum data dikosongkan.')
    
    + '<label style="display:inline-flex;align-items:center;gap:8px;font-size:12.5px;margin-bottom:12px;cursor:pointer">'
    + '<input type="checkbox" id="kosongDonatur" style="width:16px;height:16px"> Ikut mengosongkan daftar donatur '
    + '<span class="muted">(bisa dibangun ulang dari tombol Sinkronkan di halaman Donatur)</span></label>'
    + '<div><button class="btn btn-danger" onclick="kosongkanKonfirmasi()">Kosongkan data transaksi</button></div>'
    + '<div id="kosongkanHasil" style="margin-top:16px"></div>'
    + '</div>';
}
function kosongkanKonfirmasi(){
  var ikutDonatur = !!(el('kosongDonatur') && el('kosongDonatur').checked);
  confirmDialog({
    title: 'Kosongkan seluruh data transaksi?',
    message: 'Semua penghimpunan, pentasyarufan, uang muka, transfer, dan mutasi akan dihapus'
      + (ikutDonatur ? ', termasuk daftar donatur' : '') + '.<br><br>'
      + 'Rekening, kantor layanan, hak amil, saldo awal, pengguna, dan pengaturan <b>tidak</b> disentuh.<br>'
      + 'Cadangan otomatis akan terunduh lebih dulu. Ketik <b>KOSONGKAN</b> untuk melanjutkan.',
    okText: 'Lanjut', cancelText: 'Batal', icon: SVG_ICONS.dlgAwas, danger: true,
    prompt: 'KOSONGKAN'
  }).then(function(setuju){
    if (!setuju) return;
    var host = el('kosongkanHasil');
    host.innerHTML = BOXES_SPINNER;
    gas('apiResetTransaksi')(TOKEN, 'KOSONGKAN', ikutDonatur).then(function(d){
      /* cadangan diunduh dulu, baru hasilnya ditampilkan */
      try {
        var blob = new Blob([JSON.stringify(d.cadangan)], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'lazdigital-sebelum-kosongkan-' + today() + '.json';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function(){ URL.revokeObjectURL(a.href); }, 4000);
      } catch (e) {}
      host.innerHTML = '<div class="imp-note"><b>' + rpCetak(d.total) + ' baris transaksi dihapus.</b> '
        + 'Cadangan keadaan sebelumnya sudah terunduh ke perangkat Anda. '
        + 'Sekarang impor ulang jurnal kas lalu jurnal bank.'
        + '<div style="margin-top:6px">' + Object.keys(d.dihapus || {}).filter(function(k){ return d.dihapus[k]; })
            .map(function(k){ return '<span class="badge">' + esc(k) + ' ' + rpCetak(d.dihapus[k]) + '</span>'; }).join(' ') + '</div>'
        + '</div>';
      toast('Data transaksi dikosongkan');
      CACHE.dash = null;
    }).catch(function(e){ host.innerHTML = ''; handleErr(e); });
  });
}

/* ===== BERSIHKAN SETOR TUNAI DARI PENGHIMPUNAN ===== */
function setorTunaiHTML(){
  return '<div class="card set-panel">'
    + '<h3>Bersihkan "Setor Tunai" dari Penghimpunan</h3>'
    + _ket('Membuang baris setor tunai yang terlanjur tercatat sebagai penerimaan.',
        'Setor tunai adalah perpindahan uang kas ke rekening bank — <b>bukan penerimaan baru dari donatur</b>. '
    + 'Impor sekarang sudah otomatis melewatinya, tetapi data yang diimpor sebelum aturan ini mungkin masih '
    + 'terlanjur tercatat sebagai penghimpunan sehingga totalnya menggelembung. Alat ini menyisir dan menghapusnya. '
    + '<b>Nominal & data lain tidak disentuh</b> — hanya baris setor tunai yang dibuang.')
    
    + '<div style="display:flex;gap:10px;flex-wrap:wrap">'
    + '<button class="btn btn-primary" onclick="setorTunaiPeriksa()">Periksa dulu</button>'
    + '<button class="btn btn-danger hidden" id="btnBersihSetor" onclick="setorTunaiKonfirmasi()">Hapus baris setor tunai</button>'
    + '</div>'
    + '<div id="setorTunaiHasil" style="margin-top:16px"></div>'
    + '</div>';
}
function setorTunaiPeriksa(){
  var host = el('setorTunaiHasil');
  host.innerHTML = BOXES_SPINNER;
  el('btnBersihSetor').classList.add('hidden');
  gas('apiBersihkanSetorTunai')(TOKEN, false).then(function(d){
    window.__setorPratinjau = d;
    host.innerHTML = setorTunaiHasilHTML(d);
    if (d.jumlah > 0) el('btnBersihSetor').classList.remove('hidden');
  }).catch(function(e){ host.innerHTML = ''; handleErr(e); });
}
function setorTunaiHasilHTML(d){
  if (!d.jumlah) {
    return '<div class="empty" style="padding:26px"><div class="big">'+SVG_ICONS.bsrBeres+'</div>'
      + 'Tidak ada baris setor tunai di penghimpunan. Data Anda sudah bersih.</div>';
  }
  var h = '<div class="imp-note imp-warn">Ditemukan <b>' + rpCetak(d.jumlah) + '</b> baris setor tunai senilai <b>Rp '
    + rpCetak(d.nominal) + '</b> yang salah tercatat sebagai penghimpunan. Ini akan dihapus.</div>';
  if (d.contoh && d.contoh.length){
    h += '<div class="table-wrap"><div style="overflow:auto"><table class="log-tabel"><thead><tr>'
      + '<th>Tanggal</th><th>Nama</th><th>Jenis</th><th>No. Kwitansi</th><th class="r">Jumlah</th></tr></thead><tbody>';
    d.contoh.forEach(function(c){
      h += '<tr><td>' + esc(tglIndo(c.tanggal)) + '</td><td>' + esc(c.nama) + '</td><td>' + esc(c.jenis)
        + '</td><td>' + esc(c.bukti) + '</td><td class="r jnum">' + rpCetak(c.jumlah) + '</td></tr>';
    });
    h += '</tbody></table></div></div>';
    if (d.jumlah > d.contoh.length) h += '<p class="muted" style="font-size:12px;margin-top:6px">… dan ' + rpCetak(d.jumlah - d.contoh.length) + ' baris lagi.</p>';
  }
  return h;
}
function setorTunaiKonfirmasi(){
  var d = window.__setorPratinjau;
  if (!d || !d.jumlah) return;
  confirmDialog({
    title: 'Hapus baris setor tunai?',
    message: '<b>' + rpCetak(d.jumlah) + ' baris</b> setor tunai (Rp ' + rpCetak(d.nominal) + ') akan dihapus dari penghimpunan. '
      + 'Ini memperbaiki total yang menggelembung. Tidak bisa dibatalkan — unduh cadangan dulu bila perlu.',
    okText: 'Ya, hapus', cancelText: 'Batal', icon: SVG_ICONS.dlgHapus, danger: true
  }).then(function(setuju){ if (setuju) setorTunaiJalankan(); });
}
function setorTunaiJalankan(){
  var host = el('setorTunaiHasil');
  host.innerHTML = BOXES_SPINNER;
  gas('apiBersihkanSetorTunai')(TOKEN, true).then(function(d){
    el('btnBersihSetor').classList.add('hidden');
    window.__setorPratinjau = null;
    host.innerHTML = '<div class="imp-note">Selesai. <b>' + rpCetak(d.terhapus || 0) + '</b> baris setor tunai dihapus. '
      + 'Total penghimpunan sekarang sudah benar. Tercatat di Log Aktivitas.</div>';
    toast((d.terhapus || 0) + ' baris setor tunai dihapus');
    CACHE.dash = null;
  }).catch(function(e){ host.innerHTML = ''; handleErr(e); });
}

/* ===== CADANGAN & EKSPOR ===== */
function cadanganHTML(){
  return '<div class="card set-panel">'
    + '<h3>Cadangan &amp; Ekspor Data</h3>'
    + _ket('Unduh salinan seluruh data, atau pulihkan dari berkas cadangan.',
        'Seluruh data tersimpan di satu basis data daring milik lembaga, bukan di komputer ini — '
    + 'jadi data tetap sama dibuka dari perangkat mana pun. Karena tersimpan di satu tempat, '
    + '<b>ambil cadangan sebelum menghapus apa pun</b>.<br>'
    + '<b>Cadangan (.json)</b> berisi seluruh isi basis data dan dipakai untuk memulihkan bila terjadi apa-apa. '
    + 'Sesi login dan kata sandi pengguna sengaja tidak disertakan demi keamanan berkasnya.<br>'
    + '<b>Ekspor (.xlsx)</b> berisi penghimpunan dan pentasyarufan dalam bentuk tabel siap olah di Excel.')
    
    + '<div style="display:flex;gap:10px;flex-wrap:wrap">'
    + '<button class="btn btn-primary" onclick="unduhCadangan()">Unduh cadangan (.json)</button>'
    + '<button class="btn btn-ghost" onclick="unduhEksporExcel()">Ekspor Excel (.xlsx)</button>'
    + '</div>'
    + '<div id="cadanganHasil" style="margin-top:14px"></div>'
    + '</div>';
}

/* ============ CADANGAN OTOMATIS & PEMULIHAN ============
   Berbicara ke /api/backup (bukan /api/rpc), karena cadangan hidup di luar
   basis data utama: salinan cepat di Redis (14 hari) + berkas di Google Drive. */
function cadanganApi(aksi, tambahan){
  __barShow();
  var body = Object.assign({ aksi: aksi, token: TOKEN }, tambahan || {});
  return fetch('/api/backup', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) })
    .then(function(r){ return r.json(); })
    .then(function(j){ __barHide(); if (j && j.__error) throw new Error(j.__error); return j.result; })
    .catch(function(e){ __barHide(); throw e; });
}
function cadanganOtomatisHTML(){
  return '<div class="card set-panel">'
    + '<h3>Cadangan Otomatis &amp; Pemulihan</h3>'
    + _ket('Cadangan berjalan sendiri tiap hari pukul 02.00 WIB.',
        'Setiap hari pukul 02.00 WIB sistem membuat cadangan sendiri: salinan cepat disimpan 14 hari '
    + 'untuk pulih dalam hitungan detik, dan berkas .json diunggah ke Google Drive lembaga (30 terakhir) '
    + 'sebagai cadangan lepas-pantai. Anda juga bisa mencadangkan kapan saja dari sini.')
    + '<div id="cadOtoIsi"><div class="muted" style="font-size:12.5px">Memuat status...</div></div>'
    + '</div>';
}
function cadOtoMuat(){
  var host = el('cadOtoIsi'); if (!host) return;
  cadanganApi('daftar').then(function(d){ host.innerHTML = cadOtoRender(d); })
    .catch(function(e){ host.innerHTML = '<div class="imp-note imp-warn">' + esc(e.message) + '</div>'; });
}

/* Periksa kesiapan Drive satu per satu variabel.
   "Drive belum" saja tidak pernah memberi tahu yang mana yang kurang.
   Kalau pemilik sudah mengisi semua variabel di Vercel dan tetap gagal,
   penyebabnya hampir selalu salah satu dari empat hal ini: env belum di
   redeploy, env hanya diisi di Preview, refresh token dicabut Google, atau
   folder tujuan bukan milik akun yang memberi token itu. */
function cadDriveCek(){
  var host = el('cadDriveHasil'); if (!host) return;
  host.innerHTML = '<div class="muted" style="font-size:11.5px">Memeriksa...</div>';
  cadanganApi('cek-drive').then(function(d){
    var h = '';
    var label = { GDRIVE_CLIENT_ID:'Client ID', GDRIVE_CLIENT_SECRET:'Client secret',
      GDRIVE_REFRESH_TOKEN:'Refresh token', GDRIVE_FOLDER_ID:'Folder cadangan',
      GDRIVE_FOLDER_SURAT_ID:'Folder lampiran surat' };

    /* Vonis memakai siapSurat, bukan driveSiapSurat. driveSiapSurat hanya
       cek "variabelnya ada isinya atau tidak" dan tetap true walau Drive API
       belum diaktifkan atau folder tujuan salah ID. Dulu verdict-nya
       ditulis dari situ, jadi layar bisa bilang "akan naik ke Google Drive"
       padahal setiap unggahan pasti ditolak Google. */
    var siap = d.siapSurat === true;
    h += '<div class="imp-note ' + (siap ? '' : 'imp-warn') + '" style="margin-top:9px">'
      + (siap
          ? '<b>Lampiran surat sudah naik ke Google Drive.</b>'
          : '<b>Lampiran surat masih disimpan di basis data, bukan Drive.</b> Ada yang perlu diperbaiki:')
      + '</div>';

    /* Penghalang ditampilkan paling atas dan diberi langkahnya, karena itu
       satu-satunya bagian yang wajib-act. Isian variabel dan pesan galat
       Google yang panjang cuma detail pendukung, bukan jawaban. */
    if (!siap) (d.halangan || []).forEach(function(x){
      h += '<div style="margin:6px 0 0;padding:7px 9px;border-left:3px solid var(--red);background:var(--red-soft,rgba(220,38,38,.07));font-size:11.5px">'
        + '<div>' + esc(x.ringkas) + '</div>'
        + (x.langkah ? '<div class="muted" style="margin-top:3px">' + esc(x.langkah) + '</div>' : '')
        + '</div>';
    });

    h += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:6px;margin-top:10px">';
    Object.keys(d.isi || {}).forEach(function(k){
      var kosong = !d.isi[k];
      h += '<div class="cad-kotak" style="padding:6px 8px"><div class="muted" style="font-size:10.5px;font-weight:600">' + esc(label[k] || k).toUpperCase() + '</div>'
        + '<div style="font-size:11.5px;color:' + (kosong ? 'var(--red)' : 'var(--green)') + '">' + (kosong ? 'kosong' : 'terisi') + '</div></div>';
    });
    h += '</div>';

    h += '<div style="margin-top:9px;font-size:11.5px"><b>Refresh token</b>: '
      + (d.token && d.token.ok
          ? '<span style="color:var(--green)">masih berlaku</span>'
          : '<span style="color:var(--red)">gagal dipakai</span>') + '</div>';
    if (d.token && !d.token.ok && d.token.pesan) h += '<div class="muted" style="font-size:11px">' + esc(d.token.pesan) + '</div>';

    (d.folder || []).forEach(function(f){
      h += '<div style="font-size:11.5px;margin-top:3px">' + esc(label[f.nama] || f.nama) + ': '
        + (f.ok
            ? '<span style="color:var(--green)">' + (f.ada ? 'bisa dibuka' : 'tidak diisi, opsional') + '</span>'
            : '<span style="color:var(--red)">tidak bisa dibuka</span>')
        + (f.pesan ? ' &middot; ' + esc(f.pesan) : '') + '</div>';
    });

    host.innerHTML = h;
  }).catch(function(e){
    host.innerHTML = '<div style="font-size:11.5px;color:var(--red)">' + esc(e.message) + '</div>';
  });
}
function _kb(n){ n = Number(n)||0; return n >= 1048576 ? (n/1048576).toFixed(2)+' MB' : Math.round(n/1024)+' KB'; }
function _waktuID(iso){ try { return new Date(iso).toLocaleString('id-ID', {day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}); } catch(e){ return iso||'-'; } }
function cadOtoRender(d){
  var st = d.status;
  function lampu(ok){ return '<span class="badge ' + (ok ? 'green' : 'amber') + '">' + (ok ? 'aktif' : 'belum') + '</span>'; }
  var h = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:12px">'
    + '<div class="cad-kotak"><div class="muted" style="font-size:11px;font-weight:600">JADWAL HARIAN (CRON)</div>' + lampu(d.cronSiap)
      + (d.cronSiap ? '' : '<div class="muted" style="font-size:11.5px">Setel <code>CRON_SECRET</code> di Vercel</div>') + '</div>'
    + '<div class="cad-kotak"><div class="muted" style="font-size:11px;font-weight:600">GOOGLE DRIVE</div>' + lampu(d.driveSiap)
      + (d.driveSiap ? '' : '<div class="muted" style="font-size:11.5px">Ikuti PANDUAN-CADANGAN.md</div>')
      + (d.driveGalat ? '<div style="font-size:11.5px;color:var(--red)">' + esc(d.driveGalat) + '</div>' : '')
      + '<div style="margin-top:7px"><button class="btn btn-ghost" style="font-size:11.5px;padding:4px 9px" onclick="cadDriveCek()">Periksa kenapa Drive belum jalan</button>'
      + '<div id="cadDriveHasil"></div></div>'
      + '</div>'
    + '<div class="cad-kotak"><div class="muted" style="font-size:11px;font-weight:600">UKURAN BASIS DATA</div>'
      + '<b>' + _kb(d.ukuranDB) + '</b>'
      + (d.ukuranDB > d.batasPeringatan
          ? '<div style="font-size:11.5px;color:var(--red)">Mendekati batas ' + esc(d.labelBatas || '') + '</div>'
          : '<div class="muted" style="font-size:11.5px">dari ' + esc(d.labelBatas || '') + '</div>') + '</div>'
    + '</div>';

  h += '<div style="font-size:12.5px;margin-bottom:10px">';
  if (!st) h += '<span class="muted">Belum pernah ada cadangan otomatis.</span>';
  else {
    h += 'Cadangan terakhir <b>' + esc(_waktuID(st.waktu)) + '</b> (' + esc(st.jenis) + ', ' + esc(st.oleh) + ') — '
      + 'salinan cepat ' + (st.redis && st.redis.ok ? '<span style="color:var(--green)">berhasil</span>' : '<span style="color:var(--red)">gagal</span>')
      + ', Drive ' + (st.drive && st.drive.ok ? '<span style="color:var(--green)">berhasil</span>' : '<span style="color:var(--red)">gagal</span>');
    if (st.drive && !st.drive.ok && st.drive.galat) h += '<div class="muted" style="font-size:11.5px;margin-top:3px">' + esc(st.drive.galat) + '</div>';
    /* Yang paling perlu dikatakan bukan ukuran berkasnya, melainkan bahwa
       salinannya sekamar dengan aslinya. */
    if (d.tanpaSalinanLuar) {
      h += '<div class="imp-note imp-warn" style="margin-top:8px">Semua cadangan tersimpan di <b>' + esc(d.tempat || 'basis data yang sama') + '</b>, satu tempat dengan basis datanya. '
        + 'Kalau basis datanya sendiri yang hilang, tidak ada salinan di tempat lain. Setel Google Drive lewat PANDUAN-CADANGAN.md, '
        + 'atau unduh salinannya sendiri secara berkala lewat tombol di bawah.</div>';
    }
    (st.peringatan || []).forEach(function(p){ h += '<div class="imp-note imp-warn" style="margin-top:6px">' + esc(p) + '</div>'; });
  }
  h += '</div>';

  h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">'
    + '<button class="btn btn-primary" onclick="cadOtoSekarang()">Cadangkan sekarang</button>'
    + (ME && ME.role === 'superadmin' ? '<label class="btn btn-ghost" style="cursor:pointer">Pulihkan dari berkas .json <input type="file" accept=".json,application/json" style="display:none" onchange="cadOtoDariBerkas(this)"></label>' : '')
    + '</div>';

  var sal = d.salinan || [];
  h += '<div style="font-size:12px;font-weight:600;margin-bottom:6px">Salinan cepat (' + esc(d.tempat) + ')</div>';
  if (!sal.length) h += '<div class="muted" style="font-size:12.5px">Belum ada salinan.</div>';
  else {
    h += '<div class="cad-daftar" style="max-height:245px;overflow-y:auto;padding-right:4px">' + sal.map(function(x){
      var label = x.nama === 'sebelum-pulih' ? 'Keadaan sebelum pemulihan terakhir' : x.nama;
      return '<div class="cad-baris"><div class="cad-baris-n"><b>' + esc(label) + '</b><div class="muted" style="font-size:11px">' + esc(_waktuID(x.waktu)) + ' · ' + _kb(x.ukuran) + '</div></div>'
        + '<div style="display:flex;gap:6px">'
        + '<button class="btn btn-ghost btn-sm" onclick="cadOtoUnduh(\'' + esc(x.nama) + '\')">Unduh</button>'
        + (ME && ME.role === 'superadmin' ? '<button class="btn btn-sm ' + (x.nama === 'sebelum-pulih' ? 'btn-ghost' : 'btn-danger') + '" onclick="cadOtoPulihkan(\'' + esc(x.nama) + '\')">' + (x.nama === 'sebelum-pulih' ? 'Batalkan pemulihan' : 'Pulihkan') + '</button>' : '')
        + '</div></div>';
    }).join('') + '</div>';
  }
  if (d.drive && d.drive.length) {
    h += '<div style="font-size:12px;font-weight:600;margin:12px 0 6px">Di Google Drive (10 terbaru)</div><div class="cad-daftar">'
      + d.drive.map(function(f){ return '<div class="cad-baris"><div class="cad-baris-n">' + esc(f.name) + '<div class="muted" style="font-size:11px">' + esc(_waktuID(f.createdTime)) + ' · ' + _kb(f.size) + '</div></div></div>'; }).join('')
      + '</div>';
  }
  return h;
}
function cadOtoSekarang(){
  toast('Membuat cadangan...');
  cadanganApi('cadangkan').then(function(st){
    var ok = (st.redis && st.redis.ok) || (st.drive && st.drive.ok);
    toast(ok ? 'Cadangan dibuat: ' + st.nama : 'Cadangan GAGAL', !ok);
    cadOtoMuat();
  }).catch(handleErr);
}
function cadOtoUnduh(nama){
  cadanganApi('ambil', { nama: nama }).then(function(r){
    var blob = new Blob([r.isi], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'laz-cadangan-' + nama + '.json';
    document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }).catch(handleErr);
}
function _cadOtoKonfirmasi(judul, pesan, lanjut){
  var b = '<div style="font-size:13.5px;line-height:1.6">' + pesan
    + '<div class="imp-note imp-warn" style="margin-top:10px">Seluruh data transaksi dan master akan DIGANTI dengan isi cadangan. Akun pengguna tidak disentuh. Keadaan sekarang disimpan dulu sebagai "sebelum-pulih" sehingga bisa dibatalkan satu kali.</div>'
    + '<div class="field" style="margin-top:12px"><label>Ketik <b>PULIHKAN</b> untuk melanjutkan</label><input id="cadKonf" autocomplete="off"></div></div>';
  openModal(judul, b, '<button class="btn btn-ghost" onclick="closeModal()">Batal</button><button class="btn btn-danger" id="cadKonfBtn">Pulihkan sekarang</button>');
  el('cadKonfBtn').onclick = function(){
    var k = (el('cadKonf').value || '').trim();
    if (k !== 'PULIHKAN') { toast('Ketik PULIHKAN persis', true); return; }
    el('cadKonfBtn').disabled = true;
    lanjut(k).then(function(r){
      closeModal(); CACHE = {}; toast('Pemulihan selesai: ' + (r.diganti || []).length + ' tabel');
      cadOtoMuat();
    }).catch(function(e){ el('cadKonfBtn').disabled = false; handleErr(e); });
  };
}
function cadOtoPulihkan(nama){
  var batal = nama === 'sebelum-pulih';
  _cadOtoKonfirmasi(batal ? 'Batalkan Pemulihan' : 'Pulihkan Cadangan',
    batal ? 'Kembalikan basis data ke keadaan <b>sebelum pemulihan terakhir</b>?' : 'Pulihkan basis data dari salinan <b>' + esc(nama) + '</b>?',
    function(k){ return cadanganApi('pulihkan', { nama: nama, konfirmasi: k }); });
}
function cadOtoDariBerkas(inp){
  var f = inp.files && inp.files[0]; if (!f) return;
  var rd = new FileReader();
  rd.onload = function(ev){
    var isi = String(ev.target.result || '');
    try { var j = JSON.parse(isi); if (!j.sheets) throw new Error(); } catch(e){ toast('Berkas bukan cadangan LAZ Digital yang sah', true); inp.value=''; return; }
    _cadOtoKonfirmasi('Pulihkan dari Berkas', 'Pulihkan basis data dari berkas <b>' + esc(f.name) + '</b>?',
      function(k){ return cadanganApi('pulihkan', { isi: isi, konfirmasi: k }); });
    inp.value = '';
  };
  rd.readAsText(f);
}

function _stempelWaktu(){
  var d = new Date(), p = function(n){ return (n<10?'0':'')+n; };
  return d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'-'+p(d.getHours())+p(d.getMinutes());
}

function _simpanBerkas(isi, namaBerkas, tipe){
  var blob = new Blob([isi], { type: tipe || 'application/octet-stream' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = namaBerkas;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a);
  setTimeout(function(){ URL.revokeObjectURL(url); }, 1500);
}

function unduhCadangan(){
  var host = el('cadanganHasil');
  host.innerHTML = BOXES_SPINNER;
  gas('apiCadanganDB')(TOKEN).then(function(d){
    var teks = JSON.stringify(d);
    _simpanBerkas(teks, 'cadangan-lazdigital-' + _stempelWaktu() + '.json', 'application/json');
    var b = (d.ringkas && d.ringkas.baris) || {};
    host.innerHTML = '<div class="imp-note">Cadangan diunduh — <b>' + rpCetak(teks.length) + ' byte</b>. '
      + 'Berisi <b>' + rpCetak(b.Penghimpunan || 0) + '</b> baris penghimpunan dan <b>'
      + rpCetak(b.Pentasyarufan || 0) + '</b> baris pentasyarufan. '
      + 'Simpan berkas ini di tempat aman — isinya data donatur.</div>';
    toast('Cadangan diunduh');
  }).catch(function(e){ host.innerHTML=''; handleErr(e); });
}

function unduhEksporExcel(){ if(!siapXLSX()) return;
  var host = el('cadanganHasil');
  host.innerHTML = BOXES_SPINNER;
  gas('apiCadanganDB')(TOKEN).then(function(d){
    var wb = XLSX.utils.book_new();
    var isi = 0;
    [['Penghimpunan','Penghimpunan'],['Pentasyarufan','Pentasyarufan'],
     ['Rekening','Rekening'],['Layanan','Layanan'],['Donatur','Donatur']].forEach(function(p){
      var aoa = (d.sheets && d.sheets[p[0]]) || [];
      if (aoa.length < 2) return;
      var ws = XLSX.utils.aoa_to_sheet(aoa);
      for (var k in ws){ if (ws[k] && ws[k].t === 'n') ws[k].z = '0'; }
      XLSX.utils.book_append_sheet(wb, ws, p[1]);
      isi += aoa.length - 1;
    });
    if (!isi){ host.innerHTML = '<div class="imp-note">Belum ada data yang bisa diekspor.</div>'; return; }
    XLSX.writeFile(wb, 'Data LAZ Digital ' + _stempelWaktu() + '.xlsx');
    host.innerHTML = '<div class="imp-note">Ekspor Excel diunduh — <b>' + rpCetak(isi) + '</b> baris dalam beberapa lembar.</div>';
    toast('Ekspor Excel diunduh');
  }).catch(function(e){ host.innerHTML=''; handleErr(e); });
}

/* ===== HAPUS DATA PER RENTANG TANGGAL ===== */
function hrAwalBulan(){ var d=new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0,10); }

function hapusRentangHTML(){
  return '<div class="card set-panel hr-panel">'
    + '<h3>Hapus Data per Rentang Tanggal</h3>'
    + _ket('Menghapus penghimpunan dan/atau pentasyarufan pada rentang tanggal tertentu. <b>Permanen.</b>',
        'Untuk menghapus satu bulan penuh, isi tanggal 1 sampai tanggal terakhir bulan itu; '
    + 'untuk beberapa hari saja, isi tanggalnya langsung. '
    + 'Penghapusan tidak bisa dibatalkan — unduh cadangan lebih dulu.')
    + '<div class="fgrid">'
    + fld(6,'Rentang Tanggal', rentangHTML('hr_rt', hrAwalBulan(), today()))
    + fld(6,'Data yang dihapus',
        '<label class="hr-cek"><input type="checkbox" id="hr_himpun" checked> Penghimpunan</label>'
      + '<label class="hr-cek"><input type="checkbox" id="hr_salur" checked> Pentasyarufan</label>')
    + '</div>'
    + '<div class="hr-cepat">Pilih cepat:'
    + ' <button class="btn btn-mini" onclick="hrBulan(0)">Bulan ini</button>'
    + ' <button class="btn btn-mini" onclick="hrBulan(-1)">Bulan lalu</button>'
    + ' <button class="btn btn-mini" onclick="hrTahun()">Tahun ini</button>'
    + '</div>'
    + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">'
    + '<button class="btn btn-primary" onclick="hrPeriksa()">Periksa dulu</button>'
    + '<button class="btn btn-danger hidden" id="btnHapusRentang" onclick="hrKonfirmasi()">Hapus data ini</button>'
    + '</div>'
    + '<div id="hrHasil" style="margin-top:16px"></div>'
    + '</div>';
}

function hrIsi(dari, sampai){
  var s = _RT['hr_rt'];
  if (s){ s.dari = dari; s.sampai = sampai; rtGambar('hr_rt'); rtTeksBaru('hr_rt'); }
  hrReset();
}
function hrBulan(geser){
  var n = new Date(); var d = new Date(n.getFullYear(), n.getMonth() + geser, 1);
  var akhir = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  hrIsi(d.toISOString().slice(0,10), akhir.toISOString().slice(0,10));
}
function hrTahun(){ var y = new Date().getFullYear(); hrIsi(y+'-01-01', y+'-12-31'); }
function hrReset(){ el('hrHasil').innerHTML=''; el('btnHapusRentang').classList.add('hidden'); window.__hrPratinjau=null; }

function hrParam(terapkan){
  var v = rentangNilai('hr_rt');
  return { dari: v.dari, sampai: v.sampai,
           himpun: el('hr_himpun').checked, salur: el('hr_salur').checked,
           terapkan: !!terapkan };
}

function hrPeriksa(){
  var host = el('hrHasil');
  host.innerHTML = BOXES_SPINNER;
  el('btnHapusRentang').classList.add('hidden');
  gas('apiHapusRentang')(TOKEN, hrParam(false)).then(function(d){
    window.__hrPratinjau = d;
    host.innerHTML = hrHasilHTML(d);
    if (d.totalBaris > 0) el('btnHapusRentang').classList.remove('hidden');
  }).catch(function(e){ host.innerHTML=''; handleErr(e); });
}

function hrKonfirmasi(){
  var d = window.__hrPratinjau;
  if (!d || !d.totalBaris) return;
  var rinci = [];
  if (d.himpun.jumlah) rinci.push('<b>'+rpCetak(d.himpun.jumlah)+'</b> penghimpunan (Rp '+rpCetak(d.himpun.nominal)+')');
  if (d.salur.jumlah)  rinci.push('<b>'+rpCetak(d.salur.jumlah)+'</b> pentasyarufan (Rp '+rpCetak(d.salur.nominal)+')');
  confirmDialog({
    title:'Hapus permanen?',
    message: rinci.join(' dan ') + ' pada rentang <b>'+tglIndo(d.dari)+'</b> sampai <b>'+tglIndo(d.sampai)+'</b> '
      + 'akan dihapus dan <b>tidak bisa dikembalikan</b>. Pastikan Anda sudah mengunduh cadangan.',
    okText:'Ya, hapus permanen', cancelText:'Batal', icon:SVG_ICONS.dlgHapus, danger:true
  }).then(function(setuju){ if (setuju) hrJalankan(); });
}

function hrJalankan(){
  var host = el('hrHasil');
  host.innerHTML = BOXES_SPINNER;
  gas('apiHapusRentang')(TOKEN, hrParam(true)).then(function(d){
    el('btnHapusRentang').classList.add('hidden');
    window.__hrPratinjau = null;
    host.innerHTML = '<div class="imp-note">Selesai. <b>'+rpCetak(d.terhapus)+'</b> baris dihapus '
      + '('+rpCetak(d.terhapusHimpun)+' penghimpunan, '+rpCetak(d.terhapusSalur)+' pentasyarufan). '
      + 'Tercatat di Log Aktivitas.</div>';
    toast(d.terhapus + ' baris dihapus');
    CACHE.dash = null;
  }).catch(function(e){ host.innerHTML=''; handleErr(e); });
}

function hrHasilHTML(d){
  if (!d.totalBaris){
    return '<div class="empty" style="padding:26px"><div class="big">'+SVG_ICONS.bsrBeres+'</div>'
      + 'Tidak ada data pada rentang '+tglIndo(d.dari)+' – '+tglIndo(d.sampai)+'. Tidak ada yang dihapus.</div>';
  }
  var h = '<div class="imp-note imp-warn">Akan dihapus: <b>'+rpCetak(d.totalBaris)+'</b> baris senilai <b>Rp '
    + rpCetak(d.totalNominal)+'</b> pada rentang '+tglIndo(d.dari)+' – '+tglIndo(d.sampai)+'. '
    + 'Belum ada yang dihapus — periksa rinciannya dulu.</div>';

  h += '<div class="table-wrap"><div style="overflow:auto"><table class="log-tabel"><thead><tr>'
    + '<th>Bulan</th><th class="r">Penghimpunan</th><th class="r">Nominal</th>'
    + '<th class="r">Pentasyarufan</th><th class="r">Nominal</th></tr></thead><tbody>';
  d.daftarBulan.forEach(function(b){
    h += '<tr><td>'+esc(namaBulanDari(b.bulan))+'</td>'
      + '<td class="r jnum">'+rpCetak(b.himpunJml)+'</td><td class="r jnum">'+rpCetak(b.himpunRp)+'</td>'
      + '<td class="r jnum">'+rpCetak(b.salurJml)+'</td><td class="r jnum">'+rpCetak(b.salurRp)+'</td></tr>';
  });
  h += '</tbody><tfoot><tr><td>Jumlah</td>'
    + '<td class="r jnum">'+rpCetak(d.himpun.jumlah)+'</td><td class="r jnum">'+rpCetak(d.himpun.nominal)+'</td>'
    + '<td class="r jnum">'+rpCetak(d.salur.jumlah)+'</td><td class="r jnum">'+rpCetak(d.salur.nominal)+'</td></tr></tfoot></table></div></div>';

  if (d.contoh && d.contoh.length){
    h += '<p class="muted" style="font-size:12px;margin:14px 0 6px">Contoh baris yang akan terhapus'
      + (d.totalBaris > d.contoh.length ? ' ('+d.contoh.length+' dari '+rpCetak(d.totalBaris)+')' : '')+':</p>';
    h += '<div class="table-wrap"><div style="overflow:auto"><table class="log-tabel"><thead><tr><th>Tanggal</th><th>Jenis</th><th>Nama</th><th>No. Bukti</th><th class="r">Jumlah</th></tr></thead><tbody>';
    d.contoh.forEach(function(c){
      h += '<tr><td>'+esc(tglIndo(c.tanggal))+'</td><td>'+esc(c.jenis)+'</td><td>'+esc(c.nama)+'</td>'
        + '<td>'+esc(c.bukti)+'</td><td class="r jnum">'+rpCetak(c.jumlah)+'</td></tr>';
    });
    h += '</tbody></table></div></div>';
  }
  return h;
}

function namaBulanDari(ym){
  var p = String(ym||'').split('-');
  var b = ['','Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  return (b[Number(p[1])] || ym) + ' ' + (p[0] || '');
}

function perbaikanPeriksa(){
  var host = el('perbaikanHasil');
  host.innerHTML = BOXES_SPINNER;
  el('btnTerapkanPerbaikan').classList.add('hidden');
  gas('apiPerbaikiDataLama')(TOKEN, false).then(function(d){
    window.__perbaikanPratinjau = d;
    host.innerHTML = perbaikanHTML(d);
    if (d.totalBerubah > 0) el('btnTerapkanPerbaikan').classList.remove('hidden');
  }).catch(function(e){ host.innerHTML=''; handleErr(e); });
}

function perbaikanTerapkan(){
  var jml = (window.__perbaikanPratinjau && window.__perbaikanPratinjau.totalBerubah) || 0;
  confirmDialog({
    title:'Terapkan Perbaikan?',
    message: (jml ? '<b>'+jml+' baris</b> akan disesuaikan seperti pada pratinjau. ' : '')
      + 'Nominal, tanggal, dan nama donatur tidak diubah.',
    okText:'Terapkan sekarang', cancelText:'Batal', icon:SVG_ICONS.dlgAlat
  }).then(function(setuju){
    if (!setuju) return;
    perbaikanJalankan();
  });
}

function perbaikanJalankan(){
  var host = el('perbaikanHasil');
  host.innerHTML = BOXES_SPINNER;
  gas('apiPerbaikiDataLama')(TOKEN, true).then(function(d){
    el('btnTerapkanPerbaikan').classList.add('hidden');
    host.innerHTML = '<div class="imp-note">Selesai. <b>'+d.totalBerubah+'</b> baris disesuaikan dari '+d.totalDiperiksa+' baris yang diperiksa. '
      + 'Perubahan ini tercatat di Log Aktivitas.</div>' + perbaikanHTML(d);
    toast(d.totalBerubah + ' baris diperbaiki');
  }).catch(function(e){ host.innerHTML=''; handleErr(e); });
}

function perbaikanHTML(d){
  if (!d.totalBerubah) {
    return '<div class="empty" style="padding:26px"><div class="big">'+SVG_ICONS.bsrBeres+'</div>'
      + 'Tidak ada yang perlu diperbaiki. '+d.totalDiperiksa+' baris sudah sesuai aturan.</div>';
  }
  var h = '<div class="imp-note">Ditemukan <b>'+d.totalBerubah+'</b> baris yang perlu disesuaikan dari '
    + d.totalDiperiksa+' baris: <b>'+d.pilarUbahTotal+'</b> pilar dan <b>'+d.layananLepasTotal+'</b> tautan layanan.'
    + (d.diterapkan ? '' : ' Belum ada yang disimpan — periksa dulu daftarnya di bawah.')
    + '</div>';

  function tabel(judul, rows, total, kolomDari){
    if (!rows.length) return '';
    var t = '<h4 style="margin:16px 0 8px;font-family:var(--head);font-size:13.5px">'+judul+' <span class="muted">('+total+')</span></h4>'
      + '<div class="table-wrap"><div style="overflow:auto;max-height:320px"><table class="log-tabel"><thead><tr>'
      + '<th>Tanggal</th><th>Donatur</th><th>'+kolomDari+'</th><th>Semula</th><th>Menjadi</th><th>Nominal</th>'
      + '</tr></thead><tbody>';
    rows.forEach(function(r){
      t += '<tr><td>'+esc(r.tanggal||'-')+'</td><td>'+esc(r.donatur||'-')+'</td>'
        + '<td class="muted">'+esc(r.program||'-')+'</td>'
        + '<td><span class="badge red">'+esc(r.dari)+'</span></td>'
        + '<td><span class="badge green">'+esc(r.jadi)+'</span></td>'
        + '<td style="text-align:right;white-space:nowrap">'+rp(r.jumlah)+'</td></tr>';
    });
    t += '</tbody></table></div></div>';
    if (total > rows.length) t += '<div class="muted" style="font-size:12px;margin-top:6px">…dan '+(total-rows.length)+' baris lain (semuanya tetap ikut diperbaiki).</div>';
    return t;
  }

  h += tabel('Pilar yang dibetulkan', d.pilarUbah, d.pilarUbahTotal, 'Peruntukan');
  h += tabel('Tautan layanan yang dilepas ke Penghimpunan Daerah', d.layananLepas, d.layananLepasTotal, 'Peruntukan');
  return h;
}

/* ================================================================
   LAPORAN HARIAN — tampilan & cetak
   Satu lembar pertanggungjawaban untuk satu tanggal: seluruh
   penerimaan dan penyaluran hari itu, lengkap dengan rekapitulasi
   dan kolom tanda tangan.
   ================================================================ */
var LH_DATA = null;

function tglIndo(t){
  try{
    var d = new Date(String(t).slice(0,10) + 'T00:00:00');
    /* new Date() pada nilai rusak TIDAK melempar error, jadi try/catch di
       sini tidak pernah terpicu untuk itu; toLocaleDateString pada Invalid
       Date mengembalikan string Inggris "Invalid Date" mentah-mentah. */
    if (isNaN(d.getTime())) return String(t || '-');
    return d.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  }catch(e){ return t; }
}
/* Pisahkan "Bank BPD DIY Syariah - 803211000510" menjadi nama bank dan
   nomor rekening. Pemisah diambil pada tanda hubung TERAKHIR, karena nama
   bank sendiri bisa mengandung tanda hubung ("BPD Infak Keman-daysia - 803...").
   Laporan harian menampilkan keduanya supaya rekening tujuan bisa dibaca
   lengkap, bukan cuma nama banknya (pemilik, 21 Oktober 2026). */
function lhPisahRekening(bank){
  var s = String(bank == null ? '' : bank).trim();
  if (!s) return { nama: '', nomor: '' };
  var i = s.lastIndexOf('-');
  if (i < 0) return { nama: s, nomor: '' };
  var nama = s.slice(0, i).trim();
  var nomor = s.slice(i + 1).trim();
  /* Nomor rekening tidak pernah mengandung tanda hubung. Kalau bagian kanannya
     bukan angka, tanda hubung itu bukan pemisah: nama banknya dipakai utuh. */
  if (!nama || !/^\d[\d .-]*$/.test(nomor)) return { nama: s, nomor: '' };
  return { nama: nama, nomor: nomor };
}
function jamIndo(){
  try{ return new Date().toLocaleString('id-ID',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}); }
  catch(e){ return ''; }
}

/* ============================================================
   SUSUN PENGHIMPUNAN CETAK HARIAN (KLL Multi-Pilar & Urutan Transfer)
   1. Multi-pilar KLL/ULL di tanggal dan kanal bayar yang sama dijadikan satu
      entri kuitansi agar mudah dibaca admin.
   2. Urutan rincian jenis dana: Zakat -> Infak Umum -> Infak Terikat.
   3. Urutan baris: Transfer Bank (non-tunai) di bagian teratas, Tunai di bawahnya.
   4. Bagi Hasil Bank dipisah ke bagian tersendiri (bukan di penghimpunan).
   ============================================================ */
function isBagiHasil(x){
  return /bagi hasil/i.test(String((x && x.subJenis) || ''))
    || /bagi hasil/i.test(String((x && x.jenisDana) || ''))
    || /bagi hasil/i.test(String((x && x.namaDonatur) || ''))
    || /bagi hasil/i.test(String((x && x.keterangan) || ''))
    || /bagi hasil/i.test(String((x && x.program) || ''));
}

function isKantorKll(x){
  var lay = String((x && x.layanan) || '').trim();
  var don = String((x && x.namaDonatur) || '').trim();
  var tip = String((x && x.tipeDonatur) || '').trim();
  return (lay && lay !== 'Penghimpunan Daerah')
    || /^(kll|ull)\b/i.test(don)
    || /^(kll|ull)\b/i.test(lay)
    || /kantor layanan|unit layanan/i.test(tip);
}

function prioritasJenisHarian(x){
  var j = String((x && x.jenisDana) || '').toLowerCase();
  var sub = String((x && x.subJenis) || '').toLowerCase();
  var pil = String((x && (x.pilar || x.program)) || '').toLowerCase();
  if (j.indexOf('zakat') >= 0 || sub.indexOf('zakat') >= 0) return 1;
  if (j.indexOf('infak') >= 0 || j.indexOf('infaq') >= 0 || j.indexOf('sedekah') >= 0) {
    if (sub.indexOf('terikat') >= 0 || pil) return 3;
    return 2;
  }
  if (sub.indexOf('terikat') >= 0 || pil) return 3;
  return 4;
}

function labelPilarHarian(x){
  var pil = String((x && (x.pilar || x.program)) || '').trim();
  var sub = String((x && x.subJenis) || '').trim();
  var jd = String((x && x.jenisDana) || '').trim();
  var pr = prioritasJenisHarian(x);
  if (pr === 1) {
    return (sub && sub.toLowerCase().indexOf('zakat') >= 0) ? sub : (jd || 'Zakat');
  }
  if (pr === 2) {
    return (sub && sub.toLowerCase().indexOf('infak') >= 0) ? sub : 'Infak Umum';
  }
  if (pr === 3) {
    if (pil) {
      if (sub && sub.toLowerCase().indexOf('terikat') >= 0) return sub + ' (' + pil + ')';
      return 'Infak Terikat (' + pil + ')';
    }
    return sub || jd || 'Infak Terikat';
  }
  return (sub && sub !== jd ? sub : jd) + (pil ? ' (' + pil + ')' : '');
}

function lhSusunHimpun(daftar){
  var kllGrup = {};
  var nonKll = [];

  (daftar || []).forEach(function(x){
    if (isBagiHasil(x)) return;
    if (isKantorKll(x)) {
      var namaKantor = (x.layanan && x.layanan !== 'Penghimpunan Daerah') ? x.layanan : x.namaDonatur;
      namaKantor = String(namaKantor || '').trim();
      var tgl = String(x.tanggal || '').slice(0, 10);
      var isTr = isTransferMethod(x.metode);
      var k = tgl + '|' + namaKantor.toLowerCase() + '|' + (isTr ? 'transfer' : 'tunai');
      if (!kllGrup[k]) {
        kllGrup[k] = {
          tanggal: tgl,
          namaDonatur: namaKantor,
          layanan: namaKantor,
          metode: x.metode,
          bank: x.bank,
          fundraising: x.fundraising,
          petugas: x.petugas,
          isTransfer: isTr,
          rawList: []
        };
      }
      kllGrup[k].rawList.push(x);
      if (!kllGrup[k].bank && x.bank) kllGrup[k].bank = x.bank;
    } else {
      nonKll.push(Object.assign({}, x, { isTransfer: isTransferMethod(x.metode) }));
    }
  });

  var out = [];

  Object.keys(kllGrup).forEach(function(k){
    var g = kllGrup[k];
    if (g.rawList.length === 1) {
      out.push(Object.assign({}, g.rawList[0], { isTransfer: g.isTransfer }));
      return;
    }

    var totalJumlah = 0;
    var kwList = [];
    var rinciMap = {};
    var rinciUrut = [];

    g.rawList.forEach(function(it){
      totalJumlah += (Number(it.jumlah) || 0);
      var kw = String(it.noKwitansi || '').trim();
      if (kw && kw !== '-' && kwList.indexOf(kw) < 0) kwList.push(kw);

      var lbl = labelPilarHarian(it);
      var pr = prioritasJenisHarian(it);
      if (!rinciMap[lbl]) {
        rinciMap[lbl] = { label: lbl, jumlah: 0, prioritas: pr, pilar: it.pilar, program: it.program };
        rinciUrut.push(rinciMap[lbl]);
      }
      rinciMap[lbl].jumlah += (Number(it.jumlah) || 0);
    });

    rinciUrut.sort(function(a, b){
      if (a.prioritas !== b.prioritas) return a.prioritas - b.prioritas;
      return a.label.localeCompare(b.label);
    });

    out.push({
      tanggal: g.tanggal,
      noKwitansi: kwList.length ? kwList.join(', ') : (g.rawList[0].noKwitansi || '-'),
      namaDonatur: g.namaDonatur,
      layanan: g.layanan,
      metode: g.metode,
      bank: g.bank,
      fundraising: g.fundraising,
      petugas: g.petugas,
      jumlah: totalJumlah,
      isTransfer: g.isTransfer,
      rincian: rinciUrut,
      jenisDana: g.rawList[0].jenisDana,
      subJenis: g.rawList[0].subJenis,
      pilar: g.rawList[0].pilar,
      program: g.rawList[0].program
    });
  });

  nonKll.forEach(function(x){
    out.push(x);
  });

  // Transfer teratas, tunai di bawahnya
  out.sort(function(a, b){
    var trA = a.isTransfer ? 1 : 2;
    var trB = b.isTransfer ? 1 : 2;
    if (trA !== trB) return trA - trB;
    var tA = a.tanggal || '', tB = b.tanggal || '';
    if (tA !== tB) return tA.localeCompare(tB);
    return String(a.noKwitansi || '').localeCompare(String(b.noKwitansi || ''));
  });

  return out;
}

function renderHarianForm(){
  var hariIni = today();
  var form = '<div class="fgrid">'
    + fld(3,'Tanggal Laporan','<input type="date" id="lh_tanggal" value="'+esc(LH_DATA?LH_DATA.tanggal:hariIni)+'">')
    + fld(9,'','<div class="muted" style="font-size:12.5px;padding-top:22px">Lembar rekap lengkap ukuran A4: rincian tiap transaksi penerimaan <b>dan</b> penyaluran, rekapitulasi per jenis dana, metode, kantor layanan, ashnaf, dan program, serta kolom tanda tangan. Untuk lembar serah terima kasir yang ringkas, buka tab <b>Formulir A2</b>.</div>')
    + '</div>';
  var acts = '<button class="btn" onclick="lhGeser(-1)">&laquo; Hari sebelumnya</button>'
    + '<button class="btn" onclick="lhGeser(1)">Hari berikutnya &raquo;</button>'
    + '<button class="btn btn-primary" onclick="loadHarian()">Tampilkan</button>';
  el('lapBody').innerHTML = lapPanel('Cetak Laporan Harian (Rekap Lengkap)',
      'Pilih tanggal, lihat rinciannya, lalu cetak atau simpan sebagai PDF ukuran A4.',
      form, acts)
    + '<div id="lhPreview" class="lap-result"></div>';
  if (LH_DATA) renderHarianPreview(LH_DATA);
}

function lhGeser(hari){
  var inp = el('lh_tanggal'); if (!inp) return;
  var d = new Date((inp.value || today()) + 'T00:00:00');
  d.setDate(d.getDate() + hari);
  var p2 = function(n){ return ('0'+n).slice(-2); };
  inp.value = d.getFullYear() + '-' + p2(d.getMonth()+1) + '-' + p2(d.getDate());
  var btn = document.querySelector('.datepicker-enhanced-btn span');
  if (btn && typeof formatIndoDate === 'function') btn.textContent = formatIndoDate(inp.value);
  loadHarian();
}

function loadHarian(){
  var tgl = el('lh_tanggal').value;
  if (!tgl) { toast('Pilih tanggal dulu', true); return; }
  el('lhPreview').innerHTML = BOXES_SPINNER;
  gas('apiLaporanHarian')(TOKEN, tgl).then(function(d){
    LH_DATA = d;
    renderHarianPreview(d);
  }).catch(function(e){ el('lhPreview').innerHTML=''; handleErr(e); });
}

function cetakHarian(){
  if (!LH_DATA) { toast('Tampilkan datanya dulu', true); return; }
  printDoc(buildHarianHTML(LH_DATA));
}

/* ---------------- pratinjau di layar ---------------- */

function lhRekapMini(judul, obj, warna){
  var keys = Object.keys(obj||{}).filter(function(k){ return (obj[k]||0) > 0; });
  if (!keys.length) return '';
  keys.sort(function(a,b){ return obj[b]-obj[a]; });
  return '<div class="lh-rekap"><div class="lh-rekap-t">'+esc(judul)+'</div>'
    + keys.map(function(k){
        return '<div class="lh-rekap-r"><span>'+esc(k)+'</span><b style="color:'+(warna||'var(--text)')+'">'+rp(obj[k])+'</b></div>';
      }).join('')
    + '</div>';
}

/* Satu garis angka, bukan tiga kartu terpisah: laporan ini dokumen kerja,
   bukan dasbor. Kartu stat-card di atasnya membuat bagian yang penting
   (daftar transaksinya) turun ke bawah. */
function lhRingkas(d){
  var r = d.ringkas || {};
  var bhTotal = r.bagiHasilTotal || 0;
  var bhCount = r.bagiHasilCount || 0;
  var b = function(l, v, n, warna){
    return '<div class="lh-angka"><div class="lh-angka-l">'+l+'</div>'
      + '<div class="lh-angka-v" style="color:'+warna+'">'+v+'</div>'
      + '<div class="lh-angka-s">'+n+'</div></div>';
  };
  return '<div class="lh-strip">'
    + b('Penghimpunan', rp(r.himpunTotal), (r.himpunCount||0)+' transaksi', 'var(--green)')
    + (bhTotal ? b('Bagi Hasil Bank', rp(bhTotal), bhCount+' transaksi', 'var(--green)') : '')
    + b('Pentasyarufan', rp(r.salurTotal), (r.salurCount||0)+' transaksi', 'var(--red)')
    + b('Selisih Hari Ini', rp(r.selisih), 'masuk dikurangi keluar', (r.selisih||0)>=0?'var(--green)':'var(--red)')
    + '</div>';
}

function renderHarianPreview(d){
  var r = d.ringkas || {};
  var listHimpun = lhSusunHimpun(d.himpun);
  var listBh = (d.bagiHasil && d.bagiHasil.length) ? d.bagiHasil : (d.himpun || []).filter(isBagiHasil);
  var totalHimpun = listHimpun.reduce(function(a, b){ return a + (Number(b.jumlah)||0); }, 0);
  var totalBh = listBh.reduce(function(a, b){ return a + (Number(b.jumlah)||0); }, 0);
  var totalMasuk = totalHimpun + totalBh;
  var selisih = totalMasuk - (r.salurTotal || 0);

  var b = function(l, v, n, warna){
    return '<div class="lh-angka"><div class="lh-angka-l">'+l+'</div>'
      + '<div class="lh-angka-v" style="color:'+warna+'">'+v+'</div>'
      + '<div class="lh-angka-s">'+n+'</div></div>';
  };

  var stripHTML = '<div class="lh-strip">'
    + b('Penghimpunan', rp(totalHimpun), listHimpun.length+' transaksi', 'var(--green)')
    + (totalBh ? b('Bagi Hasil Bank', rp(totalBh), listBh.length+' transaksi', 'var(--green)') : '')
    + b('Pentasyarufan', rp(r.salurTotal), (r.salurCount||(d.salur&&d.salur.length)||0)+' transaksi', 'var(--red)')
    + b('Selisih Hari Ini', rp(selisih), 'masuk dikurangi keluar', selisih>=0?'var(--green)':'var(--red)')
    + '</div>';

  var h = '<div class="card"><div class="lh-atas">'
    + '<div><h3>Laporan Harian</h3><div class="muted" style="font-size:13px">'+esc(tglIndo(d.tanggal))+'</div></div>'
    + '<button class="btn btn-primary btn-sm" onclick="cetakHarian()">'+SVG_ICONS.cetak+' Cetak / Simpan PDF</button>'
    + '</div>'
    + stripHTML;

  if (!listHimpun.length && !listBh.length && !(d.salur && d.salur.length)) {
    h += '<div class="empty" style="padding:30px"><div class="big">'+SVG_ICONS.bsrDokumen+'</div>Tidak ada transaksi pada tanggal ini.</div></div>';
    el('lhPreview').innerHTML = h;
    return;
  }

  if (listHimpun.length) {
    h += '<h4 class="lh-judul">Penghimpunan <span class="muted">('+listHimpun.length+' transaksi)</span></h4>'
      + '<div class="table-wrap"><div style="overflow:auto"><table class="log-tabel"><thead><tr>'
      + '<th>Donatur</th><th>Rekap</th><th>Jenis Dana</th><th>Metode</th><th>Petugas</th><th style="text-align:right">Jumlah</th>'
      + '</tr></thead><tbody>';
    listHimpun.forEach(function(x){
      var rek = lhPisahRekening(x.bank);
      var tdJenis = (x.rincian && x.rincian.length > 1)
        ? '<div class="lh-multi-pilar" style="line-height:1.45">' + x.rincian.map(function(r){
            return '<div style="font-size:12px">&bull; ' + esc(r.label) + ': <b>' + rp(r.jumlah) + '</b></div>';
          }).join('') + '</div>'
        : esc(x.jenisDana)+(x.subJenis&&x.subJenis!==x.jenisDana?' <span class="muted">'+esc(x.subJenis)+'</span>':'')
          +(x.pilar||x.program?' <span class="muted">'+esc(x.pilar||x.program)+'</span>':'');
      h += '<tr><td><b>'+esc(x.namaDonatur)+'</b></td>'
        + '<td class="muted">'+(x.layanan && x.layanan !== x.namaDonatur ? esc(x.layanan) : '')+'</td>'
        + '<td>'+tdJenis+'</td>'
        + '<td>'+esc(x.metode)+(rek.nama?'<div class="muted" style="font-size:11px">'+esc(rek.nama)+'</div>':'')
          +(rek.nomor?'<div class="muted" style="font-size:11px">Rek. '+esc(rek.nomor)+'</div>':'')+'</td>'
        + '<td class="muted">'+esc(x.petugas)+'</td>'
        + '<td style="text-align:right;font-weight:700;white-space:nowrap;color:var(--green)">'+rp(x.jumlah)+'</td></tr>';
    });
    h += '</tbody></table></div></div>'
      + '<div class="lh-rekap-grid">'
      + lhRekapMini('Per Jenis Dana', r.perJenis, 'var(--green)')
      + lhRekapMini('Per Metode', r.perMetode, 'var(--green)')
      + lhRekapMini('Per Kantor / Unit Layanan', r.perLayanan, 'var(--green)')
      + lhRekapMini('Per Fundraising', r.perFundraising, 'var(--green)')
      + '</div>';
  }

  if (listBh.length) {
    h += '<h4 class="lh-judul" style="margin-top:20px">Bagi Hasil Bank <span class="muted">('+listBh.length+' transaksi)</span></h4>'
      + '<div class="table-wrap"><div style="overflow:auto"><table class="log-tabel"><thead><tr>'
      + '<th>Keterangan / Rekening</th><th>Jenis Dana</th><th>Bank / Rekening</th><th>Petugas</th><th style="text-align:right">Jumlah</th>'
      + '</tr></thead><tbody>';
    listBh.forEach(function(x){
      var rek = lhPisahRekening(x.bank);
      h += '<tr><td><b>'+esc(x.namaDonatur || x.keterangan || 'Bagi Hasil Bank')+'</b>'
        + (x.keterangan && x.keterangan !== x.namaDonatur ? '<div class="muted" style="font-size:11px">'+esc(x.keterangan)+'</div>' : '')+'</td>'
        + '<td>'+esc(x.jenisDana)+(x.subJenis&&x.subJenis!==x.jenisDana?' <span class="muted">'+esc(x.subJenis)+'</span>':'')+'</td>'
        + '<td>'+esc(x.metode)+(rek.nama?'<div class="muted" style="font-size:11px">'+esc(rek.nama)+'</div>':'')
          +(rek.nomor?'<div class="muted" style="font-size:11px">Rek. '+esc(rek.nomor)+'</div>':'')+'</td>'
        + '<td class="muted">'+esc(x.petugas)+'</td>'
        + '<td style="text-align:right;font-weight:700;white-space:nowrap;color:var(--green)">'+rp(x.jumlah)+'</td></tr>';
    });
    h += '</tbody><tfoot><tr><td colspan="4" style="text-align:right;font-weight:700">Total Bagi Hasil</td>'
      + '<td style="text-align:right;font-weight:800;color:var(--green)">'+rp(totalBh)+'</td></tr></tfoot>'
      + '</table></div></div>';
  }

  if (d.salur.length) {
    h += '<h4 class="lh-judul">Pentasyarufan <span class="muted">('+d.salur.length+' transaksi)</span></h4>'
      + '<div class="table-wrap"><div style="overflow:auto"><table class="log-tabel"><thead><tr>'
      + '<th>No. Bukti</th><th>Penerima</th><th>Ashnaf</th><th>Program</th><th>Sumber</th><th>Petugas</th><th style="text-align:right">Jumlah</th>'
      + '</tr></thead><tbody>';
    d.salur.forEach(function(x){
      var rekS = lhPisahRekening(x.bank);
      h += '<tr><td>'+esc(x.noBukti)+'</td><td><b>'+esc(x.namaPenerima)+'</b></td>'
        + '<td>'+esc(x.ashnaf)+'</td><td class="muted">'+esc(x.program)+'</td>'
        + '<td>'+esc(x.sumberDana)+(rekS.nama?'<div class="muted" style="font-size:11px">'+esc(rekS.nama)+'</div>':'')
          +(rekS.nomor?'<div class="muted" style="font-size:11px">Rek. '+esc(rekS.nomor)+'</div>':'')+'</td>'
        + '<td class="muted">'+esc(x.petugas)+'</td>'
        + '<td style="text-align:right;font-weight:700;white-space:nowrap;color:var(--red)">'+rp(x.jumlah)+'</td></tr>';
    });
    h += '</tbody></table></div></div>'
      + '<div class="lh-rekap-grid">'
      + lhRekapMini('Per Ashnaf', r.perAshnaf, 'var(--red)')
      + lhRekapMini('Per Program', r.perProgram, 'var(--red)')
      + lhRekapMini('Per Sumber Dana', r.perSumber, 'var(--red)')
      + '</div>';
  }

  h += '</div>';
  el('lhPreview').innerHTML = h;
}

/* ---------------- dokumen cetak ---------------- */

function lhTabelCetak(judul, kolom, baris, total, warnaTotal){
  if (!baris.length) {
    return '<div class="sec"><div class="sec-h">'+judul+'</div>'
      + '<div class="kosong">Tidak ada transaksi pada bagian ini.</div></div>';
  }
  var h = '<div class="sec"><div class="sec-h">'+judul+' <span class="sec-n">'+baris.length+' transaksi</span></div>'
    + '<table class="tbl"><thead><tr><th class="no">No</th>'
    + kolom.map(function(k){ return '<th'+(k.kanan?' class="kanan"':'')+(k.lebar?' style="width:'+k.lebar+'"':'')+'>'+k.t+'</th>'; }).join('')
    + '</tr></thead><tbody>';
  baris.forEach(function(row, i){
    h += '<tr><td class="no">'+(i+1)+'</td>'
      + row.map(function(sel, j){ return '<td'+(kolom[j].kanan?' class="kanan nom"':'')+'>'+sel+'</td>'; }).join('')
      + '</tr>';
  });
  h += '</tbody><tfoot><tr><td colspan="'+kolom.length+'" class="kanan">JUMLAH</td>'
    + '<td class="kanan nom" style="color:'+warnaTotal+'">'+rpCetak(total)+'</td></tr></tfoot></table></div>';
  return h;
}

function rpCetak(n){ return (Number(n)||0).toLocaleString('id-ID'); }


/* ============================================================
   CETAK KWITANSI MASSAL (Laporan) — PDF A5 mendatar
   Semua kwitansi pada rentang tanggal/bulan dibuat dengan gambar kwitansi yang SAMA seperti di Penghimpunan
   (LZKwitansi.gambar), satu kwitansi satu halaman A5, lalu dirakit jadi berkas PDF oleh LZPdf (tanpa pustaka luar).
   ============================================================ */
var K_MODE = 'bulan';
var K_DATA = null;
var K_SIBUK = false;

function renderKwForm(){
  var now = new Date();
  var yopt='';for(var y=now.getFullYear()+1;y>=now.getFullYear()-3;y--)yopt+='<option '+(y===now.getFullYear()?'selected':'')+'>'+y+'</option>';
  var mopt='';for(var m=1;m<=12;m++)mopt+='<option value="'+m+'" '+((m-1)===now.getMonth()?'selected':'')+'>'+BULAN[m]+'</option>';
  var kDari = window.__kDari || rtIso(new Date(now.getFullYear(), now.getMonth(), 1));
  var kSampai = window.__kSampai || today();
  var pilihMode = '<div class="j-mode">'
    + '<button type="button" class="j-mode-btn'+(K_MODE==='bulan'?' on':'')+'" onclick="kwMode(\'bulan\')">Per Bulan</button>'
    + '<button type="button" class="j-mode-btn'+(K_MODE==='rentang'?' on':'')+'" onclick="kwMode(\'rentang\')">Rentang Tanggal</button>'
    + '</div>';
  var form = pilihMode + '<div class="fgrid">'
    + (K_MODE==='bulan'
        ? fld(3,'Bulan','<select id="k_bulan">'+mopt+'</select>') + fld(3,'Tahun','<select id="k_tahun">'+yopt+'</select>')
        : fld(6,'Rentang Tanggal', rentangHTML('k_rt', kDari, kSampai)))
    + '</div>';
  var acts = '<button class="btn btn-primary" onclick="kwTampilkan()">Tampilkan</button>';
  el('lapBody').innerHTML = lapPanel('Cetak Kwitansi',
      'Pilih bulan atau rentang tanggal. Semua kwitansi pada periode itu dibuat otomatis, satu kwitansi satu halaman A5 mendatar, dalam satu berkas PDF.',
      form, acts)
    + '<div id="kwHasil" class="lap-result"></div>';
  if (K_MODE==='rentang'){
    rentangPasang('k_rt', { dari:kDari, sampai:kSampai, onTerap:function(a,b){ window.__kDari=a; window.__kSampai=b; } });
  }
  if (K_DATA) kwTampilHasil(K_DATA);
}
function kwMode(m){ if (K_MODE===m) return; K_MODE=m; K_DATA=null; renderKwForm(); }

function kwRentang(){
  if (K_MODE==='rentang'){
    var v = rentangNilai('k_rt');
    if (!v.dari || !v.sampai) return null;
    window.__kDari=v.dari; window.__kSampai=v.sampai;
    return { dari:v.dari, sampai:v.sampai, nama:v.dari+'_sd_'+v.sampai };
  }
  var y = Number(el('k_tahun').value), m = Number(el('k_bulan').value);
  var p2 = function(n){ return ('0'+n).slice(-2); };
  var akhir = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { dari:y+'-'+p2(m)+'-01', sampai:y+'-'+p2(m)+'-'+p2(akhir), nama:y+'-'+p2(m) };
}

function kwTampilkan(){
  var r = kwRentang();
  if (!r){ toast('Lengkapi rentang tanggal', true); return; }
  el('kwHasil').innerHTML = BOXES_SPINNER;
  gas('apiKwitansiRentang')(TOKEN, r.dari, r.sampai).then(function(d){
    d.__nama = r.nama; d.__dari = r.dari; d.__sampai = r.sampai;
    K_DATA = d; kwTampilHasil(d);
  }).catch(function(e){ el('kwHasil').innerHTML=''; handleErr(e); });
}

function kwTampilHasil(d){
  var box = el('kwHasil'); if (!box) return;
  if (!d.rows.length){
    box.innerHTML = '<div class="card"><div class="empty" style="padding:30px"><div class="big">'+SVG_ICONS.bsrDokumen+'</div>Tidak ada penghimpunan pada periode ini, jadi tidak ada kwitansi yang bisa dicetak.</div></div>';
    return;
  }
  var h = '<div class="card"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:12px">'
    + '<div><h3>'+d.rows.length+' kwitansi siap dibuat</h3><div class="muted" style="font-size:13px">'+esc(tglIndo(d.__dari))+' s.d. '+esc(tglIndo(d.__sampai))+' &middot; total '+rp(d.rows.reduce(function(a,r){return a+(Number(r.jumlah)||0);},0))+'</div></div>'
    + '<div class="kw-aksi" id="kwAksi"><button class="btn" onclick="kwBuatPdf(\'buka\')">Buka / Cetak</button>'
    + '<button class="btn btn-primary" onclick="kwBuatPdf(\'unduh\')">Unduh PDF A5</button></div></div>';
  if (d.dipotong) h += '<div class="imp-note imp-warn" style="margin-bottom:12px">Ada '+d.total+' penghimpunan pada periode ini; yang dimuat baru '+d.batas+' pertama (urut tanggal). Pilih rentang yang lebih pendek untuk sisanya.</div>';
  h += '<div id="kwProg" class="kw-prog" hidden><div class="kw-prog-bar"><i id="kwProgI"></i></div><div class="muted" id="kwProgT" style="font-size:12.5px;margin-top:6px"></div></div>';
  h += '<div class="table-wrap"><div style="overflow:auto;max-height:340px"><table class="log-tabel"><thead><tr><th>No. Kwitansi</th><th>Tanggal</th><th>Donatur</th><th>Jenis Dana</th><th style="text-align:right">Jumlah</th></tr></thead><tbody>';
  d.rows.slice(0, 60).forEach(function(r){
    h += '<tr><td>'+esc(r.noKwitansi||'')+'</td><td class="muted">'+esc(String(r.tanggal||'').slice(0,10))+'</td><td><b>'+esc(r.namaDonatur||'')+'</b></td><td>'+esc(r.subJenis&&r.subJenis!==r.jenisDana?r.subJenis:(r.jenisDana||''))+'</td><td style="text-align:right;font-weight:700;white-space:nowrap">'+rp(r.jumlah)+'</td></tr>';
  });
  h += '</tbody></table></div></div>';
  if (d.rows.length > 60) h += '<div class="muted" style="font-size:12px;margin-top:8px">Menampilkan 60 baris pertama; semua '+d.rows.length+' kwitansi ikut dicetak.</div>';
  h += '</div>';
  box.innerHTML = h;
}

function kwProgres(i, n, teks){
  var p = el('kwProg'); if (!p) return;
  p.hidden = false;
  el('kwProgI').style.width = Math.round(i / n * 100) + '%';
  el('kwProgT').textContent = teks || ('Menyiapkan kwitansi ' + i + ' dari ' + n + '...');
}

/* Kanvas kwitansi dilukis di atas latar putih lalu dijadikan JPEG: JPEG tidak punya transparansi, tanpa ini bagian
   bening jadi hitam di PDF. */
function kwJpeg(canvas){
  var c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height;
  var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(canvas, 0, 0);
  return c.toDataURL('image/jpeg', 0.9);
}

function kwBuatPdf(cara){
  if (K_SIBUK) return;
  var d = K_DATA; if (!d || !d.rows.length){ toast('Tampilkan datanya dulu', true); return; }
  if (!window.LZKwitansi || !window.LZPdf){ toast('Pembuat PDF belum termuat, coba lagi sebentar', true); return; }
  K_SIBUK = true;
  var s = Object.assign({}, d.settings, { __linkDonatur: d.linkDonatur ? location.origin + d.linkDonatur : '' });
  var aksi = el('kwAksi'); if (aksi) aksi.querySelectorAll('button').forEach(function(b){ b.disabled = true; });
  /* Jendela dibuka SEKARANG (saat klik) supaya tidak diblokir pencegah popup; isinya diisi setelah PDF jadi. */
  var jendela = cara === 'buka' ? window.open('', '_blank') : null;
  var hasil = [], n = d.rows.length, i = 0;
  function selesaiGalat(e){
    K_SIBUK = false; if (aksi) aksi.querySelectorAll('button').forEach(function(b){ b.disabled = false; });
    if (jendela) { try{ jendela.close(); }catch(x){} }
    var p = el('kwProg'); if (p) p.hidden = true;
    handleErr(e);
  }
  function lanjut(){
    if (i >= n){
      kwProgres(n, n, 'Merakit PDF...');
      LZPdf.buat(hasil).then(function(blob){
        K_SIBUK = false; if (aksi) aksi.querySelectorAll('button').forEach(function(b){ b.disabled = false; });
        var url = URL.createObjectURL(blob);
        var nama = 'Kwitansi_' + d.__nama + '.pdf';
        kwProgres(n, n, n + ' kwitansi jadi (' + Math.round(blob.size / 1024) + ' KB).');
        if (jendela){ jendela.location.href = url; }
        else { var a = document.createElement('a'); a.href = url; a.download = nama; document.body.appendChild(a); a.click(); a.remove(); }
        setTimeout(function(){ URL.revokeObjectURL(url); }, 120000);
      }).catch(selesaiGalat);
      return;
    }
    var row = d.rows[i];
    var dk = Object.assign({}, row, { __verifikasi: window.location.host + '/public.html?kwitansi=' + encodeURIComponent(row.noKwitansi || row.id) });
    LZKwitansi.gambar(dk, s).then(function(cv){
      hasil.push(kwJpeg(cv)); i++;
      kwProgres(i, n);
      setTimeout(lanjut, 0);
    }).catch(selesaiGalat);
  }
  kwProgres(0, n);
  lanjut();
}

/* ============================================================
   CLOSING BULANAN — rekap bergaya "REKAP LAZISMU SE BANTUL"
   ============================================================ */
var CLOSING_DATA = null;
var CLOSING_FR = '';   // fundraiser yang sedang dirinci di blok hijau

/* Baris penghimpunan & penyaluran (urutan mengikuti foto). */
var CL_HIMPUN = [
  ['zakat', 'Zakat Mal'], ['infakTerikat', 'Infak Terikat'], ['infakUmum', 'Infak Umum'], ['amil', 'Amil'],
  ['bhZakat', 'Bagi hasil bank zakat'], ['bhInfakTerikat', 'Bagi hasil bank infak terikat'],
  ['bhInfak', 'Bagi hasil bank infak'], ['bhAmil', 'Bagi hasil amil'], ['lain', 'Lainnya']
];
var CL_SALUR = [
  ['zakat', 'Zakat'], ['infakTerikat', 'Infak Terikat'], ['infakUmum', 'Infak Umum'], ['amil', 'Amil'], ['lain', 'Lainnya']
];

function renderClosingForm(){
  var now = new Date();
  var yopt = ''; for (var y = now.getFullYear() + 1; y >= now.getFullYear() - 3; y--) yopt += '<option ' + (y === now.getFullYear() ? 'selected' : '') + '>' + y + '</option>';
  var mopt = ''; for (var m = 1; m <= 12; m++) mopt += '<option value="' + m + '" ' + ((m - 1) === now.getMonth() ? 'selected' : '') + '>' + BULAN[m] + '</option>';
  var form = '<div class="fgrid">'
    + fld(3, 'Bulan', '<select id="cl_bulan">' + mopt + '</select>')
    + fld(3, 'Tahun', '<select id="cl_tahun">' + yopt + '</select>')
    + '</div>';
  var acts = '<button class="btn btn-primary" onclick="loadClosing()">Tampilkan Closing</button>';
  el('lapBody').innerHTML = lapPanel('Closing Bulanan',
      'Rekap satu bulan: SE BANTUL (daerah + semua KLL/ULL) dan LAZISMU DAERAH (tanpa KLL/ULL), lengkap dengan rincian sumber/fundraising. Pilih bulan lalu tampilkan.',
      form, acts)
    + '<div id="closingPreview" class="lap-result"></div>';
}

function loadClosing(){
  var m = el('cl_bulan').value, y = el('cl_tahun').value;
  var bulan = y + '-' + ('0' + m).slice(-2);
  el('closingPreview').innerHTML = BOXES_SPINNER;
  gas('apiClosingBulanan')(TOKEN, bulan).then(function(d){
    CLOSING_DATA = d;
    CLOSING_FR = (d.detailKantor && d.detailKantor.fundraiser) || (d.daftarFundraiser[0] || '');
    renderClosingPreview(d);
  }).catch(function(e){ el('closingPreview').innerHTML = ''; handleErr(e); });
}

/* Satu blok dana (penghimpunan / penyaluran) sebagai tabel label→nilai. */
function clBlok(judul, peta, baris){
  var isHimpun = judul.toUpperCase().indexOf('HIMPUN') >= 0;
  var rows = baris.map(function(p){
    var v = Number((peta || {})[p[0]]) || 0;
    if (p[0] === 'lain' && v === 0) return '';
    var adaVal = v > 0;
    return '<tr class="' + (adaVal ? 'cl-row-ada' : 'cl-row-nol') + '">'
      + '<td class="cl-label' + (adaVal ? '' : ' muted') + '">' + esc(p[1]) + '</td>'
      + '<td class="cl-num ' + (adaVal ? 'cl-num-ada' : '') + '">'
      + (adaVal ? rpCetak(v) : '<span class="cl-nol">—</span>')
      + '</td></tr>';
  }).join('');
  return '<div class="cl-tbl-wrap">'
    + '<table class="cl-tbl"><thead><tr><th colspan="2" class="' + (isHimpun ? 'cl-th-himpun' : 'cl-th-salur') + '">'
    + '<span class="badge ' + (isHimpun ? 'green' : 'amber') + '" style="font-size:10px;margin-right:6px">●</span> '
    + esc(judul) + '</th></tr></thead>'
    + '<tbody>' + rows + '</tbody>'
    + '<tfoot class="' + (isHimpun ? 'cl-foot-himpun' : 'cl-foot-salur') + '"><tr>'
    + '<td>Total ' + esc(judul.toLowerCase()) + '</td><td class="cl-num cl-total-val">' + rpCetak((peta || {}).total) + '</td>'
    + '</tr></tfoot></table></div>';
}

function clPasangan(blokJudul, obj){
  return '<div class="cl-pair">'
    + clBlok('PENGHIMPUNAN', obj.penghimpunan, CL_HIMPUN)
    + clBlok('PENYALURAN', obj.penyaluran, CL_SALUR)
    + '</div>';
}

function renderClosingPreview(d){
  var h = '<div class="card cl-card">'
    + '<div class="cl-head">'
    + '<div><h3 style="margin:0">Closing Bulanan</h3><div class="muted" style="font-size:12.5px;margin-top:2px">Rekap ' + esc((SETTINGS.namaLembaga || 'LAZISMU').toUpperCase()) + ' — <b>' + esc(d.periode) + '</b></div></div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap">'
    + '  <button class="btn btn-ghost btn-sm" onclick="eksporClosingDonaturExcel()">Ekspor Excel Donatur &amp; FR</button>'
    + '  <button class="btn btn-ghost btn-sm" onclick="eksporClosingDonaturPdf()">'+SVG_ICONS.cetak+' Ekspor PDF Donatur &amp; FR</button>'
    + '  <button class="btn btn-primary btn-sm" onclick="cetakClosing()">'+SVG_ICONS.cetak+' Cetak Ringkasan Closing</button>'
    + '</div>'
    + '</div>';

  var selisihSeBantul = (d.seBantul.penghimpunan.total || 0) - (d.seBantul.penyaluran.total || 0);
  var selisihDaerah = (d.daerah.penghimpunan.total || 0) - (d.daerah.penyaluran.total || 0);
  var selisihKll = (d.kll.penghimpunan.total || 0) - (d.kll.penyaluran.total || 0);

  h += '<div class="cl-kpis">'
    + '  <div class="cl-kpi">'
    + '    <div class="cl-kpi-title">LAZISMU DAERAH <span class="cl-kpi-sub">(Kantor Daerah)</span></div>'
    + '    <div class="cl-kpi-stats">'
    + '      <div class="cl-kpi-stat himpun"><span class="muted">Penghimpunan</span><b>' + rpCetak(d.daerah.penghimpunan.total) + '</b></div>'
    + '      <div class="cl-kpi-stat salur"><span class="muted">Penyaluran</span><b>' + rpCetak(d.daerah.penyaluran.total) + '</b></div>'
    + '      <div class="cl-kpi-stat"><span class="muted">Surplus</span><b style="color:' + (selisihDaerah >= 0 ? 'var(--blue)' : 'var(--red)') + '">' + rpCetak(selisihDaerah) + '</b></div>'
    + '    </div>'
    + '  </div>'
    + '  <div class="cl-kpi">'
    + '    <div class="cl-kpi-title">SE BANTUL <span class="cl-kpi-sub">(Konsolidasi)</span></div>'
    + '    <div class="cl-kpi-stats">'
    + '      <div class="cl-kpi-stat himpun"><span class="muted">Penghimpunan</span><b>' + rpCetak(d.seBantul.penghimpunan.total) + '</b></div>'
    + '      <div class="cl-kpi-stat salur"><span class="muted">Penyaluran</span><b>' + rpCetak(d.seBantul.penyaluran.total) + '</b></div>'
    + '      <div class="cl-kpi-stat"><span class="muted">Surplus</span><b style="color:' + (selisihSeBantul >= 0 ? 'var(--blue)' : 'var(--red)') + '">' + rpCetak(selisihSeBantul) + '</b></div>'
    + '    </div>'
    + '  </div>'
    + '  <div class="cl-kpi">'
    + '    <div class="cl-kpi-title">KANTOR LAYANAN <span class="cl-kpi-sub">(KLL / ULL)</span></div>'
    + '    <div class="cl-kpi-stats">'
    + '      <div class="cl-kpi-stat himpun"><span class="muted">Penghimpunan</span><b>' + rpCetak(d.kll.penghimpunan.total) + '</b></div>'
    + '      <div class="cl-kpi-stat salur"><span class="muted">Penyaluran</span><b>' + rpCetak(d.kll.penyaluran.total) + '</b></div>'
    + '      <div class="cl-kpi-stat"><span class="muted">Surplus</span><b style="color:' + (selisihKll >= 0 ? 'var(--blue)' : 'var(--red)') + '">' + rpCetak(selisihKll) + '</b></div>'
    + '    </div>'
    + '  </div>'
    + '</div>';

  h += '<div class="cl-sec-title"><span>LAZISMU DAERAH</span> <span class="muted">(Penerimaan &amp; Penyaluran Kantor Daerah)</span></div>';
  h += clPasangan('DAERAH', d.daerah);

  h += '<div class="cl-sec-title"><span>SE BANTUL</span> <span class="muted">(Konsolidasi Seluruh Kabupaten)</span></div>';
  h += clPasangan('SE BANTUL', d.seBantul);

  h += '<div class="cl-sec-title"><span>KANTOR LAYANAN (KLL / ULL)</span> <span class="muted">(Selisih Konsolidasi - Daerah)</span></div>';
  h += clPasangan('KLL / ULL', d.kll);

  /* Detail Fundraising (oranye) + Detail per fundraiser (hijau) */
  h += '<div class="cl-detail">';
  h += '<div class="cl-box cl-orange"><div class="cl-box-h"><span>Detail Sumber / Fundraising</span></div>'
    + '<div class="cl-box-body">'
    + (d.detailFundraising.length
        ? d.detailFundraising.map(function(f){ return '<div class="cl-box-r"><span>' + esc(f.nama) + '</span><b>' + rpCetak(f.jumlah) + '</b></div>'; }).join('')
        : '<div class="muted" style="padding:10px 12px;font-size:12px">Belum ada data fundraising daerah.</div>')
    + '</div>'
    + '<div class="cl-box-r cl-box-tot"><span>TOTAL FUNDRAISING</span><b>' + rpCetak(d.totalFundraising) + '</b></div></div>';

  var frOpts = (d.daftarFundraiser || []).map(function(n){ return '<option value="' + esc(n) + '"' + (n === CLOSING_FR ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('');
  var dk = d.detailKantor || { rincian: [], total: 0 };
  h += '<div class="cl-box cl-green"><div class="cl-box-h"><span>Detail Peruntukan:</span> <select id="cl_frPilih" onchange="closingPilihFr()">' + frOpts + '</select></div>'
    + '<div id="cl_frRincian" class="cl-box-body">' + clRincianHTML(dk) + '</div></div>';
  h += '</div>';

  // Bagian Rincian Bulanan per Donatur & Fundraising
  var listDon = d.rincianDonatur || [];
  var frSet = {};
  listDon.forEach(function(r){ if(r.fundraising) frSet[r.fundraising] = 1; });
  var frListDon = Object.keys(frSet).sort();

  h += '<div class="cl-sec-title" style="margin-top:24px">'
    + '<span>RINCIAN BULANAN PER DONATUR &amp; FUNDRAISING <span class="muted">(' + listDon.length + ' transaksi)</span></span>'
    + '<div style="display:flex;gap:8px;align-items:center">'
    + '  <select id="cl_donFrFilter" style="height:28px;font-size:11.5px;padding:2px 8px;width:auto" onchange="filterClosingDonatur()">'
    + '    <option value="">Semua Fundraising (' + listDon.length + ')</option>'
    +      frListDon.map(function(fn){ return '<option value="' + esc(fn) + '">' + esc(fn) + '</option>'; }).join('')
    + '  </select>'
    + '  <button class="btn btn-xs btn-ghost" type="button" onclick="eksporClosingDonaturExcel()">Unduh Excel (.xlsx)</button>'
    + '  <button class="btn btn-xs btn-primary" type="button" onclick="eksporClosingDonaturPdf()">Cetak / PDF</button>'
    + '</div>'
    + '</div>';

  h += '<div id="cl_donaturTableHost">' + renderTabelClosingDonatur(listDon) + '</div>';

  h += '</div>';
  el('closingPreview').innerHTML = h;
}

function renderTabelClosingDonatur(rows){
  if (!rows || !rows.length) {
    return '<div class="muted" style="text-align:center;padding:20px;border:1px solid var(--border);border-radius:10px">Tidak ada rincian donatur untuk saringan ini.</div>';
  }
  var total = rows.reduce(function(a, b){ return a + (Number(b.jumlah) || 0); }, 0);
  var h = '<div class="cl-tbl-wrap" style="max-height:380px;overflow-y:auto">'
    + '<table class="cl-tbl" style="font-size:11.5px">'
    + '<thead style="position:sticky;top:0;z-index:2"><tr>'
    + '<th style="width:36px">No</th><th style="width:90px">Tanggal</th><th style="width:125px">No Kwitansi</th>'
    + '<th>Nama Donatur</th><th>Kantor / Wilayah</th><th>Jenis Dana &amp; Pilar</th><th>Fundraising</th><th style="text-align:right">Nominal (Rp)</th>'
    + '</tr></thead><tbody>';

  rows.slice(0, 300).forEach(function(r, idx){
    var jenisTeks = (r.subJenis || r.jenisDana || '') + (r.pilar ? ' · ' + r.pilar : '');
    h += '<tr>'
      + '<td>' + (idx + 1) + '</td>'
      + '<td style="white-space:nowrap">' + esc(r.tanggal) + '</td>'
      + '<td style="white-space:nowrap;font-family:monospace;font-size:11px">' + esc(r.noKwitansi || '-') + '</td>'
      + '<td><b>' + esc(r.namaDonatur) + '</b>' + (r.keterangan ? '<div class="muted" style="font-size:10.5px">' + esc(r.keterangan) + '</div>' : '') + '</td>'
      + '<td>' + esc(r.layanan || 'Daerah') + '</td>'
      + '<td>' + esc(jenisTeks) + '</td>'
      + '<td><span class="badge grey" style="font-size:10px">' + esc(r.fundraising) + '</span></td>'
      + '<td class="cl-num cl-num-ada">' + rpCetak(r.jumlah) + '</td>'
      + '</tr>';
  });
  if (rows.length > 300) {
    h += '<tr><td colspan="8" style="text-align:center;padding:8px" class="muted">... dan ' + (rows.length - 300) + ' transaksi lainnya (gunakan Ekspor Excel atau PDF untuk melihat semua ' + rows.length + ' baris)</td></tr>';
  }
  h += '</tbody><tfoot class="cl-foot-himpun"><tr>'
    + '<td colspan="7">TOTAL (' + rows.length + ' Transaksi)</td>'
    + '<td class="cl-num cl-total-val">' + rpCetak(total) + '</td>'
    + '</tr></tfoot></table></div>';
  return h;
}

function getFilteredClosingDonatur(){
  if (!CLOSING_DATA || !CLOSING_DATA.rincianDonatur) return [];
  var sel = el('cl_donFrFilter');
  var fr = sel ? sel.value : '';
  if (!fr) return CLOSING_DATA.rincianDonatur;
  return CLOSING_DATA.rincianDonatur.filter(function(r){ return r.fundraising === fr; });
}

function filterClosingDonatur(){
  var host = el('cl_donaturTableHost');
  if (host) host.innerHTML = renderTabelClosingDonatur(getFilteredClosingDonatur());
}

function eksporClosingDonaturExcel(){
  if (!CLOSING_DATA || !CLOSING_DATA.rincianDonatur) {
    return toast('Tampilkan data closing terlebih dahulu', true);
  }
  if (!window.XLSX) {
    return toast('Pustaka Excel belum termuat', true);
  }
  var rows = getFilteredClosingDonatur();
  var header = ['No', 'Tanggal', 'No Kwitansi', 'Nama Donatur', 'Tipe Donatur', 'Kantor / Wilayah', 'Jenis Dana', 'Sub Jenis', 'Pilar', 'Program', 'Metode', 'Bank', 'Fundraising', 'Keterangan', 'Nominal (Rp)'];
  var aoa = [header];
  rows.forEach(function(r, i){
    aoa.push([
      i + 1, r.tanggal, r.noKwitansi, r.namaDonatur, r.tipeDonatur, r.layanan,
      r.jenisDana, r.subJenis, r.pilar, r.program, r.metode, r.bank,
      r.fundraising, r.keterangan, Number(r.jumlah) || 0
    ]);
  });
  var wb = window.XLSX.utils.book_new();
  var ws = window.XLSX.utils.aoa_to_sheet(aoa);
  window.XLSX.utils.book_append_sheet(wb, ws, 'Rincian Donatur');
  var fn = 'Closing_Rincian_Donatur_' + (CLOSING_DATA.bulan || 'Bulanan') + '.xlsx';
  window.XLSX.writeFile(wb, fn);
  toast('Berkas Excel rincian donatur berhasil diunduh.');
}

function eksporClosingDonaturPdf(){
  if (!CLOSING_DATA || !CLOSING_DATA.rincianDonatur) {
    return toast('Tampilkan data closing terlebih dahulu', true);
  }
  var rows = getFilteredClosingDonatur();
  var sel = el('cl_donFrFilter');
  var frLabel = (sel && sel.value) ? ('FUNDRAISING: ' + sel.value.toUpperCase()) : 'SEMUA FUNDRAISING';
  var nm = (SETTINGS.namaLembaga || 'LAZISMU DAERAH BANTUL').toUpperCase();
  var total = rows.reduce(function(a, b){ return a + (Number(b.jumlah) || 0); }, 0);

  var trHtml = rows.map(function(r, i){
    var jenisTeks = (r.subJenis || r.jenisDana || '') + (r.pilar ? ' (' + r.pilar + ')' : '');
    return '<tr>'
      + '<td style="text-align:center">' + (i + 1) + '</td>'
      + '<td style="white-space:nowrap">' + esc(r.tanggal) + '</td>'
      + '<td style="white-space:nowrap">' + esc(r.noKwitansi || '-') + '</td>'
      + '<td><b>' + esc(r.namaDonatur) + '</b></td>'
      + '<td>' + esc(r.layanan || 'Daerah') + '</td>'
      + '<td>' + esc(jenisTeks) + '</td>'
      + '<td>' + esc(r.fundraising) + '</td>'
      + '<td>' + esc(r.keterangan || '-') + '</td>'
      + '<td class="n">' + rpCetak(r.jumlah) + '</td>'
      + '</tr>';
  }).join('');

  var doc = '<!doctype html><html><head><meta charset="utf-8"><title>Rincian Donatur Closing ' + esc(CLOSING_DATA.periode) + '</title><style>'
    + '@page{size:A4 landscape;margin:12mm}'
    + '*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#111;font-size:10.5px;margin:0}'
    + 'h1{font-size:14px;text-align:center;margin:0 0 3px}.sub{text-align:center;font-size:11px;color:#444;margin-bottom:12px;font-weight:bold}'
    + 'table{width:100%;border-collapse:collapse}'
    + 'th,td{border:1px solid #888;padding:4px 6px}'
    + 'thead th{background:#f0f0f0;font-size:10px;text-align:left;font-weight:bold}'
    + 'td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}'
    + 'tfoot td{background:#f7f7f7;font-weight:bold;border-top:2px solid #444}'
    + '</style></head><body>'
    + '<h1>RINCIAN PENERIMAAN PER DONATUR &amp; FUNDRAISING — ' + esc(nm) + '</h1>'
    + '<div class="sub">PERIODE CLOSING: ' + esc(CLOSING_DATA.periode.toUpperCase()) + ' &middot; ' + esc(frLabel) + '</div>'
    + '<table><thead><tr>'
    + '<th style="width:28px;text-align:center">No</th><th style="width:75px">Tanggal</th><th style="width:110px">No Kwitansi</th>'
    + '<th>Nama Donatur</th><th>Kantor / Wilayah</th><th>Jenis Dana &amp; Pilar</th><th>Fundraising</th><th>Keterangan</th><th style="text-align:right">Nominal (Rp)</th>'
    + '</tr></thead><tbody>'
    + (trHtml || '<tr><td colspan="9" style="text-align:center;padding:16px">Tidak ada data transaksi.</td></tr>')
    + '</tbody><tfoot><tr>'
    + '<td colspan="8">TOTAL (' + rows.length + ' Transaksi)</td>'
    + '<td class="n">' + rpCetak(total) + '</td>'
    + '</tr></tfoot></table>'
    + '<script>window.onload=function(){window.print();}<\/script>'
    + '</body></html>';

  printDoc(doc);
}

function clRincianHTML(dk){
  if (!dk || !dk.rincian || !dk.rincian.length)
    return '<div class="muted" style="padding:10px 12px;font-size:12px">Tidak ada rincian untuk sumber ini.</div>';
  return '<div class="cl-box-rows">'
    + dk.rincian.map(function(r){ return '<div class="cl-box-r"><span>' + esc(r.peruntukan) + '</span><b>' + rpCetak(r.jumlah) + '</b></div>'; }).join('')
    + '</div>'
    + '<div class="cl-box-r cl-box-tot"><span>JUMLAH</span><b>' + rpCetak(dk.total) + '</b></div>';
}

function closingPilihFr(){
  var nama = el('cl_frPilih').value;
  CLOSING_FR = nama;
  el('cl_frRincian').innerHTML = BOXES_SPINNER;
  gas('apiClosingRincianFundraiser')(TOKEN, CLOSING_DATA.bulan, nama).then(function(dk){
    el('cl_frRincian').innerHTML = clRincianHTML(dk);
  }).catch(handleErr);
}

function cetakClosing(){
  if (!CLOSING_DATA) { toast('Tampilkan datanya dulu', true); return; }
  printDoc(buildClosingHTML(CLOSING_DATA));
}

function buildClosingHTML(d){
  function blok(judul, peta, baris){
    var rows = baris.map(function(p){
      var v = Number((peta || {})[p[0]]) || 0;
      if (p[0] === 'lain' && v === 0) return '';
      return '<tr><td>' + esc(p[1]) + '</td><td class="n">' + rpCetak(v) + '</td></tr>';
    }).join('');
    return '<table class="t"><thead><tr><th colspan="2">' + esc(judul) + '</th></tr></thead><tbody>' + rows
      + '</tbody><tfoot><tr><td>Total</td><td class="n">' + rpCetak((peta || {}).total) + '</td></tr></tfoot></table>';
  }
  function pair(o){ return '<div class="pair">' + blok('PENGHIMPUNAN', o.penghimpunan, CL_HIMPUN) + blok('PENYALURAN', o.penyaluran, CL_SALUR) + '</div>'; }
  var dk = d.detailKantor || { rincian: [], total: 0 };
  var nm = (SETTINGS.namaLembaga || 'LAZISMU').toUpperCase();

  return '<!doctype html><html><head><meta charset="utf-8"><title>Closing ' + esc(d.periode) + '</title><style>'
    + '@page{size:A4 portrait;margin:14mm 12mm}'
    + '*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#111;font-size:11px;margin:0}'
    + 'h1{font-size:15px;text-align:center;margin:0 0 2px}.sub{text-align:center;font-size:11px;color:#444;margin-bottom:12px}'
    + '.sec{font-weight:bold;font-size:12px;background:#eee;padding:4px 8px;margin:12px 0 6px;border:1px solid #bbb}'
    + '.pair{display:flex;gap:10px}.pair>.t{flex:1}'
    + 'table.t{width:100%;border-collapse:collapse;margin-bottom:2px}'
    + '.t th,.t td{border:1px solid #999;padding:3px 7px}.t th{background:#f2f2f2;text-align:left;font-size:11px}'
    + '.t td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}'
    + '.t tfoot td{font-weight:bold;background:#f7f7f7}'
    + '.detail{display:flex;gap:10px;margin-top:12px}.box{flex:1;border:1px solid #999}'
    + '.box .bh{font-weight:bold;padding:4px 8px;border-bottom:1px solid #999}'
    + '.orange .bh{background:#f6d9b8}.green .bh{background:#cfe6cf}'
    + '.box .r{display:flex;justify-content:space-between;padding:3px 8px;border-bottom:1px solid #e5e5e5}'
    + '.box .r b{font-variant-numeric:tabular-nums}.box .tot{font-weight:bold;background:#fafafa;border-top:1px solid #999}'
    + '</style></head><body>'
    + '<h1>REKAP ' + esc(nm) + ' SE BANTUL BULAN ' + esc(d.periode.toUpperCase()) + '</h1>'
    + '<div class="sub">Ringkasan closing penghimpunan &amp; penyaluran</div>'
    + '<div class="sec">SE BANTUL — daerah + seluruh KLL/ULL</div>' + pair(d.seBantul)
    + '<div class="sec">LAZISMU DAERAH — tanpa KLL/ULL</div>' + pair(d.daerah)
    + '<div class="detail">'
    + '<div class="box orange"><div class="bh">Detail Sumber / Fundraising</div>'
    + d.detailFundraising.map(function(f){ return '<div class="r"><span>' + esc(f.nama) + '</span><b>' + rpCetak(f.jumlah) + '</b></div>'; }).join('')
    + '<div class="r tot"><span>JUMLAH</span><b>' + rpCetak(d.totalFundraising) + '</b></div></div>'
    + '<div class="box green"><div class="bh">Detail ' + esc(dk.fundraiser || 'Kantor') + '</div>'
    + (dk.rincian || []).map(function(r){ return '<div class="r"><span>' + esc(r.peruntukan) + '</span><b>' + rpCetak(r.jumlah) + '</b></div>'; }).join('')
    + '<div class="r tot"><span>JUMLAH</span><b>' + rpCetak(dk.total) + '</b></div></div>'
    + '</div>'
    + '<script>window.onload=function(){window.print();}<\/script>'
    + '</body></html>';
}

function lhRekapCetak(judul, obj){
  var keys = Object.keys(obj||{}).filter(function(k){ return (obj[k]||0) > 0; });
  if (!keys.length) return '';
  keys.sort(function(a,b){ return obj[b]-obj[a]; });
  return '<div class="rk"><div class="rk-h">'+esc(judul)+'</div>'
    + keys.map(function(k){
        return '<div class="rk-r"><span>'+esc(k)+'</span><b>'+rpCetak(obj[k])+'</b></div>';
      }).join('')
    + '</div>';
}

function buildHarianHTML(d){
  var s = d.settings || {};
  var r = d.ringkas || {};
  var logo = (s.logoData || s.logoUrl) ? '<img class="logo" src="'+esc(s.logoData||s.logoUrl)+'">' : '';
  var kontak = [s.alamat, s.telepon, s.email, s.website].filter(Boolean).map(esc).join(' &middot; ');

  var listHimpun = lhSusunHimpun(d.himpun);
  var listBh = (d.bagiHasil && d.bagiHasil.length) ? d.bagiHasil : (d.himpun || []).filter(isBagiHasil);
  var totalHimpun = listHimpun.reduce(function(a, b){ return a + (Number(b.jumlah)||0); }, 0);
  var totalBh = listBh.reduce(function(a, b){ return a + (Number(b.jumlah)||0); }, 0);
  var totalMasuk = totalHimpun + totalBh;
  var selisih = totalMasuk - (r.salurTotal || 0);

  var barisHimpun = listHimpun.map(function(x){
    /* Nama KLL/ULL memang sudah mengandung nama layanannya ("KLL Sanden"),
       jadi sub-layanan hanya ditampilkan bila beda dari nama donaturnya,
       supaya nama tidak muncul dua kali (seperti di PDF sebelumnya).
       "Transfer Bank"/"Tunai" diambil dari metode, jadi tidak perlu diulang
       sebagai sub; yang ditambahkan justru nomor rekening tujuan supaya
       datanya lengkap (pemilik, 21 Oktober 2026). */
    var subLay = (x.layanan && x.layanan !== 'Penghimpunan Daerah' && x.layanan !== x.namaDonatur)
      ? '<div class="sub">'+esc(x.layanan)+'</div>' : '';
    var rek = lhPisahRekening(x.bank);
    var tdJenis = (x.rincian && x.rincian.length > 1)
      ? x.rincian.map(function(r){
          return '<div class="sub-pilar">&bull; ' + esc(r.label) + ': <b>' + rpCetak(r.jumlah) + '</b></div>';
        }).join('')
      : esc(x.jenisDana) + (x.subJenis && x.subJenis !== x.jenisDana ? '<div class="sub">'+esc(x.subJenis)+'</div>' : '')
        + (x.pilar||x.program ? '<div class="sub">'+esc(x.pilar||x.program)+'</div>' : '');
    return [
      '<b>'+esc(x.namaDonatur)+'</b>' + subLay,
      tdJenis,
      esc(x.metode) + (rek.nama ? '<div class="sub">'+esc(rek.nama)+'</div>' : '')
        + (rek.nomor ? '<div class="sub">Rek. '+esc(rek.nomor)+'</div>' : ''),
      esc(x.fundraising||'-'),
      rpCetak(x.jumlah)
    ];
  });

  var barisBh = listBh.map(function(x){
    var rek = lhPisahRekening(x.bank);
    return [
      '<b>'+esc(x.namaDonatur || x.keterangan || 'Bagi Hasil Bank')+'</b>'
        + (x.keterangan && x.keterangan !== x.namaDonatur ? '<div class="sub">'+esc(x.keterangan)+'</div>' : ''),
      esc(x.jenisDana) + (x.subJenis && x.subJenis !== x.jenisDana ? '<div class="sub">'+esc(x.subJenis)+'</div>' : ''),
      esc(x.metode) + (rek.nama ? '<div class="sub">'+esc(rek.nama)+'</div>' : '')
        + (rek.nomor ? '<div class="sub">Rek. '+esc(rek.nomor)+'</div>' : ''),
      esc(x.fundraising||'-'),
      rpCetak(x.jumlah)
    ];
  });

  var barisSalur = (d.salur || []).map(function(x){
    var rekS = lhPisahRekening(x.bank);
    return [
      esc(x.noBukti),
      '<b>'+esc(x.namaPenerima)+'</b>' + (x.bentukBantuan ? '<div class="sub">'+esc(x.bentukBantuan)+'</div>' : ''),
      esc(x.ashnaf),
      esc(x.program),
      esc(x.sumberDana) + (x.metode ? '<div class="sub">'+esc(x.metode)+'</div>' : '')
        + (rekS.nama ? '<div class="sub">'+esc(rekS.nama)+'</div>' : '')
        + (rekS.nomor ? '<div class="sub">Rek. '+esc(rekS.nomor)+'</div>' : ''),
      rpCetak(x.jumlah)
    ];
  });

  var isi = ''
    + '<div class="kop">'
      + '<div class="kop-kiri">'+logo+'<div>'
        + '<div class="lembaga">'+esc(s.namaLembaga||'Lembaga Amil Zakat')+'</div>'
        + (kontak ? '<div class="kontak">'+kontak+'</div>' : '')
      + '</div></div>'
      + '<div class="kop-kanan">'
        + '<div class="judul">LAPORAN HARIAN</div>'
        + '<div class="judul2">Penghimpunan &amp; Pentasyarufan</div>'
        + '<div class="tgl">'+esc(tglIndo(d.tanggal))+'</div>'
      + '</div>'
    + '</div>'

    + '<div class="ring">'
      + '<div class="ring-k"><div class="ring-l">Total Penghimpunan</div><div class="ring-v hijau">'+rpCetak(totalHimpun)+'</div><div class="ring-s">'+listHimpun.length+' transaksi</div></div>'
      + (totalBh ? '<div class="ring-k"><div class="ring-l">Bagi Hasil Bank</div><div class="ring-v hijau">'+rpCetak(totalBh)+'</div><div class="ring-s">'+listBh.length+' transaksi</div></div>' : '')
      + '<div class="ring-k"><div class="ring-l">Total Pentasyarufan</div><div class="ring-v merah">'+rpCetak(r.salurTotal)+'</div><div class="ring-s">'+(r.salurCount||(d.salur&&d.salur.length)||0)+' transaksi</div></div>'
      + '<div class="ring-k"><div class="ring-l">Selisih Hari Ini</div><div class="ring-v '+(selisih>=0?'hijau':'merah')+'">'+rpCetak(selisih)+'</div><div class="ring-s">penerimaan &minus; penyaluran</div></div>'
    + '</div>'

    + '<div class="terbilang"><span>Terbilang penerimaan:</span> <i>'+esc(terbilang(totalMasuk))+' rupiah</i></div>'

    + lhTabelCetak('A. PENGHIMPUNAN',
        [{t:'Donatur',lebar:'28%'},{t:'Jenis Dana',lebar:'20%'},
         {t:'Metode',lebar:'18%'},{t:'Fundraising',lebar:'18%'},{t:'Jumlah (Rp)',kanan:true,lebar:'16%'}],
        barisHimpun, totalHimpun, '#127a4b')

    + (barisBh.length ? lhTabelCetak('B. BAGI HASIL BANK',
        [{t:'Keterangan / Rekening',lebar:'28%'},{t:'Jenis Dana',lebar:'20%'},
         {t:'Bank / Rekening',lebar:'18%'},{t:'Fundraising',lebar:'18%'},{t:'Jumlah (Rp)',kanan:true,lebar:'16%'}],
        barisBh, totalBh, '#127a4b') : '')

    + (listHimpun.length ? '<div class="rk-grid">'
        + lhRekapCetak('Rekap per Jenis Dana', r.perJenis)
        + lhRekapCetak('Rekap per Metode', r.perMetode)
        + lhRekapCetak('Rekap per Kantor / Unit Layanan', r.perLayanan)
      + '</div>' : '')

    + lhTabelCetak((barisBh.length ? 'C' : 'B') + '. PENTASYARUFAN',
        [{t:'No. Bukti',lebar:'17%'},{t:'Penerima',lebar:'24%'},{t:'Ashnaf',lebar:'13%'},
         {t:'Program',lebar:'17%'},{t:'Sumber Dana',lebar:'14%'},{t:'Jumlah (Rp)',kanan:true,lebar:'14%'}],
        barisSalur, r.salurTotal, '#b3282d')

    + (d.salur.length ? '<div class="rk-grid">'
        + lhRekapCetak('Rekap per Ashnaf', r.perAshnaf)
        + lhRekapCetak('Rekap per Program', r.perProgram)
        + lhRekapCetak('Rekap per Sumber Dana', r.perSumber)
      + '</div>' : '')

    + '<div class="ttd">'
      + '<div class="ttd-k"><div class="ttd-j">Disusun oleh,</div><div class="ttd-sp"></div><div class="ttd-n">Petugas Pencatat</div></div>'
      + '<div class="ttd-k"><div class="ttd-j">Diperiksa oleh,</div><div class="ttd-sp"></div><div class="ttd-n">Bendahara</div></div>'
      + '<div class="ttd-k"><div class="ttd-j">Mengetahui,</div><div class="ttd-sp"></div><div class="ttd-n">Pimpinan</div></div>'
    + '</div>'

    + '<div class="kaki">Dicetak dari '+esc(s.namaLembaga||'LAZ Digital')+' pada '+esc(jamIndo())
      + ' oleh <b>'+esc((ME&&ME.nama)||'-')+'</b>. Dokumen ini dihasilkan otomatis dari data yang tercatat pada sistem.</div>';

  return '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">'
    + '<title>Laporan Harian '+esc(d.tanggal)+'</title>'
    + '<style>'
    + '@page{size:A4 portrait;margin:14mm 12mm}'
    + '*{box-sizing:border-box;margin:0;padding:0}'
    + 'body{font-family:"Segoe UI",Arial,Helvetica,sans-serif;color:#1b1f24;background:#f2f3f5;font-size:10.5pt;line-height:1.45}'
    + '.lembar{max-width:210mm;margin:14px auto;background:#fff;padding:8mm 8mm;box-shadow:0 2px 18px rgba(0,0,0,.12)}'

    + '.kop{display:flex;justify-content:space-between;align-items:flex-start;gap:18px;'
      + 'border-bottom:1.5pt solid #1b1f24;padding-bottom:12px;margin-bottom:16px}'
    + '.kop-kiri{display:flex;gap:11px;align-items:flex-start}'
    + '.logo{height:44px;width:auto;object-fit:contain}'
    + '.lembaga{font-size:14pt;font-weight:800;letter-spacing:-.2px;line-height:1.15}'
    + '.kontak{font-size:8pt;color:#5b6470;margin-top:3px;max-width:78mm;line-height:1.4}'
    + '.kop-kanan{text-align:right;white-space:nowrap}'
    + '.judul{font-size:12.5pt;font-weight:800;letter-spacing:1.1px}'
    + '.judul2{font-size:8.5pt;color:#5b6470;margin-top:1px}'
    + '.tgl{font-size:9.5pt;font-weight:600;margin-top:5px}'

    + '.ring{display:flex;gap:0;margin-bottom:12px;border-bottom:1pt solid #e6e8ec;padding-bottom:10px}'
    + '.ring-k{flex:1;border:none;padding:0 12px;background:transparent}'
    + '.ring-k + .ring-k{border-left:0.6pt solid #e6e8ec}'
    + '.ring-l{font-size:8pt;color:#5b6470;font-weight:600;text-transform:uppercase;letter-spacing:.4px}'
    + '.ring-v{font-size:13.5pt;font-weight:800;margin-top:2px}'
    + '.ring-s{font-size:7.8pt;color:#7a828c;margin-top:1px}'
    + '.hijau{color:#127a4b}.merah{color:#b3282d}'

    + '.terbilang{font-size:9pt;color:#3d444d;margin-bottom:14px;padding:6px 0;'
      + 'border-top:0.6pt solid #e6e8ec;border-bottom:0.6pt solid #e6e8ec}'
    + '.terbilang span{color:#7a828c}'

    + '.sec{margin-bottom:6px;break-inside:auto}'
    + '.sec-h{font-size:10pt;font-weight:800;letter-spacing:.5px;padding:6px 0;'
      + 'border-bottom:1pt solid #1b1f24;color:#1b1f24;display:flex;justify-content:space-between;align-items:baseline}'
    + '.sec-n{font-weight:500;font-size:8.5pt;opacity:.8}'
    /* jangan memutus halaman tepat setelah judul bagian */
    + '.sec-h{break-after:avoid}'
    + '.kosong{border:1pt solid #d7dbe0;border-top:none;padding:14px;text-align:center;color:#7a828c;font-size:9pt;border-radius:0 0 4px 4px}'

    + 'table.tbl{width:100%;border-collapse:collapse;font-size:9.2pt;border:0.6pt solid #c9ced5;border-top:none}'
    + 'table.tbl th{border-bottom:1pt solid #1b1f24;padding:6px 7px;text-align:left;'
      + 'font-size:8pt;font-weight:700;text-transform:uppercase;letter-spacing:.3px}'
    + 'table.tbl td{border-bottom:0.5pt solid #e1e4e8;padding:4px 7px;vertical-align:top;word-break:break-word}'
    + 'table.tbl td.no,table.tbl th.no{width:22px;text-align:center;color:#7a828c}'
    + 'table.tbl .kanan{text-align:right}'
    + 'table.tbl .nom{font-variant-numeric:tabular-nums;white-space:nowrap}'
    + 'table.tbl .sub{font-size:7.8pt;color:#6b7480;margin-top:1px}'
    + 'table.tbl .sub-pilar{font-size:8pt;color:#1b1f24;line-height:1.35;margin-top:2px}'
    + 'table.tbl tfoot td{border-top:1.2pt solid #1b1f24;padding:7px;font-weight:800;font-size:10pt}'
    + 'table.tbl thead{display:table-header-group;break-after:avoid}'
    /* tfoot bawaannya diulang di tiap halaman; dijadikan baris biasa agar
       "JUMLAH" hanya muncul sekali di akhir tabel */
    + 'table.tbl tfoot{display:table-row-group}'
    + 'table.tbl tr{break-inside:avoid}'

    + '.rk-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 18px;margin:8px 0 12px;break-inside:avoid}'
    + '.rk{border-top:0.6pt solid #e6e8ec;padding:6px 0;break-inside:avoid}'
    + '.rk-h{font-size:8pt;font-weight:700;text-transform:uppercase;letter-spacing:.35px;color:#5b6470;'
      + 'margin-bottom:5px}'
    + '.rk-r{display:flex;justify-content:space-between;gap:10px;font-size:8.6pt;padding:2px 0}'
    + '.rk-r span{color:#3d444d}'
    + '.rk-r b{font-variant-numeric:tabular-nums;white-space:nowrap}'

    + '.ttd{display:flex;justify-content:space-between;gap:14px;margin-top:8px;break-inside:avoid}'
    + '.ttd-k{flex:1;text-align:center;font-size:9pt}'
    + '.ttd-j{color:#3d444d}'
    + '.ttd-sp{height:44px}'
    + '.ttd-n{border-top:0.8pt solid #1b1f24;padding-top:4px;font-weight:700}'

    + '.kaki{margin-top:18px;padding-top:8px;border-top:0.6pt solid #e6e8ec;'
      + 'font-size:7.8pt;color:#7a828c;line-height:1.5}'

    + '.bar{text-align:center;margin:16px 0 30px}'
    + '.bar button{font:inherit;font-weight:700;font-size:10pt;background:#1b1f24;color:#fff;border:none;'
      + 'padding:10px 24px;border-radius:999px;cursor:pointer}'
    + '.bar button:hover{background:#000}'

    + '@media print{body{background:#fff}.lembar{margin:0;box-shadow:none;padding:0;max-width:none}.bar{display:none}}'
    + '</style></head><body>'
    + '<div class="lembar">'+isi+'</div>'
    + '<div class="bar"><button onclick="window.print()">'+SVG_ICONS.cetak+' Cetak / Simpan PDF</button></div>'
    + '</body></html>';
}

/* ================================================================
   FORMULIR A2 — LAPORAN PENERIMAAN HARIAN
   ----------------------------------------------------------------
   Lembar kasir harian ukuran A5 melintang. Penerimaan dipisah hanya
   menjadi DONASI CASH dan DONASI BANK; di dalam masing-masing semua
   digabung per jenis dana — tidak dipecah lagi per KLL, ULL, atau
   daerah. Kolom denominasi bisa diisi otomatis (pecahan disusun dari
   total tunai) atau diisi sendiri oleh kasir.
   ================================================================ */
var A2_PECAHAN = [100000, 50000, 20000, 10000, 5000, 2000, 1000];
var A2_KOIN    = [1000, 500, 200, 100];
var A2_MODE    = 'otomatis';
var A2_MANUAL  = {};        // { 'p100000': 3, 'k500': 4, ... }
/* Formulir A2 punya datanya sendiri, terpisah dari tab Cetak Harian.
   Keduanya dokumen yang berbeda: Cetak Harian adalah lembar rekap lengkap
   (rincian transaksi, rekap per pilar/ashnaf/program, A4), sedangkan A2
   adalah lembar serah terima kasir yang ringkas (A5, hanya cash vs bank). */
var A2_DATA    = null;

function a2Kunci(nilai, koin){ return (koin ? 'k' : 'p') + nilai; }

/* Nama jenis dana disamakan dengan istilah pada formulir. */
function a2Label(jenis){
  var j = String(jenis || '').toLowerCase();
  if (j.indexOf('zakat') >= 0) return 'Zakat';
  if (j.indexOf('infak') >= 0 || j.indexOf('infaq') >= 0 || j.indexOf('sedekah') >= 0) return 'Infak Sedekah';
  if (j.indexOf('wakaf') >= 0) return 'Wakaf';
  if (j.indexOf('amil') >= 0) return 'Amil';
  if (j.indexOf('kurban') >= 0 || j.indexOf('qurban') >= 0) return 'Kurban';
  if (j.indexOf('fidyah') >= 0) return 'Fidyah';
  return jenis || 'Lainnya';
}
var A2_URUT = ['Zakat', 'Infak Sedekah', 'Wakaf', 'Kurban', 'Fidyah', 'Amil'];
var A2_PETUGAS = 'Lazismu Daerah Bantul';

/* Pisahkan penerimaan menjadi tunai dan bank, lalu gabungkan per jenis dana. */
function a2Kelompok(rows){
  var tunai = {}, bank = {};
  (rows || []).forEach(function(x){
    var label = a2Label(x.jenisDana);
    var kotak = isTransferMethod(x.metode) ? bank : tunai;
    kotak[label] = (kotak[label] || 0) + (Number(x.jumlah) || 0);
  });
  /* Kolom Petugas diisi nama lembaga, bukan nama fundraising atau akun pencatat
     (pemilik, 21 Oktober 2026). Lembar serah terima kasir ini milik lembaga, dan
     nama penggalang yang panjang membuat baris membungkus sampai A5 pecah. */
  function jadikan(kotak){
    return Object.keys(kotak).sort(function(a,b){
      var ia = A2_URUT.indexOf(a), ib = A2_URUT.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
    }).map(function(k){
      return { label: k, jumlah: kotak[k], petugas: A2_PETUGAS };
    });
  }
  var barisT = jadikan(tunai), barisB = jadikan(bank);
  var totalT = barisT.reduce(function(a,b){ return a + b.jumlah; }, 0);
  var totalB = barisB.reduce(function(a,b){ return a + b.jumlah; }, 0);
  return { tunai: barisT, bank: barisB, totalTunai: totalT, totalBank: totalB, total: totalT + totalB };
}

/* Pecahan disusun ACAK oleh js/lz-denominasi.js (lintas semua nominal kertas, koin 200/100 untuk ratusan, koin 500 atau
   1.000 untuk kelipatan 1.000). Hasilnya disimpan per total supaya pratinjau, kotak pemeriksa, dan cetakan memakai
   susunan yang SAMA; susunan baru hanya lahir saat totalnya berubah atau tombol "Acak ulang" ditekan. */
var A2_ACAK = null;   /* { total, nilai } */
function a2Otomatis(total){
  total = Math.max(0, Math.round(Number(total) || 0));
  if (!A2_ACAK || A2_ACAK.total !== total) A2_ACAK = { total: total, nilai: window.LZDenominasi.acak(total) };
  return A2_ACAK.nilai;
}
function a2AcakUlang(){ A2_ACAK = null; a2Refresh(); }

function a2Nilai(){
  if (A2_MODE === 'otomatis') return a2Otomatis(a2Kelompok(A2_DATA ? A2_DATA.himpun : []).totalTunai);
  var h = { sisa: 0 };
  A2_PECAHAN.forEach(function(p){ h[a2Kunci(p,false)] = Number(A2_MANUAL[a2Kunci(p,false)]) || 0; });
  A2_KOIN.forEach(function(p){ h[a2Kunci(p,true)] = Number(A2_MANUAL[a2Kunci(p,true)]) || 0; });
  return h;
}

function a2TotalDenominasi(nilai){
  var t = 0;
  A2_PECAHAN.forEach(function(p){ t += (nilai[a2Kunci(p,false)] || 0) * p; });
  A2_KOIN.forEach(function(p){ t += (nilai[a2Kunci(p,true)] || 0) * p; });
  return t;
}

/* ---------------- panel di layar ---------------- */

function a2Panel(){
  var g = a2Kelompok(A2_DATA ? A2_DATA.himpun : []);
  var nilai = a2Nilai();
  var totalDen = a2TotalDenominasi(nilai);
  var selisih = totalDen - g.totalTunai;

  var s = (typeof SETTINGS === 'object' && SETTINGS) ? SETTINGS : {};
  var baris = function(p, koin){
    var k = a2Kunci(p, koin);
    var v = nilai[k] || 0;
    return '<div class="a2-den-r">'
      + '<span>' + p.toLocaleString('id-ID') + '</span>'
      + (A2_MODE === 'otomatis'
          ? '<b>' + (v || '') + '</b>'
          : '<input type="number" min="0" step="1" value="' + (A2_MANUAL[k] || '') + '" data-den="' + k + '" oninput="a2Isi(this)">')
      + '</div>';
  };

  var periodeTeksHeader = A2_DATA ? (A2_DATA.tanggalSampai ? (tglIndo(A2_DATA.tanggal) + ' s/d ' + tglIndo(A2_DATA.tanggalSampai)) : tglIndo(A2_DATA.tanggal)) : '';
  var h = '<div class="card" id="a2Card">'
    + '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:6px">'
      + '<div><h3>Pratinjau Formulir A1, A2 &amp; A3 (A5)</h3>'
      + '<div class="muted" style="font-size:13px">'+esc(periodeTeksHeader)+'</div></div>'
      + '<div style="display:flex;gap:6px;flex-wrap:wrap">'
      + '  <button class="btn btn-ghost btn-sm" onclick="cetakA1Kosong()">'+SVG_ICONS.cetak+' Cetak A1 (Kosong)</button>'
      + '  <button class="btn btn-primary btn-sm" onclick="cetakA2()">'+SVG_ICONS.cetak+' Cetak Formulir A2</button>'
      + '  <button class="btn btn-primary btn-sm" style="background:#15803d;border-color:#15803d" onclick="cetakA3()">'+SVG_ICONS.cetak+' Cetak Formulir A3</button>'
      + '</div>'
    + '</div>';

  h += '<div class="a2-grid">';

  /* --- ringkas isi formulir --- */
  h += '<div class="a2-kolom">'
    + '<div class="a2-sub">Isi formulir</div>'
    + '<table class="log-tabel"><thead><tr><th>Bagian</th><th>Keterangan</th><th>Petugas</th><th style="text-align:right">Jumlah</th></tr></thead><tbody>';
  function blokBaris(judul, arr, total){
    if (!arr.length) {
      h += '<tr><td><b>' + judul + '</b></td><td colspan="3" class="muted">Tidak ada penerimaan</td></tr>';
      return;
    }
    arr.forEach(function(b, i){
      h += '<tr>' + (i === 0 ? '<td rowspan="' + (arr.length + 1) + '"><b>' + judul + '</b></td>' : '')
        + '<td>' + esc(b.label) + '</td><td class="muted">' + esc(b.petugas || '-') + '</td>'
        + '<td style="text-align:right;font-weight:700;white-space:nowrap">' + rp(b.jumlah) + '</td></tr>';
    });
    h += '<tr><td colspan="2" style="text-align:right;font-weight:700">Total</td>'
      + '<td style="text-align:right;font-weight:800;white-space:nowrap">' + rp(total) + '</td></tr>';
  }
  blokBaris('Donasi Cash', g.tunai, g.totalTunai);
  blokBaris('Donasi Bank', g.bank, g.totalBank);
  h += '<tr><td colspan="3" style="text-align:right;font-weight:800">JUMLAH</td>'
    + '<td style="text-align:right;font-weight:800;color:var(--accent-d);white-space:nowrap">' + rp(g.total) + '</td></tr>'
    + '</tbody></table></div>';

  /* --- denominasi --- */
  h += '<div class="a2-kolom">'
    + '<div class="a2-sub">Denominasi tunai</div>'
    + '<div class="a2-mode">'
      + '<label class="a2-pil' + (A2_MODE === 'otomatis' ? ' on' : '') + '"><input type="radio" name="a2mode" ' + (A2_MODE === 'otomatis' ? 'checked' : '') + ' onchange="a2Mode(\'otomatis\')"> Otomatis</label>'
      + '<label class="a2-pil' + (A2_MODE === 'manual' ? ' on' : '') + '"><input type="radio" name="a2mode" ' + (A2_MODE === 'manual' ? 'checked' : '') + ' onchange="a2Mode(\'manual\')"> Manual</label>'
    + '</div>'
    + '<div class="muted" style="font-size:11.5px;margin-bottom:9px">'
      + (A2_MODE === 'otomatis'
          ? 'Pecahan disusun acak dari total tunai ' + rp(g.totalTunai) + '. <a href="#" class="a2-acak" onclick="a2AcakUlang();return false">Acak ulang</a>'
          : 'Isi sendiri jumlah tiap pecahan. Dikosongkan pun boleh — kolomnya akan dicetak kosong untuk diisi tangan.')
    + '</div>'
    + '<div class="a2-den"><div class="a2-den-h">Pecahan Kertas</div>'
    + A2_PECAHAN.map(function(p){ return baris(p, false); }).join('')
    + '<div class="a2-den-h">Koin</div>'
    + A2_KOIN.map(function(p){ return baris(p, true); }).join('')
    + '</div>';

  h += '<div class="a2-cek' + (selisih === 0 ? ' pas' : ' beda') + '">'
    + 'Total denominasi <b>' + rp(totalDen) + '</b>'
    + (selisih === 0
        ? ' — sama dengan penerimaan tunai.'
        : (' — ' + (selisih > 0 ? 'lebih' : 'kurang') + ' <b>' + rp(Math.abs(selisih)) + '</b> dari penerimaan tunai ' + rp(g.totalTunai) + '.'))
    + (nilai.sisa ? ' Sisa ' + rp(nilai.sisa) + ' tidak terwakili pecahan.' : '')
    + '</div>';

  h += '</div>';   /* kolom denominasi */

  /* --- identitas penanda tangan --- */
  var valLembar = (A2_DATA && A2_DATA.ringkas && (A2_DATA.ringkas.kuitansiCount !== undefined ? A2_DATA.ringkas.kuitansiCount : A2_DATA.ringkas.himpunCount)) || 0;
  h += '<div class="a2-kolom">'
    + '<div class="a2-sub">Tanda tangan &amp; identitas</div>'
    + '<div class="fgrid">'
      + fld(12,'Tempat','<input id="a2_kota" value="'+esc(s.formA2Kota||'Kabupaten Bantul')+'" placeholder="cth: Kabupaten Bantul" onchange="a2SimpanTtd()" maxlength="80">')
      + fld(12,'Nama Kasir (A1 &amp; A2)','<input id="a2_kasir" value="'+esc(s.formA2Kasir||'')+'" placeholder="nama kasir" onchange="a2SimpanTtd()" maxlength="80">')
      + fld(12,'Nama Bagian Keuangan (A2 &amp; A3)','<input id="a2_keuangan" value="'+esc(s.formA2Keuangan||'')+'" placeholder="nama bagian keuangan" onchange="a2SimpanTtd()" maxlength="80">')
      + fld(12,'Nama Penyusun (Manager Fundraising - A3)','<input id="a2_a3_penyusun" value="'+esc(s.formA3Penyusun||'Serli Monicawati')+'" placeholder="nama penyusun" onchange="a2SimpanTtd()" maxlength="80">')
      + fld(12,'Nama Menyetujui (Direktur - A3)','<input id="a2_a3_menyetujui" value="'+esc(s.formA3Menyetujui||'Zainal Arifin')+'" placeholder="nama direktur" onchange="a2SimpanTtd()" maxlength="80">')
      + fld(12,'Jumlah lembar kuitansi (otomatis KLL gabung 1)','<input type="number" min="0" id="a2_lembar" value="'+valLembar+'">')
    + '</div>'
    + '<div id="a2_ttd_status" class="a2-ttd-status" role="status" aria-live="polite">'
      + (s.formA2Kota||s.formA2Kasir||s.formA2Keuangan ? 'Tersimpan. Dipakai di setiap cetak sampai Anda menggantinya.' : 'Cukup diisi sekali. Tersimpan otomatis dan dipakai di setiap cetak.')
    + '</div>'
    + '</div>';

  h += '</div></div>';
  return h;
}

/* ---------------- tab Formulir ---------------- */

function renderA2Form(){
  var tglAwal = A2_DATA ? A2_DATA.tanggal : today();
  var tglAkhir = (A2_DATA && A2_DATA.tanggalSampai) ? A2_DATA.tanggalSampai : tglAwal;
  var form = '<div class="fgrid">'
    + fld(6,'Rentang Tanggal', rentangHTML('a2_rt', tglAwal, tglAkhir, { kosong: 'Pilih rentang tanggal' }))
    + fld(6,'','<div class="muted" style="font-size:12.5px;padding-top:22px">Klik pertama untuk tanggal awal, klik kedua untuk tanggal akhir. Cetak Formulir A1 (kosong), A2, atau A3 (A5).</div>')
    + '</div>';
  var acts = '<button class="btn" onclick="a2Geser(-1)">&laquo; Hari sebelumnya</button>'
    + '<button class="btn" onclick="a2Geser(1)">Hari berikutnya &raquo;</button>'
    + '<button class="btn btn-primary" onclick="loadA2()">Tampilkan Data</button>'
    + '<button class="btn btn-ghost" onclick="cetakA1Kosong()" title="Cetak formulir A1 kosong tanpa data">'+SVG_ICONS.cetak+' Cetak A1 Kosong</button>';
  el('lapBody').innerHTML = lapPanel('Formulir A1, A2 &amp; A3 — Laporan Penerimaan A5',
      'Format resmi A5 standar Lazismu. A1 untuk form fisik kosong, A2 untuk serah terima kasir harian/rentang tanggal, dan A3 untuk laporan tutup hari dengan pengesahan berjenjang.',
      form, acts)
    + '<div id="a2Host" class="lap-result"></div>';

  rentangPasang('a2_rt', {
    dari: tglAwal,
    sampai: tglAkhir,
    onTerap: function(dari, sampai){
      loadA2(dari, sampai);
    }
  });

  if (A2_DATA) el('a2Host').innerHTML = a2Panel();
}

function a2Geser(hari){
  var rn = rentangNilai('a2_rt');
  var refTgl = rn.dari || today();
  var d = new Date(refTgl + 'T00:00:00');
  d.setDate(d.getDate() + hari);
  var p2 = function(n){ return ('0'+n).slice(-2); };
  var tglBaru = d.getFullYear() + '-' + p2(d.getMonth()+1) + '-' + p2(d.getDate());
  rentangPasang('a2_rt', {
    dari: tglBaru,
    sampai: tglBaru,
    onTerap: function(dari, sampai){ loadA2(dari, sampai); }
  });
  loadA2(tglBaru, tglBaru);
}

function loadA2(dariExplicit, sampaiExplicit){
  var rn = rentangNilai('a2_rt');
  var tgl = dariExplicit || rn.dari || (A2_DATA && A2_DATA.tanggal) || today();
  var tglSampai = sampaiExplicit || rn.sampai || tgl;
  if (!tgl) { toast('Pilih tanggal dulu', true); return; }
  el('a2Host').innerHTML = BOXES_SPINNER;
  gas('apiLaporanHarian')(TOKEN, tgl, tglSampai).then(function(d){
    A2_DATA = d;
    el('a2Host').innerHTML = a2Panel();
    if (typeof runEnhancers === 'function') runEnhancers();
  }).catch(function(e){ el('a2Host').innerHTML=''; handleErr(e); });
}

function a2Mode(m){
  A2_MODE = m;
  a2Refresh();
}
function a2Isi(inp){
  var k = inp.getAttribute('data-den');
  var v = parseInt(inp.value, 10);
  if (isFinite(v) && v > 0) A2_MANUAL[k] = v; else delete A2_MANUAL[k];
  /* hanya kotak pemeriksaan yang perlu disegarkan, supaya fokus ketikan tidak lompat */
  var cek = document.querySelector('.a2-cek');
  if (!cek) return;
  var g = a2Kelompok(A2_DATA ? A2_DATA.himpun : []);
  var totalDen = a2TotalDenominasi(a2Nilai());
  var selisih = totalDen - g.totalTunai;
  cek.className = 'a2-cek ' + (selisih === 0 ? 'pas' : 'beda');
  cek.innerHTML = 'Total denominasi <b>' + rp(totalDen) + '</b>'
    + (selisih === 0 ? ' — sama dengan penerimaan tunai.'
       : (' — ' + (selisih > 0 ? 'lebih' : 'kurang') + ' <b>' + rp(Math.abs(selisih)) + '</b> dari penerimaan tunai ' + rp(g.totalTunai) + '.'));
}
function a2Refresh(){
  var host = el('a2Host');
  if (host) { host.innerHTML = a2Panel(); if (typeof runEnhancers === 'function') runEnhancers(); }
}

/* ---------------- dokumen cetak A5 ---------------- */

function cetakA2(){
  if (!A2_DATA) { toast('Tampilkan datanya dulu', true); return; }
  var kota = (el('a2_kota')||{}).value || '';
  var kasir = (el('a2_kasir')||{}).value || '';
  var keuangan = (el('a2_keuangan')||{}).value || '';
  var lembar = (el('a2_lembar')||{}).value || '';
  printDoc(buildA2HTML(A2_DATA, {kota:kota, kasir:kasir, keuangan:keuangan, lembar:lembar}));
  /* Penyimpanan bawaan sudah terjadi saat isian diubah (a2SimpanTtd), jadi
     mencetak tidak lagi menyimpan apa pun. */
}

/* Simpan tempat, kasir, dan keuangan begitu salah satunya diubah. Memakai api
   khusus (izin Laporan > ubah), bukan apiSaveSettings (izin Pengaturan), dan
   statusnya ditampilkan: dulu gagal menyimpan itu diam-diam. */
function a2SimpanTtd(){
  var st = el('a2_ttd_status');
  var isi = {
    kota: (el('a2_kota')||{}).value || '',
    kasir: (el('a2_kasir')||{}).value || '',
    keuangan: (el('a2_keuangan')||{}).value || '',
    a3Penyusun: (el('a2_a3_penyusun')||{}).value || '',
    a3Menyetujui: (el('a2_a3_menyetujui')||{}).value || ''
  };
  if (st) { st.className = 'a2-ttd-status'; st.textContent = 'Menyimpan...'; }
  gas('apiSimpanTandaTanganA2')(TOKEN, isi).then(function(r){
    var s = (typeof SETTINGS === 'object' && SETTINGS) ? SETTINGS : (SETTINGS = {});
    s.formA2Kota = r.kota; s.formA2Kasir = r.kasir; s.formA2Keuangan = r.keuangan;
    s.formA3Penyusun = r.a3Penyusun; s.formA3Menyetujui = r.a3Menyetujui;
    if (st) { st.className = 'a2-ttd-status ok'; st.textContent = 'Tersimpan. Dipakai di setiap cetak sampai Anda menggantinya.'; }
  }).catch(function(e){
    if (st) { st.className = 'a2-ttd-status gagal'; st.textContent = 'Belum tersimpan: ' + String((e && e.message) || e).replace(/^(IZIN:|Error:)\s*/, ''); }
  });
}

function a2Angka(n){ return (Number(n)||0).toLocaleString('id-ID'); }

function cetakA2(){
  if (!A2_DATA) { toast('Tampilkan datanya dulu', true); return; }
  var kota = (el('a2_kota')||{}).value || '';
  var kasir = (el('a2_kasir')||{}).value || '';
  var keuangan = (el('a2_keuangan')||{}).value || '';
  var lembar = (el('a2_lembar')||{}).value || '';
  printDoc(buildA2HTML(A2_DATA, {kota:kota, kasir:kasir, keuangan:keuangan, lembar:lembar, tipe:'A2'}));
}

function cetakA3(){
  if (!A2_DATA) { toast('Tampilkan datanya dulu', true); return; }
  var kota = (el('a2_kota')||{}).value || '';
  var keuangan = (el('a2_keuangan')||{}).value || '';
  var penyusun = (el('a2_a3_penyusun')||{}).value || '';
  var menyetujui = (el('a2_a3_menyetujui')||{}).value || '';
  var lembar = (el('a2_lembar')||{}).value || '';
  printDoc(buildA2HTML(A2_DATA, {kota:kota, keuangan:keuangan, penyusun:penyusun, menyetujui:menyetujui, lembar:lembar, tipe:'A3'}));
}

function cetakA1Kosong(){
  var kota = (el('a2_kota')||{}).value || 'Kabupaten Bantul';
  var kasir = (el('a2_kasir')||{}).value || '';
  var lembar = (el('a2_lembar')||{}).value || '';
  var tglKini = (A2_DATA && A2_DATA.tanggal) || today();
  printDoc(buildA2HTML({tanggal: tglKini, himpun: []}, {kota:kota, kasir:kasir, lembar:lembar, tipe:'A1', kosong:true}));
}

function buildA2HTML(d, opt){
  opt = opt || {};
  var tipeForm = String(opt.tipe || 'A2').toUpperCase();
  var isA1 = (tipeForm === 'A1');
  var isA3 = (tipeForm === 'A3');
  var isKosong = !!opt.kosong || isA1;

  /* Rentang tetap dibuka sebagai satu dokumen, tetapi setiap tanggal menjadi
     satu lembar A5. Data, denominasi, tanggal tanda tangan, dan jumlah kuitansi
     dihitung ulang per hari, bukan memakai angka agregat rentang. */
  if (!opt._satuTanggal && !isA1 && d.tanggalSampai && d.tanggalSampai !== d.tanggal) {
    var mulai = new Date(d.tanggal + 'T00:00:00');
    var selesai = new Date(d.tanggalSampai + 'T00:00:00');
    var hari = [];
    for (var cur = mulai; cur <= selesai; cur.setDate(cur.getDate() + 1)) {
      var p2 = function(n){ return ('0' + n).slice(-2); };
      hari.push(cur.getFullYear() + '-' + p2(cur.getMonth() + 1) + '-' + p2(cur.getDate()));
    }

    function jumlahKuitansi(rows){
      var kantor = {}, total = 0;
      (rows || []).forEach(function(r){
        var layanan = String(r.layanan || '').trim();
        var isKantor = (layanan && layanan !== A2_PETUGAS)
          || /^(kll|ull)\b/i.test(r.namaDonatur || '')
          || /kantor layanan|unit layanan/i.test(r.tipeDonatur || '');
        if (!isKantor) { total++; return; }
        var k = String(r.tanggal || '').slice(0, 10) + '|' + (layanan || r.namaDonatur || '').toLowerCase();
        if (!kantor[k]) { kantor[k] = true; total++; }
      });
      return total;
    }

    var halaman = hari.map(function(tanggal, i){
      var himpunHari = (d.himpun || []).filter(function(r){ return String(r.tanggal || '').slice(0, 10) === tanggal; });
      var optHari = {};
      Object.keys(opt).forEach(function(k){ optHari[k] = opt[k]; });
      optHari._satuTanggal = true;
      optHari.lembar = jumlahKuitansi(himpunHari);
      if (A2_MODE === 'otomatis' && typeof window !== 'undefined' && window.LZDenominasi) {
        optHari.nilai = window.LZDenominasi.acak(a2Kelompok(himpunHari).totalTunai);
      } else if (A2_MODE === 'manual') {
        optHari.nilai = {};
        optHari.manualKosong = true;
      }
      var dataHari = { tanggal: tanggal, tanggalSampai: '', himpun: himpunHari, settings: d.settings };
      var htmlHari = buildA2HTML(dataHari, optHari);
      var isiHari = (htmlHari.match(/<body>([\s\S]*?)<div class="bar">/) || [,''])[1];
      if (i === hari.length - 1) isiHari = isiHari.replace('class="lembar"', 'class="lembar halaman-akhir"');
      return isiHari;
    }).join('');

    var dasar = buildA2HTML({ tanggal: d.tanggal, himpun: [], settings: d.settings }, {
      tipe: tipeForm, _satuTanggal: true, kota: opt.kota, kasir: opt.kasir,
      keuangan: opt.keuangan, penyusun: opt.penyusun, menyetujui: opt.menyetujui,
      lembar: 0, nilai: {}, manualKosong: true
    });
    dasar = dasar.replace(/<title>[\s\S]*?<\/title>/, '<title>Formulir ' + tipeForm + ' ' + esc(d.tanggal) + ' s.d. ' + esc(d.tanggalSampai) + '</title>');
    return dasar.replace(/<body>[\s\S]*<\/body>/,
      '<body>' + halaman
      + '<div class="bar"><button onclick="window.print()">Cetak / Simpan PDF (' + tipeForm + ' - ' + hari.length + ' halaman A5)</button></div>'
      + '<script>(function(){var mm=96/25.4,MAKS=130*mm;document.querySelectorAll(".konten").forEach(function(k){var w=k.style.width;k.style.width=(196*mm)+"px";var h=k.offsetHeight;k.style.width=w;k.style.setProperty("--skala",h>MAKS?(MAKS/h).toFixed(4):"1");});})();<\/script>'
      + '</body>');
  }

  var s = d.settings || (typeof SETTINGS === 'object' && SETTINGS) || {};
  var g = isKosong ? { tunai: [], bank: [], totalTunai: 0, totalBank: 0, total: 0 } : a2Kelompok(d.himpun);
  var nilai = isKosong ? {} : (opt.nilai || a2Nilai());
  var manualKosong = isKosong || !!opt.manualKosong || (A2_MODE === 'manual' && !Object.keys(A2_MANUAL).length);

  var isRentang = !isKosong && d.tanggalSampai && d.tanggalSampai !== d.tanggal;
  var tglPanjangAwal = tglIndo(d.tanggal);
  var tglRingkasAwal = tglPanjangAwal.replace(/^[^,]+,\s*/, '');
  var hariAwal = (tglPanjangAwal.split(',')[0] || '').trim();

  var tglPanjangAkhir = isRentang ? tglIndo(d.tanggalSampai) : '';
  var tglRingkasAkhir = isRentang ? tglPanjangAkhir.replace(/^[^,]+,\s*/, '') : '';
  var hariAkhir = isRentang ? (tglPanjangAkhir.split(',')[0] || '').trim() : '';

  var teksTanggalBasmalah = '';
  var teksTanggalTtd = '';

  if (isA1) {
    teksTanggalBasmalah = 'Hari Ini ...................., ................................... 2026';
    teksTanggalTtd = (opt.kota || 'Kabupaten Bantul') + ', ................................... 2026';
  } else if (isRentang) {
    teksTanggalBasmalah = 'Periode <b>' + esc(hariAwal) + ', ' + esc(tglRingkasAwal) + '</b> s/d <b>' + esc(hariAkhir) + ', ' + esc(tglRingkasAkhir) + '</b>';
    teksTanggalTtd = (opt.kota || s.formA2Kota || 'Kabupaten Bantul') + ', ' + esc(tglRingkasAkhir);
  } else {
    teksTanggalBasmalah = 'Hari Ini <b>' + esc(hariAwal) + ', ' + esc(tglRingkasAwal) + '</b>';
    teksTanggalTtd = (opt.kota || s.formA2Kota || 'Kabupaten Bantul') + (opt.kota || s.formA2Kota ? ', ' : '') + esc(tglRingkasAwal);
  }

  function blok(judul, arr, total, minBaris){
    var h = '<tr class="grup"><td colspan="3">' + judul + '</td></tr>'
          + '<tr class="kol"><td>Keterangan</td><td>Petugas</td><td>Jumlah</td></tr>';
    var n = 0;
    if (!isKosong) {
      arr.forEach(function(b){
        h += '<tr><td>' + esc(b.label) + '</td><td>' + esc(b.petugas || '') + '</td>'
           + '<td class="num">' + a2Angka(b.jumlah) + '</td></tr>';
        n++;
      });
    }
    for (; n < minBaris; n++) h += '<tr><td>&nbsp;</td><td></td><td></td></tr>';
    h += '<tr class="tot"><td></td><td>Total :</td><td class="num">' + (isKosong ? '' : a2Angka(total)) + '</td></tr>';
    return h;
  }

  function denBaris(p, koin){
    var k = a2Kunci(p, koin);
    var v = nilai[k] || 0;
    return '<tr><td>' + a2Angka(p) + '</td><td class="num">' + (manualKosong ? '' : (v || '')) + '</td></tr>';
  }

  var lembarTeks = isKosong ? '' : esc(opt.lembar || '');
  var kiri = '<table class="kiri">'
    + '<tr class="kuitansi"><td colspan="2">Dokumen Kuitansi Penerimaan : ' + lembarTeks + ' lembar</td><td></td></tr>'
    + blok('DONASI CASH', g.tunai, g.totalTunai, 3)
    + '<tr class="spasi"><td colspan="3"></td></tr>'
    + blok('DONASI BANK', g.bank, g.totalBank, 4)
    + '<tr class="jml"><td></td><td>JUMLAH</td><td class="num">' + (isKosong ? '' : a2Angka(g.total)) + '</td></tr>'
    + '</table>';

  var ttd = '';
  if (isA1) {
    ttd = '<table class="ttd ttd-a1">'
        + '<tr><td colspan="2" class="tempat">' + esc(teksTanggalTtd) + '</td></tr>'
        + '<tr class="kol"><td>AR/FO</td><td>Kasir</td></tr>'
        + '<tr class="ruang"><td></td><td></td></tr>'
        + '<tr class="nama"><td>( ........................................ )</td><td>' + esc(opt.kasir || s.formA2Kasir || '( ........................................ )') + '</td></tr>'
      + '</table>';
  } else if (isA3) {
    var penyusunNama = opt.penyusun || s.formA3Penyusun || 'Serli Monicawati';
    var keuanganNama = opt.keuangan || s.formA2Keuangan || 'Laila Nurkhasanah';
    var menyetujuiNama = opt.menyetujui || s.formA3Menyetujui || 'Zainal Arifin';
    ttd = '<table class="ttd ttd-a3">'
        + '<tr><td colspan="3" class="tempat">' + esc(teksTanggalTtd) + '</td></tr>'
        + '<tr class="kol"><td>Penyusun</td><td>Diperiksa</td><td>Menyetujui</td></tr>'
        + '<tr class="jabatan"><td>Manager Fundraising</td><td>Keuangan</td><td>Direktur</td></tr>'
        + '<tr class="ruang"><td></td><td></td><td></td></tr>'
        + '<tr class="nama"><td>' + esc(penyusunNama) + '</td><td>' + esc(keuanganNama) + '</td><td>' + esc(menyetujuiNama) + '</td></tr>'
      + '</table>';
  } else {
    var kasirNama = opt.kasir || s.formA2Kasir || '';
    var keuanganNamaA2 = opt.keuangan || s.formA2Keuangan || '';
    ttd = '<table class="ttd ttd-a2">'
        + '<tr><td colspan="2" class="tempat">' + esc(teksTanggalTtd) + '</td></tr>'
        + '<tr class="kol"><td>Kasir</td><td>Keuangan</td></tr>'
        + '<tr class="ruang"><td></td><td></td></tr>'
        + '<tr class="nama"><td>' + esc(kasirNama) + '</td><td>' + esc(keuanganNamaA2) + '</td></tr>'
      + '</table>';
  }

  var kanan = '<table class="kanan">'
    + '<tr class="grup"><td colspan="2">DENOMINASI TUNAI</td></tr>'
    + '<tr class="kol"><td>Pecahan Kertas</td><td>Jumlah</td></tr>'
    + A2_PECAHAN.map(function(p){ return denBaris(p, false); }).join('')
    + '<tr class="kol"><td>Koin</td><td>Jumlah</td></tr>'
    + A2_KOIN.map(function(p){ return denBaris(p, true); }).join('')
    + '</table>';

  var judulKop = isA3 ? 'LAPORAN TUTUP HARI PENERIMAAN' : 'LAPORAN PENERIMAAN HARIAN';
  var kodeForm = isA1 ? 'Formulir A 1' : isA3 ? 'Formulir A 3' : 'Formulir A 2';

  return '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">'
    + '<title>' + kodeForm + ' ' + esc(d.tanggal) + '</title><style>'
    + '@page{size:A5 landscape;margin:7mm}'
    + '*{box-sizing:border-box;margin:0;padding:0}'
    + 'body{font-family:Arial,Helvetica,sans-serif;color:#000;background:#e9eaec;font-size:7.6pt;line-height:1.3}'
    + '.lembar{width:196mm;min-height:134mm;margin:12px auto;background:#fff;padding:4mm 5mm;box-shadow:0 2px 14px rgba(0,0,0,.16)}'

    + '.kop{display:flex;border:1pt solid #000;border-bottom:none}'
    + '.kop .j{flex:1;text-align:center;font-weight:700;font-size:9.5pt;padding:2.5pt 4pt;letter-spacing:.2px}'
    + '.kop .f{width:34mm;text-align:center;font-weight:700;font-size:9pt;padding:2.5pt 4pt;border-left:1pt solid #000}'
    + '.basmalah{border:1pt solid #000;padding:4pt 6pt;text-align:center;font-size:7.8pt;line-height:1.45}'
    + '.basmalah b{font-weight:700}'

    + '.isi{display:flex;gap:0;margin-top:0}'
    + '.isi>.sisi{flex:1;min-width:0}'
    + '.isi>.sisi.kn{width:64mm;flex:0 0 64mm;padding-left:4mm}'

    + 'table{width:100%;border-collapse:collapse;table-layout:fixed}'
    + 'td{border:0.6pt solid #000;padding:1.6pt 3pt;vertical-align:middle;height:4.6mm;overflow:hidden}'
    + '.num{text-align:right;font-variant-numeric:tabular-nums}'

    + 'table.kiri td:nth-child(1){width:38%}'
    + 'table.kiri td:nth-child(2){width:29%}'
    + 'table.kiri td:nth-child(3){width:33%}'
    + 'table.kiri tr.kuitansi td{border-right:none}'
    + 'table.kiri tr.kuitansi td:first-child{border-right:none;padding-left:12pt}'
    + 'table.kiri tr.grup td{font-weight:700;letter-spacing:.2px}'
    + 'table.kiri tr.kol td{text-align:center}'
    + 'table.kiri tr.kol td:first-child{text-align:left;padding-left:12pt}'
    + 'table.kiri tr.tot td:nth-child(2){font-weight:700}'
    + 'table.kiri tr.spasi td{border:none;height:3mm}'
    + 'table.kiri tr.jml td{font-weight:700;background:#e6e6e6}'
    + 'table.kiri tr.jml td:first-child{border:none;background:#fff}'

    + 'table.kanan td{text-align:center;height:6.4mm}'
    + 'table.kanan tr.grup td{font-weight:700;font-size:8.4pt}'
    + 'table.kanan tr.kol td{font-weight:400}'
    + 'table.kanan td:nth-child(1){width:52%;text-align:right;padding-right:9pt}'
    + 'table.kanan td:nth-child(2){width:48%}'

    + 'table.ttd{margin-top:5mm}'
    + 'table.ttd td{text-align:center}'
    + 'table.ttd tr.tempat td{border:none;text-align:center;padding-bottom:2pt;font-size:7.5pt}'
    + 'table.ttd tr.kol td{font-weight:600;font-size:7.6pt}'
    + 'table.ttd tr.jabatan td{font-size:7pt;color:#333;font-style:italic}'
    + 'table.ttd tr.ruang td{height:16mm}'
    + 'table.ttd tr.nama td{font-weight:600;text-decoration:underline;font-size:7.6pt}'

    + '.bar{text-align:center;margin:10px 0 22px}'
    + '.bar button{font:inherit;font-size:9pt;font-weight:700;background:#16161d;color:#fff;border:none;padding:8px 20px;border-radius:999px;cursor:pointer}'
    + '@media print{html,body{height:auto;background:#fff}.lembar{width:auto;height:132mm;min-height:0;margin:0;padding:0;box-shadow:none;overflow:hidden;break-after:page;page-break-after:always}.lembar.halaman-akhir{break-after:auto;page-break-after:auto}.konten{transform:scale(var(--skala,1));transform-origin:top left;width:calc(100% / var(--skala,1))}.bar{display:none}}'
    + '</style></head><body>'

    + '<div class="lembar"><div class="konten">'
      + '<div class="kop"><div class="j">' + judulKop + '</div><div class="f">' + kodeForm + '</div></div>'
      + '<div class="basmalah">Bissmillahirrohmanirrohim Pada ' + teksTanggalBasmalah + ' , '
        + 'Alhamdulillah telah diterima dana Zakat, Infaq dan Shodaqoh dengan rincian:</div>'
      + '<div class="isi"><div class="sisi">' + kiri + ttd + '</div><div class="sisi kn">' + kanan + '</div></div>'
    + '</div></div>'
    + '<div class="bar"><button onclick="window.print()">Cetak / Simpan PDF (' + kodeForm + ' - A5)</button></div>'
    + '<script>(function(){'
      + 'var mm=96/25.4,MAKS=130*mm,k=document.querySelector(".konten");if(!k)return;'
      + 'var w=k.style.width;k.style.width=(196*mm)+"px";'
      + 'var h=k.offsetHeight;k.style.width=w;'
      + 'k.style.setProperty("--skala",h>MAKS?(MAKS/h).toFixed(4):"1");'
      + '})();<\/script>'
    + '</body></html>';
}

/* ============================================================
   PENGENALAN PLATFORM
   Beberapa perilaku memang harus berbeda: sidebar yang melebar saat
   disentuh kursor tidak masuk akal di layar sentuh (tidak ada "hover",
   sekali sentuh langsung terpicu), dan kamera belakang hanya relevan di
   HP. Kelasnya dipasang di <html> supaya CSS maupun JS bisa membacanya.
   ============================================================ */
function bacaPlatform(){
  var l = window.innerWidth;
  var jenis = l < 640 ? 'hp' : (l < 1024 ? 'tablet' : 'desktop');
  var sentuh = false;
  try { sentuh = window.matchMedia('(hover: none) and (pointer: coarse)').matches; } catch(e){}
  var d = document.documentElement;
  ['hp','tablet','desktop'].forEach(function(x){ d.classList.toggle('plat-'+x, jenis===x); });
  d.classList.toggle('plat-sentuh', sentuh);
  d.classList.toggle('plat-tetikus', !sentuh);
  window.PLATFORM = { jenis: jenis, sentuh: sentuh, hp: jenis==='hp', desktop: jenis==='desktop' };
  return window.PLATFORM;
}
bacaPlatform();
(function(){
  var t=null;
  function ulang(){ clearTimeout(t); t=setTimeout(bacaPlatform,120); }
  window.addEventListener('resize',ulang);
  window.addEventListener('orientationchange',ulang);
})();

/* ============================================================
   SCAN KWITANSI
   Kamera dibuka langsung dengan bingkai seukuran kwitansi. Fotonya TIDAK
   disimpan ke basis data — ia menemani formulir sebentar lalu dibuang.

   Setelah dipotret, gambarnya dikirim ke /api/ocr untuk dibaca AI vision
   (kuncinya hidup di Environment Variables Vercel, tidak pernah di peramban).
   Hasil bacaan diperlakukan sebagai USULAN: hanya mengisi kolom yang belum
   disentuh petugas, ditandai warna, dan tetap harus diperiksa sebelum
   disimpan. Kalau AI belum disetel, fitur ini diam saja dan formulir tetap
   diisi manual seperti biasa.
   ============================================================ */
var SCAN = {
  aliran:null, kamera:'environment', tegak:false, foto:null, zoom:1, putar:0,
  ocrAktif:null,        /* null = belum diperiksa, true/false = hasil pemeriksaan */
  status:'',            /* '' | 'baca' | 'ok' | 'kosong' | 'gagal' */
  pesan:'', terisi:0, potret:null, catatan:[]
};

var IKON_SCAN = {
  jepret:'<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2Z"/><circle cx="12" cy="13" r="4"/></svg>',
  balik:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11a8 8 0 0 1 13.3-6"/><polyline points="17 3 17 6 14 6"/><path d="M21 13a8 8 0 0 1-13.3 6"/><polyline points="7 21 7 18 10 18"/></svg>',
  bingkai:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 3v3"/><path d="M16 18v3"/></svg>',
  zoomIn:'<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M11 8v6M8 11h6"/><path d="m20 20-3.5-3.5"/></svg>',
  zoomOut:'<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M8 11h6"/><path d="m20 20-3.5-3.5"/></svg>',
  ai:'<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5 13.6 8 18 9.6 13.6 11.2 12 15.7 10.4 11.2 6 9.6 10.4 8Z"/><path d="M18.5 15.5l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7Z"/></svg>'
};

function scanDidukung(){
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

function scanBuka(){
  var isi =
    '<div class="scan-wrap">'
    + '<div class="scan-panggung" id="scanPanggung">'
    +   '<video id="scanVideo" playsinline muted autoplay></video>'
    +   '<div class="scan-bingkai" id="scanBingkai"><span class="sudut ka"></span><span class="sudut ki"></span><span class="sudut kb"></span><span class="sudut kn"></span></div>'
    +   '<div class="scan-pesan" id="scanPesan">Menyalakan kamera…</div>'
    + '</div>'
    + '<div class="scan-petunjuk">Paskan kwitansi di dalam bingkai, lalu tekan tombol kamera.</div>'
    + '<div class="scan-alat">'
    +   '<button class="scan-kecil" type="button" id="scanBalik" title="Ganti kamera depan / belakang">'+IKON_SCAN.balik+'</button>'
    +   '<button class="scan-jepret" type="button" id="scanJepret" title="Ambil foto">'+IKON_SCAN.jepret+'</button>'
    +   '<label class="scan-kecil" title="Pilih foto dari galeri">'+SVG_ICONS.unggah
    +     '<input type="file" accept="image/*" id="scanBerkas" hidden></label>'
    + '</div>'
    + '<button class="scan-putar-bingkai" type="button" id="scanTegak">'+IKON_SCAN.bingkai+' Bingkai tegak</button>'
    + '</div>';
  openModal('Scan Kwitansi', isi,
    '<button class="btn btn-ghost" onclick="closeModal()">Tutup</button>');
  var mc=el('modalCard'); if(mc) mc.classList.add('scan-modal');

  el('scanJepret').onclick = scanJepret;
  el('scanBalik').onclick = function(){ SCAN.kamera = (SCAN.kamera==='environment') ? 'user' : 'environment'; scanNyalakan(); };
  el('scanTegak').onclick = function(){
    SCAN.tegak = !SCAN.tegak;
    el('scanBingkai').classList.toggle('tegak', SCAN.tegak);
    this.innerHTML = IKON_SCAN.bingkai + (SCAN.tegak ? ' Bingkai mendatar' : ' Bingkai tegak');
  };
  el('scanBerkas').onchange = function(e){
    var f=e.target.files && e.target.files[0]; if(!f) return;
    var fr=new FileReader();
    /* Foto galeri dari HP bisa 8 MB — dikecilkan dulu supaya panel ringan
       dan badan permintaan ke /api/ocr tidak ditolak. */
    fr.onload=function(){ scanKecilkan(String(fr.result)).then(scanPakai); };
    fr.readAsDataURL(f);
  };

  /* kamera belakang hanya masuk akal di perangkat genggam */
  SCAN.kamera = (window.PLATFORM && window.PLATFORM.hp) ? 'environment' : 'user';
  scanNyalakan();
}

function scanMatikan(){
  if(SCAN.aliran){ try{ SCAN.aliran.getTracks().forEach(function(t){t.stop();}); }catch(e){} SCAN.aliran=null; }
}

function scanNyalakan(){
  scanMatikan();
  var v=el('scanVideo'), pesan=el('scanPesan');
  if(!v) return;
  if(!scanDidukung()){ scanGagal('Peramban ini tidak bisa membuka kamera. Pakai tombol unggah di sebelah kanan.'); return; }
  navigator.mediaDevices.getUserMedia({
    video:{ facingMode:{ ideal:SCAN.kamera }, width:{ideal:1920}, height:{ideal:1080} }, audio:false
  }).then(function(s){
    SCAN.aliran=s; v.srcObject=s; if(pesan) pesan.style.display='none';
    el('scanPanggung').classList.add('siap');
  }).catch(function(err){
    var m=String(err&&err.name||'');
    scanGagal(m==='NotAllowedError'
      ? 'Izin kamera ditolak. Aktifkan lewat ikon gembok di bilah alamat, atau pakai tombol unggah.'
      : (m==='NotFoundError' ? 'Tidak ada kamera di perangkat ini. Pakai tombol unggah.'
                             : 'Kamera tidak bisa dibuka ('+m+'). Pakai tombol unggah.'));
  });
}
function scanGagal(teks){
  var pesan=el('scanPesan'); if(pesan){ pesan.style.display=''; pesan.textContent=teks; pesan.classList.add('gagal'); }
  var j=el('scanJepret'); if(j) j.disabled=true;
  var p=el('scanPanggung'); if(p) p.classList.remove('siap');
}

/* Gambar apa pun dikecilkan ke sisi terpanjang 1600 px dan dikodekan ulang
   JPEG. Kembalinya selalu Promise supaya pemanggilnya seragam. */
function scanKecilkan(dataUrl, maksSisi){
  maksSisi = maksSisi || 1600;
  return new Promise(function(selesai){
    var im=new Image();
    im.onload=function(){
      var w=im.naturalWidth||im.width, h=im.naturalHeight||im.height;
      if(!w||!h){ selesai(dataUrl); return; }
      var r=Math.min(1, maksSisi/Math.max(w,h));
      if(r>=1 && dataUrl.indexOf('data:image/jpeg')===0){ selesai(dataUrl); return; }
      var c=document.createElement('canvas');
      c.width=Math.round(w*r); c.height=Math.round(h*r);
      c.getContext('2d').drawImage(im,0,0,c.width,c.height);
      try{ selesai(c.toDataURL('image/jpeg',0.82)); }catch(e){ selesai(dataUrl); }
    };
    im.onerror=function(){ selesai(dataUrl); };
    im.src=dataUrl;
  });
}

/* Video ditampilkan object-fit:cover, jadi bingkai yang terlihat di layar
   harus dipetakan balik ke piksel sumber sebelum dipotong. */
function scanJepret(){
  var v=el('scanVideo'), bing=el('scanBingkai'), pang=el('scanPanggung');
  if(!v||!v.videoWidth){ toast('Kamera belum siap',true); return; }
  var pr=pang.getBoundingClientRect(), br=bing.getBoundingClientRect();
  var vw=v.videoWidth, vh=v.videoHeight;
  var skala=Math.max(pr.width/vw, pr.height/vh);            // object-fit: cover
  var tampilW=vw*skala, tampilH=vh*skala;
  var geserX=(tampilW-pr.width)/2, geserY=(tampilH-pr.height)/2;
  var sx=(br.left-pr.left+geserX)/skala;
  var sy=(br.top-pr.top+geserY)/skala;
  var sw=br.width/skala, sh=br.height/skala;
  sx=Math.max(0,Math.min(sx,vw)); sy=Math.max(0,Math.min(sy,vh));
  sw=Math.min(sw,vw-sx); sh=Math.min(sh,vh-sy);

  var maksSisi=1600, r=Math.min(1, maksSisi/Math.max(sw,sh));
  var c=document.createElement('canvas');
  c.width=Math.round(sw*r); c.height=Math.round(sh*r);
  c.getContext('2d').drawImage(v, sx,sy,sw,sh, 0,0,c.width,c.height);
  scanPakai(c.toDataURL('image/jpeg',0.82));
}

function scanPakai(dataUrl){
  SCAN.foto=dataUrl; SCAN.zoom=1; SCAN.putar=0;
  SCAN.status=''; SCAN.pesan=''; SCAN.terisi=0; SCAN.catatan=[];
  scanMatikan(); closeModal();
  scanGambarPanel();
  toast('Kwitansi masuk');
  scanBaca();
}

/* ─── pembacaan otomatis ─── */

function ocrPanggil(badan){
  badan = badan || {};
  badan.token = TOKEN;
  return fetch('/api/ocr',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(badan)})
    .then(function(r){ return r.json().catch(function(){ return {__error:'Balasan server tidak terbaca (HTTP '+r.status+')'}; }); })
    .then(function(j){ if(j&&j.__error) throw new Error(j.__error); return j.result; });
}

/* Diperiksa sekali per sesi: kalau AI belum disetel, tidak ada permintaan
   dan tidak ada pesan galat yang mengganggu. */
function scanCekOcr(){
  if(SCAN.ocrAktif!==null) return Promise.resolve(SCAN.ocrAktif);
  return ocrPanggil({aksi:'status'})
    .then(function(h){ SCAN.ocrAktif=!!(h&&h.aktif); return SCAN.ocrAktif; })
    .catch(function(){ SCAN.ocrAktif=false; return false; });
}

/* Daftar kolom yang boleh diisi otomatis, beserta nilai sekarang.
   Dipotret sebelum permintaan dikirim: yang sudah diubah petugas selama
   menunggu tidak akan ditimpa. */
var SCAN_KOLOM = ['f_tanggal','f_jenisDana','f_subJenis','f_pilar','f_tipeDonatur','f_namaDonatur',
                  'f_telepon','f_email','f_alamat','f_program','f_metode','f_rekeningId',
                  'f_fundraising','f_jumlah','f_keterangan'];
function scanPotret(){
  var p={};
  SCAN_KOLOM.forEach(function(id){ var n=el(id); p[id]=n?String(n.value||''):null; });
  return p;
}
function scanBolehIsi(id){
  var n=el(id); if(!n) return false;
  if(!SCAN.potret) return true;
  return String(n.value||'') === String(SCAN.potret[id]==null?'':SCAN.potret[id]);
}

function scanBaca(){
  if(!SCAN.foto) return;
  if(!el('himpunKerja')) return;                 /* formulir tidak sedang terbuka */
  scanCekOcr().then(function(aktif){
    if(!aktif){ SCAN.status=''; scanBarisStatus(); return; }
    SCAN.status='baca'; SCAN.pesan=''; SCAN.catatan=[]; scanBarisStatus();
    SCAN.potret=scanPotret();
    return ocrPanggil({
      aksi:'baca', gambar:SCAN.foto,
      /* Daftar rekening SENGAJA tidak ikut: nomor rekening lembaga tidak perlu
         sampai ke penyedia AI. Pencocokannya dikerjakan di sini, dari teks
         "Melalui" yang dibaca apa adanya. */
      pilihan:{ jenisDana:JENIS_TOP, subJenis:SUBJENIS, metode:METODE,
                tipeDonatur:TIPE_DONATUR, pilar:KATEGORI_TERIKAT, fundraising:frDaftar() }
    }).then(function(h){
      /* Model cadangan dipakai kalau kuota model utama habis — perlu terlihat
         supaya petugas tahu hasilnya mungkin sedikit berbeda kualitasnya. */
      var ekor = (h && h.cadangan && h.model) ? ' Dibaca model cadangan ' + h.model + '.' : '';
      if(!h||!h.terbaca){
        SCAN.status='kosong';
        SCAN.pesan='Tulisan belum terbaca — isi manual sambil melihat foto.'+ekor;
        scanBarisStatus(); return;
      }
      var n=scanIsiFormulir(h);
      SCAN.terisi=n; SCAN.status = n ? 'ok' : 'kosong';
      SCAN.pesan = (n ? (n+' isian terbaca — mohon periksa sebelum disimpan.')
                      : 'Tidak ada isian baru yang bisa diisikan.')
                 + (SCAN.catatan.length ? ' ' + SCAN.catatan.join(' ') : '')
                 + ekor;
      scanBarisStatus();
    }).catch(function(e){
      SCAN.status='gagal';
      SCAN.pesan=(e&&e.message)||'Pembacaan gagal.';
      scanBarisStatus();
    });
  });
}

function scanTandai(id, ragu){
  var n=el(id); if(!n) return;
  var f=n.closest ? n.closest('.fld') : null;
  if(f){ f.classList.add('terisi-ai'); f.classList.toggle('ragu-ai', !!ragu); }
  var lepas=function(){
    if(f){ f.classList.remove('terisi-ai'); f.classList.remove('ragu-ai'); }
    n.removeEventListener('input',lepas); n.removeEventListener('change',lepas);
  };
  n.addEventListener('input',lepas); n.addEventListener('change',lepas);
}

function scanSetTeks(id, nilai, ragu){
  if(!nilai) return 0;
  if(!scanBolehIsi(id)) return 0;
  var n=el(id); if(!n) return 0;
  n.value=nilai; scanTandai(id, ragu);
  if(SCAN.potret) SCAN.potret[id]=String(nilai);
  return 1;
}
function scanSetPilih(id, nilai, ragu){
  if(!nilai) return 0;
  if(!scanBolehIsi(id)) return 0;
  var n=el(id); if(!n||!n.options) return 0;
  var ada=false;
  for(var i=0;i<n.options.length;i++){ if(n.options[i].value===nilai){ ada=true; break; } }
  if(!ada) return 0;
  n.value=nilai; scanTandai(id, ragu);
  if(SCAN.potret) SCAN.potret[id]=String(nilai);
  return 1;
}

/* Urutannya penting: jenis dana membangun ulang sub-jenis, metode membangun
   daftar rekening, dan metode juga bisa mengubah nama donatur (QRIS → NN) —
   jadi nama dan rekening diisi belakangan. */
function scanIsiFormulir(hasil){
  hasil = hasil || {};
  var isi = hasil.isi || {}, ragu = hasil.raguRagu || [];
  function r(k){ return ragu.indexOf(k)>=0; }
  var n=0;
  SCAN.catatan=[];

  if(isi.tanggal && scanBolehIsi('f_tanggal')) n+=scanSetTeks('f_tanggal', isi.tanggal, r('tanggal'));

  if(isi.jenisDana && scanSetPilih('f_jenisDana', isi.jenisDana, r('jenisDana'))){
    n++;
    try{ onJenisChange(isi.subJenis||''); }catch(e){}
    if(SCAN.potret) SCAN.potret['f_subJenis']=el('f_subJenis')?String(el('f_subJenis').value||''):null;
  }
  if(isi.subJenis && scanSetPilih('f_subJenis', isi.subJenis, r('subJenis'))){
    n++; try{ onSubChange(); }catch(e){}
  }
  /* Pilar baru ada di halaman setelah onSubChange membuka pilarWrap. */
  if(isi.pilar && el('pilarWrap') && el('pilarWrap').style.display!=='none'){
    if(SCAN.potret && SCAN.potret['f_pilar']==null && el('f_pilar')) SCAN.potret['f_pilar']=String(el('f_pilar').value||'');
    n+=scanSetPilih('f_pilar', isi.pilar, r('pilar'));
  }

  if(isi.tipeDonatur && scanSetPilih('f_tipeDonatur', isi.tipeDonatur, r('tipeDonatur'))){
    n++; try{ onTipeChange(); }catch(e){}
  }

  /* Metode: kalau baris "Melalui" jelas menunjuk sebuah rekening bank, itu
     lebih bisa dipercaya daripada centang Kas/Bank yang sering asal. */
  var rek = scanCariRekening(isi.rekening, isi.jenisDana);
  var metode = isi.metode;
  if(rek.status==='ketemu' && (!metode || !isTransferMethod(metode))) metode='Transfer Bank';
  if(rek.status==='tunai' && !metode) metode='Cash/Tunai';

  if(metode && scanSetPilih('f_metode', metode, r('metode'))){
    n++;
    try{ onMetodeChange(); }catch(e){}
    if(SCAN.potret) SCAN.potret['f_namaDonatur']=el('f_namaDonatur')?String(el('f_namaDonatur').value||''):null;
  }
  /* Daftar rekening baru dibangun onMetodeChange, jadi pengisiannya di sini. */
  if(rek.status==='ketemu' && el('rekWrap') && el('rekWrap').style.display!=='none'){
    if(SCAN.potret && SCAN.potret['f_rekeningId']==null && el('f_rekeningId')) SCAN.potret['f_rekeningId']=String(el('f_rekeningId').value||'');
    if(scanSetPilih('f_rekeningId', rek.id, false)) n++;
  } else if(rek.status==='ambigu'){
    SCAN.catatan.push('Rekening "'+isi.rekening+'" cocok ke '+rek.kandidat.length+' rekening — pilih sendiri.');
  } else if(rek.status==='tidakKetemu'){
    SCAN.catatan.push('Rekening "'+isi.rekening+'" tidak ada di daftar — pilih sendiri.');
  }

  n+=scanSetTeks('f_namaDonatur', isi.namaDonatur, r('namaDonatur'));
  n+=scanSetTeks('f_telepon', isi.telepon, r('telepon'));
  n+=scanSetTeks('f_email', isi.email, r('email'));
  n+=scanSetTeks('f_alamat', isi.alamat, r('alamat'));
  n+=scanSetTeks('f_program', isi.program, r('program'));
  n+=scanSetTeks('f_keterangan', isi.keterangan, r('keterangan'));

  /* Fundraiser = penanda tangan "Penerima". Nama yang belum terdaftar TIDAK
     ditambahkan diam-diam ke daftar induk: satu salah baca akan melahirkan
     fundraiser bayangan yang membawa sebagian dana, persis masalah nama KLL
     yang sudah pernah terjadi. Ia diisikan sebagai pilihan sementara, ditandai
     kuning, dan disebut di baris status supaya diputuskan manusia. */
  if(isi.fundraising){
    var terdaftar = !!hasil.fundraisingTerdaftar;
    if(!terdaftar) scanTambahPilihan('f_fundraising', isi.fundraising);
    if(scanSetPilih('f_fundraising', isi.fundraising, !terdaftar)){
      n++;
      if(!terdaftar) SCAN.catatan.push('Penerima "'+isi.fundraising+'" belum terdaftar sebagai fundraiser — periksa, lalu tambahkan di Pengaturan bila benar.');
    }
  }

  if(isi.jumlah && scanBolehIsi('f_jumlah')){
    var j=el('f_jumlah');
    if(j){
      j.value=String(isi.jumlah);
      try{ j.dispatchEvent(new Event('input',{bubbles:true})); }catch(e){ j.value=formatRibuan(String(isi.jumlah)); }
      scanTandai('f_jumlah', r('jumlah'));
      if(SCAN.potret) SCAN.potret['f_jumlah']=String(j.value||'');
      n++;
    }
  }
  scanSegarkanKontrol();
  return n;
}

/* Menyisipkan satu pilihan sementara ke sebuah select (dipakai untuk nama
   fundraiser yang belum ada di daftar induk). */
function scanTambahPilihan(id, nilai){
  var s=el(id); if(!s||!s.options) return false;
  for(var i=0;i<s.options.length;i++) if(s.options[i].value===nilai) return true;
  var o=document.createElement('option');
  o.value=nilai; o.textContent=nilai+' (belum terdaftar)';
  s.insertBefore(o, s.options[1] || null);
  return true;
}

/* ─── Mencocokkan baris "Melalui" ke rekening yang terdaftar ───
   Petugas menulis nama bank diikuti 2–3 digit terakhir nomor rekening,
   mis. "BSI 88" atau "BPD 742". Pencocokan dikerjakan di sini, bukan oleh AI,
   supaya hasilnya pasti dan nomor rekening lembaga tidak perlu dikirim keluar. */
function scanNormalBank(s){
  return String(s||'').toUpperCase()
    .replace(/BANK\s+SYARIAH\s+INDONESIA|MANDIRI\s+SYARIAH|\bBSM\b/g,'BSI')
    .replace(/\bMUAMALAT\b/g,'MUAMMALAT')
    .replace(/[^A-Z0-9]+/g,' ')
    .trim();
}
var SCAN_KATA_ABAI = ['BANK','NO','NO.','REK','REKENING','TRANSFER','TF','VIA','MELALUI','AN','A','N'];

function scanCariRekening(teksMelalui, jenisDana){
  var t=scanNormalBank(teksMelalui);
  if(!t) return {status:'kosong'};
  if(/\b(KAS|TUNAI|CASH)\b/.test(t) && !/\d/.test(t)) return {status:'tunai'};

  var digit=(t.match(/(\d{2,6})\s*$/)||[])[1]||'';
  var kata=t.replace(/\d+/g,' ').split(/\s+/).filter(function(w){
    return w.length>=2 && SCAN_KATA_ABAI.indexOf(w)<0;
  });
  var daftar=(window.CACHE && CACHE.rekening) || [];
  if(!daftar.length) return {status:'tidakKetemu', kandidat:[]};

  var kandidat=daftar.filter(function(rk){
    var nb=scanNormalBank(rk.namaBank);
    var okNama = kata.length ? kata.some(function(w){ return nb.indexOf(w)>=0; }) : true;
    var okNo = digit ? String(rk.nomor||'').slice(-digit.length)===digit : true;
    return okNama && okNo;
  });
  if(!kandidat.length) return {status:'tidakKetemu', kandidat:[]};

  /* Masih lebih dari satu: kelompok dananya dipakai sebagai pemutus. */
  if(kandidat.length>1 && jenisDana){
    var jd=String(jenisDana).toLowerCase();
    var sempit=kandidat.filter(function(rk){ return String(rk.fundGroup||'').toLowerCase()===jd; });
    if(sempit.length===1) kandidat=sempit;
  }
  if(kandidat.length===1) return {status:'ketemu', id:kandidat[0].id, rek:kandidat[0]};
  return {status:'ambigu', kandidat:kandidat};
}

/* Select dan kolom tanggal diganti tombol buatan sendiri, yang labelnya baru
   ikut berubah saat penyegar berkala jalan (sampai 800 ms kemudian). Dipanggil
   langsung supaya isian AI terlihat seketika, bukan berkedip belakangan. */
function scanSegarkanKontrol(){
  try{
    if(typeof runEnhancers==='function'){ __enhDirty=true; runEnhancers(); }
  }catch(e){}
}

function scanBarisStatus(){
  var b=el('spStatus'); if(!b) return;
  if(!SCAN.status){ b.className='sp-status'; b.innerHTML=''; return; }
  b.className='sp-status '+SCAN.status;
  if(SCAN.status==='baca'){
    b.innerHTML='<span class="sp-putar"></span><span class="sp-status-teks">Membaca kwitansi…</span>';
    return;
  }
  b.innerHTML=IKON_SCAN.ai
    + '<span class="sp-status-teks">'+esc(SCAN.pesan)+'</span>'
    + '<button class="sp-ulang" type="button" onclick="scanBaca()">Baca ulang</button>';
}

function scanGambarPanel(){
  var kerja=el('himpunKerja'), wadah=el('scanPanel');
  if(!kerja||!wadah) return;
  if(!SCAN.foto){ kerja.classList.remove('ada-scan'); wadah.innerHTML=''; return; }
  kerja.classList.add('ada-scan');
  wadah.innerHTML =
    '<div class="sp-kepala"><span class="sp-judul">Kwitansi</span>'
    + '<div class="sp-alat">'
    +   '<button class="icon-btn" type="button" onclick="scanZoom(-1)" title="Perkecil">'+IKON_SCAN.zoomOut+'</button>'
    +   '<button class="icon-btn" type="button" onclick="scanZoom(1)" title="Perbesar">'+IKON_SCAN.zoomIn+'</button>'
    +   '<button class="icon-btn" type="button" onclick="scanPutar()" title="Putar 90°">'+SVG_ICONS.putar+'</button>'
    +   '<button class="icon-btn" type="button" onclick="scanBuka()" title="Foto ulang">'+SVG_ICONS.kamera+'</button>'
    +   '<button class="icon-btn" type="button" onclick="scanLepas()" title="Tutup kwitansi">'+SVG_ICONS.close+'</button>'
    + '</div></div>'
    + '<div class="sp-status" id="spStatus"></div>'
    + '<div class="sp-gambar" id="spGambar"><img id="spImg" src="'+SCAN.foto+'" alt="kwitansi"></div>';
  scanBarisStatus();
  scanTerap();
}
function scanTerap(){
  var im=el('spImg'); if(!im) return;
  im.style.transform='rotate('+SCAN.putar+'deg) scale('+SCAN.zoom+')';
}
function scanZoom(arah){
  SCAN.zoom=Math.max(1,Math.min(4, SCAN.zoom + arah*0.25));
  scanTerap();
}
function scanPutar(){ SCAN.putar=(SCAN.putar+90)%360; SCAN.zoom=1; scanTerap(); }
function scanLepas(){
  SCAN.foto=null; SCAN.status=''; SCAN.pesan=''; SCAN.terisi=0; SCAN.potret=null; SCAN.catatan=[];
  document.querySelectorAll('.fld.terisi-ai').forEach(function(n){ n.classList.remove('terisi-ai'); n.classList.remove('ragu-ai'); });
  scanGambarPanel();
}

/* >>> pasangTemaKepala */
/* Tombol tema di kepala SEMUA halaman utama (Penghimpunan, Pentasyarufan, Saldo, Saldo KLL, Donatur, Laporan, Rekening,
   Layanan, User, Pengaturan, Log, Mutasi). Tiap tampilan menulis ulang #content, jadi tombolnya dipasang oleh pengamat
   yang melihat kepala halaman baru, bukan disisipkan satu per satu ke dua belas pembangun HTML. Tombol yang sudah ada
   di kepala (dashboard punya sendiri) tidak digandakan. Anak kepala selain judul dipindah (bukan disalin) ke
   .page-head-aksi supaya onclick-nya tetap hidup dan susunannya [judul][tombol..., tema] rata kanan. */
function pasangTemaKepala(){
  if(!window.LZTema) return;
  var c=document.getElementById('content'); if(!c) return;
  if(c.querySelector('.kepala-tema')) return;
  var ph=c.querySelector('.page-head');
  if(!ph || ph.closest('#setRekBody,#setLayBody,.modal')) return;
  var aksi=null,i;
  for(i=0;i<ph.children.length;i++){ if(ph.children[i].classList.contains('page-head-aksi')){ aksi=ph.children[i]; break; } }
  if(!aksi){
    aksi=document.createElement('div'); aksi.className='page-head-aksi';
    while(ph.children.length>1) aksi.appendChild(ph.children[1]);
    ph.appendChild(aksi);
  }
  var j=(document.documentElement.getAttribute('data-theme')==='dark')?'Ganti ke tema terang':'Ganti ke tema gelap';
  aksi.insertAdjacentHTML('beforeend','<button type="button" class="tn-icon kepala-tema" id="tombolTema" title="'+j+'" aria-label="'+j+'">'+window.LZTema.svg()+'</button>');
}
(function(){
  var c=document.getElementById('content'); if(!c||!window.MutationObserver) return;
  var menunggu=false;
  new MutationObserver(function(){
    if(menunggu) return; menunggu=true;
    requestAnimationFrame(function(){ menunggu=false; pasangTemaKepala(); });
  }).observe(c,{childList:true,subtree:true});
})();
/* <<< pasangTemaKepala */

/* ============================================================
   MENU AKUN DI HP (pemilik, 5 Oktober 2026)
   Di layar HP (html.plat-hp, di bawah 640 px) tombol yang jarang dipakai di kepala halaman, yaitu Link Publik,
   Link Harian, Atur Layout, dan tombol tema, disembunyikan (styles.css, "MENU AKUN DI HP") dan dipindah ke menu
   yang muncul saat foto profil diketuk, bersama pintu ke pengaturan akun dan Pengaturan aplikasi. Di HP tujuh
   tombol tidak muat sebaris (406 px di ruang 342 px). Di layar lebar foto profil tetap langsung membuka
   pengaturan akun seperti sebelumnya. Tombol catat dan periode tetap di dasbor: itu dipakai setiap hari.
   ============================================================ */
function menuAkunHp(){ return document.documentElement.classList.contains('plat-hp'); }
function klikProfil(ev){
  if(!menuAkunHp()){ openProfile(); return; }
  if(ev) ev.stopPropagation();
  if(document.getElementById('akunMenu')){ tutupMenuAkun(); return; }
  bukaMenuAkun();
}
function tutupMenuAkun(){
  var m=document.getElementById('akunMenu'); if(m) m.remove();
  var c=document.querySelector('.user-chip'); if(c) c.setAttribute('aria-expanded','false');
}
function menuAkunPilih(fn){ tutupMenuAkun(); if(typeof fn==='function') fn(); }
function bukaMenuAkun(){
  tutupMenuAkun();
  var chip=document.querySelector('.user-chip'); if(!chip) return;
  var ik=function(d){ return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>'; };
  var IK={
    akun:ik('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'),
    atur:ik('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    link:ik('<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>'),
    harian:ik('<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>'),
    layout:ik('<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>')
  };
  var butir=function(id,ikon,label,klik){ return '<button type="button" class="dropdown-item akun-butir" id="'+id+'" role="menuitem" onclick="'+klik+'">'+ikon+'<span>'+label+'</span></button>'; };
  var nama=(typeof ME!=='undefined'&&ME&&ME.nama)?ME.nama:'';
  var peran=(el('uRole')&&el('uRole').textContent)||'';
  var diDasbor=!!document.querySelector('#nav_dashboard.active');
  var gelapKini=document.documentElement.getAttribute('data-theme')==='dark';
  var h='<div class="akun-kepala"><div class="akun-nama">'+esc(nama)+'</div><div class="akun-peran">'+esc(peran)+'</div></div>';
  h+=butir('akunProfil',IK.akun,'Pengaturan akun','menuAkunPilih(openProfile)');
  if(canDo('settings','view')) h+=butir('akunPengaturan',IK.atur,'Pengaturan aplikasi',"menuAkunPilih(function(){go('settings');})");
  var kedua='';
  if(canDo('dashboard','view')){
    kedua+=butir('akunLinkHarian',IK.harian,'Link Harian','menuAkunPilih(openLinkHarian)');
  }
  if(diDasbor) kedua+=butir('akunLayout',IK.layout,window.DASH_EDIT?'Selesai atur layout':'Atur layout dasbor','menuAkunPilih(toggleDashEdit)');
  /* Tema: lingkaran sapuannya berangkat dari foto profil (tombolnya), sesudah menu ditutup supaya menunya tidak
     ikut terpotret di halaman lama. */
  if(window.LZTema) kedua+='<button type="button" class="dropdown-item akun-butir akun-tema" id="akunTema" role="menuitem" onclick="menuAkunPilih(function(){LZTema.ganti(document.querySelector(\'.user-chip .avatar\'));})">'
    + LZTema.svg()+'<span>'+(gelapKini?'Tema terang':'Tema gelap')+'</span></button>';
  if(kedua) h+='<div class="akun-garis" role="separator"></div>'+kedua;
  var m=document.createElement('div');
  m.id='akunMenu'; m.className='akun-menu'; m.setAttribute('role','menu'); m.setAttribute('aria-label','Menu akun');
  m.innerHTML=h;
  document.body.appendChild(m);
  var r=chip.getBoundingClientRect(), lebar=Math.min(260, window.innerWidth-24);
  m.style.width=lebar+'px';
  m.style.top=Math.round(r.bottom+8)+'px';
  m.style.left=Math.round(Math.max(12, Math.min(r.right-lebar, window.innerWidth-lebar-12)))+'px';
  chip.setAttribute('aria-expanded','true');
}
document.addEventListener('click',function(e){
  var m=document.getElementById('akunMenu'); if(!m) return;
  if(m.contains(e.target)||(e.target.closest&&e.target.closest('.user-chip'))) return;
  tutupMenuAkun();
});
document.addEventListener('keydown',function(e){ if(e.key==='Escape') tutupMenuAkun(); });
window.addEventListener('resize',function(){ if(!menuAkunHp()) tutupMenuAkun(); });

/* ===== LEBAR MENU KIRI YANG BISA DIATUR =====
   Permintaan pemilik (9 Desember 2026): lebar tiap kolom dan menu bisa
   diatur. Bilah menu memakai SATU variabel --u-sisi untuk lebar, jarak isi,
   dan lebar label, jadi mengubah variabelnya sudah cukup — tidak ada angka
   lain yang harus ikut diingat. Pegangan ada di tepi kanan bilah; klik ganda
   mengembalikan lebar bawaan. Nilai disimpan di lz_nav_w (bukan di layout
   dasbor) supaya ikut terbawa ke semua halaman, bukan cuma dasbor. */
(function(){
  try{
    var MIN=200, MAKS=420;
    var pasang=function(w){ document.documentElement.style.setProperty('--u-sisi', Math.round(w)+'px'); };
    var baca=function(){
      try{ var v=parseFloat(localStorage.getItem('lz_nav_w')||''); return (v>=MIN&&v<=MAKS)?v:0; }catch(e){ return 0; }
    };
    var simpan=function(w){
      try{ if(w) localStorage.setItem('lz_nav_w',String(Math.round(w))); else localStorage.removeItem('lz_nav_w'); }catch(e){}
    };
    var awal=baca(); if(awal) pasang(awal);
    window.lzPasangNavW=pasang;
    var h=document.getElementById('tnResize');
    if(!h) return;
    var app=document.getElementById('appView');
    var geser=function(ev){
      if(window.matchMedia('(max-width:1023px)').matches) return;
      if(app && app.classList.contains('collapsed')) return;
      ev.preventDefault();
      try{ h.setPointerCapture(ev.pointerId); }catch(e){}
      var kiri=(document.getElementById('topnav')||h).getBoundingClientRect().left;
      var jalan=function(e){
        var w=Math.max(MIN,Math.min(MAKS,e.clientX-kiri));
        pasang(w);
      };
      var lepas=function(){
        h.removeEventListener('pointermove',jalan);
        h.removeEventListener('pointerup',lepas);
        h.removeEventListener('pointercancel',lepas);
        var w=(document.getElementById('topnav')||h).getBoundingClientRect().width;
        simpan(w);
      };
      h.addEventListener('pointermove',jalan);
      h.addEventListener('pointerup',lepas);
      h.addEventListener('pointercancel',lepas);
    };
    h.addEventListener('pointerdown',geser);
    h.addEventListener('dblclick',function(){ pasang(226); simpan(0); });
    h.addEventListener('keydown',function(e){
      var w=(document.getElementById('topnav')||h).getBoundingClientRect().width;
      if(e.key==='ArrowLeft'){ e.preventDefault(); pasang(Math.max(MIN,w-12)); simpan(Math.max(MIN,w-12)); }
      if(e.key==='ArrowRight'){ e.preventDefault(); pasang(Math.min(MAKS,w+12)); simpan(Math.min(MAKS,w+12)); }
    });
  }catch(e){}
})();
