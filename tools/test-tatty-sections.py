#!/usr/bin/env python3
"""test-tatty-sections.py: checks what Tatty's server says about each part (section) of a feature, and how it starts one.
Standard library only; one line a check ("ok" or "FAIL"), exit 1 when any failed.

usage: test-tatty-sections.py [group ...]

It imports plugins/tatty/app/sections.py and server.py and runs them against a scratch copy of tools/fixtures/tatty-root
and scratch features made here, in a temp folder; no server is started and no window is shown (TATTY_DRYRUN=1, with a
stand-in `claude` first on the PATH). Groups; no argument runs them all:

  states    each section's state, what it lacks and what would supply it, its warnings, its suggestion, its skills
  running   a section with a live session: refused a second one, and going back is refused while it runs
  refusals  going back after a merge, and the quick start on a feature that has gone past a first look
  start     what starting a section runs: skill, TT_SECTION and the run, the settings table, the lite variant
  minimum   an installed toolbox older than the minimum is refused, the page's data still comes

The toolbox is TATTY_TOOLBOX, else a Tims-AI-Toolbox checkout next to this repo. A toolbox without brief-log.sh or
section.sh makes the checks that need it print "skip" and go on.
"""

import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_TOOLBOX = str(ROOT.parent / "Tims-AI-Toolbox")
FIXTURES = ROOT / "tools" / "fixtures" / "tatty-root" / "features"

passed = failed = 0
server = sections = state = None
tmp = proj = None
features = None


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


def skip(why):
    print(f"skip  {why}")


def stop(message):
    print(f"FAIL  {message}")
    print(f"\n{passed} passed, {failed + 1} failed")
    sys.exit(1)


# ---------------------------------------------------------------- counting the processes the server starts

launched = []
launched_lock = threading.Lock()
real_popen = subprocess.Popen


class CountingPopen(real_popen):
    def __init__(self, args, *a, **k):
        with launched_lock:
            launched.append(args)
        super().__init__(args, *a, **k)


def git_started():
    with launched_lock:
        return [a for a in launched
                if Path(str((a if isinstance(a, (list, tuple)) else [a])[0])).stem.lower() == "git"]


# ---------------------------------------------------------------- the scratch folders

def setup():
    global server, sections, state, tmp, proj, features
    tmp = Path(tempfile.mkdtemp(prefix="tatty-sections-")).resolve()
    os.environ["TATTY_HOME"] = str(tmp / "home")
    os.environ["TATTY_ROOT"] = str(tmp / "root")
    os.environ["TATTY_DRYRUN"] = "1"
    if not os.environ.get("TATTY_TOOLBOX"):
        os.environ["TATTY_TOOLBOX"] = DEFAULT_TOOLBOX
    shutil.copytree(ROOT / "tools" / "fixtures" / "tatty-root", tmp / "root")
    # a stand-in claude: launch() only starts when one is on the PATH, and in a dry run it only says what it would run
    stand = tmp / "bin"
    stand.mkdir()
    (stand / "claude").write_text("#!/bin/sh\nexit 0\n", encoding="utf-8", newline="\n")
    (stand / "claude").chmod(0o755)
    if os.name == "nt":
        (stand / "claude.cmd").write_text("@exit /b 0\r\n", encoding="utf-8", newline="")
    os.environ["PATH"] = str(stand) + os.pathsep + os.environ.get("PATH", "")
    sys.path.insert(0, str(ROOT / "plugins" / "tatty" / "app"))
    import server as srv
    import sections as sec
    server, sections = srv, sec
    bash = shutil.which("bash")
    if not bash:
        stop("no bash on the PATH: the toolbox's scripts are bash scripts")
    missing = [rel for rel in ("tt-common/scripts/workflow-state.sh", "tt-common/scripts/stages.sh")
               if not server.toolbox_script(rel)]
    if missing:
        stop(f"the toolbox ({os.environ['TATTY_TOOLBOX']}) has no {', '.join(missing)}. Set TATTY_TOOLBOX to a "
             "Tims-AI-Toolbox checkout: with none, the script calls return empty and these checks would prove nothing.")
    state = server.State(str(tmp), bash)
    proj = tmp / "project"
    proj.mkdir()
    features = tmp / "root" / "features"


