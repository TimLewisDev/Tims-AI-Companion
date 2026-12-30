// Tatty's pages: Features (the features in Tatty's root folder), one feature
// (where it stands in the workflow, its documents on the left, each readable in
// place) and the Toolbox (app.js's Status / Connections / Docs tabs).
// Uses app.js's $, el, api, markdown, cmdCell, say, loaded and loadStatus.
"use strict";

const pageEls = { modes: $("#page-modes"), hub: $("#page-hub"), mode: $("#page-mode"), home: $("#page-home"),
  feature: $("#page-feature"), toolbox: $("#page-toolbox"), settings: $("#page-settings"), shop: $("#page-shop"), jira: $("#page-jira"),
  designs: $("#page-designs"), design: $("#page-design"), documents: $("#page-documents"), document: $("#page-document"),
  brainstorms: $("#page-brainstorms"), brainstorm: $("#page-brainstorm"), tasks: $("#page-tasks"), taskboard: $("#page-taskboard"),
  whiteboards: $("#page-whiteboards"), whiteboard: $("#page-whiteboard"), diagram: $("#page-diagram"), worktrees: $("#page-worktrees"),
  qa: $("#page-qa"), qabug: $("#page-qabug"), qaplan: $("#page-qaplan"), mrs: $("#page-mrs") };
// A page of one mode's own: going to it switches to that mode, so a link never
// shows a mode's pages in another mode's colours. The rest belong to every mode.
const PAGE_MODE = { home: "engineering", feature: "engineering", diagram: "engineering", worktrees: "engineering", mrs: "engineering", jira: "production", tasks: "production", taskboard: "production",
  designs: "design", design: "design", documents: "design", document: "design", brainstorms: "design", brainstorm: "design", whiteboards: "design", whiteboard: "design", qa: "qa", qabug: "qa", qaplan: "qa" };
// name -> the last /api/feature answer. Whenever one is stored, the buttons that point at a feature's
// decisions are painted from it (paintDecisions).
const featureCache = new (class extends Map { set(k, v) { super.set(k, v); paintDecisions(v); return this; } })();

// A session's panel has a "Decisions Needed" button, hidden unless questions wait for the feature's person: the
// workflow is paused on them (the Decide page is where they are answered). It pulses like the way to a question.
// The one button for what waits on the person: decisions first, else a work unit's validation checks.
function waitingOn(f) {
  const d = (f && f.decide && f.decide.open) || 0, v = (f && f.validate && f.validate.open) || 0;
  if (d) return { n: d, label: "Decisions Needed", rail: "Decisions", sub: `${d} to decide`, href: featureDecideHref(f.name), page: "decide" };
  if (v) return { n: v, label: "Validation Needed", rail: "Validation", sub: `${v} to check`, href: featureValidateHref(f.name), page: "validate" };
  return null;
}
// The questions a feature's sessions have asked that nobody has answered yet (app.js's asks: each is drawn as a card in
// the feed and the session's tab, and leaves the map when answered). They are on the person as much as a decision is, but
// the server does not know of them, so everything that says what waits on the person adds them in here.
function asksFor(name) {
  if (!name) return [];
  const out = [];
  for (const [id, a] of asks) {
    const ev = a.ev;
    if (!ev || ev.feature !== name || answers.has(id)) continue;
    const session = (sessionInfo.get(ev.tag) || {}).name || ev.source || "A session";
    out.push({ id, tag: ev.tag || "", session, ts: ev.ts || 0,
      headline: questionHeadline(ev.questions[0] && ev.questions[0].question) || "a question",
      href: ev.link || (ev.tag ? "#workflows/" + encodeURIComponent(ev.tag) + "/ask/" + encodeURIComponent(id) : featureHref(name)) });
  }
  return out.sort((x, y) => x.ts - y.ts);
}
function paintDecideButton(btn, f) {
  const w = waitingOn(f);
  btn.hidden = !w;
  if (!w) return;
  btn.href = w.href;
  btn.textContent = `${w.label} (${w.n})`;
}
function paintDecisions(f) {
  if (!f || !f.name) return;
  for (const b of document.querySelectorAll(".live-decide[data-feature]")) if (b.dataset.feature === f.name) paintDecideButton(b, f);
}

// The spinner in the header while anything is being read behind a page already on screen: busy(promise) lights
// it until the promise settles (and hands the promise back). waitNode() is the big one in an empty frame.
let busyCount = 0;
function busy(promise) {
  const node = $("#busy");
  busyCount++;
  if (node) node.hidden = false;
  const done = () => { busyCount = Math.max(0, busyCount - 1); if (!busyCount && node) node.hidden = true; };
  promise.then(done, done);
  return promise;
}
const waitNode = () => spinnerWait("Loading");
let homeTimer = null;

// ------------------------------------------------------------- words

const SECTION_ORDER = ["explore", "debug", "plan", "breakdown", "build", "review", "merge"];
const SECTION_LABELS = { explore: "Explore", debug: "Debug", plan: "Plan", breakdown: "Task Breakdown", build: "Build", review: "Review", merge: "Merge" };
const SECTION_WORDS = { todo: "Not started", doing: "In progress", done: "Done", stale: "Done, possibly out of date", skipped: "Skipped", blocked: "Can't start yet" };
const NODE_STATE = { done: "done", doing: "now", todo: "todo", skipped: "skip", blocked: "todo" };
const sectionByKey = (f, key) => (f.sections || []).find(s => s.key === key) || null;
const sectionState = (f, key) => (sectionByKey(f, key) || {}).state || "";
const sectionWord = s => (s.state === "done" && (s.stale || []).length ? SECTION_WORDS.stale : SECTION_WORDS[s.state] || "");
// Merged: the Merge section is done, or was skipped on a feature whose build is done (a merge left out before sections existed).
const buildDone = f => sectionState(f, "build") === "done";
const featureMerged = f => { if (f && f.iteration) return !!f.iteration.parentMerged; const m = sectionByKey(f, "merge"); return !!m && (m.state === "done" || (m.state === "skipped" && sectionState(f, "build") === "done")); };

const EVENTS = {
  "explore.focus_confirmed": "Exploration focus confirmed", "explore.documented": "Familiarisation written",
  "plan.familiarisation_closed": "Familiarisation stage closed", "plan.requirements_closed": "Requirements closed",
  "plan.scope_closed": "Scope & Constraints closed", "plan.approach_closed": "Approach closed",
  "plan.design_closed": "Technical Design closed", "plan.whole_closed": "Whole-plan challenge closed",
  "plan.signed_off": "Plan signed off", "breakdown.written": "Task Breakdown written",
  "lite.brief_written": "Lite Brief written", "build.unit_validated": "validated",
  "build.complete": "Build complete", "debug.root_cause_confirmed": "Root cause confirmed",
  "debug.report_written": "Debug Report written", "merge.opened": "Request opened", "merge.merged": "Merged",
};

function ago(seconds) {
  const d = Date.now() / 1000 - seconds;
  if (d < 90) return "just now";
  if (d < 3600) return `${Math.round(d / 60)} min ago`;
  if (d < 86400) return `${Math.round(d / 3600)} h ago`;
  if (d < 86400 * 14) return `${Math.round(d / 86400)} days ago`;
  return new Date(seconds * 1000).toLocaleDateString();
}

const chip = (text, cls) => el("span", { class: "chip " + (cls || "") }, text);
const statusClass = s => {
  s = (s || "").toLowerCase();
  if (/done|closed|complete|validated/.test(s)) return "done";
  if (/progress|ready|pending|implemented|reopened/.test(s)) return "now";
  if (/blocked|failed/.test(s)) return "bad";
  if (/skipped|dropped/.test(s)) return "skip";
  return "todo";
};
// (Width set through the DOM: the page's CSP refuses inline style attributes.)
function bar(done, total, label) {
  if (!total) return "";
  const fill = el("span");
  fill.style.width = `${Math.round(100 * done / total)}%`;
  return el("div", { class: "bar", title: label || `${done} of ${total}` }, fill, el("em", {}, label || `${done} of ${total}`));
}

function copyable(text) {
  return el("span", { class: "copyable" }, el("code", {}, text),
    el("button", { type: "button", title: "Copy", onclick: e => { e.preventDefault(); e.stopPropagation(); navigator.clipboard.writeText(text); } }, "Copy"));
}

// A panel from the right edge over a dimmed page, for a short form ("New board"). build(msg)
// returns the form's node, msg being the line under it for errors. One at a time; it goes
// with Esc, ×, a click on the dimmed page, or a change of page. Not the board panel's classes
// (.tpanel, taskboard.js's, which the Jira and Tasks pages both use).
let sidePanelNodes = [];
function closeSidePanel() {
  for (const n of sidePanelNodes) n.remove();
  sidePanelNodes = [];
}
function openSidePanel(title, build) {
  closeSidePanel();
  const msg = el("p", { class: "home-note small" });
  const body = build(msg);
  const panel = el("aside", { class: "spanel", role: "dialog", "aria-label": title, tabindex: "-1" },
    el("div", { class: "spanel-head" }, el("strong", {}, title), el("span", { class: "spacer" }),
      el("button", { type: "button", title: "Close (Esc)", "aria-label": "Close", onclick: closeSidePanel }, "×")),
    body, msg);
  document.body.append(el("div", { class: "sshade", onclick: closeSidePanel }), panel);
  sidePanelNodes = [panel.previousSibling, panel];
  (panel.querySelector("input, textarea, select") || panel).focus();
}
document.addEventListener("keydown", e => { if (e.key === "Escape" && sidePanelNodes.length) { e.stopPropagation(); closeSidePanel(); } }, true);
window.addEventListener("hashchange", closeSidePanel);

// ------------------------------------------------------------- routing
// #modes · #mode · #home · #workflows/<session tag>[/ask/<question id>] · #chats/<chat id> (chat.js)
// · #feature/<name> · #feature/<name>/doc/<file> · #feature/<name>/whiteboard · #feature/<name>/notepad · #feature/<name>/code-diff (diff.js)
// · #feature/<name>/diagram[/plan|/review] · #diagram (the Project diagram; diagram.js)
// · #toolbox · #settings · #shop (shop.js) · #jira
// · #designs · #design/<name>[/card/<story id>] (stories.js) · #documents · #document/<name> (documents.js) · #whiteboards · #whiteboard/<name> (whiteboards.js)
// · #brainstorms · #brainstorm/<name>[/<section id, or overview>] (brainstorms.js)
// · #tasks · #tasks/<board>[/backlog|/completed][/task/<id>] (tasks.js)
// · #qa · #qa/bug/new · #qa/bug/<ID> · #qa/test/<feature>[/<A1>] (qa.js)

