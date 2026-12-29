#!/usr/bin/env python3
"""Build the RAYAN AFZAR catalog from upstream and publish this project's self-update entry."""
import argparse
import datetime as dt
import json
import urllib.request
from pathlib import Path

UPSTREAM = "https://raw.githubusercontent.com/itsPLK/ps5-payloads-mirror/main/payloads_v2.json"
REPO = "RaminEisapoor/RayanAfzar-PS5-Payload-Manager"

def version_tuple(value):
    text = str(value or "").strip().lstrip("vV")
    parts = text.split(".")
    if len(parts) != 3 or not all(part.isdigit() for part in parts):
        return (0, 0, 0)
    return tuple(int(part) for part in parts)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--tag", required=True)
    parser.add_argument("--sha256", required=True)
    args = parser.parse_args()
    if not args.tag.startswith("v") or len(args.sha256) != 64:
        raise SystemExit("invalid release tag or SHA-256")
    version = args.tag[1:]
    parts = version.split(".")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        raise SystemExit("tag must be vMAJOR.MINOR.PATCH")
    if any(c not in "0123456789abcdefABCDEF" for c in args.sha256):
        raise SystemExit("invalid SHA-256")
    request = urllib.request.Request(UPSTREAM, headers={"User-Agent": "RAYAN-AFZAR-catalog-builder"})
    with urllib.request.urlopen(request, timeout=30) as response:
        catalog = json.load(response)
    if not isinstance(catalog.get("payloads"), list):
        raise SystemExit("upstream catalog has no payloads array")
    catalog["icons_url"] = "https://raw.githubusercontent.com/RaminEisapoor/RayanAfzar-PS5-Payload-Manager/main/catalog/icons.json"
    catalog["payloads"] = [p for p in catalog["payloads"] if p.get("id") != "pldmgr"]
    asset = f"https://github.com/{REPO}/releases/download/{args.tag}/pldmgr.elf"
    catalog["payloads"].append({
        "id": "pldmgr",
        "name": "RAYAN AFZAR Payload Manager",
        "filename": f"pldmgr_v{version}.elf",
        "url": asset,
        "source": f"https://github.com/{REPO}/releases",
        "source_direct": asset,
        "description": "RAYAN AFZAR edition of PS5 Payload Manager. Installs as a persistent self-update and is handed off automatically on subsequent Payload Manager launches.",
        "last_update": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d"),
        "version": f"v{version}",
        "category": "Utilities & Tools",
        "checksum": args.sha256.lower(),
        "author": "RAYAN AFZAR",
        "icon_key": "c23e2451b2ed8dec5f508e986e4cb5696ed594869916b6cf4505d7e11c3aa511"
    })
    out = Path("catalog/payloads_v2.json")
    # Older concurrent release jobs must never replace a newer self-update entry.
    if out.exists():
        try:
            current_catalog = json.loads(out.read_text(encoding="utf-8"))
            current_entry = next((p for p in current_catalog.get("payloads", [])
                                  if isinstance(p, dict) and p.get("id") == "pldmgr"), None)
            current_version = current_entry.get("version", "") if current_entry else ""
            if version_tuple(current_version) > version_tuple(version):
                print(f"Skipping stale catalog publication {args.tag}; current version is {current_version}")
                return
        except (OSError, ValueError, TypeError):
            pass
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

if __name__ == "__main__":
    main()
