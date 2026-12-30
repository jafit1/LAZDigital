/* Uji UI halaman Pengajuan UMP + LPJ KL/UL di /saldo-kl.html dan halaman admin
 * "UMP & LPJ KL/UL" di aplikasi utama.
 *
 * Alur yang diuji di peramban sungguhan (Playwright):
 *  - KL masuk dengan kode akses KL, membuka tab "UMP & LPJ".
 *  - Membuat pengajuan F-08-D, mengisi rincian LPJ (tanggal, uraian, nominal,
 *    sumber dana), mengunggah nota gambar, melihat total/sisa, mengirim LPJ.
 *  - Mengunduh PDF LPJ (harus berkas PDF sungguhan).
 *  - Admin masuk, membuka menu UMP & LPJ KL/UL, melihat detail rincian,
 *    memverifikasi, dan baris Pentasyarufan UMP LPJ terbentuk di server.
 *  - Tidak ada galat JavaScript di halaman.
 *
 *   node tools/test_ump_kl_ui.js */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os');

if (!process.env.LAZ_DATA_LOKAL) process.env.LAZ_DATA_LOKAL = fs.mkdtempSync(path.join(os.tmpdir(), 'uji-ump-kl-ui-'));
fs.rmSync(process.env.LAZ_DATA_LOKAL, { recursive: true, force: true });

const AKAR = path.join(__dirname, '..');
const PUBLIK = path.join(AKAR, 'src', 'public');

