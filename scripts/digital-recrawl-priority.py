"""Priority recrawl for digital.worldcashbox.ru money pages and top articles."""
from __future__ import annotations

import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import UTC, datetime
from pathlib import Path

WCB_ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(WCB_ROOT / "tools"))
from yandex_lib import get_client, get_site, resolve_webmaster_host  # noqa: E402

BASE = "https://digital.worldcashbox.ru"
PRIORITY_URLS = [
    f"{BASE}/",
    f"{BASE}/services/crm",
    f"{BASE}/services/bitrix24",
    f"{BASE}/blog",
    f"{BASE}/regions/vladivostok",
    f"{BASE}/blog/razrabotka-mvp-mobilnogo-prilozheniya-dlya-biznesa",
    f"{BASE}/blog/razrabotka-korporativnogo-sajta-etapy-i-sroki",
    f"{BASE}/blog/ii-assistent-dlya-podderzhki-klientov",
    f"{BASE}/blog/vnedrenie-bitrix24-dlya-otdela-prodazh",
]


def post_recrawl(token: str, user_id: int, host_id: str, url: str) -> dict:
    enc = urllib.parse.quote(host_id, safe="")
    endpoint = f"https://api.webmaster.yandex.net/v4/user/{user_id}/hosts/{enc}/recrawl/queue"
    body = json.dumps({"url": url}).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=body,
        method="POST",
        headers={
            "Authorization": f"OAuth {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return {"ok": True, "status": resp.status, "data": json.loads(resp.read())}
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", "replace")
        try:
            data = json.loads(raw)
        except Exception:
            data = {"raw": raw}
        return {"ok": False, "status": exc.code, "data": data}


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    site = get_site("digital")
    client = get_client()
    user_id, host = resolve_webmaster_host(client, site)
    host_id = host["host_id"]
    enc = urllib.parse.quote(host_id, safe="")
    quota = client.request(
        f"https://api.webmaster.yandex.net/v4/user/{user_id}/hosts/{enc}/recrawl/quota"
    )
    print("quota", quota)

    results = []
    for url in PRIORITY_URLS:
        res = post_recrawl(client.token, user_id, host_id, url)
        results.append({"url": url, **res})
        mark = "OK" if res["ok"] else f"ERR{res['status']}"
        print(mark, url, res.get("data"))

    stamp = datetime.now(UTC).strftime("%Y-%m-%d")
    out = Path(__file__).with_name(f"digital-recrawl-priority-{stamp}.json")
    summary = {
        "quota_before": quota,
        "submitted_ok": sum(1 for r in results if r["ok"]),
        "submitted_fail": sum(1 for r in results if not r["ok"]),
        "results": results,
    }
    out.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print("wrote", out)


if __name__ == "__main__":
    main()
