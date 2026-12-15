// The mock-up board: the bar along the top, the app's frame around the page, and which look, page, stack,
// shade and motion are shown. The choice lives in the URL hash (#c=s1&p=board&k=SF-0040&t=dark&m=1), so a
// view can be linked to and screenshotted.
//
// A look registers itself with Board.register({
//   id: "s1", name: "Deck", kind: "sleek" | "bold", tagline: "one line",
//   note: { idea, make, crowded, cost, risks },   // strings, shown in Notes
//   stack(st, ctx) -> node,                       // the stack's token on a board (Pages.token adds the rest)
//   board?(ctx, parts) -> node,                   // optional: lays out the whole board itself
// })
// ctx = { which, boardData, look, open(sid), redraw(), cleanup[], ui, motion }; ui is kept across redraws
// (a look keeps which stacks are opened up in ui.open, a Set).
"use strict";
(function () {
  const K = window.Kit, el = K.el, M = K.model;
  const ORDER = ["s1", "s2", "s3", "b1", "b2", "b3"];
  const PAGES = [["board", "Tasks board"], ["make", "Making a stack"], ["panel", "Stack panel"], ["jira", "Jira board"], ["qa", "QA bugs"], ["feature", "Feature page"]];
  const MODE = { board: "production", make: "production", panel: "production", jira: "production", qa: "qa", feature: "engineering" };
  const NAV = { board: "tasks", make: "tasks", panel: "tasks", jira: "jira", qa: "qa", feature: "home" };
  const looks = new Map();
  const state = { c: "s1", p: "board", k: "SF-0040", t: "dark", m: true, from: "" };
  const ui = { open: new Set() };
  let ctx = null;

  function read() {
    const q = new URLSearchParams(location.hash.slice(1));
    if (ORDER.includes(q.get("c"))) state.c = q.get("c");
    if (PAGES.some(([p]) => p === q.get("p"))) state.p = q.get("p");
    if (q.get("k")) state.k = q.get("k");
    if (["light", "dark"].includes(q.get("t"))) state.t = q.get("t");
    if (q.has("m")) state.m = q.get("m") !== "0";
    if (q.get("open")) for (const id of q.get("open").split(",")) ui.open.add(id);
  }
  function write() {
    const h = `#c=${state.c}&p=${state.p}${state.p === "panel" ? "&k=" + state.k : ""}&t=${state.t}&m=${state.m ? 1 : 0}`;
    if (location.hash.split("&open=")[0] !== h) history.replaceState(null, "", h);
  }

  function go(change) {
    K.demoRun++;
    document.querySelectorAll(".sk-pointer, .sk-ghost").forEach(n => n.remove());
    if (change.p && change.p !== state.p) { K.sel.clear(); K.picking = false; if (change.p !== "panel") change.from = ""; }
    if (change.p === "panel" && !change.from) change.from = state.p === "panel" ? state.from : state.p;
    Object.assign(state, change);
    write();
    redraw();
  }

  function redraw() {
    if (ctx) for (const f of ctx.cleanup) f();
    K.stopAll();
    K.closeMenu();
    draw();
  }

  // ---------------------------------------------------------------- the bar
  function bar() {
    const seg = (id, ...kids) => { const n = document.getElementById(id); n.replaceChildren(...kids); return n; };
    const lookBtn = id => {
      const c = looks.get(id);
      return el("button", { type: "button", class: id === state.c ? "on" : "", title: c ? `${c.name}: ${c.tagline}` : "not built yet", onclick: () => go({ c: id }) },
        id.toUpperCase(), c ? el("span", { class: "nm" }, " " + c.name) : "");
    };
    seg("looks", el("span", { class: "seg-label" }, "Sleek"), ...ORDER.slice(0, 3).map(lookBtn), el("span", { class: "seg-label" }, "Bold"), ...ORDER.slice(3).map(lookBtn));
    seg("pages", ...PAGES.map(([p, label]) => el("button", { type: "button", class: p === state.p ? "on" : "", onclick: () => go({ p }) }, label)));
    const pick = document.getElementById("stackpick");
    pick.hidden = state.p !== "panel";
    const sel = pick.querySelector("select");
    const tag = st => st.started ? "started" : M.kind(st) === "bug" ? "bug stack" : st.jira ? "Jira" : `${st.members.length} cards`;
    sel.replaceChildren(...[...M.stacks.values()].map(st => el("option", { value: st.id, selected: st.id === state.k }, `${K.stackLabel(st)} · ${st.title} (${tag(st)})`)));
    sel.onchange = () => go({ k: sel.value });
    for (const b of document.querySelectorAll("#shade button")) { b.classList.toggle("on", b.dataset.v === state.t); b.onclick = () => go({ t: b.dataset.v }); }
    const m = document.getElementById("motion");
    m.checked = state.m;
    m.onchange = () => go({ m: m.checked });
    document.getElementById("reset").onclick = () => { M.reset(); K.sel.clear(); K.picking = false; ui.open.clear(); ui.qa = null; ui.qaResult = null; go({}); K.toast("Board", "Back as it was", "Every change you made is undone."); };
  }

  // ---------------------------------------------------------------- notes
  const OPEN_QUESTIONS = [
    "A stack's ID: the board's next number (SF-0040, so the feature is SF-0040) as drawn here, or a prefix of its own (STK-3)? A Jira stack has no numbering of its own, so it is named by its first ticket here.",
    "Where a stack lives: a markdown file in items/ with Type: Stack and a Cards: list (editable in Obsidian), or a group kept in board.json?",
    "After Start, can a stack take a new card (a late addition to the Ticket) or lose one? Drawn here: no, it is locked.",
    "Can one card be finished before the others (QA Ready on its own), or does the whole stack move as one? Drawn here: as one.",
    "Cancel workflow on a stack: the stack stays and goes back where it was (drawn here), or it is unstacked too?",
    "A bug stack starts with Debug: one Debug session for all its bugs, or one per bug before a single plan?",
    "A QA bug put in a stack gets a card on the board (drawn here), or can a stack hold QA bugs without board cards (the Straight into a feature route)?",
    "Stacks on Jira: kept only in Tatty (drawn here), or written to Jira as an epic or a label later?",
  ];
  function notes() {
    const c = looks.get(state.c);
    const body = document.getElementById("notesbody");
    const sec = (h, text) => text ? [el("h4", {}, h), el("p", {}, text)] : "";
    body.replaceChildren(
      el("h3", {}, c ? `${c.id.toUpperCase()} ${c.name}` : state.c), c ? el("p", { class: "dim" }, c.tagline) : "",
      el("div", {}, c ? [sec("The idea", c.note.idea), sec("How you make one", c.note.make), sec("In a crowded column", c.note.crowded),
        sec("Cost to build in taskboard.js", c.note.cost), sec("Risks", c.note.risks)] : ""),
      el("h3", {}, "The same in every look"),
      el("p", {}, "A stack is one place on the board holding several cards (tasks, bugs, stories, mixed freely). It moves as one, starts one workflow, and the feature's Ticket lists every card in it, in the order you set. It is a Bug stack, and Debug comes first, only when every card is a bug."),
      el("h3", {}, "Open questions for the build plan"), el("ol", {}, OPEN_QUESTIONS.map(q => el("li", {}, q))));
  }

  // ---------------------------------------------------------------- draw
  function draw() {
    document.documentElement.dataset.theme = state.t;
    document.documentElement.dataset.shade = state.t;
    document.body.dataset.motion = state.m ? "on" : "off";
    document.body.dataset.mode = MODE[state.p];
    document.body.dataset.look = state.c;
    document.body.dataset.page = state.p;
    for (const a of document.querySelectorAll("#appnav a")) a.classList.toggle("on", a.dataset.page === NAV[state.p]);
    bar();
    const look = looks.get(state.c) || looks.values().next().value;
    const which = state.p === "jira" ? "jira" : "tasks";
    ui.k = state.k; ui.from = state.from;
    ctx = { which, boardData: M.boards[which], look, ui, cleanup: [], motion: state.m, redraw, open: sid => go({ p: "panel", k: sid }) };
    const host = document.getElementById("sk-page");
    host.replaceChildren();
    window.Pages[state.p](host, ctx);
    if (!document.getElementById("notes").hidden) notes();
  }

  function start() {
    read();
    write();
    document.getElementById("notesbtn").onclick = () => { const n = document.getElementById("notes"); n.hidden = !n.hidden; if (!n.hidden) notes(); };
    document.getElementById("notesx").onclick = () => { document.getElementById("notes").hidden = true; };
    addEventListener("hashchange", () => { read(); redraw(); });
    draw();
  }

  window.Board = { register: c => looks.set(c.id, c), start, go, redraw, cleanup: f => ctx && ctx.cleanup.push(f), state, ui };
})();
