#!/usr/bin/env python3
"""Upload deploy bundle and run ci-deploy on production."""
from __future__ import annotations

import sys
from pathlib import Path

import paramiko

ROOT = Path(__file__).resolve().parents[1]
TAR = ROOT / "deploy.tar.gz"
KEY = ROOT / "deploy" / "keys" / "deploy_key"
HOST = "45.11.92.217"
USER = "root"
PASSWORD = ""  # fallback only; prefer deploy/keys/deploy_key
APP_DIR = "/var/www/digital.worldcashbox.ru"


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


def connect() -> paramiko.SSHClient:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    if KEY.exists():
        client.connect(HOST, username=USER, key_filename=str(KEY), timeout=30)
    elif PASSWORD:
        client.connect(HOST, username=USER, password=PASSWORD, timeout=30)
    else:
        raise RuntimeError("No SSH key at deploy/keys/deploy_key")
    return client


def main() -> int:
    if not TAR.exists():
        print("Run build + tar first", file=sys.stderr)
        return 1

    client = connect()
    try:
        print("Uploading deploy.tar.gz...")
        sftp = client.open_sftp()
        sftp.put(str(TAR), "/tmp/deploy.tar.gz")
        sftp.close()

        run(client, f"mkdir -p {APP_DIR}")
        run(client, f"cd {APP_DIR} && tar xzf /tmp/deploy.tar.gz")
        run(client, f"cd {APP_DIR} && sed -i 's/\\r$//' scripts/ci-deploy.sh && chmod +x scripts/ci-deploy.sh")
        run(client, f"cd {APP_DIR} && bash scripts/ci-deploy.sh")
        run(client, "rm -f /tmp/deploy.tar.gz")
        print("Deploy complete.")
    finally:
        client.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
