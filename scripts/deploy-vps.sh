#!/usr/bin/env bash
# Деплой digital.worldcashbox.ru на VPS (рядом с worldcashbox.ru).
# Запуск на сервере: sudo bash scripts/deploy-vps.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/digital.worldcashbox.ru}"
REPO="${REPO:-https://github.com/WorldCashBox/WorldCashbox_IT_site.git}"
NGINX_SITE="${NGINX_SITE:-/etc/nginx/sites-available/digital.worldcashbox.ru}"
SYSTEMD_UNIT="/etc/systemd/system/worldcashbox-assistant.service"
OLLAMA_VPS_IP="${OLLAMA_VPS_IP:-155.212.132.213}"

if [[ "$EUID" -ne 0 ]]; then
  echo "Run as root: sudo bash $0"
  exit 1
fi

echo "==> Node.js"
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi
node -v
npm -v

echo "==> App directory: $APP_DIR"
if [[ ! -f "$APP_DIR/package.json" ]]; then
  if [[ ! -d "$APP_DIR/.git" ]]; then
    git clone "$REPO" "$APP_DIR"
  else
    git -C "$APP_DIR" pull --ff-only
  fi
else
  echo "Using existing files in $APP_DIR (upload or previous deploy)"
fi

cd "$APP_DIR"
if [[ ! -d node_modules ]]; then
  npm ci 2>/dev/null || npm install
fi

if [[ ! -f .env ]]; then
  cp .env.example .env
  echo ""
  echo "WARNING: Created .env from example — fill SMTP_PASS and restart assistant!"
  echo "  nano $APP_DIR/.env"
  echo ""
fi

echo "==> Build"
if [[ ! -f dist/index.html ]]; then
  npm run build
else
  echo "dist/ already present, skipping build"
fi

echo "==> systemd: worldcashbox-assistant"
cat > "$SYSTEMD_UNIT" << EOF
[Unit]
Description=WorldCashbox Assistant API
After=network.target

[Service]
Type=simple
WorkingDirectory=$APP_DIR
EnvironmentFile=$APP_DIR/.env
ExecStart=$(command -v node) assistant-server/server.mjs
Restart=on-failure
RestartSec=5
User=www-data

[Install]
WantedBy=multi-user.target
EOF

chown -R www-data:www-data "$APP_DIR/dist" "$APP_DIR/assistant-server" 2>/dev/null || true
systemctl daemon-reload
systemctl enable worldcashbox-assistant
systemctl restart worldcashbox-assistant
systemctl --no-pager status worldcashbox-assistant || true

echo "==> nginx"
cp "$APP_DIR/nginx.conf.example" "$NGINX_SITE"
ln -sf "$NGINX_SITE" /etc/nginx/sites-enabled/digital.worldcashbox.ru 2>/dev/null || true

if nginx -t; then
  systemctl reload nginx
else
  echo "nginx -t failed — fix SSL paths in $NGINX_SITE then: certbot --nginx"
fi

SITE_IP=$(curl -4 -s ifconfig.me 2>/dev/null || hostname -I | awk '{print $1}')
echo ""
echo "==> Done"
echo "  Site:    https://digital.worldcashbox.ru"
echo "  Redirect: worldcashbox24.ru → digital.worldcashbox.ru (nginx)"
echo "  API:     systemctl status worldcashbox-assistant"
echo "  Health:  curl -s http://127.0.0.1:3100/health"
echo ""
echo "SSL (if not yet):"
echo "  certbot --nginx -d digital.worldcashbox.ru -d worldcashbox24.ru -d www.worldcashbox24.ru"
echo ""
echo "Ollama firewall on $OLLAMA_VPS_IP (run ON Ollama-VPS):"
echo "  sudo bash scripts/ollama-vps-setup.sh $SITE_IP"
echo ""
echo "DNS: A-record digital.worldcashbox.ru → $SITE_IP"