def forget():
    """What a restart of the server forgets, so the next read is made again."""
    with server.script_cache_lock:
        server.script_cache.clear()
        server.repo_tops.clear()
    server.decide_cache.clear()


def clear_sessions():
    with state.cond:
        state.sessions.clear()


def add_session(folder, tag, section):
    with state.cond:
        state.sessions[tag] = {"tag": tag, "feature": folder.name, "folder": folder.as_posix(),
                               "name": f"{folder.name} : {sections.SECTION_LABELS.get(section, section)}",
                               "command": "", "project": "", "workdir": "", "branch": "", "section": section,
                               "started": time.time(), "status": "starting", "seen": 0.0, "claude": "",
                               "doing": "", "usage": None, "model": "", "effort": ""}


def finish(folder, section, tag, skill):
    """A finished line, as the toolbox's skills write one at the end of their run."""
    path = folder / ".tt" / "section-finished.tsv"
    path.parent.mkdir(exist_ok=True)
    with open(path, "a", encoding="utf-8", newline="\n") as f:
        f.write(f"{int(time.time())}\t{section}\t{tag}\t{skill}\n")


def make_feature(name, docs=None, notes=None):
    """<root>/features/<name> with `<name> - <Doc>.md` for each of docs and, for notes, files under it by path."""
    folder = features / name
    folder.mkdir(parents=True)
    for doc, text in (docs or {}).items():
        (folder / f"{name} - {doc}.md").write_text(text, encoding="utf-8", newline="\n")
    for rel, text in (notes or {}).items():
        (folder / rel).parent.mkdir(parents=True, exist_ok=True)
        (folder / rel).write_text(text, encoding="utf-8", newline="\n")
    return folder


def plan_text(revision, signed=True, log=()):
    """A plan whose header and Change Log say what the readers look for. log: (revision, "R1 R2") pairs."""
    rows = "".join(f"| {r} | 2026-01-0{r} | A change | {ids} | review |\n" for r, ids in log)
    status = "Signed off 2026-01-01" if signed else "Draft"
    return (f"# Feature: Comprehensive Tech Plan\n\n- **Status:** {status} · **Revision:** {revision}\n\n"
            "## Requirements\n- **R1:** A thing.\n\n## Change Log\n"
            "| Rev | Date | Change | IDs | Source |\n|---|---|---|---|---|\n" + rows)


def breakdown_text(read_revision):
    return (f"# Feature: Task Breakdown\n\n- **Comprehensive tech plan:** [[Feature - Comprehensive Tech Plan]] "
            f"(plan read: revision {read_revision}, 2026-10-01)\n\n## Task Map\n"
            "| ID | Task | Executor | Depends on | Work unit | Plan step | Traces to |\n"
            "|---|---|---|---|---|---|---|\n"
            "| T01 | Add the store | Agent | — | WU1 | §1 | R1 |\n"
            "| T02 | Add the greeting | Agent | T01 | WU2 | §2 | R2 |\n")


def status_text(units, state_word="In Progress", answers=None, brief_read=None):
    """A Task Status: `units` is (id, status) pairs; answers None leaves out the Plan Answers table (an older document)."""
    out = f"# Status\n- State: {state_word}\n- Progress: 1 of 2 units Done\n"
    if brief_read is not None:
        out += f"- Brief read: revision {brief_read}\n"
    out += ("\n# Work Unit Board\n| ID | Outcome | Tasks | Validated by | Status | Notes |\n|---|---|---|---|---|---|\n"
            + "".join(f"| {u} | Outcome | T01 | Agent | {s} | |\n" for u, s in units))
    if answers is not None:
        out += ("\n# Plan Answers\n| Unit | Revision | Answer | Date |\n|---|---|---|---|\n"
                + "".join(f"| {u} | {r} | {a} | 2026-01-01 |\n" for u, r, a in answers))
    return out


def summary(folder, detail=False):
    """The feature's sections by key (feature_summary), read afresh."""
    forget()
    return {i["key"]: i for i in server.feature_summary(state, folder, detail)["sections"]}


