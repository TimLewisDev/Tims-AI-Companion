"""Familiarisation -> the model the Familiarisation viewer draws.

The document describes the code as it is: The question, In short, How it works today
(numbered ### steps with paragraphs, tables, a text diagram), Key parts (a table), Data
and contracts, Rules the code imposes, Gotchas, Open questions ("... (from: topic)")
and Not covered. About a third of it is path:line references; the model keeps them in
the text (the viewer drops them at the reading depths) and counts them.
"""
import re
from . import mdlib

KINDS = ["Familiarisation"]


def blocks(lines):
    """Lines -> [{t: p|list|table|code|h, ...}] in order."""
    out, i, buf = [], 0, []

    def flush():
        if buf:
            out.append({"t": "p", "text": mdlib.links(" ".join(x.strip() for x in buf))})
            buf.clear()
    while i < len(lines):
        l = lines[i]
        f = mdlib.FENCE.match(l)
        if f:
            flush()
            j = i + 1
            while j < len(lines) and not (lines[j].startswith(f.group(1)) and lines[j].strip() == f.group(1)):
                j += 1
            out.append({"t": "code", "text": "\n".join(lines[i + 1:j])})
            i = j + 1
            continue
        if mdlib.is_row(l) and i + 1 < len(lines) and mdlib.SEP.match(lines[i + 1]):
            flush()
            j = i
            while j < len(lines) and mdlib.is_row(lines[j]):
                j += 1
            t = mdlib.tables(lines[i:j])[0]
            out.append({"t": "table", "head": t["head"], "rows": [[mdlib.links(c) for c in r] for r in t["rows"]]})
            i = j
            continue
        if re.match(r"^\s*([-*]|\d+\.)\s", l):
            flush()
            j = i
            while j < len(lines) and (re.match(r"^\s*([-*]|\d+\.)\s", lines[j]) or (lines[j].startswith("  ") and lines[j].strip())):
                j += 1
            out.append({"t": "list", "items": [mdlib.links(b) for b in mdlib.bullets(lines[i:j])]})
            i = j
            continue
        if l.startswith("#"):
            flush()
            out.append({"t": "h", "text": mdlib.links(l.lstrip("#").strip())})
            i += 1
            continue
        if not l.strip():
            flush()
        else:
            buf.append(l)
        i += 1
    flush()
    return out


def items(lines):
    return [mdlib.links(b) for b in mdlib.bullets(lines)]


def extract(path, feat, kind):
    text = mdlib.read(path)
    lines = text.split("\n")
    title = next((l[2:].strip() for l in lines if l.startswith("# ")), "")
    head = mdlib.heading_blocks(lines, 2)[0][1]
    f = mdlib.fields(head)
    status = f.get("status", "")
    ch = re.search(r"Challenged:\*?\*?\s*(.*)$", status)
    challenged = (ch.group(1) if ch else f.get("challenged", "")).strip()
    written = re.match(r"^Written\s+([\d-]+)", status)
    how = mdlib.section(lines, "How it works today")
    hb = mdlib.heading_blocks(how, 3)
    intro = blocks(hb[0][1])
    steps = []
    for h, body in hb[1:]:
        m = re.match(r"^(\d+[a-z]?)\.\s*(.*)$", h or "")
        bl = blocks(body)
        steps.append({"n": m.group(1) if m else "", "title": mdlib.links(m.group(2) if m else h), "blocks": bl,
                      "refs": len(mdlib.code_refs("\n".join(body))), "words": mdlib.words("\n".join(body))})
    key_parts = [{"part": mdlib.links(r.get("part", "")), "role": mdlib.links(r.get("role", "")), "where": mdlib.links(r.get("where", ""))}
                 for r in mdlib.table_dicts(mdlib.section(lines, "Key parts"))]
    oq = []
    for b in items(mdlib.section(lines, "Open questions")):
        m = re.match(r"^(.*?)\s*\(from:\s*([^)]*)\)[.\s]*$", b, re.S)
        oq.append({"text": m.group(1) if m else b, "from": m.group(2) if m else ""})
    not_covered = mdlib.section(lines, "Not covered")
    refs = len(mdlib.code_refs(text))
    in_short = items(mdlib.section(lines, "In short"))
    question = [mdlib.links(p) for p in mdlib.paragraphs(mdlib.section(lines, "The question"))]
    return {
        "title": mdlib.links(re.sub(r":\s*Familiarisation$", "", title)),
        "status": status, "written": written.group(1) if written else "", "challenged": mdlib.links(challenged),
        "readAt": mdlib.links(f.get("read at", "")), "purpose": mdlib.links(f.get("purpose", "")), "repo": mdlib.links(f.get("repo", "")),
        "focusLog": mdlib.links(f.get("focus log", "")),
        "question": question, "inShort": in_short, "intro": intro, "steps": steps, "keyParts": key_parts,
        "contracts": items(mdlib.section(lines, "Data and contracts")),
        "rules": items(mdlib.section(lines, "Rules the code imposes")),
        "gotchas": items(mdlib.section(lines, "Gotchas")),
        "openQuestions": oq,
        "notCovered": [mdlib.links(p) for p in mdlib.paragraphs([l for l in not_covered if not re.match(r"^\s*[-*]\s", l)])] + items(not_covered),
        "refs": refs, "humanWords": mdlib.words(" ".join(in_short + question)), **mdlib.stats(text),
    }
