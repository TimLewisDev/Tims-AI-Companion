// Tatty's Jira board (#jira, the production mode's page): the person's
// open-sprint tickets in a column per status, as the sprint board has them. The
// board itself (cards you drag to another status, the ⋯ menu that moves or hides
// a column, the panel, Start workflow and Start lite) is taskboard.js's, which the
// Tasks page uses too; here is what is Jira's: where the tickets come from, what a
// card shows, what a drop does (a move in Jira) and the ticket's own panel. The
// server reads Jira's REST API with the person's own token (server.py's "Jira"):
// it costs no tokens and takes a moment, so the board is read as the page opens
// (and every few minutes while it is open), and each ticket's detail is read in the
// background after it. A drop moves the ticket in Jira.
// Uses app.js's $, el, api and mdNode, features.js's ago, chip and featureHref, and
// taskboard.js's makeTaskBoard.
"use strict";

let jiraBox = null;   // the page's element while it is on screen
let jiraNow = null;   // the last /api/jira answer
let jiraOpen = "";    // the key of the ticket in the panel, "" for none
let jiraNote = null;  // {text, bad}: how the last job went, said once under the header
let jiraTb = null;    // the taskboard.js board
let jiraInfo = null, jiraAct = null, jiraNotes = null; // the header's parts, filled again as the board changes
const jiraDetail = new Map(); // key -> the last /api/jira/issue answer
const jiraMoving = new Map(); // key -> {to, before}: a drop whose move Jira is still making, shown where it was dropped

const jiraBusy = job => !!jiraNow && (jiraNow.busy || []).includes(job);
const jiraIssue = key => (jiraNow && jiraNow.issues || []).find(i => i.key === key);
// A stack of tickets (Tatty's own, S1, S2, ...: Jira has no such thing) shows in its first ticket's column.
const jiraIsStack = id => /^S\d+$/.test(id || "");
const jiraStackItem = id => { for (const c of (jiraNow && jiraNow.columns) || []) for (const x of c.tasks) if (x.id === id) return x; return null; };
const jiraStackOf = key => { for (const c of (jiraNow && jiraNow.columns) || []) for (const x of c.tasks) if (x.cards && x.cards.some(t => t.key === key)) return x; return null; };
const jiraStackLabel = x => x.cards.length > 1 ? `${x.key} +${x.cards.length - 1}` : x.key || x.id;
// A status's column id, as the server makes it (jira_status_key).
const jiraStatusKey = s => String(s || "").toLowerCase().split(/\s+/).filter(Boolean).join(" ");
// The folder name the server gives a ticket's feature when none is typed: the key (the summary is its subheading).
const jiraName = i => i.key;
const typeClass = t => /bug/i.test(t) ? "bad" : /story/i.test(t) ? "done" : "now";
// How long a job has been running, counted up each second (the server says when it began).
const jiraSince = job => el("span", { class: "jsince", "data-since": String((jiraNow.since || {})[job] || Date.now() / 1000) });
function tickSince() {
  for (const s of document.querySelectorAll(".jsince")) s.textContent = `${Math.max(0, Math.round(Date.now() / 1000 - Number(s.dataset.since)))} s`;
}
setInterval(tickSince, 1000);

async function renderJira(box) {
  jiraBox = box;
  try { jiraNow = await jiraLoad(); } catch (e) {
    box.replaceChildren(el("div", { class: "jira-page pad" }, el("p", {}, "Can't read the board: " + e.message)));
    return;
  }
  if (!jiraTb || jiraTb.isGone()) jiraTb = makeTaskBoard(jiraOptions(box));
  drawJira();
  jiraReadIfOld(120);
}

// Read the board again when it is older than `secs` (or was never read): Jira costs nothing to ask.
async function jiraReadIfOld(secs) {
  if (!jiraBox || !jiraBox.classList.contains("on") || !jiraNow || !jiraNow.connected || jiraBusy("board")) return;
  if (document.querySelector(".tmenu, .tghost")) return; // a menu is open or a card is being dragged: the next minute will do
  if (jiraNow.fetchedAt && Date.now() / 1000 - jiraNow.fetchedAt < secs) return;
  await refreshJira();
}
setInterval(() => jiraReadIfOld(300), 60000);

