"""Jira Cloud's REST API, called directly with the person's own API token (email + token).

The Jira page used to run a headless Claude over the Atlassian MCP server for every read and
write; that spent tokens on work that needs no reasoning. Everything here is plain HTTP with the
standard library, and every function returns the shapes server.py's clean_board / clean_issue
already check.

What is kept and where: the credentials live in <dir>/auth.json (the token DPAPI-protected on
Windows, the file private to the user elsewhere). The token is only ever read by `request`; it is
never put in a message, an event, a log or a URL.

Writes are limited to a status transition and the creation of one issue (QA's Create in Jira).
Nothing here edits or deletes an issue.

TATTY_JIRA_BASE (the tests' seam) replaces https://<site> as the place the calls go to.
"""
import base64
import json
import os
import re
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

KEY = re.compile(r"^[A-Z][A-Z0-9_]+-\d+$")
HOST = re.compile(r"^[a-z0-9-]+(\.[a-z0-9-]+)+$")
PROJECT = re.compile(r"^[A-Z][A-Z0-9_]{1,9}\Z")
TIMEOUT = 20
BOARD_FIELDS = ["summary", "issuetype", "status", "priority", "assignee", "parent", "updated"]
ISSUE_FIELDS = ["summary", "issuetype", "status", "priority", "reporter", "assignee", "labels", "components",
                "fixVersions", "description", "subtasks", "issuelinks", "updated"]
CATEGORY = {"new": "todo", "indeterminate": "inprogress", "done": "done"}
PICTURE = "*(picture in Jira)*"
TOKEN_PAGE = "https://id.atlassian.com/manage-profile/security/api-tokens"


class JiraError(Exception):
    """Something Jira (or the way to it) said no to, in words a person can act on."""

    def __init__(self, message, status=0, errors=None):
        super().__init__(message)
        self.status = status
        self.errors = errors if isinstance(errors, dict) else {}


class Creds:
    def __init__(self, site, email, token):
        self.site, self.email, self.token = site, email, token


# ------------------------------------------------------------------ credentials

def clean_site(text):
    """The site's host name (example.atlassian.net) from what was typed, or "" if it isn't one."""
    s = re.sub(r"^[a-z]+://", "", str(text or "").strip().lower())
    s = s.split("/")[0].split("?")[0].strip()
    return s if HOST.match(s) else ""


def _dpapi(data, protect):
    """CryptProtectData / CryptUnprotectData on Windows: bytes in, bytes out (this user only)."""
    import ctypes
    from ctypes import wintypes

    class Blob(ctypes.Structure):
        _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]

    src = Blob(len(data), ctypes.cast(ctypes.create_string_buffer(data, len(data)), ctypes.POINTER(ctypes.c_char)))
    out = Blob()
    fn = ctypes.windll.crypt32.CryptProtectData if protect else ctypes.windll.crypt32.CryptUnprotectData
    ok = fn(ctypes.byref(src), None, None, None, None, 0, ctypes.byref(out)) if protect else \
        fn(ctypes.byref(src), None, None, None, None, 0, ctypes.byref(out))
    if not ok:
        raise OSError("Windows could not protect or unprotect the token")
    try:
        return ctypes.string_at(out.pbData, out.cbData)
    finally:
        ctypes.windll.kernel32.LocalFree(out.pbData)


def auth_path(d):
    return Path(d) / "auth.json"


