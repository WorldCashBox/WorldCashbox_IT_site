#!/usr/bin/env bash
# Вызывается GitHub Actions после распаковки deploy.tar.gz на VPS.
# Не перезаписывает .env и nginx (SSL/certbot).
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$APP_DIR"

echo "==> API dependencies"
npm ci --omit=dev 2>/dev/null || npm install --omit=dev

echo "==> Permissions"
chown -R www-data:www-data dist assistant-server

echo "==> Restart assistant"
systemctl restart worldcashbox-assistant
sleep 2
systemctl is-active worldcashbox-assistant

echo "==> Deployed $(stat -c '%y' dist/index.html)"
