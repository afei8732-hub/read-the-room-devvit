#!/usr/bin/env python3
"""Pull a file from the Windows ego-browser host into the ff workspace.

The Windows host serves its scratch directory over HTTP; this fetches a
screenshot or capture so it can be inspected here.
"""
import sys
import urllib.request

WIN = "http://192.168.3.68:8899"
OUT = "/root/hackathons/redditgameofday2026/dist"


def main() -> int:
    if len(sys.argv) < 2:
        print("usage: pull.py <remote-path> [local-path]")
        return 2
    remote = sys.argv[1].lstrip("/")
    local = sys.argv[2] if len(sys.argv) > 2 else f"{OUT}/{remote.rsplit('/', 1)[-1]}"
    with urllib.request.urlopen(f"{WIN}/{remote}", timeout=30) as response:
        data = response.read()
    with open(local, "wb") as handle:
        handle.write(data)
    print(f"{local} ({len(data)} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
