#!/usr/bin/env bash
# Вызывается GitHub Actions после распаковки deploy.tar.gz на VPS.
# Не перезаписывает .env, data/articles (статьи Content Hub) и nginx (SSL/certbot).
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$APP_DIR"

ARTICLES_DIR="$APP_DIR/data/articles"

echo "==> API dependencies"
npm install --omit=dev --no-fund

echo "==> Content Hub articles directory (runtime only, not from git bundle)"
mkdir -p "$ARTICLES_DIR"
chown -R www-data:www-data "$ARTICLES_DIR"

echo "==> Permissions"
chown -R www-data:www-data dist assistant-server

echo "==> SSR sitemap-index (drop static file from @astrojs/sitemap)"
rm -f dist/client/sitemap-index.xml

echo "==> Nginx proxy for site builder"
NGINX_SITE=/etc/nginx/sites-available/digital.worldcashbox.ru
if [[ -f "$NGINX_SITE" ]] && ! grep -q 'location /api/site-builder/' "$NGINX_SITE"; then
  cp "$NGINX_SITE" "${NGINX_SITE}.bak-builder"
  python3 - << 'PY'
from pathlib import Path
path = Path("/etc/nginx/sites-available/digital.worldcashbox.ru")
text = path.read_text(encoding="utf-8")
needle = "    location = /api/contact {"
block = """    location /api/site-builder/ {
        proxy_pass http://127.0.0.1:3100/api/site-builder/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
        proxy_connect_timeout 15s;
        proxy_send_timeout 60s;
    }

"""
if needle not in text:
    raise SystemExit("contact location missing")
path.write_text(text.replace(needle, block + needle, 1), encoding="utf-8")
PY
  if nginx -t; then
    systemctl reload nginx
    echo "    site-builder proxy added"
  else
    mv "${NGINX_SITE}.bak-builder" "$NGINX_SITE"
    nginx -t
    echo "    site-builder proxy rolled back"
    exit 1
  fi
else
  echo "    site-builder proxy already present or nginx site file missing"
fi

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
