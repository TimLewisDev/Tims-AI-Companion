// The board: the bar along the top, the app's frame around the page, and which concept, page,
// feature, shade and motion are shown. The choice lives in the URL hash (#c=s2&p=overview&s=stale&t=dark&m=1),
// so a view can be linked to and screenshotted.
//
// A concept registers itself with Board.register({
//   id: "s1", name: "Bento modules", kind: "sleek" | "bold" | "blend", tagline: "one line",
//   note: { idea, nonlinear, docs, progress, handon, reuses, build, risk },   // strings, shown in Notes
//   render: { overview(host, ctx), features(host, ctx), home(host, ctx) },
// })
// ctx = { f (the feature on the Overview), scenario, features, archived, home, motion, shade, Kit, D }.
// A render may return a function; it is called before the next draw (Kit.stopAll() is called too).
"use strict";
(function () {
  const D = window.BOARD_DATA, K = window.Kit, el = K.el;
  const ORDER = ["s1", "s2", "s3", "b1", "b2", "b3", "x1"];
  const PAGES = [["overview", "Overview"], ["features", "Features"], ["home", "Engineering home"]];
  const concepts = new Map();
  const state = { c: "s2", p: "overview", s: "outoforder", t: "dark", m: true };
  let dispose = null;

  function read() {
    const q = new URLSearchParams(location.hash.slice(1));
    if (ORDER.includes(q.get("c"))) state.c = q.get("c");
    if (PAGES.some(([p]) => p === q.get("p"))) state.p = q.get("p");
    if (D.scenarios[q.get("s")]) state.s = q.get("s");
    if (["light", "dark"].includes(q.get("t"))) state.t = q.get("t");
    if (q.has("m")) state.m = q.get("m") !== "0";
  }
  function write() {
    const h = `#c=${state.c}&p=${state.p}&s=${state.s}&t=${state.t}&m=${state.m ? 1 : 0}`;
    if (location.hash !== h) history.replaceState(null, "", h);
  }
  function set(change) { Object.assign(state, change); write(); draw(); }

  const NAV = [["Overview", "◎"], ["Whiteboard", "▦"], ["Notepad", "▤"], ["Diagram", "◇"], ["Code Diff", "±"], ["Commit", "✓"], ["Merge request", "⇄"], ["Decisions", "?"], ["Validation", "☑"]];

  function bar() {
    const cs = document.getElementById("concepts");
    cs.replaceChildren(el("span", { class: "seg-label" }, "Sleek"), ...ORDER.slice(0, 3).map(btn), el("span", { class: "seg-label" }, "Bold"), ...ORDER.slice(3, 6).map(btn), el("span", { class: "seg-label" }, "Blend"), ...ORDER.slice(6).map(btn));
    function btn(id) {
      const c = concepts.get(id);
      return el("button", { type: "button", class: id === state.c ? "on" : "", title: c ? `${c.name}: ${c.tagline}` : "not built yet", onclick: () => set({ c: id }) },
        id.toUpperCase(), c && id === state.c ? el("span", { class: "nm" }, " " + c.name) : "");
    }
    document.getElementById("pages").replaceChildren(...PAGES.map(([p, label]) => el("button", { type: "button", class: p === state.p ? "on" : "", onclick: () => set({ p }) }, label)));
    const sel = document.getElementById("scenario");
    if (!sel.options.length) {
      for (const [k, v] of Object.entries(D.scenarios)) sel.append(el("option", { value: k }, `${v.f.name} · ${v.label}`));
      sel.addEventListener("change", () => set({ s: sel.value, p: "overview" }));
    }
    sel.value = state.s;
    for (const b of document.querySelectorAll("#shade button")) b.classList.toggle("on", b.dataset.v === state.t);
    document.getElementById("motion").checked = state.m;
  }

  function frame() {
    const root = document.documentElement;
    root.dataset.theme = state.t; root.dataset.shade = state.t;
    for (const s of document.querySelectorAll("#appnav span")) s.classList.toggle("on", s.dataset.p === (state.p === "overview" ? "features" : state.p));
    const rail = document.getElementById("rail");
    rail.hidden = state.p !== "overview";
    const f = D.scenarios[state.s].f;
    const badge = { Decisions: f.decide.open, Validation: f.validate.open };
    rail.replaceChildren(...NAV.filter(([n]) => n !== "Merge request" || f.merge.state).map(([n, i]) =>
      el("span", { class: "ri" + (n === "Overview" ? " on" : ""), "data-tip": n, title: n, onclick: () => n !== "Overview" && K.toast(`Opens ${f.name}'s ${n} page`) }, i,
        badge[n] ? el("span", { class: "ri-badge" }, String(badge[n])) : "")));
    document.getElementById("sess").textContent = `${D.features.filter(x => x.live).length} sessions`;
  }

  function draw() {
    if (dispose) { try { dispose(); } catch (e) { console.error(e); } dispose = null; }
    K.stopAll();
    bar(); frame();
    const host = document.getElementById("host");
    host.className = "host";
    host.dataset.concept = state.c; host.dataset.page = state.p; host.dataset.motion = state.m ? "on" : "off";
    host.replaceChildren();
    const c = concepts.get(state.c);
    if (!c) { host.append(el("div", { class: "placeholder" }, `${state.c.toUpperCase()} isn't on the board yet.`)); notes(); return; }
    const ctx = { f: D.scenarios[state.s].f, scenario: state.s, features: D.features, archived: D.archived, home: D.home, motion: state.m, shade: state.t, Kit: K, D };
    try { const r = c.render[state.p](host, ctx); if (typeof r === "function") dispose = r; }
    catch (e) { console.error(e); host.append(el("pre", { class: "placeholder err" }, String(e.stack || e))); }
    notes();
  }

  const MUST = [
    "Sections as modules: each one's state word, Needed or not, its Start per skill and its Next line, a running chip with Open session, and for one that can't start, what it needs and which section supplies it.",
    "Documents per section: kind, age, revision, a stale flag on the document itself, and the Ticket as the feature's source. A hover shows a document's first lines.",
    "A hand-on menu on every document with only what Tatty can do today: Open, Open in side panel, Copy path, Side chat about it; Start a section from it (the sections that read it); Take to a feature…, Break into user stories….",
    "Progress with no order in it: needed sections done of those needed, documents made of those expected, work units and tasks, and a short history.",
    "One place for what needs you: decisions, review suggestions, the plan's break, the unit gate, units a revision may affect, the merge request.",
    "Branch & merge, the session, the build's units, the timeline and the usage, one step away.",
  ];
  function notes() {
    const c = concepts.get(state.c);
    const body = document.getElementById("notesbody");
    const n = (c && c.note) || {};
    const rows = [["The idea", n.idea], ["Sections, not steps", n.nonlinear], ["Documents", n.docs], ["Progress", n.progress], ["Taking a document on", n.handon],
      ["What it reuses in the app", n.reuses], ["What it would take", n.build], ["Motion and Remote Desktop", n.risk]].filter(([, v]) => v);
    body.replaceChildren(
      el("h2", {}, c ? `${c.id.toUpperCase()} · ${c.name}` : "Round one"),
      c ? el("p", { class: "tag" }, ({ bold: "Bold · ", blend: "Blend · " }[c.kind] || "Sleek · ") + c.tagline) : "",
      rows.map(([h, v]) => [el("h3", {}, h), el("p", {}, v)]),
      el("h3", {}, "What every concept shows"),
      el("ul", {}, MUST.map(m => el("li", {}, m))),
      el("h3", {}, "About this board"),
      el("p", {}, "Everything here is made up, nothing runs and nothing is saved: a button says what it would do. The shop's themes are switched off, so each concept is drawn on the app's own mode colours and light/dark neutrals. Motion is gated on the Motion switch in the bar (not on Windows' animation setting) and uses only transforms and opacity, to stay cheap over Remote Desktop. [ and ] move between concepts."));
  }

  // A script error shows on the page itself, so a screenshot can't hide one.
  function showError(text) {
    let b = document.getElementById("board-error");
    if (!b) { b = el("pre", { id: "board-error", class: "board-error" }); document.body.append(b); }
    b.textContent += text + "\n";
  }
  window.addEventListener("error", e => showError(`${e.message} (${(e.filename || "").split("/").pop()}:${e.lineno})`));
  window.addEventListener("unhandledrejection", e => showError(String(e.reason)));

  function start() {
    read(); write();
    document.getElementById("shade").addEventListener("click", e => { const v = e.target.dataset && e.target.dataset.v; if (v) set({ t: v }); });
    document.getElementById("motion").addEventListener("change", e => set({ m: e.target.checked }));
    const nn = document.getElementById("notes");
    document.getElementById("notesbtn").addEventListener("click", () => { nn.hidden = !nn.hidden; });
    document.getElementById("notesx").addEventListener("click", () => { nn.hidden = true; });
    window.addEventListener("hashchange", () => { read(); draw(); });
    document.addEventListener("keydown", e => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || ""))) return;
      const i = ORDER.indexOf(state.c);
      if (e.key === "]") set({ c: ORDER[(i + 1) % ORDER.length] });
      if (e.key === "[") set({ c: ORDER[(i + ORDER.length - 1) % ORDER.length] });
    });
    draw();
  }

  window.Board = { register: c => { concepts.set(c.id, c); }, start, set, state, draw, concepts };
})();