// /api/jira, and the open ticket's kept detail if it has none yet (that costs nothing).
async function jiraLoad() {
  const b = await api("/api/jira");
  if (jiraOpen && !jiraDetail.has(jiraOpen) && (b.cached || []).includes(jiraOpen)) {
    try { jiraDetail.set(jiraOpen, await api("/api/jira/issue?key=" + encodeURIComponent(jiraOpen))); } catch { /* drawn as not loaded */ }
  }
  return b;
}

// What taskboard.js asks of this page (see its header).
function jiraOptions(box) {
  return {
    box, id: "jira", item: "jira", noun: "ticket", client: "",
    load: async () => { jiraNow = await jiraLoad(); return jiraData(); },
    cardBody: x => [
      el("div", { class: "tcard-top" }, chip(x.type || "Issue", typeClass(x.type)), el("span", { class: "jkey" }, x.id)),
      el("div", { class: "tsum" }, x.title),
      el("div", { class: "jmeta dim small" }, [x.priority, x.parent && x.parent.summary].filter(Boolean).join(" · "))],
    cardClass: x => jiraBusy("move:" + x.id) ? "tmoving" : "",
    open: key => jiraIsStack(key) ? openStack(key) : openTicket(key),
    // A drop in the same status only places the card; in another, Jira moves the ticket (a transition, which
    // takes a few seconds): it stays where it was dropped meanwhile and goes back if Jira won't.
    move: jiraDrop,
    canDrop: id => jiraIsStack(id) ? !(jiraStackItem(id) || { cards: [] }).cards.some(t => jiraBusy("move:" + t.key)) : !jiraBusy("move:" + id),
    // Stacks: Tatty's own record (nothing is asked of Jira), except that a ticket dragged out of one onto
    // another column is moved there in Jira, as any card is.
    stackOp: async (op, body) => {
      jiraNow = await api("/api/jira/stack", { op, ...body });
      if (op === "remove" && body.to) await jiraDrop(body.id, body.to, body.before || null);
      return jiraNow;
    },
    stackLabel: jiraStackLabel,
    stackNoun: "ticket",
    ops: { move: true, hide: true },
    colOp: async body => {
      const from = jiraNow.columns.findIndex(c => c.id === body.id);
      const edit = body.op === "move" ? { op: "move", status: body.id, dir: Math.sign(body.index - from) } : { op: body.op, status: body.id };
      jiraNow = await api("/api/jira/layout", edit);
      return jiraData();
    },
    empty: jiraEmpty,
    head: drawJiraHead,
    // (the open ticket is drawn again from what was read, unless a field in its panel is being typed in)
    afterRefresh: () => {
      const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest(".tpanel input, .tpanel textarea, .tpanel select");
      if (jiraOpen && !typing) showOpen();
      tickSince();
    },
    escape: closeTicket,
  };
}

// The board's data as taskboard.js wants it: the server's columns, with a ticket whose move is going on in
// the column it was dropped on.
function jiraData() {
  const b = jiraNow;
  const cols = b.columns.map(c => ({ ...c, tasks: [...c.tasks] }));
  for (const [key, drop] of [...jiraMoving]) {
    if (!jiraBusy("move:" + key)) { jiraMoving.delete(key); continue; }
    const from = cols.find(c => c.tasks.some(x => x.id === key)), dest = cols.find(c => c.id === drop.to);
    if (!from || !dest || from === dest) continue;
    const card = from.tasks.splice(from.tasks.findIndex(x => x.id === key), 1)[0];
    const at = drop.before ? dest.tasks.findIndex(x => x.id === drop.before) : -1;
    dest.tasks.splice(at < 0 ? dest.tasks.length : at, 0, card);
  }
  return { columns: cols, hidden: b.hidden || [], workflows: b.workflows || {}, started: b.started || {},
    options: { project: b.project || "", workdir: b.workdir || "" } };
}

