"""Lite Brief -> the model the Lite Brief viewer draws.

The brief's work unit and task cards have the breakdown's shape, so they come from
k_breakdown.parse_units (every card kept whole: a brief has a handful). The rest is
the brief's own: Goal, Acceptance (A1 … with their block ids), How it works today,
The change (each decision normalised to label · chosen · by · considered, from the
five ways the real briefs mark who chose and what else was considered), Not in scope
and Open items (with "Revision N: …" notes kept apart).
"""
import re
from . import mdlib
from . import k_breakdown

KINDS = ["Lite Brief"]


class _Every:
    def __contains__(self, _):
        return True


EVERY = _Every()

ENGINEER = re.compile(r"\*Engineer\*|\(chosen by the engineer\)|chosen by the engineer|\bthe engineer chose\b|\bengineer chose\b|engineer's call|\(engineer\)", re.I)
SLICING = re.compile(r"\(Slicing\.\)|this brief's slicing|open to correction", re.I)
QUICK = re.compile(r"Default applied \(quick\)", re.I)
CODE = re.compile(r"the code settles this", re.I)
MARK = re.compile(r"\s*\*Engineer\.?\*\.?\s*")


def considered(text):
    """(text without its alternatives, the alternatives) — "Options: …" / "Considered: …" / "(options: …)"."""
    m = re.search(r"\s*\((?:options?|considered):\s*([^()]*(?:\([^()]*\)[^()]*)*)\)", text, re.I)
    if m:
        return (text[:m.start()] + text[m.end():]).strip(), m.group(1).strip()
    m = re.search(r"\s*(?:Options?|Considered):\s*(.*?)(?=(?:\s+\(Slicing\.\)|$))", text)
    if m:
        alt = m.group(1).strip()
        return (text[:m.start()] + " " + text[m.end():]).strip(), alt
    return text, ""


def decision(b, default_by):
    first = b.split("\n")[0]
    rest_lines = " ".join(x.strip() for x in b.split("\n")[1:])
    m = re.match(r"^\*\*(.+?)\*\*\s*(.*)$", first)
    if not m:
        return None
    label = m.group(1).strip().rstrip(":.").strip()
    text = (m.group(2) + " " + rest_lines).strip()
    text = re.sub(r"^[:.]\s*", "", text)
    by = "you" if ENGINEER.search(text) or MARK.search(text) else "default (quick)" if QUICK.search(text) \
        else "the brief" if SLICING.search(text) else "the code" if CODE.search(text) else default_by
    text = re.sub(r"^\(chosen by the engineer\):?\s*", "", text)
    text = re.sub(r"^—\s*chosen by the engineer\s*", "", text)
    # "<choice>. Options: <alternatives>. *Engineer.* <more about the choice>" — the marker ends the alternatives;
    # "*Engineer* chose X; Y is this brief's slicing." after it is a note on who chose which part
    mk = MARK.search(text)
    before, after = (text[:mk.start()], text[mk.end():].strip()) if mk else (text, "")
    chosen, alt = considered(before)
    note = ""
    if re.match(r"^chose\b", after, re.I):
        note, after = "You " + after, ""
    chosen = (chosen + " " + after).strip()
    chosen = re.sub(r"\s*\(Slicing\.\)", "", chosen)
    chosen = re.sub(r"^[:.—-]\s*", "", chosen).strip()
    return {"label": mdlib.links(label), "chosen": mdlib.links(chosen), "by": by, "considered": mdlib.links(alt.rstrip(".")),
            "note": mdlib.links(note), "text": mdlib.links(text), "revision": bool(re.match(r"^Revision \d", label))}


def extract(path, feat, kind):
    text = mdlib.read(path)
    lines = text.split("\n")
    head = mdlib.fields(mdlib.heading_blocks(lines, 2)[0][1])
    title = next((l[2:].strip() for l in lines if l.startswith("# ")), "")
    acc = []
    for l in mdlib.section(lines, "Acceptance"):
        m = re.match(r"^- \*\*(A\d+)\*\*\s*(.*?)\s*(\^a\d+)?\s*$", l)
        if m:
            acc.append({"id": m.group(1), "text": mdlib.links(m.group(2))})
    change = mdlib.section(lines, "The change")
    lead = " ".join(mdlib.paragraphs([l for l in change if not re.match(r"^\s*[-*] ", l) and not re.match(r"^\s{2,}", l)]))
    default_by = "you" if re.search(r"all (?:chosen )?by the engineer|all chosen by the engineer", lead, re.I) else ""
    decisions = [d for d in (decision(b, default_by) for b in mdlib.bullets(change)) if d]
    open_items, revisions = [], []
    for b in mdlib.bullets(mdlib.section(lines, "Open items")):
        (revisions if re.match(r"^Revision \d", b) else open_items).append(mdlib.links(b))
    units = k_breakdown.parse_units(lines, full_set=EVERY)  # a brief has a handful of cards: keep each whole
    wu_rows = mdlib.table_dicts(mdlib.section(lines, "Work Units"))
    for u in units:
        r = next((r for r in wu_rows if r.get("id") == u["id"]), {})
        u["outcome"] = mdlib.links(next((v for k, v in r.items() if k.startswith("after")), ""))
        if re.sub(r"\W+", "", u["outcome"].lower()) == re.sub(r"\W+", "", u["name"].lower()):
            u["outcome"] = ""  # the cell repeats the unit's name; "After this you can <name>" would not read
    today = mdlib.section(lines, "How it works today")
    rev = re.search(r"\d+", head.get("revision", ""))
    return {
        "title": title, "revision": rev.group(0) if rev else "",
        "repo": mdlib.links(head.get("repo", "")), "buildCheck": mdlib.links(head.get("build check", "")),
        "readAt": mdlib.links(head.get("read at", "")), "source": mdlib.links(head.get("source", "")),
        "goal": mdlib.links(" ".join(mdlib.paragraphs(mdlib.section(lines, "Goal")))),
        "acceptance": acc,
        "today": {"lead": mdlib.links(" ".join(mdlib.paragraphs([l for l in today if not l.startswith("- ")]))),
                  "items": [mdlib.links(b) for b in mdlib.bullets(today)]},
        "changeLead": mdlib.links(lead), "decisions": [d for d in decisions if not d["revision"]],
        "revisions": revisions + [d["text"] for d in decisions if d["revision"]],
        "notInScope": [mdlib.links(b) for b in mdlib.bullets(mdlib.section(lines, "Not in scope"))],
        "openItems": open_items,
        "units": units,
        **mdlib.stats(text),
    }
