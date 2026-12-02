// The layout board (round 2, text first): draws every layout option for the Brainstorm pages
// from BB_DATA in a fake Tatty window, and plays a scripted planning session. Sections are
// written text with a short summary and open questions; the feature is an Overview plus its
// sections in order. Board only: nothing here goes into the app as it is.
"use strict";

// ------------------------------------------------------------------ helpers
function h(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false && kid !== "") n.append(kid.nodeType ? kid : String(kid));
  return n;
}
const clone = x => JSON.parse(JSON.stringify(x));

let S;            // the sample as it is now (the board changes it as you click)
let AFTER = [];   // work that needs the page in the document (scrolling, animations)
const UI = {
  page: "feature", opt: { list: "A", feature: "A", section: "A" }, view: "one",
  shade: "light", look: "", motion: true, section: "timers", pick: "overview",
  drawer: false, drawerAnim: false, open: {}, editing: {}, typing: {}, flash: false,
};
function reset() { S = clone(BB_DATA); UI.open = {}; UI.editing = {}; UI.typing = {}; UI.section = "timers"; UI.pick = "overview"; }
function anim(el, frames, o) {
  if (!UI.motion || !el || !el.animate) return null;
  return el.animate(frames, Object.assign({ duration: 260, easing: "cubic-bezier(.2,.7,.2,1)" }, o));
}

// a section, or the Overview as if it were one
function sec(id) {
  if (id === "overview") return Object.assign(S.overview, { title: "Overview", status: "overview", sessions: S.chats[""] ? 1 : 0, when: "this morning" });
  return S.sections[id];
}
const chatOf = id => id === "overview" ? "" : id;
const words = t => (t.match(/\S+/g) || []).length;
const STATUS = { agreed: "agreed", drafting: "drafting", idea: "idea", proposed: "proposed", overview: "overview" };
const statusChip = st => st === "overview" ? "" : h("span", { class: "chip st-" + st }, STATUS[st]);
const dot = st => h("span", { class: "dot st-" + st, title: STATUS[st] });

