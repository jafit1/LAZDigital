/* Uji alat perbaiki-sesuai-jurnal: cadangan aplikasi dibetulkan ke jurnal.
 *
 * Skenario (data karangan, repositori publik):
 *   - Penghimpunan: satu baris cocok persis, satu salinan dobel bertanggal
 *     geser, satu nominal salah ketik, satu baris hantu di dalam cakupan
 *     jurnal, satu baris sesudah cakupan jurnal, satu baris tanggalnya
 *     bergeser, satu baris jurnal yang belum masuk aplikasi.
 *   - Pentasyarufan: satu cocok, satu LPJ lama (tidak disentuh), satu baris
 *     hantu, satu baris jurnal belum masuk.
 *   - UangMuka: satu cocok, satu baris hantu.
 *
 * Dijaga juga: tanpa --tulis tidak ada folder keluaran yang dibuat, dan
 * penanda duplikat impor mengenali tanggal tersimpan "...T17:00:00.000Z"
 * sebagai hari WIB yang sama dengan tanggal polosnya.
 *
 *   node tools/test_perbaiki_sesuai_jurnal.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const XLSX = require('xlsx');
const engine = require('../api/_engine.js');
const skema = require('../lib/laz-skema.js');

let ok = 0, g = 0;
const cek = (n, s, i) => {
  if (s) { ok++; console.log('  OK   |', n); }
  else { g++; console.log('  GAGAL|', n, i === undefined ? '' : String(JSON.stringify(i)).slice(0, 300)); }
};

const AKAR = path.join(__dirname, '..');
const ALAT = path.join(AKAR, 'tools', 'perbaiki-sesuai-jurnal.js');

/* ---------------- Jurnal buatan (xlsx) ---------------- */
const d = (y, m, tgl) => new Date(y, m - 1, tgl); // tengah malam waktu setempat
const barisJurnal = [
  ['', 'PENERIMAAN ZAKAT VIA KAS', '', '', ''],
  [d(2026, 1, 5), 'Kas Zakat', 100000, '', 'Donatur Satu Zakat Mal'],
  [d(2026, 1, 5), 'Penerimaan Zakat Mal', '', 100000, 'Donatur Satu Zakat Mal'],
  ['', 'PENERIMAAN INFAK UMUM VIA KAS', '', '', ''],
  [d(2026, 1, 10), 'Kas Infak', 50000, '', 'Donatur Dua Infak Umum'],
  [d(2026, 1, 10), 'Penerimaan Infak Umum', '', 50000, 'Donatur Dua Infak Umum'],
  [d(2026, 1, 15), 'Kas Infak', 250000, '', 'Donatur Tiga Infak Umum'],
  [d(2026, 1, 15), 'Penerimaan Infak Umum', '', 250000, 'Donatur Tiga Infak Umum'],
  [d(2026, 1, 16), 'Kas Infak', 260000, '', 'Donatur Empat Infak Umum'],
  [d(2026, 1, 16), 'Penerimaan Infak Umum', '', 260000, 'Donatur Empat Infak Umum'],
  [d(2026, 2, 2), 'Kas Infak', 45000, '', 'Donatur GeserJauh Infak Umum'],
  [d(2026, 2, 2), 'Penerimaan Infak Umum', '', 45000, 'Donatur GeserJauh Infak Umum'],
  [d(2026, 12, 15), 'Kas Infak', 30000, '', 'Donatur Jauh Infak Umum'],
  [d(2026, 12, 15), 'Penerimaan Infak Umum', '', 30000, 'Donatur Jauh Infak Umum'],
  ['', 'PENYALURAN INFAK UMUM', '', '', ''],
  [d(2026, 2, 3), 'Penyaluran Infak Umum', 75000, '', 'Bantuan Salur Satu'],
  [d(2026, 2, 3), 'Kas Infak', '', 75000, 'Bantuan Salur Satu'],
  [d(2026, 2, 4), 'Penyaluran Infak Umum', 30000, '', 'Bantuan Salur Baru'],
  [d(2026, 2, 4), 'Kas Infak', '', 30000, 'Bantuan Salur Baru'],
  ['', 'UMP INFAK', '', '', ''],
  [d(2026, 2, 6), 'Uang Muka Program Infak', 2000000, '', 'KLL Uji Uang Muka Program Infak'],
  [d(2026, 2, 6), 'Kas Infak', '', 2000000, 'KLL Uji Uang Muka Program Infak'],
];

