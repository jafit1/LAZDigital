/* Uji audit UI mobile: bilah tab HP mendatar, tombol nyaman disentuh,
 * nama tombol terbaca pembaca layar, label formulir terpasang, kontras
 * teks kecil lolos 4,5:1, dan wilayah geser bisa difokus.
 *
 * KENAPA ADA. Audit 11 Desember 2026 dengan Playwright + axe-core pada
 * semua halaman (390/768/1280) menemukan:
 *   - Bilah tab HP menyusun ke bawah dan memakan sekitar 40% tinggi layar
 *     di 390px: aturan elemen `nav{flex-direction:column}` untuk sidebar
 *     mengenai #hpTabbar yang juga elemen <nav>.
 *   - Nama pengguna di bilah atas keluar layar (kanan di 478px pada lebar
 *     390px).
 *   - Puluhan kontrol di bawah 36px: qchip nominal 21px, btn-dropdown
 *     29px, lap-tab 31px, pr-chip 30px, icon-btn tabel 28-38px.
 *   - Input formulir berhuruf 12,5px (iOS memperbesar otomatis saat fokus).
 *   - axe critical button-name pada tombol ikon tabel (pensil/kertas
 *     sampah tanpa nama), serious label pada input Pengaturan, dan
 *     serious color-contrast pada teks .desc di semua halaman
 *     (--muted terang hanya 3,25-3,89:1).
 *   - Wilayah tabel yang bisa digeser tidak bisa difokus keyboard.
 *
 * Uji ini menjalankan aplikasi sungguhan (server + mesin yang sama dengan
 * test_rekap_pentasyarufan) dengan data karangan, lalu mengukur di
 * peramban pada 390x844 sentuh.
 *
 *   node tools/test_audit_ui_mobile.js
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
  const ctx = await browser.newContext({ timezoneId: 'Asia/Jakarta', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await ctx.addInitScript(() => { try { navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); } catch (_) {} });
  const page = await ctx.newPage();
  const galatHalaman = [];
  page.on('pageerror', (e) => galatHalaman.push(e.message));

  const keView = async (v) => {
    await page.evaluate((x) => window.go(x), v);
    await page.waitForTimeout(900);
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

    /* ---------- A. Bilah tab HP mendatar ---------- */
    await keView('dashboard');
    const tabbar = await page.evaluate(() => {
      const bar = document.getElementById('hpTabbar');
      if (!bar) return null;
      const b = bar.getBoundingClientRect();
      const tabs = [...bar.querySelectorAll('.hp-tab')].map((t) => { const r = t.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom) }; });
      return { h: Math.round(b.height), bawah: Math.round(b.bottom), tinggiLayar: window.innerHeight, tabs };
    });
    cek('bilah tab HP mendatar setinggi wajar dan menempel bawah layar',
      !!tabbar && tabbar.h <= 84 && tabbar.bawah >= tabbar.tinggiLayar - 2, tabbar);
    cek('tab-tab HP berjajar kiri ke kanan pada garis yang sama',
      !!tabbar && tabbar.tabs.length >= 4 && tabbar.tabs.every((t, i) => i === 0 || (t.l >= tabbar.tabs[i - 1].r - 2 && Math.abs(t.t - tabbar.tabs[0].t) <= 2)), tabbar && tabbar.tabs);

    /* ---------- B. Bilah atas dan gulir mendatar ---------- */
    const atas = await page.evaluate(() => {
      const nama = document.querySelector('.uc-name');
      const r = nama ? nama.getBoundingClientRect() : null;
      const cs = nama ? getComputedStyle(nama) : null;
      return {
        gulir: document.documentElement.scrollWidth, lebar: window.innerWidth,
        namaTampil: !!nama && cs.display !== 'none' && r.width > 0,
        namaKanan: r ? Math.round(r.right) : 0,
      };
    });
    cek('nama pengguna tidak keluar layar di 390px', !atas.namaTampil || atas.namaKanan <= atas.lebar + 1, atas);
    cek('halaman dasbor tanpa gulir mendatar', atas.gulir <= atas.lebar + 1, atas);

    /* ---------- C. Ukuran sentuh form Penghimpunan ---------- */
    await keView('penghimpunan');
    const formUkur = await page.evaluate(() => {
      const h = (el) => (el ? Math.round(el.getBoundingClientRect().height) : -1);
      const q = document.querySelector('.qchip');
      const dd = document.querySelector('.btn-dropdown');
      const mc = document.querySelector('.money-clear');
      const inp = document.getElementById('f_namaDonatur');
      return {
        qchip: h(q), dropdown: h(dd), clear: mc ? h(mc) : -1,
        fontInput: inp ? parseFloat(getComputedStyle(inp).fontSize) : 0,
        gulir: document.documentElement.scrollWidth, lebar: window.innerWidth,
      };
    });
    cek('qchip nominal nyaman disentuh (>=36px)', formUkur.qchip >= 36, formUkur);
    cek('dropdown form nyaman disentuh (>=40px)', formUkur.dropdown >= 40, formUkur);
    cek('tombol hapus nominal bila ada >=36px', formUkur.clear === -1 || formUkur.clear >= 36, formUkur);
    cek('huruf input form 16px di HP (tidak memperbesar otomatis)', formUkur.fontInput >= 16, formUkur);
    const kotakTandai = await page.evaluate(() => {
      const el = document.querySelector('.kol-tandai input[type="checkbox"]');
      if (!el) return -1;
      return Math.round(el.getBoundingClientRect().height);
    });
    cek('kotak centang tabel >= 24px bila ada', kotakTandai === -1 || kotakTandai >= 24, kotakTandai);
    cek('halaman Penghimpunan tanpa gulir mendatar', formUkur.gulir <= formUkur.lebar + 1, formUkur);

    const namaTombol = await page.evaluate(() => {
      const btn = [...document.querySelectorAll('#himpunTable button.icon-btn, button.icon-btn')];
      return btn.map((b) => !!(b.getAttribute('aria-label') || b.title || (b.textContent || '').trim()));
    });
    cek('semua tombol ikon tabel punya nama (aria-label/judul/teks)',
      namaTombol.length > 0 && namaTombol.every(Boolean), namaTombol);

    /* ---------- B2. Label formulir terpasang ---------- */
    const labelForm = await page.evaluate(() => {
      const semua = [...document.querySelectorAll('#content input, #content select, #content textarea')]
        .filter((el) => el.getBoundingClientRect().width > 0 && el.type !== 'hidden');
      const tanpa = semua.filter((el) => {
        if (el.getAttribute('aria-label')) return false;
        if (el.id && document.querySelector('label[for="' + el.id + '"]')) return false;
        if (el.closest('label')) return false;
        return true;
      }).map((el) => el.id || el.name || el.type);
      return { total: semua.length, tanpa };
    });
    cek('semua input form Penghimpunan punya label terpasang', labelForm.tanpa.length === 0, labelForm);

    /* ---------- D. Tab laporan dan chip dasbor ---------- */
    await keView('dashboard');
    const prChip = await page.evaluate(() => {
      const el = document.querySelector('.pr-chip');
      return el ? Math.round(el.getBoundingClientRect().height) : -1;
    });
    cek('chip periode dasbor >=38px bila ada', prChip === -1 || prChip >= 38, prChip);

    await keView('laporan');
    const lapTab = await page.evaluate(() => {
      const el = document.querySelector('.lap-tab');
      return el ? Math.round(el.getBoundingClientRect().height) : -1;
    });
    cek('tab laporan >=40px', lapTab >= 40, lapTab);

    /* ---------- E. Label Pengaturan dan kontras ---------- */
    await keView('settings');
    const labelUji = await page.evaluate(() => {
      const inputs = [...document.querySelectorAll('#content input, #content select, #content textarea')]
        .filter((el) => el.getBoundingClientRect().width > 0 && el.type !== 'hidden');
      const tanpaLabel = inputs.filter((el) => {
        if (el.getAttribute('aria-label')) return false;
        if (el.id && document.querySelector('label[for="' + el.id + '"]')) return false;
        if (el.closest('label')) return false;
        return true;
      }).map((el) => el.id || el.type);
      return { total: inputs.length, tanpaLabel };
    });
    cek('semua input Pengaturan punya label terpasang', labelUji.tanpaLabel.length === 0, labelUji);

    const kontras = await page.evaluate(() => {
      const el = document.querySelector('.desc');
      if (!el) return -1;
      const ambilRgb = (s) => (s.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
      const lum = (rgb) => rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); })
        .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
      let node = el, bg = null;
      while (node && node !== document.body) {
        const c = getComputedStyle(node).backgroundColor;
        if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') { bg = ambilRgb(c); break; }
        node = node.parentElement;
      }
      if (!bg) bg = ambilRgb(getComputedStyle(document.body).backgroundColor);
      const fg = ambilRgb(getComputedStyle(el).color);
      const a = lum(fg), b = lum(bg);
      return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100;
    });
    cek('teks .desc kontrasnya >= 4,5:1', kontras >= 4.5, kontras);

    await keView('rekening');
    const kontrasBadge = await page.evaluate(() => {
      const el = document.querySelector('.badge.green');
      if (!el) return -1;
      const ambilRgb = (s) => (s.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
      const lum = (rgb) => rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); })
        .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
      const bg = ambilRgb(getComputedStyle(el).backgroundColor);
      const fg = ambilRgb(getComputedStyle(el).color);
      const a = lum(fg), b = lum(bg);
      return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100;
    });
    cek('teks badge hijau kontrasnya >= 4,5:1', kontrasBadge >= 4.5, kontrasBadge);

    /* ---------- F. Wilayah geser bisa difokus ---------- */
    await keView('saldo');
    const geser = await page.evaluate(() => {
      const els = [...document.querySelectorAll('.tabel-geser')].filter((e) => e.getBoundingClientRect().width > 0);
      return { jumlah: els.length, fokus: els.filter((e) => e.tabIndex < 0).length };
    });
    cek('wilayah geser tabel bisa difokus keyboard', geser.jumlah === 0 || geser.fokus === 0, geser);

    /* ---------- G. Pita tablet 641-1023px: nama pengguna tidak keluar layar,
     * dasar halaman bisa digulir melewati bilah tab HP, dan bidang sentuh
     * grafik dasbor tidak saling tumpang tindih (audit 14 Desember 2026).
     * Di 768px nama pengguna terukur kanan di 856px: elemennya tampil
     * tetapi seluruhnya terpotong layar kanan. Padding bawah .main di
     * ≤640px hanya 14px karena tertimpa aturan padding ber-!important
     * yang lebih spesifik, sehingga input terakhir halaman tertutup
     * bilah tab permanen. .area-hit selebar clamp(28px,8%,56px) pada
     * titik berjarak ~23px di 390px: tetangganya saling menimpa 58px
     * dan sentuhan di zona tumpang selalu memilih bulan sesudahnya. */
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(400);
    const namaTablet = await page.evaluate(() => {
      const el = document.querySelector('.uc-name');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { tampil: getComputedStyle(el).display !== 'none' && r.width > 0, kanan: Math.round(r.right), lebar: window.innerWidth };
    });
    cek('nama pengguna tidak keluar layar di 768px (terukur kanan 856px)',
      !!namaTablet && (!namaTablet.tampil || namaTablet.kanan <= namaTablet.lebar + 1), namaTablet);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);

    await keView('penghimpunan');
    const jangkau = await page.evaluate(async () => {
      const semua = [...document.querySelectorAll('#content input, #content select, #content textarea')]
        .filter((e) => e.getBoundingClientRect().width > 0);
      const el = semua[semua.length - 1];
      if (!el) return null;
      window.scrollTo(0, document.documentElement.scrollHeight);
      await new Promise((r) => setTimeout(r, 350));
      const bar = document.getElementById('hpTabbar');
      const rb = bar ? bar.getBoundingClientRect() : null;
      return { bawah: Math.round(el.getBoundingClientRect().bottom), atasBar: rb ? Math.round(rb.top) : window.innerHeight };
    });
    cek('input terakhir halaman bisa digulir penuh melewati bilah tab HP',
      !!jangkau && jangkau.bawah <= jangkau.atasBar + 1, jangkau);

    const ruangBawah = await page.evaluate(() => {
      const bar = document.getElementById('hpTabbar');
      const main = document.querySelector('.main');
      return {
        paddingBawah: main ? parseFloat(getComputedStyle(main).paddingBottom) : -1,
        tinggiBar: bar ? Math.round(bar.getBoundingClientRect().height) : -1,
      };
    });
    cek('padding bawah halaman menampung bilah tab HP di 390px',
      ruangBawah.paddingBawah >= ruangBawah.tinggiBar + 8, ruangBawah);

    await keView('dashboard');
    const tindihHit = await page.evaluate(() => {
      const btns = [...document.querySelectorAll('.area-hit')]
        .map((b) => b.getBoundingClientRect())
        .filter((r) => r.width > 0)
        .sort((a, b) => a.left - b.left);
      let total = 0;
      for (let i = 0; i + 1 < btns.length; i++) {
        total += Math.max(0, Math.min(btns[i].right, btns[i + 1].right) - Math.max(btns[i].left, btns[i + 1].left));
      }
      return { jumlah: btns.length, totalTumpang: Math.round(total) };
    });
    cek('bidang sentuh grafik dasbor tidak saling tumpang tindih di 390px',
      tindihHit.jumlah > 0 && tindihHit.totalTumpang <= 1, tindihHit);

    cek('tidak ada galat JavaScript di layar', galatHalaman.length === 0, galatHalaman.slice(0, 3));
  } finally {
    await browser.close();
    srv.close();
  }

  console.log('\ntest_audit_ui_mobile.js  ' + ok + '/' + (ok + gagal) + (gagal ? ' ADA YANG GAGAL' : ' SEMUA LULUS'));
  process.exit(gagal ? 1 : 0);
})().catch((e) => { console.error('GAGAL TOTAL:', e); process.exit(1); });