async function jiraDrop(key, to, before) {
  if (jiraIsStack(key)) { // every ticket of it to that status (each one not there yet is a move in Jira)
    jiraNow = await api("/api/jira/stack-move", { stack: key, to, before: before && !jiraIsStack(before) ? before : (jiraStackItem(before) || {}).key || null });
    return;
  }
  if (jiraIsStack(before)) before = (jiraStackItem(before) || {}).key || null; // (a stack is placed by its first ticket)
  const from = jiraNow.columns.find(c => c.tasks.some(x => x.id === key));
  jiraNow = await api("/api/jira/reorder", { key, to, before });
  if (!from || from.id === to) return;
  const dest = jiraNow.columns.find(c => c.id === to);
  jiraMoving.set(key, { to, before });
  try { jiraNow = await api("/api/jira/move", { key, to: dest ? dest.name : to }); } catch (e) { jiraMoving.delete(key); throw e; }
}

function jiraEmpty() {
  const b = jiraNow, busy = jiraBusy("board");
  if (!b.connected) {
    return el("div", { class: "empty-state", id: "jira-connect-card" },
      el("p", {}, "Jira isn't connected."),
      el("p", { class: "dim small" }, "Add your site, your email and an Atlassian API token under Jira in ", el("a", { href: "#settings" }, "Settings"),
        ". Tatty then reads your tickets from Jira itself: no model, no tokens spent."));
  }
  if (!b.fetchedAt) {
    return el("div", { class: "empty-state" },
      el("p", {}, busy ? "Fetching your tickets from Jira…" : "No tickets fetched yet."),
      b.error ? el("p", { class: "st missing small" }, b.error) : "");
  }
  return b.issues.length ? null : el("div", { class: "empty-state" }, el("p", {}, "No tickets of yours in an open sprint."));
}

function drawJira() {
  if (!jiraBox || !jiraNow) return;
  jiraInfo = el("div", {});
  jiraAct = el("span", {});
  jiraNotes = el("div", { class: "jira-notes" });
  jiraTb.frame(el("div", { class: "home-head" }, jiraInfo, el("div", { class: "actions" }, jiraTb.filterField(), jiraAct)), jiraNotes);
  jiraTb.s.data = jiraData();
  drawJiraHead();
  jiraTb.drawBody();
  if (jiraOpen) showOpen();
  tickSince();
}

// The header and the notes under it, from jiraNow (the board below is drawn by taskboard.js).
function drawJiraHead() {
  if (!jiraInfo || !jiraNow) return;
  const b = jiraNow, busy = jiraBusy("board");
  const refresh = el("button", { type: "button", id: "jira-refresh", class: "primary", onclick: refreshJira }, busy ? "Refreshing…" : "Refresh");
  refresh.disabled = busy || !b.connected;
  const cost = b.usage && b.usage.seconds !== undefined ? ` · ${b.usage.seconds} s` : "";
  jiraInfo.replaceChildren(
    el("h2", {}, "Jira"),
    el("div", { class: "dim small" }, "Your tickets in the open sprints",
      b.site ? ` on ${b.site}` : "", b.fetchedAt ? `, fetched ${ago(b.fetchedAt)}${cost}` : ""),
    el("div", { class: "dim small jql", title: "Change it in Settings" }, b.jql));
  jiraAct.replaceChildren(refresh);
  const said = [];
  // What is running now.
  if (busy) said.push(el("p", { class: "home-note small jprogress", id: "jira-progress" }, spinnerMark("sp-mark"), " ",
    "Reading your tickets from Jira… ", jiraSince("board")));
  if (jiraBusy("details")) {
    const d = b.details || {};
    said.push(el("p", { class: "home-note small jprogress", id: "jira-details" }, spinnerMark("sp-mark"), " ",
      d.total ? `Reading the tickets' details: ${d.done} of ${d.total}…` : "Reading the tickets' details…"));
  }
  for (const job of (b.busy || []).filter(j => j.startsWith("move:"))) {
    said.push(el("p", { class: "home-note small jprogress" }, spinnerMark("sp-mark"), " ", `Moving ${job.slice(5)} in Jira… `, jiraSince(job)));
  }
  if (b.error) said.push(el("p", { class: "home-note small st missing", id: "jira-error" }, "The last refresh failed: " + b.error));
  if (jiraNote) said.push(el("p", { class: "home-note small " + (jiraNote.bad ? "st missing" : "ok") }, jiraNote.text));
  jiraNotes.replaceChildren(...said);
  tickSince();
}

// The board, header and open panel drawn again from jiraNow (after a job's answer, with no new read).
function redrawJira() {
  if (!jiraTb || !jiraNow) return;
  jiraTb.s.data = jiraData();
  drawJiraHead();
  jiraTb.drawBody();
}

