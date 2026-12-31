# LAZDigital: panduan untuk model AI yang mengerjakan proyek ini

Berkas ini dibaca lebih dulu sebelum menyentuh kode apa pun. Isinya bukan
dokumentasi fitur, melainkan **aturan main dan jebakan yang sudah terbukti
menggigit**. Hampir semua yang tertulis di sini lahir dari kekeliruan nyata
yang pernah lolos ke produksi, bukan dari teori.

---

## 1. Apa ini

Aplikasi pencatatan zakat, infak, dan sedekah untuk **Lazismu Daerah Bantul**.
Dipakai amil sungguhan setiap hari untuk mencatat penerimaan, penyaluran,
saldo kantor layanan, dan laporan bulanan.

- Produksi: **lazdigital.my.id** (Vercel)
- Repositori GitHub: **jafit1/LAZDigital**, dan repositorinya **PUBLIK**
- Folder kerja: `D:\Project\LAZDigital`
- Proyek pendamping: WhatsApp gateway di `D:\Project\Blast Uyeee\wagateway`,
  berjalan di VPS pada `/opt/wagateway`

**Uangnya sungguhan.** Angka di aplikasi ini dipakai untuk membagi hak amil
dan hak kantor layanan. Kesalahan hitung bukan bug tampilan, melainkan uang
yang salah bagi. Karena itu setiap perubahan yang menyentuh angka harus
dibuktikan dengan uji, bukan dengan keyakinan.

---

## 2. Bahasa dan gaya

Ini bukan selera, ini aturan.

| Hal | Aturan |
|---|---|
| Bahasa jawaban ke pengguna | **Bahasa Indonesia** |
| Tanda em dash (—) | **Dilarang** dalam tulisan untuk pengguna. Pemilik menyebutnya "simbol AI". Pakai koma, titik dua, atau tanda kurung. |
| Nama variabel, fungsi, kelas CSS | Bahasa Indonesia (`hitungSaldoLayanan`, `_barisKantor`, `.md-bidang`) |
| Komentar di kode | Bahasa Indonesia, menjelaskan **KENAPA**, bukan APA. Komentar yang bagus di repo ini menceritakan kekeliruan yang pernah terjadi dan angka hasil pengukurannya. |
| Teks di layar | Bahasa manusia, bukan istilah teknis. "Kantor bayangan", bukan "duplicate entity". |

Contoh komentar yang sesuai gaya repo ini:

```js
/* minmax(0,1fr), bukan 1fr. "1fr" sebenarnya minmax(auto,1fr): kolom boleh
   melar melewati jatahnya kalau isinya panjang. Akibatnya empat kartu yang
   seharusnya sama lebar terukur 297, 239, dan 201 piksel. */
```

Angka hasil pengukuran itu penting. Tanpa angka, komentar berikutnya akan
menghapusnya karena "kelihatannya tidak perlu".

---

## 3. Aturan keras

Sepuluh hal di bawah ini kalau dilanggar akan merusak sesuatu, dan sebagian
besar tanpa menimbulkan galat sama sekali.

### 3.1 Repositori ini PUBLIK

Tidak boleh ada rahasia masuk git, termasuk di `vercel.json`. Yang hidup
sebagai environment variable saja: `DATABASE_URL`, `RAHASIA_SESI`,
`CRON_SECRET`, `BLAST_AGEN_TOKEN`, `OCR_API_KEY`, kunci penyedia AI,
`GDRIVE_REFRESH_TOKEN`. Berkas `.env.local`, `laz.json`, `kunci.txt` ada di
`.gitignore` dan harus tetap di sana. Folder `sessions/` milik WhatsApp setara
akses penuh ke WhatsApp lembaga, jangan pernah di-commit.

Saat menulis uji atau contoh data, **jangan memakai data lembaga yang
sebenarnya**. Pakai nama dan angka karangan.

### 3.2 Batas 12 Serverless Function di Vercel

Paket Hobby membatasi **12 fungsi**. Yang dihitung: setiap berkas `.js` di
`api/` yang tidak berawalan garis bawah, termasuk yang di dalam subfolder.

Keadaan sekarang: **10 dari 12**.

```
api/ai.js  api/backup.js  api/blast-agen.js  api/blast-masuk.js  api/blast.js
api/fund.js  api/media.js  api/ocr.js  api/rpc.js  api/cron/blast-antrean.js
```

Berkas `api/_engine.js`, `api/_drive.js` tidak dihitung karena berawalan `_`.

Menambah satu berkas baru di `api/` berarti menambah satu fungsi. Kalau sudah
12, build **gagal** dan yang tampil di log cuma tumpukan peringatan Node
version, bukan pesan yang jelas. Tambahkan tindakan baru sebagai action di
dalam fungsi yang sudah ada (lewat `REGISTRY` di `_engine.js`), bukan sebagai
berkas baru. Dijaga oleh `tools/uji_batas_vercel.js`.

### 3.3 Akhiran baris (satu aturan, ditegakkan `.gitattributes`)

Repo ini **tidak lagi campuran**. Semuanya mengikuti `.gitattributes`:

| Jenis | Akhiran | Alasan |
|---|---|---|
| `*.js`, `*.json`, `*.md`, `*.css`, `*.html`, `*.sql` | **LF** | dibaca peramban dan Node, yang tidak peduli akhiran baris |
| `*.bat`, `*.ps1`, `*.vbs` | **CRLF** | dijalankan Windows. Batch LF bisa membuat `goto` dan `label` berperilaku aneh di `cmd.exe` |

Dulu aturan ini berupa tabel panjang per berkas dan **tidak ada yang memaksanya**.
Akibatnya setiap orang yang clone dengan setelan `autocrlf` berbeda mendapat
hasil berbeda, dan dua uji merah: 9 berkas `.js` tercatat CRLF padahal isinya LF,
dan 5 berkas `.bat` LF padahal `test_jalankan_uji.js` mewajibkan CRLF. Tabel lama
sudah dihapus. Yang menggantikannya adalah `.gitattributes`, yang mengunci aturan ini,
dan `test_panduan_ai.js` bersama `test_jalankan_uji.js` yang menegakkannya.

**`.gitattributes` menang atas `core.autocrlf` milik orang.** Kalau setelah
`git pull` akhiran baris terasa berubah sendiri, jangan mengubah setelan git
sendiri; periksa dengan `git check-attr eol -- <berkas>`.

Alat yang menulis ulang seluruh berkas bisa mengubah akhiran baris tanpa diminta,
lalu membuat diff raksasa yang menyembunyikan perubahan yang sebenarnya. Ini
pernah terjadi pada `src/public/app.js` dan `api/_drive.js`. Setelah menyunting
berkas besar, cek sekali:

```
git diff --stat
```

Kalau satu berkas utuh berubah padahal isinya hanya beberapa baris, berarti
akhiran barisnya bergeser. Normalkan ulang seperti isi berkas itu: `*.js` ke LF,
`*.bat` ke CRLF.

### 3.4 Pemuatan tabel bertahap (`PerluLembar`)

`lib/laz-pg.js` hanya memuat `Users`, `Sessions`, `Settings` di awal. Tabel
lain dimuat saat dibutuhkan: `readAll(SHEETS.X)` melempar galat `PerluLembar`,
`jalankanRPC` menangkapnya, menambah tabel itu, lalu mengulang dari awal
(maksimal 24 putaran).

**Akibatnya yang sering dilupakan:**

- Fungsi API boleh dipanggil ulang beberapa kali dalam satu permintaan. Jangan
  menaruh efek samping yang tidak boleh berulang di dalamnya.
- Menambahkan `readAll` ke jalur yang tadinya tidak membaca tabel itu akan
  menambah satu putaran. Itu wajar, bukan bug.
- **Galat `PerluLembar` tidak boleh dibungkus.** Pernah terjadi: impor
  membungkusnya jadi `new Error('Gagal memproses teks: ' + e.message)`,
  sinyal ulangnya hilang, dan impor berhenti dengan pesan
  `Tabel "Penghimpunan" belum dimuat`. Penjaganya sekarang `_lolosLembar()`
  di `_engine.js` dan `lembarDari()` di `laz-pg.js`.

### 3.5 Izin dijaga di server, bukan disembunyikan di tampilan

Menyembunyikan tombol bukan izin. Setiap tindakan memeriksa
`_requirePerm(token, modul, aksi)` di server. Kalau pagar hanya di layar,
pembagian peran cuma sugesti: id di URL sama gampangnya diketik.

Modul izin sekarang (`MODULES` di `_engine.js`):

```
dashboard, saldo, saldokll, penghimpunan, pentasyarufan, laporan,
rekening, layanan, users, settings, donatur, log, saldodaerah,
saldoDaerahRinci, saldoKantorRinci, broadcast, fundraising, ai, media,
pengajuan, surat
```

Aksi: `view`, `create`, `edit`, `delete`. Modul yang hanya masuk akal untuk
dilihat didaftarkan di `MODUL_AKSI` supaya kotak centang lain tidak muncul:
`dashboard`, `saldo`, `saldokll`, `saldodaerah`, `log`.

**Memecah atau mengganti nama modul menyentuh data yang sudah tersimpan.**
Izin tiap akun tersimpan sebagai JSON berisi kunci per modul. Akun lama tidak
punya kunci yang baru, jadi tanpa jembatan mereka kehilangan menu pada hari
deploy padahal tidak ada yang mencabut haknya. Polanya ada di `MODUL_ASAL`
(`_engine.js` dan `app.js`), dan syaratnya ketat: jembatan hanya dipakai kalau
kuncinya **belum pernah ada**, supaya izin yang sudah sengaja dicabut tidak
hidup lagi.

### 3.6 Jangan mengarang kelas CSS

Kelas yang ditulis di JS tetapi tidak ada di `styles.css` tidak menimbulkan
galat apa pun. Halamannya tetap terbuka, dan yang muncul cuma tampilan yang
"agak aneh". Pernah terjadi: `.lbl`, `.inp`, `.tabel`, `.tabel-bungkus` dipakai
35 kali di modul Media dan tidak satu pun ada isinya.

Pakai komponen yang sudah ada:

| Kebutuhan | Komponen rumah |
|---|---|
| Field form | `.fgrid` + `.fld[data-col="N"]` + `<label>` |
| Keterangan di bawah field | `.fld-ket` (merah untuk kesalahan: `.fld-msg`) |
| Baris pilihan bercentang | `.penerima` + `.penerima-baris` + `.pilih-nama` + `.pilih-ket` |
| Tabel | `<div class="tabel-geser"><table>` (bukan kelas sendiri) |
| Kartu angka dashboard | `.kpis-v2` + `.kpi-v2` |
| Widget dashboard | `.dgrid` + `.wc` + `.wc-h` + `.wc-t .dot` + `.wc-b` |
| Tanggal dan dropdown | `src/public/js/lz-ui.js` (jangan pakai bawaan peramban) |

Dijaga oleh bagian R di `tools/test_media_fitur.js`, yang membandingkan setiap
kelas di `media.js` dengan isi `styles.css`.

### 3.7 Ukur, jangan membaca

Aturan CSS dan pencocokan nama adalah dua tempat yang paling sering "tertulis
benar tetapi tidak berlaku". Tidak ada galat, dan yang terjadi cuma tampilan
atau angka yang meleset. **Yang menemukan selalu pengukuran.**

- Untuk tampilan: `getBoundingClientRect`, `getComputedStyle`, bandingkan
  angkanya di beberapa lebar layar. Alat yang sudah ada: `tools/ukur-media.js`,
  `tools/ukur-sisi.js`, `tools/ukur-percakapan.js`.
- Untuk data: jalankan kode produksinya atas data tiruan yang bentuknya sama
  dengan yang sungguhan, lalu bandingkan angka keluarannya.
- Sebelum mengukur waktu kueri PostgreSQL, jalankan
  `VACUUM FULL ANALYZE kv` lebih dulu. Tabel yang kembung karena uji berulang
  pernah membuat satu kueri terukur 746 ms padahal sebenarnya 48 ms.

### 3.8 Setiap perbaikan ditemani uji yang terbukti gagal dulu

Bukan sekadar menambah uji. Buktikan dulu ujinya **gagal tanpa perbaikan**,
baru pasang perbaikannya. Uji yang lulus di dua-duanya tidak menjaga apa pun.

Simpan ujinya sebagai berkas tetap di `tools/`, dan daftarkan di `DAFTAR`
pada `tools/jalankan-uji.js` (pelari yang dipanggil `uji-sebelum-deploy.bat`).

Uji dijalankan **bersamaan**, jadi uji baru tidak boleh menulis ke tempat yang
dipakai uji lain. Penyimpanan lokal Broadcast/Fundraising/AI/Media sudah
mengikuti `LAZ_DATA_LOKAL` (folder sementara per uji); kalau uji perlu
menghapus folder datanya, pakai `require('./_folder-data.js')(AKAR)`, jangan
`path.join(AKAR, '.data')`. Uji yang terpaksa berbagi berkas proyek dijadikan
satu kelompok di `aturGrup()` supaya bergiliran.

### 3.9 `&` di dalam `echo` pada berkas .bat

`echo --- Fitur Media & Desain ---` membuat Windows menganggap `Desain` sebagai
perintah, lalu muncul `'Desain' is not recognized as an internal or external
command`. Pakai kata "dan" di `echo` berkas .bat, jangan `&` (atau tulis `^&`).
Label uji sekarang ada di `tools/jalankan-uji.js`, jadi aturan ini tinggal
berlaku untuk `echo` di .bat.

### 3.10 Keamanan akun, sesi, dan pintu dari luar

Lima celah ini ditutup pada 30 September 2026. Semuanya lahir dari pola yang
sama: pemeriksaan ada, tetapi di tempat yang salah atau terlambat. Jangan
membukanya lagi tanpa sengaja.

- **Hanya superadmin yang menyentuh superadmin.** `apiSaveUser` dan
  `apiDeleteUser` menolak siapa pun selain superadmin yang membuat, mengangkat,
  menyunting, atau menghapus akun superadmin. Selain superadmin, orang hanya
  boleh MEMBERI izin yang ia sendiri punya (mencabut selalu boleh). Superadmin
  aktif terakhir tidak bisa diturunkan. Dulu 19 dari 30 pemeriksaan gagal dan
  admin kantor benar-benar bisa mengangkat dirinya jadi superadmin.
- **Peramban tidak pernah menyimpan sandi.** "Ingat saya" memakai token acak
  30 hari (`laz_ingat`). Di tabel `Sessions` yang tersimpan hanya hash-nya
  dengan awalan `ing:`, dan `authUser` menolak apa pun yang berawalan `ing:`.
  Token ditukar lewat `loginIngat`. Gagal jaringan saat menukar BUKAN alasan
  memanggil `doLogout()`: hanya penolakan tegas (`ok:false`) yang boleh.
- **`authUser` memeriksa `aktif` di setiap permintaan**, bukan cuma saat
  login. Menonaktifkan atau menghapus akun mematikan semua sesi dan token
  ingatnya. Modul lain ikut tertutup karena memeriksa lewat `engine.cekIzin`.
- **`/api/blast-masuk` tertutup secara bawaan.** Hanya terbuka kalau
  `BLAST_MASUK_KUNCI` disetel dan penyedia menyertakannya (`?kunci=` atau
  header `x-masuk-kunci`). Gateway mandiri tidak lewat sini.
- **`/api/backup` memeriksa izin sebelum memuat atau menyimpan apa pun.**
  Pemulihan menolak selain superadmin dan konfirmasi selain `PULIHKAN`
  SEBELUM titik batal `sebelum-pulih` disentuh.

Gelombang kedua pada hari yang sama (`tools/test_keamanan_lanjutan.js`):

- **Tautan dashboard publik** hanya bisa dinyalakan atau dimatikan pemegang
  izin ubah Pengaturan. Melihat tautannya cukup izin Dashboard.
- **Settings ke peramban disaring** lewat `_settingsAman()`: `lg_*` tidak
  pernah dikirim, `publicToken` hanya ke pemegang izin lihat Pengaturan.
  `apiSaveSettings` menolak kunci milik sistem (`_kunciSistem()`: `lg_*`,
  `uf_*`, `um_*`, `lhToken*`, `publicToken`, `publicEnabled`, `aliasKantor`).
  Urutan menu kiri (`um_<id>`) hanya ditulis lewat `apiUpdateMyProfile`
  `urutanMenu`, berisi daftar id menu berhuruf kecil saja.
- **Impor lewat URL** hanya https, dan setiap alamat IP hasil DNS harus
  publik, termasuk sesudah pengalihan (`_periksaUrlImpor`, `_ambilUrlImpor`,
  `redirect: 'manual'`). Batas unduhan 20 MB.
- **Kode akses saldo KL** (20 November 2026). `apiBuatKodeAksesKL` menerbitkan
  satu kode per KLL/ULL (`KL-XXXXXXXX`) yang disimpan di Settings `kodeAksesKL`.
  Menu **Kode Akses KL** (izin Pengaturan) bisa men-generate ulang tanpa
  mengubah kode lama, mengunduh CSV, dan menyalin link `/saldo-kl.html`.
  Halaman publik itu memanggil `apiSaldoKLPublik(kode)` TANPA sesi dan hanya
  mengembalikan satu kantor yang cocok dengan kode itu. Kuncinya: peta Settings
  di-index oleh **nama kantor**, jadi pencocokan harus memeriksa nilai `.kode`,
  bukan `peta[kode]`. `lib/laz-pg.js` punya `PETUNJUK_TETAP` untuk memuat
  Settings/Penghimpunan/Pentasyarufan/UangMuka/Layanan pada fungsi baru, karena
  tabel yang belum dimuat tampil sebagai judul kosong dan readAll tidak
  melempar `PerluLembar`.
- **Saldo rinci per konsolidasi** (20 November 2026). Sheet `Analisa` berkas
  `[2025] DATA-transaksi.xlsx` memuat 608 baris pos dana. Rumus yang sudah
  dibuktikan cocok semua baris: `Saldo Kas Akhir = Saldo Kas Awal + Penghimpunan
  - Hak Amil - Penyaluran - Sisa UMK`, dengan hak amil seluruh kantor
  ditempatkan kembali ke pos `Amil` kantor itu. Total akhir Rp3.580.605.448,55.
  Angka `Saldo Kas Akhir` ini dipakai sebagai saldo pembuka 2026 lewat
  `apiSimpanSaldoAwalAnalisa` dan ditampilkan di dua menu tersendiri
  (`apiSaldoDaerahRinci`, `apiSaldoKantorRinci`). Uji: `tools/analisa2025_validate.py`.
  **Saldo ditampilkan apa adanya** (20 November 2026): tidak ada penyeimbang
  antar pos maupun transfer Daerah→kantor. Pos yang minus dibiarkan minus karena
  itu memang UMP yang ditarik melebihi himpunan kantor itu sendiri. Pembuka per
  kantor sudah dicocokkan dengan sheet lewat `tools/cek_pembuka_web_vs_analisa.py`
  (selisih Rp0,00; total Rp3.580.605.448,55).
  **KLL RS PKU Muh Bantul** belum dikonsolidasi: seluruh penghimpunan,
  pentasyarufan, UMP, dan saldo awalnya masuk ke `DAERAH Bantul` lewat
  `_keDaerahSaja`, jadi tidak muncul sebagai KLL dan tidak dapat kode akses.
  Kode akses diterbitkan dari daftar hasil `_saldoAnalisaUntuk` (hanya kantor
  yang punya saldo), bukan dari tabel `Layanan` yang berisi 59 baris — kalau
  dari `Layanan`, 30 kode menunjuk kantor tanpa data dan halamannya kosong.
  Audit ulang 20 November 2026: `tools/audit_saldo_2026.py` (pembuka 105 pos
  vs sheet, selisih Rp0,00; penyaluran 1.207 baris Rp5.572.954.539,01 sama
  persis, 2.843 baris LPJ/UMP dilewat) dan `tools/audit_himpun_kantor.py`
  (penghimpunan Rp9.613.657.992,48 cocok per kantor). Catatan terbuka: 16 baris
  penghimpunan bertipe donatur "Kantor Layanan (KLL)" tanpa `layananId`
  (Rp61.028.200) masih jatuh ke Daerah; Rp26.450.000 di antaranya memang
  bencana Sumatera/Aceh, sisanya milik lima kantor.
- **Uang muka Infak dipotong per pilar** (20 November 2026). Dulu seluruh UMP
  dana `Infak` dibebankan ke `Infak_Umum` karena tabel `UangMuka` hanya
  menyimpan Infak/Zakat/Amil tanpa pilar; akibatnya `Infak_Umum` minus palsu
  (mis. KLL Srandakan −Rp53,6 juta) sementara pos pilar kelebihan.
  `_sebarUmkInfak` sekarang membaginya: (1) potong ke pilar yang dibuktikan
  LPJ (`lpjPilar`, dibaca dari `program` lalu `keterangan` baris seksi
  `UMP LPJ ...`), (2) sisa dibagi menurut dana yang masih tersedia di tiap pos
  infak, (3) kelebihan yang tak tertampung tinggal di `Infak_Umum` sebagai
  defisit sungguhan. Total per kantor tidak berubah, hanya pindah pos.
  `_posPilarTegas` hanya percaya kata pilar yang tegas dan **membuang nama
  kantor lebih dulu** — tanpa itu "ULL Masjid Baiturrahman Aceh" dan
  "KLL SDUA Bantul" terbaca sebagai pilar Keagamaan/Pendidikan dan seluruh UMP
  kantor itu salah pos. Qurban/Fidyah ikut `IT_Lainnya`, sama dengan aturan
  pemetaan penghimpunan. Efek 20 November 2026: pos minus turun 47 → 33 baris,
  tujuh kantor defisit tetap minus (nyata), total tetap Rp2.664.809.018,01.
  Halaman `/saldo-kl.html`: hak amil ditulis tanpa tanda minus, baris `Amil`
  diberi warna/garing sendiri + label "hak amil", keterangan kolom di bawah
  tabel.
- **Kolom F jurnal bank = fundraising** (17 November 2026). `fundraisingDariBarisJurnal`
  membaca kolom ke-6 (index 5) untuk baris penghimpunan **dan** pentasyarufan.
  Isi "Kantor" diterjemahkan `cleanFundraisingName` menjadi
  "Lazismu Daerah Bantul", bukan nama petugas; nama orang (Renata, Sherli)
  dipertahankan. Baris pasangan kredit sengaja kosong di kolom F, jangan pernah
  mewariskan nilainya dari baris sebelumnya. Kalau transaksi sudah ada dan hanya
  FR yang diganti, `markDuplicates` menandai `_frUpdateId` / `_frBerubah`,
  BUKAN `isDuplicate`, lalu `apiSaveImportedData` memperbarui baris lama lewat
  `updateRowById` tanpa menyisipkan baris baru. Dulu perubahan nama itu hilang
  karena barisnya tersaring sebagai duplikat di pratinjau. Uji:
  `test_impor_fr_kolom_f.js` (22 butir).
- **Log aktivitas** hanya bisa dibersihkan superadmin.
- **Verifikasi kwitansi publik** hanya mengirim nominal kalau kode acak di QR
  (10 huruf pertama `id`) ikut cocok. Nomor saja cuma menyatakan sah.
- **Header keamanan** dipasang di rute pertama `vercel.json` (`continue: true`).
  Kamera, mikrofon, dan GPS sengaja diizinkan untuk situs sendiri karena
  dipakai OCR, AI Asisten, dan Fundraising.
