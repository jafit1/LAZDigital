/* Uji Rekap Bulanan Pentasyarufan (permintaan pemilik, 9 Desember 2026).
 *
 * Pemilik meminta submenu di dalam "Rekap Bulanan": satu untuk Penghimpunan
 * (yang sudah ada) dan satu untuk Pentasyarufan. Skemanya harus sama persis,
 * yang berbeda hanya tabel yang dibaca. Dua hal yang mudah salah dan karena
 * itu diukur di sini:
 *
 *  1. KANTOR. Pentasyarufan tidak punya kolom layananId. Baris yang menulis
 *     "KLL Kota Contoh" atau "ULL Masjid Contoh" di nama penerima HARUS masuk
 *     kantor itu, bukan jatuh ke Penghimpunan Daerah. Baris tanpa penanda
 *     kantor tetap milik Daerah.
 *  2. GRAFIK PERTUMBUHAN di samping kanan tabel. Letaknya diukur, bukan
 *     dilihat: di 1280 kolom grafik harus di sebelah KANAN tabel, di 390
 *     harus menumpuk di bawahnya, dan tidak boleh menimbulkan gulir mendatar.
 *
 * Datanya BUATAN, bukan data lembaga.
 *
 *   node tools/test_rekap_pentasyarufan.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

function muatPlaywright() {
  for (const p of ['playwright', '/opt/node-tools/node_modules/playwright']) {
    try { return require(p); } catch (_) { /* coba berikutnya */ }
  }
  console.error('\nPlaywright belum terpasang: npm i -D playwright\n');
  process.exit(2);
}
const { chromium } = muatPlaywright();
const CHROMIUM = require('./_luncurkan.js')(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
const AKAR = path.join(__dirname, '..');
const PUBLIK = path.join(AKAR, 'src', 'public');
const engine = require(path.join(AKAR, 'api', '_engine.js'));
const skema = require(path.join(AKAR, 'lib', 'laz-skema.js'));
const engineTeks = fs.readFileSync(path.join(AKAR, 'api', '_engine.js'), 'utf8');
const app = fs.readFileSync(path.join(AKAR, 'src', 'public', 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(AKAR, 'src', 'public', 'styles.css'), 'utf8');
const indexHtml = fs.readFileSync(path.join(AKAR, 'src', 'public', 'index.html'), 'utf8');
const runner = fs.readFileSync(path.join(AKAR, 'tools', 'jalankan-uji.js'), 'utf8');

let ok = 0, gagal = 0;
const cek = (nama, syarat, info) => {
  if (syarat) { ok++; console.log('  OK   |', nama); }
  else { gagal++; console.log('  GAGAL|', nama, info === undefined ? '' : String(JSON.stringify(info)).slice(0, 300)); }
};

const SANDI = 'Admin12345';
const TAHUN = 2026;
let DB = null, TOKEN = '', LAY = {};

function tambahBaris(nama, o) {
  const t = DB.sheets[nama], h = t[0];
  t.push(h.map((k) => (o[k] === undefined ? '' : o[k])));
}
async function rpc(fn, args) {
  const out = await engine.runRPC(DB, fn, args, {});
  DB = out.db; return out.result;
}
async function galat(fn, args) {
  try { await rpc(fn, args); return ''; } catch (e) { return e.message || String(e); }
}

/* ---------- A. Bentuk kode: submenu, mode, dan grafik ---------- */
console.log('\n=== A. BENTUK KODE ===');
cek('endpoint membaca opsi.mode dan memeriksa izin modul yang sesuai',
  /var mode = \(String\(opsi\.mode \|\| ''\) === 'salur'\) \? 'salur' : 'himpun'/.test(engineTeks)
  && /_requirePerm\(t, mode === 'salur' \? 'pentasyarufan' : 'penghimpunan', 'view'\)/.test(engineTeks));
cek('tabel pentasyarufan punya penggolong sendiri, bukan memakai jenis dana penghimpunan',
  /function _rekapKategoriSalur\(r\)/.test(engineTeks));
cek('Rekap Pentasyarufan membaca UMP dari tabel UangMuka dan melewati LPJ',
  /readAll\(SHEETS\.UANGMUKA\)/.test(engineTeks)
  && /LPJ bukan pengeluaran kas kedua/.test(engineTeks)
  && /\^UMP\\s\+LPJ\\b\|\^LPJ\\s\+UMP\\b/.test(engineTeks)
  && /_ump: true/.test(engineTeks));
cek('jawaban menyebut modenya supaya layar tidak menebak',
  /mode: mode, tahun: tahun/.test(engineTeks));
cek('layar punya submenu Rekap Bulanan Penghimpunan dan Pentasyarufan',
  /Rekap Bulanan Penghimpunan/.test(app) && /Rekap Bulanan Pentasyarufan/.test(app) && /function rmSetMode\(/.test(app));
cek('submenu Pentasyarufan hanya muncul bila akun berhak melihat pentasyarufan',
  /canDo\('pentasyarufan', ?'view'\)/.test(app));
cek('grafik pertumbuhan digambar di kanan panel saringan, bukan di kanan tabel',
  /function rmKartuGrafik\(/.test(app) && /Pertumbuhan /.test(app)
  && /class="rm-atas"/.test(app) && /id="rmGrafikSlot" class="rm-sisi"/.test(app));
cek('gaya dua kolom, panel ringkas, dan penumpukan HP ada di styles.css',
  /\.rm-atas\{[^}]*grid-template-columns:minmax\(0,1fr\) minmax\(340px,48%\)[^}]*align-items:stretch/.test(css)
  && /\.rm-atas \.lap-panel\{[^}]*height:100%/.test(css)
  && /@media \(max-width:1100px\)\{\.rm-atas\{grid-template-columns:minmax\(0,1fr\)/.test(css));
cek('uji tercatat di pelari utama', /test_rekap_pentasyarufan\.js/.test(runner));
cek('layar pembuka tidak lagi memakai batang pemuat, animasi logo tetap',
  !/class="lz-bar"/.test(indexHtml) && /id="bootLama"/.test(indexHtml) && /LZLogo\.muat/.test(app));
cek('pindah tab ditandai ringan supaya tidak memicu selubung logo',
  /function go\(view\)\{\s*__ringanMulai\(\)/.test(app)
  && /function setLapTab\(t\)\{\s*__ringanMulai\(\)/.test(app)
  && /if \(adaData\) \{ __ringanMulai\(\)/.test(app));

/* ---------- B. Perilaku mesin ---------- */
async function siapkanDB() {
  const s = {};
  for (const n of skema.NAMA_TABEL) s[n] = [];
  process.env.SETUP_ADMIN_PASSWORD = SANDI;
  DB = (await engine.runRPC({ sheets: s, props: {} }, 'setup', [], {})).db;
  const r = await rpc('login', ['superadmin', SANDI]);
  TOKEN = r.token;
  for (const [tipe, nama] of [['KLL', 'Kota Contoh'], ['ULL', 'Masjid Contoh']]) {
    await rpc('apiSaveLayanan', [TOKEN, { tipe, nama, aktif: 'true' }]);
  }
  const t = DB.sheets.Layanan, h = t[0];
  t.slice(1).forEach((x) => { LAY[x[h.indexOf('nama')]] = x[h.indexOf('id')]; });

  /* Satu baris penghimpunan besar: kalau mode salur membaca tabel yang salah,
     angkanya akan muncul di Januari dan uji ini menangkapnya. */
  tambahBaris('Penghimpunan', { id: 'h1', tanggal: TAHUN + '-01-05', jenisDana: 'Infak', subJenis: 'Infak Umum',
    namaDonatur: 'Donatur Himbun', jumlah: 9999999, metode: 'Transfer Bank' });

  const P = async (o) => rpc('apiSavePentasyarufan', [TOKEN, o]);
  /* Januari. Dua baris menulis KLL di nama penerima: harus masuk kantor itu. */
  await P({ tanggal: TAHUN + '-01-05', ashnaf: 'Fakir', sumberDana: 'Zakat', program: '',
    namaPenerima: 'KLL Kota Contoh', jumlah: 1000000, metode: 'Cash/Tunai' });
  await P({ tanggal: TAHUN + '-01-06', ashnaf: 'Miskin', sumberDana: 'Zakat', program: '',
    namaPenerima: 'Penerima Daerah', jumlah: 500000, metode: 'Cash/Tunai' });
  await P({ tanggal: TAHUN + '-01-07', ashnaf: 'Fakir', sumberDana: 'Infak', program: 'Beasiswa Anak Negeri',
    namaPenerima: 'KLL Kota Contoh', jumlah: 300000, metode: 'Transfer Bank' });
  await P({ tanggal: TAHUN + '-01-08', ashnaf: 'Fakir', sumberDana: 'Infak', program: 'Beasiswa Anak Negeri',
    namaPenerima: 'ULL Masjid Contoh', jumlah: 150000, metode: 'Transfer Bank' });
  /* Februari. */
  await P({ tanggal: TAHUN + '-02-01', ashnaf: 'Miskin', sumberDana: 'Infak', program: '',
    namaPenerima: 'Penerima Umum', jumlah: 200000, metode: 'Cash/Tunai' });
  await P({ tanggal: TAHUN + '-02-02', ashnaf: 'Fakir', sumberDana: 'Qurban', program: '',
    namaPenerima: 'Penerima Qurban', jumlah: 400000, metode: 'Cash/Tunai' });
  await P({ tanggal: TAHUN + '-02-03', ashnaf: 'Fakir', sumberDana: 'Amil', program: '',
    namaPenerima: 'Penerima Amil', jumlah: 100000, metode: 'Transfer Bank' });
  /* UMP keluar ke kantor dicatat di tabel UangMuka (bukan Pentasyarufan).
     Rekap harus membacanya sebagai penyaluran; LPJ di Pentasyarufan hanya
     pertanggungjawaban dan tidak boleh menambah nominal lagi. */
  tambahBaris('UangMuka', { id: 'u1', tanggal: TAHUN + '-02-04', jenis: 'keluar', dana: 'Infak',
    layanan: 'KLL Kota Contoh', akun: 'Bank Contoh', nominal: 250000,
    keterangan: 'KLL Kota Contoh Uang Muka Program Infak Terikat', section: 'UMP INFAK' });
  tambahBaris('UangMuka', { id: 'u2', tanggal: TAHUN + '-02-06', jenis: 'keluar', dana: 'Zakat',
    layanan: 'Lainnya', akun: 'Bank Contoh', nominal: 125000,
    keterangan: 'Uang Muka Program Zakat', section: 'UMP ZAKAT' });
  tambahBaris('UangMuka', { id: 'u3', tanggal: TAHUN + '-02-07', jenis: 'kembali', dana: 'Infak',
    layanan: 'KLL Kota Contoh', akun: 'Bank Contoh', nominal: 25000,
    keterangan: 'Pengembalian UMP KLL Kota Contoh Program Infak Terikat', section: 'PENGEMBALIAN UMP' });
  /* Bukan UMP: biaya administrasi bank tidak boleh ikut penyaluran. */
  tambahBaris('UangMuka', { id: 'u4', tanggal: TAHUN + '-02-08', jenis: 'keluar', dana: 'Infak',
    layanan: 'Lainnya', akun: 'Bank Contoh', nominal: 6500,
    keterangan: 'Biaya administrasi bank', section: 'BIAYA ADMINISTRASI BANK' });
  await P({ tanggal: TAHUN + '-02-05', section: 'UMP LPJ INFAK', ashnaf: 'Fi Sabilillah', sumberDana: 'Infak', program: 'Pendidikan', namaPenerima: 'KLL Kota Contoh', jumlah: 250000, metode: 'Transfer Bank' });
  /* Maret. Penerima berbentuk lembaga: masuk hitungan badan. */
  await P({ tanggal: TAHUN + '-03-01', ashnaf: 'Fakir', sumberDana: 'Zakat', program: 'Bantuan Yayasan Pendidikan',
    namaPenerima: 'Yayasan Al Hikmah', jumlah: 700000, metode: 'Transfer Bank' });
  await P({ tanggal: TAHUN + '-03-02', ashnaf: 'Miskin', sumberDana: 'Wakaf', program: '',
    namaPenerima: 'Penerima Wakaf', jumlah: 50000, metode: 'Cash/Tunai' });
}

(async () => {
  await siapkanDB();

  console.log('\n=== B. MESIN: DATA DAN KANTOR ===');
  const himpun = await rpc('apiRekapMemanjang', [TOKEN, { tahun: TAHUN }]);
  const salur = await rpc('apiRekapMemanjang', [TOKEN, { tahun: TAHUN, mode: 'salur' }]);

  cek('mode bawaan tetap penghimpunan', himpun.mode === 'himpun' && himpun.penerimaan.infakUmum[0].n === 9999999,
    himpun.penerimaan.infakUmum[0]);
  cek('mode salur membaca Pentasyarufan, bukan Penghimpunan', salur.mode === 'salur'
    && salur.penerimaan.infakUmum[0].n === 0 && salur.penerimaan.infakTerikat[0].n === 450000,
    [salur.penerimaan.infakUmum[0].n, salur.penerimaan.infakTerikat[0].n]);
  cek('skema jawaban sama persis dengan penghimpunan',
    Object.keys(salur.penerimaan).join() === Object.keys(himpun.penerimaan).join()
    && Object.keys(salur.komponen).join() === Object.keys(himpun.komponen).join()
    && Object.keys(salur.ashnaf).join() === Object.keys(himpun.ashnaf).join()
    && salur.penerimaan.infakTerikat.length === 12,
    [Object.keys(salur.penerimaan), Object.keys(salur.komponen)]);
  cek('zakat Januari terpisah perorangan Rp500.000 dan badan Rp1.000.000',
    salur.penerimaan.zakatPerorangan[0].n === 500000 && salur.penerimaan.zakatBadan[0].n === 1000000,
    [salur.penerimaan.zakatPerorangan[0].n, salur.penerimaan.zakatBadan[0].n]);
  cek('total Januari Rp1.950.000, tidak ada uang hilang',
    (function () {
      let t = 0;
      Object.keys(salur.penerimaan).forEach((k) => { t += salur.penerimaan[k][0].n; });
      return t === 1950000;
    })(),
    (function () {
      let t = 0;
      Object.keys(salur.penerimaan).forEach((k) => { t += salur.penerimaan[k][0].n; });
      return t;
    })());
  cek('Qurban, Amil, dan Wakaf masuk barisnya sendiri',
    salur.penerimaan.qurban[1].n === 400000 && salur.penerimaan.amil[1].n === 100000
    && salur.penerimaan.wakaf[2].n === 50000,
    [salur.penerimaan.qurban[1].n, salur.penerimaan.amil[1].n, salur.penerimaan.wakaf[2].n]);
  cek('penerima lembaga dihitung sebagai badan', salur.penerimaan.zakatBadan[2].n === 700000,
    salur.penerimaan.zakatBadan[2]);

  /* Total = orang unik, bukan jumlah baris. "KLL Kota Contoh" menerima zakat
     dan infak di bulan yang sama, jadi dihitung sekali: 3, bukan 4. */
  cek('hitungan jiwa penerima: zakat 2 nama, infak 2 nama, total unik 3',
    salur.komponen.muzaki[0] === 2 && salur.komponen.munfik[0] === 2
    && salur.komponen.total[0] === 3,
    [salur.komponen.muzaki[0], salur.komponen.munfik[0], salur.komponen.total[0]]);
  cek('badan dan perorangan zakat Januari masing-masing 1', salur.komponen.muzakiBadan[0] === 1
    && salur.komponen.muzakiPerorangan[0] === 1,
    [salur.komponen.muzakiBadan[0], salur.komponen.muzakiPerorangan[0]]);
  /* Februari: UMP Infak Rp250.000 (UangMuka) + UMP Zakat Rp125.000 dikurangi
     pengembalian Rp25.000. LPJ Rp250.000 tidak boleh menambah lagi, dan biaya
     administrasi bank Rp6.500 bukan penyaluran. */
  cek('UMP di tabel UangMuka masuk penyaluran, LPJ tidak menambah nominal lagi',
    salur.penerimaan.infakTerikat[1].n === 225000 && salur.penerimaan.zakatPerorangan[1].n === 125000,
    [salur.penerimaan.infakTerikat[1].n, salur.penerimaan.zakatPerorangan[1].n]);
  cek('pengembalian UMP mengurangi penyaluran, biaya bank tidak ikut',
    (function () {
      let t = 0;
      Object.keys(salur.penerimaan).forEach((k) => { t += salur.penerimaan[k][1].n; });
      return t === 1050000;
    })(),
    (function () {
      let t = 0;
      Object.keys(salur.penerimaan).forEach((k) => { t += salur.penerimaan[k][1].n; });
      return t;
    })());
  cek('UMP bukan jiwa penerima: hitungan orang tetap 2', salur.komponen.total[1] === 2,
    salur.komponen.total[1]);
  /* Ashnaf memotong semua jenis dana: Fakir = zakat 1.000.000 + infak 450.000. */
  cek('ashnaf Fakir dan Miskin Januari', salur.ashnaf.Fakir[0] === 1450000
    && salur.ashnaf.Miskin[0] === 500000,
    [salur.ashnaf.Fakir[0], salur.ashnaf.Miskin[0]]);
  cek('program penyaluran dirinci per program', salur.programTerikat['Beasiswa Anak Negeri']
    && salur.programTerikat['Beasiswa Anak Negeri'][0] === 450000,
    salur.programTerikat && salur.programTerikat['Beasiswa Anak Negeri']);

  const daerah = await rpc('apiRekapMemanjang', [TOKEN, { tahun: TAHUN, mode: 'salur', kantor: '__daerah' }]);
  cek('mode Daerah: hanya baris tanpa penanda kantor, UMP Daerah ikut',
    daerah.penerimaan.zakatPerorangan[0].n === 500000
    && daerah.penerimaan.zakatBadan[0].n === 0 && daerah.penerimaan.infakTerikat[0].n === 0
    && daerah.penerimaan.infakUmum[1].n === 200000
    && daerah.penerimaan.zakatPerorangan[1].n === 125000
    && daerah.penerimaan.infakTerikat[1].n === 0,
    [daerah.penerimaan.zakatPerorangan[0].n, daerah.penerimaan.zakatBadan[0].n,
      daerah.penerimaan.infakTerikat[0].n, daerah.penerimaan.infakUmum[1].n,
      daerah.penerimaan.zakatPerorangan[1].n, daerah.penerimaan.infakTerikat[1].n]);
  cek('mode Daerah: yayasan tetap Daerah, bukan kantor', daerah.penerimaan.zakatBadan[2].n === 700000,
    daerah.penerimaan.zakatBadan[2]);
  const kl = await rpc('apiRekapMemanjang', [TOKEN, { tahun: TAHUN, mode: 'salur', kantor: '__kl' }]);
  cek('mode Semua KL: KLL dan ULL masuk, Daerah tidak', kl.penerimaan.zakatBadan[0].n === 1000000
    && kl.penerimaan.infakTerikat[0].n === 450000 && kl.penerimaan.zakatPerorangan[0].n === 0
    && kl.penerimaan.zakatPerorangan[1].n === 0 && kl.penerimaan.infakTerikat[1].n === 225000,
    [kl.penerimaan.zakatBadan[0].n, kl.penerimaan.infakTerikat[0].n, kl.penerimaan.zakatPerorangan[0].n,
      kl.penerimaan.zakatPerorangan[1].n, kl.penerimaan.infakTerikat[1].n]);
  const satu = await rpc('apiRekapMemanjang', [TOKEN, { tahun: TAHUN, mode: 'salur', kantor: 'KLL Kota Contoh' }]);
  cek('satu kantor: hanya baris KLL Kota Contoh, ULL tidak ikut', satu.penerimaan.zakatBadan[0].n === 1000000
    && satu.penerimaan.infakTerikat[0].n === 300000 && satu.penerimaan.zakatPerorangan[0].n === 0
    && satu.penerimaan.infakTerikat[1].n === 225000 && satu.penerimaan.zakatPerorangan[1].n === 0,
    [satu.penerimaan.zakatBadan[0].n, satu.penerimaan.infakTerikat[0].n,
      satu.penerimaan.infakTerikat[1].n, satu.penerimaan.zakatPerorangan[1].n]);

  console.log('\n=== C. IZIN: MODUL DIPERIKSA DI SERVER ===');
  await rpc('apiSaveUser', [TOKEN, { username: 'himpunsaja', nama: 'Himpun Saja', role: 'staff', password: SANDI,
    aktif: 'true', permissions: { penghimpunan: { view: true } } }]);
  await rpc('apiSaveUser', [TOKEN, { username: 'salursaja', nama: 'Salur Saja', role: 'staff', password: SANDI,
    aktif: 'true', permissions: { pentasyarufan: { view: true } } }]);
  const tokH = (await rpc('login', ['himpunsaja', SANDI])).token;
  const tokS = (await rpc('login', ['salursaja', SANDI])).token;
  cek('akun penghimpunan saja boleh membuka rekap penghimpunan',
    (await rpc('apiRekapMemanjang', [tokH, { tahun: TAHUN }])).mode === 'himpun');
  cek('akun penghimpunan saja ditolak rekap pentasyarufan',
    /IZIN/.test(await galat('apiRekapMemanjang', [tokH, { tahun: TAHUN, mode: 'salur' }])));
  cek('akun pentasyarufan saja boleh membuka rekap pentasyarufan',
    (await rpc('apiRekapMemanjang', [tokS, { tahun: TAHUN, mode: 'salur' }])).mode === 'salur');
  cek('akun pentasyarufan saja ditolak rekap penghimpunan',
    /IZIN/.test(await galat('apiRekapMemanjang', [tokS, { tahun: TAHUN }])));

  /* ---------- D. Layar: submenu dan grafik di samping ---------- */
  console.log('\n=== D. LAYAR: SUBMENU DAN GRAFIK ===');
  const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
  const srv = http.createServer(async (req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (url === '/api/rpc' && req.method === 'POST') {
      let b = ''; req.on('data', (c) => { b += c; });
      await new Promise((r) => req.on('end', r));
      let j = {}; try { j = JSON.parse(b || '{}'); } catch (_) { /* biarkan kosong */ }
      res.setHeader('Content-Type', 'application/json');
      try {
        const out = await engine.runRPC(DB, j.fn, j.args || [], { ip: '127.0.0.1', ua: 'uji' });
        DB = out.db;
        res.end(JSON.stringify({ result: out.result }));
      } catch (e) { res.end(JSON.stringify({ __error: e.message })); }
      return;
    }
    if (url.startsWith('/api/')) { res.statusCode = 404; res.end('{}'); return; }
    const f = path.join(PUBLIK, url === '/' ? 'index.html' : url);
    if (!f.startsWith(PUBLIK) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(''); return; }
    res.setHeader('Content-Type', MIME[path.extname(f)] || 'application/octet-stream');
    fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const ALAMAT = 'http://127.0.0.1:' + srv.address().port;

  const browser = await chromium.launch(CHROMIUM);
  const ctx = await browser.newContext({ timezoneId: 'Asia/Jakarta', viewport: { width: 1280, height: 900 } });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await ctx.addInitScript(() => { try { navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); } catch (_) { /* tidak ada */ } });
  const page = await ctx.newPage();
  const galatHalaman = [];
  page.on('pageerror', (e) => galatHalaman.push(e.message));

  try {
    await page.goto(ALAMAT + '/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (_) { /* kosong */ } });
    await page.goto(ALAMAT + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#lUser', { state: 'visible', timeout: 20000 });
    await page.fill('#lUser', 'superadmin');
    await page.fill('#lPass', SANDI);
    await page.click('#loginBtn');
    await page.waitForFunction(() => !document.getElementById('appView').classList.contains('hidden'), null, { timeout: 20000 });
    await page.waitForSelector('#nav .tn-item', { timeout: 10000 });

    /* ---------- D0. PINDAH TAB RINGAN TANPA SELUBUNG LOGO ---------- */
    /* Selubung penuh baru muncul pada proses berat. Saat pindah tab,
       walaupun RPC-nya lambat, yang boleh tampil hanya bilah tipis dan
       transisi halaman. Dipantau lewat MutationObserver supaya kedipan
       sesaat pun tidak lolos. */
    await page.evaluate(() => {
      window.__sibukPernah = false;
      new MutationObserver(() => {
        const s = document.getElementById('lzSibuk');
        if (s && s.classList.contains('tampil')) window.__sibukPernah = true;
      }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
    });
    await page.route('**/api/rpc', async (route) => { await new Promise((r) => setTimeout(r, 1400)); try { await route.continue(); } catch (_) { /* ditutup */ } });
    await page.evaluate(() => go('penghimpunan'));
    await page.waitForTimeout(1700);
    cek('pindah tab dengan RPC lambat tidak memunculkan selubung logo',
      await page.evaluate(() => !window.__sibukPernah));
    await page.evaluate(() => { window.__sibukPernah = false; gas('apiListLayanan')(TOKEN).catch(() => {}); });
    await page.waitForTimeout(1200);
    cek('proses berat di luar pindah tab tetap memakai selubung logo',
      await page.evaluate(() => !!window.__sibukPernah));
    await page.waitForTimeout(700);
    await page.unroute('**/api/rpc');

    await page.evaluate(() => { LAP_TAB = 'memanjang'; viewLaporan(); });
    /* #rm_kantor adalah <select> asli yang disembunyikan lz-ui setelah
       diganti dropdown khas aplikasi. Yang penting elemennya sudah ada,
       bukan terlihat: nilainya tetap dibaca loadRekapMemanjang. */
    await page.waitForSelector('#rm_kantor', { state: 'attached', timeout: 10000 });
    const subtabs = await page.evaluate(() => [...document.querySelectorAll('.rm-subtab')].map((b) => b.textContent.trim()));
    cek('dua submenu tampil di dalam Rekap Bulanan',
      subtabs.length === 2 && /Penghimpunan/.test(subtabs[0]) && /Pentasyarufan/.test(subtabs[1]), subtabs);

    await page.evaluate(() => rmSetMode('salur'));
    await page.waitForSelector('#rm_kantor', { state: 'attached', timeout: 10000 });
    const judul = await page.evaluate(() => {
      const t = document.querySelector('.lap-panel-t');
      const on = document.querySelector('.rm-subtab.on');
      return { panel: t ? t.textContent.trim() : '', aktif: on ? on.textContent.trim() : '' };
    });
    cek('judul panel berganti ke Pentasyarufan dan submenunya menyala',
      /Pentasyarufan/.test(judul.panel) && /Pentasyarufan/.test(judul.aktif), judul);

    /* Nilai dipasang langsung di <select> asli: dropdown khas aplikasi
       hanyalah tampilan, loadRekapMemanjang membaca elemen ini. */
    await page.evaluate((th) => { document.getElementById('rm_tahun').value = String(th); }, TAHUN);
    await page.evaluate(() => loadRekapMemanjang());
    await page.waitForSelector('#rmHasil .rm-kartu', { timeout: 20000 });
    await page.waitForSelector('.rm-sisi svg', { timeout: 10000 });

    const isi = await page.evaluate(() => ({
      teksTabel: (document.querySelector('.rm-tabel') || {}).innerText || '',
      judulGrafik: (document.querySelector('.rm-sisi .t') || {}).textContent || '',
      titikGrafik: document.querySelectorAll('.rm-sisi svg path').length,
      labelBulan: document.querySelectorAll('.rm-sisi svg text.rm-bln').length,
      angka: (document.querySelector('.rm-sisi .rm-grafik-total') || {}).textContent || '',
    }));
    cek('tabel Pentasyarufan memakai judul TOTAL PENYALURAN',
      /TOTAL PENYALURAN/.test(isi.teksTabel) && !/TOTAL PENERIMAAN/.test(isi.teksTabel), isi.teksTabel.slice(0, 200));
    cek('kartu grafik menyebut Pertumbuhan Pentasyarufan',
      /Pertumbuhan Pentasyarufan/.test(isi.judulGrafik), isi.judulGrafik);
    cek('grafik tergambar dan punya 12 label bulan', isi.titikGrafik >= 2 && isi.labelBulan === 12,
      [isi.titikGrafik, isi.labelBulan]);
    cek('total periode pada grafik terisi', /[1-9]/.test(isi.angka), isi.angka);

    const posisi = await page.evaluate(() => {
      const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
      return { panel: r('.rm-atas .lap-panel'), sisi: r('.rm-sisi'), tabel: r('#rmHasil .rm-kartu') };
    });
    cek('di 1280 grafik berada di SEBELAH KANAN panel saringan', posisi.panel && posisi.sisi
      && posisi.sisi.l >= posisi.panel.r && posisi.sisi.w >= 260,
      posisi);
    cek('panel saringan dan kartu grafik sama tinggi', posisi.panel && posisi.sisi
      && Math.abs(posisi.panel.h - posisi.sisi.h) <= 2,
      [posisi.panel && posisi.panel.h, posisi.sisi && posisi.sisi.h]);
    cek('tabel di bawahnya memakai lebar penuh, lebih lebar dari grafik',
      posisi.tabel && posisi.sisi && posisi.tabel.w > posisi.sisi.w
      && posisi.tabel.t >= Math.max(posisi.panel.b, posisi.sisi.b) - 1,
      posisi);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    const hp = await page.evaluate(() => {
      const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), b: Math.round(b.bottom), w: Math.round(b.width) }; };
      return { panel: r('.rm-atas .lap-panel'), sisi: r('.rm-sisi'), gulir: document.documentElement.scrollWidth, lebar: window.innerWidth };
    });
    cek('di 390 grafik menumpuk DI BAWAH panel saringan', hp.panel && hp.sisi && hp.sisi.t >= hp.panel.b - 1, hp);
    cek('di 390 tidak ada gulir mendatar halaman', hp.gulir <= hp.lebar + 1, [hp.gulir, hp.lebar]);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(() => rmSetMode('himpun'));
    await page.waitForFunction(() => {
      const t = document.querySelector('.rm-tabel');
      return t && /TOTAL PENERIMAAN/.test(t.innerText);
    }, null, { timeout: 20000 });
    const balik = await page.evaluate(() => ({
      total: (document.querySelector('.rm-tabel') || {}).innerText || '',
      judul: (document.querySelector('.rm-sisi .t') || {}).textContent || '',
    }));
    cek('kembali ke Penghimpunan memuat tabel dan grafik penghimpunan',
      /TOTAL PENERIMAAN/.test(balik.total) && /Pertumbuhan Penghimpunan/.test(balik.judul), balik);
    cek('tidak ada galat JavaScript di layar', galatHalaman.length === 0, galatHalaman.slice(0, 3));
  } finally {
    await browser.close();
    await new Promise((r) => srv.close(r));
  }

  console.log('\ntest_rekap_pentasyarufan.js  ' + ok + '/' + (ok + gagal)
    + (gagal ? '  ADA YANG GAGAL' : '  SEMUA LULUS'));
  process.exit(gagal ? 1 : 0);
})().catch((e) => { console.error('GAGAL TOTAL:', e); process.exit(1); });
