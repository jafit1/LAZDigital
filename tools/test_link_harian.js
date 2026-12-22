/* Uji link Penghimpunan Harian (permintaan pemilik, 2 Oktober 2026).
 *
 * Dua link baru, terpisah dari link Dashboard Publik yang sudah ada:
 *  - Untuk donatur: semua penghimpunan per hari, lengkap dengan nama donatur,
 *    nominal, fundraiser, dan metode. Nama ditampilkan lengkap, kecuali yang
 *    memang anonim ("Hamba Allah", "NN", kosong). Setoran KLL/ULL ditandai.
 *  - Untuk KLL & ULL: satu link untuk semua kantor, hanya setoran kantor,
 *    dengan ringkasan per kantor hari ini dan bulan ini, bisa disaring.
 * Keduanya hari ini secara bawaan, bisa pilih tanggal lain, dan memperbarui
 * sendiri. Yang TIDAK boleh ikut keluar: telepon, email, alamat,
 * keterangan, nomor kwitansi, rekening, petugas.
 *
 * Datanya BUATAN.
 *
 *   node tools/test_link_harian.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

function muatPlaywright() {
  for (const p of ['playwright', '/opt/node-tools/node_modules/playwright']) {
    try { return require(p); } catch (_) { /* coba berikutnya */ }
  }
  return null;
}
const pw = muatPlaywright();
const CHROMIUM = require('./_luncurkan.js')(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
const AKAR = path.join(__dirname, '..');
const PUBLIK = path.join(AKAR, 'src', 'public');
const engine = require(path.join(AKAR, 'api', '_engine.js'));
const skema = require(path.join(AKAR, 'lib', 'laz-skema.js'));

let ok = 0, gagal = 0;
const cek = (nama, syarat, info) => {
  if (syarat) { ok++; console.log('  OK   |', nama); }
  else { gagal++; console.log('  GAGAL|', nama, info === undefined ? '' : String(JSON.stringify(info)).slice(0, 300)); }
};
const SANDI = 'Admin12345';
const tgl = (geser) => new Date(Date.now() + 7 * 3600e3 + (geser || 0) * 864e5).toISOString().slice(0, 10);
const HARI_INI = tgl(0), KEMARIN = tgl(-1), BESOK = tgl(1);
const BULAN_LALU = (() => { const d = new Date(Date.now() + 7 * 3600e3); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 10); })();
/* Tanggal lain di bulan ini (bukan hari ini) untuk rincian dana rekap, supaya
   angka uji harian tidak bergeser. Kalau hari ini tanggal 1, pakai hari ini. */
const BULAN_INI_LAIN = HARI_INI.endsWith('-01') ? HARI_INI : HARI_INI.slice(0, 8) + '01';
let DB = null, TOKEN = '';
const LAY = {};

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
  const pribadi = { telepon: '081299990000', email: 'rahasia@contoh.id', alamat: 'Jl. Rahasia No. 9', keterangan: 'catatan internal petugas',
    noKwitansi: 'KW-RAHASIA-1', petugas: 'Petugas Rahasia', rekeningId: 'rek-rahasia', atasNama: 'Atas Nama Rahasia' };
  tambahBaris('Penghimpunan', Object.assign({ id: 'h1', tanggal: HARI_INI, jenisDana: 'Infak', subJenis: 'Infak Umum', namaDonatur: 'Budi Contoh', tipeDonatur: 'Perorangan',
    jumlah: 100000, metode: 'Transfer Bank', fundraising: 'Rina Contoh', dibuat: new Date().toISOString() }, pribadi));
  tambahBaris('Penghimpunan', { id: 'h2', tanggal: HARI_INI, jenisDana: 'Zakat', subJenis: 'Zakat Maal', namaDonatur: '', jumlah: 300000, metode: 'QRIS' });
  tambahBaris('Penghimpunan', { id: 'h3', tanggal: HARI_INI, jenisDana: 'Infak', namaDonatur: 'NN', jumlah: 50000, metode: 'Cash/Tunai' });
  tambahBaris('Penghimpunan', { id: 'h4', tanggal: HARI_INI, jenisDana: 'Infak', namaDonatur: 'KLL Kota Contoh', tipeDonatur: 'KLL', layananId: LAY['Kota Contoh'],
    jumlah: 2000000, metode: 'Cash/Tunai', fundraising: 'KLL Kota Contoh' });
  tambahBaris('Penghimpunan', { id: 'h5', tanggal: HARI_INI, jenisDana: 'Infak', namaDonatur: 'ULL Masjid Contoh', tipeDonatur: 'ULL', layananId: LAY['Masjid Contoh'],
    jumlah: 500000, metode: 'Transfer Bank' });
  tambahBaris('Penghimpunan', { id: 'h6', tanggal: KEMARIN, jenisDana: 'Infak', namaDonatur: 'Siti Kemarin', jumlah: 75000, metode: 'QRIS' });
  tambahBaris('Penghimpunan', { id: 'h7', tanggal: BULAN_LALU, jenisDana: 'Infak', namaDonatur: 'KLL Kota Contoh', layananId: LAY['Kota Contoh'], jumlah: 9000000, metode: 'Cash/Tunai' });
  /* Rincian dana per kantor dan setoran daerah untuk tampilan Bulanan (27 Okt 2026). */
  tambahBaris('Penghimpunan', { id: 'h8', tanggal: BULAN_INI_LAIN, jenisDana: 'Zakat', subJenis: 'Zakat Maal', namaDonatur: 'KLL Kota Contoh', layananId: LAY['Kota Contoh'], jumlah: 700000, metode: 'Cash/Tunai' });
  tambahBaris('Penghimpunan', { id: 'h9', tanggal: BULAN_INI_LAIN, jenisDana: 'Infak', subJenis: 'Infak Terikat', namaDonatur: 'KLL Kota Contoh', layananId: LAY['Kota Contoh'], jumlah: 300000, metode: 'Transfer Bank' });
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