def building(name):
    """A feature with a signed plan, a breakdown that read it and a Task Status under way."""
    return make_feature(name, {"Comprehensive Tech Plan": plan_text(2), "Task Breakdown": breakdown_text(2),
                               "Task Status": status_text([("WU1", "Done"), ("WU2", "In Progress")])})


# ---------------------------------------------------------------- states

def group_states():
    print("# states")
    demo = FIXTURES / "Demo"
    plan = (demo / "Demo - Comprehensive Tech Plan.md").read_text(encoding="utf-8")
    bd = (demo / "Demo - Task Breakdown.md").read_text(encoding="utf-8")
    st = (demo / "Demo - Task Status.md").read_text(encoding="utf-8")
    check("the plan's revision is read", sections.plan_revision(plan) == 2)
    check("the revision a breakdown read is read", sections.read_revision(bd) == 1)
    check("the Done units are listed", sections.done_units(st) == ["WU1"])
    check("the Task Map rows have their units", [(r["id"], r["unit"]) for r in sections.task_map(bd)]
          == [("T01", "WU1"), ("T02", "WU1"), ("T03", "WU2"), ("T04", "WU2")])
    check("a Task Map row has what it traces", sections.task_map(bd)[0]["traces"] == ["R1"])
    log = sections.change_log(plan_text(3, log=[(2, "R1 R2"), (3, "§4")]))
    check("the Change Log rows have their ids", [(r["rev"], r["ids"]) for r in log] == [(2, ["R1", "R2"]), (3, ["§4"])])
    check("an older Task Status has no plan answers", sections.plan_answers(st) == [])
    check("plan answers are read", sections.plan_answers(status_text([("WU1", "Done")], answers=[("WU1", 2, "accepted")]))
          == [{"unit": "WU1", "revision": 2, "answer": "accepted"}])

    empty = summary(features / "Empty", True)
    check("a fresh feature: explore, debug and plan are to do",
          [empty[k]["state"] for k in ("explore", "debug", "plan")] == ["todo"] * 3, {k: v["state"] for k, v in empty.items()})
    check("a fresh feature: breakdown, build, review and merge are blocked",
          [empty[k]["state"] for k in ("breakdown", "build", "review", "merge")] == ["blocked"] * 4,
          {k: v["state"] for k, v in empty.items()})
    check("the breakdown says what it needs and what supplies it",
          (empty["breakdown"]["missing"], empty["breakdown"]["supplies"]) == ("Needs a signed-off plan.", "plan"))
    check("a build with no plan is supplied by the plan", empty["build"]["supplies"] == "plan", empty["build"])
    check("a review with no commits is supplied by the build", empty["review"]["supplies"] == "build", empty["review"])
    check("a merge is supplied by the review", empty["merge"]["supplies"] == "review", empty["merge"])
    check("a feature has all seven sections in order", list(empty) == list(sections.SECTION_KEYS))
    check("a drafting plan is under way", summary(features / "Draft")["plan"]["state"] == "doing")

    only = make_feature("PlanOnly", {"Comprehensive Tech Plan": plan_text(1)})
    s = summary(only)
    check("a signed-off plan alone: plan done, breakdown to do", (s["plan"]["state"], s["breakdown"]["state"]) == ("done", "todo"), s["plan"])
    check("and the build is supplied by the breakdown", (s["build"]["state"], s["build"]["supplies"]) == ("blocked", "breakdown"), s["build"])

    lite = summary(features / "Lite")
    check("a Lite Brief counts as plan and breakdown", (lite["plan"]["state"], lite["breakdown"]["state"]) == ("done", "done"), lite["plan"])
    check("a debug log means debugging is under way", summary(features / "Bugfix")["debug"]["state"] == "doing")
    check("a feature with a Task Status is building", summary(features / "Demo")["build"]["state"] == "doing")
    building("Built")
    (features / "Built" / "Built - Task Status.md").write_text(
        status_text([("WU1", "Done"), ("WU2", "Done")], "Complete"), encoding="utf-8", newline="\n")
    check("a complete Task Status is done", summary(features / "Built")["build"]["state"] == "done")
    fam = make_feature("OnlyFam", {"Familiarisation": "# Familiarisation\n"})
    check("a Familiarisation document alone: explore is done", summary(fam)["explore"]["state"] == "done")

    # the plan moved on since the breakdown read it
    pair = make_feature("PairOne", {"Comprehensive Tech Plan": plan_text(2, log=[(2, "R1")]), "Task Breakdown": breakdown_text(1),
                                    "Task Status": status_text([("WU1", "Done"), ("WU2", "In Progress")], answers=[])})
    one = [e for e in summary(pair)["breakdown"]["stale"] if e["pair"] == 1]
    check("a plan revision ahead of the one read flags the breakdown, with the units it touches",
          len(one) == 1 and one[0]["units"] == ["WU1"], one)
    (pair / "PairOne - Task Status.md").write_text(
        status_text([("WU1", "Done"), ("WU2", "In Progress")], answers=[("WU1", 2, "accepted")]), encoding="utf-8", newline="\n")
    one = [e for e in summary(pair)["breakdown"]["stale"] if e["pair"] == 1]
    check("an answer for the current revision leaves no unit to answer", len(one) == 1 and one[0]["units"] == [], one)

    brief = make_feature("BriefOne", {"Lite Brief": "# Brief\n\n- Revision: 3\n",
                                      "Task Status": status_text([("WU1", "Done")], answers=[], brief_read=2)})
    flagged = summary(brief)["breakdown"]["stale"]
    check("a brief revision ahead of the one the build read is flagged", [e["pair"] for e in flagged] == [1], flagged)
    plain = make_feature("BriefTwo", {"Lite Brief": "# Brief\n\n- Revision: 3\n", "Task Status": status_text([("WU1", "Done")])})
    check("no 'Brief read' line, no flag", summary(plain)["breakdown"]["stale"] == [])

    newer = make_feature("PairThree", {"Comprehensive Tech Plan": plan_text(1), "Familiarisation": "# F\n"})
    base = time.time()
    os.utime(newer / "PairThree - Comprehensive Tech Plan.md", (base, base))
    os.utime(newer / "PairThree - Familiarisation.md", (base + 100, base + 100))
    check("a Familiarisation document newer than the plan flags the plan",
          [e["pair"] for e in summary(newer)["plan"]["stale"]] == [3], summary(newer)["plan"]["stale"])
    os.utime(newer / "PairThree - Familiarisation.md", (base - 100, base - 100))
    check("an older one does not", summary(newer)["plan"]["stale"] == [])

    inp = {"head": "bbb", "reviewed": "aaa"}
    check("a reviewed head that differs from the branch's flags the review (pair 2)",
          [e["pair"] for e in next(i for i in sections.sections_of(inp) if i["key"] == "review")["stale"]] == [2])
    check("without the branch's head there is no such flag",
          not next(i for i in sections.sections_of({"reviewed": "aaa"}) if i["key"] == "review")["stale"])
    check("a summary without detail asks no git and flags no pair 2",
          not summary(features / "Demo")["review"]["stale"])

    skipped = make_feature("SkipReview")
    server.feature_skip(state, skipped, "review")
    s = summary(skipped)
    check("a legacy skip of the review shows as skipped", (s["review"]["state"], s["review"]["skipped"]) == ("skipped", "legacy"), s["review"])
    check("and says why", "Skipped before" in s["review"]["why"], s["review"]["why"])
    skipped = make_feature("SkipMerge")
    server.feature_skip(state, skipped, "merge")
    s = summary(skipped)
    check("a legacy skip of the merge shows as skipped", (s["merge"]["state"], s["merge"]["skipped"]) == ("skipped", "legacy"), s["merge"])
    off = make_feature("ProfileOff", notes={".tt/workflow-stages.tsv": "review\toff\n"})
    s = summary(off)
    check("a section left out by the stage profile shows as skipped", (s["review"]["state"], s["review"]["skipped"]) == ("skipped", "profile"), s["review"])

    for name, folder in (("a fresh", features / "Empty"), ("a part-built", features / "Demo"), ("a running", building("RunsNow"))):
        if name == "a running":
            add_session(folder, "s-sugg", "build")
        s = summary(folder)
        marked = [k for k, v in s.items() if v["suggested"]]
        check(f"{name} feature suggests at most one section", len(marked) <= 1, marked)
        if name == "a fresh":
            check("a fresh feature suggests a first look", marked == ["explore"], marked)
        elif name == "a part-built":
            check("a part-built feature suggests where it is", marked == ["build"], marked)
        else:
            check("a section with a live session is not the one suggested", "build" not in marked, marked)
    clear_sessions()

    s = summary(features / "Demo")
    check("each section's chain is its default", {k: v["chain"] for k, v in s.items()} == sections.SECTION_CHAINS,
          {k: v["chain"] for k, v in s.items()})
    check("quick start is only for a feature with nothing yet",
          [summary(features / n)["plan"]["quickOk"] for n in ("Empty", "Demo", "Bugfix", "OnlyFam", "Draft")]
          == [True, False, False, False, False])

    subprocess.Popen = CountingPopen
    try:
        with launched_lock:
            launched.clear()
        forget()
        server.feature_summary(state, features / "Demo")
        check("a summary without detail starts no git process", not git_started(), git_started())
    finally:
        subprocess.Popen = real_popen


