"""Small markdown helpers shared by the per-kind document models (k_*.py).

Each k_<kind>.py reads one kind of workflow document into the model its viewer
(web/dv-*.js) draws; docmodels/__init__.py runs them for a feature. These helpers
are the parsing they share: headings and sections (fences skipped), tables,
"| **Key** | value |" tables, "- **Field:** value" bullets, plain-English labels,
and links rewritten to the forms the viewers' kit renders.

Link forms the kit understands (dv-kit.js inline()):
  [[Kind#anchor|label]]   a link to another document of the same feature
  R12, CH3, T07, WU2, §4  an ID; the kit turns it into a chip with a hover card
"""
import re

FENCE = re.compile(r"^(`{3,}|~{3,})")
ID_RE = re.compile(r"(?<![\w-])(?:CD|CH|NB|WU|RS|FI|R|A|S|C|P|T|H|D|Q)\d+[a-z]?(?![\w-])|§\d+[a-z]?")


def read(path):
    """The file's text, with a BOM and CRs dropped."""
    with open(path, encoding="utf-8-sig") as f:
        return f.read().replace("\r", "")


def words(text):
    return len(re.findall(r"\S+", text or ""))


class _Every:
    """A set holding every ID: the app keeps every item whole (the viewer folds the agent's detail)."""
    def __contains__(self, _):
        return True


ALL = _Every()


# ------------------------------------------------------------------ links

KIND_OF_FILE = re.compile(r"^(?:.*/)?(?:[^/]*?) - ([^/]+?)(?:\.md)?$")


# an older folder's plan is the Comprehensive Tech Plan: a link to it is a link to the Tech Plan
RENAMED = {"Comprehensive Tech Plan": "Tech Plan"}


def _kind(target):
    t = target.replace("%20", " ").strip("<>").split("#")[0]
    m = KIND_OF_FILE.match(t)
    return RENAMED.get(m.group(1), m.group(1)) if m else ""


def links(text):
    """Markdown and Obsidian links -> the kit's forms. A link whose label is an ID
    becomes the bare ID (the kit links IDs itself); a link to a sibling document
    becomes [[Kind#anchor|label]]; any other link keeps only its label."""
    if not text:
        return text

    def md(m):
        label, target = m.group(1), m.group(2)
        lab = label.strip().strip("`")
        if ID_RE.fullmatch(lab) or re.fullmatch(r"§\d+[a-z]?", lab):
            return lab
        sec = re.match(r"^(§\d+[a-z]?)\.\s", lab)
        if sec:  # "[§3. Toolbox: …](plan)" -> "§3"
            return sec.group(1)
        kind = _kind(target)
        if kind and (target.endswith(".md") or ".md#" in target or ".md>" in target or "%20-%20" in target or " - " in target):
            anchor = target.strip("<>").split("#", 1)[1] if "#" in target else ""
            shown = re.sub(r"^.*? - ", "", lab) if " - " in lab else lab
            return f"[[{kind}{'#' + anchor if anchor else ''}|{shown}]]"
        return label

    text = re.sub(r"\[([^\]]+)\]\((<[^>]+>|[^)\s]+)\)", md, text)

    def wiki(m):
        inner = m.group(1)
        target, _, label = inner.partition("|")
        lab = label or target
        if ID_RE.fullmatch(lab.strip()):
            return lab.strip()
        kind = _kind(target) or RENAMED.get(target.split("#")[0], target.split("#")[0])
        anchor = target.split("#", 1)[1] if "#" in target else ""
        return f"[[{kind}{'#' + anchor if anchor else ''}|{re.sub(r'^.*? - ', '', lab)}]]"

    text = re.sub(r"(?<!!)\[\[([^\]]+)\]\]", wiki, text)
    # "R1-R4" -> "R1–R4", so both ends are IDs (an ID right after a hyphen isn't one)
    return re.sub(r"\b((?:CD|CH|NB|WU|RS|FI|R|A|S|C|P|T|H|D|Q)\d+[a-z]?)-(?=(?:CD|CH|NB|WU|RS|FI|R|A|S|C|P|T|H|D|Q)\d)", "\\1–", text)


