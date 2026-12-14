'use strict';

/* Supervisor gateway: satu proses yang menjaga agen tetap hidup.
 *
 * Kenapa ada. Baileys bisa mati karena jaringan, sesi korup sesaat,
 * atau galat tak terduga. Tanpa supervisor, proses mati dan tidak ada
 * QR/status yang diperbarui sampai orang menyalakannya lagi.
 * Supervisor ini pola paling sederhana yang anti gagal:
 *   - jalankan agen sebagai anak;
 *   - bila mati bukan karena berhenti yang disengaja, mulai ulang
 *     setelah jeda berjenjang 3s, 6s, 12s ... sampai 60s;
 *   - reset jeda begitu agen bertahan hidup lebih dari 60 detik;
 *   - keluar bila agen keluar dengan kode konfigurasi (env hilang /
 *     token salah dikonfigurasi disengaja) supaya tidak loop selamanya
 *     pada kesalahan yang hanya bisa dibetulkan manusia.
 * Berhenti bersih: SIGINT/SIGTERM meneruskan sinyal ke anak.
 */
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const LOG = process.env.GATEWAY_LOG || path.join(ROOT, 'logs', 'supervisor.log');
fs.mkdirSync(path.dirname(LOG), { recursive: true });

let berhenti = false;
let anak = null;
let jedaMs = 3000;
const JEDA_MAKS = 60000;

function catat(teks) {
  const baris = `[${new Date().toISOString()}] ${teks}\n`;
  process.stdout.write(baris);
  try { fs.appendFileSync(LOG, baris); } catch (_) {}
}

/* Paket siap-pakai sengaja tidak membawa node_modules (berat dan
   platform-specific). Supervisor memasangnya sendiri sekali, supaya
   "ekstrak lalu npm start" benar-benar langsung jalan. */
function siapkanDependensi() {
  const wajib = ['@whiskeysockets/baileys', 'qrcode', 'pino'];
  const kurang = wajib.filter((m) => !fs.existsSync(path.join(ROOT, 'node_modules', ...m.split('/'))));
  if (!kurang.length) return;
  catat(`dependensi belum lengkap (${kurang.join(', ')}); menjalankan npm ci`);
  const hasil = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm',
    ['ci', '--omit=dev', '--ignore-scripts'],
    { cwd: ROOT, stdio: 'inherit', windowsHide: true, shell: process.platform === 'win32' });
  if (hasil.status !== 0) {
    catat('npm ci gagal. Periksa koneksi npm dan pesan di atas, lalu jalankan lagi.');
    process.exit(2);
  }
  catat('dependensi selesai dipasang.');
}

function mulaiAnak() {
  if (berhenti) return;
  const envPath = path.join(ROOT, '.env');
  const args = fs.existsSync(envPath) ? ['--env-file=.env', 'src/agen.js'] : ['src/agen.js'];
  catat(`menyalakan agen (jeda awal ${Math.round(jedaMs / 1000)}s)`);
  const mulaiPada = Date.now();
  anak = spawn(process.execPath, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  anak.stdout.on('data', (d) => process.stdout.write(d));
  anak.stderr.on('data', (d) => process.stderr.write(d));
  anak.on('error', (e) => catat(`gagal menyalakan agen: ${e.message}`));
  anak.on('exit', (kode, sinyal) => {
    const hidup = Date.now() - mulaiPada;
    anak = null;
    if (berhenti) { catat(`agen berhenti (${sinyal || kode}) sesuai permintaan`); return; }
    if (kode === 2) {
      catat('agen keluar untuk konfigurasi (kode 2). Periksa .env; supervisor berhenti agar tidak loop.');
      process.exit(2);
    }
    if (hidup > 60000) jedaMs = 3000;
    const tunggu = jedaMs;
    jedaMs = Math.min(jedaMs * 2, JEDA_MAKS);
    catat(`agen mati (kode ${kode}${sinyal ? ', sinyal ' + sinyal : ''}, hidup ${Math.round(hidup / 1000)}s). Mulai ulang dalam ${Math.round(tunggu / 1000)} detik.`);
    setTimeout(mulaiAnak, tunggu).unref?.();
  });
}

function berhentiBersih() {
  if (berhenti) return;
  berhenti = true;
  catat('berhenti diminta; meneruskan ke agen');
  try { anak?.kill('SIGTERM'); } catch (_) {}
  setTimeout(() => process.exit(0), 3000).unref?.();
}
process.on('SIGINT', berhentiBersih);
process.on('SIGTERM', berhentiBersih);

siapkanDependensi();
mulaiAnak();
