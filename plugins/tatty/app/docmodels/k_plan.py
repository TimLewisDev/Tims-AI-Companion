"""Tech Plan (an older folder's Comprehensive Tech Plan) -> the model the plan viewer draws (dv-plan.js).

The plan's "## In short" is a paragraph saying what is being built, written at sign-off (a draft holds
"_(written at sign-off)_", which counts as none). An older folder's plan has none; its short Tech Plan
summary ("In one paragraph", passed in as feat["aside"]["short plan"]) stands in for it (inShortFrom:
"stand-in"). The rest of what the summary held (scope, key decisions, steps, footprint, risks) the viewer
works out from the plan.

The plan is the authority, and about three quarters of it is for the agents: Repo Facts
Verified (~45% of a real plan) and each step's Work (~33%). Both are kept whole; the viewer
folds them away until the reader asks for Everything. The human parts (Context, requirements, approach,
scope, constraints, decisions, Done when, Change Log) are kept whole. Dated provenance
notes ("(Extended 2026-11-25 for CH20.)") are split out of each item into its history.
A draft plan's Stages table and Next line are kept: they are the planning progress.
"""
import re
from . import mdlib


# ID ranges written with a hyphen ("R1-R4", "R7-9") become an en dash with both ends prefixed ("R1–R4"), so
# the viewer makes both ends chips (the kit's ID pattern refuses an ID followed by a hyphen).
RANGE = re.compile(r"(?<![\w-])(CD|CH|NB|WU|RS|FI|[RASCPTDHQ])(\d+[a-z]?)-(?:\1)?(\d+[a-z]?)(?![\w-])")


def ranges(v):
    if isinstance(v, str):
        return RANGE.sub(lambda m: f"{m[1]}{m[2]}–{m[1]}{m[3]}", v)
    if isinstance(v, list):
        return [ranges(x) for x in v]
    if isinstance(v, dict):
        return {k: ranges(x) for k, x in v.items()}
    return v

KINDS = ["Tech Plan"]


def cites(text):
    """(text without a trailing "(R1–R4, A2)" cite, [IDs it cites, ranges expanded])."""
    t = mdlib.links(text)
    m = re.search(r"\s*\(([^()]*)\)\s*$", t)
    ids = []
    if m and mdlib.ids_in(m.group(1)):
        for part in re.split(r",\s*", m.group(1)):
            r = re.match(r"^([A-Z§]+)(\d+)\s*[–-]\s*\1?(\d+)$", part.strip())
            if r:
                ids += [f"{r.group(1)}{n}" for n in range(int(r.group(2)), int(r.group(3)) + 1)]
            else:
                ids += mdlib.ids_in(part)
        t = t[:m.start()].rstrip()
    return t, list(dict.fromkeys(ids))


def in_short(blocks, feat):
    """(paragraph, the IDs it cites, "" or "stand-in"): the plan's own In short, else the short plan's paragraph."""
    own = " ".join(x for x in mdlib.paragraphs(blocks.get("In short", [])) if not re.fullmatch(r"[-*_\s]{3,}", x))  # not the rule after it
    if own and not re.fullmatch(r"[_*\s]*\(?written at sign-off\)?[_*.\s]*", own, re.I):
        return (*cites(own), "")
    short = (feat.get("aside") or {}).get("short plan")
    if short:
        sb = dict((h, b) for h, b in mdlib.heading_blocks(mdlib.read(short).split("\n"), 2) if h)
        para = " ".join(mdlib.paragraphs(sb.get("In one paragraph", [])))
        if para:
            return (*cites(para), "stand-in")
    return "", [], ""
FULL_STEPS = mdlib.ALL
# "- **R1:** text", and "- **R1** text" or "- **R1**: text" as a hand-written plan has them (ids.sh reads all three)
ITEM = re.compile(r"^- \*\*((?:R|A|S|C)\d+[a-z]?)(\s*\(removed[^)]*\))?:?\*\*:?\s*(.*)$")


