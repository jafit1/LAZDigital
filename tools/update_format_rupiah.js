// tools/update_format_rupiah.js
'use strict';
const fs = require('fs');
const path = require('path');
const X = require('../node_modules/xlsx');

const fData = 'C:/Users/T14s G1 AMD R5 4560U/Downloads/Telegram Desktop/DATA-transaksi (1).xlsx';
const fMain = 'C:/Users/T14s G1 AMD R5 4560U/Downloads/RANGKUMAN_SALDO_KLL_ULL_DAERAH_2026.xlsx';
const fSingle = 'C:/Users/T14s G1 AMD R5 4560U/Downloads/RINGKASAN_SALDO_KLL_2026_FORMAT_RP.xlsx';

console.log('Membaca data acuan...');
const wbData = X.readFile(fData);
const wsAnalisa = wbData.Sheets['Analisa'];
const rowsAnalisa = X.utils.sheet_to_json(wsAnalisa);

function parseNum(v) {
  if (typeof v === 'number') return v;
  if (!v) return 0;
  const s = String(v).replace(/[^0-9.-]/g, '');
  return parseFloat(s) || 0;
}

function formatRupiah(num) {
  if (num === null || num === undefined || isNaN(num)) return 'Rp0';
  const n = Math.round(Number(num));
  if (n === 0) return 'Rp0';
  if (n < 0) return '-Rp' + Math.abs(n).toLocaleString('id-ID');
  return 'Rp' + n.toLocaleString('id-ID');
}

// Rekap per kantor
const perKantor = {};
for (const r of rowsAnalisa) {
  const k = String(r['Konsolidasi'] || '').trim();
  const kode = String(r['Kode'] || '').trim();
  const alias = String(r['ID-alias'] || '').trim();

  if (!perKantor[k]) {
    let tipe = 'Kantor Layanan (KLL)';
    if (/^DAERAH/i.test(k)) tipe = 'Tingkat Daerah';
    else if (/^ULL/i.test(k)) tipe = 'Unit Layanan (ULL)';

    perKantor[k] = {
      nama: k,
      kode: kode,
      alias: alias,
      tipe: tipe,
      kasAwal: 0,
      umkAwal: 0,
      himpun: 0,
      hakAmil: 0,
      salur: 0,
      umkAkhir: 0,
      kasAkhir: 0
    };
  }

  const o = perKantor[k];
  o.kasAwal += parseNum(r['Saldo Kas Awal']);
  o.umkAwal += parseNum(r['Sisa UMK Awal']);
  o.himpun += parseNum(r['Penghimpunan']);
  o.hakAmil += parseNum(r['Hak Amil']);
  o.salur += parseNum(r['Penyaluran']);
  o.umkAkhir += parseNum(r['Sisa UMK Akhir']);
  o.kasAkhir += parseNum(r['Saldo Kas Akhir']);
}

// Sort: surplus tertinggi ke terendah
const listRingkasan = Object.values(perKantor).sort((a, b) => b.kasAkhir - a.kasAkhir);

const headerCols = [
  'No',
  'Kode Kantor',
  'Nama Kantor / Entitas Konsolidasi',
  'Tipe Entitas',
  'Saldo Kas Awal (1 Jan 2026)',
  'Sisa UMK Awal (1 Jan 2026)',
  'Total Hak Awal (Kas + UMK)',
  'Penghimpunan (Setoran)',
  'Hak Amil',
  'Hak Bersih (Himpun - Amil)',
  'Penyaluran Program',
  'Sisa UMK Akhir (Belum LPJ)',
  'Saldo Kas Akhir (Tersedia)',
  'Total Hak Akhir (Kas + UMK Belum LPJ)',
  'Status Saldo'
];

