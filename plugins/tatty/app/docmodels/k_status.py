"""Task Status -> the model the Task Status viewer draws, and the boards other viewers
read for a task's or unit's state (dv-kit.js statusOf reads model.board).

Contract other viewers rely on (keep these keys):
  state, progress {units: [done, total], tasks: [done, total]}, currentUnit, currentTask, next,
  board {units: {WU1: {status, notes, outcome, tasks, validatedBy}}, tasks: {T01: {status, notes, title,
  executor, unit, dependsOn}}, order: {units: [..], tasks: [..]}}

The rest is the Task Status viewer's: risks (one per bullet, with the IDs and date in
their trailing brackets), resume (the Resume Here lines), attempts per unit (each check's
number, text, who, result, the person-readable note and, kept apart, the command the
check ran), decisions, changes (Breakdown Changes, with who approved each kind), plan
answers, the Step Log entries and Identified Improvements. Text is cut short where it is
only ever shown folded (the step log's summaries and file lists, the check commands).
"""
import re
from . import mdlib

KINDS = ["Task Status"]
FULL = mdlib.ALL  # Step Log entries are kept whole
WHO = r"Agent \+ Engineer|Agent|Engineer"
CHECK = re.compile(r"^\s+- Check (\d+[a-z]?) \((.*)\) \[(" + WHO + r")\]:\s*(passed|failed|pending|blocked|waived)\.?\s*(.*)$", re.I)


def top_sections(lines):
    """{level-1 heading lower: [lines]}; the Task Status uses level-1 headings."""
    out, cur, fence = {}, None, False
    for l in lines:
        if l.startswith("```"):
            fence = not fence
        if not fence and l.startswith("# "):
            cur = l[2:].strip().lower()
            out[cur] = []
            continue
        if cur is not None:
            out[cur].append(l)
    return out


def counts(s):
    m = re.findall(r"(\d+)\s+of\s+(\d+)", s or "")
    return [[int(a), int(b)] for a, b in m]


def risks(status_lines):
    """The "- Outstanding Risks:" sub-bullets: text, the IDs and the date in its last brackets."""
    out, on = [], False
    for l in status_lines:
        if re.match(r"^- Outstanding Risks:", l):
            on = True
            rest = l.split(":", 1)[1].strip()
            if rest and rest.lower() not in ("none", "—", "-"):
                out.append(rest)
            continue
        if on and re.match(r"^\s+- ", l):
            out.append(l.strip()[2:])
        elif on and re.match(r"^\s{3,}\S", l) and out:
            out[-1] += " " + l.strip()
        elif on and l.startswith("- "):
            on = False
    items = []
    for i, t in enumerate(out):
        m = re.search(r"\(([^()]*\d{4}-\d\d-\d\d[^()]*)\)\s*$", t)
        tail = m.group(1) if m else ""
        dates = re.findall(r"\d{4}-\d\d-\d\d", tail)
        items.append({"n": i + 1, "text": mdlib.links(t[:m.start()].strip() if m else t), "ids": mdlib.ids_in(tail),
                      "date": dates[-1] if dates else ""})
    return items


def split_evidence(ev):
    """A check's evidence -> (what a person reads, the command it ran, the result line, the output excerpt).
    Shapes seen: "`cmd` → exit 1; N line(s): out (log: check-n.log)[; note]", "`cmd` → timed out after
    600s (log: …)", "agent part passed: `cmd` …", and a person's own words with no command."""
    ev = ev or ""
    m = re.match(r"^(?:agent part (?:passed|failed):\s*)?`([^`]+)`\s*(.*)$", ev)
    if not m:
        return mdlib.short(ev, 500), "", "", ""
    cmd, rest = m.group(1), m.group(2)
    result = ""
    r = re.match(r"^→\s*([^;(]*?)\s*(?:;\s*|(?=\(log:)|$)(.*)$", rest)
    if r:
        result, rest = r.group(1).strip(), r.group(2)
    parts = re.split(r"\(log: [^)]*\)[;.]?\s*", rest, maxsplit=1)
    output = parts[0].strip().rstrip(";")
    note = parts[1].strip() if len(parts) > 1 else ""
    return mdlib.short(note, 400), mdlib.short(cmd, 240), result, mdlib.short(output, 200)