# ---------------------------------------------------------------- running

def group_running():
    print("# running")
    folder = building("RunPlan")
    clear_sessions()
    check("a section with no session is not running", summary(folder)["plan"]["running"] is None)
    add_session(folder, "s-plan", "plan")
    run = summary(folder)["plan"]["running"]
    check("a section with a live session is running", bool(run) and run["tag"] == "s-plan", run)
    finish(folder, "plan", "s-plan", "tt-adversarial-plan")
    check("a finished line ends it", summary(folder)["plan"]["running"] is None)
    (folder / ".tt" / "section-finished.tsv").unlink()

    before = (server.branch_records(), server.chosen_projects())
    code, answer = server.start_session(state, folder, {"section": "plan", "project": str(proj)})
    check("a second session of a running section is refused", code == 409 and answer.get("session", {}).get("tag") == "s-plan", (code, answer))
    check("and the refusal changes no branch or project record", (server.branch_records(), server.chosen_projects()) == before)
    for kind in ("fresh", "revise"):
        code, answer = server.section_action(state, folder, kind, {"project": str(proj)})
        check(f"{kind} is refused while the plan runs", code == 409 and "already running" in answer.get("error", ""), (code, answer))
    clear_sessions()
    add_session(folder, "s-build", "build")
    code, answer = server.section_action(state, folder, "answer", {"unit": "WU1", "answer": "accepted", "revision": 2})
    check("answering is refused while the build runs", code == 409 and "already running" in answer.get("error", ""), (code, answer))

    clear_sessions()
    add_session(folder, "s-plan2", "plan")
    code, answer = server.start_session(state, folder, {"section": "explore", "project": str(proj)})
    check("another section starts while one runs", code == 200, (code, answer))
    check("and a section that shares no documents carries no warning", "warn" not in answer, answer)
    with state.cond:
        state.sessions.pop(answer.get("tag"), None)
    code, answer = server.start_session(state, folder, {"section": "build", "project": str(proj)})
    check("the build starts while the plan runs", code == 200, (code, answer))
    check("and is warned about it", "plan" in answer.get("warn", "").lower() or "Plan" in answer.get("warn", ""), answer)
    clear_sessions()


