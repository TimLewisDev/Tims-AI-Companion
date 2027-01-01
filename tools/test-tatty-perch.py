#!/usr/bin/env python3
"""test-tatty-perch.py: checks the taskbar perch's server side: which features have a Tatty on it (perch.py's
members), the look each one wears (picked from what is owned, starred things more often, kept, picked again), pins
(/api/pin, and "pinned" on the Features list) and the shop's stars (/api/shop's star).
Standard library only; one line a check ("ok" or "FAIL"), exit 1 when any failed.

usage: test-tatty-perch.py [group ...]

It imports plugins/tatty/app/perch.py and server.py and runs them in a temp folder (a scratch home and root with
made-up features and sessions). No server is started and no window is shown (TATTY_DRYRUN=1). Groups; no argument
runs them all:

  members  who is on the perch: live sessions, a question waiting, 30 minutes after the last, iterations under their
           feature, pins, archived features never, the stage from the newest live session
  looks    a look from what is owned, a different avatar each while there are enough, starred ones more likely,
           kept between asks, picked again when no longer owned or asked for anew
  server   /api/perch's view, pins (an iteration pins its feature; refused for no feature), the "pins" event,
           "pinned" on the Features list, the shop's stars (kept, validated, unstarred, refused for no such thing)
  work     the mode a feature was made in (kept, or worked out once for an older one), and the other work on the
           perch: design reviews, stories runs, brainstorms (here and in another window), chats, merge requests;
           each in its mode, on its page, staying a while after it ends
  shared   the perch's size for every project (perchScale, kept to 75-250%), and an older tray app polling
           being noticed (companion_behind) and replaced once in a while
"""

import json
import os
import random
import shutil
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

passed = failed = 0
S = P = state = None
tmp = None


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


def setup():
    global S, P, state, tmp
    tmp = Path(tempfile.mkdtemp(prefix="tatty-perch-")).resolve()
    os.environ["TATTY_HOME"] = str(tmp / "home")
    os.environ["TATTY_ROOT"] = str(tmp / "root")
    os.environ["TATTY_DRYRUN"] = "1"
    (tmp / "root" / "features").mkdir(parents=True)
    sys.path.insert(0, str(ROOT / "plugins" / "tatty" / "app"))
    import server as srv
    import perch as pr
    S, P = srv, pr
    bash = shutil.which("bash")
    if not bash:
        stop("no bash on the PATH")
    state = S.State(str(tmp), bash)


def feature(name, title):
    d = tmp / "root" / "features" / name
    d.mkdir(parents=True, exist_ok=True)
    (d / f"{name} - Ticket.md").write_text(f"# {name}: {title}\n\n## Description\nMade up.\n", encoding="utf-8")
    S.set_feature_title(name, title)
    return d


def session(tag, feature_name, status="running", age=0, seen_ago=0, section=""):
    now = time.time()
    rec = {"tag": tag, "feature": feature_name, "name": f"{feature_name} : {section or 'build'}", "status": status if status == "ended" else "running",
           "started": now - age, "seen": now - seen_ago if status != "starting" else 0, "section": section,
           "folder": str(S.feature_dir(feature_name) or "")}
    if status == "starting":
        rec["seen"] = 0
    state.sessions[tag] = rec
    return rec


def view(name):
    return next((f for f in S.perch_view(state)["features"] if f["name"] == name), None)


def names():
    return [f["name"] for f in S.perch_view(state)["features"]]


# ---------------------------------------------------------------- members (perch.py alone)