// ------------------------------------------------------------------ a little markdown (headings, paragraphs, lists, bold, code)
function blocks(text) {
  const out = [];
  let cur = [];
  const flush = () => { if (cur.length) out.push(cur.join("\n")); cur = []; };
  for (const line of String(text || "").split("\n")) {
    if (!line.trim()) { flush(); continue; }
    if (/^#{2,3} /.test(line)) { flush(); out.push(line); continue; }
    cur.push(line);
  }
  flush();
  return out;
}
function inline(t) {
  const frag = document.createDocumentFragment();
  for (const part of t.split(/(\*\*[^*]+\*\*|`[^`]+`)/)) {
    if (!part) continue;
    if (part.startsWith("**")) frag.append(h("b", {}, part.slice(2, -2)));
    else if (part.startsWith("`")) frag.append(h("code", {}, part.slice(1, -1)));
    else frag.append(part);
  }
  return frag;
}
function prose(text, changed, cls) {
  const box = h("div", { class: "prose" + (cls ? " " + cls : "") });
  for (const b of blocks(text)) {
    let el;
    if (b.startsWith("### ")) el = h("h3", {}, inline(b.slice(4)));
    else if (b.startsWith("## ")) el = h("h2", {}, inline(b.slice(3)));
    else if (/^- /.test(b)) el = h("ul", {}, b.split("\n").map(l => h("li", {}, inline(l.replace(/^- /, "")))));
    else el = h("p", {}, inline(b.replace(/\n/g, " ")));
    if (changed && changed.includes(b)) el.classList.add("chg");
    box.append(el);
  }
  return box;
}

// ------------------------------------------------------------------ the board's controls
function seg(el, items, get, set) {
  el.replaceChildren(...items.map(([v, label]) =>
    h("button", { class: get() === v ? "on" : "", onclick: () => { set(v); render(); } }, label)));
}
function controls() {
  seg(document.getElementById("ctl-page"), [["list", "List"], ["feature", "Feature"], ["section", "Section"]], () => UI.page, v => { UI.page = v; });
  seg(document.getElementById("ctl-opt"), Object.entries(BB_OPTIONS[UI.page]).map(([k, o]) => [k, k + " · " + o.name]),
    () => UI.view === "one" ? UI.opt[UI.page] : "", v => { UI.opt[UI.page] = v; UI.view = "one"; });
  seg(document.getElementById("ctl-view"), [["one", "One"], ["compare", "Side by side"]], () => UI.view, v => { UI.view = v; });
  seg(document.getElementById("ctl-shade"), [["light", "Light"], ["dark", "Dark"]], () => UI.shade, v => { UI.shade = v; });
  seg(document.getElementById("ctl-look"), [["", "Minimal"], ["chart", "Star Chart"], ["map", "Expedition Map"], ["aur", "Aurora"], ["drive", "Night Drive"]],
    () => UI.look, v => { UI.look = v; });
  const root = document.documentElement;
  root.dataset.theme = UI.shade;
  root.dataset.shade = UI.shade;
  if (UI.look) root.dataset.look = UI.look; else delete root.dataset.look;
  const p = document.getElementById("pitch");
  if (UI.view === "compare") {
    p.replaceChildren(h("span", { class: "dim" }, "Every layout of this page at once. Click one to open it full size and try it."));
  } else {
    const o = BB_OPTIONS[UI.page][UI.opt[UI.page]];
    p.replaceChildren(h("b", {}, UI.opt[UI.page] + " · " + o.name), h("span", {}, o.pitch),
      ...o.good.map(g => h("span", { class: "good" }, "+ " + g)), ...o.cost.map(c => h("span", { class: "cost" }, "− " + c)));
  }
}

// ------------------------------------------------------------------ render
function render() {
  controls();
  const stage = document.getElementById("stage");
  stage.replaceChildren();
  AFTER = [];
  if (UI.view === "compare") {
    const motion = UI.motion;
    UI.motion = false;
    const n = Object.keys(BB_OPTIONS[UI.page]).length;
    const cols = n > 2 ? 2 : 2;
    const scale = Math.min(0.45, (stage.clientWidth - 110) / cols / 1282);
    const grid = h("div", { class: "bb-grid" });
    for (const [k, o] of Object.entries(BB_OPTIONS[UI.page])) {
      const win = makeWindow(UI.page, k);
      win.style.transform = `scale(${scale})`;
      const thumb = h("div", { class: "bb-thumb" }, win);
      thumb.style.width = 1282 * scale + "px";
      thumb.style.height = 782 * scale + "px";
      grid.append(h("div", { class: "bb-cell", onclick: () => { UI.opt[UI.page] = k; UI.view = "one"; render(); } },
        h("div", { class: "bb-cell-head" }, h("b", {}, k + " · " + o.name), h("span", {}, o.pitch)), thumb));
    }
    stage.append(grid);
    AFTER.forEach(f => f());
    UI.motion = motion;
  } else {
    const scale = Math.min(1, (stage.clientWidth - 40) / 1282);
    const win = makeWindow(UI.page, UI.opt[UI.page]);
    const fit = h("div", { class: "bb-fit" }, win);
    if (scale < 1) {
      win.style.transform = `scale(${scale})`;
      win.style.transformOrigin = "0 0";
      fit.style.width = 1282 * scale + "px";
      fit.style.height = 782 * scale + "px";
    }
    stage.append(h("div", { class: "bb-one" }, fit));
    AFTER.forEach(f => f());
  }
  UI.drawerAnim = false;
  UI.flash = false;
}
function makeWindow(page, opt) {
  const body = h("div", { class: "win-body" });
  const win = h("div", { class: "win" },
    h("div", { class: "win-top" }, h("div", { class: "win-face" }), h("span", { class: "win-mode" }, "Design"),
      h("div", { class: "win-nav" }, ["Documents", "User Stories", "Whiteboards", "Brainstorm"].map(n => h("span", { class: n === "Brainstorm" ? "on" : "" }, n))),
      h("span", { class: "right chip done" }, "connected")),
    body);
  PAGES[page][opt](body);
  return win;
}
function go(page, section) {
  UI.page = page;
  if (section) UI.section = section;
  render();
}

// ------------------------------------------------------------------ the bars at the top of a page
function featureBar(body) {
  const n = st => S.order.filter(id => S.sections[id].status === st).length;
  const stale = S.rev > S.exports[0].rev;
  body.append(h("div", { class: "bs-bar" },
    h("span", { class: "bs-crumb" }, h("a", { onclick: () => go("list") }, "Brainstorms"), " › ", h("b", {}, S.title)),
    ...["agreed", "drafting", "idea", "proposed"].filter(st => n(st)).map(st => h("span", { class: "chip st-" + st }, n(st) + " " + st)),
    h("span", { class: "spacer" }),
    h("button", { onclick: () => addSection() }, "+ Section"),
    h("button", { title: S.sources.join("\n") }, "Sources (" + S.sources.length + ")"),
    h("span", { class: "chip " + (stale ? "stale" : "done"), title: "Last exported " + S.exports[0].at }, stale ? "Exported · out of date" : "Exported · up to date"),
    h("button", { class: "primary", onclick: () => { S.exports[0].rev = S.rev; S.exports[0].at = "just now"; render(); } }, "Export feature design")));
}
function sectionBar(body, id) {
  const s = sec(id);
  body.append(h("div", { class: "bs-bar" },
    h("span", { class: "bs-crumb" }, h("a", { onclick: () => go("list") }, "Brainstorms"), " › ",
      h("a", { onclick: () => go("feature") }, S.title), " › ", h("b", {}, s.title)),
    statusChip(s.status),
    h("span", { class: "spacer" }),
    s.status === "proposed"
      ? [h("button", { onclick: () => keep(id) }, "✓ Keep this section"), h("button", { onclick: () => { drop(id); go("feature"); } }, "✕ Drop it")]
      : [s.status !== "overview" && s.status !== "agreed" ? h("button", { onclick: () => { s.status = "agreed"; render(); } }, "Mark agreed") : "",
         h("button", { title: "Earlier sessions on this section" }, (s.sessions || 0) + " sessions ▾"),
         h("button", { onclick: () => newSession(id) }, "New session")]));
}

// ------------------------------------------------------------------ changes the board can make
function addSection() {
  let i = 1;
  while (S.sections["new-" + i]) i++;
  const id = "new-" + i;
  S.sections[id] = { title: "New section", status: "idea", sessions: 0, when: "", summary: "Not talked through yet.", open: [], text: "" };
  S.order.push(id);
  S.rev++;
  render();
}
function keep(id) { S.sections[id].status = "idea"; S.rev++; render(); }
function drop(id) { delete S.sections[id]; S.order = S.order.filter(x => x !== id); S.rev++; render(); }
function move(id, before) {
  S.order = S.order.filter(x => x !== id);
  const at = before ? S.order.indexOf(before) : S.order.length;
  S.order.splice(at < 0 ? S.order.length : at, 0, id);
  S.rev++;
  render();
}
function newSession(id) {
  const s = sec(id);
  s.sessions = (s.sessions || 0) + 1;
  S.chats[chatOf(id)] = [{ who: "agent", text: `New session on ${s.title}. Where it stands: ${s.summary}${s.open.length ? `\nStill open: ${s.open.join("; ")}` : ""}\nWhat would you like to work on?`,
    picks: s.open.length ? ["Go through the open questions", "Change something", "Add to it"] : ["Change something", "Add to it"] }];
  render();
}
function startSession(id) {
  const s = sec(id);
  if (s.status === "proposed") s.status = "idea";
  s.sessions = (s.sessions || 0) + 1;
  S.chats[chatOf(id)] = [{ who: "agent", text: `Let's write ${s.title}. To start: who is it for, and what should they be able to do?`, picks: ["Every player", "Guild members", "Both"] }];
  render();
}
function say(cid, text) {
  text = String(text || "").trim();
  if (!text) return;
  (S.chats[cid] = S.chats[cid] || []).push({ who: "you", text });
  if (cid === "") {  // the feature session's picks name a section: open it
    const id = S.order.find(x => S.sections[x].title === text);
    if (id) { render(); setTimeout(() => go("section", id), 350); return; }
  }
  UI.typing[cid] = true;
  render();
  setTimeout(() => {
    UI.typing[cid] = false;
    const turn = cid === "timers" ? S.script[text] : null;
    if (turn) {
      const m = { who: "agent", text: turn.reply, picks: turn.picks };
      if (turn.change === "guild-help") { guildHelp(); m.applied = "Section rewritten · 1 part added, 1 question answered"; m.undo = "timers"; }
      S.chats[cid].push(m);
      delete S.script[text];
    } else {
      S.chats[cid].push({ who: "agent", text: "(Board only.) In the real thing I'd play that back in a few short lines and ask \"Is that right?\", and only rewrite the section once you say yes." });
    }
    render();
  }, 900);
}
function guildHelp() {
  const s = S.sections.timers;
  s.prev = { text: s.text, summary: s.summary, open: s.open.slice() };
  s.text = s.text + "\n\n" + S.guildHelp.text;
  s.summary = S.guildHelp.summary;
  s.open = s.open.slice(1);
  s.changed = blocks(S.guildHelp.text);
  S.rev++;
  UI.flash = true;
}
function undo(id) {
  const s = S.sections[id];
  if (!s.prev) return;
  Object.assign(s, s.prev);
  delete s.prev;
  s.changed = null;
  for (const m of S.chats[id] || []) if (m.undo === id) { m.applied = "Undone: back to the previous version"; m.undo = null; }
  S.rev++;
  render();
}

// ------------------------------------------------------------------ the parts every layout shares
// a section's summary card
function sectionCard(id, i, o = {}) {
  const s = S.sections[id], proposed = s.status === "proposed";
  const card = h("div", { class: "card scard" + (proposed ? " proposed" : "") + (o.sel ? " sel" : ""), draggable: o.drag ? "true" : null,
      onclick: e => { if (!e.target.closest("button")) (o.onOpen || (() => go("section", id)))(); } },
    o.drag ? h("span", { class: "grip", title: "Drag to reorder" }, "⋮⋮") : "",
    h("span", { class: "num" }, i + 1),
    h("div", { class: "main" },
      h("div", { class: "t" }, s.title, statusChip(s.status)),
      h("div", { class: "s" }, s.summary),
      proposed
        ? h("div", { class: "pro" }, h("span", { class: "dim small" }, "Proposed by Tatty"), h("span", { class: "spacer" }),
            h("button", { class: "keep", onclick: () => keep(id) }, "✓ Keep"), h("button", { class: "drop", onclick: () => drop(id) }, "✕ Drop"))
        : h("div", { class: "f" },
            s.open.length ? h("span", { class: "chip q" }, s.open.length + " open " + (s.open.length > 1 ? "questions" : "question")) : h("span", { class: "chip done" }, "no open questions"),
            h("span", {}, "~" + words(s.text) + " words"),
            h("span", {}, "·"),
            h("span", {}, s.sessions + (s.sessions === 1 ? " session" : " sessions") + (s.when ? " · " + s.when : "")))));
  if (o.drag) {
    card.addEventListener("dragstart", e => { e.dataTransfer.setData("text/plain", id); card.style.opacity = ".4"; });
    card.addEventListener("dragend", () => { card.style.opacity = ""; });
    card.addEventListener("dragover", e => e.preventDefault());
    card.addEventListener("drop", e => { e.preventDefault(); const from = e.dataTransfer.getData("text/plain"); if (from && from !== id) move(from, id); });
  }
  return card;
}
function overviewCard(o = {}) {
  const s = sec("overview");
  return h("div", { class: "card scard ov" + (o.sel ? " sel" : ""), onclick: () => (o.onOpen || (() => go("section", "overview")))() },
    h("span", { class: "num" }, "◆"),
    h("div", { class: "main" },
      h("div", { class: "t" }, "Overview"),
      h("div", { class: "s" }, s.summary),
      h("div", { class: "f" },
        s.open.length ? h("span", { class: "chip q" }, s.open.length + " open questions") : "",
        h("span", {}, "~" + words(s.text) + " words"), h("span", {}, "·"), h("span", {}, "kept by the whole-feature session"))));
}
// the summary box: the one-line summary and the open questions, above the text
function sumbox(s) {
  return h("div", { class: "sumbox" },
    h("div", { class: "lbl" }, "Summary"),
    h("div", { class: "txt" }, s.summary),
    s.open.length ? h("ul", { class: "qs" }, s.open.map(q => h("li", {}, q))) : "");
}
// the text panel: a toolbar, the summary box, then the text (or the notepad's editor)
function textPanel(host, id, o = {}) {
  const s = sec(id);
  const editing = UI.editing[id];
  const scroller = h("div", { class: "tp-scroll" });
  scroller.style.position = "relative";
  const inner = h("div", { class: "tp-inner" + (o.read ? " read" : "") });
  const bar = h("div", { class: "tp-bar" },
    h("span", {}, editing ? "Editing · saves as you type" : (s.changed ? "Rewritten by Tatty just now" : "Last changed " + (s.when || "never"))),
    h("span", { class: "spacer" }),
    s.prev ? h("button", { onclick: () => undo(id) }, "↶ Undo last change") : "",
    o.readOnly ? "" : h("button", { onclick: () => { UI.editing[id] = !editing; if (editing) s.changed = null; render(); } }, editing ? "Done" : "✎ Edit"));
  if (editing) {
    const ta = h("textarea", { class: "tp-edit" });
    ta.value = s.text;
    ta.addEventListener("input", () => { s.text = ta.value; });
    scroller.append(ta);
  } else {
    if (!o.noSummary) inner.append(sumbox(s));
    inner.append(s.text ? prose(s.text, s.changed, o.small ? "small" : "")
      : h("div", { class: "empty-text" }, h("b", {}, "Nothing written yet"), "Start a planning session: Tatty writes this section as you agree things. Or press Edit and write it yourself."));
    scroller.append(inner);
  }
  const panel = h("div", { class: "tp" }, bar, scroller);
  host.append(panel);
  if (s.changed && !editing) AFTER.push(() => {
    const first = scroller.querySelector(".chg");
    if (!first) return;
    if (UI.flash) scroller.scrollTop = first.offsetTop - 60;
    if (UI.flash) scroller.querySelectorAll(".chg").forEach(el => anim(el, [{ backgroundColor: "color-mix(in srgb, var(--accent) 35%, transparent)" }, { backgroundColor: "color-mix(in srgb, var(--accent) 12%, transparent)" }], { duration: 1400 }));
  });
  return panel;
}
// a contents rail: the Overview and the sections, with a dot for their status
function toc(host, current, onPick) {
  const box = h("div", { class: "toc" }, h("div", { class: "lbl" }, S.title));
  box.append(h("a", { class: current === "overview" ? "on" : "", onclick: () => onPick("overview") }, dot("overview"), "Overview",
    S.overview.open.length ? h("span", { class: "n" }, S.overview.open.length + " ?") : ""));
  S.order.forEach(id => {
    const s = S.sections[id];
    box.append(h("a", { class: (current === id ? "on" : "") + (s.status === "proposed" ? " prop" : ""), onclick: () => onPick(id) },
      dot(s.status), s.title, s.open.length ? h("span", { class: "n" }, s.open.length + " ?") : ""));
  });
  host.append(box);
  return box;
}

// ------------------------------------------------------------------ the conversation
function chatBox(host, cid, o = {}) {
  const msgs = S.chats[cid] || [];
  const box = h("div", { class: "bs-chat" + (o.big ? " big" : "") });
  box.append(h("div", { class: "bs-chat-head" }, o.title || "Planning session", o.sub ? h("span", { class: "sub" }, o.sub) : "", h("span", { class: "spacer" }), o.buttons || ""));
  const list = h("div", { class: "bs-msgs" });
  if (!msgs.length) {
    list.append(h("div", { class: "bs-start" }, h("b", {}, "No session yet"),
      "Tatty asks what this section is for, plays back what it understood, and writes it up once you agree.",
      h("button", { class: "primary", onclick: () => startSession(cid === "" ? "overview" : cid) }, "Start a planning session")));
  }
  msgs.forEach((m, i) => {
    list.append(h("div", { class: "bs-msg " + m.who }, m.text));
    if (m.applied) list.append(h("div", { class: "bs-applied" }, h("span", {}, "✓ " + m.applied), m.undo ? h("button", { onclick: () => undo(m.undo) }, "Undo") : ""));
    if (i === msgs.length - 1 && m.who === "agent" && m.picks && !UI.typing[cid]) {
      list.append(h("div", { class: "bs-picks" }, m.picks.map(p => h("button", { onclick: () => say(cid, p) }, p)), h("span", { class: "or" }, "or say it your way below")));
    }
  });
  if (UI.typing[cid]) list.append(h("div", { class: "bs-msg agent typing" }, "Thinking…"));
  const ta = h("textarea", { placeholder: msgs.length ? "Say it in your own words…" : "Or just start talking…" });
  ta.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); say(cid, ta.value); } });
  box.append(list, h("div", { class: "bs-say" }, ta, h("button", { class: "primary", onclick: () => say(cid, ta.value) }, "Send")));
  host.append(box);
  AFTER.push(() => { list.scrollTop = list.scrollHeight; });
  return box;
}
const featureChat = (host, o = {}) => chatBox(host, "", Object.assign({ title: "The whole feature", buttons: h("button", { onclick: () => newSession("overview") }, "New session") }, o));
const sectionChat = (host, id, o = {}) => {
  const s = sec(id);
  return chatBox(host, chatOf(id), Object.assign({ title: id === "overview" ? "The whole feature" : "Planning session", sub: s.sessions ? "session " + s.sessions : "" }, o));
};