# ---------------------------------------------------------------- refusals

def group_refusals():
    print("# refusals")
    folder = building("Merged")
    server.save_branch("Merged", {"repo": "", "branch": "feature/merged", "base": "main", "created": int(time.time()),
                                  "merge": {"state": "merged"}})
    clear_sessions()
    for kind, body in (("revise", {}), ("fresh", {}), ("answer", {"unit": "WU1", "answer": "accepted", "revision": 2})):
        code, answer = server.section_action(state, folder, kind, {"project": str(proj), **body})
        check(f"{kind} is refused once the feature is merged", code == 409 and "merged" in answer.get("error", ""), (code, answer))
    quick = {"section": "quick", "project": str(proj)}
    cases = {"a plan": make_feature("QuickPlan", {"Comprehensive Tech Plan": plan_text(1)}),
             "a breakdown": make_feature("QuickBreakdown", {"Task Breakdown": breakdown_text(1)}),
             "a Familiarisation document": make_feature("QuickFam", {"Familiarisation": "# F\n"}),
             "a Debug Log": features / "Bugfix"}
    for what, folder in cases.items():
        code, answer = server.start_session(state, folder, quick)
        check(f"a quick start is refused on a feature with {what}", code == 409, (code, answer))
    clear_sessions()
    code, answer = server.start_session(state, features / "Empty", quick)
    check("a quick start is made on a feature with none of them", code == 200 and answer.get("command", "").startswith("/tt-workflow-quick"), (code, answer))
    clear_sessions()