def members():
    now = 10_000.0
    parent_of = lambda n: "SF-1" if n.startswith("SF-1-") else None
    exists = lambda n: n != "GONE"
    ses = [
        {"tag": "a", "feature": "SF-1", "status": "running", "started": now - 600, "seen": now - 5, "section": "plan"},
        {"tag": "b", "feature": "SF-1-B1", "status": "ended", "started": now - 100, "seen": now - 50, "section": "debug"},
        {"tag": "c", "feature": "SF-2", "status": "ended", "started": now - 4000, "seen": now - P.STAY - 1},
        {"tag": "d", "feature": "SF-3", "status": "ended", "started": now - 4000, "seen": now - P.STAY - 1},
        {"tag": "e", "feature": "SF-4", "status": "ended", "started": now - 900, "seen": now - P.STAY + 60},
        {"tag": "f", "feature": "GONE", "status": "running", "started": now - 10, "seen": now},
        {"tag": "g", "feature": "", "status": "running", "started": now - 10, "seen": now},
    ]
    rows = P.members(ses, {"q1": "d"}, ["SF-9", "SF-1-T1"], parent_of, exists, now)
    by = {r["name"]: r for r in rows}
    check("a live session puts its feature on the perch", by.get("SF-1", {}).get("live") is True, rows)
    check("an iteration's session stands under its feature", "SF-1-B1" not in by and sorted(by["SF-1"]["tags"]) == ["a", "b"], by.get("SF-1"))
    check("its stage is the live session's, not the newer ended one's", by["SF-1"]["section"] == "plan", by["SF-1"])
    check("a feature quiet for more than 30 minutes has left", "SF-2" not in by, list(by))
    check("one quiet that long stays while its question waits", by.get("SF-3", {}).get("asks") == ["q1"], by.get("SF-3"))
    check("one heard from within 30 minutes stays, not live", by.get("SF-4", {}).get("live") is False, by.get("SF-4"))
    check("a feature whose folder is gone never stands there", "GONE" not in by)
    check("a session with no feature has no Tatty", "" not in by)
    check("a pin puts a feature there with no session", by.get("SF-9", {}).get("pinned") is True and by["SF-9"]["sessions"] == 0, by.get("SF-9"))
    check("an iteration's pin pins its feature", by["SF-1"]["pinned"] is True)
    order = [r["name"] for r in rows]
    check("oldest first, the pinned-only ones last", order[0] in ("SF-3", "SF-1") and order[-1] == "SF-9", order)
    check("nothing of the working left in a row", all("_live" not in r for r in rows))
    check("a row names its newest running session", by["SF-1"]["live_tag"] == "a", by["SF-1"])
    check("one with nothing running names none", by["SF-4"]["live_tag"] == "" and by["SF-9"]["live_tag"] == "", (by["SF-4"], by["SF-9"]))


# ---------------------------------------------------------------- looks (perch.py alone)

CAT = {
    "avatars": [{"id": a} for a in ("polished", "screen", "pebble", "dino", "cat", "owl")],
    "items": [{"id": "party", "slot": "hat"}, {"id": "crown", "slot": "hat"}, {"id": "shades", "slot": "eyes"}],
}