// ------------------------------------------------------------- the ticket panel

async function openTicket(key) {
  jiraOpen = key;
  const kept = (jiraNow.cached || []).includes(key);
  if (!jiraDetail.has(key) && kept) {
    try { jiraDetail.set(key, await api("/api/jira/issue?key=" + encodeURIComponent(key))); } catch { /* drawn as not loaded */ }
  }
  showTicket(key);
  if (!kept && jiraNow.connected && !jiraBusy("issue:" + key)) { // not read yet: read it now rather than wait for the background read
    try { jiraNow = await api("/api/jira/issue", { key }); } catch (e) { if (e.status !== 409) jiraNote = { text: String(e.message || e), bad: true }; }
    if (jiraOpen === key) showTicket(key);
  }
}

function closeTicket() {
  jiraOpen = "";
  if (jiraTb) jiraTb.removePanel();
}

// The open panel drawn again: a ticket's, or a stack's.
function showOpen() {
  if (jiraIsStack(jiraOpen)) showStack(jiraOpen); else showTicket(jiraOpen);
}

function openStack(id) {
  jiraOpen = id;
  showStack(id);
}

// A stack's panel: its title (Tatty's own), what taskboard.js shows of a stack (its tickets in order, adding,
// taking out, the Ticket, Unstack) and Start (which reads any ticket not yet read, then writes the Ticket from them all).
function showStack(id) {
  const st = jiraStackItem(id);
  if (jiraTb) jiraTb.removePanel();
  if (!st || !jiraBox || !jiraBox.classList.contains("on")) { jiraOpen = ""; return; }
  const missing = st.cards.filter(t => !(jiraNow.cached || []).includes(t.key));
  const title = el("input", { id: "jira-stack-title", value: st.title, "aria-label": "The stack's title" });
  const said = el("span", { class: "small" });
  const rename = el("button", { type: "button", id: "jira-stack-rename", onclick: async () => {
    try { jiraNow = await api("/api/jira/stack", { op: "rename", stack: id, title: title.value }); said.className = "small ok"; said.textContent = "Saved."; redrawJira(); }
    catch (e) { said.className = "small st missing"; said.textContent = String(e.message || e); }
  } }, "Save");
  const load = missing.length ? el("div", { class: "jload" },
    el("p", { class: jiraBusy("details") ? "jprogress" : "dim small" }, jiraBusy("details") ? [spinnerMark("sp-mark"), " ", "Reading the tickets' details from Jira…"] :
      `${missing.length} of its ${st.cards.length} tickets ${missing.length === 1 ? "isn't" : "aren't"} read yet (${missing.map(t => t.key).join(", ")}). Start reads them and writes the feature's Ticket from them all.`)) : "";
  const start = jiraTb.startSection({
    id, noun: "stack", started: st.feature, name: st.key,
    project: jiraNow.project || "", workdir: jiraNow.workdir || "", stays: true,
    moves: `Each of its tickets still in a To Do status moves to In Progress in Jira.${st.kind === "bug" ? " Every ticket is a bug, so the feature suggests Debug first." : ""}`,
    send: fields => api("/api/jira/start", { stack: id, ...fields }),
    close: () => closeTicket(),
    cancelled: r => jiraTb.stripSay(`Workflow cancelled. The stack stays, and its tickets stay where they are in Jira. ${r.folder === "removed"
      ? "The empty feature folder was moved to features/.deleted." : r.folder === "archived" ? "The feature stays in Archived." : "The feature folder was kept."}`),
  });
  const panel = el("aside", { class: "tpanel tstack-p", role: "dialog", "aria-label": `Stack ${jiraStackLabel(st)}: ${st.title}`, tabindex: "-1" },
    el("div", { class: "jticket-head" },
      el("span", { class: "ttype-id" }, taskTypeIcon("Stack"), el("strong", {}, jiraStackLabel(st))), chip("Stack", "now"),
      el("span", { class: "dim small" }, "Kept in Tatty: Jira isn't changed by stacking"),
      el("button", { type: "button", class: "right", title: "Close (Esc)", "aria-label": "Close", onclick: closeTicket }, "×")),
    el("label", { class: "tfield" }, el("span", { class: "dim small" }, "Title"), title),
    el("div", { class: "start-actions" }, rename, said),
    load,
    jiraTb.stackSection({ st, ticket: () => api("/api/jira/stack-ticket?stack=" + encodeURIComponent(id)), start, unstacked: closeTicket }));
  jiraTb.showPanel(panel);
  tickSince();
}

