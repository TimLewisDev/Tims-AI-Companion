#!/usr/bin/env python3
"""Write plugins/tatty/app/releases.json, the patch notes Settings shows, from the git history.

A release commit's subject ends with its version, "tatty: <what changed> (0.92.0)"; its body, if
any, says more. Newest first. Run it before a release, once the release commit is made:

    python tools/make-releases.py [ref]      (ref defaults to HEAD)
"""
import json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "plugins" / "tatty" / "app" / "releases.json"
SUBJECT = re.compile(r"^(?:tatty:\s*)?(?P<text>.*?)\s*\((?P<version>\d+\.\d+\.\d+)\)\s*$", re.S)


def build(ref):
    log = subprocess.run(["git", "log", ref, "--first-parent", "--format=%H%x1f%cs%x1f%s%x1f%b%x1e"],
                         cwd=ROOT, capture_output=True, text=True, encoding="utf-8", check=True).stdout
    seen, releases = set(), []
    for record in log.split("\x1e"):
        parts = record.strip("\n").split("\x1f")
        if len(parts) != 4:
            continue
        sha, day, subject, body = parts
        m = SUBJECT.match(subject.strip())
        if not m or m["version"] in seen:
            continue
        seen.add(m["version"])
        releases.append({"version": m["version"], "date": day, "commit": sha[:7],
                         "summary": m["text"],
                         "notes": [p.strip() for p in body.strip().split("\n\n") if p.strip()]})
    return releases


if __name__ == "__main__":
    releases = build(sys.argv[1] if len(sys.argv) > 1 else "HEAD")
    OUT.write_text(json.dumps(releases, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(releases)} releases -> {OUT}")
