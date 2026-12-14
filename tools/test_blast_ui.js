/* Uji tampilan halaman Broadcast: apakah benar-benar senada dengan LAZDigital.

   Yang diuji bukan datanya (itu di test_blast.js dan test_agen.js), melainkan
   hal-hal yang membuat sebuah halaman terasa nyempil: huruf yang beda, latar
   yang beda, dropdown bawaan browser di tengah dropdown kustom, tema gelap
   yang tidak ikut berpindah, dan halaman yang melebar di layar HP.

   Datanya dipalsukan semua — server tiruan menjawab /api/blast apa adanya,
   supaya kedua belas halaman bisa digambar tanpa Redis dan tanpa login.

   jalankan:  node tools/test_blast_ui.js
*/
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
/* Playwright dicari di beberapa tempat supaya uji ini bisa dijalankan di
   komputer sendiri, bukan cuma di lingkungan tempat ia ditulis. */
function muatPlaywright() {
  for (const jalur of ['playwright', '/opt/node-tools/node_modules/playwright']) {
    try { return require(jalur); } catch (_) { /* coba berikutnya */ }
  }
  console.error('\nPlaywright belum terpasang. Jalankan dulu:\n'
    + '  npm i -D playwright\n  npx playwright install chromium\n');
  process.exit(2);
}
const { chromium } = muatPlaywright();

/* Di lingkungan tertentu Chromium sudah tersedia di tempat tetap; kalau tidak
   ada, biarkan Playwright memakai yang ia pasang sendiri. */
const CHROMIUM = require('./_luncurkan.js')(require('fs').existsSync('/opt/pw-browsers/chromium')
  ? { executablePath: '/opt/pw-browsers/chromium' } : {});

const AKAR = path.join(__dirname, '..');
const PUBLIK = path.join(AKAR, 'src', 'public');

let ok = 0, g = 0;
const cek = (n, c, i) => { if (c) { ok++; console.log('  OK   |', n); } else { g++; console.log('  GAGAL|', n, i === undefined ? '' : JSON.stringify(i).slice(0, 320)); } };

/* ---------- data palsu secukupnya untuk menggambar tiap halaman ---------- */
const PENGGUNA = { id: 'u1', nama: 'Superadmin', username: 'superadmin', peran: 'superadmin', kantor: '' };
const IZIN = ['*'];
const PERANGKAT = [
  { id: 'p1', nama: 'HP Kantor', nomor: '628111000111', driver: 'mandiri', status: 'tersambung', aktif: true, terpakaiHariIni: 12, diperiksa: new Date().toISOString() },
  { id: 'p2', nama: 'HP Cadangan', nomor: '', driver: 'mandiri', status: 'terputus', aktif: true, terpakaiHariIni: 0 },
];
const PESAN = [
  { id: 'm1', nomor: '628111222333', nama: 'Budi', status: 'terkirim', arah: 'keluar', isi: { teks: 'Terima kasih' }, dibuat: new Date().toISOString() },
  { id: 'm2', nomor: '628444555666', nama: 'Siti', status: 'diserahkan', arah: 'keluar', isi: { teks: 'Halo' }, dibuat: new Date().toISOString() },
  { id: 'm3', nomor: '628777888999', nama: 'Ani', status: 'gagal', arah: 'keluar', isi: { teks: 'Coba' }, galatTerakhir: 'Nomor tidak terdaftar', dibuat: new Date().toISOString() },
];
const SEGMEN = [
  { kode: 'donatur-rutin', label: 'Donatur rutin' },
  { kode: 'simpatisan', label: 'Simpatisan belum berdonasi' },
  { kode: 'mustahik', label: 'Mustahik binaan' },
];
const GRUP = [{ nama: 'Panitia Qurban', jumlah: 2 }, { nama: 'Pengurus Harian', jumlah: 1 }];

/* Kotak masuk percakapan. Sengaja dibuat berisi ketiga keadaan yang bentuknya
   berbeda di layar: percakapan dengan pesan belum dibaca, percakapan yang
   pesan terakhirnya milik kita (jadi harus bercentang), dan satu baris grup
   (jadi harus tanpa centang dan tanpa kotak balasan). */
const IKINI = (geser) => new Date(Date.now() - geser * 60000).toISOString();
const PERCAKAPAN = [
  { kunci: 'nomor:628111222333', jenis: 'kontak', nomor: '628111222333', nama: 'Budi Santosa',
    kontakId: 'k1', kantor: 'KLL Sewon', diblokir: false, jumlah: 4, masuk: 2, belumDibaca: 2,
    waktu: IKINI(3), cuplikan: 'Bisa minta rincian penyalurannya?', arahTerakhir: 'masuk', statusTerakhir: 'masuk' },
  { kunci: 'nomor:628444555666', jenis: 'kontak', nomor: '628444555666', nama: 'Siti Aminah',
    kontakId: 'k2', kantor: '', diblokir: false, jumlah: 1, masuk: 0, belumDibaca: 0,
    waktu: IKINI(90), cuplikan: 'Info kajian Ahad.', arahTerakhir: 'keluar', statusTerakhir: 'dibaca' },
  { kunci: 'grup:Panitia Qurban', jenis: 'grup', grup: 'Panitia Qurban', nama: 'Panitia Qurban',
    nomor: '', anggota: 2, jumlah: 1, dibalas: 1, belumDibaca: 1, waktu: IKINI(240),
    cuplikan: 'Kajian Ahad pukul 08.00.', arahTerakhir: 'keluar', statusTerakhir: 'berjalan' },
];
const UTAS_BUDI = {
  nomor: '628111222333', nama: 'Budi Santosa', kontakId: 'k1', kantor: 'KLL Sewon',
  diblokir: false, grup: ['Pengurus Harian'],
  pesan: [
    { id: 'm1', arah: 'keluar', teks: 'Kwitansi zakat Bapak sudah kami kirim.', status: 'dibaca', waktu: IKINI(300), namaMassal: '' },
    { id: 'm2', arah: 'masuk', teks: 'Terima kasih, sudah saya terima.', status: 'masuk', waktu: IKINI(240) },
    { id: 'm3', arah: 'keluar', teks: 'Alhamdulillah.', status: 'terkirim', waktu: IKINI(10), namaMassal: '' },
    { id: 'm4', arah: 'masuk', teks: 'Bisa minta rincian penyalurannya?', status: 'masuk', waktu: IKINI(3) },
  ],
};
const UTAS_GRUP = {
  grup: 'Panitia Qurban', anggota: 2, jumlahKiriman: 1,
  isi: [
    { jenis: 'kiriman', id: 'b1', nama: 'Kampanye Qurban', teks: 'Kajian Ahad pukul 08.00.',
      waktu: IKINI(240), status: 'berjalan', jumlah: 2, namaBerkas: '',
      statistik: { antre: 0, terkirim: 2, sampai: 2, dibaca: 1, gagal: 0 } },
    { jenis: 'masuk', id: 'm9', nomor: '628444555666', nama: 'Siti Aminah',
      teks: 'InsyaAllah hadir.', waktu: IKINI(120) },
  ],
};
const KONTAK = [
  { id: 'k1', nama: 'Budi Santosa', nomor: '628111222333', segmen: ['donatur-rutin'], label: ['Pengurus Harian', 'Panitia Qurban'], langganan: true, daftarHitam: false, kantor: 'KLL Sewon', catatan: 'donatur rutin sejak 2023' },
  { id: 'k2', nama: 'Siti Aminah', nomor: '628444555666', segmen: ['simpatisan'], label: ['Panitia Qurban'], langganan: true, daftarHitam: false, kantor: '' },
  { id: 'k3', nama: 'Ani Diblokir', nomor: '628777888999', segmen: [], label: [], langganan: false, daftarHitam: true, kantor: '' },
];

