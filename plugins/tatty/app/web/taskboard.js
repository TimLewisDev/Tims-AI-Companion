// The board that Tatty's Tasks (tasks.js) and Jira (jira.js) pages share, as
// whiteboard.js is the one the design pages share: columns of cards you drag
// between (or move with Alt+arrows), a filter, the ⋯ menu of each column, the
// panel at the right, and the Start workflow section with the
// folder the work is done in. A page makes one with makeTaskBoard(o) and keeps
// what is its own: where the data comes from, what a card shows, what a drop
// does, and the panel's fields.
//
// o (the host's):
//   box, id, item   the page's element; the prefix of the board's DOM ids
//                   (id "tasks": #tasks-board, #tasks-filter, ...); of the panel's
//                   (item "task": #task-start,#task-workdir, ...)
//   noun            "task" or "ticket", for what the board says
//   client          sent with a cancel, so the host's own event isn't news to it
//   load()          the board's data, as { columns: [{ id, name, tasks[], cat? }],
//                   unsorted?: [], done?: columnId, backlog?: { total, items[] },
//                   hidden?: [{ id, name, count }], workflows, started, options }
//                   (a card is { id, title, ... })
//   cardBody(x)     the nodes on a card (the id, the title, ...); cardFoot(x) after
//                   the workflow line; cardClass(x) an extra class
//   open(id)        a click or Enter on a card
//   move(id, to, before)   what a drop does (a promise; it throws to refuse);
//                   canDrop(id, to) says no before it happens
//   ops             the column menu: { add, rename, move, remove, hide }; colOp(body)
//                   does one ({ op, id, value, index, to }) and may answer new data
//   foot(col)       the foot of a column ("+ Add a task"); railMore(col); unsortedNote
//   empty()         a node in place of the board, or null
//   head()          the host's header, drawn again whenever the data is new
//   reload()        (async) after new data, before the body is drawn
//   drawView(view)  the body for a view other than the board
//   afterRefresh(), onFilter(), escape(), newItem(), isOpen()
//   stackOp(op, body)   stacks (a promise; it throws to refuse): op make { ids }, add
//                   { stack, ids, before }, remove { stack, id, to, before }, reorder
//                   { stack, id, before }, unstack { stack }. Without it the board has
//                   no stacking. A stack is an item with cards: [card, ...] (and kind,
//                   "bug" when every card is a bug); stackLabel(x) is what its card
//                   calls it (its id by default); stackNoun, "card" or "ticket".
// Returns { s, frame, filterField, drawBody, drawBoard, card, wireCards, moveTask,
//   refresh, refreshSoon, say, stripSay, showPanel, removePanel, startSection,
//   workflowSection, wfWords, wfLine, stackSection, stackRun, destroy }; s is the state (data, view, filter, ...).
// Uses app.js's el, api and tell, and features.js's chip, copyable, featureHref,
// pickFolder, cancelWorkflow, cancelWorkflowText, sessionStatus, sessionInfo,
// sessionEvents and SECTION_LABELS; models.js's modelPicker.
"use strict";

const TB_MODE_SHORT = { starting: "opening", thinking: "working", tool: "working", ask: "waiting for you", waiting: "waiting on a command", idle: "idle", lost: "not heard from", ended: "ended" };
const TB_WORKFLOW_EVENTS = new Set(["session", "milestone", "ask", "answered"]);
const TB_STACK_ROWS = 4; // the cards a stack shows before "+N more"