/* ---------------- Cadangan buatan ---------------- */
const KOLOM = {
  Penghimpunan: ['id','noKwitansi','tanggal','jenisDana','subJenis','pilar','program','namaDonatur','tipeDonatur','layananId','telepon','email','alamat','jumlah','metode','rekeningId','bank','statusBayar','atasNama','keterangan','petugas','dibuat','fundraising','akunKredit'],
  Pentasyarufan: ['id','noBukti','tanggal','ashnaf','program','sumberDana','namaPenerima','nik','telepon','alamat','jumlah','bentukBantuan','metode','statusSalur','petugas','keterangan','dibuat','fundraising','rekeningId','bank','section'],
  UangMuka: ['id','tanggal','jenis','dana','layanan','akun','rekeningId','kasNama','nominal','keterangan','section','petugas','dibuat'],
  Transfer: ['id','tanggal','jenis','dariAkun','dariRekeningId','dariKas','keAkun','keRekeningId','keKas','nominal','keterangan','section','petugas','dibuat'],
  Layanan: ['id','tipe','kode','nama','wilayah','penanggungJawab','telepon','aktif','dibuat'],
  Rekening: ['id','namaBank','nomor','atasNama','fundGroup','aktif','dibuat'],
  Donatur: ['id','nama','kategori','telepon','alamat','email','dibuat'],
  SaldoAwal: ['id','tahun','jenis','akun','rekeningId','kasNama','dana','nominal','keterangan','dibuat','oleh'],
  Settings: ['key','value'],
};
function himpunan(id, kw, tglIso, nama, jml, ket, sub) {
  const o = {};
  KOLOM.Penghimpunan.forEach((k) => { o[k] = ''; });
  Object.assign(o, { id, noKwitansi: kw, tanggal: tglIso, jenisDana: 'Zakat', subJenis: sub || 'Zakat Mal',
    namaDonatur: nama, tipeDonatur: 'Perorangan', jumlah: String(jml) + '.00', metode: 'Cash/Tunai',
    keterangan: ket, dibuat: '2026-09-29T00:00:00.000Z', fundraising: 'Lazismu Daerah Bantul' });
  if ((sub || '') === 'Infak Umum') o.jenisDana = 'Infak';
  return o;
}
function salur(id, bk, tglIso, jml, ket, section) {
  const o = {};
  KOLOM.Pentasyarufan.forEach((k) => { o[k] = ''; });
  Object.assign(o, { id, noBukti: bk, tanggal: tglIso, ashnaf: 'Fi Sabilillah', sumberDana: 'Infak',
    namaPenerima: 'Lazismu Daerah Bantul', jumlah: String(jml) + '.00', metode: 'Cash/Tunai',
    keterangan: ket, dibuat: '2026-09-29T00:00:00.000Z', fundraising: 'Lazismu Daerah Bantul', section });
  return o;
}

