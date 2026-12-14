# Membuat paket siap-pakai untuk server pribadi.
#
#   powershell -ExecutionPolicy Bypass -File .\buat-paket.ps1
#   powershell -ExecutionPolicy Bypass -File .\buat-paket.ps1 -Tujuan D:\paket\gateway.zip
#
# Paket ini IKUT membawa:
#   - .env        (token + URL API, sudah terisi)
#   - sessions/   (kredensial WhatsApp, bila QR sudah pernah dipindai)
#
# Artinya: bila sesi sudah ada, server baru langsung menyambung tanpa
# QR. Bila sesi belum ada, server baru memunculkan QR sekali.
#
# PERINGATAN: paket ini berisi rahasia penuh akun WhatsApp. Jangan
# unggah ke tempat publik, jangan commit ke git, jangan dibagikan.
param(
  [string]$Tujuan = ''
)

$ErrorActionPreference = 'Stop'
$akar = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not (Test-Path (Join-Path $akar '.env'))) {
  throw "Berkas .env tidak ada di $akar. Paket tanpa .env tidak akan langsung konek."
}

if (-not $Tujuan) {
  $unduhan = Join-Path ([Environment]::GetFolderPath('UserProfile')) 'Downloads'
  if (-not (Test-Path $unduhan)) { $unduhan = $akar }
  $Tujuan = Join-Path $unduhan 'wagateway-siap-pakai.zip'
}
$Tujuan = [IO.Path]::GetFullPath($Tujuan)
$folderTujuan = Split-Path -Parent $Tujuan
if (-not (Test-Path $folderTujuan)) { New-Item $folderTujuan -ItemType Directory -Force | Out-Null }

$panggung = Join-Path $env:TEMP ("wagateway-siap-" + $PID)
if (Test-Path $panggung) { Remove-Item $panggung -Recurse -Force }
New-Item $panggung -ItemType Directory -Force | Out-Null
# Path hasil Resolve-Path dipakai untuk memotong nama berkas menjadi
# relatif; Join-Path saja bisa berbeda bentuk dengan yang dikembalikan
# Get-ChildItem (mis. AppData\Local vs symlink), sehingga potongannya
# meleset dan isi ZIP jadi bernama aneh.
$akarPanggung = (Resolve-Path $panggung).Path

# Semua berkas dipaketkan, kecuali yang memang harus dibuat ulang di
# server: dependensi, log, riwayat git, dan QR sementara.
$lewatiDir = @('node_modules', 'logs', '.git')
$berkas = Get-ChildItem $akar -Recurse -File -Force | Where-Object {
  $rel = $_.FullName.Substring($akar.Length + 1)
  $bagian = $rel -split '\\'
  $diLewati = $bagian | Where-Object { $lewatiDir -contains $_ }
  (-not $diLewati) -and $_.Name -ne 'qr.png' -and $_.Extension -ne '.zip'
}

$jumlahSesi = 0
$daftar = New-Object System.Collections.ArrayList
foreach ($f in $berkas) {
  $rel = $f.FullName.Substring($akar.Length + 1)
  $salin = Join-Path $panggung $rel
  $induk = Split-Path -Parent $salin
  if (-not (Test-Path $induk)) { New-Item $induk -ItemType Directory -Force | Out-Null }
  Copy-Item $f.FullName $salin -Force
  [void]$daftar.Add([pscustomobject]@{ Rel = $rel; Penuh = $salin })
  if ($rel -like 'sessions\whatsapp\*') { $jumlahSesi++ }
}

if (Test-Path $Tujuan) { Remove-Item $Tujuan -Force }

# ZIP ditulis manual dengan pemisah '/'. Compress-Archive di Windows
# menyimpan pemisah '\', dan di Linux itu terbaca sebagai nama berkas
# aneh ("sessions\perangkat.json") sehingga paketnya tidak jalan.
Add-Type -AssemblyName System.IO.Compression | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem | Out-Null

$alirZip = [IO.File]::Open($Tujuan, [IO.FileMode]::Create)
try {
  $arsip = New-Object System.IO.Compression.ZipArchive($alirZip, [System.IO.Compression.ZipArchiveMode]::Create)
  try {
    # Nama entri memakai daftar yang dicatat saat menyalin, bukan potong
    # ulang path staging: di Windows bentuk path staging bisa berbeda
    # (AppData\Local vs symlink) sehingga potongannya meleset.
    foreach ($f in $daftar) {
      $rel = $f.Rel.Replace('\', '/')
      $entri = $arsip.CreateEntry($rel, [System.IO.Compression.CompressionLevel]::Optimal)
      $keluar = $entri.Open()
      try {
        $masuk = [IO.File]::OpenRead($f.Penuh)
        try { $masuk.CopyTo($keluar) } finally { $masuk.Dispose() }
      } finally { $keluar.Dispose() }
    }
  } finally { $arsip.Dispose() }
} finally { $alirZip.Dispose() }

# Bukti, bukan asumsi: buka ulang dan pastikan tidak ada '\' di nama entri.
$periksa = [System.IO.Compression.ZipFile]::OpenRead($Tujuan)
try {
  $miring = @($periksa.Entries | Where-Object { $_.FullName.Contains('\') })
} finally { $periksa.Dispose() }
if ($miring.Count -gt 0) { throw "Paket gagal: $($miring.Count) entri masih memakai pemisah Windows." }
Remove-Item $panggung -Recurse -Force -ErrorAction SilentlyContinue

$ukuran = [math]::Round((Get-Item $Tujuan).Length / 1KB, 1)
Write-Output "Paket dibuat: $Tujuan ($ukuran KB)"

if ($jumlahSesi -gt 0) {
  Write-Output "Sesi WhatsApp ikut: ya ($jumlahSesi berkas kredensial). Server baru langsung menyambung tanpa QR."
} else {
  Write-Output "Sesi WhatsApp ikut: BELUM ADA. Pindai QR sekali di gateway ini, lalu jalankan buat-paket.ps1 lagi"
  Write-Output "supaya server baru langsung menyambung tanpa memindai ulang."
}
Write-Output ''
Write-Output "Di server: ekstrak, lalu 'npm start' (Windows) atau 'sudo bash pasang-linux.sh' (Linux)."
Write-Output 'Jangan jalankan dua gateway dengan sesi yang sama bersamaan.'