function muatPlaywright() {
  for (const j of ['playwright', '/opt/node-tools/node_modules/playwright']) { try { return require(j); } catch (_) {} }
  console.error('\nPlaywright belum terpasang: npm i -D playwright\n'); process.exit(2);
}
const { chromium } = muatPlaywright();
const CHROMIUM = require('./_luncurkan.js')(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
const engine = require(path.join(AKAR, 'api', '_engine.js'));
const skema = require(path.join(AKAR, 'lib', 'laz-skema.js'));

let ok = 0, gagal = 0;
function cek(nama, syarat, info) {
  if (syarat) { ok++; console.log('  OK   | ' + nama); }
  else { gagal++; console.log('  GAGAL| ' + nama + (info === undefined ? '' : ' -> ' + JSON.stringify(info).slice(0, 300))); }
}

let DB = null, TOKEN = '';
const rpc = async (fn, a) => { const o = await engine.runRPC(DB, fn, a, {}); DB = o.db; return o.result; };
const tambah = (n, o) => { const t = DB.sheets[n], h = t[0]; t.push(h.map((k) => (o[k] === undefined ? '' : o[k]))); };

const JPG_B64 = '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';
/* PDF satu halaman kecil yang sah supaya pdf.js bisa merendernya di peramban. */
function buatPdfUji() {
  const obj = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 4 0 R >>',
    '<< /Length 34 >>\nstream\n0.9 0.2 0.1 rg 20 20 260 160 re f\nendstream'
  ];
  let out = '%PDF-1.4\n';
  const pos = [0];
  obj.forEach((o, i) => { pos.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const xref = out.length;
  out += 'xref\n0 ' + (obj.length + 1) + '\n0000000000 65535 f \n';
  for (let i = 1; i <= obj.length; i++) out += String(pos[i]).padStart(10, '0') + ' 00000 n \n';
  out += 'trailer\n<< /Size ' + (obj.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
  return Buffer.from(out, 'latin1');
}

(async () => {
  const s = {}; for (const n of skema.NAMA_TABEL) s[n] = [];
  process.env.SETUP_ADMIN_PASSWORD = 'Admin12345';
  DB = (await engine.runRPC({ sheets: s, props: {} }, 'setup', [], {})).db;
  TOKEN = (await rpc('login', ['superadmin', 'Admin12345'])).token;
  await rpc('apiSaveLayanan', [TOKEN, { tipe: 'KLL', nama: 'Kota Contoh', aktif: 'true' }]);
  tambah('Penghimpunan', { id: 'h1', tanggal: '2026-12-01', jenisDana: 'Zakat', subJenis: 'Zakat Mal', pilar: 'Pendidikan', program: 'Beasiswa', namaDonatur: 'Donatur Uji', jumlah: 5000000, metode: 'Transfer Bank', rekeningId: 'r1', akunKredit: 'Penerimaan Zakat Mal' });
  tambah('Rekening', { id: 'r1', namaBank: 'Bank Contoh', nomor: '123', atasNama: 'x', fundGroup: 'Infak', aktif: 'true' });
  tambah('UangMuka', { id: 'u1', tanggal: '2026-12-02', jenis: 'keluar', dana: 'Zakat', layanan: 'KLL Kota Contoh', akun: 'Bank', nominal: 4000000, keterangan: 'UMP Beasiswa', section: 'UMP ZAKAT', petugas: 'admin' });
  tambah('Pentasyarufan', { id: 'p1', tanggal: '2026-12-05', ashnaf: 'Fakir', program: 'Program Beasiswa', sumberDana: 'Zakat', namaPenerima: 'KLL Kota Contoh', jumlah: 1000000, metode: 'Transfer Bank', rekeningId: 'r1', section: 'UMP LPJ', keterangan: 'LPJ lama' });
  const kode = (await rpc('apiBuatKodeAksesKL', [TOKEN])).daftar[0].kode;

  const srv = http.createServer(async (req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (url === '/api/rpc' && req.method === 'POST') {
      let b = ''; for await (const c of req) b += c;
      const j = JSON.parse(b || '{}');
      /* Jeda kecil supaya uji bisa memastikan selubung loading benar-benar tampil
         selama permintaan berjalan (tanpa jeda, permintaan lokal selesai sebelum dicek). */
      if (j.fn === 'apiUmpKLPengajuanSimpan' || j.fn === 'apiUmpKLBerkasUnggah') await new Promise((r) => setTimeout(r, 350));
      res.setHeader('Content-Type', 'application/json');
      try { const o = await engine.runRPC(DB, j.fn, j.args || [], { ip: '127.0.0.1', ua: 'uji' }); DB = o.db; res.end(JSON.stringify({ result: o.result })); }
      catch (e) { res.end(JSON.stringify({ __error: e.message })); }
      return;
    }
    const f = path.join(PUBLIK, url === '/' ? 'index.html' : url);
    if (url.startsWith('/api/') || !f.startsWith(PUBLIK) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(''); }
    res.setHeader('Content-Type', { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream');
    fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const A = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch(CHROMIUM);
  const galatHalaman = [];
  try {
    // ---------------------------------------------------------------- KL (390 px)
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Jakarta' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', (e) => galatHalaman.push('KL: ' + String(e.message || e).slice(0, 160)));

    await page.goto(A + '/saldo-kl.html?tab=ump', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(600);
    await page.fill('#klKode', kode);
    await page.click('#klBtn');
    await page.waitForSelector('.kl-hero', { timeout: 20000 });
    cek('Halaman saldo-kl terbuka dengan kode akses KL', await page.evaluate(() => document.querySelectorAll('.kl-tab').length === 3));
    cek('Tiga tab: saldo, setoran, ump', await page.evaluate(() => [...document.querySelectorAll('.kl-tab')].map((x) => x.getAttribute('data-t')).join(',') === 'saldo,setoran,ump'));
    await page.waitForSelector('button:has-text("Buat Pengajuan UMP Baru")', { timeout: 15000 });
    cek('Alamat ?tab=ump (link /ump-kl) langsung membuka tab UMP & LPJ', await page.evaluate(() => { const t = document.querySelector('.kl-tab.on'); return !!t && t.getAttribute('data-t') === 'ump'; }));
    cek('Tab UMP & LPJ bisa dibuka dan tanpa gulir mendatar di 390px', await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth <= 1));
    cek('Tombol pengajuan baru dan penjelasan tampil', /Pengajuan & LPJ UMP/.test(await page.textContent('#klIsi')));

    const ringkV = (await rpc('apiUmpKLHalaman', [kode])).ringkasan;
    const fmtRp = (n) => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');
    const teksRing = await page.textContent('#klIsi');
    cek('Ringkasan di /ump-kl menampilkan saldo akhir, UMP, dan UMP belum LPJ',
      /Saldo akhir/.test(teksRing) && /UMP belum LPJ/.test(teksRing)
      && teksRing.includes(fmtRp(ringkV.saldoAkhir)) && teksRing.includes(fmtRp(ringkV.umpKeluar)) && teksRing.includes(fmtRp(ringkV.belumLpj)),
      { ringkV });
    cek('UMP belum LPJ = UMP keluar - LPJ - UMP kembali', Math.abs((ringkV.umpKeluar - ringkV.sudahLpj - ringkV.umpKembali) - ringkV.belumLpj) < 0.01, ringkV);
    const saldoServer = (await rpc('apiSaldoKLPublik', [kode, ''])).total;
    cek('Saldo akhir di ringkasan sama dengan saldo halaman saldo KL', Math.abs(ringkV.saldoAkhir - saldoServer) < 0.01, { saldoRingkasan: ringkV.saldoAkhir, saldoServer });

    await page.click('button:has-text("Buat Pengajuan UMP Baru")');
    await page.waitForSelector('input[data-form="d"]', { timeout: 10000 });
    cek('Formulir F-08 A/B/C/D tampil', /Formulir yang diajukan/.test(await page.textContent('#klIsi')));
    cek('Penanda wajib memakai bintang merah', await page.evaluate(() => { const b = document.querySelector('.ump-bintang'); return !!b && getComputedStyle(b).color !== ''; }));
    cek('Formulir pengajuan tanpa gulir mendatar di 390px', await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth <= 1));

    // Simpan tanpa nama pemohon: harus ditolak dengan tanda merah & pop-up, bukan diam-diam
    await page.click('button:has-text("Simpan Pengajuan & Isi LPJ")');
    await page.waitForTimeout(250);
    cek('Simpan tanpa nama pemohon ditolak: kolom bertanda merah dan pop-up tampil',
      await page.evaluate(() => document.querySelectorAll('.ump-salah').length > 0 && document.getElementById('umpToast').classList.contains('show')));
    cek('Pesan galat menyebut nama pemohon', /pemohon/i.test(await page.textContent('.ump-galat')));
    cek('Masih di layar formulir setelah gagal simpan', !/Rincian Penggunaan/.test(await page.textContent('#klIsi')));
    await page.fill('input[data-ump="profil.pemohon"]', 'Budi Uji');
    await page.waitForTimeout(100);
    cek('Tanda merah kolom pemohon hilang setelah diisi',
      await page.evaluate(() => { const l = document.querySelector('[data-ump-salah="profil.pemohon"]'); return !l || !l.classList.contains('ump-salah'); }));
    const ukuranForm = await page.evaluate(() => {
      const btn = document.querySelector('.ump-form .datepicker-enhanced-btn');
      const inp = document.querySelector('input[data-ump="profil.pemohon"]');
      const tampak = [...document.querySelectorAll('.ump-form input')].filter((x) => getComputedStyle(x).display !== 'none');
      return {
        picker: !!btn,
        pickerTinggi: btn ? Math.round(btn.getBoundingClientRect().height) : 0,
        inputTinggi: inp ? Math.round(inp.getBoundingClientRect().height) : 0,
        semuaTinggi: tampak.map((x) => Math.round(x.getBoundingClientRect().height)),
        nativeDisembunyikan: document.querySelector('input[data-ump="tanggal"]').style.display === 'none'
      };
    });
    cek('Pemilih tanggal memakai komponen web (input date bawaan disembunyikan)', ukuranForm.picker && ukuranForm.nativeDisembunyikan, ukuranForm);
    cek('Tinggi isian formulir proporsional (34-46px, tidak melar jadi 220px)',
      ukuranForm.inputTinggi >= 34 && ukuranForm.inputTinggi <= 46 && ukuranForm.pickerTinggi >= 34 && ukuranForm.pickerTinggi <= 46
      && ukuranForm.semuaTinggi.every((t) => t <= 60), ukuranForm);
    await page.click('.ump-form .datepicker-enhanced-btn');
    await page.waitForTimeout(250);
    cek('Kalender custom terbuka saat tombol tanggal ditekan', await page.evaluate(() => !!document.querySelector('.datepicker-enhanced-popover:not(.hidden) .calendar-grid')));
    const tglAwal = await page.inputValue('input[data-ump="tanggal"]');
    await page.locator('.datepicker-enhanced-popover:not(.hidden) .calendar-cell:not(.calendar-cell-muted)').nth(14).click();
    await page.waitForTimeout(250);
    const tglBaru = await page.inputValue('input[data-ump="tanggal"]');
    cek('Memilih tanggal di kalender custom mengubah nilai isian', /^\d{4}-\d{2}-\d{2}$/.test(tglBaru) && tglBaru !== tglAwal, { tglAwal, tglBaru });
    await page.locator('input[data-form="d"]').check();
    await page.waitForSelector('input[data-ump="d.0.jumlah"]', { timeout: 10000 });
    const bedaPilihan = await page.evaluate(() => {
      const a = document.querySelector('input[data-form="a"]').closest('label');
      const d = document.querySelector('input[data-form="d"]').closest('label');
      const ca = getComputedStyle(a), cd = getComputedStyle(d);
      return { tidak: ca.borderColor + '|' + ca.backgroundColor, pilih: cd.borderColor + '|' + cd.backgroundColor };
    });
    cek('Pilihan formulir yang dicentang tampil beda dari yang tidak dipilih', bedaPilihan.tidak !== bedaPilihan.pilih, bedaPilihan);
    await page.fill('input[data-ump="d.0.jumlah"]', '1000000');
    cek('Total formulir terhitung live (Rp 1.000.000)', /Rp 1\.000\.000/.test(await page.textContent('.ump-total-baris')));
    await page.click('button:has-text("Simpan Pengajuan & Isi LPJ")');
    await page.waitForFunction(() => document.getElementById('umpSibuk') && document.getElementById('umpSibuk').classList.contains('tampil'), null, { timeout: 3000 });
    cek('Selubung loading sederhana tampil saat menyimpan pengajuan', /Menyimpan/i.test(await page.textContent('#umpSibuk')));
    await page.waitForFunction(() => /Rincian Penggunaan/.test((document.getElementById('klIsi') || {}).textContent || ''), null, { timeout: 20000 });
    cek('Pengajuan tersimpan dan masuk layar LPJ', true);
    cek('Selubung loading tertutup setelah selesai', await page.evaluate(() => !document.getElementById('umpSibuk').classList.contains('tampil')));
    cek('Pop-up berhasil muncul setelah simpan pengajuan', /berhasil disimpan/i.test(await page.textContent('#umpToast')));
    cek('Layar LPJ tanpa gulir mendatar di 390px', await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth <= 1));

    // Ubah Formulir: harus membuka isian lama, bisa diubah, dan tidak membuat record baru.
    await page.click('button:has-text("Kembali ke daftar")');
    await page.waitForSelector('button:has-text("Ubah Formulir")', { timeout: 10000 });
    await page.click('button:has-text("Ubah Formulir")');
    await page.waitForSelector('input[data-ump="d.0.jumlah"]', { timeout: 10000 });
    cek('Ubah Formulir membuka isian lama dengan benar',
      (await page.inputValue('input[data-ump="profil.pemohon"]')) === 'Budi Uji'
      && (await page.inputValue('input[data-ump="d.0.jumlah"]')) === '1000000'
      && /Ubah Pengajuan UMP/.test(await page.textContent('#klIsi')));
    await page.fill('input[data-ump="profil.pemohon"]', 'Budi Uji Diubah');
    await page.click('button:has-text("Simpan Pengajuan & Isi LPJ")');
    await page.waitForFunction(() => /Rincian Penggunaan/.test((document.getElementById('klIsi') || {}).textContent || ''), null, { timeout: 20000 });
    const halUbah = await rpc('apiUmpKLHalaman', [kode]);
    cek('Hasil Ubah Formulir tersimpan ke record yang sama dan tidak membuat record baru',
      halUbah.pengajuan.length === 1 && halUbah.pengajuan[0].pemohon === 'Budi Uji Diubah' && halUbah.pengajuan[0].nominalDiajukan === 1000000,
      { jumlah: halUbah.pengajuan.length, pemohon: halUbah.pengajuan[0] && halUbah.pengajuan[0].pemohon });

    await page.click('button:has-text("Tambah Rincian")');
    await page.waitForSelector('input[oninput*="ubahBaris(0,\'uraian\'"]', { timeout: 10000 });
    cek('Tanggal rincian LPJ juga memakai pemilih tanggal custom', await page.evaluate(() => !!document.querySelector('.ump-rincian .datepicker-enhanced-btn')));

    // Simpan Draf saat rincian masih kosong: harus ditolak, kolom bertanda merah, pop-up muncul.
    await page.click('button:has-text("Simpan Draf")');
    await page.waitForTimeout(250);
    cek('Simpan Draf dengan rincian kosong ditolak: penanda merah & pop-up tampil',
      await page.evaluate(() => document.querySelectorAll('.ump-rincian .ump-salah').length > 0
        && document.getElementById('umpToast').classList.contains('show')
        && /Gagal menyimpan draf/i.test(document.getElementById('umpToast').textContent)));
    // Pilih sumber dana Infak Terikat lewat dropdown custom: kolom pilar harus muncul dan bisa dipilih.
    await page.click('.ump-rincian .select-enhanced-btn');
    await page.waitForTimeout(250);
    await page.locator('.select-enhanced-popover:not(.hidden) .dropdown-item', { hasText: 'Infak Terikat' }).click();
    await page.waitForTimeout(400);
    cek('Pilih Infak Terikat lewat dropdown custom memunculkan pilihan pilar', await page.evaluate(() => !!document.getElementById('ump_pilar_0') && document.querySelectorAll('.ump-rincian .select-enhanced-btn').length === 2));
    const btnPilar = page.locator('.ump-rincian .select-enhanced-btn').nth(1);
    await btnPilar.click();
    await page.waitForTimeout(250);
    await page.locator('.select-enhanced-popover:not(.hidden) .dropdown-item', { hasText: 'Kesehatan' }).click();
    await page.waitForTimeout(300);
    cek('Pilar Infak Terikat tersimpan di data formulir', await page.evaluate(() => { const k = window.UmpKL._keadaan(); return k.aktif.rincian[0].dana === 'infak_terikat' && k.aktif.rincian[0].pilar === 'Kesehatan'; }));
    await page.click('.ump-rincian .select-enhanced-btn');
    await page.waitForTimeout(250);
    await page.locator('.select-enhanced-popover:not(.hidden) .dropdown-item', { hasText: 'Infak Umum' }).click();
    await page.waitForTimeout(400);
    cek('Kembali ke Infak Umum: pilihan pilar hilang', await page.evaluate(() => !document.getElementById('ump_pilar_0') && window.UmpKL._keadaan().aktif.rincian[0].dana === 'infak_umum'));
    await page.fill('input[oninput*="ubahBaris(0,\'uraian\'"]', 'Beli ATK rapat');
    await page.fill('input[oninput*="ubahBaris(0,\'nominal\'"]', '400000');
    cek('Tanda merah kolom uraian & nominal hilang setelah diisi',
      await page.evaluate(() => {
        const u = document.querySelector('[data-ump-salah="r.0.uraian"]'), n = document.querySelector('[data-ump-salah="r.0.nominal"]');
        return (!u || !u.classList.contains('ump-salah')) && (!n || !n.classList.contains('ump-salah'));
      }));
    const fJpg = path.join(process.env.LAZ_DATA_LOKAL, 'nota.jpg');
    const fPdf = path.join(process.env.LAZ_DATA_LOKAL, 'nota.pdf');
    fs.writeFileSync(fJpg, Buffer.from(JPG_B64, 'base64'));
    fs.writeFileSync(fPdf, buatPdfUji());
    await page.locator('input[type="file"][onchange*="pilihBerkas(this,0,\'nota\')"]').setInputFiles([fJpg, fPdf]);
    await page.waitForFunction(() => document.getElementById('umpSibuk') && document.getElementById('umpSibuk').classList.contains('tampil'), null, { timeout: 3000 });
    cek('Selubung loading tampil saat mengunggah berkas', /Mengunggah/i.test(await page.textContent('#umpSibuk')));
    await page.waitForFunction(() => document.querySelectorAll('.ump-berkas').length === 2 && /nota\.pdf/.test((document.getElementById('klIsi') || {}).textContent || ''), null, { timeout: 20000 });
    cek('Dua nota terunggah (gambar dan PDF) dan tampil sebagai berkas', await page.evaluate(() => document.querySelectorAll('.ump-berkas').length === 2));
    cek('Pop-up berhasil muncul setelah unggah berkas', /berkas berhasil diunggah/i.test(await page.textContent('#umpToast')));
    cek('Ringkasan menampilkan total rincian Rp 400.000 dan sisa Rp 600.000',
      /Rp 400\.000/.test(await page.textContent('#ump_sum_total')) && /Rp 600\.000/.test(await page.textContent('#ump_sum_sisa')));

    await page.click('button:has-text("Kirim LPJ")');
    await page.waitForFunction(() => /LPJ berhasil dikirim/i.test((document.getElementById('umpToast') || {}).textContent || ''), null, { timeout: 20000 });
    cek('Pop-up berhasil muncul setelah kirim LPJ', /LPJ berhasil dikirim/i.test(await page.textContent('#umpToast')));
    const recServer = (await rpc('apiUmpKLHalaman', [kode])).pengajuan[0];
    cek('Server mencatat LPJ dikirim: total 400.000, sisa 600.000, 2 nota (JPG + PDF)',
      recServer.status === 'dikirim' && recServer.totalRincian === 400000 && recServer.sisa === 600000
      && recServer.rincian[0].nota.length === 2 && recServer.rincian[0].nota.some((f) => f.mime === 'application/pdf'),
      recServer && { st: recServer.status, t: recServer.totalRincian, s: recServer.sisa, nota: (recServer.rincian[0] || {}).nota });

    const [unduhanKl] = await Promise.all([
      page.waitForEvent('download', { timeout: 60000 }),
      page.click('button:has-text("Unduh PDF LPJ")')
    ]);
    const pdfKl = path.join(process.env.LAZ_DATA_LOKAL, 'lpj-kl.pdf');
    await unduhanKl.saveAs(pdfKl);
    const bufKl = fs.readFileSync(pdfKl);
    const halamanKl = bufKl.toString('latin1').split('/Type /Page ').length - 1;
    cek('PDF LPJ KL terunduh dan berkasnya PDF sungguhan', bufKl.slice(0, 5).toString() === '%PDF-' && bufKl.length > 10000, { ukuran: bufKl.length, nama: unduhanKl.suggestedFilename() });
    cek('PDF LPJ memuat halaman rincian + nota gambar + nota PDF (minimal 3 halaman)', halamanKl >= 3, { halaman: halamanKl });

    const [unduhanF08] = await Promise.all([
      page.waitForEvent('download', { timeout: 60000 }),
      page.click('button:has-text("Unduh Formulir F-08")')
    ]);
    const f08 = path.join(process.env.LAZ_DATA_LOKAL, 'f08.pdf');
    await unduhanF08.saveAs(f08);
    const bufF08 = fs.readFileSync(f08);
    cek('PDF Formulir F-08 dari data tersimpan terunduh dan sah', bufF08.slice(0, 5).toString() === '%PDF-' && bufF08.length > 10000 && /^Pengajuan UMP/.test(unduhanF08.suggestedFilename()), { ukuran: bufF08.length, nama: unduhanF08.suggestedFilename() });
    await ctx.close();

    // ---------------------------------------------------------------- Admin (1280 px)
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'Asia/Jakarta' });
    await ctx2.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    const adm = await ctx2.newPage();
    adm.on('pageerror', (e) => galatHalaman.push('Admin: ' + String(e.message || e).slice(0, 160)));
    await adm.goto(A + '/', { waitUntil: 'domcontentloaded' });
    await adm.waitForSelector('#lUser', { state: 'visible', timeout: 30000 });
    await adm.fill('#lUser', 'superadmin'); await adm.fill('#lPass', 'Admin12345'); await adm.click('#loginBtn');
    await adm.waitForFunction(() => !document.getElementById('appView').classList.contains('hidden'), null, { timeout: 30000 });
    await adm.waitForTimeout(1200);
    cek('Menu UMP & LPJ KL/UL ada di bilah kiri', await adm.locator('#nav_umpkl').count() === 1);
    await adm.evaluate(() => go('umpkl'));
    await adm.waitForSelector('#umpAdminBody table', { timeout: 15000 });
    const teksAdmin = (await adm.textContent('#umpAdminBody')).replace(/\s+/g, ' ');
    cek('Daftar admin menampilkan pengajuan KL dan tombol verifikasi', /UMP\/\d{4}\/\d{4}/.test(teksAdmin) && /Verifikasi/.test(teksAdmin), teksAdmin.slice(0, 250));
    cek('Halaman admin tanpa gulir mendatar di 1280px', await adm.evaluate(() => document.documentElement.scrollWidth - window.innerWidth <= 1));
    await adm.setViewportSize({ width: 390, height: 844 });
    await adm.waitForTimeout(400);
    cek('Halaman admin tanpa gulir mendatar di 390px', await adm.evaluate(() => document.documentElement.scrollWidth - window.innerWidth <= 1));
    await adm.setViewportSize({ width: 1280, height: 900 });
    await adm.waitForTimeout(300);

    await adm.click('button:has-text("Detail")');
    await adm.waitForTimeout(500);
    const teksModal = (await adm.textContent('#modalBody')).replace(/\s+/g, ' ');
    cek('Detail admin memuat rincian, dana, dan nama nota', /Beli ATK rapat/.test(teksModal) && /Infak Umum/.test(teksModal) && /Nota: nota\.jpg/.test(teksModal), teksModal.slice(0, 300));
    await adm.click('#modalFoot button:has-text("Tutup")');

    // unduh PDF dari admin (menguji jalur gas + LZPdf di aplikasi utama)
    const [unduhanAdm] = await Promise.all([
      adm.waitForEvent('download', { timeout: 60000 }),
      adm.click('button:has-text("PDF LPJ")')
    ]);
    const pdfAdm = path.join(process.env.LAZ_DATA_LOKAL, 'lpj-admin.pdf');
    await unduhanAdm.saveAs(pdfAdm);
    const bufAdm = fs.readFileSync(pdfAdm);
    cek('PDF LPJ dari admin terunduh dan berkasnya PDF sungguhan', bufAdm.slice(0, 5).toString() === '%PDF-' && bufAdm.length > 10000, { ukuran: bufAdm.length });

    await adm.evaluate(() => go('umpkl'));
    await adm.waitForSelector('#umpAdminBody table', { timeout: 15000 });
    await adm.locator('button:has-text("Verifikasi")').first().click();
    await adm.waitForSelector('.cd-ok', { timeout: 10000 });
    cek('Dialog verifikasi meminta konfirmasi', /Verifikasi LPJ\?/.test(await adm.textContent('.cd-card')));
    await adm.click('.cd-ok');
    await adm.waitForFunction(() => [...document.querySelectorAll('#umpAdminBody tbody .badge')].some((x) => /Diverifikasi/.test(x.textContent || '')), null, { timeout: 20000 });
    cek('Pop-up berhasil muncul setelah verifikasi admin', /berhasil diverifikasi/i.test(await adm.textContent('#toast')));
    const barisLpj = DB.sheets.Pentasyarufan.slice(1).map((b) => { const h = DB.sheets.Pentasyarufan[0], o = {}; h.forEach((k, i) => o[k] = b[i]); return o; }).filter((r) => /^UMP\s+LPJ\s+INFAK/.test(String(r.section)) && r.keterangan === 'Beli ATK rapat');
    cek('Verifikasi admin menulis 1 baris Pentasyarufan UMP LPJ INFAK (400.000, program Infak Umum, nama kantor)',
      barisLpj.length === 1 && Number(barisLpj[0].jumlah) === 400000 && barisLpj[0].program === 'Penyaluran Infak - Umum' && barisLpj[0].namaPenerima === 'KLL Kota Contoh' && /^BPT\//.test(barisLpj[0].noBukti), barisLpj[0]);

    const statusKl = (await rpc('apiUmpKLHalaman', [kode])).pengajuan[0];
    cek('Status LPJ di halaman KL menjadi diverifikasi', statusKl.status === 'diverifikasi' && statusKl.diverifikasiOleh === 'Super Administrator', { st: statusKl.status, oleh: statusKl.diverifikasiOleh });

    await adm.waitForFunction(() => typeof window.XLSX !== 'undefined', null, { timeout: 20000 });
    const [unduhanXls] = await Promise.all([
      adm.waitForEvent('download', { timeout: 60000 }),
      adm.click('button:has-text("Unduh Data (Excel)")')
    ]);
    const xls = path.join(process.env.LAZ_DATA_LOKAL, 'data.xlsx');
    await unduhanXls.saveAs(xls);
    const bufXls = fs.readFileSync(xls);
    cek('Admin bisa mengunduh data UMP dan LPJ sebagai Excel', bufXls.length > 1000 && /\.xlsx$/.test(unduhanXls.suggestedFilename()), { ukuran: bufXls.length, nama: unduhanXls.suggestedFilename() });
    await ctx2.close();

    cek('Tidak ada galat JavaScript di halaman KL maupun admin', galatHalaman.length === 0, galatHalaman);
  } finally {
    await browser.close();
    srv.close();
  }

  console.log('\n' + ok + ' lulus, ' + gagal + ' gagal.');
  if (gagal) { console.log('JANGAN dideploy: UI UMP & LPJ KL/UL belum benar.\n'); process.exit(1); }
  console.log('\ntest_ump_kl_ui.js  ' + ok + '/' + ok + '  SEMUA LULUS\n');
})().catch((e) => { console.error('GAGAL TOTAL:', (e && e.stack) || e); process.exit(1); });