async function utama() {
  const dasar = fs.mkdtempSync(path.join(os.tmpdir(), 'perbaiki-uji-'));
  const masuk = path.join(dasar, 'cadangan');
  const keluar = path.join(dasar, 'hasil');
  fs.mkdirSync(masuk, { recursive: true });

  const himpun = [
    himpunan('h1', 'KW/202601/0001', '2026-01-04T17:00:00.000Z', 'Donatur Satu', 100000, 'Donatur Satu Zakat Mal'),
    himpunan('h1dobel', 'KW/202601/9998', '2026-01-05T17:00:00.000Z', 'Donatur Satu', 100000, 'Donatur Satu Zakat Mal'),
    himpunan('h2', 'KW/202601/0002', '2026-01-09T17:00:00.000Z', 'Donatur Dua', 51000, 'Donatur Dua Infak Umum', 'Infak Umum'),
    himpunan('h3hantu', 'KW/202601/0003', '2026-01-11T17:00:00.000Z', 'Donatur Hantu', 777000, 'Donatur Hantu Zakat Mal'),
    himpunan('h4baru', 'KW/202612/0004', '2026-12-19T17:00:00.000Z', 'Donatur Baru', 123000, 'Donatur Baru Zakat Mal'),
    himpunan('h5geser', 'KW/202601/0005', '2026-01-13T17:00:00.000Z', 'Donatur Tiga', 250000, 'Donatur Tiga Infak Umum', 'Infak Umum'),
    himpunan('h6geserjauh', 'KW/202601/0006', '2025-12-31T17:00:00.000Z', 'Donatur GeserJauh', 45000, 'Donatur GeserJauh Infak Umum', 'Infak Umum'),
    himpunan('h7jauh', 'KW/202608/0007', '2026-08-14T17:00:00.000Z', 'Donatur Jauh', 30000, 'Donatur Jauh Infak Umum', 'Infak Umum'),
  ];
  const salurRows = [
    salur('s1', 'BPT/202602/0001', '2026-02-02T17:00:00.000Z', 75000, 'Bantuan Salur Satu', 'PENYALURAN INFAK UMUM'),
    salur('s2lpj', 'BPT/202602/0002', '2026-02-04T17:00:00.000Z', 888000, 'LPJ Lama', 'UMP LPJ INFAK'),
    salur('s3hantu', 'BPT/202601/0003', '2026-02-02T17:00:00.000Z', 999000, 'Pembayaran Listrik Gedung', 'PENYALURAN INFAK UMUM'),
  ];
  const umpRows = [
    Object.assign({}, Object.fromEntries(KOLOM.UangMuka.map((k) => [k, ''])), {
      id: 'u1', tanggal: '2026-02-05T17:00:00.000Z', jenis: 'keluar', dana: 'Infak', layanan: 'KLL Uji',
      nominal: '2000000.00', keterangan: 'KLL Uji Uang Muka Program Infak', section: 'UMP INFAK',
      dibuat: '2026-09-29T00:00:00.000Z' }),
    Object.assign({}, Object.fromEntries(KOLOM.UangMuka.map((k) => [k, ''])), {
      id: 'u2hantu', tanggal: '2026-02-05T17:00:00.000Z', jenis: 'keluar', dana: 'Amil', layanan: 'KLL Uji',
      nominal: '900000.00', keterangan: 'KLL Uji Uang Muka Amil', section: 'UMP AMIL',
      dibuat: '2026-09-29T00:00:00.000Z' }),
  ];
  const tabelObjek = {
    Penghimpunan: himpun,
    Pentasyarufan: salurRows,
    UangMuka: umpRows,
    Transfer: [],
    Layanan: [{ id: 'lay-uji', tipe: 'KLL', kode: 'UJI', nama: 'Uji', wilayah: '', penanggungJawab: '', telepon: '', aktif: true, dibuat: '2026-01-01T00:00:00.000Z' }],
    Rekening: [{ id: 'rek-uji', namaBank: 'BSI', nomor: '1234567890', atasNama: 'Lazismu Uji', fundGroup: 'Zakat', aktif: true, dibuat: '2026-01-01T00:00:00.000Z' }],
    Donatur: [],
    SaldoAwal: [],
    Settings: [
      { key: 'namaLembaga', value: 'Lembaga Uji' },
      { key: 'fundraisingList', value: JSON.stringify(['Lazismu Daerah Bantul']) },
    ],
  };
  Object.keys(tabelObjek).forEach((n) => {
    fs.writeFileSync(path.join(masuk, n + '.json'), JSON.stringify(tabelObjek[n]));
  });
  fs.writeFileSync(path.join(masuk, 'manifest.json'), JSON.stringify({
    dibuat: '2026-12-01T00:00:00.000Z',
    jumlahTabel: Object.keys(tabelObjek).length,
    tabel: Object.keys(tabelObjek).map((n) => ({ nama: n, baris: tabelObjek[n].length, kolom: KOLOM[n] })),
  }));
  const berkasJurnal = path.join(dasar, 'jurnal-uji.xlsx');
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(barisJurnal), '1');
  XLSX.writeFile(wb, berkasJurnal);

  const jalankanAlat = (extra) => cp.execFileSync(process.execPath,
    [ALAT, '--backup', masuk, '--jurnal', berkasJurnal].concat(extra || []), { encoding: 'utf8' });

  console.log('=== A. PENANDA DUPLIKAT IMPOR MENGENALI TANGGAL TERSIMPAN ===');
  {
    const SANDI = 'Admin12345';
    process.env.SETUP_ADMIN_PASSWORD = SANDI;
    const sheets = {};
    for (const n of skema.NAMA_TABEL) sheets[n] = [];
    let DB = (await engine.runRPC({ sheets, props: {} }, 'setup', [], {})).db;
    const rpc = async (fn, args) => { const o = await engine.runRPC(DB, fn, args, {}); DB = o.db; return o.result; };
    const TOKEN = (await rpc('login', ['superadmin', SANDI])).token;
    const tsvBaris = [
      ['', 'PENERIMAAN ZAKAT VIA KAS', '', '', ''],
      ['2026-01-09', 'Kas Zakat', '100000', '', 'Donatur Satu Zakat Mal'],
      ['2026-01-09', 'Penerimaan Zakat Mal', '', '100000', 'Donatur Satu Zakat Mal'],
      ['2026-01-10', 'Kas Zakat', '200000', '', 'Donatur Lain Zakat Mal'],
      ['2026-01-10', 'Penerimaan Zakat Mal', '', '200000', 'Donatur Lain Zakat Mal'],
    ].map((r) => r.join('\t')).join('\n');
    const pertama = await rpc('apiParseImportText', [TOKEN, tsvBaris, 'himpun', {}]);
    const terbaca = (pertama.himpunValid || [])[0] || {};
    cek('jurnal uji terbaca dua baris', (pertama.himpunValid || []).length === 2, pertama.himpunValid);
    await rpc('apiSavePenghimpunan', [TOKEN, {
      tanggal: new Date(Date.parse(String(terbaca.tanggal || '2026-01-09') + 'T00:00:00Z') - 7 * 3600e3).toISOString(), jenisDana: terbaca.jenisDana || 'Zakat',
      subJenis: terbaca.subJenis || 'Zakat Mal', namaDonatur: terbaca.namaDonatur,
      jumlah: 100000, metode: 'Cash/Tunai', keterangan: terbaca.keterangan || '', fundraising: terbaca.fundraising || '',
    }]);
    const kedua = await rpc('apiParseImportText', [TOKEN, tsvBaris, 'himpun', {}]);
    const barisKedua = (kedua.himpunValid || [])[0] || {};
    cek('tanggal tersimpan T17:00Z dikenali sebagai hari yang sama dengan tanggal polos',
      barisKedua.isDuplicate === true, barisKedua);
  }

  console.log('\n=== B. ALAT: MODE LAPORAN TIDAK MENULIS ===');
  const laporan = jalankanAlat(['--out', keluar]);
  cek('mode laporan menyebut baris yang akan dihapus', /HAPUS/.test(laporan), laporan.slice(0, 200));
  cek('mode laporan tidak membuat folder keluaran', !fs.existsSync(keluar));

  console.log('\n=== C. ALAT: MODE TULIS MEMBETULKAN SESUAI JURNAL ===');
  jalankanAlat(['--out', keluar, '--tulis']);
  const baca = (n) => JSON.parse(fs.readFileSync(path.join(keluar, n + '.json'), 'utf8'));
  const H = baca('Penghimpunan');
  const byNama = (nama) => H.filter((r) => r.namaDonatur === nama);
  cek('salinan dobel terhapus, tersisa satu', byNama('Donatur Satu').length === 1, byNama('Donatur Satu').map((r) => r.noKwitansi));
  cek('nominal salah ketik dibetulkan ke jurnal', byNama('Donatur Dua').length === 1 && Number(byNama('Donatur Dua')[0].jumlah) === 50000, byNama('Donatur Dua'));
  cek('tanggal bergeser dibetulkan ke jurnal', byNama('Donatur Tiga').length === 1 && String(byNama('Donatur Tiga')[0].tanggal).slice(0, 10) === '2026-01-15', byNama('Donatur Tiga'));
  cek('baris hantu dalam cakupan jurnal terhapus', byNama('Donatur Hantu').length === 0, byNama('Donatur Hantu'));
  cek('baris sesudah cakupan jurnal dipertahankan', byNama('Donatur Baru').length === 1 && Number(byNama('Donatur Baru')[0].jumlah) === 123000, byNama('Donatur Baru'));
  cek('baris jurnal yang belum masuk disisipkan dengan nomor kwitansi baru',
    byNama('Donatur Empat').length === 1 && /^KW\/202601\//.test(byNama('Donatur Empat')[0].noKwitansi || '')
    && Number(byNama('Donatur Empat')[0].jumlah) === 260000, byNama('Donatur Empat'));
  /* Tahap 3 dibatasi 45 hari (kasus Sartini asli: aplikasi 15 Agt dipasangkan
     jurnal 15 Des, 122 hari, padahal itu transaksi berbeda). 32 hari tetap
     dibetulkan; 122 hari tidak dipasangkan dan baris jurnalnya disisipkan. */
  cek('tanggal jauh 32 hari tetap dibetulkan (pasangan unik)',
    byNama('Donatur GeserJauh').length === 1 && String(byNama('Donatur GeserJauh')[0].tanggal).slice(0, 10) === '2026-02-02',
    byNama('Donatur GeserJauh'));
  /* Jurnal uji ini mencakup Januari-Desember, jadi baris Agustus tanpa
     pasangan jurnal di dalamnya memang terhapus sebagai baris hantu
     (aturan 4 alat). Yang dijaga di sini invarian tahap 3: kwitansi
     Agustus tidak boleh berubah tanggal menjadi Desember, dan baris
     jurnal Desember masuk sebagai baris baru berkewitansi Desember.
     Pada jurnal Desember asli (cakupan hanya Desember) baris Agustus
     berada di luar cakupan dan dipertahankan apa adanya. */
  const jauh = byNama('Donatur Jauh');
  cek('tanggal jauh 122 hari TIDAK dipasangkan: tidak ada kwitansi Agustus bertanggal Desember',
    !jauh.some((r) => r.noKwitansi === 'KW/202608/0007' && String(r.tanggal).slice(0, 10) === '2026-12-15')
    && jauh.filter((r) => String(r.tanggal).slice(0, 10) === '2026-12-15').length === 1
    && /^KW\/202612\//.test(jauh.find((r) => String(r.tanggal).slice(0, 10) === '2026-12-15').noKwitansi || ''),
    jauh.map((r) => [r.noKwitansi, r.tanggal]));

  const S = baca('Pentasyarufan');
  cek('LPJ lama tidak disentuh', S.some((r) => r.section === 'UMP LPJ INFAK' && Number(r.jumlah) === 888000), S.map((r) => [r.section, r.jumlah]));
  cek('baris salur hantu terhapus', !S.some((r) => Number(r.jumlah) === 999000), S.map((r) => r.jumlah));
  cek('baris salur jurnal yang belum masuk disisipkan', S.some((r) => Number(r.jumlah) === 30000 && /^BPT\/202602\//.test(r.noBukti || '')), S.map((r) => [r.jumlah, r.noBukti]));

  const U = baca('UangMuka');
  cek('UMP cocok dipertahankan, UMP hantu terhapus',
    U.length === 1 && Number(U[0].nominal) === 2000000, U.map((r) => [r.section, r.nominal]));

  const pulihkan = JSON.parse(fs.readFileSync(path.join(keluar, 'pulihkan.json'), 'utf8'));
  cek('berkas pulihkan berbentuk cadangan aplikasi',
    pulihkan && pulihkan.sheets && Array.isArray(pulihkan.sheets.Penghimpunan), Object.keys(pulihkan || {}));

  /* ---------- D. MODE JAGA-HAPUS: jurnal parsial tidak boleh menghapus ----------
     Dipakai bila jurnal yang tersedia hanya sebagian (mis. hanya bank,
     tanpa kas): baris tanpa pasangan jurnal dipertahankan, sisipan dan
     koreksi tetap berjalan. */
  console.log('\n=== D. ALAT: MODE JAGA-HAPUS ===');
  const keluarJaga = path.join(dasar, 'hasil-jaga');
  jalankanAlat(['--out', keluarJaga, '--tulis', '--jagaHapus']);
  const HJ = JSON.parse(fs.readFileSync(path.join(keluarJaga, 'Penghimpunan.json'), 'utf8'));
  const olehNamaJ = (nama) => HJ.filter((r) => r.namaDonatur === nama);
  cek('jaga-hapus: baris hantu dipertahankan', olehNamaJ('Donatur Hantu').length === 1, olehNamaJ('Donatur Hantu'));
  cek('jaga-hapus: baris jurnal baru tetap disisipkan', olehNamaJ('Donatur Empat').length === 1, olehNamaJ('Donatur Empat'));
  cek('jaga-hapus: koreksi nominal tetap jalan', olehNamaJ('Donatur Dua').length === 1 && Number(olehNamaJ('Donatur Dua')[0].jumlah) === 50000, olehNamaJ('Donatur Dua'));

  fs.rmSync(dasar, { recursive: true, force: true });
  console.log('\ntest_perbaiki_sesuai_jurnal.js  ' + ok + '/' + (ok + g) + (g ? ' ADA YANG GAGAL' : ' SEMUA LULUS'));
  process.exit(g ? 1 : 0);
}

utama().catch((e) => { console.error('GAGAL TOTAL:', e); process.exit(1); });