def save_auth(d, creds):
    """Keep the credentials. The token is protected for this Windows user; elsewhere the file is mode 0600."""
    raw = creds.token.encode("utf-8")
    if sys.platform == "win32":
        how, token = "dpapi", base64.b64encode(_dpapi(raw, True)).decode("ascii")
    else:
        how, token = "plain", base64.b64encode(raw).decode("ascii")
    path = auth_path(d)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    fd = os.open(str(tmp), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump({"site": creds.site, "email": creds.email, "token": token, "protected": how}, f)
    os.replace(tmp, path)


def load_auth(d):
    """The saved Creds, or None when none are kept (or the file can't be read here)."""
    try:
        got = json.loads(auth_path(d).read_text(encoding="utf-8"))
        raw = base64.b64decode(got["token"])
        token = (_dpapi(raw, False) if got.get("protected") == "dpapi" else raw).decode("utf-8")
        site, email = clean_site(got.get("site")), str(got.get("email") or "").strip()
    except (OSError, ValueError, KeyError, TypeError):
        return None
    return Creds(site, email, token) if site and email and token else None


def clear_auth(d):
    try:
        auth_path(d).unlink()
    except OSError:
        pass


def auth_view(d):
    """What the page may know: whether Jira is connected, to which site, as whom. Never the token."""
    c = load_auth(d)
    return {"configured": bool(c), "site": c.site if c else "", "email": c.email if c else ""}


# ------------------------------------------------------------------ the calls

class _Stay(urllib.request.HTTPRedirectHandler):
    """A redirect is an error: the sign-in must never be forwarded to another address."""

    def redirect_request(self, *a, **k):
        return None


_opener = urllib.request.build_opener(_Stay)


def api_root(creds):
    return (os.environ.get("TATTY_JIRA_BASE", "").rstrip("/") or f"https://{creds.site}") + "/rest/api/3"


def site_url(creds, key):
    return f"https://{creds.site}/browse/{key}"


def _problem(status, payload):
    said = []
    if isinstance(payload, dict):
        said += [str(m) for m in payload.get("errorMessages") or [] if m]
        errs = payload.get("errors")
        said += [str(v) for v in errs.values() if v] if isinstance(errs, dict) else []
    detail = " ".join("; ".join(said).split())[:300]
    if status == 401:
        return "Jira rejected the email or token: reconnect Jira in Settings."
    if status == 403:
        return "Jira won't let this account do that (403)" + (f": {detail}" if detail else ".")
    if status == 404:
        return "Jira can't find that (404)" + (f": {detail}" if detail else ".")
    if status == 429:
        return "Jira is asking for a slower pace (429): try again in a moment."
    return f"Jira said {status}" + (f": {detail}" if detail else ".")


def request(creds, method, path, body=None, query=None):
    """One call to the REST API: the decoded JSON ({} for no body). Raises JiraError, once 429 has been retried."""
    url = api_root(creds) + path + ("?" + urllib.parse.urlencode(query) if query else "")
    login = base64.b64encode(f"{creds.email}:{creds.token}".encode("utf-8")).decode("ascii")
    headers = {"Authorization": "Basic " + login, "Accept": "application/json", "User-Agent": "Tatty"}
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    for attempt in (0, 1):
        req = urllib.request.Request(url, data=data, method=method, headers=headers)
        try:
            with _opener.open(req, timeout=TIMEOUT) as r:
                text = r.read().decode("utf-8", "replace")
            return json.loads(text) if text.strip() else {}
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", "replace") if e.fp else ""
            if e.code == 429 and attempt == 0:
                try:
                    wait = min(10.0, max(0.0, float(e.headers.get("Retry-After", "2"))))
                except ValueError:
                    wait = 2.0
                time.sleep(wait)
                continue
            if 300 <= e.code < 400:
                raise JiraError("Jira sent the request somewhere else: check the site name in Settings.", e.code)
            try:
                payload = json.loads(raw)
            except ValueError:
                payload = {}
            raise JiraError(_problem(e.code, payload), e.code, payload.get("errors") if isinstance(payload, dict) else None)
        except (urllib.error.URLError, socket.timeout, TimeoutError, OSError) as e:
            why = getattr(e, "reason", None) or e
            raise JiraError(f"Couldn't reach Jira: {why}")
        except ValueError:
            raise JiraError("Jira's answer wasn't JSON: check the site name in Settings.")
    raise JiraError(_problem(429, {}), 429)


def _key(key):
    if not isinstance(key, str) or not KEY.match(key):
        raise JiraError("That isn't a ticket key.")
    return key


def whoami(creds):
    """Who the credentials sign in as (display name), or JiraError: the check made when they are saved."""
    me = request(creds, "GET", "/myself")
    return str(me.get("displayName") or me.get("emailAddress") or creds.email)


def _name(v, field="displayName"):
    return str(v.get(field) or "") if isinstance(v, dict) else ""


def search(creds, jql, cap=500):
    """The tickets a JQL finds, in Jira's order, as clean_board expects them."""
    found, token = [], None
    while True:
        body = {"jql": jql, "fields": BOARD_FIELDS, "maxResults": 100}
        if token:
            body["nextPageToken"] = token
        page = request(creds, "POST", "/search/jql", body)
        found += [i for i in page.get("issues") or [] if isinstance(i, dict)]
        token = page.get("nextPageToken")
        if not token or page.get("isLast") or len(found) >= cap or not page.get("issues"):
            break
    issues = []
    for i in found[:cap]:
        f = i.get("fields") if isinstance(i.get("fields"), dict) else {}
        status = f.get("status") if isinstance(f.get("status"), dict) else {}
        cat = _name(status.get("statusCategory"), "key")
        parent = f.get("parent") if isinstance(f.get("parent"), dict) else {}
        pf = parent.get("fields") if isinstance(parent.get("fields"), dict) else {}
        issues.append({"key": str(i.get("key") or ""), "summary": str(f.get("summary") or ""),
                       "type": _name(f.get("issuetype"), "name"), "status": str(status.get("name") or ""),
                       "statusCategory": CATEGORY.get(cat, "todo"), "priority": _name(f.get("priority"), "name"),
                       "assignee": _name(f.get("assignee")), "parentKey": str(parent.get("key") or ""),
                       "parentSummary": str(pf.get("summary") or ""), "updated": str(f.get("updated") or "")})
    return {"site": creds.site, "cloudId": "", "issues": issues}


def transitions(creds, key):
    """The moves Jira offers the ticket now: [{id, name, to}]."""
    got = request(creds, "GET", f"/issue/{_key(key)}/transitions")
    return [{"id": str(t.get("id") or ""), "name": str(t.get("name") or ""), "to": _name(t.get("to"), "name")}
            for t in got.get("transitions") or [] if isinstance(t, dict)]


def transition(creds, key, move_id):
    request(creds, "POST", f"/issue/{_key(key)}/transitions", {"transition": {"id": str(move_id)}})


def detail(creds, key):
    """A ticket and its transitions, as clean_issue expects them (the description as Markdown)."""
    _key(key)
    with ThreadPoolExecutor(max_workers=2) as pool:
        issue = pool.submit(request, creds, "GET", f"/issue/{key}", None, {"fields": ",".join(ISSUE_FIELDS)})
        moves = pool.submit(transitions, creds, key)
        got, offered = issue.result(), moves.result()
    f = got.get("fields") if isinstance(got.get("fields"), dict) else {}

    def names(v, field="name"):
        return [_name(x, field) for x in v if _name(x, field)] if isinstance(v, list) else []

    def linked(l):
        other = l.get("outwardIssue") or l.get("inwardIssue")
        if not isinstance(other, dict):
            return None
        kind = l.get("type") if isinstance(l.get("type"), dict) else {}
        of = other.get("fields") if isinstance(other.get("fields"), dict) else {}
        return {"relation": str(kind.get("outward" if l.get("outwardIssue") else "inward") or kind.get("name") or ""),
                "key": str(other.get("key") or ""), "summary": str(of.get("summary") or "")}

    subs = []
    for s in f.get("subtasks") or []:
        sf = s.get("fields") if isinstance(s, dict) and isinstance(s.get("fields"), dict) else {}
        subs.append({"key": str(s.get("key") or ""), "summary": str(sf.get("summary") or ""),
                     "status": _name(sf.get("status"), "name")})
    return {"key": key, "summary": str(f.get("summary") or ""), "type": _name(f.get("issuetype"), "name"),
            "status": _name(f.get("status"), "name"), "priority": _name(f.get("priority"), "name"),
            "reporter": _name(f.get("reporter")), "assignee": _name(f.get("assignee")),
            "labels": [str(x) for x in f.get("labels") or []], "components": names(f.get("components")),
            "fixVersions": names(f.get("fixVersions")), "description": adf_to_markdown(f.get("description")),
            "subtasks": subs, "links": [x for x in (linked(l) for l in f.get("issuelinks") or [] if isinstance(l, dict)) if x],
            "transitions": offered, "updated": str(f.get("updated") or "")}


def closest_type(wanted, names):
    """The issue type name nearest to the one asked for: the same, one containing it, Bug, else the first."""
    low = wanted.lower()
    return (next((n for n in names if n.lower() == low), None)
            or next((n for n in names if low in n.lower() or n.lower() in low), None)
            or next((n for n in names if n.lower() == "bug"), None)
            or (names[0] if names else None))


def create_issue(creds, project, issue_type, summary, markdown):
    """Create one issue ({key, url}). An issue type the project doesn't have is swapped, once, for its nearest."""
    if not PROJECT.match(project):
        raise JiraError("That isn't a Jira project key.")

    def make(kind):
        return request(creds, "POST", "/issue", {"fields": {
            "project": {"key": project}, "issuetype": {"name": kind}, "summary": " ".join(summary.split())[:250],
            "description": markdown_to_adf(markdown)}})

    try:
        made = make(issue_type)
    except JiraError as e:
        if e.status != 400 or "issuetype" not in e.errors:
            raise
        meta = request(creds, "GET", f"/issue/createmeta/{project}/issuetypes")
        types = [_name(t, "name") for t in (meta.get("issueTypes") or meta.get("values") or []) if _name(t, "name")]
        pick = closest_type(issue_type, types)
        if not pick or pick == issue_type:
            raise
        made = make(pick)
    key = str(made.get("key") or "")
    if not KEY.match(key):
        raise JiraError("Jira didn't say which issue it made.")
    return {"key": key, "url": site_url(creds, key)}


# ------------------------------------------------------------------ Atlassian Document Format -> Markdown

_INLINE = {"text", "hardBreak", "mention", "emoji", "inlineCard", "status", "date", "mediaInline"}


def adf_to_markdown(doc):
    """A description as Markdown. Jira's v3 API gives ADF (nested JSON); a plain string is passed through.
    A node this doesn't know keeps the text inside it."""
    if isinstance(doc, str):
        return doc.strip()
    if not isinstance(doc, dict):
        return ""
    out = _blocks(doc.get("content") or [], "\n\n")
    return re.sub(r"\n{3,}", "\n\n", out).strip()


def _blocks(nodes, sep):
    parts = [_block(n) for n in nodes if isinstance(n, dict)]
    return sep.join(p for p in parts if p.strip())


def _block(n):
    t, kids, a = n.get("type"), n.get("content") or [], n.get("attrs") or {}
    if t == "paragraph":
        return _inline(kids)
    if t == "heading":
        return "#" * max(1, min(6, int(a.get("level") or 1))) + " " + _inline(kids)
    if t in ("bulletList", "orderedList", "taskList", "decisionList"):
        return _list(n)
    if t == "codeBlock":
        text = "".join(str(k.get("text") or "") for k in kids if isinstance(k, dict))
        return f"```{a.get('language') or ''}\n{text}\n```"
    if t in ("blockquote", "panel"):
        return "\n".join("> " + ln if ln else ">" for ln in _blocks(kids, "\n\n").splitlines())
    if t == "rule":
        return "---"
    if t == "table":
        return _table(kids)
    if t in ("expand", "nestedExpand"):
        title = str(a.get("title") or "").strip()
        return (f"**{title}**\n\n" if title else "") + _blocks(kids, "\n\n")
    if t in ("mediaSingle", "mediaGroup", "media"):
        return PICTURE
    if any(isinstance(k, dict) and k.get("type") not in _INLINE for k in kids):
        return _blocks(kids, "\n\n")
    return _inline(kids)


def _list(n):
    t, a = n.get("type"), n.get("attrs") or {}
    start = int(a.get("order") or 1) if t == "orderedList" else 1
    lines = []
    for i, item in enumerate(c for c in n.get("content") or [] if isinstance(c, dict)):
        if t == "orderedList":
            mark = f"{start + i}. "
        elif t == "taskList":
            mark = "- [x] " if (item.get("attrs") or {}).get("state") == "DONE" else "- [ ] "
        else:
            mark = "- "
        inner = item.get("content") or []
        body = _blocks(inner, "\n") if any(isinstance(k, dict) and k.get("type") not in _INLINE for k in inner) else _inline(inner)
        pad = " " * len(mark)
        first, *rest = body.splitlines() or [""]
        lines.append(mark + first)
        lines += [pad + ln if ln else "" for ln in rest]
    return "\n".join(lines)


def _table(rows):
    grid = []
    for r in rows:
        if isinstance(r, dict) and r.get("type") == "tableRow":
            grid.append([" ".join(_blocks(c.get("content") or [], " ").split()).replace("|", "\\|")
                         for c in r.get("content") or [] if isinstance(c, dict)])
    if not grid:
        return ""
    width = max(len(r) for r in grid)
    grid = [r + [""] * (width - len(r)) for r in grid]
    line = lambda r: "| " + " | ".join(r) + " |"
    return "\n".join([line(grid[0]), line(["---"] * width)] + [line(r) for r in grid[1:]])


def _inline(nodes):
    out = []
    for n in nodes:
        if not isinstance(n, dict):
            continue
        t, a = n.get("type"), n.get("attrs") or {}
        if t == "text":
            out.append(_marked(str(n.get("text") or ""), n.get("marks") or []))
        elif t == "hardBreak":
            out.append("  \n")
        elif t == "mention":
            out.append("@" + str(a.get("text") or a.get("id") or "someone").lstrip("@"))
        elif t == "emoji":
            out.append(str(a.get("text") or a.get("shortName") or ""))
        elif t in ("inlineCard", "blockCard"):
            out.append(str(a.get("url") or ""))
        elif t == "status":
            out.append(f"[{a.get('text') or ''}]")
        elif t == "date":
            try:
                out.append(time.strftime("%Y-%m-%d", time.gmtime(int(a.get("timestamp")) / 1000)))
            except (TypeError, ValueError, OverflowError, OSError):
                out.append(str(a.get("timestamp") or ""))
        elif t in ("mediaInline", "media", "mediaSingle"):
            out.append(PICTURE)
        else:  # an inline node this doesn't know: its text still reads
            out.append(_inline(n.get("content") or []) or str(n.get("text") or ""))
    return "".join(out)


def _marked(text, marks):
    kinds = {m.get("type"): m.get("attrs") or {} for m in marks if isinstance(m, dict)}
    if not text.strip():
        return text
    lead, core, trail = re.match(r"^(\s*)(.*?)(\s*)$", text, re.S).groups()
    if "code" in kinds:
        core = f"`{core}`"
    if "strong" in kinds:
        core = f"**{core}**"
    if "em" in kinds:
        core = f"*{core}*"
    if "strike" in kinds:
        core = f"~~{core}~~"
    if "link" in kinds and kinds["link"].get("href"):
        core = f"[{core}]({kinds['link']['href']})"
    return lead + core + trail


# ------------------------------------------------------------------ Markdown -> Atlassian Document Format

_INLINE_MD = re.compile(r"(\*\*.+?\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|(?<![\w*])\*[^*\s][^*]*?\*(?![\w*])|(?<![\w])_[^_\s][^_]*?_(?![\w]))")


def _text(text, marks=None):
    node = {"type": "text", "text": text}
    if marks:
        node["marks"] = marks
    return node


def _inline_adf(text):
    out, pos = [], 0
    for m in _INLINE_MD.finditer(text):
        if m.start() > pos:
            out.append(_text(text[pos:m.start()]))
        tok = m.group(0)
        if tok.startswith("**"):
            out.append(_text(tok[2:-2], [{"type": "strong"}]))
        elif tok.startswith("`"):
            out.append(_text(tok[1:-1], [{"type": "code"}]))
        elif tok.startswith("["):
            label, _, href = tok[1:-1].partition("](")
            out.append(_text(label, [{"type": "link", "attrs": {"href": href}}]))
        else:
            out.append(_text(tok[1:-1], [{"type": "em"}]))
        pos = m.end()
    if pos < len(text):
        out.append(_text(text[pos:]))
    return [n for n in out if n["text"]]


def _lines_adf(lines):
    """Lines of one paragraph: inline content with a hard break between them."""
    out = []
    for i, ln in enumerate(lines):
        if i:
            out.append({"type": "hardBreak"})
        out += _inline_adf(ln.strip())
    return out


def markdown_to_adf(md):
    """Markdown as ADF, for the shapes a saved bug uses: # headings, paragraphs, bullet and numbered lists,
    fenced code, bold, italic, code and links. Anything else is kept as plain text."""
    blocks, para, lines = [], [], str(md or "").replace("\r\n", "\n").split("\n")

    def flush():
        if para:
            blocks.append({"type": "paragraph", "content": _lines_adf(para)})
            para.clear()

    i = 0
    while i < len(lines):
        ln = lines[i]
        h = re.match(r"^(#{1,6})\s+(.*)$", ln)
        b = re.match(r"^\s*[-*+]\s+(.*)$", ln)
        o = re.match(r"^\s*\d+[.)]\s+(.*)$", ln)
        if ln.strip().startswith("```"):
            flush()
            i += 1
            code = []
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code.append(lines[i])
                i += 1
            blocks.append({"type": "codeBlock", "content": [_text("\n".join(code))] if "\n".join(code) else []})
        elif not ln.strip():
            flush()
        elif h:
            flush()
            blocks.append({"type": "heading", "attrs": {"level": len(h.group(1))}, "content": _inline_adf(h.group(2))})
        elif b or o:
            flush()
            kind, rx = ("bulletList", r"^\s*[-*+]\s+(.*)$") if b else ("orderedList", r"^\s*\d+[.)]\s+(.*)$")
            items = []
            while i < len(lines) and re.match(rx, lines[i]):
                items.append({"type": "listItem", "content": [{"type": "paragraph",
                                                              "content": _inline_adf(re.match(rx, lines[i]).group(1))}]})
                i += 1
            blocks.append({"type": kind, "content": items})
            continue
        else:
            para.append(ln)
        i += 1
    flush()
    return {"type": "doc", "version": 1, "content": blocks or [{"type": "paragraph", "content": []}]}
