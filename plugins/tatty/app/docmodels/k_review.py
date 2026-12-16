"""Review Suggestions -> the model the Review Suggestions viewer draws.

Written only by Tatty's reviewdoc.py: a header (Repository, Branch, Base, Reviewed,
Report, Status, Decided), a regenerated At a glance table (ignored here), and one
"## RS<nn> — <summary>" block per suggestion with Severity, Dimension, Where, Finding
(indented), Options ("  - **A** — title: detail *(recommended)*"), Decision, Note and
Result. The summary headings are whole sentences (up to ~200 characters), so the model
splits each into a short title and the rest.
"""
import re
from . import mdlib

KINDS = ["Review Suggestions"]
SPLIT = re.compile(r",\s+(?=(?:so|which|because|but|and the|while|leaving|making|so that)\b)|;\s+|\s+[—–]\s+|:\s+(?=[a-z])")


def split_summary(s):
    s = s.strip()
    m = SPLIT.search(s)
    if m and 25 <= m.start() <= 120:
        return s[:m.start()].rstrip(".") , s[m.end():].strip()
    if len(s) <= 110:
        return s.rstrip("."), ""
    cut = s.rfind(" ", 0, 100)
    return s[:cut] + "…", "…" + s[cut + 1:]


def item(id_, summary, body):
    fields, options, last = {}, [], None
    for l in body:
        om = re.match(r"^\s+[-*]\s+\*\*([A-Za-z0-9])\*\*\s+[—–-]\s+(.*)$", l)
        if om:
            rest = om.group(2)
            rec = "*(recommended)*" in rest
            rest = rest.replace("*(recommended)*", "").strip()
            t, _, d = rest.partition(": ")
            options.append({"key": om.group(1), "title": mdlib.links(t.strip()), "detail": mdlib.links(d.strip()), "recommended": rec})
            last = None
            continue
        fm = re.match(r"^[-*]\s+\*\*([^*]+?):\*\*\s*(.*)$", l)
        if fm:
            last = fm.group(1).strip().lower()
            fields[last] = fm.group(2).strip()
            continue
        if last and re.match(r"^\s{2,}\S", l):
            fields[last] = (fields[last] + "\n" + l.strip()).strip()
    decision = fields.get("decision", "—")
    result = fields.get("result", "—")
    rm = re.match(r"^(Applied|Skipped|Blocked)\b:?\s*(.*)$", result, re.S)
    short, rest = split_summary(mdlib.links(summary))
    return {
        "id": id_, "summary": mdlib.links(summary), "short": short, "rest": rest,
        "severity": fields.get("severity", "").lower(), "dimension": fields.get("dimension", ""),
        "where": fields.get("where", ""), "finding": mdlib.links(fields.get("finding", "").replace("\n", " ")),
        "options": options, "decision": "" if decision in ("—", "-") else decision.strip(),
        "note": "" if fields.get("note", "—") in ("—", "-") else mdlib.links(fields.get("note", "")),
        "result": rm.group(1) if rm else ("" if result in ("—", "-") else result),
        "resultText": mdlib.links(rm.group(2).replace("\n", " ")) if rm else "",
    }


def extract(path, feat, kind):
    text = mdlib.read(path)
    lines = text.split("\n")
    head = mdlib.heading_blocks(lines, 2)[0][1]
    f = mdlib.fields(head)
    items = []
    for h, body in mdlib.heading_blocks(lines, 2):
        m = re.match(r"^(RS\d+)\s+[—–-]+\s+(.*)$", h or "")
        if m:
            items.append(item(m.group(1), m.group(2), body))
    dm = re.match(r"(\d+)\s+of\s+(\d+)", f.get("decided", ""))
    return {
        "title": next((l[2:].strip() for l in lines if l.startswith("# ")), ""),
        "repository": f.get("repository", ""), "branch": f.get("branch", ""), "base": f.get("base", ""),
        "reviewed": f.get("reviewed", ""), "report": f.get("report", ""), "status": f.get("status", ""),
        "decided": [int(dm.group(1)), int(dm.group(2))] if dm else None,
        "items": items, **mdlib.stats(text),
    }
