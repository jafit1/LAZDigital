/* Uji halaman Pengajuan UMP (/ump.html) di peramban: ukuran sentuh,
 * huruf input, label, dan kunci pengajuan yang bisa dipilih.
 *
 * KENAPA ADA. Audit 14 Desember 2026 (Playwright, 390px sentuh) pada
 * halaman UMP menemukan:
 *   - Tombol tema 34px dan kotak centang gaji 18px di bawah ukuran sentuh.
 *   - Klik pada tanda centang kartu pilihan formulir/rekening membatalkan
 *     kliknya sendiri: inputnya 1x1px pada posisi yang sama dengan span
 *     tanda, sehingga tekanan tepat di tanda mengenai input lagi.
 *   - Isian hanya disimpan di SATU kunci localStorage, jadi pengajuan
 *     bulan ini menimpa pengajuan bulan lalu di browser yang sama tanpa
 *     peringatan. Terukur: sesudah reload, isian lama hidup lagi sebagai
 *     "pengajuan baru".
 * Yang dijaga di sini: tombol tema >=40px, kotak centang gaji >=24px
 * dengan baris label >=44px, klik tepat di tanda centang hanya memilih
 * sekali, dan riwayat pengajuan tersimpan per kunci yang bisa dipilih
 * dari daftar di langkah 1 (baru, buka, hapus).
 *
 * Memakai server + mesin yang sama dengan test_rekap_pentasyarufan,
 * data karangan. Jaringan luar diblokir.
 *
 *   node tools/test_ump_tampilan.js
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
  const lk = await rpc('apiBuatLinkHarian', [SU, 'kantor']);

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
  const buka = async () => {
    await page.goto(ALAMAT + '/ump.html?t=' + lk.token, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#u_kantor', { state: 'attached', timeout: 20000 });
    await page.waitForTimeout(1200);
  };

  try {
    await buka();
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await buka();

    /* ---------- A. Ukuran sentuh ---------- */
    const tema = await page.evaluate(() => {
      const el = document.querySelector('.up-tema');
      if (!el) return -1;
      const r = el.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height) };
    });
    cek('tombol tema >= 40px', !!tema && tema.h >= 40 && tema.w >= 40, tema);

    await page.evaluate(() => document.querySelector('label.up-opsi:has(#f_c) .up-tanda')?.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(3000);
    await page.waitForFunction(() => { const b = document.getElementById('boot'); return !b || b.classList.contains('hidden') || getComputedStyle(b).display === 'none' || parseFloat(getComputedStyle(b).opacity) < 0.05; }, null, { timeout: 15000 });
    await page.waitForTimeout(300);
    const titikKlik = await page.evaluate(() => {
      const tanda = document.querySelector('label.up-opsi:has(#f_c) .up-tanda');
      if (!tanda) return null;
      const r = tanda.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await page.mouse.click(titikKlik.x, titikKlik.y);
    await page.waitForTimeout(400);
    const setelahKlikTanda = await page.evaluate(() => {
      const inp = document.getElementById('f_c');
      return inp ? inp.checked : null;
    });
    cek('klik tepat di tanda centang memilih formulir (sekali, tidak membatalkan diri)',
      setelahKlikTanda === true, setelahKlikTanda);

    /* ---------- B. Riwayat pengajuan per kunci ---------- */
    await page.evaluate(() => {
      const sel = document.getElementById('u_kantor');
      const opt = [...sel.options].find((o) => o.value);
      sel.value = opt.value;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.fill('#u_pemohon', 'Pemohon Uji');
    await page.waitForTimeout(900);
    const kunci1 = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.indexOf('laz_ump') === 0));
    cek('isian tersimpan di kunci pertama', kunci1.length >= 1, kunci1);

    await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find((b) => /pengajuan baru/i.test(b.textContent));
      if (btn) btn.click();
      return !!btn;
    });
    await page.waitForTimeout(600);
    const kosong = await page.evaluate(() => ({
      pemohon: (document.getElementById('u_pemohon') || {}).value || '',
      kunci: Object.keys(localStorage).filter((k) => k.indexOf('laz_ump') === 0),
    }));
    cek('tombol pengajuan baru mengosongkan isian dan membuat kunci baru',
      kosong.pemohon === '' && kosong.kunci.length >= 2, kosong);

    const daftar = await page.evaluate(() => {
      const el = document.getElementById('u_riwayat');
      if (!el) return null;
      return [...el.options].map((o) => o.textContent.trim());
    });
    cek('daftar riwayat pengajuan tampil di langkah 1', !!daftar && daftar.length >= 2, daftar);

    await page.evaluate(() => {
      const el = document.getElementById('u_riwayat');
      if (!el) return;
      const opt = [...el.options].find((o) => o.value && o.value !== el.value);
      if (!opt) return;
      el.value = opt.value;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.waitForTimeout(600);
    const kebuka = await page.evaluate(() => (document.getElementById('u_pemohon') || {}).value || '');
    cek('memilih riwayat membuka isian lama', kebuka === 'Pemohon Uji', kebuka);

    /* ---------- C. Kotak centang gaji ---------- */
    await page.evaluate(() => {
      document.querySelector('label.up-opsi:has(#f_d)')?.click();
    });
    await page.click('button[data-ke="2"]');
    await page.waitForSelector('#tot_d', { timeout: 10000 });
    const gaji = await page.evaluate(() => {
      const inp = document.getElementById('u_gaji');
      const lbl = inp ? inp.closest('label') : null;
      const r = (e) => (e ? { w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) } : null);
      return { kotak: r(inp), baris: r(lbl) };
    });
    cek('kotak centang gaji >= 24px dan baris labelnya >= 44px',
      !!gaji.kotak && gaji.kotak.h >= 24 && !!gaji.baris && gaji.baris.h >= 44, gaji);

    cek('tidak ada galat JavaScript di layar', galatHalaman.length === 0, galatHalaman.slice(0, 3));
  } finally {
    await browser.close();
    srv.close();
  }

  console.log('\ntest_ump_tampilan.js  ' + ok + '/' + (ok + gagal) + (gagal ? ' ADA YANG GAGAL' : ' SEMUA LULUS'));
  process.exit(gagal ? 1 : 0);
})().catch((e) => { console.error('GAGAL TOTAL:', e); process.exit(1); });