# ---------------------------------------------------------------- start

def start(folder, body):
    clear_sessions()
    forget()
    return server.start_session(state, folder, {"project": str(proj), **body})


def group_start():
    print("# start")
    folder = make_feature("Starts")
    code, answer = start(folder, {"section": "explore"})
    check("the first section starts", code == 200, (code, answer))
    check("it runs the first skill of its list", answer.get("command", "").startswith("/tt-familiarise "), answer.get("command"))
    check("it says its section", "TT_SECTION=explore" in answer.get("said", ""), answer.get("said"))
    check("and its run", f"TT_SECTION_RUN={answer.get('tag')}" in answer.get("said", ""), answer.get("said"))
    first = answer["tag"]
    check("the session record keeps the section", state.sessions[first]["section"] == "explore")

    (folder / ".tt" / "Starts - Familiarisation").mkdir(parents=True)
    (folder / ".tt" / "Starts - Familiarisation" / "focus-log.md").write_text("# Focus Log\n", encoding="utf-8")
    finish(folder, "explore", first, "tt-familiarise")
    code, answer = start(folder, {"section": "explore"})
    check("a second skill is picked once the first has finished", code == 200 and answer["command"].startswith("/tt-familiarisation-doc"), (code, answer))
    second = answer["tag"]
    check("and joins the run", server.section_runs_get(folder).get("explore") == [first, second], server.section_runs_get(folder))
    finish(folder, "explore", second, "tt-familiarisation-doc")
    code, answer = start(folder, {"section": "explore"})
    check("with every skill finished the first starts again", code == 200 and answer["command"].startswith("/tt-familiarise "), (code, answer))
    check("and the run holds one session", server.section_runs_get(folder).get("explore") == [answer["tag"]], server.section_runs_get(folder))

    # the table of skills (the Lite feature has no breakdown, so its build runs the variant chain of that name)
    lite = features / "Lite"
    try:
        server.save_settings({"sectionSkills": {"build:nobreakdown": ["tt-execute-lite"]}})
        code, answer = start(lite, {"section": "build"})
        check("the user's table decides what the build runs", code == 200 and answer["command"].split()[0] == "/tt-execute-lite", (code, answer))
        code, _ = server.section_skills_set({"section": "build:nobreakdown", "skills": ["tt-execute"]})
        code2, answer = start(lite, {"section": "build"})
        check("a project's entry wins over it", code == 200 and code2 == 200 and answer["command"].split()[0] == "/tt-execute", (code, code2, answer))
        server.section_skills_set({"section": "build:nobreakdown", "skills": ["tt-execute", "tt-nonesuch"]})
        notes = summary(lite)["build"]["notes"]
        check("a skill that is not installed is dropped with a note", any("tt-nonesuch" in n for n in notes), notes)
        server.section_skills_set({"section": "build:nobreakdown", "skills": None})
        code, answer = start(lite, {"section": "build"})
        check("taking the project's entry away falls back to the user's", code == 200 and answer["command"].split()[0] == "/tt-execute-lite", (code, answer))
        code, _ = server.section_skills_set({"section": "build", "skills": ["two words"]})
        check("a skill name with a space is refused", code == 400)
        code, _ = server.section_skills_set({"section": "build", "skills": []})
        check("an empty list is refused", code == 400)
    finally:
        server.save_settings({"sectionSkills": {}})
        server.section_skills_set({"section": "build:nobreakdown", "skills": None})
    installed = server.installed_skills() or set()
    check("the installed skills include the toolbox's and Tatty's own", {"tt-execute", "tatty:review"} <= installed, sorted(installed)[:10])

    # the lite variant of Plan
    if not server.toolbox_script("tt-common/scripts/brief-log.sh"):
        skip("the lite variant: the toolbox checkout has no brief-log.sh")
    else:
        none = make_feature("LiteNoTicket")
        code, answer = start(none, {"section": "plan", "variant": "lite"})
        check("the lite plan is refused when there is no ticket, naming it", code == 409 and "ticket" in answer.get("error", "").lower(), (code, answer))
        ticket = make_feature("LiteTicket", {"Ticket": "# LiteTicket: Make the greeting say hello\n\nIt says nothing today.\n"})
        code, answer = start(ticket, {"section": "plan", "variant": "lite"})
        check("the lite plan starts a brief from the ticket", code == 200 and answer["command"].startswith("/tt-lite-brief"), (code, answer))
        check("after writing a Focus Log", any(n["file"].endswith("focus-log.md") for n in server.notes_of(ticket)), server.notes_of(ticket))

    # the merge section's row is replaced by the guided merge, and still belongs to the merge section
    merge = make_feature("MergeStarts")
    server.feature_skip(state, merge, "review")
    code, answer = start(merge, {"section": "merge"})
    check("the merge starts the guided merge", code == 200 and answer["command"].startswith("/tatty:merge"), (code, answer))
    check("and the session is the merge section's", state.sessions[answer["tag"]]["section"] == "merge" if code == 200 else False)
    clear_sessions()


