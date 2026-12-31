"use strict";
// The feature's Overview, and the Engineering home's board, in glass (overview.css).
//
// A feature is seven sections that can be done in any order, so the Overview has no line through them. On the
// left, a compact list of the sections grouped by what can be done with each now (needs you, running, ready,
// in progress, can't start yet, done, not needed). On the right, the picked section as one card: its state, what
// it is waiting for, what it needs and which section supplies it, its buttons and Start panels (sectionButtons,
// sectionBody, neededBox in features.js), and the documents it made as chips. Turned over, the card lists the
// documents it reads (and where each came from) and the ones it made. Every document has a menu of the ways to
// take it on: open it, copy its path, ask about it in a side chat, start a section that reads it.
//
// Every section's card is in the page (only the picked one shows), so #sections .sec-row, #sec-<key> and
// #start-<key> are always there, as the walks (features-check.py) and the attention strip's section choice
// expect. Above the list, a hero (the title, the Ticket, the drawers, and the needed sections done in big type)
// and the Needs-you banner: the attention strip (features.js), glowing while anything waits on the person.

// What each section reads, and so which sections take a document on. The Ticket is where a feature starts.
const SECTION_READS = {
  explore: ["Ticket"], debug: ["Ticket"], plan: ["Ticket", "Familiarisation", "Debug Report"],
  breakdown: ["Tech Plan"], build: ["Task Breakdown", "Lite Brief"], review: ["Task Status"], merge: [],
};
const DOC_READERS = {};
for (const [key, kinds] of Object.entries(SECTION_READS)) for (const kind of kinds) (DOC_READERS[kind] = DOC_READERS[kind] || []).push(key);
// The sections that make a document, for "documents made of those expected" (review's is its suggestions).
const SECTION_MAKES = new Set(["explore", "debug", "plan", "breakdown", "build", "review"]);

const SECTION_GLYPH = { todo: "○", doing: "◐", done: "●", stale: "◍", skipped: "–", blocked: "⊘", running: "◉" };
const OV_GROUPS = [["needs", "Needs you"], ["running", "Running"], ["ready", "Ready to start"], ["doing", "In progress"],
  ["blocked", "Can't start yet"], ["done", "Done"], ["skipped", "Not needed"]];

// The state a section is drawn in: running (a live session), stale (done or under way, with a reason it may be
// out of date), or its own.
const glyphState = s => (s.running ? "running" : (s.stale || []).length && (s.state === "done" || s.state === "doing") ? "stale" : s.state);

// The sections something waits on the person in, from the feature page's answer.
function sectionsNeedingYou(f) {
  const keys = new Set();
  if (((f.decide || {}).open || 0) > 0) keys.add("plan");
  if (((f.validate || {}).open || 0) > 0 || f.unitGate) keys.add("build");
  const r = f.review || {};
  if (r.phase === "decide" && r.total > r.decided) keys.add("review");
  if (f.gate && !f.gate.answer) keys.add(PLAN_STAGES.includes(f.gate.label) || PLAN_STAGES.includes(f.gate.step) ? "plan" : ((f.sections || []).find(s => s.state === "doing") || {}).key || "plan");
  if (((sectionByKey(f, "breakdown") || {}).stale || []).some(e => (e.units || []).length) && !featureMerged(f)) keys.add("build");
  const n = (f.merge || {}).mr || {};
  if ((n.open || n.failed || n.changes) && (f.merge || {}).state !== "merged") keys.add("merge");
  if (f.iteration && bringWaits(f).length) keys.add("merge"); // iterations.js: ready to bring in, or clashed
  // a session stopped on a question: the section it is running (it stays under Needs you, not Running, until answered)
  keys.asking = new Set();
  for (const a of asksFor(f.name)) {
    const sec = (f.sections || []).find(x => x.running && x.running.tag === a.tag);
    if (sec) { keys.add(sec.key); keys.asking.add(sec.key); }
  }
  return keys;
}
function sectionGroup(s, needs) {
  if (s.running && !(needs.asking && needs.asking.has(s.key))) return "running";
  if (needs.has(s.key)) return "needs";
  if (s.state === "skipped") return "skipped";
  if (s.state === "blocked") return "blocked";
  if (s.state === "done" && !(s.stale || []).length) return "done";
  if (s.state === "doing" || (s.stale || []).length) return "doing";
  return "ready";
}

