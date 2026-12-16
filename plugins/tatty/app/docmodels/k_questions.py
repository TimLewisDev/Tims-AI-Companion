"""Question lists (.tt/<Prefix> - Questions/<name>.md) -> the model the Questions viewer draws.

Written only by the toolbox's questions.sh: a header (Feature, For, Status, Decided
n of m) and one "## Q<n> — <title>" block per question with Ref, Context (indented
lines), Take, Options ("  - **key** — title: detail *(recommended)* *(needs a note)*"),
Decision ("<key> (<title>)" or "—"), Note and Applied ("<date>: <what>" or "—").
They are the real record of what the engineer chose (open questions carried or
answered, constraints, every validation verdict), and live hidden under .tt today.

docmodels passes {list name: path}; the model is {lists: {name: list}, order: [..]}.
"""
import re
from . import mdlib

KINDS = ["Questions"]


def parse(path, name):
    text = mdlib.read(path)
    lines = text.split("\n")
    title = next((l[2:].strip() for l in lines if l.startswith("# ")), name)
    head = mdlib.heading_blocks(lines, 2)[0][1]
    f = mdlib.fields(head)
    qs = []
    for h, body in mdlib.heading_blocks(lines, 2):
        m = re.match(r"^(Q\d+)\s+[—–-]+\s+(.*)$", h or "")
        if not m:
            continue
        fields, options, last = {}, [], None
        for l in body:
            om = re.match(r"^\s+[-*]\s+\*\*([^*]+)\*\*\s+[—–-]\s+(.*)$", l)
            if om:
                rest = om.group(2)
                rec, note = "*(recommended)*" in rest, "*(needs a note)*" in rest
                rest = rest.replace("*(recommended)*", "").replace("*(needs a note)*", "").strip()
                t, _, d = rest.partition(": ")
                options.append({"key": om.group(1).strip(), "title": mdlib.links(t.strip()), "detail": mdlib.links(d.strip()),
                                "recommended": rec, "needsNote": note})
                last = None
                continue
            fm = re.match(r"^[-*]\s+\*\*([^*]+?):\*\*\s*(.*)$", l)
            if fm:
                last = fm.group(1).strip().lower()
                fields[last] = fm.group(2).strip()
                continue
            if last and re.match(r"^\s{2,}\S", l):
                fields[last] = (fields[last] + "\n" + l.strip()).strip()
        dec = fields.get("decision", "—")
        dm = re.match(r"^(\S+)(?:\s+\((.*)\))?$", dec)
        app = fields.get("applied", "—")
        am = re.match(r"^(\d{4}-\d\d-\d\d)(?::\s*(.*))?$", app)
        qs.append({
            "id": m.group(1), "title": mdlib.links(m.group(2)), "ref": mdlib.links(fields.get("ref", "")),
            "context": mdlib.links(fields.get("context", "")), "take": mdlib.links(fields.get("take", "")), "options": options,
            "decision": "" if dec in ("—", "-") or not dm else dm.group(1), "decisionTitle": mdlib.links(dm.group(2) or "") if dm and dec not in ("—", "-") else "",
            "note": "" if fields.get("note", "—") in ("—", "-") else mdlib.links(fields.get("note", "")),
            "applied": am.group(1) if am else "", "appliedText": mdlib.links(am.group(2) or "") if am else "",
        })
    dm = re.match(r"(\d+)\s+of\s+(\d+)", f.get("decided", ""))
    return {
        "name": name, "title": mdlib.links(re.sub(r"^[\w-]+:\s*", "", title)), "feature": f.get("feature", ""),
        "for": mdlib.links(f.get("for", "")), "status": f.get("status", ""),
        "decided": [int(dm.group(1)), int(dm.group(2))] if dm else [sum(1 for q in qs if q["decision"]), len(qs)],
        "validation": name.startswith("validation-"), "questions": qs, **mdlib.stats(text),
    }


def order_key(name):
    m = re.match(r"^validation-WU(\d+)(?:-attempt(\d+))?$", name)
    if m:
        return (1, int(m.group(1)), int(m.group(2) or 1))
    return (0, {"open-questions": 0, "constraints": 1, "design-choices": 2, "brief-check": 3}.get(name, 9), 0)


def extract(files, feat, kind):
    lists = {name: parse(path, name) for name, path in files.items()}
    order = sorted(lists, key=order_key)
    return {"lists": lists, "order": order}
