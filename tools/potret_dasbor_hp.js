/* Potret dasbor utama di lebar HP memakai ENGINE ASLI atas data tiruan (tanpa data lembaga sungguhan).
 * Dipakai untuk mengukur kartu widget (Tunai & Non Tunai, Sebaran Dana, dll.): meluber, terpotong, tidak selebar layar.
 *   node tools/potret_dasbor_hp.js [lebar] [folder-foto]
 * Keluaran: JSON ukuran tiap widget + berkas dasbor-<lebar>.png. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = (() => { for (const j of ['playwright', '/opt/node-tools/node_modules/playwright']) { try { return require(j); } catch (_) {} } process.exit(2); })();
/* LZ_EXE: memakai peramban tertentu bila versi cache Playwright tidak cocok (mesin Windows pemilik). */
const CHROMIUM = require('./_luncurkan.js')(process.env.LZ_EXE ? { executablePath: process.env.LZ_EXE } : fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
const AKAR = path.join(__dirname, '..'), PUBLIK = path.join(AKAR, 'src', 'public');
const engine = require(path.join(AKAR, 'api', '_engine.js')), skema = require(path.join(AKAR, 'lib', 'laz-skema.js'));
const LEBAR = Number(process.argv[2]) || 390, FOTO = process.argv[3] || '/tmp/foto';
const tema = process.env.LZ_TEMA || 'light';
let DB = null, TOKEN = '';
const tgl = (g) => new Date(Date.now() + 7 * 3600e3 + (g || 0) * 864e5).toISOString().slice(0, 10);
const tambah = (n, o) => { const t = DB.sheets[n], h = t[0]; t.push(h.map((k) => (o[k] === undefined ? '' : o[k]))); };
const rpc = async (fn, a) => { const o = await engine.runRPC(DB, fn, a, {}); DB = o.db; return o.result; };
const srv = http.createServer(async (req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/api/rpc' && req.method === 'POST') {
    let b = ''; for await (const c of req) b += c; const j = JSON.parse(b || '{}');
    res.setHeader('Content-Type', 'application/json');
    try { const o = await engine.runRPC(DB, j.fn, j.args || [], { ip: '127.0.0.1', ua: 'uji' }); DB = o.db; res.end(JSON.stringify({ result: o.result })); }
    catch (e) { res.end(JSON.stringify({ __error: e.message })); }
    return;
  }
  const f = path.join(PUBLIK, url === '/' ? 'index.html' : url);
  if (url.startsWith('/api/') || !f.startsWith(PUBLIK) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(''); }
  res.setHeader('Content-Type', { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' }[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(res);
});
(async () => {
  const s = {}; for (const n of skema.NAMA_TABEL) s[n] = [];
  process.env.SETUP_ADMIN_PASSWORD = 'Admin12345';
  DB = (await engine.runRPC({ sheets: s, props: {} }, 'setup', [], {})).db;
  TOKEN = (await rpc('login', ['superadmin', 'Admin12345'])).token;
  await rpc('apiSaveLayanan', [TOKEN, { tipe: 'KLL', nama: 'Kota Contoh', aktif: 'true' }]);
  tambah('Rekening', { id: 'r1', namaBank: 'Bank Contoh', nomor: '1234567890', atasNama: 'Lazismu Contoh', fundGroup: 'Infak', aktif: 'true' });
  tambah('Rekening', { id: 'r2', namaBank: 'Bank Syariah Contoh', nomor: '9988776655', atasNama: 'Lazismu Contoh', fundGroup: 'Zakat', aktif: 'true' });
  const jenis = ['Zakat', 'Infak', 'Infak Terikat', 'Wakaf'], metode = ['Cash/Tunai', 'Transfer Bank', 'QRIS'];
  /* Setiap donatur ketiga memakai nama kantor layanan yang sudah terdaftar, supaya widget
   * Monitoring Kantor Layanan punya isinya saat diuji (transaksi tanpa penanda kantor
   * memang jatuhnya ke Penghimpunan Daerah, bukan ke kantor). */
  for (let i = 0; i < 24; i++) tambah('Penghimpunan', { id: 'h' + i, tanggal: tgl(-(i % 9)), jenisDana: jenis[i % 4], subJenis: 'Umum', pilar: ['Pendidikan', 'Kesehatan', 'Ekonomi'][i % 3], program: ['Beasiswa Anak Negeri', 'Klinik Sehat', 'Usaha Mandiri'][i % 3], namaDonatur: i % 3 === 0 ? 'KLL Kota Contoh' : 'Donatur ' + i, jumlah: 100000 * (i + 1), metode: metode[i % 3], rekeningId: i % 3 ? 'r' + (1 + i % 2) : '', dibuat: new Date().toISOString() });
  for (let i = 0; i < 8; i++) tambah('Pentasyarufan', { id: 'p' + i, tanggal: tgl(-i), ashnaf: ['Fakir', 'Miskin', 'Fisabilillah'][i % 3], program: 'Beasiswa Anak Negeri', sumberDana: jenis[i % 4], namaPenerima: 'Penerima ' + i, jumlah: 150000 * (i + 1), metode: metode[i % 3], rekeningId: i % 3 ? 'r1' : '' });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const A = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch(CHROMIUM);
  const ctx = await b.newContext({ viewport: { width: LEBAR, height: 900 }, timezoneId: 'Asia/Jakarta' });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await ctx.addInitScript((x) => {
    try {
      localStorage.setItem('laz_token', x.t); localStorage.setItem('laz_theme', x.tema);
      if (x.lay) localStorage.setItem('laz_dashlayout', x.lay);
      /* Sidebar terbuka (label ikut tampil) seperti pengguna yang melebarkan
         menu. Bawaannya ciut, jadi tanpa ini judul grup tidak terukur. */
      if (x.navLebar) localStorage.setItem('sidebar_collapsed', 'false');
      if (x.navW) localStorage.setItem('lz_nav_w', x.navW);
      if (x.kpiW) localStorage.setItem('lz_kpi_w', x.kpiW);
      if (x.preset) localStorage.setItem('lz_dash_preset', x.preset);
    } catch (_) {}
  }, { t: TOKEN, tema, lay: process.env.LZ_LAY || '', navLebar: process.env.LZ_NAV_LEBAR === '1', navW: process.env.LZ_NAV_W || '', kpiW: process.env.LZ_KPI_W || '', preset: process.env.LZ_PRESET || '' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('GALAT', String(e).slice(0, 160)));
  await p.goto(A + '/', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.dgrid .wc', { timeout: 20000 });
  await p.waitForTimeout(2200);
  /* Layar loading logo (posisi fixed + backdrop blur) ikut tergambar di potret
   * fullPage dan menutupi dasbornya; dibuka sebelum memotret. Pengukuran
   * tidak terpengaruh karena .dgrid .wc sudah terpasang sebelum ini. */
  await p.evaluate(() => {
    document.querySelectorAll('.lz-muat').forEach((e) => e.remove());
    document.documentElement.classList.remove('lz-muat-aktif');
    /* Layar loading statis (bekas fade setengah jadi membuat tirai putih di
     * potret) dan sisa blur animasi halaman. */
    document.querySelectorAll('#boot, .lz.lz--full').forEach((e) => { e.style.display = 'none'; });
    document.querySelectorAll('#content, .dash-wrap, .dgrid .wc').forEach((e) => { e.style.filter = 'none'; e.style.opacity = '1'; });
  });
  await p.waitForTimeout(1200);
  /* Render fullPage menggambar halaman bagian demi bagian; animasi fadeUp .wc
   * (delay sampai .28s + durasi .5s) dan fadeUp .kpi-v2 terpicu ulang untuk
   * bagian bawah, sehingga foto memotong tengah animasi (blur/geser).
   * Pembekuan ditulis SETELAH pudaran layar loading selesai — membekukan
   * lebih awal menjebak tirainya di tengah jalan (terukur alfa 0,62).
   * .lz-muat dibunuh di stylesheet (bukan sekadar dihapus dari DOM): aplikasi
   * memasangnya ulang saat pemuatan selesai dan foto menangkap tirainya. */
  await p.addStyleTag({ content: '*, *::before, *::after{animation:none !important;transition:none !important;filter:none !important} .lz-muat,#boot,.lz.lz--full{display:none !important}' });
  await p.waitForTimeout(400);
  /* Mode Atur Layout untuk menguji pengatur lebar kolom KPI. */
  if (process.env.LZ_EDIT === '1') {
    await p.click('#dashEditBtn');
    await p.waitForTimeout(600);
  }
  const u = await p.evaluate(() => ({
    lebarLayar: innerWidth, scrollW: document.documentElement.scrollWidth,
    wc: [...document.querySelectorAll('.dgrid .wc')].map((w) => {
      const r = w.getBoundingClientRect();
      const luber = [...w.querySelectorAll('*')].filter((e) => { if (e.ownerSVGElement) return false; const q = e.getBoundingClientRect(); return q.width > 0 && (q.right > r.right + 1 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible' && e.clientWidth > 0 && !(e.children && e.children.length)); }).slice(0, 3).map((e) => (typeof e.className === 'string' && e.className) ? e.className : e.tagName);
      const b = w.querySelector('.wc-b');
      const sub = w.querySelector('.wc-sub'), leg = w.querySelector('.wc-leg');
      return {
        judul: (w.querySelector('.wc-t') || {}).textContent, sub: sub ? sub.textContent.trim() : '',
        leg: leg ? leg.textContent.trim() : '', legKanan: leg ? Math.round(leg.getBoundingClientRect().right) : 0,
        kiri: Math.round(r.left), atas: Math.round(r.top), lebar: Math.round(r.width), tinggi: Math.round(r.height),
        isiTampil: !!b && getComputedStyle(b).display !== 'none', luber,
        tabel: w.querySelectorAll('table tbody tr').length,
        donut: w.querySelectorAll('.sebaran-donut svg').length,
        tab: [...w.querySelectorAll('.sebaran-tab')].map((e) => ({ teks: e.textContent.trim(), on: e.classList.contains('on') })),
      };
    }),
    kpi: [...document.querySelectorAll('.kpis-v2 .kpi-v2')].map((k) => {
      const r = k.getBoundingClientRect();
      const bar = k.querySelector('.kpi-v2-bar'), isi = k.querySelector('.kpi-v2-bar span');
      return {
        label: (k.querySelector('.kpi-v2-label') || {}).textContent,
        sub: (k.querySelector('.kpi-v2-sub') || {}).textContent || '',
        meta: (k.querySelector('.kpi-v2-meta') || {}).textContent || '',
        bar: bar && isi && bar.getBoundingClientRect().width ? Math.round(isi.getBoundingClientRect().width / bar.getBoundingClientRect().width * 100) : null,
        stepper: !!k.querySelector('.kpi-lebar'),
        teks: k.innerText.replace(/\s+/g, ' ').trim(),
        spark: (() => { const s = k.querySelector('.kpi-v2-spark'); if (!s) return null; const q = s.getBoundingClientRect(); return { lebar: Math.round(q.width), tinggi: Math.round(q.height) }; })(),
        /* Berapa bidang isi yang benar-benar tergambar di grafik mini. Kartu
           arus dana harus 0: yang tergambar hanya garis. */
        sparkIsi: (() => { const s = k.querySelector('.kpi-v2-spark'); if (!s) return null; return [...s.querySelectorAll('path')].filter((e) => { const f = getComputedStyle(e).fill; return f !== 'none' && getComputedStyle(e).display !== 'none'; }).length; })(),
        kiri: Math.round(r.left), atas: Math.round(r.top), lebar: Math.round(r.width), tinggi: Math.round(r.height),
      };
    }),
    /* Aksi cepat di kepala dasbor: tombol menu nyata. */
    dock: [...document.querySelectorAll('.dh-dock button')].map((b) => { const r = b.getBoundingClientRect(); return { judul: b.getAttribute('title') || b.getAttribute('aria-label') || '', kiri: Math.round(r.left), atas: Math.round(r.top), lebar: Math.round(r.width), tinggi: Math.round(r.height) }; }),
    periode: {
      opsi: [...document.querySelectorAll('.dh-seg-opsi')].map((e) => ({ teks: e.textContent.trim(), on: e.classList.contains('on'), lebar: Math.round(e.getBoundingClientRect().width) })),
      chip: (() => { const e = document.getElementById('dashPeriodeBtn'); if (!e) return null; const r = e.getBoundingClientRect(); return { kiri: Math.round(r.left), lebar: Math.round(r.width), tinggi: Math.round(r.height) }; })(),
      teks: (() => { const e = document.querySelector('.dh-periode-teks'); return e ? e.textContent.trim() : ''; })(),
    },
    saklar: (() => { const e = document.querySelector('.dh-saklar'); if (!e) return null; const r = e.getBoundingClientRect(); return { lebar: Math.round(r.width), tinggi: Math.round(r.height) }; })(),
    /* Grup menu kiri hanya terukur saat sidebar dilebarkan (judulnya
       disembunyikan saat ciut, bukan dihapus dari DOM). */
    nav: {
      lebar: (() => { const e = document.getElementById('topnav'); return e ? Math.round(e.getBoundingClientRect().width) : 0; })(),
      handle: !!document.getElementById('tnResize'),
      grup: [...document.querySelectorAll('.tn-grup')].filter((e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0).map((e) => e.textContent.trim()),
      item: [...document.querySelectorAll('.tn-item')].map((e) => (e.querySelector('.tn-tip') || {}).textContent || ''),
    },
  }));
  console.log(JSON.stringify(u, null, 1));
  fs.mkdirSync(FOTO, { recursive: true });
  /* fullPage:true di Chrome pada halaman berlatar gradien menggambar selubung
   * putih di viewport pertama (DOM terukur jernih, foto berkabut). Caranya:
   * viewport ditinggikan setinggi halaman, foto biasa tanpa fullPage. */
  const tinggiHalaman = await p.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight));
  await p.setViewportSize({ width: LEBAR, height: Math.min(tinggiHalaman, 8000) });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(FOTO, 'dasbor-' + LEBAR + '.png') });
  await b.close(); srv.close();
  setTimeout(() => process.exit(0), 200).unref();
})().catch((e) => { console.error(e); process.exit(1); });
