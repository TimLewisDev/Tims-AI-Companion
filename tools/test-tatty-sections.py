#!/usr/bin/env python3
"""test-tatty-sections.py: checks what Tatty's server says about each part (section) of a feature, and how it starts one.
Standard library only; one line a check ("ok" or "FAIL"), exit 1 when any failed.

usage: test-tatty-sections.py [group ...]

It imports plugins/tatty/app/sections.py and server.py and runs them against a scratch copy of tools/fixtures/tatty-root
and scratch features made here, in a temp folder; no server is started and no window is shown (TATTY_DRYRUN=1, with a
stand-in `claude` first on the PATH). Groups; no argument runs them all:

  states    each section's state, what it lacks and what would supply it, its warnings, its suggestion, its skills
  refusals  going back after a merge, and the quick start on a feature that has gone past a first look
  running   a section with a live session: refused a second one, and going back is refused while it runs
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
    return (f"# Feature: Tech Plan\n\n- **Status:** {status} · **Revision:** {revision}\n\n"
            "## Requirements\n- **R1:** A thing.\n\n## Change Log\n"
            "| Rev | Date | Change | IDs | Source |\n|---|---|---|---|---|\n" + rows)


def old_summary_text(mirrors):
    """The short summary of its plan an older folder keeps under the plan's new name (the toolbox stopped writing it)."""
    return ("# Feature: Tech Plan\n\n> A short summary of the comprehensive plan for review.\n\n"
            f"- **Mirrors revision:** {mirrors} of the comprehensive plan · synced 2026-01-01\n\n"
            "## In one paragraph\nA thing. (R1)\n")