function parseRoute() {
  const parts = location.hash.replace(/^#/, "").split("/").map(p => { try { return decodeURIComponent(p); } catch { return p; } });
  if (parts[0] === "feature" && parts[1]) {
    const doc = parts[2] === "doc" ? parts[3] : null;
    return { page: "feature", name: parts[1], doc, at: doc && parts[4] === "at" ? parts[5] : null, board: parts[2] === "whiteboard", notepad: parts[2] === "notepad", diff: parts[2] === "code-diff", commit: parts[2] === "commit", mr: parts[2] === "merge-request", suggestions: parts[2] === "review", decide: parts[2] === "decide", validate: parts[2] === "validate",
      diagram: parts[2] === "diagram" ? (parts[3] === "plan" || parts[3] === "review" ? parts[3] : "any") : "" };
  }
  if (parts[0] === "diagram") return { page: "diagram" };
  if (parts[0] === "mrs") return { page: "mrs", key: parts[1] || "", tab: parts[2] || "" };
  if (parts[0] === "worktrees") return { page: "worktrees" };
  if (parts[0] === "workflows" && parts[1]) return { page: "home", tag: parts[1], ask: parts[2] === "ask" ? parts[3] || null : null };
  if (parts[0] === "chats" && parts[1]) return { page: "home", chat: parts[1] };
  if (parts[0] === "whiteboard" && parts[1]) return { page: "whiteboard", name: parts[1] };
  if (parts[0] === "whiteboards") return { page: "whiteboards" };
  if (parts[0] === "design" && parts[1]) return { page: "design", name: parts[1], card: parts[2] === "card" ? parts[3] : null };
  if (parts[0] === "designs") return { page: "designs" };
  if (parts[0] === "document" && parts[1]) return { page: "document", name: parts[1] };
  if (parts[0] === "documents") return { page: "documents" };
  if (parts[0] === "brainstorm" && parts[1]) return { page: "brainstorm", name: parts[1], section: parts[2] || "" };
  if (parts[0] === "brainstorms") return { page: "brainstorms" };
  if (parts[0] === "tasks" && parts[1]) {
    const view = parts[2] === "backlog" || parts[2] === "completed" ? parts[2] : "board";
    const at = view === "board" ? 2 : 3;
    return { page: "taskboard", name: parts[1], view, task: parts[at] === "task" ? parts[at + 1] || null : null };
  }
  if (parts[0] === "tasks") return { page: "tasks" };
  if (parts[0] === "qa" && parts[1] === "bug" && parts[2]) return { page: "qabug", id: parts[2] };
  if (parts[0] === "qa" && parts[1] === "test" && parts[2]) return { page: "qaplan", name: parts[2], area: parts[3] || null };
  if (parts[0] === "qa") return { page: "qa" };
  if (parts[0] === "toolbox") return { page: "toolbox" };
  if (parts[0] === "settings") return { page: "settings" };
  if (parts[0] === "shop") return { page: "shop" };
  if (parts[0] === "jira") return { page: "jira" };
  if (parts[0] === "modes") return { page: "modes" };
  if (parts[0] === "hub") return { page: "hub" };
  if (parts[0] === "home") return { page: "home" };
  // #mode, and nothing asked for: the mode's home page, or the landing page
  // when there is no mode yet to show one of.
  return { page: currentMode ? "mode" : "modes" };
}
// Whether the route is the list of features (not a workflow's or a chat's tab, which share its page).
const onFeatureList = () => { const r = parseRoute(); return r.page === "home" && !r.tag && !r.chat; };
// #feature/<name>[/doc/<file>[/at/<heading, or ^block>]], each part encoded
const featureHref = (name, doc, at) => "#feature/" + encodeURIComponent(name) +
  (doc ? "/doc/" + encodeURIComponent(doc) + (at ? "/at/" + encodeURIComponent(at) : "") : "");
const featureBoardHref = name => "#feature/" + encodeURIComponent(name) + "/whiteboard";
const featureNotepadHref = name => "#feature/" + encodeURIComponent(name) + "/notepad";
const featureValidateHref = name => "#feature/" + encodeURIComponent(name) + "/validate";
const featureDiffHref = name => "#feature/" + encodeURIComponent(name) + "/code-diff";
const featureDiagramHref = (name, kind) => "#feature/" + encodeURIComponent(name) + "/diagram" + (kind ? "/" + kind : "");

function showPage(which) {
  for (const [k, n] of Object.entries(pageEls)) n.classList.toggle("on", k === which);
  for (const a of document.querySelectorAll(".pnav a")) a.classList.toggle("on", a.dataset.page === ({ feature: "home", design: "designs", document: "documents", brainstorm: "brainstorms", taskboard: "tasks", whiteboard: "whiteboards", qabug: "qa", qaplan: "qa" }[which] || which));
  $("#settings-link").classList.toggle("on", which === "settings");
  const purse = $("#wallet-link");
  if (purse) purse.classList.toggle("on", which === "shop");
  renderNav();
  clearInterval(homeTimer);
}

let routeSeq = 0; // counts the routes taken: a page that was slow to read must not be drawn over one chosen after it

async function route() {
  if (companion && !document.body.classList.contains("expanded")) return; // the bubble shows the feed only
  const r = parseRoute();
  // The Hub waits for a project to be picked, and nothing else is shown until then.
  document.body.classList.toggle("hub-open", hubPending);
  if (hubPending && r.page !== "hub") { location.hash = "#hub"; return; }
  if (paneLeaveBlocked(r)) return; // (split.js: an unsaved edit in the documents pane)
  lastHash = location.hash;
  routeSeq++;
  // The page is drawn again: its live panels are gone (each draws its own).
  livePanels.clear();
  usageViews.clear();
  // A page of one mode's own is shown in that mode (modes.js).
  const owner = PAGE_MODE[r.page];
  if (owner && owner !== currentMode && installedModes.includes(owner)) applyMode(owner);
  // (A window opens on the mode's home page when there is one to open on:
  // parseRoute. The modes page stays reachable even with a single discipline
  // installed, because it is also where another one is added.)
  showPage(r.page);
  if (r.page === "modes") renderLanding(pageEls.modes);
  else if (r.page === "hub") {
    // A server started before an update serves the new pages but not a new script of theirs.
    if (typeof renderHub === "function") await renderHub(pageEls.hub);
    else pageEls.hub.replaceChildren(el("p", { class: "pad st missing" }, "The Hub didn't load: restart Tatty (tray menu → Close Tatty's window, then open it again)."));
  }
  else if (r.page === "mode") renderModeHome(pageEls.mode);
  else if (r.page === "home" && r.tag) await renderWorkflowTab(r.tag);
  else if (r.page === "home" && r.chat) await renderChatTab(r.chat); // chat.js
  else if (r.page === "home") {
    const before = homeDraw;
    await renderHome();
    // Only if this is still the page on show: a tab clicked while the list was loading has
    // already drawn itself, and a timer armed now would draw the list over it.
    if (homeDraw === before + 1 && onFeatureList()) {
      clearInterval(homeTimer);
      homeTimer = setInterval(() => { if (!document.hidden && onFeatureList()) renderHome(true); }, 30000);
    }
  } else if (r.page === "feature") await renderFeature(r.name, r.doc, r.at, r.board, r.commit, r.suggestions, r.diff, r.decide, r.validate, r.diagram, r.mr, r.notepad);
  else if (r.page === "diagram") {
    // A server started before an update serves the new pages but not a new script of theirs.
    if (typeof renderProjectDiagram === "function") renderProjectDiagram(pageEls.diagram);
    else pageEls.diagram.replaceChildren(el("p", { class: "pad st missing" }, "The diagram didn't load: restart Tatty (tray menu → Close Tatty's window, then open it again)."));
  }
  else if (r.page === "worktrees") {
    // A server started before an update serves the new pages but not a new script of theirs.
    if (typeof renderWorktrees === "function") await renderWorktrees(pageEls.worktrees);
    else pageEls.worktrees.replaceChildren(el("p", { class: "pad st missing" }, "The worktrees page didn't load: restart Tatty (tray menu → Close Tatty's window, then open it again)."));
  }
  else if (r.page === "settings") renderSettings(pageEls.settings);
  else if (r.page === "shop") {
    // A server started before an update serves the new pages but not a new script of theirs.
    if (typeof renderShop === "function") await renderShop(pageEls.shop);
    else pageEls.shop.replaceChildren(el("p", { class: "pad st missing" }, "The shop didn't load: restart Tatty (tray menu → Close Tatty's window, then open it again)."));
  }
  else if (r.page === "mrs") {
    if (typeof renderMrs === "function") await renderMrs(pageEls.mrs, r.key, r.tab);
    else pageEls.mrs.replaceChildren(el("p", { class: "pad st missing" }, "The Merge requests page didn't load: restart Tatty (tray menu → Close Tatty's window, then open it again)."));
  }
  else if (r.page === "jira") {
    // A server started before an update serves the new pages but not a new script of theirs.
    if (typeof renderJira === "function") renderJira(pageEls.jira);
    else pageEls.jira.replaceChildren(el("p", { class: "pad st missing" },
      "The Jira board didn't load: the Tatty server running is older than this page. Restart Tatty (tray menu → Close Tatty's window, then open it again)."));
  }
  else if (r.page === "tasks" || r.page === "taskboard") {
    // A server started before an update serves the new pages but not a new script of theirs.
    if (typeof renderTasks !== "function") pageEls[r.page].replaceChildren(el("p", { class: "pad st missing" },
      "The task boards didn't load: the Tatty server running is older than this page. Restart Tatty (tray menu → Close Tatty's window, then open it again)."));
    else if (r.page === "tasks") await renderTasks(pageEls.tasks);
    else await renderTaskBoard(pageEls.taskboard, r.name, r.view, r.task);
  }
  else if (r.page === "qa" || r.page === "qabug" || r.page === "qaplan") {
    // A server started before an update serves the new pages but not a new script of theirs.
    if (typeof renderQa !== "function") pageEls[r.page].replaceChildren(el("p", { class: "pad st missing" },
      "QA mode didn't load: the Tatty server running is older than this page. Restart Tatty (tray menu → Close Tatty's window, then open it again)."));
    else if (r.page === "qa") await renderQa(pageEls.qa);
    else if (r.page === "qabug") await renderQaBug(pageEls.qabug, r.id);
    else await renderQaPlan(pageEls.qaplan, r.name, r.area);
  }
  else if (r.page === "designs") await renderDesigns(pageEls.designs);
  else if (r.page === "design") await renderBoard(pageEls.design, r.name, r.card);
  else if (r.page === "documents" || r.page === "document") {
    if (typeof renderDocuments !== "function") pageEls[r.page].replaceChildren(el("p", { class: "st missing pad" },
      "Documents didn't load: the Tatty server running is older than this page. Restart Tatty (tray menu → Close Tatty's window, then open it again)."));
    else if (r.page === "documents") await renderDocuments(pageEls.documents);
    else await renderDocument(pageEls.document, r.name);
  }
  else if (r.page === "brainstorms" || r.page === "brainstorm") {
    if (typeof renderBrainstorms !== "function") pageEls[r.page].replaceChildren(el("p", { class: "st missing pad" },
      "Brainstorm didn't load: the Tatty server running is older than this page. Restart Tatty (tray menu → Close Tatty's window, then open it again)."));
    else if (r.page === "brainstorms") await renderBrainstorms(pageEls.brainstorms);
    else await renderBrainstorm(pageEls.brainstorm, r.name, r.section);
  }
  else if (r.page === "whiteboards") await renderWhiteboards(pageEls.whiteboards);
  else if (r.page === "whiteboard") await renderWhiteboard(pageEls.whiteboard, r.name);
  else if (!loaded.has("status")) { loaded.add("status"); loadStatus(); }
}

// The top bar's radio (modes.js): the mode changes, and a page of another
// mode's own -- or the landing page, where picking a mode means going into it --
// gives way to the new mode's home page. The shop is no mode's page, but a place visited
// from outside them all: choosing a mode there, even the one it was entered from, leaves it
// for that mode's home page.
function switchMode(id) {
  const r = parseRoute();
  if (id === currentMode && r.page !== "shop") return;
  applyMode(id);
  const owner = PAGE_MODE[r.page];
  if (r.page === "modes" || r.page === "shop" || (owner && owner !== id)) {
    if (location.hash === "#mode") route(); else location.hash = "#mode";
    return;
  }
  route();
}

window.addEventListener("hashchange", route);
document.addEventListener("tt-expanded", route);

// A document link ([[Doc#Heading]], [[Doc#^block]], [[#Heading]], Doc.md#part)
// opens the document in place, at that heading or block. The document is found
// as Obsidian finds it: by name, in this feature, else in another feature under
// Tatty's root (the server looks). On a workflow (or chat) tab it opens in the documents
// split beside it (split.js), in a document there it stays in the pane;
// elsewhere outside a feature page a link does nothing. (Right-clicking a link
// offers the other ways to open it: split.js's link menu.)
document.addEventListener("click", async e => {
  const a = e.target.closest("a.doclink");
  if (!a) return;
  e.preventDefault();
  const got = await linkTarget(a);
  if (!got) return;
  if (got.missing) { a.classList.add("missing"); a.title = `No document called “${a.dataset.doc || ""}” under Tatty's root`; return; }
  openItem(got.name, got.file, got.at); // (ids.js: the split on a workflow tab, else the document's page)
});

// Where a document link points: { name, file, at } (name: the feature the document
// is in), { missing: true } when nothing is called that, or null when the link is
// somewhere with no feature to look in (the document-link rules above).
async function linkTarget(a) {
  const at = a.dataset.at || "";
  if (a.dataset.feature && a.dataset.file) return { name: a.dataset.feature, file: a.dataset.file, at }; // a planning ID's link names its item
  const r = parseRoute();
  let feature = "", fallback = null;
  if (a.closest(".dpane")) {
    const t = paneActiveTab();
    if (t) { feature = t.feature; fallback = t.file || null; } // (a chat's tab has its feature, and no file)
  } else if (r.tag) {
    const s = sessionInfo.get(r.tag);
    if (s) feature = s.feature;
  } else if (r.chat) {
    feature = (chatList.get(r.chat) || {}).feature || ""; // chat.js
  } else if (r.page === "feature" && (featureCache.get(r.name) || r.decide)) { feature = r.name; fallback = r.doc; } // (the Decide page drops its cache entry when it sends: featureOf reads it again)
  if (!feature) return null;
  let f;
  try { f = await featureOf(feature); } catch { return null; }
  const got = await resolveDoc(f, a.dataset.doc || "", fallback);
  return got ? { ...got, at } : { missing: true };
}

// A feature as /api/feature gives it, kept for the session.
async function featureOf(name) {
  let f = featureCache.get(name);
  if (!f) { f = await api("/api/feature?name=" + encodeURIComponent(name)); featureCache.set(name, f); }
  return f;
}

// The document a link names, as { name, file } (name: the feature it is in), or null.
// No name (a [[#Heading]] link) is the document the link is in, `fallback`.
async function resolveDoc(f, want, fallback) {
  if (!want) return fallback ? { name: f.name, file: fallback } : null;
  const hit = [...f.docList, ...f.notes].find(d => d.file.replace(/\.md$/i, "").split("/").pop().toLowerCase() === want.toLowerCase());
  if (hit) return { name: f.name, file: hit.file };
  try { const got = await api(`/api/resolve?name=${encodeURIComponent(f.name)}&target=${encodeURIComponent(want)}`); return got.file ? { name: got.name, file: got.file } : null; } catch { return null; }
}

// The heading, block or planning ID's item a link points at, inside a rendered
// document. A block id that isn't there yet (a document written before block ids)
// is still found by its ID (ids.js's findId).
const norm = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function findTarget(main, at) {
  if (!at) return null;
  if (at.startsWith("^")) {
    const id = at.slice(1).toUpperCase();
    return main.querySelector(`[data-block="${CSS.escape(at.slice(1))}"]`) || (isId(id) ? findId(main, id) : null);
  }
  const hit = isId(at) && findId(main, at);
  if (hit) return hit;
  const want = norm(at.split("#").pop());
  const heads = [...main.querySelectorAll(".md h1, .md h2, .md h3, .md h4, .md h5, .md h6")];
  return heads.find(h => norm(h.textContent) === want) || heads.find(h => (norm(h.textContent) + " ").startsWith(want + " ")) || null;
}

function goToTarget(main, at) {
  // a document drawn by its viewer lands on its own items (dv-page.js)
  const dv = main.querySelector(".dv-wrap");
  if (dv && dv.dvLand && dv.dvLand(at)) return;
  const hit = findTarget(main, at);
  const head = main.querySelector(".doc-head");
  const miss = head && head.querySelector(".at-missing");
  if (miss) miss.remove();
  if (!at) { main.scrollTop = 0; return; }
  if (!hit) {
    if (head) head.append(el("span", { class: "at-missing small st missing" }, `“${at}” isn't in this document; showing it from the top.`));
    main.scrollTop = 0;
    return;
  }
  // a section that is folded up (a <details>) opens to show it
  for (let d = hit.closest("details"); d; d = d.parentElement && d.parentElement.closest("details")) d.open = true;
  hit.scrollIntoView({ block: "start" });
  for (const n of main.querySelectorAll(".target-flash")) n.classList.remove("target-flash");
  void hit.offsetWidth; // restart the highlight
  hit.classList.add("target-flash");
  hit.addEventListener("animationend", () => hit.classList.remove("target-flash"), { once: true });
}

// ------------------------------------------------------------- home

let homeDraw = 0; // counts the draws of the Features page (the list and each workflow tab), so a slow one can't land on a newer
// The last /api/features answer. The list takes a while to read (a script runs for each feature), so a
// page that has been shown before is drawn from it at once and drawn again only if the answer differs.
let homeData = null, homeJson = "";

async function renderHome(quiet) {
  const box = pageEls.home;
  const mine = ++homeDraw;
  const put = (...nodes) => box.replaceChildren(workflowTabs(""), ...nodes);
  // data null: the page's frame (title, buttons) with no list yet; the list goes in when it is read
  const drawList = data => {
    const r = data && data.root;
    const live = data ? data.features.filter(featureGoing) : []; // (as the Live filter counts: pinned ones too)
    const n = data ? data.features.length : 0;
    const waiting = data ? data.features.filter(f => featureWaits(f).length).length : 0;
    const head = el("div", { class: "fhead" },
      el("div", { class: "fhead-title" }, el("h2", { class: "ag-h1" }, "Features"),
        data ? el("div", { class: "fhead-sub ag-fstats" },
          el("div", {}, el("b", {}, String(n)), el("small", {}, `feature${n === 1 ? "" : "s"}`)),
          el("div", {}, el("b", {}, String(live.length)), el("small", {}, "live")),
          el("div", { class: waiting ? "warn" : "" }, el("b", {}, String(waiting)), el("small", {}, "need you"))) : "",
        data ? el("div", { class: "fhead-root dim small" }, "Root: ", copyable(r.root),
          el("button", { type: "button", class: "primary", title: "Pick another project, or make a new one", onclick: () => { location.hash = "#hub"; } }, "Switch project…")) : ""),
      el("div", { class: "fhead-actions" },
        el("button", { type: "button", class: "primary", onclick: () => newFeatureForm.toggle() }, "New feature…"),
        el("button", { type: "button", onclick: () => renderHome() }, "Refresh")),
      homeNote);
    // the page in glass (overview.css), as the feature's Overview is
    const glass = (...nodes) => put(el("div", { class: "ag ag-feat" }, el("div", { class: "ag-page" }, ...nodes)));
    if (!data) { glass(head, el("div", { class: "fsec-wait", "aria-busy": "true" }, waitNode())); return; }
    newFeatureForm.next = data.nextId || ""; // the ID New feature… would give
    // Tatty only reads the workflow: without the TT toolbox there's nothing to show of it.
    const missing = data.toolbox ? "" : el("div", { class: "card toolbox-missing" },
      el("strong", {}, "Tatty can't find the TT toolbox. "),
      "Tatty shows the toolbox's workflow, so install the toolbox (its core and engineering plugins) and Tatty will show where each feature stands. ",
      el("span", { class: "dim" }, "For development, set TATTY_TOOLBOX to a Tims-AI-Toolbox checkout."));
    const form = newFeatureForm.node();
    if (!data.features.length) {
      glass(missing, head, form, el("div", { class: "card empty-state" },
        el("p", {}, "No features yet. ", el("strong", {}, "New feature…"), " makes one here and starts it with the workflow."),
        el("p", { class: "dim small" }, "Or make a folder in the features folder yourself.")), archivedSection(data.archived));
      return;
    }
    glass(missing, head, form, featureTable(data.features), archivedSection(data.archived)); // archive.js
  };
  if (!quiet) drawList(homeData);
  let data;
  try { data = await busy(api("/api/features")); } catch (e) { if (mine === homeDraw && onFeatureList()) put(el("p", { class: "st missing pad" }, String(e))); return; }
  if (mine !== homeDraw || !onFeatureList()) return; // (the person has moved on: a tab, a chat or another page)
  if (!data.root.isSet || !data.root.exists) { homeData = null; homeJson = ""; location.hash = "#hub"; return; } // no project open yet: the Hub is where one is picked
  const json = JSON.stringify(data);
  const drawn = !quiet && json === homeJson; // (what is on screen is already this answer)
  homeData = data; homeJson = json;
  if (!drawn) drawList(data);
}

// ------------------------------------------------------------- workflow tabs
// Every session Start opened has a tab along the top of the Features page, next
// to the list of features: the session's live panel (#workflows/<tag>). Each is
// a Claude session of its own, so several workflows can run at once. Closing a
// tab stops its session (the server ends that claude) and it is not shown again.
// After them come the chats that aren't in the documents pane (#chats/<id>,
// chat.js), and the "+" that opens a new one.

const tabList = new Map();  // tag -> the session, for each open tab
let tabsNode = null;        // the strip: one element, moved into whichever page shows it
let tabsActive = "";        // the tab on screen ("" for the list of features, "chat:<id>" for a chat)
let tabsLoad = null;        // the timer that asks the server for the tabs, once for a burst of events

function workflowTabs(active, reload = true) {
  tabsActive = active;
  if (!tabsNode) tabsNode = el("nav", { class: "wtabs", "aria-label": "Workflows" });
  drawTabs();
  if (reload) loadTabs();
  return tabsNode;
}

// A link to the hash already showing fires no hashchange, so it would do nothing even when
// the page on screen isn't that tab's: draw the route again instead.
const redrawIfHere = e => { if (location.hash === new URL(e.currentTarget.href).hash) route(); };

function drawTabs() {
  if (!tabsNode) return;
  tabsNode.replaceChildren(
    el("a", { class: "wtab features" + (tabsActive ? "" : " on"), href: "#home", onclick: redrawIfHere }, "Features"),
    ...[...tabList.values()].map(s => {
      const info = sessionInfo.get(s.tag) || s;
      const [text, cls, mode] = sessionStatus(info, sessionEvents.get(s.tag) || []);
      return el("span", { class: "wtab" + (s.tag === tabsActive ? " on" : ""), "data-tag": s.tag, ...closeOnMiddle(() => closeTab(s.tag)) },
        el("a", { href: "#workflows/" + encodeURIComponent(s.tag), title: `${info.feature}: ${text}`, onclick: redrawIfHere },
          el("span", { class: "wdot " + cls + " m-" + mode }), info.name),
        el("button", { type: "button", class: "x", title: LIVE.has(info.status) ? "Stop this workflow and close the tab" : "Close the tab",
          "aria-label": "Close " + info.name, onclick: () => closeTab(s.tag) }, "×"));
    }),
    ...[...chatList.values()].filter(c => !paneTabs.some(t => t.key === "chat/" + c.id) || tabsActive === "chat:" + c.id).map(c =>
      el("span", { class: "wtab chat" + (tabsActive === "chat:" + c.id ? " on" : ""), "data-chat": c.id, ...closeOnMiddle(() => closeChatTab(c.id)) },
        el("a", { href: "#chats/" + encodeURIComponent(c.id), title: `${c.kind === "side" ? "Side chat" : "Chat"} in ${c.project}`, onclick: redrawIfHere },
          el("span", { class: "chat-mark", "aria-hidden": "true" }, "💬"), c.title || "Chat"),
        el("button", { type: "button", class: "x", title: "Close this chat", "aria-label": "Close " + (c.title || "the chat"),
          onclick: () => closeChatTab(c.id) }, "×"))),
    el("button", { type: "button", class: "wtab-add", title: "New chat", "aria-label": "New chat", onclick: () => newChat("strip") }, "+"));
  // Right-clicking a workflow's tab, or a chat's: the ways to use it (split.js's setContextMenu)
  for (const n of tabsNode.querySelectorAll(".wtab[data-tag]")) setContextMenu(n, () => {
    const tag = n.dataset.tag, info = sessionInfo.get(tag) || tabList.get(tag);
    if (!info) return null;
    return { label: "Ways to use this workflow", heading: info.name, items: [
      { label: "Open", ok: true, title: "Go to the workflow", run: () => { location.hash = "#workflows/" + encodeURIComponent(tag); } },
      { label: "Go to its feature", ok: !!info.feature, why: "It has no feature", title: info.feature || "", run: () => { location.hash = featureHref(info.feature); } },
      { label: LIVE.has(info.status) ? "Stop and close" : "Close tab", ok: true, danger: LIVE.has(info.status),
        title: LIVE.has(info.status) ? "Ends its Claude session" : "Close the tab", run: () => closeTab(tag) }] };
  });
  for (const n of tabsNode.querySelectorAll(".wtab[data-chat]")) setContextMenu(n, () => {
    const id = n.dataset.chat, c = chatList.get(id);
    return { label: "Ways to use this chat", heading: (c && c.title) || "Chat", items: [
      { label: "Open", ok: true, title: "Go to the chat", run: () => { location.hash = "#chats/" + encodeURIComponent(id); } },
      { label: "Close chat", ok: true, title: "Close the tab", run: () => closeChatTab(id) }] };
  });
}

async function loadTabs() {
  try {
    const [list] = await Promise.all([api("/api/sessions"), loadChats()]); // (chat.js)
    tabList.clear();
    for (const s of list) { tabList.set(s.tag, s); sessionInfo.set(s.tag, s); }
  } catch { /* the badge says so */ }
  drawTabs();
}

async function closeChatTab(id) {
  if (!(await closeChat(id))) return; // chat.js
  dropChatFromPane(id); // split.js
  if (tabsActive === "chat:" + id) location.hash = "#home";
  else drawTabs();
}
function loadTabsSoon() {
  clearTimeout(tabsLoad);
  tabsLoad = setTimeout(loadTabs, 250);
}

async function closeTab(tag) {
  const info = sessionInfo.get(tag) || tabList.get(tag);
  if (info && LIVE.has(info.status) && !confirm(`Stop ${info.name}? Its Claude session is ended, and anything it is in the middle of is lost.`)) return;
  try {
    const r = await api("/api/session/stop", { tag });
    if (r.said) alert(r.said);
  } catch (e) { alert(e.message || e); return; }
  tabList.delete(tag);
  if (tabsActive === tag) location.hash = "#home";
  else drawTabs();
}

async function renderWorkflowTab(tag) {
  const box = pageEls.home;
  tabsActive = tag;
  const mine = ++homeDraw;
  // A tab the page already knows is drawn at once, and the strip is read again behind it.
  if (tabList.has(tag)) busy(loadTabs());
  else { await busy(loadTabs()); if (mine !== homeDraw) return; }
  const s = tabList.get(tag);
  if (!s) {
    box.replaceChildren(workflowTabs(tag, false), el("div", { class: "pad" },
      el("p", { class: "dim" }, "That session isn't here any more: Tatty was restarted, or its tab was closed."),
      el("a", { href: "#home" }, "Back to the features")));
    return;
  }
  const info = sessionInfo.get(tag) || s;
  // The documents rail is the slow part (the feature is read by scripts): it is drawn from what is known, or
  // as its frame alone, and filled in (refreshRail) once the feature has been read.
  let rail = "";
  if (info.feature) {
    const known = featureCache.get(info.feature);
    rail = documentsRail(known ? featureNav(known, null, false, { side: true })
      : el("nav", { class: "fnav" }, el("a", { class: "fnav-back small", href: "#home" }, "← Features"), el("h3", {}, info.feature, " ", makeSpinner({ size: "sm", delay: 0 }).node)), info.feature);
  }
  const ended = info.status === "ended";
  const panel = sessionPanel({ name: info.feature }, info, () => { location.hash = featureHref(info.feature); }, ended, "Overview");
  const w = usageWidget(info.usage);
  usageViews.set(tag, { tag, update: w.update });
  // What waits on the person (the Overview's Needs-you banner), above the session: a break, a question, decisions. It is
  // filled from the feature when it is known, and again whenever the feature is read (refreshRail) or something changes.
  const needs = el("div", { class: "ag wf-needs", id: "session-needs", "data-feature": info.feature || "" });
  box.replaceChildren(el("div", { class: "wf-layout" }, rail, splitLayout([workflowTabs(tag, false), el("div", { class: "wf-body" }, needs, panel, w.node)])));
  if (info.feature && featureCache.get(info.feature)) paintSessionNeeds(featureCache.get(info.feature));
  markRail();
  clearInterval(homeTimer);
  homeTimer = setInterval(refreshRail, 20000);
  if (info.feature) refreshRail();
  const r = parseRoute();
  if (r.tag === tag && r.ask) focusAsk(r.ask);
}

// Bring a question's card into view on its workflow tab and flash it, so the eye
// lands on what was asked. (Also called by the toast's Go when the route is already
// that tab, since the hash then doesn't change.) An answered question has no card
// to find: the tab simply stays as it is.
function focusAsk(id) {
  // (The same question is also in the feed; the tab's card is the one to land on.)
  const a = asks.get(id), live = a && a.nodes.filter(n => n.isConnected);
  const node = live && (live.find(n => n.closest(".live-questions")) || live[0]);
  if (!node) return;
  node.scrollIntoView({ block: "center" });
  node.classList.remove("nudge");
  void node.offsetWidth; // so a second Go restarts the flash
  node.classList.add("nudge");
  setTimeout(() => node.classList.remove("nudge"), 2600);
}

// The Features page's list: a row per feature (live ones first), a glyph per section (overview.js's), what
// waits on the person, how many of its needed sections are done, its session, documents and age. Filter chips
// and a search box narrow it; both are kept while the page is redrawn.
let featureFilter = "all", featureSearch = "";
// Live: a session runs on it or one of its iterations, or it is pinned (it stays on the taskbar perch and in this list until unpinned)
const featureGoing = f => !!f.live || !!f.pinned || (f.iterations || []).some(k => k.live);
const FEATURE_FILTERS = [
  ["all", "All", () => true],
  ["live", "Live", featureGoing],
  ["needs", "Needs you", f => featureWaits(f).length > 0],
  ["blocked", "Waiting on a section", f => (f.sections || []).some(s => s.state === "blocked" && s.supplies)],
  ["stale", "Out of date", f => (f.sections || []).some(s => (s.stale || []).length)],
];
const TABLE_COLS = [["explore", "Ex"], ["debug", "Db"], ["plan", "Pl"], ["breakdown", "Bd"], ["build", "Bu"], ["review", "Rv"], ["merge", "Mg"]];

function featureTable(features) {
  const ordered = [...features.filter(featureGoing), ...features.filter(f => !featureGoing(f))];
  const chips = el("div", { class: "ag-filters", role: "toolbar", "aria-label": "Show" });
  const tbody = el("tbody");
  const search = el("input", { type: "search", class: "ag-search", id: "feature-search", placeholder: "Filter by ID or title", "aria-label": "Filter by ID or title" });
  search.value = featureSearch;
  const empty = el("p", { class: "ag-dim ag-fempty", hidden: true }, "No feature matches.");
  const paint = () => {
    if (!FEATURE_FILTERS.some(([k]) => k === featureFilter)) featureFilter = "all";
    chips.replaceChildren(...FEATURE_FILTERS.map(([k, label, test]) => el("button", { type: "button", class: "ag-fchip" + (featureFilter === k ? " on" : ""), "data-filter": k,
      "aria-pressed": featureFilter === k ? "true" : "false", onclick: () => { featureFilter = k; paint(); } }, label, el("span", {}, String(features.filter(test).length)))));
    const test = FEATURE_FILTERS.find(([k]) => k === featureFilter)[2];
    const words = featureSearch.trim().toLowerCase();
    const said = f => [f, ...(f.iterations || [])].map(x => `${x.name} ${x.title || ""}`).join(" ").toLowerCase();
    const shown = ordered.filter(test).filter(f => !words || said(f).includes(words));
    // a feature's iterations go under its row (iterations.js)
    tbody.replaceChildren(...shown.flatMap(f => [featureRow(f), ...(f.iterations || []).map(iterationRow)]));
    empty.hidden = !!shown.length;
  };
  search.addEventListener("input", () => { featureSearch = search.value; paint(); });
  paint();
  return el("section", { class: "ag-ftable", id: "feature-table" },
    el("div", { class: "ag-fbar" }, chips, el("span", { class: "grow" }), search),
    el("div", { class: "ag-glass ag-tablewrap" }, el("table", { class: "ag-table" },
      el("thead", {}, el("tr", {}, el("th", {}, "Feature"), TABLE_COLS.map(([k, a]) => el("th", { class: "ag-gc", title: SECTION_LABELS[k] }, a)),
        el("th", {}, "Sections"), el("th", {}, "Needs you"), el("th", {}, "Session"), el("th", { class: "ag-num-c" }, "Docs"), el("th", {}, "Updated"))), tbody)),
    empty);
}

function featureRow(f) {
  const needed = (f.sections || []).filter(s => s.state !== "skipped");
  const done = needed.filter(s => s.state === "done").length;
  const waits = featureWaits(f).length;
  const next = sectionByKey(f, f.suggested);
  const meter = el("span", { class: "ag-meter" }), fill = el("i");
  fill.style.transform = `scaleX(${needed.length ? done / needed.length : 0})`; // (through the DOM: the CSP refuses inline styles)
  meter.append(fill);
  const href = featureHref(f.name);
  const kids = f.iterations || [];
  const live = f.live || (kids.find(k => k.live) || {}).live; // (an iteration's session counts as the feature's)
  const kidsLive = kids.filter(k => k.live).length;
  const count = kids.length ? el("span", { class: "it-count", title: "Its iterations are the rows under it" },
    `${kids.length} iteration${kids.length === 1 ? "" : "s"}`, kidsLive ? el("span", { class: "it-count-live" }, ` · ${kidsLive} live`) : "") : "";
  const row = el("tr", { class: "ag-frow" + (live ? " live" : "") + (kids.length ? " it-parent" : ""), "data-name": f.name },
    el("td", {}, el("a", { class: "ag-fname", href }, el("b", {}, f.name), f.pinned ? el("i", { class: "ag-pin", title: "Pinned: it stays on the taskbar perch and in Live until unpinned", "aria-label": "Pinned" }, "📌") : "", el("span", {}, f.title || "")),
      next || count ? el("div", { class: "ag-fnext" }, next ? "Next: " + (SECTION_LABELS[next.key] || next.key) : "", next && count ? " · " : "", count) : ""),
    TABLE_COLS.map(([k]) => {
      const s = sectionByKey(f, k);
      const none = !s || (k === "debug" && s.state === "todo");
      return el("td", { class: "ag-gc", title: none ? "" : `${SECTION_LABELS[k]}: ${sectionWord(s)}` },
        none ? el("span", { class: "ag-g none", "aria-hidden": "true" }, "·") : sectionGlyph(s));
    }),
    el("td", {}, el("div", { class: "ag-mini" }, el("b", {}, `${done}/${needed.length}`), meter)),
    el("td", {}, waits ? el("span", { class: "ag-tag warn" }, `${waits} need${waits === 1 ? "s" : ""} you`) : ""),
    el("td", {}, live ? el("span", { class: "ag-livechip sm", title: live.name }, el("i", { class: "ag-pulse" }), live.name) : ""),
    el("td", { class: "ag-dim ag-num-c" }, String(f.docs)),
    el("td", { class: "ag-dim" }, ago(f.updated)));
  // the whole row opens the feature (its link is the one keyboard stop)
  row.addEventListener("click", e => { if (!e.target.closest("a")) location.hash = href; });
  return setContextMenu(row, () => featureRowMenu(f, href)); // split.js
}

// Right-clicking a feature in the table.
function featureRowMenu(f, href) {
  const merged = typeof featureMerged === "function" && featureMerged(f);
  const next = sectionByKey(f, f.suggested);
  const items = [{ label: "Open", ok: true, title: "Go to the feature's Overview", run: () => { location.hash = href; } }];
  if (f.live && f.live.tag) items.push({ label: "Go to its session", ok: true, title: f.live.name, run: () => { location.hash = "#workflows/" + encodeURIComponent(f.live.tag); } });
  if (next && !merged) items.push({ label: `Start ${SECTION_LABELS[next.key] || next.key}`, ok: !!next.canStart && !f.live, why: f.live ? "A session is running" : next.missing || "It can't start now",
    title: "Opens the feature with that section's Start panel", run: () => {
      location.hash = href;
      let tries = 0; // overview.js's startFromOverview, once the feature's page has drawn its Start button
      const wait = setInterval(() => {
        if (document.getElementById("start-" + next.key)) { clearInterval(wait); startFromOverview(next.key); }
        else if (++tries > 25) clearInterval(wait);
      }, 200);
    } });
  if (!f.iteration) items.push({ label: f.pinned ? "Unpin" : "Pin", ok: true,
    title: f.pinned ? "Let it leave the taskbar perch and Live 30 minutes after its last session" : "Keep it on the taskbar perch and in Live until it is unpinned",
    run: () => pinFeature(f, !f.pinned) });
  items.push({ label: "Copy ID", ok: true, title: f.name, run: () => navigator.clipboard.writeText(f.name) });
  items.push({ label: "Copy folder path", ok: !!f.folder, why: "The folder isn't known", title: f.folder || "", run: () => navigator.clipboard.writeText(f.folder) });
  if (!f.iteration) items.push({ label: "Archive", ok: !f.live, why: "A session is running", title: "Move it to Archived. Restore brings it back.", run: () => archiveFeature(f) }); // archive.js (an iteration goes with its feature)
  return { items, label: "Ways to use this feature", heading: f.name };
}

// Pin a feature, or unpin it (server.py's "the taskbar perch"): the list is drawn again from the answer kept.
async function pinFeature(f, on) {
  try { await api("/api/pin", { feature: f.name, on }); } catch (e) { note("Couldn't " + (on ? "pin" : "unpin") + " " + f.name + ": " + e.message, true); return; }
  f.pinned = on;
  if (parseRoute().page === "home") renderHome(true);
}

// ------------------------------------------------------------- a new feature
// New feature… makes <root>/features/<ID> and opens its page, where Start Workflow
// and Start Workflow Lite are the two ways to begin it. The ID is the next number under
// the project's short name (TAT-0001, set on the Hub); what is typed is the feature's title.

const newFeatureForm = (() => {
  let shown = false, node = null;
  const form = {
    next: "",
    node: () => (shown ? draw() : ""),
    toggle() { shown = !shown; if (shown) { const head = document.querySelector("#page-home .fhead"); if (head) head.after(draw()); } else if (node) node.remove(); },
  };
  const draw = () => {
    const input = el("input", { placeholder: "what the feature is, e.g. Settings page", "aria-label": "Feature title" });
    const msg = el("span", { class: "small st missing" });
    node = el("form", { class: "card new-feature", onsubmit: async e => {
      e.preventDefault();
      try {
        const r = await api("/api/new-feature", { title: input.value });
        shown = false;
        featureCache.delete(r.name);
        location.hash = featureHref(r.name);
      } catch (err) { msg.textContent = String(err.message || err); }
    } },
      el("strong", {}, "New feature", form.next ? el("span", { class: "dim", id: "new-feature-id" }, " " + form.next) : ""),
      el("div", { class: "row" }, input, el("button", { type: "submit", class: "primary" }, "Create"),
        el("button", { type: "button", onclick: () => { shown = false; node.remove(); } }, "Cancel")),
      el("p", { class: "dim small" }, `Makes a folder ${form.next ? `named ${form.next} ` : ""}for it in Tatty's features folder, with what you type as its title. `,
        "The number comes from the project's short name, which you can change on the Hub. Then Start Workflow or Start Workflow Lite begins it."),
      msg);
    setTimeout(() => input.focus(), 0);
    return node;
  };
  return form;
})();

// ------------------------------------------------------------- the root folder
// Chosen in Windows' own folder dialog: the companion opens it itself (and
// answers "picked:<folder>"); in a browser the server opens it. Typing a path is
// only offered where there is no dialog (not Windows).

const homeNote = el("p", { class: "home-note small" });
const note = (text, bad) => { homeNote.textContent = text; homeNote.className = "home-note small " + (bad ? "st missing" : "ok"); };

async function useRoot(path) {
  try {
    const r = await api("/api/root", { path, create: true });
    note(`Tatty's root is now ${r.root}. Features live in ${r.features}.`);
    homeData = null; homeJson = ""; featureCache.clear(); // (another root's features are not these)
    if (parseRoute().page !== "home") location.hash = "#home";
    else renderHome();
  } catch (e) { note(String(e.message || e), true); renderHome(true); }
}

// pickFolder: Windows' folder dialog, from the companion or the server; resolves
// the chosen folder, or null when cancelled (or there is no dialog).
let pendingPick = null;
async function pickFolder(title, start) {
  if (host) return new Promise(resolve => { pendingPick = resolve; tell("pick-folder", JSON.stringify({ title, start: start || "" })); });
  const got = await api("/api/pick-folder", { title, start: start || "" });
  return got.path || null;
}

async function pickRoot(r) {
  note("Choose a folder in the dialog…");
  try {
    const path = await pickFolder("Choose Tatty's root folder", r && r.isSet ? r.root : "");
    if (path) useRoot(path); else note("No folder chosen; the root is unchanged.");
  } catch (e) { note(String(e.message || e), true); }
}

if (host) host.addEventListener("message", m => {
  if (typeof m.data !== "string" || !m.data.startsWith("picked:")) return;
  const path = m.data.slice(7) || null;
  if (pendingPick) { const p = pendingPick; pendingPick = null; p(path); }
  else if (path) useRoot(path); // the tray's "Change root folder…"
});

function rootSetup(r) {
  const msg = homeNote;
  const typed = r.picker ? "" : (() => {
    const input = el("input", { value: r.default, "aria-label": "Root folder" });
    return el("form", { class: "row", onsubmit: e => { e.preventDefault(); useRoot(input.value.trim()); } },
      input, el("button", { type: "submit" }, "Use this folder"));
  })();
  return el("div", { class: "card root-setup" },
    el("h2", {}, "Where should Tatty work?"),
    el("p", {}, "Tatty keeps the features you work on in a root folder of your own, one folder per feature under ",
      el("code", {}, "features"), ". It's never inside the Claude folder."),
    el("div", { class: "root-choices" },
      el("button", { type: "button", class: "primary", onclick: () => useRoot(r.default) }, `Create ${r.default}`),
      r.picker ? el("button", { type: "button", onclick: () => pickRoot(r) }, "Choose a folder…") : ""),
    typed,
    el("p", { class: "dim small" }, "A ", el("code", {}, "features"), " folder is made inside it if there isn't one."),
    msg);
}

// ------------------------------------------------------------- one feature

let shown = null; // the document on screen: { name, file, main }

async function renderFeature(name, doc, at, board, commit, suggestions, diff, decide, validate, diagram, mr, notepad) {
  const box = pageEls.feature;
  // (a workflow tab's banner is left behind on its hidden page: emptied, so its buttons are not in the page twice)
  const tabNeeds = document.getElementById("session-needs");
  if (tabNeeds) { tabNeeds.replaceChildren(); delete tabNeeds.dataset.sig; }
  // The same document, another part of it ([[#Heading]], or Back): just scroll.
  const same = doc && shown && shown.name === name && shown.file === doc && shown.main.isConnected;
  if (same) { if (docMode.get() === "view") goToTarget(shown.main, at); return; }
  if (shown && editing && editing.dirty() && !confirm("Discard your unsaved changes?")) {
    location.hash = featureHref(shown.name, shown.file); // stay where the edit is
    return;
  }
  shown = null;
  const mine = routeSeq;
  let f = featureCache.get(name);
  const cached = !!f;
  if (!f) {
    // Reading a feature takes a few seconds (scripts run): the page's frame is drawn now, empty, and
    // what is read goes into it.
    featureView = null;
    box.replaceChildren(el("div", { class: "fpage loading", "aria-busy": "true" },
      documentsRail(el("nav", { class: "fnav" }, el("a", { class: "fnav-back small", href: "#home" }, "← Features"), el("h3", {}, name)), name),
      el("div", { class: "fmain" }, waitNode())));
    try { f = await busy(api("/api/feature?name=" + encodeURIComponent(name))); featureCache.set(name, f); } catch (e) {
      if (mine !== routeSeq) return;
      box.replaceChildren(el("p", { class: "st missing pad" }, `Can't read ${name}: ${e.message || e}`), el("p", { class: "pad" }, el("a", { href: "#home" }, "Back to features")));
      return;
    }
    if (mine !== routeSeq) return; // (the person has gone elsewhere while it was read)
  }
  const main = el("div", { class: "fmain" });
  const opts = { commit, suggestions, diff, decide, validate, diagram, mr, notepad };
  const isOverview = !doc && !board && !commit && !suggestions && !diff && !decide && !validate && !diagram && !mr && !notepad;
  box.replaceChildren(el("div", { class: "fpage" }, documentsRail(featureNav(f, doc, board, opts), f.name, isOverview), main));
  featureView = { name, doc, board, opts, overview: isOverview, sig: decideSig(f), asks: asksSig(name) };
  // What is drawn is what was read last time; it is read again behind the page, and the page is
  // redrawn if anything changed (a decision written, a session started).
  if (!doc && cached) refreshFeature(name);
  if (decide) await decidePage(f, main); // decide-page.js
  else if (validate) await validatePage(f, main); // validate-page.js
  else if (suggestions) await reviewPage(f, main); // review-page.js
  else if (commit) await commitPage(f, main); // commit.js
  else if (mr) {
    // A server started before an update serves the new pages but not a new script of theirs.
    if (typeof mrPage === "function") await mrPage(f, main); // mr.js
    else main.replaceChildren(el("p", { class: "pad st missing" }, "The merge request page didn't load: restart Tatty (tray menu → Close Tatty's window, then open it again)."));
  }
  else if (board) await featureBoard(f, main);
  else if (notepad) await featureNotepad(f, main);
  else if (diagram) {
    if (typeof featureDiagram === "function") await featureDiagram(f, main, diagram); // diagram.js
    else main.replaceChildren(el("p", { class: "pad st missing" }, "The diagram didn't load: restart Tatty (tray menu → Close Tatty's window, then open it again)."));
  } else if (diff) {
    // A server started before an update serves the new pages but not a new script of theirs.
    if (typeof renderCodeDiff === "function") renderCodeDiff(main, f);
    else main.replaceChildren(el("p", { class: "pad st missing" },
      "The Code Diff section didn't load: the Tatty server running is older than this page. Restart Tatty (tray menu → Close Tatty's window, then open it again)."));
  } else if (doc) {
    if (await showDoc(f, doc, main, at)) { shown = { name, file: doc, main }; goToTarget(main, at); }
  } else main.append(overview(f));
}

// What the feature page on screen is showing: { name, doc, board, opts (commit, suggestions, diff, decide), overview
// (the overview, which is redrawn when the feature changes), sig (the decisions it was drawn with) }.
let featureView = null;
// The ids of the unanswered questions sessions of a feature have asked (they are not in what the server sends, so a page
// drawn from it must be drawn again when they change).
const asksSig = name => [name, ...(((featureCache.get(name) || {}).iterations) || []).map(k => k.name)].flatMap(asksFor).map(a => a.id).join(",");
const decideSig = f => `${((f.decide || {}).open || 0) + ((f.validate || {}).open || 0)}/${((f.decide || {}).apply || 0) + ((f.validate || {}).apply || 0)}`;

// Reads the feature again and, when it has changed, redraws what shows it: the rail always, the overview too
// unless the person is in the middle of something on it (a Start panel, a form, a dialog open), in which
// case it is tried again at the next look. The page on screen is left alone if the person has moved on.
async function refreshFeature(name) {
  const seq = routeSeq;
  let fresh;
  try { fresh = await busy(api("/api/feature?name=" + encodeURIComponent(name))); } catch { return; }
  const old = featureCache.get(name);
  featureCache.set(name, fresh);
  const v = featureView;
  if (seq !== routeSeq || !v || v.name !== name || !pageEls.feature.classList.contains("on")) return;
  if (old && JSON.stringify(old) === JSON.stringify(fresh) && v.sig === decideSig(fresh) && v.asks === asksSig(name)) return;
  const nav = pageEls.feature.querySelector(".fnav");
  if (nav) {
    const top = nav.scrollTop, next = featureNav(fresh, v.doc, v.board, { ...v.opts, notesOpen: !!(nav.querySelector(".fnav-notes") || {}).open });
    nav.replaceWith(next);
    next.scrollTop = top;
  }
  const main = pageEls.feature.querySelector(".fmain");
  if (v.overview) {
    if (!main || main.querySelector('textarea, select:not(.sec-variant), input:not([id^="needed-"]), .sec-slot > *')) return; // (busy: sig stays, so the next look tries again)
    const top = main.scrollTop;
    main.replaceChildren(overview(fresh));
    main.scrollTop = top;
  }
  v.sig = decideSig(fresh);
  v.asks = asksSig(name);
}

// A workflow session writes its questions into the feature's documents while its page is open. Asking whether
// any wait is cheap (the server answers from the documents' modified times), so it is asked every few seconds
// and the feature read again only when the count differs from what the page shows.
async function pollDecisions() {
  if (document.hidden) return;
  const onFeature = pageEls.feature.classList.contains("on") && featureView;
  const rail = !onFeature && pageEls.home.classList.contains("on") ? document.querySelector("#page-home .frail[data-feature]") : null;
  const name = onFeature ? featureView.name : rail ? rail.dataset.feature : "";
  if (!name) return;
  let items;
  try { items = (await api("/api/decide?name=" + encodeURIComponent(name))).items || []; } catch { return; }
  const open = items.filter(i => i.state === "open").length;
  const sig = `${open}/${items.length - open}`;
  if (onFeature) { if (featureView && featureView.name === name && (featureView.sig !== sig || featureView.asks !== asksSig(name))) refreshFeature(name); }
  // (a workflow tab's rail: against what it was drawn with, not the cache, which may be newer than the rail)
  else { const nav = rail.querySelector(".fnav"); if (!nav || nav.dataset.sig !== sig) refreshRail(); }
}
setInterval(pollDecisions, 6000);

// The feature's left rail: its overview, whiteboard, documents and working notes.
// On a workflow tab (opts.side) the documents open in the side panel (split.js)
// instead of taking the page, and the ones open there are marked (markRail).
// Everything that waits on the person, in order (the first one pulses).
function waitingItems(f) {
  const d = (f.decide && f.decide.open) || 0, v = (f.validate && f.validate.open) || 0;
  return [
    d ? { rail: "Decisions", sub: `${d} to decide`, href: featureDecideHref(f.name), page: "decide" } : null,
    v ? { rail: "Validation", sub: `${v} to check`, href: featureValidateHref(f.name), page: "validate" } : null].filter(Boolean);
}

// The rail's pages have an icon each, which is all a collapsed rail shows (with what waits as a badge).
// The Merge request rail item shows once the feature has a branch and its review has started (or a request exists).
const mrNavShown = f => !!(f.merge && f.merge.branch && (["doing", "done", "skipped"].includes(sectionState(f, "review")) || f.merge.url)) && typeof featureMrHref === "function";
const mrNavSub = m => m.mr ? `${m.mr.open} open${m.number ? " · " + (m.host === "github" ? "#" : "!") + m.number : ""}` : m.state || "";
const NAV_ICONS = { Overview: "◎", Whiteboard: "▦", Notepad: "▤", Diagram: "◇", "Code Diff": "±", Commit: "✓", "Merge request": "⇄", "Review suggestions": "✎", Decisions: "?", Validation: "☑" };
function featureNav(f, current, board, opts = {}) {
  const item = (label, href, on, sub, file) => {
    const ic = !file && NAV_ICONS[label];
    const a = el("a", { class: "fnav-item" + (on ? " on" : ""), href, "data-ic": ic || null, title: ic ? label + (sub ? " · " + sub : "") : null,
      "data-badge": ic && sub ? (sub.match(/\d+/) || [""])[0] || null : null }, el("span", {}, label), sub ? el("span", { class: "dim small" }, sub) : "");
    if (opts.side && file) {
      a.dataset.key = f.name + "/" + file;
      a.addEventListener("click", e => { e.preventDefault(); openInPane(f.name, file, ""); });
    }
    // Right-clicking a document in the rail: the ways to open it (split.js)
    if (file) setContextMenu(a, () => ({ items: [...linkItems({ name: f.name, file, at: "" }),
      { label: "Copy path", ok: !!f.folder, why: "The feature's folder isn't known", title: `${f.folder}/${file}`, run: () => navigator.clipboard.writeText(`${f.folder}/${file}`) }],
      label: "Ways to open this document", heading: label }));
    return a;
  };
  const docs = f.docList.map(d => item(d.doc, featureHref(f.name, d.file), current === d.file, (f.docList.some(o => o.prefix !== d.prefix) ? d.prefix + " · " : "") + ago(d.updated), d.file));
  const groups = new Map();
  for (const n of f.notes) { if (!groups.has(n.group)) groups.set(n.group, []); groups.get(n.group).push(n); }
  const notesOpen = opts.notesOpen ?? f.notes.some(n => n.file === current);
  return el("nav", { class: "fnav", "data-sig": decideSig(f) }, // (the decisions it is drawn with: pollDecisions)
    el("a", { class: "fnav-back small", href: "#home" }, "← Features"),
    el("h3", {}, f.name),
    f.title ? el("div", { class: "fnav-title dim small" }, f.title) : "",
    item("Overview", featureHref(f.name), !current && !board && !opts.commit && !opts.suggestions && !opts.side && !opts.diff && !opts.decide && !opts.validate && !opts.diagram && !opts.mr && !opts.notepad),
    item("Whiteboard", featureBoardHref(f.name), !!board),
    item("Notepad", featureNotepadHref(f.name), !!opts.notepad), // notepad.js
    item("Diagram", featureDiagramHref(f.name), !!opts.diagram), // diagram.js
    item("Code Diff", featureDiffHref(f.name), !!opts.diff),
    buildDone(f) || sectionState(f, "review") === "doing" ? item("Commit", featureCommitHref(f.name), !!opts.commit) : "", // commit.js
    f.review && f.review.doc ? item("Review suggestions", featureReviewHref(f.name), !!opts.suggestions) : "", // review-page.js
    mrNavShown(f) ? item("Merge request", featureMrHref(f.name), !!opts.mr, mrNavSub(f.merge)) : "", // mr.js
    // decide-page.js. While questions wait it pulses to be seen (not on the Decide page itself, where it is already open)
    ...waitingItems(f).map((w, n) => (a => { if (!n && !opts[w.page]) a.classList.add("decide-pulse"); return a; })(item(w.rail, w.href, !!opts[w.page], w.sub))),
    // (collapsed, the documents are one icon, which opens the rail)
    el("button", { type: "button", class: "fnav-item fnav-docs-ic", "data-ic": "≡", title: `Documents (${f.docList.length})`,
      onclick: e => { const t = e.currentTarget.closest(".frail")?.querySelector(".rail-toggle"); if (t) t.click(); } }, el("span", {}, "Documents")),
    el("div", { class: "fnav-head" }, "Documents"),
    docs.length ? docs : el("p", { class: "dim small" }, "None yet."),
    f.notes.length ? el("details", { class: "fnav-notes", open: notesOpen },
      el("summary", {}, `Working notes (${f.notes.length})`),
      [...groups].map(([g, ns]) => el("div", {}, el("div", { class: "dim small" }, g),
        ns.map(n => item(n.name, featureHref(f.name, n.file), current === n.file, "", n.file))))) : "");
}

// The rail with its collapse button at the top left: collapsed it is a narrow strip of
// the pages' icons. Collapsed or not is kept for next time, apart for the Overview (a
// stage, so collapsed until the person opens it) and the other pages.
function documentsRail(nav, feature, onOverview) {
  const key = onOverview ? "tt-rail-overview" : "tt-rail";
  const kept = localStorage.getItem(key);
  const rail = el("div", { class: "frail" + ((kept || (onOverview ? "collapsed" : "open")) === "collapsed" ? " collapsed" : ""), "data-feature": feature });
  const toggle = el("button", { type: "button", class: "rail-toggle" });
  const sync = () => {
    const collapsed = rail.classList.contains("collapsed");
    toggle.textContent = collapsed ? "»" : "«";
    toggle.title = collapsed ? "Show the documents panel" : "Hide the documents panel";
    toggle.setAttribute("aria-label", toggle.title);
    toggle.setAttribute("aria-expanded", String(!collapsed));
  };
  toggle.addEventListener("click", () => {
    rail.classList.toggle("collapsed");
    localStorage.setItem(key, rail.classList.contains("collapsed") ? "collapsed" : "open");
    sync();
  });
  sync();
  rail.append(el("div", { class: "frail-bar" }, toggle), nav);
  return rail;
}

// Marks the rail's documents that are open in the side panel (called by split.js
// whenever its tabs change): the one on show, and the others with a bar.
function markRail() {
  for (const it of document.querySelectorAll(".frail .fnav-item[data-key]")) {
    const open = paneTabs.some(t => t.key === it.dataset.key);
    it.classList.toggle("on", it.dataset.key === paneActive);
    it.classList.toggle("open", open && it.dataset.key !== paneActive);
  }
}

// The Needs-you banner on a workflow tab. What it holds is drawn again only when what waits has changed: its parts have
// state (the commit card reads git, a button may be mid-click), so a read that found the same is left alone.
function needsSig(f) {
  const m = f.merge || {}, mr = m.mr || {}, r = f.review || {}, g = f.gate;
  return JSON.stringify([(f.decide || {}).open || 0, (f.validate || {}).open || 0, r.phase, r.total, r.decided, g ? [g.label, g.step, !!g.answer, g.skippable, (openSessionOf(f) || {}).tag || ""] : 0,
    f.unitGate ? [f.unitGate.unit, f.unitGate.committed || ""] : 0, sectionState(f, "build"), sectionState(f, "review"), m.state, m.url || "", mr.open, mr.failed, mr.changes,
    asksFor(f.name).map(a => a.id), !!(sectionAsk && sectionAsk.name === f.name)]);
}
function paintSessionNeeds(f) {
  const slot = document.getElementById("session-needs");
  if (!slot || !f || slot.dataset.feature !== f.name) return;
  const sig = needsSig(f);
  if (slot.dataset.sig === sig) return;
  slot.dataset.sig = sig;
  slot.replaceChildren(needsBanner(f).banner); // overview.js (its calm line is not wanted here)
}
// What waits on the person in a feature changed behind the page (a question asked or answered, a break recorded): whatever
// shows it is drawn again, by the one read of the feature the page already makes.
let engBoardRedraw = null; // set by the Engineering home's board (overview.js)
function needsChanged(name, up = true) {
  if (!name) return;
  const parent = up ? iterationParentName(name) : ""; // iterations.js: what waits in an iteration shows on its feature's page too
  if (parent) needsChanged(parent, false);
  if (document.getElementById("session-needs") && document.getElementById("session-needs").dataset.feature === name) {
    if (featureCache.get(name)) paintSessionNeeds(featureCache.get(name)); // (the question is known at once)
    refreshRail(); // (the feature read again: a break or a decision may be behind the event)
  }
  if (pageEls.feature.classList.contains("on") && featureView && featureView.name === name) refreshFeature(name);
  if (engBoardRedraw) engBoardRedraw();
  if (typeof onFeatureList === "function" && onFeatureList()) { clearTimeout(needsListSoon); needsListSoon = setTimeout(() => { if (onFeatureList()) renderHome(true); }, 400); }
}
let needsListSoon = null;

// A workflow tab's rail is read again now and then: the workflow writes documents. A call made while a read is
// going is not dropped: it runs again once that read is back (the tab may have been drawn again meanwhile, from a
// cache older than the read). What is read goes into the rail on screen then, if it is still that feature's.
let railBusy = false, railAgain = false;
async function refreshRail() {
  if (railBusy) { railAgain = true; return; }
  const rail = document.querySelector("#page-home .frail[data-feature]");
  if (!rail || document.hidden || !rail.querySelector(".fnav")) return;
  const name = rail.dataset.feature;
  railBusy = true;
  railAgain = false;
  let f = null;
  try { f = await busy(api("/api/feature?name=" + encodeURIComponent(name))); featureCache.set(name, f); } catch { /* tried again at the next look */ } finally { railBusy = false; }
  const now = document.querySelector("#page-home .frail[data-feature]"), old = now && now.querySelector(".fnav");
  if (f && old && now.dataset.feature === name) {
    const top = old.scrollTop, fresh = featureNav(f, null, false, { side: true, notesOpen: !!(old.querySelector(".fnav-notes") || {}).open });
    old.replaceWith(fresh);
    fresh.scrollTop = top;
    markRail();
  }
  if (f) paintSessionNeeds(f);
  if (railAgain) { railAgain = false; refreshRail(); }
}

// A feature's whiteboard (#feature/<name>/whiteboard): its documents as cards on
// whiteboard.js, with whatever is sketched round them (text, comments, lines;
// Tatty's own, in <home>/boards). A click on a document opens it.
async function featureBoard(f, main) {
  main.classList.add("fmain-board");
  main.replaceChildren(el("p", { class: "dim pad" }, "Opening the whiteboard…"));
  let d;
  try { d = await api(`/api/whiteboard?kind=feature&ref=${encodeURIComponent(f.name)}`); } catch (e) {
    main.replaceChildren(el("p", { class: "st missing pad" }, String(e.message || e)));
    return;
  }
  const W = 210, H = 86;
  const note = el("p", { class: "small st missing wb-note" });
  const wb = makeWhiteboard({ id: "fboard", key: { kind: "feature", ref: f.name }, data: d,
    // a new document goes under the ones already placed, four to a row
    place: (id, pos) => {
      const placed = d.docs.filter(x => x.file !== id && Array.isArray(pos[x.file])).length;
      return [(placed % 4) * (W + 30), Math.floor(placed / 4) * (H + 30)];
    },
    onOpen: id => { location.hash = featureHref(f.name, id); },
    onError: t => { note.textContent = t; },
    empty: "No documents yet. Sketch the plan here: T for text (or double-click), 💬 for a comment, ↗ to join two things. Drag with the middle button to move around." });
  main.replaceChildren(el("div", { class: "board-page" }, note, wb.element));
  wb.setCards(d.docs.map(x => ({ id: x.file, w: W, h: H,
    node: el("div", { class: "wbdoc", tabindex: "0", role: "button", "aria-label": `Open ${x.doc}` },
      el("div", { class: "dim small" }, x.prefix || "Working note"), el("strong", {}, x.doc), el("div", { class: "dim small" }, `updated ${ago(x.updated)}`)) })));
}

// A feature's notepad (#feature/<name>/notepad): Notepad.md in its folder, written on notepad.js.
// Saved a moment after the last keystroke; a copy changed on disk meanwhile (Obsidian, another
// window) is asked about, never overwritten.
async function featureNotepad(f, main) {
  main.classList.add("fmain-notepad");
  main.replaceChildren(el("p", { class: "dim pad" }, "Opening the notepad…"));
  const url = `/api/notepad?name=${encodeURIComponent(f.name)}`;
  let d;
  try { d = await api(url); } catch (e) {
    main.replaceChildren(el("p", { class: "st missing pad" }, String(e.message || e)));
    return;
  }
  const me = Math.random().toString(36).slice(2, 10); // this window's id: its own saves aren't news to it
  const pad = makeNotepad({ id: "fnote", text: d.text, updated: d.updated,
    save: (text, expected) => api("/api/notepad", { name: f.name, text, expected, client: me }),
    reload: () => api(url) });
  main.replaceChildren(
    el("div", { class: "doc-head" }, el("h2", {}, "Notepad"),
      el("span", { class: "dim small" }, "Notepad.md in this feature's folder. Select text for formatting.")),
    pad.element);
  const onEvent = e => {
    if (!pad.element.isConnected) { document.removeEventListener("tt-event", onEvent); return; }
    const ev = e.detail;
    if (ev.type === "notepad" && ev.name === f.name && ev.client !== me) pad.refresh();
  };
  document.addEventListener("tt-event", onEvent);
  pad.focus();
}

// The Review row's sub-steps, as chips: Review, Decide, Apply, Commit, the current one marked from the Review
// Suggestions document (f.review), with how many suggestions are decided. The request is the Merge row's own.
function reviewChips(f) {
  const r = f.review || {};
  const order = ["review", "decide", "apply", "commit"];
  const done = sectionState(f, "review") === "done" || r.phase === "merge";
  const cur = done ? order.length : Math.max(0, order.indexOf(r.phase));
  const chips = ["Review", "Decide", "Apply", "Commit"].map((word, n) =>
    el("span", { class: "chip " + (n < cur ? "done" : n === cur ? "now" : "todo") }, word));
  return el("div", { class: "substeps", id: "review-steps" }, chips,
    r.total ? el("div", { class: "dim small" }, `${r.decided || 0} of ${r.total} suggestions decided`) : "");
}

// The plan's own stages, short, for the Plan card's chips (overview.js).
const PLAN_SHORT = { "Scope & Constraints": "Scope", "Technical Design": "Tech design" };
const PLAN_STAGES = ["Requirements", "Scope & Constraints", "Approach", "Technical Design", "Whole plan", "Sign-off"];

// ------------------------------------------------------------- starting the next step
// Start… opens a panel: the project the new session runs in, the command, the
// session's name, a box for each <placeholder>; Start session has the server
// open a new Claude session (session-handoff.sh) started with the command.

const PROJECT_FROM = { chosen: "chosen by you", link: "from the tt-workflow link", ledger: "from the events ledger", docs: "from the documents" };
const placeholders = cmd => [...cmd.matchAll(/<([^<>]{1,60})>/g)].map(m => m[1]);

async function chooseProject(f) {
  const path = await pickFolder(`Choose the project (repo) for ${f.name}`, f.project || "");
  if (!path) return false;
  const r = await api("/api/project", { name: f.name, path });
  f.project = r.project; f.projectFrom = r.projectFrom;
  return true;
}

function projectLine(f, onChange) {
  return el("div", { class: "project-line small" }, "Sessions run in ",
    f.project ? copyable(f.project) : el("strong", { class: "st missing" }, "no project chosen yet"),
    f.project ? el("span", { class: "dim" }, ` (${PROJECT_FROM[f.projectFrom] || f.projectFrom})`) : "",
    el("button", { type: "button", onclick: async () => { try { if (await chooseProject(f)) onChange(); } catch (e) { alert(e.message || e); } } },
      f.project ? "Change…" : "Choose project…"));
}

// Cancelling a workflow (the server's workflow_cancel): its sessions are ended and,
// if it was started from a task, that Start is undone. What the person is told first
// says what will happen to the task and the folder.
function cancelWorkflowText(name, task, ticketOnly, running, archived) {
  if (archived) return [`Cancel the workflow ${name}?`,
    task ? `${task.id} goes back to where it was, and can be started again.` : "",
    "The feature is archived, and stays in Archived."].filter(Boolean).join("\n\n");
  return [`Cancel the workflow ${name}?`,
    running ? "Its Claude session is ended, and anything it is in the middle of is lost." : "",
    task ? (task.stays ? `${task.id} stays where it is in Jira, and can be started again.` : `${task.id} goes back to where it was, and can be started again.`) : "",
    task ? (ticketOnly ? "The feature folder holds only the ticket, so it is moved to features/.deleted." : "The feature folder has documents in it, so it stays.") : ""]
    .filter(Boolean).join("\n\n");
}

// The answer (see workflow_cancel), or null when it was declined or failed.
async function cancelWorkflow(name, text, client) {
  if (!confirm(text)) return null;
  try {
    const r = await api("/api/workflow/cancel", { name, client });
    featureCache.delete(name);
    if (r.said) alert(r.said);
    loadTabsSoon();
    return r;
  } catch (e) { alert(e.message || e); return null; }
}

// Which repository, and which of its local branches, this feature's work is on. Tatty otherwise makes a
// branch from the feature's name, or takes the one the project's repo is on, the first time it starts a
// step, and switches that repo back to it at every later Start. b is what /api/branch answered; project is
// the feature's own project. Picking another repository lists its branches; picking a branch records both.
function branchPicker(f, b0, project, done) {
  const box = el("div", { class: "branch-picker" });
  const draw = (b, switched) => {
    const have = b.branch || "";
    const repos = el("select", { class: "repo-select", "aria-label": "repository", title: "Which repository is the branch in?" });
    const known = b.repos || [];
    for (const r of known.includes(b.repo) ? known : [b.repo, ...known]) repos.append(el("option", { value: r }, r));
    repos.append(el("option", { value: "::pick" }, "Choose a folder…"));
    repos.value = b.repo;
    repos.addEventListener("change", async () => {
      repos.disabled = true;
      const back = () => { repos.value = b.repo; repos.disabled = false; };
      try {
        const to = repos.value === "::pick" ? await pickFolder("Choose the repository", b.repo) : repos.value;
        if (!to) return back();
        const nb = await api("/api/branch?name=" + encodeURIComponent(f.name) + "&project=" + encodeURIComponent(project) + "&repo=" + encodeURIComponent(to));
        if (!nb.repo) { alert(nb.note || "That isn't a git repository."); return back(); }
        draw(nb, true);
      } catch (e) { alert(e.message || e); back(); }
    });
    const sel = el("select", { class: "branch-select", "aria-label": "branch", title: "Which branch is this feature's work on?" });
    if (!have && b.create) sel.append(el("option", { value: "" }, "New branch " + b.create));
    else if (!have && switched) sel.append(el("option", { value: "" }, "Choose a branch…"));
    const all = b.branches || [];
    for (const n of have && !all.includes(have) ? [have, ...all] : all) sel.append(el("option", { value: n }, n + (n === b.current ? " (checked out)" : "")));
    sel.value = have || (b.create || switched ? "" : b.current || "");
    sel.addEventListener("change", async () => {
      if (!sel.value) return;
      sel.disabled = true;
      try { await api("/api/branch", { name: f.name, project: b.repo, branch: sel.value }); featureCache.delete(f.name); await done(); }
      catch (e) { alert(e.message || e); sel.disabled = false; }
    });
    box.replaceChildren(el("span", { class: "pick-label" }, "Repository"), repos, el("span", { class: "pick-label" }, "Branch"), sel);
  };
  draw(b0, false);
  return box;
}

// What its sessions are called before " : <stage>": "<name> · <title cut at a word to 40>", as the server names them (start_session).
function featureCalled(f) {
  let t = f.title || "";
  if (t.length > 40) t = (t.slice(0, 40).replace(/\s+\S*$/, "").replace(/[ ,.;:\-–]+$/, "") || t.slice(0, 40)) + "…";
  return t ? `${f.name} · ${t}` : f.name;
}

// ------------------------------------------------------------- the section list
// One row for each section of the work: where it stands, what it produced, what may be out of date, and a
// Start button for each skill of its chain (or what is missing before it can start). Start opens a panel in
// the row; the panel starts a new Claude session for that section.

const SKILL_NAMES = {
  "tt-familiarise": "Explore the code", "tt-familiarisation-doc": "Write it up", "tt-debug": "Debug", "tt-debug-doc": "Write up the bug",
  "tt-adversarial-plan": "Plan", "tt-lite-brief": "Lite brief", "tt-task-breakdown": "Break it into tasks", "tt-execute": "Build",
  "tt-execute-lite": "Build from a brief", "tatty:review": "Review", "tatty:apply-review": "Apply the review's changes", "tatty:merge": "Merge", "tatty:iteration-merge": "Resolve with Claude",
};
const skillName = id => SKILL_NAMES[id] || id;

// The skill a section starts with when the page doesn't name one (what the preview line shows).
const firstSkill = (f, key, variant) => variant === "lite" ? "tt-lite-brief" : key === "quick" ? "tt-workflow-quick" : (((sectionByKey(f, key) || {}).chain || [])[0] || "");

// The other sections running on documents the section about to start also uses, if any.
function sharedRunning(f, key) {
  const mine = sectionByKey(f, key);
  const files = new Set(((mine || {}).docs || []).map(d => d.file));
  return (f.sections || []).filter(o => o.key !== key && o.running && (
    (o.docs || []).some(d => files.has(d.file)) || (key === "plan" && o.key === "build") || (key === "build" && o.key === "plan")));
}

// The Start panel: the project, the branch, the stages, the model, and Start session. opts is { step, variant };
// key is a section key or "quick".
function startPanel(f, key, close, opts = {}) {
  const label = key === "quick" ? "Quick start" : ((sectionByKey(f, key) || {}).label || SECTION_LABELS[key] || key); // (an iteration's Merge is its "Bring into <feature>")
  const step = opts.step || firstSkill(f, key, opts.variant);
  const preview = el("code", {});
  const result = el("div", { class: "start-result" });
  const picker = modelPicker("start-" + key);
  const go = el("button", { type: "button", class: "primary", id: "start-session" }, "Start session");
  const review = step === "tatty:review" ? reviewStart(f, () => refresh(), "/tatty:review") : null;
  const clash = step === ITERATION_MERGE_SKILL && f.iteration; // iterations.js
  const refresh = () => {
    preview.textContent = review ? review.cmd() : step ? "/" + step : "";
    go.disabled = review ? !review.ready() : !f.project && !clash;
  };
  const panel = el("div", { class: "start-panel sec-panel" });
  // The branch the work will be on. By default a feature gets a branch in a worktree of its own (a separate folder,
  // so features run side by side without touching each other or the repo's checkout) on its first Start; the box
  // opts out, and a feature under way can take one too. Without a worktree the repo is switched to the branch.
  const branchLine = el("div", { class: "small branch-line" });
  const wt = { on: null, base: "", slot: "" }; // what the person chose on this panel; null = the server's suggestion
  let saw = false; // the choices saved with the feature have been put in the panel
  const showBranch = async () => {
    branchLine.replaceChildren();
    if (!f.project) return;
    try {
      const b = await api("/api/branch?name=" + encodeURIComponent(f.name) + "&project=" + encodeURIComponent(f.project));
      const code = t => el("code", {}, t);
      if (!saw && b.saved) { // what was chosen where the feature was made, once, so the panel and its Start agree
        saw = true;
        const s = b.saved;
        if (typeof s.isolate === "boolean") wt.on = s.isolate;
        if (s.base) wt.base = s.base;
        if (s.slot) wt.slot = s.slot;
        if (s.branchName) wt.name = s.branchName;
        picker.choose(typeof s.model === "string" ? s.model : undefined, typeof s.effort === "string" ? s.effort : undefined);
      }
      if (!b.repo) { branchLine.replaceChildren(el("span", { class: "dim" }, b.note || "")); return; }
      if (b.iteration && !paintIterationBranch(b)) return;
      if (b.isolated) {
        branchLine.replaceChildren(el("span", {}, "On branch ", code(b.branch), b.worktree ? [" in its own worktree ", code(b.worktree)] : " in its own worktree (the folder is made again at Start)"));
        wt.fields = () => ({});
        return;
      }
      let choices = { has: false, slots: [] }; // the pool's slots (a repo with a pool takes one for the branch)
      try { choices = await api("/api/pool/choices?project=" + encodeURIComponent(f.project)); } catch { /* none: the panel says so */ }
      // Ticked by default when the repo has a pool (a ready slot is cheap); otherwise opt in, a worktree is a whole second checkout.
      const on = () => (wt.on === null ? !!choices.has : wt.on === true);
      const slotSel = el("select", { class: "branch-select", "aria-label": "worktree slot", title: "Which free slot takes the new branch" });
      slotSel.append(el("option", { value: "" }, "first free slot"));
      for (const s of choices.slots || []) {
        const o = el("option", { value: s.slot }, s.free ? s.slot : `${s.slot} (${s.branch || "in use"})`);
        o.disabled = !s.free;
        slotSel.append(o);
      }
      if (wt.slot && [...slotSel.options].some(o => o.value === wt.slot && !o.disabled)) slotSel.value = wt.slot;
      slotSel.addEventListener("change", () => { wt.slot = slotSel.value; });
      const box = el("input", { type: "checkbox", id: "own-worktree", "aria-label": "own worktree" });
      box.checked = on();
      const base = el("select", { class: "branch-select", "aria-label": "base branch", title: "The new branch starts from this" });
      const bases = b.branches || [];
      const start = wt.base || b.baseDefault || b.current || "";
      for (const n of start && !bases.includes(start) ? [start, ...bases] : bases) base.append(el("option", { value: n }, n));
      base.value = start;
      base.addEventListener("change", () => { wt.base = base.value; });
      // The branch's name, editable until it is made (a repo may need a certain form). Only a name the person typed is sent;
      // otherwise the server proposes it. A feature that already has a branch shows it as it is.
      const nameBox = el("input", { id: "branch-name", class: "branch-name", "aria-label": "branch name", title: "The new branch's name", size: 36 });
      nameBox.value = wt.name !== undefined ? wt.name : (b.newBranch || b.create || "");
      nameBox.addEventListener("input", () => { wt.name = nameBox.value; });
      const named = () => (!b.branch && wt.name !== undefined && wt.name.trim() ? { branchName: wt.name.trim() } : {});
      wt.fields = () => ({ ...(on() ? { isolate: true, ...(base.value ? { base: base.value } : {}), ...(choices.has && slotSel.value ? { slot: slotSel.value } : {}) } : {}), ...named() });
      const detail = el("div", {});
      const paint = () => {
        const shared = b.others.length ? el("div", { class: "st missing" }, `Other workflows have branches in this repo (${b.others.join(", ")}): they share its working tree, so run one at a time.`) : "";
        const pool = b.pool && b.pool.total ? b.pool : null; // the repo has a worktree pool: a ready slot is taken, nothing is checked out
        if (on() && pool) {
          const addBtn = el("button", { class: "small" }, "Add a slot");
          const note = el("span", { class: "dim" });
          addBtn.addEventListener("click", async () => {
            addBtn.disabled = true; note.textContent = " Adding (a slot copies the project's cache, so this takes a while)...";
            try { await api("/api/pool/add", { repo: b.repo }); await showBranch(); } catch (e) { note.textContent = " " + String(e.message || e); addBtn.disabled = false; }
          });
          detail.replaceChildren(
            el("div", {}, "A ready slot from the worktree pool is taken for a new branch ", b.branch ? code(b.newBranch) : nameBox, " from ", base, ". The repo's own checkout is left as it is."),
            el("div", {}, "Slot ", slotSel),
            el("div", { class: pool.free ? "dim" : "st missing" }, `${pool.free} of ${pool.total} slots free.`,
              pool.free === 0 ? " Start needs a free slot: add one" + (pool.canAdd ? "." : ` (the pool is at its most, ${pool.max}: raise max with pool.sh config).`) : pool.free === 1 ? " That is the last free slot: add one before the next Start." : "",
              pool.canAdd && pool.free <= 1 ? [" ", addBtn, note] : ""));
        } else if (on()) { // only the pool makes worktrees: with none, Own worktree has nothing to take
          detail.replaceChildren(
            el("div", { class: "st missing" }, "This project has no worktree pool, and only the pool makes worktrees. ",
              el("a", { href: "#worktrees" }, "Create one on the Worktrees page"), ", then tick Own worktree again."),
            b.protected && b.branch ? el("div", { class: "dim" }, `${b.branch} is a shared branch; the feature gets one of its own.`) : "");
        } else {
          detail.replaceChildren(b.protected && b.branch ? el("div", { class: "dim" }, `${b.branch} is a shared branch. If the repo can't switch to it (another folder has it checked out), tick Own worktree to give this feature a branch of its own.`) : "", el("span", {},
            b.branch ? ["On branch ", code(b.branch), b.current && b.current !== b.branch ? [" (the repo is on ", code(b.current), ": Tatty switches it)"] : ""]
              : b.create ? ["A new branch ", nameBox, " is made in the repo's own checkout from ", code(b.current || "the detached HEAD")]
                : ["Works on the branch the repo is on, ", code(b.current || "(detached HEAD)")]),
            branchPicker(f, b, f.project, showBranch), shared);
        }
      };
      box.addEventListener("change", () => { wt.on = box.checked; paint(); });
      branchLine.replaceChildren(el("label", { class: "own-worktree" }, box, " Own worktree (a branch and a folder of its own, so other workflows can run at the same time)"), detail);
      paint();
    } catch { /* the server says so at Start */ }
  };
  // An iteration: on its feature's branch (in the feature's checkout), or, until it has started, on a branch of its own
  // from that one (Own worktree). false when that is all the line says; true when it is a branch of its own (drawn as any).
  function paintIterationBranch(b) {
    const it = b.iteration, code = t => el("code", {}, t);
    if (!it.parentReady) {
      branchLine.replaceChildren(el("div", { class: "st missing" }, `${it.parent} has no branch yet: start one of its sections first, so this iteration has a branch to go on.`));
      wt.fields = () => ({});
      return false;
    }
    if (it.started && it.mode === "own") return true;
    const warn = b.shareWarn ? el("div", { class: "st missing", id: "iter-share-warn" }, b.shareWarn) : "";
    if (it.started) {
      branchLine.replaceChildren(el("div", {}, "On ", code(it.parentBranch), `, ${it.parent}'s branch, in its checkout.`), warn);
      wt.fields = () => ({});
      return false;
    }
    if (wt.on === null) wt.on = it.mode === "own";
    const box = el("input", { type: "checkbox", id: "own-worktree", "aria-label": "own worktree" });
    box.checked = wt.on;
    const detail = el("div", {});
    const paint = () => {
      const pool = b.pool && b.pool.total ? b.pool : null;
      detail.replaceChildren(...[wt.on
        ? (pool ? [el("div", {}, "A ready slot from the worktree pool is taken for a new branch ", code(b.newBranch), " from ", code(it.parentBranch), "."),
          el("div", { class: pool.free ? "dim" : "st missing" }, `${pool.free} of ${pool.total} slots free.`, pool.free ? "" : " Start needs a free slot: add one on the Worktrees page.")]
          : el("div", { class: "st missing" }, "This project has no worktree pool, and only the pool makes worktrees. ", el("a", { href: "#worktrees" }, "Create one on the Worktrees page"), "."))
        : [el("div", {}, "On ", code(it.parentBranch), `, ${it.parent}'s branch, in its checkout: it is in the feature once it is built.`), warn]].flat());
    };
    box.addEventListener("change", () => { wt.on = box.checked; paint(); });
    wt.fields = () => ({ isolate: wt.on === true });
    branchLine.replaceChildren(el("label", { class: "own-worktree" }, box, ` Own worktree (a branch of its own from ${it.parentBranch}, brought into the feature once it is built)`), detail);
    paint();
    return false;
  }
  const draw = () => {
    const others = sharedRunning(f, key);
    panel.replaceChildren(
      el("div", { class: "start-title" }, "Start a new Claude session"),
      ...(review ? [review.node] : clash ? [el("div", { class: "small", id: "iter-clash-where" }, "It runs in ", el("strong", {}, `${f.iteration.parent}'s checkout`),
        " on ", el("code", {}, f.iteration.parentBranch || "its branch"), `, merges ${f.iteration.branch || "the iteration's branch"} in and resolves the clash with you. It never pushes.`)]
        : [projectLine(f, () => { draw(); refresh(); }), branchLine]),
      others.length ? el("div", { class: "st missing sec-warn", id: "start-warn" },
        `${others.map(o => (o.running && o.running.name) || o.label).join(", ")} is running on the same documents. If you start ${label} now, both will work on them.`) : "",
      el("div", { class: "small" }, "running ", preview),
      el("div", { class: "small dim" }, "named ", el("strong", {}, `${featureCalled(f)} : ${label}`)),
      stagesLine(f), // stages.js
      picker.node,
      el("div", { class: "start-actions" }, go, el("button", { type: "button", onclick: close }, "Cancel")),
      result);
    if (!review && !clash) showBranch().finally(() => opts.onReady && opts.onReady());
    else if (opts.onReady) opts.onReady();
  };
  go.addEventListener("click", async () => {
    go.disabled = true;
    // how long it has been and which step the server says it is on, so a long start can be told from a stuck one
    const began = Date.now();
    const stepText = el("span", {}, key === "merge" ? "Opening a Claude session to create the merge request. This can take a minute: it looks at the branch, then commits, pushes and opens the request."
      : "Opening a new Claude session…");
    const clock = el("span", { class: "dim" }, "");
    const tick = () => {
      const s = Math.floor((Date.now() - began) / 1000), t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      clock.textContent = ` (${t})`;
      go.replaceChildren(spinnerMark("sp-mark"), ` Starting… ${t}`);
    };
    tick();
    const timer = setInterval(tick, 1000);
    const onStep = e => {
      const ev = e.detail;
      if (ev && ev.type === "start" && ev.feature === f.name && (!ev.section || ev.section === key)) stepText.textContent = ev.text;
    };
    document.addEventListener("tt-event", onStep);
    const stopClock = () => { clearInterval(timer); document.removeEventListener("tt-event", onStep); };
    result.replaceChildren(el("div", { class: "small start-status", role: "status" }, spinnerMark("sp-mark"), " ", stepText, clock));
    tell("allow-foreground");
    try {
      const body = { name: f.name, section: key, ...(opts.step ? { step: opts.step } : {}), ...(opts.variant ? { variant: opts.variant } : {}),
        ...picker.fields(), ...(review ? review.fields() : (wt.fields ? wt.fields() : {})),
        ...(handoffFor(f.name, key) ? { handoff: true } : {}) }; // (Continue in new session: unitgate.js)
      const r = await api("/api/start", body);
      stopClock();
      if (r.ok) {
        pendingHandoff = null;
        // its tab opens straight away: the panel fills in as the session reports
        sessionInfo.set(r.tag, { tag: r.tag, feature: f.name, name: r.name, command: r.command, project: r.project,
          started: Date.now() / 1000, status: "starting" });
        featureCache.delete(f.name);
        const open = () => { location.hash = "#workflows/" + encodeURIComponent(r.tag); };
        if (r.warn) { result.replaceChildren(el("p", { class: "st missing" }, r.warn)); setTimeout(open, 2500); } else open();
      }
      else { result.replaceChildren(el("p", { class: "st missing" }, "Couldn't open a terminal here. Run this yourself:"), el("pre", {}, r.said)); go.textContent = "Start session"; }
    } catch (e) {
      stopClock();
      const supplies = e.data && e.data.supplies;
      result.replaceChildren(el("p", { class: "st missing" }, String(e.message || e)),
        supplies && SECTION_LABELS[supplies] ? el("button", { type: "button", onclick: () => panel.replaceWith(startPanel(f, supplies, close)) }, "Start " + SECTION_LABELS[supplies]) : "");
      go.disabled = false;
      go.textContent = "Start session";
    }
  });
  draw(); refresh();
  return panel;
}

const planDocs = f => (sectionByKey(f, "plan") || {}).docs || [];
const hasPlanDoc = f => planDocs(f).some(d => d.doc === "Tech Plan" || d.doc === "Lite Brief");

// Going back to Planning: revise the plan that is there, or start a fresh one (the old plan set is kept).
function backDialog(f, close) {
  const run = (sectionByKey(f, "plan") || {}).running;
  const why = run ? `${run.name || "A session"} is already running: open it from Active sessions, or stop it` : "";
  const msg = el("div", { class: "st missing" });
  const revise = el("button", { type: "button", class: "primary", id: "plan-revise", title: why }, "Revise this plan");
  const fresh = el("button", { type: "button", id: "plan-fresh", title: why }, "Start a fresh plan");
  revise.disabled = fresh.disabled = !!why;
  const go = async path => {
    revise.disabled = fresh.disabled = true;
    try {
      const r = await api(path, { name: f.name });
      if (r.ok) { featureCache.delete(f.name); location.hash = "#workflows/" + encodeURIComponent(r.tag); return; }
      msg.textContent = r.error || "That didn't start.";
    } catch (e) { msg.textContent = String(e.message || e); }
    revise.disabled = fresh.disabled = !!why;
  };
  revise.addEventListener("click", () => go("/api/section/revise"));
  fresh.addEventListener("click", () => go("/api/section/fresh"));
  return el("div", { class: "sec-dialog", role: "dialog", "aria-label": "Revise or start fresh" },
    el("h3", {}, "Revise or start fresh"), revise, fresh,
    el("p", { class: "dim small" }, "A fresh plan keeps the old plan set in earlier versions."),
    why ? el("p", { class: "dim small" }, why) : "", msg,
    el("div", { class: "start-actions" }, el("button", { type: "button", onclick: close }, "Cancel")));
}

// Done units a plan change may have touched, answered one by one.
function unitPanel(f) {
  if (featureMerged(f)) return "";
  const units = ((sectionByKey(f, "breakdown") || {}).stale || []).flatMap(e => (e.units || []).map(unit => ({ unit, rev: e.revision })));
  if (!units.length) return "";
  const run = (sectionByKey(f, "build") || {}).running;
  const why = run ? `The ${run.name || "build"} session is open: stop it first` : "";
  const msg = el("div", { class: "st missing" });
  const box = el("div", { class: "sec-units", id: "unit-answers" }, el("b", {}, "Done units the new revision may affect"));
  for (const { unit, rev } of units.filter((u, i) => units.findIndex(x => x.unit === u.unit) === i)) {
    const ask = answer => async () => {
      try { await api("/api/section/answer", { name: f.name, unit, answer, revision: rev }); featureCache.delete(f.name); route(); }
      catch (e) { msg.textContent = String(e.message || e); }
    };
    const re = el("button", { type: "button", id: "unit-reopen-" + unit, title: why, onclick: ask("reopened") }, "Reopen");
    const ok = el("button", { type: "button", id: "unit-accept-" + unit, title: why, onclick: ask("accepted") }, "Accept as it is");
    re.disabled = ok.disabled = !!why;
    box.append(el("div", { class: "sec-unit" }, el("span", {}, `${unit}: done, affected by the new revision`), re, ok));
  }
  box.append(el("div", { class: "dim small" }, "Answering moves nothing until the next run of the build skill."), msg);
  return box;
}

// The flags, reasons and unit answers of one section's card (its documents are the card's chips, overview.js).
function sectionBody(f, s, open) {
  const run = s.running;
  const body = el("div", { class: "sec-body" });
  for (const st of s.stale || []) {
    body.append(el("div", { class: "sec-flag" }, "⚠ " + st.reason, (st.units || []).length ? " possibly affected: " + st.units.join(", ") : ""));
  }
  if (s.key === "review") body.append(reviewChips(f));
  if (s.state === "blocked") {
    body.append(el("div", { class: "sec-why" }, "Can't start yet: " + (s.missing || "")));
    if (s.supplies && SECTION_LABELS[s.supplies] && !(sectionByKey(f, s.supplies) || {}).running) {
      const b = el("button", { type: "button", title: `Starts ${SECTION_LABELS[s.supplies]}, which supplies what ${s.label} needs` }, "Start " + SECTION_LABELS[s.supplies]);
      b.addEventListener("click", () => open(s.supplies));
      body.append(b);
    }
  }
  if (run) body.append(el("div", { class: "sec-why" }, `${run.name || "A session"} is already running: open it from Active sessions, or stop it.`));
  if (s.key === "build") body.append(coderPanel(f), unitPanel(f)); // coder.js
  if (s.key === "merge" && f.iteration) body.append(iterationBringBody(f)); // iterations.js
  return body;
}

// The running marker and the Start / Revise / Back buttons of one section's row.
function sectionButtons(f, s, slot, clear, open) {
  if (f.iteration && s.key === "merge") return iterationBringButtons(f, s, open); // iterations.js: Bring, or Resolve with Claude
  const merged = featureMerged(f);
  const chain = s.chain || [];
  const primary = s.next || chain[0];
  const run = s.running;
  const acts = el("div", { class: "sec-acts" });
  if (run) acts.append(el("span", { class: "sec-run" }, "running"));
  const btns = el("div", { class: "sec-btns" });
  const reason = s.canStart ? "" : s.state === "blocked" ? (s.missing || "Can't start yet") : s.state === "skipped" ? ["Marked not needed", s.why].filter(Boolean).join(": ")
    : run ? `${run.name || "A session"} is already running: open it from Active sessions, or stop it` : "It can't be started now";
  const lite = s.key === "plan" ? el("select", { class: "sec-variant", id: "plan-variant", "aria-label": "Full plan or lite brief", title: "Full plan is the default" },
    el("option", { value: "" }, "Full plan"), el("option", { value: "lite" }, "Lite brief")) : null;
  const noBreakdown = s.key === "build" && !((sectionByKey(f, "breakdown") || {}).docs || []).length;
  const startBtn = id => {
    const again = s.state === "done" && !s.next;
    const text = chain.length > 1 ? `Start ${skillName(id)}` : "Start";
    const b = el("button", { type: "button", class: id === primary ? "primary" : "", title: reason || id },
      noBreakdown && id === primary ? "From the brief" : again ? text + " again" : text);
    if (id === primary) b.id = "start-" + s.key;
    b.disabled = !!reason;
    b.addEventListener("click", () => open(s.key, lite && lite.value === "lite" && id === primary ? { variant: "lite" } : { step: id }));
    return b;
  };
  const backBtn = () => {
    const g = el("button", { type: "button", id: "back-" + s.key, title: "Opens the revise-or-start-fresh choice" }, "Go back to Planning");
    g.addEventListener("click", () => slot.replaceChildren(backDialog(f, clear)));
    return g;
  };
  if (merged) {
    if (s.key === "merge") btns.append(el("span", { class: "sec-why" }, "A merged feature can't go back to Planning."));
  } else {
    if (s.key === "plan" && hasPlanDoc(f) && s.state !== "blocked") {
      const b = el("button", { type: "button", id: "start-plan", class: s.state === "done" ? "" : "primary", title: reason }, "Revise or start fresh");
      b.disabled = !!run;
      b.addEventListener("click", () => slot.replaceChildren(backDialog(f, clear)));
      btns.append(b);
    } else if (s.state !== "blocked") {
      if (s.next) btns.append(el("span", { class: "sec-next" }, "Next: " + skillName(s.next)));
      if (noBreakdown) {
        const fromBd = el("button", { type: "button", title: "Starts Task Breakdown" }, "From the breakdown");
        fromBd.addEventListener("click", () => open("breakdown"));
        btns.append(fromBd);
      }
      for (const id of chain) btns.append(startBtn(id));
      if (lite) btns.append(lite);
    }
    if (reason && s.state !== "blocked") btns.append(el("span", { class: "sec-why" }, reason));
    if ((s.key === "review" || s.key === "merge") && hasPlanDoc(f)) btns.append(backBtn());
  }
  acts.append(btns);
  return acts;
}

// Needed / Not needed: whether the section is part of this feature's route (stages.sh, through /api/stages).
function neededBox(f, s) {
  const prow = ((f.profile && f.profile.stages) || []).find(r => r.key === s.key);
  const locked = !prow || prow.locked || s.skipped === "legacy" || s.skipped === "iteration" || (!!f.iteration && s.key === "merge");
  const needed = el("input", { type: "checkbox", id: "needed-" + s.key, "aria-label": "Needed" });
  needed.checked = !prow || !!prow.on;
  needed.disabled = locked;
  if (locked) needed.title = s.why || (prow && prow.why) || (f.iteration && s.key === "merge" ? "An iteration is always brought into its feature." : "This section can't be left out.");
  needed.addEventListener("change", async () => {
    needed.disabled = true;
    if (typeof noteRowPositions === "function") noteRowPositions(f.name); // overview.js
    try { await api("/api/stages", { name: f.name, stage: s.key, on: needed.checked }); featureCache.delete(f.name); route(); }
    catch (e) { alert(e.message || e); needed.checked = !needed.checked; needed.disabled = false; }
  });
  return el("label", { class: "sec-needed" }, needed, " Needed");
}

// ------------------------------------------------------------- a started session, live
// A session Start opened has a tab on the Features page (see workflowTabs) that
// shows what it is doing (each tool call, prompt and reply, as its Tatty mod
// reports them), its questions to answer in place, and a box to message it. Its
// feature's page points to the tab. Events come from app.js's stream
// ("tt-event"); history is replayed when the page connects, so the panel can be
// drawn at any time.

const sessionEvents = new Map(); // tag -> [activity / ask / say events]
const sessionInfo = new Map();   // tag -> the latest "session" event
const LIVE = new Set(["starting", "running", "lost", "unseen"]);
const livePanels = new Map();    // tag -> the panel on screen: { tag, update(ev) }
const statusViews = new Map();   // tag -> the statuses shown elsewhere (the feature page's lines): [{ update() }]
const addStatusView = (tag, view) => { if (!statusViews.has(tag)) statusViews.set(tag, []); statusViews.get(tag).push(view); };
const usageViews = new Map();    // tag -> the usage widget on screen: { tag, update(usage) }

document.addEventListener("tt-event", e => {
  const ev = e.detail;
  if (!ev.tag) return;
  let moved = false; // the session is new, or its status changed
  if (ev.type === "session") {
    const was = sessionInfo.get(ev.tag);
    moved = !was || was.status !== ev.status;
    sessionInfo.set(ev.tag, ev);
    const usage = usageViews.get(ev.tag);
    if (usage) usage.update(ev.usage);
  }
  else {
    if (!sessionEvents.has(ev.tag)) sessionEvents.set(ev.tag, []);
    sessionEvents.get(ev.tag).push(ev);
  }
  const panel = ev.closed ? null : livePanels.get(ev.tag); // (a closed tab is going: nothing to redraw)
  if (panel) panel.update(ev);
  if (!ev.closed) for (const line of statusViews.get(ev.tag) || []) line.update();
  if (ev.type !== "session") return;
  // The tabs: a closed one goes (here or in another window), a new one comes, a dot changes.
  if (ev.closed) {
    tabList.delete(ev.tag);
    if (parseRoute().tag === ev.tag) location.hash = "#home";
  }
  else if (!tabList.has(ev.tag) && ev.feature) loadTabsSoon();
  else if (tabList.has(ev.tag)) tabList.set(ev.tag, ev);
  if (pageEls.home.classList.contains("on")) drawTabs();
  // a session of the feature on screen started, or changed: its page says so (once,
  // however many session events arrive together, as on a reconnect's replay)
  const r = parseRoute();
  if (moved && r.page === "feature" && !r.doc && ev.feature === r.name) {
    clearTimeout(redrawSoon);
    redrawSoon = setTimeout(() => refreshFeature(r.name), 300); // (read again behind the page: not the page thrown away, as the Decide page's answers would be)
  }
});
let redrawSoon = null;

const TOOL_ICONS = { Read: "📄", Edit: "✏️", Write: "📝", Bash: "⌨️", Grep: "🔎", Glob: "🗂️", Agent: "🤖", Skill: "🧩", WebFetch: "🌐", AskUserQuestion: "❓", TodoWrite: "☑️" };

// What a started session is doing, as [words, chip colour, mode, since (ms), how many]:
// the mode (starting, thinking, tool, agents, waiting, ask, idle, lost, ended) picks the bar's
// colour and motion (see .statebar in style.css). A mod that reports turns and
// subagents (s.turn, s.agents) is exact: the main loop may have ended its turn and
// still be waiting on subagents it started in the background, which is not idle.
// An older mod reports neither, and the activity feed is all there is to go on.
const AGENT_ACTIVE = new Set(["pending", "running", "waiting"]);
// A tool call in words that match what Tatty acts out for it (the desktop Tatty's states,
// App.xaml.cs's Doing): reading, writing, running a command, delegating.
const TOOL_KINDS = [
  [["Read", "Grep", "Glob", "LS", "WebFetch", "WebSearch", "NotebookRead"], "Reading"],
  [["Edit", "Write", "MultiEdit", "NotebookEdit"], "Writing"],
  [["Bash", "BashOutput", "PowerShell", "KillShell", "KillBash"], "Running"],
  [["Task", "Agent"], "Delegating"],
];
const TOOL_DOING = tool => (TOOL_KINDS.find(([tools]) => tools.includes(tool)) || [, "Working"])[1] + ": " + tool;
const activeAgents = s => (s.agents || []).filter(a => AGENT_ACTIVE.has(a.status));

function sessionStatus(s, events) {
  const asks = events.filter(ev => ev.type === "ask" && !answers.has(ev.id));
  if (s.status === "ended") return ["Ended", "done", "ended", 0, 1];
  if (s.status === "unseen") return ["Can't see this session (Tatty's plugin isn't loaded in it)", "bad", "lost", 0, 1];
  if (s.status === "lost") return ["Not heard from for a while", "bad", "lost", 0, 1];
  if (s.status === "starting") return ["Opening the session", "now", "starting", (s.started || 0) * 1000, 1];
  if (asks.length) return ["Waiting for your answer", "bad", "ask", (asks[0].ts || 0) * 1000, 1];
  const acts = events.filter(ev => ev.type === "activity");
  const last = acts[acts.length - 1];
  const done = new Set(acts.filter(a => a.kind === "tool-done").map(a => a.id));
  const running = [...acts].reverse().find(a => a.kind === "tool" && !done.has(a.id));
  const agents = activeAgents(s);
  if (agents.length) {
    const since = Math.min(...agents.map(a => a.since || Date.now() / 1000)) * 1000;
    const words = agents.length === 1
      ? `Delegating to a subagent: ${agents[0].type || "agent"}${agents[0].description ? " · " + agents[0].description : ""}`
      : `Delegating to ${agents.length} subagents`;
    return [words, "now", "agents", since, agents.length];
  }
  if (running) return [`${TOOL_DOING(running.tool)}${running.text ? " · " + running.text : ""}`, "now", "tool", (running.ts || 0) * 1000, 1];
  // The turn is over but a command it started in the background is still going: the session
  // carries on when it finishes, so it is waiting on the command, not on the person.
  const shells = s.shells || [];
  if (s.turn === false && shells.length) {
    const since = Math.min(...shells.map(x => x.since || Date.now() / 1000)) * 1000;
    const what = x => x.description || x.command || "";
    const words = shells.length === 1
      ? `Waiting on a command${what(shells[0]) ? " · " + what(shells[0]) : ""}`
      : `Waiting on ${shells.length} commands`;
    return [words, "now", "waiting", since, shells.length];
  }
  if (s.turn !== undefined) {
    return s.turn ? ["Thinking", "now", "thinking", (s.turnSince || 0) * 1000, 1] : ["Idle: waiting for you", "todo", "idle", 0, 1];
  }
  if (!last || last.kind === "reply") return ["Idle: waiting for you", "todo", "idle", 0, 1];
  return ["Working", "now", "thinking", (last.ts || 0) * 1000, 1];
}

// ---- showing the status: the chip's words with moving dots and the time in it, and the
// bar along the card's top edge. Both are repainted only when what they say changes,
// so their animations aren't restarted by every event.

const MOVING = new Set(["starting", "thinking", "tool", "agents", "waiting"]);

function elapsed(since) {
  const sec = Math.max(0, Math.floor((Date.now() - since) / 1000));
  if (sec < 60) return sec + "s";
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, "0")}s`;
  return `${Math.floor(sec / 3600)}h ${String(Math.floor(sec / 60) % 60).padStart(2, "0")}m`;
}

const timeNode = since => since ? el("span", { class: "st-time", "data-since": String(since) }, elapsed(since)) : "";

setInterval(() => {
  if (document.hidden) return;
  for (const n of document.querySelectorAll(".st-time[data-since]")) n.textContent = elapsed(+n.dataset.since);
}, 1000);

// The bar: a track along the top of a card with up to four comets that sweep left to right.
const stateBar = () => el("div", { class: "statebar", "data-mode": "idle", "data-n": "1", "aria-hidden": "true" }, el("i"), el("i"), el("i"), el("i"));

function paintBar(bar, st) {
  if (!bar) return;
  bar.dataset.mode = st[2];
  bar.dataset.n = String(Math.min(4, Math.max(1, st[4] || 1)));
}

function paintStatus(chip, bar, st) {
  paintBar(bar, st);
  const [text, cls, mode, since] = st;
  const key = [text, cls, mode].join("|");
  if (chip._key === key) return;
  chip._key = key;
  chip.className = "chip " + cls + " m-" + mode;
  chip.replaceChildren(el("span", { class: "st-label" }, text),
    MOVING.has(mode) ? el("span", { class: "st-dots", "aria-hidden": "true" }, el("i"), el("i"), el("i")) : "",
    mode === "ended" || mode === "lost" ? "" : timeNode(since));
}

// The subagents that are going, one chip each with the time it has been at it.
// The model a subagent runs on, short, and whether it is the one it was asked for. An
// alias it was asked for (sonnet) is met by an id of that family (...claude-sonnet-5-5);
// it is off only when the id names another family. A blank ask left the choice to the
// session, so there is nothing to compare, and an id we can't place in a family is let be.
const MODEL_FAMILIES = ["opus", "sonnet", "haiku", "fable"];
const modelFamily = m => MODEL_FAMILIES.find(f => String(m || "").toLowerCase().includes(f));
const agentModelShort = m => String(m || "").replace(/^[a-z]+\.anthropic\./, "").replace(/^claude-/, "");
const agentModelMismatch = a => {
  if (!a.model || !a.asked) return false;
  const want = MODEL_FAMILIES.includes(a.asked) ? a.asked : modelFamily(a.asked), got = modelFamily(a.model);
  return Boolean(want && got && want !== got);
};

function paintAgents(box, s) {
  const list = activeAgents(s);
  const key = list.map(a => [a.id, a.status, a.description, a.model, a.asked].join("|")).join("\n");
  if (box._key === key) return;
  box._key = key;
  box.replaceChildren(...list.map(a => {
    const off = agentModelMismatch(a);
    const title = `${a.type}: ${a.description}` + (a.model ? `\nRuns on ${a.model}` + (a.asked ? `; asked for ${a.asked}` : "; the session's choice") : "");
    return el("span", { class: "agent-chip" + (off ? " warn" : ""), title },
      spinnerMark("sp-mark"), el("strong", {}, a.type || "agent"), a.description ? " · " + a.description : "", " ",
      a.model ? el("span", { class: "dim small mono agent-model" }, (off ? "⚠ " : "") + agentModelShort(a.model) + " ") : "",
      timeNode((a.since || 0) * 1000));
  }));
  box.hidden = !list.length;
}

function activityRow(ev, rows) {
  if (ev.type === "say") return el("li", { class: "act you" }, el("span", { class: "who" }, "You"), el("span", {}, ev.text));
  if (ev.kind === "tool") {
    const li = el("li", { class: "act tool running", "data-id": ev.id },
      el("span", { class: "icon" }, TOOL_ICONS[ev.tool] || "•"), el("strong", {}, ev.tool), el("span", { class: "dim" }, ev.text || ""),
      el("span", { class: "state" }, "…"));
    rows.set(ev.id, li);
    return li;
  }
  if (ev.kind === "tool-done") {
    const li = rows.get(ev.id);
    if (li) { li.classList.remove("running"); li.classList.toggle("failed", !ev.ok); li.querySelector(".state").textContent = ev.ok ? "✓" : "✗"; }
    return null;
  }
  if (ev.kind === "prompt") return el("li", { class: "act you" }, el("span", { class: "who" }, "Prompt"), el("span", {}, ev.text));
  if (ev.kind === "reply") {
    const body = mdNode(ev.text);
    linkIds(body, ev.feature || (sessionInfo.get(ev.tag) || {}).feature);
    const li = el("li", { class: "act reply", "data-ts": String(ev.ts || "") }, el("span", { class: "who" }, "Claude"), body);
    if (ev.text.split("\n").length > 8 || ev.text.length > 700) {
      li.classList.add("folded");
      li.append(el("button", { type: "button", class: "more", onclick: e => { li.classList.toggle("folded"); e.target.textContent = li.classList.contains("folded") ? "More" : "Less"; } }, "More"));
    }
    return li;
  }
  return el("li", { class: "act" }, ev.text || "");
}

// A new row in the history: it opens out at the top (the older rows slide down to make room as it grows) while it
// fades in, and is lit for a moment (.fresh, style.css). Like the status bar this is not gated on
// prefers-reduced-motion: the lit row and the "Latest first" caption say it with everything still.
function enterRow(li) {
  li.classList.add("fresh");
  setTimeout(() => li.classList.remove("fresh"), 2200);
  if (document.hidden || !li.isConnected) return;
  const h = li.getBoundingClientRect().height;
  li.style.overflow = "hidden";
  const a = li.animate([{ height: "0px", opacity: 0, transform: "translateY(-12px)" }, { height: h + "px", opacity: 1, transform: "none" }],
    { duration: 420, easing: "cubic-bezier(.2, .8, .2, 1)" });
  a.onfinish = a.oncancel = () => { li.style.overflow = ""; };
}

// A question just answered, in a session panel: its card shrinks into the small box and
// flies down to the top of "Previously answered", where it pops in and the boxes
// already there are pushed down with a bounce. The card's own place closes up under a
// spacer meanwhile. The motion is not gated on prefers-reduced-motion (see style.css).
const FLY_MS = 550, BOUNCE = "cubic-bezier(.34,1.56,.64,1)";

function settleAnswered(card, ask, ans, boxes, history) {
  const box = answeredBox(ask, ans), old = [...boxes.children];
  if (!card.isConnected || document.hidden) { card.remove(); boxes.prepend(box); history.hidden = false; return; }
  const from = card.getBoundingClientRect(), tops = old.map(b => b.getBoundingClientRect().top);
  const spacer = el("div", { class: "abox-spacer" });
  spacer.style.height = from.height + "px";
  const cardLayer = card.cloneNode(true), boxLayer = box.cloneNode(true);
  cardLayer.classList.remove("nudge");
  card.replaceWith(spacer);
  box.style.visibility = "hidden";
  boxes.prepend(box);
  history.hidden = false;
  old.forEach((b, i) => {
    const d = tops[i] - b.getBoundingClientRect().top;
    if (d) b.animate([{ transform: `translateY(${d}px)` }, { transform: "none" }], { duration: 450, easing: BOUNCE });
  });
  spacer.animate([{ height: from.height + "px" }, { height: "0px" }], { duration: 350, easing: "ease-out", fill: "forwards" });
  // the flying layer: the question card fades into the box as it shrinks
  boxLayer.style.cssText = "position:absolute;left:0;top:0;width:100%;margin:0;visibility:visible";
  cardLayer.style.cssText = "position:absolute;left:0;top:0;width:100%;margin:0";
  const ghost = el("div", { class: "abox-ghost" }, cardLayer, boxLayer);
  document.body.append(ghost);
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    ghost.remove(); spacer.remove();
    box.style.visibility = "";
    box.animate([{ transform: "scale(1.05)" }, { transform: "none" }], { duration: 300, easing: BOUNCE });
  };
  const t0 = performance.now();
  const lerp = (a, b, p) => a + (b - a) * p;
  const frame = now => {
    if (finished) return;
    const t = Math.min(1, (now - t0) / FLY_MS), p = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const to = box.getBoundingClientRect(); // measured each frame: the layout above is closing up
    const below = to.top > innerHeight - 8, top = Math.min(to.top, innerHeight - to.height - 8);
    const gs = ghost.style;
    gs.left = lerp(from.left, to.left, p) + "px";
    gs.top = lerp(from.top, top, p) + "px";
    gs.width = lerp(from.width, to.width, p) + "px";
    gs.height = lerp(from.height, to.height, p) + "px";
    cardLayer.style.opacity = String(Math.max(0, 1 - p / .6));
    boxLayer.style.opacity = String(Math.min(1, Math.max(0, (p - .3) / .5)));
    gs.opacity = below ? String(Math.min(1, Math.max(0, (1 - p) / .3))) : "1";
    if (t < 1) requestAnimationFrame(frame); else finish();
  };
  frame(t0);
  requestAnimationFrame(frame);
  setTimeout(finish, FLY_MS + 150);
}

function sessionPanel(f, s, showWhere, quiet, whereLabel = "Where it stands") {
  const tag = s.tag;
  const events = () => sessionEvents.get(tag) || [];
  const status = el("span", { class: "chip" });
  const bar = stateBar();
  const agents = el("div", { class: "live-agents", hidden: true });
  const doing = el("div", { class: "dim small live-meta" });
  const questions = el("div", { class: "live-questions" });
  const decide = el("a", { class: "go-btn waiting live-decide", "data-feature": f.name || "", id: "live-decide", hidden: true });
  paintDecideButton(decide, featureCache.get(f.name)); // (what is known now; it is painted again whenever the feature is read)
  const list = el("ol", { class: "activity" });
  const rows = new Map();
  const shownAsks = new Set();
  const say = el("textarea", { rows: 2, placeholder: "Message this session…  (Enter sends)" });
  const sent = el("span", { class: "dim small" });
  const send = async () => {
    const text = say.value.trim();
    if (!text) return;
    try { await api("/api/say", { text, tag }); say.value = ""; sent.textContent = "Sent; it reaches the session when it's ready."; } catch (e) { sent.textContent = String(e.message || e); }
  };
  say.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });

  const boxes = el("div", { class: "abox-list" });
  const history = el("div", { class: "live-answered", hidden: true }, el("h5", {}, "Previously answered"), boxes);
  const add = ev => {
    if (ev.type === "ask") {
      if (shownAsks.has(ev.id)) return;
      shownAsks.add(ev.id);
      if (answers.has(ev.id)) { // answered before this panel was drawn: straight into the history
        boxes.prepend(answeredBox(ev, answers.get(ev.id)));
        history.hidden = false;
        return;
      }
      const card = askCard(ev);
      card._answered = (ask, ans) => settleAnswered(card, ask, ans, boxes, history);
      questions.prepend(card); // newest on top, older ones further down
      return;
    }
    if (ev.type !== "activity" && ev.type !== "say") return;
    const li = activityRow(ev, rows);
    if (li) { // newest on top, as the questions are; one that arrives while the panel is on screen slides in
      list.prepend(li);
      while (list.children.length > 120) list.lastChild.remove();
      if (arriving) enterRow(li);
    }
  };
  // The fade along the list's foot says "older ones below, nothing there needs you": it is there only while the
  // list has more below what is in view, and goes once the end is in view.
  const edge = () => list.classList.toggle("more", list.scrollHeight - list.scrollTop - list.clientHeight > 4);
  list.addEventListener("scroll", edge, { passive: true });
  if (typeof ResizeObserver === "function") new ResizeObserver(edge).observe(list);
  // A session that was lost, never seen or has ended: open its conversation again (Resume), or, when there is none to
  // open, or it won't, start its section again as a new session that carries on from the feature's documents.
  const recover = el("div", { class: "live-recover small", hidden: true });
  const recoverNote = el("span", { class: "dim" });
  const recoverCall = async (path, button) => {
    button.disabled = true; recoverNote.textContent = "";
    try {
      await api(path, { tag });
      featureCache.delete(f.name || s.feature);
      loadTabsSoon();
      route();
    } catch (e) { recoverNote.textContent = String(e.message || e); button.disabled = false; }
  };
  const resumeBtn = el("button", { type: "button", class: "primary", id: "session-resume", title: "Open this session's Claude conversation again, where it stopped" }, "Resume");
  const continueBtn = el("button", { type: "button", id: "session-continue", title: "Start this step again in a new session, which reads the feature's documents and carries on from there" }, "Continue in a new session");
  resumeBtn.addEventListener("click", () => recoverCall("/api/session/resume", resumeBtn));
  continueBtn.addEventListener("click", () => recoverCall("/api/session/continue", continueBtn));
  recover.append(resumeBtn, continueBtn, recoverNote);
  const refresh = () => {
    const info = sessionInfo.get(tag) || s;
    recover.hidden = !(info.feature && ["lost", "unseen", "ended"].includes(info.status));
    resumeBtn.hidden = !info.claude;
    paintStatus(status, bar, sessionStatus(info, events()));
    paintAgents(agents, info);
    doing.textContent = `started ${ago(info.started)} · in ${info.project} · ${info.command}`;
    edge();
  };
  let arriving = false; // (what is replayed as the panel is drawn does not slide in)
  for (const ev of events()) add(ev);
  arriving = true;
  const ended = () => (sessionInfo.get(tag) || s).status === "ended";
  const panel = el("section", { class: "card live" }, bar,
    el("div", { class: "live-head" }, el("span", { class: "pulse" }), el("h4", {}, s.name), status,
      el("button", { type: "button", class: "right", title: whereLabel === "Overview" ? "Back to the feature's Overview, to start another step" : "The feature's steps, to start another", onclick: showWhere }, whereLabel)),
    agents, doing, recover, ended() ? "" : decide, questions,
    // the message box under the current question, then the history, newest first
    ended() ? "" : el("div", { class: "live-say" }, say, el("button", { type: "button", onclick: send }, "Send"), sent),
    list.childElementCount || !ended() ? list : el("p", { class: "dim small" }, "Nothing was reported."),
    history);
  if (!list.childElementCount && !ended()) list.append(el("li", { class: "act dim" }, "Waiting for the session to report in…"));
  refresh();
  if (quiet) return panel; // an ended session's record: nothing more will come
  livePanels.set(tag, {
    tag, update(ev) {
      if (list.firstChild && list.firstChild.classList.contains("dim")) list.firstChild.remove();
      add(ev);
      refresh();
      if (ev.type === "session" && ev.status === "ended") { featureCache.delete(f.name); route(); }
    },
  });
  return panel;
}

// The panel's derived states (lost, unseen) change with time, not events: ask again now and then.
setInterval(async () => {
  if ((!livePanels.size && !usageViews.size) || document.hidden || !["feature", "home"].includes(parseRoute().page)) return;
  try {
    for (const s of await api("/api/sessions")) {
      const was = sessionInfo.get(s.tag);
      sessionInfo.set(s.tag, s);
      if (tabList.has(s.tag)) tabList.set(s.tag, s);
      const usage = usageViews.get(s.tag), panel = livePanels.get(s.tag);
      if (usage) usage.update(s.usage);
      if (panel && (!was || was.status !== s.status)) panel.update({ type: "session", ...s });
    }
    if (pageEls.home.classList.contains("on")) drawTabs();
  } catch { /* the badge says so */ }
}, 10000);

// The feature's branch (Tatty makes one when a workflow starts) and, once the build is done, its pull / merge
// request: the Review step's merge phase (in Where it stands) walks through opening it; these buttons tell Tatty
// what happened when it can't see for itself (it looks with glab / gh when asked, and once when the page opens).
let mergePoll = 0; // the timer that looks for the request while the merge step is current (one at a time)
function mergeCard(f) {
  const m = f.merge || {};
  if (!m.branch && (!buildDone(f) || !f.project)) return "";
  const atMerge = !!m.branch && buildDone(f) && m.state !== "merged";
  // which branch the work is on: Tatty's record may be a branch it made or took, not the one the work went on
  const chooser = el("div", { class: "small" });
  const project = f.project || m.repo;
  if (project) api("/api/branch?name=" + encodeURIComponent(f.name) + "&project=" + encodeURIComponent(project)).then(b => {
    if (b.repo) chooser.replaceChildren(el("div", { class: "dim" }, m.branch ? "Wrong repository or branch?" : "Which branch is the work on?"), branchPicker(f, b, project, () => route()));
  }).catch(() => {});
  const act = async (action, extra = {}) => {
    try { await api("/api/merge", { name: f.name, action, ...extra }); featureCache.delete(f.name); route(); }
    catch (e) { alert(e.message || e); }
  };
  let card = null;
  const look = () => api("/api/merge", { name: f.name, action: "check" }).then(r => {
    if (r.state !== m.state) { featureCache.delete(f.name); route(); }
  }).catch(() => {});
  clearInterval(mergePoll);
  if (atMerge) {  // a quiet look at the host now and then (the server asks it no more often than every 30 s); the page is drawn again only if it found something new
    look();
    mergePoll = setInterval(() => { if (card && card.isConnected) look(); else clearInterval(mergePoll); }, 30000);
  }
  // the request itself: Go to MR once there is one, else Create merge request, which starts the merge session
  // (it opens the request with the skill chosen for this project in Settings, or the one Claude finds)
  const mrSlot = el("div", { id: "merge-start-slot" });
  let mrButton = "", mrSkill = "";
  if (m.url) mrButton = el("div", { class: "start-actions" }, el("a", { class: "go-btn", id: "merge-go", href: m.url, target: "_blank", rel: "noopener" }, "Go to MR"),
    typeof featureMrHref === "function" ? el("a", { class: "go-btn", id: "merge-view", href: featureMrHref(f.name) }, "View in Tatty") : "");
  else if (m.state !== "merged" && buildDone(f)) {
    const create = el("button", { type: "button", class: "primary", id: "merge-create" }, "Create merge request");
    const ms = sectionByKey(f, "merge");
    const run = ms && ms.running;
    if (run) { // a merge session is working on it now: say so where the person looks, with the way to it
      create.disabled = true; create.title = "A merge session is already running.";
      mrSlot.replaceChildren(el("div", { class: "small start-status", id: "merge-running", role: "status" }, spinnerMark("sp-mark"), " ",
        `Creating the merge request in ${run.name || "a Claude session"}: it is working on it now. `,
        el("a", { href: "#workflows/" + encodeURIComponent(run.tag) }, "Open the session"), "."));
    } else if (!ms || !ms.canStart) { // not yet: say why where it can be read (a greyed button's tooltip is easy to miss), and where to go
      const why = (ms && ms.missing) || "Finish the review (or skip it) first: the request is made in the Merge section.";
      create.disabled = true; create.title = why;
      mrSlot.replaceChildren(el("div", { class: "small st missing", id: "merge-blocked", role: "status" }, why,
        ms && ms.supplies && SECTION_LABELS[ms.supplies] ? ` Do ${SECTION_LABELS[ms.supplies]} first (or skip it) in the section list on the Overview.` : ""));
      if (ms && ms.supplies === "review") { // the review was done outside Tatty's record: let the person say so
        const mark = el("button", { type: "button", id: "merge-review-done" }, "Mark the review as done");
        mark.addEventListener("click", async () => {
          if (!confirm("Mark the review as done? Tatty records it as left out, and the merge step can start.")) return;
          mark.disabled = true;
          try { await api("/api/skip", { name: f.name, step: "review" }); featureCache.delete(f.name); route(); }
          catch (e) { mark.disabled = false; alert(e.message || e); }
        });
        mrSlot.append(el("div", { class: "start-actions" }, mark));
      }
    }
    else create.addEventListener("click", () => {
      try { openMergeStart(); } catch (e) { create.disabled = false; mrSlot.replaceChildren(el("p", { class: "st missing" }, "Couldn't open the merge request panel: " + String((e && e.message) || e))); }
    });
    function openMergeStart() {
      create.disabled = true;
      const label = create.textContent;
      create.replaceChildren(spinnerMark("sp-mark"), " Opening…");
      const status = el("div", { class: "small start-status", role: "status" }, spinnerMark("sp-mark"), " Getting the merge request ready: reading the project and its branches…");
      const ready = () => {
        create.textContent = label;
        status.replaceChildren("Choose the project and branch below, then press Start session.");
        status.classList.add("dim");
      };
      mrSlot.replaceChildren(status, startPanel(f, "merge", () => { mrSlot.replaceChildren(); create.disabled = false; create.textContent = label; }, { onReady: ready }));
      mrSlot.scrollIntoView({ block: "nearest" });
    }
    mrButton = el("div", { class: "start-actions" }, create);
    mrSkill = el("div", { class: "small dim", id: "merge-skill-note" },
      m.skill ? ["Opened with your skill ", el("code", {}, m.skill), ". "] : "Opened with whichever merge request skill Claude finds, else glab or gh. ",
      el("a", { href: "#settings" }, "Choose the skill in Settings"), ".");
  }
  card = el("section", { class: "card merge-card" + (atMerge && m.state !== "opened" ? " current" : "") }, el("h4", {}, "Branch and merge"),
    m.branch ? el("div", { class: "small" }, "Branch ", el("code", {}, m.branch), m.base ? [" from ", el("code", {}, m.base)] : "",
      m.state === "merged" ? el("span", { class: "chip done" }, "merged") : m.state === "opened" ? el("span", { class: "chip now" }, "request open") : "") : el("div", { class: "small dim" }, "No branch is recorded for this feature yet."),
    chooser,
    iterationsNotIn(f), // iterations.js: a warning, not a block
    m.url ? el("div", { class: "small" }, "Request: ", el("a", { href: m.url, target: "_blank", rel: "noopener" }, m.url)) : "",
    m.note ? el("div", { class: "small dim" }, m.note) : "",
    mrButton,
    mrSkill,
    mrSlot,
    atMerge ? el("div", { class: "start-actions" },
      el("button", { type: "button", id: "merge-check", onclick: () => act("check", { force: true }) }, "Check now"),
      el("button", { type: "button", id: "merge-opened", onclick: () => {
        const url = prompt("The pull / merge request's link (optional):", m.url || "");
        if (url !== null) act("opened", { url: url.trim() });
      } }, "I opened the request"),
      el("button", { type: "button", id: "merge-merged", onclick: () => act("merged") }, "Mark merged")) : "");
  return card;
}

// ------------------------------------------------------------- what waits on the person
// The Overview itself is in overview.js.
let sectionAsk = null; // set by the break's answer: { name }, so the strip asks which section starts next

// The feature's newest session that is running, as the latest session event says (its usage), or null.
function openSessionOf(f) {
  for (const s of f.sessions || []) {
    const info = sessionInfo.get(s.tag);
    const now = info ? { ...s, ...info, section: s.section || info.section } : s;
    if (now.status === "running" && !now.closed) return now;
  }
  return null;
}

// What wants the person now, in the Overview's Needs-you banner: open decisions or checks, the review's suggestions, the
// break, a validated unit, files to commit, and the choice of section after a break. "" when there is nothing.
function attentionStrip(f) {
  const lines = [];
  // label: the section the line is about, drawn as a tag before it (overview.css) and not part of its text
  const line = (label, ...kids) => lines.push(el("div", { class: "sec-attn-line", "data-label": label }, ...kids));
  // a question a session has asked and is stopped on: Answer goes to its card on the session's tab
  for (const a of asksFor(f.name)) {
    const here = parseRoute().tag === a.tag;
    line("Session", el("span", {}, `${a.session} is waiting for your answer: `, el("em", {}, a.headline)), " ",
      el("a", { class: "ask-waiting", href: a.href, onclick: here ? e => { e.preventDefault(); focusAsk(a.id); } : null }, "Answer"));
  }
  const w = waitingOn(f);
  if (w) {
    const kinds = ((f.decide || {}).kinds || []).map(k => k + "s").join(", ");
    const said = w.page === "validate" ? `${w.n} ${w.n === 1 ? "check waits" : "checks wait"} for your result.`
      : `${w.n} ${w.n === 1 ? "question waits" : "questions wait"} for your decision${kinds ? ` (${kinds})` : ""}.`;
    line(w.page === "validate" ? "Build" : "Plan", el("span", {}, said), " ", el("a", { id: "decide-waiting", href: w.href }, `${w.label} (${w.n})`));
  }
  const r = f.review || {};
  if (r.phase === "decide" && r.total > r.decided) {
    const n = r.total - r.decided;
    line("Review", el("span", {}, `${n} ${n === 1 ? "suggestion is" : "suggestions are"} waiting for your decision. `), el("a", { href: featureReviewHref(f.name) }, "Review suggestions"));
  }
  if (f.gate && !f.gate.answer) {
    const go = el("button", { type: "button", id: "gate-continue", class: "primary gate-pulse" }, "Continue");
    const skip = el("button", { type: "button", id: "gate-skip", title: f.gate.skippable ? "" : f.gate.why || "" }, "Skip");
    const stop = el("button", { type: "button", id: "gate-stop" }, "Stop here");
    skip.disabled = !f.gate.skippable;
    // With a session open: Continue in new session closes it and starts the next step in a new one (a small context),
    // and a line says how long and how full the open one is (usage.js sessionMeter), the button standing out once it is worn.
    const open = openSessionOf(f);
    const fresh = open ? el("button", { type: "button", id: "gate-continue-new",
      title: "Close this session and carry on in a new one, which starts with a small context" }, "Continue in new session") : null;
    const meter = open ? sessionMeter(open) : null;
    const buttons = [go, ...(fresh ? [fresh] : []), skip, stop];
    const restyle = () => {
      const worn = meter && meter.level > 0;
      fresh.classList.toggle("primary", worn);
      fresh.classList.toggle("gate-pulse", worn);
      go.classList.toggle("gate-pulse", !worn);
      go.classList.toggle("primary", !worn);
    };
    if (fresh) {
      restyle();
      // repainted as the session reports (statusViews); the banner drawn again drops the view of the one it replaced
      const view = { update() {
        if (!meter.node.isConnected) { const list = statusViews.get(open.tag) || [], i = list.indexOf(view); if (i >= 0) list.splice(i, 1); return; }
        const now = sessionInfo.get(open.tag);
        if (now) meter.update({ ...open, ...now, section: open.section || now.section });
        restyle();
      } };
      addStatusView(open.tag, view);
      // (an idle session at a break reports nothing, yet its age goes on: the line is read again while it is on screen)
      const tick = setInterval(() => { if (meter.node.isConnected) view.update(); else { clearInterval(tick); view.update(); } }, 30000);
    }
    for (const [b, choice, again] of [[go, "continue", false], [fresh, "continue", true], [skip, "skip", false], [stop, "stop", false]])
      if (b) b.addEventListener("click", () => gateAnswer(f, choice, buttons, again));
    line(PLAN_STAGES.includes(f.gate.label) ? "Plan" : "Break", el("span", {}, `Next: ${f.gate.label}.`), " ", ...buttons,
      !f.gate.skippable && f.gate.why ? el("span", { class: "dim small gate-why", id: "gate-why" }, f.gate.why) : "",
      meter ? meter.node : "");
  }
  const unit = unitGateCard(f); // unitgate.js
  if (unit) { unit.dataset.label = "Build"; lines.push(unit); }
  const commit = commitCard(f); // commit.js (an empty slot until its own look finds uncommitted files)
  if (commit) { commit.dataset.label = "Commit"; lines.push(commit); }
  if (sectionAsk && sectionAsk.name === f.name) {
    const row = el("div", { class: "sec-attn-line", id: "section-ask" }, el("span", {}, "Which section should start next?"));
    for (const s of f.sections || []) {
      if (!s.canStart) continue;
      row.append(" ", el("button", { type: "button", class: s.suggested ? "primary" : "", onclick: () => {
        sectionAsk = null;
        startSectionOf(f.name, s.key); // overview.js: the section's card, then its Start panel (from another page, the Overview first)
      } }, `Start ${s.label || SECTION_LABELS[s.key] || s.key}`));
    }
    lines.push(row);
  }
  return lines.length ? el("section", { id: "attention", class: "sec-attn" }, lines) : "";
}
// A document is read in View (a viewer made for its kind, dv-*.js through dv-page.js;
// the plain markdown for a kind without one) or changed in Edit (its markdown, saved back to
// the file). It opens in View; the choice is kept for the session.
const docMode = {
  get: () => (sessionStorage.getItem("tt-doc-mode") === "edit" ? "edit" : "view"),
  set: m => sessionStorage.setItem("tt-doc-mode", m),
};
let editing = null; // the editor on screen: { dirty() }
window.addEventListener("beforeunload", e => { if (editing && editing.dirty()) e.preventDefault(); });

const docUrl = (f, file) => `/api/doc?name=${encodeURIComponent(f.name)}&file=${encodeURIComponent(file)}`;

// d is the /api/doc answer; it is kept current as the document is saved or reloaded.
function editor(f, file, d, meta, changed) {
  const ta = el("textarea", { class: "doc-edit", spellcheck: "false", "aria-label": "Document markdown" });
  ta.value = d.text;
  let base = d.text;
  const note = el("span", { class: "small dim" });
  const save = el("button", { type: "button", onclick: () => write(d.updated) }, "Save");
  const revert = el("button", { type: "button", onclick: () => { ta.value = base; sync(); } }, "Revert");
  const fix = el("span", { class: "ed-fix" });
  const sync = () => {
    const dirty = ta.value !== base;
    save.disabled = revert.disabled = !dirty;
    note.className = "small dim";
    note.textContent = dirty ? "Unsaved changes" : "";
  };
  const adopt = (text, updated) => { base = text; d.text = text; d.updated = updated; if (meta) meta.updated = updated; changed(updated); };
  async function write(expected) {
    fix.replaceChildren();
    try {
      const r = await api("/api/doc/save", { name: f.name, file, text: ta.value, expected });
      adopt(ta.value, r.updated);
      sync();
      note.textContent = "Saved";
    } catch (e) {
      if (e.status !== 409) { note.className = "small st missing"; note.textContent = `Couldn't save: ${e.message || e}`; return; }
      note.className = "small st missing";
      note.textContent = "This document changed on disk since you opened it.";
      fix.replaceChildren(
        el("button", { type: "button", onclick: async () => { const cur = await api(docUrl(f, file)); write(cur.updated); } }, "Overwrite with mine"),
        el("button", { type: "button", onclick: async () => { const cur = await api(docUrl(f, file)); ta.value = cur.text; adopt(cur.text, cur.updated); fix.replaceChildren(); sync(); } }, "Load the disk version"));
    }
  }
  ta.addEventListener("input", sync);
  ta.addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); if (!save.disabled) write(d.updated); } });
  sync();
  editing = { dirty: () => ta.value !== base };
  return el("div", { class: "doc-editor" }, el("div", { class: "ed-bar" }, save, revert, note, fix), ta);
}

