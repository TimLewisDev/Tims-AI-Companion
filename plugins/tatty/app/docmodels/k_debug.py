"""Debug Log and Debug Report -> one "case file" model, drawn by dv-debug.js.

The Log is tt-debug's working notes (.tt/<P> - Debug/debug-log.md, its headings and
table headers fixed by the template); the Report is debug-doc.sh's render of a finished
Log. Both become the same shape, so the viewer draws one case file; the Report's
"What it wasn't" table has no hypothesis IDs, so the viewer joins it to the Log's
hypotheses by their text when the feature has both.
"""
import re
from . import mdlib

KINDS = ["Debug Log", "Debug Report"]


def rows(lines, name):
    return mdlib.table_dicts(mdlib.section(lines, name))


def body(lines, name):
    return "\n".join(l for l in mdlib.section(lines, name)).strip()


def status_of(s):
    s = s or ""
    if "Root cause confirmed" in s:
        kind = "confirmed"
    elif "Unresolved" in s:
        kind = "unresolved"
    else:
        kind = "debugging"
    date = re.search(r"(?:confirmed|Unresolved)\s+(\d{4}-\d\d-\d\d)", s)
    doc = re.search(r"Documented\s+(\d{4}-\d\d-\d\d)", s)
    nxt = re.search(r"\*\*Next:\*\*\s*(.*?)(?:\s+·\s+Documented|$)", s)
    return {"kind": kind, "date": date.group(1) if date else "", "documented": doc.group(1) if doc else "",
            "next": nxt.group(1).strip() if nxt else ""}


def experiments(lines, name):
    return [{"n": r.get("#", ""), "what": mdlib.links(r.get("what was tried", "")), "who": r.get("who", ""),
             "result": mdlib.links(r.get("result", "")), "points": mdlib.links(r.get("points to", ""))} for r in rows(lines, name)]


def temps(lines):
    return [{"path": r.get("path", ""), "what": mdlib.links(r.get("what", "")), "removed": r.get("removed", "")} for r in rows(lines, "Temporary edits")]


def short_lines(lines):
    out = [l.strip() for l in mdlib.section(lines, "In short") if l.strip()]
    return [re.sub(r"^[-*]\s+", "", l) for l in out]


def extract(path, feat, kind):
    text = mdlib.read(path)
    lines = text.split("\n")
    title = next((l[2:].strip() for l in lines if l.startswith("# ")), "")
    title = re.sub(r"^Debug (Log|Report):\s*", "", title)
    # the header bullets: "- **Expected:** x · **Actual:** y" is split by mdlib.fields
    head = mdlib.fields([l for l in lines if l.startswith("- **")][:12])
    model = {"title": title, "kind": kind, **mdlib.stats(text)}
    if kind == "Debug Log":
        st = status_of(next((l for l in lines if l.startswith("- **Status:**")), ""))
        model.update({
            "symptom": mdlib.links(head.get("symptom", "")).strip('"'),
            "expected": mdlib.links(head.get("expected", "")), "actual": mdlib.links(head.get("actual", "")),
            "reproduction": mdlib.links(head.get("reproduction", "")), "since": mdlib.links(head.get("since / last good", "")),
            "target": mdlib.links(head.get("target", "")), "repo": mdlib.links(head.get("repo", "")),
            "status": st,
            "short": short_lines(lines), "draft": "(draft)" in " ".join(short_lines(lines)),
            "hypotheses": [{"id": r.get("id", ""), "text": mdlib.links(r.get("hypothesis", "")), "status": r.get("status", ""),
                            "for": mdlib.links(r.get("for", "")), "against": mdlib.links(r.get("against", "")),
                            "next": mdlib.links(r.get("next test", ""))} for r in rows(lines, "Hypotheses") if r.get("id")],
            "observations": [mdlib.links(b) for b in mdlib.bullets(mdlib.section(lines, "Observations"))],
            "experiments": experiments(lines, "Experiments"),
            "temps": temps(lines),
            "rootCause": mdlib.links(body(lines, "Root cause")),
            "fix": mdlib.links(body(lines, "Fix direction")),
            "open": [mdlib.links(b) for b in mdlib.bullets(mdlib.section(lines, "Open questions"))],
        })
    else:
        st_line = next((l for l in lines if l.startswith("- **Status:**")), "")
        written = re.search(r"Written\s+(\d{4}-\d\d-\d\d)", st_line)
        outcome = re.search(r"\*\*Outcome:\*\*\s*(.*)$", st_line)
        prob = mdlib.fields(mdlib.section(lines, "The problem"))
        stands = rows(lines, "Where it stands")
        model.update({
            "symptom": mdlib.links(prob.get("symptom", "")).strip('"'),
            "expected": mdlib.links(prob.get("expected", "")), "actual": mdlib.links(prob.get("actual", "")),
            "reproduction": mdlib.links(prob.get("reproduction", "")), "since": mdlib.links(prob.get("since / last good", "")),
            "target": mdlib.links(head.get("read at", "")), "log": head.get("debug log", ""),
            "status": {"kind": "confirmed" if outcome and "Root cause" in outcome.group(1) else "unresolved",
                       "date": written.group(1) if written else "", "documented": written.group(1) if written else "", "next": ""},
            "outcome": outcome.group(1).strip() if outcome else "",
            "short": short_lines(lines), "draft": False,
            "rootCause": mdlib.links(body(lines, "Root cause")),
            "standing": [{"text": mdlib.links(r.get("hypothesis", "")), "status": r.get("status", ""), "for": mdlib.links(r.get("evidence for", ""))} for r in stands],
            "experiments": experiments(lines, "What was tried"),
            "wasnt": [{"text": mdlib.links(r.get("hypothesis", "")), "why": mdlib.links(r.get("why not", ""))} for r in rows(lines, "What it wasn't")],
            "observations": [mdlib.links(b) for b in mdlib.bullets(mdlib.section(lines, "Evidence"))],
            "fix": mdlib.links(body(lines, "Fix direction")),
            "open": [mdlib.links(b) for b in mdlib.bullets(mdlib.section(lines, "Open questions"))],
            "temps": temps(lines), "tempsNone": "None were made." in body(lines, "Temporary edits"),
        })
    return model
