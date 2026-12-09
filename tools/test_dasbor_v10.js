/* Uji Dasbor v10 (permintaan pemilik, 9 Desember 2026).

   Pemilik mengirim gambar dasbor acuan dan meminta bagian utamanya ditiru ke
   web live, dengan lebar kolom dan menu yang bisa diatur. Yang dijaga di sini,
   semuanya diukur pada potret dasbor asli (engine asli atas data tiruan):

   - Empat kartu angka: dua arus dana (Penghimpunan, Pentasyarufan) dengan
     target, bar realisasi, dan grafik mini; dua kartu pendukung (Donatur &
     Mustahik, Target RAPB) dengan bar.
   - Kepala: sakelar tema, pemilih periode 30 hari / 3 bulan / 6 bulan /
     1 tahun (satu menyala), lalu tiga tombol aksi nyata: catat penghimpunan,
     catat pentasyarufan, dan surat.
   - Grafik Tren Arus Dana selebar konten dengan keterangannya di kepala kartu.
   - Baris bawah: Sebaran Dana (tabel + donat, tab Penerimaan/Penyaluran) dan
     Kantor Layanan berdampingan 50/50.
   - Menu kiri berkelompok persis seperti gambar: Transaksi, Kas & Saldo,
     Program & Konten, Administrasi, dengan Log Aktivitas di Transaksi dan
     Surat di Administrasi.
   - Lebar menu kiri bisa diatur (tersimpan di lz_nav_w) dan tiap kolom KPI
     punya pengatur lebar di mode Atur Layout.
   - Di HP 390 pemilih periode mengecil jadi satu chip, dua kartu bawah
     bertumpuk, dan tidak ada geser samping.

     node tools/test_dasbor_v10.js
 */
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');

function potret(lebar, tambahan) {
  const env = Object.assign({}, process.env, tambahan || {});
  const r = spawnSync(process.execPath, [path.join(__dirname, 'potret_dasbor_hp.js'), String(lebar), require('os').tmpdir()], { env, encoding: 'utf8', timeout: 120000 });
  if (r.status === 2) { console.log('Playwright belum ada, dilewati.'); process.exit(2); }
  const m = (r.stdout || '').match(/\{[\s\S]*\}/);
  if (!m) { console.log('GAGAL| potret tidak menghasilkan data', (r.stderr || '').slice(0, 300)); process.exit(1); }
  return JSON.parse(m[0]);
}

let ok = 0, gagal = 0;
const cek = (nama, syarat, info) => {
  if (syarat) { ok++; console.log('  OK   | ' + nama); }
  else { gagal++; console.log('  GAGAL| ' + nama + (info === undefined ? '' : '  ' + JSON.stringify(info).slice(0, 500))); }
};
const kpi = (k, label) => k.kpi.find((x) => (x.label || '').indexOf(label) >= 0);
const wc = (k, judul) => k.wc.find((x) => x.judul && x.judul.indexOf(judul) >= 0);

/* ===== Komputer 1280: menu dilebarkan 320 px, lebar KPI diatur 3:2:1:1 ===== */
const kom = potret(1280, {
  LZ_NAV_LEBAR: '1', LZ_NAV_W: '320', LZ_PRESET: '180',
  LZ_KPI_W: JSON.stringify({ himpun: 3, tasyaruf: 2, donatur: 1, rapb: 1 }),
});
const himp = kpi(kom, 'Penghimpunan'), tasy = kpi(kom, 'Pentasyarufan');
const don = kpi(kom, 'Donatur'), rapb = kpi(kom, 'RAPB');

cek('Komputer 1280: empat kartu angka masih ada', kom.kpi.length === 4, kom.kpi.map((x) => x.label));
cek('Komputer 1280: kartu arus dana lebih besar dari kartu pendukung',
  himp && don && rapb && himp.lebar >= don.lebar * 1.7 && tasy && tasy.lebar >= rapb.lebar * 1.7,
  himp && don && rapb && [himp.lebar, don.lebar, rapb.lebar]);
cek('Komputer 1280: lebar kolom KPI mengikuti pengaturan 3:2:1:1',
  himp && tasy && himp.lebar > tasy.lebar * 1.2 && tasy.lebar > don.lebar * 1.3,
  himp && tasy && don && [himp.lebar, tasy.lebar, don.lebar]);
cek('Komputer 1280: kartu angka punya keterangan kecil dan bar realisasi',
  kom.kpi.every((k) => (k.sub || '').length > 0) && himp && himp.bar !== null && tasy && tasy.bar !== null && rapb && rapb.bar !== null,
  kom.kpi.map((k) => [k.label, k.sub, k.bar]));
