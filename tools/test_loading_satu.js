/* Uji satu loading saja: motion graphic logo, bukan batang/spinner.
 *
 * KENAPA ADA. Aplikasi punya tiga sistem loading yang bisa tampil
 * bersamaan: penutup logo .lz-muat, selubung sibuk .lz--sibuk
 * (tiga batang kecil), spinner sebaris di konten (BOXES_SPINNER,
 * tiga batang juga), dan skeleton berdenyut di modul. Saat proses
 * berat berjalan, dua animasi terlihat sekaligus: batang di konten
 * dan batang di selubung. Di halaman publik, batang #boot tampil
 * bersama penutup logo. Keputusan pemilik 14 Desember 2026: loading
 * hanya motion graphic logo. Uji ini mengunci: tidak ada .lz-bar
 * yang terlihat di mana pun, skeleton tidak beranimasi, dan
 * selubung sibuk memutar logo.
 *
 *   node tools/test_loading_satu.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const engine = require('../api/_engine.js');
const skema = require('../lib/laz-skema.js');
function muatPlaywright() {
  for (const j of ['playwright', '/opt/node-tools/node_modules/playwright']) { try { return require(j); } catch (_) {} }
  console.error('\nPlaywright belum terpasang: npm i -D playwright\n'); process.exit(2);
}
const { chromium } = muatPlaywright();
const CHROMIUM = require('./_luncurkan.js')(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
const PUBLIK = path.join(__dirname, '..', 'src', 'public');
let ok = 0, gagal = 0;
function cek(n, c, i) {
  if (c) { ok++; console.log('  OK   |', n); }
  else { gagal++; console.log('  GAGAL|', n, i !== undefined ? '-> ' + JSON.stringify(i) : ''); }
}

/* ---------- A. Statis: tidak ada batang di HTML/JS/CSS loading ---------- */
const HTML_BERBATANG = ['blast.html', 'fund.html', 'media.html', 'ai.html', 'surat.html', 'pengajuan.html', 'public.html', 'harian.html', 'ump.html'];
for (const nama of HTML_BERBATANG) {
  const isi = fs.readFileSync(path.join(PUBLIK, nama), 'utf8');
  cek(nama + ': tidak ada .lz-bar di boot/sibuk', !/class="lz-bar/.test(isi));
}
const css = fs.readFileSync(path.join(PUBLIK, 'styles.css'), 'utf8');
const blokSkeleton = (css.match(/\.skeleton\{[^}]*\}/) || [''])[0];
cek('styles.css: skeleton tidak beranimasi (tanpa animation:) ', !/animation\s*:/.test(blokSkeleton), blokSkeleton.slice(0, 120));
cek('styles.css: tidak ada animasi spin/shimmer tersisa', !/animation\s*:\s*(spin|sp-berputar|shimmer)\b/.test(css));
const appJs = fs.readFileSync(path.join(PUBLIK, 'app.js'), 'utf8');
const barisSpinner = (appJs.match(/BOXES_SPINNER\s*=[^\n]*/) || [''])[0];
cek('app.js: BOXES_SPINNER bukan batang, logo diam', !/lz-bar/.test(barisSpinner) && /lz-logo-statis/.test(barisSpinner), barisSpinner.slice(0, 160));
for (const nama of ['saldo-kl.html', 'sinkron-kl.html']) {
  const isi = fs.readFileSync(path.join(PUBLIK, nama), 'utf8');
  cek(nama + ': tidak ada spinner berputar klSpin', !/klSpin/.test(isi));
}

(async () => {
  const SANDI = 'Admin12345';
  const sheets = {};
  for (const n of skema.NAMA_TABEL) sheets[n] = [];
  process.env.SETUP_ADMIN_PASSWORD = SANDI;
  let DB = (await engine.runRPC({ sheets, props: {} }, 'setup', [], {})).db;
  const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
  const srv = http.createServer(async (req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (url === '/api/rpc' && req.method === 'POST') {
      let b = ''; req.on('data', (c) => { b += c; });
      await new Promise((r) => req.on('end', r));
      let j = {}; try { j = JSON.parse(b || '{}'); } catch (_) {}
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
  const A = 'http://127.0.0.1:' + srv.address().port;

  const browser = await chromium.launch(CHROMIUM);
  const ctx = await browser.newContext({ timezoneId: 'Asia/Jakarta', viewport: { width: 1280, height: 900 } });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await ctx.addInitScript(() => { try { navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); } catch (_) {} });
  const page = await ctx.newPage();
  const galatHalaman = [];
  page.on('pageerror', (e) => galatHalaman.push(String(e.message).slice(0, 120)));
  try {
    await page.goto(A + '/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(A + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#lUser', { state: 'visible', timeout: 20000 });
    await page.fill('#lUser', 'superadmin');
    await page.fill('#lPass', SANDI);
    await page.click('#loginBtn');
    await page.waitForFunction(() => !document.getElementById('appView').classList.contains('hidden'), null, { timeout: 20000 });
    await page.waitForTimeout(3200);

    /* ---------- B. Selubung sibuk: motion graphic, tanpa batang ---------- */
    await page.evaluate(() => { window.LZ && LZ.sibukMulai(); });
    await page.waitForTimeout(1400);
    const sibuk = await page.evaluate(() => {
      const el = document.querySelector('.lz--sibuk.tampil');
      const batangTerlihat = [...document.querySelectorAll('.lz-bar')]
        .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).display !== 'none'; }).length;
      const logo = el ? el.querySelector('.lz-logo-svg') : null;
      return {
        tampil: !!el,
        adaLogo: !!logo,
        logoBergerak: !!(logo && (logo.classList.contains('lz-logo-gerak') || logo.__lz)),
        batangTerlihat,
      };
    });
    cek('selubung sibuk tampil dengan motion graphic logo', sibuk.tampil && sibuk.adaLogo && sibuk.logoBergerak, sibuk);
    cek('tidak ada .lz-bar yang terlihat saat sibuk', sibuk.batangTerlihat === 0, sibuk);
    await page.evaluate(() => { window.LZ && LZ.sibukSelesai(); });

    /* ---------- C. Loader sebaris konten: logo diam, bukan batang ---------- */
    const sebaris = await page.evaluate(() => {
      const host = document.createElement('div');
      host.id = 'ujiLoaderSebaris';
      document.body.appendChild(host);
      host.innerHTML = window.BOXES_SPINNER || '';
      const batang = host.querySelectorAll('.lz-bar').length;
      const logo = host.querySelector('.lz-logo-statis');
      const r = logo ? logo.getBoundingClientRect() : null;
      const hasil = { batang, adaLogo: !!logo, lebarLogo: r ? Math.round(r.width) : 0 };
      host.remove();
      return hasil;
    });
    cek('BOXES_SPINNER: logo diam tanpa batang', sebaris.batang === 0 && sebaris.adaLogo && sebaris.lebarLogo >= 24, sebaris);

    cek('tidak ada galat JavaScript di layar', galatHalaman.length === 0, galatHalaman.slice(0, 3));
  } finally {
    await browser.close();
    srv.close();
  }

  console.log('\ntest_loading_satu.js  ' + ok + '/' + (ok + gagal) + (gagal ? ' ADA YANG GAGAL' : ' SEMUA LULUS'));
  process.exit(gagal ? 1 : 0);
})().catch((e) => { console.error('GAGAL TOTAL:', e); process.exit(1); });
