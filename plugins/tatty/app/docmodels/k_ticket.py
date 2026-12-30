"""Ticket -> the model the Ticket viewer draws.

A Ticket is a copy of where the feature came from, written by Tatty in one of several
shapes: a Tasks card (H1, bold-key bullets, ## Description with ### parts, an
acceptance list), a stack of cards (## Cards, then one ## <id>: <title> per card), a
design document (an italic provenance line, then the document with its own H1s), a
Jira issue or an intake box. The model keeps what a person reads: where it came from,
the ask, its parts, its acceptance criteria and, for a stack, its cards.
"""
import re
from . import mdlib

KINDS = ["Ticket"]


def checklist(lines):
    out = []
    for b in mdlib.bullets(lines):
        first = b.split("\n")[0]
        out.append(mdlib.links(re.sub(r"^\[[ xX]\]\s*", "", first)))
    return out


def parts_of(lines, level):
    """[{title, paras, bullets}] of the headings at this level inside lines (the text
    before the first one is returned as title "")."""
    out = []
    for h, body in mdlib.heading_blocks(lines, level):
        paras = [mdlib.links(p) for p in mdlib.paragraphs([l for l in body if not re.match(r"^\s*([-*]|\d+\.)\s", l) and not l.startswith("#")])]
        bl = [mdlib.links(re.sub(r"^\[[ xX]\]\s*", "", b)) for b in mdlib.bullets(body)]
        if h is None and not paras and not bl:
            continue
        out.append({"title": mdlib.links(h or ""), "paras": paras, "bullets": bl})
    return out


def acceptance(lines):
    """Bullets under the first heading (any level) whose text mentions acceptance."""
    for lvl in (2, 3, 4):
        for h, body in mdlib.heading_blocks(lines, lvl):
            if h and "acceptance" in h.lower():
                sub = mdlib.heading_blocks(body, lvl + 1)[0][1]
                return checklist(sub)
    return []


def card(id_, title, body):
    f = mdlib.fields(mdlib.heading_blocks(body, 3)[0][1])
    desc = mdlib.section(body, "Description", 3)
    story = " ".join(mdlib.paragraphs(desc))
    return {
        "id": id_, "title": mdlib.links(title), "type": f.get("type", ""), "status": f.get("status", ""),
        "labels": f.get("labels", ""), "story": mdlib.links(f.get("story", "")),
        "ask": mdlib.links(story), "details": [mdlib.links(p) for p in mdlib.paragraphs(mdlib.section(body, "Details", 3))],
        "acceptance": checklist(mdlib.section(body, "Acceptance criteria", 3)),
    }


# Any other drive-letter path left after mdlib's scrub (a ticket's Working folder names the folder the
# session runs in, which can be any project on the machine)
LOCAL = re.compile(r"(?i)\b[A-Z]:[/\\][^\s`)\"'|>,]+")


# A ticket or card linked to the feature afterwards (server.py's linked_block): between markers, under a
# "## Linked Jira ticket KEY" heading, its own headings one level down
LINKED = re.compile(r"<!-- tatty:linked-(jira|task) (\S+) -->\n(.*?)<!-- /tatty:linked-\1 \2 -->\n?", re.S)
LINKED_KIND = {"jira": "Jira issue", "task": "Tasks card"}


def linked_text(body):
    """A linked block's text as the ticket it was: its own heading dropped, its headings one level up again."""
    lines = body.split("\n")
    first = next((i for i, l in enumerate(lines) if l.strip()), None)
    if first is not None and re.match(r"^## Linked ", lines[first]):
        lines = lines[first + 1:]
    return "\n".join(re.sub(r"^#(#+ )", r"\1", l) for l in lines)


def extract(path, feat, kind):
    """The feature's Ticket: the ticket it was started from, with the tickets linked to it afterwards in `linked`
    (each a ticket model of its own, with `linkedAs` naming its kind, jira or task). A Ticket holding only
    linked tickets gives the first as the main one, with noMain."""
    text = LOCAL.sub("<local folder>", mdlib.read(path))
    linked = []
    for lk, key, body in LINKED.findall(text):
        t = one_ticket(linked_text(body))
        t["key"] = t["key"] or key
        t["linkedAs"] = lk
        if t["origin"] == "Ticket":
            t["origin"] = LINKED_KIND[lk]
        linked.append(t)
    main_text = LINKED.sub("", text)
    if linked and not main_text.strip():
        m = dict(linked[0], noMain=True)
        rest = linked[1:]
    else:
        m = one_ticket(main_text)
        rest = linked
    m["linked"] = rest
    m.update(mdlib.stats(text))  # the reading time covers every ticket
    return m


