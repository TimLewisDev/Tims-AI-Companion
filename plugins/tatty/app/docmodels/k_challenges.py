"""Challenges -> the model dv-decisions.js draws.

Each challenge keeps what a person reads (its one-line heading, severity, outcome, the
question put to the engineer and the resolution, with the IDs it changed) whole; the
adversary's working (assumption attacked, why it may be wrong, evidence, the planner's take)
is cut to its first words except for a few (FULL).

Links are routed by ID, never by anchor: real Challenges documents hold stale anchors
(headings renamed after the link was written). In the Familiarisation stage a "§6" means the
Familiarisation's section 6, not the plan's step 6, although the documents link it to the
plan; those are rewritten as links to the Familiarisation's own heading.
"""
import os
import re
from . import mdlib
from .k_plan import ranges

KINDS = ["Challenges"]
FULL = mdlib.ALL


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def fam_sections(feat):
    """{"6": anchor} for the Familiarisation's "### 6. title" headings."""
    p = feat["docs"].get("Familiarisation")
    if not p or not os.path.exists(p):
        return {}
    out = {}
    for l in mdlib.read(p).split("\n"):
        m = re.match(r"^###\s+(\d+[a-z]?)\.\s+(.*)$", l)
        if m:
            out[m.group(1)] = slug(f"{m.group(1)}. {m.group(2)}")
    return out


def fam_links(text, fam):
    def fix(m):
        n = m.group(2)
        return f"[[Familiarisation#{fam[n]}|Familiarisation §{n}]]" if n in fam else f"Familiarisation §{n}"
    return re.sub(r"\[(§(\d+[a-z]?))\]\(<?[^)>]*Comprehensive(?:%20| )Tech(?:%20| )Plan[^)>]*>?\)", fix, text)


def _extract(path, feat, kind):
    text = mdlib.read(path)
    lines = text.split("\n")
    title = next((l[2:].strip() for l in lines if l.startswith("# ")), "")
    fam = fam_sections(feat)
    stages = []
    for h, body in mdlib.heading_blocks(lines, 2):
        m = re.match(r"^(.+?)\s+[—–-]+\s+challenged\s+(\S+)(?:\s+@\s+`?([0-9a-f]+)`?)?", h or "")
        if not m:
            continue
        name = m.group(1)
        if name.lower().startswith("familiarisation"):
            body = [fam_links(l, fam) for l in body]
        lead = " ".join(l.strip() for l in mdlib.heading_blocks(body, 3)[0][1] if l.strip())
        found = re.search(r"\*\*Found:\*\*\s*(\d+ blocking, \d+ significant, \d+ minor)", lead)
        items = []
        for h3, b3 in mdlib.heading_blocks(body, 3):
            c = re.match(r"^(CH(\d+))\s+[—–-]+\s+(.*)$", h3 or "")
            if not c:
                continue
            f = mdlib.fields(b3)
            take = f.get("take", "")
            rec = (re.match(r"^\*Recommend (\w+)\.\*\s*(.*)$", take) or [None, "", take])
            res = mdlib.links(f.get("resolution", ""))
            rdate = (re.match(r"^(\d{4}-\d\d-\d\d):\s*(.*)$", res) or [None, "", res])
            outcome = f.get("outcome", "").split(" ")[0]
            full = c.group(1) in FULL
            cutf = (lambda s, n: mdlib.links(s) if full else mdlib.short(mdlib.links(s), n))
            items.append({
                "id": c.group(1), "n": int(c.group(2)), "title": mdlib.links(c.group(3)),
                "severity": f.get("severity", "").split(" ")[0].lower(), "target": mdlib.links(f.get("target", "")),
                "question": mdlib.links(f.get("question for the engineer", "")),
                "assumption": cutf(f.get("assumption attacked", ""), 260), "why": cutf(f.get("why it may be wrong", ""), 260),
                "evidence": cutf(f.get("evidence", ""), 160), "recommend": rec[1].lower(), "take": cutf(rec[2], 220),
                "outcome": outcome, "resolution": rdate[2] if rdate[2] not in ("—", "-") else "", "resolved": rdate[1],
                "toApply": res.startswith("To apply"),
                "changed": [x for x in mdlib.ids_in(res) if not x.startswith("§") or not name.lower().startswith("familiarisation")],
                "full": full,
            })
        stages.append({"name": name, "date": m.group(2), "sha": m.group(3) or "", "found": found.group(1).strip() if found else "",
                       "items": items})
    return {"title": title, "stages": stages, **mdlib.stats(text)}


def extract(*args):
    return ranges(_extract(*args))
