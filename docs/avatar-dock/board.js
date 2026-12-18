// The avatar-dock mock-up board: the bar, the made-up features, the pretend desktop, the scenario engine and
// the pieces every concept shares (an avatar, the peek card, the question bubble, the pop-out). The concepts
// (c-*.js) register themselves with DockBoard.concept() and draw only where their dock sits and how it looks.
//
// The choice lives in the URL hash (#c=e1&l=badge&d=full&t=dark&m=on&s=q1&x=1), so a view can be linked to
// and screenshotted:  c concept (e1 h1 p1 o1)  l look (badge | diff)  d dock size (full | small | hidden)
//   t shade  m motion (on | off)  s a scenario to start from (q1 q2 later ms oops idle)  x=1 the dock held open
//   (as if the pointer were on it: the shelf slid out, the huddle fanned, the perch stood up, the drawer out).
// Nothing writes a style attribute (the app's CSP refuses them); positions go through the CSSOM.
"use strict";
window.DockBoard = (function () {
  // ---------------------------------------------------------------- building
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "style") throw new Error("no style attributes: the app's CSP refuses them");
      if (k === "class") n.className = v;
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false && kid !== "") n.append(kid.nodeType ? kid : String(kid));
    return n;
  }
  // put a box at desktop coordinates (px from the desktop's edges)
  function place(n, pos) {
    for (const k of ["left", "top", "right", "bottom", "width", "height"]) if (pos[k] != null) n.style.setProperty(k, pos[k] + "px");
    for (const [k, v] of Object.entries(pos.vars || {})) n.style.setProperty(k, v);
    return n;
  }

  // ---------------------------------------------------------------- made-up data
  const PROJECTS = {
    sf: { id: "sf", name: "Sunflower", n: 1, avatar: "polished" },
    tt: { id: "tt", name: "Tatty", n: 2, avatar: "pebble" },
  };
  const DIFFERENT = ["polished", "screen", "pebble", "dino", "cat", "owl"];
  const SEED = [
    { id: "SF-0052", p: "sf", kind: "Feature", title: "Saved filter presets", stage: "Build · work unit 2 of 3", state: "writing", sessions: 1 },
    { id: "SF-0061", p: "sf", kind: "Feature", title: "Upload retry queue", stage: "Build · checks", state: "waiting", sessions: 1 },
    { id: "SF-0064", p: "sf", kind: "Feature", title: "Team chat mentions", stage: "Plan · Technical design", state: "delegating", sessions: 1 },
    { id: "SF-0067", p: "sf", kind: "Bug", title: "Crash on resume from background", stage: "Debug", state: "reading", sessions: 1 },
    { id: "TAT-0012", p: "tt", kind: "Feature", title: "Avatar dock", stage: "Explore", state: "thinking", sessions: 1 },
    { id: "TAT-0015", p: "tt", kind: "Feature", title: "Patch notes search", stage: "Review", state: "asleep", sessions: 0 },
  ];
  const ASKS = {
    "SF-0052": { q: "Should a preset keep each column's own width, or reset them all?", d: "Resetting keeps the table tidy; keeping widths is what people do by hand today.", o: ["Reset them", "Keep their own"] },
    "SF-0061": { q: "The checks failed on one test. Look into it now or leave it for the review?", d: "UploadQueueTests.Reorder_KeepsOrder fails on the build machine only.", o: ["Look now", "Leave it"] },
    "SF-0064": { q: "Which store should the mention list read from?", d: "The chat cache is already in memory; the team store is the one the server keeps right.", o: ["Chat cache", "Team store", "Both, cache first"] },
    "SF-0067": { q: "I can reproduce it. Add temporary logging around the resume path?", d: "Four lines, marked, taken out before the debug session ends.", o: ["Add the logging", "Not yet"] },
    "TAT-0012": { q: "Is the dock one window for every project, or one per project?", d: "One window sees every project; one per project is how the tray app works today.", o: ["One for all", "One per project"] },
    "TAT-0015": { q: "Search the patch notes as you type, or on Enter?", d: "There are about 120 releases; as-you-type is cheap at that size.", o: ["As you type", "On Enter"] },
  };
  const MILESTONE = {
    "SF-0052": "Work unit 2 done", "SF-0061": "Build complete", "SF-0064": "Plan signed off",
    "SF-0067": "Root cause found", "TAT-0012": "Exploration written up", "TAT-0015": "Review done",
  };
  const DOING = {
    idle: "Just stopped", thinking: "Thinking", reading: "Reading code", writing: "Writing code", running: "Running a command",
    delegating: "Two helpers working", waiting: "Waiting on a command", needs: "Needs you", oops: "A tool call failed",
    celebrate: "Milestone!", asleep: "Nothing running",
  };

  // ---------------------------------------------------------------- state
  const S = { c: "e1", l: "badge", d: "full", t: "dark", m: "on", s: "", x: "" };
  const DEF = { ...S };
  let W, timers = [], playing = false;
  function fresh() {
    return { feats: SEED.map(f => ({ ...f })), asks: [], later: new Set(), ms: null, oops: new Set(), flagged: new Set(),
      idle: false, last: "SF-0052", ui: {} };
  }
  const feat = id => W.feats.find(f => f.id === id);
  function later(fn, ms) { const t = setTimeout(() => { timers = timers.filter(x => x !== t); fn(); }, ms); timers.push(t); return t; }
  function stopTimers() { timers.forEach(clearTimeout); timers = []; playing = false; }

  function readHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    for (const k of Object.keys(S)) if (h.has(k)) S[k] = h.get(k);
    if (!CONCEPTS[S.c]) S.c = Object.keys(CONCEPTS)[0];
  }
  function writeHash() {
    const h = new URLSearchParams();
    for (const [k, v] of Object.entries(S)) if (v && v !== DEF[k]) h.set(k, v);
    history.replaceState(null, "", "#" + h.toString());
  }

  // what a feature's avatar is doing: a question outranks everything, then a milestone, then a failure
  function stateOf(f) {
    if (W.asks.includes(f.id)) return "needs";
    if (W.ms === f.id) return "celebrate";
    if (W.oops.has(f.id)) return "oops";
    if (W.idle) return "asleep";
    return f.state;
  }
  const doing = f => DOING[stateOf(f)] || stateOf(f);
  function level(f) {
    const s = stateOf(f);
    if (s === "needs" || s === "oops" || s === "celebrate" || s === "asleep" || s === "waiting") return s;
    return "work";
  }
  // the one thing out of the dock: the first question not put off for later, else a milestone
  function popped() {
    const a = W.asks.find(id => !W.later.has(id));
    if (a) return { f: feat(a), kind: "ask" };
    if (W.ms) return { f: feat(W.ms), kind: "ms" };
    return null;
  }
  const waiting = () => { const p = popped(); return W.asks.filter(id => !(p && p.kind === "ask" && p.f.id === id)); };
  const allIdle = () => W.idle && !W.asks.length && !W.ms;
  const groups = () => Object.values(PROJECTS).map(p => ({ p, feats: W.feats.filter(f => f.p === p.id) }));

  // ---------------------------------------------------------------- an avatar
  const MOUTH = { needs: "o", oops: "wobble", celebrate: "happy", asleep: "flat" };
  function avatarIdOf(f) { return S.l === "badge" ? PROJECTS[f.p].avatar : DIFFERENT[SEED.findIndex(x => x.id === f.id) % DIFFERENT.length]; }
  // o.px: the width drawn; o.head: just the head (the drawing's icon box); o.chip: "id" | "short" | "none" | "auto"
  function avatar(f, o = {}) {
    const { px = 48, head = false, box = null, chip = "auto", small = false, cls = "", still = false } = o;
    const id = avatarIdOf(f), st = stateOf(f), pj = PROJECTS[f.p];
    const holder = el("span", { class: "dk-draw" });
    const scale = head ? px / iconW(id) : px / (box ? box[2] : 104);
    holder.innerHTML = window.TattyAvatar.svg(id, head ? { scale, box: "icon" } : box ? { scale, box } : { scale });
    const svg = holder.querySelector("svg");
    svg.querySelectorAll(".num").forEach(t => { t.textContent = String(pj.n); });
    if (S.m === "off" || still) svg.setAttribute("class", `tatty st-${st} mo-${MOUTH[st] || "neutral"}`);
    else window.TattyAvatar.animate([svg], id, st);
    const lv = level(f);
    const waitingAsk = W.asks.includes(f.id) && !(popped() && popped().f.id === f.id);
    let chipText = "";
    const want = chip === "auto" ? (S.l === "badge" ? (small ? "short" : "id") : (small ? "none" : "id")) : chip;
    if (want === "id") chipText = f.id;
    else if (want === "short") chipText = f.id.replace(/^[A-Z]+-0*/, "");
    const n = el("span", { class: `dk-av pj${pj.n} lv-${lv} ${head ? "is-head" : "is-body"} ${small ? "is-small" : ""} ${cls}`.trim(), "data-f": f.id, tabindex: "0",
      "aria-label": `${f.id} ${f.title}: ${doing(f)}` },
      el("span", { class: "dk-ring" }), holder,
      chipText ? el("span", { class: "dk-chip" }, chipText) : null,
      waitingAsk ? el("span", { class: "dk-bang", title: "A question is waiting" }, "!") : null,
      !waitingAsk && W.flagged.has(f.id) ? el("span", { class: "dk-bang x", title: "Something failed" }, "×") : null,
      lv === "celebrate" && !(popped() && popped().f.id === f.id) ? confetti(8) : null);
    return n;
  }
  const ICON_W = {};
  function iconW(id) {
    if (!ICON_W[id]) {
      const m = window.TattyAvatar.svg(id, { box: "icon" }).match(/viewBox="([^"]+)"/);
      ICON_W[id] = m ? +m[1].split(" ")[2] : 72;
    }
    return ICON_W[id];
  }
  function confetti(n = 14) { return el("span", { class: "dk-confetti", "aria-hidden": "true" }, Array.from({ length: n }, () => el("i"))); }
  const projChip = pj => el("span", { class: `dk-pj pj${pj.n}` }, el("b", null, String(pj.n)), pj.name);

  // ---------------------------------------------------------------- the question bubble and the pop-out
  function bubble(f, kind, tail) {
    const pj = PROJECTS[f.p];
    const head = el("div", { class: "dk-bh" },
      el("span", { class: "dk-kick " + kind }, kind === "ask" ? "Needs you" : "Milestone"),
      el("span", { class: "dk-fid" }, f.id), projChip(pj), el("span", { class: "grow" }),
      el("button", { type: "button", class: "dk-close", "aria-label": "Put it back", title: kind === "ask" ? "Later" : "Close",
        onclick: () => kind === "ask" ? putOff(f.id) : endMilestone() }, "×"));
    const b = el("div", { class: `dk-bubble tail-${tail} k-${kind}` }, head, el("div", { class: "dk-title" }, f.title));
    if (kind === "ask") {
      const a = ASKS[f.id];
      b.append(el("div", { class: "dk-q" }, a.q), el("div", { class: "dk-d" }, a.d),
        el("div", { class: "dk-opts" }, a.o.map(t => el("button", { type: "button", class: "dk-opt", onclick: () => answer(f.id, t) }, t))),
        el("div", { class: "dk-foot" },
          el("button", { type: "button", class: "dk-go", onclick: () => go(f, `#workflows/${f.id.toLowerCase()}-1/ask/q3`) }, "Go to the question"),
          el("button", { type: "button", class: "dk-later", onclick: () => putOff(f.id) }, "Later")));
      const more = waiting();
      if (more.length) b.append(el("div", { class: "dk-more" }, `+${more.length} more waiting:`,
        more.map(id => el("button", { type: "button", class: "dk-morechip", onclick: () => showAsk(id) }, id))));
    } else {
      b.append(el("div", { class: "dk-q" }, MILESTONE[f.id]),
        el("div", { class: "dk-foot" }, el("button", { type: "button", class: "dk-go", onclick: () => go(f) }, "Open the feature")));
    }
    return b;
  }
  // the avatar out of the dock at full size with its bubble; side: where the bubble goes (left, right, top)
  // it bounces out only when a different one comes out, not each time the board is drawn again
  let lastPop = "";
  function popper(f, kind, side, o = {}) {
    const key = `${S.c}:${kind}:${f.id}`, enter = key !== lastPop;
    lastPop = key;
    const fig = el("div", { class: "dk-fig" }, avatar(f, { px: o.px || 104, chip: "none", cls: "popped" }), kind === "ms" ? confetti(18) : null);
    return el("div", { class: `dk-popper side-${side} k-${kind} ${enter ? "enter" : ""} ${o.cls || ""}`.trim(), "data-cost": "pop" },
      bubble(f, kind, side === "left" ? "right" : side === "right" ? "left" : "bottom"), fig);
  }

  // ---------------------------------------------------------------- what happens
  function toast(title, sub) {
    const box = document.getElementById("toasts");
    const t = el("div", { class: "dk-toast" }, el("b", null, title), sub ? el("span", null, sub) : null);
    box.append(t);
    setTimeout(() => t.classList.add("out"), 3200);
    setTimeout(() => t.remove(), 3700);
  }
  function go(f, route) { W.last = f.id; toast(`Would open ${route || "#feature/" + f.id}`, `${f.id} · ${f.title}, in the ${PROJECTS[f.p].name} window`); render(); }
  function ask(id) {
    if (W.asks.includes(id)) { showAsk(id); return; }
    W.idle = false; W.asks.push(id); W.later.delete(id);
    const p = popped();
    toast(`${id} asks you something`, p && p.f.id === id ? "It comes out of the dock." : "Another question is out, so this one waits with a ! badge.");
    render();
  }
  function answer(id, choice) {
    const p = popped();
    id = id || (p && p.kind === "ask" && p.f.id) || W.asks[0];
    if (!id) { toast("Nothing to answer"); return; }
    W.asks = W.asks.filter(x => x !== id); W.later.delete(id); W.last = id;
    toast(`Answered ${id}`, choice ? `“${choice}”: the session carries on.` : "The session carries on.");
    render();
  }
  function putOff(id) { W.later.add(id); toast(`${id} can wait`, "Back in the dock, with its ! badge kept."); render(); }
  function showAsk(id) { W.later.delete(id); W.asks = [id, ...W.asks.filter(x => x !== id)]; render(); }
  let msTimer = null;
  function milestone(id, hold) {
    W.idle = false; W.ms = id; clearTimeout(msTimer);
    toast(`${id}: ${MILESTONE[id]}`, popped() && popped().kind === "ask" ? "A question is out, so only confetti in the dock." : "A short pop, then back.");
    if (!hold) msTimer = later(endMilestone, 4500);
    render();
  }
  function endMilestone() { clearTimeout(msTimer); W.ms = null; render(); }
  function oops(id, hold) {
    W.idle = false; W.oops.add(id); W.flagged.add(id);
    toast(`${id}: a tool call failed`, "A wobble and an × badge in the dock; nothing pops out.");
    if (!hold) later(() => { W.oops.delete(id); render(); }, 5000);
    render();
  }
  function toggleIdle() {
    W.idle = !W.idle;
    if (W.idle) { W.asks = []; W.later.clear(); W.ms = null; W.oops.clear(); }
    toast(W.idle ? "Every session has stopped" : "Work starts again", W.idle ? "The avatars nod off and the dock tucks itself away." : "");
    render();
  }
  const PLAY = [
    [0, () => { if (W.idle) toggleIdle(); }],
    [1500, () => ask("SF-0064")],
    [4500, () => ask("TAT-0012")],
    [3500, () => milestone("SF-0052")],
    [5000, () => answer("SF-0064", "Team store")],
    [4000, () => oops("SF-0061")],
    [4000, () => answer("TAT-0012", "One for all")],
    [3500, () => milestone("SF-0064")],
    [5500, () => toggleIdle()],
    [5000, () => { toggleIdle(); playing = false; render(); }],
  ];
  function play() {
    if (playing) return;
    stopTimers(); W = fresh(); playing = true; render();
    let at = 0;
    for (const [dt, fn] of PLAY) { at += dt; later(fn, at); }
  }
  function scenario(s) {
    if (s === "q1" || s === "later") ask("SF-0064");
    if (s === "q2") { ask("SF-0064"); ask("TAT-0012"); }
    if (s === "later") putOff("SF-0064");
    if (s === "ms") milestone("SF-0052", true);
    if (s === "oops") oops("SF-0061", true);
    if (s === "idle") toggleIdle();
    document.getElementById("toasts").replaceChildren();
  }

  // ---------------------------------------------------------------- the peek card
  let peekFor = null, peekHide = null;
  function deskScale() { return (document.getElementById("desk")._k) || 1; }
  function toDesk(r) {
    const d = document.getElementById("desk").getBoundingClientRect(), k = deskScale();
    return { left: (r.left - d.left) / k, top: (r.top - d.top) / k, right: (r.right - d.left) / k, bottom: (r.bottom - d.top) / k };
  }
  function showPeek(target) {
    const f = feat(target.dataset.f);
    if (!f) return;
    clearTimeout(peekHide);
    if (peekFor === target) return;
    peekFor = target;
    const pk = document.getElementById("peek"), pj = PROJECTS[f.p], q = W.asks.includes(f.id);
    W.flagged.delete(f.id);
    pk.replaceChildren(
      el("div", { class: "dk-ph" }, el("span", { class: "dk-fid" }, f.id), el("span", { class: "dk-kind" }, f.kind), el("span", { class: "grow" }), projChip(pj)),
      el("div", { class: "dk-title" }, f.title),
      el("dl", { class: "dk-dl" },
        el("dt", null, "Stage"), el("dd", null, f.stage),
        el("dt", null, "Now"), el("dd", { class: "lv-" + level(f) }, el("i", { class: "dk-dot" }), doing(f)),
        el("dt", null, "Sessions"), el("dd", null, f.sessions ? `${f.sessions} open` : "none open")),
      el("div", { class: "dk-pf" },
        q ? el("button", { type: "button", class: "dk-go hot", onclick: () => { hidePeek(true); showAsk(f.id); } }, "Show the question") : null,
        el("button", { type: "button", class: "dk-go", onclick: () => { hidePeek(true); go(f); } }, "Go to the feature")));
    pk.hidden = false;
    const r = toDesk(target.getBoundingClientRect()), w = 270, h = pk.offsetHeight || 160;
    let x, y;
    if (r.bottom > 990) { x = Math.min(1920 - w - 8, Math.max(8, (r.left + r.right) / 2 - w / 2)); y = r.top - h - 12; }
    else if (r.left > 960) { x = r.left - w - 12; y = (r.top + r.bottom) / 2 - h / 2; }
    else { x = r.right + 12; y = (r.top + r.bottom) / 2 - h / 2; }
    place(pk, { left: Math.round(x), top: Math.round(Math.max(8, Math.min(1032 - h - 8, y))) });
  }
  function hidePeek(now) {
    clearTimeout(peekHide);
    const go = () => { document.getElementById("peek").hidden = true; peekFor = null; };
    if (now) go(); else peekHide = setTimeout(go, 260);
  }

  // ---------------------------------------------------------------- the concepts
  const CONCEPTS = {};
  function concept(id, def) { CONCEPTS[id] = def; }
  function ctx() {
    return { el, place, avatar, bubble, popper, confetti, projChip, groups: groups(), feats: W.feats, popped: popped(),
      waiting: waiting(), allIdle: allIdle(), size: S.d, look: S.l, held: S.x === "1", stateOf, level, doing, W, render,
      go, showAsk, needCount: W.asks.length, PROJECTS, rect: n => toDesk(n.getBoundingClientRect()), feat };
  }
  function render() {
    hidePeek(true);
    const c = CONCEPTS[S.c];
    const dock = document.getElementById("dock"), pop = document.getElementById("pop");
    dock.replaceChildren(); pop.replaceChildren();
    dock.className = `dockroot c-${S.c} sz-${S.d}${S.x === "1" ? " held" : ""}${allIdle() ? " all-idle" : ""}`;
    pop.className = `poproot c-${S.c} sz-${S.d}`;
    c.render(ctx(), dock, pop);
    if (!popped()) lastPop = "";
    document.documentElement.classList.toggle("still", S.m === "off");
    document.documentElement.dataset.theme = S.t; document.documentElement.dataset.shade = S.t;
    document.getElementById("caption").replaceChildren(el("b", null, `${S.c.toUpperCase()} ${c.name}`), " · ", c.caption);
    bar();
    writeHash();
    requestAnimationFrame(measure);
    clearTimeout(measureT); measureT = setTimeout(measure, 700);   // again once a pop-out has finished growing
  }
  let measureT = null;
  // the screen the dock takes at rest (what [data-cost="dock"] covers) and what a pop-out adds
  function measure() {
    const box = sel => {
      let r = null;
      document.querySelectorAll(sel).forEach(n => {
        const b = n.getBoundingClientRect();
        if (!b.width || !b.height) return;
        const d = toDesk(b);
        r = r ? { left: Math.min(r.left, d.left), top: Math.min(r.top, d.top), right: Math.max(r.right, d.right), bottom: Math.max(r.bottom, d.bottom) } : d;
      });
      return r;
    };
    const fmt = r => { const w = Math.round(r.right - r.left), h = Math.round(r.bottom - r.top); return `${w}×${h} (${(100 * w * h / (1920 * 1032)).toFixed(1)}%)`; };
    const d = box('#dock [data-cost="dock"]'), p = box('[data-cost="pop"]');
    document.getElementById("cost").textContent = `Dock ${d ? fmt(d) : "0"}${p ? ` · pop-out ${fmt(p)}` : ""}`;
  }

  // ---------------------------------------------------------------- the bar
  function seg(id, items, key) {
    const box = document.getElementById(id);
    box.replaceChildren(...items.map(([v, label, title]) => el("button", { type: "button", "data-v": v, title,
      class: S[key] === v ? "on" : "", onclick: () => { S[key] = v; if (key === "c") W.ui = {}; render(); } }, label)));
  }
  function bar() {
    seg("concepts", Object.entries(CONCEPTS).map(([id, c]) => [id, `${id.toUpperCase()} ${c.name}`, c.caption]), "c");
    seg("looks", [["badge", "Same + badge", "Every avatar is the project's own, told apart by its feature ID"],
      ["diff", "Different each", "Each feature has a different avatar"]], "l");
    seg("sizes", [["full", "Full"], ["small", "Small"], ["hidden", "Hidden"]], "d");
    for (const k of ["motion", "shade"]) for (const b of document.querySelectorAll(`#${k} button`)) b.classList.toggle("on", S[k === "motion" ? "m" : "t"] === b.dataset.v);
    document.getElementById("idle").textContent = W.idle ? "Wake" : "All idle";
    document.getElementById("play").classList.toggle("on", playing);
    const fp = document.getElementById("featpick");
    if (!fp.options.length) fp.append(...W.feats.map(f => el("option", { value: f.id }, `${f.id} · ${f.title}`)));
  }
  function wireBar() {
    const pick = () => document.getElementById("featpick").value;
    document.getElementById("ask").onclick = () => ask(pick());
    document.getElementById("milestone").onclick = () => milestone(pick());
    document.getElementById("oops").onclick = () => oops(pick());
    document.getElementById("answer").onclick = () => answer(null, null);
    document.getElementById("idle").onclick = toggleIdle;
    document.getElementById("play").onclick = play;
    document.getElementById("reset").onclick = () => { stopTimers(); W = fresh(); S.s = ""; S.x = ""; render(); };
    for (const b of document.querySelectorAll("#motion button")) b.onclick = () => { S.m = b.dataset.v; render(); };
    for (const b of document.querySelectorAll("#shade button")) b.onclick = () => { S.t = b.dataset.v; render(); };
    const notes = document.getElementById("notes");
    document.getElementById("notesbtn").onclick = () => { notes.hidden = !notes.hidden; if (!notes.hidden) fillNotes(); };
    document.getElementById("notesx").onclick = () => { notes.hidden = true; };
    const desk = document.getElementById("desk");
    desk.addEventListener("mouseover", e => {
      const t = e.target.closest(".dk-av[data-f]:not(.popped)");
      if (t) showPeek(t); else if (e.target.closest("#peek")) clearTimeout(peekHide);
    });
    desk.addEventListener("mouseout", e => {
      const to = e.relatedTarget;
      if (to && (to.closest("#peek") || (peekFor && to.closest(".dk-av") === peekFor))) return;
      if (e.target.closest(".dk-av[data-f], #peek")) hidePeek(false);
    });
    desk.addEventListener("click", e => {
      const t = e.target.closest(".dk-av[data-f]:not(.popped):not(.noclick)");
      if (t && !e.defaultPrevented) go(feat(t.dataset.f));
    });
    desk.addEventListener("focusin", e => { const t = e.target.closest(".dk-av[data-f]:not(.popped)"); if (t) showPeek(t); });
    window.addEventListener("resize", fit);
    window.addEventListener("hashchange", () => { readHash(); render(); });
  }
  // the 1920×1080 desktop, scaled to fit under the bar
  function fit() {
    const wrap = document.getElementById("stagewrap"), desk = document.getElementById("desk");
    const top = document.getElementById("sb").offsetHeight;
    const w = window.innerWidth - 24, h = window.innerHeight - top - 40;
    const k = Math.min(w / 1920, h / 1080);
    desk._k = k;
    desk.style.setProperty("transform", `scale(${k})`);
    wrap.style.setProperty("width", Math.round(1920 * k) + "px");
    wrap.style.setProperty("height", Math.round(1080 * k) + "px");
    requestAnimationFrame(measure);
  }

  // ---------------------------------------------------------------- notes
  function fillNotes() {
    const c = CONCEPTS[S.c];
    document.getElementById("notesbody").innerHTML = `<h3>${S.c.toUpperCase()} ${c.name}</h3>${c.notes}` + SHARED_NOTES +
      Object.entries(CONCEPTS).filter(([id]) => id !== S.c).map(([id, d]) => `<h3>${id.toUpperCase()} ${d.name}</h3>${d.notes}`).join("");
  }
  const SHARED_NOTES = `
<h3>What every concept shares</h3>
<ul>
<li><b>One avatar per running feature</b>, from every open project, in one dock. A feature's iterations and its sessions belong to its avatar, which acts out the busiest of them (the states are avatar.js's: thinking, reading, writing, delegating, waiting, needs you, oops, celebrate, asleep).</li>
<li><b>Projects are told apart by colour and number</b>: each project's avatars wear its colour and its number tag, and the dock bands them by project.</li>
<li><b>Same + badge / Different each</b> (the bar's switch): every avatar can be the project's own, told apart by a feature-ID chip (at Small the chip shortens to the number), or each feature can be a different avatar, which needs no chip at Small but means owning several (they repeat past six).</li>
<li><b>Hover</b> any avatar for its peek card: the feature, its stage, what it is doing, its sessions, and Go. Hovering clears an × badge.</li>
<li><b>A question</b> brings that feature's avatar out of the dock at full size with a speech bubble: the ask in bold over its answers, <i>Go to the question</i> (its workflow tab) and <i>Later</i>. Later puts it back with its <b>!</b> badge kept, and the next waiting question comes out.</li>
<li><b>One at a time</b>: a second question waits in the dock with a <b>!</b> badge, and the bubble says “+1 more waiting” with a chip to swap to it.</li>
<li><b>A milestone</b> pops out for a few seconds with confetti and goes back. While a question is out, it gets confetti in the dock only (a question outranks it, as today).</li>
<li><b>Oops</b> (a failed tool call) wobbles in place with an × badge and never pops.</li>
<li><b>All idle</b>: avatars with nothing running nod off; when every one has, the dock tucks itself away (to its Hidden form).</li>
</ul>
<h3>Screen cost</h3>
<p>The bar's readout measures the dock at rest and what a pop-out adds, in logical px of a 1920×1080 desktop. That is the same layout at 1080p 100% and at 4K 200% (over Remote Desktop, every logical px is two physical px each way), so the figures hold for both. Today one Tatty is 104×156 per open project (0.8% each, plus his stage when it's busy).</p>
<h3>What the tray app would need</h3>
<ul>
<li><b>One dock window, owned by the Hub's tray app.</b> It has no avatar today (<code>HasAvatar</code>) and is the one process that knows every open project; each project's tray app would stop drawing its own Tatty.</li>
<li><b>A <code>Doing()</code> per feature</b>, not per project: the server already knows each session's feature tag, so the states, questions and milestones it sends would carry the feature.</li>
<li><b>Transparent WPF windows</b> for the dock and the popped avatar (WebView2 can't draw in a transparent window); the bubble stays the opaque WebView2 page, placed beside whichever avatar came out.</li>
<li><b>Click-through</b> for the empty parts of the dock, as the stage (<code>Effects.cs</code>) is today, so a fanned or orbiting dock doesn't take the corner of the desktop.</li>
<li>The drawings at Small are 30–40 px: <code>AvatarArt.cs</code> would draw the head only (the avatar's icon box), with the full rig kept for the popped one.</li>
</ul>
<h3>Open questions</h3>
<ul>
<li>Which edge or corner does the dock default to, and at which size?</li>
<li>Does “Keep Tatty on the desktop” become “keep the dock open” (Full or Small), with Hidden as the off position?</li>
<li>Is there a cap on avatars (say eight), past which the rest fold into a “+N” tile?</li>
<li>Does a feature with nothing running for a day drop out of the dock, or stay asleep?</li>
</ul>`;

  // ---------------------------------------------------------------- start
  function start() {
    W = fresh();
    readHash();
    wireBar();
    fit();
    render();
    if (S.s) scenario(S.s);
  }
  document.addEventListener("DOMContentLoaded", start);

  return { concept, el, place };
})();