def breakdown_text(read_revision):
    return (f"# Feature: Task Breakdown\n\n- **Tech plan:** [[Feature - Tech Plan]] "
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
    return make_feature(name, {"Tech Plan": plan_text(2), "Task Breakdown": breakdown_text(2),
                               "Task Status": status_text([("WU1", "Done"), ("WU2", "In Progress")])})


# ---------------------------------------------------------------- states

def group_states():
    print("# states")
    demo = FIXTURES / "Demo"
    plan = (demo / "Demo - Tech Plan.md").read_text(encoding="utf-8")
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

    only = make_feature("PlanOnly", {"Tech Plan": plan_text(1)})
    s = summary(only)
    check("a signed-off plan alone: plan done, breakdown to do", (s["plan"]["state"], s["breakdown"]["state"]) == ("done", "todo"), s["plan"])
    check("and the build is supplied by the breakdown", (s["build"]["state"], s["build"]["supplies"]) == ("blocked", "breakdown"), s["build"])

    # an older folder: the plan under its older name and, once it was signed off, the short summary under the new one
    old = make_feature("OldPair", {"Comprehensive Tech Plan": plan_text(2), "Tech Plan": old_summary_text(2)})
    forget()
    rows = [(d["file"], d["doc"]) for d in server.docs_of(old)]
    check("an older plan has the kind Tech Plan, and the summary beside it comes after it as a Tech Plan summary",
          rows == [("OldPair - Comprehensive Tech Plan.md", "Tech Plan"), ("OldPair - Tech Plan.md", "Tech Plan summary")], rows)
    check("the plan is the older file, never the summary", server.first_doc(server.docs_of(old), "Tech Plan")
          == "OldPair - Comprehensive Tech Plan.md")
    s = summary(old, True)
    check("an older signed-off plan: plan done, breakdown to do and not blocked",
          (s["plan"]["state"], s["breakdown"]["state"], s["breakdown"]["missing"]) == ("done", "todo", ""),
          (s["plan"]["state"], s["breakdown"]["state"], s["breakdown"]["missing"]))
    check("the summary is listed with the plan's documents, the plan with its revision",
          [(d["doc"], d.get("revision")) for d in s["plan"]["docs"]] == [("Tech Plan", 2), ("Tech Plan summary", None)], s["plan"]["docs"])
    check("the plan diagram is drawn from the plan, not the summary", server.diagram_plan_doc(old) == "OldPair - Comprehensive Tech Plan.md")
    only_old = make_feature("OldOnly", {"Comprehensive Tech Plan": plan_text(1)})
    s = summary(only_old)
    check("a folder with only the older name works as before: plan done, breakdown to do",
          (s["plan"]["state"], s["breakdown"]["state"], [d["doc"] for d in s["plan"]["docs"]]) == ("done", "todo", ["Tech Plan"]),
          (s["plan"]["state"], s["breakdown"]["state"], s["plan"]["docs"]))
    draft_old = make_feature("OldDraft", {"Comprehensive Tech Plan": plan_text(1, signed=False)})
    check("and an older draft is a plan under way", summary(draft_old)["plan"]["state"] == "doing")
    both = make_feature("BothNames", {"Tech Plan": plan_text(2), "Comprehensive Tech Plan": plan_text(1)})
    check("with a plan under both names, the new name is the plan, as the toolbox picks it",
          server.first_doc(server.docs_of(both), "Tech Plan") == "BothNames - Tech Plan.md")
    rows = [d["doc"] for d in server.docs_of(make_feature("NewPlan", {"Tech Plan": plan_text(1)}))]
    check("a plan under the new name is the plan, with no summary", rows == ["Tech Plan"], rows)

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
    pair = make_feature("PairOne", {"Tech Plan": plan_text(2, log=[(2, "R1")]), "Task Breakdown": breakdown_text(1),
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

    newer = make_feature("PairThree", {"Tech Plan": plan_text(1), "Familiarisation": "# F\n"})
    base = time.time()
    os.utime(newer / "PairThree - Tech Plan.md", (base, base))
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
            check("a section with a live session is not the one suggested: the next one to start is", marked == ["explore"], marked)
    clear_sessions()

    s = summary(features / "Demo")
    want = sections.chains_for(server.section_table_get(), sections.clean_table(server.load_settings().get("sectionSkills")),
                               server.installed_skills())[0]
    check("each section's chain is its default, less the skills this machine hasn't installed",
          {k: v["chain"] for k, v in s.items()} == want, {k: v["chain"] for k, v in s.items()})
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
    model_cases()


def model_cases():
    """sections_of and touched_units on plain dicts (no folders, no server): the branches the features above don't reach."""
    def one(inp, key):
        return next(i for i in sections.sections_of(inp) if i["key"] == key)

    def dr(kind, updated=0):
        return {"doc": kind, "prefix": "X", "file": f"X - {kind}.md", "updated": updated}

    def off(*keys):
        return {"stages": [{"key": k, "on": False} for k in keys]}

    # the lite route's Build: no breakdown, so the variant chain; a Task Status of its own switches it back
    chains = {"build": ["tt-execute"]}
    variants = {"build": {"nobreakdown": ["tt-lite-brief", "tt-execute-lite"]}}
    lite = {"docs": [dr("Lite Brief")], "chains": chains, "variants": variants}
    b = one(lite, "build")
    check("a lite brief with no Task Status: the build is to do and can start", (b["state"], b["canStart"]) == ("todo", True), b)
    check("and runs the lite chain", b["chain"] == ["tt-lite-brief", "tt-execute-lite"], b["chain"])
    check("with the brief already written, the next skill is the build's own",
          one({**lite, "runs": {"build": ["r1"]}, "finished": [{"section": "build", "run": "r1", "skill": "tt-lite-brief"}]}, "build")["next"]
          == "tt-execute-lite")
    status = {"texts": {"status": status_text([("WU1", "In Progress")])}}
    check("a Task Status with no brief goes back to the build's own chain",
          one({"docs": [dr("Task Status")], "chains": chains, "variants": variants, **status}, "build")["chain"] == ["tt-execute"])
    check("a Task Status beside a lite brief still runs the lite chain",
          one({**lite, "docs": lite["docs"] + [dr("Task Status")], **status}, "build")["chain"] == ["tt-lite-brief", "tt-execute-lite"])
    check("a Task Breakdown keeps the build's own chain", one({**lite, "docs": lite["docs"] + [dr("Task Breakdown")]}, "build")["chain"] == ["tt-execute"])

    # what a section waits for, and the ticket when Planning is not needed
    signed = {"texts": {"plan": plan_text(1)}}
    check("a breakdown with no signed plan waits for the plan", (one({}, "breakdown")["state"], one({}, "breakdown")["supplies"]) == ("blocked", "plan"))
    check("a breakdown with Planning left out and no ticket needs a ticket, and nothing supplies it",
          (one({"profile": off("plan")}, "breakdown")["state"], one({"profile": off("plan")}, "breakdown")["supplies"]) == ("blocked", ""))
    check("a ticket lets it start", one({"profile": off("plan"), "docs": [dr("Ticket")]}, "breakdown")["state"] == "todo")
    check("a signed plan lets the breakdown start", one(signed, "breakdown")["state"] == "todo")
    check("a build with nothing written waits for the plan, and for the breakdown once the plan is signed",
          (one({}, "build")["supplies"], one(signed, "build")["supplies"]) == ("plan", "breakdown"))
    both = {"profile": off("plan", "breakdown")}
    check("a build with Planning and the breakdown left out needs a ticket or a signed plan",
          (one(both, "build")["state"], one(both, "build")["supplies"]) == ("blocked", ""))
    check("a ticket lets it start", one({**both, "docs": [dr("Ticket")]}, "build")["state"] == "todo")
    check("so does a signed plan", one({**both, **signed}, "build")["state"] == "todo")

    # review and merge
    check("a review with no commits waits for the build", (one({"commits": 0}, "review")["state"], one({"commits": 0}, "review")["supplies"]) == ("blocked", "build"))
    check("commits not asked for do not block it", one({}, "review")["state"] == "todo")
    check("a review document under way is doing", one({"review": {"doc": "X - Review Suggestions.md", "phase": "decide"}}, "review")["state"] == "doing")
    check("a review that has gone on to the merge is done", one({"review": {"phase": "merge"}}, "review")["state"] == "done")
    check("a merge waits for the review", (one({}, "merge")["state"], one({}, "merge")["supplies"]) == ("blocked", "review"))
    check("a merge can start once the review is done", (one({"review": {"phase": "merge"}}, "merge")["state"], one({"review": {"phase": "merge"}}, "merge")["canStart"]) == ("todo", True))
    check("a merge can start with the review left out", one({"profile": off("review")}, "merge")["state"] == "todo")
    check("an opened request is doing and a merged one is done",
          (one({"merge": {"state": "opened"}}, "merge")["state"], one({"merge": {"state": "merged"}}, "merge")["state"]) == ("doing", "done"))
    check("a merge marked skipped shows as skipped and cannot start",
          (one({"merge": {"skipped": True}}, "merge")["skipped"], one({"merge": {"skipped": True}}, "merge")["canStart"]) == ("legacy", False))

    # can start, running and the skill that comes next
    live = {"sessions": [{"section": "plan", "status": "running", "tag": "s-1", "name": "X : Plan"}]}
    p = one(live, "plan")
    check("a section with a live session is running and cannot start", (p["running"], p["canStart"]) == ({"tag": "s-1", "name": "X : Plan"}, False), p)
    check("a session that has ended is not running", one({"sessions": [{**live["sessions"][0], "status": "ended"}]}, "plan")["running"] is None)
    check("a session with a finished line is not running",
          one({**live, "finished": [{"section": "plan", "run": "s-1", "skill": "tt-adversarial-plan"}]}, "plan")["running"] is None)
    check("a blocked or skipped section cannot start", (one({}, "build")["canStart"], one({"profile": off("explore")}, "explore")["canStart"]) == (False, False))
    check("a section to do can start", one({}, "plan")["canStart"] is True)
    chain = {"explore": ["tt-familiarise", "tt-familiarisation-doc"]}
    fin = {"chains": chain, "runs": {"explore": ["r1"]}, "finished": [{"section": "explore", "run": "r1", "skill": "tt-familiarise"}]}
    check("the next skill follows the last one finished", one(fin, "explore")["next"] == "tt-familiarisation-doc")
    check("and there is none after the last", one({**fin, "finished": [{**fin["finished"][0], "skill": "tt-familiarisation-doc"}]}, "explore")["next"] is None)

    # the units a plan revision may touch
    log = [{"rev": 2, "ids": ["R1"], "change": "c"}, {"rev": 3, "ids": ["R2"], "change": "c"}]
    tmap = [{"id": "T1", "unit": "WU1", "traces": ["R1"]}, {"id": "T2", "unit": "WU2", "traces": ["R2"]}, {"id": "T3", "unit": "WU3", "traces": ["R9"]}]
    done = ["WU1", "WU2", "WU3"]
    check("a plan revision touches the units that trace to what it changed", sections.touched_units(log, tmap, done, [], 1, 3) == ["WU1", "WU2"])
    check("only the changes after the revision read count", sections.touched_units(log, tmap, done, [], 2, 3) == ["WU2"])
    check("a unit already answered for this revision is left out",
          sections.touched_units(log, tmap, done, [{"unit": "WU1", "revision": 3, "answer": "accepted"}], 1, 3) == ["WU2"])
    check("an answer for an older revision does not count",
          sections.touched_units(log, tmap, done, [{"unit": "WU1", "revision": 2, "answer": "accepted"}], 1, 3) == ["WU1", "WU2"])
    check("a unit not yet done is left out", sections.touched_units(log, tmap, ["WU2"], [], 1, 3) == ["WU2"])
    check("no log, no revision read or no plan revision touches nothing",
          [sections.touched_units(*a) for a in (([], tmap, done, [], 1, 3), (log, tmap, done, [], None, 3), (log, tmap, done, [], 1, None))] == [[], [], []])
    check("a revision no change names touches nothing", sections.touched_units(log, tmap, done, [], 3, 3) == [])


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

    # two starts of one section at once: one opens a session, the other is refused
    clear_sessions()
    both = make_feature("RunTwice")
    real_launch = server.launch
    gate = threading.Barrier(2)
    answers = []

    def slow_launch(*a, **k):
        time.sleep(0.5)  # holds the first start inside its launch while the second one begins
        return real_launch(*a, **k)

    def fire():
        gate.wait()
        answers.append(server.start_session(state, both, {"section": "explore", "project": str(proj)}))

    server.launch = slow_launch
    try:
        threads = [threading.Thread(target=fire) for _ in range(2)]
        for t in threads:
            t.start()
        for t in threads:
            t.join(60)
    finally:
        server.launch = real_launch
    codes = sorted(c for c, _ in answers)
    check("two starts of one section at once: one is made and one is refused", codes == [200, 409], answers)
    with state.cond:
        opened = [s for s in state.sessions.values() if s.get("feature") == "RunTwice" and s.get("section") == "explore"]
        pending = set(state.starting)
    check("and only one session is open", len(opened) == 1, opened)
    check("and nothing is left reserved", not pending, pending)
    clear_sessions()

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
    cases = {"a plan": make_feature("QuickPlan", {"Tech Plan": plan_text(1)}),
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

    # a start that names no section, a variant, a skill or a feature state it can use
    base = {"project": str(proj)}
    for what, folder, body in (
            ("a section that does not exist", features / "Empty", {"section": "nonesuch"}),
            ("a variant that does not exist", features / "Empty", {"section": "plan", "variant": "tiny"}),
            ("a variant of a section that has none", features / "Empty", {"section": "explore", "variant": "lite"}),
            ("a skill that is not in the section's list", features / "Empty", {"section": "explore", "step": "tt-nonesuch"})):
        clear_sessions()
        forget()
        code, answer = server.start_session(state, folder, {**base, **body})
        check(f"a start of {what} is refused with 400", code == 400 and answer.get("error"), (code, answer))
    for what, folder, section in (("a blocked section", features / "Empty", "breakdown"),
                                  ("a section marked not needed", make_feature("StartSkipped"), "review")):
        if section == "review":
            server.feature_skip(state, folder, "review")
        clear_sessions()
        forget()
        code, answer = server.start_session(state, folder, {**base, "section": section})
        check(f"a start of {what} is refused with 409", code == 409 and answer.get("error"), (code, answer))
    clear_sessions()
    forget()
    code, answer = server.start_session(state, make_feature("NoPlanToRevise"), {**base, "section": "plan", "revise": True})
    check("revising a plan that does not exist is refused", code == 409 and "no plan" in answer.get("error", "").lower(), (code, answer))
    clear_sessions()

    # the answer to a plan revision: what it names is checked before the toolbox or the Task Status is looked at
    for what, body in (("a unit that is not a work unit's name", {"unit": "not a unit", "answer": "accepted", "revision": 2}),
                       ("an answer that is neither reopened nor accepted", {"unit": "WU1", "answer": "maybe", "revision": 2}),
                       ("a revision of zero", {"unit": "WU1", "answer": "accepted", "revision": 0}),
                       ("a revision that is not a number", {"unit": "WU1", "answer": "accepted", "revision": "2"}),
                       ("a revision that is true", {"unit": "WU1", "answer": "accepted", "revision": True})):
        code, answer = server.section_answer(state, features / "Merged", body)
        check(f"an answer with {what} is refused with 400", code == 400 and answer.get("error"), (code, answer))
    code, answer = server.section_answer(state, make_feature("AnswerNoStatus"), {"unit": "WU1", "answer": "accepted", "revision": 1})
    check("an answer on a feature with no Task Status is refused with 409", code == 409, (code, answer))

    # a unit that cannot be reopened: the refusal says so and no answer is recorded
    if not (server.toolbox_script("tt-common/scripts/status-set.sh") and server.toolbox_script("tt-common/scripts/status-record.sh")):
        skip("reopening a unit: the toolbox checkout has no status-set.sh or status-record.sh")
    else:
        part = make_feature("ReopenNone", {"Tech Plan": plan_text(2), "Task Breakdown": breakdown_text(2),
                                           "Task Status": status_text([("WU1", "Done"), ("WU2", "In Progress")], answers=[])})
        before = (part / "ReopenNone - Task Status.md").read_text(encoding="utf-8")
        code, answer = server.section_answer(state, part, {"unit": "WU9", "answer": "reopened", "revision": 2})
        after = (part / "ReopenNone - Task Status.md").read_text(encoding="utf-8")
        check("reopening a unit the board does not have is refused with 409", code == 409 and answer.get("error"), (code, answer))
        check("and nothing is written to the Task Status", before == after)


# ---------------------------------------------------------------- start

def start(folder, body):
    clear_sessions()
    forget()
    return server.start_session(state, folder, {"project": str(proj), **body})


def installed_all(*ids):
    """True when each skill is installed (or no toolbox is found, so nothing can be told)."""
    have = server.installed_skills()
    return have is None or all(i in have for i in ids)


def group_start():
    print("# start")
    folder = make_feature("Starts")
    if not installed_all("tt-familiarise", "tt-familiarisation-doc"):
        skip("the explore start: tt-familiarise or tt-familiarisation-doc is not installed here")
    else:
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
    if not installed_all("tt-execute", "tt-execute-lite"):
        skip("the table of skills: tt-execute or tt-execute-lite is not installed here")
    else:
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
            code, _ = server.section_skills_set({"section": "nonesuch", "skills": ["tt-execute"]})
            check("a section that does not exist is refused", code == 400)
            code, _ = server.section_skills_set({"section": "build", "skills": "tt-execute"})
            check("skills that are not a list are refused", code == 400)
            code, _ = server.section_skills_set({"section": "build", "skills": [f"tt-s{i}" for i in range(sections.MAX_CHAIN + 1)]})
            check("a list longer than the most allowed is refused", code == 400)
            code, _ = server.section_skills_set({"section": "build", "skills": [7]})
            check("a skill that is not text is refused", code == 400)
            code, answer = server.section_skills_set({"section": "build", "skills": ["tt-execute"], "project": "no-such-project"})
            check("a project that does not exist is refused with 404", code == 404, (code, answer))
        finally:
            server.save_settings({"sectionSkills": {}})
            server.section_skills_set({"section": "build:nobreakdown", "skills": None})

    installed = server.installed_skills() or set()
    check("the installed skills include the toolbox's and Tatty's own", {"tt-execute", "tatty:review"} <= installed, sorted(installed)[:10])

    # the lite variant of Plan
    if not server.toolbox_script("tt-common/scripts/brief-log.sh"):
        skip("the lite variant: the toolbox checkout has no brief-log.sh")
    elif not installed_all("tt-lite-brief"):
        skip("the lite variant: tt-lite-brief is not installed here")
    else:
        none = make_feature("LiteNoTicket")
        code, answer = start(none, {"section": "plan", "variant": "lite"})
        check("the lite plan is refused when there is no ticket, naming it", code == 409 and "ticket" in answer.get("error", "").lower(), (code, answer))
        ticket = make_feature("LiteTicket", {"Ticket": "# LiteTicket: Make the greeting say hello\n\nIt says nothing today.\n"})
        code, answer = start(ticket, {"section": "plan", "variant": "lite"})
        check("the lite plan starts a brief from the ticket", code == 200 and answer["command"].startswith("/tt-lite-brief"), (code, answer))
        check("after writing a Focus Log", any(n["file"].endswith("focus-log.md") for n in server.notes_of(ticket)), server.notes_of(ticket))

    # revising an older folder's plan reviews the plan under its older name and passes nothing else
    if not installed_all("tt-tech-plan-review"):
        skip("revising an older plan: tt-tech-plan-review is not installed here")
    else:
        old = make_feature("ReviseOld", {"Comprehensive Tech Plan": plan_text(1), "Tech Plan": old_summary_text(1)})
        code, answer = start(old, {"section": "plan", "revise": True})
        command = answer.get("command", "") if code == 200 else ""
        check("revising an older plan reviews it, not the summary beside it",
              command.startswith("/tt-tech-plan-review") and "ReviseOld - Comprehensive Tech Plan.md" in command
              and "ReviseOld - Tech Plan.md" not in command, (code, answer))
        clear_sessions()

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
    name = make_feature("MinGate", {"Tech Plan": plan_text(1)})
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
    try:
        server.SECTION_MIN = {"core": "0.0.0", "engineering": "0.0.0"}
        check("with the minimum back, the toolbox is not too old", server.toolbox_too_old() == "")
        clear_sessions()
        # what each answers once the version is no object: the plan has no Task Status to record an answer in
        for what, (code, answer), want, said in (
                ("revise", server.section_action(state, name, "revise", body), 200, ""),
                ("answer", server.section_action(state, name, "answer", answer_body), 409, "no Task Status"),
                ("a debug start", server.start_session(state, name, {**body, "section": "debug"}), 200, ""),
                ("a merge start", server.start_session(state, name, {**body, "section": "merge"}), 200, "")):
            check(f"{what} is no longer refused for the version", code == want and said in answer.get("error", "")
                  and "too old" not in answer.get("error", ""), (code, answer))
        clear_sessions()
    finally:
        server.SECTION_MIN = old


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
        if tmp is not None:
            shutil.rmtree(tmp, ignore_errors=True)
    print(f"\n{passed} passed, {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main(sys.argv[1:])