function buildWorksheetData() {
  const wsData = [headerCols];
  let totKasAwal = 0, totUmkAwal = 0, totHakAwal = 0;
  let totHimpun = 0, totAmil = 0, totHakBersih = 0;
  let totSalur = 0, totUmkAkhir = 0, totKasAkhir = 0, totHakAkhir = 0;

  listRingkasan.forEach((k, idx) => {
    const hakAwal = k.kasAwal + k.umkAwal;
    const hakBersih = k.himpun - k.hakAmil;
    const hakAkhir = k.kasAkhir + k.umkAkhir;
    const status = k.kasAkhir >= 0 ? 'Surplus' : 'Defisit';

    totKasAwal += k.kasAwal;
    totUmkAwal += k.umkAwal;
    totHakAwal += hakAwal;
    totHimpun += k.himpun;
    totAmil += k.hakAmil;
    totHakBersih += hakBersih;
    totSalur += k.salur;
    totUmkAkhir += k.umkAkhir;
    totKasAkhir += k.kasAkhir;
    totHakAkhir += hakAkhir;

    wsData.push([
      idx + 1,
      k.kode,
      k.nama,
      k.tipe,
      formatRupiah(k.kasAwal),
      formatRupiah(k.umkAwal),
      formatRupiah(hakAwal),
      formatRupiah(k.himpun),
      formatRupiah(k.hakAmil),
      formatRupiah(hakBersih),
      formatRupiah(k.salur),
      formatRupiah(k.umkAkhir),
      formatRupiah(k.kasAkhir),
      formatRupiah(hakAkhir),
      status
    ]);
  });

  // Baris Total
  wsData.push([
    '',
    'TOTAL',
    'SEMUA KLL, ULL, DAN DAERAH BANTUL',
    '32 Entitas',
    formatRupiah(totKasAwal),
    formatRupiah(totUmkAwal),
    formatRupiah(totHakAwal),
    formatRupiah(totHimpun),
    formatRupiah(totAmil),
    formatRupiah(totHakBersih),
    formatRupiah(totSalur),
    formatRupiah(totUmkAkhir),
    formatRupiah(totKasAkhir),
    formatRupiah(totHakAkhir),
    totKasAkhir >= 0 ? 'Surplus' : 'Defisit'
  ]);

  return wsData;
}

const colWidths = [
  { wch: 5 }, { wch: 12 }, { wch: 38 }, { wch: 22 },
  { wch: 26 }, { wch: 26 }, { wch: 26 }, { wch: 24 },
  { wch: 20 }, { wch: 26 }, { wch: 22 }, { wch: 26 },
  { wch: 26 }, { wch: 30 }, { wch: 14 }
];

// Buat Sheet 1
const sheet1Array = buildWorksheetData();
const ws1 = X.utils.aoa_to_sheet(sheet1Array);
ws1['!cols'] = colWidths;

// Buat Duplikat Sheet 1
const sheetDuplikatArray = buildWorksheetData();
const wsDuplikat = X.utils.aoa_to_sheet(sheetDuplikatArray);
wsDuplikat['!cols'] = colWidths;

// Buat Workbook Mandiri khusus Sheet 1 (Hanya Ringkasan)
const wbSingle = X.utils.book_new();
X.utils.book_append_sheet(wbSingle, ws1, 'Ringkasan KLL ULL & Daerah');
X.writeFile(wbSingle, fSingle);
console.log('Tersimpan berkas tunggal:', fSingle);

// Buat Workbook Lengkap (dengan Duplikat Sheet 1 + Sheet Lainnya)
const wbComplete = X.utils.book_new();
X.utils.book_append_sheet(wbComplete, ws1, 'Ringkasan KLL ULL & Daerah');
X.utils.book_append_sheet(wbComplete, wsDuplikat, 'Duplikat Ringkasan (Format Rp)');

// Sheet 2: Detail per Sumber Dana dengan format Rp
const sheet2Data = [
  [
    'No',
    'Kode Kantor',
    'Nama Kantor (Konsolidasi)',
    'ID Alias',
    'Sumber / Pos Dana',
    'ID Dana',
    'Saldo Kas Awal',
    'Sisa UMK Awal',
    'Penghimpunan',
    'Hak Amil',
    'Penyaluran',
    'Sisa UMK Akhir',
    'Saldo Kas Akhir'
  ]
];

rowsAnalisa.forEach((r, idx) => {
  sheet2Data.push([
    idx + 1,
    r['Kode'] || '',
    r['Konsolidasi'] || '',
    r['ID-alias'] || '',
    String(r['ID-dana'] || '').replace(/_/g, ' '),
    r['ID-dana'] || '',
    formatRupiah(parseNum(r['Saldo Kas Awal'])),
    formatRupiah(parseNum(r['Sisa UMK Awal'])),
    formatRupiah(parseNum(r['Penghimpunan'])),
    formatRupiah(parseNum(r['Hak Amil'])),
    formatRupiah(parseNum(r['Penyaluran'])),
    formatRupiah(parseNum(r['Sisa UMK Akhir'])),
    formatRupiah(parseNum(r['Saldo Kas Akhir']))
  ]);
});

const ws2 = X.utils.aoa_to_sheet(sheet2Data);
ws2['!cols'] = [
  { wch: 5 }, { wch: 12 }, { wch: 36 }, { wch: 28 },
  { wch: 26 }, { wch: 24 }, { wch: 22 }, { wch: 22 },
  { wch: 22 }, { wch: 20 }, { wch: 20 }, { wch: 22 },
  { wch: 22 }
];
X.utils.book_append_sheet(wbComplete, ws2, 'Detail per Sumber Dana');

