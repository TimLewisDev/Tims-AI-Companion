#!/usr/bin/env python3
"""jira-stub.py: a small stand-in for Jira Cloud's REST API, for Tatty's tests. Standard library only.

usage: jira-stub.py DIR [PORT]

Listens on 127.0.0.1 (PORT, else any free one) and writes the port to DIR/port. Tatty is pointed at it with
TATTY_JIRA_BASE=http://127.0.0.1:<port>. It answers what Tatty asks of Jira:

  GET  /rest/api/3/myself
  POST /rest/api/3/search/jql            three good tickets and one with no proper key; pages of DIR/pagesize
                                         (the last request body is kept in DIR/search.json)
  GET  /rest/api/3/issue/KEY             a ticket with an ADF description
  GET  /rest/api/3/issue/KEY/transitions
  POST /rest/api/3/issue/KEY/transitions moves the ticket (in memory) to the status of the transition
  POST /rest/api/3/issue                 creates ABC-77 (the request body is kept in DIR/created.json)
  GET  /rest/api/3/issue/createmeta/ABC/issuetypes

The sign-in must be Basic <DIR/expect, default me@example.com:tok-123>; anything else is a 401 (so the tests can
see the right sign-in is sent). Every call is one line "METHOD path" in DIR/requests.log, never the sign-in.

Switches, as files in DIR (the tests touch and remove them):
  fail      every call is refused with the status in the file (401 when it is empty)
  slow      the search takes two seconds           rate   the next call is answered 429 once
  pagesize  N tickets to a page (a number in the file)
  updated-KEY   (its text) is that ticket's "updated" time
  board.json    the tickets instead of the three below: a list of {key, summary, type, status, cat, priority?, parent?}
                (cat is new, indeterminate or done; parent is [key, summary])
  persist   a move is remembered, so the next search shows it (without it each search gives the tickets as they started)
"""
import base64
import json
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

D = Path(sys.argv[1])
LOCK = threading.Lock()
STATE = {"moves": {}}

ISSUES = [
    {"key": "ABC-1", "summary": "Fix the thing", "type": "Bug", "status": "Open", "cat": "new", "priority": "P2",
     "parent": ("ABC-9", "The epic")},
    {"key": "ABC-2", "summary": "Under way", "type": "Story", "status": "In Review", "cat": "indeterminate"},
    {"key": "ABC-3", "summary": "Done one", "type": "Task", "status": "Closed", "cat": "done"},
    {"key": "not a key", "summary": "x", "type": "Bug", "status": "Open", "cat": "new"},
]
# tickets Jira has that the board's search never returns (a ticket linked to a feature by its key)
EXTRA = [{"key": "ABC-7", "summary": "Off the board", "type": "Task", "status": "Open", "cat": "new"},
         {"key": "ABC-8", "summary": "Off the board too", "type": "Bug", "status": "Open", "cat": "new"}]
MOVES = [("7", "Start work", "In Progress", "indeterminate"), ("5", "Send to review", "In Review", "indeterminate"),
         ("3", "Closed", "Closed", "done")]
