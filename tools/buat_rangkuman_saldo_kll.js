// tools/buat_rangkuman_saldo_kll.js
'use strict';
const fs = require('fs');
const path = require('path');
const X = require('../node_modules/xlsx');

const fData = 'C:/Users/T14s G1 AMD R5 4560U/Downloads/Telegram Desktop/DATA-transaksi (1).xlsx';
const fOut = 'C:/Users/T14s G1 AMD R5 4560U/Downloads/RANGKUMAN_SALDO_KLL_ULL_DAERAH_2026.xlsx';

console.log('Membaca berkas sumber:', fData);
const wbData = X.readFile(fData);

const wsSA = wbData.Sheets['Saldo Awal'];
const rowsSA = X.utils.sheet_to_json(wsSA);

const wsAnalisa = wbData.Sheets['Analisa'];
const rowsAnalisa = X.utils.sheet_to_json(wsAnalisa);

function parseNum(v) {
  if (typeof v === 'number') return v;
  if (!v) return 0;
  const s = String(v).replace(/[^0-9.-]/g, '');
  return parseFloat(s) || 0;
}

// 1. DATA RINGKASAN PER KANTOR
const perKantor = {};
const orderKantor = [];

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
    orderKantor.push(k);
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

// Sort by Kas Akhir descending (surplus highest to lowest)
const listRingkasan = Object.values(perKantor).sort((a, b) => b.kasAkhir - a.kasAkhir);

const sheet1Data = [
  [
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
  ]
];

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

  sheet1Data.push([
    idx + 1,
    k.kode,
    k.nama,
    k.tipe,
    Math.round(k.kasAwal),
    Math.round(k.umkAwal),
    Math.round(hakAwal),
    Math.round(k.himpun),
    Math.round(k.hakAmil),
    Math.round(hakBersih),
    Math.round(k.salur),
    Math.round(k.umkAkhir),
    Math.round(k.kasAkhir),
    Math.round(hakAkhir),
    status
  ]);
});

// Baris Total
sheet1Data.push([
  '',
  'TOTAL',
  'SEMUA KLL, ULL, DAN DAERAH BANTUL',
  '32 Entitas',
  Math.round(totKasAwal),
  Math.round(totUmkAwal),
  Math.round(totHakAwal),
  Math.round(totHimpun),
  Math.round(totAmil),
  Math.round(totHakBersih),
  Math.round(totSalur),
  Math.round(totUmkAkhir),
  Math.round(totKasAkhir),
  Math.round(totHakAkhir),
  totKasAkhir >= 0 ? 'Surplus' : 'Defisit'
]);

// 2. DATA DETAIL PER SUMBER DANA (608 baris)
const sheet2Data = [
  [
    'No',
    'Kode Kantor',
    'Nama Kantor (Konsolidasi)',
    'ID Alias',
    'Sumber / Pos Dana',
    'ID Dana',
    'Saldo Kas Awal (Rp)',
    'Sisa UMK Awal (Rp)',
    'Penghimpunan (Rp)',
    'Hak Amil (Rp)',
    'Penyaluran (Rp)',
    'Sisa UMK Akhir (Rp)',
    'Saldo Kas Akhir (Rp)'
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
    Math.round(parseNum(r['Saldo Kas Awal'])),
    Math.round(parseNum(r['Sisa UMK Awal'])),
    Math.round(parseNum(r['Penghimpunan'])),
    Math.round(parseNum(r['Hak Amil'])),
    Math.round(parseNum(r['Penyaluran'])),
    Math.round(parseNum(r['Sisa UMK Akhir'])),
    Math.round(parseNum(r['Saldo Kas Akhir']))
  ]);
});

// 3. ANALISIS SALDO KAS & BANK (JAN - NOV 2026)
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
    'Total Masuk / Debet (Rp)',
    'Total Keluar / Kredit (Rp)',
    'Net Pergerakan (D - K) (Rp)',
    'Titik Terendah Kumulatif (Dip) (Rp)',
    'Tanggal Titik Terendah',
    'Saldo Awal Minimal Diperlukan (Rp)'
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
    Math.round(b.masuk),
    Math.round(b.keluar),
    Math.round(b.net),
    Math.round(b.dip),
    b.tglDip,
    Math.round(b.minAwal)
  ]);
});

sheet3Data.push([
  '',
  'TOTAL KAS DAN BANK',
  '23 Akun',
  'Zakat, Infak, Amil',
  Math.round(totBankMasuk),
  Math.round(totBankKeluar),
  Math.round(totBankNet),
  '',
  '',
  Math.round(totBankMin)
]);

// 4. RANGKUMAN UMK & LPJ PER DANA
const sheet4Data = [
  ['POSISI UANG MUKA PROGRAM (UMP/UMK) DAN LPJ KLL/ULL TAHUN 2026'],
  [''],
  ['Pos Dana', 'Sisa UMK Awal 1 Jan 2026 (Rp)', 'UMK Keluar 2026 (Rp)', 'UMK Kembali 2026 (Rp)', 'LPJ Disahkan (Rp)', 'Sisa UMK Akhir Belum LPJ (Rp)'],
  ['Zakat', 0, 592591875, 0, 434403300, 158188575],
  ['Infak / Sedekah', 53294200, 3551988347, 444800, 2728279851, 876557896],
  ['Amil', 0, 636207962, 0, 369989485, 266218477],
  ['TOTAL', 53294200, 4780788184, 444800, 3532672636, 1300964948]
];

// RAKIT WORKBOOK
const wbOut = X.utils.book_new();

const ws1 = X.utils.aoa_to_sheet(sheet1Data);
const ws2 = X.utils.aoa_to_sheet(sheet2Data);
const ws3 = X.utils.aoa_to_sheet(sheet3Data);
const ws4 = X.utils.aoa_to_sheet(sheet4Data);

// Set column widths
ws1['!cols'] = [
  { wch: 5 }, { wch: 12 }, { wch: 38 }, { wch: 22 },
  { wch: 25 }, { wch: 25 }, { wch: 25 }, { wch: 22 },
  { wch: 18 }, { wch: 22 }, { wch: 20 }, { wch: 24 },
  { wch: 24 }, { wch: 28 }, { wch: 12 }
];

ws2['!cols'] = [
  { wch: 5 }, { wch: 12 }, { wch: 36 }, { wch: 28 },
  { wch: 26 }, { wch: 24 }, { wch: 20 }, { wch: 20 },
  { wch: 20 }, { wch: 18 }, { wch: 18 }, { wch: 20 },
  { wch: 20 }
];

ws3['!cols'] = [
  { wch: 5 }, { wch: 32 }, { wch: 18 }, { wch: 12 },
  { wch: 22 }, { wch: 22 }, { wch: 22 }, { wch: 28 },
  { wch: 16 }, { wch: 26 }
];

ws4['!cols'] = [
  { wch: 20 }, { wch: 26 }, { wch: 22 }, { wch: 22 },
  { wch: 22 }, { wch: 28 }
];

X.utils.book_append_sheet(wbOut, ws1, 'Ringkasan KLL ULL & Daerah');
X.utils.book_append_sheet(wbOut, ws2, 'Detail per Sumber Dana');
X.utils.book_append_sheet(wbOut, ws3, 'Analisis Saldo Kas & Bank');
X.utils.book_append_sheet(wbOut, ws4, 'Rangkuman UMK & LPJ');

X.writeFile(wbOut, fOut);

console.log('Berhasil membuat berkas excel rangkuman di:');
console.log(fOut);
console.log('Ukuran berkas:', fs.statSync(fOut).size, 'bytes');
