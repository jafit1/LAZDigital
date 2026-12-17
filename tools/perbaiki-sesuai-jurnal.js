/* Perbaiki data aplikasi supaya sama dengan jurnal asli, per baris.
 *
 * Alat bantu, BUKAN bagian rangkaian uji (berkas jurnal pemilik tidak ikut
 * repositori). Uji perilakunya ada di tools/test_perbaiki_sesuai_jurnal.js
 * dengan data karangan.
 *
 *   Tanpa --tulis (mode laporan, bawaan):
 *     node tools/perbaiki-sesuai-jurnal.js --backup <folder> --jurnal <xlsx> [...]
 *   Menulis folder hasil (folder asal tidak disentuh):
 *     node tools/perbaiki-sesuai-jurnal.js --backup <folder> --out <folder-baru> \
 *       --jurnal <xlsx> [...] --tulis
 *
 * Kenapa alat ini ada. Pada cadangan 9 Desember 2026, Rekap Bulanan selisih
 * Rp136.133.010 (Penghimpunan) dan Rp27.519.410 (Pentasyarufan) terhadap jurnal.
 * Uang masuk rekap dari sheet sudah persis, jadi selisihnya isi sheetnya:
 *
 *   - 35 baris Penghimpunan dobel senilai Rp136.238.045, 20 baris Pentasyarufan
 *     (tanpa LPJ) senilai Rp12.398.000, dan 1 baris UMP senilai Rp20.000.000.
 *     Polanya sama: transaksi yang sama terimpor dua kali dari versi berkas
 *     jurnal berbeda, tanggalnya bergeser 1-3 hari dan nomor bukti baru, dan
 *     penanda duplikat tidak menangkapnya karena membandingkan tanggal sebagai
 *     string apa adanya.
 *   - 12 baris jurnal senilai Rp105.035 dan 22 baris jurnal senilai
 *     Rp4.878.590 belum masuk aplikasi (sebagian besar jurnal November).
 *
 * Yang dilakukan alat ini, dalam satu aturan yang sama untuk Penghimpunan,
 * Pentasyarufan tanpa LPJ, dan UangMuka:
 *
 *   1. Pasangkan baris aplikasi dengan baris jurnal: nominal sama, tanggal
 *      (hari buku WIB) berjarak paling jauh 4 hari, uraian mirip.
 *   2. Pasangan yang nominalnya beda tetapi tanggal dan uraiannya sama persis
 *      dibetulkan nominalnya ke jurnal.
 *   3. Pasangan unik yang tanggalnya jauh dibetulkan tanggalnya ke jurnal.
 *      Semua pasangan lain yang tanggalnya beda juga diselaraskan ke jurnal.
 *   4. Baris aplikasi tanpa pasangan DIHAPUS, hanya bila tanggalnya di dalam
 *      cakupan jurnal. Baris di luar cakupan (sesudah berkas jurnal terakhir)
 *      dipertahankan dan dilaporkan terpisah. Dengan --jagaHapus, langkah
 *      ini dimatikan: semua baris tanpa pasangan dipertahankan (dipakai
 *      bila jurnal yang tersedia hanya sebagian, mis. hanya bank tanpa
 *      kas, supaya baris kas yang sah tidak ikut terhapus).
 *   5. Baris jurnal tanpa pasangan DISISIPKAN lewat jalur simpan resmi
 *      aplikasi, supaya id dan nomor kwitansi/bukti dibuat oleh mesin yang sama.
 *
 * Baris LPJ (seksi "UMP LPJ ...") tidak disentuh: LPJ adalah
 * pertanggungjawaban untuk fitur lain, dan Rekap Bulanan memang tidak
 * membacanya. Hasil akhir folder berisi per-tabel JSON seperti cadangan zip,
 * gabungan.json, manifest.json, laporan-perbaikan.txt, dan pulihkan.json
 * (bentuk yang diterima menu Pulihkan di Perawatan). Pulihkan hanya boleh
 * dari folder hasil alat ini yang dibuat dari cadangan TERBARU: memulihkan
 * cadangan lama membuang transaksi yang masuk sesudah cadangan itu dibuat.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const AKAR = path.join(__dirname, '..');
const engine = require(path.join(AKAR, 'api', '_engine.js'));
const XLSX = require(path.join(AKAR, 'node_modules', 'xlsx'));

const KOLOM_CADANGAN = {
  Penghimpunan: ['id', 'noKwitansi', 'tanggal', 'jenisDana', 'subJenis', 'pilar', 'program', 'namaDonatur', 'tipeDonatur', 'layananId', 'telepon', 'email', 'alamat', 'jumlah', 'metode', 'rekeningId', 'bank', 'statusBayar', 'atasNama', 'keterangan', 'petugas', 'dibuat', 'fundraising', 'akunKredit'],
  Pentasyarufan: ['id', 'noBukti', 'tanggal', 'ashnaf', 'program', 'sumberDana', 'namaPenerima', 'nik', 'telepon', 'alamat', 'jumlah', 'bentukBantuan', 'metode', 'statusSalur', 'petugas', 'keterangan', 'dibuat', 'fundraising', 'rekeningId', 'bank', 'section'],
  UangMuka: ['id', 'tanggal', 'jenis', 'dana', 'layanan', 'akun', 'rekeningId', 'kasNama', 'nominal', 'keterangan', 'section', 'petugas', 'dibuat'],
  Transfer: ['id', 'tanggal', 'jenis', 'dariAkun', 'dariRekeningId', 'dariKas', 'keAkun', 'keRekeningId', 'keKas', 'nominal', 'keterangan', 'section', 'petugas', 'dibuat'],
  Layanan: ['id', 'tipe', 'kode', 'nama', 'wilayah', 'penanggungJawab', 'telepon', 'aktif', 'dibuat'],
  Rekening: ['id', 'namaBank', 'nomor', 'atasNama', 'fundGroup', 'aktif', 'dibuat'],
  Donatur: ['id', 'nama', 'kategori', 'telepon', 'alamat', 'email', 'dibuat'],
  SaldoAwal: ['id', 'tahun', 'jenis', 'akun', 'rekeningId', 'kasNama', 'dana', 'nominal', 'keterangan', 'dibuat', 'oleh'],
  Settings: ['key', 'value'],
};
/* Tabel yang tidak ikut dimuat/ditulis alat ini: akun dan sesi digantikan
   mesin uji lokal dan memang dilindungi pemulihan aplikasi. */