const JAWABAN = {
  'sistem.status': { masuk: true, pengguna: PENGGUNA, izin: IZIN, akses: { webhook: true, audit: true }, driver: 'mandiri', lembaga: { nama: 'LAZISMU Daerah Bantul', singkatan: 'Lazismu Bantul' } },
  'sistem.kesiapan': {
    siapDeploy: true, diVercel: false,
    butir: [
      { kode: 'basisdata', label: 'Basis data Upstash Redis tersambung', lolos: true, wajib: true, saran: '' },
      { kode: 'rahasia', label: 'RAHASIA_SESI sudah diganti', lolos: false, wajib: true, saran: 'Ganti di Environment Variables.' },
    ],
  },
  'dasbor.ringkas': {
    hariIni: { total: 20, terkirim: 18, sampai: 15, dibaca: 9, gagal: 2, antre: 3 },
    keseluruhan: { total: 640, terkirim: 600, sampai: 540, dibaca: 300, gagal: 12, antre: 7 },
    grafik: [
      { tanggal: '2026-09-09', total: 12, terkirim: 11, gagal: 1 },
      { tanggal: '2026-09-10', total: 30, terkirim: 29, gagal: 1 },
      { tanggal: '2026-09-11', total: 22, terkirim: 22, gagal: 0 },
    ],
    antrean: { antre: 7, gagal: 3, dalamJamKirim: true, jamKirim: '08:00\u201320:00 WIB' },
    balasan: { dikirimi: 120, membalas: 18, persen: 15, dikirimiMassal: 100, membalasMassal: 12, persenMassal: 12 },
    kontak: { total: 540 },
    perangkat: PERANGKAT.map((d) => ({ id: d.id, nama: d.nama, nomor: d.nomor, status: d.status, driver: d.driver })),
  },
  'perangkat.daftar': {
    baris: PERANGKAT,
    driver: [
      { nama: 'sandbox', label: 'Sandbox (simulasi)', butuhKredensial: false },
      { nama: 'mandiri', label: 'Gateway sendiri (WhatsApp Web)', butuhKredensial: false },
      { nama: 'fonnte', label: 'Fonnte', butuhKredensial: true },
    ],
  },
  'pesan.daftar': { total: PESAN.length, halaman: 1, perHalaman: 25, baris: PESAN },
  'kontak.daftar': {
    total: 3, halaman: 1, perHalaman: 25,
    baris: KONTAK,
    segmen: SEGMEN,
    grup: GRUP,
  },
  'kontak.pilihan': { baris: KONTAK.map((k) => ({
    id: k.id, nama: k.nama, nomor: k.nomor, kantor: k.kantor || '',
    keterangan: k.catatan || '', anonim: false,
    grup: k.label || [], segmen: k.segmen || [],
    diblokir: Boolean(k.daftarHitam || k.langganan === false),
  })), grup: GRUP, segmen: SEGMEN },
  'grup.daftar': { baris: GRUP },
  'templat.daftar': { baris: [{ id: 't1', nama: 'Ucapan terima kasih', isi: 'Terima kasih {{nama}}', dibuat: new Date().toISOString() }] },
  'massal.daftar': {
    baris: [{
      id: 'b1', nama: 'Kampanye Qurban', status: 'berjalan', total: 100, dibuat: new Date().toISOString(),
      statistik: { antre: 59, terkirim: 40, sampai: 30, dibaca: 12, gagal: 1 },
    }],
  },
  'akses.daftar': { webhook: [], audit: [] },
  'akses.atur': { bagian: 'audit', daftar: [] },
  'pengguna.daftar': { baris: [PENGGUNA], peran: ['superadmin', 'admin', 'penyelia', 'petugas', 'kll'] },
  'audit.daftar': { baris: [
    { id: 'a1', tindakan: 'pesan.kirim', nama: 'Superadmin', peran: 'superadmin', waktu: new Date().toISOString(), rincian: { nomor: '628111222333' } },
    { id: 'a2', tindakan: 'setelan.simpan', nama: 'Superadmin', peran: 'superadmin', waktu: new Date().toISOString(), rincian: {} },
  ] },
  'audit.hapus': { pesan: 'Satu catatan audit dihapus.' },
  'audit.kosongkan': { terhapus: 2, catatan: '2 catatan audit dihapus.' },
  'webhook.hapus': { terhapus: 1, sisa: 0, pesan: 'Satu baris riwayat webhook dihapus.' },
  'webhook.kosongkan': { terhapus: 1, mati: 0, catatan: '1 baris riwayat webhook dihapus.' },
  'webhook.riwayat': {
    baris: [{ id: 'w1', jenis: 'terkirim', kode: 200, waktu: new Date().toISOString(), url: 'https://contoh.test/hook', isi: {} }],
    mati: [],
  },
  'setelan.ambil': {
    setelan: {
      lembaga: { nama: 'LAZISMU Daerah Bantul', singkatan: 'Lazismu Bantul', alamat: 'Bantul', telepon: '', surel: '', situs: '', penandatangan: '' },
      pengirim: { driver: 'mandiri', kodeNegara: '62', efekMengetik: true },
      kirim: { jedaMinDetik: 30, jedaMaksDetik: 60, jamMulai: 8, jamSelesai: 20, batasHarianPerangkat: 800, kirimPerPutaran: 5, percobaanMaks: 3, hormatiJamKirim: true },
      webhook: { aktif: false, url: '', rahasia: '', kejadian: ['terkirim'] },
      rekening: [], tampilan: { tema: 'terang', intervalPollingDetik: 10 },
    },
  },
  'kontak.simpan': { kontak: { id: 'k9', nama: 'Kontak Baru', nomor: '628999000111' }, baru: true },
  'templat.simpan': { baris: [] },
  'pesan.hapus': { pesan: 'Riwayat pesan dihapus.' },
  'pesan.hapusSemua': { terhapus: 3, diperiksa: 3, catatan: '3 riwayat pesan dihapus.' },
  'grup.ubahNama': { grup: 'X', kontak: 1, baris: GRUP },
  'grup.hapus': { grup: 'X', kontak: 1, baris: GRUP },
  'antrean.proses': { laporan: { diproses: 0, terkirim: 0, diserahkan: 0, gagal: 0, ditunda: 0, alasan: [] } },
  'berkas.unggah': { berkas: { id: 'f_uji1', nama: 'Panduan Zakat.pdf', tipe: 'application/pdf', jenis: 'dokumen', byte: 204800 } },
  'kontak.praimpor': { pratinjau: {
    total: 2, sah: 2, tidakSahJumlah: 0, tidakSah: [], adaJudul: false, ditebak: true,
    kolom: { nama: 1, nomor: 2, keterangan: 3, grup: 4, kantor: null },
    grup: [{ nama: 'JH-L-01', jumlah: 2, baru: true }],
    contoh: [{ nama: 'Warsito', nomor: '6285700011221', keterangan: 'donatur rutin sejak 2023', kantor: '', grup: 'JH-L-01' }],
  } },
  'inbox.daftar': { baris: PERCAKAPAN, belumDibaca: 2, denyut: 7 },
  'inbox.denyut': { denyut: 7 },
  'inbox.tandaiDibaca': { kunci: 'nomor:628111222333', waktu: new Date().toISOString() },
  'inbox.balas': { pesan: { id: 'm_baru', nomor: '628111222333' }, catatan: 'Balasan masuk antrean.' },
  'massal.detail': { nama: 'Kampanye Qurban', jumlah: 2, baris: [
    { id: 'm1', nomor: '628111222333', nama: 'Budi Santosa', status: 'dibaca', galat: '', waktu: new Date().toISOString() },
    { id: 'm2', nomor: '628444555666', nama: 'Siti Aminah', status: 'sampai', galat: '', waktu: new Date().toISOString() },
  ] },
};

const TIPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  if (req.url.startsWith('/api/blast')) {
    let b = '';
    req.on('data', (d) => { b += d; });
    req.on('end', () => {
      let t = '', dataMasuk = {};
      try { const j = JSON.parse(b); t = j.tindakan; dataMasuk = j.data || {}; } catch (_) { /* biar jadi tindakan kosong */ }
      hitungTindakan[t] = (hitungTindakan[t] || 0) + 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      /* inbox.utas menjawab BEDA menurut kunci yang diminta. Tanpa ini, membuka
         baris grup akan dijawab utas perorangan dan uji di bawah akan lulus
         walau layar grupnya tidak pernah digambar sama sekali. */
      if (t === 'inbox.utas') {
        const isiUtas = String(dataMasuk.kunci || '').startsWith('grup:') ? UTAS_GRUP : UTAS_BUDI;
        res.end(JSON.stringify({ ok: true, ...isiUtas }));
        return;
      }
      if (t === '__hitung') {
        return res.end(JSON.stringify({ ok: true,
          sambung: hitungTindakan['perangkat.sambung'] || 0,
          periksa: hitungTindakan['perangkat.periksa'] || 0,
          unggah: hitungTindakan['berkas.unggah'] || 0,
          tandaiDibaca: hitungTindakan['inbox.tandaiDibaca'] || 0,
          balas: hitungTindakan['inbox.balas'] || 0 }));
      }
      /* Peran akun bisa diganti di tengah uji lewat __peran, supaya halaman
         yang sama bisa dilihat sebagai superadmin dan sebagai admin daerah
         tanpa menyalakan server kedua. */
      if (t === '__peran') { PERAN_SEKARANG = JSON.parse(b).data.peran; return res.end(JSON.stringify({ ok: true })); }
      let khusus = dinamis[t] ? dinamis[t](hitungTindakan[t]) : null;
      if (!khusus && PERAN_SEKARANG !== 'superadmin') {
        if (t === 'sistem.status') {
          khusus = Object.assign({}, JAWABAN[t], {
            pengguna: Object.assign({}, PENGGUNA, { peran: PERAN_SEKARANG }),
            akses: { webhook: false, audit: false },
          });
        } else if (t === 'setelan.ambil') {
          /* Persis seperti servernya: bagian webhook dibuang, bukan dikosongkan. */
          const st = JSON.parse(JSON.stringify(JAWABAN[t]));
          delete st.setelan.webhook;
          khusus = Object.assign(st, { bolehWebhook: false });
        } else if (/^(audit|webhook)\./.test(t)) {
          res.writeHead(403);
          return res.end(JSON.stringify({ ok: false, pesan: 'Hanya superadmin yang boleh membuka bagian ini' }));
        }
      }
      res.end(JSON.stringify(Object.assign({ ok: true }, khusus || JAWABAN[t] || {})));
    });
    return;
  }
  const nama = (req.url.split('?')[0] === '/') ? '/blast.html' : req.url.split('?')[0];
  const berkas = path.join(PUBLIK, nama);
  if (!berkas.startsWith(PUBLIK) || !fs.existsSync(berkas)) { res.writeHead(404); return res.end('tidak ada'); }
  res.writeHead(200, { 'Content-Type': TIPE[path.extname(berkas)] || 'text/plain' });
  res.end(fs.readFileSync(berkas));
});

/* Dipakai uji alur QR: menghitung berapa kali sebuah tindakan dipanggil, dan
   memberi jawaban yang berubah-ubah menurut urutan panggilan. */
const hitungTindakan = {};
const dinamis = {};
let PERAN_SEKARANG = 'superadmin';

const HALAMAN = ['dasbor', 'perangkat', 'kirim', 'percakapan', 'massal', 'antrean', 'kontak', 'templat', 'webhook', 'pengguna', 'audit', 'setelan'];

