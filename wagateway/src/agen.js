'use strict';

/* Gateway ini sengaja hanya menjadi pekerja. Ia tidak menyimpan antrean bisnis,
   tidak menerima token sesi amil, dan tidak mengaku terkirim sebelum WhatsApp
   mengembalikan id pesan. Semua aturan antrean tetap berada di LAZDigital. */

const fs = require('fs');
const path = require('path');
const http = require('http');
const qrcode = require('qrcode');
const pino = require('pino');
const makeWASocket = require('@whiskeysockets/baileys').default;
const {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
} = require('@whiskeysockets/baileys');

const URL_API = process.env.LAZ_API_URL || '';
const TOKEN = process.env.BLAST_AGEN_TOKEN || '';
const AGEN = process.env.BLAST_AGEN_NAMA || 'gateway-lokal';
const NAMA_PERANGKAT = process.env.BLAST_PERANGKAT_NAMA || '';
const JEDA = Number(process.env.BLAST_POLL_MS || 3000);
const PORT = Number(process.env.SERVER_PORT || process.env.PORT || 3333);
/* Folder sesi harus selalu jatuh di folder gateway, bukan di folder kerja
   proses. Dulu `BLAST_SESI=./sessions` relatif terhadap cwd, sehingga
   gateway yang dinyalakan dari folder lain akan memindai QR ke tempat
   yang salah dan sesi terbaca "hilang" setelah restart. */
const AKAR_SESI = (() => {
  const mentah = (process.env.BLAST_SESI || './sessions').trim();
  return path.isAbsolute(mentah) ? mentah : path.resolve(__dirname, '..', mentah);
})();
const FOLDER_AUTH = path.join(AKAR_SESI, 'whatsapp');
let PERANGKAT = process.env.BLAST_PERANGKAT_ID || '';
const filePerangkat = path.join(AKAR_SESI, 'perangkat.json');
const fileQr = path.join(AKAR_SESI, 'qr.png');
let soket = null;
let status = 'terputus';
let nomor = '';
let qrTerakhir = '';
let berhenti = false;
let sedangAmbil = false;
/* Reconnect berjenjang: kegagalan jaringan sementara tidak boleh
   menembak ulang tiap 3 detik selamanya (log lama: ribuan QR dan
   fetch failed berurutan). Mulai 3 detik, ganda sampai 60 detik,
   dan reset begitu tersambung. loggedOut tidak pernah dijadwalkan:
   QR baru tidak akan muncul dari sesi yang sudah dicabut. */
const RECONNECT_AWAL_MS = 3000;
const RECONNECT_MAKS_MS = 60000;
let reconnectMs = RECONNECT_AWAL_MS;
let timerReconnect = null;
function jadwalReconnect(alasan) {
  if (berhenti || timerReconnect) return;
  const jeda = reconnectMs;
  reconnectMs = Math.min(reconnectMs * 2, RECONNECT_MAKS_MS);
  console.log(`[reconnect] ${alasan || 'terputus'}; coba lagi dalam ${Math.round(jeda / 1000)} detik`);
  timerReconnect = setTimeout(async () => {
    timerReconnect = null;
    if (berhenti) return;
    try { await buatSoket(); }
    catch (e) {
      console.error('[reconnect] buat soket gagal:', e.message);
      jadwalReconnect('gagal buat soket');
    }
  }, jeda);
  if (timerReconnect.unref) timerReconnect.unref();
}


function bacaPerangkatLokal() {
  try {
    const isi = JSON.parse(fs.readFileSync(filePerangkat, 'utf8'));
    return isi && isi.id ? String(isi.id) : '';
  } catch (_) { return ''; }
}

function simpanPerangkatLokal(id, nama, nomorPerangkat) {
  fs.mkdirSync(AKAR_SESI, { recursive: true });
  fs.writeFileSync(filePerangkat, JSON.stringify({ id, nama: nama || '', nomor: nomorPerangkat || '', disimpan: new Date().toISOString() }, null, 2));
}

