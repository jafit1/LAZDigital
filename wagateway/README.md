# Gateway WhatsApp LAZDigital

Gateway ini menghubungkan WhatsApp Web mandiri (Baileys) ke
`api/blast-agen` LAZDigital. Gateway menarik pekerjaan dari
LAZDigital, sehingga tidak memerlukan webhook masuk dari internet.

## Satu kali pindai, lalu tidak pernah lagi

Sesi WhatsApp disimpan di `sessions/whatsapp/`. Sesudah QR dipindai
sekali, folder itu menjadi "kunci" nomor pengirim: setiap kali
server, komputer, atau proses gateway restart, gateway tersambung
lagi sendiri tanpa QR baru. Yang membuatnya hilang hanya tiga hal:

1. Folder `sessions/whatsapp` dihapus atau tidak ikut dipindah.
2. Nomor itu melepas perangkat dari WhatsApp > Perangkat tertaut.
3. Nomor itu logout dari semua perangkat.

Karena itu, saat memindahkan gateway ke server lain, **salin folder
`sessions/`** bersama `.env`, bukan hanya kode programnya.

## Skema paling mudah (satu proses, auto-konek, auto-on)

```
WhatsApp HP pengirim <---> Baileys (src/agen.js) <---> https://lazdigital.my.id/api/blast-agen
                                   ^
                                   | dijaga
                          src/supervisor.js
                                   ^
                                   | Task Scheduler (Windows) / perintah start (server)
                          start.bat / autostart-install.ps1
```

- **Satu sesi persisten.** Kredensial WhatsApp disimpan di folder
  sesi (`sessions/whatsapp/`). Selama folder itu tidak dihapus,
  gateway menyambung ulang sendiri tanpa QR baru sesudah restart,
  putus jaringan, atau komputer mati.
- **Auto-konek.** Bila koneksi WhatsApp putus karena jaringan,
  agen menyambung ulang berjenjang (3s, 6s, 12s ... sampai 60s) dan
  reset begitu tersambung. Bila sesi dicabut dari HP
  (`loggedOut`), kredensial lama dibersihkan dan gateway membuat QR
  baru sendiri, jadi tidak berhenti diam-diam menunggu selamanya.
  Jeda reconnect tidak direset pada kasus ini supaya QR tidak
  ditembak beruntun.
- **Auto-on.** `npm start` menjalankan supervisor, bukan agen
  langsung. Supervisor menyalakan ulang agen bila mati mendadak.
  Di Windows, `autostart-install.bat` memasang Task Scheduler
  `LAZDigital-WA-Gateway` yang menyalakan gateway setiap login
  (dan restart sampai 5 kali bila gagal). Di server/Botkeep,
  perintah start cukup `npm start`.
- **Anti gagal diam-diam.** Health di `GET /health` (port
  `SERVER_PORT`, bawaan 3333) selalu menjawab selama proses hidup.
  QR terbaru selalu tertulis di `sessions/qr.png` dan bisa dibuka
  di `GET /qr.png` atau halaman `/` gateway. Semua kejadian penting
  masuk log supervisor (`logs/supervisor.log`) dan stdout agen.
- **Tanpa loop konfigurasi.** Bila `.env` kosong/tidak ada,
  agen keluar kode 2 dan supervisor berhenti, supaya orang
  membetulkan konfigurasi daripada mengulang galat selamanya.

## Menjalankan lokal di Windows

1. Ekstrak ZIP, salin `.env.example` menjadi `.env`, isi:
   - `LAZ_API_URL=https://lazdigital.my.id/api/blast-agen`
   - `BLAST_AGEN_TOKEN` — token yang sama persis dengan Vercel
   - `BLAST_PERANGKAT_ID` — boleh dikosongkan bila hanya ada satu
     perangkat aktif; bila lebih dari satu, isi ID perangkat dari
     Broadcast > Perangkat di LAZDigital.
2. Klik dua kali `start.bat` (atau jalankan `npm start`).
3. QR pertama tersimpan di `sessions/qr.png`. Pindai dari
   WhatsApp > Perangkat tertaut pada HP pengirim.
4. Sesudah tersambung, jangan jalankan dua gateway dengan sesi
   yang sama bersamaan.

### Auto-on saat komputer menyala (Windows)

Dua pilihan, pilih satu:

**Server yang nyala tanpa ada orang login** (paling kuat, butuh Administrator):

```powershell
powershell -ExecutionPolicy Bypass -File .\pasang-server.ps1
```

Memasang task `LAZDigital-WA-Gateway` dengan dua pemicu (saat boot dan
saat login) berjalan sebagai `SYSTEM`, dinyalakan ulang sampai 999 kali
bila gagal, tanpa batas waktu eksekusi, dan menolak dua instance
sekaligus. Ini yang dipakai kalau komputernya dipakai sebagai server.

**Komputer kerja yang selalu ada yang login** (tanpa Administrator):

```powershell
.\autostart-install.ps1
.\autostart-status.ps1
```

Melepas: `.autostart-uninstall.ps1`.