// Sheet 3: Analisis Saldo Kas & Bank dengan format Rp
const bankKasAccounts = [
  { rek: 'BSI Infak Terikat', no: '7591001188', dana: 'Infak', masuk: 940296195, keluar: 1778959002, net: -838662807, dip: -1520124143, tglDip: '2026-05-07', minAwal: 1520124143 },
  { rek: 'BDW Umum', no: '1240201273', dana: 'Infak', masuk: 967881959, keluar: 1173355224, net: -205473265, dip: -600000000, tglDip: '2026-01-12', minAwal: 600000000 },
  { rek: 'BPD Infak Kemanusiaan', no: '803211000551', dana: 'Infak', masuk: 445457408, keluar: 910444928, net: -464987520, dip: -561847019, tglDip: '2026-03-02', minAwal: 561847019 },
  { rek: 'BPD DIY Syariah', no: '803211000510', dana: 'Infak', masuk: 5237498662, keluar: 5353312323, net: -115813661, dip: -248642729, tglDip: '2026-10-02', minAwal: 248642729 },
  { rek: 'Kas Infak (Fisik Tunai)', no: '-', dana: 'Infak', masuk: 3046334450, keluar: 3172386500, net: -126052050, dip: -158245500, tglDip: '2026-04-30', minAwal: 158245500 },
  { rek: 'BPD DIY Syariah Amil', no: '803211000541', dana: 'Amil', masuk: 1269746539, keluar: 1162421118, net: 107325421, dip: -128245870, tglDip: '2026-02-28', minAwal: 128245870 },
  { rek: 'Kas Zakat (Fisik Tunai)', no: '-', dana: 'Zakat', masuk: 745083300, keluar: 689148200, net: 55935100, dip: -108039400, tglDip: '2026-03-31', minAwal: 108039400 },
  { rek: 'Bank Muammalat Infak', no: '5670010013', dana: 'Infak', masuk: 1273889958, keluar: 1317078325, net: -43188367, dip: -72284367, tglDip: '2026-07-13', minAwal: 72284367 },
  { rek: 'BPD DIY Syariah', no: '803241001742', dana: 'Infak', masuk: 668909028, keluar: 646781818, net: 22127210, dip: -42295159, tglDip: '2026-05-16', minAwal: 42295159 },
  { rek: 'BSI Infak Umum', no: '1011959004', dana: 'Infak', masuk: 399361331, keluar: 401420650, net: -2059319, dip: -27222049, tglDip: '2026-07-13', minAwal: 27222049 },
  { rek: 'Kas Amil (Fisik Tunai)', no: '-', dana: 'Amil', masuk: 152719100, keluar: 144535900, net: 8183200, dip: -22260800, tglDip: '2026-08-05', minAwal: 22260800 },
  { rek: 'BCA Syariah', no: '0469988000', dana: 'Infak', masuk: 113567407, keluar: 93590152, net: 19977255, dip: -21954731, tglDip: '2026-04-02', minAwal: 21954731 },
  { rek: 'BPD DIY Syariah', no: '803211000511', dana: 'Zakat', masuk: 1141927534, keluar: 751237619, net: 390689915, dip: -21593595, tglDip: '2026-03-03', minAwal: 21593595 },
  { rek: 'Bank Muammalat Hidimu', no: '5670010526', dana: 'Infak', masuk: 7785000, keluar: 8412500, net: -627500, dip: -5627500, tglDip: '2026-05-12', minAwal: 5627500 },
  { rek: 'BCA Syariah', no: '0469900898', dana: 'Infak', masuk: 2000, keluar: 1500000, net: -1498000, dip: -1500000, tglDip: '2026-04-08', minAwal: 1500000 },
  { rek: 'BSI Zakat', no: '7591001177', dana: 'Zakat', masuk: 53991812, keluar: 121039, net: 53870772, dip: -19735, tglDip: '2026-02-03', minAwal: 19735 },
  { rek: 'Kum3 Al Istiqomah Amil', no: '100100407', dana: 'Amil', masuk: 0, keluar: 12500, net: -12500, dip: -12500, tglDip: '2026-06-19', minAwal: 12500 },
  { rek: 'Bukopin Syariah', no: '7709009209', dana: 'Infak', masuk: 10110, keluar: 20000, net: -9890, dip: -9890, tglDip: '2026-03-15', minAwal: 9890 },
  { rek: 'BCA Konven', no: '7317989090', dana: 'Infak', masuk: 16980279, keluar: 350000, net: 16630279, dip: 0, tglDip: '-', minAwal: 0 },
  { rek: 'BCA Syariah Zakat', no: '0469900880', dana: 'Zakat', masuk: 7894510, keluar: 3437500, net: 4457010, dip: 0, tglDip: '-', minAwal: 0 },
  { rek: 'Bank BDW', no: '1240201548', dana: 'Infak', masuk: 69849992, keluar: 22818, net: 69827174, dip: 0, tglDip: '-', minAwal: 0 },
  { rek: 'BDW Kebencanaan', no: '1240201549', dana: 'Infak', masuk: 369731027, keluar: 356044066, net: 13686961, dip: 0, tglDip: '-', minAwal: 0 },
  { rek: 'Bank Danamon Syariah', no: '003717967958', dana: 'Infak', masuk: 105000000, keluar: 0, net: 105000000, dip: 0, tglDip: '-', minAwal: 0 }
];