function makeTaskBoard(o) {
  const ops = o.ops || {};
  const railKey = "tt-" + o.id + "-rail";
  const foldKey = "tt-" + o.id + "-folded";
  // localStorage can be refused; the backlog rail is then shown each time.
  const storedRail = () => { try { return localStorage.getItem(railKey) !== "off"; } catch { return true; } };
  const storeRail = on => { try { localStorage.setItem(railKey, on ? "on" : "off"); } catch { /* not remembered */ } };
  const storedFolds = () => { try { const v = JSON.parse(localStorage.getItem(foldKey) || "[]"); return new Set(Array.isArray(v) ? v.filter(x => typeof x === "string") : []); } catch { return new Set(); } };
  const storeFolds = () => { try { localStorage.setItem(foldKey, JSON.stringify([...s.folded].slice(-200))); } catch { /* not remembered */ } };
  const s = { data: null, view: "board", filter: "", drag: null, pending: false, note: "", bad: false, noteExtra: "", menu: null,
    moved: null, refocusAdd: null, rail: storedRail(), body: null, board: null, strip: null, live: null, filterBox: null, wfFill: null,
    picked: new Set(), folded: storedFolds(), allRows: new Set(), pickBar: null };
  let panelNodes = [];
  let refreshTimer = null;
  let gone = false;

  const columnOf = id => s.data.columns.find(c => c.id === id);
  const listName = id => id === "backlog" ? "Backlog" : id === "completed" ? "Completed" : (columnOf(id) || { name: id }).name;

  // ----------------------------------------------------------- stacks: what the board has
  const isStack = x => !!(x && Array.isArray(x.cards));
  const cardNoun = o.stackNoun || "card";
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  // Every item the board has drawn (a stack, or a card on its own): the columns, the backlog beside them, Not on a column.
  const itemsNow = () => { const d = s.data || {}; return [...(d.backlog ? d.backlog.items : []), ...(d.unsorted || []), ...(d.columns || []).flatMap(c => c.tasks)]; };
  const itemOf = id => itemsNow().find(x => x.id === id);
  const startedOf = x => x ? (x.feature || ((s.data || {}).started || {})[x.id] || "") : "";
  const stackLabel = x => o.stackLabel ? o.stackLabel(x) : x.id;
  const lockedWhy = st => st && startedOf(st) ? `${stackLabel(st)} has started: its feature plans from the ${cardNoun}s it had. Cancel its workflow to change them.` : "";
  const ownWhy = x => x && !isStack(x) && startedOf(x) ? `${x.id} has a workflow of its own: a ${cardNoun} goes into a stack before it is started.` : "";
  const openStacks = except => itemsNow().filter(x => isStack(x) && !startedOf(x) && x.id !== except);
  const stacking = () => !!o.stackOp && s.view === "board";

  // ----------------------------------------------------------- the frame

  // The page: the host's header, what goes above the board (problems), the
  // strip that says how the last change went, the body and the live region.
  function frame(head, above) {
    s.strip = el("div", { class: "run-strip", id: o.id + "-strip" });
    s.live = el("div", { class: "sr-only", "aria-live": "polite", id: o.id + "-live" });
    s.body = el("div", { class: "tasks-body" });
    o.box.replaceChildren(el("div", { class: "tasks-page", "data-view": s.view }, head, above || "", s.strip, s.body, s.live));
    drawStrip();
  }

  // The filter box: on the board it hides the cards that don't match; for the
  // lists the host asks its server.
  function filterField() {
    s.filterBox = el("input", { type: "search", id: o.id + "-filter", placeholder: "Filter (/)", "aria-label": `Filter ${o.noun}s`, value: s.filter });
    s.filterBox.addEventListener("input", () => {
      s.filter = s.filterBox.value;
      if (s.view === "board") applyFilter(); else if (o.onFilter) o.onFilter();
    });
    return s.filterBox;
  }

  function applyFilter() {
    if (!s.board) return;
    const words = s.filter.toLowerCase().split(/\s+/).filter(Boolean);
    for (const c of s.board.querySelectorAll(".tcard")) {
      c.hidden = !!words.length && !words.every(w => c.textContent.toLowerCase().includes(w));
    }
  }

  function drawBody() {
    closeMenu();
    if (s.view === "board") drawBoard(); else if (o.drawView) o.drawView(s.view);
  }

  // ----------------------------------------------------------- the board

  function drawBoard() {
    const d = s.data;
    const empty = o.empty && o.empty();
    if (empty) { s.board = null; s.body.replaceChildren(empty); return; }
    const cols = [];
    if (d.backlog && s.rail) cols.push(column({ id: "backlog", name: "Backlog", tasks: d.backlog.items, total: d.backlog.total, rail: true }));
    if ((d.unsorted || []).length) cols.push(column({ id: "unsorted", name: "Not on a column", tasks: d.unsorted, unsorted: true }));
    for (const c of d.columns) cols.push(column(c));
    if (ops.add) cols.push(addColumn());
    const tools = [];
    if (d.backlog) {
      tools.push(el("button", { type: "button", class: "trail-toggle", id: o.id + "-rail",
        title: s.rail ? "Hide the backlog beside the board" : "Show the backlog beside the board, to drag tasks from",
        onclick: () => { s.rail = !s.rail; storeRail(s.rail); drawBody(); } }, s.rail ? "‹ Hide backlog" : "Backlog ›"));
    }
    tools.push(el("span", { class: "dim small" }, "Drag a card to move it, or focus it and use Alt+arrows. Enter opens it.",
      o.stackOp ? ` Drop one on another to stack them; Ctrl+click picks several.` : ""));
    for (const h of d.hidden || []) {
      tools.push(el("button", { type: "button", class: "thidden", "data-col": h.id, title: `Show the ${h.name} column again`,
        onclick: () => colOp({ op: "show", id: h.id }) }, `Show ${h.name} (${h.count})`));
    }
    s.board = el("div", { class: "tboard", id: o.id + "-board" }, cols);
    s.pickBar = el("div", { class: "tpickbar", id: o.id + "-picked", role: "toolbar", "aria-label": `Picked ${cardNoun}s`, hidden: true });
    s.body.replaceChildren(el("div", { class: "tboard-tools" }, tools), s.board, s.pickBar);
    wireCards(s.board, true);
    applyFilter();
    drawPicks();
  }

  // ----------------------------------------------------------- picking (Ctrl/Shift+click), then Stack them
  function togglePick(id) {
    if (s.picked.has(id)) s.picked.delete(id); else s.picked.add(id);
    drawPicks();
  }

  function clearPicks() { s.picked.clear(); drawPicks(); }

  // The marks on the picked cards and the bar under the board: Stack them (the first picked is where the
  // stack goes), or add them to a stack.
  function drawPicks() {
    if (!s.pickBar) return;
    for (const id of [...s.picked]) if (!itemOf(id)) s.picked.delete(id);
    for (const n of s.board ? s.board.querySelectorAll(".tcard[data-id]") : []) {
      n.classList.toggle("tpicked", s.picked.has(n.dataset.id));
      n.setAttribute("aria-selected", String(s.picked.has(n.dataset.id)));
    }
    const ids = [...s.picked];
    s.pickBar.hidden = !ids.length || !stacking();
    if (s.pickBar.hidden) { s.pickBar.replaceChildren(); return; }
    const items = ids.map(itemOf);
    const stacks = items.filter(isStack), loose = items.filter(x => !isStack(x));
    const one = stacks.length === 1 && loose.length ? stacks[0] : null;
    const go = el("button", { type: "button", class: "primary", id: o.id + "-stack-them", disabled: ids.length < 2,
      title: one ? `Put the picked ${cardNoun}s in ${stackLabel(one)}` : `One stack of every picked ${cardNoun}, where ${ids[0]} is` },
      one ? `Add ${loose.length} to ${stackLabel(one)}` : "Stack them");
    go.addEventListener("click", async () => {
      go.disabled = true;
      const r = one ? await stackRun("add", { stack: one.id, ids: loose.map(x => x.id) }) : await stackRun("make", { ids });
      if (r) clearPicks();
    });
    const open = openStacks().filter(x => !s.picked.has(x.id));
    const into = open.length ? el("select", { id: o.id + "-pick-into", "aria-label": "Add the picked to a stack" },
      el("option", { value: "" }, "Add to a stack…"), open.map(x => el("option", { value: x.id }, `${stackLabel(x)} · ${x.title}`))) : "";
    if (into) into.addEventListener("change", async () => {
      if (!into.value) return;
      const r = await stackRun("add", { stack: into.value, ids });
      if (r) clearPicks();
    });
    s.pickBar.replaceChildren(el("strong", {}, `${ids.length} picked`), go, into,
      el("button", { type: "button", onclick: clearPicks }, "Clear"),
      el("span", { class: "dim small" }, "Ctrl+click or Shift+click picks more · Esc clears"));
  }

  // A change to the stacks, then the board read again; what happened in the strip. Returns the answer, or null.
  async function stackRun(op, body) {
    let r = null;
    const was = body.stack ? itemOf(body.stack) : null;
    try { r = await o.stackOp(op, body); } catch (e) { stripSay(String(e.message || e), true); await refresh(); return null; }
    await refresh();
    const st = itemOf((r && r.stack) || body.stack || "");
    const label = st ? stackLabel(st) : was ? stackLabel(was) : (body.stack || "");
    const n = (body.ids || []).length;
    const gone = r && r.dropped && r.dropped.length ? ` ${r.dropped.join(", ")} had no ${cardNoun}s left, so ${r.dropped.length === 1 ? "it was" : "they were"} put away.` : "";
    if (op === "make" && st) stripSay(`Stacked ${plural(st.cards.length, cardNoun)} into ${label}. Open it to name it, or drop more on it.${gone}`);
    else if (op === "add") stripSay(`${n === 1 ? body.ids[0] : plural(n, cardNoun)} added to ${label}.${gone}`);
    else if (op === "remove") stripSay(`${body.id} taken out of ${label}.${gone}`);
    else if (op === "unstack") stripSay(`${label} unstacked: its ${cardNoun}s are loose again, where it was.`);
    else if (op === "reorder") say(`${body.id} moved in ${label}`);
    return r || {};
  }

  async function unstack(st) {
    if (!confirm(`Unstack ${stackLabel(st)}? Its ${plural(st.cards.length, cardNoun)} go back on the board on their own, where it is.`)) return null;
    return stackRun("unstack", { stack: st.id });
  }

  function column(c) {
    const done = c.id === s.data.done;
    const total = c.total != null ? c.total : c.tasks.length;
    const head = el("div", { class: "tcol-head" },
      el("h3", {}, c.name, " ", el("span", { class: "dim tcount" }, String(total))),
      done ? el("span", { class: "dim small", title: "The last column is the done one: Clear done sends its tasks to Completed" }, "✓") : "",
      c.rail || c.unsorted || !(ops.rename || ops.move || ops.remove || ops.hide) ? "" : colMenuButton(c));
    const list = el("div", { class: "tcards", "data-list": c.id, role: "list", "aria-label": c.name }, c.tasks.map(card));
    const more = c.rail && total > c.tasks.length && o.railMore ? o.railMore(c, total) : "";
    const foot = c.unsorted ? (o.unsortedNote ? el("p", { class: "dim small" }, o.unsortedNote) : "") : (o.foot ? o.foot(c) : "");
    return el("section", { class: "tcol" + (done ? " tdone" : "") + (c.rail ? " trail" : "") + (c.unsorted ? " tunsorted" : ""), "data-col": c.id,
      "data-cat": c.cat || null }, head, list, more, foot);
  }

  // A card's feature in a few words (sections done · next section · session), for
  // its line; the server sends one for each started card that isn't done (data.workflows).
  function wfWords(w) {
    if (!w || w.missing) return null;
    const sess = w.session;
    let word = "no session";
    if (sess) {
      const [, , mode, , n] = sessionStatus(sessionInfo.get(sess.tag) || sess, sessionEvents.get(sess.tag) || []);
      word = mode === "agents" ? `${n} subagent${n > 1 ? "s" : ""} working` : TB_MODE_SHORT[mode] || sess.status;
    }
    const list = w.sections || [];
    const done = list.filter(x => x.state === "done" || x.state === "skipped").length;
    const next = w.suggested ? (SECTION_LABELS[w.suggested] || w.suggested) : "";
    return [`${done} of ${list.length} sections done`, next ? `Next: ${next}` : "Nothing to start", word];
  }
  function wfLine(id) {
    const words = wfWords(((s.data || {}).workflows || {})[id]);
    return words ? words.join(" · ") : "";
  }
  // The iterations of the feature a card started (iterations.js), as sub-rows under its line: each a link to its page.
  function wfIterations(id) {
    const its = ((((s.data || {}).workflows || {})[id] || {}).iterations) || [];
    return its.length ? el("div", { class: "small tb-iters" }, its.map(k => el("a", { class: "tb-iter" + (k.in ? " in" : "") + (k.live ? " live" : ""),
      href: featureHref(k.name), title: `${k.name}: ${k.title || ""}${k.in ? " (in the feature)" : ""}`, onclick: e => e.stopPropagation() },
      el("span", { class: "it-elbow", "aria-hidden": "true" }, "└"), taskTypeIcon(k.kind), el("b", {}, k.short), el("span", {}, k.title || "")))) : "";
  }

  function card(x) {
    if (isStack(x)) return stackCard(x);
    const started = x.feature || (s.data.started || {})[x.id];
    const node = el("div", { class: "tcard" + (o.cardClass ? " " + (o.cardClass(x) || "") : "") + (s.picked.has(x.id) ? " tpicked" : ""), tabindex: "0", role: "listitem", "data-id": x.id,
      "aria-label": `${x.id}: ${x.title}` },
      ...o.cardBody(x),
      started ? el("div", { class: "small jstarted" }, wfLine(x.id) || "Feature: " + started) : "",
      started ? wfIterations(x.id) : "",
      o.cardFoot ? o.cardFoot(x) : "");
    return setContextMenu(node, () => cardMenu(x, node, started)); // split.js
  }

  // How many of each type a stack holds, as icons with counts (the words in its tooltip).
  function mixNode(cards) {
    const n = new Map();
    for (const c of cards) { const k = taskTypeName(c.type); n.set(k, (n.get(k) || 0) + 1); }
    const words = [...n].map(([k, m]) => m === 1 ? `1 ${k.toLowerCase()}` : `${m} ${k === "Story" ? "stories" : k.toLowerCase() + "s"}`).join(", ");
    return el("span", { class: "tstack-mix", title: words }, [...n].map(([k, m]) => el("span", { class: "tstack-mixn" }, taskTypeIcon(k), String(m))));
  }

  function kindChip(x) {
    if (x.kind === "bug") return chip("Bug stack · Debug first", "bad");
    return new Set(x.cards.map(c => taskTypeName(c.type))).size > 1 ? chip("Mixed", "todo") : "";
  }

  // A stack on the board, as a tray: its face (the stack's ID, its title, what it holds, its workflow) over a
  // row for each of its cards, which can be folded away. The rows are the cards themselves: drag one out, or
  // to another place in the stack; click one to open it.
  function stackCard(x) {
    const started = startedOf(x);
    const n = x.cards.length, fold = s.folded.has(x.id), all = s.allRows.has(x.id);
    const again = () => { const fresh = stackCard(x); node.replaceWith(fresh); drawPicks(); fresh.focus(); };
    const toggle = el("button", { type: "button", class: "tstack-fold", "aria-expanded": String(!fold),
      title: fold ? `Show its ${cardNoun}s` : "Fold it to its face", "aria-label": fold ? "Unfold" : "Fold",
      onclick: e => { e.stopPropagation(); if (fold) s.folded.delete(x.id); else s.folded.add(x.id); storeFolds(); again(); } }, fold ? "▸" : "▾");
    const rows = (all ? x.cards : x.cards.slice(0, TB_STACK_ROWS)).map(c => stackRow(x, c));
    const more = !all && n > TB_STACK_ROWS ? el("button", { type: "button", class: "tstack-more",
      onclick: e => { e.stopPropagation(); s.allRows.add(x.id); again(); } }, `+${n - TB_STACK_ROWS} more`) : "";
    const qa = x.cards.filter(c => c.qa).length;
    const node = el("div", { class: "tcard tstack" + (fold ? " tstack-folded" : "") + (s.picked.has(x.id) ? " tpicked" : ""),
      tabindex: "0", role: "listitem", "data-id": x.id, "data-kind": x.kind || null, "data-started": started ? "1" : null,
      "aria-label": `Stack ${stackLabel(x)}: ${x.title}, ${plural(n, cardNoun)}` },
      el("div", { class: "tcard-top" },
        el("span", { class: "ttype-id" }, taskTypeIcon("Stack"), el("span", { class: "jkey" }, stackLabel(x))),
        el("span", { class: "tstack-top" }, toggle, el("span", { class: "dim small" }, plural(n, cardNoun)))),
      el("div", { class: "tsum tstack-title" }, x.title),
      n ? el("div", { class: "tstack-meta" }, mixNode(x.cards), kindChip(x),
        qa ? el("span", { class: "dim small", title: "Raised as bugs in QA mode" }, `${qa} from QA`) : "", started ? chip("Started", "now") : "") : "",
      started ? el("div", { class: "small jstarted" }, wfLine(x.id) || "Feature: " + started) : "",
      fold ? "" : el("div", { class: "tstack-rows" }, rows.length ? rows : el("div", { class: "dim small tstack-empty" }, `No ${cardNoun}s in it yet: drop some on it.`), more));
    return setContextMenu(node, () => cardMenu(x, node, started));
  }

  function stackRow(st, c) {
    const row = el("div", { class: "tstack-row", tabindex: "0", "data-card": c.id, "data-stack": st.id, title: `${c.id}: ${c.title}`,
      "aria-label": `${c.id}: ${c.title}, in ${stackLabel(st)}` },
      taskTypeIcon(c.type), el("span", { class: "jkey" }, c.id), el("span", { class: "tstack-t" }, c.title),
      c.qa ? el("span", { class: "tstack-qa", title: `Raised in QA as ${c.qa}` }, "QA") : "");
    return setContextMenu(row, () => rowMenu(st, c));
  }

  // Right-clicking a card in a stack: open it or its stack, take it out, copy its ID.
  function rowMenu(st, c) {
    const why = lockedWhy(st);
    return { label: `Ways to use this ${cardNoun}`, heading: c.id, items: [
      { label: "Open", ok: true, title: `Open this ${o.noun}'s panel`, run: () => o.open(c.id) },
      { label: `Open ${stackLabel(st)}`, ok: true, title: "Open its stack", run: () => o.open(st.id) },
      ...(o.stackOp ? [{ label: `Take out of ${stackLabel(st)}`, ok: !why, why, title: "Back on the board on its own, just after the stack",
        run: () => stackRun("remove", { stack: st.id, id: c.id }) }] : []),
      { label: `Copy ${c.id}`, ok: true, title: `Copy the ${o.noun}'s ID`, run: () => navigator.clipboard.writeText(c.id) }] };
  }

  // Right-clicking a card: open it, go to its feature, copy its ID, move it to another list; and stacking:
  // pick it, stack it with others, add it to a stack (or, on a stack: start it, unstack it).
  function cardMenu(x, node, started) {
    const list = node.parentElement && node.parentElement.dataset.list;
    const stack = isStack(x);
    const name = stack ? stackLabel(x) : x.id;
    const items = [{ label: "Open", ok: true, title: stack ? "Open the stack's panel" : `Open this ${o.noun}'s panel`, run: () => o.open(x.id) }];
    if (typeof started === "string" && started) {
      items.push({ label: "Go to its feature", ok: true, title: started, run: () => { location.hash = featureHref(started); } });
      // more work found on the feature it started: an iteration of that feature (iterations.js), built beside it
      for (const kind of ["Bug", "Task"]) items.push({ label: `Add a ${kind.toLowerCase()} to ${started}…`, ok: true, title: `A ${kind.toLowerCase()} on ${started} with sections of its own, brought into its branch`,
        run: () => openIterationFor(started, kind, { source: { kind: o.item === "jira" ? "jira" : "tasks", ref: x.id, label: x.id },
          from: `From the ${o.item === "jira" ? "Jira" : "Tasks"} board: ${name} started ${started}.` }) });
    }
    if (stacking()) {
      items.push({ label: s.picked.has(x.id) ? "Unpick" : "Pick (Ctrl+click)", ok: true, title: "Pick it, with others, to stack them", run: () => togglePick(x.id) });
      if (stack) {
        if (!started) items.push({ label: "Start workflow…", ok: x.cards.length > 0, why: `It has no ${cardNoun}s yet`, title: `One feature from all its ${cardNoun}s`, run: () => o.open(x.id) });
        items.push({ label: "Unstack…", ok: !started, why: lockedWhy(x), title: `Every ${cardNoun} back on the board on its own`, run: () => unstack(x) });
      } else {
        const why = ownWhy(x);
        items.push({ label: "New stack with…", ok: !why, why, title: "Picks it: Ctrl+click the others, then Stack them",
          run: () => { s.picked.add(x.id); drawPicks(); stripSay(`${x.id} is picked. Ctrl+click the ${cardNoun}s that go with it, then press Stack them.`); } });
        for (const st of openStacks().slice(0, 6)) {
          items.push({ label: `Add to ${stackLabel(st)} · ${st.title}`, ok: !why, why, title: `Put ${x.id} in that stack`, run: () => stackRun("add", { stack: st.id, ids: [x.id] }) });
        }
      }
    }
    items.push({ label: `Copy ${name}`, ok: true, title: `Copy the ${stack ? "stack" : o.noun}'s ID`, run: () => navigator.clipboard.writeText(name) });
    if (s.view === "board" && list) {
      const lists = [...(s.data.backlog ? [["backlog", "Backlog"]] : []), ...s.data.columns.map(c => [c.id, c.name])];
      for (const [id, lname] of lists) {
        const here = id === list;
        const refused = !here && o.canDrop && !o.canDrop(x.id, id);
        items.push({ label: `Move to ${lname}`, ok: !here && !refused, why: here ? "It is already there" : `A ${o.noun} can't be moved there`,
          title: stack ? `Move it, with all its ${cardNoun}s, to ${lname}` : `Move it to ${lname}`, run: () => moveTask(x.id, id, null, true) });
      }
    }
    return { items, label: stack ? "Ways to use this stack" : `Ways to use this ${o.noun}`, heading: stack ? `${name} · stack of ${x.cards.length}` : x.id };
  }

  // ----------------------------------------------------------- columns

  function addColumn() {
    const box = el("section", { class: "tcol tnewcol" });
    const start = () => {
      const input = el("input", { id: o.id + "-new-column", placeholder: "the column's name", "aria-label": "New column's name" });
      input.addEventListener("keydown", e => {
        if (e.key === "Escape") drawBody();
        else if (e.key === "Enter" && input.value.trim()) colOp({ op: "add", value: input.value, index: Math.max(0, s.data.columns.length - 1) });
      });
      const done = columnOf(s.data.done);
      box.replaceChildren(input, el("div", { class: "dim small" },
        done ? `Enter adds it just before ${done.name}, which stays the done column. Its ⋯ menu moves it.` : "Enter adds it."));
      input.focus();
    };
    box.append(el("button", { type: "button", id: o.id + "-add-column", onclick: start }, "+ Add column"));
    return box;
  }

  function colMenuButton(c) {
    const verbs = [ops.rename && "rename", ops.move && "move", ops.hide && "hide", ops.remove && "delete"].filter(Boolean);
    return el("button", { type: "button", class: "tcol-menu", title: `${c.name}: ${verbs.join(", ")}`, "aria-label": `${c.name} column menu`,
      "aria-haspopup": "true", onclick: e => { e.stopPropagation(); openColMenu(c, e.currentTarget); } }, "⋯");
  }

  function openColMenu(c, btn) {
    closeMenu();
    const cols = s.data.columns, i = cols.findIndex(x => x.id === c.id);
    const item = (label, fn, off) => el("button", { type: "button", role: "menuitem", disabled: !!off, onclick: fn }, label);
    const menu = el("div", { class: "tmenu", role: "menu", "aria-label": `${c.name} column` },
      ops.rename ? item("Rename", () => { closeMenu(); renameColumn(c); }) : "",
      ops.move ? item("Move left", () => colOp({ op: "move", id: c.id, index: i - 1 }), i === 0) : "",
      ops.move ? item("Move right", () => colOp({ op: "move", id: c.id, index: i + 1 }), i === cols.length - 1) : "",
      ops.hide ? item("Hide", () => colOp({ op: "hide", id: c.id })) : "",
      ops.remove ? item("Delete…", () => deleteColumn(c, menu), cols.length === 1) : "");
    menu.addEventListener("click", e => e.stopPropagation());
    btn.closest(".tcol-head").append(menu);
    s.menu = menu;
    menu.querySelector("button:not([disabled])").focus();
  }

  function closeMenu() {
    if (s.menu) { s.menu.remove(); s.menu = null; }
  }

  function renameColumn(c) {
    const h3 = s.board.querySelector(`.tcol[data-col="${CSS.escape(c.id)}"] h3`);
    const input = el("input", { class: "tcol-rename", value: c.name, "aria-label": `Rename ${c.name}` });
    input.addEventListener("keydown", e => {
      if (e.key === "Escape") drawBody();
      else if (e.key === "Enter") {
        if (input.value.trim() && input.value.trim() !== c.name) colOp({ op: "rename", id: c.id, value: input.value });
        else drawBody();
      }
    });
    input.addEventListener("blur", () => { if (input.isConnected && s.board.contains(input)) setTimeout(() => { if (input.isConnected) drawBody(); }, 150); });
    h3.replaceWith(input);
    input.focus();
    input.select();
  }

  function deleteColumn(c, menu) {
    const n = c.tasks.length;
    const to = el("select", { "aria-label": `Where its ${o.noun}s go` },
      s.data.backlog ? el("option", { value: "backlog" }, "the backlog") : "",
      s.data.columns.filter(x => x.id !== c.id).map(x => el("option", { value: x.id }, x.name)));
    menu.replaceChildren(
      el("div", { class: "small" }, n ? `Its ${n} ${o.noun}${n === 1 ? "" : "s"} go to ` : `${c.name} is empty.`, n ? to : ""),
      el("div", { class: "row" },
        el("button", { type: "button", class: "primary", onclick: () => colOp({ op: "remove", id: c.id, to: to.value }) }, `Delete ${c.name}`),
        el("button", { type: "button", onclick: closeMenu }, "Cancel")));
  }

  async function colOp(body) {
    try {
      const d = await o.colOp(body);
      if (d) s.data = d; else await loadData();
      closeMenu();
      if (o.head) o.head();
      drawBody();
    } catch (e) { stripSay(String(e.message || e), true); }
  }

  // ----------------------------------------------------------- moving cards
  // Pointer events, as the User Stories board drags its notes: a press, then 4 px
  // of movement makes it a drag (less is a click, which opens the card). The card
  // stays where it was, hidden, while a ghost follows the pointer and a
  // placeholder shows where it will land; the drop moves it there and tells the
  // host (to which list, before which card). No HTML5 drag and drop: it can't
  // be styled, and it answers neither touch nor DevTools' mouse input.

  // A stack's rows are cards too: one dragged out of its tray (member: the stack it is in) goes on the
  // board on its own, or to another place in its stack. Dropped on the middle of another card, a card
  // makes a stack with it; on a stack, it goes in (and a stack dropped on a stack merges into it).
  function wireCards(root, drags) {
    const down = e => {
      if (e.button !== 0 || s.drag) return;
      const row = e.target.closest(".tstack-row");
      const c = row || e.target.closest(".tcard");
      if (!c || e.target.closest("button, input, select, textarea, a")) return;
      const list = c.closest(".tcards");
      s.drag = { id: row ? row.dataset.card : c.dataset.id, card: c, row: !!row, member: row ? row.dataset.stack : "", root, drags,
        x0: e.clientX, y0: e.clientY, moved: false, from: list ? list.dataset.list : "", next: row ? null : nextId(c),
        pick: e.ctrlKey || e.metaKey || e.shiftKey };
      try { root.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer: no capture needed */ }
    };
    const move = e => {
      const d = s.drag;
      if (!d || d.root !== root || !d.drags) return;
      if (!d.moved) {
        if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 4) return;
        startDrag(d);
      }
      d.x = e.clientX;
      d.y = e.clientY;
      d.ghost.style.transform = `translate(${e.clientX - d.off[0]}px, ${e.clientY - d.off[1]}px)`;
      placeAt(d.x, d.y);
      autoScroll();
    };
    root.addEventListener("pointerdown", down);
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerup", () => endDrag(false));
    root.addEventListener("pointercancel", () => endDrag(true));
    root.addEventListener("keydown", cardKeys);
  }

  function startDrag(d) {
    d.moved = true;
    const r = d.card.getBoundingClientRect();
    d.off = [d.x0 - r.left, d.y0 - r.top];
    d.ghost = d.card.cloneNode(true);
    d.ghost.classList.add("tghost");
    d.ghost.removeAttribute("tabindex");
    d.ghost.setAttribute("aria-hidden", "true");
    d.ghost.style.width = r.width + "px";
    d.hint = el("div", { class: "tdrop-hint", hidden: true });
    d.ghost.append(d.hint);
    d.place = el("div", { class: "tplace", "aria-hidden": "true" });
    d.place.style.height = (d.row ? 44 : r.height) + "px";
    if (d.row) d.place.hidden = true; // (shown once it is over a list)
    d.card.after(d.place);
    d.card.classList.add("tdragging");
    document.body.append(d.ghost);
    document.body.classList.add("tdrag-on");
  }

  const nextId = c => {
    let n = c.nextElementSibling;
    while (n && (!n.classList.contains("tcard") || n.classList.contains("tdragging"))) n = n.nextElementSibling;
    return n ? n.dataset.id : null;
  };

  // The list under the pointer (or the column it is over), and the slot in it
  // by the cards' middles. Nothing is dropped into "Not on a column", or where
  // the host says no.
  function placeAt(x, y) {
    const d = s.drag;
    const under = document.elementFromPoint(x, y);
    if (stacking() && dropOnCard(d, under, y)) return;
    clearDrop(d);
    let list = under && under.closest(".tcards");
    if (!list) {
      const col = under && under.closest(".tcol");
      list = col && col.querySelector(".tcards");
    }
    if (!list || !d.root.contains(list) || (list.dataset.list === "unsorted" && d.from !== "unsorted")) return;
    if (o.canDrop && list.dataset.list !== d.from && !o.canDrop(d.id, list.dataset.list)) return;
    const before = [...list.querySelectorAll(".tcard:not(.tdragging)")].find(c => {
      if (c.hidden) return false;
      const r = c.getBoundingClientRect();
      return y < r.top + r.height / 2;
    });
    if (before) { if (d.place.nextElementSibling !== before) list.insertBefore(d.place, before); }
    else if (list.lastElementChild !== d.place) list.append(d.place);
    d.place.hidden = false;
  }

  // Over the middle of a card (anywhere inside a stack but its very edges), the drop stacks rather than
  // places; over the rows of its own stack, a card dragged from it is reordered there. True when it is so.
  function dropOnCard(d, under, y) {
    const own = d.member && under && under.closest(".tstack");
    if (own && own.dataset.id === d.member && d.root.contains(own)) {
      const st = itemOf(d.member), box = own.querySelector(".tstack-rows");
      if (!box) return false;
      const before = [...box.querySelectorAll(".tstack-row:not(.tdragging)")].find(r => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; });
      setDrop(d, own, lockedWhy(st) ? "no" : "order", lockedWhy(st) || `Reorder in ${stackLabel(st)}`, { before: before ? before.dataset.card : null });
      if (!d.rowPlace) d.rowPlace = el("div", { class: "tplace trow-place", "aria-hidden": "true" });
      if (before) box.insertBefore(d.rowPlace, before); else box.querySelector(".tstack-more") ? box.insertBefore(d.rowPlace, box.querySelector(".tstack-more")) : box.append(d.rowPlace);
      return true;
    }
    const tgt = under && under.closest(".tcard");
    if (!tgt || tgt === d.card || !d.root.contains(tgt) || !tgt.dataset.id) return false;
    const r = tgt.getBoundingClientRect(), stack = tgt.classList.contains("tstack");
    const edge = stack ? Math.min(10, r.height / 4) : r.height * 0.28;
    if (y < r.top + edge || y > r.bottom - edge) return false;
    const tid = tgt.dataset.id, target = itemOf(tid), dragged = d.member ? null : itemOf(d.id);
    if (!target) return false;
    let kind, text, why = d.member ? lockedWhy(itemOf(d.member)) : "";
    if (stack) {
      why = why || lockedWhy(target) || (dragged && !isStack(dragged) ? ownWhy(dragged) : "") || (dragged && isStack(dragged) ? lockedWhy(dragged) : "");
      kind = dragged && isStack(dragged) ? "merge" : "add";
      text = dragged && isStack(dragged) ? `Merge into ${stackLabel(target)}` : `${d.member ? "Move" : "Add"} to ${stackLabel(target)}`;
    } else if (dragged && isStack(dragged)) {
      why = lockedWhy(dragged) || ownWhy(target);
      kind = "take";
      text = `Add ${tid} to ${stackLabel(dragged)}`;
    } else {
      why = why || ownWhy(target) || ownWhy(dragged);
      kind = "make";
      text = `Drop to stack with ${tid}`;
    }
    setDrop(d, tgt, why ? "no" : kind, why || text, { target: tid });
    return true;
  }

  function setDrop(d, node, kind, text, more) {
    if (d.target && d.target.node !== node) d.target.node.classList.remove("tdrop-on", "tdrop-no");
    if (d.rowPlace && kind !== "order" && !(kind === "no" && more.before !== undefined)) { d.rowPlace.remove(); d.rowPlace = null; }
    node.classList.toggle("tdrop-on", kind !== "no");
    node.classList.toggle("tdrop-no", kind === "no");
    d.target = { node, kind, text, ...more };
    d.hint.textContent = text;
    d.hint.hidden = false;
    // (the slot keeps its room while a card is the target, so the cards under the pointer don't jump)
    if (!d.place.hidden) d.place.classList.add("tplace-idle");
  }

  function clearDrop(d) {
    if (!d || !d.hint) return;
    if (d.target) d.target.node.classList.remove("tdrop-on", "tdrop-no");
    if (d.rowPlace) { d.rowPlace.remove(); d.rowPlace = null; }
    if (d.place.classList.contains("tplace-idle")) { d.place.classList.remove("tplace-idle"); d.place.hidden = true; }
    d.target = null;
    d.hint.hidden = true;
  }

  // Near an edge of a list or of the board while dragging, it scrolls.
  function autoScroll() {
    const d = s.drag;
    if (!d || d.raf) return;
    const step = () => {
      d.raf = 0;
      if (s.drag !== d) return;
      const under = document.elementFromPoint(d.x, d.y);
      const boxes = [under && under.closest(".tcards"), s.view === "board" ? s.board : o.box].filter(Boolean);
      let moved = false;
      for (const b of boxes) {
        const r = b.getBoundingClientRect(), edge = 36, speed = 14;
        const vy = d.y < r.top + edge ? -speed : d.y > r.bottom - edge ? speed : 0;
        const vx = b === s.board ? (d.x < r.left + edge ? -speed : d.x > r.right - edge ? speed : 0) : 0;
        const was = [b.scrollTop, b.scrollLeft];
        if (vy) b.scrollTop += vy;
        if (vx) b.scrollLeft += vx;
        if (b.scrollTop !== was[0] || b.scrollLeft !== was[1]) moved = true;
      }
      if (moved) {
        placeAt(d.x, d.y);
        d.raf = requestAnimationFrame(step);
      }
    };
    d.raf = requestAnimationFrame(step);
  }

  async function endDrag(cancel) {
    const d = s.drag;
    if (!d) return;
    s.drag = null;
    if (d.raf) cancelAnimationFrame(d.raf);
    if (!d.moved) {
      if (cancel) return;
      if (d.pick && !d.row && stacking()) togglePick(d.id);
      else o.open(d.id);
      return;
    }
    d.ghost.remove();
    document.body.classList.remove("tdrag-on");
    d.card.classList.remove("tdragging");
    const t = d.target;
    clearDrop(d);
    if (t && !cancel) {
      d.place.remove();
      if (t.kind === "no") { stripSay(t.text, true); if (s.pending) refresh(); return; }
      const run = {
        make: () => stackRun("make", { ids: [t.target, d.id] }),
        add: () => stackRun("add", { stack: t.target, ids: [d.id] }),
        merge: () => stackRun("add", { stack: t.target, ids: [d.id] }),
        take: () => stackRun("add", { stack: d.id, ids: [t.target] }),
        order: () => stackRun("reorder", { stack: d.member, id: d.id, before: t.before }),
      }[t.kind];
      await run();
      return;
    }
    const list = d.place.hidden ? null : d.place.parentElement;
    if (cancel || !list) {
      d.place.remove();
      if (s.pending) refresh();
      return;
    }
    if (d.member) { // out of its stack, onto the board where it was dropped
      const before = nextId(d.place);
      d.place.remove();
      await stackRun("remove", { stack: d.member, id: d.id, to: list.dataset.list, before });
      return;
    }
    list.insertBefore(d.card, d.place);
    d.place.remove();
    const to = list.dataset.list, before = nextId(d.card);
    if (to === d.from && before === d.next) {
      if (s.pending) refresh();
      return;
    }
    await moveTask(d.id, to, before);
  }

  async function moveTask(id, to, before, focus) {
    try {
      await o.move(id, to, before);
      s.moved = { id, to };
    } catch (e) { stripSay(`Couldn't move ${id}: ${e.message || e}`, true); }
    await refresh(focus ? id : null);
  }

  // A card in focus: Enter opens it; Alt+←/→ moves it a list along (from the
  // first column, Alt+← is the backlog); Alt+↑/↓ moves it up or down its list.
  function cardKeys(e) {
    const row = e.target.classList && e.target.classList.contains("tstack-row") ? e.target : null;
    if (row && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); o.open(row.dataset.card); return; }
    const c = e.target.closest && e.target.closest(".tcard");
    if (!c || e.target !== c) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      o.open(c.dataset.id);
      return;
    }
    if (!e.altKey || !e.key.startsWith("Arrow") || s.view === "completed") return;
    e.preventDefault();
    const list = c.parentElement.dataset.list, id = c.dataset.id;
    const order = [...(s.data.backlog ? ["backlog"] : []), ...s.data.columns.map(x => x.id)];
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const right = e.key === "ArrowRight";
      const j = list === "unsorted" ? (right ? 1 : 0) : order.indexOf(list) + (right ? 1 : -1);
      if (j >= 0 && j < order.length && (!o.canDrop || o.canDrop(id, order[j]))) moveTask(id, order[j], null, true);
    } else {
      const sibs = [...c.parentElement.querySelectorAll(".tcard")].filter(x => !x.hidden).map(x => x.dataset.id);
      const k = sibs.indexOf(id);
      if (e.key === "ArrowUp" && k > 0) moveTask(id, list, sibs[k - 1], true);
      else if (e.key === "ArrowDown" && k < sibs.length - 1) moveTask(id, list, sibs[k + 2] || null, true);
    }
  }

  // ----------------------------------------------------------- keeping up

  async function loadData() {
    s.data = await o.load();
  }

  // The board again from the host, drawn where you were: the scroll of the
  // board and of each list, the card in focus, a half-typed quick add.
  async function refresh(focusId) {
    if (gone) return;
    let data;
    try { data = await o.load(); } catch (e) { stripSay(String(e.message || e), true); return; }
    if (gone) return;
    if (s.drag) { s.pending = true; return; }
    s.pending = false;
    s.data = data;
    if (o.reload) await o.reload();
    if (gone) return;
    const active = document.activeElement;
    const focused = focusId || (active && active.classList && active.classList.contains("tcard") ? active.dataset.id : null);
    const typing = active && active.classList && active.classList.contains("tquick") ? { list: active.dataset.list, value: active.value } : null;
    const keep = { page: o.box.scrollTop, board: s.board ? s.board.scrollLeft : 0,
      lists: Object.fromEntries([...s.body.querySelectorAll(".tcards")].map(l => [l.dataset.list, l.scrollTop])) };
    if (o.head) o.head();
    drawBody();
    o.box.scrollTop = keep.page;
    if (s.board && s.view === "board") s.board.scrollLeft = keep.board;
    for (const l of s.body.querySelectorAll(".tcards")) if (keep.lists[l.dataset.list] != null) l.scrollTop = keep.lists[l.dataset.list];
    const add = s.refocusAdd || (typing && typing.list);
    s.refocusAdd = null;
    if (add) {
      const box = s.body.querySelector(`.tquick[data-list="${CSS.escape(add)}"]`);
      if (box) { box.value = typing && typing.list === add ? typing.value : ""; box.focus(); }
    } else if (focused) {
      const c = s.body.querySelector(`.tcard[data-id="${CSS.escape(focused)}"]`);
      if (c) {
        c.focus();
        if (focusId) {
          const sibs = [...c.parentElement.querySelectorAll(".tcard")];
          say(`${focusId} in ${listName(c.parentElement.dataset.list)}, ${sibs.indexOf(c) + 1} of ${sibs.length}`);
        }
      } else if (focusId) say(`${focusId} moved to ${listName((s.moved || {}).to)}`);
    }
    if (s.wfFill) s.wfFill();
    if (o.afterRefresh) o.afterRefresh();
  }

  function refreshSoon() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => refresh(), 250);
  }

  const say = text => { if (s.live) s.live.textContent = text; };

  function stripSay(text, bad, extra) { s.note = text; s.bad = !!bad; s.noteExtra = extra || ""; drawStrip(); }

  function drawStrip() {
    if (!s.strip) return;
    if (!s.note) { s.strip.className = "run-strip"; s.strip.replaceChildren(); return; }
    s.strip.className = "run-strip on" + (s.bad ? " bad" : "");
    s.strip.replaceChildren(el("span", {}, s.note), " ", s.noteExtra || "", el("span", { class: "spacer" }),
      el("button", { type: "button", "aria-label": "Dismiss", onclick: () => { s.note = ""; drawStrip(); } }, "×"));
  }

  // ----------------------------------------------------------- the panel
  // The host builds the panel's <aside class="tpanel"> (its own head and fields);
  // here is the dimmed page behind it, one at a time, and taking it away.

  // (A host that rebuilds its panel calls removePanel first, then builds: the
  // Start section it builds registers itself to be filled again.)
  function showPanel(aside) {
    for (const n of panelNodes) n.remove();
    const shade = el("div", { class: "tshade", onclick: () => { if (o.escape) o.escape(); } });
    document.body.append(shade, aside);
    panelNodes = [shade, aside];
  }

  function removePanel() {
    for (const n of panelNodes) n.remove();
    panelNodes = [];
    s.wfFill = null;
  }

  // ----------------------------------------------------------- Start workflow

  // The feature made from a card: how many of its sections are done, the one to
  // start next, its session, a way to its feature and its tab, and Cancel. The box is filled again
  // whenever the board is read (the status of its session moves without the
  // card's own file changing). c: { id, feature, close(), cancelled(answer) }.
  function workflowSection(c) {
    const box = el("div", { class: "start-panel", id: o.item + "-workflow" });
    const fill = () => {
      const w = ((s.data || {}).workflows || {})[c.id];
      const words = wfWords(w);
      const sess = w && w.session;
      const cancel = el("button", { type: "button", id: o.item + "-cancel-workflow", onclick: async () => {
        cancel.disabled = true;
        const r = await cancelWorkflow(c.feature, cancelWorkflowText(c.feature, { id: c.id, stays: !!c.stays },
          w ? w.ticketOnly : false, !!sess && sess.status !== "ended", !!(w && w.archived)), o.client);
        if (!r) { cancel.disabled = false; return; }
        await refresh();
        c.cancelled(r);
      } }, "Cancel workflow");
      box.replaceChildren(
        el("div", { class: "start-title" }, `A feature was made from this ${c.noun || o.noun}`),
        words ? el("div", { id: o.item + "-workflow-state" }, chip(words[0], "route"), " ", chip(words[1], "now"), " ",
          sess ? el("a", { href: "#workflows/" + encodeURIComponent(sess.tag), onclick: () => c.close(true), title: sess.name }, words[2])
            : el("span", { class: "dim" }, words[2]))
          : el("div", { class: "dim small" }, w && w.missing ? (w.archived ? "Its feature is archived: restore it on the Features page, or cancel the workflow." : "Its feature folder is gone.") : "Where it stands shows once the board has been read."),
        wfIterations(c.id),
        el("div", { class: "start-actions" },
          el("a", { href: featureHref(c.feature), onclick: () => c.close(true) }, c.feature + " →"), " ", cancel,
          // found more to do on it: an iteration of that feature (iterations.js)
          w && !w.missing ? ["Bug", "Task"].map(kind => el("button", { type: "button", id: `${o.item}-iterate-${kind.toLowerCase()}`,
            title: `A ${kind.toLowerCase()} on ${c.feature} with sections of its own, built beside it and brought into its branch`,
            onclick: () => openIterationFor(c.feature, kind, { source: { kind: o.item === "jira" ? "jira" : "tasks", ref: c.id, label: c.id },
              from: `From the ${o.item === "jira" ? "Jira" : "Tasks"} board: ${c.id} started ${c.feature}.` }) }, `+ ${kind} on it`)) : ""));
    };
    fill();
    s.wfFill = fill;
    return box;
  }

  // Start workflow: the feature's name, the project the work is done in, the
  // folder it is done in when that is another, the model; then the host's server
  // makes the folder, writes the card in as its Ticket and moves the card on, and
  // the page goes to the feature. c: { id, label, name, project, workdir,
  // started, send(fields), close(force), moves, cancelled(answer) }.
  function startSection(c) {
    if (c.started) return workflowSection({ id: c.id, feature: c.started, close: c.close, cancelled: c.cancelled, stays: c.stays, noun: c.noun });
    const name = el("input", { id: o.item + "-feature", value: c.name, "aria-label": "Feature name" });
    let project = c.project || "";
    let workdir = c.workdir || "";
    const where = el("span", {});
    const whereWork = el("span", {});
    const go = el("button", { type: "button", class: "primary", id: o.item + "-start" }, "Start workflow");
    const result = el("div", { class: "start-result" });
    const picker = modelPicker(o.item + "-start-" + c.id);
    // Ticked, the workflow gets a branch in a worktree of its own (see the Start panel on a feature's page); unticked, the branch
    // is made in the repo's own checkout. Off by default: a worktree is a whole second checkout. Ignored when the project isn't in a git repository.
    const own = el("input", { type: "checkbox", id: o.item + "-worktree", "aria-label": "own worktree" });
    own.checked = false;
    // The repo's worktree pool, when it has one: Own worktree is then ticked for the person (until they tick it themselves)
    // and a dropdown picks which free slot takes the branch. Read again when the project or the work folder changes.
    const slotSel = el("select", { class: "branch-select", id: o.item + "-slot", "aria-label": "worktree slot", title: "Which free slot takes the new branch" });
    const poolNote = el("span", { class: "dim" });
    const slotRow = el("span", { hidden: true }, " Slot ", slotSel, " ", poolNote);
    let touched = false, poolSeq = 0;
    own.addEventListener("change", () => { touched = true; });
    const loadPool = async () => {
      const seq = ++poolSeq;
      let ch = { has: false, slots: [] };
      if (project) { try { ch = await api("/api/pool/choices?project=" + encodeURIComponent(project) + (workdir ? "&workdir=" + encodeURIComponent(workdir) : "")); } catch { /* no pool shown */ } }
      if (seq !== poolSeq) return; // a later choice of folder is already being read
      const keep = slotSel.value;
      slotSel.replaceChildren(el("option", { value: "" }, "first free slot"));
      for (const x of ch.slots || []) {
        const op = el("option", { value: x.slot }, x.free ? x.slot : `${x.slot} (${x.branch || "in use"})`);
        op.disabled = !x.free;
        slotSel.append(op);
      }
      if (keep && [...slotSel.options].some(op => op.value === keep && !op.disabled)) slotSel.value = keep;
      slotRow.hidden = !ch.has;
      poolNote.textContent = ch.has ? `${ch.free} of ${ch.total} slots free.` + (ch.free === 0 ? " Start needs a free slot: add one on the Worktrees page." : "") : "";
      if (!touched) own.checked = !!ch.has;
    };
    // The branch's name: proposed from the feature folder (a task number or Jira key becomes the branch's ID) and the title's
    // first words, editable until the workflow starts (a repo may need a certain form). Only an edited name is sent.
    const branchBox = el("input", { id: o.item + "-branch", class: "branch-name", size: 36, "aria-label": "branch name", title: "The new branch's name; blank = proposed by Tatty" });
    let branchEdited = false, branchSeq = 0, branchTimer = 0;
    branchBox.addEventListener("input", () => { branchEdited = true; });
    const proposeBranch = async () => {
      const seq = ++branchSeq;
      if (!project) { if (!branchEdited) branchBox.value = ""; return; }
      try {
        const b = await api("/api/intake/branch?project=" + encodeURIComponent(project) + (workdir ? "&workdir=" + encodeURIComponent(workdir) : "")
          + "&name=" + encodeURIComponent(name.value.trim()) + "&title=" + encodeURIComponent(c.label || ""));
        if (seq === branchSeq && !branchEdited) branchBox.value = b.branch || "";
      } catch { /* the server says so at Start */ }
    };
    const drawWhere = () => {
      where.replaceChildren(project ? copyable(project) : el("strong", { class: "st missing" }, "no project chosen yet"));
      whereWork.replaceChildren(workdir ? copyable(workdir) : el("span", { class: "dim" }, "the project itself"));
      go.disabled = !project || !name.value.trim();
    };
    const redrawBranch = () => { clearTimeout(branchTimer); branchTimer = setTimeout(proposeBranch, 300); };
    const choose = el("button", { type: "button", onclick: async () => {
      try { const p = await pickFolder(`Choose the project (repo) for ${c.id}`, project); if (p) { project = p; drawWhere(); loadPool(); proposeBranch(); } }
      catch (e) { alert(e.message || e); }
    } }, "Choose…");
    const chooseWork = el("button", { type: "button", id: o.item + "-workdir", onclick: async () => {
      try { const p = await pickFolder(`Choose the folder ${c.id} is worked on in`, workdir || project); if (p) { workdir = p; drawWhere(); loadPool(); proposeBranch(); } }
      catch (e) { alert(e.message || e); }
    } }, "Choose…");
    const clearWork = el("button", { type: "button", onclick: () => { workdir = ""; drawWhere(); loadPool(); proposeBranch(); } }, "Clear");
    name.addEventListener("input", () => { drawWhere(); redrawBranch(); });
    const begin = async () => {
      go.disabled = true;
      result.replaceChildren(el("span", { class: "dim small" }, "Making the feature…"));
      tell("allow-foreground");
      try {
        const r = await c.send({ id: c.id, project, workdir, feature: name.value.trim(), ...(branchEdited && branchBox.value.trim() ? { branchName: branchBox.value.trim() } : {}), ...(own.checked ? { isolate: true, ...(slotSel.value && !slotRow.hidden ? { slot: slotSel.value } : {}) } : {}), ...picker.fields() });
        if (r.ok) {
          c.close(true);
          location.hash = typeof r.link === "string" && r.link.startsWith("#") ? r.link : featureHref(r.feature);
        } else {
          result.replaceChildren(el("p", { class: "st missing" }, r.error || "That didn't start."));
          drawWhere();
        }
      } catch (e) {
        result.replaceChildren(el("p", { class: "st missing" }, String(e.message || e)));
        drawWhere();
      }
    };
    go.addEventListener("click", begin);
    drawWhere();
    loadPool();
    proposeBranch();
    return el("div", { class: "start-panel" },
      el("div", { class: "start-title" }, `Start a workflow from this ${c.noun || o.noun}`),
      el("label", { class: "jname" }, el("span", { class: "dim small" }, "Feature folder"), name),
      el("div", { class: "small dim" }, "A task number or Jira key here (ELE-4234) names the feature and its branch."),
      el("label", { class: "jname" }, el("span", { class: "dim small" }, "Branch name"), branchBox),
      el("div", { class: "project-line small" }, "Linked project (the session runs here) ", where, " ", choose),
      el("div", { class: "project-line small" }, "Works in ", whereWork, " ", chooseWork, " ", clearWork),
      el("div", { class: "own-worktree small" }, el("label", {}, own, " Own worktree (a branch in a free slot of the worktree pool, so other workflows can run at the same time)"), slotRow),
      el("div", { class: "small dim" }, "Only the worktree pool makes worktrees (create one on the Worktrees page). Ticked for you when the project has a pool; unticked, the branch is made in the checkout as it is."),
      picker.node,
      el("div", { class: "small dim" }, `Writes the ${c.noun || o.noun} into the feature's folder as its Ticket and opens the feature's page, where you start the sections you want. `,
        "When it works in another folder, code, git and checks are for that folder only", c.moves ? `. ${c.moves}` : "."),
      el("div", { class: "start-actions" }, go),
      result);
  }

  // ----------------------------------------------------------- events and keys

  // A started card's session opening, asking, being answered or ending changes
  // what its card says; the board is read again for it (only while some card
  // has a workflow going).
  const onWorkflow = e => {
    if (!TB_WORKFLOW_EVENTS.has(e.detail.type) || !o.box.classList.contains("on")) return;
    if (Object.keys((s.data || {}).workflows || {}).length) refreshSoon();
  };

  const onKey = e => {
    if (!o.box.classList.contains("on")) return;
    if (e.key === "Escape") {
      if (s.drag && s.drag.moved) { e.preventDefault(); endDrag(true); }
      else if (s.menu) closeMenu();
      else if (panelNodes.length && o.escape) o.escape();
      else if (s.picked.size) clearPicks();
      return;
    }
    const typing = e.target.closest && e.target.closest("input, textarea, select, [contenteditable]");
    if (typing || panelNodes.length || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "n" && o.newItem) { e.preventDefault(); o.newItem(); }
    else if (e.key === "/" && s.filterBox) { e.preventDefault(); s.filterBox.focus(); }
  };
  const onClick = e => { if (s.menu && !s.menu.contains(e.target)) closeMenu(); };

  document.addEventListener("tt-event", onWorkflow);
  document.addEventListener("keydown", onKey);
  document.addEventListener("click", onClick);

  // The board goes (another page, another board): its listeners and panel with it.
  function destroy() {
    gone = true;
    clearTimeout(refreshTimer);
    document.removeEventListener("tt-event", onWorkflow);
    document.removeEventListener("keydown", onKey);
    document.removeEventListener("click", onClick);
    removePanel();
    closeMenu();
  }

  // ----------------------------------------------------------- a stack's panel
  // What a host's panel shows of a stack (c: { st, ticket(): a promise of { text }, start: its Start
  // section }): what it holds, its cards in their order (↑ ↓ to move one, × to take one out, a click to
  // open one), a card to add, the Ticket Start writes, Unstack, and the Start section.
  function stackSection(c) {
    const st = c.st, why = lockedWhy(st);
    const n = st.cards.length;
    const rows = st.cards.map((x, i) => el("li", { class: "tstack-prow", "data-card": x.id },
      taskTypeIcon(x.type),
      el("button", { type: "button", class: "linkish jkey", title: `Open ${x.id}`, onclick: () => o.open(x.id) }, x.id),
      el("span", { class: "tstack-t" }, x.title),
      x.qa ? el("span", { class: "tstack-qa", title: `Raised in QA as ${x.qa}` }, "QA " + x.qa) : "",
      el("span", { class: "tstack-pacts" },
        el("button", { type: "button", title: "Earlier in the stack", "aria-label": `Move ${x.id} up`, disabled: !!why || i === 0,
          onclick: () => stackRun("reorder", { stack: st.id, id: x.id, before: st.cards[i - 1].id }) }, "↑"),
        el("button", { type: "button", title: "Later in the stack", "aria-label": `Move ${x.id} down`, disabled: !!why || i === n - 1,
          onclick: () => stackRun("reorder", { stack: st.id, id: x.id, before: i + 2 < n ? st.cards[i + 2].id : null }) }, "↓"),
        el("button", { type: "button", title: why || "Take it out: back on the board on its own", "aria-label": `Take ${x.id} out`, disabled: !!why,
          onclick: () => stackRun("remove", { stack: st.id, id: x.id }) }, "×"))));
    const loose = itemsNow().filter(x => !isStack(x) && !startedOf(x));
    const pick = el("select", { id: o.item + "-stack-add", "aria-label": `A ${cardNoun} to add`, disabled: !!why || !loose.length },
      el("option", { value: "" }, loose.length ? `Add a ${cardNoun}…` : `No ${cardNoun}s on the board to add`),
      loose.map(x => el("option", { value: x.id }, `${x.id} · ${x.title}`)));
    pick.addEventListener("change", () => { if (pick.value) stackRun("add", { stack: st.id, ids: [pick.value] }); });
    const preview = el("div", { class: "tstack-ticket", id: o.item + "-stack-ticket" });
    const more = el("details", { class: "tstack-preview" }, el("summary", {}, "The Ticket Start writes"), preview);
    more.addEventListener("toggle", async () => {
      if (!more.open || preview.childElementCount) return;
      preview.replaceChildren(el("span", { class: "dim small" }, "Reading…"));
      try {
        const r = await c.ticket();
        preview.replaceChildren(...(r.missing && r.missing.length ? [el("p", { class: "small st missing" }, `Not loaded yet, so not in it: ${r.missing.join(", ")}.`)] : []), mdNode(r.text));
      } catch (e) { preview.replaceChildren(el("span", { class: "small st missing" }, String(e.message || e))); }
    });
    return el("div", { class: "tstack-panel" },
      el("div", { class: "tstack-meta" }, n ? mixNode(st.cards) : "", n ? kindChip(st) : "", el("span", { class: "dim small" }, plural(n, cardNoun))),
      st.kind === "bug" ? el("p", { class: "small dim" }, `Every ${cardNoun} is a bug, so the feature suggests Debug first, for all of them together.`) : "",
      why ? el("p", { class: "small dim", id: o.item + "-stack-locked" }, why) : "",
      el("h4", {}, "In work order"),
      n ? el("ol", { class: "tstack-plist", id: o.item + "-stack-cards" }, rows) : el("p", { class: "dim small" }, `No ${cardNoun}s yet: drop some on it on the board, or add one here.`),
      el("div", { class: "row small" }, pick),
      more,
      el("div", { class: "start-actions" },
        el("button", { type: "button", id: o.item + "-unstack", class: "tdanger", disabled: !!why, title: why || `Every ${cardNoun} back on the board on its own`,
          onclick: async () => { if (await unstack(st) && c.unstacked) c.unstacked(); } }, "Unstack…")),
      n ? c.start : "");
  }

  return { s, frame, filterField, applyFilter, drawBody, drawBoard, card, wireCards, moveTask, refresh, refreshSoon, say, stripSay, drawStrip,
    showPanel, removePanel, startSection, workflowSection, wfWords, wfLine, columnOf, listName, destroy, stackSection, stackRun, itemOf, isStack,
    stackLabel, startedOf, isGone: () => gone, hasPanel: () => panelNodes.length > 0 };
}
