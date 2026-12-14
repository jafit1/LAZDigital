#!/usr/bin/env bash
# Menjalankan gateway di server Linux tanpa perlu mengingat perintah.
# Supervisor di dalamnya menyalakan ulang agen bila agen mati.
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "[GALAT] .env belum ada di $(pwd)."
  echo "       Salin .env.example menjadi .env lalu isi token dan URL API."
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "[GALAT] node tidak ditemukan. Pasang Node.js 20 atau lebih baru."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "Memasang dependensi (npm ci)..."
  npm ci --omit=dev --ignore-scripts
fi

exec node src/supervisor.js
