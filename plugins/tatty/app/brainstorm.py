#!/usr/bin/env python3
"""A brainstorm: a feature talked through with Tatty a section at a time, and the only writer of its files.

One folder per brainstorm, <root>/brainstorms/<name>/:

    brainstorm.json              what Tatty keeps about it (below)
    Overview.md                  the whole feature, in words: what it is, why, how its sections fit
    sections/<id>.md             one section's text: free prose, its headings starting at ##
    sources/<file>               copies of the documents it started from (the chat may Read them)
    .tt/history/<id>/<rev>.md    earlier versions of a text, the newest last (Undo takes it back)
    .tt/sessions.json            the chats held on it: {"<id>": ["c-...", ...]} ("overview" is the whole feature's)

brainstorm.json:

    {"version": 1, "title", "rev", "created",
     "overview": {"summary", "open": [...], "dismissed": [...], "rev", "hash", "updated", "by", "changed": [...]},
     "order": ["<id>", ...],
     "sections": {"<id>": {"title", "status": proposed|idea|drafting|agreed, "summary", "open": [...],
                           "rev", "hash", "updated", "by": tatty|you, "changed": [...]}},
     "sources": [{"file", "from": file|document, "name"}],
     "code": ["<folder>", ...],      the codebases a session may read (the current truth of the systems)
     "findings": [{"claim", "file", "at"}],  what threads learnt from the code, shared with every new thread
     "exports": [{"doc", "updated", "rev", "at"}]}

A part's `answers` are agreed answers to its open questions, waiting to be worked into its text:
[{"id", "question", "answer", "heading", "from": you|thread, "chat", "at"}]. The person types one (Answer...), or a
thread settles one (a chat on one question, `.tt/threads.json` lists them per part); `worked_in` takes them off once a
merge has written them into the text. A thread's reply ends with

    ```tatty-thread
    {"status": "talking|resolved", "answer": "...", "heading": "...", "findings": [{"claim", "file"}], "picks": [...]}
    ```

`dismissed` is the open questions the person set aside as not helpful: they leave `open` and stay out of it until
the person restores one.
`changed` is the paragraphs (as written) that Tatty's last rewrite added or changed, so the page can mark
them; it is cleared when the person edits the text. A planning session's reply ends with a JSON block

    ```tatty-brainstorm
    {"section": "<id>|overview", "summary": "...", "status": "...", "open": [...], "picks": [...],
     "propose": [{"id", "title", "summary"}], "for": [{"section": "<id or title>", "question": "..."}]}
    ```

and, only once the person has agreed, the section's whole new text in a fence of four (or more) tildes:

    ~~~~tatty-text
    ## ...
    ~~~~

The server applies them through `apply`; nothing else here is touched by a model. A section's session
writes only that section, except that `for` adds open questions to the parts they are about (every open question
lives on its own part's list: `route_questions` moves one written as "For <part>: ..." there too); the whole feature's session writes the Overview and may propose sections. The
command line (`brainstorm.sh check|apply|render|undo ...`) is for tests and people.
"""
import difflib
import hashlib
import json
import os
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import reviewdoc  # noqa: E402  (its Lock: one writer at a time, across processes)

OVERVIEW = "overview"
STATUSES = ("proposed", "idea", "drafting", "agreed")
ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,31}$")
BLOCK = re.compile(r"```tatty-brainstorm[ \t]*\r?\n(.*?)\r?\n[ \t]*```", re.S)
TEXT = re.compile(r"(~{4,})tatty-text[ \t]*\r?\n(.*?)\r?\n[ \t]*\1[ \t]*(?=\r?\n|$)", re.S)
THREAD = re.compile(r"```tatty-thread[ \t]*\r?\n(.*?)\r?\n[ \t]*```", re.S)
MAX_ANSWERS, ANSWER_CAP, HEADING_CAP = 12, 1200, 80
MAX_FINDINGS, CLAIM_CAP, FILE_CAP = 60, 200, 200
MAX_BLOCK = 64 * 1024
MAX_TEXT = 48 * 1024
MAX_SECTIONS = 30
MAX_OPEN, OPEN_CAP = 12, 160
SUMMARY_CAP, TITLE_CAP = 240, 60
MAX_PICKS, PICK_CAP = 4, 60
MAX_CHANGED = 40
MAX_DISMISSED = 40
HISTORY_KEEP = 20


class BrainstormError(Exception):
    pass


# ---------------------------------------------------------------- the files

def lp(p):
    return reviewdoc.lp(Path(p))