// What waits on the person in a feature, from the Features list's answer (which has no breaks or unit gates):
// [{ key, text, href }], for the Features table's count and the Engineering home's inbox.
function featureWaits(f) {
  const out = [];
  for (const a of asksFor(f.name)) out.push({ key: "ask", text: `${a.session} is waiting for your answer: ${a.headline}`, href: a.href, go: "Answer" });
  const d = (f.decide || {}).open || 0, v = (f.validate || {}).open || 0;
  if (d) out.push({ key: "plan", text: `${d} ${d === 1 ? "question waits" : "questions wait"} for your decision`, href: featureDecideHref(f.name), go: "Decide" });
  if (v) out.push({ key: "build", text: `${v} ${v === 1 ? "check waits" : "checks wait"} for your result`, href: featureValidateHref(f.name), go: "Validate" });
  const r = f.review || {};
  if (r.phase === "decide" && r.total > r.decided) {
    const n = r.total - r.decided;
    out.push({ key: "review", text: `${n} review ${n === 1 ? "suggestion waits" : "suggestions wait"} for your decision`, href: featureReviewHref(f.name), go: "Review suggestions" });
  }
  const m = f.merge || {}, n = m.mr || {};
  if (m.url && m.state !== "merged" && (n.open || n.failed || n.changes)) {
    const bits = [n.open ? `${n.open} open comment${n.open === 1 ? "" : "s"}` : "", n.failed ? `${n.failed} check${n.failed === 1 ? "" : "s"} failing` : "", n.changes ? "changes requested" : ""].filter(Boolean);
    out.push({ key: "merge", text: `The merge request has ${bits.join(", ")}`, href: typeof featureMrHref === "function" ? featureMrHref(f.name) : featureHref(f.name), go: "Open merge request" });
  }
  for (const s of f.sections || []) {
    if ((s.stale || []).some(e => (e.units || []).length)) out.push({ key: "build", text: `${(s.stale[0].units || []).join(", ")} may be affected by a new revision`, href: featureHref(f.name), go: "Open" });
  }
  // an iteration's Bring, and a feature's iterations' waits, tagged with the iteration's id (iterations.js)
  if (f.iteration) out.push(...bringWaits(f));
  for (const k of f.iterations || []) for (const w of featureWaits(k)) out.push({ ...w, tag: iterShort(k), text: `${k.title || k.name}: ${w.text}` });
  return out;
}

// ---------------------------------------------------------------- the backdrop and glass parts

const sectionGlyph = (s, big) => el("span", { class: "ag-g st-" + glyphState(s) + (big ? " big" : ""), "aria-hidden": "true" }, SECTION_GLYPH[glyphState(s)] || "○");
// Motion that says what changed (a card coming in, rows moving to their new group): transforms and opacity
// only, and not gated on prefers-reduced-motion, like the rest of the app's motion (see style.css).
const glide = (node, frames, ms) => (node && node.animate ? node.animate(frames, { duration: ms || 420, easing: "cubic-bezier(.2,.8,.2,1)" }) : null);

// ---------------------------------------------------------------- a document, and the ways to take it on

const docMeta = d => [d.revision != null ? (d.doc === "Task Breakdown" ? `plan read: revision ${d.revision}` : `revision ${d.revision}`) : "", ago(d.updated)].filter(Boolean).join(" · ");

// A document as a row (or a chip): its link opens it as a click on any document does (and right-clicking it gives
// split.js's menu); its ⋯ button gives the hand-on menu (docMenu).
function docRow(f, d, opts = {}) {
  const link = el("a", { class: "doclink ag-doc-link", href: featureHref(f.name, d.file), "data-feature": f.name, "data-file": d.file },
    el("b", {}, d.doc), opts.chip ? (d.revision != null ? el("small", {}, "r" + d.revision) : "") : el("small", {}, docMeta(d), opts.from ? " · " + opts.from : ""));
  const more = el("button", { type: "button", class: "ag-doc-more", "aria-label": `Ways to use ${d.doc}`, title: "Open it, copy its path, ask about it, start a section that reads it" }, "⋯");
  more.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); const r = more.getBoundingClientRect(); docMenu(f, d, r.left, r.bottom + 4); });
  const stale = (d.stale || "") && el("span", { class: "ag-doc-flag", title: d.stale }, "⚠ out of date");
  const row = el("div", { class: (opts.chip ? "ag-dchip" : "ag-doc") + (d.stale ? " stale" : ""), title: opts.chip ? docMeta(d) : "" },
    icon("documents"), link, opts.chip ? "" : stale, more);
  // Right-clicking anywhere on the row gives the ⋯ menu's items (split.js's setContextMenu).
  return setContextMenu(row, () => ({ items: docMenuItems(f, d), label: "Ways to use this document", heading: d.doc }));
}

function docMenu(f, d, x, y) {
  showMenu(x, y, docMenuItems(f, d), "Ways to use this document", d.doc); // split.js
}

function docMenuItems(f, d) {
  const items = linkItems({ name: f.name, file: d.file, at: "" }); // split.js: Open, Open in side panel, Open in main panel
  const path = `${f.folder}/${d.file}`;
  items.push({ label: "Copy path", ok: true, title: path, run: () => navigator.clipboard.writeText(path) });
  items.push({ label: "Ask about it in a side chat", ok: true, title: "Open a side chat with the document as what it is about", run: async () => {
    try {
      const got = await api(docUrl(f, d.file));
      await openSideChat({ source: { from: "selection", feature: f.name, file: d.file, doc: d.doc }, selected: got.text || d.doc, around: "" }); // chat.js
    } catch (e) { alert(e.message || e); }
  } });
  for (const key of DOC_READERS[d.doc] || []) {
    const s = sectionByKey(f, key);
    if (!s) continue;
    const why = featureMerged(f) ? "The feature is merged" : s.running ? `${s.label} is already running` : s.state === "skipped" ? `${s.label} is marked not needed` : !s.canStart ? s.missing || `${s.label} can't start now` : "";
    items.push({ label: `Start ${s.label}, which reads it`, ok: !why, why, title: `Opens ${s.label}'s Start panel`, run: () => startFromOverview(key) });
  }
  if (d.doc === "Ticket" && (f.sections || []).some(s => s.quickOk) && document.getElementById("quick-start"))
    items.push({ label: "Quick start from it", ok: true, title: "For a small change", run: () => document.getElementById("quick-start").click() });
  return items;
}

// ---------------------------------------------------------------- the Overview