def looks():
    w = {"owned": ["polished", "cat", "owl", "party", "crown", "shades"], "stars": []}
    rng = random.Random(7)
    got, changed = P.looks_for(["A", "B", "C"], {}, w, CAT, rng)
    check("each feature gets a look, and it's new", changed and set(got) == {"A", "B", "C"}, got)
    check("only owned avatars are worn", all(l["avatar"] in ("polished", "cat", "owl") for l in got.values()), got)
    check("a different avatar each while there are enough", len({l["avatar"] for l in got.values()}) == 3, got)
    check("only owned accessories, each in its own slot", all(set(l["outfit"]) <= {"hat", "eyes"} and
          all(i in w["owned"] for i in l["outfit"].values()) for l in got.values()), got)
    again, changed2 = P.looks_for(["A", "B", "C"], got, w, CAT, random.Random(99))
    check("a kept look is kept", again == got and not changed2, again)
    w2 = {**w, "owned": [x for x in w["owned"] if x != got["A"]["avatar"]]}
    later, changed3 = P.looks_for(["A"], got, w2, CAT, random.Random(1))
    check("one no longer all owned is picked again", changed3 and later["A"]["avatar"] in w2["owned"], later)
    check("nothing owned: no avatar to wear", P.pick_look([], {}, [], rng=random.Random(1))["avatar"] == "")
    # starred: four times as likely, and a starred slot filled more often
    ws = {"owned": ["polished", "cat", "owl", "party", "crown"], "stars": ["owl", "crown"]}
    rng = random.Random(3)
    picks = [P.pick_look(*P.owned_parts(ws, CAT), ws["stars"], rng=rng) for _ in range(3000)]
    owl = sum(p["avatar"] == "owl" for p in picks) / len(picks)
    hat = [p["outfit"].get("hat") for p in picks]
    worn = sum(h is not None for h in hat) / len(hat)
    crown = sum(h == "crown" for h in hat) / max(1, sum(h is not None for h in hat))
    check("a starred avatar is picked about four times as often", 0.58 < owl < 0.75, owl)
    check("a slot with a starred thing in it is filled more often", 0.72 < worn < 0.88, worn)
    check("and the starred thing in it about four times as often", 0.72 < crown < 0.88, crown)
    taken = P.pick_look(["cat", "owl"], {}, [], taken=["cat"], rng=random.Random(5))
    check("an avatar not yet worn by another feature comes first", taken["avatar"] == "owl", taken)
    every = P.pick_look(["cat"], {}, [], taken=["cat"], rng=random.Random(5))
    check("and one worn already when there is no other", every["avatar"] == "cat", every)


# ---------------------------------------------------------------- server

