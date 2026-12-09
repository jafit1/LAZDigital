/* Uji Dasbor v9 (permintaan pemilik, 9 Desember 2026).
 *
 * Yang dijaga, semuanya diukur lewat potret dashboard asli (engine asli atas
 * data tiruan, bukan menebak dari CSS):
 *  - Dua arus dana (Penghimpunan, Pentasyarufan) lebih besar dari dua kartu
 *    pendukung, karena itulah yang dicari orang saat membuka dasbor.
 *  - Di HP kartu arus dana selebar layar dan bertumpuk; dua kartu pendukung
 *    berbagi satu baris di bawahnya.
 *  - Grafik tren pindah ke selebar konten dan berada paling atas di antara
 *    kartu-kartu, bukan 62% di samping kartu lain.
 *  - Button Dock berisi tiga menu nyata: catat penghimpunan, catat
 *    pentasyarufan, surat (uiverse.io/mithun2003/friendly-mayfly-77).
 *    Diperbarui 9 Desember 2026 (dasbor v10): Pengajuan keluar dari dock
 *    karena sudah punya butir menu di Administrasi, sesuai gambar acuan.
 *  - Sakelar tema berbentuk sakelar geser (uiverse.io/Voxybuns/horrible-shrimp-47),
 *    bukan ikon bulat lagi.
 *  - Menu kiri dikelompokkan saat dilebarkan (Transaksi, Kas & Saldo,
 *    Program & Konten, Administrasi).
 *
 *   node tools/test_dasbor_v9.js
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
  else { gagal++; console.log('  GAGAL| ' + nama + (info === undefined ? '' : '  ' + JSON.stringify(info).slice(0, 400))); }
};
const kpi = (k, label) => k.kpi.find((x) => (x.label || '').indexOf(label) >= 0);

/* ===== Komputer 1280, menu kiri dilebarkan ===== */
const kom = potret(1280, { LZ_NAV_LEBAR: '1' });
const himp = kpi(kom, 'Penghimpunan'), tasy = kpi(kom, 'Pentasyarufan');
const don = kpi(kom, 'Donatur'), rapb = kpi(kom, 'RAPB');

cek('Komputer 1280: empat kartu angka masih ada', kom.kpi.length === 4, kom.kpi.map((x) => x.label));
cek('Komputer 1280: Penghimpunan dan Pentasyarufan sama besar',
  himp && tasy && Math.abs(himp.lebar - tasy.lebar) <= 8, himp && tasy && [himp.lebar, tasy.lebar]);
cek('Komputer 1280: kartu arus dana minimal 1,7x kartu pendukung',
  himp && don && rapb && himp.lebar >= don.lebar * 1.7 && himp.lebar >= rapb.lebar * 1.7,
  himp && don && rapb && [himp.lebar, don.lebar, rapb.lebar]);
cek('Komputer 1280: kartu pendukung berbagi satu baris di kanan',
  don && rapb && Math.abs(don.atas - rapb.atas) <= 4 && don.kiri < rapb.kiri, don && rapb && [don.atas, rapb.atas]);

const lebarGrid = Math.max(...kom.wc.map((w) => w.kiri + w.lebar)) - Math.min(...kom.wc.map((w) => w.kiri));
const tren = kom.wc.find((w) => w.judul && w.judul.indexOf('Tren Arus Dana') >= 0);
const atasTren = Math.min(...kom.wc.map((w) => w.atas));
cek('Komputer 1280: grafik tren selebar konten', tren && tren.lebar >= lebarGrid * 0.95, tren && [tren.lebar, lebarGrid]);
cek('Komputer 1280: grafik tren paling atas di antara kartu', tren && tren.atas === atasTren,
  kom.wc.slice(0, 3).map((w) => [w.judul, w.atas]));

cek('Komputer 1280: Button Dock berisi tiga tombol', kom.dock.length === 3, kom.dock.map((d) => d.judul));
const judulDock = kom.dock.map((d) => d.judul).join(' | ');
cek('Komputer 1280: dock memuat menu nyata (catat himpun, catat salur, surat)',
  kom.dock.length === 3 && /Penghimpunan/i.test(judulDock) && /Pentasyarufan/i.test(judulDock) && /Surat/i.test(judulDock), judulDock);
cek('Komputer 1280: tombol dock benar-benar tampil', kom.dock.every((d) => d.lebar > 0), kom.dock);
cek('Komputer 1280: tombol dock kotak dan sebaris', kom.dock.length === 3 && new Set(kom.dock.map((d) => d.atas)).size === 1 && Math.abs(kom.dock[0].lebar - kom.dock[0].tinggi) <= 2,
  kom.dock.map((d) => [d.lebar, d.tinggi]));

cek('Komputer 1280: sakelar tema berbentuk sakelar geser', !!kom.saklar && kom.saklar.lebar >= 50 && kom.saklar.lebar > kom.saklar.tinggi,
  kom.saklar);
cek('Komputer 1280: menu kiri dikelompokkan', ['Transaksi', 'Kas & Saldo', 'Administrasi'].every((g) => kom.nav.grup.indexOf(g) >= 0), kom.nav.grup);
cek('Komputer 1280: tiap judul grup muncul sekali (tidak terpecah dua)', new Set(kom.nav.grup).size === kom.nav.grup.length, kom.nav.grup);
cek('Komputer 1280: seluruh menu asli tetap ada', ['Dashboard', 'Penghimpunan', 'Pentasyarufan', 'Surat', 'Pengajuan', 'Log Aktivitas'].every((n) => kom.nav.item.indexOf(n) >= 0), kom.nav.item);

/* ===== HP 390 ===== */
const hp = potret(390);
const hpHimp = kpi(hp, 'Penghimpunan'), hpTasy = kpi(hp, 'Pentasyarufan');
const hpDon = kpi(hp, 'Donatur'), hpRapb = kpi(hp, 'RAPB');
cek('HP 390: kartu arus dana selebar layar dan bertumpuk',
  hpHimp && hpTasy && hpHimp.lebar >= 350 && hpTasy.lebar >= 350 && hpTasy.atas > hpHimp.atas,
  hpHimp && hpTasy && [hpHimp.lebar, hpTasy.lebar, hpHimp.atas, hpTasy.atas]);
cek('HP 390: dua kartu pendukung berbagi satu baris',
  hpDon && hpRapb && Math.abs(hpDon.atas - hpRapb.atas) <= 4 && hpDon.lebar < 250 && hpRapb.lebar < 250,
  hpDon && hpRapb && [hpDon.atas, hpRapb.atas, hpDon.lebar, hpRapb.lebar]);
cek('HP 390: dock dan sakelar tema disembunyikan supaya kepala dasbor lega',
  hp.dock.length === 3 && hp.dock.every((d) => d.lebar === 0), hp.dock);
cek('HP 390: tanpa geser samping', hp.scrollW <= 391, hp.scrollW);

console.log('\ntest_dasbor_v9.js  ' + ok + '/' + (ok + gagal) + (gagal ? '  ADA YANG GAGAL' : '  SEMUA LULUS'));
process.exit(gagal ? 1 : 0);
