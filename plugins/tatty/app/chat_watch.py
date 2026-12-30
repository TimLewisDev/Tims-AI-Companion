#!/usr/bin/env python3
"""Follow a headless chat's conversation in a terminal, read only: what was said, and each step of the answer being
given now, as Claude Code writes them to its transcript (projects/<project>/<session>.jsonl).

    chat_watch.py <claude session id> [--config <claude config dir>] [--running <run file>] [--last N]

It prints the last N entries (default 12), then follows. With --running it says when that run file goes (the answer
is in, or was stopped) and keeps following, so the next turn shows too. Ctrl+C ends it; nothing is ever written."""
import argparse
import json
import os
import sys
import time
from pathlib import Path


def find(config, sid):
    hits = sorted((Path(config) / "projects").glob(f"*/{sid}.jsonl"))
    return hits[0] if hits else None


def short(text, n=240):
    text = " ".join(str(text or "").split())
    return text if len(text) <= n else text[: n - 3] + "..."


def tool_line(block):
    inp = block.get("input") or {}
    what = inp.get("file_path") or inp.get("pattern") or inp.get("command") or inp.get("skill") or inp.get("path") or ""
    return f"  - {block.get('name') or 'a tool'} {short(what, 120)}".rstrip()


def lines_of(entry):
    """The lines to print for one transcript entry (none for the bookkeeping ones)."""
    kind, msg = entry.get("type"), entry.get("message") or {}
    stamp = str(entry.get("timestamp") or "")[11:19]
    content = msg.get("content")
    out = []
    if kind == "user":
        if isinstance(content, str) and content.strip():
            out.append(f"\n[{stamp}] You: {short(content, 600)}")
        elif isinstance(content, list):
            for b in content:
                if isinstance(b, dict) and b.get("type") == "text" and str(b.get("text", "")).strip():
                    out.append(f"\n[{stamp}] You: {short(b['text'], 600)}")
                elif isinstance(b, dict) and b.get("type") == "tool_result" and b.get("is_error"):
                    out.append(f"  ! the tool said: {short(b.get('content'), 160)}")
    elif kind == "assistant" and isinstance(content, list):
        for b in content:
            if not isinstance(b, dict):
                continue
            if b.get("type") == "text" and str(b.get("text", "")).strip():
                out.append(f"\n[{stamp}] Claude: {short(b['text'], 1200)}")
            elif b.get("type") == "tool_use":
                out.append(tool_line(b))
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("session")
    ap.add_argument("--config", default=os.environ.get("CLAUDE_CONFIG_DIR") or str(Path.home() / ".claude"))
    ap.add_argument("--running", default="")
    ap.add_argument("--last", type=int, default=12)
    ap.add_argument("--once", action="store_true", help="print what is there and stop (for tests)")
    a = ap.parse_args(argv)
    print("Watching this chat's conversation, read only: nothing typed here reaches it. Ctrl+C to stop.", flush=True)
    path, said = None, False
    while path is None:
        path = find(a.config, a.session)
        if path is None:
            if a.once:
                print("(no conversation yet)")
                return 0
            if not said:
                print("(waiting for the conversation to be written...)", flush=True)
                said = True
            time.sleep(1)
    pos, first, running = 0, True, bool(a.running) and Path(a.running).is_file()
    try:
        while True:
            try:
                with open(path, encoding="utf-8", errors="replace") as f:
                    f.seek(pos)
                    chunk = f.read()
                    pos = f.tell()
            except OSError:
                chunk = ""
            entries = []
            for line in chunk.splitlines():
                try:
                    e = json.loads(line)
                except ValueError:
                    continue
                if isinstance(e, dict):
                    entries.append(e)
            out = [ln for e in entries for ln in lines_of(e)]
            if first:
                out, first = out[-a.last:] if a.last > 0 else out, False
            for ln in out:
                print(ln, flush=True)
            if a.once:
                return 0
            if running and not Path(a.running).is_file():
                print("\n(the answer is in, or was stopped: still following, for the next one)", flush=True)
                running = False
            elif a.running and not running and Path(a.running).is_file():
                running = True
            time.sleep(0.5)
    except KeyboardInterrupt:
        return 0


if __name__ == "__main__":
    sys.exit(main())