- **`deploy.bat` membatalkan deploy** kalau ada berkas sensitif di daftar yang
  akan di-commit, dan melepasnya lagi dari staging. Berkas yang sedang
  dikeluarkan (`git rm --cached`) tidak ikut diperiksa (`--diff-filter=d`).
- **Penguncian login** ketat per (username + IP) dan per IP; per username saja
  hanya longgar (20 dan 40 kali). Dulu penyerang bisa mengunci superadmin
  asli dari luar dengan 12 tebakan.
- **Token sesi disimpan sebagai hash** berawalan `h:` (`_hashSesi`,
  `_cariSesi`). Uji dan alat JANGAN mengambil token dari tabel Sessions;
  ambil dari hasil `login`. Baris lama yang apa adanya tetap diterima sampai
  kedaluwarsa.

Aturan umumnya: **izin diperiksa paling depan**, sebelum membaca basis data,
sebelum menulis apa pun, dan sebelum membuat salinan.

---

## 4. Peta berkas

```
LAZDigital/
├─ api/                      Serverless function (batas 12, terpakai 10)
│  ├─ _engine.js             ~316 KB. Inti aplikasi: seluruh aturan buku besar,
│  │                         izin, laporan, impor jurnal, saldo KLL/ULL.
│  │                         Hasil porting dari Google Apps Script, sinkron
│  │                         penuh, berjalan di atas SHIM ~48 baris di rpc.js.
│  ├─ rpc.js                 Pintu masuk RPC + SHIM getSS()/SpreadsheetApp
│  ├─ backup.js              Cadangan otomatis + pemulihan
│  ├─ blast.js               Broadcast WhatsApp (modul baru)
│  ├─ blast-agen.js          Pintu untuk gateway WhatsApp menarik antrean
│  ├─ blast-masuk.js         Pesan masuk dari gateway
│  ├─ fund.js                Fundraiser lapangan
│  ├─ media.js               Permohonan desain ke tim media
│  ├─ ai.js                  AI Asisten
│  ├─ ocr.js                 Scan kwitansi
│  ├─ _drive.js              Google Drive (tidak dihitung fungsi)
│  └─ cron/blast-antrean.js  Pemroses antrean broadcast
├─ lib/
│  ├─ laz-pg.js              Pemuatan bertahap + jalankanRPC + kunci optimistik
│  ├─ laz-skema.js           Definisi 13 tabel buku besar (TABEL, NAMA_TABEL)
│  ├─ kv-postgres.js         Emulator perintah Redis di atas tabel kv/kv_set
│  ├─ blast/                 db, antrean, kontak, percakapan, siap
│  ├─ fund/                  himpunan, dan lainnya
│  ├─ media/                 db, sesi-laz, jenis, tim, permohonan
│  ├─ surat/                 db, surat (aturan), api (tindakan surat.*)
│  └─ ai/                    db, penyedia, alir
├─ src/public/               Frontend, vanilla JS, tanpa build step
│  ├─ index.html + app.js    Aplikasi utama (~525 KB)
│  ├─ blast.html + blast.js
│  ├─ fund.html + fund.js
│  ├─ ai.html + ai.js
│  ├─ media.html + media.js
│  ├─ surat.html + surat.js  Surat & Pengajuan (lewat /api/media)
│  ├─ lacak.html             Lacak Pengajuan untuk pemohon (tanpa masuk)
│  ├─ styles.css             Satu berkas untuk semua halaman (~279 KB)
│  └─ js/lz-ui.js            Dropdown dan pemilih tanggal bertema
├─ tools/                    Uji dan alat, semuanya LF
├─ sql/01-skema.sql          Skema PostgreSQL
├─ uji-sebelum-deploy.bat    Jalankan SEBELUM deploy
├─ deploy.bat                git add, commit, push (Vercel yang membangun)
└─ vercel.json               Region sin1, maxDuration 30, 2 cron harian (backup, penyapu antrean broadcast; batas Hobby)
```

---

## 5. Arsitektur dan alur data

```
Peramban  ──POST /api/rpc──▶  rpc.js  ──▶  laz-pg.js  ──▶  Supabase PostgreSQL
{fn, args}                      │            (muat tabel       tabel kv / kv_set
                                │             seperlunya)      + 17 tabel buku besar
                                ▼
                         _engine.js runRPC
                         (sinkron, arrays-of-arrays
                          lewat DB.sheets[nama])
```

- **Tabel**: 13 tabel buku besar di `laz-skema.js` (Users, Rekening, Layanan,
  Donatur, Settings, Penghimpunan, Pentasyarufan, UangMuka, Transfer, Mutasi,
  SaldoAwal, Sessions, AuditLog), ditambah 4 tabel infrastruktur di PostgreSQL
  (`kv`, `kv_set`, `cadangan`, `migrasi`). Total 17, itulah angka yang dicetak
  `tools/cek-postgres.js`.
- **Penyimpanan**: Supabase PostgreSQL (pooler porta **6543**, bukan 5432).
  Dulu Upstash Redis, sebagian nama dan komentar masih menyebut "Redis" atau
  "Upstash" sebagai warisan. Jangan percaya tulisan itu begitu saja, periksa
  `pakaiPostgres()`.
- **Bentuk data di memori**: `DB.sheets['Penghimpunan']` = array of array,
  baris pertama kepala kolom. Warisan Apps Script, sengaja dipertahankan
  supaya `_engine.js` tidak perlu ditulis ulang.
- **Tidak ada build step.** Frontend dilayani apa adanya dari `src/public`.
  Tidak ada React, tidak ada bundler.
- **Hasil bacaan diingat** (`INGAT` di `lib/laz-pg.js`, 2 Okt 2026). Sembilan
  fungsi baca murni (daftar `BACA`: Dashboard, ListPenghimpunan,
  ListPentasyarufan, Saldo, SaldoLayanan, DonaturAnalytics, ListDonatur, RAPBData,
  LaporanHarian, semuanya aksi `view`) disimpan per fn + argumen (token ikut) +
  hari WIB. Penanda sah-tidaknya `kunciCache` berasal dari baris kv `laz:cver`
  `{c, v}`: `c` ACAK (bukan nomor versi, nomor bisa berulang setelah DB dibuat
  ulang) dan hanya berubah bila buku besar benar-benar berubah. Tulisan yang
  hanya menyentuh `AuditLog`, `Sessions`, atau props `_aksesTerakhir` tidak
  mengubahnya. Saat kena cache izin tetap dicek hidup (`engine.cekIzin`) dan
  catatan akses tetap ditulis (`engine.catatAkses`). Anggaran memori
  `LAZ_INGAT_MAKS` (bawaan 48e6 karakter, LRU; `0` mematikan). Hasil dikirim
  sebagai JSON mentah (`JsonMentah`, `ctx.izinMentah` dari `api/rpc.js`).
- **`pipeline` di `lib/kv-postgres.js`** mengelompokkan GET berurutan menjadi
  satu MGET (potongan 1000); pipeline semua-GET tanpa transaksi. Dipakai
  `surat.daftar` (404 kueri jadi paling banyak 4).
- **Tabel bertahap di klien** (`tabelBertahap` di `app.js`): Penghimpunan,
  Pentasyarufan, Donatur hanya menggambar 100 baris pertama (`TABEL_BATCH`),
  sisanya dimuat oleh `IntersectionObserver` saat digulir. Pencarian dan
  saringan bekerja di atas SEMUA baris (teks cari `c` sudah dihitung), bukan
  yang tampak saja. `applyFilters` ditunda 80 ms.
- **Daftar besar dikirim padat** (3 Okt 2026). `apiListPenghimpunan` dan
  `apiListPentasyarufan` mengirim objek per baris, jadi 22 nama kolom diulang
  di setiap baris: 15.000 baris terukur 7,72 MB, padahal Vercel membatasi badan
  respons fungsi sekitar 4,5 MB (daftar akan berhenti terbuka pada sekitar 9.000
  baris). Klien (`_rpcCall` di `app.js`) menyertakan `padat:1` untuk dua fungsi
  itu, `api/rpc.js` mengalihkannya lewat peta `engine.FN_PADAT` ke
  `apiListPenghimpunanPadat` / `apiListPentasyarufanPadat` (nama kolom sekali,
  tiap baris larik tanpa teks kosong di ujung, 3,73 MB), dan `_bongkarPadat`
  mengembalikannya jadi objek yang sama persis. Fungsi lama tidak berubah, dan
  jawaban yang sudah berupa larik dilewatkan apa adanya, jadi uji yang meniru
  server tidak ikut rusak. Fungsi padat didaftarkan di `BACA` sendiri (cache
  terpisah) dan di `_LOG_AKSES`. Bukan berkas baru di `api/`. Kalau menambah
  kolom ke tabelnya, tidak ada yang perlu diubah: kolom dibaca dari baris
  pertama. Jangan memangkas nilai selain `''` (angka 0 dan teks "0" sah).
- **Buka aplikasi**: boot jalan di `DOMContentLoaded`, bukan `load` (yang
  menunggu font dan skrip pihak ketiga). Font Google tidak memblokir render;
  xlsx dilayani lokal (`/js/vendor/xlsx.full.min.js`, 0.18.5, `async`) dan
  semua jalur yang memakainya lewat `siapXLSX()`.
- **Tombol tema satu tempat** (4 Oktober 2026, `src/public/js/lz-tema.js`): halaman modul (Surat, AI, Broadcast, Fundraising, Media) memuatnya sebelum skrip halaman. Klik pada `.kepala-tema` ditangkap di `document` (tahap tangkap) dan `onclick` lama tidak jalan lagi. Ikon satu SVG yang berubah bentuk lewat CSS `html[data-theme]`, menunjukkan tema TUJUAN. Peralihan memakai lingkaran yang melebar dari tombol. Sejak 5 Oktober 2026 lewat View Transitions (`gantiSapu`): peramban memotret halaman lama, memasang tema baru, lalu `clip-path: circle()` pada `::view-transition-new(root)` membuka potret halaman BARU utuh, jadi latar dan isi berganti tepat saat lingkaran menyentuhnya (keluhan pemilik: "ada bagian yang berubah warnanya dulu sebelum animasi menyentuhnya"; terukur kartu kiri bawah sudah gelap pada 370 ms padahal latarnya masih terang). Selama sapuan `html.lz-tema-vt` mematikan transisi elemen (kecuali ikon tema). Klik beruntun memakai tema TUJUAN (`tujuan`), karena pembaruan DOM View Transitions berjalan sesudah potret diambil. Peramban tanpa View Transitions memakai cara lama: `#lz-tema-dasar` menahan latar lama, `#lz-tema-lingkar` melukis latar baru dan yang dianimasikan `clip-path: circle()` (jangan `transform: scale`, gradiennya ikut mengecil jadi persegi), isi berganti lewat `html.lz-tema-halus` (0,5 detik). Semua halaman utama lain (Penghimpunan, Pentasyarufan, Saldo, Saldo KLL, Donatur, Mutasi, Laporan, Rekening, Layanan, User, Pengaturan, Log) mendapat tombol lewat `pasangTemaKepala()` di akhir `app.js` (diapit penanda `>>> pasangTemaKepala`, dibaca `test_tema_ui.js`): pengamat pada `#content` memindahkan anak kepala selain judul ke `.page-head-aksi` lalu menambah tombol, jadi pembangun HTML tiap tampilan tidak perlu diubah. Dashboard utama juga punya tombolnya (`dh-quick-btn dh-ikon kepala-tema` di `app.js`, baris `temaBtn`; `index.html` memuat `lz-tema.js` sebelum `app.js`). Jangan memberi `padding` atau `justify-content` lewat `.tn-icon` ke tombol ini, itu yang dulu membuat ikon bergeser: aturan sidebar `.app.collapsed .tn-icon` (padding 0 18px, rata kiri, `!important`) mengalahkan `.tn-icon.kepala-tema` saat menu kiri ciut (terukur kiri 21 px, kanan -3 px), jadi aturan tombol ini mengulang selektor `.app`, `.app.collapsed`, dan `.app.collapsed .topnav:hover`. Dijaga `test_tema_ui.js` (menu terbuka, ciut, dasbor, 4 lebar, 2 tema) dan `test_skala_ui.js` (halaman asli). **Warna teks di tema gelap** (5 Oktober 2026): `<button>` tanpa `color` memakai hitam bawaan peramban (nama pengguna di bilah kiri modul tidak terbaca). Ada aturan global `button{color:var(--text)}` di akhir `styles.css`; jangan menulis warna teks tetap (`#111`, `#333`) di CSS atau style inline layar, pakai `var(--text)`/`var(--muted)`. Dokumen cetak (`docShell`, kwitansi) memang berlatar putih sendiri. Dijaga `test_kontras_gelap.js`.
  Halaman di luar menu juga punya tombol (5 Oktober 2026): layar login (`#loginView`) dan `lacak.html` memakai `<button class="lz-tema-pojok kepala-tema" data-lz-tema>` (pojok kanan atas, ikon dan judul diisi `isiOtomatis()` di `lz-tema.js`); `public.html` (`.pub-tema`) dan `harian.html` (`.lh-tema`) memuat `lz-tema.js` di `<head>` tanpa defer dan membuat tombol dengan `LZTema.svg()`. `gantiTema()` lama di dua halaman itu sudah dihapus. Diuji `test_tema_ui.js` (ikon di tengah, satu tombol, ganti tema, tersimpan).
- **Logo bilah menu** (5 Oktober 2026, `src/public/js/lz-logo.js`): pojok kiri atas aplikasi utama dan kelima modul
  memakai logo SVG Lazismu Bantul (22 bagian, dari berkas contoh pemilik), BUKAN logo unggahan Pengaturan (yang itu
  tetap dipakai kwitansi, kop cetak, halaman publik). Markup memuat wadah `<span class="logo-img lz-logo-svg
  lz-logo-tunggu" data-lz-logo>`, skripnya dimuat sebelum `lz-sisi.js`. Logo bergerak (garis digambar, isi masuk,
  cahaya di tema gelap) hanya saat menu pertama kali dibuka di sesi itu: menu dibaca dari `.topnav .tn-item.active`,
  yang sudah diputar dicatat di sessionStorage `lz_logo_dilihat`, dan diputar baru saat logonya benar-benar terlihat
  (IntersectionObserver; di halaman utama bilahnya tersembunyi di balik layar masuk). `applyBranding()` hanya
  memperbarui `aria-label` bila logo sudah ada: menulis ulang innerHTML memutus animasi yang sedang berjalan.
  Ukuran: 48 px (38 px di bawah 1024 px), dan saat bilah ciut 78% (bukan 56% milik logo unggahan 3:1) dengan geseran
  `--lz-logo-x-ciut` yang diukur `lz-logo.js`. Pemilih CSS memakai `#brandBox` supaya menang atas tumpukan aturan
  `.logo-img` di bagian 31 dan 55. Dijaga `test_logo_ui.js`.
- **Kepala dasbor dan menu akun HP** (5 Oktober 2026): Link Harian dan Atur Layout tidak lagi di menu titik
  tiga, tetapi ikon (`dh-sekali`) di samping tombol catat dan periode. Di HP (`html.plat-hp`, di bawah 640 px) ikon
  itu dan tombol tema kepala halaman disembunyikan, dan foto profil (`klikProfil`) membuka menu akun (`#akunMenu`:
  pengaturan akun, Pengaturan aplikasi, Link Publik, Link Harian, Atur layout bila di dasbor, tema). Di layar lebar
  foto profil tetap langsung `openProfile()`. Di HP tombol catat (`dh-catat`) juga disembunyikan; chip periode naik
  sebaris dengan salam (salam 19 px). Dijaga `test_logo_ui.js`.
- **Ikon Link Publik lama dihapus** (pemilik, 5 Oktober 2026): tombolnya tidak ada lagi di kepala dasbor dan menu akun
  HP. Yang tersisa: `openPublicLink()` dan tombol "Kelola Link Publik" di Pengaturan (pengelolaan token), halaman
  `public.html`, dan `apiGetPublicLinkInfo`; `test_keamanan_lanjutan.js` menjaga fungsi itu.
- **Gerak logo tidak mengikuti pengaturan animasi sistem** (6 Oktober 2026): Windows dengan animasi dimatikan membuat peramban melaporkan `prefers-reduced-motion`, dan itu dulu mematikan semua gerak logo dan layar loading (pemilik: "logo nggak gerak"). `kurangi()` di `js/lz-logo.js` kini hanya membaca pilihan sengaja `localStorage laz_logo_diam = '1'`. Dijaga `test_logo_ui.js` dan `test_muat_logo.js`.
- **Layar loading logo** (5 Oktober 2026, `LZLogo.muat()` di `js/lz-logo.js`, gaya di akhir `styles.css`): logo SVG besar
  berlatar blur (`backdrop-filter`, putih 62% di tema terang, biru malam 62% di gelap; tanpa dukungan blur latarnya
  hampir pekat). Tampil di link publik (`harian.html`, `lacak.html`, `public.html`) hanya saat pertama dibuka per sesi
  (kunci sessionStorage `lz_muat_harian|lacak|publik`). **Di web utama tampil SETIAP muat halaman** — muat ulang, hard
  refresh, dan yang sudah punya token — karena permintaan pemilik 13 Oktober 2026; sebelumnya hanya muncul sesudah
  tombol Masuk ditekan (`window.__muatSetelahLogin` sudah dihapus). Dipicu dari `_mulaiBoot()` lewat
  `_tampilLayarLogo()` dengan `{tahan:true}`, lalu dilepas `_layarLogoSelesai()` dari `startApp()` dan `showLogin()`.
  Tombol Masuk tetap memunculkannya sekali lagi lewat `_tampilLayarLogo(true)`; pengaman `_layarLogoSudah` supaya tidak
  muncul dua kali dalam satu muat halaman (karena `startApp()` juga jalan lagi setelah profil disimpan).
  Latar penutup mengikuti tema (`html[data-theme="dark"] .lz-muat`, `styles.css` baris 6670 dan 6672), dan
  `index.html:38` memasang `data-theme` inline di `<head>` supaya tema sudah benar sejak penutup dirakit. Linimasa 55%
  (sekitar 2,5 detik). Menutup menunggu animasi selesai DAN data siap, pengaman 9 detik; gerak dikurangi tidak
  menampilkannya. Selama aktif `html.lz-muat-aktif` menahan animasi logo bilah menu (`siapDilihat`), yang baru bergerak
  sesudah penutup lepas — itu sebabnya `test_logo_ui.js` harus menunggu `.lz-muat` hilang dulu sebelum mengukur logo
  bilah. Kepala halaman publik memakai `LZLogo.statis()` (logo SVG baru), bukan logo unggahan Pengaturan.
  **10 Desember 2026:** batang pemuat tiga garis di `#boot` aplikasi utama dihapus, tinggal animasi logo; modul
  lain tetap memakai batangnya karena di sana tidak ada animasi logo yang menggantikannya. Pindah tab atau menu
  tidak lagi memicu selubung logo penuh: `go()`, `setLapTab()`, dan `rmSetMode()` menaikkan hitungan `__ringan`
  selama render, `__barShow` melewati `LZ.sibukMulai()` untuk permintaan di dalamnya, dan `__barHide` baru
  menutup selubung saat tidak ada lagi permintaan berat yang tersisa. Proses berat di luar navigasi (impor,
  simpan, cadangan, PDF) tetap memakai selubung. Dijaga `test_muat_logo.js` dan `test_rekap_pentasyarufan.js`.
- **Tombol tema di HP** (6 Oktober 2026): di bawah 520 px tombol di `.page-head-aksi` menempel di pojok kanan atas kepala,
  sebaris dengan judul (`position:absolute !important`, `top:-5px`), judul diberi ruang kanan 50 px; tombol lain (Tambah,
  Impor) tetap di baris bawah. Berlaku untuk semua modul. Di aplikasi utama tombolnya memang disembunyikan di HP (ada di
  menu akun). Dijaga `test_tema_ui.js`.
- **Dasbor di HP** (6 Oktober 2026): ukuran widget hasil tarik (`dimensions` di `laz_dashlayout`) ditulis sebagai gaya
  SEBARIS ber-!important, yang menang atas aturan HP di stylesheet; kartu terukur 240 px di layar 390 dengan tinggi
  terkunci dan isi meluber. `dashSempit()` (di bawah 1024 px) membuat render mengabaikan ukuran tersimpan (datanya tidak
  dihapus), dan dasbor digambar ulang saat lebar melewati 1024 px. Aturan umum: gaya sebaris ber-!important tidak bisa
  dikalahkan stylesheet, jangan dipakai untuk nilai yang harus berbeda per ukuran layar. Baris Tunai/Non Tunai
  (`.tn-baris`, `.tn-angka`) menurunkan angka ke baris sendiri di bawah 640 px. `tools/potret_dasbor_hp.js` memotret
  dasbor dengan engine asli atas data tiruan (`LZ_LAY` menyuntik layout tersimpan). Dijaga `test_dasbor_hp.js`.
- **Dasbor v5 diterapkan ke web asli** (10 Desember 2026): bahasa tampilan rancangan figcraft v5 (kartu sudut 20 px,
  kartu Penghimpunan pastel, tabel berkepala pita hangat) diterapkan sebagai blok penimpa di akhir `styles.css`,
  dengan SEMUA kartu lama tetap ada (Pilar, Penerimaan per Layanan, Ashnaf, Fundraising, aktivitas, RAPB, KLL).
  Grafik Tren Arus Dana digambar ulang: garis halus `rmHalus` (titik kendali mendatar, tidak melewati nilai asli),
  SVG hanya berisi garis/bidang dengan `vector-effect=non-scaling-stroke`, label sumbu dan bulan sebagai HTML di luar
  SVG supaya tidak gepeng saat direntangkan, label bulan singkatan Indonesia (`RM_BLN`) supaya muat di sel HP ~25 px,
  dan penanda puncak dijepit (`ujung-kiri`/`ujung-kanan`) supaya tidak terpotong tepi kartu. Sparkline KPI memakai
  `rmHalus` yang sama. Di HP ada menu cepat lima tab di bawah (`#hpTabbar` di `index.html`, hanya tampil di bawah
  640 px; `go()` menyalakan tab aktif lewat `petaTab`, Saldo KLL ikut menyorot Saldo) dengan ruang bawah konten
  termasuk safe-area. Blok CSS v5 sengaja ditaruh terakhir sebagai penimpa, bukan menyunting aturan lama yang
  masih dipakai halaman lain. Dijaga `test_dasbor_v5.js`, `test_dasbor_hp.js`, `test_dasbor_v9.js`, `test_dasbor_v10.js`.
