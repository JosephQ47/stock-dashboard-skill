"""Publish a verified collection batch from UTF-8 JSON to the file:// dashboard."""
import json
import os
import sys
import tempfile
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

STORE = Path(__file__).with_name("records.js")
PREFIX = "const ledger = "
DOMAINS = {"国家发展改革委": "ndrc.gov.cn", "财政部": "mof.gov.cn",
           "国家能源集团": "chnenergy.com.cn", "中国电建": "powerchina.cn"}


def merge(data, batch):
    rows = data["records"]
    checked = date.fromisoformat(batch["date"])
    for item in batch["records"]:
        for key in ("project", "event", "title", "scope", "field", "stage", "amount", "owner", "detail", "url"):
            if not isinstance(item.get(key), str) or not item[key].strip():
                raise ValueError(f"Missing {key}")
        url = urlsplit(item["url"])
        host = url.hostname or ""
        if url.scheme not in ("http", "https") or not any(host == d or host.endswith("." + d) for d in DOMAINS.values()):
            raise ValueError(f"Unexpected source: {host}")
        if date.fromisoformat(item["date"]) > checked:
            raise ValueError("Disclosure date after collection")
        if any(ch.isdigit() for ch in item["amount"]) and not item.get("fund"):
            raise ValueError("A quantified amount requires its own funding-scope key")
        prior = next((r for r in rows if r["project"] == item["project"] and
                      (r["event"] == item["event"] or item["url"] in [r["url"], *r.get("links", [])])), None)
        if prior is None:
            rows.append(item.copy())
        elif prior["url"] != item["url"] and item["url"] not in prior.get("links", []):
            prior.setdefault("links", []).append(item["url"])
    for name, status in batch["checks"].items():
        if name not in DOMAINS or status not in ("已检查", "访问失败", "部分完成"):
            raise ValueError("Unknown source or status")
        state = data["checks"].setdefault(name, {})
        if status == "已检查":
            state["success"] = max(state.get("success", ""), batch["date"])
        if batch["date"] >= state.get("attempt", ""):
            state.update(attempt=batch["date"], status=status)


def publish(batch):
    if os.name == "nt":
        import msvcrt
    else:
        import fcntl
    with STORE.with_suffix(".lock").open("a+b") as lock:
        lock.seek(0)
        if os.name == "nt":
            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
        else:
            fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            data = json.loads(STORE.read_text(encoding="utf-8").removeprefix(PREFIX).rstrip().removesuffix(";"))
            merge(data, batch)
            with tempfile.NamedTemporaryFile(dir=STORE.parent, mode="w", encoding="utf-8", delete=False) as out:
                out.write(PREFIX + json.dumps(data, ensure_ascii=False, indent=2) + ";\n")
            os.replace(out.name, STORE)
        finally:
            lock.seek(0)
            if os.name == "nt":
                msvcrt.locking(lock.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(lock, fcntl.LOCK_UN)


if __name__ == "__main__":
    publish(json.loads(Path(sys.argv[1]).read_text(encoding="utf-8-sig")))