async function cariPerangkat() {
  if (PERANGKAT) {
    simpanPerangkatLokal(PERANGKAT, '', '');
    return PERANGKAT;
  }
  const tersimpan = bacaPerangkatLokal();
  if (tersimpan) {
    PERANGKAT = tersimpan;
    console.log(`Perangkat dari sesi lokal: ${PERANGKAT}`);
    return PERANGKAT;
  }
  if (!URL_API || !TOKEN) throw new Error('LAZ_API_URL dan BLAST_AGEN_TOKEN wajib diisi.');
  const hasil = await panggil('halo', {});
  const daftar = Array.isArray(hasil.perangkat) ? hasil.perangkat.filter((p) => p.aktif !== false) : [];
  let pilihan = daftar.filter((p) =>
    NAMA_PERANGKAT && String(p.nama).toLowerCase() === NAMA_PERANGKAT.toLowerCase()
  );

  /* Bila pengaturan kosong, gateway boleh memilih otomatis hanya pada keadaan
     yang tidak rancu. Satu perangkat saja cukup untuk menampilkan QR; bila
     beberapa perangkat ada, yang sudah tersambung diprioritaskan. */
  if (!pilihan.length && daftar.length === 1) pilihan = daftar;
  if (!pilihan.length) {
    const tersambung = daftar.filter((p) => p.status === 'tersambung');
    if (tersambung.length === 1) pilihan = tersambung;
  }
  if (pilihan.length !== 1) {
    if (!daftar.length) {
      throw new Error('Belum ada perangkat Gateway sendiri. Buat satu di Broadcast > Perangkat, lalu jalankan gateway lagi.');
    }
    throw new Error(`Perangkat tidak dapat dipilih otomatis karena ada ${daftar.length} perangkat. Isi BLAST_PERANGKAT_ID di .env.`);
  }

  const cocok = pilihan[0];
  PERANGKAT = cocok.id;
  simpanPerangkatLokal(cocok.id, cocok.nama, cocok.nomor);
  console.log(`Perangkat ditemukan dan disimpan lokal: ${cocok.nama} (${PERANGKAT})`);
  return PERANGKAT;
}

async function panggil(tindakan, data) {
  const res = await fetch(URL_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Agen-Token': TOKEN },
    body: JSON.stringify({ tindakan, data: { ...(data || {}), perangkatId: PERANGKAT, agen: AGEN } }),
  });
  const hasil = await res.json().catch(() => ({}));
  if (!res.ok || hasil.ok === false) throw new Error(hasil.pesan || `API ${res.status}`);
  return hasil;
}

async function lapor(tambahan = {}) {
  try {
    await panggil('lapor-perangkat', {
      status, nomor, qr: qrTerakhir, keterangan: status === 'tersambung' ? 'Gateway terhubung.' : 'Menunggu sambungan WhatsApp.',
      ...tambahan,
    });
  } catch (e) { console.error('[lapor]', e.message); }
}

