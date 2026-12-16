/* Pasang sheet Analisa sebagai angka yang ditampilkan di Saldo Akhir
 * KL/ULL, tanpa terhubung ke inputan web.
 *
 *   node tools/pasang-analisa.js --backup <folder-data> --analisa <xlsx> --out <folder-baru>
 *
 * Keputusan pemilik 16 Desember 2026: tampilan Saldo Akhir KL/ULL
 * mengikuti sheet Analisa berkas "[2025] DATA-transaksi.xlsx" persis,
 * dan tidak dihitung dari transaksi web. Alat ini:
 *   1. membaca sheet Analisa (per kantor alias x pos dana),
 *   2. menyimpan barisnya sebagai saldoFinalAnalisa:<tahun> lewat
 *      apiSimpanSaldoFinalAnalisa resmi,
 *   3. MENGHAPUS saldoFinalBatas:<tahun> supaya delta transaksi
 *      sesudah batas tidak pernah ditambahkan (tampilan beku),
 *   4. menyamakan saldoAwalAnalisa:<tahun> (pembuka per kantor/pos)
 *      dengan kolom Saldo Kas Awal sheet yang sama,
 *   5. memverifikasi lewat apiSaldoKantorRinci/apiSaldoDaerahRinci
 *      bahwa total akhir per kantor sama persis dengan sheet,
 *   6. menulis folder hasil seperti perbaiki-sesuai-jurnal
 *      (pulihkan.json siap lewat Perawatan > Pulihkan).
 *
 * Sheet Analisa memang pengecualian yang disadari pemilik: angkanya
 * tidak diturunkan dari inputan web 2026, jadi perubahan transaksi
 * web tidak akan menggeser tampilan saldo akhir. Menghapus lampiran
 * final lewat apiHapusSaldoFinalAnalisa mengembalikan tampilan ke
 * mesin transaksi.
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
const TABEL_LEWATI = { Users: 1, Sessions: 1, kv: 1, kv_set: 1, migrasi: 1, cadangan: 1 };
const rp = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');

/* Nama tampil dari alias sheet, sama dengan _namaSaldoFinal di mesin. */
function namaDariAlias(alias) {
  const a = String(alias || '').trim();
  const peta = { 'DAERAH_Bantul': 'DAERAH Bantul', 'ULL_MTs_Kasihan': 'ULL MTs Muhammadiyah Kasihan' };
  return peta[a] || a.replace(/_/g, ' ');
}

function muatCadangan(folder) {
  if (!folder || (!fs.existsSync(path.join(folder, 'manifest.json')) && !fs.existsSync(path.join(folder, 'Penghimpunan.json')))) {
    throw new Error('--backup harus menunjuk folder data (ada manifest.json atau Penghimpunan.json).');
  }
  let manifest = null;
  try { manifest = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8')); } catch (e) { manifest = null; }
  const kolomDariManifest = {};
  if (manifest && Array.isArray(manifest.tabel)) {
    manifest.tabel.forEach((t) => { if (t && t.nama && Array.isArray(t.kolom)) kolomDariManifest[t.nama] = t.kolom; });
  }
  const namaTabel = new Set(Object.keys(KOLOM_CADANGAN));
  Object.keys(kolomDariManifest).forEach((n) => namaTabel.add(n));
  fs.readdirSync(folder).forEach((f) => { if (/\.json$/i.test(f)) namaTabel.add(f.replace(/\.json$/i, '')); });
  const hasil = {};
  namaTabel.forEach((nama) => {
    if (TABEL_LEWATI[nama]) return;
    const f = path.join(folder, nama + '.json');
    if (!fs.existsSync(f)) return;
    const daftar = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (!Array.isArray(daftar)) return;
    hasil[nama] = { kolom: kolomDariManifest[nama] || KOLOM_CADANGAN[nama] || (daftar.length ? Object.keys(daftar[0]) : []), objek: daftar };
  });
  return hasil;
}

function bacaAnalisa(berkas) {
  if (!fs.existsSync(berkas)) throw new Error('Berkas Analisa tidak ditemukan: ' + berkas);
  const wb = XLSX.readFile(berkas, { cellDates: true });
  if (!wb.Sheets['Analisa']) throw new Error('Sheet Analisa tidak ada di ' + berkas + ' (yang ada: ' + wb.SheetNames.join(', ') + ').');
  const rows = XLSX.utils.sheet_to_json(wb.Sheets['Analisa'], { header: 1, defval: null, raw: true });
  const baris = [];
  rows.slice(2).forEach((r) => {
    if (!r || !r[2] || !r[3]) return;
    baris.push({
      alias: String(r[2]).trim(), dana: String(r[3]).trim(),
      umkAwal: Number(r[4]) || 0, awal: Number(r[5]) || 0,
      himpun: Number(r[6]) || 0, amil: Number(r[7]) || 0, salur: Number(r[8]) || 0,
      umkAkhir: Number(r[9]) || 0, akhir: Number(r[10]) || 0,
    });
  });
  if (!baris.length) throw new Error('Sheet Analisa kosong setelah baris kepala.');
  return baris;
}

function argumen() {
  const a = process.argv.slice(2);
  const hasil = { tahun: '2026' };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--backup') hasilInduk(hasil, 'backup', a[++i]);
    else if (a[i] === '--analisa') hasilInduk(hasil, 'analisa', a[++i]);
    else if (a[i] === '--out') hasilInduk(hasil, 'out', a[++i]);
    else if (a[i] === '--tahun') hasilInduk(hasil, 'tahun', a[++i]);
  }
  function hasilInduk(o, k, v) { o[k] = v; }
  return hasil;
}

