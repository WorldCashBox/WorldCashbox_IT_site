#!/usr/bin/env python3
"""Apply nginx HSTS, charset, and sitemap-index proxy on production VPS."""
from __future__ import annotations

import sys
from pathlib import Path

import paramiko

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parents[1]
KEY_PRIV = ROOT / "deploy" / "keys" / "deploy_key"
HOST = "45.11.92.217"
USER = "root"
NGINX_SITE = "/etc/nginx/sites-available/digital.worldcashbox.ru"

SITEMAP_INDEX_BLOCK = """
    location = /sitemap-index.xml {
        proxy_pass http://127.0.0.1:4321/sitemap-index.xml;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
"""

HSTS_HEADER = '    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;'


def run(client: paramiko.SSHClient, cmd: str, check: bool = True) -> str:
    print(f"$ {cmd}")
    _stdin, stdout, stderr = client.exec_command(cmd)
    code = stdout.channel.recv_exit_status()
    out = stdout.read().decode("utf-8", errors="replace")
    err = stderr.read().decode("utf-8", errors="replace")
    if out.strip():
        print(out.rstrip())
    if err.strip():
        print(err.rstrip(), file=sys.stderr)
    if check and code != 0:
        raise RuntimeError(f"failed ({code}): {cmd}")
    return out


def patch_config(text: str) -> str:
    if "charset utf-8;" not in text:
        text = text.replace("    index index.html;\n", "    index index.html;\n\n    charset utf-8;\n", 1)

    if "Strict-Transport-Security" not in text:
        anchor = '    add_header Referrer-Policy "strict-origin-when-cross-origin" always;\n'
        text = text.replace(anchor, anchor + "\n" + HSTS_HEADER + "\n", 1)

    if "location = /sitemap-index.xml" not in text:
        anchor = "    location = /sitemap-articles.xml {"
        if anchor not in text:
            raise RuntimeError("sitemap-articles location not found")
        text = text.replace(anchor, SITEMAP_INDEX_BLOCK.strip() + "\n\n" + anchor, 1)

    return text


def main() -> int:
    if not KEY_PRIV.exists():
        print("Missing deploy key", file=sys.stderr)
        return 1

    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(HOST, username=USER, key_filename=str(KEY_PRIV), timeout=30)

    try:
        current = run(client, f"cat {NGINX_SITE}")
        patched = patch_config(current)
        if patched == current:
            print("nginx already patched")
        else:
            sftp = client.open_sftp()
            tmp = "/tmp/digital.worldcashbox.ru.nginx"
            with sftp.file(tmp, "w") as f:
                f.write(patched)
            sftp.close()
            run(client, f"cp {tmp} {NGINX_SITE}")
            print("nginx config updated")

        run(client, "nginx -t")
        run(client, "systemctl reload nginx")
        run(client, "curl -sI https://digital.worldcashbox.ru/ | grep -Ei 'strict-transport|content-type'", check=False)
    finally:
        client.close()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
