// What every concept on the board shares, so the concepts differ only in how they look and move.
// window.Kit:
//   el(tag, attrs, ...kids), svg(tag, attrs, parent), ago(s), icon(name)
//   word(s), glyph(s), stateOf(s): the words and marks of a section's state (the app's SECTION_WORDS)
//   visibleSections(f): the sections a page lists (Debug only once begun, as the app does)
//   docTargets(f, doc), menu(anchor, items), wireDoc(node, f, doc), preview(doc)
//   inputsOf(f, key): the documents a section reads, each found or missing
//   needsYou(f): the "needs you" items (the app's attentionStrip content) as data; needsYouNode(f)
//   progress(f): needed sections done, documents made vs expected, units, tasks, history
//   actions(f, s): the buttons a section offers (the app's sectionButtons); actionsNode(f, s)
//   drawers(f): Branch & merge, Last session, Build units, Timeline, Usage, each {key, label, node}
//   session(f, key): the live session of a section, with its mode and what it is doing
//   toast(text), openFeature(f), go(page)
//   motion(), ticker(fn, fps), anim(node, keyframes, options), later(fn, ms): all stopped on a redraw
// Nothing here uses a style attribute (the app's CSP refuses them): positions go through the CSSOM.
"use strict";
(function () {
  const D = window.BOARD_DATA;

  // ---------------------------------------------------------------- building
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "style") throw new Error("no style attributes: the app's CSP refuses them");
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== "" && kid !== false) n.append(kid instanceof Node ? kid : String(kid));
    return n;
  }
  const NS = "http://www.w3.org/2000/svg";
  function svg(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null) {
      if (k === "style") throw new Error("no style attributes");
      if (k === "text") n.textContent = v; else n.setAttribute(k, v);
    }
    if (parent) parent.appendChild(n);
    return n;
  }
  function ago(s) {
    if (s == null) return "";
    if (s < 60) return "just now";
    if (s < 3600) return Math.round(s / 60) + " min ago";
    if (s < 86400) return Math.round(s / 3600) + " h ago";
    const d = Math.round(s / 86400);
    return d === 1 ? "yesterday" : d + " days ago";
  }

  // The app's line icons (modes.js ICONS), for the tiles.
  const ICONS = {
    features: ["M12 3 3 8l9 5 9-5-9-5Z", "M3 12.5l9 5 9-5", "M3 17l9 5 9-5"],
    mrs: ["M6 3v10", "M6 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z", "M18 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z", "M18 7v4a4 4 0 0 1-4 4H9"],
    modes: ["M4 4h6.5v6.5H4Z", "M13.5 4H20v6.5h-6.5Z", "M4 13.5h6.5V20H4Z", "M13.5 13.5H20V20h-6.5Z"],
    worktrees: ["M4 4h7v7H4Z", "M13 13h7v7h-7Z", "M11 7.5h2.5V13", "M7.5 11v2.5H13"],
    diagram: ["M9 3h6v5H9Z", "M3 16h6v5H3Z", "M15 16h6v5h-6Z", "M12 8v4", "M6 16v-4h12v4"],
    doc: ["M6 3h9l4 4v14H6Z", "M15 3v4h4", "M9 12h7", "M9 16h7"],
  };
  function icon(name) {
    const s = svg("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.8", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", class: "kit-icon" });
    for (const d of ICONS[name] || ICONS.doc) svg("path", { d }, s);
    return s;
  }

  // ---------------------------------------------------------------- a section's state, in words and marks
  const WORDS = { todo: "Not started", doing: "In progress", done: "Done", stale: "Done, possibly out of date", skipped: "Skipped", blocked: "Can't start yet", running: "Running" };
  const GLYPH = { todo: "○", doing: "◐", done: "●", stale: "◍", skipped: "–", blocked: "⊘", running: "◉" };
  // stateOf: the state a page draws: running (a live session), stale (done or doing, with a stale reason), or the section's own
  function stateOf(s) {
    if (s.running) return "running";
    if ((s.stale || []).length && (s.state === "done" || s.state === "doing")) return "stale";
    return s.state;
  }
  const word = s => (s.state === "doing" && (s.stale || []).length ? "In progress, possibly out of date" : WORDS[stateOf(s)]);
  const glyph = s => GLYPH[stateOf(s)];
  const visibleSections = f => f.sections.filter(s => !(s.key === "debug" && s.state === "todo"));
  const byKey = (f, k) => f.sections.find(s => s.key === k);

  // ---------------------------------------------------------------- documents and where they can go
  // Which sections start from a document (the existing Start panels). Ticket also opens Quick start when allowed.
  const CONSUMERS = {
    "Ticket": ["explore", "debug", "plan"],
    "Familiarisation": ["plan"],
    "Debug Report": ["plan"],
    "Comprehensive Tech Plan": ["breakdown"],
    "Tech Plan": ["breakdown"],
    "Task Breakdown": ["build"],
    "Lite Brief": ["build"],
  };
  // What a section reads (the inverse), for "inputs" views.
  const INPUTS = {
    explore: ["Ticket"], debug: ["Ticket"], plan: ["Ticket", "Familiarisation", "Debug Report"],
    breakdown: ["Comprehensive Tech Plan"], build: ["Task Breakdown", "Lite Brief"], review: ["Task Status"], merge: ["Review Suggestions"],
  };
  // The one document a section is expected to make, for "made vs expected".
  const PRIMARY = { explore: "Familiarisation", debug: "Debug Report", plan: "Comprehensive Tech Plan", breakdown: "Task Breakdown", build: "Task Status", review: "Review Suggestions" };

  function inputsOf(f, key) {
    const want = INPUTS[key] || [];
    const have = want.map(kind => ({ kind, doc: f.docList.find(d => d.doc === kind) || null }));
    // a lite brief stands in for the plan and the breakdown, so only show the one that is there when either is
    if (key === "build") return have.filter(x => x.doc) .length ? have.filter(x => x.doc) : have.slice(0, 1);
    if (key === "plan") return have.filter((x, i) => i === 0 || x.doc);
    return have;
  }

  function docTargets(f, doc) {
    const out = [
      { group: "Read", label: "Open", act: `Opens ${doc.file} in View` },
      { group: "Read", label: "Open in side panel", act: `Opens ${doc.file} beside the workflow (split.js)` },
      { group: "Read", label: "Copy path", act: `Copied ${doc.path}` },
      { group: "Read", label: "Side chat about it", act: `Opens a side chat with ${doc.doc} as its context (chat.js)` },
    ];
    for (const k of CONSUMERS[doc.doc] || []) {
      const s = byKey(f, k);
      if (!s) continue;
      const reason = s.running ? `${s.label} is already running` : s.state === "skipped" ? `${s.label} is marked not needed` : "";
      out.push({ group: "Start with it", label: `Start ${s.label} from it`, act: `Opens ${s.label}'s Start panel with ${doc.doc} as its input`, disabled: !!reason, reason });
    }
    if (doc.doc === "Ticket" && f.quickOk) out.push({ group: "Start with it", label: "Quick start from it", act: "Opens the Quick start panel with the ticket" });
    out.push(
      { group: "Take elsewhere", label: "Take to a feature…", act: `Makes a new feature with a copy of ${doc.doc} as its Ticket (Documents' Take to a feature)` },
      { group: "Take elsewhere", label: "Break into user stories…", act: `Makes a User Stories board from ${doc.doc} (Documents' Break into user stories)` },
    );
    return out;
  }

  let menuNode = null;
  function closeMenu() { if (menuNode) { menuNode.remove(); menuNode = null; } }
  // menu(anchor, items): a pop-up list beside the anchor; items {group, label, act, disabled, reason}
  function menu(anchor, items, title) {
    closeMenu(); hidePreview();
    const m = el("div", { class: "kit-menu", role: "menu" }, title ? el("div", { class: "kit-menu-title" }, title) : "");
    let group = null;
    for (const it of items) {
      if (it.group !== group) { group = it.group; m.append(el("div", { class: "kit-menu-group" }, group)); }
      const b = el("button", { type: "button", role: "menuitem", class: "kit-menu-item", disabled: !!it.disabled, title: it.reason || it.act,
        onclick: () => { closeMenu(); toast(it.act); } }, it.label, it.reason ? el("small", {}, " · " + it.reason) : "");
      m.append(b);
    }
    document.body.append(m);
    place(m, anchor);
    menuNode = m;
    const first = m.querySelector("button:not([disabled])");
    if (first) first.focus({ preventScroll: true });
    return m;
  }
  function place(pop, anchor) {
    const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    let x = r.left, y = r.bottom + 6;
    if (x + w > innerWidth - 8) x = innerWidth - 8 - w;
    if (y + h > innerHeight - 8) y = Math.max(8, r.top - 6 - h);
    pop.style.left = Math.max(8, x) + "px"; pop.style.top = y + "px"; // CSSOM, not an attribute
  }
  document.addEventListener("pointerdown", e => { if (menuNode && !menuNode.contains(e.target)) closeMenu(); }, true);
  document.addEventListener("keydown", e => { if (e.key === "Escape") { closeMenu(); hidePreview(); } });

  let previewNode = null, previewTimer = 0;
  function hidePreview() { clearTimeout(previewTimer); if (previewNode) { previewNode.remove(); previewNode = null; } }
  function preview(doc) {
    const lines = doc.preview.split("\n").slice(0, 9);
    return el("div", { class: "kit-preview" },
      el("div", { class: "kit-preview-head" }, el("strong", {}, doc.doc), el("span", {}, [doc.revision ? "revision " + doc.revision : "", ago(doc.updated)].filter(Boolean).join(" · "))),
      doc.stale ? el("div", { class: "kit-preview-stale" }, "⚠ " + doc.stale) : "",
      el("div", { class: "kit-preview-body" }, lines.map(l => l.startsWith("#") ? el("b", {}, l.replace(/^#+\s*/, "")) : l ? el("span", {}, l.replace(/\*\*/g, "")) : el("br"))),
      el("div", { class: "kit-preview-foot" }, "Click for where it can go"));
  }
  // wireDoc: hover shows the preview; click, Enter or a right-click opens the hand-on menu
  function wireDoc(node, f, doc) {
    node.classList.add("kit-doc");
    if (!node.hasAttribute("tabindex") && node.tagName !== "BUTTON" && node.tagName !== "A") node.setAttribute("tabindex", "0");
    node.setAttribute("aria-haspopup", "menu");
    node.addEventListener("pointerenter", () => {
      if (menuNode) return;
      clearTimeout(previewTimer);
      previewTimer = setTimeout(() => { hidePreview(); previewNode = preview(doc); document.body.append(previewNode); place(previewNode, node); }, 320);
    });
    node.addEventListener("pointerleave", hidePreview);
    const open = e => { e.preventDefault(); e.stopPropagation(); menu(node, docTargets(f, doc), doc.file); };
    node.addEventListener("click", open);
    node.addEventListener("contextmenu", open);
    node.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") open(e); });
    return node;
  }

  // ---------------------------------------------------------------- what needs the person
  function needsYou(f) {
    const out = [];
    if (f.decide.open) out.push({ kind: "decide", n: f.decide.open, text: `${f.decide.open} ${f.decide.open === 1 ? "question waits" : "questions wait"} for your decision (${f.decide.kinds.map(k => k + "s").join(", ")})`, actions: [{ label: `Decisions Needed (${f.decide.open})`, primary: true, act: "Opens the Decide page" }] });
    if (f.validate.open) out.push({ kind: "validate", n: f.validate.open, text: `${f.validate.open} checks wait for your result`, actions: [{ label: "Validation", primary: true, act: "Opens the Validation page" }] });
    const r = f.review;
    if (r.phase === "decide" && r.total > r.decided) out.push({ kind: "review", n: r.total - r.decided, text: `${r.total - r.decided} review suggestions wait for your decision`, actions: [{ label: "Review suggestions", primary: true, act: "Opens the Review suggestions page" }] });
    if (f.gate) out.push({ kind: "gate", n: 1, text: `The plan stopped for a break. Next: ${f.gate.label}`, why: f.gate.skippable ? "" : f.gate.why,
      actions: [{ label: "Continue", primary: true, act: "Continues the plan into " + f.gate.label }, { label: "Skip", disabled: !f.gate.skippable, reason: f.gate.why, act: "Skips it" }, { label: "Stop here", act: "Stops the plan here" }] });
    if (f.unitGate) out.push({ kind: "unit", n: 1, text: f.unitGate.text, actions: [{ label: "Commit work", primary: true, act: "Commits WU1's work (the Commit page)" }, { label: "Continue to the next unit", act: "Starts WU2 in a new Build session" }] });
    for (const u of f.unitsToAnswer || []) out.push({ kind: "answer", n: 1, text: `${u} is done, but the plan's revision ${f.planRev} may affect it`, actions: [{ label: "Reopen", act: `Reopens ${u} for the next build run` }, { label: "Accept as it is", act: `Keeps ${u} as it is` }] });
    if (f.merge.state === "opened") out.push({ kind: "mr", n: f.merge.open || 0, text: `Merge request !${f.merge.number} is open${f.merge.open ? `: ${f.merge.open} comments open` : ""}`, actions: [{ label: `Open merge request !${f.merge.number}`, primary: true, act: "Opens the Merge request page" }] });
    return out;
  }
  function needsYouNode(f, cls) {
    const items = needsYou(f);
    if (!items.length) return el("div", { class: (cls || "kit-needs") + " none" }, "Nothing waits on you.");
    return el("div", { class: cls || "kit-needs" }, items.map(it => el("div", { class: "kit-need k-" + it.kind },
      el("span", { class: "kit-need-text" }, it.text), el("span", { class: "kit-need-acts" }, it.actions.map(a => button(a))))));
  }
  function button(a, cls) {
    return el("button", { type: "button", class: [cls || "", a.primary ? "primary" : ""].join(" ").trim(), disabled: !!a.disabled, title: a.reason || a.act || "",
      onclick: e => { e.stopPropagation(); toast(a.act || a.label); } }, a.label);
  }

  // ---------------------------------------------------------------- progress, with no order in it
  function progress(f) {
    const vis = visibleSections(f);
    const needed = vis.filter(s => s.state !== "skipped");
    const done = needed.filter(s => s.state === "done");
    const expected = needed.map(s => PRIMARY[s.key]).filter(Boolean);
    const made = expected.filter(k => f.docList.some(d => d.doc === k || (k === "Comprehensive Tech Plan" && d.doc === "Lite Brief")));
    return {
      needed: needed.length, done: done.length, doing: needed.filter(s => s.state === "doing").length,
      blocked: needed.filter(s => s.state === "blocked").length, running: vis.filter(s => s.running).length,
      stale: vis.filter(s => (s.stale || []).length).length, skipped: vis.length - needed.length,
      docs: f.docList.length, expected: expected.length, made: made.length,
      units: f.units, tasks: f.tasks, history: f.events.slice().sort((a, b) => a.ago - b.ago),
    };
  }

  // ---------------------------------------------------------------- a section's buttons
  const SKILL = { "tt-familiarise": "Familiarise", "tt-familiarisation-doc": "Write it up", "tt-debug": "Debug", "tt-debug-doc": "Debug report",
    "tt-adversarial-plan": "Plan", "tt-task-breakdown": "Breakdown", "tt-execute": "Build", "tt-lite-brief": "Lite brief", "tt-execute-lite": "Build from brief",
    "tatty:review": "Review", "tatty:apply-review": "Apply review", "tatty:merge": "Merge" };
  const skillName = id => SKILL[id] || id;
  function actions(f, s) {
    const out = [];
    const merged = f.merge.state === "merged";
    if (s.running) out.push({ label: "Open session", primary: true, act: `Opens the ${s.label} session's tab`, kind: "session" });
    if (merged) return out;
    if (s.state === "blocked") {
      const sup = byKey(f, s.supplies);
      if (sup && !sup.running) out.push({ label: `Start ${sup.label}`, primary: true, act: `Starts ${sup.label}, which supplies what ${s.label} needs`, kind: "supply", supplies: sup.key });
      return out;
    }
    if (s.state === "skipped") return out;
    const hasPlan = f.docList.some(d => d.doc === "Comprehensive Tech Plan");
    if (s.key === "plan" && hasPlan) {
      out.push({ label: "Revise or start fresh", primary: s.state !== "done", act: "Opens the revise-or-start-fresh choice", disabled: !!s.running, kind: "revise" });
      return out;
    }
    const primary = s.next || s.chain[0];
    for (const id of s.chain) {
      const again = s.state === "done" && !s.next;
      out.push({ label: (s.chain.length > 1 ? `Start ${skillName(id)}` : "Start") + (again ? " again" : ""), primary: id === primary && !s.running,
        disabled: !s.canStart, reason: s.running ? `${s.running.name} is already running` : "", act: `Opens ${s.label}'s Start panel (${id})`, kind: "start" });
    }
    if ((s.key === "review" || s.key === "merge") && hasPlan) out.push({ label: "Go back to Planning", act: "Opens the revise-or-start-fresh choice", kind: "back" });
    return out;
  }
  function actionsNode(f, s, cls) {
    const acts = actions(f, s);
    return el("div", { class: cls || "kit-acts" }, s.next ? el("span", { class: "kit-next" }, "Next: " + skillName(s.next)) : "", acts.map(a => button(a)));
  }

  // ---------------------------------------------------------------- the drawers' content
  function session(f, key) {
    const s = f.sessions.find(x => x.section === key && ["starting", "running"].includes(x.status));
    return s || null;
  }
  const MODE_WORDS = { thinking: "Thinking", tool: "Working", agents: "Waiting on subagents", waiting: "Waiting for you", starting: "Opening" };
  function usageNode(u) {
    if (!u) return el("p", { class: "kit-dim" }, "No session yet.");
    const k = n => (n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : Math.round(n / 1000) + "k");
    return el("div", { class: "kit-usage" },
      [["in", k(u.input)], ["out", k(u.output)], ["cache read", k(u.cacheRead)], ["context", u.context + "%"], ["cost", "$" + u.cost.toFixed(2)]].map(([a, b]) => el("span", {}, el("small", {}, a), el("b", {}, b))));
  }
  function drawers(f) {
    const last = f.sessions[0];
    const out = [
      { key: "merge", label: "Branch & merge", node: el("div", { class: "kit-kv" },
        el("div", {}, el("small", {}, "Branch"), el("code", {}, f.branch)), el("div", {}, el("small", {}, "Base"), el("code", {}, f.merge.base || f.base)),
        el("div", {}, el("small", {}, "Commits ahead"), el("b", {}, String(f.commits))),
        el("div", {}, el("small", {}, "Request"), f.merge.state ? el("b", {}, `!${f.merge.number} ${f.merge.state}`) : el("span", { class: "kit-dim" }, "none yet"))) },
      { key: "session", label: last && last.status === "running" ? "Session" : "Last session", node: last ? el("div", { class: "kit-sess" },
        el("b", {}, last.name), el("div", { class: "kit-dim" }, last.status === "running" ? `${MODE_WORDS[last.mode] || "Working"} · ${last.doing || ""}` : `ended ${ago(last.ago)}`), usageNode(last.usage)) : null },
      { key: "build", label: f.units.total ? `Build · ${f.units.done}/${f.units.total}` : "Build", node: f.unitList.length ? el("table", { class: "kit-units" }, el("tbody", {},
        f.unitList.map(u => el("tr", {}, el("td", { class: "kit-mono" }, u.id), el("td", {}, u.outcome), el("td", {}, el("span", { class: "kit-chip " + u.status.toLowerCase().replace(/\s+/g, "") }, u.status)))))) : null },
      { key: "timeline", label: "Timeline", node: f.events.length ? el("ul", { class: "kit-timeline" }, f.events.slice().sort((a, b) => a.ago - b.ago).map(e => el("li", {}, el("small", {}, ago(e.ago)), el("span", {}, e.text)))) : null },
      { key: "usage", label: "Usage", node: last ? usageNode(last.usage) : null },
    ];
    return out.filter(d => d.node);
  }

  // ---------------------------------------------------------------- the board's own
  let toastNode = null, toastTimer = 0;
  function toast(text) {
    if (!toastNode) { toastNode = el("div", { class: "kit-toast", role: "status" }); document.body.append(toastNode); }
    toastNode.textContent = "Mock-up: " + text;
    toastNode.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastNode.classList.remove("on"), 2600);
  }
  function openFeature(f) {
    const key = Object.keys(D.scenarios).find(k => D.scenarios[k].f === f);
    if (key) window.Board.set({ p: "overview", s: key });
    else toast(`Opens ${f.name}'s page (the board draws the five scenario features)`);
  }
  const go = p => window.Board.set({ p });

  // Motion: everything that moves is gated on the board's switch and stopped on a redraw.
  let alive = [];
  const motion = () => window.Board.state.m;
  function ticker(fn, fps = 30) {
    if (!motion()) return () => {};
    let id = 0, last = 0, on = true;
    const step = t => {
      if (!on) return;
      if (!document.hidden && t - last >= 1000 / fps) { fn(t, t - last); last = t; }
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    const stop = () => { on = false; cancelAnimationFrame(id); };
    alive.push(stop);
    return stop;
  }
  function anim(node, kf, o) {
    if (!motion() || !node || !node.animate) return null;
    const a = node.animate(kf, Object.assign({ duration: 500, easing: "cubic-bezier(.2,.8,.2,1)" }, o || {}));
    alive.push(() => a.cancel());
    return a;
  }
  function later(fn, ms) { const t = setTimeout(fn, ms); alive.push(() => clearTimeout(t)); return t; }
  function stopAll() { for (const s of alive) try { s(); } catch (e) { /* gone already */ } alive = []; closeMenu(); hidePreview(); }

  window.Kit = { el, svg, ago, icon, WORDS, GLYPH, word, glyph, stateOf, visibleSections, byKey, CONSUMERS, INPUTS, PRIMARY,
    inputsOf, docTargets, menu, closeMenu, wireDoc, preview, needsYou, needsYouNode, button, progress, actions, actionsNode,
    skillName, drawers, session, MODE_WORDS, usageNode, toast, openFeature, go, motion, ticker, anim, later, stopAll };
})();
