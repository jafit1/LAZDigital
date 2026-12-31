'use strict';
const fs=require('fs'),path=require('path');
const engine=require('../api/_engine.js');
const skema=require('../lib/laz-skema.js');
const engineTeks=fs.readFileSync(path.join(__dirname,'..','api','_engine.js'),'utf8');
const app=fs.readFileSync(path.join(__dirname,'..','src','public','app.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'..','src','public','styles.css'),'utf8');
const runner=fs.readFileSync(path.join(__dirname,'jalankan-uji.js'),'utf8');
let ok=0,gagal=0;
function cek(n,c,i){if(c){ok++;console.log('  OK   |',n);}else{gagal++;console.log('  GAGAL|',n,i!==undefined?'-> '+JSON.stringify(i):'');}}

/* ---------- Uji bentuk ---------- */
cek('endpoint memeriksa izin modul yang sedang dibaca (bawaan Penghimpunan)',
  /var mode = \(String\(opsi\.mode \|\| ''\) === 'salur'\) \? 'salur' : 'himpun'/.test(engineTeks)
  && /_requirePerm\(t, mode === 'salur' \? 'pentasyarufan' : 'penghimpunan', 'view'\)/.test(engineTeks));
cek('tabel ashnaf penghimpunan hanya diisi bila berizin Pentasyarufan',
  /var bolehSalur = \(mode === 'salur'\) \|\| can\(u, 'pentasyarufan', 'view'\)/.test(engineTeks)
  && /if \(ashnafBoleh\) \{/.test(engineTeks));
cek('endpoint terdaftar di RPC',/REGISTRY\['apiRekapMemanjang'\]=apiRekapMemanjang/.test(engineTeks));
cek('sebelas baris penerimaan: daftar pemilik + Amil & Wakaf',/var REKAP_KAT = \['zakatPerorangan','zakatBadan','zakatFitrah','infakTerikat','infakUmum','csr','fidyah','qurban','dsklLain','amil','wakaf'\]/.test(engineTeks));
cek('Amil hanya dikategorikan bila subjenis/jurnal menyebut Penerimaan Amil',
  /var uraianAmil = String\(r\.program \|\| ''\) \+ ' ' \+ String\(r\.keterangan \|\| ''\)/.test(engineTeks)
  && /if \(\/amil\/\.test\(j\)\)/.test(engineTeks)
  && /penerimaan\\s\+amil/.test(engineTeks));
cek('jumlah jiwa memakai nama unik per bulan, bukan per transaksi',/namaKat\[kat\]\[m\]\[nama\] = 1/.test(engineTeks)&&/Object\.keys\(namaKat\[k\]\[i\]\)\.length/.test(engineTeks));
cek('infak terikat dirinci per program dari keterangan jurnal',/function _rekapProgramTerikat\(r\)/.test(engineTeks)&&/jpPecahUraian\(String\(r\.keterangan/.test(engineTeks));
cek('nama program disatukan: huruf, tanda baca, dan akhiran s',/function _rekapKunciProgram\(nama\)/.test(engineTeks)&&/w\.length >= 4 && \/s\$\/\.test\(w\)/.test(engineTeks));
cek('kantor disaring dengan resolusi layanan yang sama seperti laporan lain',/var namaK = resolveLayananName\(r, layanan, petaLayanan\)/.test(engineTeks));
cek('tab Rekap Bulanan terpasang di menu Laporan',/\['memanjang','Rekap Bulanan'\]/.test(app)&&/else if\(LAP_TAB==='memanjang'\)renderMemanjangForm\(\)/.test(app));
cek('layar memanggil endpoint dan menggambar empat tabel',/apiRekapMemanjang/.test(app)&&/function rmTabelA\(d/.test(app)&&/function rmTabelB\(d/.test(app)&&/function rmTabelC\(d/.test(app)&&/function rmTabelD\(d/.test(app));
cek('PDF A4 melintang, lingkup kantor jelas di paling atas',/function unduhRekapMemanjang\(\)/.test(app)&&/@page\{size:A4 landscape/.test(app)&&/<span class="l">Kantor<\/span><span class="k">/.test(app));
cek('PDF memakai font aplikasi (Inter + Plus Jakarta Sans)',/font-family:"Inter","Segoe UI"/.test(app)&&/font-family:"Plus Jakarta Sans","Inter"/.test(app));
cek('gaya tabel memanjang memakai tema aplikasi',/\.rm-tabel \.rm-nama\{[^}]*position:sticky/.test(css)&&/\.rm-kartu\{[^}]*var\(--glass-card\)/.test(css));
cek('tabel bisa digeser dan scrollbar horizontalnya terlihat',/\.rm-geser\{[^}]*scrollbar-width:thin !important/.test(css)&&/min-width:max-content/.test(css));
cek('pilihan kantor: seluruh, daerah sendiri, semua KL, lalu per kantor',/__daerah/.test(engineTeks)&&/__kl/.test(engineTeks)&&/Seluruh penghimpunan/.test(app)&&/Daerah sendiri/.test(app)&&/Semua KL \(KLL\/ULL\)/.test(app));
cek('uji tercatat di pelari utama',/test_rekap_memanjang\.js/.test(runner));
cek('Tabel A punya baris jumlah per kelompok (Zakat, Infak, Lainnya)',/Jumlah Zakat/.test(app)&&/Jumlah Infak/.test(app)&&/Jumlah Lainnya/.test(app)&&/rm-subtotal/.test(app));
cek('gaya baris jumlah ada di layar dan di CSS PDF',/\.rm-tabel \.rm-subtotal/.test(css)&&/\.rm-subtotal td/.test(app));

/* ---------- Uji perilaku (data karangan, bukan data lembaga) ---------- */
const SANDI='Admin12345';
let DB=null;
async function rpc(fn,args){
  const o=await engine.runRPC(DB,fn,args,{ip:'127.0.0.1',ua:'uji'});
  DB=o.db;
  return o.result;
}
(async()=>{
  const s={};
  for(const n of skema.NAMA_TABEL) s[n]=[];
  process.env.SETUP_ADMIN_PASSWORD=SANDI;
  DB=(await engine.runRPC({sheets:s,props:{}},'setup',[],{})).db;
  const SU=(await rpc('login',['superadmin',SANDI])).token;
  await rpc('apiSaveLayanan',[SU,{kode:'UJIA',nama:'Uji A',tipe:'KLL'}]);

  const H=async r=>rpc('apiSavePenghimpunan',[SU,r]);
  await H({tanggal:'2026-01-09',namaDonatur:'Amil Masuk',jenisDana:'Amil',subJenis:'Amil',program:'Penerimaan Amil',keterangan:'Penerimaan Amil Lain-lain',jumlah:12345,metode:'Transfer Bank'});
  await H({tanggal:'2026-01-10',namaDonatur:'Bukan Penerimaan',jenisDana:'Amil',subJenis:'Hak Amil Zakat',program:'Alokasi Hak Amil',keterangan:'Hak Amil Zakat',jumlah:7777,metode:'Transfer Bank'});
  await H({tanggal:'2026-01-05',namaDonatur:'Hamba Allah',jenisDana:'Zakat',subJenis:'Zakat Mal',jumlah:100000,metode:'Transfer Bank'});
  await H({tanggal:'2026-01-06',namaDonatur:'Hamba Allah',jenisDana:'Zakat',subJenis:'Zakat Mal',jumlah:50000,metode:'Transfer Bank'});
  await H({tanggal:'2026-01-07',namaDonatur:'PT Maju',jenisDana:'Zakat',subJenis:'Zakat Mal',tipeDonatur:'Lembaga/Perusahaan',jumlah:200000,metode:'Transfer Bank'});
  await H({tanggal:'2026-01-08',namaDonatur:'Fitrah Satu',jenisDana:'Zakat',subJenis:'Zakat Fitrah',jumlah:30000,metode:'Cash/Tunai'});
  await H({tanggal:'2026-02-01',namaDonatur:'Hamba Allah',jenisDana:'Infak',subJenis:'Infak Terikat',pilar:'Pendidikan',program:'Step For Dream',keterangan:'Infak Terikat Step For Dream',jumlah:70000,metode:'Transfer Bank'});
  await H({tanggal:'2026-02-02',namaDonatur:'KLL Uji A',jenisDana:'Infak',subJenis:'Infak Terikat',pilar:'Kesehatan',program:'Asy Syifa',keterangan:'Infak Terikat Asy Syifa',jumlah:90000,metode:'Transfer Bank'});
  await H({tanggal:'2026-02-03',namaDonatur:'Munfik X',jenisDana:'Infak',subJenis:'Infak Umum',jumlah:40000,metode:'Cash/Tunai'});
  await H({tanggal:'2026-02-04',namaDonatur:'Hamba Allah',jenisDana:'Infak',subJenis:'Infak Terikat',pilar:'Pendidikan',program:'step for dreams',keterangan:'Infak Terikat step for dreams',jumlah:30000,metode:'Transfer Bank'});
  await H({tanggal:'2026-02-05',namaDonatur:'Donatur Z',jenisDana:'Infak',subJenis:'Infak Terikat',pilar:'Pendidikan',program:'Step for Dream',keterangan:'Infak Terikat Step for Dream',jumlah:20000,metode:'Transfer Bank'});
  await H({tanggal:'2026-03-01',namaDonatur:'Qurban Y',jenisDana:'Infak',subJenis:'Infak Umum',pilar:'Qurban',jumlah:120000,metode:'Transfer Bank'});
  await H({tanggal:'2026-04-10',namaDonatur:'Hamba Allah',jenisDana:'Infak',subJenis:'Infak Terikat',program:'Ponpes Asy Syifa',jumlah:10000,metode:'Transfer Bank'});
  await H({tanggal:'2026-04-11',namaDonatur:'Hamba Allah',jenisDana:'Infak',subJenis:'Infak Terikat',program:'Asy Syifa',jumlah:5000,metode:'Transfer Bank'});
  await H({tanggal:'2026-04-12',namaDonatur:'Hamba Allah',jenisDana:'Infak',subJenis:'Infak Terikat',program:'Terikat Peduli Guru',jumlah:4000,metode:'Transfer Bank'});
  await H({tanggal:'2026-04-13',namaDonatur:'Hamba Allah',jenisDana:'Infak',subJenis:'Infak Terikat',program:'alquran sumatera',jumlah:3000,metode:'Transfer Bank'});
  await H({tanggal:'2026-04-14',namaDonatur:'Hamba Allah',jenisDana:'Infak',subJenis:'Infak Terikat',program:'Al Quran Unit Layanan',jumlah:2000,metode:'Transfer Bank'});
  await H({tanggal:'2026-04-15',namaDonatur:'Hamba Allah',jenisDana:'Infak',subJenis:'Infak Terikat',program:'Kado Rmadhan',jumlah:1000,metode:'Transfer Bank'});
  await H({tanggal:'2026-04-16',namaDonatur:'Hamba Allah',jenisDana:'Infak',subJenis:'Infak Terikat',program:'Pengadaan Mobil Ambulan',jumlah:800,metode:'Transfer Bank'});
  await H({tanggal:'2026-04-17',namaDonatur:'Hamba Allah',jenisDana:'Infak',subJenis:'Infak Terikat',program:'Operasional Ambulanmu',jumlah:700,metode:'Transfer Bank'});
  await H({tanggal:'2026-04-01',namaDonatur:'KLL Uji A',jenisDana:'Infak',subJenis:'Infak Umum',jumlah:25000,metode:'Transfer Bank'});
  await H({tanggal:'2026-04-02',namaDonatur:'Donatur Daerah',jenisDana:'Infak',subJenis:'Infak Umum',jumlah:15000,metode:'Transfer Bank'});
  await H({tanggal:'2025-12-31',namaDonatur:'Tahun Lalu',jenisDana:'Zakat',subJenis:'Zakat Mal',jumlah:999000,metode:'Transfer Bank'});
  /* Baris hasil impor jurnal disimpan sebagai waktu UTC: transaksi 1 Februari
     WIB tertulis 2026-01-31T17:00:00.000Z. Kalau tanggalnya dipotong apa
     adanya, uang itu masuk Januari dan Februari kehilangan. Diukur pada
     cadangan 9 Desember 2026: November kelebihan Rp209.668.540, Desember
     kurang Rp210.999.340, hanya karena pemotongan ini. */
  await H({tanggal:'2026-01-31T17:00:00.000Z',namaDonatur:'Awal Februari',jenisDana:'Zakat',subJenis:'Zakat Mal',jumlah:55000,metode:'Transfer Bank'});
  /* Transaksi 1 Januari 2026 WIB tertulis 2025-12-31T17:00:00.000Z. Kalau
     tahunnya dipotong apa adanya, uang ini hilang sama sekali dari rekap
     2026 padahal jurnal mencatatnya sebagai penerimaan tahun itu. */
  await H({tanggal:'2025-12-31T17:00:00.000Z',namaDonatur:'Awal Tahun',jenisDana:'Zakat',subJenis:'Zakat Mal',jumlah:66000,metode:'Transfer Bank'});
  /* Bagi hasil rekening amil uang masuk yang nyata di jurnal. Diukur pada
     cadangan 9 Desember 2026: tanpa baris ini Rekap Penghimpunan 2026 kurang
     Rp4.780.104 dibanding jurnal. "Hak Amil" tetap bukan penerimaan. */
  await H({tanggal:'2026-01-11',namaDonatur:'Bank',jenisDana:'Amil',subJenis:'Bagi Hasil Bank',keterangan:'Bagi hasil bank amil',jumlah:4321,metode:'Transfer Bank'});
  await rpc('apiSavePentasyarufan',[SU,{tanggal:'2026-01-20',ashnaf:'Fakir',program:'Bantuan Uji',sumberDana:'Zakat',namaPenerima:'Penerima Uji',jumlah:50000,metode:'Transfer Bank'}]);

  const r=await rpc('apiRekapMemanjang',[SU,{tahun:2026}]);
  cek('zakat perorangan Januari: Rp216.000 dari 2 jiwa (termasuk transaksi 1 Januari WIB)',r.penerimaan.zakatPerorangan[0].n===216000&&r.penerimaan.zakatPerorangan[0].j===2,r.penerimaan.zakatPerorangan[0]);
  cek('transaksi bertanggal UTC 1 Februari WIB masuk kolom Februari, bukan Januari',r.penerimaan.zakatPerorangan[1].n===55000&&r.penerimaan.zakatPerorangan[1].j===1,r.penerimaan.zakatPerorangan[1]);
  cek('zakat badan Januari: Rp200.000, 1 jiwa',r.penerimaan.zakatBadan[0].n===200000&&r.penerimaan.zakatBadan[0].j===1,r.penerimaan.zakatBadan[0]);
  cek('zakat fitrah masuk barisnya sendiri',r.penerimaan.zakatFitrah[0].n===30000,r.penerimaan.zakatFitrah[0]);
  cek('infak terikat Februari: Rp210.000 dari 3 jiwa',r.penerimaan.infakTerikat[1].n===210000&&r.penerimaan.infakTerikat[1].j===3,r.penerimaan.infakTerikat[1]);
  cek('qurban Maret dipisah ke DSKL - Qurban',r.penerimaan.qurban[2].n===120000&&r.penerimaan.infakUmum[2].n===0,r.penerimaan.qurban[2]);
  cek('komponen A. Muzaki Januari = 4 nama unik',r.komponen.muzaki[0]===4,r.komponen.muzaki[0]);
  cek('A.1 Muzaki Badan = 1, A.2 Perorangan = 3',r.komponen.muzakiBadan[0]===1&&r.komponen.muzakiPerorangan[0]===3,[r.komponen.muzakiBadan[0],r.komponen.muzakiPerorangan[0]]);
  cek('B. Munfik Februari = 4 nama unik (terikat 3 + umum 1)',r.komponen.munfik[1]===4,r.komponen.munfik[1]);
  cek('C. Mudhohi Maret = 1',r.komponen.mudhohi[2]===1,r.komponen.mudhohi[2]);
  cek('penyaluran Fakir Januari = Rp50.000 di tabel ashnaf',r.ashnaf.Fakir[0]===50000,r.ashnaf.Fakir[0]);
  cek('program terikat dirinci per program, ejaan mirip disatukan',(function(){
    var kunci=Object.keys(r.programTerikat).filter(function(k){return /^step for dream$/i.test(k);});
    return kunci.length===1 && r.programTerikat[kunci[0]][1]===120000;
  })(),r.programTerikat);
  cek('nama program dibakukan: Asy Syifa, Peduli Guru, Mushaf Al Quran, Kado Ramadhan',
    r.programTerikat['Pembangunan Pondok Pesantren Asy Syifa'][3]===15000&&
    r.programTerikat['Peduli Guru'][3]===4000&&
    r.programTerikat['Mushaf Al Quran'][3]===5000&&
    r.programTerikat['Kado Ramadhan'][3]===1000&&
    Object.keys(r.programTerikat).filter(function(k){return /asy syifa/i.test(k);}).length===1, r.programTerikat);
  cek('ambulan digabung, operasional ambulan tetap sendiri',
    r.programTerikat['Ambulan'][3]===800&&r.programTerikat['Operasional Ambulanmu'][3]===700,
    {a:r.programTerikat['Ambulan']&&r.programTerikat['Ambulan'][3],b:r.programTerikat['Operasional Ambulanmu']&&r.programTerikat['Operasional Ambulanmu'][3]});
  cek('kamus nama baku program dipakai mesin',/var REKAP_PROGRAM_ALIAS = \{/.test(engineTeks)&&/_rekapNamaProgramBaku\(_rekapProgramTerikat\(r\)\)/.test(engineTeks));
  cek('baris tahun lalu tidak ikut',r.penerimaan.zakatPerorangan[11].n===0,r.penerimaan.zakatPerorangan[11]);
  cek('Amil mengambil Penerimaan Amil + bagi hasil rekening amil, bukan Hak Amil',r.penerimaan.amil[0].n===16666&&r.komponen.muzaki[0]===4,r.penerimaan.amil[0]);
  cek('total seluruh bucket = Rp954.166 (tidak ada uang hilang)',(function(){var tot=0;Object.keys(r.penerimaan).forEach(function(k){r.penerimaan[k].forEach(function(c){tot+=c.n;});});return tot===954166;})(),
    (function(){var tot=0;Object.keys(r.penerimaan).forEach(function(k){r.penerimaan[k].forEach(function(c){tot+=c.n;});});return tot;})());

  /* Rincian per PILAR (permintaan pemilik, 31 Desember 2026): rekap bulanan
     per kantor harus bisa dipecah menurut pilar, dan jumlah seluruh pilar
     wajib sama dengan total penerimaan — kalau tidak, ada uang yang hilang
     dari rincian. */
  cek('rincian pilar ikut dikirim dan jumlahnya sama dengan total penerimaan',(function(){
    var tot=0;Object.keys(r.pilar).forEach(function(k){r.pilar[k].forEach(function(v){tot+=v;});});
    var harap=0;Object.keys(r.penerimaan).forEach(function(k){r.penerimaan[k].forEach(function(c){harap+=c.n;});});
    return tot===harap&&tot>0;
  })(), r.pilar);
  cek('pilar Pendidikan Februari Rp120.000, Kesehatan Rp90.000, Qurban Maret Rp120.000',
    r.pilar['Pendidikan'][1]===120000&&r.pilar['Kesehatan'][1]===90000&&r.pilar['Qurban'][2]===120000, r.pilar);
  cek('baris tanpa kolom pilar tetap muncul dengan label jenis dananya',
    r.pilar['Zakat Mal']&&r.pilar['Zakat Mal'][0]===416000, r.pilar['Zakat Mal']);

  const rS=await rpc('apiRekapMemanjang',[SU,{tahun:2026,mode:'salur'}]);
  cek('mode pentasyarufan juga punya rincian pilar dan jumlahnya sama dengan total',(function(){
    var tot=0;Object.keys(rS.pilar).forEach(function(k){rS.pilar[k].forEach(function(v){tot+=v;});});
    var harap=0;Object.keys(rS.penerimaan).forEach(function(k){rS.penerimaan[k].forEach(function(c){harap+=c.n;});});
    return tot===harap&&tot===50000;
  })(), rS.pilar);

  /* Baris jumlah per kelompok di Tabel A (permintaan pemilik, 11 Desember
     2026): di bawah tiga komponen Zakat ada jumlahnya, begitu pula Infak dan
     Lainnya. Fungsi diambil apa adanya dari app.js supaya yang diuji adalah
     yang dikirim. */
  {
    const ambilFungsi=(nama)=>{
      const i=app.indexOf('function '+nama+'(');
      if(i<0) throw new Error('fungsi '+nama+' tidak ada di app.js');
      let dalam=0, mulai=app.indexOf('{',i);
      for(let j=mulai;j<app.length;j++){
        if(app[j]==='{') dalam++;
        else if(app[j]==='}'){ dalam--; if(!dalam) return app.slice(i,j+1); }
      }
      throw new Error('kurung fungsi '+nama+' tidak tertutup');
    };
    const awalB=app.indexOf('var RM_BARIS =');
    const akhirB=app.indexOf('];',awalB)+2;
    const kepala=app.slice(app.indexOf('var RM_MODE ='),akhirB);
    const buat=new Function(kepala+';'+ambilFungsi('rmSalur')+';'+ambilFungsi('rmLabelBaris')+';'+ambilFungsi('rmTotalTeks')+';'+ambilFungsi('rmUang')+';'+ambilFungsi('rmKepala')+';'+ambilFungsi('rmTabelA')+';return {rmTabelA};');
    const htmlA=buat().rmTabelA(r,1,2);
    const barisJumlah=(label)=>{
      const m=htmlA.match(new RegExp('Jumlah '+label+'[\\s\\S]*?</tr>'));
      return m?m[0]:'';
    };
    cek('baris Jumlah Zakat Januari = Rp446.000 dan 4 jiwa muzaki',
      barisJumlah('Zakat').indexOf('446.000')>=0 && barisJumlah('Zakat').indexOf('>4<')>=0, barisJumlah('Zakat').slice(0,220));
    cek('baris Jumlah Infak Februari = Rp250.000',
      barisJumlah('Infak').indexOf('250.000')>=0, barisJumlah('Infak').slice(0,220));
    cek('baris Jumlah Lainnya Januari = Penerimaan Amil Rp16.666',
      barisJumlah('Lainnya').indexOf('16.666')>=0, barisJumlah('Lainnya').slice(0,220));
    cek('tiga baris jumlah tergambar di Tabel A', (htmlA.match(/rm-subtotal/g)||[]).length===3, (htmlA.match(/rm-subtotal/g)||[]).length);
  }

  const rK=await rpc('apiRekapMemanjang',[SU,{tahun:2026,kantor:'KLL Uji A'}]);
  cek('saringan kantor KLL Uji A: infak umu April hanya Rp25.000',rK.penerimaan.infakUmum[3].n===25000,rK.penerimaan.infakUmum[3]);
  cek('saringan kantor KLL Uji A: infak terikat Feb Rp90.000',rK.penerimaan.infakTerikat[1].n===90000,rK.penerimaan.infakTerikat[1]);

  const rB=await rpc('apiRekapMemanjang',[SU,{tahun:2026,bulanDari:2,bulanSampai:2}]);
  cek('rentang bulan Feb saja: Januari kosong, Februari terisi',rB.penerimaan.zakatPerorangan[0].n===0&&rB.penerimaan.infakTerikat[1].n===210000,[rB.penerimaan.zakatPerorangan[0].n,rB.penerimaan.infakTerikat[1].n]);

  const rD=await rpc('apiRekapMemanjang',[SU,{tahun:2026,kantor:'__daerah'}]);
  cek('mode Daerah sendiri: zakat Jan Rp216.000 + badan Rp200.000 + fitrah Rp30.000, infak terikat hanya milik daerah',
    rD.penerimaan.zakatPerorangan[0].n===216000&&rD.penerimaan.zakatBadan[0].n===200000&&rD.penerimaan.zakatFitrah[0].n===30000&&rD.penerimaan.infakTerikat[1].n===120000,
    [rD.penerimaan.zakatPerorangan[0].n,rD.penerimaan.zakatBadan[0].n,rD.penerimaan.zakatFitrah[0].n,rD.penerimaan.infakTerikat[1].n]);
  cek('mode Daerah sendiri: infak umum April hanya donatur daerah Rp15.000',rD.penerimaan.infakUmum[3].n===15000,rD.penerimaan.infakUmum[3]);
  const rKL=await rpc('apiRekapMemanjang',[SU,{tahun:2026,kantor:'__kl'}]);
  cek('mode Semua KL: hanya baris KLL/ULL (terikat Feb Rp90.000, umum April Rp25.000)',rKL.penerimaan.infakTerikat[1].n===90000&&rKL.penerimaan.infakUmum[3].n===25000,[rKL.penerimaan.infakTerikat[1].n,rKL.penerimaan.infakUmum[3].n]);

  /* Kantor uang muka dibaca dari kolom `layanan` (31 Desember 2026). Dulu
     baris UangMuka masuk tanpa penunjuk kantor, sehingga keterangan seperti
     "Uang Muka Program Infak" dipotong mesin menjadi nama kantor bayangan.
     Uji ini memakai keterangan yang menyebut kantor LAIN: kalau kolom layanan
     diabaikan, uangnya akan mendarat di kantor yang salah. */
  cek('kantor uang muka diambil dari kolom layanan, bukan dari keterangan',
    /layananId: idNamaLayanan\[_norm\(String\(r\.layanan \|\| ''\)\)\] \|\| ''/.test(engineTeks));
  const shU = DB.sheets['UangMuka'];
  const tambahUmp = (o) => shU.push(shU[0].map((k) => (o[k] !== undefined ? o[k] : '')));
  tambahUmp({ id:'uji-ump-1', tanggal:'2026-05-10', jenis:'keluar', dana:'Infak', layanan:'KLL Uji A',
    nominal:900000, keterangan:'Uang Muka Program Lazismu Daerah Bantul', section:'UMP PROGRAM INFAK' });
  tambahUmp({ id:'uji-ump-2', tanggal:'2026-05-11', jenis:'keluar', dana:'Infak', layanan:'KLL Belum Terdaftar',
    nominal:100000, keterangan:'Uang Muka Program KLL Uji A', section:'UMP PROGRAM INFAK' });
  const rU = await rpc('apiRekapMemanjang',[SU,{tahun:2026,mode:'salur',bulanDari:5,bulanSampai:5}]);
  const umpKantor = (r) => r.pilar['Uang muka program'] ? r.pilar['Uang muka program'][4] : 0;
  cek('uang muka Rp1.000.000 utuh di total penyaluran Mei', umpKantor(rU)===1000000, umpKantor(rU));
  const rUa = await rpc('apiRekapMemanjang',[SU,{tahun:2026,mode:'salur',bulanDari:5,bulanSampai:5,kantor:'KLL Uji A'}]);
  cek('saringan kantor KLL Uji A: uang muka Rp1.000.000 (kolom layanan + keterangan)', umpKantor(rUa)===1000000, umpKantor(rUa));
  const rUd = await rpc('apiRekapMemanjang',[SU,{tahun:2026,mode:'salur',bulanDari:5,bulanSampai:5,kantor:'__daerah'}]);
  cek('uang muka tidak bocor ke Daerah', umpKantor(rUd)===0, umpKantor(rUd));
  cek('layanan yang tidak terdaftar tetap dibaca dari keterangan (perilaku lama dijaga)',
    rU.pilar['Uang muka program'][4]===1000000, rU.pilar['Uang muka program']);

  console.log('\ntest_rekap_memanjang.js  '+ok+'/'+(ok+gagal)+(gagal?' ADA YANG GAGAL':' SEMUA LULUS'));
  process.exit(gagal?1:0);
})().catch(e=>{console.error('GAGAL TOTAL:',e);process.exit(1);});