const overviewPick = new Map();  // feature -> the section picked (or "ticket"), kept across redraws
const overviewFlip = new Map();  // feature -> the section whose card is turned over
let rowsBefore = null;           // { name, rects }: where the list's rows were before a Needed change, for them to glide from
let stageDrawer = null;          // the drawer open, kept across the redraws a feature's changes cause

// neededBox (features.js) calls this before it changes the route, so the rows can glide to their new groups.
function noteRowPositions(name) {
  const rects = new Map();
  for (const r of document.querySelectorAll(".overview .ag-row[data-key]")) rects.set(r.dataset.key, r.getBoundingClientRect());
  rowsBefore = { name, rects };
}

// Shows a section's card (the list's row marked), from anywhere on the page.
function pickSection(key) {
  const root = document.querySelector(".overview.ag");
  if (!root || !root.agPick) return false;
  root.agPick(key);
  return true;
}
// Opens a section's Start panel: its card first, so the panel is seen.
function startFromOverview(key) {
  pickSection(key);
  const b = document.getElementById("start-" + key);
  if (b && !b.disabled) b.click();
}

// The same from any page: when the section's Start button is not on screen, the feature's Overview is opened first.
function startSectionOf(name, key) {
  // (a hidden page keeps the Overview it last drew, with the same button: only the one on a page shown counts)
  const buttons = () => [...document.querySelectorAll("#start-" + key)];
  const shown = b => { const page = b.closest('[id^="page-"]'); return !page || page.classList.contains("on"); };
  if (buttons().some(shown)) { startFromOverview(key); return; }
  const stale = buttons();
  location.hash = featureHref(name);
  let tries = 0;
  const wait = setInterval(() => {
    if (buttons().some(b => shown(b) && !stale.includes(b))) { clearInterval(wait); startFromOverview(key); }
    else if (++tries > 25) clearInterval(wait);
  }, 200);
}

// A feature started from a stack: "Stack of N" and a chip for each of its cards, in work order, each a link back
// to its card (a Tasks board's) or its ticket in Jira.
function stackLine(f) {
  const cards = (f.task && f.task.cards) || f.tickets || [];
  if (!cards.length) return "";
  const link = c => f.task ? tasksHref(f.task.board, "board", c.id) : "#jira";
  const bugs = cards.every(c => /bug/i.test(c.type || ""));
  return el("div", { class: "ag-stackline", id: "feature-stack" },
    el("span", { class: "ag-tag ag-stack", title: f.task ? `Started from the stack ${f.task.id} on the ${f.task.board} board` : "Started from a stack of Jira tickets" },
      taskTypeIcon("Stack"), ` ${bugs ? "Bug stack" : "Stack"} of ${cards.length}`),
    cards.map(c => el("a", { class: "ag-tag ag-stack-card", href: link(c), title: c.title }, taskTypeIcon(c.type), " ", c.id)));
}

// The Needs-you banner: the attention strip (features.js) and the way to the merge request in a glowing box, and a calm
// line for when nothing waits. Both are kept right as the strip fills in (the commit card comes late, once git has
// answered). The Overview draws both; a workflow tab draws only the banner (paintSessionNeeds, features.js).
function needsBanner(f, merged = featureMerged(f)) {
  const strip = attentionStrip(f);
  const mrGate = typeof mrGateButton === "function" ? mrGateButton(f) : ""; // mr.js: the way to the Merge request page
  const kids = iterationNeedLines(f); // iterations.js: its iterations' waits, tagged with their ids (an iteration's own Bring)
  const count = el("span", { class: "ag-needs-n" });
  // (a merged feature's request is only somewhere to look: it goes in the calm line, not the banner)
  const needsList = el("div", { class: "ag-needs-list" }, strip, kids, merged ? "" : mrGate);
  const banner = el("section", { class: "ag-needs", "aria-label": "Needs you" }, el("div", { class: "ag-needs-glow" }),
    el("div", { class: "ag-needs-h" }, count, el("b", {}, "Needs you")), needsList);
  const calm = el("section", { class: "ag-calm" }, el("span", { class: "ag-calm-i" }, "✓"), merged ? "Merged. Nothing waits on you." : "Nothing waits on you right now.", merged ? mrGate : "");
  const paintNeeds = () => {
    const lines = [...(strip ? strip.children : []), ...kids, ...(mrGate && !merged ? [mrGate] : [])].filter(n => n.childElementCount || n.textContent.trim());
    count.textContent = String(lines.length);
    banner.hidden = !lines.length;
    calm.hidden = !!lines.length;
  };
  paintNeeds();
  if (strip) new MutationObserver(paintNeeds).observe(strip, { childList: true, subtree: true });
  return { banner, calm, strip };
}

// Every session that is going, as a row: its name, and under it its status (what it is doing, with the time), which is
// itself the button that opens its tab. The status is repainted as the session's events arrive (statusViews).
function activeSessionsPanel(going) {
  if (!going.length) return "";
  const rows = going.map(s => {
    const chip = el("span", { class: "chip" });
    const bar = stateBar();
    const link = el("a", { class: "ag-sess-go", href: "#workflows/" + encodeURIComponent(s.tag), role: "button", title: "Open this session's tab" },
      bar, chip, el("span", { class: "ag-sess-open" }, "Open session →"));
    const paint = () => paintStatus(chip, bar, sessionStatus(sessionInfo.get(s.tag) || s, sessionEvents.get(s.tag) || []));
    paint();
    addStatusView(s.tag, { update: paint });
    return el("div", { class: "ag-sess", "data-tag": s.tag }, el("div", { class: "ag-sess-name" }, el("i", { class: "ag-pulse" }), s.name || "A session"), link);
  });
  return el("section", { class: "ag-sessions ag-glass", id: "active-sessions", "aria-label": "Active sessions" },
    el("h3", { class: "ag-sess-h" }, "Active sessions", el("span", {}, String(going.length))), rows);
}

