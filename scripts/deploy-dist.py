"""Upload dist/ to production VPS."""
import os
import sys
import tarfile
import tempfile

import paramiko
from scp import SCPClient

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

HOST = "45.11.92.217"
USER = "root"
PASSWORD = os.environ.get("DEPLOY_SSH_PASS", "")
PROJECT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(PROJECT, "dist")
APP_DIR = "/var/www/digital.worldcashbox.ru"


def main() -> None:
    if not PASSWORD:
        sys.exit("Set DEPLOY_SSH_PASS")
    if not os.path.isdir(DIST):
        sys.exit(f"Missing {DIST} — run npm run build first")

    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(HOST, username=USER, password=PASSWORD, timeout=30, look_for_keys=False, allow_agent=False)

    def run(cmd: str, timeout: int = 300) -> None:
        print(f"$ {cmd}")
        _i, stdout, _e = client.exec_command(cmd, timeout=timeout)
        out = stdout.read().decode("utf-8", errors="replace")
        code = stdout.channel.recv_exit_status()
        if out.strip():
            print(out)
        if code != 0:
            raise SystemExit(f"Failed ({code}): {cmd}")

    with tempfile.NamedTemporaryFile(suffix=".tar.gz", delete=False) as tmp:
        tar_path = tmp.name
    with tarfile.open(tar_path, "w:gz") as tar:
        for root, _dirs, files in os.walk(DIST):
            for name in files:
                full = os.path.join(root, name)
                arc = os.path.relpath(full, DIST).replace("\\", "/")
                tar.add(full, arcname=arc)

    print(f"Uploading dist ({os.path.getsize(tar_path) // 1024} KB)...")
    with SCPClient(client.get_transport()) as scp:
        scp.put(tar_path, "/tmp/wcb-dist.tar.gz")
    os.unlink(tar_path)

    run(f"rm -rf {APP_DIR}/dist && mkdir -p {APP_DIR}/dist")
    run(f"tar -xzf /tmp/wcb-dist.tar.gz -C {APP_DIR}/dist")
    run(f"chown -R www-data:www-data {APP_DIR}/dist")
    run(f"stat -c 'deployed:%y size:%s' {APP_DIR}/dist/index.html")
    run("curl -s -I https://digital.worldcashbox.ru/ | grep -i last-modified || true")

    client.close()
    print("Dist deploy OK")


if __name__ == "__main__":
    main()
