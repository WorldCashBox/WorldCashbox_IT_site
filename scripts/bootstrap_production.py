#!/usr/bin/env python3
"""Bootstrap SSH key on VPS and configure production for digital.worldcashbox.ru."""
from __future__ import annotations

import json
import secrets
import sys
from pathlib import Path

import paramiko

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parents[1]
DEPLOY = ROOT / "deploy"
KEY_PRIV = DEPLOY / "keys" / "deploy_key"
KEY_PUB = DEPLOY / "keys" / "deploy_key.pub"
CREDS = DEPLOY / "server-credentials.local.txt"

HOST = "45.11.92.217"
USER = "root"
PASSWORD = ""  # fallback only; prefer deploy/keys/deploy_key
APP_DIR = "/var/www/digital.worldcashbox.ru"
NGINX_SITE = "/etc/nginx/sites-available/digital.worldcashbox.ru"


def run(client: paramiko.SSHClient, cmd: str, check: bool = True) -> tuple[int, str, str]:
    print(f"$ {cmd}")
    _stdin, stdout, stderr = client.exec_command(cmd, get_pty=True)
    exit_code = stdout.channel.recv_exit_status()
    out = stdout.read().decode("utf-8", errors="replace")
    err = stderr.read().decode("utf-8", errors="replace")
    if out.strip():
        print(out.rstrip())
    if err.strip():
        print(err.rstrip(), file=sys.stderr)
    if check and exit_code != 0:
        raise RuntimeError(f"Command failed ({exit_code}): {cmd}")
    return exit_code, out, err


def install_ssh_key(client: paramiko.SSHClient) -> None:
    pub = KEY_PUB.read_text(encoding="utf-8").strip()
    run(
        client,
        f"mkdir -p ~/.ssh && chmod 700 ~/.ssh && "
        f"grep -qxF '{pub}' ~/.ssh/authorized_keys 2>/dev/null || echo '{pub}' >> ~/.ssh/authorized_keys && "
        "chmod 600 ~/.ssh/authorized_keys",
    )


def ensure_content_hub_key(client: paramiko.SSHClient) -> str:
    _, out, _ = run(client, f"grep '^CONTENT_HUB_API_KEY=' {APP_DIR}/.env 2>/dev/null || true", check=False)
    for line in out.splitlines():
        if line.startswith("CONTENT_HUB_API_KEY=") and line.split("=", 1)[1].strip():
            return line.split("=", 1)[1].strip()
    api_key = secrets.token_urlsafe(32)
    run(
        client,
        f"touch {APP_DIR}/.env && "
        f"grep -q '^CONTENT_HUB_API_KEY=' {APP_DIR}/.env && "
        f"sed -i 's/^CONTENT_HUB_API_KEY=.*/CONTENT_HUB_API_KEY={api_key}/' {APP_DIR}/.env || "
        f"echo 'CONTENT_HUB_API_KEY={api_key}' >> {APP_DIR}/.env",
    )
    return api_key