function overview(f) {
  const sessions = (f.sessions || []).map(s => sessionInfo.get(s.tag) || s);
  const going = sessions.filter(s => LIVE.has(s.status));
  statusViews.clear();
  usageViews.clear();
  const merged = featureMerged(f);
  const needs = sectionsNeedingYou(f);
  const sections = f.sections || [];
  const ticket = f.docList.find(d => d.doc === "Ticket");

  // ---- the drawers: today's cards, one click away, in a sheet from the right
  const last = !going.length && sessions[0];
  const shown = going[0] || last;
  let usage = "";
  if (shown) { const w = usageWidget(shown.usage); usageViews.set(shown.tag, { tag: shown.tag, update: w.update }); usage = w.node; }
  const docItems = [...f.docList.map(d => el("a", { class: "fnav-item", href: featureHref(f.name, d.file) }, el("span", {}, d.doc), el("span", { class: "dim small" }, ago(d.updated)))),
    ...f.notes.map(n => el("a", { class: "fnav-item", href: featureHref(f.name, n.file) }, el("span", {}, n.name), el("span", { class: "dim small" }, n.group)))];
  const panes = [
    ["docs", `Documents · ${f.docList.length}`, el("div", {}, el("div", { class: "dim small sv-folder" }, copyable(f.folder)), docItems.length ? docItems : el("p", { class: "dim" }, "None yet."))],
    f.project || (f.merge || {}).branch ? ["worktree", "Worktree", worktreePane(f)] : "", // worktree-pane.js
    f.iteration ? ["merge", "Branch", iterationBranchCard(f)] : ["merge", "Branch & merge", mergeCard(f)], // (an iteration goes into its feature's request)
    ["session", "Last session", last && last.status === "ended" ? el("details", { class: "card ended-session", open: true },
      el("summary", {}, `Last session: ${last.name}, ended`), sessionPanel(f, last, () => {}, true)) : ""],
    ["build", f.units && f.units.total ? `Build · ${f.units.done}/${f.units.total}` : "Build", f.unitList.length ? el("section", { class: "card" }, el("h4", {}, "Build"),
      bar(f.tasks.done, f.tasks.total, `${f.units.done} of ${f.units.total} work units done · ${f.tasks.done} of ${f.tasks.total} tasks implemented or done`),
      el("table", { class: "units" }, el("tbody", {}, f.unitList.map(u => el("tr", {},
        el("td", { class: "mono" }, u.id), el("td", {}, u.outcome), el("td", {}, chip(u.status || "—", statusClass(u.status)))))))) : ""],
    ["timeline", "Timeline", f.events.length ? el("section", { class: "card" }, el("h4", {}, "Timeline"),
      el("ul", { class: "timeline" }, f.events.map(e => el("li", {},
        el("span", { class: "dim small mono" }, e.ts ? new Date(e.ts).toLocaleString() : ""),
        el("span", {}, (e.qualifier ? e.qualifier + " " : "") + (EVENTS[e.event] || e.event)),
        e.approx ? el("span", { class: "dim small", title: "Recorded when Tatty noticed it, not when it happened" }, " (noticed)") : "")))) : ""],
    ["usage", "Usage", usage],
  ].filter(([, , node]) => node);
  if (stageDrawer && !panes.some(([k]) => k === stageDrawer)) stageDrawer = null;
  const sheetTitle = el("h3", {});
  const sheetBody = el("div", { class: "ag-sheet-b" }, panes.map(([k, , node]) => el("div", { class: "sv-pane", "data-k": k, hidden: true }, node)));
  const scrim = el("div", { class: "ag-scrim", hidden: true, onclick: () => openPane(null) });
  const sheet = el("aside", { class: "ag-sheet ag-glass solid", hidden: true, "aria-label": "Details" },
    el("div", { class: "ag-sheet-h" }, sheetTitle, el("button", { type: "button", class: "ag-x", title: "Close (Esc)", onclick: () => openPane(null) }, "×")), sheetBody);
  const pills = panes.map(([k, label]) => el("button", { type: "button", "data-k": k,
    class: "ag-pill" + (k === "merge" && sectionState(f, "review") === "done" && !["opened", "merged"].includes((f.merge || {}).state) ? " merge-pulse" : ""),
    onclick: () => openPane(stageDrawer === k ? null : k) }, label));
  function openPane(k) {
    const was = stageDrawer;
    stageDrawer = k;
    sheet.hidden = scrim.hidden = !k;
    for (const p of sheetBody.children) p.hidden = p.dataset.k !== k;
    for (const b of pills) b.classList.toggle("open", b.dataset.k === k);
    if (!k) return;
    sheetTitle.textContent = panes.find(p => p[0] === k)[1];
    if (!was) glide(sheet, [{ opacity: 0, transform: "translateX(24px)" }, { opacity: 1, transform: "none" }], 300);
  }

  // ---- the hero: whose feature, its title in big type, its Ticket and drawers; the sections done beside it
  const actions = el("span", { class: "ov-acts" },
    f.task || going.length ? el("button", { type: "button", id: "feature-cancel", class: "ag-ghost",
      title: f.task ? `Stop its sessions and undo the start of ${f.task.id}` : "Stop its sessions", onclick: async () => {
        const r = await cancelWorkflow(f.name, cancelWorkflowText(f.name, f.task, f.ticketOnly, going.length > 0));
        if (r) { if (r.folder === "removed") location.hash = "#home"; else route(); }
      } }, "Cancel workflow") : "",
    f.iteration ? iterationActions(f) : "", // iterations.js: Make it a feature, Remove
    stagesButton(f), // stages.js
    el("button", { type: "button", class: "ag-ghost", onclick: () => route() }, "Refresh"),
    f.iteration ? "" : archiveCombo(f)); // archive.js (an iteration is archived with its feature)
  const liveChips = going.map(s => el("a", { class: "ag-livechip", href: "#workflows/" + encodeURIComponent(s.tag), title: "Open the session's tab" },
    el("i", { class: "ag-pulse" }), s.name || "A session"));
  const hero = el("header", { class: "ag-hero" },
    el("div", { class: "ag-hero-l" },
      iterationCrumb(f), // iterations.js: the way back to its feature
      el("div", { class: "ag-eyebrow" },
        el("span", { class: "ag-idchip" }, f.name),
        iterationKindTag(f),
        merged && !f.iteration ? el("span", { class: "ag-okchip" }, "✓ Merged") : "",
        liveChips,
        el("span", { class: "ag-when" }, "updated " + ago(f.updated)),
        el("span", { class: "grow" }), actions),
      el("h2", { class: "ag-h1" }, f.title || f.name),
      el("div", { class: "ag-srcline" },
        ticket ? docRow(f, ticket, { chip: true }) : "",
        f.ticket && !(f.tickets || []).length ? el("span", { class: "ag-tag", title: "The Jira ticket it was started from" }, f.ticket) : "",
        linkedChips(f), // linkticket.js: tickets linked afterwards, and Link ticket…
        iterationModeChip(f),
        f.iteration && f.iteration.source ? el("span", { class: "ag-when" }, f.iteration.source) : "",
        f.project ? el("span", { class: "ag-when", title: f.project }, f.project) : ""),
      stackLine(f),
      iterationSiblings(f),
      pills.length ? el("div", { class: "ag-pills", role: "toolbar", "aria-label": "Drawers" }, pills) : ""),
    progressCard(f));

  // ---- needs you: the attention strip in a glowing banner, or a calm line when nothing waits
  const { banner, calm, strip } = needsBanner(f, merged);

  // ---- the sessions that are going: each one's status is the way into it
  const sessionsPanel = activeSessionsPanel(going);

  // ---- the list and the cards
  const list = el("nav", { class: "ag-list ag-glass", "aria-label": "Sections" });
  const quickSlot = el("div", { class: "sec-slot ag-quick-slot" });
  const cards = el("div", { class: "ag-insp", id: "sections", "aria-live": "polite" }, quickSlot);
  const rows = new Map();
  const quick = sections.some(s => s.quickOk) ? el("button", { type: "button", id: "quick-start", class: "ag-ghost", title: "For a small change" }, "Quick start") : "";
  if (quick) quick.addEventListener("click", () => quickSlot.replaceChildren(startPanel(f, "quick", () => quickSlot.replaceChildren())));
  list.append(el("div", { class: "ag-list-h" }, el("b", {}, "Sections"), el("small", {}, "by what you can do now"), el("span", { class: "grow" }), quick));
  if (ticket) {
    const r = el("button", { type: "button", class: "ag-row src", "data-key": "ticket" },
      el("span", { class: "ag-g src", "aria-hidden": "true" }, "◆"), el("span", { class: "ag-name" }, "Ticket"), el("span", { class: "ag-meta" }, "source"));
    rows.set("ticket", r);
    list.append(el("div", { class: "ag-grp" }, el("div", { class: "ag-grp-h" }, "Source"), r));
    cards.append(ticketCard(f, ticket));
  }
  for (const [g, label] of OV_GROUPS) {
    const ss = sections.filter(s => sectionGroup(s, needs) === g);
    if (!ss.length) continue;
    list.append(el("div", { class: "ag-grp g-" + g }, el("div", { class: "ag-grp-h" }, label, el("span", {}, String(ss.length))),
      ss.map(s => {
        const supplier = s.state === "blocked" && s.supplies ? SECTION_LABELS[s.supplies] : "";
        const r = el("button", { type: "button", class: "ag-row st-" + glyphState(s), "data-key": s.key },
          sectionGlyph(s),
          el("span", { class: "ag-name" }, s.label || SECTION_LABELS[s.key], s.suggested ? el("em", {}, "suggested") : ""),
          el("span", { class: "ag-meta" },
            (s.stale || []).length ? el("b", { class: "ag-warn", title: s.stale[0].reason }, "⚠") : "",
            (s.docs || []).length ? `${s.docs.length} doc${s.docs.length === 1 ? "" : "s"}` : supplier ? "needs " + supplier : ""));
        rows.set(s.key, r);
        return r;
      })));
  }
  for (const key of SECTION_ORDER) {
    const s = sectionByKey(f, key);
    if (s) cards.append(sectionCard(f, s, needs, going));
  }

  const root = el("div", { class: "overview ag", "data-feature": f.name },
    el("div", { class: "ag-page" },
      hero,
      f.toolbox ? "" : el("p", { class: "st missing" }, "Tatty can't find the TT toolbox, so it can't say where this feature stands."),
      banner, calm, sessionsPanel,
      iterationsStrip(f), // iterations.js: a tile per iteration, and + New bug / + New task
      el("div", { class: "ag-split" }, list, cards)),
    scrim, sheet);

  // picking: the row marked, the section's card shown (and the others hidden, still in the page)
  const pick = (key, quiet) => {
    if (!rows.has(key)) return;
    if (overviewPick.get(f.name) !== key) overviewFlip.delete(f.name);
    overviewPick.set(f.name, key);
    for (const [k, r] of rows) { r.classList.toggle("on", k === key); r.setAttribute("aria-current", k === key ? "true" : "false"); }
    let shownCard = null;
    for (const c of cards.querySelectorAll(":scope > [data-key]")) {
      c.hidden = c.dataset.key !== key;
      if (!c.hidden) shownCard = c;
      setFlip(c, c.dataset.key === overviewFlip.get(f.name));
    }
    if (!quiet && shownCard) glide(shownCard, [{ opacity: 0, transform: "translateX(14px)" }, { opacity: 1, transform: "none" }], 260);
  };
  root.agPick = key => pick(key);
  for (const [k, r] of rows) r.addEventListener("click", () => pick(k));
  // up and down move through the list
  list.addEventListener("keydown", e => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const order = [...rows.values()], at = order.indexOf(document.activeElement);
    if (at < 0) return;
    e.preventDefault();
    const next = order[(at + (e.key === "ArrowDown" ? 1 : order.length - 1)) % order.length];
    next.focus();
    pick(next.dataset.key);
  });
  root.agFlip = key => {
    const on = overviewFlip.get(f.name) !== key;
    if (on) overviewFlip.set(f.name, key); else overviewFlip.delete(f.name);
    const c = cards.querySelector(`:scope > [data-key="${key}"]`);
    if (c) setFlip(c, on);
  };

  // the section picked: kept, else what waits on the person, what runs, the suggested next, what is under way
  let want = overviewPick.get(f.name);
  if (!want || !rows.has(want)) {
    const inGroup = g => sections.find(s => sectionGroup(s, needs) === g);
    const first = inGroup("needs") || inGroup("running") || sections.find(s => s.suggested) || inGroup("doing") || inGroup("ready");
    want = first ? first.key : ticket ? "ticket" : (sections[0] || {}).key;
  }
  pick(want, true);
  if (stageDrawer) openPane(stageDrawer);

  // rows that moved group after a Needed change glide there from where they were
  if (rowsBefore && rowsBefore.name === f.name) {
    const before = rowsBefore.rects;
    rowsBefore = null;
    requestAnimationFrame(() => {
      for (const [k, r] of rows) {
        const a = before.get(k);
        if (!a || !r.isConnected) continue;
        const dy = a.top - r.getBoundingClientRect().top;
        if (Math.abs(dy) > 1) glide(r, [{ transform: `translateY(${dy}px)` }, { transform: "none" }], 520);
      }
    });
  }
  return root;
}
document.addEventListener("keydown", e => {
  if (e.key !== "Escape" || !stageDrawer) return;
  const close = document.querySelector(".overview.ag .ag-sheet-h button");
  if (close) close.click();
});