def attempts(lines):
    out = {}
    for h, body in mdlib.heading_blocks(lines, 2):
        m = re.match(r"^(WU\d+[a-z]?)\s+[—–-]+\s+(.*)$", h or "")
        if not m:
            continue
        unit = []
        for h3, b3 in mdlib.heading_blocks(body, 3):
            a = re.match(r"^Attempt (\d+)", h3 or "")
            if not a:
                continue
            run = next((l.split(":", 1)[1].strip() for l in b3 if l.startswith("- Run:")), "")
            outcome = next((l.split(":", 1)[1].strip() for l in b3 if l.startswith("- Outcome:")), "")
            checks = []
            for l in b3:
                c = CHECK.match(l)
                if c:
                    note, cmd, exit_, output = split_evidence(c.group(5))
                    text = c.group(2)
                    checks.append({"n": c.group(1), "text": mdlib.links(text), "who": c.group(3), "result": c.group(4).lower(),
                                   "note": mdlib.links(note), "cmd": cmd, "exit": exit_, "output": output,
                                   "acceptance": re.findall(r"\((A\d+)\)", text)})
            when = re.match(r"^(\d{4}-\d\d-\d\d(?: \d\d:\d\d)?)\s*(?:\((.*)\))?", run)
            unit.append({"n": int(a.group(1)), "run": when.group(1) if when else run, "why": mdlib.links(when.group(2) or "") if when else "",
                         "outcome": outcome, "checks": checks})
        out[m.group(1)] = {"name": mdlib.links(m.group(2)), "attempts": unit}
    return out


def step_log(lines):
    out = {}
    for h, body in mdlib.heading_blocks(lines, 2):
        m = re.match(r"^(T\d+[a-z]?)\s+[—–-]+\s+(.*)$", h or "")
        if not m:
            continue
        f, cur, sub = {}, None, {}
        for l in body:
            k = re.match(r"^- ([A-Z][\w /]+):\s*(.*)$", l)
            if k:
                cur = k.group(1).lower()
                f[cur] = k.group(2).strip()
                sub[cur] = []
                continue
            if cur and re.match(r"^\s+- ", l):
                sub[cur].append(l.strip()[2:])
            elif cur and l.strip() and sub.get(cur):
                sub[cur][-1] += " " + l.strip()
            elif cur and l.strip():
                f[cur] += " " + l.strip()
        files = []
        for x in sub.get("files modified", []):
            fm = re.match(r"^(new|change|create|delete|changed)\s+`([^`]+)`:?\s*(.*)$", x)
            if fm:
                files.append({"op": fm.group(1), "path": fm.group(2), "why": mdlib.short(mdlib.links(fm.group(3)), 140)})
        summary = f.get("summary", "") or " ".join(sub.get("summary", []))
        if sub.get("summary") and f.get("summary"):
            summary = f["summary"] + " " + " ".join(sub["summary"])
        concerns = sub.get("follow-up concerns", [])
        if not concerns and f.get("follow-up concerns", "").strip().lower() not in ("", "none", "none."):
            concerns = [f["follow-up concerns"]]
        full = m.group(1) in FULL
        out[m.group(1)] = {
            "title": mdlib.links(m.group(2)), "status": f.get("status", ""), "full": full,
            "first": mdlib.first_sentence(mdlib.without_refs(mdlib.links(summary)), 240),
            "summary": mdlib.short(mdlib.links(summary), 900) if full else "",
            "files": files[:12] if full else [{"op": x["op"], "path": x["path"], "why": ""} for x in files[:6]],
            "filesCount": len(files) or len(sub.get("files modified", [])),
            "filesNote": mdlib.short(mdlib.links(f.get("files modified", "")), 200) if not files else "",
            "validation": mdlib.links(f.get("validation", "")),
            "toValidate": ([mdlib.short(mdlib.links(x), 260) for x in sub.get("to validate", [])[:5]] or ([mdlib.short(mdlib.links(f["to validate"]), 300)] if f.get("to validate") else [])) if full else [],
            "concerns": [mdlib.short(mdlib.links(x), 260 if full else 160) for x in concerns[:4 if full else 1]], "concernCount": len(concerns),
        }
    return out


def improvements(lines):
    out = []
    for h, body in mdlib.heading_blocks(lines, 2):
        if h and h.lower().startswith("improvement"):
            f = mdlib.fields(body)
            out.append({"title": h, "description": mdlib.links(f.get("description", "")), "benefits": mdlib.links(f.get("benefits", "")),
                        "risks": mdlib.links(f.get("risks/tradeoffs", "")), "why": mdlib.links(f.get("why high impact", ""))})
    return out