- **Fundraising ke buku utama** (6 Oktober 2026): `ambil.catat` di `api/fund.js` menulis ke buku lewat `panggilBuku` (memanggil `api/rpc.js` dengan req buatan server `__dalamProses:true` sehingga `ctx.dalamProses` hanya benar dari server; `apiFundHimpunkan` di `_engine.js` baru memercayai nama fundraising dari situ). Form: Jenis dana, Detail (Infak Umum/Terikat), Pilar (wajib bila terikat). Gagal menulis buku tidak membatalkan catatan lapangan: ada dialog Coba lagi (`ambil.tulisBuku`, aman diulang) dan baris tetap di halaman Cocokkan. Idempotensi: penanda `(h_xxx)` di kolom keterangan. Kwitansi dan kirim WA memakai `lib/blast/kwitansi.js` (dibagi dengan `api/blast.js`); `apiGetKwitansi` kini menyaring settings lewat `_settingsAman` (menutup kebocoran `lg_*`/`lhToken*`). Tetap 10 dari 12 fungsi. Bendahara jangan input ulang manual donasi yang sudah masuk lewat Fundraising. Dijaga `test_fund_buku.js`, `test_fund_ui.js`.
- **Impor donatur dan baca kwitansi di Fundraising** (6 Oktober 2026): `donatur.impor` di `api/fund.js` (izin `donatur.ubah`, parser `lib/fund/impor-donatur.js`, urutan nama, alamat, nomor, jadwal; nomor dicari sebagai isian berbentuk nomor HP; jadwal: tanggal, "setiap Senin", "tanggal 5"). `simpan:false` hanya memeriksa, nomor yang sudah ada tidak digandakan, maksimum 500 baris. Donatur impor boleh TANPA lokasi (`simpanDonatur(..., {tanpaLokasi:true})`, lokasi null, alamat teks tetap tampil); formulir manual tetap wajib lokasi. Nomor WA donatur Fundraising TIDAK wajib (6 Oktober 2026), tetapi kalau diisi harus sah; impor mengosongkan kolom ketiga sebagai tanpa nomor, dan dedup nomor hanya untuk nomor yang ada. Kirim kwitansi WA tetap meminta nomor di popup. Form Diambil punya tombol Baca kwitansi yang memakai `/api/ocr` yang sama dengan Penghimpunan: `api/ocr.js` menerima izin `fundraising` create bila izin `penghimpunan` tidak ada (hanya aksi `baca` dan `status`). Di `fund.js` fungsi kecilkan gambar OCR bernama `kecilkanDataUrl` karena `kecilkanGambar` sudah dipakai foto profil (nama kembar di satu berkas menimpa diam-diam). Dijaga `test_fund_fitur.js` bagian J dan `test_fund_ui.js`.
- **Cetak Kwitansi massal, Cetak Harian, A2 acak** (6 Oktober 2026): tab Laporan > Cetak Kwitansi (bulan atau rentang tanggal)
  memanggil `apiKwitansiRentang` (butuh izin lihat `laporan` DAN `penghimpunan`; maksimum 400 hari dan 300 kwitansi per
  permintaan, sisanya `dipotong:true`). Tiap kwitansi digambar `LZKwitansi.gambar` (sama dengan Penghimpunan), dijadikan JPEG,
  lalu dirakit `src/public/js/lz-pdf.js` (`LZPdf.buat`, penulis PDF buatan sendiri tanpa pustaka luar) jadi satu berkas, satu
  kwitansi satu halaman A5 mendatar. Cetak Harian (`buildHarianHTML`) dirapikan: garis datar, kolom nomor tidak patah,
  rekap 3 kolom sama lebar, muat 2 halaman untuk 14+5 transaksi. Denominasi A2 otomatis kini acak
  (`src/public/js/lz-denominasi.js`, `LZDenominasi.acak`): selalu pas, ratusan ditutup koin 200/100, kelipatan 1.000 tetap
  berkoin 500/1.000, kertas lintas semua nominal dan sesekali kosong. HASIL ACAK DIINGAT (`A2_ACAK`) karena `a2Nilai()`
  dipanggil berkali-kali; tanpa itu angka pratinjau dan cetak berbeda. Tombol "Acak ulang" mengosongkan ingatan.
  `tools/potret_cetak.js harian|a2 [folder] [jumlah]` memotret dokumen cetak lewat engine asli. Dijaga
  `test_kwitansi_massal.js` dan `test_denominasi.js`.
- **Dua modul punya sesi sendiri**: `lib/media/sesi-laz.js` dan padanannya di
  fund/blast/ai memetakan izin LAZDigital ke izin modulnya.