async function buatSoket() {
  const { state, saveCreds } = await useMultiFileAuthState(FOLDER_AUTH);
  const versi = await fetchLatestBaileysVersion().catch(() => null);
  soket = makeWASocket({
    ...(versi ? { version: versi.version } : {}),
    auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, pino({ level: 'silent' })) },
    logger: pino({ level: 'silent' }),
    markOnlineOnConnect: false,
    syncFullHistory: false,
    shouldIgnoreJid: (jid) => jid === 'status@broadcast' || jid.endsWith('@g.us'),
  });
  soket.ev.on('creds.update', saveCreds);
  soket.ev.on('connection.update', async (u) => {
    if (u.qr) {
      status = 'menunggu';
      qrTerakhir = await qrcode.toDataURL(u.qr, { width: 264 });
      fs.writeFileSync(fileQr, Buffer.from(qrTerakhir.split(',')[1], 'base64'));
      console.log(`QR tersedia di ${fileQr}`);
      await lapor();
    }
    if (u.connection === 'open') {
      status = 'tersambung'; qrTerakhir = '';
      reconnectMs = RECONNECT_AWAL_MS;
      nomor = soket.user?.id?.split(':')[0] || '';
      console.log(`Terhubung sebagai ${nomor}`);
      await lapor();
    }
    if (u.connection === 'close') {
      status = 'terputus'; await lapor({ qr: '' });
      if (berhenti) return;
      const kode = u.lastDisconnect?.error?.output?.statusCode;
      if (kode === DisconnectReason.loggedOut) {
        /* Sesi dicabut dari HP. Kredensial lama tidak akan pernah bisa
           dipakai lagi, jadi dibersihkan supaya gateway membuat QR baru
           sendiri. Jeda reconnect tidak direset, jadi tidak ada
           tembakan QR beruntun bila pencabutan terjadi berulang. */
        console.log('[wa] sesi dicabut (loggedOut); kredensial lama dibersihkan, QR baru akan dibuat.');
        try { fs.rmSync(FOLDER_AUTH, { recursive: true, force: true }); }
        catch (e) { console.error('[wa] gagal membersihkan folder sesi:', e.message); }
        qrTerakhir = '';
        jadwalReconnect('sesi dicabut, perlu QR baru');
        return;
      }
      jadwalReconnect(`close ${kode || ''}`);
    }
  });
  soket.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const pesan of messages) await terima(pesan);
  });
  soket.ev.on('messages.update', async (perubahan) => {
    const hasil = [];
    for (const item of perubahan) {
      const idLuar = item.key?.id;
      if (!idLuar) continue;
      const s = item.update?.status;
      if (s === 3) hasil.push({ idLuar, status: 'sampai' });
      if (s === 4) hasil.push({ idLuar, status: 'dibaca' });
    }
    if (hasil.length) await panggil('lapor-status', { hasil });
  });
}

async function terima(pesan) {
  const jid = pesan.key?.remoteJid;
  if (!jid || jid === 'status@broadcast' || jid.endsWith('@g.us')) return;
  const teks = pesan.message?.conversation || pesan.message?.extendedTextMessage?.text || '';
  if (!teks && !pesan.key?.id) return;
  await panggil('masuk', {
    nomor: jid.split('@')[0], teks, nama: pesan.pushName || '', idLuar: pesan.key.id,
    waktu: pesan.messageTimestamp ? new Date(Number(pesan.messageTimestamp) * 1000).toISOString() : undefined,
  }).catch((e) => console.error('[masuk]', e.message));
}

async function kirimPekerjaan() {
  if (sedangAmbil || status !== 'tersambung' || !soket) return;
  sedangAmbil = true;
  try {
    const hasil = await panggil('ambil', { maks: 5 });
    const laporan = [];
    for (const kerja of hasil.pekerjaan || []) {
      try {
        let isi = {};
        if (kerja.berkasId) isi = (await panggil('berkas', { berkasId: kerja.berkasId })).berkas || {};
        const tujuan = `${String(kerja.nomor).replace(/\D/g, '')}@s.whatsapp.net`;
        const pesan = kerja.teks ? { text: kerja.teks } : { text: '' };
        if (isi.data && isi.mime) {
          pesan.document = Buffer.from(isi.data, 'base64');
          pesan.mimetype = isi.mime;
          pesan.fileName = kerja.namaBerkas || 'lampiran';
          delete pesan.text;
        }
        const terkirim = await soket.sendMessage(tujuan, pesan);
        laporan.push({ pesanId: kerja.pesanId, status: 'terkirim', idLuar: terkirim.key.id });
      } catch (e) {
        laporan.push({ pesanId: kerja.pesanId, status: 'gagal', sementara: true, galat: e.message });
      }
    }
    if (laporan.length) await panggil('lapor', { hasil: laporan });
  } catch (e) { console.error('[ambil]', e.message); }
  finally { sedangAmbil = false; }
}

async function hapusSesiWhatsApp() {
  try { await soket?.logout(); } catch (_) {}
  soket = null;
  try { fs.rmSync(AKAR_SESI, { recursive: true, force: true }); } catch (e) { console.error('[sesi]', e.message); }
  qrTerakhir = '';
  status = 'terputus';
}

