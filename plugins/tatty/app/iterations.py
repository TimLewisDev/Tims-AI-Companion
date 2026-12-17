#!/usr/bin/env python3
"""iterations.py: a feature's iterations, the bugs and tasks raised on it after it was planned or built.

An iteration is a feature of its own (its own Ticket, documents, sections and sessions) whose folder sits inside its
parent's: <parent>/Iterations/<parent>-B1 for a bug, <parent>-T1 for a task. The toolbox and Tatty read only a feature
folder's top level and its .tt/ folder, so the parent's documents and sections never see it. It is found by name
through one record, <project home>/iterations.json, kept by the server under its lock:

  {"next": {"<parent, lower-cased>": {"B": 2, "T": 1}},
   "items": {"<child, lower-cased>": {"name", "parent", "kind": "Bug"|"Task", "n", "mode": "shared"|"own",
                                      "created", "source": {"kind", "ref", "label"},
                                      "brought": {"at", "sha"} | absent, "conflict": {"at", "files"} | absent,
                                      "jira": "<key>" | absent, "task": {"board", "id"} | absent}}}

"shared": the iteration is built on the parent's branch, in the parent's checkout (it is in the feature once built).
"own": it has a branch of its own, from the parent's, in a worktree pool slot, and is brought in by a merge.

Tatty's server imports this; it never imports the server. Every function is pure: it reads nothing but the values it
is given and returns plain Python values (a changed record is a new dict). Standard library only, Python 3.8+.
"""

import re

FOLDER = "Iterations"
KINDS = {"Bug": "B", "Task": "T"}
MODES = ("shared", "own")
# where an iteration was raised from, and the words its Ticket and page use for it
SOURCES = {"feature": "Raised on the feature page", "qa": "From QA", "review": "From a review suggestion",
           "mr": "From a merge request thread", "tasks": "From the Tasks board", "jira": "From the Jira board"}
CHILD = re.compile(r"^(?P<parent>.+)-(?P<letter>[BT])(?P<n>\d{1,4})$")
MAX_PER_PARENT = 999


def empty():
    return {"next": {}, "items": {}}


def clean(raw):
    """The record as stored, with only what is well formed (anything else reads as no iterations)."""
    out = empty()
    if not isinstance(raw, dict):
        return out
    nxt = raw.get("next") if isinstance(raw.get("next"), dict) else {}
    for parent, counts in nxt.items():
        if isinstance(parent, str) and isinstance(counts, dict):
            kept = {k: v for k, v in counts.items() if k in KINDS.values() and isinstance(v, int) and v > 0}
            if kept:
                out["next"][parent.lower()] = kept
    items = raw.get("items") if isinstance(raw.get("items"), dict) else {}
    for key, rec in items.items():
        if not isinstance(rec, dict):
            continue
        name, parent, kind = rec.get("name"), rec.get("parent"), rec.get("kind")
        if not (isinstance(name, str) and isinstance(parent, str) and kind in KINDS):
            continue
        if not name or name.lower() != str(key).lower() or not name.lower().startswith(parent.lower() + "-"):
            continue
        rec = dict(rec)
        rec["mode"] = rec.get("mode") if rec.get("mode") in MODES else "shared"
        rec["n"] = rec.get("n") if isinstance(rec.get("n"), int) and rec.get("n") > 0 else 0
        rec["source"] = rec.get("source") if isinstance(rec.get("source"), dict) else {"kind": "feature"}
        for k in ("brought", "conflict", "task"):
            if k in rec and not isinstance(rec[k], dict):
                del rec[k]
        out["items"][name.lower()] = rec
    return out


def parent_of(data, child):
    """The iteration's record (its "parent" names the feature), or None when `child` is not an iteration."""
    if not isinstance(child, str) or not child:
        return None
    return data["items"].get(child.lower())


def children_of(data, parent):
    """The parent's iterations' records, oldest first (by number within a kind, bugs and tasks interleaved by creation)."""
    p = (parent or "").lower()
    rows = [r for r in data["items"].values() if r["parent"].lower() == p]
    return sorted(rows, key=lambda r: (r.get("created") or 0, r["kind"], r["n"]))


def next_child_id(data, parent, kind):
    """(name, n) of the parent's next iteration of this kind: past the counter and past any number in use, so a number is
    never handed out twice (a removed iteration's number is not given again). ("", 0) past MAX_PER_PARENT."""
    letter = KINDS[kind]
    used = [r["n"] for r in children_of(data, parent) if r["kind"] == kind]
    n = max([data["next"].get(parent.lower(), {}).get(letter, 1)] + [u + 1 for u in used])
    if n > MAX_PER_PARENT:
        return "", 0
    return f"{parent}-{letter}{n}", n


def with_child(data, rec):
    """The record with a new iteration added and its parent's counter moved past its number."""
    out = {"next": {k: dict(v) for k, v in data["next"].items()}, "items": dict(data["items"])}
    letter = KINDS[rec["kind"]]
    counts = out["next"].setdefault(rec["parent"].lower(), {})
    counts[letter] = max(counts.get(letter, 1), rec["n"] + 1)
    out["items"][rec["name"].lower()] = rec
    return out


def without_child(data, child):
    """The record with an iteration taken out (its parent's counter is kept, so its number is not given again)."""
    out = {"next": {k: dict(v) for k, v in data["next"].items()}, "items": dict(data["items"])}
    out["items"].pop((child or "").lower(), None)
    return out


def with_change(data, child, **changes):
    """The record with one iteration's fields changed (a value of None removes the field). Unchanged when not there."""
    rec = parent_of(data, child)
    if rec is None:
        return data
    rec = dict(rec)
    for k, v in changes.items():
        if v is None:
            rec.pop(k, None)
        else:
            rec[k] = v
    out = {"next": data["next"], "items": dict(data["items"])}
    out["items"][rec["name"].lower()] = rec
    return out


def source_line(source):
    """The words for where an iteration came from: the kind's, with its reference ("From QA: BUG-14")."""
    source = source if isinstance(source, dict) else {}
    words = SOURCES.get(source.get("kind"), SOURCES["feature"])
    label = " ".join(str(source.get("label") or source.get("ref") or "").split())[:200]
    return f"{words}: {label}" if label and source.get("kind") != "feature" else words


def ticket_md(name, kind, title, parent, parent_title, source, text, parent_docs):
    """The iteration's Ticket document: what its route works from. `parent_docs` are the parent's documents worth reading
    first ([(kind, file)], in workflow order); they are written as wikilinks to the parent's own files."""
    head = [f"# {name}: {title}", "",
            f"- **Type:** {kind}",
            f"- **Iteration of:** {parent}" + (f" ({parent_title})" if parent_title else ""),
            f"- **Source:** {source_line(source)}", ""]
    body = ["## Description", "", (text or "").strip() or "*(none)*", ""]
    ctx = ["## The feature so far", "",
           f"This is an iteration of {parent}, which is already under way: its code is on {parent}'s branch. Read what it "
           "planned and built before changing anything, and keep to its decisions unless this iteration says otherwise.", ""]
    for doc, file in parent_docs or []:
        ctx.append(f"- {doc}: [[{file[:-3] if file.lower().endswith('.md') else file}]]")
    if parent_docs:
        ctx.append("")
    return "\n".join(head + body + ctx)


def section_input(rec):
    """What sections.sections_of needs to know about an iteration: {parent, kind, mode, brought, conflict}."""
    return {"parent": rec["parent"], "kind": rec["kind"], "mode": rec["mode"], "brought": bool(rec.get("brought")),
            "conflict": bool(rec.get("conflict"))}
