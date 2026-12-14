'use strict';
/* Uji kontrak gateway: file wajib, tanpa rahasia, skema start, reconnect
 * berjenjang, pemasangan otomatis di server, dan API agen. Dijalankan dari
 * folder gateway:
 *   node src/uji-kontrak.js
 */
const fs = require('fs');
const path = require('path');

const AKAR = path.join(__dirname, '..');
let ok = 0, gagal = 0;
function cek(nama, syarat, info) {
  if (syarat) { ok++; console.log('  OK   |', nama); }
  else { gagal++; console.log('  GAGAL|', nama, info === undefined ? '' : JSON.stringify(info).slice(0, 260)); }
}
function baca(rel) {
  const f = path.join(AKAR, rel);
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
}
function ada(rel) { return fs.existsSync(path.join(AKAR, rel)); }

cek('package.json: start menjalankan supervisor, agen tetap main', (() => {
  try { const p = JSON.parse(baca('package.json')); return p.main === 'src/agen.js' && /supervisor\.js/.test(p.scripts.start || '') && /agen\.js/.test(p.scripts.agen || ''); }
  catch (e) { return false; }
})());
cek('src/agen.js ada', ada('src/agen.js'));
cek('README ada dan menyebut auto-on', /auto/i.test(baca('README.md')) && /restart|mulai ulang|nyala/i.test(baca('README.md')));
cek('.env.example ada tanpa token sungguhan', ada('.env.example') && !/BLAST_AGEN_TOKEN=[0-9a-f]{32,}/i.test(baca('.env.example')));
cek('.gitignore melindungi rahasia dan sesi', /\.env/.test(baca('.gitignore')) && /sessions\//.test(baca('.gitignore')));

const agen = baca('src/agen.js');
cek('agen memakai Baileys useMultiFileAuthState', /useMultiFileAuthState/.test(agen));
cek('agen menulis QR ke sesi', /qr\.png|fileQr/.test(agen) && /qrcode/.test(agen));
cek('agen punya health endpoint', /\/health/.test(agen));
cek('agen reconnect berjenjang (bukan tetap 3000)', /RECONNECT|jedaReconnect|backoff|eksponensial/i.test(agen));
cek('agen tidak menembak ulang tiap 3 detik saat loggedOut', !/setTimeout\(buatSoket,\s*3000\)/.test(agen));
cek('agen tidak menelan galat buatSoket tanpa jadwal ulang', !/setTimeout\(buatSoket,\s*3000\)/.test(agen));
cek('agen lapor status ke server', /lapor-perangkat/.test(agen) && /halo/.test(agen));
cek('sesi dicabut dibersihkan agar QR baru muncul sendiri', /sesi dicabut/.test(agen) && /rmSync\(FOLDER_AUTH/.test(agen));

const pkgSup = baca('package.json');
cek('ada skrip supervisor', /supervisor/.test(pkgSup) || ada('src/supervisor.js'));
cek('supervisor memasang dependensi sendiri bila belum ada',
  /siapkanDependensi/.test(baca('src/supervisor.js')) && /npm ci|'ci'/.test(baca('src/supervisor.js')));

cek('ada berkas start Windows', ada('start.bat') || ada('run-gateway.cmd'));
cek('ada pemasang autostart Windows', ada('autostart-install.ps1') || ada('autostart-install.bat'));

/* Server pribadi: dua jalur, Windows dan Linux. Keduanya harus
   "nyala sendiri setelah reboot" dan "dinyalakan ulang bila mati". */
const psServer = baca('pasang-server.ps1');
cek('pemasang server Windows ada', psServer.length > 0);
cek('pemasang Windows nyala saat boot tanpa login', /AtStartup/.test(psServer) && /SYSTEM/.test(psServer));
cek('pemasang Windows tolak dua instance', /MultipleInstances\s+IgnoreNew/.test(psServer));
cek('pemasang Windows tanpa batas waktu eksekusi', /ExecutionTimeLimit\s+\(\[TimeSpan\]::Zero\)/.test(psServer));

const shLinux = baca('pasang-linux.sh');
cek('pemasang server Linux ada', shLinux.length > 0);
cek('layanan Linux dinyalakan ulang tanpa batas', /Restart=always/.test(shLinux) && /StartLimitIntervalSec=0/.test(shLinux));
cek('layanan Linux menunggu jaringan siap', /network-online\.target/.test(shLinux));
cek('skrip Linux berakhiran LF, bukan CRLF', shLinux.length > 0 && !/\r/.test(shLinux) && !/\r/.test(baca('start-linux.sh')));

/* Sesi harus bisa ikut pindah utuh. Paket siap-pakai membawa .env dan
   sessions/, dan membuang yang harus dibuat ulang di server. */
const paket = baca('buat-paket.ps1');
cek('ada pembuat paket siap-pakai', paket.length > 0);
cek('paket membawa .env dan sesi', /\$lewatiDir[\s\S]*sessions/.test(paket) || (/\.env/.test(paket) && /sessions/.test(paket)));
cek('paket membuang node_modules, logs, dan qr sementara', /node_modules/.test(paket) && /logs/.test(paket) && /qr\.png/.test(paket));
cek('paket memperingatkan isinya rahasia', /rahasia/i.test(paket));
cek('paket menulis entri ZIP dengan pemisah / (Linux)', /ZipArchive/.test(paket) && /Replace\('\\',\s*'\/'\)/.test(paket));
cek('paket memeriksa ulang nama entri sebelum selesai', /Contains\('\\'\)/.test(paket));

const susunanSesi = /path\.isAbsolute\(mentah\)/.test(agen) && /path\.resolve\(__dirname/.test(agen);
cek('folder sesi tidak bergantung folder kerja proses', susunanSesi);
cek('health melaporkan sesi terbaca atau baru', /sesi[^]*tersimpan[^]*baru/.test(agen));

/* .env hanya ada di pemakaian nyata, tidak di paket bersih. Bila ada,
   isinya wajib lengkap: token mustahil "kosong" tanpa ketahuan. */
const envNyata = baca('.env');
if (envNyata.trim()) {
  const token = (envNyata.match(/^BLAST_AGEN_TOKEN=(.+)$/m) || [])[1] || '';
  const url = (envNyata.match(/^LAZ_API_URL=(.+)$/m) || [])[1] || '';
  cek('.env nyata: token terisi dan panjang', token.length >= 32 && !/ganti-dengan|xxxx/i.test(token));
  cek('.env nyata: URL API terisi', /^https?:\/\//.test(url.trim()));
  cek('.env dilindungi .gitignore', /\.env/.test(baca('.gitignore')));
} else {
  cek('tanpa .env: contoh env tidak memuat token sungguhan', !/BLAST_AGEN_TOKEN=[0-9a-f]{32,}/i.test(baca('.env.example')));
}

console.log('\nuji-kontrak gateway: ' + ok + '/' + (ok + gagal) + (gagal ? ' ADA YANG GAGAL' : ' SEMUA LULUS'));
process.exit(gagal ? 1 : 0);