def model_path(folder):
    return Path(folder) / "brainstorm.json"


def text_path(folder, sid):
    return Path(folder) / "Overview.md" if sid == OVERVIEW else Path(folder) / "sections" / f"{sid}.md"


def history_dir(folder, sid):
    return Path(folder) / ".tt" / "history" / sid


def sessions_path(folder):
    return Path(folder) / ".tt" / "sessions.json"


def threads_path(folder):
    return Path(folder) / ".tt" / "threads.json"


def blank_part():
    return {"summary": "", "open": [], "dismissed": [], "answers": [], "rev": 0, "hash": "", "updated": 0, "by": "",
            "changed": []}


def same_question(a, b):
    norm = lambda q: " ".join(str(q).lower().split()).rstrip("?. ")
    return norm(a) == norm(b)


# "For Guild help: who can help?" written in one part's list is about another part (the way the skill used to file them)
FOR_PART = re.compile(r"^\s*for\s+(?:the\s+)?(.+?)\s*:\s*(.+?)\s*$", re.I | re.S)


def part_named(data, name):
    """The part a name means: a section's id or title (any case), or the Overview; None when it is none of them."""
    want = " ".join(str(name or "").lower().split())
    if want in (OVERVIEW, "the overview", "the whole feature", "whole feature"):
        return OVERVIEW
    for sid, s in data["sections"].items():
        if want in (sid, " ".join(s["title"].lower().split())):
            return sid
    return None


def add_question(data, sid, q):
    """An open question added to a part (from another part's session): True when it was added (not there already,
    not set aside, and the part has room)."""
    p = part(data, sid)
    q = one_line(q, OPEN_CAP)
    if p is None or not q or len(p["open"]) >= MAX_OPEN:
        return False
    if any(same_question(q, x) for x in p["open"] + p["dismissed"]):
        return False
    p["open"].append(q)
    return True


def route_questions(data):
    """Every open question on the part it is about: one written as "For <part>: ..." on another part's list moves to
    that part's (its prefix taken off). The page shows a part only its own questions, so what still needs settling
    before a section is agreed is that section's list. Run on every write, so older brainstorms are put right too."""
    for sid in [OVERVIEW, *data["order"]]:
        p = part(data, sid)
        keep = []
        for q in p["open"]:
            m = FOR_PART.match(q)
            to = part_named(data, m.group(1)) if m else None
            if to is None:
                keep.append(q)
            elif to == sid:
                keep.append(one_line(m.group(2), OPEN_CAP))  # its own name in front: only the prefix goes
            elif not add_question(data, to, m.group(2)) and part(data, to) and len(part(data, to)["open"]) >= MAX_OPEN:
                keep.append(q)  # no room there: it stays where it was rather than be lost
        p["open"] = keep


def blank(title):
    return {"version": 1, "title": title, "rev": 0, "created": time.time(), "overview": blank_part(),
            "order": [], "sections": {}, "sources": [], "exports": [], "code": [], "findings": []}


def load(folder):
    try:
        data = json.loads(lp(model_path(folder)).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        data = None
    if not isinstance(data, dict):
        return None
    data.setdefault("title", Path(folder).name)
    data.setdefault("rev", 0)
    data["overview"] = {**blank_part(), **(data.get("overview") if isinstance(data.get("overview"), dict) else {})}
    secs = data.get("sections") if isinstance(data.get("sections"), dict) else {}
    data["sections"] = {k: {**blank_part(), "title": k, "status": "idea", **v} for k, v in secs.items() if ID.match(k) and isinstance(v, dict)}
    data["order"] = [k for k in data.get("order") or [] if k in data["sections"]]
    data["order"] += [k for k in data["sections"] if k not in data["order"]]
    for k in ("sources", "exports"):
        data[k] = [e for e in data.get(k) or [] if isinstance(e, dict)]
    data["code"] = [c for c in data.get("code") or [] if isinstance(c, str) and c.strip()]
    data["findings"] = [f for f in data.get("findings") or [] if isinstance(f, dict) and f.get("claim")]
    for p in [data["overview"], *data["sections"].values()]:
        p["answers"] = [a for a in p.get("answers") or [] if isinstance(a, dict) and a.get("id") and a.get("answer")]
    return data


def save(folder, data):
    p = lp(model_path(folder))
    tmp = lp(p.with_name("." + p.name + ".tmp"))
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, p)


