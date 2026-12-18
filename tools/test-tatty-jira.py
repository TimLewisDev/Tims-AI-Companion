#!/usr/bin/env python3
"""test-tatty-jira.py: checks plugins/tatty/app/jirarest.py (Tatty's calls to Jira's REST API) against tools/jira-stub.py.
Standard library only; one line a check ("ok" or "FAIL"), exit 1 when any failed.

usage: test-tatty-jira.py

What it proves: the description converters (Atlassian Document Format to Markdown and back), the board and a ticket read
as the server's checks expect them, a move and a create, a 401 and a 429, that the sign-in is sent as Basic and goes
nowhere else (not into a message, not past a redirect), and that the saved token is not readable in its file.
"""
import base64
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "plugins" / "tatty" / "app"))
import jirarest as J  # noqa: E402

failed = 0


def check(name, cond, extra=""):
    global failed
    print(("ok   " if cond else "FAIL ") + name + ("" if cond else f"  {extra}"))
    failed += 0 if cond else 1


def raises(fn, *a):
    try:
        fn(*a)
    except J.JiraError as e:
        return e
    return None


# ---- ADF -> Markdown
def t(text, *marks):
    n = {"type": "text", "text": text}
    if marks:
        n["marks"] = [{"type": m} if isinstance(m, str) else m for m in marks]
    return n


def p(*kids):
    return {"type": "paragraph", "content": list(kids)}


def li(*blocks):
    return {"type": "listItem", "content": list(blocks)}


md = J.adf_to_markdown({"type": "doc", "content": [
    {"type": "heading", "attrs": {"level": 2}, "content": [t("Title")]},
    p(t("Some "), t("bold", "strong"), t(" and "), t("code", "code"), t(" and "), t("link", {"type": "link", "attrs": {"href": "https://x.test/a"}}), t(".")),
    {"type": "bulletList", "content": [li(p(t("one")), {"type": "bulletList", "content": [li(p(t("nested")))]}), li(p(t("two")))]},
    {"type": "orderedList", "attrs": {"order": 3}, "content": [li(p(t("three")))]},
    {"type": "codeBlock", "attrs": {"language": "cs"}, "content": [t("var a = 1;")]},
    {"type": "blockquote", "content": [p(t("quoted"))]},
    {"type": "rule"},
    {"type": "table", "content": [
        {"type": "tableRow", "content": [{"type": "tableHeader", "content": [p(t("A"))]}, {"type": "tableHeader", "content": [p(t("B|C"))]}]},
        {"type": "tableRow", "content": [{"type": "tableCell", "content": [p(t("1"))]}, {"type": "tableCell", "content": [p(t("2"))]}]}]},
    p({"type": "mention", "attrs": {"id": "u1", "text": "@Sam"}}, t(" see "), {"type": "inlineCard", "attrs": {"url": "https://x.test/b"}}),
    {"type": "mediaSingle", "content": [{"type": "media", "attrs": {"id": "m"}}]},
    {"type": "madeUpBlock", "content": [p(t("kept text"))]},
    {"type": "taskList", "content": [{"type": "taskItem", "attrs": {"state": "DONE"}, "content": [t("done it")]}]},
]})
check("a heading", "## Title" in md, md)
check("marks: bold, code, link", "Some **bold** and `code` and [link](https://x.test/a)." in md, md)
check("a bullet list with a nested one", "- one\n  - nested\n- two" in md, md)
check("an ordered list starts where Jira says", "3. three" in md, md)
check("a code block keeps its language", "```cs\nvar a = 1;\n```" in md, md)
check("a quote", "> quoted" in md, md)
check("a rule", "\n---\n" in md, md)
check("a table (header, rule, row; | escaped)", "| A | B\\|C |\n| --- | --- |\n| 1 | 2 |" in md, md)
check("a mention and a card", "@Sam see https://x.test/b" in md, md)
check("a picture is a note", J.PICTURE in md, md)
check("an unknown block keeps its text", "kept text" in md, md)
check("a task item", "- [x] done it" in md, md)
check("a plain string is passed through", J.adf_to_markdown("  just text ") == "just text")
check("nothing is nothing", J.adf_to_markdown(None) == "" and J.adf_to_markdown({"type": "doc"}) == "")
check("emphasis keeps the spaces outside", J.adf_to_markdown({"content": [p(t("a ", "strong"), t("b"))]}) == "**a** b")

