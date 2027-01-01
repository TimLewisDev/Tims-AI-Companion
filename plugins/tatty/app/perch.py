"""The taskbar perch: which features have an avatar standing on it, and what each one looks like.

One avatar per feature with work going on, from the project's sessions: a feature's iterations
(<feature>-B1, -T1) stand under their feature's avatar, not one of their own. A feature is on the
perch while one of its sessions is starting or running, while a question from one of them waits,
for STAY seconds after its last session was last heard from, and for as long as it is pinned.

Each feature gets a look of its own the first time it is seen: an avatar from those the person has
unlocked and an outfit from the accessories they own, picked at random, with the ones they starred
in the shop more likely. The look is kept (server.py keeps it in <project home>/perch-looks.json)
and picked again only when something in it is no longer owned, or when asked for a new one.

Pure functions only: server.py hands in the sessions, the questions, the pins and the wallet.
"""

import random
import time

STAY = 30 * 60          # seconds a feature stays after its last session was last heard from
LIVE = ("starting", "running")
STAR_WEIGHT = 4         # a starred avatar or accessory is this many times as likely to be picked
WEAR = 0.45             # the chance a spot is filled, with nothing starred for it
WEAR_STARRED = 0.8      # ... and with something starred for it


def last_heard(s):
    """When a session was last heard from (or started, if never)."""
    return max(float(s.get("seen") or 0), float(s.get("started") or 0))


def members(sessions, asks, pins, parent_of, exists, now=None):
    """The features on the perch, oldest first.

    sessions: session views [{tag, feature, status, started, seen, section, name}] (any order);
    asks: {question id: tag} for the questions waiting; pins: the pinned feature names;
    parent_of(name) -> the feature an iteration belongs to, or None; exists(name) -> whether the
    feature's folder is there (an archived or deleted feature is never on the perch).

    Each: {name, tags (newest first), sessions (open ones), live (one is starting or running),
    live_tag (the newest such session's tag, else ""), last (newest heard from), first (oldest started), section (the newest session's), asks,
    pinned}."""
    now = time.time() if now is None else now
    top = lambda n: parent_of(n) or n
    asked = {}
    for qid, tag in asks.items():
        asked.setdefault(tag, []).append(qid)
    rows = {}
    for s in sorted(sessions, key=lambda s: -float(s.get("started") or 0)):
        name = s.get("feature") or ""
        if not name:
            continue
        name = top(name)
        tag = s.get("tag") or ""
        live = s.get("status") in LIVE
        waits = asked.get(tag, [])
        if not live and not waits and now - last_heard(s) > STAY:
            continue
        r = rows.setdefault(name, {"name": name, "tags": [], "sessions": 0, "live": False, "live_tag": "", "last": 0.0, "first": now,
                                   "section": s.get("section") or "", "asks": [], "pinned": False})
        r["tags"].append(tag)
        r["sessions"] += s.get("status") != "ended"
        r["live"] = r["live"] or live
        if live and not r["live_tag"]:  # sessions run newest first, so this is the newest running one
            r["live_tag"] = tag
        r["last"] = max(r["last"], last_heard(s))
        r["first"] = min(r["first"], float(s.get("started") or now))
        r["asks"] += waits
        if live and not r.get("_live"):  # the stage is the newest live session's, else the newest one's
            r["_live"] = True
            r["section"] = s.get("section") or ""
    for name in pins:
        name = top(name)
        r = rows.setdefault(name, {"name": name, "tags": [], "sessions": 0, "live": False, "live_tag": "", "last": 0.0, "first": now + 1,
                                   "section": "", "asks": [], "pinned": True})
        r["pinned"] = True
    for r in rows.values():
        r.pop("_live", None)
    return sorted((r for r in rows.values() if exists(r["name"])), key=lambda r: (r["first"], r["name"]))


def _weighted(rng, choices, stars):
    weights = [STAR_WEIGHT if c in stars else 1 for c in choices]
    return rng.choices(choices, weights=weights, k=1)[0]


def pick_look(avatars, items, stars, taken=(), rng=None):
    """A new look: {avatar, outfit}. avatars: the avatar ids owned; items: {slot: [accessory ids owned]};
    stars: the ids starred; taken: the avatars other features on the perch wear already (one not yet worn
    is picked while there is one)."""
    rng = rng or random.Random()
    stars = set(stars)
    if not avatars:
        return {"avatar": "", "outfit": {}}
    free = [a for a in avatars if a not in set(taken)] or list(avatars)
    avatar = _weighted(rng, free, stars)
    outfit = {}
    for slot in sorted(items):
        owned = items[slot]
        if not owned:
            continue
        starred = any(i in stars for i in owned)
        if rng.random() < (WEAR_STARRED if starred else WEAR):
            outfit[slot] = _weighted(rng, owned, stars)
    return {"avatar": avatar, "outfit": outfit}


def look_holds(look, avatars, items):
    """Whether a kept look is still all owned (and well formed)."""
    if not isinstance(look, dict) or look.get("avatar") not in avatars or not isinstance(look.get("outfit"), dict):
        return False
    return all(isinstance(i, str) and i in items.get(slot, ()) for slot, i in look["outfit"].items())


def owned_parts(wallet, catalogue):
    """(avatar ids owned, {slot: accessory ids owned}) from a wallet and the shop's catalogue."""
    owned = set(wallet.get("owned") or [])
    avatars = [a["id"] for a in catalogue.get("avatars", []) if a["id"] in owned]
    items = {}
    for i in catalogue.get("items", []):
        if i["id"] in owned:
            items.setdefault(i["slot"], []).append(i["id"])
    return avatars, items


def looks_for(names, kept, wallet, catalogue, rng=None):
    """Every name's look: the one kept when it still holds, else a new one. Returns (looks, changed)."""
    avatars, items = owned_parts(wallet, catalogue)
    stars = wallet.get("stars") or []
    looks, changed = {}, False
    for name in names:
        k = kept.get(name)
        if look_holds(k, avatars, items):
            looks[name] = {"avatar": k["avatar"], "outfit": dict(k["outfit"])}
    for name in names:
        if name in looks:
            continue
        taken = [l["avatar"] for l in looks.values()]
        looks[name] = pick_look(avatars, items, stars, taken, rng)
        changed = True
    return looks, changed
