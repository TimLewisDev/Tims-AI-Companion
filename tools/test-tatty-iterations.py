#!/usr/bin/env python3
"""test-tatty-iterations.py: checks a feature's iterations (bugs and tasks raised on a feature, each a feature of its own
in a folder inside the feature's): their names, folders and records, their sections, their branches and Bring, where
they are raised from, and what Archive, Delete, Cancel and Remove do to them.
Standard library only; one line a check ("ok" or "FAIL"), exit 1 when any failed.

usage: test-tatty-iterations.py [group ...]

It imports plugins/tatty/app/iterations.py, sections.py and server.py and runs them in a temp folder: a scratch root
(with a copy of tools/fixtures/tatty-root's task board), a scratch git repository and made-up features. No server is
started and no window is shown (TATTY_DRYRUN=1). Groups; no argument runs them all:

  model      names and numbers (never given twice), the folder and the path guard, the Ticket, the record, refusals
  sections   the feature's sections unchanged; an iteration's Review left out, its Merge "Bring into", Debug first
  branches   on the feature's branch (the shared row), a branch of its own, Bring (refused, merged, clashed, resolved)
  sources    a Tasks board card for the iteration, the review decision "Iteration: <name>", QA's links, merge facts
  lifecycle  Remove, Make it a feature, Cancel workflow, Archive and Delete with iterations, a merged feature
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

passed = failed = 0
S = R = I = sections = state = None
tmp = repo = None


def check(name, cond, detail=""):
    global passed, failed
    if cond:
        passed += 1
        print(f"ok    {name}")
    else:
        failed += 1
        print(f"FAIL  {name}")
        if detail:
            print(f"      {str(detail)[:600]}")


def stop(message):
    print(f"FAIL  {message}")
    print(f"\n{passed} passed, {failed + 1} failed")
    sys.exit(1)


def git(*args, cwd=None):
    r = subprocess.run(["git", "-C", str(cwd or repo), *args], capture_output=True, text=True)
    return r.returncode, (r.stdout + r.stderr).strip()


def setup():
    global S, R, I, sections, state, tmp, repo
    tmp = Path(tempfile.mkdtemp(prefix="tatty-iterations-")).resolve()
    os.environ["TATTY_HOME"] = str(tmp / "home")
    os.environ["TATTY_ROOT"] = str(tmp / "root")
    os.environ["TATTY_DRYRUN"] = "1"
    (tmp / "root" / "features").mkdir(parents=True)
    shutil.copytree(ROOT / "tools" / "fixtures" / "tatty-root" / "tasks", tmp / "root" / "tasks")
    sys.path.insert(0, str(ROOT / "plugins" / "tatty" / "app"))
    import server as srv
    import sections as sec
    import reviewdoc as rd
    import iterations as its
    S, sections, R, I = srv, sec, rd, its
    bash = shutil.which("bash")
    if not bash:
        stop("no bash on the PATH")
    state = S.State(str(tmp), bash)
    repo = tmp / "repo"
    repo.mkdir()
    git("init", "-b", "main")
    git("config", "user.email", "t@example.invalid")
    git("config", "user.name", "Test")
    (repo / "reader.css").write_text("a\nb\nc\n")
    git("add", ".")
    git("commit", "-m", "init")


def feature(name, title):
    d = tmp / "root" / "features" / name
    d.mkdir(parents=True, exist_ok=True)
    (d / f"{name} - Ticket.md").write_text(f"# {name}: {title}\n\n## Description\nMade up.\n", encoding="utf-8")
    S.set_feature_title(name, title)
    return S.feature_dir(name)


def new(parent, kind, title, **more):
    return S.iteration_op(state, {"action": "new", "feature": parent, "kind": kind, "title": title, **more})


def section(name, key):
    folder = S.feature_dir(name)
    return next(s for s in S.feature_summary(state, folder, detail=True)["sections"] if s["key"] == key)


def built(name):
    d = S.feature_dir(name)
    (d / f"{name} - Lite Brief.md").write_text("# brief\n", encoding="utf-8")
    (d / f"{name} - Task Status.md").write_text("- State: Complete\n", encoding="utf-8")


# ---------------------------------------------------------------- model

def model():
    feature("SF-0052", "Night-mode reading view")
    code, a = new("SF-0052", "Bug", "The switch forgets its choice", text="Reload and it is light again.")
    check("a bug iteration is made, named <feature>-B1", code == 200 and a.get("name") == "SF-0052-B1", a)
    code, a = new("SF-0052", "Task", "Add a sepia shade")
    check("a task iteration counts on its own: T1", code == 200 and a.get("name") == "SF-0052-T1", a)
    d = S.feature_dir("SF-0052-B1")
    parent = S.feature_dir("SF-0052")
    check("its folder is inside the feature's, under Iterations", d is not None and d.parent == parent / "Iterations", d)
    ticket = (d / "SF-0052-B1 - Ticket.md").read_text(encoding="utf-8") if d else ""
    check("its Ticket says what it is an iteration of, and has the words", "- **Iteration of:** SF-0052 (Night-mode reading view)" in ticket
          and "- **Type:** Bug" in ticket and "Reload and it is light again." in ticket and "## The feature so far" in ticket, ticket[:400])
    check("its title is kept", S.feature_title("SF-0052-B1") == "The switch forgets its choice")
    check("an iteration of an iteration is refused", new("SF-0052-B1", "Bug", "x")[0] == 409)
    check("a name with .. finds no feature", new("../SF-0052", "Bug", "x")[0] == 404 and S.feature_dir("../SF-0052-B1") is None)
    check("a name in no record is no iteration", S.iteration_dir("SF-0052-B9") is None)
    check("a kind other than Bug or Task is refused", new("SF-0052", "Epic", "x")[0] == 400)
    check("an empty title is refused", new("SF-0052", "Bug", "  ")[0] == 400)
    summary = S.features_list(state)
    names = [f["name"] for f in summary.get("features", [])]
    check("the Features list has the feature, not its iterations", "SF-0052" in names and "SF-0052-B1" not in names, names)
    row = next((f for f in summary.get("features", []) if f["name"] == "SF-0052"), {})
    check("the feature's row carries its iterations", [k["name"] for k in row.get("iterations", [])] == ["SF-0052-B1", "SF-0052-T1"], row.get("iterations"))
    code, a = new("SF-0052", "Task", "Throwaway")
    check("a third is T2", a.get("name") == "SF-0052-T2", a)
    check("Remove takes back one with nothing but its Ticket", S.iteration_op(state, {"action": "remove", "feature": "SF-0052-T2"})[0] == 200
          and S.feature_dir("SF-0052-T2") is None)
    code, a = new("SF-0052", "Task", "After a remove")
    check("a removed one's number is not given again: T3", a.get("name") == "SF-0052-T3", a)
    S.iteration_op(state, {"action": "remove", "feature": "SF-0052-T3"})
    detail = S.feature_summary(state, parent, detail=True)
    check("the feature's page says what the next ones will be called", detail.get("iterationNext") == {"Bug": "SF-0052-B2", "Task": "SF-0052-T4"}, detail.get("iterationNext"))
    kid = S.feature_summary(state, d, detail=True)
    check("an iteration's page has its feature and its siblings", (kid.get("iteration") or {}).get("parent") == "SF-0052"
          and [k["name"] for k in kid["iteration"].get("siblings", [])] == ["SF-0052-T1"], kid.get("iteration"))


# ---------------------------------------------------------------- sections

def sections_group():
    plain = feature("SF-0060", "Export logs")
    before = [(s["key"], s["state"], s["label"]) for s in S.feature_summary(state, plain, detail=True)["sections"]]
    new("SF-0060", "Bug", "Export drops the last line")
    after = [(s["key"], s["state"], s["label"]) for s in S.feature_summary(state, plain, detail=True)["sections"]]
    check("a feature's sections are the same with an iteration in its folder", before == after, (before, after))
    review = section("SF-0060-B1", "review")
    check("an iteration's Review is left out: its feature's covers it", review["state"] == "skipped" and review["skipped"] == "iteration", review)
    merge = section("SF-0060-B1", "merge")
    check("its Merge is Bring into the feature", merge["label"] == "Bring into SF-0060", merge["label"])
    check("on the feature's branch, it is in once built (todo now)", merge["state"] == "todo" and not merge["canStart"], merge)
    check("a bug iteration is suggested Debug first", S.feature_summary(state, S.feature_dir("SF-0060-B1"), detail=True)["suggested"] == "debug")
    built("SF-0060-B1")
    check("built on the feature's branch, its Bring is done", section("SF-0060-B1", "merge")["state"] == "done")


# ---------------------------------------------------------------- branches

def branches():
    P = S.feature_dir("SF-0052")
    S.choose_project(P, str(repo))
    B1 = S.feature_dir("SF-0052-B1")
    check("an iteration works in its feature's project", S.feature_project(B1, S.docs_of(B1))[0] == S.feature_project(P, S.docs_of(P))[0] != "",
          (S.feature_project(B1, S.docs_of(B1)), S.feature_project(P, S.docs_of(P))))
    ok, info = S.ensure_branch(B1, str(repo), "", False)
    check("an iteration can't start before its feature has a branch", ok is False and "no branch yet" in info.get("error", ""), info)
    ok, _ = S.ensure_branch(P, str(repo), "", True)
    check("the feature gets its branch", ok)
    pb = S.branch_records()["sf-0052"]["branch"]
    git("switch", "main")
    ok, info = S.ensure_branch(B1, str(repo), "", False)
    _, here = git("branch", "--show-current")
    check("on the feature's branch: the feature's checkout is put back on it", ok and here == pb, (info, here))
    raw = S.branch_records().get("sf-0052-b1")
    check("its row only names its feature", raw and raw.get("shared") == "SF-0052" and not raw.get("branch"), raw)
    check("its branch record reads the feature's", S.branch_record("SF-0052-B1").get("branch") == pb)
    check("removing its worktree touches nothing", S.remove_feature_worktree("SF-0052-B1") == "")
    # T1 on a branch of its own (a worktree stands in for a pool slot)
    S.iterations_save(S.iterations.with_change(S.iterations_load(), "SF-0052-T1", mode="own"))
    wt = tmp / "wt-t1"
    git("worktree", "add", "-b", "feature/SF-0052-T1", str(wt), pb)
    rows = S.branch_records()
    rows["sf-0052-t1"] = {"repo": repo.as_posix(), "branch": "feature/SF-0052-T1", "base": pb, "worktree": wt.as_posix(), "merge": {}}
    S.write_json(S.project_home() / "branches.json", rows)
    check("Bring is refused before the build is done", S.iteration_op(state, {"action": "bring", "feature": "SF-0052-T1"})[0] == 409)
    built("SF-0052-T1")
    check("built, on a branch of its own: ready to bring in", section("SF-0052-T1", "merge")["state"] == "todo")
    (wt / "sepia.css").write_text("x\n")
    git("add", ".", cwd=wt)
    git("commit", "-m", "sepia", cwd=wt)
    (repo / "dirty.txt").write_text("x")
    git("add", "dirty.txt")
    code, a = S.iteration_op(state, {"action": "bring", "feature": "SF-0052-T1"})
    check("Bring is refused while the feature's checkout has changes", code == 409 and "uncommitted" in a.get("error", ""), a)
    git("reset", "-q", "dirty.txt")
    os.remove(repo / "dirty.txt")
    code, a = S.iteration_op(state, {"action": "bring", "feature": "SF-0052-T1"})
    _, log = git("log", "--oneline", "-1")
    check("Bring merges it into the feature's branch", code == 200 and "Merge branch 'feature/SF-0052-T1'" in log, (a, log))
    check("brought in, its Bring is done", section("SF-0052-T1", "merge")["state"] == "done")
    check("brought in, it isn't brought again", S.iteration_op(state, {"action": "bring", "feature": "SF-0052-T1"})[0] == 409)
    # T5: a clash
    code, a = new("SF-0052", "Task", "Wider line spacing", isolate=True)
    name = a.get("name")
    built(name)
    wt2 = tmp / "wt-t5"
    git("worktree", "add", "-b", f"feature/{name}", str(wt2), pb)
    (wt2 / "reader.css").write_text("a\nB-child\nc\n")
    git("commit", "-am", "child", cwd=wt2)
    (repo / "reader.css").write_text("a\nB-feature\nc\n")
    git("commit", "-am", "feature")
    rows = S.branch_records()
    rows[name.lower()] = {"repo": repo.as_posix(), "branch": f"feature/{name}", "base": pb, "worktree": wt2.as_posix(), "merge": {}}
    S.write_json(S.project_home() / "branches.json", rows)
    code, a = S.iteration_op(state, {"action": "bring", "feature": name})
    _, porcelain = git("status", "--porcelain")
    check("a clash is refused with its files, and undone", code == 409 and a.get("conflict") and a.get("files") == ["reader.css"] and porcelain == "", (a, porcelain))
    m = section(name, "merge")
    check("clashed, its Bring is under way with the session that resolves it", m["state"] == "doing" and m["chain"] == [sections.ITERATION_MERGE_SKILL] and m["canStart"], m)
    cmd, into, why = S.iteration_merge_session(S.feature_dir(name))
    check("that session runs in the feature's checkout with the facts", not why and Path(into) == repo and "From: feature/" + name in cmd and "Clashed: reader.css" in cmd, (cmd, into, why))
    git("merge", "--no-ff", "--no-edit", f"feature/{name}")
    (repo / "reader.css").write_text("a\nB-both\nc\n")
    git("add", "reader.css")
    git("commit", "--no-edit")
    code, a = S.iteration_op(state, {"action": "check", "feature": name})
    check("merged by hand, I merged it finds it in", code == 200 and a.get("brought"), a)


# ---------------------------------------------------------------- sources

def sources():
    board = S.tasks_dir("Sample")
    bj = json.loads((board / "board.json").read_text(encoding="utf-8"))
    bj.setdefault("started", {})["T-0001"] = "SF-0070"
    (board / "board.json").write_text(json.dumps(bj), encoding="utf-8")
    feature("SF-0070", "Save system")
    code, a = new("SF-0070", "Bug", "Saves vanish", text="They go.", source={"kind": "tasks", "ref": "T-0001", "label": "T-0001"})
    rec = S.iterations_load()["items"].get("sf-0070-b1") or {}
    card = (rec.get("task") or {}).get("id", "")
    check("a feature started from a card puts its iteration on that board", code == 200 and card and S.task_board(board)["started"].get(card) == "SF-0070-B1", rec)
    text = next((board / "items").glob(card + " *"), None)
    text = text.read_text(encoding="utf-8") if text else ""
    check("the card is a Bug, says whose iteration it is and has the words", "- **Type:** Bug" in text and "- **Iteration of:** T-0001" in text and "They go." in text, text[:300])
    wf = S.feature_workflow(state, "SF-0070")
    check("the feature's card lists its iterations", [k["short"] for k in wf.get("iterations", [])] == ["B1"], wf.get("iterations"))
    check("its source is on its page", S.iteration_view(rec)["source"] == "From the Tasks board: T-0001")
    # the review decision
    P = S.feature_dir("SF-0070")
    doc = P / "SF-0070 - Review Suggestions.md"
    R.create(str(doc), "SF-0070", {"Repository": "r", "Branch": "b", "Base": "main", "Reviewed": "abc", "Report": ""})
    R.change(str(doc), lambda d: [d.add(s) for s in R.parse_spec(
        "summary: Tidy the loader\nseverity: minor\nfinding: A finding.\noption: A | Fix it | now | recommended\n---\n"
        "summary: Second\nseverity: nit\nfinding: two\noption: A | Fix it | now\n")])
    code, a = new("SF-0070", "Task", "Tidy the loader", source={"kind": "review", "ref": "SF-0070 RS01", "label": "RS01"})
    check("a decision naming another feature's iteration is refused", S.review_decide(state, P, {"id": "RS01", "choice": "iteration", "note": "SF-0052-T1"})[0] == 409)
    code, a = S.review_decide(state, P, {"id": "RS01", "choice": "iteration", "note": "SF-0070-T1"})
    check("a suggestion moved to an iteration is decided as Iteration: <name>", code == 200 and a.get("decision") == "Iteration: SF-0070-T1", a)
    _, bad = S.review_load(P)
    check("the document with that decision is in its layout", bad is None, bad)
    r = subprocess.run(["bash", str(ROOT / "plugins/tatty/scripts/suggestions.sh"), "decide", str(doc), "RS02", "iteration", "--note", "not a name"],
                       capture_output=True, text=True)
    check("suggestions.sh refuses an iteration decision that names none", r.returncode == 1, r.stderr)
    check("the iterations made from a suggestion are found by it", [x["name"] for x in S.iterations_from("review", "SF-0070 RS01")] == ["SF-0070-T1"])
    hint = S.merge_row(P)["hint"]
    check("the merge session is told the iterations not in yet", "Open iterations: SF-0070-B1 (Saves vanish): on this branch, not built yet" in hint, hint)


# ---------------------------------------------------------------- lifecycle

def lifecycle():
    code, a = S.workflow_cancel(state, "SF-0070-B1")
    board = S.tasks_dir("Sample")
    check("Cancel workflow on an iteration undoes its card's start and keeps it", code == 200 and a.get("folder") == "kept"
          and S.iteration_dir("SF-0070-B1") is not None and "SF-0070-B1" not in S.task_board(board)["started"].values(), a)
    code, a = S.iteration_op(state, {"action": "detach", "feature": "SF-0070-B1"})
    check("Make it a feature moves its folder up to features/", code == 200 and (tmp / "root" / "features" / "SF-0070-B1").is_dir()
          and S.iteration_of(S.feature_dir("SF-0070-B1")) is None, a)
    check("an iteration can't be archived on its own", S.feature_archive(state, "SF-0070-T1")[0] == 409)
    code, a = S.feature_archive(state, "SF-0070")
    check("archiving a feature takes its iterations with it", code == 200 and S.feature_dir("SF-0070-T1") is None
          and (tmp / "root" / "archive" / "SF-0070" / "Iterations" / "SF-0070-T1").is_dir(), a)
    check("their records stay, for Restore", "sf-0070-t1" in S.iterations_load()["items"])
    code, a = S.feature_restore(state, "SF-0070")
    check("restored, its iterations are back", code == 200 and S.feature_dir("SF-0070-T1") is not None, a)
    feature("SF-0080", "Short-lived")
    new("SF-0080", "Task", "Goes with it")
    code, a = S.feature_delete(state, "SF-0080", False, "I understand")
    check("deleting a feature deletes its iterations' records", code == 200 and "sf-0080-t1" not in S.iterations_load()["items"], a)
    # a merged feature takes no more, and freezes its own
    rows = S.branch_records()
    rows.setdefault("sf-0060", {})["merge"] = {"state": "merged"}
    rows["sf-0060"].setdefault("branch", "feature/SF-0060")
    rows["sf-0060"].setdefault("repo", repo.as_posix())
    S.write_json(S.project_home() / "branches.json", rows)
    check("a merged feature takes no new iterations", new("SF-0060", "Task", "Too late")[0] == 409)
    check("a merged feature's iteration says so", S.feature_summary(state, S.feature_dir("SF-0060-B1"))["iteration"]["parentMerged"] is True)


GROUPS = {"model": model, "sections": sections_group, "branches": branches, "sources": sources, "lifecycle": lifecycle}


def main(argv):
    unknown = [a for a in argv if a not in GROUPS]
    if unknown:
        stop(f"no such group: {', '.join(unknown)} (groups: {', '.join(GROUPS)})")
    setup()
    try:
        for name in argv or list(GROUPS):
            GROUPS[name]()
    finally:
        if tmp is not None:
            for wt in tmp.glob("wt-*"):
                git("worktree", "remove", "--force", str(wt))
            shutil.rmtree(tmp, ignore_errors=True)
    print(f"\n{passed} passed, {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main(sys.argv[1:])
