#!/usr/bin/env python3
"""Ensure digital sitemap-index and sitemap-articles in Yandex Webmaster."""
from __future__ import annotations

import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

WCB_ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(WCB_ROOT / "tools"))
from yandex_lib import get_client, get_site, resolve_webmaster_host  # noqa: E402

SITEMAPS = [
    "https://digital.worldcashbox.ru/sitemap-index.xml",
    "https://digital.worldcashbox.ru/sitemap-articles.xml",
]


def api_post(client, url: str, payload: dict) -> dict:
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        method="POST",
        headers={
            "Authorization": f"OAuth {client.token}",
            "Accept": "application/json",
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        body = resp.read().decode("utf-8")
        return json.loads(body) if body else {}


def ensure_sitemap(client, user_id: int, host_id: str, sitemap_url: str) -> None:
    enc = urllib.parse.quote(host_id, safe="")
    existing = client.request(
        f"https://api.webmaster.yandex.net/v4/user/{user_id}/hosts/{enc}/user-added-sitemaps"
    ).get("sitemaps", [])
    for item in existing:
        if str(item.get("sitemap_url", "")).rstrip("/") == sitemap_url.rstrip("/"):
            print(f"  ok: {sitemap_url}")
            return
    api_post(
        client,
        f"https://api.webmaster.yandex.net/v4/user/{user_id}/hosts/{enc}/user-added-sitemaps",
        {"url": sitemap_url},
    )
    print(f"  added: {sitemap_url}")


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    client = get_client()
    site = get_site("digital")
    user_id, host = resolve_webmaster_host(client, site)
    host_id = host["host_id"]
    print("digital Yandex sitemaps:")
    for url in SITEMAPS:
        ensure_sitemap(client, user_id, host_id, url)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