async function showDoc(f, file, main, at) {
  main.replaceChildren(el("p", { class: "dim" }, "Opening…"));
  editing = null;
  try {
    const meta = [...f.docList, ...f.notes].find(x => x.file === file);
    // A kind with a viewer (dv-page.js) is drawn from the feature's models, read beside the document
    const dvk = typeof dvKindOf === "function" ? dvKindOf(meta, file) : null;
    const models = dvViewerOf(dvk) ? dvFeature(f) : null;
    const d = await api(docUrl(f, file));
    let data = models ? await models : null;
    if (data && dvStale(data, file, d.updated)) data = await dvFeature(f, true);
    if (at) docMode.set("view"); // following a link to a heading: read it
    const body = el("div", { class: "doc-body" });
    const changedAt = el("span", { class: "dim small doc-changed" }, "changed " + ago(d.updated));
    const buttons = {};
    let stale = false; // the document was saved in Edit since its models were read
    // The plain page: the markdown, its IDs as links to their items (ids.js) and app.js's code bars
    const plain = () => { const n = mdNode(d.text); linkIds(n, f.name); codeActions(n); return n; };
    const render = async () => {
      const mode = docMode.get();
      for (const [m, b] of Object.entries(buttons)) b.classList.toggle("on", m === mode);
      editing = null;
      if (mode === "edit") {
        if (dv) dv.show(false);
        body.replaceChildren(editor(f, file, d, meta, u => { stale = true; changedAt.textContent = "changed " + ago(u); }));
        return;
      }
      if (dv && stale) {
        stale = false;
        body.replaceChildren(el("p", { class: "dim" }, "Opening…"));
        const next = await dvFeature(f, true);
        if (next && docMode.get() === "view") dv.update(next);
      }
      if (dv && dv.draw(body, at)) { at = ""; return; }
      at = "";
      if (dv) dv.show(false);
      body.replaceChildren(plain());
    };
    const pick = m => {
      if (m === docMode.get()) return;
      if (editing && editing.dirty() && !confirm("Discard your unsaved changes?")) return;
      docMode.set(m);
      render();
    };
    for (const [m, label] of [["view", "View"], ["edit", "Edit"]]) {
      buttons[m] = el("button", { type: "button", class: "mode-btn", title: m === "view" ? "Read it" : "Change its markdown", onclick: () => pick(m) }, label);
    }
    const head = el("div", { class: "doc-head" },
      el("h2", {}, meta ? (meta.doc || meta.name) : file),
      el("div", { class: "mode-toggle", role: "group", "aria-label": "Document mode" }, buttons.view, buttons.edit),
      changedAt,
      // a plan can be seen as a diagram (diagram.js; an older folder's "Tech Plan summary" is not one)
      meta && /Tech Plan$|Lite Brief$/.test(meta.doc || "") ? el("a", { class: "small", href: featureDiagramHref(f.name, "plan") }, "View as a diagram") : "",
      el("span", { class: "right" }, copyable(d.path)));
    const dv = data ? dvDoc({ f, file, kind: dvk.kind, name: dvk.name, data, head, fallback: plain }) : null;
    main.replaceChildren(head, dv ? dv.wrap(body) : body);
    await render();
    main.scrollTop = 0;
    return true;
  } catch (e) { main.replaceChildren(el("p", { class: "st missing" }, `Can't open ${file}: ${e.message || e}`)); return false; }
}
// The viewer a document's kind has (dv-page.js), or null; null too on a page without the viewers' scripts
const dvViewerOf = k => (typeof dvViewer === "function" ? dvViewer(k) : null);

// ------------------------------------------------------------- start

if (!companion) document.body.classList.add("full");
// The first page comes once app.js's boot knows which modes are installed.
booted.then(route);