def server():
    feature("SF-0052", "Saved filter presets")
    feature("SF-0061", "Upload retry queue")
    feature("SF-0064", "Pinned only")
    S.iteration_op(state, {"action": "new", "feature": "SF-0052", "kind": "Bug", "title": "Wobbles"})
    session("t1", "SF-0052", age=300, section="build")
    session("t2", "SF-0061", age=200, section="plan")
    session("t3", "SF-0052-B1", age=100, section="debug")
    v = S.perch_view(state)
    check("/api/perch has a Tatty a running feature", [f["name"] for f in v["features"]] == ["SF-0052", "SF-0061"], v)
    check("it says how long one stays", v["stay"] == P.STAY)
    a = view("SF-0052")
    check("with its title and stage", a["title"] == "Saved filter presets" and a["stage"] == S.sections.SECTION_LABELS["debug"], a)
    check("its iteration's session among its own", sorted(a["tags"]) == ["t1", "t3"], a)
    check("and a look from what is owned", a["look"]["avatar"] in S.wallet_load()["owned"], a["look"])
    kept = json.loads((S.perch_looks_file()).read_text(encoding="utf-8"))
    check("the looks are kept", set(kept) >= {"SF-0052", "SF-0061"}, kept)
    check("and the same next time", view("SF-0052")["look"] == a["look"])
    check("nothing waiting: no decisions", a["decide"] == 0, a)
    real = S.decide_view
    S.decide_view = lambda st, folder, scope="decide": {"open": 2 if scope == "decide" else 1} if folder.name == "SF-0052" else None
    try:
        check("Decisions Needed and Validation Needed count on his Tatty", view("SF-0052")["decide"] == 3 and view("SF-0061")["decide"] == 0)
    finally:
        S.decide_view = real

    # where a click on his Tatty goes: to what he can answer, else to the session running, else the overview
    check("a feature with a session running opens on that session", view("SF-0061")["open"] == "#workflows/t2", view("SF-0061"))
    check("its newest running session, an iteration's included", view("SF-0052")["open"] == "#workflows/t3", view("SF-0052"))

    state.questions["q9"] = {"tag": "t2", "answers": None}
    check("a question waiting is on its feature", view("SF-0061")["asks"] == ["q9"], view("SF-0061"))
    check("a click goes to the question, where it is answered", view("SF-0061")["open"] == "#workflows/t2/ask/q9", view("SF-0061"))
    state.questions["q9"]["answers"] = {"x": "y"}
    check("and gone once answered", view("SF-0061")["asks"] == [])
    check("and the click is back on the running session", view("SF-0061")["open"] == "#workflows/t2", view("SF-0061"))
    state.sessions["t2"]["closed"] = True
    state.questions["q9"]["answers"] = None
    check("a question whose session tab is closed goes to its feature's page", view("SF-0061")["open"] == "#feature/SF-0061", view("SF-0061"))
    state.questions["q9"]["answers"] = {"x": "y"}
    state.sessions["t2"].pop("closed")

    real = S.decide_view
    S.decide_view = lambda st, folder, scope="decide": {"open": 1} if folder.name == "SF-0052" and scope == "validate" else None
    try:
        check("checks to validate open the Validation page", view("SF-0052")["open"] == "#feature/SF-0052/validate", view("SF-0052"))
        S.decide_view = lambda st, folder, scope="decide": {"open": 2} if folder.name == "SF-0052" else None
        check("decisions open the Decisions page, ahead of the session", view("SF-0052")["open"] == "#feature/SF-0052/decide", view("SF-0052"))
        state.questions["q8"] = {"tag": "t1", "answers": None}
        check("a question comes before a decision", view("SF-0052")["open"] == "#workflows/t1/ask/q8", view("SF-0052"))
        state.questions["q8"]["answers"] = {"x": "y"}
    finally:
        S.decide_view = real

    seq = len(state.events)
    code, r = S.pin_set(state, {"feature": "SF-0064", "on": True})
    check("a feature is pinned", code == 200 and r["pins"] == ["SF-0064"], r)
    ev = [e for e in state.events[seq:] if e["type"] == "pins"]
    check("with a pins event", ev and ev[-1]["feature"] == "SF-0064" and ev[-1]["on"] is True, ev)
    check("and stands on the perch with no session", view("SF-0064") and view("SF-0064")["pinned"] is True and not view("SF-0064")["live"])
    check("one with nothing running opens on its overview", view("SF-0064")["open"] == "#feature/SF-0064", view("SF-0064"))
    code, r = S.pin_set(state, {"feature": "SF-0052-B1", "on": True})
    check("an iteration's pin pins its feature", code == 200 and "SF-0052" in r["pins"] and "SF-0052-B1" not in r["pins"], r)
    check("pinning twice keeps one pin", S.pin_set(state, {"feature": "SF-0052", "on": True})[1]["pins"].count("SF-0052") == 1)
    check("no such feature is refused", S.pin_set(state, {"feature": "NOPE-1", "on": True})[0] == 404)
    rows = {f["name"]: f for f in S.features_list(state)["features"]}
    check("the Features list says which are pinned", rows["SF-0064"].get("pinned") is True and rows["SF-0061"].get("pinned") is False,
          {k: v.get("pinned") for k, v in rows.items()})
    S.pin_set(state, {"feature": "SF-0064", "on": False})
    check("unpinned, with no session it leaves", "SF-0064" not in names(), names())

    # a session quiet for longer than the stay leaves; a pin keeps it
    state.sessions["t2"].update(status="ended", seen=time.time() - P.STAY - 5, started=time.time() - P.STAY - 60)
    check("a feature quiet past the stay has left", "SF-0061" not in names(), names())
    S.pin_set(state, {"feature": "SF-0061", "on": True})
    check("pinned, it stays", "SF-0061" in names())
    check("with its session over, a click goes to the overview", view("SF-0061")["open"] == "#feature/SF-0061", view("SF-0061"))

    # a new look: another avatar than its own and the others' while there is one
    w = S.wallet_load()
    w["owned"] = sorted(set(w["owned"]) | {"cat", "owl", "dino"})
    S.write_json(S.wallet_path(), w)
    before = view("SF-0052")["look"]["avatar"]
    others = {f["look"]["avatar"] for f in S.perch_view(state)["features"] if f["name"] != "SF-0052"}
    seq = len(state.events)
    code, r = S.perch_act(state, {"action": "look", "feature": "SF-0052"})
    after = view("SF-0052")["look"]["avatar"]
    check("New look gives another avatar", code == 200 and after != before and after not in others, (before, after, others, r))
    check("with a perch event", any(e["type"] == "perch" and e.get("feature") == "SF-0052" for e in state.events[seq:]))
    check("a feature not on the perch gets no look", S.perch_act(state, {"action": "look", "feature": "NOPE-1"})[0] in (404, 409))
    check("an action that isn't one is refused", S.perch_act(state, {"action": "dance", "feature": "SF-0052"})[0] == 400)

    # the shop's stars
    code, r = S.shop_act(state, {"action": "star", "id": "owl", "on": True})
    check("an avatar is starred", code == 200 and "owl" in S.wallet_view()["stars"], r)
    code, r = S.shop_act(state, {"action": "star", "id": "crown", "on": True})
    check("an accessory is starred, owned or not", code == 200 and "crown" in S.wallet_view()["stars"], r)
    S.shop_act(state, {"action": "star", "id": "owl", "on": True})
    check("starring twice keeps one star", S.wallet_view()["stars"].count("owl") == 1)
    S.shop_act(state, {"action": "star", "id": "owl", "on": False})
    check("and it is unstarred", "owl" not in S.wallet_view()["stars"])
    check("no such thing is refused", S.shop_act(state, {"action": "star", "id": "unicorn", "on": True})[0] in (400, 404))
    check("a theme can't be starred", S.shop_act(state, {"action": "star", "id": (S.shop_catalogue().get("themes") or [{"id": "x"}])[0]["id"], "on": True})[0] in (400, 404))
    w = S.wallet_load()
    w["stars"] = ["crown", "crown", "unicorn", 5]
    S.write_json(S.wallet_path(), w)
    check("a wallet's stars are tidied as they are read", S.wallet_load()["stars"] == ["crown"], S.wallet_load()["stars"])