def change(folder, how):
    """Read, apply how(data), write, under the lock: what how returned."""
    with reviewdoc.Lock(model_path(folder)):
        data = load(folder)
        if data is None:
            raise BrainstormError(f"no brainstorm in {folder}")
        got = how(data)
        route_questions(data)
        save(folder, data)
        return got


def create(folder, title):
    """A new, empty brainstorm in folder (which must exist)."""
    with reviewdoc.Lock(model_path(folder)):
        if lp(model_path(folder)).exists():
            raise BrainstormError(f"{folder} is a brainstorm already")
        save(folder, blank(title))


def read_text(folder, sid):
    p = lp(text_path(folder, sid))
    try:
        return p.read_bytes().decode("utf-8", "replace").lstrip("\ufeff").replace("\r\n", "\n")
    except OSError:
        return ""


def text_hash(text):
    return hashlib.sha1(str(text or "").replace("\r\n", "\n").strip().encode("utf-8")).hexdigest()[:12]


def write_text(folder, sid, text):
    p = lp(text_path(folder, sid))
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = lp(p.with_name("." + p.name + ".tmp"))
    tmp.write_bytes(text.encode("utf-8"))
    os.replace(tmp, p)


def keep_history(folder, sid, text, rev):
    """Keep a text before it is replaced, so Undo can take it back (only the newest HISTORY_KEEP). An empty one is
    kept too: Undo after a part's first text takes it back to nothing written."""
    d = lp(history_dir(folder, sid))
    d.mkdir(parents=True, exist_ok=True)
    (d / f"{int(rev):04d}.md").write_bytes(text.encode("utf-8"))
    for old in sorted(d.glob("*.md"))[:-HISTORY_KEEP]:
        old.unlink(missing_ok=True)


def history(folder, sid):
    d = lp(history_dir(folder, sid))
    return sorted(d.glob("*.md")) if d.is_dir() else []


def part(data, sid):
    return data["overview"] if sid == OVERVIEW else data["sections"].get(sid)


# ---------------------------------------------------------------- a reply

def parse(reply):
    """The last brainstorm block and the last text fence in a reply: (block or None, text or None, error).
    error says why a block that was there couldn't be read."""
    reply = reply or ""
    found = BLOCK.findall(reply)
    texts = TEXT.findall(reply)
    text = texts[-1][1] if texts else None
    if not found:
        return None, text, ("no tatty-brainstorm block" if text is not None else "")
    raw = found[-1]
    if len(raw.encode("utf-8")) > MAX_BLOCK:
        return None, text, f"the block is over {MAX_BLOCK // 1024} KB"
    try:
        block = json.loads(raw)
    except ValueError as e:
        return None, text, f"the block isn't JSON ({e})"
    if not isinstance(block, dict):
        return None, text, "the block isn't a JSON object"
    return block, text, ""


def strip(reply):
    """The reply as the person reads it: the block and the text fence taken out."""
    out = TEXT.sub("", BLOCK.sub("", reply or ""))
    return re.sub(r"\n{3,}", "\n\n", out).strip()


def lines(v, most, cap):
    items = v if isinstance(v, list) else str(v or "").splitlines()
    return [" ".join(str(x).split())[:cap] for x in items if str(x).strip()][:most]


def one_line(v, cap):
    return " ".join(str(v or "").split())[:cap]


def slug(title, taken):
    base = re.sub(r"[^a-z0-9]+", "-", str(title).lower()).strip("-")[:28] or "section"
    if base == OVERVIEW:
        base = "overview-part"
    sid, n = base, 2
    while sid in taken:
        sid, n = f"{base}-{n}", n + 1
    return sid


def clean(block):
    """A block cut to size (trimmed, never refused for being long): what apply reads."""
    out = {"section": str(block.get("section") or "").strip().lower()}
    if "summary" in block:
        out["summary"] = one_line(block.get("summary"), SUMMARY_CAP)
    if "open" in block:
        out["open"] = lines(block.get("open"), MAX_OPEN, OPEN_CAP)
    if block.get("status") in STATUSES[1:]:
        out["status"] = block["status"]
    picks = lines(block.get("picks"), MAX_PICKS, PICK_CAP)
    out["picks"] = picks if len(picks) >= 2 else []
    props = []
    for p in block.get("propose") or [] if isinstance(block.get("propose"), list) else []:
        if isinstance(p, dict) and one_line(p.get("title"), TITLE_CAP):
            props.append({"id": str(p.get("id") or "").strip().lower(), "title": one_line(p.get("title"), TITLE_CAP),
                          "summary": one_line(p.get("summary"), SUMMARY_CAP)})
    out["propose"] = props[:MAX_SECTIONS]
    elsewhere = []  # questions this session found that are about other parts
    for f in block.get("for") or [] if isinstance(block.get("for"), list) else []:
        if isinstance(f, dict) and str(f.get("section") or "").strip() and one_line(f.get("question"), OPEN_CAP):
            elsewhere.append({"section": str(f["section"]).strip(), "question": one_line(f["question"], OPEN_CAP)})
    out["for"] = elsewhere[:MAX_OPEN]
    return out


