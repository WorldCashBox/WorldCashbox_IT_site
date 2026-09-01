#!/usr/bin/env python3
"""Quick smoke test after SEO deploy."""
from __future__ import annotations

import re
import sys
import urllib.request

BASE = "https://digital.worldcashbox.ru"


def fetch(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "WCB-seo-verify"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read().decode("utf-8", errors="replace")


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    headers = urllib.request.urlopen(f"{BASE}/", timeout=30).headers
    hsts = headers.get("Strict-Transport-Security", "")
    charset = headers.get("Content-Type", "")
    print(f"HSTS: {hsts or 'MISSING'}")
    print(f"Content-Type: {charset}")

    html = fetch(f"{BASE}/blog/razrabotka-mvp-mobilnogo-prilozheniya-dlya-biznesa")
    title = re.search(r"<title>([^<]+)</title>", html)
    print(f"MVP title: {title.group(1) if title else 'MISSING'}")
    if title and "?" in title.group(1):
        print("FAIL: mojibake in title")
        return 1

    sitemap = fetch(f"{BASE}/sitemap-index.xml")
    print(f"sitemap-index:\n{sitemap.strip()}")
    if "sitemap-articles.xml" not in sitemap:
        print("FAIL: sitemap-articles missing from index")
        return 1

    og = fetch(f"{BASE}/")
    og_png = "og-default.png" in og
    print(f"OG PNG on homepage: {og_png}")
    if not og_png:
        print("WARN: og-default.png not yet in HTML (may need deploy)")

    print("OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