// ------------------------------------------------------------------ the pages
const PAGES = {
  list: { A: body => listPage(body, false), B: body => listPage(body, true) },
  feature: {
    A(body) {  // outline + chat
      featureBar(body);
      const g = h("div", { class: "fa" });
      body.append(g);
      const col = h("div", { class: "fa-col" },
        h("div", { class: "lbl" }, "Overview"), overviewCard(),
        h("div", { class: "lbl" }, "Sections · drag to reorder"),
        S.order.map((id, i) => sectionCard(id, i, { drag: true })),
        h("div", { class: "addrow", onclick: () => addSection() }, "+ Add a section"));
      g.append(h("div", { class: "fa-list" }, col));
      featureChat(g);
    },
    B(body) {  // reading view
      featureBar(body);
      const g = h("div", { class: "fb" });
      body.append(g);
      const read = h("div", { class: "fb-read" });
      toc(g, null, id => { const el = read.querySelector(`[data-sec="${id}"]`); if (el) read.scrollTop = el.offsetTop - 16; });
      read.style.position = "relative";
      const stale = S.rev > S.exports[0].rev;
      const col = h("div", { class: "fb-col" },
        h("h1", {}, S.title),
        h("div", { class: "from" }, S.sources.length + " sources · " + S.order.length + " sections · exported " + S.exports[0].at + (stale ? " (out of date)" : "")));
      col.append(h("div", { class: "fb-sec", "data-sec": "overview" },
        h("div", { class: "hd" }, h("h2", {}, "Overview"), h("span", { class: "spacer" }), h("a", { class: "small", onclick: () => go("section", "overview") }, "Open the session →")),
        h("div", { class: "s" }, S.overview.summary),
        h("div", { class: "body" }, prose(S.overview.text, null, "small"))));
      S.order.forEach(id => {
        const s = S.sections[id], open = UI.open[id], proposed = s.status === "proposed";
        col.append(h("div", { class: "fb-sec" + (proposed ? " prop" : ""), "data-sec": id },
          h("div", { class: "hd" }, h("h2", {}, s.title), statusChip(s.status)),
          h("div", { class: "s" }, s.summary),
          h("div", { class: "acts" },
            s.open.length ? h("span", { class: "chip q", title: s.open.join("\n") }, s.open.length + " open") : "",
            proposed ? [h("button", { onclick: () => keep(id) }, "✓ Keep"), h("button", { onclick: () => drop(id) }, "✕ Drop")]
              : [s.text ? h("a", { onclick: () => { UI.open[id] = !open; render(); } }, open ? "Hide the text ▴" : "Show the text ▾") : h("span", { class: "dim" }, "nothing written yet"),
                 h("span", { class: "dim" }, "·"), h("a", { onclick: () => go("section", id) }, "Open the planning session →")]),
          open ? h("div", { class: "body" }, s.open.length ? sumbox(s) : "", prose(s.text, s.changed, "small")) : ""));
      });
      read.append(col);
      g.append(read);
      if (UI.drawer) {
        const d = h("div", { class: "fb-drawer" });
        g.append(d);
        featureChat(d, { buttons: [h("button", {}, "New session"), h("button", { onclick: () => { UI.drawer = false; render(); }, title: "Close" }, "✕")] });
        if (UI.drawerAnim) AFTER.push(() => anim(d, [{ transform: "translateX(100%)" }, { transform: "none" }], { duration: 280 }));
      } else {
        g.append(h("button", { class: "fb-tab", onclick: () => { UI.drawer = true; UI.drawerAnim = true; render(); } }, "Talk about the whole feature"));
      }
    },
    C(body) {  // three panes
      featureBar(body);
      const g = h("div", { class: "fc" });
      body.append(g);
      if (UI.pick !== "overview" && !S.sections[UI.pick]) UI.pick = "overview";
      const rail = h("div", { class: "fc-rail" });
      const item = (id, s, i) => h("div", { class: "item" + (UI.pick === id ? " on" : "") + (s.status === "proposed" ? " prop" : ""), onclick: () => { UI.pick = id; render(); } },
        h("div", { class: "t" }, dot(s.status), (i != null ? i + 1 + ". " : "") + s.title, s.open.length ? h("span", { class: "n" }, s.open.length + " ?") : ""),
        h("div", { class: "s" }, s.summary));
      rail.append(item("overview", sec("overview")), ...S.order.map((id, i) => item(id, S.sections[id], i)), h("div", { class: "addrow", onclick: () => addSection() }, "+ Section"));
      g.append(rail);
      const s = sec(UI.pick);
      const prev = h("div", { class: "fc-prev" });
      prev.style.position = "relative";
      const col = h("div", { class: "col" },
        h("h2", { class: "title" }, s.title, statusChip(s.status)),
        h("div", { class: "acts" },
          s.status === "proposed" ? [h("button", { onclick: () => keep(UI.pick) }, "✓ Keep"), h("button", { onclick: () => drop(UI.pick) }, "✕ Drop")]
            : h("button", { class: "primary", onclick: () => go("section", UI.pick) }, "Open the planning session"),
          s.text ? h("span", {}, "~" + words(s.text) + " words") : "", s.when ? h("span", {}, "· changed " + s.when) : ""),
        sumbox(s),
        s.text ? prose(s.text, s.changed) : h("div", { class: "empty-text" }, "Nothing written yet."));
      prev.append(col);
      g.append(prev);
      featureChat(g);
    },
  },
  section: {
    A(body) {  // text + chat
      const id = sectionId();
      sectionBar(body, id);
      const g = h("div", { class: "sa" });
      body.append(g);
      textPanel(g, id, { read: true });
      sectionChat(g, id);
    },
    B(body) {  // chat first
      const id = sectionId();
      sectionBar(body, id);
      const g = h("div", { class: "sb" });
      body.append(g);
      sectionChat(g, id, { big: true });
      textPanel(g, id, { small: true });
    },
    C(body) {  // three panes
      const id = sectionId();
      sectionBar(body, id);
      const g = h("div", { class: "sc" });
      body.append(g);
      toc(g, id, x => go("section", x));
      textPanel(g, id, { read: true });
      sectionChat(g, id);
    },
  },
};
function sectionId() {
  if (UI.section !== "overview" && !S.sections[UI.section]) UI.section = S.order[0];
  return UI.section;
}