# ---------------------------------------------------------------- minimum

def group_minimum():
    print("# minimum")
    old = dict(server.SECTION_MIN)
    check("a version is read as numbers", server.version_tuple("0.11.3") == (0, 11, 3))
    check("an empty version reads as nothing", server.version_tuple("") == ())
    name = make_feature("MinGate", {"Comprehensive Tech Plan": plan_text(1)})
    server.feature_skip(state, name, "review")
    body = {"project": str(proj)}
    answer_body = {**body, "unit": "WU1", "answer": "accepted", "revision": 1}
    try:
        server.SECTION_MIN = {"core": "999.0.0", "engineering": "0.0.0"}
        clear_sessions()
        results = {
            "revise": server.section_action(state, name, "revise", body),
            "fresh": server.section_action(state, name, "fresh", body),
            "answer": server.section_action(state, name, "answer", answer_body),
            "a debug start": server.start_session(state, name, {**body, "section": "debug"}),
            "a merge start": server.start_session(state, name, {**body, "section": "merge"}),
        }
        for what, (code, answer) in results.items():
            check(f"{what} is refused by an old toolbox, naming core", code == 409 and "core" in answer.get("error", ""), (code, answer))
        for n in ("Demo", "Lite", "Draft"):
            check(f"the page's data still comes for {n} with an old toolbox", len(summary(features / n)) == 7)
    finally:
        server.SECTION_MIN = old
    if not server.plugin_version_of("core") or not server.plugin_version_of("engineering"):
        skip("the minimum lifted: the toolbox checkout has no plugin.json version to compare")
        return
    server.SECTION_MIN = {"core": "0.0.0", "engineering": "0.0.0"}
    check("with the minimum back, the toolbox is not too old", server.toolbox_too_old() == "")
    clear_sessions()
    for what, (code, answer) in {
        "revise": server.section_action(state, name, "revise", body),
        "answer": server.section_action(state, name, "answer", answer_body),
        "a debug start": server.start_session(state, name, {**body, "section": "debug"}),
        "a merge start": server.start_session(state, name, {**body, "section": "merge"}),
    }.items():
        check(f"{what} is no longer refused for the version", "too old" not in answer.get("error", ""), (code, answer))
    clear_sessions()


GROUPS = {"states": group_states, "refusals": group_refusals, "running": group_running,
          "start": group_start, "minimum": group_minimum}


def main(argv):
    unknown = [a for a in argv if a not in GROUPS]
    if unknown:
        stop(f"no such group: {', '.join(unknown)} (groups: {', '.join(GROUPS)})")
    setup()
    try:
        for name in argv or list(GROUPS):
            GROUPS[name]()
    finally:
        subprocess.Popen = real_popen
    print(f"\n{passed} passed, {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main(sys.argv[1:])