// A ticket in a stack is started with its stack: the way to it, and out of it.
function inStackNote(i, st) {
  const why = st.feature ? `That stack has started (${st.feature}): its feature plans from the tickets it had.` : "";
  return el("div", { class: "start-panel", id: "jira-in-stack" },
    el("div", { class: "start-title" }, `In the stack ${jiraStackLabel(st)}`),
    el("div", { class: "small" }, st.title),
    el("div", { class: "small dim" }, why || "It becomes part of one feature when the stack is started."),
    el("div", { class: "start-actions" },
      el("button", { type: "button", onclick: () => openStack(st.id) }, "Open the stack"), " ",
      el("button", { type: "button", id: "jira-take-out", disabled: !!why, title: why || "Back on the board on its own",
        onclick: () => jiraTb.stackRun("remove", { stack: st.id, id: i.key }) }, "Take it out")));
}

// Move to: the statuses Jira offers this ticket (as of when it was loaded), one click each. When a workflow's
// request is opened the ticket goes to In Review by itself; QA Ready and Done are for the person to choose.
function moveRow(i, d) {
  const here = (i.status || "").toLowerCase();
  const targets = [...new Set((d.transitions || []).map(t => t.to || t.name).filter(Boolean))].filter(t => t.toLowerCase() !== here);
  if (!targets.length) return "";
  const busy = jiraBusy("move:" + i.key);
  return el("div", { class: "jmove small" }, el("span", { class: "dim" }, "Move to: "),
    targets.map(t => el("button", { type: "button", class: "jmove-to", "data-to": t, disabled: busy,
      onclick: () => moveTicket(i.key, t) }, t)));
}

function showTicket(key) {
  const i = jiraIssue(key);
  if (jiraTb) jiraTb.removePanel();
  if (!i || !jiraBox || !jiraBox.classList.contains("on")) { jiraOpen = ""; return; }
  const d = jiraDetail.get(key);
  const loaded = d && d.cached !== false;
  const loading = jiraBusy("issue:" + key);
  const load = el("button", { type: "button", id: "jira-load", onclick: () => loadTicket(key) },
    loading ? "Reading…" : loaded ? "Read again" : "Read it now");
  load.disabled = loading;
  const facts = loaded ? [["Priority", d.priority || i.priority], ["Assignee", d.assignee], ["Reporter", d.reporter],
    ["Parent", i.parent ? `${i.parent.key} ${i.parent.summary}` : ""], ["Labels", (d.labels || []).join(", ")],
    ["Components", (d.components || []).join(", ")], ["Fix versions", (d.fixVersions || []).join(", ")]].filter(f => f[1]) : [];
  const panel = el("aside", { class: "tpanel", role: "dialog", "aria-label": `${i.key}: ${i.summary}`, tabindex: "-1" },
    el("div", { class: "jticket-head" },
      chip(i.type || "Issue", typeClass(i.type)),
      i.url ? el("a", { href: i.url, target: "_blank", rel: "noopener", title: "Open in Jira" }, i.key + " ↗") : el("strong", {}, i.key),
      chip(i.status, i.statusCategory === "done" ? "done" : i.statusCategory === "inprogress" ? "now" : "todo"),
      el("button", { type: "button", class: "right", title: "Close (Esc)", "aria-label": "Close", onclick: closeTicket }, "×")),
    el("h3", {}, i.summary),
    loaded
      ? el("div", {},
        el("dl", { class: "jfacts small" }, facts.flatMap(([k, v]) => [el("dt", { class: "dim" }, k), el("dd", {}, v)])),
        moveRow(i, d),
        el("div", { class: "jdesc" }, mdNode(d.description || "*No description.*")),
        (d.subtasks || []).length ? el("div", {}, el("h4", {}, "Sub-tasks"),
          el("ul", {}, d.subtasks.map(t => el("li", {}, `${t.key} ${t.summary}`, t.status ? el("span", { class: "dim" }, ` (${t.status})`) : "")))) : "",
        (d.links || []).length ? el("div", {}, el("h4", {}, "Linked issues"),
          el("ul", {}, d.links.map(l => el("li", {}, el("span", { class: "dim" }, (l.relation || "relates to") + ": "), `${l.key} ${l.summary || ""}`)))) : "",
        el("div", { class: "dim small jfetched" }, `Copied from Jira ${ago(d.fetchedAt)}. `, load))
      : el("div", { class: "jload" },
        el("p", { class: loading || jiraBusy("details") ? "jprogress" : "" }, loading || jiraBusy("details") ? [spinnerMark("sp-mark"), " ", "Reading the ticket from Jira…"] : "Not read yet."),
        load),
    loaded ? (jiraStackOf(i.key) ? inStackNote(i, jiraStackOf(i.key)) : startSection(i)) : "");
  jiraTb.showPanel(panel);
  tickSince();
}