def write_nginx(client: paramiko.SSHClient) -> None:
  # Read current nginx to see if SSL exists
    _, out, _ = run(client, f"test -f {NGINX_SITE} && cat {NGINX_SITE} || echo MISSING", check=False)
    has_ssl = "listen 443" in out and "MISSING" not in out

    if has_ssl:
        nginx_conf = r'''# digital.worldcashbox.ru — managed by deploy bootstrap (SSL preserved)

server {
    listen 80;
    server_name worldcashbox24.ru www.worldcashbox24.ru;
    return 301 https://digital.worldcashbox.ru$request_uri;
}

server {
    listen 80;
    server_name digital.worldcashbox.ru;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name worldcashbox24.ru www.worldcashbox24.ru;
    ssl_certificate /etc/letsencrypt/live/digital.worldcashbox.ru/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/digital.worldcashbox.ru/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;
    return 301 https://digital.worldcashbox.ru$request_uri;
}

server {
    listen 443 ssl http2;
    server_name digital.worldcashbox.ru;

    ssl_certificate /etc/letsencrypt/live/digital.worldcashbox.ru/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/digital.worldcashbox.ru/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    root /var/www/digital.worldcashbox.ru/dist/client;
    index index.html;

    charset utf-8;

    gzip on;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml;

    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    # Не fallback на index.html — иначе soft-404 (200 + контент главной).
    # Astro trailingSlash never: отдаём /path → /path/index.html без 301 на /path/
    # (раньше $uri/ заставлял nginx редиректить на trailing slash).
    rewrite ^/(?!api/)(.+)/$ /$1 permanent;
    location / {
        try_files $uri $uri.html $uri/index.html =404;
    }

    error_page 404 /404.html;

    location ~* \.(js|css|png|jpg|jpeg|gif|svg|ico|woff2?|glb|fbx|mp3)$ {
        expires 30d;
        add_header Cache-Control "public, immutable";
        try_files $uri =404;
    }

    location /api/assistant/ {
        proxy_pass http://127.0.0.1:3100/api/assistant/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 180s;
        proxy_connect_timeout 15s;
        proxy_send_timeout 180s;
    }

    location = /api/contact {
        proxy_pass http://127.0.0.1:3100/api/contact;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
        proxy_connect_timeout 15s;
        proxy_send_timeout 60s;
    }

    location = /api/health {
        proxy_pass http://127.0.0.1:3100/api/health;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location = /api/content/publish {
        proxy_pass http://127.0.0.1:3100/api/content/publish;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
        proxy_connect_timeout 15s;
        proxy_send_timeout 60s;
        client_max_body_size 2m;
    }

    location /blog {
        proxy_pass http://127.0.0.1:4321;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
        proxy_connect_timeout 15s;
        proxy_send_timeout 60s;
    }

    location = /sitemap-index.xml {
        proxy_pass http://127.0.0.1:4321/sitemap-index.xml;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location = /sitemap-articles.xml {
        proxy_pass http://127.0.0.1:4321/sitemap-articles.xml;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location = /vladivostok { return 301 /regions/vladivostok; }
    location = /vladivostok/ { return 301 /regions/vladivostok; }

    location = /pustayastranitsa_xduk { return 301 /projects/websites; }
    location = /pustayastranitsa_xduk/ { return 301 /projects/websites; }
    location = /pustayastranitsa_dvjh { return 301 /projects/crm; }
    location = /pustayastranitsa_dvjh/ { return 301 /projects/crm; }
    location = /pustayastranitsa_yhen { return 301 /cases/distributor-stroymaterials; }
    location = /pustayastranitsa_yhen/ { return 301 /cases/distributor-stroymaterials; }
    location = /pustayastranitsa_tjol { return 301 /cases/beauty-salon; }
    location = /pustayastranitsa_tjol/ { return 301 /cases/beauty-salon; }
    location = /pustayastranitsa_ucbn { return 301 /cases/electronics-store; }
    location = /pustayastranitsa_ucbn/ { return 301 /cases/electronics-store; }
    location = /pustayastranitsa_ujfg { return 301 /cases/online-school; }
    location = /pustayastranitsa_ujfg/ { return 301 /cases/online-school; }
}
'''
    else:
        nginx_conf = (ROOT / "nginx.conf.example").read_text(encoding="utf-8")

    sftp = client.open_sftp()
    tmp = "/tmp/digital.worldcashbox.ru.nginx"
    with sftp.file(tmp, "w") as f:
        f.write(nginx_conf)
    sftp.close()
    run(client, f"cp {tmp} {NGINX_SITE}")
    run(client, f"ln -sf {NGINX_SITE} /etc/nginx/sites-enabled/digital.worldcashbox.ru")
    run(client, "nginx -t")
    run(client, "systemctl reload nginx")


def setup_web_service(client: paramiko.SSHClient) -> None:
    service = f"""[Unit]
Description=WorldCashbox Digital — Astro SSR (blog)
After=network.target

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory={APP_DIR}
Environment=HOST=127.0.0.1
Environment=PORT=4321
Environment=NODE_ENV=production
ExecStart=/usr/bin/node ./dist/server/entry.mjs
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
"""
    sftp = client.open_sftp()
    with sftp.file("/etc/systemd/system/worldcashbox-web.service", "w") as f:
        f.write(service)
    sftp.close()
    run(client, "systemctl daemon-reload")
    run(client, "systemctl enable worldcashbox-web")
    run(client, "systemctl restart worldcashbox-web")
    run(client, "systemctl is-active worldcashbox-web")


def main() -> int:
    if not KEY_PUB.exists():
        print("Missing deploy key", file=sys.stderr)
        return 1

    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    print(f"Connecting to {USER}@{HOST}...")
    if KEY_PRIV.exists():
        client.connect(HOST, username=USER, key_filename=str(KEY_PRIV), timeout=30)
    elif PASSWORD:
        client.connect(HOST, username=USER, password=PASSWORD, timeout=30)
    else:
        print("No SSH key or password", file=sys.stderr)
        return 1

    try:
        print("\n==> Install SSH key")
        install_ssh_key(client)

        print("\n==> Inspect server")
        run(client, f"ls -la {APP_DIR} 2>/dev/null || echo 'APP_DIR missing'", check=False)
        run(client, "systemctl is-active worldcashbox-assistant 2>/dev/null || true", check=False)

        print("\n==> CONTENT_HUB_API_KEY")
        api_key = ensure_content_hub_key(client)
        print(f"API key ready ({len(api_key)} chars)")

        print("\n==> Nginx")
        write_nginx(client)

        print("\n==> worldcashbox-web service")
        setup_web_service(client)

        print("\n==> Restart assistant")
        run(client, "systemctl restart worldcashbox-assistant")
        run(client, "sleep 2 && systemctl is-active worldcashbox-assistant")

        print("\n==> Smoke tests")
        run(client, "curl -sf http://127.0.0.1:3100/api/health", check=False)
        run(client, "curl -sf -o /dev/null -w 'blog:%{http_code}\\n' http://127.0.0.1:4321/blog", check=False)

        CREDS.write_text(
            f"Host: {HOST}\nUser: {USER}\nDomain: digital.worldcashbox.ru\n"
            f"SSH: ssh -F deploy/ssh-config wcb-digital\n"
            f"CONTENT_HUB_API_KEY={api_key}\n",
            encoding="utf-8",
        )
        (DEPLOY / "content-hub-api-key.local.txt").write_text(api_key + "\n", encoding="utf-8")
        print(f"\nSaved credentials to {CREDS.name}")
        print(json.dumps({"ok": True, "api_key": api_key}))
    finally:
        client.close()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