const sheet3Data = [
  [
    'No',
    'Nama Rekening Bank / Kas Tunai',
    'Nomor Rekening',
    'Pos Dana',
    'Total Masuk / Debet',
    'Total Keluar / Kredit',
    'Net Pergerakan (D - K)',
    'Titik Terendah Kumulatif (Dip)',
    'Tanggal Titik Terendah',
    'Saldo Awal Minimal Diperlukan'
  ]
];

let totBankMasuk = 0, totBankKeluar = 0, totBankNet = 0, totBankMin = 0;

bankKasAccounts.forEach((b, idx) => {
  totBankMasuk += b.masuk;
  totBankKeluar += b.keluar;
  totBankNet += b.net;
  totBankMin += b.minAwal;

  sheet3Data.push([
    idx + 1,
    b.rek,
    b.no,
    b.dana,
    formatRupiah(b.masuk),
    formatRupiah(b.keluar),
    formatRupiah(b.net),
    formatRupiah(b.dip),
    b.tglDip,
    formatRupiah(b.minAwal)
  ]);
});

sheet3Data.push([
  '',
  'TOTAL KAS DAN BANK',
  '23 Akun',
  'Zakat, Infak, Amil',
  formatRupiah(totBankMasuk),
  formatRupiah(totBankKeluar),
  formatRupiah(totBankNet),
  '',
  '',
  formatRupiah(totBankMin)
]);

const ws3 = X.utils.aoa_to_sheet(sheet3Data);
ws3['!cols'] = [
  { wch: 5 }, { wch: 32 }, { wch: 18 }, { wch: 12 },
  { wch: 24 }, { wch: 24 }, { wch: 24 }, { wch: 30 },
  { wch: 16 }, { wch: 28 }
];
X.utils.book_append_sheet(wbComplete, ws3, 'Analisis Saldo Kas & Bank');

// Sheet 4: Rangkuman UMK & LPJ
const sheet4Data = [
  ['POSISI UANG MUKA PROGRAM (UMP/UMK) DAN LPJ KLL/ULL TAHUN 2026'],
  [''],
  ['Pos Dana', 'Sisa UMK Awal 1 Jan 2026', 'UMK Keluar 2026', 'UMK Kembali 2026', 'LPJ Disahkan', 'Sisa UMK Akhir Belum LPJ'],
  ['Zakat', formatRupiah(0), formatRupiah(592591875), formatRupiah(0), formatRupiah(434403300), formatRupiah(158188575)],
  ['Infak / Sedekah', formatRupiah(53294200), formatRupiah(3551988347), formatRupiah(444800), formatRupiah(2728279851), formatRupiah(876557896)],
  ['Amil', formatRupiah(0), formatRupiah(636207962), formatRupiah(0), formatRupiah(369989485), formatRupiah(266218477)],
  ['TOTAL', formatRupiah(53294200), formatRupiah(4780788184), formatRupiah(444800), formatRupiah(3532672636), formatRupiah(1300964948)]
];

const ws4 = X.utils.aoa_to_sheet(sheet4Data);
ws4['!cols'] = [
  { wch: 20 }, { wch: 26 }, { wch: 24 }, { wch: 24 },
  { wch: 24 }, { wch: 28 }
];
X.utils.book_append_sheet(wbComplete, ws4, 'Rangkuman UMK & LPJ');

X.writeFile(wbComplete, fMain);
console.log('Tersimpan berkas lengkap dengan duplikat sheet 1:', fMain);
console.log('Selesai!');
