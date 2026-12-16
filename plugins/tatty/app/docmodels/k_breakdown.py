"""Task Breakdown -> the model the Task Breakdown viewer draws.

parse_units() / parse_card() are shared with the Lite Brief extractor: a brief's work
unit and task cards have the same shape as the breakdown's.

Agent-only parts (Read first, Steps, Not in this task, the checks block) are kept
whole; the viewer folds them under "For the agent" until the reader asks for Everything.
"""
import re
from . import mdlib

KINDS = ["Task Breakdown"]
FULL = mdlib.ALL


def cut(items, full, cap=150):
    return items if full else [mdlib.short(x, cap) for x in items]


def parse_card(id_, title, body, full):
    kv = mdlib.kv_table(body)
    files = []
    for b in mdlib.bullets(mdlib.after_label(body, "Files")):
        m = re.match(r"^(new|change|delete|changed|create)\s+`([^`]+)`\s*:?\s*(.*)$", b.split("\n")[0])
        if m:
            files.append({"op": m.group(1), "path": m.group(2), "why": mdlib.short(mdlib.links(m.group(3)), 160)})
        elif b.strip():
            files.append({"op": "", "path": "", "why": mdlib.short(mdlib.links(b), 160)})
    read_first = [mdlib.links(b) for b in mdlib.bullets(mdlib.after_label(body, "Read first"))]
    steps = [mdlib.links(b) for b in mdlib.bullets(mdlib.after_label(body, "Steps"))]
    not_in = [mdlib.links(b) for b in mdlib.bullets(mdlib.after_label(body, "Not in this task"))]
    decisions = [mdlib.links(l.strip()) for l in body if "Engineer decision" in l][:3]
    text = "\n".join(body)
    return {
        "id": id_, "title": mdlib.links(title),
        "plain": mdlib.links(mdlib.labelled(body, "In plain English")),
        "goal": mdlib.links(mdlib.labelled(body, "Goal")),
        "executor": kv.get("executor", ""), "unit": kv.get("work unit", ""),
        "dependsOn": mdlib.ids_in(kv.get("depends on", "")),
        "planStep": mdlib.ids_in(mdlib.links(kv.get("plan step", ""))),
        "traces": mdlib.ids_in(mdlib.links(kv.get("traces to", ""))),
        "files": files,
        "readFirst": cut(read_first, full), "readFirstCount": len(read_first),
        "steps": cut(steps, full), "stepCount": len(steps),
        "notIn": cut(not_in, full), "validatedIn": mdlib.links(mdlib.labelled(body, "Validated in")),
        "engineerDecisions": decisions,
        "words": mdlib.words(text), "full": full,
    }


def parse_units(lines, full_set=FULL):
    """[(unit dict)] from "## WU<n> — " blocks with their "### T<nn> — " cards."""
    units = []
    for h, body in mdlib.heading_blocks(lines, 2):
        m = re.match(r"^(WU\d+[a-z]?)\s+[—–-]+\s+(.*)$", h or "")
        if not m:
            continue
        blocks = mdlib.heading_blocks(body, 3)
        own = blocks[0][1]  # the unit's own lines, before its first card
        kv = mdlib.kv_table(own)
        checks = []
        for b in mdlib.bullets(mdlib.after_label(own, "Validation")):
            first = b.split("\n")[0]
            who = re.search(r"\((Agent \+ Engineer|Agent|Engineer)\)\s*$", first)
            text = re.sub(r"\s*\((Agent \+ Engineer|Agent|Engineer)\)\s*$", "", first).replace("[ ] ", "").replace("[x] ", "")
            plan = re.findall(r"\(plan (§\d+[a-z]?)[^)]*\)", text)
            text = re.sub(r"\s*\(plan §[^)]*\)", "", text)
            checks.append({"text": mdlib.links(text), "who": who.group(1) if who else "", "plan": plan})
        how = mdlib.after_label(own, "How to validate")
        eng_steps, in_eng = [], False
        for l in how:
            if re.match(r"^- Engineer", l):
                in_eng = True
                continue
            if in_eng and re.match(r"^\s+\d+\.\s", l):
                eng_steps.append(mdlib.links(re.sub(r"^\s+\d+\.\s", "", l)))
            elif in_eng and re.match(r"^- ", l):
                in_eng = False
        agent_checks = [l for l in how if re.match(r"^\d+\s*\|", l)]
        tasks = []
        for h3, b3 in blocks[1:]:
            t = re.match(r"^(T\d+[a-z]?)\s+[—–-]+\s+(.*)$", h3 or "")
            if t:
                tasks.append(parse_card(t.group(1), t.group(2), b3, t.group(1) in full_set))
        units.append({
            "id": m.group(1), "name": mdlib.links(m.group(2)),
            "plain": mdlib.links(mdlib.labelled(own, "In plain English")),
            "why": mdlib.links(mdlib.labelled(own, "Why these tasks are validated together")),
            "validatedBy": kv.get("validated by", ""), "dependsOn": mdlib.ids_in(kv.get("depends on", "")),
            "checks": checks, "engineerSteps": eng_steps,
            "agentChecks": len(agent_checks),
            "agentCheckLines": agent_checks,
            "tasks": tasks,
        })
    return units


