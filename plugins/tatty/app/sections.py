#!/usr/bin/env python3
"""sections.py: works out each feature section's state from the feature's documents and Tatty's own records.

Tatty's server imports this; it never imports the server. Every function is pure: it reads nothing
but the text and values it is given and returns plain Python values. Standard library only, Python 3.8+.
"""

import re

TABLE_ROWS_MAX = 400


def table(text, marker):
    """The first markdown table after the line starting with `marker`, as dicts keyed by its header
    (column order may change; names are what count). [] when the marker is missing."""
    lines = text.replace("\r", "").split("\n")
    start = next((i for i, l in enumerate(lines) if l.strip().startswith(marker)), None)
    if start is None:
        return []
    head, rows = None, []
    for line in lines[start + 1:start + 1 + TABLE_ROWS_MAX]:
        s = line.strip()
        if not s.startswith("|"):
            if head is None:
                continue
            break
        cells = [c.strip() for c in s.strip("|").split("|")]
        if head is None:
            head = cells
        elif not all(re.fullmatch(r":?-{3,}:?", c) for c in cells):
            rows.append(dict(zip(head, cells)))
    return rows


def head_lines(text, count):
    """The first `count` lines of `text`, without carriage returns."""
    return text.replace("\r", "").split("\n")[:count]


def _first_int(text, count, pattern):
    rx = re.compile(pattern)
    for line in head_lines(text, count):
        m = rx.search(line)
        if m:
            return int(m.group(1))
    return None


def plan_revision(text):
    """A plan's or Lite Brief's revision (`**Revision:** 1` or `- Revision: 2`), or None."""
    return _first_int(text, 40, r"Revision:\**\s*\**(\d+)")


def read_revision(text):
    """The plan revision a breakdown says it read (`plan read: revision N`), or None."""
    return _first_int(text, 25, r"[Pp]lan read:[^0-9]*revision (\d+)")


def brief_read_revision(text):
    """The brief revision a lite status document says it read (`Brief read: ...`), or None."""
    return _first_int(text, 25, r"Brief read:[^0-9]*(?:revision )?(\d+)")


def plan_signed_off(text):
    """True when the first `Status:` line in the header exists and is not a draft."""
    for line in head_lines(text, 40):
        if "Status:" in line:
            return not re.search(r"Status:\W*Draft\b", line)
    return False


def change_log(text):
    """The plan's Change Log rows as {"rev": int, "ids": [str], "change": str}."""
    out = []
    for row in table(text, "## Change Log"):
        m = re.search(r"\d+", row.get("Rev", ""))
        if not m:
            continue
        out.append({
            "rev": int(m.group(0)),
            "ids": re.findall(r"[A-Z]{1,3}\d+|§\d+", row.get("IDs", "")),
            "change": row.get("Change", ""),
        })
    return out


def task_map(text):
    """The breakdown's Task Map rows as {"id": str, "unit": str, "traces": [str]}; columns are found
    by header text. [] when a column is missing."""
    rows = table(text, "## Task Map")
    if not rows:
        return []
    heads = list(rows[0].keys())
    id_col = next((h for h in heads if h == "ID"), None)
    unit_col = next((h for h in heads if "unit" in h.lower()), None)
    traces_col = next((h for h in heads if "traces" in h.lower()), None)
    if id_col is None or unit_col is None or traces_col is None:
        return []
    return [{
        "id": r.get(id_col, ""),
        "unit": r.get(unit_col, ""),
        "traces": [t for t in re.split(r"[,\s]+", r.get(traces_col, "")) if t],
    } for r in rows]


def unit_board(text):
    """The status document's Work Unit Board rows as {"id": str, "status": str}."""
    return [{"id": r.get("ID", ""), "status": r.get("Status", "")}
            for r in table(text, "# Work Unit Board")]


def done_units(text):
    """The ids of the Work Unit Board rows whose status is Done, in board order."""
    return [r["id"] for r in unit_board(text) if r["status"] == "Done"]


def status_state(text):
    """The value of the status document's `State:` header line, or ""."""
    for line in head_lines(text, 25):
        if "State:" in line:
            value = line.split("State:", 1)[1].strip()
            if value.startswith("**"):
                value = value[2:]
            if value.endswith("**"):
                value = value[:-2]
            return value.strip()
    return ""