(async () => {
  await new Promise((r) => server.listen(0, r));
  const A = 'http://127.0.0.1:' + server.address().port;

  const b = await chromium.launch(CHROMIUM);
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  const galat = [];
  p.on('pageerror', (e) => galat.push(String(e.message)));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|net::ERR|Failed to load resource|fonts\.googleapis/i.test(m.text())) galat.push('console: ' + m.text());
  });

  await p.goto(A + '/blast.html', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#appView:not(.hidden)', { timeout: 15000 });

  /* Pindah halaman lalu tunggu sampai halamannya selesai digambar
     (blast.js memasang data-halaman-siap). Dulu jeda tetap 450-800 ms per
     pindah: lambat di sini, dan tetap kurang di komputer yang sedang sibuk. */
  const pindah = async (kode) => {
    await p.evaluate((k) => {
      if (location.hash !== '#' + k) { document.documentElement.removeAttribute('data-halaman-siap'); location.hash = '#' + k; }
    }, kode);
    await p.waitForFunction(() => document.documentElement.getAttribute('data-halaman-siap') !== null, null, { timeout: 15000 });
    await p.waitForTimeout(120);
  };

  console.log('=== A. SATU BAHASA VISUAL DENGAN LAZDIGITAL ===');
  /* Ambil nilai acuan dari halaman utama supaya uji ini tidak menghafal warna:
     kalau tema LAZDigital diubah, uji ikut berubah sendiri. */
  const acuan = await p.evaluate(async (alamat) => {
    const r = await fetch(alamat + '/index.html');
    const t = await r.text();
    return { punyaStylesCss: /href="\/styles\.css"/.test(t), punyaInter: /family=Inter/.test(t) };
  }, A);
  const gaya = await p.evaluate(() => {
    const cs = getComputedStyle(document.body);
    const akar = getComputedStyle(document.documentElement);
    return {
      font: cs.fontFamily,
      latar: cs.backgroundColor,
      aksen: akar.getPropertyValue('--accent').trim(),
      lembar: Array.from(document.styleSheets).map((s) => s.href || '').filter(Boolean),
    };
  });
  cek('halaman utama memang memakai styles.css (acuan sah)', acuan.punyaStylesCss && acuan.punyaInter, acuan);
  cek('Broadcast memuat styles.css yang sama, bukan salinan',
    gaya.lembar.some((h) => h.endsWith('/styles.css')), gaya.lembar);
  cek('hurufnya Inter seperti seluruh aplikasi', /Inter/.test(gaya.font), gaya.font);
  cek('warna aksennya dari tema LAZDigital', gaya.aksen === '#F2704F', gaya.aksen);
  cek('tidak ada lagi Tailwind dari CDN',
    !gaya.lembar.some((h) => /tailwind/i.test(h)) && !(await p.evaluate(() => typeof window.tailwind !== 'undefined')));

  console.log('\n=== B. KERANGKA HALAMAN SAMA ===');
  const kerangka = await p.evaluate(() => ({
    topnav: !!document.querySelector('.topnav'),
    main: !!document.querySelector('.main'),
    butirMenu: document.querySelectorAll('.tn-item').length,
    ikonSvg: document.querySelectorAll('.tn-item .ic svg').length,
    emoji: /[\u{1F300}-\u{1FAFF}]/u.test(document.querySelector('.tn-nav').textContent),
    modal: !!document.querySelector('.modal-bg .modal .modal-head'),
    toast: !!document.querySelector('.toast'),
  }));
  cek('memakai .topnav dan .main seperti halaman utama', kerangka.topnav && kerangka.main, kerangka);
  cek('kedua belas menu tergambar', kerangka.butirMenu === HALAMAN.length, kerangka.butirMenu);
  cek('ikon menu berupa SVG garis, bukan emoji',
    kerangka.ikonSvg === HALAMAN.length && !kerangka.emoji, kerangka);
  cek('kerangka modal sama dengan LAZDigital', kerangka.modal, kerangka);
  cek('toast memakai elemen tunggal .toast', kerangka.toast, kerangka);

  /* Yang diperiksa: tombolnya benar-benar memindahkan keadaan KE DUA ARAH,
     lalu keadaannya dikembalikan seperti semula. Menguji satu nilai akhir
     saja akan lulus walaupun tombolnya cuma bisa satu arah. */
  const sisi = await p.evaluate(() => {
    const a = document.getElementById('appView');
    const awal = a.classList.contains('collapsed');
    toggleSidebar();
    const sekali = a.classList.contains('collapsed');
    toggleSidebar();
    const duaKali = a.classList.contains('collapsed');
    if (duaKali !== awal) toggleSidebar();  // kembalikan seperti semula
    return { awal, sekali, duaKali, akhir: a.classList.contains('collapsed') };
  });
  cek('menu bisa diciutkan seperti halaman utama', sisi.sekali !== sisi.awal && sisi.duaKali === sisi.awal, sisi);
  cek('keadaannya kembali seperti semula setelah diuji', sisi.akhir === sisi.awal, sisi);

  console.log('\n=== C. KESEBELAS HALAMAN BERSIH DARI TAILWIND ===');
  const sisaTailwind = [];
  const tanpaJudul = [];
  const kosongIsi = [];
  for (const kode of HALAMAN) {
    await pindah(kode);
    const h = await p.evaluate(() => {
      const semua = Array.from(document.querySelectorAll('#isi *'));
      const pola = /(^|\s)(rounded-|px-\d|py-\d|text-xs|text-sm|text-slate|bg-slate|bg-white|font-medium|dark:|sm:|lg:|md:|grid-cols|space-y-|divide-)/;
      const kotor = semua.filter((e) => typeof e.className === 'string' && pola.test(e.className))
        .map((e) => e.tagName.toLowerCase() + '.' + e.className).slice(0, 3);
      return {
        kotor,
        judul: (document.querySelector('.page-head h2') || {}).textContent || '',
        isiKosong: (document.getElementById('isiHalaman') || {}).innerHTML === '',
      };
    });
    if (h.kotor.length) sisaTailwind.push({ kode, contoh: h.kotor });
    if (!h.judul) tanpaJudul.push(kode);
    if (h.isiKosong) kosongIsi.push(kode);
  }
  cek('tidak ada sisa kelas Tailwind di halaman mana pun', sisaTailwind.length === 0, sisaTailwind);
  cek('tiap halaman punya judul .page-head h2', tanpaJudul.length === 0, tanpaJudul);
  cek('tidak ada halaman yang gagal digambar', kosongIsi.length === 0, kosongIsi);

  console.log('\n=== D. DROPDOWN MEMAKAI PENYELARAS YANG SAMA ===');
  await pindah('massal');
  const drop = await p.evaluate(() => {
    const asli = Array.from(document.querySelectorAll('#isi select'));
    return {
      jumlahSelect: asli.length,
      tersembunyi: asli.filter((s) => s.style.display === 'none').length,
      tombol: document.querySelectorAll('#isi .select-enhanced-btn').length,
      kelasTombol: (document.querySelector('#isi .select-enhanced-btn') || {}).className || '',
    };
  });
  cek('halaman ini memang punya <select>', drop.jumlahSelect > 0, drop);
  cek('semua <select> bawaan diganti tombol kustom',
    drop.tombol >= drop.jumlahSelect && drop.tersembunyi === drop.jumlahSelect, drop);
  cek('tombolnya memakai kelas yang sama dengan LAZDigital',
    /btn-dropdown/.test(drop.kelasTombol) && /select-enhanced-btn/.test(drop.kelasTombol), drop.kelasTombol);

  await p.click('#isi .select-enhanced-btn');
  await p.waitForTimeout(350);
  const pop = await p.evaluate(() => {
    const el = document.querySelector('.select-enhanced-popover:not(.hidden)');
    return el ? { ada: true, keBody: el.parentElement === document.body, butir: el.querySelectorAll('.dropdown-item').length } : { ada: false };
  });
  cek('popover terbuka saat diklik', pop.ada === true, pop);
  cek('popover dipindah ke <body> supaya tidak terpotong kartu', pop.keBody === true, pop);
  cek('isinya .dropdown-item seperti di halaman utama', pop.butir > 0, pop);
  await p.keyboard.press('Escape');

  console.log('\n=== E. TEMA GELAP IKUT BERPINDAH ===');
  const terang = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await p.click('#tombolTema');
  /* Latar berganti lewat transisi CSS. Ditunggu sampai warnanya berubah
     (paling lama 3 detik); jeda tetap 350 ms gagal palsu di komputer sibuk. */
  await p.waitForFunction((t) => getComputedStyle(document.body).backgroundColor !== t, terang, { timeout: 3000 }).catch(() => {});
  const gelap = await p.evaluate(() => ({
    atribut: document.documentElement.getAttribute('data-theme'),
    latar: getComputedStyle(document.body).backgroundColor,
    tersimpan: localStorage.getItem('laz_theme'),
  }));
  cek('tema gelap memakai data-theme, bukan kelas .dark', gelap.atribut === 'dark', gelap);
  cek('latarnya benar-benar berubah', gelap.latar !== terang, { terang, gelap: gelap.latar });
  cek('disimpan di kunci yang sama dengan halaman utama (laz_theme)', gelap.tersimpan === 'dark', gelap.tersimpan);
  await p.click('#tombolTema');
  await p.waitForFunction((t) => getComputedStyle(document.body).backgroundColor === t, terang, { timeout: 3000 }).catch(() => {});

  console.log('\n=== F. DI LAYAR HP ===');
  await p.setViewportSize({ width: 390, height: 844 });
  const luberDi = [];
  for (const kode of HALAMAN) {
    await pindah(kode);
    const luber = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    if (luber) luberDi.push(kode);
  }
  cek('tidak ada halaman yang melebar di layar HP', luberDi.length === 0, luberDi);

  console.log('\n=== F0. PENANDA NAMA DISISIPKAN DI POSISI KURSOR ===');
  /* Penggantian nama per kontak sudah jalan sejak awal; yang tidak ada adalah
     sesuatu yang memberitahu petugas bahwa penandanya ada. */
  await p.setViewportSize({ width: 1280, height: 900 });
  await pindah('kirim');
  const keping = await p.evaluate(() => Array.from(document.querySelectorAll('#isi .keping')).map((k) => k.textContent.trim()));
  cek('ada keping {{nama}} di komposer', keping.includes('{{nama}}'), keping);
  /* {{keterangan}} menggantikan {{kantor}} sebagai penanda yang ditawarkan.
     Kantor adalah medan terikat yang dipakai mengunci pengurus KLL ke
     kantornya sendiri; sejak impor kontak memakai kolom Keterangan, yang
     benar-benar terisi petugas adalah keterangan. */
  cek('ada keping {{keterangan}}', keping.includes('{{keterangan}}'), keping);
  cek('keping {{kantor}} tidak ditawarkan lagi', !keping.includes('{{kantor}}'), keping);

  const sisip = await p.evaluate(() => {
    const t = document.querySelector('#isi [name=teks]');
    t.value = 'Assalamualaikum , terima kasih.';
    t.focus();
    const pos = 'Assalamualaikum '.length;        // tepat sebelum koma
    t.setSelectionRange(pos, pos);
    Array.from(document.querySelectorAll('#isi .keping')).find((k) => k.textContent.trim() === '{{nama}}').click();
    return { teks: t.value, kursor: t.selectionStart };
  });
  cek('penanda masuk di tengah kalimat, bukan di ujung',
    sisip.teks === 'Assalamualaikum {{nama}}, terima kasih.', sisip.teks);
  cek('kursor pindah ke belakang penanda', sisip.kursor === 'Assalamualaikum {{nama}}'.length, sisip.kursor);

  /* Sebelum kontak dipilih, pratinjau TIDAK boleh mengarang nama. Nama karangan
     membuat penandanya terlihat sudah berfungsi padahal belum ada penerimanya —
     dan kekeliruan itu baru ketahuan sesudah pesannya terkirim. */
  const pratinjauKosong = await p.evaluate(() => ({
    isi: (document.getElementById('pratinjau') || {}).textContent || '',
    kepala: (document.getElementById('pratinjauUntuk') || {}).textContent || '',
  }));
  cek('sebelum kontak dipilih, penanda diganti sapaan umum — bukan nama karangan',
    /Bapak\/Ibu/.test(pratinjauKosong.isi) && !/\{\{/.test(pratinjauKosong.isi), pratinjauKosong.isi);
  cek('dan disebutkan bahwa kontaknya belum dipilih',
    /pilih kontak/i.test(pratinjauKosong.kepala), pratinjauKosong.kepala);

  console.log('\n=== F0b. PENERIMA DIPILIH DARI KONTAK, BUKAN DIKETIK ===');
  const adaKotakNomor = await p.evaluate(() =>
    Boolean(document.querySelector('#isi [name=nomor]')));
  cek('kotak isian nomor bebas sudah tidak ada', adaKotakNomor === false);

  await p.click('#fkPilihTombol');
  await p.waitForTimeout(400);
  const isiPemilih = await p.evaluate(() => ({
    terbuka: !document.getElementById('fkPilihPanel').hidden,
    baris: Array.from(document.querySelectorAll('#fkPilihIsi .pilih-baris')).map((b) => ({
      nama: (b.querySelector('.pilih-nama') || {}).textContent || '',
      mati: b.classList.contains('mati'),
    })),
    adaTombolBaru: Array.from(document.querySelectorAll('#fkPilihPanel .keping'))
      .some((k) => /kontak baru/i.test(k.textContent)),
  }));
  cek('panel pemilih terbuka saat ditekan', isiPemilih.terbuka === true);
  cek('kontaknya tergambar', isiPemilih.baris.length === 3, isiPemilih.baris);
  cek('kontak diblokir tetap terlihat tetapi tidak bisa dicentang',
    (isiPemilih.baris.find((b) => /Ani/.test(b.nama)) || {}).mati === true, isiPemilih.baris);
  cek('ada jalan menyimpan kontak baru tanpa meninggalkan layar ini',
    isiPemilih.adaTombolBaru === true);

  const sesudahCentang = await p.evaluate(() => {
    const kotak = Array.from(document.querySelectorAll('#fkPilihIsi input[type=checkbox]'))
      .filter((c) => !c.disabled);
    kotak[0].checked = true; kotak[0].dispatchEvent(new Event('change', { bubbles: true }));
    kotak[1].checked = true; kotak[1].dispatchEvent(new Event('change', { bubbles: true }));
    return {
      ringkas: document.getElementById('fkPilihRingkas').textContent,
      pratinjau: (document.getElementById('pratinjau') || {}).textContent || '',
      kepala: (document.getElementById('pratinjauUntuk') || {}).textContent || '',
    };
  });
  cek('ringkasan menyebut siapa saja yang terpilih',
    /Budi/.test(sesudahCentang.ringkas) && /Siti/.test(sesudahCentang.ringkas), sesudahCentang.ringkas);
  cek('pratinjau memakai nama kontak yang BENAR-BENAR terpilih',
    /Budi Santosa/.test(sesudahCentang.pratinjau), sesudahCentang.pratinjau);
  cek('dan mengingatkan bahwa yang lain menerima namanya sendiri',
    /namanya sendiri/i.test(sesudahCentang.kepala), sesudahCentang.kepala);

  /* Pratinjau harus memperlihatkan isi keterangan yang SUNGGUHAN. Pratinjau
     yang menampilkan contoh karangan membuat penandanya terlihat berfungsi
     walau datanya kosong, dan itu baru ketahuan sesudah terkirim. */
  const pratinjauKet = await p.evaluate(() => {
    const t = document.querySelector('#isi [name=teks]');
    t.value = 'Halo {{nama}}, catatan: {{keterangan}}';
    t.dispatchEvent(new Event('input', { bubbles: true }));
    return (document.getElementById('pratinjau') || {}).textContent || '';
  });
  cek('pratinjau mengganti {{keterangan}} dengan isi sungguhan',
    /donatur rutin sejak 2023/.test(pratinjauKet), pratinjauKet);
  cek('dan tidak menyisakan penanda mentah', !/\{\{/.test(pratinjauKet), pratinjauKet);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);

  console.log('\n=== F0c. HAPUS RIWAYAT ===');
  await pindah('antrean');
  const hapusRiwayat = await p.evaluate(() => ({
    tombolBaris: document.querySelectorAll('#isi [data-hapusp]').length,
    tombolSemua: (document.getElementById('hapusSemua') || {}).textContent || '',
    kotakTandai: document.querySelectorAll('#isi input.tandai').length,
  }));
  cek('tiap baris riwayat bisa dihapus', hapusRiwayat.tombolBaris === 3, hapusRiwayat);
  cek('superadmin melihat tombol hapus semua', Boolean(hapusRiwayat.tombolSemua), hapusRiwayat);
  /* Angka pada tombol datang dari penghitung daftar yang sama. Kalau suatu
     saat keduanya dihitung terpisah, uji inilah yang lebih dulu berteriak. */
  cek('tombolnya menyebut BERAPA yang akan terhapus, bukan cuma kata "semua"',
    /\b3\b/.test(hapusRiwayat.tombolSemua), hapusRiwayat.tombolSemua);
  cek('tiap baris punya kotak tandai', hapusRiwayat.kotakTandai === 3, hapusRiwayat);

  await p.click('#hapusSemua');
  await p.waitForTimeout(400);
  const dialogHapus = await p.evaluate(() => {
    const m = document.querySelector('.modal, .modal-box, [class*=modal]');
    const ya = document.getElementById('hsYa');
    return {
      teks: m ? m.textContent : '',
      adaKetik: Boolean(document.getElementById('hsTegaskan')),
      yaMati: ya ? ya.disabled : null,
    };
  });
  cek('menuntut kata kunci diketik ulang, bukan sekadar tombol Ya',
    dialogHapus.adaKetik === true, dialogHapus.adaKetik);
  /* Tombolnya mati sampai kata kuncinya benar. Kalau hidup sejak awal, yang
     menekannya akan menerima galat dari server — galat yang benar, tapi yang
     tidak menjelaskan apa pun kepada orang yang tidak membaca dialognya. */
  cek('tombol hapus mati sampai kata kuncinya diketik benar',
    dialogHapus.yaMati === true, dialogHapus.yaMati);
  cek('disebutkan apa yang TIDAK ikut terhapus', /audit/i.test(dialogHapus.teks), dialogHapus.teks.slice(0, 200));
  cek('dan bahwa pesan yang sudah sampai tidak bisa ditarik',
    /HP penerima/i.test(dialogHapus.teks), dialogHapus.teks.slice(0, 300));

  await p.fill('#hsTegaskan', 'HAPUS SEMUA');
  await p.waitForTimeout(150);
  cek('sesudah diketik benar, tombolnya hidup',
    (await p.evaluate(() => document.getElementById('hsYa').disabled)) === false);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);

  console.log('\n=== F0c2. TANDAI LALU HAPUS ===');
  const tandaan = await p.evaluate(() => {
    const kotak = Array.from(document.querySelectorAll('#isi input.tandai'));
    kotak[0].click(); kotak[1].click();
    const bilah = document.getElementById('bilahTandai');
    return { tersembunyi: bilah.hidden, jumlah: (document.getElementById('btJumlah') || {}).textContent || '' };
  });
  cek('bilah pilihan muncul begitu ada yang ditandai', tandaan.tersembunyi === false, tandaan);
  cek('dan menyebut berapa yang ditandai', /\b2\b/.test(tandaan.jumlah), tandaan.jumlah);

  /* Menandai semua lalu membatalkan satu harus menyisakan kepala tabel dalam
     keadaan setengah — kalau ia terlihat kosong, satu klik berikutnya akan
     menandai semuanya padahal maksud orang justru sebaliknya. */
  const setengah = await p.evaluate(() => {
    const semua = document.getElementById('tandaiSemua');
    semua.click();  semua.dispatchEvent(new Event('change', { bubbles: true }));
    const satu = document.querySelector('#isi input.tandai');
    satu.click();
    return { semuaTercentang: semua.checked, setengah: semua.indeterminate };
  });
  cek('centang kepala jadi keadaan setengah saat sebagian dibatalkan',
    setengah.setengah === true && setengah.semuaTercentang === false, setengah);

  const sesudahBatal = await p.evaluate(() => {
    document.getElementById('btBatal').click();
    return {
      tersembunyi: document.getElementById('bilahTandai').hidden,
      tercentang: document.querySelectorAll('#isi input.tandai:checked').length,
    };
  });
  cek('"Batal" melepas semua tandaan dan menyembunyikan bilahnya',
    sesudahBatal.tersembunyi === true && sesudahBatal.tercentang === 0, sesudahBatal);

  /* Tandaan TIDAK boleh bertahan melewati penggambaran ulang: kalau bertahan,
     petugas bisa menghapus baris yang sudah tidak terlihat di layarnya. */
  const sesudahGambarUlang = await p.evaluate(async () => {
    const kotak = Array.from(document.querySelectorAll('#isi input.tandai'));
    kotak[0].click();
    /* Ditunggu sampai keadaannya benar-benar berganti, bukan jeda tetap
       700/900 ms: saat uji dijalankan bersamaan (tools/jalankan-uji.js)
       daftar antrean belum selesai digambar setelah 900 ms dan bilahnya
       belum ada, sehingga uji gagal padahal aplikasinya benar. */
    const tunggu = async (syarat) => { for (let i = 0; i < 160 && !syarat(); i++) await new Promise((r) => setTimeout(r, 50)); };
    location.hash = '#kontak';
    await tunggu(() => !kotak[0].isConnected);
    location.hash = '#antrean';
    await tunggu(() => document.getElementById('bilahTandai') && document.querySelector('#isi input.tandai'));
    return {
      tercentang: document.querySelectorAll('#isi input.tandai:checked').length,
      bilahTersembunyi: (document.getElementById('bilahTandai') || {}).hidden,
    };
  });
  cek('tandaan dilupakan saat daftarnya digambar ulang',
    sesudahGambarUlang.tercentang === 0 && sesudahGambarUlang.bilahTersembunyi === true, sesudahGambarUlang);

  console.log('\n=== F0d. GRUP DI KIRIMAN MASSAL ===');
  await pindah('massal');
  const layarMassal = await p.evaluate(() => ({
    adaSegmenLama: Boolean(document.querySelector('#isi select[name=segmen]')),
    grup: Array.from(document.querySelectorAll('#isi [data-grup]')).map((c) => c.value),
    hitung: (document.getElementById('penerimaHitung') || {}).textContent || '',
    daftarTersembunyi: (document.getElementById('penerimaDaftar') || {}).hidden,
  }));
  cek('dropdown segmen tunggal yang lama sudah tidak ada', layarMassal.adaSegmenLama === false);
  cek('grup buatan sendiri bisa dicentang', layarMassal.grup.length === 2, layarMassal.grup);
  cek('jumlah penerima terlihat SEBELUM tombol ditekan', /\d/.test(layarMassal.hitung), layarMassal.hitung);
  cek('daftar grup tersembunyi selama memilih "semua kontak"',
    layarMassal.daftarTersembunyi === true, layarMassal);

  const sesudahPilihGrup = await p.evaluate(() => {
    const radio = Array.from(document.querySelectorAll('[name=carePenerima]'))
      .find((r) => r.value === 'pilih');
    radio.checked = true; radio.dispatchEvent(new Event('change', { bubbles: true }));
    const g = document.querySelector('[data-grup]');
    g.checked = true; g.dispatchEvent(new Event('change', { bubbles: true }));
    return (document.getElementById('penerimaHitung') || {}).textContent || '';
  });
  cek('mencentang satu grup langsung memperbarui hitungannya',
    /1|2/.test(sesudahPilihGrup) && /dikirimi/i.test(sesudahPilihGrup), sesudahPilihGrup);

  /* JARAK KOTAK CENTANG KE NAMA GRUP, DIUKUR BUKAN DIBACA.

     .penerima-baris menuliskan display:flex dan gap:12px, dan selama berbulan-
     bulan aturan itu TIDAK pernah berlaku: barisnya sebuah <label> di dalam
     .field, dan .field label{display:block} lebih spesifik. Hasilnya barisnya
     tetap block, gap-nya mati, dan kotak centang menempel ke nama grup hanya
     berjarak satu spasi teks.

     Kekeliruan itu tidak menghasilkan galat apa pun dan terbaca benar saat
     berkasnya dibaca orang. Satu-satunya yang menangkapnya adalah menanyakan
     ke peramban berapa jaraknya sesungguhnya. */
  const jarakPenerima = await p.evaluate(() => {
    const b = document.querySelector('.penerima-daftar .penerima-baris');
    if (!b) return null;
    const k = b.querySelector('input');
    const n = b.querySelector('.pilih-nama');
    if (!k || !n) return null;
    return {
      display: getComputedStyle(b).display,
      jarak: Math.round((n.getBoundingClientRect().left - k.getBoundingClientRect().right) * 10) / 10,
    };
  });
  cek('baris penerima benar-benar flex, bukan block',
    jarakPenerima && jarakPenerima.display === 'flex', jarakPenerima);
  cek('kotak centang tidak menempel ke nama grup',
    jarakPenerima && jarakPenerima.jarak >= 8, jarakPenerima);

  const cariPenerima = await p.evaluate(() => {
    const c = document.getElementById('cariPenerima');
    if (!c) return null;
    const semula = document.querySelectorAll('.penerima-daftar .penerima-baris:not([hidden])').length;
    c.value = 'zzzz-tidak-ada';
    c.dispatchEvent(new Event('input', { bubbles: true }));
    const sesudah = Array.from(document.querySelectorAll('.penerima-daftar .penerima-baris'))
      .filter((b) => !b.hidden);
    const adaYangTercentang = sesudah.some((b) => { const i = b.querySelector('input'); return i && i.checked; });
    c.value = '';
    c.dispatchEvent(new Event('input', { bubbles: true }));
    const kembali = document.querySelectorAll('.penerima-daftar .penerima-baris:not([hidden])').length;
    return { semula, sisa: sesudah.length, adaYangTercentang, kembali };
  });
  cek('pencarian menyaring daftar grup', cariPenerima && cariPenerima.sisa < cariPenerima.semula, cariPenerima);
  /* Yang sudah dicentang TIDAK boleh ikut hilang: menyembunyikannya membuat
     penerima terkirim tanpa terlihat di layar. */
  cek('grup yang sudah dicentang tetap terlihat walau tidak cocok pencarian',
    cariPenerima && cariPenerima.adaYangTercentang === true, cariPenerima);
  cek('mengosongkan pencarian mengembalikan seluruh daftar',
    cariPenerima && cariPenerima.kembali === cariPenerima.semula, cariPenerima);

  console.log('\n=== F1. LAMPIRAN BERKAS ===');
  /* Bagian sebelumnya berpindah ke halaman lain, jadi halamannya dikembalikan
     dulu. Uji yang bergantung pada sisa keadaan uji sebelumnya akan gagal
     dengan sebab yang menyesatkan begitu urutannya berubah. */
  await pindah('kirim');
  const kotak = await p.evaluate(() => {
    const f = document.querySelector('#isi input[type=file]');
    return f ? { ada: true, terima: f.accept, ket: (document.getElementById('fkBerkasKet') || {}).textContent || '' } : { ada: false };
  });
  cek('ada pemilih berkas di Kirim Pesan', kotak.ada, kotak);
  cek('menerima PDF dan gambar', /pdf/i.test(kotak.terima) && /png/i.test(kotak.terima), kotak.terima);
  cek('batas ukurannya tertulis sebelum petugas mencoba', /3 MB/.test(kotak.ket), kotak.ket);

  /* Berkas kebesaran ditolak DI LAYAR, tanpa perlu diunggah dulu. */
  const sebelumUnggah = await p.evaluate(async () => {
    const r = await fetch('/api/blast', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tindakan: '__hitung', data: {} }) });
    return (await r.json()).unggah || 0;
  });
  const besar = await p.evaluate(async () => {
    const f = document.querySelector('#isi input[type=file]');
    const berkas = new File([new Uint8Array(4 * 1024 * 1024)], 'besar.pdf', { type: 'application/pdf' });
    const dt = new DataTransfer(); dt.items.add(berkas); f.files = dt.files;
    f.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 400));
    return { ket: document.getElementById('fkBerkasKet').textContent, id: document.getElementById('fkBerkasId').value };
  });
  cek('berkas kebesaran ditolak di layar', /melebihi batas/i.test(besar.ket), besar.ket);
  cek('dan tidak ikut terkirim ke server', besar.id === '', besar.id);

  const kecil = await p.evaluate(async () => {
    const f = document.querySelector('#isi input[type=file]');
    const berkas = new File([new Uint8Array(1024)], 'Panduan Zakat.pdf', { type: 'application/pdf' });
    const dt = new DataTransfer(); dt.items.add(berkas); f.files = dt.files;
    f.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 700));
    return { ket: document.getElementById('fkBerkasKet').textContent, id: document.getElementById('fkBerkasId').value };
  });
  cek('berkas yang muat langsung diunggah', kecil.id === 'f_uji1', kecil);
  cek('namanya ditampilkan supaya petugas yakin', /Panduan Zakat/.test(kecil.ket), kecil.ket);

  await pindah('massal');
  const massal = await p.evaluate(() => ({
    berkas: !!document.querySelector('#isi input[type=file]'),
    keping: Array.from(document.querySelectorAll('#isi .keping')).map((k) => k.textContent.trim()),
  }));
  cek('Kiriman Massal juga bisa melampirkan berkas', massal.berkas, massal);
  cek('dan juga punya keping penanda', massal.keping.includes('{{nama}}'), massal.keping);

  console.log('\n=== F1b. CENTANG SAMPAI DAN DIBACA ===');
  await pindah('antrean');
  const centang = await p.evaluate(() => {
    const cari = (t) => Array.from(document.querySelectorAll('#isi .badge')).find((b) => b.textContent.trim() === t);
    const diserahkan = cari('diserahkan'), terkirim = cari('terkirim');
    return {
      terkirimPunyaCentang: !!(terkirim && terkirim.querySelector('svg')),
      diserahkanTanpaCentang: !!(diserahkan && !diserahkan.querySelector('svg')),
    };
  });
  cek('status terkirim ditandai centang', centang.terkirimPunyaCentang, centang);
  cek('status yang belum sampai HP tidak diberi centang', centang.diserahkanTanpaCentang, centang);

  await pindah('dasbor');
  const dasbor = await p.evaluate(() => {
    const ubin = Array.from(document.querySelectorAll('#isi .ringkas .stat'));
    return {
      jumlah: ubin.length,
      /* Satu baris berarti semuanya berbagi tepi atas yang sama. Kalau ada
         yang turun, angkanya langsung terlihat berbeda di sini. */
      barisAtas: new Set(ubin.map((u) => Math.round(u.getBoundingClientRect().top))).size,
      garisAksen: ubin.filter((u) => getComputedStyle(u, '::before').display !== 'none').length,
      isi: ubin.map((u) => ({
        judul: u.querySelector('.lbl').textContent.trim(),
        svg: !!u.querySelector('.lbl svg'),
        nilai: u.querySelector('.val').textContent.trim(),
        catatan: (u.querySelector('.ket') || {}).textContent || '',
        terpotong: u.querySelector('.ket').scrollWidth > u.querySelector('.ket').clientWidth + 1,
        /* Judulnya juga. Sebelumnya hanya keterangan yang diperiksa, sehingga
           "Menunggu antrean" terpotong jadi "Menunggu antr..." tanpa satu pun
           uji yang merah. */
        judulTerpotong: u.querySelector('.lbl').scrollWidth > u.querySelector('.lbl').clientWidth + 1,
      })),
    };
  });
  const uSampai = dasbor.isi.find((u) => /Sampai di HP/i.test(u.judul));
  const uDibaca = dasbor.isi.find((u) => /Dibaca/i.test(u.judul));
  cek('dasbor menampilkan berapa yang sampai di HP', !!uSampai && uSampai.nilai === '15', uSampai);
  cek('dan berapa yang sudah dibaca', !!uDibaca && uDibaca.nilai === '9', uDibaca);
  cek('keduanya memakai gambar centang, bukan kata saja', !!(uSampai && uSampai.svg && uDibaca && uDibaca.svg), { uSampai, uDibaca });
  cek('disertai persentasenya terhadap yang terkirim', /83%/.test(uSampai.catatan) && /50%/.test(uDibaca.catatan), { s: uSampai.catatan, d: uDibaca.catatan });
  cek('ketujuh angka muat dalam SATU baris', dasbor.jumlah === 7 && dasbor.barisAtas === 1, dasbor);
  cek('tanpa garis aksen di tepi kiri kotak', dasbor.garisAksen === 0, dasbor.garisAksen);
  cek('tidak ada keterangan yang terpotong', dasbor.isi.every((u) => !u.terpotong), dasbor.isi.filter((u) => u.terpotong));
  cek('dan tidak ada judul ubin yang terpotong',
    dasbor.isi.every((u) => !u.judulTerpotong), dasbor.isi.filter((u) => u.judulTerpotong));

  console.log('\n=== F2. LAYAR QR MENUNGGU, TIDAK MENYURUH ULANG ===');
  /* Ini bug yang paling memakan waktu di lapangan: QR belum ada saat tombol
     ditekan (perintahnya baru dititipkan), layar menyerah, petugas menekan
     lagi — dan setiap tekanan membuka sambungan baru yang membatalkan QR
     sebelumnya. Perintahnya harus dikirim SEKALI, sisanya cuma menanyakan. */
  await p.setViewportSize({ width: 1280, height: 900 });
  const QR_PALSU = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  hitungTindakan['perangkat.sambung'] = 0;
  hitungTindakan['perangkat.periksa'] = 0;
  dinamis['perangkat.sambung'] = () => ({ status: 'menunggu', keterangan: 'Permintaan dikirim ke gateway.' });
  /* Dua tarikan pertama belum ada QR-nya — persis seperti kenyataannya. */
  dinamis['perangkat.periksa'] = (ke) => (ke >= 3
    ? { status: 'menunggu', qr: QR_PALSU, keterangan: '' }
    : { status: 'terputus', qr: '', keterangan: 'Menunggu gateway.' });

  await pindah('perangkat');
  /* Jeda tanya QR dipendekkan dari 2 detik ke 0,4 detik (hanya di uji ini):
     tiga kali tanya dulu menghabiskan 6 detik menunggu. */
  await p.evaluate(() => { window.__ujiJedaQr = 400; });
  await p.click('[data-sambung]');
  await p.waitForSelector('#qrIsi', { timeout: 10000 });
  const awalQR = await p.evaluate(() => ({
    terbuka: document.getElementById('modalBg').classList.contains('show'),
    adaRangka: !!document.querySelector('#qrIsi .rangka'),
    adaGambar: !!document.querySelector('#qrIsi img'),
  }));
  cek('layar QR langsung terbuka walau QR-nya belum ada', awalQR.terbuka, awalQR);
  cek('sementara menunggu, ditampilkan bentuk kasarnya dulu', awalQR.adaRangka && !awalQR.adaGambar, awalQR);

  await p.waitForSelector('#qrIsi img', { timeout: 12000 });
  const sesudah = await p.evaluate(() => ({
    src: (document.querySelector('#qrIsi img') || {}).src || '',
    pesan: (document.getElementById('qrPesan') || {}).textContent || '',
  }));
  cek('QR muncul sendiri begitu gateway mengirimnya', sesudah.src.startsWith('data:image/png'), sesudah.src.slice(0, 30));
  cek('ada petunjuk cara memindainya', /Perangkat Tertaut/i.test(sesudah.pesan), sesudah.pesan);

  const hitung = await p.evaluate(async () => {
    const r = await fetch('/api/blast', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tindakan: '__hitung', data: {} }),
    });
    return r.json();
  });
  cek('perintah sambungkan hanya dikirim SEKALI', hitung.sambung === 1, hitung);
  cek('sisanya cuma menanyakan keadaan', hitung.periksa >= 3, hitung);

  /* Begitu tersambung, layarnya menutup sendiri. */
  dinamis['perangkat.periksa'] = () => ({ status: 'tersambung', nomor: '628111000111', qr: '' });
  await p.waitForFunction(() => !document.getElementById('modalBg').classList.contains('show'), { timeout: 12000 })
    .then(() => cek('layar menutup sendiri setelah tersambung', true))
    .catch(() => cek('layar menutup sendiri setelah tersambung', false));
  delete dinamis['perangkat.sambung'];
  delete dinamis['perangkat.periksa'];
  await p.evaluate(() => { delete window.__ujiJedaQr; });

  console.log('\n=== G. LAYAR PEMUATAN MENYATU DENGAN HALAMAN ===');
  /* Layar pembuka harus diperiksa SELAGI terlihat, jadi jawaban status
     ditahan sebentar supaya ia tidak keburu hilang. */
  await p.setViewportSize({ width: 1280, height: 900 });
  await p.route('**/api/blast', async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    try { await route.continue(); } catch (_) { /* halaman sudah pindah */ }
  });
  await p.goto(A + '/blast.html', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#boot', { state: 'visible', timeout: 5000 });

  /* Peramban mengembalikan dua bentuk: "rgb(247, 244, 242)" dengan angka
     0-255, dan "color(srgb 0.96 0.95 0.94 / 0.88)" dengan angka 0-1. Keduanya
     disamakan ke 0-255 supaya perbandingannya tidak salah baca. */
  const uraiRgb = (v) => {
    const t = String(v);
    const angka = (t.match(/[\d.]+/g) || []).map(Number);
    if (/^color\(/.test(t)) {
      const [r, g, b, a = 1] = angka.slice(-4).length === 4 ? angka.slice(-4) : [...angka, 1];
      return [r * 255, g * 255, b * 255, a];
    }
    return angka;
  };
  /* Animasinya dimatikan dulu sebelum warnanya dibaca. Batang ini berdenyut
     antara warna diam dan warna aksen penuh; membacanya sambil bergerak
     memberi nilai acak di tengah-tengah, dan ujinya jadi kadang merah kadang
     hijau tanpa ada yang berubah di kodenya. */
  await p.evaluate(() => {
    document.querySelectorAll('.lz-bar i').forEach((x) => { x.style.animation = 'none'; });
  });
  const pemuatan = await p.evaluate(() => {
    const boot = document.getElementById('boot');
    const cs = getComputedStyle(boot);
    return {
      latar: cs.backgroundColor,
      latarBadan: getComputedStyle(document.body).backgroundColor,
      batang: getComputedStyle(boot.querySelector('.lz-bar i')).backgroundColor,
      jumlahBatang: boot.querySelectorAll('.lz-bar i').length,
      tinggiTengah: Math.round(boot.querySelector('.lz-bar i:nth-child(2)').getBoundingClientRect().height),
      tinggiTepi: Math.round(boot.querySelector('.lz-bar i:nth-child(1)').getBoundingClientRect().height),
      teks: getComputedStyle(boot.querySelector('.lz-lama')).color,
    };
  });
  const [lr, lg, lb, la = 1] = uraiRgb(pemuatan.latar);
  cek('latarnya tidak lagi hitam', (lr + lg + lb) / 3 > 120, pemuatan.latar);
  cek('warnanya mengikuti latar aplikasi, bukan warna sendiri',
    Math.abs(lr - uraiRgb(pemuatan.latarBadan)[0]) < 12, pemuatan);
  cek('agak tembus supaya gradasi di belakangnya terlihat', la < 1, pemuatan.latar);

  cek('pemuatnya tiga batang', pemuatan.jumlahBatang === 3, pemuatan.jumlahBatang);
  /* Batang tengah harus lebih tinggi — itulah yang membuat ketiganya terbaca
     sebagai satu benda berdenyut, bukan tiga garis sejajar. */
  cek('batang tengah lebih tinggi daripada tepinya',
    pemuatan.tinggiTengah > pemuatan.tinggiTepi + 8, pemuatan);
  const [gr, gg, gb, ga = 1] = uraiRgb(pemuatan.batang);
  /* Aslinya batang ini putih (dirancang untuk latar gelap). Di latar terang
     aplikasi ini, putih berarti tidak terlihat sama sekali. */
  cek('batangnya berwarna aksen, bukan putih', gr > gg && gg > gb && gr > 120, pemuatan.batang);
  cek('batangnya cukup pekat untuk terlihat', ga > 0.2, pemuatan.batang);
  const [tr, tg, tb] = uraiRgb(pemuatan.teks);
  cek('teks keterangannya juga terbaca di latar terang', (tr + tg + tb) / 3 < 200, pemuatan.teks);

  await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await p.waitForTimeout(250);
  const gelapLoader = await p.evaluate(() => {
    const boot = document.getElementById('boot');
    return {
      latar: getComputedStyle(boot).backgroundColor,
      batang: getComputedStyle(boot.querySelector('.lz-bar i')).backgroundColor,
    };
  });
  const [dr, dg, db] = uraiRgb(gelapLoader.latar);
  cek('di tema gelap ikut menggelap sendiri', (dr + dg + db) / 3 < 120, gelapLoader.latar);
  /* Warna aksen sama-sama terbaca di latar terang maupun gelap, jadi di sini
     yang diperiksa bukan "berbalik jadi terang" melainkan bahwa batangnya
     tetap kelihatan — tidak ikut menghilang bersama latarnya. */
  const [ggr, ggg, ggb, gga = 1] = uraiRgb(gelapLoader.batang);
  cek('batangnya tetap terlihat di tema gelap',
    gga > 0.2 && ggr > ggg && ggg > ggb && ggr > 120, gelapLoader.batang);

  await p.unroute('**/api/blast').catch(() => {});

  console.log('\n=== H. WEBHOOK & AUDIT HANYA UNTUK SUPERADMIN ===');
  await p.unroute('**/api/blast').catch(() => {});
  await p.evaluate(() => document.documentElement.removeAttribute('data-theme'));
  await p.goto(A + '/blast.html', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1200);

  const menuSuper = await p.evaluate(() =>
    Array.from(document.querySelectorAll('#nav .tn-item')).map((b) => b.id.replace('nav_', '')));
  cek('superadmin melihat seluruh menu', menuSuper.length === HALAMAN.length, menuSuper);
  cek('termasuk Webhook dan Catatan Audit',
    menuSuper.includes('webhook') && menuSuper.includes('audit'), menuSuper);

  await p.evaluate(() => fetch('/api/blast', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tindakan: '__peran', data: { peran: 'admin' } }),
  }));
  await p.goto(A + '/blast.html', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1200);

  const menuAdmin = await p.evaluate(() =>
    Array.from(document.querySelectorAll('#nav .tn-item')).map((b) => b.id.replace('nav_', '')));
  cek('admin daerah tidak melihat menu Webhook', !menuAdmin.includes('webhook'), menuAdmin);
  cek('dan tidak melihat menu Catatan Audit', !menuAdmin.includes('audit'), menuAdmin);
  cek('menu lainnya tetap utuh', menuAdmin.length === HALAMAN.length - 2, menuAdmin);

  /* Menu yang disembunyikan tetap bisa dicapai dengan mengetik alamatnya. */
  await pindah('webhook');
  const paksaWebhook = await p.evaluate(() => ({
    isi: (document.getElementById('isi') || {}).textContent || '',
    adaRahasia: Boolean(document.querySelector('[name="webhook.rahasia"]')),
  }));
  cek('mengetik #webhook langsung dijawab penjelasan, bukan halaman kosong',
    /superadmin/i.test(paksaWebhook.isi), paksaWebhook.isi.slice(0, 160));
  cek('dan rahasia tanda tangannya tidak ikut tergambar di mana pun',
    paksaWebhook.adaRahasia === false);

  await pindah('audit');
  const paksaAudit = await p.evaluate(() => (document.getElementById('isi') || {}).textContent || '');
  cek('begitu juga #audit', /superadmin/i.test(paksaAudit), paksaAudit.slice(0, 160));

  /* Mengunci menunya saja tidak cukup: kartu webhook ada di Pengaturan. */
  await pindah('setelan');
  const setelanAdmin = await p.evaluate(() => ({
    adaKartu: Array.from(document.querySelectorAll('#isi h3')).some((h) => /webhook/i.test(h.textContent)),
    adaRahasia: Boolean(document.querySelector('[name="webhook.rahasia"]')),
    adaJeda: Boolean(document.querySelector('[name="kirim.jedaMinDetik"]')),
  }));
  cek('kartu Webhook keluar hilang dari Pengaturan untuk admin daerah',
    setelanAdmin.adaKartu === false && setelanAdmin.adaRahasia === false, setelanAdmin);
  cek('sisa Pengaturan tetap bisa dipakai', setelanAdmin.adaJeda === true, setelanAdmin);

  // kembalikan supaya bagian berikutnya tidak terpengaruh
  await p.evaluate(() => fetch('/api/blast', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tindakan: '__peran', data: { peran: 'superadmin' } }),
  }));
  await p.goto(A + '/blast.html', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1000);

  console.log('\n=== H2. HAPUS DI WEBHOOK DAN AUDIT ===');
  await pindah('webhook');
  const alatW = await p.evaluate(() => ({
    perBaris: document.querySelectorAll('#isi [data-hapusw]').length,
    kosongkan: Boolean(document.getElementById('hapusSemua')),
    kotakTandai: document.querySelectorAll('#isi input.tandai').length,
    tandaiSemua: Boolean(document.getElementById('tandaiSemua')),
  }));
  cek('tiap baris riwayat webhook bisa dihapus', alatW.perBaris >= 1, alatW);
  cek('ada tombol mengosongkan seluruhnya', alatW.kosongkan === true, alatW);
  cek('tiap baris webhook bisa ditandai', alatW.kotakTandai >= 1, alatW);
  cek('halaman berbentuk kartu tetap punya "tandai semua"', alatW.tandaiSemua === true, alatW);

  await pindah('audit');
  const alatA = await p.evaluate(() => ({
    perBaris: document.querySelectorAll('#isi [data-hapusa]').length,
    kosongkan: Boolean(document.getElementById('hapusSemua')),
    kotakTandai: document.querySelectorAll('#isi input.tandai').length,
  }));
  cek('tiap catatan audit bisa dihapus', alatA.perBaris >= 1, alatA);
  cek('ada tombol mengosongkan seluruhnya', alatA.kosongkan === true, alatA);
  cek('tiap catatan audit bisa ditandai', alatA.kotakTandai >= 1, alatA);

  await p.click('#hapusSemua');
  await p.waitForTimeout(400);
  const dialogA = await p.evaluate(() => ({
    adaKetik: Boolean(document.getElementById('hsTegaskan')),
    teks: (document.querySelector('[class*=modal]') || {}).textContent || '',
  }));
  cek('mengosongkan audit menuntut kata kunci diketik ulang', dialogA.adaKetik === true, dialogA.adaKetik);
  cek('dan menjelaskan bahwa pengosongannya sendiri ikut tercatat',
    /tercatat/i.test(dialogA.teks), dialogA.teks.slice(0, 220));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);

  console.log('\n=== O. IMPOR KONTAK: NAMA, NO, KETERANGAN, GRUP ===');
  /* Urutan kolom yang tertulis di layar HARUS sama dengan urutan yang
     sesungguhnya dibaca. Kalau layarnya menyebut satu urutan dan kodenya
     memakai urutan lain, yang terjadi bukan galat melainkan keterangan yang
     diam-diam masuk ke kolom kantor — dan kantor itulah yang dipakai mengunci
     pengurus KLL ke kantornya sendiri. */
  await pindah('kontak');
  await p.click('#imporK');
  await p.waitForTimeout(400);
  const dlg = await p.evaluate(() => ({
    teks: (document.getElementById('modalBody') || {}).textContent || '',
    contoh: (document.getElementById('teksK') || {}).placeholder || '',
  }));
  cek('dialog menyebut urutan Nama, No. WA, Keterangan, Grup',
    /Nama,\s*No\. WA,\s*Keterangan,\s*Grup/.test(dlg.teks), dlg.teks.slice(0, 200));
  cek('dan menegaskan keterangannya bebas diisi',
    /bebas diisi apa saja/i.test(dlg.teks), dlg.teks.slice(0, 260));
  cek('contoh di kotak tempelnya ikut urutan yang sama',
    /Nama\tNo\. WA\tKeterangan\tGrup/.test(dlg.contoh), dlg.contoh);

  await p.evaluate(() => {
    const t = document.getElementById('teksK');
    t.value = 'Warsito\t6285700011221\tdonatur rutin\tJH-L-01';
    t.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await p.waitForTimeout(700);
  const pra = await p.evaluate(() => (document.getElementById('pratinjauK') || {}).textContent || '');
  cek('pratinjau menyebut kolom Keterangan, bukan Kantor',
    /Keterangan: kolom 3/.test(pra) && !/Kantor/.test(pra), pra.slice(0, 260));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);

  console.log('\n=== P. PERCAKAPAN: SATU BARIS PER KONTAK ===');
  /* Inilah keluhannya, diuji dari sisi yang dilihat petugas: riwayat lama
     memperlihatkan setiap pesan sebagai baris tersendiri. Di sini dibuktikan
     empat pesan dengan Budi menjadi SATU baris, dan bahwa mengkliknya
     benar-benar memperlihatkan keempatnya. */
  await pindah('percakapan');
  const pc = await p.evaluate(() => ({
    baris: Array.from(document.querySelectorAll('#isi [data-utas]')).map((b) => ({
      kunci: b.dataset.utas,
      nama: (b.querySelector('.pc-nama') || {}).textContent || '',
      cuplikan: (b.querySelector('.pc-cuplik') || {}).textContent || '',
      belum: (b.querySelector('.pc-belum') || {}).textContent || '',
      centang: Boolean(b.querySelector('.pc-cuplik svg')),
    })),
    adaCari: Boolean(document.getElementById('pcCari')),
    utasKosong: (document.getElementById('pcUtas') || {}).textContent || '',
  }));
  cek('tiga percakapan, bukan tiga belas pesan', pc.baris.length === 3, pc.baris);
  cek('satu baris per kontak, memakai namanya',
    pc.baris[0].nama === 'Budi Santosa' && /rincian penyalurannya/.test(pc.baris[0].cuplikan), pc.baris[0]);
  cek('pesan belum dibaca diberi lencana angka', pc.baris[0].belum === '2', pc.baris[0]);
  /* Centang hanya boleh muncul di depan cuplikan pesan KELUAR. Di pesan masuk
     ia terbaca terbalik: seolah donatur sudah membaca pesan kita, padahal itu
     pesan dari dia. */
  cek('cuplikan pesan keluar bercentang', pc.baris[1].centang === true, pc.baris[1]);
  cek('cuplikan pesan MASUK tidak bercentang', pc.baris[0].centang === false, pc.baris[0]);
  cek('ada kotak pencarian percakapan', pc.adaCari === true);
  cek('sebelum ada yang dipilih, panel kanan mengajak memilih',
    /Pilih satu percakapan/i.test(pc.utasKosong), pc.utasKosong.slice(0, 120));

  await p.click('#isi [data-utas="nomor:628111222333"]');
  await p.waitForTimeout(700);
  const utas = await p.evaluate(() => {
    const bl = Array.from(document.querySelectorAll('#pcGelembung .pc-bl'));
    return {
      jumlah: bl.length,
      arah: bl.map((x) => (x.classList.contains('keluar') ? 'keluar' : 'masuk')),
      /* Kiri dan kanan diukur, bukan ditebak dari nama kelasnya: kelas yang
         benar tetapi CSS yang tidak termuat menghasilkan dua-duanya di kiri. */
      kiri: bl.map((x) => Math.round(x.getBoundingClientRect().left)),
      kanan: bl.map((x) => Math.round(x.getBoundingClientRect().right)),
      adaTulis: Boolean(document.getElementById('pcTeks')),
      adaKirim: Boolean(document.getElementById('pcKirim')),
      judul: (document.querySelector('.pc-judul strong') || {}).textContent || '',
      hari: Array.from(document.querySelectorAll('#pcGelembung .pc-hari')).map((x) => x.textContent),
      teks: bl.map((x) => (x.querySelector('.pc-teks') || {}).textContent || ''),
      lencanaHilang: !document.querySelector('[data-utas="nomor:628111222333"] .pc-belum'),
    };
  });
  cek('mengklik satu kontak memperlihatkan seluruh riwayatnya', utas.jumlah === 4, utas.jumlah);
  cek('urutannya masuk dan keluar bergantian sesuai aslinya',
    utas.arah.join(',') === 'keluar,masuk,keluar,masuk', utas.arah);
  cek('gelembung keluar benar-benar di kanan, yang masuk di kiri',
    utas.kiri[1] < utas.kiri[0] && utas.kanan[0] > utas.kanan[1],
    { kiri: utas.kiri, kanan: utas.kanan });
  cek('kepala utas menyebut nama kontaknya', utas.judul === 'Budi Santosa', utas.judul);
  cek('ada pemisah tanggal di dalam utas', utas.hari.length >= 1, utas.hari);
  cek('lencana belum dibaca hilang begitu percakapannya dibuka', utas.lencanaHilang === true);
  cek('ada kotak untuk membalas dari web', utas.adaTulis && utas.adaKirim, utas);

  const tandai = await p.evaluate(async (alamat) => {
    const r = await fetch(alamat + '/api/blast', { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tindakan: '__hitung' }) });
    return (await r.json()).tandaiDibaca;
  }, A);
  cek('membuka percakapan menandainya sudah dibaca di server', tandai >= 1, tandai);

  /* MEMBALAS. Yang diperiksa bukan cuma tindakannya terpanggil, tetapi juga
     Enter mengirim tanpa Shift — kebiasaan WhatsApp Web. Tanpa itu petugas
     menekan Enter, mendapat baris baru, dan mengira kirimnya gagal. */
  await p.fill('#pcTeks', 'Siap, kami kirim rinciannya hari ini.');
  await p.press('#pcTeks', 'Enter');
  await p.waitForTimeout(800);
  const sesudahBalas = await p.evaluate(async (alamat) => {
    const r = await fetch(alamat + '/api/blast', { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tindakan: '__hitung' }) });
    return { balas: (await r.json()).balas, isiKotak: (document.getElementById('pcTeks') || {}).value };
  }, A);
  cek('Enter tanpa Shift mengirim balasannya', sesudahBalas.balas >= 1, sesudahBalas);
  cek('kotak tulis dikosongkan setelah terkirim', sesudahBalas.isiKotak === '', sesudahBalas);

  console.log('\n=== P2. PERCAKAPAN GRUP ===');
  await p.click('#isi [data-utas="grup:Panitia Qurban"]');
  await p.waitForTimeout(800);
  const grupUtas = await p.evaluate(() => ({
    judul: (document.querySelector('.pc-judul strong') || {}).textContent || '',
    ket: (document.querySelector('.pc-judul-ket') || {}).textContent || '',
    siar: document.querySelectorAll('#pcGelembung .pc-siar').length,
    statistik: (document.querySelector('.pc-siar-stat') || {}).textContent || '',
    balasanAnggota: Array.from(document.querySelectorAll('#pcGelembung .pc-dari')).map((x) => x.textContent),
    adaTulis: Boolean(document.getElementById('pcTeks')),
    catatan: (document.querySelector('.pc-catatan') || {}).textContent || '',
    tombolRincian: document.querySelectorAll('[data-siar]').length,
  }));
  cek('grup bisa dibuka dan menyebut namanya', grupUtas.judul === 'Panitia Qurban', grupUtas.judul);
  cek('kepalanya menyebut jumlah anggota dan broadcast',
    /2 anggota/.test(grupUtas.ket) && /1 broadcast/.test(grupUtas.ket), grupUtas.ket);
  cek('broadcastnya tergambar sebagai gelembung', grupUtas.siar === 1, grupUtas.siar);
  cek('lengkap dengan angka terkirim, sampai, dan dibaca',
    /2 terkirim/.test(grupUtas.statistik) && /2 sampai/.test(grupUtas.statistik)
    && /1 dibaca/.test(grupUtas.statistik), grupUtas.statistik);
  cek('balasan anggotanya muncul dengan namanya',
    grupUtas.balasanAnggota.includes('Siti Aminah'), grupUtas.balasanAnggota);
  /* Ini pengamannya, bukan kekurangan: satu kotak tulis di layar grup adalah
     cara mengirim ke ratusan orang tanpa jeda aman dan tanpa batas harian. */
  cek('TIDAK ada kotak balasan di utas grup', grupUtas.adaTulis === false);
  cek('dan jalannya ditunjukkan: Kiriman Massal',
    /Kiriman Massal/.test(grupUtas.catatan), grupUtas.catatan.slice(0, 160));

  await p.click('[data-siar]');
  await p.waitForTimeout(700);
  const rincian = await p.evaluate(() => ({
    baris: document.querySelectorAll('.pc-rincian .pc-tabel tr').length,
    isi: (document.querySelector('.pc-rincian') || {}).textContent || '',
  }));
  cek('rincian penerima baru diminta saat tombolnya ditekan',
    rincian.baris === 2 && /Budi Santosa/.test(rincian.isi), rincian);

  console.log('\n=== P3. SATU PANEL SAJA DI LAYAR SEMPIT ===');
  /* Dua kolom dipaksakan di lebar 380 px menghasilkan dua kolom yang
     dua-duanya tidak terbaca. Yang diukur di sini benar-benar lebar dan
     tampak-tidaknya, bukan ada tidaknya nama kelas. */
  await p.setViewportSize({ width: 380, height: 760 });
  await p.waitForTimeout(500);
  const sempit = await p.evaluate(() => {
    const sisi = document.querySelector('.pc-sisi');
    const utasEl = document.querySelector('.pc-utas');
    const tampak = (x) => Boolean(x) && x.getBoundingClientRect().width > 0;
    return {
      sisiTampak: tampak(sisi), utasTampak: tampak(utasEl),
      balikTampak: tampak(document.querySelector('.pc-balik')),
      melebar: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
  cek('di layar sempit hanya utas yang terbuka yang terlihat',
    sempit.utasTampak === true && sempit.sisiTampak === false, sempit);
  cek('dan ada tombol kembali ke daftarnya', sempit.balikTampak === true, sempit);
  cek('halamannya tidak melebar sampai harus digeser ke samping',
    sempit.melebar === false, sempit);

  await p.evaluate(() => { const b = document.querySelector('.pc-balik'); if (b) b.click(); });
  await p.waitForTimeout(400);
  const kembali = await p.evaluate(() => ({
    sisiTampak: (document.querySelector('.pc-sisi') || {}).getBoundingClientRect
      ? document.querySelector('.pc-sisi').getBoundingClientRect().width > 0 : false,
    utasTampak: document.querySelector('.pc-utas').getBoundingClientRect().width > 0,
  }));
  cek('tombol kembali memperlihatkan daftarnya lagi',
    kembali.sisiTampak === true && kembali.utasTampak === false, kembali);
  await p.setViewportSize({ width: 1280, height: 900 });
  await p.waitForTimeout(400);

  /* ---------- F3. SENTUH DI HP: KOTAK CENTANG DAN LABEL CARI DROPDOWN ----------
     Audit 14 Desember 2026 di 390px: kotak centang grup/segmen massal,
     sakelar setelan, dan izin pengguna masih 16px (bawaan peramban),
     di bawah ukuran sentuh 24px yang dipakai .tandai di tempat lain.
     Kotak cari di dalam dropdown kustom (lz-ui) juga tidak punya label:
     ia muncul pada saringan status Antrean yang berpilihan lebih dari
     enam. */
  console.log('\n=== F3. KOTAK CENTANG HP DAN LABEL CARI DROPDOWN ===');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(300);
  const ukurKotak = (pilih) => p.evaluate((sel) => {
    const els = [...document.querySelectorAll(sel)]
      .filter((e) => e.getBoundingClientRect().width > 0);
    return { jumlah: els.length, ukuran: els.map((e) => Math.round(e.getBoundingClientRect().height)) };
  }, pilih);

  await pindah('massal');
  await p.evaluate(() => {
    const radio = Array.from(document.querySelectorAll('[name=carePenerima]')).find((r) => r.value === 'pilih');
    if (radio) { radio.checked = true; radio.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await p.waitForTimeout(300);
  const kotakMassal = await ukurKotak('[data-grup], [data-segmen]');
  cek('kotak centang grup/segmen massal >= 24px di 390px',
    kotakMassal.jumlah > 0 && kotakMassal.ukuran.every((u) => u >= 24), kotakMassal);

  const labelMassal = await p.evaluate(() => {
    const semua = [...document.querySelectorAll('#isi input, #isi select, #isi textarea')]
      .filter((e) => e.getBoundingClientRect().width > 0 && e.type !== 'hidden');
    return semua.filter((e) => {
      if (e.getAttribute('aria-label')) return false;
      if (e.id && document.querySelector('label[for="' + e.id + '"]')) return false;
      if (e.closest('label')) return false;
      return true;
    }).map((e) => e.id || e.name || e.type);
  });
  cek('semua isian Kiriman Massal berlabel terhubung di 390px', labelMassal.length === 0, labelMassal);

  await pindah('setelan');
  const kotakSetelan = await ukurKotak('#isi input[type=checkbox]');
  cek('semua kotak centang Pengaturan Broadcast >= 24px di 390px',
    kotakSetelan.jumlah > 0 && kotakSetelan.ukuran.every((u) => u >= 24), kotakSetelan);

  await pindah('antrean');
  await p.evaluate(() => {
    const b = document.querySelector('#status') && document.querySelector('.toolbar .select-enhanced-btn');
    if (b) b.click();
  });
  await p.waitForTimeout(300);
  const cariDropdown = await p.evaluate(() => {
    const inp = document.querySelector('.dropdown-search-input');
    return inp ? (inp.getAttribute('aria-label') || '') : null;
  });
  cek('kotak cari dropdown kustom punya label',
    typeof cariDropdown === 'string' && cariDropdown.length > 0, cariDropdown);
  await p.evaluate(() => { document.body.click(); });
  await p.setViewportSize({ width: 1280, height: 900 });

  console.log('\n=== G. TIDAK ADA GALAT ===');
  cek('tidak ada galat JavaScript sepanjang uji', galat.length === 0, galat.slice(0, 5));

  await b.close();
  server.close();
  console.log('\ntest_blast_ui.js  ' + ok + '/' + (ok + g) + (g ? '  ADA GAGAL' : '  SEMUA LULUS'));
  process.exit(g ? 1 : 0);
})().catch((e) => { console.error('ERROR', e); try { server.close(); } catch (_) {} process.exit(1); });