function setFlip(card, on) {
  const fl = card.querySelector(".ag-flip");
  if (!fl) return;
  fl.classList.toggle("on", on);
  fl.querySelector(".ag-front").inert = on;
  fl.querySelector(".ag-back").inert = !on;
}

// The needed sections done, in big type, and the rest of what can be counted.
function progressCard(f) {
  const vis = (f.sections || []).filter(s => s.state !== "skipped");
  const done = vis.filter(s => s.state === "done").length;
  const makers = vis.filter(s => SECTION_MAKES.has(s.key));
  const made = makers.filter(s => (s.docs || []).length).length;
  // (the ledger's times are ISO strings and the server sends them oldest first)
  const last = (f.events || []).filter(e => e.ts && !isNaN(Date.parse(e.ts))).pop();
  return el("div", { class: "ag-stat ag-glass", id: "overview-progress" },
    el("div", { class: "ag-num-h" }, "Needed sections done"),
    el("div", { class: "ag-num" }, el("b", {}, String(done)), el("span", {}, "/ " + vis.length)),
    el("div", { class: "ag-kv" },
      el("div", {}, el("b", {}, `${made}/${makers.length}`), el("small", {}, "documents made")),
      el("div", {}, el("b", {}, f.units.total ? `${f.units.done}/${f.units.total}` : "–"), el("small", {}, "work units")),
      el("div", {}, el("b", {}, f.tasks.total ? `${f.tasks.done}/${f.tasks.total}` : "–"), el("small", {}, "tasks"))),
    last ? el("div", { class: "ag-last" }, el("span", {}, (last.qualifier ? last.qualifier + " " : "") + (EVENTS[last.event] || last.event)),
      el("small", {}, ago(Date.parse(last.ts) / 1000))) : "");
}