# ---- Markdown -> ADF
adf = J.markdown_to_adf("**Severity:** High  \n**Area:** UI\n\n### Steps to reproduce\n1. Open it\n2. Press `Go`\n\n- a\n- b\n\n```\ncode\n```\nplain _it_ [l](https://x.test)")
kinds = [b["type"] for b in adf["content"]]
check("markdown makes the blocks it is given", kinds == ["paragraph", "heading", "orderedList", "bulletList", "codeBlock", "paragraph"], kinds)
check("a heading has its level", adf["content"][1]["attrs"]["level"] == 3)
check("bold, code, em and a link become marks",
      adf["content"][0]["content"][0] == {"type": "text", "text": "Severity:", "marks": [{"type": "strong"}]}
      and {"type": "code"} in adf["content"][2]["content"][1]["content"][0]["content"][1]["marks"]
      and any(n.get("marks") == [{"type": "em"}] for n in adf["content"][5]["content"])
      and any(n.get("marks") == [{"type": "link", "attrs": {"href": "https://x.test"}}] for n in adf["content"][5]["content"]))
check("no empty text nodes (Jira refuses them)", "\"text\": \"\"" not in json.dumps(adf))
check("an empty text is still a document", J.markdown_to_adf("")["content"] == [{"type": "paragraph", "content": []}])
check("closest issue type", J.closest_type("defect", ["Task", "Bug"]) == "Bug" and J.closest_type("bug", ["Task", "Sub Bug"]) == "Sub Bug"
      and J.closest_type("Task", ["Bug", "Task"]) == "Task" and J.closest_type("x", []) is None)
check("a site is a host name", J.clean_site("https://Example.atlassian.net/browse/X") == "example.atlassian.net"
      and J.clean_site("not a host") == "" and J.clean_site("localhost") == "")

# ---- saved credentials
work = Path(tempfile.mkdtemp(prefix="tatty-jira-"))
J.save_auth(work / "home", J.Creds("example.atlassian.net", "me@example.com", "tok-123"))
raw = (work / "home" / "auth.json").read_text(encoding="utf-8")
got = J.load_auth(work / "home")
check("credentials come back as saved", bool(got) and (got.site, got.email, got.token) == ("example.atlassian.net", "me@example.com", "tok-123"))
check("the token is not readable in its file", "tok-123" not in raw and base64.b64encode(b"tok-123").decode() not in raw, raw)
check("the page's view has no token", "tok-123" not in json.dumps(J.auth_view(work / "home")) and J.auth_view(work / "home")["configured"])
J.clear_auth(work / "home")
check("cleared, nothing is kept", J.load_auth(work / "home") is None and not J.auth_view(work / "home")["configured"])