(async () => {
  await siapkanDB();

  console.log('\n=== A. MEMBUAT DAN MEMATIKAN LINK ===');
  cek('sebelum dibuat, token sembarang ditolak', /tidak valid/i.test(await galat('apiPenghimpunanHarian', ['a'.repeat(32), HARI_INI])));
  cek('token kosong ditolak', /tidak valid/i.test(await galat('apiPenghimpunanHarian', ['', HARI_INI])));
  const info0 = await rpc('apiInfoLinkHarian', [TOKEN]);
  cek('awalnya kedua link belum aktif', info0 && info0.donatur && !info0.donatur.aktif && !info0.kantor.aktif, info0);
  const lD = await rpc('apiBuatLinkHarian', [TOKEN, 'donatur']);
  const lK = await rpc('apiBuatLinkHarian', [TOKEN, 'kantor']);
  cek('link donatur dan link KLL/ULL punya token sendiri-sendiri', lD.token && lK.token && lD.token !== lK.token && lD.token.length >= 24, [lD, lK]);
  cek('jenis link yang tidak dikenal ditolak', /tidak dikenal/i.test(await galat('apiBuatLinkHarian', [TOKEN, 'semua'])));
  const pub = await rpc('apiGetPublicLinkInfo', [TOKEN]);
  cek('link Dashboard Publik lama tidak ikut menyala', !pub.enabled, pub);
  cek('token link harian tidak bisa ditulis lewat Pengaturan umum', /IZIN/.test(await galat('apiSaveSettings', [TOKEN, { lhTokenDonatur: 'x'.repeat(32) }])));
  const boot = await rpc('apiBootstrap', [TOKEN]);
  cek('token link harian tidak ikut terkirim ke peramban lewat Settings', !JSON.stringify(boot.settings).includes(lD.token) && !JSON.stringify(boot.settings).includes(lK.token));

  console.log('\n=== B. LINK DONATUR ===');
  const d = await rpc('apiPenghimpunanHarian', [lD.token, '']);
  cek('tanpa tanggal: hari ini', d.tanggal === HARI_INI && d.jenis === 'donatur', [d.tanggal, d.jenis]);
  cek('semua penghimpunan hari ini tampil (5 transaksi)', d.baris.length === 5, d.baris.map((x) => x.nama));
  cek('total hari ini Rp 2.950.000', d.ringkas.total === 2950000 && d.ringkas.n === 5, d.ringkas);
  const budi = d.baris.find((x) => x.nama === 'Budi Contoh') || {};
  cek('nama donatur tampil lengkap', !!budi.nama);
  cek('nominal, fundraiser, metode, dan jenis dana ikut', budi.jumlah === 100000 && budi.fundraising === 'Rina Contoh' && budi.metode === 'Transfer Bank' && /Infak/.test(budi.dana), budi);
  cek('nama kosong dan "NN" jadi "Hamba Allah"', d.baris.filter((x) => x.nama === 'Hamba Allah').length === 2, d.baris.map((x) => x.nama));
  const kll = d.baris.find((x) => x.jumlah === 2000000) || {};
  cek('setoran KLL ditandai kantornya', kll.tipe === 'KLL' && /Kota Contoh/.test(kll.kantor), kll);
  cek('setoran langsung ke daerah tidak bertanda kantor', !budi.kantor && budi.tipe === 'Daerah', budi);
  const json = JSON.stringify(d);
  const bocor = ['081299990000', 'rahasia@contoh.id', 'Jl. Rahasia', 'catatan internal', 'KW-RAHASIA', 'Petugas Rahasia', 'rek-rahasia', 'Atas Nama Rahasia', 'lhToken', 'publicToken']
    .filter((x) => json.includes(x));
  cek('telepon, email, alamat, keterangan, kwitansi, petugas, rekening tidak ikut keluar', bocor.length === 0, bocor);
  cek('rincian per metode', d.ringkas.perMetode && d.ringkas.perMetode['QRIS'] === 300000 && d.ringkas.perMetode['Transfer Bank'] === 600000, d.ringkas.perMetode);
  cek('ringkasan bulan berjalan ikut (tanpa bulan lalu)', d.bulan && d.bulan.total >= 2950000 && d.bulan.total < 2950000 + 9000000, d.bulan);
  const kmr = await rpc('apiPenghimpunanHarian', [lD.token, KEMARIN]);
  cek('pilih tanggal kemarin: hanya transaksi kemarin', kmr.tanggal === KEMARIN && kmr.baris.length === 1 && kmr.baris[0].nama === 'Siti Kemarin', kmr.baris);
  const bsk = await rpc('apiPenghimpunanHarian', [lD.token, BESOK]);
  cek('tanggal masa depan dikembalikan ke hari ini', bsk.tanggal === HARI_INI, bsk.tanggal);
  const ngawur = await rpc('apiPenghimpunanHarian', [lD.token, '2026-13-45<script>']);
  cek('tanggal tidak sah dikembalikan ke hari ini', ngawur.tanggal === HARI_INI, ngawur.tanggal);

  console.log('\n=== C. LINK KLL & ULL ===');
  const k = await rpc('apiPenghimpunanHarian', [lK.token, '']);
  cek('jenisnya kantor', k.jenis === 'kantor');
  cek('hanya setoran KLL/ULL yang tampil', k.baris.length === 2 && k.baris.every((x) => x.tipe === 'KLL' || x.tipe === 'ULL'), k.baris);
  cek('tidak memuat nama donatur perorangan', !JSON.stringify(k).includes('Budi Contoh') && !JSON.stringify(k).includes('Hamba Allah'));
  const pk = (k.perKantor || []).find((x) => /Kota Contoh/.test(x.kantor)) || {};
  cek('ringkasan per kantor: hari ini dan bulan ini', pk.hariIni === 2000000 && pk.bulanIni >= 2000000 && pk.bulanIni < 11000000 && pk.tipe === 'KLL', k.perKantor);
  cek('daftar kantor memuat semua KLL/ULL terdaftar, termasuk yang belum setor', (k.perKantor || []).length === 2, k.perKantor);
  cek('total hari ini hanya setoran kantor', k.ringkas.total === 2500000, k.ringkas);
  /* Rekap bulanan (pemilik, 27 Oktober 2026): per kantor di bulan yang dipilih,
     rinci zakat/infak terikat/infak umum dan total, untuk menemukan kantor yang
     belum setor ke daerah. Daerah ikut, di urutan teratas. */
  const R = k.rekap || {}, BLN = HARI_INI.slice(0, 7), BLN_LALU = BULAN_LALU.slice(0, 7);
  cek('rekap: bulan tunggal, bulan yang dilihat', R.bulan === BLN, R.bulan);
  const rKota = (R.kantor || []).find((x) => /Kota Contoh/.test(x.kantor)) || {}, rMasjid = (R.kantor || []).find((x) => /Masjid Contoh/.test(x.kantor)) || {};
  cek('rekap: rincian dana per kantor', rKota.zakat === 700000 && rKota.infakTerikat === 300000 && rKota.infakUmum === 2000000 && rKota.total === 3000000 && rKota.n === 3, rKota);
  cek('rekap: kantor lain terpisah', rMasjid.infakUmum === 500000 && rMasjid.total === 500000 && rMasjid.zakat === 0, rMasjid);
  cek('rekap: tanggal setoran terakhir, tipe kantor', rKota.terakhir === HARI_INI && rKota.tipe === 'KLL', rKota);
  cek('rekap: Daerah ikut dan di urutan teratas, bukan "belum setor"', R.kantor[0].tipe === 'Daerah' && R.kantor[0].terdaftar === false && R.kantor[0].total > 0, R.kantor[0]);
  cek('rekap: kantor diurut total tertinggi setelah Daerah', R.kantor[1].total >= R.kantor[2].total, R.kantor.map((x) => [x.kantor, x.total]));
  cek('rekap: tanpa nama donatur perorangan', !JSON.stringify(R).includes('Budi'));
  const kLalu = await rpc('apiPenghimpunanHarian', [lK.token, BULAN_LALU]);
  cek('rekap mengikuti bulan tanggal yang dilihat', kLalu.rekap.bulan === BLN_LALU && kLalu.rekap.kantor.find((x) => /Kota/.test(x.kantor)).total === 9000000, kLalu.rekap.bulan);
  await rpc('apiSaveLayanan', [TOKEN, { tipe: 'KLL', nama: 'Sepi Contoh', aktif: 'true', telepon: '081277770000', penanggungJawab: 'PJ Rahasia' }]);
  const k2 = await rpc('apiPenghimpunanHarian', [lK.token, '']);
  const rSepi = k2.rekap.kantor.find((x) => /Sepi Contoh/.test(x.kantor)) || {};
  cek('rekap: kantor yang belum pernah setor tetap terdaftar, nol, tanpa tanggal terakhir', rSepi.total === 0 && rSepi.terdaftar === true && rSepi.terakhir === '', rSepi);
  cek('rekap: tanpa telepon dan penanggung jawab kantor', !/081277770000|PJ Rahasia/.test(JSON.stringify(k2)));
  cek('link donatur tanpa rekap kantor', d.rekap === undefined);

  /* Rekap setahun (pemilik, 6 Desember 2026): pilihan "Semua bulan" pada
     tautan KLL/ULL memakai satu pembacaan Januari sampai Desember, supaya
     layar dan berkas PDF tidak menggabungkan dua potret data berbeda. */
  const TH = HARI_INI.slice(0, 4);
  const kTh = await rpc('apiPenghimpunanHarian', [lK.token, '', { tahun: TH }]);
  const RT = kTh.rekapTahun || {};
  cek('rekap setahun: dua belas bulan berurutan', (RT.bulan || []).length === 12 && RT.bulan[0].bulan === TH + '-01' && RT.bulan[11].bulan === TH + '-12', RT.bulan && RT.bulan.map((x) => x.bulan));
  cek('rekap setahun: tahunnya sesuai pilihan', RT.tahun === TH, RT.tahun);
  const jmlBulan = (RT.bulan || []).reduce((a, b) => a + b.total, 0);
  const jmlKantor = (RT.kantor || []).reduce((a, b) => a + b.total, 0);
  const jmlHarap = R.kantor.reduce((a, b) => a + b.total, 0) + (BULAN_LALU.slice(0, 4) === TH ? kLalu.rekap.kantor.reduce((a, b) => a + b.total, 0) : 0);
  cek('rekap setahun: jumlah dua belas bulan sama dengan jumlah kantor', jmlBulan === jmlKantor && jmlBulan === jmlHarap, [jmlBulan, jmlKantor, jmlHarap]);
  cek('rekap setahun: Daerah tetap di urutan teratas', RT.kantor[0] && RT.kantor[0].tipe === 'Daerah', RT.kantor && RT.kantor[0]);
  cek('rekap setahun: kantor terdaftar yang belum setor tetap muncul dengan nol', (RT.kantor || []).some((x) => /Sepi Contoh/.test(x.kantor) && x.total === 0 && x.terdaftar === true), (RT.kantor || []).map((x) => [x.kantor, x.total]));
  cek('rekap setahun: tanpa nama donatur perorangan', !JSON.stringify(RT).includes('Budi'));
  const kThMaju = await rpc('apiPenghimpunanHarian', [lK.token, '', { tahun: String(Number(TH) + 1) }]);
  cek('rekap setahun: tahun depan tidak dibaca', kThMaju.rekapTahun === undefined);
  const kThSalah = await rpc('apiPenghimpunanHarian', [lK.token, '', { tahun: 'dua ribu' }]);
  cek('rekap setahun: tahun tidak sah diabaikan', kThSalah.rekapTahun === undefined);
  const dTh = await rpc('apiPenghimpunanHarian', [lD.token, '', { tahun: TH }]);
  cek('link donatur tidak mendapat rekap setahun', dTh.rekapTahun === undefined);

  console.log('\n=== D. MEMATIKAN ===');
  await rpc('apiMatikanLinkHarian', [TOKEN, 'donatur']);
  cek('link donatur yang dimatikan ditolak', /tidak valid/i.test(await galat('apiPenghimpunanHarian', [lD.token, ''])));
  cek('link KLL/ULL tetap jalan', (await rpc('apiPenghimpunanHarian', [lK.token, ''])).jenis === 'kantor');
  const lD2 = await rpc('apiBuatLinkHarian', [TOKEN, 'donatur']);
  cek('buat ulang memberi token baru, token lama tetap mati', lD2.token !== lD.token && /tidak valid/i.test(await galat('apiPenghimpunanHarian', [lD.token, ''])));

  if (!pw) { console.log('\nPlaywright tidak ada, bagian tampilan dilewati.'); }
  else {
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const A = 'http://127.0.0.1:' + srv.address().port;
    const browser = await pw.chromium.launch(CHROMIUM);
    const ctx = await browser.newContext({ timezoneId: 'Asia/Jakarta', viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await ctx.addInitScript(() => { window.__ujiJedaHarian = 400; try { navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); } catch (_) {} });
    const page = await ctx.newPage();
    const galatHal = [];
    page.on('pageerror', (e) => galatHal.push(e.message));
    try {
      console.log('\n=== E. HALAMAN DONATUR ===');
      await page.goto(A + '/harian.html?t=' + lD2.token);
      await page.waitForSelector('.lh-baris', { timeout: 15000 });
      const isi = await page.evaluate(() => document.body.innerText);
      cek('total hari ini tampil', /2\.950\.000/.test(await page.textContent('#lhTotal')), await page.textContent('#lhTotal'));
      cek('nama donatur dan Hamba Allah tampil', /Budi Contoh/.test(isi) && /Hamba Allah/.test(isi));
      cek('fundraiser dan metode tampil', /Rina Contoh/.test(isi) && /QRIS/.test(isi) && /Transfer Bank/.test(isi));
      const tanda = await page.evaluate(() => [...document.querySelectorAll('.lh-baris')].filter((b) => b.querySelector('.lh-kantor')).map((b) => [b.querySelector('.lh-nama-d').firstChild.textContent.trim(), b.querySelector('.lh-kantor').textContent]));
      cek('setoran KLL/ULL bertanda jenis kantornya, tanpa nama dobel', tanda.length === 2 && tanda.some((x) => x[0] === 'KLL Kota Contoh' && x[1] === 'KLL') && tanda.some((x) => x[0] === 'ULL Masjid Contoh' && x[1] === 'ULL'), tanda);
      cek('hari ini ditulis "hari ini", bukan "hari itu"', /Terhimpun hari ini/i.test(isi), isi.slice(0, 300));
      cek('tidak ada em dash di halaman', !/\u2014/.test(isi));
      const warna = await page.evaluate(() => { const e = document.querySelector('.lh-utama'), t = document.getElementById('lhTotal');
        return { bg: getComputedStyle(e).backgroundImage, teks: getComputedStyle(t).color, perangkat: document.documentElement.getAttribute('data-perangkat') }; });
      cek('blok total memakai gradasi aksen yang sama dengan aplikasi utama, teks putih', /gradient/.test(warna.bg) && warna.teks === 'rgb(255, 255, 255)', warna);
      cek('perangkat pembuka terbaca (data-perangkat terpasang)', /^(hp|tablet|laptop|desktop)$/.test(warna.perangkat), warna.perangkat);
      const ringkas = await page.evaluate(() => ({ kotak: document.querySelectorAll('.lh-k, .lap-filter label').length,
        totalDiKepala: !!document.querySelector('.lh-head #lhTotal'), kata: document.body.innerText.split(/\s+/).length }));
      cek('sederhana: angka utama di kepala, tanpa deretan kartu angka dan label kotak', ringkas.totalDiKepala && ringkas.kotak === 0, ringkas);
      cek('sederhana: teks halaman donatur di bawah 130 kata untuk 5 donasi', ringkas.kata < 130, ringkas.kata);
      /* Pemilik: "kalender jangan bawaan, dropdown sesuaikan desain web". */
      const kendali = await page.waitForFunction(() => {
        const t = document.getElementById('lhTanggal');
        return t && t.previousElementSibling && t.previousElementSibling.classList.contains('datepicker-enhanced') && getComputedStyle(t).display === 'none';
      }, null, { timeout: 5000 }).then(() => true).catch(() => false);
      cek('kalender memakai pemilih tanggal web, bukan bawaan peramban', kendali);
      cek('ada kotak cari donatur', (await page.$('#lhCari')) !== null);
      await page.fill('#lhCari', 'rina');
      await page.waitForTimeout(150);
      let namaTampil = await page.evaluate(() => [...document.querySelectorAll('.lh-baris .lh-nama-d')].map((x) => x.firstChild.textContent.trim()));
      cek('cari "rina" menemukan donasi lewat fundraiser Rina', namaTampil.length === 1 && namaTampil[0] === 'Budi Contoh', namaTampil);
      await page.focus('#lhCari');
      await page.waitForTimeout(1200);
      cek('ketikan pencarian tidak hilang saat halaman memperbarui sendiri',
        (await page.inputValue('#lhCari')) === 'rina' && await page.evaluate(() => document.activeElement && document.activeElement.id === 'lhCari'));
      await page.click('#lhCariHapus');
      await page.waitForTimeout(150);
      namaTampil = await page.evaluate(() => document.querySelectorAll('.lh-baris').length);
      cek('tombol hapus pencarian mengembalikan semua donasi', namaTampil === 5, namaTampil);
      cek('judulnya bukan judul Dashboard Publik', !/Transparansi Dana/.test(await page.title()), await page.title());
      tambahBaris('Penghimpunan', { id: 'h8', tanggal: HARI_INI, jenisDana: 'Sedekah', namaDonatur: 'Donatur Baru Masuk', jumlah: 25000, metode: 'QRIS', dibuat: new Date().toISOString() });
      const muncul = await page.waitForFunction(() => /Donatur Baru Masuk/.test(document.body.innerText), null, { timeout: 8000 }).then(() => true).catch(() => false);
      cek('transaksi baru muncul sendiri tanpa memuat ulang', muncul);
      cek('transaksi baru ditandai', await page.evaluate(() => [...document.querySelectorAll('.lh-baris.lh-baru')].some((x) => /Donatur Baru Masuk/.test(x.textContent))));
      cek('total ikut bertambah', /2\.975\.000/.test(await page.textContent('#lhTotal')), await page.textContent('#lhTotal'));
      await page.evaluate((t) => { const i = document.getElementById('lhTanggal'); i.value = t; i.dispatchEvent(new Event('change', { bubbles: true })); }, KEMARIN);
      await page.waitForFunction(() => /Siti Kemarin/.test(document.body.innerText), null, { timeout: 8000 }).catch(() => {});
      const isiKmr = await page.evaluate(() => document.body.innerText);
      cek('pilih tanggal kemarin menampilkan transaksi kemarin saja', /Siti Kemarin/.test(isiKmr) && !/Budi Contoh/.test(isiKmr));
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(300);
      cek('di layar HP tidak ada geser ke samping', await page.evaluate(() => document.documentElement.scrollWidth <= 391), await page.evaluate(() => document.documentElement.scrollWidth));

      console.log('\n=== F. HALAMAN KLL & ULL ===');
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(A + '/harian.html?t=' + lK.token);
      /* Sejak 4d784d7 link kantor dibuka langsung di tampilan Bulanan;
         untuk menguji tampilan harian, pindah ke tab Harian dulu. */
      await page.evaluate(() => { const b = document.getElementById('lhModeH'); if (b) b.click(); });
      await page.waitForSelector('.lh-kantor-kartu', { timeout: 15000 });
      const isiK = await page.evaluate(() => document.body.innerText);
      cek('ringkasan per kantor tampil', /KLL Kota Contoh/.test(isiK) && /ULL Masjid Contoh/.test(isiK));
      cek('donatur perorangan tidak tampil', !/Budi Contoh/.test(isiK));
      /* Pemilik: "lebih menarik tapi simple, tidak banyak keterangan". Dropdown
         kantor dibuang karena kartu kantornya sendiri sudah jadi saringan. */
      cek('tanpa dropdown kantor yang dobel dengan kartu kantor', (await page.$('#lhSaring')) === null);
      cek('ada kotak "Cari kantor layanan"', (await page.getAttribute('#lhCari', 'placeholder')) === 'Cari kantor layanan');
      await page.fill('#lhCari', 'masjid');
      await page.waitForTimeout(150);
      const cariK = await page.evaluate(() => ({ kartu: [...document.querySelectorAll('.lh-kantor-kartu')].map((x) => x.textContent), baris: document.querySelectorAll('.lh-baris').length }));
      cek('cari kantor menyaring kartu dan rincian', cariK.kartu.length === 1 && /Masjid/.test(cariK.kartu[0]) && cariK.baris === 1, cariK);
      await page.fill('#lhCari', '');
      await page.waitForTimeout(100);
      await page.evaluate(() => [...document.querySelectorAll('.lh-kantor-kartu')].find((x) => /Masjid/.test(x.textContent)).click());
      await page.waitForTimeout(200);
      const baris = await page.evaluate(() => [...document.querySelectorAll('.lh-baris')].map((x) => x.textContent));
      cek('klik kartu kantor hanya menampilkan kantor itu', baris.length === 1 && /Masjid Contoh/.test(baris[0]), baris);
      await page.click('.lh-hapus-saring');
      await page.waitForTimeout(150);
      cek('"Semua kantor" mengembalikan semua setoran', (await page.$$('.lh-baris')).length === 2);

      /* Tampilan bulanan: kartu rinci per kantor, Daerah teratas, belum setor
         dipisah KLL dan ULL beserta jumlahnya (permintaan pemilik, 21 Des 2026). */
      await rpc('apiSaveLayanan', [TOKEN, { tipe: 'KLL', nama: 'Sepi Dua', aktif: 'true' }]);
      await rpc('apiSaveLayanan', [TOKEN, { tipe: 'ULL', nama: 'Masjid Sepi', aktif: 'true' }]);
      await page.evaluate(() => muat(''));
      await page.waitForTimeout(500);
      cek('ada pilihan Harian dan Bulanan', (await page.$('#lhModeH')) !== null && (await page.$('#lhModeB')) !== null);
      await page.click('#lhModeB');
      await page.waitForSelector('.lh-rk-daftar', { timeout: 5000 });
      cek('bulanan: bawaannya daftar ke bawah, bukan grid', (await page.$('.lh-rk-kartu-grid')) === null);
      const bln = await page.evaluate(() => ({
        kartu: [...document.querySelectorAll('.lh-rk-db .lh-nama-d')].map((x) => x.textContent),
        daerahAtas: document.querySelector('.lh-rk-db').classList.contains('daerah'),
        rinciKota: (() => { const k = [...document.querySelectorAll('.lh-rk-db')].find((e) => /Kota Contoh/.test(e.textContent)); return k ? [...k.querySelectorAll('.lh-rk-dc')].map((d) => d.getAttribute('data-l')) : []; })(),
        belum: [...document.querySelectorAll('.lh-rk-belum .lh-nama-d')].map((x) => x.textContent),
        lompat: [...document.querySelectorAll('.lh-lompat')].map((x) => x.textContent.replace(/\s+/g, ' ').trim()),
        lompatKLL: !!document.querySelector('#lhLompatKLL'),
        lompatULL: !!document.querySelector('#lhLompatULL'),
        kelompok: [...document.querySelectorAll('.lh-rk-belum')].map((g) => ({
          tipe: g.getAttribute('data-tipe'),
          id: g.id,
          judul: (document.getElementById(g.id) && document.getElementById(g.id).previousElementSibling)
            ? document.getElementById(g.id).previousElementSibling.textContent.replace(/\s+/g, ' ').trim() : '',
          nama: [...g.querySelectorAll('.lh-nama-d')].map((x) => x.textContent)
        })),
        kepala: document.getElementById('lhInfo').textContent.replace(/\s+/g, ' ').trim(),
        pemilihBulan: !!document.querySelector('#lhBulan') && !document.getElementById('lhBlnBaris').classList.contains('hidden'),
        tanggalTersembunyi: document.getElementById('lhTglBaris').classList.contains('hidden'),
        teks: document.body.innerText
      }));
      cek('bulanan: Daerah di kartu teratas', bln.daerahAtas, bln.kartu);
      cek('bulanan: rincian zakat, infak terikat, infak umum, total per kantor', bln.rinciKota.join(',') === 'Zakat,Infak Terikat,Infak Umum,Total', bln.rinciKota);
      cek('bulanan: kantor belum setor bulan ini di bawah', bln.belum.length === 3 && /Sepi Contoh/.test(bln.belum.join()) && /Sepi Dua/.test(bln.belum.join()) && /Masjid Sepi/.test(bln.belum.join()), bln.belum);
      cek('bulanan: shortcut ke yang belum setor dipisah KLL dan ULL beserta jumlahnya',
        bln.lompat.length === 2 && bln.lompatKLL && bln.lompatULL && /KLL 2 kantor/.test(bln.lompat[0]) && /ULL 1 kantor/.test(bln.lompat[1]), bln.lompat);
      cek('bulanan: kepala memisahkan jumlah KLL dan ULL yang sudah dan belum setor',
        /KLL 1 setor\s*·\s*2 belum/.test(bln.kepala) && /ULL 1 setor\s*·\s*1 belum/.test(bln.kepala), bln.kepala);
      cek('bulanan: daftar belum setor dipisah KLL dan ULL dengan jumlah masing-masing',
        bln.kelompok.length === 2
        && bln.kelompok[0].tipe === 'KLL' && bln.kelompok[0].id === 'lhBelumKLL'
        && /KLL belum setor/.test(bln.kelompok[0].judul) && /2 kantor/.test(bln.kelompok[0].judul)
        && bln.kelompok[0].nama.length === 2 && bln.kelompok[0].nama.every((x) => /^KLL /.test(x))
        && bln.kelompok[1].tipe === 'ULL' && bln.kelompok[1].id === 'lhBelumULL'
        && /ULL belum setor/.test(bln.kelompok[1].judul) && /1 kantor/.test(bln.kelompok[1].judul)
        && bln.kelompok[1].nama.length === 1 && /^ULL Masjid Sepi$/.test(bln.kelompok[1].nama[0]),
        bln.kelompok);
      cek('bulanan: pemilih bulan tampil, pemilih tanggal harian disembunyikan', bln.pemilihBulan && bln.tanggalTersembunyi);
      cek('bulanan: kantor tanpa setoran sama sekali diberi keterangan', /Belum pernah setor 6 bulan terakhir/.test(bln.teks) || /Terakhir setor/.test(bln.teks));
      const pdfOps = await page.evaluate(() => pdfSusun(DATA, null).map((h) => h.ops.filter((o) => o.j === 't').map((o) => o.v).join(' ')).join('\n'));
      cek('unduh PDF bulan: daftar belum setor juga dipisah KLL dan ULL beserta jumlahnya',
        /KLL BELUM SETOR [^\n]*\(2\)/.test(pdfOps) && /ULL BELUM SETOR [^\n]*\(1\)/.test(pdfOps), pdfOps.slice(-600));
      /* Ganti bulan dan tahun lewat pemilih: yang belum setor ikut berubah. */
      /* Pemilih bulan dan tahun memakai dropdown bertema (bukan bawaan browser). */
      await page.waitForSelector('#lhBlnBaris .select-enhanced-btn', { timeout: 5000 });
      cek('bulanan: pemilih bulan dan tahun dropdown bertema, select asli tersembunyi', (await page.$$('#lhBlnBaris .select-enhanced-btn')).length === 2 && await page.evaluate(() => getComputedStyle(document.getElementById('lhBulan')).display === 'none' && getComputedStyle(document.getElementById('lhTahun')).display === 'none'));
      const pilih = async (id, nilai) => {
        await page.evaluate((i) => document.getElementById(i).previousSibling.querySelector('.select-enhanced-btn').click(), id);
        await page.click('.select-enhanced-popover:not(.hidden) .dropdown-item[data-value="' + nilai + '"]');
      };
      await pilih('lhBulan', BULAN_LALU.slice(5, 7));
      await pilih('lhTahun', BULAN_LALU.slice(0, 4));
      await page.waitForTimeout(600);
      const blnLalu = await page.evaluate(() => ({
        belum: [...document.querySelectorAll('.lh-rk-belum .lh-nama-d')].map((x) => x.textContent).sort(),
        kelompok: [...document.querySelectorAll('.lh-rk-belum')].map((g) => ({ tipe: g.getAttribute('data-tipe'), n: g.querySelectorAll('.lh-nama-d').length })),
        pilihan: [document.getElementById('lhBulan').value, document.getElementById('lhTahun').value]
      }));
      cek('bulanan: pilih bulan dan tahun lain, yang belum setor ikut berubah', blnLalu.belum.length === 4 && /Masjid/.test(blnLalu.belum.join()) && /Sepi/.test(blnLalu.belum.join()) && !/Kota/.test(blnLalu.belum.join()), blnLalu.belum);
      cek('bulanan: jumlah KLL dan ULL belum setor mengikuti bulan yang dipilih',
        blnLalu.kelompok.length === 2 && blnLalu.kelompok[0].tipe === 'KLL' && blnLalu.kelompok[0].n === 2
        && blnLalu.kelompok[1].tipe === 'ULL' && blnLalu.kelompok[1].n === 2, blnLalu.kelompok);
      cek('bulanan: pemilih bulan dan tahun mengikuti pilihan', blnLalu.pilihan[1] + '-' + blnLalu.pilihan[0] === BULAN_LALU.slice(0, 7), blnLalu.pilihan);
      await pilih('lhBulan', HARI_INI.slice(5, 7));
      await pilih('lhTahun', HARI_INI.slice(0, 4));
      await page.waitForSelector('.lh-rk-daftar', { timeout: 5000 });

      /* "Semua bulan": rekap per bulan dan total per kantor setahun, angka di
         layar harus sama dengan angka server. Dibaca ulang di sini karena uji
         tampilan sebelumnya menambah satu donasi baru. */
      const kThKini = await rpc('apiPenghimpunanHarian', [lK.token, '', { tahun: TH }]);
      const jmlKini = (kThKini.rekapTahun.bulan || []).reduce((a, b) => a + b.total, 0);
      await pilih('lhBulan', 'semua');
      await page.waitForSelector('.lh-th', { timeout: 8000 });
      const th = await page.evaluate(() => {
        const tabel = document.querySelectorAll('.lh-th');
        const barisBulan = tabel[0] ? [...tabel[0].querySelectorAll('tbody tr')].filter((r) => !r.classList.contains('jumlah')) : [];
        const jumlah = tabel[0] ? tabel[0].querySelector('tbody tr.jumlah') : null;
        return {
          tabel: tabel.length,
          judul: [...document.querySelectorAll('.lh-judul span')].map((x) => x.textContent),
          barisBulan: barisBulan.length,
          total: jumlah ? jumlah.lastElementChild.textContent : '',
          kelompok: [...document.querySelectorAll('.lh-rk-belum')].map((g) => ({ tipe: g.getAttribute('data-tipe'), n: g.querySelectorAll('.lh-nama-d').length, id: g.id })),
          teks: document.getElementById('lhIsi').innerText
        };
      });
      cek('semua bulan: dua tabel, rekap per bulan dan total per kantor', th.tabel === 2 && /Rekap per bulan/.test(th.judul.join()) && /Total per kantor/.test(th.judul.join()), th.judul);
      cek('semua bulan: belum setor sepanjang tahun dipisah KLL dan ULL beserta jumlahnya',
        th.kelompok.length === 2 && th.kelompok[0].tipe === 'KLL' && th.kelompok[0].id === 'lhBelumKLL' && th.kelompok[0].n === 2
        && th.kelompok[1].tipe === 'ULL' && th.kelompok[1].id === 'lhBelumULL' && th.kelompok[1].n === 1, th.kelompok);
      cek('semua bulan: baris bulan berhenti di bulan berjalan', th.barisBulan === Number(HARI_INI.slice(5, 7)), th.barisBulan);
      cek('semua bulan: total setahun di layar sama dengan angka server', th.total === jmlKini.toLocaleString('id-ID'), [th.total, jmlKini]);
      cek('semua bulan: kantor dan totalnya ikut tampil', /Kota Contoh/.test(th.teks) && /Sepi Contoh/.test(th.teks), th.teks.slice(0, 200));

      /* Unduh PDF: berkas dirakit di peramban, tanpa dialog cetak. */
      const unduh = async (nama) => {
        const [dl] = await Promise.all([
          page.waitForEvent('download', { timeout: 30000 }),
          page.click('#lhPdfBtn')
        ]);
        const f = path.join(require('os').tmpdir(), 'uji-rekap-' + nama + '.pdf');
        await dl.saveAs(f);
        const b = fs.readFileSync(f);
        return { nama: dl.suggestedFilename(), isi: b.toString('latin1'), ukuran: b.length };
      };
      const pdfTh = await unduh('tahun');
      const halamanTh = (pdfTh.isi.match(/\/Type \/Page[^s]/g) || []).length;
      cek('unduh PDF setahun: berkas PDF utuh, satu halaman atau lebih', pdfTh.isi.slice(0, 5) === '%PDF-' && halamanTh >= 1 && pdfTh.isi.trim().slice(-5) === '%%EOF', [pdfTh.nama, pdfTh.ukuran, halamanTh]);
      cek('unduh PDF setahun: nama berkas memuat tahun', pdfTh.nama === 'Rekap-Setoran-KLL-ULL-' + TH + '.pdf', pdfTh.nama);
      await page.waitForFunction(() => !document.getElementById('lhPdfBtn').disabled, null, { timeout: 10000 });

      await pilih('lhBulan', HARI_INI.slice(5, 7));
      await page.waitForSelector('.lh-rk-daftar', { timeout: 8000 });
      const pdfBln = await unduh('bulan');
      const halamanBln = (pdfBln.isi.match(/\/Type \/Page[^s]/g) || []).length;
      cek('unduh PDF bulan: berkas PDF utuh, satu halaman atau lebih', pdfBln.isi.slice(0, 5) === '%PDF-' && halamanBln >= 1, [pdfBln.nama, pdfBln.ukuran, halamanBln]);
      cek('unduh PDF bulan: nama berkas memuat bulan yang dipilih', pdfBln.nama === 'Rekap-Setoran-KLL-ULL-' + HARI_INI.slice(0, 7) + '.pdf', pdfBln.nama);
      await page.waitForFunction(() => !document.getElementById('lhPdfBtn').disabled, null, { timeout: 10000 });
      /* Opsi Grid. */
      await page.click('.lh-tampil button:has-text("Grid")');
      cek('bulanan: opsi Grid menampilkan kartu, Daftar mengembalikannya', (await page.$('.lh-rk-kartu-grid')) !== null && (await page.$('.lh-rk-daftar')) === null);
      await page.waitForTimeout(1000);
      cek('bulanan: pilihan Grid bertahan saat halaman memperbarui sendiri', (await page.$('.lh-rk-kartu-grid')) !== null);
      await page.click('.lh-tampil button:has-text("Daftar")');
      await page.waitForSelector('.lh-rk-daftar', { timeout: 5000 });
      await page.fill('#lhCari', 'sepi');
      await page.waitForTimeout(150);
      cek('bulanan: cari kantor menyaring daftar', (await page.$$('.lh-rk-db')).length === 0 && (await page.$$('.lh-rk-nol')).length === 3, 'cari sepi');
      await page.fill('#lhCari', '');
      await page.waitForTimeout(1000);
      cek('bulanan: tetap di tampilan bulanan setelah halaman memperbarui sendiri', (await page.$('.lh-rk-daftar')) !== null);
      for (const [w, h] of [[1600, 900], [390, 844]]) {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(250);
        const geser = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        cek('bulanan ' + w + 'px: tidak ada geser ke samping', geser <= 0, geser);
      }
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.click('#lhModeH');
      await page.waitForSelector('.lh-kantor-kartu', { timeout: 5000 });
      cek('kembali ke Harian menampilkan kartu kantor dan pemilih tanggal', !(await page.evaluate(() => document.getElementById('lhTglBaris').classList.contains('hidden'))));

      console.log('\n=== G. LINK MATI DAN ADMIN ===');
      await page.goto(A + '/harian.html?t=' + lD.token);
      await page.waitForSelector('#lhGalat', { timeout: 10000 });
      cek('link mati menampilkan pesan yang jelas', /tidak valid|dimatikan/i.test(await page.textContent('#lhGalat')));
      await page.goto(A + '/');
      await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (_) {} });
      await page.goto(A + '/');
      await page.waitForSelector('#lUser', { state: 'visible', timeout: 20000 });
      await page.fill('#lUser', 'superadmin'); await page.fill('#lPass', SANDI); await page.click('#loginBtn');
      await page.waitForFunction(() => !document.getElementById('appView').classList.contains('hidden'), null, { timeout: 20000 });
      await page.waitForTimeout(800);
      await page.evaluate(() => openLinkHarian());
      await page.waitForSelector('.lh-admin-kartu', { timeout: 10000 });
      const adm = await page.evaluate(() => [...document.querySelectorAll('.lh-admin-kartu')].map((x) => x.innerText));
      cek('jendela admin menampilkan dua link: donatur dan KLL/ULL', adm.length === 2 && /Donatur/i.test(adm[0]) && /KLL/.test(adm[1]), adm);
      const nilaiUrl = await page.evaluate(() => [...document.querySelectorAll('.lh-admin-kartu input')].map((i) => i.value).join(' '));
      /* Alamat pendek (20 Nov 2026): donatur & kantor memakai /h/<kode>,
         kartu KL juga menampung tautan UMP /u/<kode>. */
      cek('alamat link memuat kode pendek yang aktif: donatur & KLL/ULL di /h/, UMP di /u/', nilaiUrl.includes('/h/' + lD2.kode) && nilaiUrl.includes('/h/' + lK.kode) && nilaiUrl.includes('/u/'), nilaiUrl);
      cek('tidak ada galat JavaScript', galatHal.length === 0, galatHal);
    } finally {
      await browser.close();
      srv.close();
    }
  }

  console.log('\n=== HASIL ===');
  console.log(ok + ' lulus, ' + gagal + ' gagal.');
  if (gagal) { console.log('\nJANGAN dideploy: link Penghimpunan Harian belum benar.\n'); process.exit(1); }
  console.log('\ntest_link_harian.js  ' + ok + '/' + ok + '  SEMUA LULUS\n');
})().catch((e) => { console.error('\nGAGAL TOTAL:', (e && e.stack) || e, '\n'); process.exit(1); });
