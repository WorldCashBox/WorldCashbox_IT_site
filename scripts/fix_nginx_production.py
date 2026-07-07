#!/usr/bin/env python3
"""Re-apply nginx config from bootstrap (fixes corrupted proxy_set_header from shell $ expansion)."""
from __future__ import annotations

import sys
from pathlib import Path

import paramiko

ROOT = Path(__file__).resolve().parents[1]
KEY = ROOT / "deploy" / "keys" / "deploy_key"
HOST = "45.11.92.217"
USER = "root"


def run(client: paramiko.SSHClient, cmd: str) -> None:
    print(f"$ {cmd}")
    _stdin, stdout, stderr = client.exec_command(cmd, get_pty=True)
    code = stdout.channel.recv_exit_status()
    out = stdout.read().decode("utf-8", errors="replace")
    err = stderr.read().decode("utf-8", errors="replace")
    if out.strip():
        print(out.rstrip())
    if err.strip():
        print(err.rstrip(), file=sys.stderr)
    if code != 0:
        raise RuntimeError(f"Failed ({code}): {cmd}")


def main() -> int:
    sys.path.insert(0, str(ROOT / "scripts"))
    from bootstrap_production import write_nginx  # noqa: PLC0415

    if not KEY.exists():
        print("Missing deploy key", file=sys.stderr)
        return 1

    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(HOST, username=USER, key_filename=str(KEY), timeout=30)
    try:
        print("==> Re-applying nginx config")
        write_nginx(client)
        print("==> Smoke test sitemap via nginx")
        run(
            client,
            "curl -sf -o /dev/null -w 'sitemap:%{http_code} %{content_type}\\n' "
            "-H 'Host: digital.worldcashbox.ru' https://127.0.0.1/sitemap-articles.xml -k",
        )
    finally:
        client.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