def plan_answers(text):
    """The status document's Plan Answers rows as {"unit": str, "revision": int, "answer": str}."""
    out = []
    for row in table(text, "# Plan Answers"):
        m = re.search(r"\d+", row.get("Revision", ""))
        if not m:
            continue
        out.append({"unit": row.get("Unit", ""), "revision": int(m.group(0)),
                    "answer": row.get("Answer", "")})
    return out


SECTION_KEYS = ("explore", "debug", "plan", "breakdown", "build", "review", "merge")
SECTION_LABELS = {"explore": "Explore", "debug": "Debug", "plan": "Plan",
                  "breakdown": "Task Breakdown", "build": "Build", "review": "Review", "merge": "Merge"}
LIVE = ("starting", "running", "lost")

# "Tech Plan summary": an older folder's short summary of its plan (server.py, OLD_PLAN_KIND)
PLAN_DOCS = ("Tech Plan", "Tech Plan summary", "Tech Proposals", "Challenges",
             "Future Iterations", "Lite Brief")
SECTION_DOCS = {"explore": ("Familiarisation",), "debug": ("Debug Report",), "plan": PLAN_DOCS,
                "breakdown": ("Task Breakdown",), "build": ("Task Status",)}
LEGACY_SKIP_WHY = "Skipped before this change, so it can't be turned on again."


def doc_row(inp, kind):
    """The first `docs` row whose `doc` is `kind` and that has a non-empty `prefix`, else None."""
    for r in inp.get("docs") or []:
        if r.get("doc") == kind and r.get("prefix"):
            return r
    return None


def has_note(inp, suffix, group_suffix=""):
    """True when a `notes` row's file ends with `suffix` (and its group with `group_suffix`, if given)."""
    for r in inp.get("notes") or []:
        if str(r.get("file", "")).endswith(suffix) and str(r.get("group", "")).endswith(group_suffix):
            return True
    return False


def profile_row(inp, key):
    """The stage profile's row for `key`, else None (no profile, or no row, reads as on)."""
    for r in ((inp.get("profile") or {}).get("stages") or []):
        if r.get("key") == key:
            return r
    return None


def live(inp, key):
    """The sessions of section `key` whose status counts as live."""
    return [s for s in inp.get("sessions") or []
            if s.get("section") == key and s.get("status") in LIVE]


def touched_units(log, tmap, done, answers, read_rev, plan_rev):
    """The Done units a plan revision possibly affects (an approximation: a unit counts when one of its
    tasks traces to an id the Change Log says changed after `read_rev` up to `plan_rev`). Units that
    already have an answer for `plan_rev` are left out. Board order; [] when the log is empty."""
    if not log or read_rev is None or plan_rev is None:
        return []
    changed = set()
    for row in log:
        if read_rev < row["rev"] <= plan_rev:
            changed.update(row["ids"])
    if not changed:
        return []
    hit = {t["unit"] for t in tmap if changed.intersection(t["traces"])}
    answered = {a["unit"] for a in answers if a["revision"] == plan_rev}
    return [u for u in done if u in hit and u not in answered]


def finished_rows(text):
    """The rows of `section-finished.tsv` text as {"at": float, "section": str, "run": str, "skill": str},
    one per line with four tab-separated fields and a numeric first field."""
    out = []
    for line in (text or "").replace("\r", "").split("\n"):
        parts = line.split("\t")
        if len(parts) < 4:
            continue
        try:
            at = float(parts[0])
        except ValueError:
            continue
        out.append({"at": at, "section": parts[1], "run": parts[2], "skill": parts[3]})
    return out


BUG_STACK = re.compile(r"^\s*[-*]\s+\*\*Type:\*\*\s*Bug stack\s*$", re.M | re.I)


def bug_stack(inp):
    """True when the feature's Ticket is a stack of bugs (Tatty writes "- **Type:** Bug stack" for one)."""
    head = ((inp.get("texts") or {}).get("ticket") or "").split("\n## ", 1)[0]
    return bool(BUG_STACK.search(head))


# An iteration (iterations.py) is built on its parent's branch or brought into it, so the parent's Review and Merge are its
# own: its Review is not needed, and its Merge is the step that brings it into the parent.
ITERATION_REVIEW_WHY = "{parent}'s Review covers this iteration."
ITERATION_MERGE_SKILL = "tatty:iteration-merge"