def items(lines):
    """[{id, text, history, removed, sub}] from "- **R1:** text ^r1" bullets (indented lines
    joined; an "  - Why: ..." sub-bullet kept apart as sub["why"])."""
    out, cur = [], None
    for l in lines:
        m = ITEM.match(l)
        if m:
            cur = {"id": m.group(1), "raw": [m.group(3)], "removed": bool(m.group(2)), "sub": {}}
            out.append(cur)
            continue
        if cur and l.startswith("  "):
            s = l.strip()
            w = re.match(r"^-\s+(Why|Note|Amended[^:]*):\s*(.*)$", s)
            if w:
                cur["sub"][w.group(1).lower()] = mdlib.links(w.group(2))
            elif re.match(r"^\*Amended", s) or re.match(r"^-\s+\*Amended", s):
                cur.setdefault("amended", []).append(mdlib.links(s.lstrip("- ")))
            else:
                cur["raw"].append(s)
            continue
        if cur and re.match(r"^\*Amended", l.strip()):
            cur.setdefault("amended", []).append(mdlib.links(l.strip()))
            continue
        if l.strip():
            cur = None
    for it in out:
        text = re.sub(r"\s*\^[a-z]+\d+[a-z]?\s*$", "", " ".join(it.pop("raw")))
        text = text.replace("~~", "")
        clean, hist = mdlib.history(mdlib.links(text))
        it["text"] = clean
        it["history"] = hist + it.pop("amended", [])
    return out


def grouped(body):
    """[{group, items}] for a section with "### group" headings (or one unnamed group)."""
    out = []
    for h, b in mdlib.heading_blocks(body, 3):
        its = items(b)
        if its or h:
            out.append({"group": mdlib.links(h or ""), "items": its})
    return [g for g in out if g["items"]]


def split_outside_code(s, sep=": "):
    """(before, after) at the first sep that is not inside backticks, or (s, "")."""
    tick = False
    for i, ch in enumerate(s):
        if ch == "`":
            tick = not tick
        elif not tick and s.startswith(sep, i):
            return s[:i], s[i + len(sep):]
    return s, ""


def files_of(lines):
    out = []
    for b in mdlib.bullets(lines):
        first = b.split("\n")[0]
        m = re.match(r"^(new|change|changed|delete|remove|removed|create)\s+(.*)$", first)
        if m:
            what, why = split_outside_code(m.group(2))
            if not why:  # "remove `a` and `b` once …; `c` stays": the paths before the first ; or (
                what = re.split(r"[;(]", m.group(2), maxsplit=1)[0]
                why = re.sub(r"^(`[^`]+`(,\s*|\s+and\s+)?)+\s*", "", m.group(2))
            op = {"remove": "delete", "removed": "delete", "changed": "change"}.get(m.group(1), m.group(1))
            for p in re.findall(r"`([^`]+)`", what) or [what]:
                out.append({"op": op, "path": re.sub(r":\d[\d,-]*$", "", p), "why": mdlib.short(mdlib.links(why), 220)})
        else:
            out.append({"op": "", "path": "", "why": mdlib.short(mdlib.links(first), 220)})
    return out


def steps(body):
    out = []
    for h, b in mdlib.heading_blocks(body, 3):
        m = re.match(r"^(§\d+[a-z]?)\.?\s+(.*)$", h or "")
        if not m:
            continue
        sid = m.group(1)
        work = [mdlib.links(x) for x in mdlib.bullets(mdlib.after_label(b, "Work:"))]
        done = []
        for d in mdlib.bullets(mdlib.after_label(b, "Done when:")):
            t = mdlib.links(d.split("\n")[0])
            done.append({"text": t, "ids": mdlib.ids_in(t)})
        full = sid in FULL_STEPS
        out.append({"id": sid, "title": mdlib.links(m.group(2)), "files": files_of(mdlib.after_label(b, "Files:")),
                    "work": work if full else [mdlib.short(x, 170) for x in work[:6]], "workCount": len(work),
                    "workWords": mdlib.words(" ".join(work)), "done": done, "full": full})
    return out


def repo_facts(body):
    """{intro, count, words, groups: [{title, count, sample}]}: the groups are bold lead lines."""
    groups, cur, intro = [], None, []
    for l in body:
        s = l.strip()
        m = re.match(r"^\*\*([^*]+)\*\*\s*(.*)$", s)
        if m and not s.startswith("- "):
            cur = {"title": mdlib.links(m.group(1)), "note": mdlib.short(mdlib.links(m.group(2)), 160), "items": []}
            groups.append(cur)
            continue
        if s.startswith("- ") and cur is not None:
            cur["items"].append(s[2:])
        elif s.startswith("- "):
            intro.append(s[2:])
        elif s and cur is None:
            intro.append(s)
    count = sum(len(g["items"]) for g in groups) + len([x for x in intro if x])
    return {"intro": mdlib.short(mdlib.links(" ".join(intro)), 400), "count": count, "words": mdlib.words("\n".join(body)),
            "groups": [{"title": g["title"], "note": g["note"], "count": len(g["items"]),
                        "sample": [mdlib.links(x) for x in g["items"]]} for g in groups]}


