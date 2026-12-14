/* Uji audit halaman publik: label isian dan kontras teks kaki.
 *
 * KENAPA ADA. Audit 14 Desember 2026 pada halaman yang dibuka tanpa
 * masuk (lacak, public, harian, saldo-kl, sinkron-kl, pengajuan, ump)
 * menemukan:
 *   - input nomor kwitansi di public.html tanpa label,
 *   - input kode akses di saldo-kl/sinkron-kl tanpa label (judulnya
 *     hanya <div class="kl-label">, bukan <label for>),
 *   - baris kedua kaki public.html memakai opacity .75 sehingga
 *     kontras efektifnya jatuh dari 5,09:1 menjadi 3,09:1.
 *
 * Dijalankan: node tools/test_audit_publik.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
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
  const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
  const srv = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (url.startsWith('/api/')) {
      let b = ''; req.on('data', (c) => { b += c; });
      req.on('end', () => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ result: { ok: true, namaLembaga: 'Lembaga Uji', alamat: 'Jl. Uji No. 1', telepon: '0274-000', email: 'uji@contoh.id', baris: [], daftar: [], data: null, pengaturan: {}, ringkasan: {}, layanan: [], dana: [], program: [], tren: [] } }));
      });
      return;
    }
    const f = path.join(PUBLIK, url === '/' ? 'index.html' : url);
    if (!f.startsWith(PUBLIK) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(''); return; }
    res.setHeader('Content-Type', MIME[path.extname(f)] || 'application/octet-stream');
    fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const A = 'http://127.0.0.1:' + srv.address().port;

  const browser = await chromium.launch(CHROMIUM);
  const ctx = await browser.newContext({ timezoneId: 'Asia/Jakarta', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await ctx.addInitScript(() => { try { navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); } catch (_) {} });
  const page = await ctx.newPage();
  const galatHalaman = [];
  page.on('pageerror', (e) => galatHalaman.push(String(e.message).slice(0, 120)));

  const labelMenyatu = () => page.evaluate(() => {
    const semua = [...document.querySelectorAll('input, select, textarea')]
      .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && el.type !== 'hidden'; });
    return semua.filter((el) => {
      if (el.getAttribute('aria-label')) return false;
      if (el.id && document.querySelector('label[for="' + el.id + '"]')) return false;
      if (el.closest('label')) return false;
      if (el.getAttribute('aria-labelledby')) return false;
      return true;
    }).map((el) => el.id || el.name || el.type);
  });

  try {
    /* ---------- A. public.html: label kwitansi dan kontras kaki ---------- */
    await page.goto(A + '/public.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2200);
    const tanpaLabelPub = await labelMenyatu();
    cek('public.html: semua isian berlabel di 390px', tanpaLabelPub.length === 0, tanpaLabelPub);

    const kontrasKaki = await page.evaluate(() => {
      const kaki = document.querySelector('.pub-kaki');
      if (!kaki) return null;
      const rgb = (s) => (s.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
      const lum = (v) => { const x = v.map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return x[0] * 0.2126 + x[1] * 0.7152 + x[2] * 0.0722; };
      const hasil = [];
      kaki.querySelectorAll('div').forEach((d) => {
        const cs = getComputedStyle(d);
        let node = d, bg = null;
        while (node && node !== document.body) { const c = getComputedStyle(node).backgroundColor; if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') { bg = c; break; } node = node.parentElement; }
        if (!bg) bg = getComputedStyle(document.body).backgroundColor;
        const bgRgb = rgb(bg);
        const op = parseFloat(cs.opacity);
        const fgEf = rgb(cs.color).map((v, k) => Math.round(v * op + bgRgb[k] * (1 - op)));
        const a = lum(fgEf), b = lum(bgRgb);
        hasil.push(Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100);
      });
      return hasil;
    });
    cek('public.html: kontras kaki >= 4,5:1 termasuk opacity',
      Array.isArray(kontrasKaki) && kontrasKaki.length > 0 && kontrasKaki.every((r) => r >= 4.5), kontrasKaki);

    /* ---------- B. saldo-kl dan sinkron-kl: label kode akses ---------- */
    for (const hal of ['saldo-kl.html', 'sinkron-kl.html']) {
      await page.goto(A + '/' + hal, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1500);
      const tanpa = await labelMenyatu();
      cek(hal + ': kode akses berlabel di 390px', tanpa.length === 0, tanpa);
      const gulirX = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      cek(hal + ': tanpa gulir mendatar di 390px', gulirX <= 1, gulirX);
    }

    /* ---------- C. halaman publik lain tanpa galat dan tanpa label hilang ---------- */
    for (const hal of ['lacak.html', 'harian.html', 'pengajuan.html', 'ump.html']) {
      await page.goto(A + '/' + hal, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1500);
      const tanpa = await labelMenyatu();
      cek(hal + ': semua isian berlabel di 390px', tanpa.length === 0, tanpa);
    }

    cek('tidak ada galat JavaScript di halaman publik', galatHalaman.length === 0, galatHalaman.slice(0, 3));
  } finally {
    await browser.close();
    srv.close();
  }

  console.log('\ntest_audit_publik.js  ' + ok + '/' + (ok + gagal) + (gagal ? ' ADA YANG GAGAL' : ' SEMUA LULUS'));
  process.exit(gagal ? 1 : 0);
})().catch((e) => { console.error('GAGAL TOTAL:', e); process.exit(1); });
