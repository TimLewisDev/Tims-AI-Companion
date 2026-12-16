"""A feature's workflow documents read into the models the document viewers (web/dv-*.js) draw.

feature_models(key, docs, notes, path_of) -> {"stamp", "docs", "models", "errors", "items"}
  key      the feature's name
  docs     server.docs_of(folder): [{file, prefix, doc (its kind), updated}]
  notes    server.notes_of(folder): [{file (".tt/..."), name, updated}]
  path_of  a file name as docs and notes give it -> the path to open it at

The answer:
  docs    the documents and working notes that have a model, with their size today:
          [{file, kind, name (a question list's), note, updated, lines, words}]
  models  {kind: model}, from each k_<kind>.py's extract(). Questions is one model for all the
          feature's question lists: {lists: {name: list}, order: [name]}
  errors  {kind: "Type: message"}: a document its model couldn't read (the page shows its markdown)
  items   {ID: {kind, title, gloss, text, refs, ...}}: the IDs the documents define, for the hover
          cards and the Trace drawer

An older folder reads the same as a new one: its plan (under either name) is the Tech Plan, and
the old short summary beside it ("Tech Plan summary") lends its paragraph to the plan's In short
when the plan has none. The answer is kept per feature while no document's modified time changes.
"""
import hashlib
import re
import threading

from . import (k_breakdown, k_challenges, k_debug, k_familiarisation, k_focus, k_items, k_iterations, k_lite,
               k_plan, k_proposals, k_questions, k_review, k_status, k_ticket, mdlib)

_MODULES = (k_breakdown, k_challenges, k_debug, k_familiarisation, k_focus, k_iterations, k_lite, k_plan,
            k_proposals, k_questions, k_review, k_status, k_ticket)
EXTRACTORS = {kind: m for m in _MODULES for kind in m.KINDS}
KINDS = tuple(EXTRACTORS)

# The working notes under .tt/ that are documents of their own
NOTES = (
    ("Focus Log", re.compile(r"^\.tt/[^/]+ - Familiarisation/focus-log\.md$")),
    ("Debug Log", re.compile(r"^\.tt/[^/]+ - Debug/debug-log\.md$")),
    ("Questions", re.compile(r"^\.tt/[^/]+ - Questions/[^/]+\.md$")),
)
PLAN_SUMMARY = "Tech Plan summary"

_lock = threading.Lock()
_kept = {}  # feature key -> (stamp, answer)
KEEP = 24   # features kept at once


def note_kind(file):
    """The kind of a working note from its path (".tt/X - Debug/debug-log.md" -> "Debug Log"), or ""."""
    return next((kind for kind, rx in NOTES if rx.match(file)), "")


def feature_docs(key, docs, notes, path_of):
    """(feat, listed): the feature as the extractors take it, and the documents that have a model."""
    feat = {"key": key, "title": "", "docs": {}, "notes": {}, "aside": {}}
    listed = []
    for d in docs:
        kind = d.get("doc", "")
        if not d.get("prefix"):
            continue
        if kind == PLAN_SUMMARY:
            feat["aside"].setdefault("short plan", path_of(d["file"]))
        elif kind in EXTRACTORS and kind not in feat["docs"]:  # the first of a kind, as the server's first_doc
            feat["docs"][kind] = path_of(d["file"])
            listed.append({"file": d["file"], "kind": kind, "name": "", "note": False, "updated": d.get("updated", 0)})
    for n in notes:
        kind = note_kind(n["file"])
        if not kind:
            continue
        if kind == "Questions":
            name = n["file"].rsplit("/", 1)[-1][:-3]
            feat["notes"].setdefault(kind, {})[name] = path_of(n["file"])
            listed.append({"file": n["file"], "kind": kind, "name": name, "note": True, "updated": n.get("updated", 0)})
        elif kind not in feat["docs"]:
            feat["docs"][kind] = path_of(n["file"])
            listed.append({"file": n["file"], "kind": kind, "name": "", "note": True, "updated": n.get("updated", 0)})
    return feat, listed


def _stamp(docs, notes):
    h = hashlib.sha1()
    for d in list(docs) + list(notes):
        h.update(f"{d.get('file')}\0{d.get('doc', '')}\0{d.get('updated', 0)}\n".encode("utf-8", "replace"))
    return h.hexdigest()[:16]


def _err(e):
    return f"{type(e).__name__}: {e}"


def build(key, docs, notes, path_of):
    """The answer, worked out now (feature_models keeps it)."""
    feat, listed = feature_docs(key, docs, notes, path_of)
    models, errors = {}, {}
    for d in listed:
        try:
            d.update(mdlib.stats(mdlib.read(path_of(d["file"]))))
        except OSError as e:  # gone since the listing: no size, and its model fails below
            d.update({"lines": 0, "words": 0})
            errors.setdefault(d["kind"], _err(e))
    for kind, path in feat["docs"].items():
        try:
            m = EXTRACTORS[kind].extract(path, feat, kind)
        except Exception as e:  # one document it can't read must not take the others with it
            errors[kind] = _err(e)
            continue
        if m is not None:
            models[kind] = m
    for kind, files in feat["notes"].items():
        try:
            m = EXTRACTORS[kind].extract(files, feat, kind)
        except Exception as e:
            errors[kind] = _err(e)
            continue
        if m is not None:
            models[kind] = m
    try:
        items = k_items.index(feat["docs"])
    except Exception as e:
        items, errors["items"] = {}, _err(e)
    return {"docs": listed, "models": models, "errors": errors, "items": items}


def feature_models(key, docs, notes, path_of):
    stamp = _stamp(docs, notes)
    with _lock:
        hit = _kept.get(key)
        if hit and hit[0] == stamp:
            return hit[1]
    answer = {"stamp": stamp, **build(key, docs, notes, path_of)}
    with _lock:
        _kept.pop(key, None)
        _kept[key] = (stamp, answer)
        while len(_kept) > KEEP:
            _kept.pop(next(iter(_kept)))
    return answer