def one_ticket(text):
    lines = text.split("\n")
    h1s = [i for i, l in enumerate(lines) if l.startswith("# ")]
    first = lines[h1s[0]][2:].strip() if h1s else ""
    m = re.match(r"^(\S+?):\s*(.*)$", first)
    key, title = (m.group(1), m.group(2)) if m else ("", first)
    start = h1s[0] + 1 if h1s else 0
    # the head: up to the first ## heading or the second H1
    stop = next((i for i in range(start, len(lines)) if lines[i].startswith("## ") or lines[i].startswith("# ")), len(lines))
    head = lines[start:stop]
    f = mdlib.fields(head)
    prov = next((l.strip().strip("_") for l in head if re.match(r"^_From the ", l.strip())), "")
    if prov:
        origin = "Design document"
    elif re.search(r"stack", f.get("type", ""), re.I):
        origin = "Bug stack" if "bug" in f.get("type", "").lower() else "Stack of cards"
    elif "jira" in f:
        origin = "Jira issue"
    elif "copied from tatty tasks" in f:
        origin = "Tasks card"
    elif "typed in" in f:
        origin = "Typed into Tatty"
    else:
        origin = "Ticket"
    copied = f.get("copied from tatty tasks", "") or f.get("copied from jira", "") or f.get("created", "")
    if prov:
        pm = re.search(r"copied (\d{4}-\d\d-\d\d)", prov)
        copied = pm.group(1) if pm else copied
    meta = [[k, mdlib.links(v)] for k, v in f.items() if k not in ("copied from tatty tasks", "copied from jira")]

    body_lines = lines[stop:]
    cards, parts, desc_paras = [], [], []
    working = " ".join(mdlib.paragraphs(mdlib.section(body_lines, "Working folder")))
    if prov:
        # a design document: its own H1s are its parts
        parts = []
        for h, b in mdlib.heading_blocks(body_lines, 1):
            paras = [mdlib.links(p) for p in mdlib.paragraphs([l for l in b if not re.match(r"^\s*([-*]|\d+\.)\s", l)])]
            bl = [mdlib.links(x) for x in mdlib.bullets(b)]
            if h is None and not paras and not bl:
                continue
            parts.append({"title": mdlib.links((h or "").rstrip(".")), "paras": paras, "bullets": bl})
        desc_paras = parts[0]["paras"] if parts else []
    else:
        desc = mdlib.section(body_lines, "Description")
        desc_paras = [mdlib.links(p) for p in mdlib.paragraphs(mdlib.heading_blocks(desc, 3)[0][1]) if p.strip() != "*(none)*"]
        parts = [p for p in parts_of(desc, 3) if p["title"] and "acceptance" not in p["title"].lower()]
        for h, b in mdlib.heading_blocks(body_lines, 2):
            cm = re.match(r"^([A-Z]+-\d+):\s*(.*)$", h or "")
            if cm and h.split(":")[0] != key:
                cards.append(card(cm.group(1), cm.group(2), b))
    order = [{"id": c["id"], "type": c["type"], "title": c["title"]} for c in cards]
    cards_note = " ".join(p for p in mdlib.paragraphs(mdlib.section(body_lines, "Cards")) if not re.match(r"^\d+\.", p))
    acc = [] if cards else acceptance(body_lines)  # a stack's criteria are its cards'
    ask = desc_paras[0] if desc_paras else (parts[0]["paras"][0] if parts and parts[0]["paras"] else "")
    return {
        "key": key, "title": mdlib.links(title), "origin": origin, "provenance": mdlib.links(prov), "copied": copied,
        "meta": meta, "ask": ask, "description": desc_paras, "parts": parts, "acceptance": acc,
        "cards": cards, "cardsNote": mdlib.links(cards_note), "cardOrder": order,
        "working": mdlib.links(working), **mdlib.stats(text),
    }