function mulaiHttp() {
  const server = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      /* `sesi` menjawab pertanyaan yang paling sering muncul sesudah
         pindah server: kredensial terbaca atau belum. */
      const sesi = fs.existsSync(path.join(FOLDER_AUTH, 'creds.json')) ? 'tersimpan' : 'baru';
      return res.end(JSON.stringify({ ok: true, status, sesi, perangkatId: PERANGKAT }));
    }
    if (req.url === '/qr.png') {
      if (fs.existsSync(fileQr)) {
        res.writeHead(200, { 'Content-Type': 'image/png' });
        return res.end(fs.readFileSync(fileQr));
      }
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('QR not ready');
    }
    if (req.url === '/' || req.url === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(`<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>WhatsApp Gateway — LAZDigital</title>
  <style>
    body { background:#0b0f19; color:#e2e8f0; font-family:-apple-system,sans-serif; text-align:center; padding:30px 16px; margin:0; }
    .box { max-width:400px; margin:0 auto; background:#111827; border:1px solid #1f293d; border-radius:12px; padding:24px; }
    h1 { font-size:1.3rem; margin-bottom:8px; color:#25d366; }
    p { font-size:0.9rem; color:#94a3b8; line-height:1.5; }
    .qr-wrap { margin:20px 0; background:#fff; padding:12px; border-radius:8px; display:inline-block; }
    img { width:240px; height:240px; display:block; object-fit:contain; }
    .status { font-weight:600; font-size:0.85rem; padding:6px 12px; border-radius:20px; background:rgba(37,211,102,0.15); color:#25d366; display:inline-block; }
  </style>
</head>
<body>
  <div class="box">
    <h1>📱 WhatsApp Gateway</h1>
    <p>Buka WhatsApp &gt; Perangkat Tertaut &gt; Tautkan Perangkat</p>
    <div class="qr-wrap">
      <img src="/qr.png" id="qr" alt="QR Code" onerror="this.alt='QR Belum Tersedia / Sesi Tersambung'">
    </div>
    <div id="stat" class="status">Status: Menunggu Scan...</div>
  </div>
  <script>
    setInterval(() => {
      document.getElementById('qr').src = '/qr.png?t=' + Date.now();
      fetch('/health').then(r=>r.json()).then(d=>{
        document.getElementById('stat').innerText = 'Status: ' + d.status.toUpperCase();
      }).catch(()=>{});
    }, 4000);
  </script>
</body>
</html>`);
    }
    res.writeHead(404);
    return res.end('Not found');
  });
  server.listen(PORT, '0.0.0.0', () => console.log(`Health server aktif di 0.0.0.0:${PORT}`));
}

async function mulai() {
  mulaiHttp();
  if (!URL_API || !TOKEN) throw new Error('LAZ_API_URL dan BLAST_AGEN_TOKEN wajib diisi di .env');
  const adaSesi = fs.existsSync(path.join(FOLDER_AUTH, 'creds.json'));
  console.log(`[mulai] sesi WhatsApp: ${adaSesi ? 'terbaca dari ' + FOLDER_AUTH : 'belum ada, QR baru akan dibuat di ' + fileQr}`);
  await cariPerangkat();
  try {
    await buatSoket();
  } catch (e) {
    console.error('[mulai] soket pertama gagal:', e.message);
    jadwalReconnect('gagal mulai');
  }
  setInterval(() => lapor(), 30000);
  setInterval(kirimPekerjaan, JEDA);
  setInterval(async () => {
    try {
      const hasil = await panggil('lapor-perangkat', { status, nomor, qr: qrTerakhir });
      if (hasil.perintah === 'putuskan' || hasil.perintah === 'ganti-nomor') {
        berhenti = true;
        await hapusSesiWhatsApp();
        await lapor({ keterangan: 'Sesi WhatsApp sudah diputuskan. Jalankan gateway lagi untuk QR baru.' });
      }
    } catch (_) {}
  }, 5000);
}

process.on('SIGINT', () => { berhenti = true; soket?.end?.(); process.exit(0); });
process.on('SIGTERM', () => { berhenti = true; soket?.end?.(); process.exit(0); });
module.exports = { panggil };
if (require.main === module) mulai().catch((e) => {
  console.error(e);
  /* Kode 2 = konfigurasi salah (env hilang). Supervisor berhenti pada
     kode ini supaya tidak loop selamanya pada kesalahan manusia. */
  const pesan = String((e && e.message) || '');
  process.exit(/wajib diisi/.test(pesan) ? 2 : 1);
});