def ids_in(text):
    seen = []
    for m in ID_RE.finditer(text or ""):
        if m.group(0) not in seen:
            seen.append(m.group(0))
    return seen


# ------------------------------------------------------------------ structure

def heading_blocks(lines, level):
    """[(heading text, [body lines])] for headings of exactly this level, fences skipped.
    Lines before the first such heading are returned under heading None."""
    out, cur, body, fence = [], None, [], ""
    mark = "#" * level + " "
    for l in lines:
        f = FENCE.match(l)
        if fence:
            if l.startswith(fence) and l.strip() == fence:
                fence = ""
            body.append(l)
            continue
        if f:
            fence = f.group(1)
            body.append(l)
            continue
        if l.startswith(mark) and not l.startswith(mark + "#"):
            out.append((cur, body))
            cur, body = l[len(mark):].strip(), []
            continue
        body.append(l)
    out.append((cur, body))
    return out


def section(lines, name, level=2):
    """The body lines of the first heading of this level whose text starts with name."""
    for h, body in heading_blocks(lines, level):
        if h and h.lower().startswith(name.lower()):
            return body
    return []


def is_row(l):
    return l.strip().startswith("|")


def cells(l):
    s = l.strip()
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|") and not s.endswith("\\|"):
        s = s[:-1]
    parts, cur, i = [], "", 0
    while i < len(s):
        if s[i] == "\\" and i + 1 < len(s) and s[i + 1] == "|":
            cur += "|"
            i += 2
            continue
        if s[i] == "|":
            parts.append(cur.strip())
            cur = ""
        else:
            cur += s[i]
        i += 1
    parts.append(cur.strip())
    return parts


SEP = re.compile(r"^\s*\|?[\s:|-]+\|?\s*$")


def tables(lines):
    """Every table in lines: [{"head": [..], "rows": [[..], ..]}]."""
    out, i = [], 0
    while i < len(lines):
        if is_row(lines[i]) and i + 1 < len(lines) and SEP.match(lines[i + 1]) and "-" in lines[i + 1]:
            head = cells(lines[i])
            rows = []
            i += 2
            while i < len(lines) and is_row(lines[i]):
                rows.append(cells(lines[i]))
                i += 1
            out.append({"head": head, "rows": rows})
            continue
        i += 1
    return out


def table_dicts(lines, which=0):
    """The which-th table as dicts keyed by lower-cased header text."""
    ts = tables(lines)
    if len(ts) <= which:
        return []
    t = ts[which]
    keys = [h.lower() for h in t["head"]]
    return [{k: (r[j] if j < len(r) else "") for j, k in enumerate(keys)} for r in t["rows"]]


def kv_table(lines):
    """Rows of "| **Key** | value |" as {key lower: value}."""
    out = {}
    for l in lines:
        m = re.match(r"^\s*\|\s*\*\*([^*|]+)\*\*\s*\|(.*)\|\s*$", l)
        if m:
            out[m.group(1).strip().lower()] = m.group(2).strip()
    return out


FIELD = re.compile(r"\*\*([^*:]+?)(?::\*\*|\*\*:)\s*(.*?)(?=\s+·\s+\*\*[^*:]+?(?::\*\*|\*\*:)|$)")


def fields(lines):
    """"- **Key:** value · **Other:** value" bullets (and plain "- Key: value") with
    indented continuation lines joined. Returns {key lower: value}."""
    out, last = {}, None
    for l in lines:
        if re.match(r"^\s*[-*]\s+\*\*", l):
            last = None
            for f in FIELD.finditer(re.sub(r"^\s*[-*]\s+", "", l)):
                k = f.group(1).strip().lower()
                out[k] = f.group(2).strip()
                last = k
            continue
        m = re.match(r"^-\s+([A-Z][\w /]+):\s*(.*)$", l)
        if m:
            last = m.group(1).strip().lower()
            out[last] = m.group(2).strip()
            continue
        if last and re.match(r"^\s{2,}\S", l):
            out[last] = (out[last] + " " + l.strip()).strip()
            continue
        if not l.strip():
            continue
        last = None
    return out