// One section's card: its own buttons and Start panels on the front, its documents on the back.
function sectionCard(f, s, needs, going) {
  const st = glyphState(s);
  const slot = el("div", { class: "sec-slot" });
  const clear = () => slot.replaceChildren();
  const open = (key, o) => slot.replaceChildren(startPanel(f, key, clear, o));
  const flipBtn = text => el("button", { type: "button", class: "ag-flipbtn", title: "Turn the card over", onclick: () => {
    const root = document.querySelector(".overview.ag");
    if (root && root.agFlip) root.agFlip(s.key);
  } }, text);
  // (a document read is flagged as its own section's are: out of date when that section is)
  const staleOf = d => { const k = SECTION_ORDER.find(k => sectionMakes(f, k, d)), st = k ? (sectionByKey(f, k).stale || []) : []; return st.length ? { ...d, stale: st[0].reason } : d; };
  const reads = (SECTION_READS[s.key] || []).map(kind => { const d = f.docList.find(x => x.doc === kind); return { kind, doc: d ? staleOf(d) : null }; });
  // a lite brief stands in for the breakdown: only the one that is there, when either is
  const shownReads = s.key === "build" && reads.some(x => x.doc) ? reads.filter(x => x.doc) : s.key === "build" ? reads.slice(0, 1)
    : s.key === "plan" ? reads.filter((x, i) => i === 0 || x.doc) : reads;
  const staleDocs = (s.docs || []).filter(d => d.stale).length;
  const docs = (s.docs || []).map(d => ({ ...d, stale: (s.stale || []).length ? s.stale[0].reason : "" }));

  // the running session's live line (its words follow the session's events)
  let live = "";
  if (s.running) {
    const sess = going.find(x => x.tag === s.running.tag) || sessionInfo.get(s.running.tag) || { tag: s.running.tag, status: "running" };
    const words = el("span", {});
    const paint = () => { const now = sessionInfo.get(sess.tag) || sess; words.textContent = sessionStatus(now, sessionEvents.get(sess.tag) || [])[0]; };
    paint();
    addStatusView(sess.tag, { update: paint });
    live = el("div", { class: "ag-live" }, el("i", { class: "ag-pulse" }), el("b", {}, s.running.name || "A session"), words);
  }
  const waits = needs.has(s.key) ? el("div", { class: "ag-mine" }, "Something here waits on you: see Needs you above.") : "";
  const supplier = s.state === "blocked" && s.supplies && sectionByKey(f, s.supplies)
    ? el("div", { class: "ag-dim small" }, "It comes from ", el("button", { type: "button", class: "ag-link", onclick: () => pickSection(s.supplies) }, SECTION_LABELS[s.supplies]),
      ` (${sectionWord(sectionByKey(f, s.supplies)).toLowerCase()}).`) : "";
  const stages = s.key === "plan" && (f.stages || []).length ? el("div", { class: "ag-steps" }, f.stages.filter(r => r.stage !== "Familiarisation").map(r =>
    el("span", { class: "ag-step " + (/not selected|skipped|dropped/i.test(r.status || "") ? "skip" : statusClass(r.status || "")), title: r.status || "" }, PLAN_SHORT[r.stage] || r.stage))) : "";
  const units = s.key === "build" && f.unitList.length ? el("div", { class: "ag-steps" }, f.unitList.map(u =>
    el("span", { class: "ag-step " + (u.status === "Done" ? "done" : /progress/i.test(u.status || "") ? "now" : ""), title: u.outcome || "" }, u.id))) : "";
  const acts = sectionButtons(f, s, slot, clear, open);

  const front = el("div", { class: "ag-face ag-front st-" + st },
    el("div", { class: "ag-ch sec-head" },
      sectionGlyph(s, true),
      el("div", {}, el("h3", { class: "ag-h2 sec-name" }, s.label || SECTION_LABELS[s.key]),
        el("div", { class: "ag-word st-" + st }, el("span", { class: "sec-state" }, sectionWord(s)), s.why ? el("span", { class: "ag-dim" }, " · " + s.why) : "",
          s.suggested ? el("span", { class: "sec-mark" }, " · Suggested next") : "")),
      el("span", { class: "grow" }), neededBox(f, s)),
    live, waits,
    sectionBody(f, s, open), supplier, stages, units,
    el("div", { class: "ag-docsum" },
      el("div", { class: "ag-chips" }, docs.length ? docs.map(d => docRow(f, d, { chip: true })) : el("span", { class: "ag-dim" }, s.state === "blocked" ? "Nothing yet: it can't start." : "Nothing made yet")),
      el("span", { class: "grow" }),
      shownReads.length ? el("span", {}, el("b", {}, String(shownReads.filter(x => x.doc).length)), ` of ${shownReads.length} read`) : "",
      staleDocs ? el("span", { class: "ag-warn" }, `⚠ ${staleDocs} out of date`) : "",
      flipBtn("All documents ↻")),
    acts, slot);

  const back = el("div", { class: "ag-face ag-back" },
    el("div", { class: "ag-ch" }, el("div", {}, el("h3", { class: "ag-h2" }, s.label || SECTION_LABELS[s.key], el("small", {}, " · documents")),
      el("div", { class: "ag-word" }, "What it reads, and what it made")), el("span", { class: "grow" }), flipBtn("↻ Back")),
    shownReads.length ? [el("h4", { class: "ag-h4" }, "Reads"), el("div", { class: "ag-docs" }, shownReads.map(x => x.doc
      ? docRow(f, x.doc, { from: x.kind === "Ticket" ? "the feature's source" : (k => (k ? "from " + SECTION_LABELS[k] : ""))(SECTION_ORDER.find(k => sectionMakes(f, k, x.doc))) })
      : el("div", { class: "ag-missing" }, x.kind, " · not made yet")))] : "",
    el("h4", { class: "ag-h4" }, "Made"),
    docs.length ? el("div", { class: "ag-docs" }, docs.map(d => docRow(f, d))) : el("p", { class: "ag-dim" }, "Nothing made yet."));

  return el("section", { class: "sec-row " + s.state, id: "sec-" + s.key, "data-key": s.key, tabindex: "-1" },
    el("div", { class: "ag-flip" }, front, back));
}
// Whether section k made document d (its own documents list it).
const sectionMakes = (f, k, d) => ((sectionByKey(f, k) || {}).docs || []).some(x => x.file === d.file);

