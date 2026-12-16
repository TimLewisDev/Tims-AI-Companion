"""The feature's ID index: every planning ID, where it is defined, a short gloss, its
text for a hover card, and the IDs it points at (refs). The viewers' kit works out the
other direction (what points at an ID) and draws the Trace drawer from both.

Refs are taken only from the parts of an item that are relations, not from every
mention: a task's Traces to / Depends on / Plan step rows, a unit's Tasks and Depends
on, a proposal's Decides row and the proposal it reopens, a challenge's Target and
Resolution, a requirement's own statement, a plan step's Done when items.
"""
import re
from . import mdlib

KINDS = ["items"]


def put(out, id_, kind, title, text="", refs=(), extra=None):
    if not id_ or id_ in out:
        return
    t, hist = mdlib.history(mdlib.links(text or title))
    out[id_] = {"kind": kind, "title": mdlib.short(mdlib.links(title), 110), "gloss": mdlib.short(mdlib.links(title), 60),
                "text": mdlib.short(t, 700), "refs": [r for r in refs if r != id_]}
    if hist:
        out[id_]["history"] = hist
    if extra:
        out[id_].update(extra)


def plan(path, out):
    lines = mdlib.read(path).split("\n")
    # R / A / S / C items: "- **R1:** text ^r1" with sub-bullets
    for i, l in enumerate(lines):
        m = re.match(r"^- \*\*((?:R|A|S|C)\d+[a-z]?)(?: \(removed[^)]*\))?:?\*\*:?\s*(.*)$", l)
        if not m:
            continue
        body = [m.group(2)]
        j = i + 1
        while j < len(lines) and lines[j].startswith("  "):
            body.append(lines[j].strip())
            j += 1
        text = re.sub(r"\s*\^[a-z]+\d+[a-z]?\s*$", "", " ".join(body))
        clean, _ = mdlib.history(mdlib.links(text))
        put(out, m.group(1), "Tech Plan", mdlib.first_sentence(clean, 140), text, mdlib.ids_in(mdlib.links(text)))
    # CD / NB rows
    for t in mdlib.tables(lines):
        for r in t["rows"]:
            if r and re.fullmatch(r"(CD|NB)\d+", r[0]):
                text = " — ".join(x for x in r[1:3] if x)
                put(out, r[0], "Tech Plan", r[1], text, mdlib.ids_in(mdlib.links(" ".join(r[1:]))))
    # §N steps
    for h, body in mdlib.heading_blocks(lines, 3):
        m = re.match(r"^(§\d+[a-z]?)\.?\s+(.*)$", h or "")
        if m:
            done = mdlib.after_label(body, "Done when:") or mdlib.after_label(body, "Done when")
            put(out, m.group(1), "Tech Plan", m.group(2), m.group(2), mdlib.ids_in(mdlib.links(" ".join(done))))


def proposals(path, out):
    lines = mdlib.read(path).split("\n")
    for h, body in mdlib.heading_blocks(lines, 2):
        m = re.match(r"^(P\d+)\s+[—–-]+\s+(.*)$", h or "")
        if not m:
            continue
        q = m.group(2)
        reopens = re.match(r"^Reopens (P\d+) because (.*?):\s*(.*)$", q)
        title = reopens.group(3) if reopens else q
        kv = mdlib.kv_table(body)
        refs = mdlib.ids_in(mdlib.links(kv.get("decides", "")))
        if reopens:
            refs.insert(0, reopens.group(1))
        status = re.sub(r"\s*\(.*$", "", kv.get("status", ""))
        put(out, m.group(1), "Tech Proposals", title, " ".join(mdlib.after_label(body, "The question") or []) or title, refs,
            {"status": status})


def challenges(path, out):
    lines = mdlib.read(path).split("\n")
    for h, body in mdlib.heading_blocks(lines, 3):
        m = re.match(r"^(CH\d+)\s+[—–-]+\s+(.*)$", h or "")
        if not m:
            continue
        f = mdlib.fields(body)
        refs = mdlib.ids_in(mdlib.links(f.get("target", ""))) + mdlib.ids_in(mdlib.links(f.get("resolution", "")))
        put(out, m.group(1), "Challenges", m.group(2), f.get("why it may be wrong", ""), list(dict.fromkeys(refs)),
            {"outcome": f.get("outcome", "").split(" ")[0], "severity": f.get("severity", "")})


