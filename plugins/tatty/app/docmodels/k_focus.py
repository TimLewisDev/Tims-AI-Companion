"""Focus Log (.tt/<Prefix> - Familiarisation/focus-log.md) -> the model the Focus Log viewer draws.

The log is the exploration's working notes: a header, the focus statement, (lite) the
change facts, and one ### block per topic with Interest, Shown (one or more lines, each
heavy with path:line), Engineer, Open questions and Research. A topic may carry several
"Shown" and "Open questions" lines (a map, then each turn's trace), so its bullets are
kept as an ordered list of [label, text] rather than a dict.
"""
import re
from . import mdlib

KINDS = ["Focus Log"]


def bullets_kv(lines):
    """[[label, text]] for "- **Label:** text" bullets, continuation lines joined."""
    out = []
    for l in lines:
        m = re.match(r"^\s*[-*]\s+\*\*([^*]+?):\*\*\s*(.*)$", l)
        if m:
            out.append([m.group(1).strip(), m.group(2).strip()])
        elif out and re.match(r"^\s{2,}\S", l):
            out[-1][1] += " " + l.strip()
    return out


def extract(path, feat, kind):
    text = mdlib.read(path)
    lines = text.split("\n")
    title = next((l[2:].strip() for l in lines if l.startswith("# ")), "")
    title = re.sub(r"^Focus Log:\s*", "", title)
    head = mdlib.heading_blocks(lines, 2)[0][1]
    f = mdlib.fields(head)
    status = f.get("status", "")
    sm = re.match(r"^(Exploring|Focus confirmed|Documented)\s*([\d-]*)", status)
    focus = " ".join(mdlib.paragraphs(mdlib.section(lines, "Focus statement")))
    cm = re.match(r"^\((draft|confirmed[^)]*)\)\s*(.*)$", focus)
    confirmed = ""
    if cm:
        confirmed, focus = cm.group(1), cm.group(2)
    topics = []
    for h, body in mdlib.heading_blocks(mdlib.section(lines, "Topics"), 3):
        if not h:
            continue
        kv = bullets_kv(body)
        get = lambda name: [mdlib.links(t) for k, t in kv if k.lower().startswith(name)]
        interest = (get("interest") or ["Unrated"])[0].split(" ")[0]
        topics.append({
            "title": mdlib.links(h), "interest": interest,
            "engineer": [t for t in get("engineer") if t.lower() not in ("none yet", "none")],
            "questions": [t for t in get("open questions") if t.lower() not in ("none", "none yet")],
            "shown": [[k, mdlib.links(t)] for k, t in kv if k.lower().startswith("shown")],
            "research": [t.strip("`") for k, t in kv if k.lower().startswith("research")],
        })
    change = [[k, mdlib.links(v)] for k, v in bullets_kv(mdlib.section(lines, "Change facts"))]
    return {
        "title": mdlib.links(title), "seed": f.get("seed", ""), "purpose": mdlib.links(f.get("purpose", "")),
        "base": mdlib.links(f.get("base", "")), "repo": mdlib.links(f.get("repo", "")), "mode": f.get("mode", ""), "pace": f.get("pace", ""),
        "status": status, "state": sm.group(1) if sm else status.split(" ")[0], "stateDate": sm.group(2) if sm else "",
        "documented": mdlib.links(status.split(":", 1)[1].strip()) if status.startswith("Documented") and ":" in status else "",
        "focus": mdlib.links(focus), "confirmed": confirmed, "change": change, "topics": topics,
        **mdlib.stats(text),
    }