async function utama() {
  const opt = argumen();
  if (!opt.backup) throw new Error('Sebutkan --backup <folder-data>.');
  if (!opt.analisa) throw new Error('Sebutkan --analisa <xlsx>.');
  if (!opt.out) throw new Error('Sebutkan --out <folder-baru>.');
  if (path.resolve(opt.out) === path.resolve(opt.backup)) throw new Error('--out tidak boleh sama dengan --backup.');
  if (fs.existsSync(opt.out) && fs.readdirSync(opt.out).length) throw new Error('--out sudah ada dan tidak kosong: ' + opt.out);
  const tahun = String(opt.tahun || '2026');
  if (!/^\d{4}$/.test(tahun)) throw new Error('--tahun tidak sah: ' + tahun);

  const SANDI = 'PasangAnalisa123!';
  process.env.SETUP_ADMIN_PASSWORD = SANDI;
  let DB = (await engine.runRPC({ sheets: {}, props: {} }, 'setup', [], {})).db;
  const rpc = async (fn, args) => { const o = await engine.runRPC(DB, fn, args, {}); DB = o.db; return o.result; };
  const cadangan = muatCadangan(opt.backup);
  Object.keys(cadangan).forEach((nama) => {
    const { kolom, objek } = cadangan[nama];
    if (!objek.length || !kolom.length) return;
    DB.sheets[nama] = [kolom].concat(objek.map((o) => kolom.map((k) => (o[k] === undefined || o[k] === null ? '' : o[k]))));
  });
  const TOKEN = (await rpc('login', ['superadmin', SANDI])).token;

  const barisFinal = bacaAnalisa(opt.analisa);
  const totalSheet = barisFinal.reduce((s, r) => s + r.akhir, 0);
  console.log('PASANG ANALISA ' + tahun + ': ' + barisFinal.length + ' baris pos, total Saldo Kas Akhir ' + rp(totalSheet));

  /* Keseimbangan tiap baris di sheet sendiri, rumus yang sama dengan
     field seimbang mesin. Dilaporkan, tidak menggagalkan pemasangan:
     angka sheet dipertahankan apa adanya sesuai keputusan pemilik. */
  const perAliasAmil = {};
  barisFinal.forEach((r) => { perAliasAmil[r.alias] = (perAliasAmil[r.alias] || 0) + r.amil; });
  let tidakBalance = 0;
  barisFinal.forEach((r) => {
    const asli = r.awal + r.himpun - r.amil - r.salur - (r.umkAkhir - r.umkAwal) + (r.dana === 'Amil' ? perAliasAmil[r.alias] : 0);
    if (Math.abs(r.akhir - asli) >= 1) tidakBalance++;
  });
  console.log('  baris sheet tidak balance sendiri: ' + tidakBalance + ' (dipertahankan apa adanya)');

  const simpan = await rpc('apiSimpanSaldoFinalAnalisa', [TOKEN, tahun, barisFinal, '']);
  console.log('  tersimpan: ' + simpan.baris + ' baris, total ' + rp(simpan.total));

  /* Hapus batas final lama: tanpa batas, delta transaksi web tidak
     pernah ditambahkan dan tampilan beku mengikuti sheet. */
  const kunciBatas = 'saldoFinalBatas:' + tahun;
  if (DB.sheets.Settings && DB.sheets.Settings.length) {
    const h = DB.sheets.Settings[0];
    const ki = h.indexOf('key');
    DB.sheets.Settings = DB.sheets.Settings.filter((r, i) => i === 0 || String(r[ki]) !== kunciBatas);
  }
  console.log('  batas final dihapus: tampilan tidak terhubung ke inputan web');

  /* Pembuka per kantor/pos disamakan dengan Saldo Kas Akhir sheet:
     saldo awal 2026 adalah saldo akhir 2025. Inilah arti
     saldoAwalAnalisa sejak awal; kolom Saldo Kas Awal sheet adalah
     pembuka 2025 dan tidak dipakai di sini. */
  const perPos = new Map();
  barisFinal.forEach((r) => {
    const nama = namaDariAlias(r.alias);
    const k = nama + '|' + r.dana;
    perPos.set(k, { nama, dana: r.dana, nominal: (perPos.get(k) || { nominal: 0 }).nominal + r.akhir });
  });
  const pembuka = [...perPos.values()].filter((x) => x.nominal);
  const simpanAwal = await rpc('apiSimpanSaldoAwalAnalisa', [TOKEN, tahun, pembuka]);
  console.log('  pembuka disamakan: ' + simpanAwal.jumlah + ' pos, total ' + rp(simpanAwal.total));

  /* Verifikasi tampilan akhir per kantor sama persis dengan sheet. */
  const perKantorSheet = new Map();
  barisFinal.forEach((r) => {
    const nama = namaDariAlias(r.alias);
    perKantorSheet.set(nama, (perKantorSheet.get(nama) || 0) + r.akhir);
  });
  const daftarTampil = []
    .concat((await rpc('apiSaldoDaerahRinci', [TOKEN, tahun + '-12-31'])).daftar || [])
    .concat((await rpc('apiSaldoKantorRinci', [TOKEN, tahun + '-12-31', 'kll'])).daftar || [])
    .concat((await rpc('apiSaldoKantorRinci', [TOKEN, tahun + '-12-31', 'ull'])).daftar || []);
  let gagalVerif = false;
  daftarTampil.forEach((k) => {
    const sheet = perKantorSheet.get(k.nama);
    if (sheet === undefined) { console.log('  LEBIH: ' + k.nama + ' tampil ' + rp(k.total) + ' tetapi tidak ada di sheet'); gagalVerif = true; return; }
    if (Math.abs(k.total - sheet) > 1) { console.log('  BEDA: ' + k.nama + ' tampil ' + rp(k.total) + ' lawan sheet ' + rp(sheet)); gagalVerif = true; }
  });
  perKantorSheet.forEach((v, nama) => {
    if (!daftarTampil.some((k) => k.nama === nama)) { console.log('  HILANG: ' + nama + ' di sheet ' + rp(v) + ' tetapi tidak tampil'); gagalVerif = true; }
  });
  if (gagalVerif) throw new Error('Verifikasi gagal: tampilan belum sama persis dengan sheet Analisa. Tidak ada berkas ditulis.');

  /* Tulis folder hasil seperti perbaiki-sesuai-jurnal. */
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
  tabelEkspor.forEach((nama) => { gabungan[nama] = JSON.parse(fs.readFileSync(path.join(opt.out, nama + '.json'), 'utf8')); });
  fs.writeFileSync(path.join(opt.out, 'gabungan.json'), JSON.stringify(gabungan));
  fs.writeFileSync(path.join(opt.out, 'manifest.json'), JSON.stringify({
    dibuat: new Date().toISOString(),
    jumlahTabel: tabelEkspor.length,
    tabel: tabelEkspor.map((nama) => ({ nama, baris: gabungan[nama].length, kolom: (DB.sheets[nama] || [[]])[0] })),
    diperbaikiDari: opt.backup,
    catatan: 'Lampiran saldo final diganti dari sheet Analisa ' + path.basename(opt.analisa) + '; batas final dihapus sehingga tampilan tidak terhubung ke inputan web.',
  }, null, 1));
  const sheetsPulihkan = {};
  tabelEkspor.forEach((nama) => { sheetsPulihkan[nama] = (DB.sheets[nama] || []).map((r) => (r || []).slice()); });
  fs.writeFileSync(path.join(opt.out, 'pulihkan.json'), JSON.stringify({
    versi: 1, dibuat: new Date().toISOString(), oleh: 'pasang-analisa', sheets: sheetsPulihkan, props: {},
  }));
  fs.writeFileSync(path.join(opt.out, 'laporan-pasangan.txt'),
    'Saldo akhir tampil = sheet Analisa ' + path.basename(opt.analisa) + ' (' + barisFinal.length + ' baris pos, total ' + rp(totalSheet) + ').\n' +
    'Batas final dihapus: transaksi web sesudah pemasangan tidak mengubah tampilan saldo akhir KL/ULL.\n' +
    'Pembuka disamakan dengan Saldo Kas Akhir sheet (' + pembuka.length + ' pos, total ' + rp(simpanAwal.total) + ').\n');
  console.log('\nSELESAI. Folder hasil: ' + opt.out);
  console.log('Verifikasi tampilan: semua kantor sama persis dengan sheet Analisa.');
  console.log('Untuk memasang ke aplikasi: pulihkan pulihkan.json dari folder hasil lewat Perawatan > Pulihkan dari berkas .json.');
}

if (require.main === module) {
  utama().catch((e) => { console.error('GAGAL:', e.stack || e.message); process.exit(1); });
}
module.exports = { bacaAnalisa, namaDariAlias };