def tidy_text(text):
    """A section's text as kept: LF line ends, no outer blank lines, and its headings shifted so the
    biggest is ## (the export puts the section's own title above it at ##, and pushes it down a level)."""
    text = str(text or "").replace("\r\n", "\n").strip("\n")
    fence, levels = False, []
    for ln in text.split("\n"):
        if ln.lstrip().startswith(("```", "~~~")):
            fence = not fence
        elif not fence and (m := re.match(r"^(#{1,6}) ", ln)):
            levels.append(len(m.group(1)))
    shift = 2 - min(levels) if levels and min(levels) < 2 else 0
    if shift:
        out, fence = [], False
        for ln in text.split("\n"):
            if ln.lstrip().startswith(("```", "~~~")):
                fence = not fence
            elif not fence and (m := re.match(r"^(#{1,6}) ", ln)):
                ln = "#" * min(6, len(m.group(1)) + shift) + ln[len(m.group(1)):]
            out.append(ln)
        text = "\n".join(out)
    return text + "\n" if text else ""


def paragraphs(text):
    """A text's blocks (a heading, a paragraph, a list), as written."""
    out, cur = [], []
    for ln in str(text or "").replace("\r\n", "\n").split("\n"):
        if not ln.strip():
            if cur:
                out.append("\n".join(cur))
            cur = []
        elif re.match(r"^#{1,6} ", ln):
            if cur:
                out.append("\n".join(cur))
            out.append(ln)
            cur = []
        else:
            cur.append(ln)
    if cur:
        out.append("\n".join(cur))
    return out


def changed(old, new):
    """The blocks of new that the change from old added or rewrote, as written in new."""
    a, b = paragraphs(old), paragraphs(new)
    got = []
    for tag, _i1, _i2, j1, j2 in difflib.SequenceMatcher(a=a, b=b, autojunk=False).get_opcodes():
        if tag in ("replace", "insert"):
            got += b[j1:j2]
    return got[:MAX_CHANGED]


def apply(folder, session, block, text, seen_hash=None, seen_open=None):
    """Apply a planning session's reply (a cleaned block, and the section's new text or None) for the
    session's own part (a section id, or "overview"): what happened,
    {what: [...], section, rev, picks, error}. `seen_hash` is the text's hash when the turn started:
    a text changed since then (the person edited it) is not overwritten. `seen_open` is the part's open questions
    as the session knew them: one that has arrived since (from another part's session) stays, though the session's
    list leaves it out, since it couldn't have known of it."""
    block = clean(block or {})
    said = {"what": [], "section": session, "picks": block["picks"], "error": "", "rev": 0}

    def how(data):
        p = part(data, session)
        if p is None:
            said["error"] = f"there is no section {session} any more"
            return
        if block["section"] and block["section"] != session:
            said["error"] = (f"the update was for {block['section']}, but this session is on {session}; "
                             "only this one's own part can be changed here")
            return
        old = read_text(folder, session)
        if text is not None and seen_hash is not None and text_hash(old) != seen_hash:
            # the person edited it while the answer was written: keep everything as it is (the summary
            # and the questions describe the text the answer would have written)
            said["error"] = ("the text was edited while this answer was being written, so nothing was changed; "
                             "say it again to have it rewritten from the new text")
            return
        if "summary" in block and block["summary"] != p["summary"]:
            p["summary"] = block["summary"]
            said["what"].append("summary")
        if "open" in block:
            # a question the person set aside as not helpful stays out, even when the session lists it again
            kept = [q for q in block["open"] if not any(same_question(q, d) for d in p["dismissed"])]
            if seen_open is not None:
                kept += [q for q in p["open"] if not any(same_question(q, s) for s in seen_open)
                         and not any(same_question(q, k) for k in kept)]
            if kept != p["open"]:
                p["open"] = kept
                said["what"].append("questions")
        if "status" in block and session != OVERVIEW and p.get("status") != block["status"]:
            p["status"] = block["status"]
            said["what"].append("status")
        if text is not None:
            new = tidy_text(text)
            if len(new.encode("utf-8")) > MAX_TEXT:
                said["error"] = f"the new text is over {MAX_TEXT // 1024} KB, so it wasn't written"
            else:
                if new.strip() != old.strip():
                    keep_history(folder, session, old, p["rev"])
                    write_text(folder, session, new)
                    # (a part's first text is all new: nothing in it is marked)
                    p.update(hash=text_hash(new), updated=time.time(), by="tatty", changed=changed(old, new) if old.strip() else [])
                    p["rev"] += 1
                    said["what"].append("text")
                    if session != OVERVIEW and p.get("status") in ("idea", "proposed"):
                        p["status"] = "drafting"
        if block["for"]:  # the one thing a session may add to another part: an open question about it
            sent = 0
            for f in block["for"]:
                to = part_named(data, f["section"])
                if to is not None and add_question(data, to, f["question"]):
                    sent += to != session
            if sent:
                said["what"].append(f"{sent} question{'s' if sent > 1 else ''} for other sections")
        if block["propose"] and session == OVERVIEW:
            added = 0
            for prop in block["propose"]:
                if len(data["sections"]) >= MAX_SECTIONS:
                    break
                if any(s["title"].lower() == prop["title"].lower() for s in data["sections"].values()):
                    continue
                sid = prop["id"] if ID.match(prop["id"]) and prop["id"] not in data["sections"] and prop["id"] != OVERVIEW \
                    else slug(prop["title"], data["sections"])
                data["sections"][sid] = {**blank_part(), "title": prop["title"], "status": "proposed", "summary": prop["summary"]}
                data["order"].append(sid)
                added += 1
            if added:
                said["what"].append(f"{added} proposed")
        if said["what"]:
            data["rev"] += 1
        said["rev"] = data["rev"]
    change(folder, how)
    return said