def iteration_bring(inp, states):
    """(state, missing, supplies, why) of an iteration's Bring step (its Merge section). On the parent's branch it is done
    once it is built; with a branch of its own it is brought in by a merge: done once brought, under way while a merge
    clashed, ready once built."""
    fu = inp["iteration"]
    built = states["build"] == "done"
    if fu.get("mode") != "own":
        if built:
            return "done", "", "", "Built on the feature's branch, so it is in the feature already."
        return "todo", "", "", "On the feature's branch: it is in the feature once it is built."
    if fu.get("brought"):
        return "done", "", "", "Merged into the feature's branch."
    if fu.get("conflict"):
        return "doing", "", "", "Bringing it in clashed: nothing was merged."
    if built:
        return "todo", "", "", "Built: ready to bring into the feature's branch."
    return "blocked", "Needs the build to be done.", "build", ""


def quick_allowed(inp):
    """True when the feature has no plan, breakdown or familiarisation document and no debug log."""
    for kind in ("Tech Plan", "Task Breakdown", "Familiarisation"):
        if doc_row(inp, kind):
            return False
    return not has_note(inp, "debug-log.md")


def _base_state(inp, key):
    texts = inp.get("texts") or {}
    if key == "explore":
        if doc_row(inp, "Familiarisation"):
            return "done"
        if has_note(inp, "focus-log.md", " - Familiarisation") or live(inp, key):
            return "doing"
        return "todo"
    if key == "debug":
        if doc_row(inp, "Debug Report"):
            return "done"
        return "doing" if has_note(inp, "debug-log.md") else "todo"
    if key == "plan":
        if plan_signed_off(texts.get("plan") or "") or doc_row(inp, "Lite Brief"):
            return "done"
        return "doing" if doc_row(inp, "Tech Plan") else "todo"
    if key == "breakdown":
        if doc_row(inp, "Task Breakdown") or doc_row(inp, "Lite Brief"):
            return "done"
        return "doing" if has_note(inp, "", " - Task Breakdown") else "todo"
    if key == "build":
        if not doc_row(inp, "Task Status"):
            return "todo"
        return "done" if status_state(texts.get("status") or "") == "Complete" else "doing"
    if key == "review":
        rv = inp.get("review") or {}
        phase = rv.get("phase", "")
        if phase == "merge":
            return "done"
        return "todo" if (not rv.get("doc") and phase in ("", "review")) else "doing"
    mg = inp.get("merge") or {}
    return {"merged": "done", "opened": "doing"}.get(mg.get("state"), "todo")


def _skip_mark(inp, key):
    if key == "review" and inp.get("iteration"):
        return "iteration"
    if key == "review" and (inp.get("skips") or {}).get("review"):
        return "legacy"
    if key == "merge" and (inp.get("merge") or {}).get("skipped"):
        return "legacy"
    row = profile_row(inp, key)
    if row is not None and not row.get("on", True):
        return "profile"
    if key == "review" and inp.get("profile") is None and (inp.get("review") or {}).get("skipped"):
        return "profile"
    return None


def _need(inp, key, states, skips):
    """(missing, supplies) for a section that has not started, or ("", "") when nothing is missing."""
    texts = inp.get("texts") or {}
    signed = plan_signed_off(texts.get("plan") or "")
    ticket = bool(doc_row(inp, "Ticket"))

    def satisfied(k):
        return states[k] == "done" or skips[k] is not None
    if key == "breakdown":
        if signed:
            return "", ""
        if skips["plan"] is None:
            return "Needs a signed-off plan.", "plan"
        if not ticket:
            return "Needs a ticket to start from, because Planning is not needed here.", ""
    elif key == "build":
        if doc_row(inp, "Task Status") or doc_row(inp, "Lite Brief"):
            return "", ""
        if skips["plan"] is None and skips["breakdown"] is None:
            return "Needs a Task Status or a lite brief.", ("breakdown" if signed else "plan")
        if not signed and not ticket:
            return "Needs a ticket or a signed-off plan to build from.", ""
    elif key == "review":
        if inp.get("commits") == 0:
            return "Needs commits on the feature's branch.", "build"
        # commits None: no branch is recorded (built outside Tatty, say), so there is nothing to count; a finished
        # build is enough then, and the review's Start picks the repo and branch
        if "commits" in inp and inp["commits"] is None and not satisfied("build"):
            return "Needs the build to be done.", "build"
    elif key == "merge":
        if not satisfied("review"):
            return "Needs the review to be done.", "review"
    return "", ""