def extract(path, feat, kind):
    text = mdlib.read(path)
    lines = text.split("\n")
    head = mdlib.heading_blocks(lines, 2)[0][1]
    hf = mdlib.fields(head)
    title = next((l[2:].strip() for l in lines if l.startswith("# ")), "")
    wu_rows = mdlib.table_dicts(mdlib.section(lines, "Work Units"))
    map_rows = mdlib.table_dicts(mdlib.section(lines, "Task Map"))
    units = parse_units(lines)
    outcome = {r.get("id"): r for r in wu_rows}
    for u in units:
        r = outcome.get(u["id"], {})
        u["outcome"] = mdlib.links(next((v for k, v in r.items() if k.startswith("after")), ""))
    task_rows = [{"id": r.get("id", ""), "title": mdlib.links(r.get("task", "")), "executor": r.get("executor", ""),
                  "unit": r.get("work unit", ""), "dependsOn": mdlib.ids_in(r.get("depends on", "")),
                  "planStep": mdlib.ids_in(r.get("plan step", "")), "traces": mdlib.ids_in(r.get("traces to", ""))}
                 for r in map_rows]
    pvn = mdlib.section(lines, "Plan Verification Notes")
    notes = {}
    for h, body in mdlib.heading_blocks(pvn, 3):
        if not h:
            continue
        key = ("decisions" if h.lower().startswith("engineer decisions") else "corrections" if h.lower().startswith("corrections")
               else "ordering" if h.lower().startswith("ordering") else "open" if h.lower().startswith("open items") else None)
        if not key:
            continue
        if key in ("decisions", "corrections"):
            notes[key] = [{"ref": mdlib.links(r.get("plan reference", "")), "found": mdlib.links(r.get("result", "")),
                           "resolution": mdlib.links(r.get("resolution", ""))} for r in mdlib.table_dicts(body)]
        else:
            notes[key] = [mdlib.links(b) for b in mdlib.bullets(body)]
    coverage = [{"step": r.get("plan step", ""), "tasks": mdlib.ids_in(r.get("tasks", "")),
                 "units": mdlib.ids_in(next((v for k, v in r.items() if k.startswith("its")), ""))}
                for r in mdlib.table_dicts(mdlib.section(lines, "Coverage")) if r.get("plan step", "").startswith("§")]

    # How the document splits between a person's reading and an agent's
    human = sum(mdlib.words(t["plain"]) + mdlib.words(t["goal"]) for u in units for t in u["tasks"]) \
        + sum(mdlib.words(u["plain"]) for u in units) + mdlib.words(" ".join(mdlib.section(lines, "Overview")))
    return {
        "title": title,
        "planRead": re.search(r"plan read:\s*([^)]*)", hf.get("comprehensive tech plan", "")).group(1) if "plan read" in hf.get("comprehensive tech plan", "") else "",
        "repo": mdlib.links(hf.get("repo", "")), "secondRepo": mdlib.links(hf.get("second repo", "")),
        "buildCheck": mdlib.links(hf.get("build check", "")),
        "verified": mdlib.links(hf.get("plan verified against", "")),
        "overview": mdlib.links(" ".join(mdlib.paragraphs(mdlib.section(lines, "Overview")))),
        "parallel": " ".join(l.strip() for l in mdlib.section(lines, "Task Map") if l.strip() and not mdlib.is_row(l)),
        "units": units, "taskMap": task_rows, "coverage": coverage, "notes": notes,
        "humanWords": human, **mdlib.stats(text),
    }
