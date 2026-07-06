#!/usr/bin/env bash
# Настройка Ollama-VPS (155.212.132.213) для доступа с VPS сайта.
# Запуск на Ollama-VPS: bash scripts/ollama-vps-setup.sh IP_VPS_С_САЙТОМ
set -euo pipefail

SITE_VPS_IP="${1:-}"

if [[ -z "$SITE_VPS_IP" ]]; then
  echo "Usage: sudo bash scripts/ollama-vps-setup.sh IP_VPS_С_САЙТОМ"
  echo "Example: sudo bash scripts/ollama-vps-setup.sh 185.12.34.56"
  exit 1
fi

if [[ "$EUID" -ne 0 ]]; then
  echo "Run as root: sudo bash $0 $SITE_VPS_IP"
  exit 1
fi

echo "==> Ollama: listen on 0.0.0.0:11434 (CPU mode)"
mkdir -p /etc/systemd/system/ollama.service.d
cat > /etc/systemd/system/ollama.service.d/override.conf << 'EOF'
[Service]
Environment="OLLAMA_NUM_GPU=0"
Environment="OLLAMA_HOST=0.0.0.0:11434"
EOF

systemctl daemon-reload
systemctl restart ollama

echo "==> Wait for Ollama..."
sleep 3

echo "==> Status"
systemctl is-active ollama || true
ss -tlnp | grep 11434 || true

echo "==> Local health check"
curl -sf http://127.0.0.1:11434/api/tags | head -c 200
echo ""

echo "==> Firewall: allow TCP 11434 from site VPS only ($SITE_VPS_IP)"
if command -v ufw >/dev/null 2>&1; then
  ufw allow OpenSSH
  ufw allow from "$SITE_VPS_IP" to any port 11434 proto tcp
  ufw --force enable
  ufw status
else
  echo "ufw not found — configure Beget cloud firewall manually for port 11434 from $SITE_VPS_IP"
fi

echo ""
echo "Done. On SITE VPS run:"
echo "  curl http://155.212.132.213:11434/api/tags"
echo ""
echo "If curl fails, also open TCP 11434 in Beget panel: Cloud → VPS → Network/Firewall."
echo "Safer: private network between VPS → OLLAMA_URL=http://10.x.x.x:11434 in .env"