def labelled(lines, label):
    """The paragraph after "**<label>:**" (or "**<label>.**"), joined to one line."""
    for i, l in enumerate(lines):
        m = re.match(r"^\*\*" + re.escape(label) + r"[:.]\*\*\s*(.*)$", l.strip())
        if m:
            buf = [m.group(1)]
            j = i + 1
            while j < len(lines) and lines[j].strip() and not re.match(r"^(\||\*\*|#|-|\d+\.|`{3})", lines[j].strip()):
                buf.append(lines[j].strip())
                j += 1
            return " ".join(buf).strip()
    return ""


def after_label(lines, label):
    """The lines under a bold label line such as "**Steps**" or "**Read first**", up to
    the next bold label line or heading."""
    out, on = [], False
    for l in lines:
        s = l.strip()
        if re.match(r"^\*\*" + re.escape(label) + r"\*\*", s):
            on = True
            continue
        if on and (re.match(r"^\*\*[^*]+\*\*(\s*\(.*\))?\s*$", s) or re.match(r"^\*\*[^*]+:\*\*", s) or s.startswith("#")):
            break
        if on:
            out.append(l)
    while out and not out[-1].strip():
        out.pop()
    while out and not out[0].strip():
        out.pop(0)
    return out


def bullets(lines):
    """Top-level "- " / "1. " items, continuation and sub-items joined into each."""
    out = []
    for l in lines:
        m = re.match(r"^(?:[-*]|\d+\.)\s+(.*)$", l)
        if m:
            out.append(m.group(1).strip())
        elif out and l.strip():
            out[-1] += "\n" + l.rstrip()
    return out


def paragraphs(lines):
    out, buf = [], []
    for l in lines + [""]:
        if l.strip():
            buf.append(l.strip())
        elif buf:
            out.append(" ".join(buf))
            buf = []
    return out


def first_sentence(text, cap=220):
    t = re.sub(r"\s+", " ", text or "").strip()
    m = re.match(r"^(.+?[.!?])(\s|$)", t)
    s = m.group(1) if m else t
    return s if len(s) <= cap else s[:cap - 1].rstrip() + "…"


def short(text, cap=90):
    t = re.sub(r"\s+", " ", text or "").strip()
    return t if len(t) <= cap else t[:cap - 1].rstrip() + "…"


PROVENANCE = re.compile(r"\s*\((?:[^()]*?\b(?:reworded|extended|added|changed|amended|narrowed|widened|dropped|split|moved|rewritten)\b[^()]*?\d{4}-\d\d-\d\d[^()]*?)\)", re.I)


def history(text):
    """(text without dated provenance notes, [the notes]) — "(reworded 2026-11-25 for CH31)"."""
    notes = [m.group(0).strip()[1:-1] for m in PROVENANCE.finditer(text or "")]
    return PROVENANCE.sub("", text or "").strip(), notes


CODE_REF = re.compile(r"`[^`]*?(?:/[^`]*|\.(?:py|js|css|sh|md|cs|tsx|json|tsv|html))(?::\d[\d,\s:-]*)?`|`:\d[\d,-]*`")


def code_refs(text):
    """The backticked path / path:line references in text."""
    return CODE_REF.findall(text or "")


def without_refs(text):
    """text with (`path:line`) parentheses and bare `:N` refs taken out: the reading form."""
    t = re.sub(r"\s*\((?:[^()]*?`[^`]+:\d[^`]*`[^()]*?)\)", "", text or "")
    t = re.sub(r"\s*`:\d[\d,-]*`", "", t)
    return re.sub(r"\s{2,}", " ", t).strip()


def stats(text):
    lines = text.split("\n")
    w = words(text)
    return {"lines": len(lines), "words": w, "bytes": len(text.encode("utf-8")), "minutes": max(1, round(w / 230))}
