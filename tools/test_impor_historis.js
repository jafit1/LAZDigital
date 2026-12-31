/* Uji jalur impor historis apiSaveImportedData (opsi { historis:true }).
 * Pagar biasa harus tetap utuh: sidik anti-dobel dan gerbang saldo UMP tetap
 * menolak. Jalur historis hanya membuka keduanya lewat izin settings.edit,
 * dibatasi HISTORIS_MAKS baris, dan tercatat di audit.
 * Jalankan: node tools/test_impor_historis.js
 */
'use strict';
process.env.TZ = 'Asia/Jakarta';
const engine = require('../api/_engine.js');
const skema = require('../lib/laz-skema.js');

let ok = 0, gagal = 0;
function cek(n, syarat, info) {
  if (syarat) { ok++; console.log('  OK   |', n); }
  else { gagal++; console.log('  GAGAL|', n, info !== undefined ? '-> ' + JSON.stringify(info).slice(0, 400) : ''); }
}

const SANDI = 'Admin12345';
const HARI_INI = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const TAHUN = HARI_INI.slice(0, 4);
let DB = null;

async function call(fn, args) {
  const o = await engine.runRPC(DB, fn, args, { ip: '127.0.0.1', ua: 'uji' });
  DB = o.db;
  return o.result;
}
const semua = (tabel) => DB.sheets[tabel].slice(1);
const baca = (tabel) => semua(tabel).map((row) => {
  const h = DB.sheets[tabel][0]; const o = {}; h.forEach((k, i) => { o[k] = row[i]; }); return o;
});

const umpRow = (nominal, ket) => ({
  tanggal: HARI_INI, jenis: 'keluar', dana: 'Amil', layanan: 'KLL Pandak Barat',
  nominal: nominal, akun: 'Kas Infak', keterangan: ket,
});
const trfRow = () => ({
  tanggal: HARI_INI, jenis: 'mutasi', dariAkun: 'BSI 7591001188', keAkun: 'Bank BDW 1240201549',
  nominal: 50000000, keterangan: 'Pemindah Bukuan Saldo Infak Kemanusiaan',
});

(async () => {
  const s = {};
  for (const n of skema.NAMA_TABEL) s[n] = [];
  process.env.SETUP_ADMIN_PASSWORD = SANDI;
  DB = (await engine.runRPC({ sheets: s, props: {} }, 'setup', [], {})).db;
  const SU = (await call('login', ['superadmin', SANDI])).token;
  await call('apiSaveLayanan', [SU, { kode: 'PDKB', nama: 'Pandak Barat', tipe: 'KLL' }]);

  console.log('\n=== A. PAGAR BIASA TETAP UTUH ===');
  let r = await call('apiSaveImportedData', [SU, [umpRow(1500000, 'uang muka operasional')], 'ump']);
  cek('impor biasa: baris pertama masuk (hanya peringatan saldo)', r.count === 1 && r.ditolak.length === 0, r);

  r = await call('apiSaveImportedData', [SU, [umpRow(1500000, 'uang muka operasional')], 'ump']);
  cek('impor biasa: baris kembar tetap dilewati', r.count === 0 && r.dilewati === 1, r);

  r = await call('apiSaveImportedData', [SU, [umpRow(500000, 'tarikan kedua')], 'ump']);
  cek('impor biasa: gerbang saldo tetap menolak kantor minus', r.count === 0 && r.ditolak.length === 1, r);
  cek('impor biasa: tidak ada baris tersimpan dari penolakan', semua('UangMuka').length === 1, semua('UangMuka').length);

  console.log('\n=== B. JALUR HISTORIS MEMBUKA DUA PAGAR ITU ===');
  r = await call('apiSaveImportedData', [SU, [umpRow(1500000, 'uang muka operasional')], 'ump',
    { historis: true, alasan: 'baris kembar sesuai rekening koran' }]);
  cek('historis: baris kembar masuk, tidak dilewati', r.count === 1 && r.dilewati === 0 && r.historis === true, r);
  cek('historis: penolakan gerbang dicatat sebagai peringatan berpenanda',
    r.ditolak.length === 0 && r.peringatan.some((p) => /^\(historis\)/.test(p.pesan)), r);

  r = await call('apiSaveImportedData', [SU, [umpRow(500000, 'tarikan kedua')], 'ump', { historis: true }]);
  cek('historis: tarikan yang tertahan gerbang ikut tersimpan', r.count === 1 && r.ditolak.length === 0, r);
  cek('historis: nominal & keterangan tersimpan apa adanya',
    baca('UangMuka').some((x) => Number(x.nominal) === 500000 && x.keterangan === 'tarikan kedua'),
    baca('UangMuka'));

  r = await call('apiSaveImportedData', [SU, [trfRow()], 'transfer']);
  cek('transfer kembar pertama masuk', r.count === 1, r);
  r = await call('apiSaveImportedData', [SU, [trfRow()], 'transfer']);
  cek('transfer kembar kedua dilewati pagar biasa', r.count === 0 && r.dilewati === 1, r);
  r = await call('apiSaveImportedData', [SU, [trfRow()], 'transfer', { historis: true, alasan: 'kembar jurnal' }]);
  cek('transfer kembar kedua masuk lewat jalur historis', r.count === 1 && r.dilewati === 0, r);
  cek('transfer kembar benar-benar dua baris', semua('Transfer').length === 2, semua('Transfer').length);

  console.log('\n=== C. BATAS DAN IZIN JALUR HISTORIS ===');
  r = await call('apiSaveImportedData', [SU, [trfRow(), trfRow(), trfRow()], 'transfer', { historis: true }]);
  cek('historis menyimpan baris identik berulang sesuai jumlahnya', r.count === 3, r);

  const banyak = Array.from({ length: 51 }, () => umpRow(1000, 'uji batas'));
  let tolakBatas = '';
  try { await call('apiSaveImportedData', [SU, banyak, 'ump', { historis: true }]); } catch (e) { tolakBatas = e.message; }
  cek('historis dibatasi 50 baris sekali panggil', /dibatasi 50 baris/.test(tolakBatas), tolakBatas);

  await call('apiSaveUser', [SU, { username: 'petugas', nama: 'Petugas Uji', password: 'Petugas123', role: 'staff',
    aktif: true, layanan: '', permissions: { pentasyarufan: { create: true } } }]);
  const TP = (await call('login', ['petugas', 'Petugas123'])).token;

  r = await call('apiSaveImportedData', [TP, [umpRow(1000, 'petugas biasa')], 'ump']);
  cek('petugas tanpa settings.edit tetap boleh impor biasa', r.count + r.dilewati + r.ditolak.length === 1, r);

  let tolakIzin = '';
  try { await call('apiSaveImportedData', [TP, [umpRow(1000, 'petugas historis')], 'ump', { historis: true }]); } catch (e) { tolakIzin = e.message; }
  cek('historis menolak akun tanpa izin settings.edit', /IZIN/.test(tolakIzin) && /settings/.test(tolakIzin), tolakIzin);

  console.log('\n=== D. AUDIT MENCATAT ALASAN ===');
  const log = baca('AuditLog');
  cek('audit impor historis menyebut penandanya',
    log.some((x) => /historis: baris kembar\/tertahan/.test(JSON.stringify(x))),
    log.slice(-3));

  console.log(`\n${ok} OK, ${gagal} GAGAL`);
  process.exit(gagal ? 1 : 0);
})().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