def _docs_of_section(inp, key):
    texts = inp.get("texts") or {}
    if key == "review":
        want = (inp.get("review") or {}).get("doc")
        rows = [r for r in inp.get("docs") or [] if want and r.get("file") == want]
    else:
        kinds = SECTION_DOCS.get(key, ())
        rows = [r for r in inp.get("docs") or [] if r.get("doc") in kinds]
    out = []
    for r in rows:
        item = {"file": r.get("file"), "doc": r.get("doc"), "updated": r.get("updated")}
        rev = None
        if r.get("doc") == "Tech Plan":
            rev = plan_revision(texts.get("plan") or "")
        elif r.get("doc") == "Lite Brief":
            rev = plan_revision(texts.get("brief") or "")
        elif r.get("doc") == "Task Breakdown":
            rev = read_revision(texts.get("breakdown") or "")
        if rev is not None:
            item["revision"] = rev
        out.append(item)
    return out


def finished_skills(inp, key, chain):
    """The skills of section `key` finished in its current run (file order). A Build on the
    no-breakdown chain with a Lite Brief counts `tt-lite-brief` as finished."""
    runs = (inp.get("runs") or {}).get(key) or []
    out = [r["skill"] for r in inp.get("finished") or []
           if r.get("section") == key and r.get("run") in runs]
    alt = ((inp.get("variants") or {}).get("build") or {}).get("nobreakdown")
    if key == "build" and chain and chain == alt and doc_row(inp, "Lite Brief"):
        out.insert(0, "tt-lite-brief")
    return out


def _running(inp, key):
    ended = {r.get("run") for r in inp.get("finished") or []}
    for s in inp.get("sessions") or []:
        if s.get("section") == key and s.get("status") in LIVE and s.get("tag") not in ended:
            return {"tag": s.get("tag"), "name": s.get("name")}
    return None


def _next(inp, key, chain, running):
    if running is not None:
        return None
    fin = finished_skills(inp, key, chain)
    if not fin or fin[-1] not in chain:
        return None
    i = chain.index(fin[-1])
    return chain[i + 1] if i + 1 < len(chain) else None


def _stale(inp, key):
    texts = inp.get("texts") or {}
    out = []
    if key == "breakdown":
        plan, bd, st = texts.get("plan") or "", texts.get("breakdown") or "", texts.get("status") or ""
        n, m = plan_revision(plan), read_revision(bd)
        if n is not None and m is not None and n > m:
            out.append({"pair": 1, "revision": n,
                        "reason": "The plan is now on revision %d; this breakdown read revision %d." % (n, m),
                        "units": touched_units(change_log(plan), task_map(bd), done_units(st),
                                               plan_answers(st), m, n)})
        if doc_row(inp, "Lite Brief") and st:
            n, m = plan_revision(texts.get("brief") or ""), brief_read_revision(st)
            if n is not None and m is not None and n > m:
                answered = {a["unit"] for a in plan_answers(st) if a["revision"] == n}
                out.append({"pair": 1, "revision": n,
                            "reason": "The brief is now on revision %d; the build read revision %d." % (n, m),
                            "units": [u for u in done_units(st) if u not in answered]})
    elif key == "review":
        reviewed, head = inp.get("reviewed") or "", inp.get("head")
        if head is not None and reviewed and head and reviewed != head:
            out.append({"pair": 2, "reason": "The branch has changed since it was reviewed.", "units": []})
    elif key == "plan":
        plan_row = doc_row(inp, "Tech Plan")
        if plan_row and plan_signed_off(texts.get("plan") or ""):
            for kind, label in (("Familiarisation", "Familiarisation document"),
                                ("Debug Report", "Debug Report")):
                r = doc_row(inp, kind)
                if r and (r.get("updated") or 0) > (plan_row.get("updated") or 0):
                    out.append({"pair": 3, "reason": "The %s is newer than the plan." % label, "units": []})
    return out


