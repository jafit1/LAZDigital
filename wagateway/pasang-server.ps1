# Memasang gateway sebagai tugas Windows yang nyala sendiri saat
# komputer/server menyala, tanpa perlu ada orang login.
#
#   Klik kanan > Run with PowerShell (sebagai Administrator), atau:
#   powershell -ExecutionPolicy Bypass -File .\pasang-server.ps1
#
# Cek   : Get-ScheduledTask LAZDigital-WA-Gateway
# Lepas : Unregister-ScheduledTask LAZDigital-WA-Gateway -Confirm:$false
$ErrorActionPreference = 'Stop'

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { throw 'Jalankan PowerShell sebagai Administrator.' }

$akar = Split-Path -Parent $MyInvocation.MyCommand.Path
$vbs  = Join-Path $akar 'start-hidden.vbs'
if (-not (Test-Path $vbs))  { throw "start-hidden.vbs tidak ada di $akar" }
if (-not (Test-Path (Join-Path $akar '.env'))) { throw ".env tidak ada di $akar. Isi token dan URL API lebih dulu." }

$a = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument ('"' + $vbs + '"') -WorkingDirectory $akar

# Dua pemicu: saat boot (sebelum ada yang login) dan saat login.
# Dua-duanya aman karena run-gateway.cmd menolak jalan bila gateway
# sudah hidup, jadi tidak ada dua gateway memakai satu sesi WhatsApp.
$pemicu = @(
  (New-ScheduledTaskTrigger -AtStartup),
  (New-ScheduledTaskTrigger -AtLogOn)
)

$s = New-ScheduledTaskSettingsSet `
      -AllowStartIfOnBatteries `
      -DontStopIfGoingOnBatteries `
      -StartWhenAvailable `
      -RestartCount 999 `
      -RestartInterval (New-TimeSpan -Minutes 1) `
      -ExecutionTimeLimit ([TimeSpan]::Zero) `
      -MultipleInstances IgnoreNew

# SYSTEM = jalan tanpa perlu login dan tanpa kata sandi tersimpan.
$p = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest

Register-ScheduledTask -TaskName 'LAZDigital-WA-Gateway' `
  -Action $a -Trigger $pemicu -Settings $s -Principal $p `
  -Description 'Gateway WhatsApp LAZDigital: nyala saat boot, dinyalakan ulang bila berhenti' -Force | Out-Null

Write-Output 'Task LAZDigital-WA-Gateway terpasang (boot + login, restart otomatis).'
Write-Output 'Mulai sekarang : Start-ScheduledTask LAZDigital-WA-Gateway'
Write-Output 'Status gateway : .\gateway-cek.ps1'
Write-Output 'Log            : logs\gateway.log dan logs\supervisor.log'