def breakdown(path, out, kind):
    lines = mdlib.read(path).split("\n")
    for h, body in mdlib.heading_blocks(lines, 2):
        m = re.match(r"^(WU\d+[a-z]?)\s+[—–-]+\s+(.*)$", h or "")
        if m:
            kv = mdlib.kv_table(body)
            plain = mdlib.labelled(body, "In plain English")
            put(out, m.group(1), kind, m.group(2), plain, mdlib.ids_in(kv.get("tasks", "") + " " + kv.get("depends on", "")))
        for h3, b3 in mdlib.heading_blocks(body, 3):
            t = re.match(r"^(T\d+[a-z]?)\s+[—–-]+\s+(.*)$", h3 or "")
            if t:
                kv = mdlib.kv_table(b3)
                rel = mdlib.links(" ".join([kv.get("traces to", ""), kv.get("depends on", ""), kv.get("plan step", ""), kv.get("work unit", "")]))
                put(out, t.group(1), kind, t.group(2), mdlib.labelled(b3, "In plain English"), mdlib.ids_in(rel),
                    {"executor": kv.get("executor", "")})
    # Lite Brief acceptance items "- **A1** text ^a1"
    for l in lines:
        m = re.match(r"^- \*\*(A\d+)\*\*\s*(.*?)\s*(\^a\d+)?\s*$", l)
        if m:
            put(out, m.group(1), kind, m.group(2), m.group(2))


def status(path, out):
    lines = mdlib.read(path).split("\n")
    sec = []
    on = False
    for l in lines:
        if l.startswith("# "):
            on = l.strip().lower().startswith("# decisions taken")
            continue
        if on:
            sec.append(l)
    for r in mdlib.table_dicts(sec):
        id_ = r.get("#", "")
        if re.fullmatch(r"D\d+", id_):
            put(out, id_, "Task Status", r.get("decision", ""), r.get("decision", "") + " — " + r.get("resolution", ""),
                mdlib.ids_in(r.get("tasks / units", "")))


def debug(path, out, kind):
    lines = mdlib.read(path).split("\n")
    for r in mdlib.table_dicts(mdlib.section(lines, "Hypotheses")):
        if re.fullmatch(r"H\d+", r.get("id", "")):
            put(out, r["id"], kind, r.get("hypothesis", ""), r.get("hypothesis", ""), [], {"status": r.get("status", "")})


def review(path, out):
    lines = mdlib.read(path).split("\n")
    for h, body in mdlib.heading_blocks(lines, 2):
        m = re.match(r"^(RS\d+)\s+[—–-]+\s+(.*)$", h or "")
        if m:
            f = mdlib.fields(body)
            put(out, m.group(1), "Review Suggestions", m.group(2), m.group(2), [], {"severity": f.get("severity", "")})


def iterations(path, out):
    lines = mdlib.read(path).split("\n")
    for h, body in mdlib.heading_blocks(lines, 2):
        m = re.match(r"^(\d+)\.\s+(.*)$", h or "")
        if m:
            f = mdlib.fields(body)
            put(out, "FI" + m.group(1), "Future Iterations", m.group(2), f.get("description", ""), mdlib.ids_in(mdlib.links(f.get("why excluded", ""))))


def index(docs):
    out = {}
    if "Tech Plan" in docs:
        plan(docs["Tech Plan"], out)
    if "Tech Proposals" in docs:
        proposals(docs["Tech Proposals"], out)
    if "Challenges" in docs:
        challenges(docs["Challenges"], out)
    for k in ("Task Breakdown", "Lite Brief"):
        if k in docs:
            breakdown(docs[k], out, k)
    if "Task Status" in docs:
        status(docs["Task Status"], out)
    for k in ("Debug Log", "Debug Report"):
        if k in docs:
            debug(docs[k], out, k)
    if "Review Suggestions" in docs:
        review(docs["Review Suggestions"], out)
    if "Future Iterations" in docs:
        iterations(docs["Future Iterations"], out)
    return out