# ---------------------------------------------------------------- what the page does (no model)

def add_section(folder, title, summary=""):
    title = one_line(title, TITLE_CAP)
    if not title:
        raise BrainstormError("a section needs a title")

    def how(data):
        if len(data["sections"]) >= MAX_SECTIONS:
            raise BrainstormError(f"a brainstorm holds at most {MAX_SECTIONS} sections")
        sid = slug(title, data["sections"])
        data["sections"][sid] = {**blank_part(), "title": title, "status": "idea", "summary": one_line(summary, SUMMARY_CAP)}
        data["order"].append(sid)
        data["rev"] += 1
        return sid
    return change(folder, how)


def section_op(folder, op, sid, value=None):
    """accept (keep a proposed section), reject / remove (drop it; its text goes to the history),
    rename, status, reorder (value: the full order), undo (the text back to its previous version),
    dismiss (value: an open question, set aside as not helpful: it leaves the list and stays out of it),
    restore (value: a question set aside: it is open again)."""
    def how(data):
        if op == "dismiss":
            p = part(data, sid)
            if p is None:
                raise BrainstormError(f"no section {sid}")
            q = one_line(value, OPEN_CAP)
            if not any(same_question(q, x) for x in p["open"]):
                raise BrainstormError("that question isn't open on this part")
            p["open"] = [x for x in p["open"] if not same_question(q, x)]
            p["dismissed"] = ([x for x in p["dismissed"] if not same_question(q, x)] + [q])[-MAX_DISMISSED:]
        elif op == "restore":  # a question set aside, found helpful after all: open again
            p = part(data, sid)
            if p is None:
                raise BrainstormError(f"no section {sid}")
            q = next((x for x in p["dismissed"] if same_question(value or "", x)), None)
            if q is None:
                raise BrainstormError("that question wasn't set aside on this part")
            if len(p["open"]) >= MAX_OPEN and not any(same_question(q, x) for x in p["open"]):
                raise BrainstormError(f"this part has {MAX_OPEN} open questions already: answer or set one aside first")
            p["dismissed"] = [x for x in p["dismissed"] if not same_question(q, x)]
            if not any(same_question(q, x) for x in p["open"]):
                p["open"] = p["open"] + [q]
        elif op == "reorder":
            order = [s for s in value or [] if s in data["sections"]]
            if sorted(order) != sorted(data["sections"]):
                raise BrainstormError("the order must name every section once")
            data["order"] = order
        elif op == "undo":
            p = part(data, sid)
            if p is None:
                raise BrainstormError(f"no section {sid}")
            hist = history(folder, sid)
            if not hist:
                raise BrainstormError("there is nothing to undo")
            prev = hist[-1].read_bytes().decode("utf-8", "replace")
            write_text(folder, sid, prev)
            hist[-1].unlink()
            p.update(hash=text_hash(prev), updated=time.time(), by="you", changed=[])
            p["rev"] += 1
        else:
            s = data["sections"].get(sid)
            if s is None:
                raise BrainstormError(f"no section {sid}")
            if op == "accept":
                if s["status"] == "proposed":
                    s["status"] = "idea"
            elif op in ("reject", "remove"):
                text = read_text(folder, sid)
                keep_history(folder, sid, text, s["rev"])
                lp(text_path(folder, sid)).unlink(missing_ok=True)
                del data["sections"][sid]
                data["order"] = [x for x in data["order"] if x != sid]
            elif op == "rename":
                title = one_line(value, TITLE_CAP)
                if not title:
                    raise BrainstormError("a section needs a title")
                s["title"] = title
            elif op == "status":
                if value not in STATUSES[1:]:
                    raise BrainstormError("status: idea, drafting or agreed")
                s["status"] = value
            else:
                raise BrainstormError(f"unknown action {op}")
        data["rev"] += 1
    change(folder, how)