def sections_of(inp):
    """The seven sections of a feature, in SECTION_KEYS order, each as a dict with `key`, `label`,
    `state` (todo, doing, done, skipped or blocked), `why`, `missing`, `supplies` (the key of the
    section that would supply what is missing), `docs`, `skipped` (None, "profile" or "legacy"), and
    the keys filled later (`stale`, `chain`, `next`, `suggested`, `canStart`, `running`). The plan
    item also carries `stages` when `inp["stages"]` is given.

    `inp` is a plain dict the server builds; every key is optional and a missing one reads as empty:
      docs      docs_of rows ({file, prefix, doc, updated})
      notes     notes_of rows ({file, group, name, updated})
      texts     {"plan", "brief", "breakdown", "status", "ticket"}: document text, "" when absent
      profile   the stage profile view ({route, stages: [{key, label, level, on, locked, why}]}) or None
      review    the review view; merge: the merge view; skips: the skipped-sections record
      commits   commits on the branch ahead of its base, or None when not asked
      sessions  session views with tag, status and section
      stages    the plan's inner stages
      finished  finished_rows of section-finished.tsv
      runs      {section key: [run tag, ...]}: the run tags of each section's current run
      chains    {section key: [skill, ...]}: each section's default chain of skills
      variants  {"plan": {"lite": [...]}, "build": {"nobreakdown": [...]}}: the other chains
      reviewed  the review document's reviewed head, "" when unknown
      head      the branch's current head, or None when git was not asked
      iteration  for an iteration (iterations.py): {parent, kind, mode, brought, conflict}; its Review is skipped
                ("iteration") and its Merge is the step that brings it into the parent
    Every item also carries `quickOk` (quick_allowed(inp)) and `stale`, a list of {pair, reason, units}.
    """
    states = {k: _base_state(inp, k) for k in SECTION_KEYS}
    skips = {k: _skip_mark(inp, k) for k in SECTION_KEYS}
    quick = quick_allowed(inp)
    items = []
    fu = inp.get("iteration")
    for key in SECTION_KEYS:
        state, missing, supplies, why = states[key], "", "", ""
        label = SECTION_LABELS[key]
        row = profile_row(inp, key)
        if skips[key] == "iteration":
            why = ITERATION_REVIEW_WHY.format(parent=fu.get("parent", "The feature"))
        elif skips[key] == "legacy":
            why = LEGACY_SKIP_WHY
        elif row and row.get("locked"):
            why = row.get("why", "")
        if fu and key == "merge" and skips[key] is None:
            state, missing, supplies, why = iteration_bring(inp, states)
            label = "Bring into " + fu.get("parent", "the feature")
        elif skips[key] is not None:
            state = "skipped"
        elif state == "todo":
            missing, supplies = _need(inp, key, states, skips)
            if missing:
                state = "blocked"
        item = {"key": key, "label": label, "state": state, "why": why,
                "missing": missing, "supplies": supplies, "docs": _docs_of_section(inp, key),
                "skipped": skips[key], "stale": [], "chain": [], "next": None,
                "suggested": False, "canStart": False, "running": None, "quickOk": False}
        chain = list((inp.get("chains") or {}).get(key, []))
        if (key == "build" and not doc_row(inp, "Task Breakdown")
                and (not doc_row(inp, "Task Status") or doc_row(inp, "Lite Brief"))):
            alt = ((inp.get("variants") or {}).get("build") or {}).get("nobreakdown")
            if alt:
                chain = list(alt)
        if fu and key == "merge":
            # bringing it in is a button, not a session: only a merge that clashed has a session (to resolve it)
            chain = [ITERATION_MERGE_SKILL] if fu.get("mode") == "own" and fu.get("conflict") and not fu.get("brought") else []
        item["chain"] = chain
        item["running"] = _running(inp, key)
        item["next"] = _next(inp, key, chain, item["running"])
        item["stale"] = _stale(inp, key)
        item["canStart"] = state not in ("blocked", "skipped") and item["running"] is None and bool(chain or not fu or key != "merge")
        item["quickOk"] = quick
        if key == "plan" and inp.get("stages") is not None:
            item["stages"] = inp["stages"]
        items.append(item)
    by = {i["key"]: i for i in items}
    pick = next((k for k in SECTION_KEYS if by[k]["state"] == "doing" and by[k]["running"] is None), None)
    if (pick is None and (bug_stack(inp) or (fu or {}).get("kind") == "Bug")
            and by["debug"]["state"] == "todo" and by["debug"]["canStart"]):
        pick = "debug"  # a stack of bugs is debugged first, all together; so is a bug iteration
    if pick is None:
        pick = next((k for k in SECTION_KEYS if k != "debug" and by[k]["state"] == "todo"
                     and by[k]["canStart"]), None)
    if pick:
        by[pick]["suggested"] = True
    return items