const TABEL_LEWATI = { Users: 1, Sessions: 1, kv: 1, kv_set: 1, migrasi: 1, cadangan: 1 };

const rp = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');

/* Hari buku WIB. Baris cadangan tersimpan sebagai ISO UTC ("...T17:00:00.000Z"
   untuk tengah malam WIB), baris hasil parse jurnal sebagai tanggal polos UTC
   selnya. Keduanya hari yang sama setelah dinormalkan seperti ini, sama dengan
   _rekapTanggalBuku di mesin dan tanggalJurnal di rekon-bulanan.js. */
function tanggalCadangan(t) {
  const d = t instanceof Date ? t : new Date(String(t));
  if (isNaN(d)) return String(t || '').slice(0, 10);
  return new Date(d.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}
function tanggalJurnal(t) {
  const s = String(t || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return new Date(Date.parse(s + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
}
const hariKe = (s) => Math.round(Date.parse(String(s).slice(0, 10) + 'T00:00:00Z') / 864e5);
const normTeks = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
function tokenTeks(s) { return new Set(normTeks(s).split(' ').filter((w) => w.length > 1)); }
/* Kemiripan uraian memakai kandungan (intersection over the smaller set),
   bukan Jaccard: keterangan aplikasi sering lebih panjang dari jurnalnya
   ("Infak Terikat KLL Sanden Save Our School ..." melawan "Infak Terikat
   KLL Sanden") dan tetap transaksi yang sama. */
function miripUraian(a, b) {
  const A = tokenTeks(a), B = tokenTeks(b);
  if (!A.size || !B.size) return 0;
  let ir = 0;
  A.forEach((w) => { if (B.has(w)) ir++; });
  return ir / Math.min(A.size, B.size);
}
const isLPJ = (r) => /^UMP\s+LPJ\b|^LPJ\s+UMP\b/i.test(String(r.section || '') + ' ' + String(r.program || ''));

/* Pasangkan baris aplikasi dengan baris jurnal. Murni (tanpa mesin), supaya
   bisa diuji langsung. app/jr sudah difilter tahun dan kelompoknya oleh
   pemanggil. Tanggal app dibaca sebagai hari buku cadangan, jr sebagai
   hari buku jurnal. */
function petakanPasangan(app, jr, appDesc, jrDesc, appAmt, jrAmt) {
  const appTgl = app.map((r) => tanggalCadangan(r.tanggal));
  const jrTgl = jr.map((r) => tanggalJurnal(r.tanggal));
  const appD = app.map(appDesc);
  const jrD = jr.map(jrDesc);
  const appA = app.map((r) => Math.round(Number(appAmt(r)) || 0));
  const jrA = jr.map((r) => Math.round(Number(jrAmt(r)) || 0));
  const pakaiApp = new Set();
  const pakaiJr = new Set();
  const pasangan = [];

  function tahap(nama, kandidat) {
    kandidat.sort((a, b) => b.skor - a.skor);
    kandidat.forEach((c) => {
      if (pakaiApp.has(c.i) || pakaiJr.has(c.k)) return;
      pakaiApp.add(c.i);
      pakaiJr.add(c.k);
      pasangan.push(Object.assign({}, c, { tahap: nama }));
    });
  }

  /* Tahap 1: nominal sama, tanggal <= 4 hari, uraian mirip. Jendela 4 hari
     menutup geseran batch impor (terukur 1-3 hari pada jurnal November),
     sedangkan syarat uraian menahan transaksi berulang yang kebetulan
     nominalnya sama. */
  let kand = [];
  for (let i = 0; i < app.length; i++) {
    for (let k = 0; k < jr.length; k++) {
      if (appA[i] !== jrA[k] || !appTgl[i] || !jrTgl[k]) continue;
      const dd = Math.abs(hariKe(appTgl[i]) - hariKe(jrTgl[k]));
      if (dd > 4) continue;
      const s = miripUraian(appD[i], jrD[k]);
      if (s < 0.6) continue;
      kand.push({ i, k, s, dd, skor: s * 100 - dd * 8 + 20 });
    }
  }
  tahap('nominal sama', kand);

  /* Tahap 2: nominal beda, tanggal sama, uraian hampir persis: nominal
     aplikasi yang salah ketik. Ketat (hari yang sama) supaya transaksi
     berulang tidak ikut dibetulkan nominalnya. */
  kand = [];
  for (let i = 0; i < app.length; i++) {
    if (pakaiApp.has(i)) continue;
    for (let k = 0; k < jr.length; k++) {
      if (pakaiJr.has(k) || appA[i] === jrA[k]) continue;
      if (!appTgl[i] || appTgl[i] !== jrTgl[k]) continue;
      const s = miripUraian(appD[i], jrD[k]);
      if (s < 0.85) continue;
      kand.push({ i, k, s, dd: 0, skor: s * 100 });
    }
  }
  tahap('koreksi nominal', kand);

  /* Tahap 3: nominal dan uraian sama persis dan unik di kedua sisi, tanggal
     bisa jauh (terukur satu UMP Imogiri: aplikasi 1 Januari, jurnal
     2 Februari). Keunikan kedua sisi yang menahan tebakan ini.
     DIBATASI 45 hari sejak 16 Desember 2026: tanpa batas, baris infak
     tunai 15 Agustus Rp30.000 (donatur yang sama memberi tiap bulan)
     dipasangkan ke baris jurnal 15 Desember Rp30.000, 122 hari jauh,
     padahal itu dua transaksi berbeda. Akibatnya baris Agustus berubah
     tanggal ke Desember dan baris Desember tidak pernah disisipkan. */
  kand = [];
  const hitungSisa = (amt, dsc, terpakai) => {
    const m = new Map();
    amt.forEach((a, ix) => {
      if (terpakai.has(ix)) return;
      const key = a + '|' + normTeks(dsc[ix]);
      m.set(key, (m.get(key) || 0) + 1);
    });
    return m;
  };
  const mApp = hitungSisa(appA, appD, pakaiApp);
  const mJr = hitungSisa(jrA, jrD, pakaiJr);
  for (let i = 0; i < app.length; i++) {
    if (pakaiApp.has(i)) continue;
    const key = appA[i] + '|' + normTeks(appD[i]);
    if (mApp.get(key) !== 1 || mJr.get(key) !== 1) continue;
    for (let k = 0; k < jr.length; k++) {
      if (pakaiJr.has(k) || jrA[k] + '|' + normTeks(jrD[k]) !== key) continue;
      const ddJauh = Math.abs(hariKe(appTgl[i]) - hariKe(jrTgl[k]));
      if (ddJauh > 45) continue;
      kand.push({ i, k, s: 1, dd: ddJauh, skor: 50 });
    }
  }
  tahap('unik tanggal jauh', kand);

  return {
    pasangan,
    appTgl, jrTgl, appD, jrD, appA, jrA,
    appSisa: app.map((r, i) => i).filter((i) => !pakaiApp.has(i)),
    jrSisa: jr.map((r, k) => k).filter((k) => !pakaiJr.has(k)),
  };
}

function argumen() {
  const a = process.argv.slice(2);
  const hasil = { backup: '', out: '', jurnal: [], tahun: '2026', tulis: false, jagaHapus: false };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--backup') hasil.backup = a[++i] || '';
    else if (a[i] === '--out') hasil.out = a[++i] || '';
    else if (a[i] === '--tahun') hasil.tahun = a[++i] || '2026';
    else if (a[i] === '--tulis') hasil.tulis = true;
    else if (a[i] === '--jagaHapus') hasil.jagaHapus = true;
    else if (a[i] === '--jurnal') { while (a[i + 1] && !a[i + 1].startsWith('--')) hasil.jurnal.push(a[++i]); }
  }
  return hasil;
}

/* Muatan cadangan: satu berkas JSON per tabel berisi array objek. Kepala
   kolom diambil dari manifest.json bila ada (persis seperti zip cadangan),
   kalau tidak dari daftar bawaan. */
function muatCadangan(folder) {
  if (!folder || !fs.existsSync(path.join(folder, 'manifest.json')) && !fs.existsSync(path.join(folder, 'Penghimpunan.json'))) {
    throw new Error('--backup harus menunjuk folder cadangan (ada manifest.json atau Penghimpunan.json).');
  }
  let manifest = null;
  try { manifest = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8')); } catch (e) { manifest = null; }
  const kolomDariManifest = {};
  if (manifest && Array.isArray(manifest.tabel)) {
    manifest.tabel.forEach((t) => { if (t && t.nama && Array.isArray(t.kolom)) kolomDariManifest[t.nama] = t.kolom; });
  }
  const namaTabel = new Set(Object.keys(KOLOM_CADANGAN));
  Object.keys(kolomDariManifest).forEach((n) => namaTabel.add(n));
  fs.readdirSync(folder).forEach((f) => {
    if (/\.json$/i.test(f)) namaTabel.add(f.replace(/\.json$/i, ''));
  });
  const hasil = {};
  namaTabel.forEach((nama) => {
    if (TABEL_LEWATI[nama]) return;
    const f = path.join(folder, nama + '.json');
    if (!fs.existsSync(f)) return;
    let daftar;
    try { daftar = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { throw new Error('Berkas ' + nama + '.json bukan JSON yang sah.'); }
    if (!Array.isArray(daftar)) return;
    const kolom = kolomDariManifest[nama] || KOLOM_CADANGAN[nama] || (daftar.length ? Object.keys(daftar[0]) : []);
    hasil[nama] = { kolom, objek: daftar };
  });
  if (!hasil.Penghimpunan && !hasil.Pentasyarufan && !hasil.UangMuka) {
    throw new Error('Folder cadangan tidak memuat tabel transaksi.');
  }
  return hasil;
}

async function utama() {
  const opt = argumen();
  if (!opt.backup) throw new Error('Sebutkan --backup <folder-cadangan>.');
  if (!opt.jurnal.length) throw new Error('Sebutkan --jurnal <xlsx> [berkas lain ...].');
  if (opt.tulis) {
    if (!opt.out) throw new Error('--tulis wajib disertai --out <folder-baru> supaya cadangan asal tidak tertimpa.');
    if (path.resolve(opt.out) === path.resolve(opt.backup)) throw new Error('--out tidak boleh sama dengan --backup.');
    if (fs.existsSync(opt.out) && fs.readdirSync(opt.out).length) throw new Error('--out sudah ada dan tidak kosong: ' + opt.out);
  }
  const tahun = String(opt.tahun);

  const SANDI = 'PerbaikiJurnal123!';
  process.env.SETUP_ADMIN_PASSWORD = SANDI;
  let DB = (await engine.runRPC({ sheets: {}, props: {} }, 'setup', [], {})).db;
  const rpc = async (fn, args) => {
    const o = await engine.runRPC(DB, fn, args, {});
    DB = o.db;
    return o.result;
  };

  /* Tabel dimuat sebelum login dan Users/Sessions TIDAK ikut (cadangan tidak
     memuat kata sandi; sesi uji harus tetap milik mesin ini). */
  const cadangan = muatCadangan(opt.backup);
  Object.keys(cadangan).forEach((nama) => {
    const { kolom, objek } = cadangan[nama];
    if (!objek.length || !kolom.length) return;
    DB.sheets[nama] = [kolom].concat(objek.map((o) => kolom.map((k) => (o[k] === undefined || o[k] === null ? '' : o[k]))));
  });
  const masuk = await rpc('login', ['superadmin', SANDI]);
  const TOKEN = masuk.token;

  const barisObjek = (nama) => {
    const t = DB.sheets[nama] || [];
    if (!t.length) return [];
    const h = t[0];
    return t.slice(1).map((x) => {
      const o = {};
      h.forEach((k, i) => { o[k] = x[i]; });
      return o;
    });
  };

  /* Jurnal diurai dengan mesin yang sama dengan impor biasa. */
  const jHim = [], jSal = [], jUmp = [];
  for (const berkas of opt.jurnal) {
    if (!fs.existsSync(berkas)) throw new Error('Berkas jurnal tidak ditemukan: ' + berkas);
    const wb = XLSX.readFile(berkas, { cellDates: true });
    for (const sn of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '', raw: true });
      if (!rows.length) continue;
      let res;
      try { res = await rpc('apiParseImportText', [TOKEN, tsvBersih(rows), 'himpun', {}]); }
      catch (e) { console.log('  lewati', path.basename(berkas), sn, '-', e.message); continue; }
      if (!res || !res.isJurnal) continue;
      (res.himpunValid || []).forEach((r) => jHim.push(r));
      (res.salurValid || []).forEach((r) => jSal.push(r));
      (res.umpValid || []).forEach((r) => jUmp.push(r));
    }
  }
  function tsvBersih(rows) {
    return rows.map((r) => r.map((c) => {
      if (c === null || c === undefined) return '';
      if (c instanceof Date) return c.toISOString().slice(0, 10);
      return String(c).replace(/\t/g, ' ');
    }).join('\t')).filter((x) => x.trim() !== '').join('\n');
  }

  const H = barisObjek('Penghimpunan');
  const S = barisObjek('Pentasyarufan');
  const U = barisObjek('UangMuka');
  const dlmTahun = (r, tglBuku) => tglBuku(r.tanggal).slice(0, 4) === tahun;

  const GRUP = [
    {
      kunci: 'himpun', tabel: 'Penghimpunan', label: 'Penghimpunan',
      app: H.filter((r) => dlmTahun(r, tanggalCadangan)),
      jr: jHim.filter((r) => dlmTahun(r, tanggalJurnal)),
      appDesc: (r) => [r.keterangan, r.namaDonatur].join(' '),
      jrDesc: (r) => [r.keterangan, r.namaDonatur].join(' '),
      appAmt: (r) => r.jumlah, jrAmt: (r) => r.jumlah,
      apiHapus: 'apiDeletePenghimpunan', apiSimpan: 'apiSavePenghimpunan', sisip: 'himpun',
      bukti: (r) => r.noKwitansi || r.id || '',
    },
    {
      kunci: 'salur', tabel: 'Pentasyarufan', label: 'Pentasyarufan tanpa LPJ',
      app: S.filter((r) => dlmTahun(r, tanggalCadangan) && !isLPJ(r)),
      jr: jSal.filter((r) => dlmTahun(r, tanggalJurnal) && !isLPJ(r)),
      appDesc: (r) => [r.keterangan, r.namaPenerima, r.section].join(' '),
      jrDesc: (r) => [r.keterangan, r.namaPenerima, r.section].join(' '),
      appAmt: (r) => r.jumlah, jrAmt: (r) => r.jumlah,
      apiHapus: 'apiDeletePentasyarufan', apiSimpan: 'apiSavePentasyarufan', sisip: 'salur',
      bukti: (r) => r.noBukti || r.id || '',
    },
    {
      kunci: 'ump', tabel: 'UangMuka', label: 'UangMuka',
      app: U.filter((r) => dlmTahun(r, tanggalCadangan)),
      jr: jUmp.filter((r) => dlmTahun(r, tanggalJurnal)),
      appDesc: (r) => [r.keterangan, r.section].join(' '),
      jrDesc: (r) => [r.keterangan, r.section].join(' '),
      appAmt: (r) => r.nominal, jrAmt: (r) => r.nominal,
      apiHapus: 'apiDeleteUangMuka', apiSimpan: null, sisip: 'ump',
      bukti: (r) => r.id || '',
    },
  ];

  const rencana = [];
  const barisLaporan = [];
  const catat = (s) => { barisLaporan.push(s); console.log(s); };

  catat('PERBAIKI SESUAI JURNAL ' + tahun + (opt.tulis ? ' (MENULIS)' : ' (mode laporan, tidak ada yang diubah)'));
  catat('Cadangan : ' + opt.backup);
  catat('Jurnal   : ' + opt.jurnal.map((f) => path.basename(f)).join(', '));
  const lpjApp = S.filter((r) => dlmTahun(r, tanggalCadangan) && isLPJ(r)).length;
  catat('Baris LPJ tahun ' + tahun + ' di aplikasi: ' + lpjApp + ' (tidak disentuh).');

  for (const grp of GRUP) {
    if (!grp.jr.length) {
      catat('\n' + grp.label + ': jurnal kosong untuk tahun ini, kelompok dilewati.');
      rencana.push(Object.assign({}, grp, { hasil: null }));
      continue;
    }
    const hasil = petakanPasangan(grp.app, grp.jr, grp.appDesc, grp.jrDesc, grp.appAmt, grp.jrAmt);
    const tglJrSemua = hasil.jrTgl.filter(Boolean).sort();
    const cakupanDari = tglJrSemua[0];
    const cakupanSampai = tglJrSemua[tglJrSemua.length - 1];

    let hapusIdx = [];
    let dipertahankanIdx = [];
    let jagaIdx = [];
    hasil.appSisa.forEach((i) => {
      const t = hasil.appTgl[i];
      if (t && t >= cakupanDari && t <= cakupanSampai) {
        /* --jagaHapus: jurnal yang tersedia hanya sebagian (mis. hanya
           bank, tanpa kas). Baris tanpa pasangan jurnal di dalam
           cakupan BUKAN otomatis hantu: baris kas yang sah akan ikut
           terhapus. Pertahankan semuanya; sisipan/koreksi tetap jalan.
           Penghapusan karena koreksi nominal UMP (hapus+sisip) di bawah
           tidak ikut dijaga karena itu satu transaksi yang sama. */
        if (opt.jagaHapus) jagaIdx.push(i);
        else hapusIdx.push(i);
      }
      else dipertahankanIdx.push(i);
    });
    let sisipIdx = hasil.jrSisa.slice();
    const betNom = [];
    const betTgl = [];
    hasil.pasangan.forEach((c) => {
      if (c.tahap === 'koreksi nominal') {
        if (grp.apiSimpan) betNom.push(c);
        else { hapusIdx.push(c.i); sisipIdx.push(c.k); }
      } else if (c.dd > 0) betTgl.push(c);
    });

    const total = (arr, amt) => arr.reduce((s2, r) => s2 + (Math.round(Number(amt(r)) || 0)), 0);
    catat('\n' + grp.label + ': aplikasi ' + grp.app.length + ' baris, jurnal ' + grp.jr.length +
      ' baris, terpasang ' + hasil.pasangan.length +
      ' (cakupan jurnal ' + cakupanDari + ' s.d. ' + cakupanSampai + ')');
    catat('  BETUL-NOMINAL ' + betNom.length + ' baris');
    betNom.forEach((c) => catat('    ' + hasil.appTgl[c.i] + '  ' + rp(hasil.appA[c.i]) + ' -> ' + rp(hasil.jrA[c.k]) + '  ' + grp.bukti(grp.app[c.i]) + '  ' + String(hasil.appD[c.i]).slice(0, 55)));
    if (grp.kunci === 'ump' && hasil.pasangan.some((c) => c.tahap === 'koreksi nominal')) {
      catat('    (nominal UMP dibetulkan dengan hapus + sisip ulang)');
    }
    catat('  BETUL-TANGGAL ' + betTgl.length + ' baris');
    betTgl.slice(0, 15).forEach((c) => catat('    ' + hasil.appTgl[c.i] + ' -> ' + hasil.jrTgl[c.k] + '  ' + rp(hasil.jrA[c.k]) + '  ' + String(hasil.appD[c.i]).slice(0, 50)));
    if (betTgl.length > 15) catat('    ... dan ' + (betTgl.length - 15) + ' baris lain (lengkap di laporan berkas)');
    catat('  HAPUS ' + hapusIdx.length + ' baris, ' + rp(hapusIdx.reduce((s2, i) => s2 + hasil.appA[i], 0)));
    hapusIdx.slice().sort((a2, b2) => hasil.appA[b2] - hasil.appA[a2]).forEach((i) => catat('    ' + hasil.appTgl[i] + '  ' + rp(hasil.appA[i]).padStart(14) + '  ' + grp.bukti(grp.app[i]) + '  ' + String(hasil.appD[i]).slice(0, 58)));
    if (jagaIdx.length) catat('  JAGA-HAPUS ' + jagaIdx.length + ' baris, ' + rp(jagaIdx.reduce((s2, i) => s2 + hasil.appA[i], 0)) + ' dipertahankan walau tanpa pasangan jurnal (mode --jagaHapus)');
    catat('  TAMBAH ' + sisipIdx.length + ' baris, ' + rp(sisipIdx.reduce((s2, k) => s2 + hasil.jrA[k], 0)));
    sisipIdx.slice().sort((a2, b2) => hasil.jrA[b2] - hasil.jrA[a2]).forEach((k) => catat('    ' + hasil.jrTgl[k] + '  ' + rp(hasil.jrA[k]).padStart(14) + '  ' + String(hasil.jrD[k]).slice(0, 58)));
    catat('  DIPERTAHANKAN di luar cakupan jurnal: ' + dipertahankanIdx.length + ' baris, ' +
      rp(dipertahankanIdx.reduce((s2, i) => s2 + hasil.appA[i], 0)));
    dipertahankanIdx.forEach((i) => catat('    ' + hasil.appTgl[i] + '  ' + rp(hasil.appA[i]).padStart(14) + '  ' + String(hasil.appD[i]).slice(0, 58)));

    rencana.push(Object.assign({}, grp, { hasil, hapusIdx, sisipIdx, betNom, betTgl, dipertahankanIdx, jagaIdx }));
  }

  if (!opt.tulis) {
    catat('\nMode laporan selesai. Untuk menulis hasil, jalankan lagi dengan --out <folder-baru> --tulis.');
    return;
  }

  /* ---------------- Eksekusi ---------------- */
  catat('\nMENULIS KE ' + opt.out + ' ...');
  for (const rec of rencana) {
    if (!rec.hasil) continue;
    const { hasil } = rec;
    // 1. Betul nominal (Penghimpunan/Pentasyarufan lewat simpan resmi).
    for (const c of rec.betNom) {
      const baris = rec.app[c.i];
      await rpc(rec.apiSimpan, [TOKEN, { id: baris.id, jumlah: hasil.jrA[c.k], tanggal: hasil.jrTgl[c.k] }]);
    }
    // 2. Betul tanggal massal lewat penyelarasan jurnal resmi.
    if (rec.betTgl.length) {
      const daftar = rec.betTgl.map((c) => ({ tabel: rec.tabel, id: rec.app[c.i].id, kolom: { tanggal: hasil.jrTgl[c.k] } }));
      for (let i = 0; i < daftar.length; i += 1000) {
        await rpc('apiSelaraskanJurnal', [TOKEN, daftar.slice(i, i + 1000)]);
      }
    }
    // 3. Hapus baris tanpa pasangan di dalam cakupan.
    for (const i of rec.hapusIdx) {
      await rpc(rec.apiHapus, [TOKEN, rec.app[i].id]);
    }
    // 4. Sisipkan baris jurnal yang belum ada.
    if (rec.sisipIdx.length) {
      const bersih = rec.sisipIdx.map((k) => {
        const o = {};
        Object.keys(rec.jr[k]).forEach((key) => {
          if (['_baris', '_file', 'isDuplicate', '_frUpdateId', '_frLama', '_frBerubah', 'tglBeda', 'bedaDana', 'akunDikenal', 'id', 'noKwitansi', 'noBukti', 'petugas', 'dibuat'].indexOf(key) >= 0) return;
          o[key] = rec.jr[k][key];
        });
        o.tanggal = hasil.jrTgl[k];
        return o;
      });
      let masukCount = 0;
      const ditolakGabung = [];
      for (let i = 0; i < bersih.length; i += 400) {
        const res = await rpc('apiSaveImportedData', [TOKEN, bersih.slice(i, i + 400), rec.sisip]);
        masukCount += Number(res.count) || 0;
        (res.ditolak || []).forEach((x) => ditolakGabung.push(x));
      }
      catat('  ' + rec.label + ': disisipkan ' + masukCount + ' baris');
      if (ditolakGabung.length) {
        throw new Error('Sisipan ' + rec.label + ' ditolak ' + ditolakGabung.length + ' baris (pertama: ' +
          JSON.stringify(ditolakGabung[0]) + '). Tidak ada berkas ditulis; periksa saldo/kantornya lalu jalankan ulang.');
      }
      if (masukCount !== bersih.length) {
        throw new Error('Sisipan ' + rec.label + ': diminta ' + bersih.length + ', masuk ' + masukCount + '. Tidak ada berkas ditulis.');
      }
    }
  }

  /* ---------------- Verifikasi sebelum menulis berkas ---------------- */
  catat('\nVERIFIKASI (total per bulan sesudah perbaikan lawan jurnal):');
  let gagalVerif = false;
  const verifGrup = {
    himpun: { tabel: 'Penghimpunan', amt: (r) => r.jumlah, saring: () => true },
    salur: { tabel: 'Pentasyarufan', amt: (r) => r.jumlah, saring: (r) => !isLPJ(r) },
    ump: { tabel: 'UangMuka', amt: (r) => (r.jenis === 'kembali' ? -1 : 1) * (Number(r.nominal) || 0), saring: () => true },
  };
  for (const rec of rencana) {
    if (!rec.hasil) continue;
    const v = verifGrup[rec.kunci];
    // Total jurnal dengan tanda yang sama: untuk UMP, pengembalian negatif.
    const perBulanJr = Array(12).fill(0);
    rec.jr.forEach((r, k) => {
      const m = Number(rec.hasil.jrTgl[k].slice(5, 7)) - 1;
      perBulanJr[m] += rec.kunci === 'ump'
        ? (r.jenis === 'kembali' ? -1 : 1) * (Math.round(Number(rec.jrAmt(r)) || 0))
        : Math.round(Number(rec.jrAmt(r)) || 0);
    });
    const perBulanApp = Array(12).fill(0);
    const dipertahankanPerBulan = Array(12).fill(0);
    const idxDipertahankan = new Set((rec.dipertahankanIdx || []).concat(rec.jagaIdx || []).map((i) => rec.app[i].id));
    barisObjek(rec.tabel).forEach((r) => {
      if (!v.saring(r)) return;
      const t = tanggalCadangan(r.tanggal);
      if (t.slice(0, 4) !== tahun) return;
      const m = Number(t.slice(5, 7)) - 1;
      if (idxDipertahankan.has(r.id)) dipertahankanPerBulan[m] += Math.round(Number(v.amt(r)) || 0);
      else perBulanApp[m] += Math.round(Number(v.amt(r)) || 0);
    });
    const beda = perBulanApp.map((x, i) => x - perBulanJr[i]);
    const adaBeda = beda.some((x) => x !== 0);
    if (adaBeda) gagalVerif = true;
    catat('  ' + rec.label + ': ' + (adaBeda ? 'SELISIH ' + beda.map((x, i) => x ? ('B' + (i + 1) + '=' + rp(x)) : null).filter(Boolean).join(', ') : 'sama persis dengan jurnal') +
      (rec.dipertahankanIdx.length ? ' (di luar itu ada ' + rec.dipertahankanIdx.length + ' baris dipertahankan di luar cakupan jurnal)' : ''));
  }
  if (gagalVerif) throw new Error('Verifikasi gagal: hasil perbaikan belum sama dengan jurnal, berkas tidak ditulis.');

  /* ---------------- Tulis folder hasil ---------------- */
  fs.mkdirSync(opt.out, { recursive: true });
  const tabelEkspor = [];
  Object.keys(cadangan).forEach((nama) => {
    const t = DB.sheets[nama];
    if (!t || !t.length) { tabelEkspor.push(nama); return; }
    const h = t[0];
    const objek = t.slice(1).map((x) => {
      const o = {};
      h.forEach((k, i) => { o[k] = (x[i] === undefined || x[i] === null) ? '' : x[i]; });
      return o;
    });
    fs.writeFileSync(path.join(opt.out, nama + '.json'), JSON.stringify(objek));
    tabelEkspor.push(nama);
  });
  const gabungan = {};
  tabelEkspor.forEach((nama) => {
    gabungan[nama] = JSON.parse(fs.readFileSync(path.join(opt.out, nama + '.json'), 'utf8'));
  });
  fs.writeFileSync(path.join(opt.out, 'gabungan.json'), JSON.stringify(gabungan));
  const manifest = {
    dibuat: new Date().toISOString(),
    jumlahTabel: tabelEkspor.length,
    tabel: tabelEkspor.map((nama) => ({
      nama,
      baris: gabungan[nama].length,
      kolom: (DB.sheets[nama] || [[]])[0],
    })),
    diperbaikiDari: opt.backup,
    catatan: 'Hasil perbaiki-sesuai-jurnal terhadap jurnal ' + opt.jurnal.map((f) => path.basename(f)).join(', '),
  };
  fs.writeFileSync(path.join(opt.out, 'manifest.json'), JSON.stringify(manifest, null, 1));
  const sheetsPulihkan = {};
  tabelEkspor.forEach((nama) => { sheetsPulihkan[nama] = (DB.sheets[nama] || []).map((r) => (r || []).slice()); });
  fs.writeFileSync(path.join(opt.out, 'pulihkan.json'), JSON.stringify({
    versi: 1, dibuat: new Date().toISOString(), oleh: 'perbaiki-sesuai-jurnal', sheets: sheetsPulihkan, props: {},
  }));
  catat('\nSELESAI. Folder hasil: ' + opt.out);
  catat('Untuk memasang ke aplikasi: ambil cadangan TERBARU dari aplikasi, jalankan alat ini atas cadangan itu,');
  catat('lalu pulihkan pulihkan.json dari folder hasil lewat Perawatan > Pulihkan dari berkas .json.');
  fs.writeFileSync(path.join(opt.out, 'laporan-perbaikan.txt'), barisLaporan.join('\n') + '\n');
}

if (require.main === module) {
  utama().catch((e) => { console.error('GAGAL:', e.stack || e.message); process.exit(1); });
}

module.exports = { petakanPasangan, tanggalCadangan, tanggalJurnal, miripUraian, isLPJ };