function ticketCard(f, d) {
  const readers = (DOC_READERS.Ticket || []).map(k => sectionByKey(f, k)).filter(Boolean);
  return el("section", { class: "ag-ticket", "data-key": "ticket", id: "ticket-card", hidden: true },
    el("div", { class: "ag-face ag-front solo" },
      el("div", { class: "ag-ch" }, el("span", { class: "ag-g big src", "aria-hidden": "true" }, "◆"),
        el("div", {}, el("h3", { class: "ag-h2" }, "Ticket"), el("div", { class: "ag-word" }, "Where the feature starts"))),
      el("div", { class: "ag-docs" }, docRow(f, d)),
      el("h4", { class: "ag-h4" }, "Read by"),
      el("div", { class: "ag-steps" }, readers.map(s => el("button", { type: "button", class: "ag-step " + (s.state === "done" ? "done" : s.state === "doing" ? "now" : ""),
        onclick: () => pickSection(s.key) }, SECTION_GLYPH[glyphState(s)], " ", s.label)))));
}

// ---------------------------------------------------------------- the Engineering home's board
// Below the box that starts a task (intake.js): everything that waits on the person across the features, what
// is running now, and the documents made last. Drawn from /api/features, as the Features page is.

function engineeringBoard() {
  const summary = el("span", { class: "ag-dim ag-hsum" });
  const inbox = el("section", { class: "ag-needs ag-inbox", "aria-label": "Needs you" }, el("div", { class: "ag-needs-glow" }),
    el("div", { class: "ag-needs-h" }, el("span", { class: "ag-needs-n" }, "…"), el("b", {}, "Needs you")), el("div", { class: "ag-needs-list" }));
  const running = el("section", { class: "ag-glass ag-side", id: "home-running" }, el("h3", { class: "ag-h3" }, "Running now"));
  const recent = el("section", { class: "ag-glass ag-side", id: "home-recent" }, el("h3", { class: "ag-h3" }, "Recently made"));
  const grid = el("div", { class: "ag-homegrid" }, inbox, el("div", { class: "ag-col" }, running, recent));
  const draw = data => {
    const feats = data.features || [];
    const waits = feats.map(f => ({ f, items: featureWaits(f) })).filter(x => x.items.length);
    const n = waits.reduce((a, x) => a + x.items.length, 0);
    const live = feats.flatMap(f => [f, ...(f.iterations || [])]).filter(f => f.live); // (an iteration's session runs as a feature's does)
    summary.textContent = `${feats.length} feature${feats.length === 1 ? "" : "s"} · ${live.length} live · ${n} waiting on you`;
    inbox.querySelector(".ag-needs-n").textContent = String(n);
    inbox.classList.toggle("calm", !n);
    inbox.querySelector(".ag-needs-list").replaceChildren(...(n ? waits.map(({ f, items }) => el("div", { class: "ag-ib" },
      el("a", { class: "ag-ib-f", href: featureHref(f.name) }, el("b", {}, f.name), el("span", {}, f.title || "")),
      items.map(it => el("div", { class: "ag-nrow", "data-label": it.tag || SECTION_LABELS[it.key] || "" }, el("span", { class: "ag-ntext" }, it.text),
        el("a", { class: "go-btn ag-go", href: it.href }, it.go))))) : [el("p", { class: "ag-dim" }, "Nothing waits on you across the features.")]));
    running.replaceChildren(el("h3", { class: "ag-h3" }, "Running now"), ...(live.length ? live.map(f => el("div", { class: "ag-run" }, el("i", { class: "ag-pulse" }),
      el("div", {}, el("b", {}, `${f.name} · ${f.live.name}`), el("span", { class: "ag-dim" }, f.title || "")),
      el("a", { class: "go-btn ag-go", href: "#workflows/" + encodeURIComponent(f.live.tag) }, "Open"))) : [el("p", { class: "ag-dim" }, "No workflow is running.")]));
    const docs = feats.flatMap(f => (f.recent || []).map(d => ({ f, d }))).sort((a, b) => b.d.updated - a.d.updated).slice(0, 6);
    recent.replaceChildren(el("h3", { class: "ag-h3" }, "Recently made"), docs.length
      ? el("div", { class: "ag-docs" }, docs.map(({ f, d }) => docRow({ name: f.name, folder: f.folder, sections: [], docList: [] }, d, { from: f.name })))
      : el("p", { class: "ag-dim" }, "No documents yet."));
  };
  let latest = homeData;
  const drawn = data => { latest = data; draw(data); };
  if (homeData) draw(homeData); // (the Features page's last answer, while this one is read)
  api("/api/features").then(drawn).catch(() => {});
  engBoardRedraw = () => { if (!inbox.isConnected) { engBoardRedraw = null; return; } if (latest) draw(latest); }; // (a question asked or answered: features.js's needsChanged)
  return { summary, grid };
}
