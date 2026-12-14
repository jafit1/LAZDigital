#!/usr/bin/env bash
# Memasang gateway sebagai layanan systemd di server Linux.
# Sekali jalan: nyala otomatis saat server boot, dan dinyalakan ulang
# tanpa batas bila prosesnya mati.
#
#   sudo bash pasang-linux.sh
#
# Cek:   systemctl status lazdigital-gateway
# Log:   journalctl -u lazdigital-gateway -f
# QR:    sessions/qr.png
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "[GALAT] Jalankan dengan sudo: sudo bash pasang-linux.sh"
  exit 1
fi

DIR="$(cd "$(dirname "$0")" && pwd)"
LAYANAN="lazdigital-gateway"

if [ ! -f "$DIR/.env" ]; then
  echo "[GALAT] $DIR/.env belum ada. Isi dulu token dan URL API."
  exit 1
fi

NODE="$(command -v node || true)"
if [ -z "$NODE" ]; then
  echo "[GALAT] node tidak ada di PATH. Pasang Node.js 20+ lalu ulangi."
  exit 1
fi

if [ ! -d "$DIR/node_modules" ]; then
  echo "Memasang dependensi (npm ci)..."
  (cd "$DIR" && npm ci --omit=dev --ignore-scripts)
fi

# Bila dijalankan lewat sudo dari akun biasa, layanan tetap dijalankan
# sebagai akun itu supaya folder sesi tetap bisa diakses lewat SFTP.
PEMILIK="${SUDO_USER:-root}"
cat > "/etc/systemd/system/$LAYANAN.service" <<UNIT
[Unit]
Description=Gateway WhatsApp LAZDigital
Documentation=file://$DIR/README.md
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=0

[Service]
Type=simple
User=$PEMILIK
WorkingDirectory=$DIR
ExecStart=$NODE src/supervisor.js
Restart=always
RestartSec=5
TimeoutStopSec=20
KillMode=mixed
NoNewPrivileges=yes

[Install]
WantedBy=multi-user.target
UNIT

chown -R "$PEMILIK":"$PEMILIK" "$DIR/sessions" 2>/dev/null || true

systemctl daemon-reload
systemctl enable "$LAYANAN" >/dev/null
systemctl restart "$LAYANAN"

sleep 2
systemctl --no-pager --lines=0 status "$LAYANAN" || true
echo
echo "Layanan $LAYANAN aktif dan akan nyala sendiri setelah server reboot."
echo "QR pertama: $DIR/sessions/qr.png"
echo "Pantau log: journalctl -u $LAYANAN -f"