# ---------------------------------------------------------------- modes and other work

def work():
    # the mode a feature was made in: kept when it is made, worked out once for one made before
    S.new_feature("MO-0001", "Made in engineering")
    S.new_feature("MO-0002", "From a Jira ticket", mode="production")
    code, made = S.new_numbered_feature("From a design document", mode="design")
    designed = made.get("name", "")
    check("a numbered feature can be made with its mode", code == 200 and designed, made)
    kept = S.read_json(S.feature_modes_file(), {})
    check("a feature made in engineering keeps that mode", kept.get("MO-0001") == "engineering", kept)
    check("one made from a ticket keeps production", kept.get("MO-0002") == "production", kept)
    check("one made from a design document keeps design", kept.get(designed) == "design", kept)
    check("a mode that isn't one is never kept", (S.feature_mode_set("MO-0001", "dance"), S.read_json(S.feature_modes_file(), {})["MO-0001"])[1] == "engineering")
    for n in ("OLD-1", "OLD-2", "OLD-3", "OLD-4"):
        feature(n, f"Made before modes were kept: {n}")
    S.jira_dir().mkdir(parents=True, exist_ok=True)
    (S.jira_dir() / "started.tsv").write_text("ABC-1\tOLD-1\n", encoding="utf-8")
    board = tmp / "root" / "tasks" / "Board"
    board.mkdir(parents=True, exist_ok=True)
    S.write_json(board / "board.json", {"started": {"T-1": "OLD-2"}})
    doc = tmp / "root" / "documents" / "Spec"
    doc.mkdir(parents=True, exist_ok=True)
    S.write_json(S.links_path(doc), {"features": [{"name": "OLD-3", "title": "x"}]})
    got = S.feature_modes(["OLD-1", "OLD-2", "OLD-3", "OLD-4", "MO-0002"])
    check("an older feature started from a Jira ticket is production", got["OLD-1"] == "production", got)
    check("and one from a Tasks card", got["OLD-2"] == "production", got)
    check("one made from a design document is design", got["OLD-3"] == "design", got)
    check("anything else is engineering", got["OLD-4"] == "engineering", got)
    check("what was worked out is kept", S.read_json(S.feature_modes_file(), {}).get("OLD-1") == "production")
    check("and a kept mode wins", got["MO-0002"] == "production")
    session("w1", "OLD-1", age=50)
    f = view("OLD-1")
    check("/api/perch says a feature's mode, kind and page", f and f["mode"] == "production" and f["kind"] == "feature"
          and f["open"] == "#workflows/w1", f)

    # other work: a design review, a stories run, a brainstorm, a chat, an agent on a merge request
    (tmp / "root" / "design" / "Stories").mkdir(parents=True, exist_ok=True)
    bs = tmp / "root" / "brainstorms" / "ideas"
    bs.mkdir(parents=True, exist_ok=True)
    S.brainstorm.save(bs, S.brainstorm.blank("Big ideas"))
    state.docreview_runs["Spec"] = {"name": "Spec", "status": "running", "started": time.time()}
    state.stories_run = {"name": "Stories", "status": "running", "started": time.time()}
    state.chat_runs["c-0000000b"] = {"step": "Thinking", "started": time.time(), "brainstorm": ("ideas", "overview")}
    state.chat_runs["c-0000000c"] = {"step": "Thinking", "started": time.time()}
    S.write_chat({"id": "c-0000000c", "kind": "side", "title": "About: the queue", "messages": []})
    state.chat_runs["c-0000000d"] = {"step": "Thinking", "started": time.time()}
    S.write_chat({"id": "c-0000000d", "kind": "mrwork", "title": "Working on !12", "mr": "gitlab-grp-app-12", "messages": []})
    state.mrs_runs["gitlab-grp-app-12|review"] = {"status": "running", "started": time.time()}
    state.chat_runs["c-0000000e"] = {"step": "Thinking", "started": time.time(), "brainstorm": ("nowhere", "overview")}
    state.chat_runs["c-0000000a"] = {"step": "Thinking", "started": time.time()}
    S.write_chat({"id": "c-0000000a", "kind": "intake", "title": "New task", "messages": []})
    rows = {f["name"]: f for f in S.perch_view(state)["features"]}
    rev = rows.get("document:Spec")
    check("a design review stands on the perch, in design's colour", rev and rev["kind"] == "document" and rev["mode"] == "design"
          and rev["live"] and rev["open"] == "#document/Spec", rev)
    check("with a look of its own", rev and rev["look"]["avatar"] in S.wallet_load()["owned"], rev)
    st = rows.get("stories:Stories")
    check("a user stories run is design's, on its board", st and st["mode"] == "design" and st["open"] == "#design/Stories", st)
    b = rows.get("brainstorm:ideas")
    check("a brainstorm's session is design's, on its part, under its title", b and b["mode"] == "design"
          and b["open"] == "#brainstorm/ideas/overview" and b["chip"] == "Big ideas", b)
    check("a brainstorm of another root (no folder here) isn't there", "brainstorm:nowhere" not in rows, list(rows))
    c = rows.get("chat:c-0000000c")
    check("a chat answering is engineering's, on its tab", c and c["mode"] == "engineering" and c["open"] == "#chats/c-0000000c"
          and c["title"] == "About: the queue", c)
    check("an intake chat isn't (it has no page, and becomes a feature)", "chat:c-0000000a" not in rows, list(rows))
    m = rows.get("mr:gitlab-grp-app-12")
    check("a merge request's agents and its work session are one Tatty", m and m["chip"] == "!12" and m["open"] == "#mrs/gitlab-grp-app-12"
          and "chat:c-0000000d" not in rows, m)
    order = list(rows)
    check("the features stand first, the other work after", order.index("OLD-1") < order.index("document:Spec"), order)
    code, r = S.perch_act(state, {"action": "look", "feature": "document:Spec"})
    check("other work can have a new look", code == 200 and r["feature"] == "document:Spec", r)

    # done: it stays a while, not live, then leaves
    state.docreview_runs["Spec"]["status"] = "done"
    rev = view("document:Spec")
    check("a review that has finished stays, not live", rev and rev["live"] is False, rev)
    state.perch_seen["document:Spec"]["last"] = time.time() - P.STAY - 5
    check("and leaves once quiet past the stay", view("document:Spec") is None, names())
    # a brainstorm another Tatty window is answering (its run file)
    del state.chat_runs["c-0000000b"]
    state.perch_seen.pop("brainstorm:ideas", None)
    S.liverun.write(S.running_dir(), "c-0000000f", {"kind": "turn", "chat": "c-0000000f", "brainstorm": ["ideas", "s1"],
                                                    "server": os.getpid(), "started": time.time()})
    b = view("brainstorm:ideas")
    check("a brainstorm another window is answering stands there too", b and b["live"] and b["open"] == "#brainstorm/ideas/s1", b)
    S.liverun.clear(S.running_dir(), "c-0000000f")
    for d in (state.docreview_runs, state.chat_runs, state.mrs_runs, state.perch_seen):
        d.clear()
    state.stories_run = None
    state.sessions.pop("w1", None)