function listPage(body, rows) {
  const g = h("div", { class: "la" });
  body.append(g);
  g.append(h("div", { class: "la-head" }, h("h2", {}, "Brainstorms"), h("span", { class: "dim" }, "Talk a feature through a section at a time, then export it as a design document."),
    h("span", { class: "spacer" }), h("button", { class: "primary right" }, "New brainstorm…")));
  const stale = S.rev > S.exports[0].rev;
  const all = [{ title: S.title, statuses: S.order.map(id => S.sections[id].status), first: S.overview.summary, exported: stale ? "out of date" : "up to date", when: "10 minutes ago" }, ...S.others];
  const exportChip = b => b.exported ? h("span", { class: "chip " + (b.exported === "out of date" ? "stale" : "done") }, "Exported · " + b.exported) : h("span", { class: "chip todo" }, "Not exported");
  const counts = b => ["agreed", "drafting", "idea", "proposed"].map(st => [st, b.statuses.filter(x => x === st).length]).filter(([, n]) => n)
    .map(([st, n]) => h("span", { class: "chip st-" + st }, n + " " + st));
  if (rows) {
    const list = h("div", { class: "lb" }, h("div", { class: "lb-row lb-head" }, h("span", {}, "Brainstorm"), h("span", {}, "What it is"), h("span", {}, "Sections"), h("span", {}, "Export"), h("span", { class: "when" }, "Changed")));
    for (const b of all) list.append(h("div", { class: "lb-row", onclick: () => go("feature") },
      h("span", { class: "t" }, b.title), h("span", { class: "first" }, b.first),
      h("span", { class: "dots" }, b.statuses.length ? b.statuses.map(dot) : h("span", { class: "dim" }, "none yet"), b.statuses.length ? h("span", { class: "dim small" }, " " + b.statuses.length) : ""),
      exportChip(b), h("span", { class: "when" }, b.when)));
    g.append(list);
    return;
  }
  const grid = h("div", { class: "la-grid" });
  g.append(grid);
  for (const b of all) grid.append(h("div", { class: "card la-card", onclick: () => go("feature") },
    h("div", { class: "t" }, b.title),
    h("div", { class: "first" }, b.first),
    h("div", { class: "row" }, b.statuses.length ? counts(b) : h("span", {}, "No sections yet")),
    h("div", { class: "row" }, exportChip(b), h("span", { class: "right" }, b.when))));
  grid.append(h("div", { class: "la-new" }, "+ New brainstorm"));
}

// ------------------------------------------------------------------ start
document.getElementById("ctl-motion").addEventListener("change", e => { UI.motion = e.target.checked; });
document.getElementById("ctl-reset").addEventListener("click", () => { reset(); render(); });
let resizeTimer = 0;
window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 150); });
const q = new URLSearchParams(location.search);  // ?page=section&opt=B&view=compare&shade=dark&look=map&section=queue (for screenshots)
reset();
if (q.get("page")) UI.page = q.get("page");
if (q.get("opt")) UI.opt[UI.page] = q.get("opt");
if (q.get("view")) UI.view = q.get("view");
if (q.get("shade")) UI.shade = q.get("shade");
if (q.get("look")) UI.look = q.get("look");
if (q.get("section")) UI.section = q.get("section");
if (q.get("motion") === "0") { UI.motion = false; document.getElementById("ctl-motion").checked = false; }
render();
