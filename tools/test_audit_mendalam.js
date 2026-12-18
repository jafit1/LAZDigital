/* Uji audit UI mendalam: axe-core (dequelabs/axe-core) atas semua tampilan
 * utama di 390px dan 1280px, tema terang dan gelap, tanpa satu pun
 * pelanggaran, ditambah pemeriksaan yang tidak dicakup aturan bawaan axe:
 * kelas .sr-only benar-benar menyembunyikan teks, nama aksesibel tombol
 * memuat teks yang terlihat (WCAG 2.5.3), dan kontras token tema gelap.
 *
 * KENAPA ADA. Audit 18 Desember 2026 memakai Semgrep, gitleaks, osv-scanner,
 * dan axe-core 4.14.1. Axe menemukan:
 *   - Filter Log Aktivitas (#log_user, #log_jenis, #log_dari, #log_sampai)
 *     tanpa label terpasang: <label>Pengguna</label> tidak punya for.
 *   - Tombol saring KLL yang aktif di tema gelap: putih di atas #ff9a78
 *     terukur 2,06:1 (gagal 4,5:1).
 *   - Teks merah saldo di tema gelap #e5544b di atas #262020 terukur
 *     4,35:1, kurang 0,15 dari ambang.
 *   - Select urut KLL (.kll-urut) tanpa nama aksesibel.
 *   - #dashPeriodeBtn dan tab HP "Himpun"/"Salur" melanggar label-in-name.
 *   - Tidak ada <h1> di seluruh tampilan (semua judul memakai <h2>).
 *   - <th> kosong di tabel Penghimpunan, Pentasyarufan, Manajemen User.
 *   - Kelas .sr-only dipakai di Mutasi tetapi tidak pernah ada di
 *     styles.css, jadi label "Cari deskripsi mutasi" ikut tampil.
 *
 *   node tools/test_audit_mendalam.js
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
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
let ok = 0, gagal = 0;
function cek(n, c, i) {
  if (c) { ok++; console.log('  OK   |', n); }
  else { gagal++; console.log('  GAGAL|', n, i !== undefined ? '-> ' + JSON.stringify(i).slice(0, 500) : ''); }
}

(async () => {
  const SANDI = 'Admin12345';
  const sheets = {};
  for (const n of skema.NAMA_TABEL) sheets[n] = [];
  process.env.SETUP_ADMIN_PASSWORD = SANDI;
  let DB = (await engine.runRPC({ sheets, props: {} }, 'setup', [], {})).db;
  const rpc = async (fn, args) => { const o = await engine.runRPC(DB, fn, args, {}); DB = o.db; return o.result; };
  const SU = (await rpc('login', ['superadmin', SANDI])).token;
  await rpc('apiSaveLayanan', [SU, { kode: 'UJA', nama: 'Uji A', tipe: 'KLL' }]);
  await rpc('apiSaveRekening', [SU, { namaBank: 'BSI', nomor: '7591001177', atasNama: 'Lazismu Uji', fundGroup: 'Zakat' }]);
  for (let i = 1; i <= 3; i++) {
    await rpc('apiSavePenghimpunan', [SU, {
      tanggal: '2026-01-' + String(i).padStart(2, '0'), jenisDana: 'Infak', subJenis: 'Infak Umum',
      namaDonatur: 'Donatur Uji ' + i, jumlah: 100000 * i, metode: 'Transfer Bank',
    }]);
    await rpc('apiSavePentasyarufan', [SU, {
      tanggal: '2026-01-' + String(i).padStart(2, '0'), ashnaf: 'Fakir', sumberDana: 'Zakat',
      namaPenerima: 'Penerima Uji ' + i, jumlah: 50000 * i, metode: 'Cash/Tunai',
    }]);
  }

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
  const ALAMAT = 'http://127.0.0.1:' + srv.address().port;

  const browser = await chromium.launch(CHROMIUM);
  const ctx = await browser.newContext({ timezoneId: 'Asia/Jakarta', viewport: { width: 1280, height: 800 } });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await ctx.addInitScript(() => { try { navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); } catch (_) {} });
  const page = await ctx.newPage();
  const galatHalaman = [];
  page.on('pageerror', (e) => galatHalaman.push(e.message));

  const keView = async (v) => {
    await page.evaluate((x) => (window.go ? window.go(x) : null), v);
    await page.waitForTimeout(750);
  };
  try {
    await page.goto(ALAMAT + '/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(ALAMAT + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#lUser', { state: 'visible', timeout: 20000 });
    await page.fill('#lUser', 'superadmin');
    await page.fill('#lPass', SANDI);
    await page.click('#loginBtn');
    await page.waitForFunction(() => !document.getElementById('appView').classList.contains('hidden'), null, { timeout: 20000 });
    await page.waitForSelector('#nav .tn-item', { timeout: 10000 });

    const views = ['dashboard', 'penghimpunan', 'pentasyarufan', 'donatur', 'laporan', 'log', 'saldo', 'kll', 'saldoDaerahRinci', 'saldoKantorRinci', 'users', 'settings', 'kodeAksesKL'];
    const semuaPelanggaran = [];
    for (const v of [{ w: 390, h: 844 }, { w: 1280, h: 800 }]) {
      await page.setViewportSize({ width: v.w, height: v.h });
      for (const tema of ['light', 'dark']) {
        await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); }, tema);
        for (const view of views) {
          await keView(view);
          const ukur = await page.evaluate(() => ({
            gulir: document.documentElement.scrollWidth, lebar: window.innerWidth,
            adaH1: !!document.querySelector('#content h1, #content .page-head h1, #content .dash-hero h1'),
          }));
          if (ukur.gulir > ukur.lebar + 1) semuaPelanggaran.push({ view, lebar: v.w, tema, aturan: 'gulir-mendatar', detail: ukur });
          if (!ukur.adaH1) semuaPelanggaran.push({ view, lebar: v.w, tema, aturan: 'tanpa-h1' });
          await page.evaluate(AXE);
          const r = await page.evaluate(async () => {
            const out = await window.axe.run(document, { resultTypes: ['violations'] });
            return out.violations.map((x) => ({
              id: x.id,
              nodes: x.nodes.slice(0, 3).map((n) => (n.target || []).join(' ') + ' :: ' + (n.failureSummary || '').split('\n').slice(1, 2).join(' ').trim()),
            }));
          });
          for (const x of r) semuaPelanggaran.push({ view, lebar: v.w, tema, aturan: x.id, detail: x.nodes });
        }
      }
    }
    cek('axe-core: nol pelanggaran di 13 tampilan x 2 lebar x 2 tema', semuaPelanggaran.length === 0, semuaPelanggaran.slice(0, 12));

    /* ---------- label-in-name: nama aksesibel memuat teks terlihat ---------- */
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { document.documentElement.setAttribute('data-theme', 'light'); });
    await keView('dashboard');
    const namaPeriode = await page.evaluate(() => {
      const b = document.getElementById('dashPeriodeBtn');
      if (!b) return null;
      const terlihat = (b.querySelector('.dh-periode-teks') || {}).textContent || '';
      const nama = b.getAttribute('aria-label') || '';
      return { terlihat, nama, cocok: !!terlihat && nama.toLowerCase().includes(terlihat.trim().toLowerCase()) };
    });
    cek('tombol Periode: nama aksesibel memuat angka yang terlihat', !!namaPeriode && namaPeriode.cocok, namaPeriode);

    const namaTab = await page.evaluate(() => [...document.querySelectorAll('#hpTabbar .hp-tab')].map((b) => {
      const terlihat = (b.querySelector('span') || {}).textContent || '';
      const nama = b.getAttribute('aria-label') || terlihat;
      return { terlihat, nama, cocok: terlihat.toLowerCase().includes(nama.trim().toLowerCase()) || nama.toLowerCase().includes(terlihat.trim().toLowerCase()) };
    }));
    cek('tab HP: nama aksesibel memuat teks terlihat (Semua)', namaTab.length === 5 && namaTab.every((x) => x.cocok), namaTab);
    cek('tab HP: nama aksesibel memuat teks terlihat (Himpun, Salur)',
      namaTab.some((x) => x.terlihat === 'Himpun' && x.cocok) && namaTab.some((x) => x.terlihat === 'Salur' && x.cocok), namaTab);

    /* ---------- kontras tema gelap yang terukur ---------- */
    const kontrasDari = (fg, bg) => {
      const rgb = (s) => (String(s).match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number).map((x) => x / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
      const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      const a = lum(rgb(fg)), b = lum(rgb(bg));
      return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100;
    };
    await page.evaluate(() => { document.documentElement.setAttribute('data-theme', 'dark'); });
    await keView('kll');
    const pil = await page.evaluate(() => {
      const el = document.querySelector('.kll-pil.on');
      if (!el) return null;
      const cs = getComputedStyle(el);
      return { fg: cs.color, bg: cs.backgroundColor };
    });
    cek('tombol saring KLL aktif di tema gelap >= 4,5:1', !!pil && kontrasDari(pil.fg, pil.bg) >= 4.5, pil && { pil, rasio: kontrasDari(pil.fg, pil.bg) });

    await keView('saldo');
    const saldoMerah = await page.evaluate(() => {
      const el = [...document.querySelectorAll('.muted span')].find((s) => getComputedStyle(s).color === 'rgb(229, 84, 75)' || /red/i.test(s.getAttribute('style') || ''));
      if (!el) return null;
      const cs = getComputedStyle(el);
      let node = el, bg = null;
      while (node && node !== document.body) {
        const c = getComputedStyle(node).backgroundColor;
        if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') { bg = c; break; }
        node = node.parentElement;
      }
      return { fg: cs.color, bg: bg || getComputedStyle(document.body).backgroundColor };
    });
    cek('teks merah saldo di tema gelap >= 4,5:1', !!saldoMerah && kontrasDari(saldoMerah.fg, saldoMerah.bg) >= 4.5, saldoMerah && { saldoMerah, rasio: kontrasDari(saldoMerah.fg, saldoMerah.bg) });

    /* ---------- .sr-only: label cari di Mutasi tidak boleh tampil ---------- */
    await page.evaluate(() => { document.documentElement.setAttribute('data-theme', 'light'); window.viewMutasi(); });
    await page.waitForTimeout(700);
    const srOnly = await page.evaluate(() => {
      const el = document.querySelector('label.sr-only');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { lebar: Math.round(r.width), tinggi: Math.round(r.height), posisi: cs.position, clip: cs.clipPath || cs.clip };
    });
    cek('label .sr-only tidak tampil di layar (lebar <= 1px, terpotong)', !!srOnly && srOnly.lebar <= 1 && srOnly.tinggi <= 1, srOnly);

    /* ---------- label form yang tadinya lepas ---------- */
    await keView('log');
    const labelLog = await page.evaluate(() => ['log_user', 'log_jenis', 'log_dari', 'log_sampai'].map((id) => {
      const el = document.getElementById(id);
      return { id, ada: !!el, terlabel: !!(el && (el.getAttribute('aria-label') || (el.id && document.querySelector('label[for="' + el.id + '"]')))) };
    }));
    cek('filter Log: keempat isian punya label terpasang', labelLog.every((x) => x.ada && x.terlabel), labelLog);

    /* ---------- halaman login dan halaman modul: nol pelanggaran axe ----------
       Audit 18 Desember 2026 memakai jeda pendek setelah muat sehingga selubung
       loading (.lz-muat) masih menutupi halaman dan menghasilkan kontras palsu.
       Di sini halaman ditunggu tenang dulu, lalu diperiksa dalam tema gelap
       (landmark tidak bergantung tema; kontras tema gelap yang paling ketat).
       Sebelum perbaikan, layar login (di / dan modul blast/fund/media/ai) serta
       public/harian/ump/lacak/saldo-kl melanggar aturan region/landmark. */
    const ctxModul = await browser.newContext({ timezoneId: 'Asia/Jakarta', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctxModul.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await ctxModul.addInitScript(() => { try { navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); } catch (_) {} });
    const halModul = ['/', 'blast.html', 'fund.html', 'media.html', 'ai.html', 'surat.html', 'pengajuan.html', 'public.html', 'harian.html', 'lacak.html', 'saldo-kl.html', 'ump.html'];
    const pelanggaranModul = [];
    const modPage = await ctxModul.newPage();
    try {
      await modPage.goto(ALAMAT + '/', { waitUntil: 'domcontentloaded' });
      await modPage.waitForSelector('#lUser', { state: 'visible', timeout: 20000 }).catch(() => {});
      await modPage.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
      for (const hal of halModul) {
        await modPage.goto(ALAMAT + (hal === '/' ? '/' : '/' + hal), { waitUntil: 'domcontentloaded' });
        if (hal === '/') await modPage.waitForSelector('#lUser', { state: 'visible', timeout: 20000 }).catch(() => {});
        await modPage.waitForTimeout(1400);
        await modPage.evaluate(() => { document.documentElement.setAttribute('data-theme', 'dark'); });
        await modPage.waitForTimeout(200);
        await modPage.evaluate(AXE);
        const r = await modPage.evaluate(async () => {
          const out = await window.axe.run(document, { resultTypes: ['violations'] });
          return out.violations.map((x) => ({
            id: x.id,
            nodes: x.nodes.slice(0, 3).map((n) => (n.target || []).join(' ') + ' :: ' + (n.failureSummary || '').split('\n').slice(1, 2).join(' ').trim()),
          }));
        });
        for (const x of r) pelanggaranModul.push({ hal, aturan: x.id, detail: x.nodes });
      }
    } finally { await ctxModul.close(); }
    cek('axe-core: nol pelanggaran di halaman login dan 11 halaman modul (tema gelap)', pelanggaranModul.length === 0, pelanggaranModul.slice(0, 10));

    cek('tidak ada galat JavaScript di layar', galatHalaman.length === 0, galatHalaman.slice(0, 3));
  } finally {
    await browser.close();
    srv.close();
  }

  console.log('\ntest_audit_mendalam.js  ' + ok + '/' + (ok + gagal) + (gagal ? ' ADA YANG GAGAL' : ' SEMUA LULUS'));
  process.exit(gagal ? 1 : 0);
})().catch((e) => { console.error('GAGAL TOTAL:', e); process.exit(1); });