def _extract(path, feat, kind):
    text = mdlib.read(path)
    lines = text.split("\n")
    blocks = dict((h, b) for h, b in mdlib.heading_blocks(lines, 2) if h)
    head = mdlib.heading_blocks(lines, 2)[0][1]
    hf = mdlib.fields(head)
    title = next((l[2:].strip() for l in lines if l.startswith("# ")), "")
    status = hf.get("status", "")
    draft = bool(re.search(r"\bDraft\b", status))
    rev = re.search(r"Revision:\**\s*\**\s*(\d+)", text[:4000])
    stages = []
    if "**Stages**" in text[:6000]:
        at = next(i for i, l in enumerate(head) if l.strip().startswith("**Stages**"))
        for r in mdlib.table_dicts(head[at:]):
            stages.append({"stage": r.get("stage", ""), "status": r.get("status", ""), "output": mdlib.links(r.get("output", "")),
                           "challenges": mdlib.links(r.get("challenges", ""))})
    context = mdlib.links(mdlib.labelled(head, "Context"))
    short, short_ids, short_from = in_short(blocks, feat)

    ap = blocks.get("Chosen Approach", [])
    implied = mdlib.links(mdlib.labelled(ap, "Implied consequences, agreed"))
    rejected = [{"alt": mdlib.links(r.get("alternative", "")), "why": mdlib.links(r.get("why rejected", "")), "proposal": mdlib.ids_in(r.get("proposal", ""))}
                for r in mdlib.table_dicts(blocks.get("Rejected Alternatives", []))]
    sc = blocks.get("Scope / Non-Goals", [])
    scope_in = mdlib.links(mdlib.labelled(sc, "In scope"))
    cds = [{"id": r.get("#", ""), "decision": mdlib.links(r.get("decision", "")), "outcome": mdlib.links(r.get("outcome", "")),
            "proposal": mdlib.ids_in(mdlib.links(r.get("proposal", ""))), "proposalText": mdlib.links(r.get("proposal", ""))}
           for r in mdlib.table_dicts(blocks.get("Resolved Critical Decisions", [])) if r.get("#")]
    nbs = [{"id": r.get("#", ""), "item": mdlib.links(r.get("item", "")), "applied": mdlib.links(r.get("applied in plan", "")),
            "alt": mdlib.links(r.get("alternative", "")), "proposal": mdlib.ids_in(mdlib.links(r.get("proposal", "")))}
           for r in mdlib.table_dicts(blocks.get("Non-Blocking Review Items", [])) if r.get("#")]
    pressure = [{"area": mdlib.links(r.get("area", "")), "pressure": mdlib.links(r.get("pressure", "")), "handling": mdlib.links(r.get("handling", ""))}
                for r in mdlib.table_dicts(blocks.get("Architectural Pressure Points", []))]
    ip = blocks.get("Implementation Plan", [])
    affected = [{"file": mdlib.links(r.get("file", "")), "status": re.sub(r"\*", "", r.get("status", "")),
                 "area": mdlib.links(next((v for k, v in r.items() if k not in ("file", "status")), ""))}
                for r in mdlib.table_dicts(blocks.get("Affected Files", []))]
    changelog = [{"rev": r.get("rev", ""), "date": r.get("date", ""), "change": mdlib.links(r.get("change", "")),
                  "ids": mdlib.ids_in(r.get("ids", "")), "source": r.get("source", "")}
                 for r in mdlib.table_dicts(blocks.get("Change Log", []))]
    open_items = [mdlib.links(b) for b in mdlib.bullets(next((b for h, b in blocks.items() if h.startswith("Open Items")), []))]
    left_out = [h for h, b in blocks.items() if any("_Left out" in l for l in b)]
    return {
        "title": title, "status": mdlib.links(status), "draft": draft, "stage": hf.get("stage", ""), "next": mdlib.links(hf.get("next", "")),
        "revision": rev.group(1) if rev and not draft else "", "verified": mdlib.links(hf.get("base branch", "")),
        "context": context, "stages": stages, "inShort": short, "inShortIds": short_ids, "inShortFrom": short_from,
        "requirements": grouped(blocks.get("Requirements", [])),
        "approach": items(ap), "implied": implied, "rejected": rejected,
        "scopeIn": scope_in, "scope": items(sc),
        "constraints": grouped(blocks.get("Constraints", [])),
        "repoFacts": repo_facts(blocks.get("Repo Facts Verified", [])),
        "cds": cds, "nbs": nbs, "pressure": pressure,
        "prereq": mdlib.links(mdlib.labelled(ip, "Prerequisites")), "order": mdlib.links(mdlib.labelled(ip, "Order")),
        "steps": steps(ip), "affected": affected, "openItems": open_items, "changelog": changelog, "leftOut": left_out,
        **mdlib.stats(text),
    }


def extract(*args):
    return ranges(_extract(*args))
