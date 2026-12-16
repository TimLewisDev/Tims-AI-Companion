"""Tech Proposals -> the model dv-decisions.js draws.

Both layouts proposals.sh writes are read: the full one (a "### Option X — title" section per
option) and the compact one (only the "Options at a glance" table). The table is the source
of the options either way: its header cells "A: title (Recommended) (Chosen)" and its rows
"In one line", "Main benefit", "Main risk", "Effort / churn", "Fits the codebase".
A question that reopens another ("Reopens P5 because …: <question>") is split into the
question, the proposal it reopens and why, so the viewer can draw the chain.
Who decided is kept only as "the engineer" (the documents name the person).
"""
import re
from . import mdlib
from .k_plan import ranges

KINDS = ["Tech Proposals"]
FULL = mdlib.ALL
ROWS = {"in one line": "line", "main benefit": "benefit", "main risk": "risk", "effort / churn": "effort", "fits the codebase": "fits"}


def options(body):
    sec = mdlib.section(body, "Options at a glance", 3)
    ts = mdlib.tables(sec)
    if not ts:
        return []
    t = ts[0]
    opts = []
    for j, h in enumerate(t["head"]):
        m = re.match(r"^([A-Z]):\s*(.*)$", h.strip())
        if not m:
            continue
        name = m.group(2)
        opts.append({"key": m.group(1), "col": j, "title": mdlib.links(re.sub(r"\s*\((Recommended|Chosen)\)", "", name).strip()),
                     "recommended": "(Recommended)" in name, "chosen": "(Chosen)" in name})
    for r in t["rows"]:
        label = re.sub(r"\*", "", r[0]).strip().lower() if r else ""
        key = ROWS.get(label)
        if not key:
            continue
        for o in opts:
            o[key] = mdlib.links(r[o["col"]]) if o["col"] < len(r) else ""
    for o in opts:
        o.pop("col")
    return opts


def option_detail(body):
    """{key: [markdown lines]} for the full layout's "### Option X — " sections."""
    out = {}
    for h, b in mdlib.heading_blocks(body, 3):
        m = re.match(r"^Option ([A-Z])\s+[—–-]+", h or "")
        if m:
            out[m.group(1)] = [mdlib.links(l) for l in b if l.strip()][:40]
    return out


def decision(body):
    sec = mdlib.section(body, "Decision", 3)
    f = mdlib.fields(sec)
    chosen = f.get("chosen", "")
    applied_for_now = mdlib.labelled(sec, "Applied for now")
    key = (re.match(r"^Option ([A-Z])", chosen) or re.match(r"^Option ([A-Z])", applied_for_now) or [None, ""])[1]
    when = f.get("by / when", "")
    date = (re.search(r"\d{4}-\d\d-\d\d", when) or [""])[0]
    return {"chosen": mdlib.links(chosen), "key": key, "other": chosen.startswith("Other"), "by": "the engineer" if when else "",
            "when": date, "why": mdlib.links(f.get("why", "")), "notChosen": mdlib.links(f.get("not chosen", "")),
            "applied": f.get("applied", ""), "asked": f.get("asked", ""), "appliedForNow": mdlib.links(applied_for_now)}


def _extract(path, feat, kind):
    text = mdlib.read(path)
    lines = text.split("\n")
    title = next((l[2:].strip() for l in lines if l.startswith("# ")), "")
    head = mdlib.fields(mdlib.heading_blocks(lines, 2)[0][1])
    out = []
    for h, body in mdlib.heading_blocks(lines, 2):
        m = re.match(r"^(P\d+)\s+[—–-]+\s+(.*)$", h or "")
        if not m:
            continue
        pid, q = m.group(1), m.group(2)
        reopens = re.match(r"^Reopens (P\d+)(?: for ([^:]*?))?(?: because (.*?))?:\s*(.*)$", q)
        kv = mdlib.kv_table(body)
        st = kv.get("status", "")
        status = ("Superseded" if st.startswith("Superseded") else "Default applied" if st.startswith("Default") else
                  "Decided" if st.startswith("Decided") else "Open" if st.startswith("Open") else st)
        opts = options(body)
        dec = decision(body)
        rec = next((o["key"] for o in opts if o["recommended"]), "")
        chosen = dec["key"] or next((o["key"] for o in opts if o["chosen"]), "")
        for o in opts:
            o["chosen"] = o["key"] == chosen
        detail = option_detail(body)
        full = pid in FULL
        context = mdlib.links(" ".join(mdlib.paragraphs(mdlib.section(body, "The question", 3))))
        recommendation = mdlib.links(" ".join(mdlib.paragraphs(mdlib.section(body, "Recommendation", 3))))
        out.append({
            "id": pid, "question": mdlib.links(reopens.group(4) if reopens else q),
            "reopens": {"id": reopens.group(1), "why": mdlib.links(reopens.group(3) or reopens.group(2) or "")} if reopens else None,
            "status": status, "date": (re.search(r"\d{4}-\d\d-\d\d", st) or [""])[0],
            "supersededBy": (re.search(r"Superseded by (P\d+)", st) or [None, ""])[1],
            "type": kv.get("type", ""), "decides": mdlib.ids_in(mdlib.links(kv.get("decides", ""))),
            "context": context if full else mdlib.short(context, 900),
            "options": opts, "detail": detail if full else {}, "layout": "full" if detail else "compact",
            "recommendation": recommendation if full else mdlib.short(recommendation, 500),
            "recommended": rec, "chosenKey": chosen, "decision": dec,
            "differs": bool(chosen and rec and chosen != rec) or dec["other"],
        })
    return {"title": title, "updated": head.get("last updated", ""), "items": out, **mdlib.stats(text)}


def extract(*args):
    return ranges(_extract(*args))