cek('Komputer 1280: kartu angka menyebut target / porsi nyata',
  himp && /Target|dari target/i.test(himp.meta) && tasy && /penerimaan|tersalur/i.test(tasy.meta) && rapb && /pos/i.test(rapb.meta),
  kom.kpi.map((k) => [k.label, k.meta]));
/* Kartu tanpa bar dulu dicetak "null" di bawah keterangannya: nilai kosong
   digabung apa adanya ke rangkaian HTML. Yang dibaca pemilik bukan pesan
   galat, jadi tidak ada satu kata pun yang boleh berbunyi null. */
cek('Komputer 1280: tidak ada kata "null" atau "undefined" di kartu angka',
  kom.kpi.every((k) => !/\bnull\b|\bundefined\b/i.test(k.teks || '')),
  kom.kpi.map((k) => k.teks));
/* Grafik mini kartu arus dana dulu punya bidang isi 230x44 px yang terbaca
   sebagai panel putih di atas kartu coral. Yang boleh tergambar hanya garis. */
cek('Komputer 1280: grafik mini kartu arus dana hanya garis, tanpa bidang isi',
  himp && tasy && himp.sparkIsi === 0 && tasy.sparkIsi === 0,
  himp && tasy && [himp.sparkIsi, tasy.sparkIsi]);

cek('Komputer 1280: pemilih periode berisi 30 hari, 3 bulan, 6 bulan, 1 tahun',
  kom.periode.opsi.length === 4 && /30 hari/.test(kom.periode.opsi[0].teks) && /3 bulan/.test(kom.periode.opsi[1].teks)
  && /6 bulan/.test(kom.periode.opsi[2].teks) && /1 tahun/.test(kom.periode.opsi[3].teks),
  kom.periode.opsi.map((o) => o.teks));
cek('Komputer 1280: tepat satu periode menyala, mengikuti pilihan tersimpan',
  kom.periode.opsi.filter((o) => o.on).length === 1 && /6 bulan/.test((kom.periode.opsi.find((o) => o.on) || {}).teks || ''),
  kom.periode.opsi.filter((o) => o.on));
cek('Komputer 1280: tombol periode pembuka bulan / rentang tetap ada',
  !!kom.periode.chip && kom.periode.chip.lebar > 0, kom.periode.chip);

const judulAksi = kom.dock.map((d) => d.judul).join(' | ');
cek('Komputer 1280: tiga tombol aksi nyata (himpun, salur, surat)',
  kom.dock.length === 3 && /Penghimpunan/i.test(judulAksi) && /Pentasyarufan/i.test(judulAksi) && /Surat/i.test(judulAksi),
  judulAksi);
cek('Komputer 1280: tombol aksi tampil sebaris dan kotak',
  kom.dock.length === 3 && new Set(kom.dock.map((d) => d.atas)).size === 1 && kom.dock.every((d) => d.lebar > 0 && Math.abs(d.lebar - d.tinggi) <= 3),
  kom.dock.map((d) => [d.lebar, d.tinggi]));

const lebarGrid = Math.max(...kom.wc.map((w) => w.kiri + w.lebar)) - Math.min(...kom.wc.map((w) => w.kiri));
const tren = wc(kom, 'Tren Arus Dana');
cek('Komputer 1280: grafik tren selebar konten dan paling atas',
  tren && tren.lebar >= lebarGrid * 0.95 && tren.atas === Math.min(...kom.wc.map((w) => w.atas)),
  tren && [tren.lebar, lebarGrid, tren.atas]);
cek('Komputer 1280: keterangan grafik ada di kepala kartu, bukan di bawahnya',
  tren && /Penghimpunan/.test(tren.leg) && /Pentasyarufan/.test(tren.leg) && tren.legKanan > tren.kiri + tren.lebar * 0.6 && /per bulan/i.test(tren.sub),
  tren && [tren.leg, tren.legKanan, tren.sub]);

const sebaran = wc(kom, 'Sebaran Dana'), kantor = wc(kom, 'Kantor Layanan');
cek('Komputer 1280: Sebaran Dana dan Kantor Layanan berdampingan 50/50',
  sebaran && kantor && Math.abs(sebaran.atas - kantor.atas) <= 4 && sebaran.kiri < kantor.kiri
  && Math.abs(sebaran.lebar - kantor.lebar) <= 20 && sebaran.lebar >= lebarGrid * 0.45,
  sebaran && kantor && [sebaran.atas, kantor.atas, sebaran.lebar, kantor.lebar, lebarGrid]);