DESCRIPTION = {"type": "doc", "version": 1, "content": [
    {"type": "heading", "attrs": {"level": 3}, "content": [{"type": "text", "text": "Steps"}]},
    {"type": "orderedList", "content": [
        {"type": "listItem", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Open it"}]}]},
        {"type": "listItem", "content": [{"type": "paragraph", "content": [
            {"type": "text", "text": "Press "}, {"type": "text", "text": "Go", "marks": [{"type": "strong"}]}]}]}]},
    {"type": "mediaSingle", "content": [{"type": "media", "attrs": {"id": "x", "type": "file"}}]}]}


def issues():
    f = D / "board.json"
    if f.exists():
        return [{**i, "parent": tuple(i["parent"]) if i.get("parent") else None} for i in json.loads(f.read_text(encoding="utf-8"))]
    return ISSUES


def current(i):
    """The ticket's status: as moves have left it when `persist` is set, else as it started."""
    return (STATE["moves"].get(i["key"]) if (D / "persist").exists() else None) or (i["status"], i["cat"])


def updated(i):
    f = D / f"updated-{i['key']}"
    return f.read_text().strip() if f.exists() else "2026-12-01T10:00:00.000+0000"


def fields(i):
    status, cat = current(i)
    f = {"summary": i["summary"], "issuetype": {"name": i["type"]}, "status": {"name": status, "statusCategory": {"key": cat}},
         "updated": updated(i), "assignee": {"displayName": "Test Person"}, "labels": ["ui"], "components": [], "fixVersions": []}
    if i.get("priority"):
        f["priority"] = {"name": i["priority"]}
    if i.get("parent"):
        f["parent"] = {"key": i["parent"][0], "fields": {"summary": i["parent"][1]}}
    return f


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def reply(self, code, body=None, extra=None):
        data = b"" if code == 204 else json.dumps(body if body is not None else {}).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if data:
            self.wfile.write(data)

    def handle_any(self, method):
        path = self.path.split("?")[0]
        n = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(n) or b"{}") if n else {}
        what = f" id={body['transition'].get('id')}" if method == "POST" and path.endswith("/transitions") and isinstance(body.get("transition"), dict) else ""
        with LOCK:
            with open(D / "requests.log", "a", encoding="utf-8") as f:
                f.write(f"{method} {path}{what}\n")
        expect = (D / "expect").read_text().strip() if (D / "expect").exists() else "me@example.com:tok-123"
        want = "Basic " + base64.b64encode(expect.encode()).decode()
        if (D / "fail").exists():
            code = (D / "fail").read_text().strip() or "401"
            return self.reply(int(code), {"errorMessages": ["You are not signed in." if code == "401" else "Forbidden"]})
        if self.headers.get("Authorization") != want:
            return self.reply(401, {"errorMessages": ["You are not signed in."]})
        if (D / "rate").exists():
            (D / "rate").unlink()
            return self.reply(429, {}, {"Retry-After": "0"})
        root = "/rest/api/3"
        if method == "GET" and path == root + "/myself":
            return self.reply(200, {"displayName": "Test Person", "emailAddress": "me@example.com"})
        if method == "POST" and path == root + "/search/jql":
            (D / "search.json").write_text(json.dumps(body), encoding="utf-8")
            if (D / "slow").exists():
                time.sleep(2)
            size = int((D / "pagesize").read_text().strip()) if (D / "pagesize").exists() else 100
            start = int(body.get("nextPageToken") or 0)
            every = issues()
            page = every[start:start + size]
            out = {"issues": [{"key": i["key"], "fields": {k: v for k, v in fields(i).items() if k in body.get("fields", [])}}
                              for i in page]}
            if start + size < len(every):
                out["nextPageToken"] = str(start + size)
            else:
                out["isLast"] = True
            return self.reply(200, out)
        if method == "POST" and path == root + "/issue":
            (D / "created.json").write_text(json.dumps(body), encoding="utf-8")
            kind = body.get("fields", {}).get("issuetype", {}).get("name")
            if kind not in ("Bug", "Task", "Story"):
                return self.reply(400, {"errorMessages": [], "errors": {"issuetype": "valid issue type is required"}})
            return self.reply(201, {"id": "10077", "key": "ABC-77"})
        if method == "GET" and path == root + "/issue/createmeta/ABC/issuetypes":
            return self.reply(200, {"issueTypes": [{"name": "Bug"}, {"name": "Task"}, {"name": "Story"}]})
        parts = path[len(root) + 1:].split("/") if path.startswith(root + "/issue/") else []
        issue = next((i for i in issues() + EXTRA if parts and i["key"] == parts[1]), None) if len(parts) >= 2 else None
        if not issue:
            return self.reply(404, {"errorMessages": ["Issue does not exist or you do not have permission to see it."]})
        if len(parts) == 2 and method == "GET":
            f = fields(issue)
            f.update({"reporter": {"displayName": "Reporter Person"}, "description": DESCRIPTION,
                      "subtasks": [{"key": "ABC-31", "fields": {"summary": "A sub-task", "status": {"name": "Open"}}}],
                      "issuelinks": [{"type": {"name": "Blocks", "inward": "is blocked by", "outward": "blocks"},
                                      "outwardIssue": {"key": "ABC-4", "fields": {"summary": "Later"}}}]})
            return self.reply(200, {"key": issue["key"], "fields": f})
        if len(parts) == 3 and parts[2] == "transitions":
            if method == "GET":
                return self.reply(200, {"transitions": [{"id": i, "name": n, "to": {"name": t}} for i, n, t, _ in MOVES]})
            move = next((m for m in MOVES if m[0] == str(body.get("transition", {}).get("id"))), None)
            if not move:
                return self.reply(400, {"errorMessages": ["Transition is not valid."]})
            with LOCK:
                STATE["moves"][issue["key"]] = (move[2], move[3])
            return self.reply(204)
        return self.reply(404, {"errorMessages": ["not here"]})

    def do_GET(self):
        self.handle_any("GET")

    def do_POST(self):
        self.handle_any("POST")


srv = ThreadingHTTPServer(("127.0.0.1", int(sys.argv[2]) if len(sys.argv) > 2 else 0), H)
D.mkdir(parents=True, exist_ok=True)
(D / "port").write_text(str(srv.server_address[1]), encoding="utf-8")
srv.serve_forever()
