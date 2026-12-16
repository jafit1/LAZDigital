/* Uji pasang-analisa: sheet Analisa menjadi tampilan saldo akhir,
 * beku dari inputan web.
 *
 * Skenario (data karangan):
 *   - Cadangan awal sudah punya lampiran final lama + batas final.
 *   - Sheet Analisa buatan berisi dua kantor, semua baris balance.
 *   - Sesudah dipasang: total akhir per kantor persis sheet, batas
 *     final hilang, dan menambah transaksi web TIDAK mengubah
 *     saldo akhir yang tampil (keputusan pemilik 16 Des 2026:
 *     Analisa memang pengecualian, tidak terhubung ke inputan web).
 *
 *   node tools/test_pasang_analisa.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const XLSX = require('xlsx');
const engine = require('../api/_engine.js');

let ok = 0, g = 0;
const cek = (n, s, i) => {
  if (s) { ok++; console.log('  OK   |', n); }
  else { g++; console.log('  GAGAL|', n, i === undefined ? '' : String(JSON.stringify(i)).slice(0, 300)); }
};

const AKAR = path.join(__dirname, '..');

(async () => {
  const dasar = fs.mkdtempSync(path.join(os.tmpdir(), 'pasang-analisa-'));
  const masuk = path.join(dasar, 'cadangan');
  const keluar = path.join(dasar, 'hasil');
  fs.mkdirSync(masuk, { recursive: true });

  const KOLOM = {
    Penghimpunan: ['id', 'noKwitansi', 'tanggal', 'jenisDana', 'subJenis', 'pilar', 'program', 'namaDonatur', 'tipeDonatur', 'layananId', 'telepon', 'email', 'alamat', 'jumlah', 'metode', 'rekeningId', 'bank', 'statusBayar', 'atasNama', 'keterangan', 'petugas', 'dibuat', 'fundraising', 'akunKredit'],
    Layanan: ['id', 'tipe', 'kode', 'nama', 'wilayah', 'penanggungJawab', 'telepon', 'aktif', 'dibuat'],
    Settings: ['key', 'value'],
  };
  const himpunanAwal = {};
  KOLOM.Penghimpunan.forEach((k) => { himpunanAwal[k] = ''; });
  Object.assign(himpunanAwal, {
    id: 'h1', noKwitansi: 'KW/202601/0001', tanggal: '2026-01-04T17:00:00.000Z', jenisDana: 'Infak',
    subJenis: 'Infak Umum', namaDonatur: 'Donatur Uji', layananId: 'lay-a', jumlah: '5000.00',
    metode: 'Cash/Tunai', dibuat: '2026-01-05T00:00:00.000Z',
  });
  const tabelObjek = {
    Penghimpunan: [himpunanAwal],
    Layanan: [
      { id: 'lay-a', tipe: 'KLL', kode: 'UJA', nama: 'Uji A', wilayah: '', penanggungJawab: '', telepon: '', aktif: true, dibuat: '2026-01-01T00:00:00.000Z' },
      { id: 'lay-b', tipe: 'ULL', kode: 'UJB', nama: 'Uji B', wilayah: '', penanggungJawab: '', telepon: '', aktif: true, dibuat: '2026-01-01T00:00:00.000Z' },
    ],
    Settings: [
      { key: 'saldoFinalAnalisa:2026', value: JSON.stringify([{ alias: 'KLL_Uji_A', dana: 'Infak_Umum', umkAwal: 0, awal: 1, himpun: 2, amil: 0, salur: 0, umkAkhir: 0, akhir: 3 }]) },
      { key: 'saldoFinalBatas:2026', value: '2026-11-30' },
      { key: 'saldoAwalAnalisa:2026', value: JSON.stringify([{ nama: 'KLL Uji A', dana: 'Infak_Umum', nominal: 1 }]) },
    ],
  };
  Object.keys(tabelObjek).forEach((n) => fs.writeFileSync(path.join(masuk, n + '.json'), JSON.stringify(tabelObjek[n])));
  fs.writeFileSync(path.join(masuk, 'manifest.json'), JSON.stringify({
    dibuat: '2026-12-01T00:00:00.000Z', jumlahTabel: Object.keys(tabelObjek).length,
    tabel: Object.keys(tabelObjek).map((n) => ({ nama: n, baris: tabelObjek[n].length, kolom: KOLOM[n] })),
  }));

  const barisAnalisa = [
    [null, null, null, null, null, null, null, null, null, null, null, null],
    ['Kode', 'Konsolidasi', 'ID-alias', 'ID-dana', 'Sisa UMK Awal', 'Saldo Kas Awal', 'Penghimpunan', 'Hak Amil', 'Penyaluran', 'Sisa UMK Akhir', 'Saldo Kas Akhir'],
    ['AA', 'KLL Uji A', 'KLL_Uji_A', 'Zakat_Maal', 0, 1000, 600, 100, 400, 100, 1000],
    ['AA', 'KLL Uji A', 'KLL_Uji_A', 'Infak_Umum', 0, 2000, 1000, 200, 500, 0, 2300],
    ['AA', 'KLL Uji A', 'KLL_Uji_A', 'Amil', 0, 300, 0, 0, 300, 0, 300],
    ['BB', 'ULL Uji B', 'ULL_Uji_B', 'Infak_Umum', 0, 500, 200, 40, 100, 60, 500],
  ];
  const berkasAnalisa = path.join(dasar, 'analisa-uji.xlsx');
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(barisAnalisa), 'Analisa');
  XLSX.writeFile(wb, berkasAnalisa);

  cp.execFileSync(process.execPath, [path.join(AKAR, 'tools', 'pasang-analisa.js'),
    '--backup', masuk, '--analisa', berkasAnalisa, '--out', keluar], { encoding: 'utf8' });

  /* Muat folder hasil ke mesin seperti cadangan sungguhan. */
  const SANDI = 'Admin12345';
  process.env.SETUP_ADMIN_PASSWORD = SANDI;
  const sheets = {};
  let DB = (await engine.runRPC({ sheets, props: {} }, 'setup', [], {})).db;
  const bacaFolder = (n) => JSON.parse(fs.readFileSync(path.join(keluar, n + '.json'), 'utf8'));
  ['Penghimpunan', 'Layanan', 'Settings'].forEach((n) => {
    const objek = bacaFolder(n);
    DB.sheets[n] = [KOLOM[n]].concat(objek.map((o) => KOLOM[n].map((k) => (o[k] === undefined || o[k] === null ? '' : o[k]))));
  });
  const rpc = async (fn, args) => { const o = await engine.runRPC(DB, fn, args, {}); DB = o.db; return o.result; };
  const TOKEN = (await rpc('login', ['superadmin', SANDI])).token;

  const kll = await rpc('apiSaldoKantorRinci', [TOKEN, '2026-12-15', 'kll']);
  const kllA = (kll.daftar || []).find((k) => k.nama === 'KLL Uji A');
  cek('saldo akhir KLL tampil persis sheet Analisa (3600)', !!kllA && kllA.total === 3600, kllA);
  const ull = await rpc('apiSaldoKantorRinci', [TOKEN, '2026-12-15', 'ull']);
  const ullB = (ull.daftar || []).find((k) => k.nama === 'ULL Uji B');
  cek('saldo akhir ULL tampil persis sheet Analisa (500)', !!ullB && ullB.total === 500, ullB);

  const pembuka = await rpc('apiDaftarSaldoAwalAnalisa', [TOKEN, '2026']);
  const totalPembukaKll = (pembuka.baris || []).filter((b) => b.nama === 'KLL Uji A').reduce((s, b) => s + Number(b.nominal), 0);
  cek('pembuka tersimpan dari Saldo Kas Akhir sheet (3600)', totalPembukaKll === 3600, pembuka.baris);

  const kunciSettings = (DB.sheets.Settings || []).slice(1).map((r) => r[0]);
  cek('batas final dihapus (tidak ada delta inputan web)', !kunciSettings.includes('saldoFinalBatas:2026'), kunciSettings);

  await rpc('apiSavePenghimpunan', [TOKEN, {
    tanggal: '2026-12-10', jenisDana: 'Infak', subJenis: 'Infak Umum', namaDonatur: 'Donatur Baru',
    jumlah: 999999, metode: 'Cash/Tunai', layananId: 'lay-a',
  }]);
  const kllSesudah = await rpc('apiSaldoKantorRinci', [TOKEN, '2026-12-15', 'kll']);
  const kllASesudah = (kllSesudah.daftar || []).find((k) => k.nama === 'KLL Uji A');
  cek('transaksi web baru tidak mengubah saldo akhir (beku dari sheet)', !!kllASesudah && kllASesudah.total === 3600, kllASesudah);

  cek('pulihkan.json tertulis', fs.existsSync(path.join(keluar, 'pulihkan.json')));

  fs.rmSync(dasar, { recursive: true, force: true });
  console.log('\ntest_pasang_analisa.js  ' + ok + '/' + (ok + g) + (g ? ' ADA YANG GAGAL' : ' SEMUA LULUS'));
  process.exit(g ? 1 : 0);
})().catch((e) => { console.error('GAGAL TOTAL:', e); process.exit(1); });