def text_saved(folder, sid):
    """The person saved a text on the notepad: note it (the session sees it at its next turn), and drop
    the marks of Tatty's last rewrite."""
    def how(data):
        p = part(data, sid)
        if p is None:
            raise BrainstormError(f"no section {sid}")
        h = text_hash(read_text(folder, sid))
        if h != p["hash"]:
            p.update(hash=h, updated=time.time(), by="you", changed=[])
            p["rev"] += 1
            if sid != OVERVIEW and p.get("status") in ("idea", "proposed"):
                p["status"] = "drafting"
            data["rev"] += 1
    change(folder, how)


def add_source(folder, name, data_bytes, origin):
    """Copy a starting document into sources/ (a name of its own if one is there) and list it."""
    name = re.sub(r'[/\\:*?"<>|]', "-", Path(str(name)).name).strip() or "source.md"
    d = lp(Path(folder) / "sources")
    d.mkdir(parents=True, exist_ok=True)
    stem, suf, n, target = Path(name).stem, Path(name).suffix or ".md", 2, name
    while (d / target).exists():
        target, n = f"{stem} ({n}){suf}", n + 1
    (d / target).write_bytes(data_bytes)

    def how(data):
        data["sources"].append({"file": f"sources/{target}", "from": origin, "name": stem})
        data["rev"] += 1
    change(folder, how)
    return target


def set_code(folder, folder_path, add):
    """List a codebase folder a session may read, or take it off the list (the caller has checked it is a folder)."""
    path = Path(str(folder_path)).as_posix().rstrip("/")

    def how(data):
        data["code"] = [c for c in data["code"] if c != path] + ([path] if add else [])
        data["rev"] += 1
    change(folder, how)


# ---------------------------------------------------------------- answers waiting to be worked in, and threads

def add_answer(folder, sid, question, answer, heading="", origin="you", chat=""):
    """An agreed answer to one of a part's questions, waiting to be worked into its text: its id. A second answer to
    the same question takes the first one's place."""
    question, answer = one_line(question, OPEN_CAP), str(answer or "").strip()[:ANSWER_CAP]
    if not question or not answer:
        raise BrainstormError("an answer needs its question and some words")

    def how(data):
        p = part(data, sid)
        if p is None:
            raise BrainstormError(f"no section {sid}")
        rest = [a for a in p["answers"] if not same_question(a["question"], question)]
        if len(rest) >= MAX_ANSWERS:
            raise BrainstormError(f"{MAX_ANSWERS} answers are waiting already: work them in first")
        aid = "a" + hashlib.sha1(f"{question}|{time.time()}".encode()).hexdigest()[:8]
        p["answers"] = rest + [{"id": aid, "question": question, "answer": answer, "heading": one_line(heading, HEADING_CAP),
                                "from": "thread" if origin == "thread" else "you", "chat": str(chat or "")[:40], "at": time.time()}]
        data["rev"] += 1
        return aid
    return change(folder, how)