# ---------------------------------------------------------------- settings and tray apps

def shared():
    check("the perch's size starts at 100%", S.load_settings()["perchScale"] == 100)
    check("it is saved", S._save_settings({"perchScale": 150})["perchScale"] == 150 and S.load_settings()["perchScale"] == 150)
    check("kept to 250% at most", S._save_settings({"perchScale": 900})["perchScale"] == 250)
    check("and 75% at least", S._save_settings({"perchScale": 10})["perchScale"] == 75)
    check("a size that isn't a number changes nothing", S._save_settings({"perchScale": "big"})["perchScale"] == 75)
    check("nor does true", S._save_settings({"perchScale": True})["perchScale"] == 75)
    S._save_settings({"perchScale": 100})
    check("the labels' size starts at 100%", S.load_settings()["perchLabelScale"] == 100)
    check("it is saved", S._save_settings({"perchLabelScale": 150})["perchLabelScale"] == 150)
    check("kept to 250% at most", S._save_settings({"perchLabelScale": 900})["perchLabelScale"] == 250)
    check("and 50% at least", S._save_settings({"perchLabelScale": 10})["perchLabelScale"] == 50)
    check("true changes nothing", S._save_settings({"perchLabelScale": True})["perchLabelScale"] == 50)
    S._save_settings({"perchLabelScale": 100})
    behind = S.companion_behind
    check("a tray app of this version isn't behind", not behind("", "0.99.0", "0.99.0"))
    check("an older one is", behind("", "0.98.0", "0.99.0") and behind("", "0.9.0", "0.10.0"))
    check("a newer one isn't", not behind("", "1.0.0", "0.99.0"))
    check("a dev build never is", not behind("", "dev", "0.99.0"))
    check("one that says nothing and sends no User-Agent is (from before it said)", behind("", None, "0.99.0"))
    check("a browser or the page saying nothing isn't", not behind("Mozilla/5.0 (Windows NT 10.0)", None, "0.99.0"))
    check("nor a test's client", not behind("curl/8.4.0", None, "0.99.0") and not behind("Python-urllib/3.14", None, "0.99.0"))
    ran = []
    real, S.replace_old_companion = S.replace_old_companion, lambda wait=3.0: ran.append(wait)
    try:
        S._behind_at[0] = 0.0
        S.replace_behind_soon()
        S.replace_behind_soon()
        time.sleep(0.3)
        check("an old tray app polling has it replaced, at once and only once in a while", ran == [0], ran)
    finally:
        S.replace_old_companion = real


GROUPS = {"members": members, "looks": looks, "server": server, "work": work, "shared": shared}


def main(argv):
    wanted = argv or list(GROUPS)
    bad = [g for g in wanted if g not in GROUPS]
    if bad:
        print(f"no such group: {', '.join(bad)} (groups: {', '.join(GROUPS)})")
        return 2
    setup()
    try:
        for g in wanted:
            GROUPS[g]()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print(f"\n{passed} passed, {failed} failed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