// Start workflow: the feature's name, the project and the folder the work is done in; then the
// server makes the folder, writes the ticket into it and moves the ticket (taskboard.js draws it).
function startSection(i) {
  return jiraTb.startSection({
    id: i.key,
    started: (jiraNow.started || {})[i.key],
    name: jiraName(i),
    project: jiraNow.project || "",
    workdir: jiraNow.workdir || "",
    moves: i.statusCategory === "todo" ? `${i.key} moves to In Progress in Jira.` : `${i.key} is ${i.status} already, so it stays as it is.`,
    stays: true,
    send: async fields => {
      const r = await api("/api/jira/start", { key: i.key, ...fields });
      jiraNow.started = { ...(jiraNow.started || {}), [i.key]: r.feature };
      return r;
    },
    close: () => closeTicket(),
    cancelled: r => jiraTb.stripSay(`Workflow cancelled. ${i.key} stays where it is in Jira. ${r.folder === "removed"
      ? "The empty feature folder was moved to features/.deleted." : r.folder === "archived" ? "The feature stays in Archived." : "The feature folder was kept."}`),
  });
}

// ------------------------------------------------------------- the jobs

async function refreshJira() {
  jiraNote = null;
  try { jiraNow = await api("/api/jira/refresh", {}); } catch (e) { if (e.status !== 409) alert(String(e.message || e)); }
  redrawJira();
}

async function loadTicket(key) {
  try { jiraNow = await api("/api/jira/issue", { key }); } catch (e) { if (e.status !== 409) alert(String(e.message || e)); }
  showOpen();
}

async function moveTicket(key, to) {
  try {
    jiraNow = await api("/api/jira/move", { key, to });
    jiraMoving.set(key, { to: jiraStatusKey(to), before: null });
  } catch (e) { if (e.status !== 409) alert(String(e.message || e)); }
  redrawJira();
  if (jiraOpen) showOpen();
}

// How a job went: the board and the ticket are read again (that costs nothing). The details land one after another
// as they are read, so those redraw once a moment, not once each.
let jiraSoon = null;
document.addEventListener("tt-event", async e => {
  const ev = e.detail;
  if (ev.type !== "jira") return;
  if (ev.job === "auth") return;
  if (!ev.busy && ev.job === "details" && !ev.ok) jiraNote = { text: ev.error, bad: true };
  if (!ev.busy && ev.job.startsWith("move:")) {
    jiraNote = { text: ev.ok ? ev.message : ev.error, bad: !ev.ok };
    jiraMoving.delete(ev.job.slice(5));
  }
  if (!ev.busy && ev.job.startsWith("issue:")) {
    if (ev.ok) jiraDetail.delete(ev.key);
    else jiraNote = { text: `Couldn't load ${ev.key}: ${ev.error}`, bad: true };
  }
  if (!jiraBox || !jiraBox.classList.contains("on") || !jiraTb) { jiraNow = null; return; }
  if (!ev.busy && ev.job.startsWith("issue:") && ev.ok) {
    clearTimeout(jiraSoon);
    jiraSoon = setTimeout(() => { if (jiraTb && jiraBox && jiraBox.classList.contains("on")) jiraTb.refresh(); }, 300);
    return;
  }
  await jiraTb.refresh();
});
window.addEventListener("hashchange", closeTicket);