# ---------------------------------------------------------------- the skills each section runs

# The skills each section runs, in order, when neither the project nor the user has chosen others.
SECTION_CHAINS = {
    "explore": ["tt-familiarise", "tt-familiarisation-doc"],
    "debug": ["tt-debug", "tt-debug-doc"],
    "plan": ["tt-adversarial-plan"],
    "breakdown": ["tt-task-breakdown"],
    "build": ["tt-execute"],
    "review": ["tatty:review", "tatty:apply-review"],
    "merge": ["tatty:merge"],
}
# A section's other way of running: the key and the variant, joined by a colon, name its own chain.
SECTION_VARIANTS = {
    "plan:lite": ["tt-lite-brief"],
    "build:nobreakdown": ["tt-lite-brief", "tt-execute-lite"],
}
# What a table may hold: a section key, or a section key and variant joined by a colon.
CHAIN_KEYS = tuple(SECTION_KEYS) + tuple(SECTION_VARIANTS)
MAX_CHAIN = 8
SKILL_NAME = re.compile(r"^[A-Za-z][A-Za-z0-9._:-]{0,99}$")  # also the server's merge-skill name


def chain_key(key, variant=""):
    """The key of a section's chain: the section key, or "<key>:<variant>"."""
    return f"{key}:{variant}" if variant else key


def default_chain(ck):
    """A copy of the default chain for a chain key; [] for an unknown key."""
    if ck in SECTION_CHAINS:
        return list(SECTION_CHAINS[ck])
    return list(SECTION_VARIANTS.get(ck, []))


def clean_table(raw):
    """A table of chain key to skill ids with only what is valid: known keys, names that match
    SKILL_NAME, no repeats, at most MAX_CHAIN, no empty chains. Anything but a dict gives {}."""
    if not isinstance(raw, dict):
        return {}
    out = {}
    for ck in CHAIN_KEYS:
        v = raw.get(ck)
        if not isinstance(v, list) or not v:
            continue
        kept = []
        for s in v:
            if isinstance(s, str) and SKILL_NAME.match(s) and s not in kept:
                kept.append(s)
        if kept:
            out[ck] = kept[:MAX_CHAIN]
    return out


def resolve_chain(ck, project_table, user_table, installed):
    """(chain, notes): the first non-empty chain of the project's table, the user's table and the
    default, once each skill that is not in `installed` (a set of ids; None drops nothing) is left out
    with a note. A level whose every skill is left out falls through to the next."""
    notes = []
    label = SECTION_LABELS.get(ck.split(":")[0], ck)
    levels = [(project_table or {}).get(ck), (user_table or {}).get(ck), default_chain(ck)]
    for level in levels:
        if not isinstance(level, list) or not level:
            continue
        kept = []
        for s in level:
            if installed is None or s in installed:
                kept.append(s)
            else:
                notes.append(f"{s} isn't installed, so it was left out of the {label} list.")
        if kept:
            return kept, notes
    return default_chain(ck), notes


def chains_for(project_table, user_table, installed):
    """(chains, variants, notes): each section's chain, each variant's chain
    ({"plan": {"lite": [...]}, "build": {"nobreakdown": [...]}}) and the notes of each section."""
    chains, variants, notes = {}, {}, {k: [] for k in SECTION_KEYS}
    for key in SECTION_KEYS:
        chains[key], n = resolve_chain(key, project_table, user_table, installed)
        notes[key] += n
    for ck in SECTION_VARIANTS:
        key, variant = ck.split(":")
        chain, n = resolve_chain(ck, project_table, user_table, installed)
        variants.setdefault(key, {})[variant] = chain
        notes[key] += n
    return chains, variants, notes
