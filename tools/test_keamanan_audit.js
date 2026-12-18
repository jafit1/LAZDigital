/* Uji keamanan hasil audit 18 Desember 2026 (gitleaks, osv-scanner, Semgrep).
 *
 * Tiga temuan nyata yang dijaga di sini:
 *   1. Tiga alat audit Python menyimpan token sesi produksi sebagai teks
 *      biasa di repositori publik (gitleaks: generic-api-key). Token itu
 *      memang sudah mati (401), tetapi tidak boleh ada lagi yang serupa.
 *   2. xlsx@0.18.5 dipakai di server dan dikirim ke peramban
 *      (src/public/js/vendor/xlsx.full.min.js). osv-scanner menandai dua
 *      kerentanan HIGH: CVE-2023-30533 (prototype pollution, < 0.19.3) dan
 *      CVE-2024-22363 (ReDoS, < 0.20.2). Impor spreadsheet adalah masukan
 *      pengguna, jadi berkas yang diunggah bisa memicunya.
 *   3. simpanSalinan/hapusSalinan di api/backup.js menerima nama apa adanya
 *      (Semgrep: path-join-resolve-traversal). Pada mode berkas lokal,
 *      nama "../../x" menulis atau menghapus di luar data/cadangan/.
 *
 *   node tools/test_keamanan_audit.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const AKAR = path.join(__dirname, '..');
let ok = 0, gagal = 0;
function cek(n, c, i) {
  if (c) { ok++; console.log('  OK   |', n); }
  else { gagal++; console.log('  GAGAL|', n, i !== undefined ? '-> ' + JSON.stringify(i) : ''); }
}
const versi = (s) => { const m = String(s).match(/(\d+)\.(\d+)\.(\d+)/); return m ? m.slice(1).map(Number) : null; };
const banding = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };

(async () => {
  /* ---------- A. Tidak ada token keras di alat Python ---------- */
  const polaToken = /TOKEN\s*=\s*["'][0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}["']/i;
  const keras = fs.readdirSync(path.join(AKAR, 'tools')).filter((f) => f.endsWith('.py'))
    .filter((f) => polaToken.test(fs.readFileSync(path.join(AKAR, 'tools', f), 'utf8')));
  cek('tidak ada token sesi keras (UUID) di alat Python tools/*.py', keras.length === 0, keras);

  /* ---------- B. xlsx aman di server dan peramban ---------- */
  const pkg = JSON.parse(fs.readFileSync(path.join(AKAR, 'package.json'), 'utf8'));
  const xlsxNode = require(path.join(AKAR, 'node_modules', 'xlsx', 'package.json')).version;
  const xlsxVendor = require(path.join(AKAR, 'src', 'public', 'js', 'vendor', 'xlsx.full.min.js')).version;
  cek('xlsx node_modules >= 0.20.3 (CVE-2023-30533, CVE-2024-22363)', banding(versi(xlsxNode), [0, 20, 3]) >= 0, xlsxNode);
  cek('xlsx.full.min.js vendor peramban >= 0.20.3', banding(versi(xlsxVendor), [0, 20, 3]) >= 0, xlsxVendor);
  cek('package.json tidak lagi mengunci xlsx ke 0.18.x', !/0\.18\.\d/.test(String(pkg.dependencies.xlsx)), pkg.dependencies.xlsx);

  /* ---------- B2. blast.js tidak membiarkan nama medan menembus prototipe ---------- */
  const blast = fs.readFileSync(path.join(AKAR, 'src', 'public', 'blast.js'), 'utf8');
  cek('blast.js menolak segmen __proto__/constructor/prototype saat merakit setelan',
    /__proto__/.test(blast) && /constructor/.test(blast) && /prototype/.test(blast)
    && /hasOwnProperty\.call\(simpul/.test(blast), 'penjaga jalur setelan tidak ditemukan');

  /* ---------- C. Nama salinan cadangan tidak keluar folder ---------- */
  const KERJA = fs.mkdtempSync(path.join(os.tmpdir(), 'uji-audit-keamanan-'));
  const cwdAsal = process.cwd();
  process.chdir(KERJA);
  for (const k of ['DATABASE_URL', 'POSTGRES_URL', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN',
    'GDRIVE_REFRESH_TOKEN', 'GDRIVE_CLIENT_ID', 'GDRIVE_CLIENT_SECRET', 'GDRIVE_FOLDER_ID']) delete process.env[k];
  process.env.CRON_SECRET = 'rahasia-cron-uji-audit';
  process.env.SETUP_ADMIN_PASSWORD = 'Contoh1234';
  try {
    const backup = require(path.join(AKAR, 'api', 'backup.js'));
    const luar = path.join(KERJA, 'luar-jahat.json');
    await backup._internal.simpanSalinan('../../luar-jahat', '{}', 'manual');
    cek('simpanSalinan tidak menulis ke luar data/cadangan', !fs.existsSync(luar), luar);
    fs.writeFileSync(luar, 'jangan dihapus');
    cek('hapusSalinan tersedia untuk diuji', typeof backup._internal.hapusSalinan === 'function');
    if (typeof backup._internal.hapusSalinan === 'function') await backup._internal.hapusSalinan('../../luar-jahat');
    cek('hapusSalinan tidak menghapus berkas di luar data/cadangan', fs.existsSync(luar), luar);
    cek('nama sah tetap bisa disimpan dan dibaca', await (async () => {
      await backup._internal.simpanSalinan('manual-uji_1', '{"ok":true}', 'manual');
      return (await backup._internal.bacaSalinan('manual-uji_1')) === '{"ok":true}';
    })());
  } finally {
    process.chdir(cwdAsal);
    fs.rmSync(KERJA, { recursive: true, force: true });
  }

  console.log('\ntest_keamanan_audit.js  ' + ok + '/' + (ok + gagal) + (gagal ? ' ADA YANG GAGAL' : ' SEMUA LULUS'));
  process.exit(gagal ? 1 : 0);
})().catch((e) => { console.error('GAGAL TOTAL:', e); process.exit(1); });
