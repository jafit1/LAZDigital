/* Uji Dasbor v5 (permintaan pemilik, 10 Desember 2026).
   Bahasa tampilan figcraft v5 diterapkan ke web asli dengan SEMUA kartu lama
   tetap ada: grafik Tren Arus Dana halus dengan label HTML (bukan SVG
   direntangkan), label puncak dijepit di tepi, label bulan singkatan
   Indonesia, sparkline KPI halus, dan menu cepat HP lima tab di bawah.
   node tools/test_dasbor_v5.js */
'use strict';
const fs = require('fs'), path = require('path');
const AKAR = path.join(__dirname, '..');
const baca = (p) => fs.readFileSync(path.join(AKAR, p), 'utf8');
const app = baca('src/public/app.js');
const css = baca('src/public/styles.css');
const html = baca('src/public/index.html');
const runner = baca('tools/jalankan-uji.js');
let ok = 0, g = 0;
const cek = (n, c, i) => { if (c) { ok++; console.log('  OK   |', n); } else { g++; console.log('  GAGAL|', n, i === undefined ? '' : JSON.stringify(i).slice(0, 300)); } };

const iArea = app.indexOf('function areaChart(');
const isiArea = iArea >= 0 ? app.slice(iArea, app.indexOf('function barsWidget(', iArea)) : '';
cek('grafik tren memakai garis halus rmHalus untuk kedua deret',
  /rmHalus\(pts\)/.test(isiArea) && /jalur\('himpun'\)/.test(isiArea) && /jalur\('tasyaruf'\)/.test(isiArea));
cek('grafik tren punya titik sentuh dan tooltip data per bulan',
  /area-hit/.test(isiArea) && /area-tooltip/.test(isiArea) && /areaChartPilih/.test(app));
cek('label sumbu dan bulan adalah HTML di luar SVG (tidak ikut direntangkan)',
  /class="area-y"/.test(isiArea) && /class="area-x"/.test(isiArea) && !/<text[\s>]/.test(isiArea));
cek('label bulan singkatan Indonesia dari nomor bulan, bukan 26-01',
  /RM_BLN\[mi\]/.test(isiArea) && /slice\(5,7\)/.test(isiArea));
cek('label puncak dijepit ke dalam bidang di tepi kiri/kanan',
  /ujung-kanan/.test(isiArea) && /ujung-kiri/.test(isiArea) && /pctPuncak>82/.test(isiArea));
cek('sparkline kartu angka memakai garis halus yang sama',
  /function kpiSpark\(/.test(app) && /var d=rmHalus\(pts\)/.test(app.slice(app.indexOf('function kpiSpark('), app.indexOf('function kpiSpark(') + 1200)));
cek('semua kartu lama tetap ada di widgetBody (v5 hanya bahasa tampilan)',
  ['pilar', 'program', 'ashnaf', 'fundraising', 'activity', 'rapb', 'kll', 'tren', 'jenis'].every((id) => app.includes("id==='" + id + "'")));
cek('menu cepat HP berisi lima tab nyata',
  (html.match(/class="hp-tab"/g) || []).length === 5
  && ['dashboard', 'penghimpunan', 'pentasyarufan', 'saldo', 'donatur'].every((t) => html.includes('data-tab="' + t + '"')));
cek('go() menyalakan tab HP mengikuti halaman dibuka',
  /petaTab=/.test(app) && /#hpTabbar \.hp-tab/.test(app));
cek('CSS: bilah HP tersembunyi di layar lebar, menempel bawah di 640 px',
  /\.hp-tabbar\{display:none\}/.test(css)
  && /@media \(max-width:640px\)\{[\s\S]{0,400}\.hp-tabbar\{[^}]*position:fixed/.test(css));
cek('CSS: label bulan tidak meluber keluar kartunya di HP',
  /\.area-x span\{[^}]*overflow:hidden/.test(css));
cek('CSS: sub judul daftar kartu sempit dipotong elipsis, bukan meluber',
  /\.dgrid \.lsub\{[^}]*text-overflow:ellipsis/.test(css));
cek('CSS mobile: angka KPI v5 terlingkup dasbor dan di bawah langit-langit 21 px',
  /\.dash-wrap \.kpi-v2-value\{font-size:20px/.test(css)
  && /\.dash-wrap \.kpi-v2\[data-peran="utama"\] \.kpi-v2-value\{font-size:21px/.test(css));
cek('CSS: kartu v5 sudut 20 px dan kartu himpun pastel',
  /\.dgrid \.wc\{[^}]*border-radius:20px/.test(css)
  && /\.kpi-v2\[data-kpi="himpun"\]\{[^}]*background:var\(--v5-soft\)/.test(css));
cek('uji tercatat di pelari utama', /test_dasbor_v5\.js/.test(runner));

console.log('\ntest_dasbor_v5.js  ' + ok + '/' + (ok + g) + (g ? '  ADA YANG GAGAL' : '  SEMUA LULUS'));
process.exit(g ? 1 : 0);
