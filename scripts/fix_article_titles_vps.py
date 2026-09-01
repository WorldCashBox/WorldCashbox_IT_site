#!/usr/bin/env python3
"""Patch article title/description UTF-8 on production VPS (Content Hub JSON)."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import paramiko

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parents[1]
KEY_PRIV = ROOT / "deploy" / "keys" / "deploy_key"
HOST = "45.11.92.217"
USER = "root"
APP_DIR = "/var/www/digital.worldcashbox.ru/data/articles"

UPDATES = [
    {
        "slug": "ii-assistent-dlya-podderzhki-klientov",
        "title": "ИИ-консультант для сайта: с чего начать",
        "description": (
            "Как внедрить ИИ-консультанта на сайт: база знаний, эскалация к менеджеру, "
            "сроки пилота 2–5 недель. Пример Александры на digital.worldcashbox.ru."
        ),
    },
    {
        "slug": "razrabotka-korporativnogo-sajta-etapy-i-sroki",
        "title": "Сколько по срокам делают корпоративный сайт: этапы",
        "description": (
            "Этапы и сроки разработки корпоративного сайта: лендинг 2–4 недели, "
            "корпоративный 4–10 недель. Что входит в бриф, дизайн и запуск."
        ),
    },
    {
        "slug": "razrabotka-mvp-mobilnogo-prilozheniya-dlya-biznesa",
        "title": "MVP мобильного приложения для бизнеса: сроки и состав",
        "description": (
            "Что входит в MVP мобильного приложения, типичные сроки 4–10 недель "
            "и как не раздуть первую версию."
        ),
    },
]


def run(client: paramiko.SSHClient, cmd: str) -> tuple[int, str]:
    _stdin, stdout, stderr = client.exec_command(cmd)
    code = stdout.channel.recv_exit_status()
    out = stdout.read().decode("utf-8", errors="replace")
    err = stderr.read().decode("utf-8", errors="replace")
    text = (out + err).strip()
    if text:
        print(text)
    return code, text


def main() -> int:
    if not KEY_PRIV.exists():
        print("Missing deploy key", file=sys.stderr)
        return 1

    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(HOST, username=USER, key_filename=str(KEY_PRIV), timeout=30)

    patch_script = r"""
import json
from pathlib import Path

APP_DIR = Path(%r)
UPDATES = %s

for item in UPDATES:
    path = APP_DIR / f"{item['slug']}.json"
    if not path.exists():
        print(f"MISSING {path}")
        continue
    data = json.loads(path.read_text(encoding="utf-8"))
    old_title = data.get("title", "")
    data["title"] = item["title"]
    data["description"] = item["description"]
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"OK {item['slug']}: {old_title!r} -> {item['title']!r}")
""" % (
        APP_DIR,
        json.dumps(UPDATES, ensure_ascii=False),
    )

    try:
        sftp = client.open_sftp()
        remote = "/tmp/fix-digital-articles.py"
        with sftp.file(remote, "w") as f:
            f.write(patch_script)
        sftp.close()

        code, _ = run(client, f"python3 {remote}")
        if code != 0:
            return code

        for item in UPDATES:
            slug = item["slug"]
            run(
                client,
                f"curl -sf 'http://127.0.0.1:4321/blog/{slug}' | "
                f"grep -o '<title>[^<]*</title>' | head -1",
            )
    finally:
        client.close()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
