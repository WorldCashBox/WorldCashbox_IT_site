#!/usr/bin/env bash
# Вызывается GitHub Actions после распаковки deploy.tar.gz на VPS.
# Не перезаписывает .env, data/articles (статьи Content Hub) и nginx (SSL/certbot).
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$APP_DIR"

ARTICLES_DIR="$APP_DIR/data/articles"
BACKUP_ARTICLES="/tmp/digital-articles-backup-$$"
if [[ -d "$ARTICLES_DIR" ]]; then
  cp -a "$ARTICLES_DIR" "$BACKUP_ARTICLES"
fi

echo "==> API dependencies"
npm install --omit=dev --no-fund

echo "==> Content Hub articles directory"
mkdir -p "$ARTICLES_DIR"
if [[ -d "$BACKUP_ARTICLES" ]]; then
  cp -a "$BACKUP_ARTICLES/." "$ARTICLES_DIR/"
  rm -rf "$BACKUP_ARTICLES"
fi
chown -R www-data:www-data "$ARTICLES_DIR"

echo "==> Permissions"
chown -R www-data:www-data dist assistant-server

echo "==> Restart assistant"
systemctl restart worldcashbox-assistant
sleep 2
systemctl is-active worldcashbox-assistant

echo "==> Restart web (SSR blog)"
if systemctl is-enabled worldcashbox-web >/dev/null 2>&1; then
  systemctl restart worldcashbox-web
  sleep 2
  systemctl is-active worldcashbox-web
else
  echo "    worldcashbox-web not enabled — skip (enable after first nginx update)"
fi

echo "==> Deployed $(stat -c '%y' dist/client/index.html 2>/dev/null || stat -c '%y' dist/index.html)"