Status cepat: `gateway-cek.ps1` atau buka `http://127.0.0.1:3333/health`.

Tanpa keduanya pun gateway tetap auto-konek: supervisor menjaga agen,
dan agen menyambung ulang sendiri bila WhatsApp putus.

### Auto-on di server Linux (systemd)

```bash
sudo bash pasang-linux.sh
```

Sekali jalan: memasang layanan `lazdigital-gateway`, mengaktifkannya
saat boot, dan menyalakannya ulang tanpa batas (`Restart=always`,
`StartLimitIntervalSec=0`) bila prosesnya mati. Layanan menunggu
jaringan siap sebelum menyambung, jadi reboot tidak menghasilkan
kegagalan koneksi pertama.

```bash
systemctl status lazdigital-gateway   # status
journalctl -u lazdigital-gateway -f   # log langsung
ls sessions/qr.png                    # QR untuk dipindai
```

Menjalankan tanpa systemd juga bisa: `bash start-linux.sh`.

## Deploy ke Botkeep / server Node

ZIP bersih untuk Botkeep dibuat dari folder ini tanpa `.env`,
`sessions`, `node_modules`, log, dan QR. Di panel:

- Runtime: **Node.js**
- Start command: `npm start`
- Environment:
  - `LAZ_API_URL=https://lazdigital.my.id/api/blast-agen`
  - `BLAST_AGEN_TOKEN` (sama dengan Vercel)
  - `BLAST_AGEN_NAMA=gateway-server`
  - `BLAST_PERANGKAT_ID` (ID perangkat Gateway sendiri)
  - `BLAST_POLL_MS=3000`
  - `SERVER_PORT=3333`
  - `BLAST_SESI=/data/sessions` (sesuaikan mount volume persisten)
- Pasang volume persisten di `/data` supaya sesi tidak hilang
  saat workload restart.

Sesudah deploy: tunggu QR, pindai, lalu uji satu pesan percobaan
dari Broadcast dan periksa statusnya. Jangan jalankan gateway
lokal bersamaan dengan sesi yang sama.

## Membuat paket siap-pakai untuk server pribadi

```powershell
powershell -ExecutionPolicy Bypass -File .\buat-paket.ps1
# atau: .\buat-paket.ps1 -Tujuan D:\paket\gateway.zip
```

Paket ini **ikut membawa `.env` dan `sessions/`**. Jadi:

- Bila QR sudah pernah dipindai di mesin ini, paketnya sudah berisi
  kredensial WhatsApp. Di server baru cukup ekstrak lalu `npm start`
  (Windows) atau `sudo bash pasang-linux.sh` (Linux) — gateway
  langsung tersambung, tanpa QR.
- Bila belum pernah dipindai, server baru akan memunculkan QR sekali.
  Pindai, lalu sesi tersimpan di `sessions/whatsapp/` di server itu
  dan tidak perlu dipindai lagi sesudahnya.

Paket membuang `node_modules`, `logs/`, `.git`, dan `qr.png`.
Paket **berisi rahasia penuh akun WhatsApp**: jangan commit, jangan
unggah ke tempat publik, dan jangan dibagikan.

Cek sesi ikut atau belum tanpa membuka isinya:

```powershell
$z = Get-ChildItem sessions\whatsapp -File -ErrorAction SilentlyContinue
"sesi: $($z.Count) berkas"
```

`GET /health` juga menjawabnya: `"sesi":"tersimpan"` atau `"baru"`.

## Membuat ZIP bersih (Windows)

Dari folder gateway:

```powershell
$tujuan = Join-Path $env:TEMP 'wagateway-paket'
Remove-Item $tujuan -Recurse -Force -ErrorAction SilentlyContinue
New-Item $tujuan -ItemType Directory | Out-Null
Copy-Item package.json,package-lock.json,README.md,.env.example,.gitignore,botkeep.env.example $tujuan
Copy-Item src $tujuan -Recurse
Copy-Item start.bat,run-gateway.cmd,start-hidden.vbs,gateway-cek.ps1,autostart-install.bat,autostart-install.ps1,autostart-status.bat,autostart-status.ps1,autostart-uninstall.bat,autostart-uninstall.ps1,pasang-server.ps1,start-linux.sh,pasang-linux.sh $tujuan
Compress-Archive -Path (Join-Path $tujuan '*') -DestinationPath (Join-Path (Get-Location) 'wagateway.zip') -Force
```

Isi ZIP harus memiliki `package.json` di akar. Jangan masukkan
`.env`, `sessions/`, `node_modules/`, `logs/`, atau `qr.png`.

## Kontrak yang dipakai

Gateway menjalankan tindakan `halo`, `lapor-perangkat`, `ambil`,
`berkas`, `lapor`, `lapor-status`, dan `masuk` pada endpoint
`api/blast-agen`. Status pesan baru menjadi terkirim setelah
`sendMessage` mengembalikan id WhatsApp.

## Uji

```powershell
npm run uji
```

Memeriksa berkas wajib, tidak ada rahasia di contoh env,
reconnect berjenjang, supervisor, dan endpoint health/QR.