def answer_op(folder, sid, op, aid, value=None):
    """edit (value: the answer's new words) or drop an answer waiting to be worked in."""
    def how(data):
        p = part(data, sid)
        if p is None:
            raise BrainstormError(f"no section {sid}")
        a = next((x for x in p["answers"] if x["id"] == aid), None)
        if a is None:
            raise BrainstormError("that answer isn't waiting any more")
        if op == "drop":
            p["answers"] = [x for x in p["answers"] if x["id"] != aid]
        elif op == "edit":
            words = str(value or "").strip()[:ANSWER_CAP]
            if not words:
                raise BrainstormError("an answer needs some words (Drop takes it away)")
            a.update(answer=words, **{"from": "you"})
        else:
            raise BrainstormError(f"unknown action {op}")
        data["rev"] += 1
    change(folder, how)


def worked_in(folder, sid, ids):
    """A merge has written these answers into the text: they leave the tray, and their questions leave the list."""
    def how(data):
        p = part(data, sid)
        if p is None:
            return
        done = [a for a in p["answers"] if a["id"] in ids]
        p["answers"] = [a for a in p["answers"] if a["id"] not in ids]
        p["open"] = [q for q in p["open"] if not any(same_question(q, a["question"]) for a in done)]
        data["rev"] += 1
    change(folder, how)


def add_findings(folder, items):
    """What a thread learnt from the code, kept for every thread after it (newest last, at most MAX_FINDINGS): how
    many were new."""
    clean_items = []
    for f in items or [] if isinstance(items, list) else []:
        if isinstance(f, dict) and one_line(f.get("claim"), CLAIM_CAP):
            clean_items.append({"claim": one_line(f["claim"], CLAIM_CAP), "file": one_line(f.get("file"), FILE_CAP)})
    if not clean_items:
        return 0

    def how(data):
        new = [f for f in clean_items if not any(same_question(f["claim"], g["claim"]) for g in data["findings"])]
        data["findings"] = (data["findings"] + [{**f, "at": time.time()} for f in new])[-MAX_FINDINGS:]
        return len(new)
    return change(folder, how)


def parse_thread(reply):
    """A thread's last tatty-thread block, cleaned: (block or None, error)."""
    found = THREAD.findall(reply or "")
    if not found:
        return None, ""
    raw = found[-1]
    if len(raw.encode("utf-8")) > MAX_BLOCK:
        return None, f"the block is over {MAX_BLOCK // 1024} KB"
    try:
        block = json.loads(raw)
    except ValueError as e:
        return None, f"the block isn't JSON ({e})"
    if not isinstance(block, dict):
        return None, "the block isn't a JSON object"
    picks = lines(block.get("picks"), MAX_PICKS, PICK_CAP)
    return {"status": "resolved" if block.get("status") == "resolved" else "talking",
            "answer": str(block.get("answer") or "").strip()[:ANSWER_CAP], "heading": one_line(block.get("heading"), HEADING_CAP),
            "findings": block.get("findings") if isinstance(block.get("findings"), list) else [],
            "picks": picks if len(picks) >= 2 else []}, ""


def strip_thread(reply):
    out = THREAD.sub("", reply or "")
    return re.sub(r"\n{3,}", "\n\n", out).strip()