cek('Komputer 1280: Sebaran Dana punya tab Penerimaan/Penyaluran, tabel, dan donat',
  sebaran && sebaran.tab.length === 2 && /Penerimaan/.test(sebaran.tab[0].teks) && /Penyaluran/.test(sebaran.tab[1].teks)
  && sebaran.tabel >= 4 && sebaran.donut === 1,
  sebaran && { tab: sebaran.tab, tabel: sebaran.tabel, donut: sebaran.donut });
cek('Komputer 1280: Kantor Layanan menampilkan saldo per kantor dalam tabel',
  kantor && kantor.tabel >= 1 && /Saldo per/i.test(kantor.sub),
  kantor && { tabel: kantor.tabel, sub: kantor.sub });

cek('Komputer 1280: menu kiri berkelompok persis seperti gambar',
  JSON.stringify(kom.nav.grup) === JSON.stringify(['Transaksi', 'Kas & Saldo', 'Program & Konten', 'Administrasi']),
  kom.nav.grup);
const urut = kom.nav.item;
const pos = (nama) => urut.findIndex((x) => x === nama);
cek('Komputer 1280: Log Aktivitas di Transaksi, Surat & Pengajuan di Administrasi',
  pos('Log Aktivitas') > pos('Laporan') && pos('Log Aktivitas') < pos('Saldo Kas & Bank')
  && pos('Surat') > pos('Saldo KLL & ULL (Rinci)') && pos('Pengajuan') > pos('Surat') && pos('Manajemen User') > pos('Pengajuan'),
  urut);
cek('Komputer 1280: urutan Program & Konten seperti gambar',
  pos('Fundraising') < pos('Broadcast') && pos('Broadcast') < pos('Media & Desain') && pos('Media & Desain') < pos('AI Asisten'),
  urut);

cek('Komputer 1280: lebar menu kiri mengikuti pengaturan (320 px)',
  kom.nav.lebar >= 315 && kom.nav.lebar <= 325, kom.nav.lebar);
cek('Komputer 1280: pegangan pengatur lebar menu tersedia', kom.nav.handle === true, kom.nav.handle);

/* ===== Mode Atur Layout: pengatur lebar tiap kolom KPI muncul ===== */
const sunting = potret(1280, { LZ_NAV_LEBAR: '1', LZ_EDIT: '1' });
cek('Atur Layout 1280: tiap kartu angka punya pengatur lebar kolom',
  sunting.kpi.length === 4 && sunting.kpi.every((k) => k.stepper === true),
  sunting.kpi.map((k) => [k.label, k.stepper]));

/* ===== HP 390 ===== */
const hp = potret(390, { LZ_PRESET: '180' });
const hpHimp = kpi(hp, 'Penghimpunan'), hpTasy = kpi(hp, 'Pentasyarufan');
const hpDon = kpi(hp, 'Donatur'), hpRapb = kpi(hp, 'RAPB');
cek('HP 390: kartu arus dana selebar layar dan bertumpuk',
  hpHimp && hpTasy && hpHimp.lebar >= 350 && hpTasy.lebar >= 350 && hpTasy.atas > hpHimp.atas,
  hpHimp && hpTasy && [hpHimp.lebar, hpTasy.lebar, hpHimp.atas, hpTasy.atas]);
cek('HP 390: dua kartu pendukung berbagi satu baris',
  hpDon && hpRapb && Math.abs(hpDon.atas - hpRapb.atas) <= 4 && hpDon.lebar < 250 && hpRapb.lebar < 250,
  hpDon && hpRapb && [hpDon.atas, hpRapb.atas, hpDon.lebar, hpRapb.lebar]);
cek('HP 390: pilihan periode mengecil jadi satu chip, tetap terbaca',
  hp.periode.opsi.every((o) => o.lebar === 0) && hp.periode.chip && hp.periode.chip.lebar > 0 && hp.periode.teks.length > 0,
  hp.periode);
const hpSebaran = wc(hp, 'Sebaran Dana'), hpKantor = wc(hp, 'Kantor Layanan');
cek('HP 390: Sebaran Dana dan Kantor Layanan bertumpuk selebar layar',
  hpSebaran && hpKantor && hpKantor.atas > hpSebaran.atas && hpSebaran.lebar >= 350 && hpKantor.lebar >= 350,
  hpSebaran && hpKantor && [hpSebaran.atas, hpKantor.atas, hpSebaran.lebar, hpKantor.lebar]);
cek('HP 390: tanpa geser samping', hp.scrollW <= 391, hp.scrollW);

console.log('\ntest_dasbor_v10.js  ' + ok + '/' + (ok + gagal) + (gagal ? '  ADA YANG GAGAL' : '  SEMUA LULUS'));
process.exit(gagal ? 1 : 0);