- **Unduh PDF rekap setoran KLL/ULL per bulan atau tahun** (6 Desember 2026): `/h/<kode>` menampilkan pilihan bulan, tahun, serta "Semua bulan"; ekspor A4 mendatar dirakit dengan `LZPdf.buat` dari angka rekap yang sama dengan layar. `apiPenghimpunanHarian(..., {tahun})` menambahkan rekap 12 bulan + per kantor, hanya untuk tautan kantor; tahun depan/tidak sah dan tautan donatur tidak mendapat rekap ini. PDF memuat rincian dana, transaksi, total, kantor belum setor, serta footer halaman. Dijaga `test_link_harian.js` (109 butir) dan pemeriksaan PDF kanvas di Playwright.
- **Saldo KLL satu jalur dengan Analisa, tetap benar saat difilter bulan** (6 Desember 2026): `_saldoAnalisaUntuk` membaca nama kantor lewat `resolveLayananName` (termasuk kwitansi yang lupa menulis KLL/ULL dan `layananId` kosong), bukan hanya `layananId`. `apiSaldoLayanan` menampilkan `umpKeluar` bruto dari `_rekapUmpLpjKantor` (bukan sisa UMP), dan saat `bulan` dipilih angka setoran/uang muka/LPJ diambil dari `hitungSaldoLayanan` bulan itu sementara saldo akhir tetap kumulatif Analisa. Nama kantor yang hanya menjadi awalan beberapa kantor ("ULL Masjid") tidak lagi ditebak salah satu. Dijaga `test_ump_jurnal_baca.js`, `test_closing_bagi_hasil.js`, `test_kantor_kembar.js`.
- **Pilar akun tidak ditimpa keterangan** (6 Desember 2026): pada impor jurnal, pilar dari akun kredit yang sudah tegas dipertahankan; keterangan hanya menyempurnakan pilar kosong/"Sosial Dakwah". Pertentangan akun vs keterangan (mis. akun Pendidikan, keterangan Ambulan) muncul sebagai temuan `pilarTakCocok` dan diterapkan setelah orang memutuskan. `KATEGORI_TERIKAT_FR` dan `PILAR_TERIKAT` Fundraising kini sama dengan `KATEGORI_TERIKAT` di `app.js` (termasuk Keagamaan). Dijaga `test_impor_berkas.js`, `test_impor_berkas_ui.js`, `test_fund_buku.js`.
- **Urutan menu menerima id camelCase** (6 Desember 2026): `apiUpdateMyProfile` memakai `/^[A-Za-z][A-Za-z0-9]{0,23}$/`, sehingga `saldoDaerahRinci` dan `kodeAksesKL` bisa disimpan; saringan lama hanya huruf kecil dan membuat jendela urutan menu tidak pernah tertutup. Dijaga `test_tampilan_kll_menu.js`.
- **Sumber Rekap Bulanan dikunci per tabel** (10 Desember 2026): Rekap Penghimpunan hanya membaca `Penghimpunan`; Rekap Pentasyarufan membaca `Pentasyarufan` TANPA baris `UMP LPJ ...` dan membaca `UangMuka` untuk UMP. Alasannya bukan selera: impor jurnal menaruh UMP di `UangMuka` dan LPJ di `Pentasyarufan`, sementara LPJ adalah pertanggungjawaban dari uang yang sudah keluar saat UMP. Membaca `Pentasyarufan` saja kehilangan seluruh UMP (terukur Rp5,24 miliar pada cadangan 9 Desember 2026); membaca UMP dan LPJ sekaligus menghitung satu penyaluran dua kali. UMP dihitung menurut `dana` (Zakat/Infak/Amil) dan kata "Terikat"/"Umum" pada keterangan; UMP tidak menambah "jiwa penerima" karena uangnya dititipkan ke kantor, bukan dibayarkan ke mustahik. Pengembalian UMP mengurangi, baris `UangMuka` selain seksi UMP (mis. biaya administrasi bank) tidak dibaca. Kantor tetap dipisah `resolveLayananName`; UMP tanpa kantor (`layanan` kosong/"Lainnya") masuk Daerah. Batas yang jujur: pilar rinci (Pendidikan, Kesehatan, dan seterusnya) tidak ada di baris UMP, hanya di LPJ, jadi rincian program UMP tidak muncul di Rekap. Dijaga `test_rekap_pentasyarufan.js` (fixture UMP, pengembalian, LPJ, dan biaya bank).
- **Tanggal rekap dibaca sebagai WIB, bukan potongan string** (10 Desember 2026): baris hasil impor jurnal tersimpan sebagai waktu UTC, transaksi 1 Februari WIB tertulis `2026-01-31T17:00:00.000Z`. `_rekapTanggalBuku` menambah 7 jam sebelum tahun/bulan dibaca; tanpa itu transaksi tanggal 1 masuk bulan sebelumnya dan transaksi 1 Januari jatuh ke tahun lalu sehingga hilang. Terukur pada cadangan 9 Desember 2026: November kelebihan Rp209.668.540, Desember kurang Rp210.999.340, padahal jurnalnya benar. Tanggal polos `2026-02-01` tidak bergeser. Dijaga `test_rekap_memanjang.js` (satu baris `...T17:00Z` di 1 Feb dan satu di 31 Des 2025).
- **Bagi hasil rekening amil tetap penerimaan amil** (10 Desember 2026): `jenisDana=Amil` dengan `subJenis="Bagi Hasil Bank"` masuk baris Amil; "Hak Amil" tetap ditolak karena alokasi, bukan uang masuk. Tanpa ini Rekap Penghimpunan 2026 kurang Rp4.780.104 dibanding jurnal. Dijaga `test_rekap_memanjang.js`.
- **Pencocokan rekap dengan jurnal asli** (10 Desember 2026): `node tools/rekon-bulanan.js --backup <folder> --jurnal <xlsx> ...` mencetak tabel rekap lawan jurnal per bulan, memastikan uang masuk rekap sama dengan sheet (selisih harus 0; Hak Amil dikeluarkan lebih dulu), lalu menunjukkan baris mana yang menyebabkan sisa selisih dari kedua arah. Alat ini bukan bagian rangkaian uji karena berkas jurnal pemilik tidak masuk repositori. Hasil 9 Desember 2026: rekap = sheet persis; Jul, Agu, Nov, Des sama persis dengan jurnal; sisa Rp136.133.010 (Penghimpunan) dan Rp27.519.410 (Pentasyarufan) berasal dari baris di aplikasi yang nominalnya tidak ada di jurnal, bukan dari cara rekap membaca tabel. Sisi jurnal hanya menghitung seksi UMP dari `umpValid`: baris biaya administrasi bank yang ikut terurai di situ (Rp6.500, Mei) tidak dibaca rekap dari `UangMuka`, jadi tidak dihitung di sisi jurnal juga.
- **Perbaiki data sesuai jurnal** (11 Desember 2026): `node tools/perbaiki-sesuai-jurnal.js --backup <folder> --out <folder-baru> --jurnal <xlsx> ... --tulis` memasangkan baris aplikasi dengan jurnal per baris (nominal sama, hari buku WIB berjarak <= 4 hari, uraian mirip memakai kandungan kata; nominal salah ketik dibetulkan bila tanggal dan uraian sama; pasangan unik bertanggal jauh diselaraskan tanggalnya). Baris aplikasi tanpa pasangan hanya dihapus bila di dalam cakupan tanggal jurnal; baris jurnal yang belum ada disisipkan lewat `apiSaveImportedData`; LPJ tidak disentuh. Tanpa `--tulis` hanya laporan. Hasil atas cadangan 9 Desember 2026: terhapus 35 baris Penghimpunan (Rp136.238.045), 20 baris Pentasyarufan tanpa LPJ (Rp12.398.000), 1 baris UMP (Rp20.000.000); tersisip 12 + 22 baris jurnal; 98 + 49 + 10 tanggal diselaraskan; sesudah perbaikan rekon lawan jurnal nol di semua bulan. Akar dobelnya impor ulang versi berkas berbeda dengan tanggal bergeser, dan penanda duplikat kini membandingkan hari buku WIB (`_rekapTanggalBuku`) di `markDuplicates` dan sidik anti-dobel UMP `apiSaveImportedData`, bukan string tanggal apa adanya. Pemasangan ke produksi memakai `pulihkan.json` hasil alat atas cadangan terbaru (bukan cadangan lama). Dijaga `test_perbaiki_sesuai_jurnal.js`.
- **Audit UI mobile 11 Desember 2026 (Playwright + axe-core, GitHub dequelabs/axe-core)**: semua halaman diukur di 390/768/1280. Temuan dan perbaikan: bilah tab HP sempat menyusun ke bawah (281px di 390px) karena aturan elemen `nav{flex-direction:column}` sidebar mengenai `#hpTabbar` yang juga `<nav>`; kini ditegaskan `flex-direction:row`. Nama pengguna di bilah atas keluar layar (478px di lebar 390) sehingga `.uc-name/.uc-role` disembunyikan di <=640px. Ukuran sentuh HP dinaikkan di blok media 768px (btn 40, btn-sm 40 lewat aturan `data-sentuh`, qchip 36, btn-dropdown 42, pr-chip 40, lap-tab 40, icon-btn 44 di perangkat sentuh, baris menu laci 44 di <=1023px) dan huruf input form 16px (sebelumnya 12,5px, iOS memperbesar saat fokus). `fld()` kini memasangkan label ke input otomatis dari id kontrol pertamanya. Tombol ikon tabel (pensil/sampah/kwitansi/bukti) diberi `title`+`aria-label` (axe critical button-name). Token teks status digelapkan khusus tema terang (hijau/merah/amber/biru/ungu dan `--accent-d` ke #B33E1F; amber sebelumnya 1,87:1) dan biru/ungu tema gelap dinaikkan sedikit (sebelumnya 4,30:1 dan 4,06:1); `--muted` terang #666E78/#71665E. Wilayah geser (`.tabel-geser`, `.rm-geser`, isi `.table-wrap`, `.wc-b`) dipasang tabindex=0 lewat MutationObserver satu kali di `_mulaiBoot`. Hasil audit ulang: axe wcag2a/aa nol pelanggaran di semua halaman pada 390px, tidak ada kontrol <36px di 390px, tanpa gulir mendatar. Dijaga `test_audit_ui_mobile.js` (390px sentuh: tabbar mendatar, chip nama, ukuran sentuh form, nama tombol ikon, label Pengaturan, kontras .desc dan badge, geser bisa difokus).
- **Broadcast dirapikan** (14 Desember 2026): label kotak cari kontak/antrean dipasang (`aria-label` + `type=search`), label textarea isi pesan satuan dan massal dipasangkan (`teksPesanSatuan`/`teksPesanMassal`) dan pemilih template diberi `aria-label`, semua label Pengaturan Blast dipasangkan ke inputnya (`stNama` sampai `stWebhookRahasia`), kotak centang tabel seragam 20px (24px di HP) dan keping penanda `{{nama}}` minimal 36px di HP. Kotak saring Penghimpunan/Pentasyarufan/Mutasi yang tadinya tanpa label kini berlabel. `test_blast.js` yang selama ini tidak bisa jalan sendiri (membaca `tools/db-kll2-uji.json` yang terfilter .gitignore dan menulis `/tmp` ala Linux) kini membangun DB uji sendiri lewat `setup()` dan terdaftar di pelari utama. Hasil audit ulang Playwright+axe pada semua subhalaman Broadcast di 390px: nol pelanggaran wcag2a/aa, tanpa label hilang. Dijaga `test_blast.js` (36 cek), `test_blast_ui.js`, `test_blast_fitur.js`, `test_percakapan.js`, `test_audit_ui_mobile.js`.
- **Kantor uang muka dibaca dari kolomnya, bukan dari keterangan** (31 Desember 2026): `apiRekapMemanjang` mode `salur` kini mengisi `layananId` baris `UangMuka` dari kolom `layanan` (dicocokkan ke label master Layanan) sebelum disaring. Sebelumnya baris itu hanya membawa `keterangan`, sehingga keterangan seperti "Uang Muka Program Infak" dipotong `resolveLayananName` menjadi nama kantor bayangan dan uang muka yang sama muncul di kantor yang salah — totalnya benar, pembagian per kantornya tidak. Layanan yang tidak terdaftar tetap jatuh ke pembacaan keterangan seperti sebelumnya. Dijaga `test_rekap_memanjang.js`.
- **Rekap bulanan bisa dipecah per pilar** (31 Desember 2026): `apiRekapMemanjang` (kedua mode) kini mengirim `pilar` — deret 12 bulan per label pilar untuk kantor yang sedang disaring, memakai penyaring tanggal WIB dan resolusi kantor yang sama dengan tabel penerimaan. Baris yang kolom pilarnya kosong tidak hilang: labelnya diambil dari subjenis/jenis dana, dan UMP masuk label "Uang muka program" karena `UangMuka` tidak punya kolom pilar. Jumlah seluruh pilar selalu sama dengan total penerimaan, dan itu yang diuji. Dijaga `test_rekap_memanjang.js`.
- **Koreksi jurnal di tempat dan impor historis** (31 Desember 2026): `apiSelaraskanJurnal` kini boleh memperbaiki `akunKredit` dan `keterangan` baris Penghimpunan tanpa mengganti id maupun nomor kwitansi, karena jurnal bank memuat akun lawan dan uraian yang harus sama sedangkan identitas transaksi tidak boleh berubah. Baris jurnal yang tidak bisa lewat pagar impor biasa — baris kembar yang memang muncul dua kali di rekening koran dan uang muka lama yang saldonya sudah minus karena transaksi sesudahnya terlanjur dibukukan — masuk lewat argumen keempat `apiSaveImportedData(..., { historis:true, alasan })`: wajib izin `settings.edit`, dibatasi 50 baris sekali panggil, penolakan gerbang saldo tetap dicatat sebagai peringatan berpenanda `(historis)`, dan alasannya masuk audit. Pagar biasa (sidik anti-dobel dan gerbang saldo) tidak dilonggarkan. Dijaga `test_selaras_jurnal.js` dan `test_impor_historis.js`.
- **Halaman UMP dirapikan dan dikunci** (14 Desember 2026, tanpa alur baru): penyimpanan localStorage kini per pengajuan (kunci `laz_ump_v1_<waktu>_<urut>_<acak>` plus daftar ringkas `laz_ump_daftar_v1` dan kunci aktif `laz_ump_aktif`), sebelumnya satu kunci bersama sehingga pengajuan baru menimpa yang lama tanpa peringatan. Daftar riwayat tampil di langkah 1 dengan tombol Pengajuan baru dan Hapus yang dipilih; pengajuan yang sudah berisi selalu ditaruh di depan daftar. `simpan()` wajib kunci sah; `muat()` tanpa kunci memilih pengajuan berisi pertama. Bug yang ketemu saat pengerjaan: variabel bernama `total` di dalam fungsi label menimpa fungsi `total()` sehingga simpan kedua meledak Maximum call stack, kini dijaga uji simpan kedua. Tombol tema 44px, kotak centang gaji 24px dengan baris label 44px, dan tanda centang kartu pilihan diberi `pointer-events:none` plus aturan `:checked ~ .up-tanda` supaya klik tepat di tanda tidak membatalkan dirinya (inputnya 1x1px di posisi yang sama). Isian tetap hanya di browser, tidak dikirim ke server. Dijaga `test_ump.js` (74 cek, termasuk A/B dan simpan kedua) dan `test_ump_tampilan.js` (8 cek di peramban 390px sentuh).
- **Audit UI susulan 14 Desember 2026**: pita tablet 641-1023px belum terukur pada audit 11 Desember. Di 768px `.uc-name/.uc-role` tampil tetapi kanan di 856px (seluruhnya terpotong layar kanan), karena aturan sembunyinya hanya menjangkau <=640px; kini disembunyikan di <=1023px (avatar tetap bisa diketuk). Padding bawah `.main` di <=640px ternyata hanya 14px, bukan 80px seperti tertulis, karena `.main{padding-bottom}` tanpa !important kalah oleh `.app .main{padding:... !important}` di blok atas; bilah tab HP terukur 65px sehingga ujung bawah halaman permanen tertutup. Kini `.app .main{padding-bottom:calc(84px + safe-area) !important}` di blok <=640px. Bidang sentuh grafik tren (`.area-hit`) selebar clamp(28px,8%,56px) pada titik berjarak ~23px di 390px saling menimpa 58px; lebarnya kini dari JS mengikuti jarak titik, 100/(n-1) persen, dengan max-width 56px di CSS. Broadcast: kotak centang grup/segmen massal, radio cara penerima, sakelar Pengaturan, dan izin pengguna masih 16px; kini memakai kelas baru `input.kotak` (20px desktop, 24px di <=768px). Kelas `.tandai` TIDAK boleh dipakai ulang untuk itu: `pasangTandai` memasang `onchange` pada semua `.tandai` di halaman dan menimpa handler grup massal (terbukti di F0d `test_blast_ui.js`). Label nama kiriman massal dan kotak cari grup/segmen dipasangkan; kotak cari dalam dropdown kustom `lz-ui.js` diberi `aria-label` dan nama select asli diteruskan ke tombol kustomnya. Halaman publik: `public.html` baris kedua kaki memakai opacity .75 sehingga kontras efektif jatuh 5,09:1 menjadi 3,09:1 (opacity dihapus), input kwitansi dan kode akses saldo-kl/sinkron-kl berlabel. Hasil audit ulang: axe wcag2a/aa nol di semua view utama dan subhalaman Broadcast, tanpa tumpang tindih area-hit, tanpa pelanggar luar di 768px selain tabel di dalam `.table-wrap`. Dijaga `test_audit_ui_mobile.js` (23 cek), `test_blast_ui.js` F3 (159), `test_audit_publik.js` (11, baru).
- **Satu loading saja: motion graphic logo** (14 Desember 2026, keputusan pemilik): loading yang bergerak di seluruh aplikasi hanya logo `.lz-muat`/`LZLogo.muat`/`LZLogo.muatKecil`. Batang `.lz-bar` dibuang dari `#boot` dan `#sibuk` semua halaman modul (blast, fund, media, ai, surat, pengajuan) serta `public.html`/`harian.html`/`ump.html` yang dulu tampil bersama penutup logo; boot modul kini memanggil `LZLogo.muat({tahan:true})` dan melepasnya di `selesaiMemuat()`. Selubung sibuk (`LZ.sibukMulai` di app.js dan `mulaiSibuk` tiap modul) memutar `LZLogo.muatKecil` ke wadah `.sibuk-logo`. Loader sebaris konten `BOXES_SPINNER` menjadi logo diam (`.lz-logo-statis` dari `LZLogo.svg()`), skeleton `.skeleton` tidak lagi berdenyut shimmer, spinner cincin `kl-load` (saldo-kl/sinkron-kl), `.sp-putar`, `.spinner`, dan putaran ikon tombol UMP dimatikan. `#topbar-loader` memang sudah `display:none` global. Dijaga `test_loading_satu.js` (18 cek, baru) dan seksi boot di `test_blast_ui.js`. Catatan: `tools/test_loader_ui.js` adalah uji warisan tak terdaftar yang mengunci desain `.lz-bar` lama dan path Linux absolut, sudah tidak berjalan sebelum perubahan ini.
- **Pengajuan UMP + LPJ KLL/ULL di server** (pemilik, 29-30 Desember 2026): halaman publik `/saldo-kl.html` mendapat tab ketiga "UMP & LPJ"; alamat pendek `/ump-kl` (`vercel.json`) membuka `/saldo-kl.html?tab=ump`. Login memakai kode akses KL yang sama (`kodeAksesKL`, `KL-XXXXXXXX`), tidak ada sesi/akun baru. Data disimpan di server (kv prefix `ump:` lewat `lib/ump/db.js` + `lib/ump/ump.js`, tanpa menambah tabel Postgres), lampiran nota/foto/kwitansi di Google Drive bila `_drive.driveSiapSurat()` siap atau base64 di kv sebagai cadangan. Fungsi publik (PUBLIC_FN) di `api/_engine.js`: `apiUmpKLHalaman`, `apiUmpKLPengajuanSimpan`, `apiUmpKLLpjSimpan`, `apiUmpKLBerkasUnggah`, `apiUmpKLBerkasAmbil`; fungsi admin: `apiUmpAdminDaftar`, `apiUmpAdminDetail`, `apiUmpAdminBerkasAmbil`, `apiUmpAdminVerifikasi`, `apiUmpAdminSetelan` (izin `pentasyarufan`, setelan `settings`). Alur: (a) pengajuan baru F-08 A/B/C/D dengan aturan server yang sama seperti `LZUmp` (total hanya formulir terpilih, 4 sumber dana boleh campur dalam satu pengajuan) atau (b) pengajuan LPJ dari baris `UangMuka` yang sudah tercatat (satu baris UangMuka hanya untuk satu LPJ; baris 2027+ selalu tampil, baris 2026 hanya bila setelan `umpTampilkanLama` di Settings bernilai `true`); (c) rincian LPJ banyak baris, tiap baris wajib tanggal, uraian, nominal, sumber dana (Zakat / Infak Umum / Infak Terikat + pilar / Amil), minimal satu nota/kwitansi (boleh beberapa berkas: gambar JPG/PNG/WEBP atau PDF), foto kegiatan opsional per baris; total boleh kurang dari nominal diajukan (sisa ditampilkan) tetapi tidak boleh melebihi; (d) status `draf` -> `dikirim` -> `diverifikasi`, tanpa penolakan. Setelah admin memverifikasi, tiap baris rincian menjadi satu baris `Pentasyarufan` (`section` `UMP LPJ ZAKAT/INFAK/AMIL`, `sumberDana` sesuai dana, `program` pilar untuk Infak Terikat, `namaPenerima` = nama kantor, `noBukti` baru) sehingga "Belum LPJ" di Saldo KLL/ULL berkurang. Admin melihat semua pengajuan di menu baru "UMP & LPJ KL/UL" (`viewUmpKL` di `app.js`) dengan detail, verifikasi, unduh PDF LPJ per record, dan unduh Excel data pengajuan + rincian; tombol "Salin link UMP & LPJ" ada di menu Kode Akses KL. PDF LPJ (`src/public/js/lz-lpj.js`, gaya kop F-08) memuat identitas, ringkasan F-08, tabel rincian, total, sisa, tanda tangan, dan halaman lampiran nota/foto (gambar ditanam; nota PDF dirender halaman pertamanya lewat pdf.js lokal bila tersedia). Lampiran disusun seperti rak: 2 sampai 3 berkas berjajar ke kanan (nota tegak 3 kolom, nota mendatar 2 kolom), baris berikutnya turun ke bawah sesuai sisa halaman, dan baru pindah halaman bila penuh; sebelumnya satu berkas selalu memakai satu halaman penuh sehingga nota kecil menjadi raksasa. UI KL ada di `src/public/js/ump-kl.js`. Pemilih tanggal dan dropdown dana/pilar memakai `src/public/js/lz-ui.js` (`enhanceDatePickers`/`enhanceSelects`), dipanggil ulang lewat `tandaiPerluEnhance()` setiap `gambarIsi()` menggambar ulang `#klIsi`; input `type=date` asli disembunyikan dan diganti kalender web. Isian di dalam `.ump-form`/`.ump-baris` wajib mengalahkan `flex: 1 1 220px` milik `.kl-input` (menjadi `flex:0 0 auto; width:100%`) karena di dalam label kolom basis 220px itu menjadi tinggi 220px (terlihat di layar), dan tinggi isian/dropdown dikunci 40px di formulir serta 36-40px di baris F-08. Tombol "Ubah Formulir" memakai `UmpKL.ubahPengajuan(id)` yang membuka isian lama; penangan input formulir dipisah bernama `ubahIsianPengajuan(el)` (dulu kedua peran memakai nama `ubahPengajuan`, sehingga tombol melempar galat dan tidak berfungsi). Tab "UMP & LPJ" juga menampilkan kartu **Ringkasan** dari `apiUmpKLHalaman.ringkasan`: saldo akhir (`_saldoAnalisaUntuk(null,'','',true)`, sama dengan `apiSaldoKLPublik`), UMP keluar, dan UMP belum LPJ (`_rekapUmpLpjKantor` + `_belumLpjKantor`, yaitu UMP keluar dikurangi LPJ di Pentasyarufan dan UMP dikembalikan). Kolom wajib ditandai bintang merah `.ump-bintang`, kolom salah diberi `.ump-salah` (border merah) plus pesan `.ump-err-kolom`; setiap aksi KL menampilkan selubung loading `#umpSibuk` (logo `LZLogo.muatKecil`) dan pop-up `.toast` lewat `umpToast()` untuk berhasil/gagal, termasuk saat unggah berkas dan membuat PDF; aksi admin memakai `LZ.sibukMulai`/`sibukSelesai` dan `toast()`. Dijaga `tools/test_ump_kl.js` (93 cek: aturan formulir, akses kode, isolasi kantor, unggah gambar/PDF, validasi LPJ, verifikasi ke Pentasyarufan, setelan data 2026, ringkasan, PDF termasuk tata letak grid lampiran, halaman statis) dan `tools/test_ump_kl_ui.js` (55 cek peramban: kalender custom, tinggi isian, pilihan tampil beda, validasi bintang/merah + pop-up, loading, Ubah Formulir, dropdown pilar, unggah nota JPG+PDF, unduh PDF, verifikasi admin).

- **Formulir F-08-A dan F-08-B ditambahkan** (14 Desember 2026, dari berkas "F08- Formulir KLL (1) (2).docx" pemilik): A = usulan pendistribusian zakat (non amil), kolomnya NO | ASNAF | JUMLAH | PILAR / PROGRAM dengan 7 asnaf (Fakir, Miskin, Muallaf, Riqab, Gharimin, Fi Sabilillah, Ibnu Sabil; tanpa Amil); B = usulan pendistribusian infak terikat (non amil), sama seperti C (8 pilar). Keduanya punya centang lampiran "Formulir pengajuan lengkap" dan "Proposal Program" yang tercetak sesudah tabel, meniru pola daftar gaji di D. Urutan halaman PDF A, B, C, D; pesan WA menyebut total A dan B. Pilihan formulir menjadi empat kotak di langkah 1 (`f_a` sampai `f_d`), galat kosong memakai id `f_a`, dan `LANGKAH_ID` langkah 2 ditambah `a_0`/`b_0`. Judul mengikuti jenis kantor (KLL/ULL) seperti C dan D. Link dan kunci akses tidak berubah; tetap satu token link KLL/ULL yang sama. Dijaga blok A/B di `test_ump.js`.
- **Sinkronisasi UI, mobile drawer, grid KPI, dan 12 halaman HTML** (23 November 2026): blok penjaga `@media (max-width:1023px)` dipasang di akhir `styles.css` agar aturan global `.topnav` (`will-change:transform`, `overflow:hidden`), `.tn-brand`, `.tn-right`, dan `.app.collapsed .tn-item .tn-tip` tidak memotong drawer atau menghilangkan teks menu di HP/tablet, urutan `100vh`/`100dvh` dibenarkan, dan `#lencanaPeran`/`#lencanaLingkup`/`#lencanaDriver` disembunyikan seragam di `< 1024px`. Grid KPI 3 kartu di Dashboard (`.kpis-v2.is-tiga`), Saldo Kas & Bank (`.saldo-kpi` dikecualikan dari 4 kolom baris 2239), dan `saldo-kl.html` (`.kl-stat` `auto-fit` sambil tetap menyembunyikan kartu Belum LPJ) tidak lagi menyisakan kolom kosong di kanan; grid utama memakai `minmax(0,...)`. Modul Pengajuan (`pengajuan.html`, `js/lz-pengajuan.js`) mendapat tombol tema `.kepala-tema`, pembacaan `sidebar_collapsed`, klik `#chipPengguna`, `enhanceDatePickers`, `xlsx.full.min.js` `async`, dan penghapusan duplikat tombol Kembali di nav. Tiga menu 20 Nov (`Saldo Daerah Rinci`, `Saldo KLL & ULL Rinci`, `Kode Akses KL` di `app.js`) memakai `.page-head` (mendapat tombol tema otomatis), `.tabel-geser`, dan tanggal `today()`. Seluruh 12 HTML memuat Google Fonts non-blocking (`media="print"`), `lz-perangkat.js`, `apple-touch-icon`, inisialisasi `data-theme` di `<head>`, dan `<title>` tanpa em dash. Variabel tak terdefinisi (`--body`, `--line`, `--font`, `--primary`, `--bahaya`), kelas karangan (`.input`, `.inp`, `.tbl`, `.pj-fgrid`, `.badge-muted`, `.text-danger`, `.text-success`), `.toast.err`/`.toast--danger`, `.ai-stop`, serta dialog native `alert`/`confirm`/`prompt` di `lz-pengajuan.js`, `lz-jurnal-bank.js`, `asesmen-mustahik.js`, `blast.js`, dan `surat.js` dibersihkan. Dijaga `test_sinkron_ui.js` dan `test_ikon.js` (kini 12 halaman).

---

## 6. Alur kerja wajib

```
1. Ubah kode
2. node tools/<uji yang relevan>.js     (cepat, sambil mengerjakan)
3. uji-sebelum-deploy.bat               (semuanya, wajib, 1 sampai 2 menit)
4. Update memori: CLAUDE.md             (WAJIB, sebelum commit)
5. deploy.bat                           (git add + commit + push)
6. Tunggu Vercel selesai, lalu Ctrl+Shift+R di peramban
```

**Langkah 4 bukan pilihan.** Permintaan pemilik (13 Oktober 2026): memori selalu
diperbarui sebelum commit. Kalau dilewati, commit berikutnya hanya memuat kode
saja sementara pembaca berikutnya membaca versi lama.
Yang harus disentuh:

- **Bagian 5** (satu kesimpulan, satu paragraf) untuk setiap perilaku yang berubah,
  beserta alasannya dan berkas penjaganya.
- **Tabel uji bagian 7** kalau ada uji baru atau uraian suatu uji berubah.
- **Bagian 10** kalau ada tugas pemilik yang selesai atau bertambah.

**`CLAUDE.md` satu-satunya memori proyek ini.** Tiga berkas lain pernah ada dan
sudah dihapus pada 13 Oktober 2026 karena isinya bertentangan dengan kode, dan
repo ini publik:

- `MEMORY.md` terakhir diperbarui 2026-07-07. Menyebut `_engine.js` sekitar
  1.020 baris padahal sekarang 8.157, `app.js` sekitar 115 KB padahal sekarang
  641 KB, direktori lokal yang sudah tidak berlaku, penyimpanan Upstash Redis
  padahal sudah PostgreSQL, **dan kata sandi masuk bawaan** di baris 17.
- `memori.md` masih merujuk tabel akhiran baris yang justru dihapus pada
  19a0ddc dan digantikan `.gitattributes`.
- `PROJECT_MEMORY.md` menyuruh menyalin `api/_engine.js` ke `src/api/_engine.js`
  "setiap kali mengedit backend", padahal folder `src/api` tidak ada sama sekali.
  Isinya juga menyebut database sebagai Google Sheets dan Upstash Redis, endpoint
  utama `api/index.js` (yang sebenarnya `api/rpc.js`), dan deploy lewat
  `npx vercel --prod` (yang sebenarnya `deploy.bat`). Yang paling berbahaya adalah
  perintah sinkronisasi itu: pengikutnya akan menyalin mesin 8.157 baris ke
  tempat yang tidak ada, dan kalau foldernya dibuat, akan ada dua salinan yang
  harus dijaga tanpa ada yang mengingatkan bahwa keduanya harus sama.

Kalau muncul berkas dengan nama seperti itu lagi, jangan dipakai sebagai
rujukan: isinya hanya bisa basi, sedangkan dokumen ini dijaga
`test_panduan_ai.js`. Catatan: `wagateway/PROJECT_MEMORY.md` **berbeda** dan
masih berlaku; itu milik gateway WhatsApp, bukan dokumen ini.

`deploy.bat` hanya mendorong ke GitHub. Vercel yang membangun. Kalau build
gagal, **yang jalan di produksi masih versi lama**, dan gejalanya "perbaikannya
tidak kelihatan" padahal berkasnya sudah benar di komputer. Selalu periksa
status deployment sebelum menyimpulkan kodenya salah.

Untuk WhatsApp gateway: `cd wagateway && npm run uji` (uji kontrak berkas,
reconnect, supervisor, dan pemasangan layanan). Menyalin ke server cukup
dengan `buat-paket.ps1` yang ikut membawa `.env` dan `sessions/`, jadi
sesi WhatsApp tidak perlu dipindai ulang. Supervisor memasang
`node_modules` sendiri bila belum ada, dan `BLAST_SESI` relatif selalu
diresolusi terhadap folder gateway (bukan folder kerja proses), supaya
kredensial tidak pernah "hilang" gara-gara cwd berbeda.

---

## 7. Daftar uji

Dijalankan oleh `uji-sebelum-deploy.bat` lewat `tools/jalankan-uji.js`:
bersamaan (3 sampai 5 sekaligus, yang paling lama dimulai lebih dulu), satu
baris per uji, rincian dan alamat log lengkap hanya untuk yang GAGAL. Satu per
satu seperti dulu: `uji-sebelum-deploy.bat --urut`. Sebagian saja:
`uji-sebelum-deploy.bat impor kll` (hasilnya tidak disebut aman untuk deploy).

**Uji yang membuka Chromium dibatasi 2 sekaligus** (3 kalau prosesor 8 inti
ke atas; ubah dengan `--peramban=N`). Di komputer pemilik (Windows) enam
sekaligus membuat uji yang di sini 7 detik jadi 58 detik, dan empat uji
tampilan gagal karena halamannya tidak terbuka dalam 30 detik. **Uji yang
gagal diulang sekali, sendirian, di akhir**; kalau lulus, tetap tertulis
"diulang sendirian dan lulus" beserta sebab gagal pertamanya, jadi tidak
tersembunyi. Yang gagal dua kali, itu kegagalan sungguhan.

Dua uji terlama sudah dipangkas tanpa mengurangi pemeriksaan:
`test_blast_ui.js` 50 jadi 26 detik (menunggu `data-halaman-siap` yang
dipasang `blast.js`, bukan jeda tetap, dan jeda tanya QR dipendekkan lewat
`window.__ujiJedaQr`), `test_skala_ui.js` 50 jadi 29 detik (tiga lebar layar
dibuka bersamaan). Berurutan dulu 248 detik.
Uji yang mengukur waktu (`test_sidebar_gerak.js`, milidetik hitung tata letak)
bertanda `sendiri: true`: dijalankan paling akhir tanpa teman, karena saat
bersamaan terukur 78 ms lawan batas 45 ms (sendirian 15,8 ms). Uji baru yang
menunggu dengan jeda tetap (`waitForTimeout(900)`) cenderung gagal palsu saat
bersamaan; tunggu keadaannya, bukan waktunya.

**Uji tampilan tidak boleh menunggu internet** (4 Oktober 2026). Halaman memuat Google Fonts lewat `<link>` biasa, dan stylesheet yang belum selesai menahan skrip sesudahnya. Saat internet penguji lambat, uji Media gagal "waiting until load" 30 detik, uji Surat kehabisan 20 detik, uji Fundraising gagal pada isi, padahal kodenya benar. Semua `chromium.launch` kini lewat `tools/_luncurkan.js`: sekali per rangkaian ia mencoba menjangkau fonts.googleapis.com; kalau lambat atau putus, host huruf dan CDN digagalkan seketika (`--host-resolver-rules`) dan `jalankan-uji.js` mencetak catatannya. Uji baru yang membuka peramban harus memakai pembungkus itu, dan `goto` memakai `waitUntil: 'domcontentloaded'`.

Uji yang butuh Playwright akan melewati dirinya sendiri dengan kode keluar 2
kalau Playwright belum ada (`npm i -D playwright && npx playwright install
chromium`); pelarinya menampilkannya sebagai LEWAT beserta alasannya.

| Berkas | Menjaga apa |
|---|---|
| `uji_batas_vercel.js` | jumlah fungsi masih di bawah 12 |
| `test_jalankan_uji.js` | pelari uji: tiap uji punya folder data sendiri, uji yang gagal/macet/hilang terhitung gagal, keluaran ringkas, alat migrasi dan basis data percobaan bergiliran |
| `test_agen.js` | sambungan ke gateway WhatsApp, centang, lampiran |
| `test_impor_jurnal.js` | impor jurnal, tidak ada baris hilang diam-diam |
| `test_impor_jurnal_bank.js` | unggah Excel di zona WIB tidak memundurkan tanggal, akun "Penerimaan ..." di seksi mana pun (PERSEDIAAN, TRANSAKSI BANK) terhitung penghimpunan |
| `test_impor_fr_kolom_f.js` | kolom F jurnal dibaca sebagai FR penghimpunan dan pentasyarufan ("Kantor" jadi Lazismu Daerah Bantul, nama orang apa adanya); ganti nama FR saja memperbarui baris lama tanpa duplikat, FR sama tetap dilewati sebagai duplikat |
| `test_impor_berkas.js`, `test_impor_berkas_ui.js` | aturan kantor (KL/UL, tulisan lengkap, nama lain), temuan sebelum simpan, perbaikan di layar ikut tersimpan, baris dilewati tidak tersimpan, jenis berkas terbaca dari isinya, bagian atas jendela ringkas, pilihan massal rekap/jurnal yang mempertahankan pilihan sendiri, tombol Ubah, tombol bawah sama tinggi dan sejajar (Batal berbingkai di kiri, satu tombol utama), tombol temuan berbingkai, kotak Telusuri sejajar dengan pilihan di sampingnya, fokus tanpa rekap (tanggal dan nama KLL/ULL di depan, sisanya dilipat), fokus dengan rekap (tabel jurnal lawan rekap yang jadi "Sama" setelah disamakan), baris status di kaki jendela, kaki tidak terpotong di lebar 390 |
| `test_jurnal_bank.js` | pembuat jurnal dari rekening koran BPD dan BSI: deteksi nomor rekening di awal, pencocokan ke master rekening, parsing mutasi debet/kredit PDF lokal, ekstraksi cerdas nama dan detail (nama di depan/tengah/belakang dipisahkan, QRIS otomatis bernama NN dan detail Qris), pembersihan kode teknis/ID/nomor panjang, deteksi setor tunai dan KLL/ULL, pemilihan pilar, input detail jurnal per baris, format keterangan jurnal tanpa tanda strip (-), pecah rincian UMP dengan modal terpisah yang stabil dan validasi selisih nominal, format TSV/Excel standar LAZDigital yang lolos uji impor sistem, dan alur antarmuka peramban Playwright |
| `test_samakan_rekap.js` | rekap bulanan jadi patokan: angka jurnal sama dengan rekap setelah disamakan, angka rekap untuk tabel perbandingan cocok dengan itu, biaya admin bank tidak dilewati, LPJ dan label rekap yang bentrok tidak dipindah diam-diam, Closing menghitung gaji KLL yang dibayar Daerah sebagai Daerah |
| `test_anomali_tgl_baris.js` | temuan "kemungkinan salah tanggal" menyertakan nomor baris sumber di berkas Excel |
| `test_impor_periksa_atas.js` | panel "Perlu diperiksa" di paling atas pratinjau impor jurnal: `imporKumpulCurigai` mengumpulkan baris dari temuan perlu/info, beda dana, dan anomali tanggal (bukan rekap, bukan duplikat, bukan yang dilewati); `imporTerapkanManual` mengubah tanggal/nama/jumlah/jenis dana/pilar/kantor dengan validasi semua-atau-tidak-sama-sekali; temuan ikut selesai bila semua barisnya diperiksa (diubah = diterapkan, tidak diubah = dibiarkan). Layar dan klik-kliknya diuji di `test_impor_berkas_ui.js` bagian B2. Fungsi dijalankan apa adanya dari app.js |
| `test_a2_tanda_tangan.js` | tempat, nama kasir, dan nama keuangan Formulir A2 diisi sekali lewat `apiSimpanTandaTanganA2` (izin Laporan > ubah, teks dibersihkan dan dibatasi 80 huruf), tersimpan otomatis saat diubah dan bisa diganti kapan saja; Cetak tidak lagi menyimpan lewat `apiSaveSettings` |
| `test_dashboard_tindak_lanjut.js` | endpoint ringkasan setoran Pending tanpa identitas transaksi, izin Dashboard dan izin data kantor tetap dihormati, endpoint hanya mengirim jumlah, bukan nominal atau identitas transaksi, tautan panel menuju pencarian Penghimpunan dan Monitoring KLL, akses papan ketik dan gaya tema |
| `test_rekap_memanjang.js` | Rekap Bulanan Penghimpunan: izin modul mengikuti mode (bawaan Penghimpunan, `mode:'salur'` wajib izin Pentasyarufan) dan tabel ashnaf penghimpunan hanya terisi bila berizin Pentasyarufan; sebelas baris penerimaan (zakat perorangan/badan/fitrah, infak terikat/umum, CSR, fidyah, qurban, DSKL lain, Amil, Wakaf); jiwa dihitung unik per nama per bulan (bukan per transaksi) dengan badan/perorangan dipisah dari tipeDonatur; program infak terikat dirinci dari keterangan jurnal; saringan kantor memakai resolusi layanan yang sama dengan laporan lain; tab Laporan, empat tabel, PDF A4 melintang dengan lingkup kantor di paling atas, dan gaya tema. Bagian perilaku menjalankan data karangan lewat `runRPC` (total kategori, jiwa unik, ashnaf, program, saringan kantor dan rentang bulan); tanggal `...T17:00:00.000Z` dibaca sebagai hari WIB berikutnya (1 Februari tidak masuk Januari, 1 Januari tidak hilang ke tahun lalu) dan bagi hasil rekening amil masuk baris Amil; Tabel A menggambar baris Jumlah Zakat/Infak/Lainnya di bawah tiap kelompoknya (layar dan PDF A4), dengan jiwa kelompok Zakat memakai muzaki unik dari server |
| `test_rekap_pentasyarufan.js` | Submenu Rekap Bulanan Pentasyarufan: skema jawaban sama persis dengan Penghimpunan tetapi membaca Pentasyarufan dan UangMuka, izin `pentasyarufan.view` dijaga di server (akun satu modul tidak bisa membaca modul lain), baris yang menulis KLL/ULL di nama penerima masuk kantor itu dan baris tanpa penanda tetap Daerah, UMP dari `UangMuka` masuk penyaluran sedangkan `UMP LPJ` tidak menambah nominal, pengembalian UMP mengurangi dan biaya administrasi bank tidak ikut, UMP tidak menambah jiwa penerima, total kategori tidak ada uang hilang, jiwa penerima unik per bulan, badan/lembaga dipisah, ashnaf dan program penyaluran; grafik pertumbuhan diukur di peramban: di 1280 berada di SEBELAH KANAN panel saringan, sama tinggi dengan panel, dan tabel di bawahnya tetap lebih lebar, di 390 menumpuk DI BAWAH panel tanpa gulir mendatar, 12 label bulan, dan judul/total berganti saat mode berpindah; layar pembuka tanpa batang pemuat (animasi logo tetap), pindah tab dengan RPC lambat tidak memunculkan selubung logo sementara proses berat di luar navigasi tetap memunculkannya |
| `test_perbaiki_sesuai_jurnal.js` | Alat perbaiki-sesuai-jurnal atas cadangan dan jurnal karangan: salinan dobel bertanggal geser terhapus, nominal salah ketik dan tanggal bergeser dibetulkan ke jurnal, baris hantu di dalam cakupan jurnal terhapus sedangkan baris sesudah cakupan dipertahankan, baris jurnal yang belum masuk disisipkan dengan nomor kwitansi/bukti baru, LPJ tidak disentuh, mode laporan tidak menulis folder, dan penanda duplikat impor mengenali tanggal tersimpan `...T17:00:00.000Z` sebagai hari yang sama |
| `test_selaras_jurnal.js` | koreksi baris lewat `apiSelaraskanJurnal`: tanggal dan klasifikasi boleh, `akunKredit`/`keterangan` boleh tanpa mengganti id dan nomor kwitansi, nama donatur tetap di luar daftar putih, format tanggal salah serta baris/tabel tak dikenal dilewati; hapus per baris UMP/transfer dan hapus massal per id |
| `test_impor_historis.js` | jalur impor historis `apiSaveImportedData` argumen keempat `{historis:true}`: pagar biasa tetap melewati baris kembar dan menolak tarikan di kantor minus, jalur historis menyimpan keduanya (transfer kembar jadi dua baris), dibatasi 50 baris sekali panggil, menolak akun tanpa izin `settings.edit`, dan menandai audit |
| `test_audit_ui_mobile.js` | Audit UI mobile di peramban 390px sentuh di atas aplikasi sungguhan: bilah tab HP mendatar menempel bawah (bukan menyusun ke bawah), nama pengguna tidak keluar layar, qchip/dropdown/tombol hapus nominal dan huruf input form memenuhi ukuran sentuh, tombol ikon tabel semua bernama, input Pengaturan semua berlabel, kontras teks .desc dan badge >= 4,5:1, wilayah geser bisa difokus keyboard |
| `test_a2_petugas.js` | kolom Petugas di Formulir A2 (layar dan cetak) selalu "Lazismu Daerah Bantul", bukan nama fundraising atau akun pencatat; angka dan penggabungan per jenis dana tidak berubah. Fungsi `a2Kelompok` dijalankan apa adanya dari app.js |
| `test_a2_satu_lembar.js` | Formulir A2 tercetak satu lembar A5 mendatar, diukur lewat jumlah halaman PDF di Chromium: data biasa, data terburuk (6 jenis dana x tunai/bank), dan isi yang dipaksa terlalu tinggi (pengecil otomatis). Tanda tangan tetap di bawah tabel penerimaan (kolom kiri), susunan semula yang dinilai pas oleh pemilik; muat satu lembar dijaga pengecil otomatis (`--skala`), bukan dengan memindah posisi. Data biasa tidak dikecilkan (skala 1), data terburuk sekitar 87% |
| `test_harian_nomor_rekening.js` | laporan harian (layar & PDF) menampilkan nama bank DAN nomor rekening, pemisah aman untuk nama bank bertanda hubung |
| `test_setor_dan_jurnal_sistem.js` | setor tunai jadi baris transfer (Kas -> rekening) dan ikut muncul di jurnal; `apiJurnalSistem` menyusun jurnal dari data yang sudah tercatat (tanpa berkas) dan bisa diimpor balik |
| `test_scroll_jurnal.js` | panel Jurnal Penerimaan (Laporan) punya scrollbar yang terukur ada di peramban (offsetWidth - clientWidth > 0), bukan sekadar teks CSS; aturan global `scrollbar-width:none !important` harus dikalahkan dengan `!important` juga. Headless Playwright dilepas dari `--hide-scrollbars` supaya terukur |
| `test_fr_akun.js` | nama fundraising terikat akun (tautkan/buatkan, izin paket fundraiser), input terkunci ke namanya sendiri, nama bukan orang ditolak |
| `test_harian_pdf.js` | PDF harian tanpa teks dobel (nama KLL, info bank), tanpa baris belang dan header abu |
| `test_harian_pilar.js` | kolom jenis dana laporan harian (layar dan PDF) memuat pilar/program infak terikat, bukan cuma "Infak — Infak Terikat" |
| `test_harian_kll_multipilar.js` | cetak harian menggabungkan multi-pilar KLL/ULL jadi 1 baris entri (urutan Zakat -> Infak Umum -> Infak Terikat) dan menampilkan transfer di bagian teratas baru tunai di bawahnya |
| `test_harian_no_kwitansi_bagi_hasil.js` | cetak harian (layar dan PDF) tidak menampilkan kolom No. Kwitansi pada tabel penghimpunan, dan transaksi Bagi Hasil Bank dipisahkan ke bagian tersendiri (tidak masuk di penghimpunan) |
| `test_tglindo_rusak.js` | tglIndo tidak menampilkan "Invalid Date" (bahasa Inggris) untuk tanggal yang gagal dibaca |
| `test_scrollbar_impor.js` | panel pratinjau impor (#importPreview) punya scrollbar terlihat, tidak ikut aturan global yang menyembunyikan semua scrollbar |
| `test_tanggal_tak_terbaca.js` | tanggal yang gagal dibaca (mis. "206-10-11") ditandai sejak analisis, tidak dibulatkan jadi tanggal yang tampak sah dan tidak sampai memicu galat database mentah |
| `test_rkangka_per_kantor.js` | `_rkAngka` memuat `himpun.kantor` dengan rincian per nama KLL/ULL dari rekap |
| `test_tabel_banding_per_kantor.js` | tabel perbandingan jurnal vs rekap pecah per kantor, bukan cuma total KLL/ULL digabung |
| `test_fr_bukan_kll.js` | kolom FR jurnal KLL/ULL dibaca "Lazismu Daerah Bantul" (atau nama fundraising asli dari uraian), bukan nama KLL/ULL-nya sendiri |
| `test_toast_di_atas_modal.js` | z-index toast (10001) di atas modal-bg (10000), supaya pesan seperti "File terbaca" tidak tertutup modal impor |
| `test_ump.js` | halaman `/ump.html?t=<token link KLL/ULL>` (Pengajuan UMP, acuan F-08-A sampai D dari berkas "F08- Formulir KLL" pemilik, baris Nomor dibuang): empat langkah (kantor dan formulir, rincian, tanda tangan dan kirim); A kolomnya NO | ASNAF | JUMLAH | PILAR / PROGRAM (7 asnaf zakat tanpa Amil), B dan C delapan pilar, D sembilan biaya operasional; lampiran centang A/B (formulir lengkap, proposal program) dan D (daftar gaji); tanda tangan basah atau digital (gambar di layar, atau foto yang latar putihnya dihapus `bersihkanLatar`, disimpan sebagai PNG bening yang lolos `sahTtd`); kertas A4 digambar di kanvas dan dirakit `LZPdf` (diperkecil sendiri bila isinya melebihi satu lembar), lalu Simpan PDF atau Kirim lewat WhatsApp (`navigator.share` berkas, cadangan unduh plus `wa.me/?text=` tanpa nomor); formulir A-D dipilih sendiri-sendiri di langkah pertama, VA BPD DIY Syariah pilihan bawaan tanpa nomor, rekening manual wajib lengkap, nominal dan teks dibersihkan, isian di-escape, penyimpanan hanya `localStorage` per pengajuan (kunci `laz_ump_v1_<waktu>_<urut>_<acak>` plus daftar `laz_ump_daftar_v1`, bisa dipilih/dihapus dari langkah 1) dan tahan rusak, tanggal tidak terbawa dari draf lama; `apiDaftarKantorUmp` hanya menerima token `lhTokenKantor` dan hanya mengirim jenis dan nama kantor aktif; satu-satunya `fetch` halaman itu adalah daftar kantor, isian pengajuan tidak pernah dikirim |
| `test_ump_tampilan.js` | Halaman pengajuan UMP di peramban 390px sentuh di atas aplikasi sungguhan: tombol tema >= 40px, klik tepat di tanda centang memilih formulir sekali (tidak membatalkan diri), isian tersimpan per kunci, tombol Pengajuan baru mengosongkan isian tanpa menimpa yang lama, daftar riwayat tampil dan bisa dibuka lagi, kotak centang gaji beserta baris labelnya memenuhi ukuran sentuh |
| `test_ump_kl.js` | Pengajuan UMP + LPJ KL/UL di server: aturan formulir F-08 server sama dengan LZUmp, kode akses KL (salah ditolak, kantor lain tidak bisa membaca/mengubah/berkas), sumber nominal dari pengajuan baru dan baris UangMuka (satu UangMuka satu LPJ, 2026 mengikuti setelan), unggah nota/foto gambar dan PDF (format dan isi diperiksa), validasi rincian (nota wajib saat kirim, total boleh kurang tetapi tidak boleh lebih, 4 sumber dana, Infak Terikat wajib pilar), status draf/dikirim/diverifikasi tanpa penolakan, izin admin, verifikasi menulis 1 baris Pentasyarufan UMP LPJ per rincian dengan section/sumberDana/program/nama penerima benar dan tidak dobel saat diulang, baris terverifikasi terkunci, setelan tampilkan data 2026, pembuat PDF LPJ (teks, halaman, lampiran nota/foto, nomor halaman), serta halaman saldo-kl/admin memuat skrip, tab, menu, dan RPC yang benar |
| `test_ump_kl_ui.js` | UI /saldo-kl.html tab UMP & LPJ (390px) dan menu admin UMP & LPJ KL/UL: alamat `?tab=ump` langsung membuka tab UMP, kartu Ringkasan menampilkan saldo akhir / UMP / UMP belum LPJ yang cocok dengan server, bintang wajib merah, simpan dengan kolom kosong ditolak dengan kolom merah + pop-up, pilihan formulir tercentang tampil beda, kalender web transparan tanggal custom, total live, selubung loading saat simpan/unggah, Ubah Formulir membuka isian lama dan menyimpan ke record yang sama, validasi rincian LPJ kosong, dropdown Infak Terikat + pilar, unggah nota JPG+PDF, kirim LPJ dengan pop-up, unduh PDF LPJ/Formulir F-08 (berkas PDF sungguhan), admin melihat daftar & detail rincian, verifikasi menulis baris Pentasyarufan UMP LPJ INFAK yang benar dengan pop-up, status KL menjadi diverifikasi, admin bisa unduh Excel, tanpa galat JavaScript |
| `test_dash_fundraising_daerah.js` | "Capaian Fundraising" di dasbor hanya menghitung transaksi tingkat daerah; KLL/ULL tidak masuk |
| `test_dasbor_opsi10.js` | dasbor Opsi 10 Hybrid: tata bawaan bergenerasi (Monitoring Kantor Layanan tampil walau layout tersimpan lama), pasangan 62/38 konsisten antar baris, empat kartu seperempat sebaris, RAPB penuh, HP 390 KPI dua kolom dan kartu non-inti terlipat jadi baris judul, tanpa luber |
| `test_dasbor_v5.js` | dasbor v5 dari figcraft: grafik tren garis halus `rmHalus` dengan label sumbu/bulan sebagai HTML di luar SVG, label bulan singkatan Indonesia, penanda puncak dijepit di tepi, sparkline KPI halus, semua kartu lama tetap ada, menu cepat HP lima tab (`#hpTabbar`) tersembunyi di layar lebar dan menempel bawah di 640 px |
| `test_impor_lewati_duplikat.js` | bar "Lewati semua yang sudah ada" di pratinjau impor untuk baris duplikat; pesan sumber kosong tampil di dalam modal, bukan toast yang tertutup modal |
| `test_link_harian.js` (bagian rekap) | link KLL/ULL punya tampilan Harian dan Bulanan (27 Oktober 2026): `apiPenghimpunanHarian` jenis kantor mengirim `rekap` satu bulan (bulan yang dipilih) per kantor, dirinci `zakat`/`infakTerikat`/`infakUmum`/`total`/`n`/`terakhir`/`terdaftar`, tanpa telepon/penanggung jawab; Lazismu Daerah Bantul ikut (urutan teratas, bukan "belum setor"), kantor lain diurut total tertinggi; layar Bulanan: bawaannya daftar baris ke bawah (kolom Zakat, Infak Terikat, Infak Umum, Total; di HP tiap kantor jadi kartu berlabel) dengan opsi Grid (`TAMPIL`, bertahan saat refresh), kantor belum setor di bawah dengan shortcut di atas, bulan dipilih lewat `<select id="lhBulan">` yang di-enhance `lz-ui.js` (bertema, bukan `input type="month"` bawaan browser); refresh 15 detik disamarkan lewat sidik isi (`SIDIK_ISI`), DOM tidak digambar ulang kalau data tak berubah, tetap di Bulanan saat halaman memperbarui sendiri. Sejak 6 Desember 2026 ada pilihan tahun (`<select id="lhTahun">`): `rekapTahun` berisi 12 bulan + per kantor, hanya untuk tautan kantor, tahun depan/tidak sah dan tautan donatur tidak mendapatkannya; tombol Unduh PDF menghasilkan A4 mendatar dari angka response yang sama |
| `test_impor_tab_reset.js` | tab impor kembali ke Unggah File setiap modal dibuka; tab Tempel Teks atau Link yang terakhir dipakai tidak terbawa, sehingga unggah file tidak lagi ditolak dengan pesan "Masukkan teks data spreadsheet terlebih dahulu" |
| `test_impor_headerless_aman.js` | impor tempel tanpa kepala kolom: zakat tetap zakat, "Infak Umum" tidak dipaksa menjadi Sosial Dakwah, pilarnya hanya diambil dari yang tegas disebut, nama yang memuat "sma" di tengahnya tidak terpotong, **"Stor tunai ... nomor rekening" dipisah sebagai pergerakan kas dan bukan donasi**, nomor rekening yang terdaftar mengunci nama bank dan pos dana (Kas Zakat/Kas Infak), nomor yang tak terdaftar menjadi temuan `perlu` dan tidak masuk donasi, kolom FR dan rekening tampil di pratinjau, transfer dirinci per baris, baris tanpa rekening tujuan diberi tahu, dan analisis tidak menulis apa pun |
| `test_tampilan_kll_menu.js` | rekap bulanan tidak wajib tetapi ditawarkan di pratinjau, Saldo KLL ringkas (sisa saldo hijau, belum LPJ bertanda merah), urutan menu kiri per akun (tarik atau panah, tersimpan di server, menu teratas jadi halaman pertama) |
| `test_link_harian.js` | link Penghimpunan Harian (donatur dan KLL/ULL): token terpisah, data pribadi tidak keluar, nama anonim jadi Hamba Allah, tanggal masa depan ditolak, memperbarui sendiri, link mati tertutup, kalender dan dropdown lz-ui (bukan bawaan), kotak cari (kantor/donatur) tidak hilang saat halaman memperbarui diri, tampilan ringkas (angka di kepala, tanpa label kotak, kartu kantor jadi saringan) |
| `test_izin_modul.js` | pemecahan izin Dashboard, akun lama tidak kehilangan menu |
| `test_izin_ui.js` | dialog Edit User, kolom kiri diam saat kanan digulir |
| `test_kantor_kembar.js` | nama KLL/ULL bertumpuk, rincian transaksi, pembanding |
| `test_cadangan_peringatan.js` | peringatan ukuran basis data tidak palsu |
| `test_cek_drive.js` | diagnosis kesiapan Google Drive (`_drive.rincianDrive`): status tiap variabel akurat untuk semua kombinasi acak, nilai kredensial tidak pernah bocor ke hasil (yang dikirim ke peramban dan bisa difoto), OAuth belum lengkap tidak memanggil Google, `invalid_grant` diteruskan apa adanya ke layar dan folder tidak diperiksa tanpa token, folder salah/izin kurang dilaporkan per folder, folder surat kosong dilaporkan "kosong" bukan error, vonis `siapSurat` jujur untuk 11 kombinasi (tidak cukup dengan "variabelnya ada") dan konsisten dengan daftar penghalang, folder cadangan rusak tidak memblokir lampiran surat sementara folder surat rusak tetap memblokir, pesan galat Google diterjemah jadi ringkasan dan langkah konkret tanpa menghapus pesan aslinya, id folder tidak bocor ke hasil |
| `test_blast_fitur.js`, `test_blast_ui.js` | broadcast |
| `test_percakapan.js`, `ukur-percakapan.js` | kotak masuk |
| `test_fund_fitur.js`, `test_fundraiser.js`, `test_fund_ui.js` | fundraising |
| `test_fund_buku.js` | donasi "Diambil" Fundraising langsung masuk buku Penghimpunan (`apiFundHimpunkan`): jenis dana, detail, pilar wajib untuk terikat, idempotensi lewat penanda `(h_xxx)`, izin modul `fundraising`, nama fundraising hanya dipercaya dari server, kwitansi (`apiFundKwitansi`) dan kirim WA |
| `test_media_fitur.js`, `test_media_ui.js` | modul media |
| `test_asesmen_mustahik.js` | tindakan baru `surat.asesmenMustahik.*` lewat `/api/media`: izin ubah wajib, form tunggal `F.Survei`, tepat 31 butir, opsi hanya dari katalog, jawaban lengkap, tanggal sah, identitas petugas dari sesi, sanitasi teks, validasi hasil dan skor minimum 32/maksimum 155 (sesuai skala tiap butir; 31 butir tidak berarti minimum 31 karena ada butir dengan skor minimum 2 dan 4), hasil 32–63 Belum Layak, 64–88 Layak, 89–155 Sangat Layak (sesuai keputusan pemilik), simpan/list/hapus di `surat:asesmen-mustahik:*`, asesmen hanya terlihat pencatat atau superadmin |
| `test_surat_fitur.js`, `test_surat_ui.js` | modul Surat & Pengajuan: izin per centang, nomor agenda, langkah tidak bisa dilompati (juga di papan), data wajib tiap langkah, disposisi (penerima izin lihat bisa menyelesaikan miliknya), lampiran (2 MB, jenis dari isi berkas, 6 per surat, kuota, Drive, tautan), foto dikompres di peramban, PDF besar ditawari kompres atau tautan, kompres PDF berhasil (pdf.js lokal, 3 halaman) dan percobaan ulang setelah gagal unduh, surat rahasia, lacak publik tanpa catatan internal dan dibatasi 30 kali per 10 menit; UI juga menjaga menu/rute asesmen dan tidak mengganggu alur lama |
| `test_pengajuan.js` | modul Pengajuan mandiri (`/pengajuan.html`): skema 9 kolom, RPC `pengajuan.*`, unggah proposal Drive, integrasi Asesmen Mustahik F.Survei, one-click disburse ke Pentasyarufan, impor spreadsheet lewati duplikat otomatis |
| `test_closing_bagi_hasil.js` | closing bulanan memasukkan Bagi Hasil Bank ke kas daerah, kartu ringkasan eksekutif closing, dan sortir bulanan serta ekspor PDF Saldo KLL |
| `test_a1_a2_a3_rentang.js` | Formulir A1 (blangko kosong), A2/A3 rentang tanggal tetap satu dokumen PDF tetapi dipecah satu halaman A5 per tanggal (termasuk hari tanpa transaksi), A3 (tutup hari 3 tanda tangan berjenjang), popover kalender satu tombol `rentangHTML`, serta hitungan kuitansi harian yang menggabungkan multi-pilar KLL menjadi 1 lembar |
| `test_kwitansi_massal.js` | data kwitansi per rentang (izin ganda, batas 400 hari dan 300 kwitansi), tab Cetak Kwitansi, PDF hasil unduhan 5 halaman A5 mendatar dan bisa dirender |
| `test_denominasi.js` | denominasi A2 acak: jumlah selalu pas, tidak negatif, ratusan berkoin 200/100, kelipatan 1.000 berkoin 500/1.000, variasi dan nominal kosong, hasil diingat di layar |
| `test_ingatan_hasil.js` | hasil bacaan buku besar yang diingat (`lib/laz-pg.js`): bacaan kedua tidak memuat tabel transaksi, sama persis dengan hitung ulang, gugur saat ada penulisan (juga dari penulis tanpa penanda), token kedaluwarsa dan izin dicabut tidak dilayani dari ingatan, catatan akses tetap tertulis tanpa menggugurkan ingatan, penanda isi acak, jawaban mentah lewat `api/rpc.js` |
| `test_kv_massal.js` | pipeline kv membaca banyak kunci dengan satu kueri (dulu satu per kunci), hasil dan urutan sama dengan satu per satu, pipeline campuran tetap atomik, daftar Surat tidak lagi satu kueri per surat |
| `test_performa_ui.js` | daftar panjang tetap lancar (10.000 penghimpunan, 4.000 penyaluran, 3.000 donatur): baris di layar dibatasi, saringan benar, gulir memuat sisanya, ketikan tidak membekukan layar; aplikasi terbuka walau server luar (CDN, Google Fonts) tidak menjawab |
| `test_daftar_padat.js` | daftar Penghimpunan dan Pentasyarufan dikirim padat (nama kolom sekali, baris sebagai larik): dibongkar di klien sama persis dengan bentuk lama (nilai, urutan, `__row`, nol dan "0" tidak terpangkas), 15.000 baris 7,72 MB jadi 3,73 MB (di bawah batas respons Vercel 4,5 MB), izin tetap diperiksa paling depan, hanya dua fungsi yang dialihkan `api/rpc.js` dan hanya bila diminta, bacaan padat ikut diingat (`BACA`), klien membongkar jawaban larik tanpa mengubahnya |
| `test_xlsx_lokal.js` | setiap `XLSX.*` yang dipanggil aplikasi ada di salinan lokal 0.18.5 (8 fungsi saat ditulis), baca dan tulis xlsx berfungsi, pemindainya sendiri terbukti menangkap nama yang tidak ada |
| `test_kontras_gelap.js`, `_kontras.js` | teks terbaca di tema gelap: pemindai menghitung rasio kontras tiap teks terhadap latar efektifnya (gradien dinilai dari henti terbaik, latar gambar dilewati) di layar masuk, tiap menu, tab Pengaturan, modal, dan halaman publik; `test_skala_ui.js` memindai tiap menu empat modul, `test_surat_ui.js` memindai Surat dan lacak |
| `test_tema_ui.js` | tombol tema terang/gelap (`js/lz-tema.js`): ikon tepat di tengah tombol (dulu menempel ke kanan, 21 px dari kiri pada tombol 38 px), bentuk bulan/matahari berganti lewat CSS, sapuan lingkaran membuka SELURUH halaman bertema baru lewat View Transitions (kartu yang belum tersentuh lingkaran masih berwarna lama; dulu terukur sudah gelap pada 370 ms), cara lama tetap jalan di peramban tanpa View Transitions, gerak dikurangi berganti langsung, lima halaman modul memuat skripnya |
| `test_logo_ui.js` | logo SVG di bilah menu (`js/lz-logo.js`): 22 bagian, rasio 3840:2574, 48 px (38 px di HP), di tengah panel dan rel, bergerak hanya saat menu pertama kali dibuka di sesi itu, diam saat kembali atau muat ulang, cahaya hanya di tema gelap, gerak dikurangi tidak bergerak, lima modul memuat logonya |
| `test_muat_logo.js` | layar loading logo: link publik tampil sekali per sesi; **web utama tampil setiap muat halaman** (muat ulang, hard refresh, dan yang sudah punya token, bukan hanya sesudah tombol Masuk); latar penutup terang di tema terang dan gelap di tema gelap, cahaya menyala di gelap; bertahan sampai aplikasi siap, lepas sendiri, tidak menahan layar bila data galat; logo bilah menunggu penutup; gerak dikurangi tanpa penutup; kepala halaman publik memakai logo SVG baru |
| `test_ai_fitur.js`, `test_ai_ui.js` | AI asisten |
| `cek-postgres.js`, `test_laz_pg.js`, `test_cadangan_pg.js`, `test_sesi_modul_pg.js` | PostgreSQL |
| `test_alat_redis.js`, `test_ekspor_redis.js` | alat migrasi warisan |
| `test_ikon.js` | tiap halaman (12 halaman HTML) punya ikon dan apple-touch-icon, tidak ada alamat basi |
| `test_sinkron_ui.js` | sinkronisasi UI lintas 12 halaman HTML, penjaga CSS mobile drawer, grid KPI 3 kartu, modul Pengajuan, 3 menu saldo rinci/kode KL, variabel/kelas CSS rumah, dan bebas dialog native |
| `test_sidebar_ui.js`, `test_sidebar_gerak.js`, `ukur-sisi.js` | bilah menu |
| `test_skala_ui.js` | tampilan di semua ukuran layar |
| `uji_cek_deploy.js` | apa yang benar-benar sudah sampai di GitHub |
| `test_panduan_ai.js` | panduan ini masih cocok dengan kode (akhiran baris, uji terdaftar, tanpa rahasia) |
| `test_eskalasi_user.js` | admin tidak bisa mengangkat diri jadi superadmin atau membagi izin yang tidak ia punya |
| `test_ingat_saya.js`, `test_ingat_saya_ui.js` | "Ingat saya" tanpa menyimpan sandi, token bisa dicabut, gagal jaringan tidak mengeluarkan orang |
| `test_akun_nonaktif.js` | akun nonaktif atau terhapus langsung kehilangan akses |
| `test_blast_masuk.js` | pintu pesan masuk WhatsApp menolak kiriman tanpa kunci |
| `test_pulihkan_aman.js` | pemulihan cadangan hanya superadmin, titik batal tidak bisa ditimpa orang luar |
| `test_cron_agen_aman.js` | endpoint cron antrean (`api/cron/blast-antrean.js`) yang memicu pengiriman WhatsApp: kunci salah atau kosong ditolak sebelum antrean disentuh, `CRON_SECRET` kosong/sesuai string kosong menjawab 503 tanpa menjalankan apa pun, kunci benar (header maupun `?kunci=`) tetap jalan, dan `bandingAman` memakai `timingSafeEqual` |
| `test_sesi_kuat.js` | penyerang tidak bisa mengunci superadmin dari luar, token sesi tersimpan sebagai hash |
| `test_keamanan_lanjutan.js` | tautan publik, Settings yang disaring, SSRF impor URL, hapus log, kwitansi publik, header, pengaman deploy |

Alat diagnostik yang tidak ikut di `uji-sebelum-deploy.bat` karena menyambung
ke basis data produksi:

- `tools/periksa-kantor.js`: menyisir nama KLL/ULL, hanya membaca.
  `--cari <kata>`, `--rinci "<nama>"`, `--semua`
- `tools/ukur-media.js`: mengukur bentuk UI modul Media di 7 lebar layar

**Ditambahkan 5 Oktober 2026: kwitansi ke WhatsApp donatur.**

- `src/public/js/lz-kwitansi.js` (`LZKwitansi`) menggambar kwitansi di kanvas
  1600x1238 PNG mengikuti blanko Lazismu. Tidak butuh internet. Model cetak
  untuk printer portable BELUM dibuat (ditunda, menunggu printernya siap).
- Blok "KWITANSI KE WHATSAPP DONATUR" di `app.js`: kolom ke-8 "Kwitansi WA"
  di Penghimpunan, popup Kirim/Tidak sesudah simpan, tombol "Sinkron Kontak
  ke Broadcast". Status disimpan di Broadcast (kunci `kwitansi:wa:<id>`),
  bukan di tabel Penghimpunan, jadi skema PostgreSQL tidak berubah.
- Tindakan baru di `api/blast.js`: `kwitansi.kirim` (izin `pesan.kirim`),
  `kwitansi.status` (`pesan.lihat`), `kontak.sinkronDonatur` (`kontak.ubah`).
  Kontak dicari lewat nomor ternormalisasi, tidak pernah digandakan; yang
  sudah ada hanya diberi label Donatur. Kontak berhenti/daftar hitam tidak
  dikirimi. Pengurus kantor layanan tidak boleh menyinkronkan kontak.
- Uji: `test_kwitansi_wa.js` (server), `test_kwitansi_ui.js` (tampilan).
- Teks di kwitansi bisa diubah di Pengaturan, tab Identitas Lembaga: `kwSk` (legalitas di panel kiri, satu baris
  tiap teks) dan `kwPesan` (template ucapan terima kasih WhatsApp; isian `{nama} {jumlah} {jenis} {nomor} {lembaga} {link}
  {tanggal}`). Isi yang sama dengan bawaan tidak disimpan, supaya bawaan versi baru ikut terpakai.
- Penerima di kwitansi = fundraising (`penerima()` di `lz-kwitansi.js`); bila kosong/"Tanpa fundraising"/kantor,
  dipakai nama petugas penginput. `apiGetKwitansi` hanya mengirim 3 angka terakhir rekening (`rekeningAkhir`).
- Gambar kelopak kiri bawah: `src/public/ikon/kwitansi-hias.png` (dimuat saat menggambar; bila gagal dipakai teratai vektor).

---

## 8. Jebakan yang sudah pernah menggigit

Semuanya nyata, semuanya tanpa galat, semuanya ditemukan lewat pengukuran.

**`input{width:100%}` juga mengenai kotak centang.** Di dalam baris flex,
kotaknya terukur 413 px dan tulisan di sebelahnya tinggal 97 px lalu patah dua
baris. Sudah ditambal global di `styles.css`, tetapi pola ini bisa lahir lagi
di properti lain.

**`1fr` sebenarnya `minmax(auto,1fr)`.** Empat kartu yang seharusnya sama lebar
terukur 297, 239, 201 px. Pakai `minmax(0,1fr)`.

**Aturan ber-`!important` di satu modul mengenai modul lain.** Proporsi kartu
KPI dashboard utama (`1.24fr 1fr 1fr 0.84fr !important`) ikut mengenai modul
Media. Pagari dengan `:not()`, bukan `!important` tandingan.

**`position:sticky` mati kalau ada induk ber-`overflow` selain visible.** Dan
`overflow` pada anak tidak berlaku kalau induknya tidak punya tinggi pasti.
`height:100%` pernah terukur 1188 px di dalam wadah 511 px karena tinggi
induknya sendiri lahir dari penyusutan flex.

**Kata di daftar kata berhenti bisa memotong nama yang sah.** `'aceh'` ada di
`_LAY_STOP` supaya "KLL Srandakan Aceh" terbaca sebagai KLL Srandakan yang
menghimpun untuk Aceh. Aturan itu memotong "ULL Masjid Baiturrahman Aceh" jadi
"ULL Masjid Baiturrahman", melahirkan dua kantor bayangan, dan membelah uang
muka dari LPJ-nya. Sekarang daftar Layanan menang atas daftar kata berhenti.

**Jarak edit menyerah kalau selisih panjang lebih dari 3 huruf** dan
mengembalikan 99. Akibatnya duplikat berbentuk awalan ("ULL Masjid" di dalam
"ULL Masjid Baiturrahman Aceh") tidak pernah terdeteksi oleh pencari salah
ketik. Butuh pemeriksaan tersendiri.

**Daftar yang dilihat harus sama dengan daftar yang diubah.** Sebelum ini,
layar rincian dan fungsi penggabungan memakai pencocokan sendiri-sendiri.
Sekarang satu fungsi `_barisKantor()` dipakai dua-duanya.

**Peringatan palsu lebih berbahaya daripada tidak ada peringatan.** Panel
cadangan memerahkan 2,74 MB dengan kalimat "mendekati batas 1 MB Upstash"
padahal jatah Supabase 500 MB. Sekali orang belajar mengabaikan yang merah,
yang merah sungguhan ikut diabaikan.

**N+1 kueri lewat `kv.get` dalam perulangan.** `surat.daftar` memicu 404
kueri, terasa detik di Vercel padahal 89 ms di lokal. Kumpulkan lewat
`pipeline` (jadi MGET).

**Semua baris masuk DOM.** 10 ribu baris Penghimpunan membekukan layar
17,8 detik dan setiap ketikan di kotak cari 1 detik lebih. Gambar per
potongan, saring di data, bukan di DOM.

**Acara `load` menunggu sumber pihak ketiga.** Font yang macet menahan seluruh
boot aplikasi. Boot di `DOMContentLoaded`, sumber luar jangan memblokir.

**Penanda cache yang berulang.** Nomor versi kembali ke angka lama setelah DB
dibuat ulang, hasil basi dianggap sah. Penanda harus acak.

**Nama modul dan komentar bisa berbohong tentang penyimpanan.** Banyak yang
masih menyebut Redis/Upstash padahal sudah PostgreSQL. Periksa
`pakaiPostgres()`, jangan percaya nama.

**`apiSavePentasyarufan` selalu INSERT, juga saat argumennya membawa `d.id`.**
Maksud hati menyunting baris, yang terjadi menambah baris kembar. Pernah dipakai
untuk relabel 4 baris "KLL Bnatul Kota" dan melahirkan 4 duplikat yang harus
dihapus satu per satu. Untuk mengubah isi baris pakai `apiSelaraskanJurnal`,
bukan `apiSave*` dengan id.

**`apiSelaraskanJurnal` menerima `UangMuka` dan `Transfer` juga.** Tabel yang
dikenal: `Penghimpunan`, `Pentasyarufan`, `UangMuka`, `Transfer`. Bentuk
panggilan `apiSelaraskanJurnal(token, [{tabel, id, kolom}])`, hasilnya
`{ok, ubah, dilewati, bulan}`. Kalau `dilewati` bukan nol, periksa `contohDilewati`
— biasanya kolom yang diminta tidak ada di tabel itu. `Transfer` hanya punya
kolom `tanggal` di jalur ini.

**Rekonsiliasi jurnal vs app: pakai bucket kasar, jangan baris-per-baris.**
Kunci `tanggal|nama huruf kecil|nominal bulat`. Kalau bucketnya seimbang, artinya
barisnya cuma salah tanggal atau salah ejaan — geser atau relabel. Jangan
insert. Insert hanya kalau jurnal memang punya baris yang tidak ada di app.
Tanpa aturan ini, rekonsiliasi 2026 sempat membuat ratusan baris kembar.

**Tanggal jurnal adalah tanggal transaksi, bukan tanggal input.** Baris yang
dibuat 31 Okt bisa bertanggal 22 Okt. Kalau ragu mana yang dobel, bandingkan
`dibuat`: yang dibuat belakangan pada kasus UMP/transfer yang nominal dan
akunnya sama persis hampir selalu baris impor ulang, bukan transaksi kedua.

---

## 9. Aturan bisnis yang tidak boleh ditebak

- **Hak amil** dipotong dari setoran, persennya per jenis dana, dibulatkan ke
  rupiah utuh **per transaksi** seperti pencatatan manual. Ada daftar
  pengecualian (`_bebasHakAmil`).
- **Saldo KLL/ULL** = setoran - hak amil - uang muka + pengembalian.
  **Belum LPJ** = uang muka - LPJ - pengembalian.
- **Penghimpunan Daerah** adalah kantor semu untuk dana yang dihimpun langsung
  oleh daerah. Izin melihat angkanya terpisah (`saldodaerah`), karena tidak
  semua orang pantas melihatnya.
- **Nama kantor di jurnal ditulis tangan**, jadi salah ketik satu huruf
  melahirkan kantor bayangan yang membawa sebagian dana kantor aslinya.
  Pencocokannya sengaja ketat: sama persis, sama setelah huruf kembar
  diratakan, lalu jarak edit kecil. Kalau ragu, **biarkan apa adanya** dan
  laporkan ke orang. Jangan pernah memindahkan uang berdasarkan tebakan.
- **KLL dan ULL adalah dua jenis kantor berbeda.** Usulan otomatis tidak boleh
  menyeberangkannya. Penggabungan lintas jenis hanya lewat formulir manual
  yang diminta orang secara tegas.
- **Milik kantor atau milik Daerah** (ditetapkan pemilik 1 Oktober 2026):
  keterangan memuat KLL, ULL, KL, UL, atau tulisan lengkap "Kantor Layanan" /
  "Unit Layanan" berarti milik kantor itu. Selain itu milik Lazismu Daerah,
  walaupun menyebut nama kecamatan, PCM, atau sekolah. Nama kantornya adalah
  nama TERDAFTAR yang tertulis paling depan; kata di belakangnya hanya
  keterangan ("KLL Bambanglipuro Nusa Tenggara Timur" = KLL Bambanglipuro).
- **Nama kantor yang tidak jelas tidak ditebak.** "ULL Masjid" cocok dengan
  banyak masjid. Dulu impor diam-diam memilih nama terdaftar yang terpanjang.
  Sekarang (`_layCocokNama`) awalan hanya diterima kalau kantornya tepat satu;
  sisanya muncul sebagai temuan di layar impor, orang memilih, dan pilihannya
  disimpan sebagai nama lain di Settings `aliasKantor` (lihat/hapus di menu
  Layanan, tombol "Nama lain dari jurnal").
  Dua pilihan khusus di depan: "Bukan kantor, masuk Daerah" (`__DAERAH__`)
  dan "Nama sendiri, tidak didaftarkan" (`__SENDIRI__`). Yang kedua untuk
  mitra seperti Lazismu Kota Yogyakarta: pemilik ingin tetap dihitung di
  kelompok KLL seperti rekapnya, tetapi tidak didaftarkan di Layanan karena
  bukan KLL di bawah Lazismu Daerah Bantul (kerja sama program).
- **Impor Jurnal per Berkas**: satu berkas (Kas atau Bank), satu bulan.
  `_temuanJurnal` memeriksa sebelum simpan: tanggal di luar bulan, nama kantor
  tanpa KLL/ULL, kantor tak terdaftar, pilar bertentangan dengan keterangan,
  rekening jenis dana lain, nominal di bawah Rp 1.000, baris kembar, berkas
  bank yang hanya berisi sebagian seksi. Tidak ada yang diubah otomatis.
  Jenis berkas (kas/bank) dipilih otomatis dari judul seksi penerimaan
  ("... VIA BANK" / "... VIA KAS", `imporTebakJenis`): jurnal bank yang
  diimpor sebagai "Jurnal Kas" pernah memberi 538 temuan rekap palsu (yang
  benar 61), karena penerimaan rekap dipilah lewat kolom MELALUI.
  Tiap keputusan temuan bisa dibatalkan ("Ubah", `IMPOR_JEJAK`), dan temuan
  rekap punya pilihan massal "Cocokkan ke rekap" / "Sesuai jurnal" dengan
  "Pertahankan yang sudah saya pilih sendiri" (keputusan per temuan bertanda
  `oleh:'sendiri'` tidak disentuh selama tercentang).
  Fokus layar (pemilik, 2 Oktober 2026, `imporKelompok`): TANPA rekap,
  bagian depan hanya Tanggal (luar bulan, debet/kredit beda) dan Nama
  KLL/ULL (tanpa awalan, rancu, tak terdaftar); pilar, nominal kecil, baris
  kembar, rekening dilipat di "Pemeriksaan lain". DENGAN rekap, bagian depan
  tabel jurnal lawan rekap (Daerah/KLL/ULL/penyaluran; sisi rekap dari
  `_rkAngka` di server, sisi jurnal dihitung langsung dari baris di layar)
  lalu perbedaan per jenis; pemeriksaan jurnal sendiri dilipat. Yang dilipat
  tetap dihitung saat menyimpan. Peringatan "belum diputuskan" tampil di
  baris status kaki jendela (`#imporKakiInfo`), bukan di label tombol.
  Kelas `.imp-chip` sudah dipakai keping berkas; penanda fokus `.imp-fchip`.
- **Impor tempel tanpa kepala kolom** (13 Oktober 2026). Jalur ini dibaca
  `detectHeaderlessTSV` dan `parseHeaderlessRows`, bukan `transformJurnalToImportData`.
  Empat kebocoran yang ditutup, semuanya ketahuan dari 19 baris tempfile pemilik:
  1. Kata jenis dana dicari sebagai **potongan huruf**, sehingga nama "Trismawati"
     terpotong jadi "Tri" karena memuat "sma". Sekarang batas kata di kedua sisi wajib
     (`parseUraianDetails`), dan frasa panjang didahulukan.
  2. Pilar memakai `detectPilarFromText` yang **selalu mengembalikan sesuatu**,
     termasuk "Sosial Dakwah" saat tidak ada kata kunci yang cocok. Jadi "KLL x - Infak
     Umum" tercatat Infak Terikat Sosial Dakwah padahal tidak terikat. Sekarang
     memakai `detectPilarTegas` yang mengembalikan `''` bila ragu; tebakan yang
     tidak tegas menjadi temuan, bukan data.
  3. **"Stor tunai" tidak dipisahkan**, jadi kas yang disetor ke bank tercatat
     sebagai donatur bernama "Stor tunai BDW". Sekarang baris itu jadi
     `transferRows` (jenis `setor`) seperti pada jurnal berpasangan, sehingga
     uang tidak dihitung dua kali dan saldo rekening tetap bergerak. Nomor
     rekening di ujung labelnya dicocokkan lewat `akunDariLabel`; pos dana
     (`Kas Zakat`/`Kas Infak`) ikut terbaca dari teks labelnya.
  4. Rekening yang tidak terdaftar **tidak pernah dilaporkan** pada jalur ini.
     Sekarang jadi temuan `rekeningTakDikenal` tingkat `perlu`, dan barisnya tidak
     masuk donasi.
  Kolom FR dan rekening ditambahkan ke tabel pratinjau, pergerakan kas dirinci
  per baris di balik "Rincian pergerakan kas", dan baris penerimaan yang tidak
  punya rekening tujuan diberi tahu — karena saldo akhir hanya bisa dicocokkan
  lewat rekening, dan format tempel ini memang tidak membawa info bank untuk
  baris donatur (hanya untuk Stor tunai). Dijaga `test_impor_headerless_aman.js`.
  Dua hal yang **dikonfirmasi pemilik** pada berkas tempfile 1-2 Oktober 2026,
  jadi bukan lagi tebakan:
  - "KLL Pandak Barat - Donasi NTT" memang **pilar Kemanusiaan**.
  - "KLL Pandak Timur - Zakat" dibaca **Zakat Mal**. Teksnya hanya menulis
    "Zakat"; kalau berkas lain ternyata memuat Zakat Fitrah atau Profesi, aturan
    bacanya perlu ditambah di sini supaya tidak ditebak lagi.
- **Rekap bulanan pemilik adalah patokan** (1 Oktober 2026). Jurnal tetap
  diimpor (hanya jurnal yang memuat setor tunai, mutasi, dan biaya admin
  bank), lalu `apiSamakanRekap` mengusulkan kantor, pilar (dari kolom
  PROGRAM), sumber dana, tanggal, dan nominal sesuai rekap, menambah yang
  hanya ada di rekap, dan melewati yang hanya ada di jurnal. Penerimaan
  dipilah kas/bank lewat kolom MELALUI; penyaluran TIDAK, karena jurnal bank
  pemilik memuat pengeluaran tunai juga. Rekap September sendiri memuat
  label yang salah salin ("KL Lazismu Pundong" untuk LPJ yang keterangannya
  KLL Imogiri), jadi kantor terdaftar yang bentrok tidak pernah dipindah
  otomatis.
- **Closing: penyaluran hasil impor jurnal** milik kantor hanya kalau
  `namaPenerima` diawali KLL/ULL. Keterangan tidak lagi dibaca untuk baris
  yang punya `section`, supaya "Gaji Amil Kll Pundong" yang dibayar Daerah
  tetap Daerah seperti di rekap.
- **Link Penghimpunan Harian** (2 Oktober 2026, `public/harian.html`,
  `apiPenghimpunanHarian`): dua link baca-saja terpisah dari Dashboard
  Publik, token di Settings `lhTokenDonatur` / `lhTokenKantor` (kunci sistem,
  tidak pernah ikut `_settingsAman`). Link donatur: semua donasi per hari
  dengan nama LENGKAP (pilihan pemilik), kecuali yang memang anonim jadi
  "Hamba Allah"; setoran KLL/ULL bertanda jenis kantornya. Link KLL/ULL:
  satu link untuk semua kantor, hanya setoran kantor. Kolom yang dikirim
  dipilih satu per satu (daftar izin): telepon, email, alamat, keterangan,
  kwitansi, rekening, petugas tidak pernah ikut. Memperbarui sendiri tiap
  15 detik selama yang dilihat hari ini.
  Pembaruan hanya mengganti `#lhIsi`; bilah saring (tanggal, kantor, cari)
  digambar sekali, supaya teks dan fokus kotak cari tidak hilang tiap 15 detik.
  Tampilan dibuat ringkas (pemilik, 2 Oktober 2026: "menarik tapi simple,
  tidak banyak keterangan"): angka utama di kepala halaman, tanggal dan cari
  satu baris tanpa label, daftar dalam satu kartu. Link KLL/ULL tanpa
  dropdown kantor: kartu kantor (yang sudah setor di depan, yang Rp 0
  dilipat) sekaligus jadi saringan.
  Tautan donatur ikut ucapan WA lewat `{link}` (`apiGetKwitansi` mengirim `linkDonatur`; baris `{link}` dibuang
  bila link belum aktif). Tampilan 5 Oktober 2026 mengikuti web utama (pemilik: "buat mirip seperti web utama"):
  angka total di blok gradasi aksen (`--grad-accent`, teks putih), kartu kaca (`--glass-card`). `harian.html` dan
  `lacak.html` memakai pembaca perangkat yang sama dengan aplikasi (`js/lz-perangkat.js`, atribut `data-perangkat`
  hp/tablet/laptop/desktop dan `data-sentuh`): layar sentuh mendapat isian 16 px dan tombol lebih besar, laptop ke
  atas mendapat halaman lebih lebar. JANGAN menulis berkas baru bernama sama: `lz-perangkat.js` sudah dimuat semua
  halaman dan `test_skala_ui.js` memeriksa atributnya. `lacak.html` menyembunyikan isian bila tautan sudah membawa
  nomor dan kode (`?n=&k=`), dan kepala halamannya memuat logo dan nama lembaga dari `surat.lacak` (`lembaga`:
  nama, singkatan, logo saja; alamat dan telepon tidak dikirim).
- **Asesmen Mustahik** (pemilik, 28 Oktober 2026; `lib/surat/asesmen-mustahik.js`, `src/public/js/asesmen-mustahik.js`, lewat pintu `surat.*` di `/api/media`, tidak menambah fungsi Vercel): satu formulir F.Survei dari XLSX, langkah awal pilih Survei Calon Mustahik dan isi tujuan/kebutuhan bebas (ada tombol saran kebutuhan cepat); navigasi modul Surat memiliki ikon clipboard-survei tersendiri; bilah status progres dan skor realtime saat mengisi formulir; identitas, 31 butir, barang elektronik, maks. 3 sumber bantuan lain, catatan; skor dan klasifikasi dihitung/ditegakkan server, bukan dari nilai kiriman browser; batas sesuai keputusan pemilik: min total 32, max 155, 32–63 Belum Layak dibantu, 64–88 Layak dibantu, 89–155 Sangat Layak dibantu. Asesmen tersimpan ke `surat:asesmen-mustahik:<id>` dan indeks `surat:asesmen-mustahik:daftar`; daftar dibatasi ke pencatat dan superadmin. Di browser disimpan per akun (`laz_asesmen_mustahik_v1_<userId>`), ditulis lokal sebelum RPC supaya jaringan gagal tidak menghapus hasil; salinan lokal yang belum ke server dapat disinkronkan; Ubah/Hapus dibatasi pencatat (superadmin boleh semua). Tersedia pencarian riwayat, filter status hasil, dan cetak lembar asesmen resmi. Penilaian butir 4 mengikuti keputusan pemilik: pengeluaran lebih kecil skor lebih tinggi. Dijaga `test_asesmen_mustahik.js` (server) dan `test_surat_ui.js` (klik UI, simpan, ringkasan, mobile). Rentang yang dicetak di XLSX bertentangan dengan skor maksimum 155, dan pemilik mengarahkan rentang Sangat Layak ke 89–155. |
- **Pembuat Jurnal dari Rekening Koran Bank** (pemilik, 29 Oktober 2026; `src/public/js/lz-jurnal-bank.js`): membaca mutasi PDF dari BPD DIY Syariah dan BSI (Bank Syariah Indonesia) memakai pustaka pdf.js lokal (`js/vendor/pdf.min.js`), tanpa berkas baru di `api/`. Wajib deteksi dan memastikan nomor rekening di langkah awal (mencocokkan ke master rekening sistem `CACHE.rekening`), tombol lanjut tidak aktif bila rekening belum cocok. Menyesuaikan transaksi: otomatis mengenali STR TUNAI jadi setor tunai, nama KLL/ULL otomatis disarankan, ekstraksi cerdas nama dan detail (nama di depan/tengah/belakang terpisah, QRIS otomatis bernama NN dan detail Qris tanpa nama bank), kode teknis/ID/nomor panjang dibersihkan dari tampilan. Tersedia dropdown pemilihan pilar, input detail keterangan jurnal di tiap baris, dan penulisan keterangan jurnal baku tanpa tanda strip (-) mengikuti urutan `[Nama] [Pilar] [Detail]`. Tombol Pecah Detail UMP membuka modal terpisah yang stabil untuk membagi transfer UMP ke beberapa rincian permohonan ber-pilar dengan validasi selisih nominal harus pas. Tabel hasil memiliki area scroll mandiri dengan batas aman bawah sehingga baris terakhir tidak terpotong. Format jurnal yang dihasilkan (TSV dan Excel .xlsx) mengikuti format baku LAZDigital yang dapat diimpor langsung ke sistem tanpa unduh-unggah ulang. Tombol pembuka tersedia di toolbar menu Penghimpunan, Pentasyarufan, dan menu Laporan (tab Jurnal Penerimaan). Dijaga `test_jurnal_bank.js` (51 cek). |
- **Surat & Pengajuan** (pemilik, 2 Oktober 2026; `lib/surat/`, `src/public/surat.js`):
  surat masuk (Diterima > Didisposisi > Ditindaklanjuti > Selesai), surat
  keluar (Draf > Dikirim > Selesai), dan pengajuan bantuan/sponsorship/
  proposal (Diterima > Diproses > Asesmen > Disetujui > Dicairkan > Selesai,
  atau Ditolak sebelum Disetujui). **Tidak punya berkas di `api/`**: tindakan
  `surat.*` diteruskan `api/media.js` ke `lib/surat/api.js` SEBELUM
  pemeriksaan izin Media, dan izinnya modul `surat` sendiri. Data di `kv`
  berawalan `surat:`; isi lampiran di kunci `surat:berkas:<id>`, terpisah dari
  catatannya supaya daftar tidak ikut mengunduh PDF. Batas: 2 MB per berkas
  (batas Vercel 4,5 MB per kiriman, base64 menambah sepertiga), 6 lampiran
  per surat, kuota `SURAT_KUOTA_MB` (bawaan 200) dari 500 MB Supabase. Foto
  selalu dikompres di peramban ke JPEG di bawah 900 KB; PDF di atas 2 MB
  ditawari "Kompres PDF" (pdf.js dari salinan lokal `js/vendor`, jsPDF dari cdnjs diunduh saat ditekan)
  atau disimpan sebagai tautan. Kalau `GDRIVE_*` disetel, lampiran baru
  masuk Google Drive (`_drive.unggahBiner`), bukan basis data. Kompres PDF
  teruji di `test_surat_ui.js` bagian D dan D2: jalan keluar kalau jsPDF tidak
  terunduh, dan jalur sukses dengan PDF 3 halaman sungguhan yang dibaca pdf.js
  lokal (jsPDF ditiru karena uji tidak boleh keluar ke internet, jadi yang
  belum teruji hanya keluaran PDF akhir dari jsPDF asli). Skrip yang gagal
  diunduh dibuang dari halaman (`muatSkrip`), kalau tidak percobaan kedua
  dianggap sudah termuat lalu error. Halaman `lacak.html`
  (tanpa masuk) hanya menerima nomor + kode lacak 6 huruf dan hanya
  mengembalikan langkah dan tanggalnya. Sejak 5 Oktober 2026 SEMUA jenis surat (masuk, keluar, bantuan, sponsorship,
  proposal) punya kode lacak dan tautan publik `/lacak.html?n=NOMOR&k=KODE` (terisi dan terbuka sendiri); surat
  bersifat rahasia tidak pernah punya kode (dicabut kalau sifatnya diubah jadi rahasia). Surat lama dibuatkan kodenya
  saat pencatat atau pemegang izin ubah membuka detailnya (`S.pastikanKode`). Detail surat menampilkan tautan, tombol
  Salin, Kirim lewat WhatsApp, dan Buka. Kunci JSON jawabannya tetap `pengajuan` (kompatibel).
- **Bidang tim media dibekukan saat permohonan diajukan**, supaya memindahkan
  jenis media suatu hari tidak memindahkan ratusan pekerjaan lama secara surut.
- **Pemisahan Modul Pengajuan Mandiri & Surat** (5 November 2026; `src/public/pengajuan.html`, `src/public/js/lz-pengajuan.js`, `lib/pengajuan/`):
  Modul Pengajuan dipisah menjadi modul tersendiri dengan skema 9 kolom (Hari, Tanggal, Pemohon, Alamat, Keperluan, Hasil Asesment, Status, Tanggal Pentasyarufan, Jenis Bantuan). Dilengkapi kalender detail, rekapan admin, unggah proposal ke Google Drive, integrasi langsung dengan Asesmen Mustahik F.Survei, impor Google Spreadsheet dengan pencegahan duplikat otomatis, dan otomasi One-Click Disburse langsung ke pembukuan utama Pentasyarufan tanpa ketik ulang. Modul Surat (`/surat.html`) dimurnikan khusus korespondensi kedinasan (Surat Masuk, Surat Keluar, Disposisi). Akses Pengajuan dijembatani melalui `MODUL_ASAL: { pengajuan: 'surat' }`.
- **Formulir Laporan A1, A2, A3 Cetak A5 Landscape & Kuitansi KLL Multi-Pilar** (5 November 2026; `src/public/app.js`):
  Ekspor/cetak Formulir A1 (blangko kosong), A2 (serah terima kasir harian/rentang tanggal), dan A3 (laporan tutup hari 3 tanda tangan berjenjang: Penyusun/Manager Fundraising, Diperiksa/Keuangan, Menyetujui/Direktur) dengan ukuran kertas cetak A5 mendatar. Pemilih rentang tanggal memakai popover kalender tunggal (`rentangHTML`). Cetak rentang A2/A3 tetap menghasilkan satu dokumen PDF, dengan satu halaman terpisah untuk setiap tanggal termasuk hari tanpa transaksi; data, denominasi, tanggal tanda tangan, dan jumlah kuitansi dihitung per halaman. Transaksi multi-pilar KLL/ULL pada hari yang sama dihitung sebagai 1 lembar kuitansi dengan pengelompokan `tanggal + '|' + layanan`.
- **Closing Bulanan Bagi Hasil Bank & Saldo KLL Bulanan** (5 November 2026; `api/_engine.js`, `src/public/app.js`):
  Pendapatan bagi hasil bank dimasukkan ke closing kas daerah, kartu ringkasan eksekutif closing ditambahkan, saldo KLL dilengkapi filter bulanan dan ekspor PDF saldo per bulan.
- **Rekomendasi Desain Dashboard 2026 Visual Interaktif** (5 November 2026; `src/public/rekomendasi-dashboard.html`, `src/public/10_Rekomendasi_Desain_Dashboard_LAZDigital.pdf`, `tools/buat_pdf_rekomendasi_dashboard.js`):
  10 rekomendasi desain dashboard disajikan dalam bentuk antarmuka web interaktif dengan pratinjau rendered visual/CSS asli tiap mockup, serta dokumen PDF A4 landscape resolusi tinggi 10 slide. Opsi meliputi: (1) Bento Grid Interaktif, (2) Clean Fintech Minimalist, (3) Executive Command Center, (4) RAPB Target Tracker & Barometer, (5) Split Ledger & Cashflow Balancer, (6) Regional KLL & Network Matrix, (7) Interactive Timeline & Stream, (8) Fundraising Gamification, (9) Glassmorphism Modern Widgetized, dan (10) Hybrid Operational Hub (Rekomendasi Utama).

---

## 10. Keadaan sekarang dan pekerjaan tertunda

Per 29 September 2026, dengan tambahan terakhir 27 November 2026 di bawah.

**Ditambahkan 27 November 2026: impor jurnal bank/tunai/UMP/transfer, keputusan pemilik.**

- **Sumber kebenaran = jurnal Excel.** Perintah pemilik: semua yang ada di
  jurnal masuk app, tanpa kecuali, dengan tanggal jurnal. Baris app tanpa
  pasangan jurnal tidak dihapus otomatis — dilaporkan, hapus hanya bila
  terbukti salah input (nominal, akun, dana sama; baris berdekatan).
- **Alur:** jurnal diurai ke `Downloads/jurnal-bank-26nov/parse-produksi-dump.json`
  (himpun 2618, salur 4000, ump 616, transfer 396) + `tsv-tunai-*.tsv`.
  Bandingkan dengan bucket kasar (bagian 8). Geser tanggal / relabel lewat
  `apiSelaraskanJurnal`; hapus lewat `apiDeleteUangMuka`, `apiDeleteTransfer`,
  `apiHapusBaris`. Skrip cek: `cek-kasar.js` di folder temp opencode.
- **Hasil 27 Nov:** 969 UMP/transfer digeser −1 hari, 81 baris himpun/UMP/
  transfer digeser, 245 relabel, typo "KLL Bnatul Kota" → KLL Bantul Kota.
  Jumlah baris: penghimpunan 5.322, salur 4.027, UMP 617, transfer 399.
- **Dobel dihapus atas izin pemilik:** UMP Pundong 20 jt `652c701e` (kembar
  `aacb8e2d` 22 Okt), tiga transfer "Stor tunai BDW" 2 Okt tanpa akun sumber
  (kembar setor tunai sah 1 Okt). UMP Bantul Kota 20 jt Infak `a1c55ff2`
  digeser ke 10 Nov — bukan dobel; pasangannya baris Amil 20 jt yang di jurnal
  dipecah 17 jt + 3 jt.
- **Masih terbuka:** 24 himpun dan 27 salur di app tanpa pasangan jurnal
  (dibiarkan); Rp536,3 jt kredit UMP jurnal tanpa nama kantor, sengaja tanpa
  kantor sampai dikoreksi lebih dalam — jangan tutup rekonsiliasi sebelum itu.

**Ditambahkan 23 November 2026: rekonsiliasi saldo, sisir duplikat, dan dua rekomendasi audit keamanan.**

- **162 baris kembar dihapus, Rp 176.579.514.** 153 baris berasal dari impor
  ulang 29 September dan 20 November (termasuk 6 baris yang tercatat di
  kantor yang salah), 9 baris dobel di dalam satu kantor. Dua kelompok
  Rp 300.000 (Sanden 31 Juli dan 3 Maret) sengaja disimpan karena jurnal
  memang punya dua baris untuk masing-masing. Penyebabnya impor tanpa kunci
  idempotensi; perbaikannya masuk sisa audit keamanan di bawah.
- **Saldo akhir 30 November 2026: total lembaga Rp 2.466.645.804,** dengan
  7 kantor minus total Rp 96.779.369. Bambanglipuro Rp 16.275.365 lewat mesin
  rincian; jalur Analisa masih menampilkan Rp 60.019.400 karena dua mesin
  saldo belum digabung.
- **KLL SMK Muhammadiyah Bambanglipuro dipisahkan** dari KLL Bambanglipuro
  (`lay-122`), termasuk tiga baris tunai yang dulu nyangkut di kantornya.
- **Keamanan 1: sandi `superadmin` dirotasi** dan 44 skrip sementara yang
  memuat sandi itu dihapus. Sandi tidak boleh pernah ditulis di skrip atau
  berkas; pakai variabel lingkungan sekali pakai.
- **Keamanan 2: `/api/rpc` sekarang deny-by-default.** `PUBLIC_FN` hanya
  memuat 10 fungsi (login, loginIngat, logout, setup, apiPublicDashboard,
  apiVerifyKwitansi, apiDaftarKantorUmp, apiPenghimpunanHarian,
  apiSaldoKLPublik, apiSaldoKLRincian); `_wajibSesi` memeriksa token sebelum
  badan fungsi berjalan. `apiHapusAudit` dicabut dari `REGISTRY` dan log
  audit menjadi append-only (tombol "Bersihkan log" dihapus dari `app.js`).
  `_simpanPenghimpunan` memakai allowlist `KOLOM_HIMPUN`, jadi `petugas`,
  `dibuat`, `akunKredit`, dan `__row` tidak bisa datang dari klien.
  Dijaga `tools/test_keamanan_lanjutan.js`.
- **Sinkronisasi UI Tahap 1 (23 November 2026):** perbaikan konflik CSS mobile drawer `< 1024px`, 3 grid KPI yang sebelumnya berlubang (Dashboard `.is-tiga`, Saldo Kas & Bank `.saldo-kpi`, dan `saldo-kl.html` `.kl-stat` dengan kartu Belum LPJ tetap disembunyikan), sinkronisasi modul Pengajuan, 3 menu baru di `app.js`, seluruh 12 halaman HTML (Google Fonts non-blocking, `lz-perangkat.js`, `data-theme` di `<head>`, `apple-touch-icon`), pembersihan variabel/kelas CSS hilang, serta penggantian dialog native browser. Dijaga `tools/test_sinkron_ui.js` dan `tools/test_ikon.js`.
- **Sisa audit keamanan:** escape semua output teks di `saldo-kl.html` dan
  halaman admin lalu pindahkan token sesi ke cookie `HttpOnly`; rate-limit
  `login` dan kode KL plus whitelist field respons publik; idempotensi
  `apiSaveImportedData` dan sanitasi formula spreadsheet.
- **Tertunda, menunggu keputusan pemilik:** penggabungan `apiSaldoLayanan`
  (jalur Analisa) dengan `apiSaldoKLPublik` dan `hitungSaldoLayanan`
  (jalur rincian). Pilihannya "ikut" (saldo awal ikut ditampilkan) atau
  "murni" (tanpa saldo awal). Kartu "Belum LPJ" di halaman Saldo KL
  disembunyikan sementara sampai rapat selesai, lalu dinyalakan lagi.

- **Saldo final dari Data Final.xlsx (23 November 2026, commit `c4e8802`).**
  Pemilik menyerahkan berkas `Downloads/Data Final.xlsx` (Sheet1, 608 baris,
  32 alias, 19 pos dana) sebagai angka yang dipakai rapat. Saldo awal 2026
  sekarang diambil dari kolom **Saldo Kas Awal** (kolom D), bukan lagi dari
  kolom K berkas 2025. Sisa UMK memakai kolom **Sisa UMK Akhir** (kolom H),
  yaitu UMP setelah dikurangi LPJ. Settings `saldoFinalAnalisa:2026` menyimpan
  salinan 608 baris; bila ada, `_saldoAnalisaUntuk` memakai angka lembar itu
  dan semua jalur (`apiSaldoLayanan`, `apiSaldoKLPublik`, saldo rinci)
  mengikuti. `apiHapusSaldoFinalAnalisa` mengembalikan mesin transaksi lama.
  Total produksi: pembuka Rp 3.606.722.253, saldo akhir Rp 3.009.680.081.
  Dijaga `tools/test_saldo_final.js`.
  **13 dari 608 baris di berkas itu sendiri tidak balance**, total koreksi
  bersih Rp 130.327.657 (terbesar DAERAH Bantul/Amil Rp 113.300.700 dan
  KLL Pandak Timur/Infak Umum Rp 57.413.440). Nilai Saldo Kas Akhir SENGAJA
  dipertahankan supaya cocok persis dengan lampiran; selisih per baris
  tersedia di field `seimbang` dan kunci `tidakSeimbang`. Laporan lengkap:
  `Downloads/audit-saldo-data-final-2026.md` dan `.csv`.
  Tab Setoran masih memakai mesin `hitungSaldoLayanan` dan belum disamakan.

- **Saldo final hidup, bukan beku (23 November 2026, commit `fb18e38`).**
  Settings `saldoFinalBatas:2026` menyimpan batas `2026-11-30`. Sampai batas
  itu angka memakai lampiran; transaksi yang dicatat setelah batas dihitung
  dari input dan ditambahkan per `alias|dana` (hak amil ikut dipindah ke dana
  Amil), jadi setoran baru langsung menggeser saldo. `_saldoAnalisaUntuk`
  punya argumen internal `mentah` untuk menghitung delta tanpa memakai
  saldo final (argumen ini TIDAK boleh ditambahkan ke fungsi yang terdaftar
  di REGISTRY). `apiDetailSaldoLayanan` dan `apiSaldoKLRincian` ikut
  memakai total final lewat field `saldoFinal`, `pembukaFinal`, dan
  `sumberFinal`; `apiDetailSaldoLayanan` menimpa `ringkas.sisaSaldo`
  dengan angka final. Dijaga `tools/test_saldo_final.js` (12/12).
  Verifikasi produksi: batas `2026-11-30`, total Rp 3.009.680.081,
  Bambanglipuro Rp 40.357.723 di tiga jalur (publik, detail, tab Setoran).

- **Keputusan akhir 23 November 2026: saldo dari input, bukan snapshot.**
  Pemilik menolak saldo yang dipakai sebagai pangkal angka beku. `saldoFinalAnalisa:2026`
  sudah dihapus dari produksi lewat `apiHapusSaldoFinalAnalisa`. Yang dipakai:
  `saldoAwalAnalisa:2026` berisi 102 baris dari kolom **Saldo Kas Awal**
  Data Final.xlsx (total Rp 3.606.722.253), lalu seluruh himpunan, hak amil,
  penyaluran, dan uang muka dihitung dari transaksi di sistem. Total 30 Nov
  hasil hitungan input Rp 2.492.762.609; Bambanglipuro Rp 60.019.400.
  Angka ini TIDAK sama dengan kolom Saldo Kas Akhir lampiran (Rp 3.009.680.081)
  karena 13 baris di lampiran itu sendiri tidak balance (koreksi bersih
  Rp 130.327.657) dan aturan klasifikasi dana lampiran berbeda dengan mesin.
  Daftar 13 baris tetap ada di `Downloads/audit-saldo-data-final-2026.md`.
  Kode snapshot dibiarkan tidak aktif sebagai jalur kembali, bukan sumber angka.

- **STATUS SEMENTARA (23 November 2026, permintaan pemilik):** saldo akhir
  dipasang KEMBALI dari `saldoFinalAnalisa:2026` (608 baris Data Final.xlsx,
  batas `2026-11-30`) supaya angka rapat sama dengan file. Total Rp 3.009.680.081.
  **Ini belum benar secara inputan.** Saldo akhir masih dipangkal dari angka
  lampiran, bukan turunan penuh transaksi. Cara menghapus: `apiHapusSaldoFinalAnalisa`.
  Yang harus dibenarkan: 13 baris lampiran yang tidak balance (koreksi bersih
  Rp 130.327.657) dan beda aturan klasifikasi dana, lalu saldo dikembalikan
  ke mesin `saldoAwalAnalisa:2026` + transaksi. **Wajib mengingatkan pemilik
  di setiap balasan bahwa angka ini sementara dan perlu dibenarkan.**
- **Tampilan saldo akhir mengikuti sheet Analisa, beku dari inputan web
  (16 Desember 2026, keputusan pemilik).** `tools/pasang-analisa.js` membaca
  sheet Analisa berkas `[2025] DATA-transaksi (1).xlsx` (608 baris pos, total
  Saldo Kas Akhir Rp3.580.608.361; revisi kecil dari berkas tanpa "(1)",
  selisih Rp2.912 di dua kantor) dan menyimpannya sebagai
  `saldoFinalAnalisa:2026`, lalu MENGHAPUS `saldoFinalBatas:2026` supaya
  delta transaksi web tidak pernah ditambahkan: Saldo Akhir KL/ULL tampil
  persis sheet, tidak terhubung ke inputan web. Pembuka
  `saldoAwalAnalisa:2026` disamakan dengan Saldo Kas Akhir sheet per
  kantor/pos (104 pos). Semua baris sheet balance sendiri (0 tidak
  balance). Ini menggantikan lampiran Data Final 30 November
  (Rp3.009.680.081) untuk tampilan; lampiran lama masih bisa dipasang
  kembali lewat `apiSimpanSaldoFinalAnalisa`, dan menghapus final lewat
  `apiHapusSaldoFinalAnalisa` mengembalikan mesin transaksi. Tab Setoran
  tetap memakai mesin transaksi (belum disamakan, seperti sebelumnya).
  Dijaga `tools/test_pasang_analisa.js`.

- **Rotasi penuh kode akses KL (23 November 2026, commit `e74267d`).**
  `apiRotasiKodeAksesKL` menerbitkan kode baru untuk semua kantor tanpa
  menyalin kode lama, mencatatnya di audit, dan menimpa `kodeAksesKL`.
  Di produksi 30 kode lama dicabut dan 30 kode baru diterbitkan; 0 kode lama
  masih bisa dibuka, 0 kode baru gagal. Generator lama `apiBuatKodeAksesKL`
  sengaja tetap menyalin kode yang sudah ada, jadi jangan dipakai untuk
  rotasi. Daftar kode baru ada di `Downloads/kode-akses-kl-rotasi-2026-11-23.csv`
  dan TIDAK boleh masuk repo publik. Dijaga `tools/test_rotasi_kode.js`.

- **Panel tindak lanjut Dashboard (7 Desember 2026):** ringkasan setoran berstatus `Pending` mengikuti bulan atau rentang tanggal Dashboard, mengabaikan setor tunai, dan mengembalikan jumlah transaksi saja tanpa nominal maupun identitas transaksi. Pemeriksaan izin Dashboard wajib; endpoint hanya mengembalikan nol bila pengguna tak punya izin lihat Penghimpunan, dan rincian kantor mengikuti izin `saldokll`/`saldodaerah`. Panel menautkan pencarian pending Penghimpunan serta Monitoring KLL, keyboard-accessible dan responsif. Tidak mengubah hitungan buku besar/keuangan. Dijaga `tools/test_dashboard_tindak_lanjut.js`.
- **Atribusi kantor baris penghimpunan (8 Desember 2026):** aturan tetap seperti tercatat di `resolveLayananName` — penanda KLL/ULL/KL/UL dibaca lebih dulu; tanpa penanda, baris dianggap milik Daerah (mis. "SMP N 2 Srandakan" tetap Daerah, bukan KLL Srandakan). Dua baris SDUA yang tidak membawa penanda dikoreksi lewat `apiSavePenghimpunan` (hanya `layananId` diisi `lay-118`): "Pengembangan SDUA" Rp10.000 dan "Infak Umum SDUA Bantul" Rp15.632.600. Koreksi data, bukan aturan: Dashboard dan Rekap memakai fungsi yang sama sehingga keduanya ikut konsisten. Dijaga `tools/test_rekap_memanjang.js`.
- **Amil sekarang punya baris di Rekap Bulanan (8 Desember 2026):** dulu Amil/Wakaf sengaja dilewati sehingga total rekap 2026 lebih kecil Rp463.530.691 dari Dashboard (Rp9.875 M vs Rp10.339 M). Pemilik meminta total sama di semua menu; keduanya kini jadi baris "Penerimaan Amil" dan "Penerimaan Wakaf" di grup LAINNYA, tanpa menambah hitungan jiwa donatur.
- **Rekap Bulanan Pentasyarufan + grafik pertumbuhan (9 Desember 2026):** tab Rekap Bulanan kini punya dua submenu, Penghimpunan dan Pentasyarufan, dengan skema layar, PDF, dan grafik yang sama persis; yang berbeda hanya tabel yang dibaca. `apiRekapMemanjang` menerima `mode:'salur'` dan memeriksa izin `pentasyarufan.view` (mode bawaan tetap `himpun` dengan izin `penghimpunan.view`), jadi akun yang hanya boleh melihat salah satu tidak bisa membaca angka modul lain. Penggolong pengeluaran `_rekapKategoriSalur` memakai `sumberDana` (Zakat/Infak/Amil/Wakaf/DSKL, program sebagai penanda infak terikat), dan bentuk jawabannya sengaja sama (`penerimaan`/`komponen`/`ashnaf`/`programTerikat`). Atribusi kantor memakai `resolveLayananName` yang sama: Pentasyarufan tidak punya `layananId`, jadi penanda KLL/ULL dibaca dari nama penerima, program, dan keterangan; baris tanpa penanda tetap milik Daerah. Jiwa penerima dihitung unik per nama per bulan (orang yang menerima zakat dan infak di bulan yang sama dihitung sekali), badan/lembaga dipisah dari perorangan. Di samping kanan PANEL SARINGAN (bukan di kanan tabel) ada kartu grafik pertumbuhan 12 bulan dengan garis halus, skala sumbu, total periode, rata-rata, dan bulan tertinggi. Panel saringan disusun ringkas (Kantor satu baris penuh, Tahun/Dari/Sampai di bawahnya) supaya lebarnya bisa dikecilkan; kolom grafik 48% dan kedua kartu ditarik sama tinggi. Tabel di bawahnya memakai lebar penuh, dan grafik menumpuk di bawah panel pada layar di bawah 1100 px. Dijaga `tools/test_rekap_pentasyarufan.js`.
- **Rekap Bulanan Penghimpunan (7 Desember 2026, nama tab diganti 8 Desember dari "Rekap Memanjang"):** tab Laporan baru dengan tabel memanjang ke kanan — baris jenis penerimaan (Zakat perorangan/badan/fitrah; Infak dengan/tanpa pembatasan; CSR; DSKL Fidyah/Qurban/Lainnya), kolom bulan, dan kolom kecil jumlah jiwa di samping nominal. Jiwa dihitung UNIK per nama donor per bulan; A. Muzaki/A. Munfik/C. Mudhohi dipisah badan vs perorangan dari `tipeDonatur`. Bisa disaring seluruh penghimpunan, Daerah sendiri, semua KL (KLL/ULL), atau satu KLL/ULL; tabel memanjang bisa digeser ke kanan (scrollbar horizontal sengaja ditampilkan, menimpa aturan global yang menyembunyikannya), rentang bulan diatur, dan diunduh PDF A4 melintang. PDF dibuka dengan baris lingkup yang mencolok (Kantor: KLL/ULL tertentu, Semua KL, Daerah, atau seluruh lembaga) beserta periode, lalu tabel-tabelnya; judul kolom tabel diulang di tiap halaman dan baris tidak terpotong antar halaman. PDF memakai font aplikasi (Inter untuk isi, Plus Jakarta Sans untuk judul) dengan garis hairline, tanpa blok abu-abu bertanda tepi tebal. Tabel dicetak enam bulan per halaman dan tiap halaman berjalan mengulang nama kantor + periode: dua belas bulan sekaligus membuat huruf terlalu kecil untuk dibaca di HP. Tabel ashnaf (penyaluran) hanya terisi bila pengguna berizin Pentasyarufan; nominal selalu mengikuti `apiRekapMemanjang`, layar tidak menghitung uang sendiri. Tabel program infak dengan pembatasan digabung per program: ejaan yang mirip (huruf besar/kecil, tanda baca, akhiran s seperti Dream/Dreams) menjadi satu baris, dan labelnya memakai ejaan yang paling sering muncul. `REKAP_PROGRAM_ALIAS` membakukan nama yang satu peruntukan dengan pilihan pemilik: semua yang menyebut Asy Syifa menjadi "Pembangunan Pondok Pesantren Asy Syifa"; Al Quran / Al Quran Unit Layanan / alquran sumatera menjadi "Mushaf Al Quran" (Penghafal Quran tetap sendiri); Peduli Guru (termasuk Terikat/Trikat/Pendidikan) satu, "Pengobatan Guru" tetap terpisah; Dek/Deh Hamzah menjadi "Kesehatan Dek Hamzah"; NTT menjadi "Gempa Nusa Tenggara Timur"; pengadaan ambulan menjadi "Ambulan" (Operasional Ambulanmu tetap); Mushola PDM menjadi "Rehab Mushola PDM Bantul"; plus Kado Ramadhan, Air Bersih, Beasiswa Mentari, dan Gema Surya. Read-only: tidak mengubah satu angka pun. Amil dan Wakaf punya baris sendiri ("Penerimaan Amil", "Penerimaan Wakaf") tetapi tidak menambah hitungan jiwa donatur; tanpa baris itu total rekap lebih kecil dari Dashboard (Amil 2026 Rp463.530.691 pernah hilang). Total seluruh baris Rekap Memanjang wajib sama dengan total Penghimpunan Dashboard untuk periode yang sama. Dijaga `tools/test_rekap_memanjang.js`.

- **Opsi 10 Hybrid di dasbor (25 November 2026, BELUM di-commit):** tata bawaan dasbor diganti
  mengikuti `rekomendasi-dashboard.html` Opsi 10 yang dipilih pemilik. `getDashLayout` bergenerasi
  (`ver:3`): layout tersimpan generasi lama DIBIARKAN pergi sekali (tata baru berlaku untuk semua,
  keputusan pemilik), lalu Atur Layout bekerja normal di atasnya. Baris KPI jadi EMPAT kartu
  (Penghimpunan, Pentasyarufan, Donatur & Mustahik, Target RAPB berupa persen; kelas `.kpis-v2`
  polos, `.is-tiga` tinggal cadangan bila data RAPB kosong) — KPI "Saldo Kas & Bank" SENGAJA
  belum dipasang karena saldo web masih memakai lampiran (Rp3.009.680.081) dan belum benar.
  Widget baru `kll` "Monitoring Kantor Layanan" menampilkan setoran per kantor dari
  `d.detailLayanan` TANPA status LPJ (angka Belum LPJ menunggu koreksi kredit UMP tanpa kantor
  Rp536,3 juta dan 147 baris LPJ DATA tanpa tanggal). Berat grid: pasangan 62/38 dengan basis
  PERSENTASE (menggantikan basis piksel 580/340 grow 2:1 yang membuat lebar antar baris tidak
  konsisten: 455/809, 416x3, 632x2), empat kartu seperempat `[data-asym="kuart"]` dengan
  `min-width:0 !important` dan basis `-13px` (bukan -12: pembulatan subpiksel memaksa kartu
  keempat turun baris), RAPB `[data-asym="full"]`. Di layar sempit kartu non-inti TERLIPAT jadi
  baris judul yang diketuk (`.dgrid.hp-lipat`, dibuka: Tren, Pilar, Monitoring; Atur Layout di
  HP tidak melipat) dan KPI dasbor jadi DUA kolom (`@media 640px .dash-wrap .kpis-v2`, hanya
  milik dashboard; grafik mini dikorbankan). Judul RAPB ganda di kartu dihilangkan
  (`renderRAPBWidget` tanpa `rapb-header`). Alat potret `tools/potret_dasbor_hp.js` kini
  mengukur `atas`, `isiTampil`, dan baris `kpi`, serta menerima `LZ_EXE` (peramban tertentu —
  cache Playwright 1243 tidak ada di mesin pemilik; pakai chrome.exe, salinan headless shell
  salah menggambar blur). Dijaga `tools/test_dasbor_opsi10.js` (18 cek), ditambah
  `tools/test_dasbor_hp.js` (5 cek, layout uji memakai `ver:3`) dan cek kelas bersyarat KPI di
  `tools/test_sinkron_ui.js`.
- **Perbaikan seret Atur Layout (26 November 2026, commit kedua-ketiga):** pemilik melaporkan kartu
  "tidak bisa dipindahkan dengan fleksibel" lalu "loncat-loncat". Diukur dengan
  `tools/test_dasbor_drag.js` (6 cek) dan `tools/test_dasbor_drag_stabil.js` (3 cek), keduanya baru:
  (1) pointerdown pada teks judul kartu TIDAK memulai seretan karena listener hanya dipasang di
  grip mungil `.drag-handle` - kini listener di seluruh kartu (penjaga tetap mengecualikan tombol ✕,
  isi `.wc-b`, dan `.rz`); (2) algoritma slot lama menebak dari tetangga terdekat yang posisinya
  berubah tiap mikro-gerakan dan kartu di baris bawah "di kiri pointer" terus menaikkan slot -
  placeholder bergetar TERUKUR 9 kali dalam 10 langkah dan kartu terlempar ke indeks 8. Algoritma
  baru: kartu PERTAMA yang lintasannya (baris) memuat pointer menentukan slot lalu berhenti; kartu
  penuh dibanding titik tengah Y, kartu dinding titik tengah X; batas "sebelum kartu i" ==
  "setelah kartu i-1" sehingga mulus tanpa getar; sisipan memakai `statis[slot]` sebagai acuan
  (insertBefore ke grid.children melenceng satu bila placeholder di depan); (3) auto-scroll saat
  pointer dekat tepi atas/bawah layar, dan `.dash-edit .wc-h{cursor:grab;touch-action:none}`
  agar seretan jari di HP tidak kalah sama gulir.
- **Perpindahan menu lebih mulus (26 November 2026):** keluhan pemilik "perpindahan page/menu
  dibuat lebih smooth dan mulus". Diukur `tools/test_transisi_menu.js` (7 cek, baru): konten lama
  sebelumnya terukur JATUH ke opacity 0 sesaat (layar kosong berkedip) karena animasi masuk
  `viewBlurIn` mulai dari opacity:0 sementara redup keluar hanya .2s ease. Sekarang: redup keluar
  ke opacity .35 dengan blur 2,5 px selama .24s cubic-bezier (mulus dua arah), animasi masuk
  `viewBlurIn` mulai DARI .35 (bukan 0) sehingga tidak ada bingkai layar kosong, durasi .32s.
  `go()` menggulir halaman ke atas dengan `behavior:'smooth'` saat menu diganti (dulu: lompatan
  paksa). Dijaga `test_transisi_menu.js` (terdaftar di jalankan-uji.js): redup tidak jatuh ke
  kosong, isi masuk beranimasi, gulir tidak dilompatkan, konten kembali opasitas penuh, spam
  klik tiga menu tidak membekukan konten dan tidak meninggalkan kelas lengket.
- **Sinkronisasi Saldo KL/UL, halaman baru /sinkron-kl.html (26 November 2026, commit `d4f716a`+
  2):** pemilik minta fitur tersendiri untuk menyamakan catatan KL/UL dengan daerah, SKEMA
  AKSESNYA SAMA dengan cek saldo (kunci `kodeAksesKL` yang sama, `_entriKodeKL`). Mesin
  (`api/_engine.js`): `apiSinkronKLMuat(kode)` mengirim setoran, UMP, dan LPJ kantor itu SAJA
  tahun berjalan, TERPISAH per jenis, dengan persen amil per baris (`persenAmil`, `amil`,
  `bebas` dari `_bebasHakAmil`/`hakAmilKecuali`), `kunci` stabil (id baris atau tanggal|nominal);
  plus ajuan dan log tersimpan di Settings `sinkronKL` per nama kantor. `apiSinkronKLSimpan`
  (publik, menerima maks 50 ajuan) menerima HANYA kolom di whitelist `SINKRON_KOLOM`
  (setoran.diambilAmil pilihan sudah/belum; ump & lpj: nominal, tanggal, keterangan/program) -
  deny-by-default; nominal 0..1e12 dibulatkan, tanggal YYYY-MM-DD; ajuan ulang kunci sama
  MENGGANTI; hapus lewat `hapus:true` atau nilai kosong; log 200 terbaru per kantor; audit()
  aksi `sinkron_kl`. BUKU UTAMA (UangMuka/Pentasyarufan/Penghimpunan) TIDAK PERNAH ditulis
  dari halaman publik: penyesuaian KL/UL adalah AJUAN yang dipakai daerah menyamakan catatan.
  Revisi pemilik 26 Nov 2026 (perluahan fitur): (a) UMP membaca semua baris UangMuka yang
  TIDAK mengandung kata LPJ di `section` (LPJ tetap dari Pentasyarufan section "UMP LPJ");
  (b) ATURAN AWAL hak amil: SEMUA setoran dianggap "sudah" diambil amilnya KECUALI pilar
  kemanusiaan ("belum"), dikirim sebagai `awalAmil`, pilihan kantor tetap bisa menimpa
  (ajuan diambilAmil, `sinkronUbahAmil` tidak membuat ajuan bila sama dengan aturan awal);
  (c) PECAHAN PILAR UMP: ajuan `ump.pecahan` (tipe `pecahan` di whitelist) berisi array
  maksimal 10 butir `{pilar, kantor, nominal}` — satu UMP dipecah ke beberapa pos pilar dan
  kepemilikannya bisa dipindah ke kantor KL/UL lain (total divalidasi `_validasiPecahan`,
  tidak boleh melebihi nominal asal via `_umpAsal`); UI-nya tombol "+ Pecah pilar /
  pindahkan" di tab UMP (`umpPecMulai/Tambah/Hapus/Ubah`, dropdown `pilarOpsi`/`kantorOpsi`
  dari `pilarDaftar`/`kantorDaftar` yang dikirim mesin); (d) Ringkasan DUA HASIL:
  `saldoTanpaLpj` (UMP dipotong penuh) dan `saldoDenganLpj` (UMP + LPJ + pengembalian),
  mekanisme perhitungan tetap setoran − hak amil (diambil/belum) − UMP.
  Halaman `src/public/sinkron-kl.html` desain persis saldo-kl.html (boot, tema, lz-logo loading,
  kode akses KL-XXXXXXXX, hero, tab, kl-card/kl-tbl/kl-catatan): 5 tab - Penghimpunan (kolom
  "Diambil amil?" dengan aturan awal, rincian persen per baris), UMP (sel sunting + pecahan
  pilar + usul baris baru), LPJ (sel sunting + usul baris baru, tanda oranye + batalkan ×),
  Ringkasan (dua hasil: Tanpa LPJ / Dengan LPJ + setoran, amil diambil/belum, UMP, LPJ, belum
  LPJ), Log (server + draft belum terkirim bertanda "di peramban"); savebar sticky + tombol
  Simpan; draft jaga-jaga di localStorage `sinkronKLDraft_<kode>` per peramban, dibersihkan
  setelah terkirim. Dijaga `tools/test_sinkron_kl.js` (32 cek mesin, termasuk validasi
  pecahan) dan `tools/test_sinkron_kl_ui.js` (16 cek halaman: loading, kode sama, 5 tab,
  aturan awal, ajuan, pecahan UMP, dua hasil, simpan, log), keduanya terdaftar di
  jalankan-uji.js.

**Sudah beres:** impor jurnal, modul Media, pemecahan izin Dashboard, deteksi
kantor kembar beserta rincian transaksinya, pembersihan broadcast lama
(Fonnte), peringatan cadangan, lima celah keamanan di bagian 3.10, asesmen
mustahik F.Survei (28 Oktober 2026), pembuat jurnal rekening koran BPD dan BSI (29 Oktober 2026), pemisahan modul Pengajuan mandiri terintegrasi Google Drive dan one-click disburse, Formulir A1/A2/A3 rentang tanggal cetak A5 landscape, Bagi Hasil Bank pada closing daerah, serta perombakan rekomendasi desain dashboard visual interaktif (5 November 2026).

**Ditambahkan 6 November 2026: Cetak Harian KLL Multi-Pilar & Urutan Transfer Teratas.**
- Pada menu Laporan tab Cetak Harian (layar pratinjau `renderHarianPreview` dan dokumen cetak/PDF `buildHarianHTML`), transaksi setoran KLL/ULL yang memiliki banyak pilar di tanggal dan metode yang sama digabungkan menjadi satu baris kuitansi/entri dengan total nominal terakumulasi, rincian pilar disusun rapi dengan urutan baku: Zakat -> Infak Umum -> Infak Terikat (berdasarkan pilar).
- Urutan tampilan tabel penghimpunan harian disusun dengan metode Transfer Bank (non-tunai) di bagian teratas, baru kemudian tunai/cash di bawahnya. Dijaga `test_harian_kll_multipilar.js`.
- Kolom No. Kwitansi ditiadakan dari tampilan tabel Penghimpunan harian (layar dan dokumen PDF). Transaksi Bagi Hasil Bank dikeluarkan dari total dan tabel Penghimpunan, dan ditampilkan di bagian tersendiri (Bagi Hasil Bank) lengkap dengan nama rekening tujuan dan nominalnya. Dijaga `test_harian_no_kwitansi_bagi_hasil.js`.

**Ditambahkan 6 November 2026: Perbaikan Tata Letak Mobile & Navigasi Drawer Seluruh Web.**
- Navigasi mobile (< 1024px) di seluruh halaman (web utama, Pengajuan, Surat, Fundraising, Broadcast, Media, AI) dilengkapi tombol hamburger (☰) dan drawer samping (`.tn-nav`) dengan backdrop scrim (`.tn-nav-scrim`). Seluruh menu terlihat penuh, berikon, dan berlabel lengkap tanpa terpotong atau tersembunyi di bilah horizontal sempit. Menutup otomatis saat butir menu atau scrim diklik, atau tombol Escape ditekan.
- Perbaikan layout mobile: kepala halaman (`.page-head`) dan aksi (`.page-head-aksi`) tersusun rapi tanpa tumpang tindih; bilah filter (`.toolbar`) dan pencarian responsif penuh; tabel (`.table-wrap`) memiliki wadah geser mandiri; modal dan formulir dua kolom responsif menjadi satu kolom di layar sempit; kalender pengajuan menyesuaikan badge dan navigasi ringkas di layar HP.

**Ditambahkan 5 November 2026:**
1. Modul Pengajuan mandiri (`/pengajuan.html`) dengan kalender, rekapan, impor spreadsheet, dan one-click disburse ke pembukuan Pentasyarufan.
2. Modul Surat dikhususkan untuk surat masuk, keluar, dan disposisi.
3. Formulir A1, A2, A3 dengan popover kalender rentang tanggal satu tombol, format A5 landscape, dan penghitungan 1 lembar kuitansi untuk setoran multi-pilar KLL/ULL harian.
4. Closing bulanan mencatat bagi hasil bank ke kas daerah dan kartu ringkasan eksekutif.
5. Saldo KLL mendukung sortir bulanan dan ekspor PDF saldo per bulan.
6. Pratinjau rekomendasi desain dashboard 10 opsi tersedia dalam format web interaktif (`/rekomendasi-dashboard.html`) dan PDF resolusi tinggi 10 halaman (`/10_Rekomendasi_Desain_Dashboard_LAZDigital.pdf`).

**Ditambahkan 13 Oktober 2026:** daftar "Salinan cepat" di Pengaturan, Perawatan, Cadangan Otomatis hanya menampilkan sekitar 4 baris dan sisanya bisa di-scroll (`max-height` di `src/public/app.js`). Belum diuji di peramban.

**Ditambahkan 3 Oktober 2026:** daftar Penghimpunan dan Pentasyarufan dikirim
padat (bagian 5), Kompres PDF memakai pdf.js lokal dan jalur suksesnya teruji
beserta perbaikan percobaan ulang, dan semua fungsi xlsx yang dipakai terbukti
ada di 0.18.5 (`test_xlsx_lokal.js`). Dicek dan sengaja TIDAK diubah: membangun
HTML per baris hanya untuk baris yang digambar (membuka 15.000 baris terukur
±580 ms di mesin uji, tidak sepadan dengan risikonya di `app.js` 600 KB).

**Perlu dikerjakan pemilik, bukan kode:**

1. ~~**Google Drive belum disetel di Vercel.**~~ **Sudah selesai 12-10-2026.**
   Semua cadangan dulu tersimpan di tabel `cadangan` di dalam Supabase yang
   sama dengan basis datanya. Pemilik sudah mengisi kredensial OAuth di Vercel,
   folder tujuan diperbaiki, dan sekarang lampiran surat naik ke Drive.
   Yang ditemukan waktu itu lewat tombol **Periksa kenapa Drive belum jalan**
   (Pengaturan, Perawatan, Cadangan Otomatis) atau `node tools/cek-drive.js`:
   `GDRIVE_FOLDER_SURAT_ID` berisi id folder yang tidak ada, jadi unggahan
   selalu ditolak Google dan `lib/surat/surat.js` diam-diam menyimpan lampiran
   ke basis data tanpa galat.
   Kalau suatu saat Drive kembali rusak, tombol itu yang dipakai pertama kali.
   Verdict di layar memakai `siapSurat` (ada/tidaknya penghalang yang benar
   diuji ke Google), bukan sekadar "variabelnya terisi", karena variabel yang
   ada tidak menjamin Drive API aktif atau foldernya bisa dibuka.
2. **Tujuh rekening bank** muncul di jurnal tetapi belum terdaftar di menu
   Rekening.
3. **Data yang belum valid di berkas Excel**: jurnal Jafit MAR baris 236
   (kredit kosong untuk Infak Terikat Lazismu UMY, selisih Rp 5.000.000), dan
   empat baris Kas Amil bernominal kosong di FEB dan SEP.
4. **Nama kantor yang masih perlu digabung sendiri**, misalnya "ULL Masjid"
   yang membawa Rp 15.000.000 dan cocok dengan lebih dari satu kantor.

**Catatan lain:**

- `~200` kunci modul hasil migrasi masih perlu diambil ulang dengan
  `ekspor-redis.js --lanjut`
- Lima aturan `balasan` yatim masih ada di basis data produksi
- Proyek Supabase gratis **dijeda setelah 7 hari tanpa aktivitas**. Aplikasi
  ini dipakai harian jadi aman, tetapi perlu diingat saat libur panjang.

---

## 11. Cara memulai satu sesi kerja

1. Baca berkas ini.
2. Jangan menebak keadaan data. Kalau pertanyaannya menyangkut data produksi,
   minta pemilik menjalankan alat diagnostik yang sudah ada
   (`tools/periksa-kantor.js`, `tools/cek-postgres.js`) dan menempelkan
   keluarannya.
3. Sebelum mengubah CSS atau pencocokan nama, ukur dulu keadaan sekarang.
4. Tulis ujinya, buktikan gagal, baru perbaiki.
5. Periksa akhiran baris berkas yang akan disentuh.
6. Jalankan `uji-sebelum-deploy.bat` sampai semuanya lulus.
7. Laporkan ke pemilik dalam Bahasa Indonesia, tanpa em dash, dengan angka
   hasil pengukuran, bukan dengan klaim.