def threads(folder):
    """The threads held on each part: {"<id>": ["c-...", ...]}."""
    try:
        got = json.loads(lp(threads_path(folder)).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        got = {}
    return {k: [c for c in v if isinstance(c, str)] for k, v in got.items() if isinstance(v, list)} if isinstance(got, dict) else {}


def add_thread(folder, sid, cid):
    p = threads_path(folder)
    lp(p).parent.mkdir(parents=True, exist_ok=True)
    with reviewdoc.Lock(p):
        got = threads(folder)
        got[sid] = ([c for c in got.get(sid, []) if c != cid] + [cid])[-40:]
        tmp = lp(p.with_name("." + p.name + ".tmp"))
        tmp.write_text(json.dumps(got, indent=2), encoding="utf-8")
        os.replace(tmp, lp(p))


def record_export(folder, doc, updated):
    def how(data):
        data["exports"] = [e for e in data["exports"] if e.get("doc") != doc] + [
            {"doc": doc, "updated": updated, "rev": data["rev"], "at": time.time()}]
    change(folder, how)


def sessions(folder):
    try:
        got = json.loads(lp(sessions_path(folder)).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        got = {}
    return {k: [c for c in v if isinstance(c, str)] for k, v in got.items() if isinstance(v, list)} if isinstance(got, dict) else {}


def add_session(folder, sid, chat):
    p = lp(sessions_path(folder))
    p.parent.mkdir(parents=True, exist_ok=True)
    with reviewdoc.Lock(p):
        got = sessions(folder)
        got[sid] = [c for c in got.get(sid, []) if c != chat] + [chat]
        tmp = lp(p.with_name("." + p.name + ".tmp"))
        tmp.write_text(json.dumps(got, indent=2), encoding="utf-8")
        os.replace(tmp, p)


# ---------------------------------------------------------------- the export

def shift_down(text):
    out, fence = [], False
    for ln in text.split("\n"):
        if ln.lstrip().startswith(("```", "~~~")):
            fence = not fence
        elif not fence and (m := re.match(r"^(#{1,5}) ", ln)):
            ln = "#" + ln
        out.append(ln)
    return "\n".join(out)


def render_design(folder, data=None, when=None):
    """The feature design document: the Overview, then every kept section in order (its text a level
    down under its title), then the open questions and the sources. No model, the same input gives the
    same document."""
    data = data or load(folder)
    if data is None:
        raise BrainstormError(f"no brainstorm in {folder}")
    when = when or time.strftime("%Y-%m-%d")
    kept = [sid for sid in data["order"] if data["sections"][sid]["status"] != "proposed"]
    out = [f"# {data['title']}", "", f"_Written in Tatty's Brainstorm, exported {when}._", ""]
    ov = read_text(folder, OVERVIEW).strip()
    if data["overview"]["summary"]:
        out += [f"> {data['overview']['summary']}", ""]
    if ov:
        out += ["## Overview", "", shift_down(tidy_text(ov)).strip(), ""]
    if kept:
        out += ["## Sections", ""] + [f"{i}. **{data['sections'][s]['title']}**" + (f": {data['sections'][s]['summary']}" if data['sections'][s]['summary'] else "")
                                      for i, s in enumerate(kept, 1)] + [""]
    for sid in kept:
        s = data["sections"][sid]
        body = read_text(folder, sid).strip()
        out += [f"## {s['title']}", ""]
        if s["summary"]:
            out += [f"_{s['summary']}_", ""]
        out += [shift_down(tidy_text(body)).strip() if body else "_Not written yet._", ""]
    questions = [("Overview", q) for q in data["overview"]["open"]]
    questions += [(data["sections"][sid]["title"], q) for sid in kept for q in data["sections"][sid]["open"]]
    if questions:
        out += ["## Open questions", ""]
        for where in dict.fromkeys(w for w, _ in questions):
            out += [f"**{where}**", ""] + [f"- {q}" for w, q in questions if w == where] + [""]
    if data["sources"]:
        out += ["## Sources", ""] + [f"- {s.get('name') or s.get('file')}" for s in data["sources"]] + [""]
    return "\n".join(out).rstrip() + "\n"


# ---------------------------------------------------------------- the command line

USAGE = """brainstorm.sh <command> <brainstorm folder> ...
  check  <folder>                            is it readable: its sections, one a line
  apply  <folder> <section|overview> <reply file> [--seen <hash>]
                                             apply a planning session's reply (what the server does)
  render <folder>                            the feature design document, on stdout
  undo   <folder> <section|overview>         the text back to its previous version
  new    <folder> <title>                    an empty brainstorm in an existing folder"""


def main(argv):
    if len(argv) < 2:
        print(USAGE, file=sys.stderr)
        return 2
    cmd, folder, rest = argv[0], Path(argv[1]), argv[2:]
    try:
        if cmd == "new" and rest:
            create(folder, " ".join(rest))
        elif cmd == "check":
            data = load(folder)
            if data is None:
                raise BrainstormError(f"no brainstorm in {folder}")
            print(f"{data['title']}\trev {data['rev']}")
            for sid in data["order"]:
                s = data["sections"][sid]
                print(f"{sid}\t{s['status']}\t{s['title']}\t{len(s['open'])} open")
        elif cmd == "apply" and len(rest) >= 2:
            seen = rest[rest.index("--seen") + 1] if "--seen" in rest[:-1] else None
            reply = Path(rest[1]).read_text(encoding="utf-8")
            block, text, error = parse(reply)
            if block is None:
                raise BrainstormError(error or "no tatty-brainstorm block")
            said = apply(folder, rest[0], block, text, seen)
            print(json.dumps(said))
            return 1 if said["error"] else 0
        elif cmd == "render":
            sys.stdout.write(render_design(folder))
        elif cmd == "undo" and rest:
            section_op(folder, "undo", rest[0])
        else:
            print(USAGE, file=sys.stderr)
            return 2
    except (BrainstormError, reviewdoc.DocError, OSError) as e:
        print(f"brainstorm.sh: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