# ---- against the stand-in Jira
sd = work / "stub"
stub = subprocess.Popen([sys.executable, "-I", str(ROOT / "tools" / "jira-stub.py"), str(sd)])
try:
    for _ in range(100):
        if (sd / "port").exists() and (sd / "port").read_text().strip():
            break
        time.sleep(0.1)
    os.environ["TATTY_JIRA_BASE"] = f"http://127.0.0.1:{(sd / 'port').read_text().strip()}"
    c = J.Creds("example.atlassian.net", "me@example.com", "tok-123")
    check("whoami", J.whoami(c) == "Test Person")
    e = raises(J.whoami, J.Creds(c.site, c.email, "wrong-token"))
    check("a wrong token is a 401 in plain words", bool(e) and e.status == 401 and "reconnect" in str(e) and "wrong-token" not in str(e), str(e))

    (sd / "pagesize").write_text("2")
    board = J.search(c, "project = ABC")
    check("the board is paged through, in Jira's order",
          [i["key"] for i in board["issues"]] == ["ABC-1", "ABC-2", "ABC-3", "not a key"], board)
    one = board["issues"][0]
    check("a ticket's fields", (one["type"], one["status"], one["statusCategory"], one["priority"], one["parentKey"], one["parentSummary"], one["assignee"])
          == ("Bug", "Open", "todo", "P2", "ABC-9", "The epic", "Test Person"), one)
    check("status categories map", [i["statusCategory"] for i in board["issues"][:3]] == ["todo", "inprogress", "done"])
    (sd / "pagesize").unlink()

    d = J.detail(c, "ABC-1")
    check("a ticket's detail", (d["summary"], d["reporter"], d["labels"], d["updated"]) == ("Fix the thing", "Reporter Person", ["ui"], "2026-12-01T10:00:00.000+0000"), d)
    check("its description is Markdown", d["description"].startswith("### Steps\n\n1. Open it\n2. Press **Go**") and d["description"].endswith(J.PICTURE), d["description"])
    check("its sub-tasks and links", d["subtasks"] == [{"key": "ABC-31", "summary": "A sub-task", "status": "Open"}]
          and d["links"] == [{"relation": "blocks", "key": "ABC-4", "summary": "Later"}], d)
    check("its transitions", [(m["id"], m["to"]) for m in d["transitions"]] == [("7", "In Progress"), ("5", "In Review"), ("3", "Closed")])
    check("a key is only a key", raises(J.detail, c, "../board") is not None and raises(J.transitions, c, "abc") is not None)
    check("a missing ticket is a 404", getattr(raises(J.detail, c, "ABC-404"), "status", 0) == 404)

    (sd / "persist").write_text("1")
    J.transition(c, "ABC-1", "7")
    check("a move changes the status", J.search(c, "x")["issues"][0]["status"] == "In Progress")
    (sd / "persist").unlink()
    check("a move Jira refuses is said", "not valid" in str(raises(J.transition, c, "ABC-1", "99")))

    (sd / "rate").write_text("1")
    check("a 429 is tried again once", J.whoami(c) == "Test Person" and not (sd / "rate").exists())

    made = J.create_issue(c, "ABC", "Bug", "A  bug\nwith two lines", "### Steps\n1. a")
    body = json.loads((sd / "created.json").read_text())
    check("an issue is created", made == {"key": "ABC-77", "url": "https://example.atlassian.net/browse/ABC-77"}, made)
    check("with its project, type, one-line summary and ADF description",
          body["fields"]["project"] == {"key": "ABC"} and body["fields"]["issuetype"] == {"name": "Bug"}
          and body["fields"]["summary"] == "A bug with two lines" and body["fields"]["description"]["type"] == "doc", body)
    made = J.create_issue(c, "ABC", "Defect", "x", "y")
    check("a type the project lacks becomes its nearest", made["key"] == "ABC-77" and json.loads((sd / "created.json").read_text())["fields"]["issuetype"] == {"name": "Bug"})
    check("a project key is checked", raises(J.create_issue, c, "abc; drop", "Bug", "x", "y") is not None)

    (sd / "fail").write_text("401")
    e = raises(J.search, c, "x")
    check("401 on a read", bool(e) and e.status == 401)
    (sd / "fail").unlink()

    log = (sd / "requests.log").read_text()
    check("the sign-in is never logged or sent in a URL", "tok-123" not in log and "me@example.com" not in log)

    # a redirect is an error, and the sign-in does not follow it
    import http.server, threading
    seen = []

    class Far(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def do_GET(self):
            seen.append(self.headers.get("Authorization"))
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"{}")

    far = http.server.HTTPServer(("127.0.0.1", 0), Far)
    threading.Thread(target=far.serve_forever, daemon=True).start()

    class Near(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def do_GET(self):
            self.send_response(302)
            self.send_header("Location", f"http://127.0.0.1:{far.server_address[1]}/x")
            self.end_headers()

    near = http.server.HTTPServer(("127.0.0.1", 0), Near)
    threading.Thread(target=near.serve_forever, daemon=True).start()
    os.environ["TATTY_JIRA_BASE"] = f"http://127.0.0.1:{near.server_address[1]}"
    e = raises(J.whoami, c)
    check("a redirect is refused and the sign-in goes no further", bool(e) and not seen, (str(e), seen))
    far.shutdown()
    near.shutdown()

    os.environ["TATTY_JIRA_BASE"] = "http://127.0.0.1:1"
    e = raises(J.whoami, c)
    check("an unreachable Jira is said in plain words", bool(e) and "Couldn't reach Jira" in str(e) and "tok-123" not in str(e), str(e))
finally:
    stub.terminate()
    stub.wait()

sys.exit(1 if failed else 0)