def approver(s):
    v = (s or "").lower()
    if "engineer" in v:
        return "you"
    if "no approval" in v or "reference fix" in v:
        return "bookkeeping"
    if "orchestrator" in v or "agent" in v:
        return "agent"
    return v or ""


def extract(path, feat, kind):
    text = mdlib.read(path)
    lines = text.split("\n")
    secs = top_sections(lines)
    head = mdlib.fields(secs.get("status", []))
    prog = counts(head.get("progress", ""))
    units, tasks = {}, {}
    uorder, torder = [], []
    for r in mdlib.table_dicts(secs.get("work unit board", [])):
        if not r.get("id"):
            continue
        units[r["id"]] = {"status": r.get("status", ""), "notes": mdlib.links(r.get("notes", "")), "outcome": mdlib.links(r.get("outcome", "")),
                          "tasks": mdlib.ids_in(r.get("tasks", "")), "validatedBy": r.get("validated by", "")}
        uorder.append(r["id"])
    for r in mdlib.table_dicts(secs.get("task board", [])):
        if not r.get("id"):
            continue
        tasks[r["id"]] = {"status": r.get("status", ""), "notes": mdlib.links(r.get("notes", "")), "title": mdlib.links(r.get("task", "")),
                          "executor": r.get("executor", ""), "unit": r.get("work unit", ""), "dependsOn": mdlib.ids_in(r.get("depends on", ""))}
        torder.append(r["id"])
    brief = re.search(r"Brief read:\s*revision\s*(\d+)", text[:3000])
    resume = {}
    for l in secs.get("resume here", []):
        m = re.match(r"^(\d+)\.\s+(.*)$", l)
        if m:
            k = {"1": "read", "2": "reconcile", "3": "waiting", "4": "next"}.get(m.group(1), m.group(1))
            resume[k] = mdlib.links(re.sub(r"^(Reconcile|Waiting on the engineer|Next action):\s*", "", m.group(2)))
    decisions = [{"id": r.get("#", ""), "decision": mdlib.links(r.get("decision", "")), "resolution": mdlib.links(r.get("resolution", "")),
                  "ids": mdlib.ids_in(r.get("tasks / units", "")), "date": r.get("date", "")}
                 for r in mdlib.table_dicts(secs.get("decisions taken", [])) if r.get("#") or r.get("decision")]
    changes = [{"date": r.get("date", ""), "ids": mdlib.ids_in(r.get("tasks / units", "")), "what": mdlib.links(r.get("tasks / units", "")),
                "change": mdlib.links(r.get("change", "")), "why": mdlib.links(r.get("why", "")), "by": r.get("approved by", ""),
                "who": approver(r.get("approved by", ""))}
               for r in mdlib.table_dicts(secs.get("breakdown changes", [])) if r.get("change")]
    answers = [{"unit": r.get("unit", ""), "revision": r.get("revision", ""), "answer": r.get("answer", ""), "date": r.get("date", "")}
               for r in mdlib.table_dicts(secs.get("plan answers", [])) if r.get("unit")]
    return {
        "state": head.get("state", ""),
        "progress": {"units": prog[0] if len(prog) > 1 else None, "tasks": prog[-1] if prog else None},
        "currentUnit": mdlib.links(head.get("current unit", "")), "currentTask": mdlib.links(head.get("current task", "")),
        "next": mdlib.links(head.get("next", "")), "updated": head.get("last updated", ""), "branch": mdlib.links(head.get("branch", "")),
        "blocking": mdlib.links(head.get("blocking decisions", "")),
        "briefRead": brief.group(1) if brief else "",
        "board": {"units": units, "tasks": tasks, "order": {"units": uorder, "tasks": torder}},
        "risks": risks(secs.get("status", [])),
        "resume": resume,
        "validation": attempts(secs.get("work unit validation", [])),
        "decisions": decisions, "changes": changes, "answers": answers,
        "steps": step_log(secs.get("step log", [])),
        "improvements": improvements(secs.get("identified improvements", [])),
        "documents": mdlib.links(" ".join(l for l in secs.get("resume here", []) if l.startswith("**Documents:**"))),
        **mdlib.stats(text),
    }
