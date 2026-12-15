// Tatty's own task boards (#tasks, #tasks/<board>[/backlog|/completed][/task/<id>]):
// the production mode's tracker for a project that has none of its own. A board
// is a folder under <root>/tasks holding one markdown file per task, which the
// server reads and writes (server.py, "tasks"), so a task can be edited in
// Obsidian too and the board follows. Here: the list of boards, the backlog, the
// Completed page with how far you've come, and a panel to write and edit a task.
// The board itself (columns, cards you drag between them, the Start workflow
// section) is taskboard.js's, which the Jira page uses too.
// Uses app.js's el, api, mdNode and tell, features.js's ago, chip, copyable,
// pickFolder and pickRoot, and taskboard.js's makeTaskBoard.
"use strict";

const tasksHref = (board, view, task) => "#tasks/" + encodeURIComponent(board) +
  (view && view !== "board" ? "/" + view : "") + (task ? "/task/" + encodeURIComponent(task) : "");

const { renderTasks, renderTaskBoard } = (() => {
  // This page's own id, sent with each change: the server repeats it in the
  // "tasks" event, so a change this page made isn't news to it.
  const client = Math.random().toString(36).slice(2, 10);
  const send = (path, body) => api(path, { ...body, client });
  const enc = encodeURIComponent;
  let listBox = null; // the list of boards, while it is on screen
  let t = null;       // the board on screen: { name, box, lists, open, tb } (tb is its taskboard.js board)
  let refreshTimer = null;

  // The board's own state (data, view, filter) lives in taskboard.js.
  const st = () => t.tb.s;
  const data = () => t.tb.s.data;
  const refresh = id => t && t.tb.refresh(id);
  const stripSay = (text, bad, extra) => t.tb.stripSay(text, bad, extra);
  const say = text => { if (t) t.tb.say(text); };
  const columnOf = id => t.tb.columnOf(id);
  const listName = id => t.tb.listName(id);
  const removePanel = () => { if (t) t.tb.removePanel(); };

  // The board on screen goes (the list of boards, another board).
  function leaveBoard() {
    if (t) { t.tb.destroy(); t = null; }
  }

  // ----------------------------------------------------------- the list of boards

  async function renderTasks(box) {
    listBox = box;
    leaveBoard();
    closeSidePanel();
    box.replaceChildren(el("p", { class: "dim pad" }, "Looking for boards…"));
    let d;
    try { d = await api("/api/tasks"); } catch (e) { box.replaceChildren(el("p", { class: "st missing pad" }, String(e.message || e))); return; }
    if (listBox !== box) return;
    const newBoard = () => openSidePanel("New board", msg => newBoardForm(d, msg));
    const head = el("div", { class: "home-head" },
      el("div", {}, el("h2", {}, "Tasks"),
        el("div", { class: "dim small root-line" }, "Boards in ", copyable(d.folder))),
      el("div", { class: "actions" },
        el("button", { type: "button", class: "primary", id: "new-task-board", disabled: !d.isSet, onclick: newBoard }, "New board…"),
        el("button", { type: "button", onclick: () => renderTasks(box) }, "Refresh")));
    const warn = !d.isSet ? el("div", { class: "card toolbox-missing" }, el("strong", {}, "Choose Tatty's root folder first. "),
      "Task boards live in its tasks folder. ", el("button", { type: "button", onclick: () => pickRoot(d) }, "Choose…")) : "";
    const cards = d.boards.map(x => el("a", { class: "fcard board-card task-board-card", href: tasksHref(x.name), "data-board": x.name },
      el("div", { class: "fcard-top" }, el("strong", {}, x.name), x.thisWeek ? chip(`${x.thisWeek} done this week`, "done") : ""),
      el("div", {}, chip(`${x.board} on the board`, x.board ? "now" : "todo"), chip(`${x.backlog} in the backlog`, "todo"),
        chip(`${x.completed} completed`, x.completed ? "done" : "todo")),
      el("div", { class: "fcard-foot dim small" }, x.columns.join(" → "), ` · updated ${ago(x.updated)}`,
        x.problems ? el("span", { class: "st missing" }, ` · ${x.problems} file${x.problems === 1 ? "" : "s"} to look at`) : "")));
    box.replaceChildren(warn, head, cards.length ? el("div", { class: "fgrid" }, cards)
      : el("div", { class: "card empty-state" }, el("p", {}, "No task boards yet. ", el("strong", {}, "New board…"),
        " makes one for a project: a backlog, a board with the columns you choose, and a page of everything you've completed."),
        d.isSet ? el("button", { type: "button", class: "primary", onclick: newBoard }, "New board…") : ""));
  }

  function newBoardForm(d, msg) {
    const name = el("input", { id: "task-board-name", placeholder: "a name for the board, e.g. My Game", "aria-label": "Board name" });
    const cols = el("input", { id: "task-board-columns", value: d.columns.join(", "), "aria-label": "Columns" });
    // The prefix its tasks are numbered with (IDEA-0001): the name's initials until it is typed in
    const prefix = el("input", { id: "task-board-prefix", class: "tprefix", maxlength: 10, "aria-label": "Task prefix" });
    let typed = false;
    const initials = () => {
      const w = name.value.match(/[A-Za-z0-9]+/g) || [];
      return (w.length > 1 ? w.map(x => x[0]).join("") : w.join("")).toUpperCase().replace(/^[0-9]+/, "").slice(0, 4);
    };
    name.addEventListener("input", () => { if (!typed) prefix.value = initials(); });
    prefix.addEventListener("input", () => { typed = true; prefix.value = prefix.value.toUpperCase(); });
    const go = el("button", { type: "submit", class: "primary" }, "Create board");
    return el("form", { class: "card new-feature", id: "new-task-board-form", onsubmit: async e => {
      e.preventDefault();
      go.disabled = true;
      try {
        const r = await send("/api/tasks/new-board", { name: name.value, prefix: prefix.value.trim(), columns: cols.value.split(",").map(s => s.trim()).filter(Boolean) });
        location.hash = tasksHref(r.name);
      } catch (err) {
        msg.className = "home-note small st missing";
        msg.textContent = String(err.message || err);
        go.disabled = false;
      }
    } },
      el("strong", {}, "New board"),
      el("label", { class: "tfield" }, el("span", { class: "dim small" }, "Name"), name),
      el("label", { class: "tfield" }, el("span", { class: "dim small" }, "Task prefix: tasks are numbered IDEA-0001, … and each board has its own"), prefix),
      el("label", { class: "tfield" }, el("span", { class: "dim small" }, "Columns, left to right (the last one is for done)"), cols),
      el("div", { class: "row" }, go),
      el("p", { class: "dim small" }, "Makes ", el("code", {}, d.folder + "/<name>"),
        ": a board.json, and an items folder with one markdown file per task, which you can edit in Obsidian too."));
  }

  // ----------------------------------------------------------- one board

  async function renderTaskBoard(box, name, view, task) {
    listBox = null;
    view = view || "board";
    if (t && t.name === name && t.box === box && data()) {
      if (st().view !== view) {
        st().view = view;
        drawFrame();
      }
      openTask(task);
      return;
    }
    leaveBoard();
    box.replaceChildren(el("p", { class: "dim pad" }, "Opening the board…"));
    let d;
    try { d = await api("/api/tasks/board?name=" + enc(name)); } catch (e) {
      box.replaceChildren(el("p", { class: "st missing pad" }, String(e.message || e), " ", el("a", { href: "#tasks" }, "All boards")));
      return;
    }
    t = { name, box, lists: {}, open: null };
    t.tb = makeTaskBoard(boardOptions(name, box));
    st().data = d;
    st().view = view;
    drawFrame();
    openTask(task);
  }

  // What taskboard.js asks of this page (see its header).
  function boardOptions(name, box) {
    return {
      box, id: "tasks", item: "task", noun: "task", client,
      load: () => api("/api/tasks/board?name=" + enc(name)),
      cardBody: x => [
        el("div", { class: "tcard-top" }, el("span", { class: "ttype-id" }, taskTypeIcon(x.type), el("span", { class: "jkey" }, x.id)), x.priority ? chip(x.priority, prioClass(x.priority)) : ""),
        el("div", { class: "tsum" }, x.title),
        x.labels.length || x.qa ? el("div", { class: "tlabels" }, x.labels.map(l => el("span", { class: "tlabel" }, l)),
          x.qa ? el("span", { class: "tlabel tqa", title: `Raised in QA mode as ${x.qa}` }, "QA " + x.qa) : "") : ""],
      cardFoot: x => x.problems.length ? el("div", { class: "small st missing" }, x.problems[0]) : "",
      open: id => { location.hash = tasksHref(t.name, st().view, id); },
      move: (id, to, before) => send("/api/tasks/move", { name: t.name, id, to, before }),
      stackOp: (op, body) => send("/api/tasks/stack", { name: t.name, op, ...body }),
      ops: { add: true, rename: true, move: true, remove: true },
      colOp: body => send("/api/tasks/columns", { name: t.name, ...body }),
      foot: c => quickAdd(c.id),
      railMore: (c, total) => el("a", { class: "small tall", href: tasksHref(t.name, "backlog") }, `All ${total} in the backlog →`),
      unsortedNote: "Their Status names no column. Drag one onto a column, or name a column to match.",
      head: drawHead,
      // the list on screen is read again as far as it was shown; the others when next shown
      reload: async () => {
        for (const k of Object.keys(t.lists)) if (k !== st().view) delete t.lists[k];
        if (st().view !== "board") await loadList(st().view, true);
      },
      drawView,
      afterRefresh: () => { if (t.open && t.open.id !== "new") panelChanged(); },
      onFilter: loadListSoon,
      escape: () => closePanel(),
      newItem: () => { location.hash = tasksHref(t.name, st().view, "new"); },
    };
  }

  // Which list a status puts a task in, as the server says (task_place).
  function placeOf(status) {
    const s = (status || "").trim().replace(/\s+/g, " ").toLowerCase();
    if (!s || s === "backlog") return "backlog";
    if (s === "completed") return "completed";
    const c = data().columns.find(x => x.name.toLowerCase() === s);
    return c ? c.id : "unsorted";
  }
  const prioClass = p => /highest|critical|urgent|blocker/i.test(p) ? "bad" : /high/i.test(p) ? "now" : "todo";

  // The bar, the tabs and the strip; the body below is drawBody's.
  function drawFrame() {
    const tab = (v, label) => el("a", { class: "ttab" + (st().view === v ? " on" : ""), href: tasksHref(t.name, v), "data-view": v,
      "aria-current": st().view === v ? "page" : null }, label);
    t.tabs = { backlog: tab("backlog", ""), completed: tab("completed", "") };
    t.clear = el("button", { type: "button", id: "tasks-clear", onclick: clearDone });
    t.prefix = el("button", { type: "button", id: "tasks-prefix", class: "small", onclick: changePrefix,
      title: "Task prefix… What this board's new tasks are numbered with. A workflow started from a task is named by its ID, so each board has its own." });
    const head = el("div", { class: "board-bar tasks-bar" },
      el("a", { href: "#tasks" }, "← All boards"), el("h2", {}, t.name),
      el("nav", { class: "ttabs", "aria-label": "Lists" }, tab("board", "Board"), t.tabs.backlog, t.tabs.completed),
      el("span", { class: "spacer" }), t.tb.filterField(),
      el("button", { type: "button", class: "primary", id: "tasks-new", title: "A new task (n)",
        onclick: () => { location.hash = tasksHref(t.name, st().view, "new"); } }, "+ New task"),
      st().view === "board" ? t.clear : "", t.prefix);
    t.problems = el("div", {});
    t.tb.frame(head, t.problems);
    drawHead();
    t.tb.drawBody();
  }

  // The counts in the bar, and the problems, kept current without rebuilding
  // the bar (which would lose what is being typed in the filter).
  function drawHead() {
    const d = data();
    t.tabs.backlog.textContent = `Backlog (${d.backlog.total})`;
    t.tabs.completed.textContent = `Completed (${d.completed.total})`;
    const done = columnOf(d.done);
    const n = done ? done.tasks.length : 0;
    t.clear.textContent = `Clear done (${n})`;
    t.clear.disabled = !n;
    t.clear.title = done ? `Send everything in ${done.name} to Completed` : "";
    t.prefix.textContent = `${d.prefix || "T"}-…`;
    t.problems.replaceChildren(d.problems.length ? problemsNote(d.problems) : "");
  }

  // Files Tatty can't place: no ID, an ID another file has, a name and title
  // that disagree, a board.json that won't read. Never fixed silently.
  function problemsNote(problems) {
    const fixable = p => /no task ID|is .*'s too|its name says/.test(p.problem) && p.file !== "board.json";
    return el("details", { class: "card board-problems tproblems", open: data().broken },
      el("summary", { class: "st missing" }, `${problems.length} file${problems.length === 1 ? "" : "s"} to look at`),
      data().broken ? el("p", { class: "small" }, "Changes are refused until board.json reads again, so nothing you're fixing is written over.") : "",
      el("ul", { class: "small" }, problems.map(p => el("li", {}, el("code", {}, p.file), " ", p.problem, " ",
        fixable(p) ? el("button", { type: "button", class: "tadopt", onclick: () => adopt(p.file) }, "Give it an ID of its own") : ""))));
  }

  async function adopt(file) {
    try {
      const r = await send("/api/tasks/adopt", { name: t.name, file });
      say(`${file} is ${r.task.id} now`);
    } catch (e) { stripSay(String(e.message || e), true); }
    refresh();
  }

  // The body for the Backlog and Completed pages (the board's is taskboard.js's).
  function drawView(view) {
    if (!t.lists[view]) {
      st().body.replaceChildren(el("p", { class: "dim pad" }, "Reading the list…"));
      loadList(view).then(() => { if (t && t.lists[st().view]) t.tb.drawBody(); });
    } else if (view === "backlog") drawBacklog();
    else drawCompleted();
  }

  // "+ Add a task" at the foot of a list: Enter makes it there, and the box is
  // ready for the next one.
  // The type chosen in each list's box, kept so a redraw while someone is typing
  // puts it back; cleared once a task is added, so the next one starts on Task.
  const quickTypes = {};

  function quickAdd(to) {
    const input = el("input", { class: "tquick", "data-list": to, placeholder: "+ Add a task", "aria-label": `Add a task to ${listName(to)}` });
    const type = el("select", { class: "tquick-type", "aria-label": "Type of the new task" },
      TASK_TYPES.map(n => el("option", { value: n, selected: n === (quickTypes[to] || "Task") }, n)));
    type.addEventListener("change", () => { quickTypes[to] = type.value; });
    input.addEventListener("keydown", async e => {
      if (e.key === "Escape") { input.value = ""; input.blur(); return; }
      if (e.key !== "Enter" || !input.value.trim()) return;
      e.preventDefault();
      input.disabled = true;
      try {
        const r = await send("/api/tasks/create", { name: t.name, title: input.value, to, type: type.value });
        delete quickTypes[to];
        say(`${r.task.id} added to ${listName(to)}`);
        st().refocusAdd = to;
      } catch (err) { stripSay(String(err.message || err), true); }
      await refresh();
    });
    return el("div", { class: "tquick-row" }, input, type);
  }

  // Task prefix…: what new tasks are numbered with; the tasks there are keep their IDs.
  async function changePrefix() {
    const was = data().prefix || "T";
    const got = prompt(`Number this board's new tasks with (now ${was}-). Tasks it has keep their IDs; no other board may use the same prefix.`, was);
    if (got === null || got.trim().toUpperCase().replace(/-+$/, "") === was) return;
    try {
      const r = await send("/api/tasks/prefix", { name: t.name, prefix: got });
      stripSay(`New tasks on ${t.name} are numbered ${r.prefix}-0001 on.`);
    } catch (e) { stripSay(String(e.message || e), true); }
    await refresh();
  }

  async function clearDone() {
    const done = columnOf(data().done);
    t.clear.disabled = true;
    try {
      const r = await send("/api/tasks/clear", { name: t.name });
      say(`${r.cleared} task${r.cleared === 1 ? "" : "s"} moved to Completed`);
      stripSay(r.cleared ? `${r.cleared} task${r.cleared === 1 ? "" : "s"} from ${done ? done.name : "done"} went to Completed. Well done!` : "Nothing to clear.", false,
        r.cleared ? el("a", { href: tasksHref(t.name, "completed") }, "See how far you've come →") : "");
    } catch (e) { stripSay(String(e.message || e), true); }
    await refresh();
  }

  // ----------------------------------------------------------- the backlog

  function loadListSoon() {
    clearTimeout(loadListSoon.timer);
    loadListSoon.timer = setTimeout(async () => {
      if (!t || st().view === "board") return;
      await loadList(st().view);
      if (t && st().view !== "board") t.tb.drawBody();
    }, 250);
  }

  // A list from the server: the first page, or as many as are on screen already.
  async function loadList(which, keep) {
    const cur = t.lists[which];
    const limit = keep && cur ? Math.max(100, cur.items.length) : 100;
    try {
      t.lists[which] = await api(`/api/tasks/list?name=${enc(t.name)}&in=${which}&offset=0&limit=${limit}&q=${enc(st().filter.trim())}`);
    } catch (e) { stripSay(String(e.message || e), true); }
  }

  async function loadMore(which) {
    const cur = t.lists[which];
    try {
      const r = await api(`/api/tasks/list?name=${enc(t.name)}&in=${which}&offset=${cur.items.length}&limit=100&q=${enc(st().filter.trim())}`);
      cur.items.push(...r.items);
      cur.total = r.total;
    } catch (e) { stripSay(String(e.message || e), true); }
    const keep = t.box.scrollTop;
    t.tb.drawBody();
    t.box.scrollTop = keep;
  }

  // The rest of a long list, a page at a time, when its end comes into view
  // (and on a click, for anything without IntersectionObserver).
  function moreRow(which, left) {
    const btn = el("button", { type: "button", class: "tmore-btn", onclick: () => loadMore(which) }, `Show ${Math.min(100, left)} more`);
    const row = el("div", { class: "tmore dim small" }, `${left} more… `, btn);
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(es => {
        if (es.some(x => x.isIntersecting)) { io.disconnect(); loadMore(which); }
      }, { root: t.box });
      io.observe(row);
    }
    return row;
  }

  function drawBacklog() {
    const L = t.lists.backlog, first = data().columns[0];
    const rows = el("div", { class: "tcards tlist", "data-list": "backlog", role: "list", "aria-label": "Backlog" },
      L.items.map(x => {
        const r = t.tb.card(x);
        r.classList.add("trow");
        r.append(el("div", { class: "trow-acts" },
          el("span", { class: "dim small" }, x.created),
          first ? el("button", { type: "button", title: `Onto the board, in ${first.name}`, onclick: () => t.tb.moveTask(x.id, first.id, null) }, `→ ${first.name}`) : "",
          el("button", { type: "button", title: "To the top of the backlog", onclick: () => t.tb.moveTask(x.id, "backlog", L.items[0] && L.items[0].id !== x.id ? L.items[0].id : null) }, "Top")));
        return r;
      }));
    const left = L.total - L.items.length;
    st().body.replaceChildren(el("div", { class: "tlist-page" },
      el("p", { class: "dim small" }, L.total ? `${L.total} task${L.total === 1 ? "" : "s"} waiting, in the order you'll take them. Drag to reorder (or Alt+↑/↓), and Alt+→ puts one on the board.`
        : ""),
      quickAdd("backlog"),
      L.items.length ? rows : el("div", { class: "empty-state" }, el("p", {}, st().filter.trim() ? "Nothing in the backlog matches." : "The backlog is empty. Add a task above, or press + New task.")),
      left > 0 ? moreRow("backlog", left) : ""));
    t.tb.wireCards(rows, !st().filter.trim()); // a filtered list can't say where a dropped card goes among the hidden ones
  }

  // ----------------------------------------------------------- completed

  const day = s => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ""); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
  const mondayOf = d => { const m = new Date(d); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; };
  const shortDate = d => d.toLocaleDateString(undefined, { day: "numeric", month: "short" });

  function groupOf(done) {
    const d = day(done);
    if (!d) return "Undated";
    const weeks = Math.round((mondayOf(new Date()) - mondayOf(d)) / (7 * 864e5));
    if (weeks <= 0) return "This week";
    if (weeks === 1) return "Last week";
    if (weeks < 8) return `Week of ${shortDate(mondayOf(d))}`;
    return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  }

  // What the page says about how it's going; always there, whatever the motion setting.
  function cheer(s) {
    if (!s.total) return "Nothing completed yet. Finish a task on the board and press Clear done: it lands here.";
    if (s.thisWeek && s.thisWeek >= s.bestWeek && s.total > s.thisWeek) return `🎉 ${s.thisWeek} done this week: your best week yet!`;
    if (s.thisWeek) return `${s.thisWeek} done this week. ` + (s.streakWeeks > 1 ? `That's ${s.streakWeeks} weeks in a row.` : "Keep it going!");
    return `${s.total} done so far. Your best week was ${s.bestWeek}.` + (s.streakWeeks ? ` A ${s.streakWeeks}-week streak is still alive.` : "");
  }

  function drawCompleted() {
    const L = t.lists.completed, s = L.stats;
    const tile = (n, label) => el("div", { class: "tstat" }, el("strong", {}, String(n)), el("span", { class: "dim small" }, label));
    const max = Math.max(1, ...s.weeks.map(w => w.count));
    const bars = el("div", { class: "tweeks", role: "img", id: "tasks-weeks",
      "aria-label": "Tasks completed in each of the last 12 weeks: " + s.weeks.map(w => w.count).join(", ") },
      s.weeks.map(w => {
        const bar = el("span", { class: "tbar" + (w.count ? "" : " zero"), title: `${w.count} in the week of ${shortDate(day(w.start))}` });
        bar.style.height = Math.round(3 + 57 * w.count / max) + "px"; // (through the DOM: the CSP refuses inline styles)
        return el("div", { class: "tweek" }, el("span", { class: "tbar-n small" }, w.count ? String(w.count) : ""), bar,
          el("span", { class: "dim tiny" }, shortDate(day(w.start))));
      }));
    const first = data().columns[0];
    const list = el("div", { class: "tdone-list" });
    let group = "", ul = null;
    for (const x of L.items) {
      const g = groupOf(x.done);
      if (g !== group) {
        group = g;
        ul = el("div", { class: "tcards tlist", role: "list", "aria-label": g });
        list.append(el("h4", { class: "tgroup" }, g), ul);
      }
      const r = t.tb.card(x);
      r.classList.add("trow");
      r.append(el("div", { class: "trow-acts" }, el("span", { class: "dim small" }, x.done),
        first ? el("button", { type: "button", title: `Back onto the board, in ${first.name}`, onclick: () => t.tb.moveTask(x.id, first.id, null) }, "Reopen") : ""));
      ul.append(r);
    }
    const left = L.total - L.items.length;
    st().body.replaceChildren(el("div", { class: "tdone-page" },
      el("div", { class: "tdone-head" },
        el("div", { class: "tbig" }, el("strong", { id: "tasks-total" }, String(s.total)), el("span", {}, s.total === 1 ? " task completed" : " tasks completed")),
        el("div", { class: "tstats" }, tile(s.thisWeek, "this week"), tile(s.thisMonth, "this month"), tile(s.bestWeek, "best week"),
          tile(s.streakWeeks, s.streakWeeks === 1 ? "week streak" : "weeks streak"))),
      el("p", { class: "tcheer", id: "tasks-cheer" }, cheer(s)),
      bars,
      L.items.length ? list : (st().filter.trim() && s.total ? el("p", { class: "dim" }, "Nothing completed matches.") : ""),
      left > 0 ? moreRow("completed", left) : ""));
    t.tb.wireCards(list, false); // open with a click or Enter; Reopen to bring one back
  }

  // ----------------------------------------------------------- the task panel

  async function openTask(id) {
    if (!id) { closePanel(true); return; }
    if (t.open && t.open.id === id && t.tb.hasPanel()) return;
    if (id === "new") {
      t.open = { id: "new", d: { id: "", title: "", status: "", type: "Task", priority: "", labels: [], description: "", extra: [], sections: [] }, write: true,
        ai: newAi() };
      drawPanel();
      return;
    }
    let d;
    try { d = await api(`/api/tasks/task?name=${enc(t.name)}&id=${enc(id)}`); } catch (e) {
      stripSay(`Can't open ${id}: ${e.message || e}`, true);
      history.replaceState(null, "", tasksHref(t.name, st().view));
      return;
    }
    if (!t) return;
    t.open = { id: d.id, d, write: !d.description, ai: newAi(), stack: d.type === "Stack" };
    if (t.open.stack) drawStackPanel(); else drawPanel();
  }

  // ----------------------------------------------------------- a stack's panel
  // Its title and the note of what ties its cards together (saved as any task's are), then what
  // taskboard.js shows of a stack: its cards in order, adding and taking out, the Ticket, Unstack and Start.
  function drawStackPanel() {
    const o = t.open, d = o.d;
    removePanel();
    const f = o.f = {
      title: el("input", { id: "task-title", value: d.title, "aria-label": "The stack's title", placeholder: "What the stack is, as one feature" }),
      desc: el("textarea", { id: "task-desc", rows: "4", "aria-label": "Description",
        placeholder: "What ties these cards together, and what done looks like for them all. Markdown." }),
    };
    f.desc.value = d.description || "";
    o.msg = el("div", { class: "small", id: "task-msg" });
    o.banner = el("div", { class: "tbanner", hidden: true, id: "task-banner" });
    const place = placeOf(d.status);
    const head = el("div", { class: "jticket-head" },
      el("span", { class: "ttype-id" }, taskTypeIcon("Stack"), el("span", { class: "jkey" }, d.id)), chip("Stack", "now"),
      chip(place === "unsorted" ? d.status : listName(place), place === "completed" || place === data().done ? "done" : place === "backlog" ? "todo" : "now"),
      el("span", { class: "spacer" }),
      el("button", { type: "button", class: "right", title: "Close (Esc)", "aria-label": "Close", onclick: () => closePanel() }, "×"));
    const st = { ...d, cards: d.cards || [], kind: d.kind };
    const panel = el("aside", { class: "tpanel tstack-p", role: "dialog", "aria-label": `Stack ${d.id}: ${d.title}`, tabindex: "-1" },
      head, o.banner,
      el("label", { class: "tfield" }, el("span", { class: "dim small" }, "Title"), f.title),
      el("label", { class: "tfield" }, el("span", { class: "dim small" }, "Description"), f.desc),
      el("div", { class: "start-actions tactions" },
        el("button", { type: "button", class: "primary", id: "task-save", title: "Ctrl+Enter", onclick: save }, "Save"),
        el("button", { type: "button", id: "task-cancel", onclick: () => closePanel() }, "Close")),
      o.msg,
      t.tb.stackSection({ st, ticket: () => api(`/api/tasks/ticket?name=${enc(t.name)}&id=${enc(d.id)}`), start: startSection(d),
        unstacked: () => closePanel(true) }));
    panel.addEventListener("keydown", e => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); save(); }
    });
    t.tb.showPanel(panel);
    panel.focus();
  }

  // ----------------------------------------------------------- write it for me

  // The panel's "Write it for me": a headless Claude writes the Description from the
  // title and the line typed. The answer fills the box (Undo puts back what was
  // there) and is saved only when the person presses Create or Save.
  // The folder it reads is the person's choice per run: the task may be for another repo than the one
  // Claude is in (a package, Tatty itself). It starts as the last one used on this board, else the board's
  // work folder or project; the last few are kept in this browser, per board.
  const recentKey = () => `tt-task-read:${t.name}`;
  const recent = () => { try { const r = JSON.parse(localStorage.getItem(recentKey()) || "[]"); return Array.isArray(r) ? r.filter(x => typeof x === "string") : []; } catch { return []; } };
  const remember = f => { try { localStorage.setItem(recentKey(), JSON.stringify([f, ...recent().filter(x => x !== f)].slice(0, 6))); } catch { /* not remembered */ } };
  const newAi = () => ({ context: "board", shape: "both", runId: "", step: "", undo: null, note: "",
    folder: recent()[0] || data().options.workdir || data().options.project || "" });

  function stopWrite(o) {
    const ai = o && o.ai;
    if (ai && ai.runId) { const runId = ai.runId; ai.runId = ""; send("/api/tasks/write-cancel", { name: t.name, runId }).catch(() => {}); }
  }

  async function writeIt() {
    const o = t.open, f = o.f, ai = o.ai;
    if (ai.runId) return;
    const title = f.title.value.trim(), note = f.desc.value.trim();
    if (!title && !note) { ai.note = "Give it a title or a line first."; o.drawAi(); return; }
    const folder = ai.folder.trim();
    if (ai.context === "project" && !folder) { ai.note = "Choose the folder to read first."; o.drawAi(); return; }
    const runId = "w" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    ai.runId = runId; ai.step = "Starting"; ai.note = ""; o.drawAi();
    try {
      await send("/api/tasks/write", { name: t.name, runId, title, note, shape: ai.shape, context: ai.context,
        folder: ai.context === "project" ? folder : "", id: o.id === "new" ? "" : o.id,
        type: f.type.value, priority: f.priority.value, labels: f.labels.value });
      if (ai.context === "project") remember(folder);
    } catch (e) {
      if (ai.runId === runId) { ai.runId = ""; ai.note = String(e.message || e); o.drawAi(); }
    }
  }

  // The run's progress and its end, from the server's "taskwrite" events.
  document.addEventListener("tt-event", e => {
    const ev = e.detail, o = t && t.open;
    if (ev.type !== "taskwrite" || !o || !o.ai || ev.name !== t.name) return;
    const ai = o.ai;
    if (!ai.runId || (ev.run ? ev.run.runId : ev.runId) !== ai.runId) return;
    if (!ev.done) { ai.step = ev.run.step || ai.step; o.drawAi(); return; }
    ai.runId = "";
    if (!ev.ok) { ai.note = ev.error === "Stopped." ? "Stopped." : `Couldn't write it: ${ev.error}`; o.drawAi(); return; }
    ai.undo = o.f.desc.value;
    o.f.desc.value = ev.text;
    ai.note = `Written${ev.cost ? ` for $${ev.cost.toFixed(2)}` : ""}. Read it, edit it, then ${o.id === "new" ? "Create task" : "Save"}.`;
    o.show(false);
    o.drawAi();
  });

  function closePanel(force) {
    if (!t || !t.open) { removePanel(); return true; }
    if (!force && (dirty() || t.open.ai.runId) && !confirm(t.open.ai.runId && !dirty()
      ? "It is still being written. Stop it and close?" : "Discard your changes to this task?")) return false;
    stopWrite(t.open);
    t.open = null;
    removePanel();
    if (location.hash.includes("/task/")) history.replaceState(null, "", tasksHref(t.name, st().view));
    return true;
  }

  const labelsText = v => v.split(",").map(s => s.trim()).filter(Boolean).join(", ");

  function dirty() {
    const o = t && t.open;
    if (!o || !o.f) return false;
    if (o.raw) return o.rawBox.value.replace(/\r/g, "") !== o.d.text;
    const f = o.f, d = o.d;
    if (o.stack) return f.title.value.trim() !== d.title || f.desc.value.trim() !== (d.description || "").trim();
    return f.title.value.trim() !== d.title || f.type.value !== taskTypeName(d.type) || f.priority.value !== d.priority || labelsText(f.labels.value) !== d.labels.join(", ")
      || f.desc.value.trim() !== (d.description || "").trim() || f.status.value !== o.place;
  }

  function drawPanel() {
    const o = t.open, d = o.d, isNew = o.id === "new";
    removePanel();
    const prios = data().options.priorities || [];
    o.place = isNew ? "backlog" : placeOf(d.status);
    const f = o.f = {
      title: el("input", { id: "task-title", value: d.title, "aria-label": "Title", placeholder: "What needs doing?" }),
      status: el("select", { id: "task-status", "aria-label": "Status" },
        [["backlog", "Backlog"], ...data().columns.map(c => [c.id, c.name]), ["completed", "Completed"]]
          .map(([v, n]) => el("option", { value: v, selected: v === o.place }, n)),
        o.place === "unsorted" ? el("option", { value: "unsorted", selected: true, disabled: true }, `${d.status} (no such column)`) : ""),
      type: el("select", { id: "task-type", "aria-label": "Type" },
        TASK_TYPES.map(n => el("option", { value: n, selected: n === taskTypeName(d.type) }, n))),
      priority: el("select", { id: "task-priority", "aria-label": "Priority" },
        ["", ...prios].map(p => el("option", { value: p, selected: p === d.priority }, p || "None")),
        d.priority && !prios.includes(d.priority) ? el("option", { value: d.priority, selected: true }, d.priority) : ""),
      labels: el("input", { id: "task-labels", value: d.labels.join(", "), placeholder: "comma separated, e.g. ui, input", "aria-label": "Labels" }),
      desc: el("textarea", { id: "task-desc", rows: "10", "aria-label": "Description", placeholder: "What it is, why, and how you'll know it's done. Markdown." }),
    };
    f.desc.value = d.description || "";
    o.msg = el("div", { class: "small", id: "task-msg" });
    o.banner = el("div", { class: "tbanner", hidden: true, id: "task-banner" });

    // The description: Write, or Preview (as it reads); a click on the preview writes.
    const preview = el("div", { class: "tpreview", id: "task-preview", tabindex: "0", title: "Click to edit" });
    const wbtn = el("button", { type: "button", role: "tab", id: "task-write" }, "Write");
    const pbtn = el("button", { type: "button", role: "tab", id: "task-show" }, "Preview");
    const show = write => {
      o.write = write;
      f.desc.hidden = !write;
      preview.hidden = write;
      wbtn.classList.toggle("on", write);
      pbtn.classList.toggle("on", !write);
      wbtn.setAttribute("aria-selected", String(write));
      pbtn.setAttribute("aria-selected", String(!write));
      if (!write) preview.replaceChildren(mdNode(f.desc.value.trim() || "*No description yet.*"));
    };
    wbtn.addEventListener("click", () => { show(true); f.desc.focus(); });
    pbtn.addEventListener("click", () => show(false));
    preview.addEventListener("click", e => { if (!e.target.closest("a")) { show(true); f.desc.focus(); } });
    preview.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); show(true); f.desc.focus(); } });

    // Write it for me: what it may read, and what to write, then the button.
    const ai = o.ai, aiBox = el("div", { class: "twrite", id: "task-ai" });
    o.show = show;
    o.drawAi = () => {
      const running = !!ai.runId;
      const seg = (key, opts) => {
        const box = el("div", { class: "tseg", role: "radiogroup", id: `task-ai-${key}` });
        for (const [v, label, tip, off] of opts) {
          const b = el("button", { type: "button", role: "radio", id: `task-ai-${key}-${v}`, class: ai[key] === v ? "on" : "",
            "aria-checked": String(ai[key] === v), title: tip, disabled: running || !!off }, label);
          b.addEventListener("click", () => { ai[key] = v; o.drawAi(); });
          box.append(b);
        }
        return box;
      };
      aiBox.replaceChildren(
        el("div", { class: "twrite-row" },
          el("button", { type: "button", id: "task-write-ai", disabled: running, onclick: writeIt,
            title: "Have Claude write the description from the title and what you've typed. It only fills the box: nothing is saved until you press " + (isNew ? "Create task." : "Save.") }, "Write it for me"),
          seg("shape", [
            ["detail", "Detail", "Expands the description: what it is, why, and what is in and out of it."],
            ["criteria", "Acceptance criteria", "Adds a checklist of things someone else could check to say it's done."],
            ["both", "Both", "A fuller description followed by the acceptance criteria."]]),
          seg("context", [
            ["board", "Task + board", "Uses only the title, your line and the other task titles on this board. No files are read. Fast and cheap (about a cent)."],
            ["project", "Also read the project",
              "Lets Claude read files in the folder you choose (Read, Glob, Grep; it can't change anything) to ground the text in real code and docs. Slower and dearer (about 10 to 30 cents)."]])),
        ai.context === "project" ? el("div", { class: "twrite-row", id: "task-ai-where" },
          el("span", { class: "dim small" }, "Folder to read"),
          el("input", { id: "task-ai-folder", class: "twrite-folder", value: ai.folder, disabled: running, spellcheck: "false", list: "task-ai-recent",
            placeholder: "the project this task is for", "aria-label": "Folder to read",
            title: "The project this task is for. It can be a different repo from the one Claude is working in: type or paste a path, pick a recent one, or Browse.",
            oninput: e => { ai.folder = e.target.value; } }),
          el("datalist", { id: "task-ai-recent" }, recent().map(r => el("option", { value: r }))),
          el("button", { type: "button", id: "task-ai-browse", disabled: running, title: "Choose the folder in a dialog", onclick: async () => {
            try { const p = await pickFolder(`Choose the project this task is for`, ai.folder.trim()); if (p) { ai.folder = p; o.drawAi(); } } catch (e) { ai.note = String(e.message || e); o.drawAi(); }
          } }, "Browse…")) : "",
        running || ai.note || ai.undo ? el("div", { class: "twrite-row small" },
          running ? makeSpinner({ size: "sm" }).node : "",
          running ? el("span", { class: "dim", id: "task-ai-step" }, `${ai.step}…`) : "",
          running ? el("button", { type: "button", id: "task-write-stop", onclick: () => { stopWrite(o); ai.note = "Stopped."; o.drawAi(); } }, "Stop") : "",
          !running && ai.note ? el("span", { class: ai.note.startsWith("Written") ? "ok" : "dim", id: "task-ai-note" }, ai.note) : "",
          !running && ai.undo !== null ? el("button", { type: "button", id: "task-write-undo", title: "Put back what was in the box before",
            onclick: () => { f.desc.value = ai.undo; ai.undo = null; ai.note = ""; o.show(o.write); o.drawAi(); } }, "Undo") : "") : "");
    };
    o.drawAi();

    const facts = isNew ? [] : [["Created", d.created], ["Done", d.done], ["Raised in QA", d.qa], ...d.extra, ["File", d.file]].filter(x => x[1]);
    if (d.inStack) { // a card in a stack moves with it
      f.status.disabled = true;
      f.status.title = `It moves with its stack, ${d.inStack.id}`;
    }
    const typeIcon = el("span", { class: "ttype-pick" }, taskTypeIcon(d.type), f.type);
    f.type.addEventListener("change", () => typeIcon.firstChild.replaceWith(taskTypeIcon(f.type.value)));
    const form = el("div", { class: "tform" },
      el("label", { class: "tfield" }, el("span", { class: "dim small" }, "Title"), f.title),
      el("label", { class: "tfield" }, el("span", { class: "dim small" }, "Type"), typeIcon),
      el("div", { class: "trow2" },
        el("label", { class: "tfield" }, el("span", { class: "dim small" }, "Status"), f.status),
        el("label", { class: "tfield" }, el("span", { class: "dim small" }, "Priority"), f.priority)),
      el("label", { class: "tfield" }, el("span", { class: "dim small" }, "Labels"), f.labels),
      el("div", { class: "tfield" }, el("div", { class: "tdesc-head" }, el("span", { class: "dim small" }, "Description"),
        el("div", { class: "tdesc-tabs", role: "tablist" }, wbtn, pbtn)), f.desc, preview, aiBox),
      facts.length ? el("dl", { class: "jfacts small" }, facts.flatMap(([k, v]) => [el("dt", { class: "dim" }, k), el("dd", {}, v)])) : "",
      ...(d.sections || []).map(s => el("div", { class: "tsection" }, el("h4", {}, s.heading),
        el("div", { class: "dim small" }, "Kept as it is in the file; Edit whole file changes it."), mdNode(s.text || "*(empty)*"))));

    // Edit whole file: the markdown as it is on disk, saved as it is.
    o.rawBox = el("textarea", { id: "task-raw", rows: "22", class: "traw", "aria-label": "The task's whole file", spellcheck: "false" });
    o.rawBox.value = d.text || "";
    const body = el("div", {}, o.raw ? o.rawBox : form);
    const rawBtn = el("button", { type: "button", id: "task-raw-toggle", onclick: () => {
      if (dirty() && !confirm("Switch without saving? Your changes here are dropped.")) return;
      o.raw = !o.raw;
      drawPanel();
    } }, o.raw ? "Back to the form" : "Edit whole file");

    const saveBtn = el("button", { type: "button", class: "primary", id: "task-save", title: "Ctrl+Enter", onclick: save }, isNew ? "Create task" : "Save");
    const actions = el("div", { class: "start-actions tactions" }, saveBtn,
      el("button", { type: "button", id: "task-cancel", onclick: () => closePanel() }, isNew ? "Cancel" : "Close"),
      el("span", { class: "spacer" }),
      isNew ? "" : rawBtn,
      isNew ? "" : el("button", { type: "button", id: "task-delete", class: "tdanger", onclick: del }, "Delete…"));

    const placeChip = isNew ? "" : chip(o.place === "unsorted" ? d.status : listName(o.place),
      o.place === "completed" || o.place === data().done ? "done" : o.place === "backlog" ? "todo" : "now");
    const head = el("div", { class: "jticket-head" },
      isNew ? el("strong", {}, "New task") : el("span", { class: "jkey" }, d.id), placeChip,
      el("span", { class: "spacer" }),
      el("button", { type: "button", class: "right", title: "Close (Esc)", "aria-label": "Close", onclick: () => closePanel() }, "×"));
    const panel = el("aside", { class: "tpanel", role: "dialog", "aria-label": isNew ? "New task" : `${d.id}: ${d.title}`, tabindex: "-1" },
      head, o.banner, body, actions, o.msg, isNew || o.raw ? "" : d.inStack ? inStackSection(d) : startSection(d));
    panel.addEventListener("keydown", e => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); save(); }
    });
    t.tb.showPanel(panel);
    if (!o.raw) show(o.write);
    (isNew ? f.title : panel).focus();
  }

  function banner(text, ...acts) {
    const o = t.open;
    o.banner.hidden = false;
    o.banner.replaceChildren(el("span", {}, text), ...acts);
  }

  async function save() {
    const o = t.open, f = o.f;
    o.msg.className = "small";
    if (o.id === "new") {
      const title = f.title.value.trim();
      if (!title) { o.msg.className = "small st missing"; o.msg.textContent = "A task needs a title."; f.title.focus(); return; }
      try {
        const r = await send("/api/tasks/create", { name: t.name, title, to: f.status.value, type: f.type.value, priority: f.priority.value,
          labels: f.labels.value, description: f.desc.value });
        t.open = null;
        removePanel();
        history.replaceState(null, "", tasksHref(t.name, st().view));
        say(`${r.task.id} created in ${listName(f.status.value)}`);
        await refresh(r.task.id);
      } catch (e) { o.msg.className = "small st missing"; o.msg.textContent = String(e.message || e); }
      return;
    }
    const body = { name: t.name, id: o.id, rev: o.d.rev };
    if (o.stack) {
      if (f.title.value.trim() !== o.d.title) body.title = f.title.value;
      if (f.desc.value.trim() !== (o.d.description || "").trim()) body.description = f.desc.value;
      if (Object.keys(body).length === 3) { o.msg.textContent = "Nothing has changed."; return; }
      try {
        await send("/api/tasks/save", body);
        o.d = await api(`/api/tasks/task?name=${enc(t.name)}&id=${enc(o.id)}`); // (with its cards)
        drawStackPanel();
        t.open.msg.className = "small ok";
        t.open.msg.textContent = "Saved.";
        refresh();
      } catch (e) { o.msg.className = "small st missing"; o.msg.textContent = String(e.message || e); }
      return;
    }
    if (o.raw) body.text = o.rawBox.value;
    else {
      if (f.title.value.trim() !== o.d.title) body.title = f.title.value;
      if (f.type.value !== taskTypeName(o.d.type)) body.type = f.type.value;
      if (f.priority.value !== o.d.priority) body.priority = f.priority.value;
      if (labelsText(f.labels.value) !== o.d.labels.join(", ")) body.labels = f.labels.value;
      if (f.desc.value.trim() !== (o.d.description || "").trim()) body.description = f.desc.value;
      if (f.status.value !== o.place && f.status.value !== "unsorted") body.to = f.status.value;
    }
    if (Object.keys(body).length === 3) { o.msg.textContent = "Nothing has changed."; return; }
    try {
      const r = await send("/api/tasks/save", body);
      o.d = r.task;
      t.open.write = !o.d.description;
      drawPanel();
      t.open.msg.className = "small ok";
      t.open.msg.textContent = "Saved.";
      refresh();
    } catch (e) {
      if (e.status !== 409) { o.msg.className = "small st missing"; o.msg.textContent = String(e.message || e); return; }
      // Changed on disk meanwhile: what was typed stays, the next Save is made
      // over the file as it is now (knowingly), or Reload shows it.
      try { o.d = await api(`/api/tasks/task?name=${enc(t.name)}&id=${enc(o.id)}`); } catch { /* the banner says it anyway */ }
      if (!o.raw) o.place = placeOf(o.d.status);
      banner("This task changed on disk since you opened it. Your changes are still here: Save again to keep yours, or Reload to see the file as it is now. ",
        el("button", { type: "button", id: "task-reload", onclick: () => { t.open.write = !o.d.description; drawPanel(); } }, "Reload"));
    }
  }

  async function del() {
    const o = t.open;
    if (!confirm(`Delete ${o.id}? Its file moves to the board's .deleted folder, so it can be brought back by hand.`)) return;
    try {
      await send("/api/tasks/delete", { name: t.name, id: o.id, rev: o.d.rev });
      t.open = null;
      removePanel();
      history.replaceState(null, "", tasksHref(t.name, st().view));
      say(`${o.id} deleted`);
      refresh();
    } catch (e) {
      o.msg.className = "small st missing";
      o.msg.textContent = e.status === 409 ? "It changed on disk since you opened it: look again before deleting it." : String(e.message || e);
    }
  }

  // The open task changed on disk (an edit in Obsidian, another window): a form
  // with nothing typed in it just shows the new one; one with changes asks.
  async function panelChanged() {
    const o = t.open;
    let now;
    try { now = await api(`/api/tasks/task?name=${enc(t.name)}&id=${enc(o.id)}`); } catch {
      if (t && t.open === o && o.stack) closePanel(true); // (unstacked)
      return;
    }
    if (!t || t.open !== o) return;
    const same = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);
    if (o.stack || now.inStack || o.d.inStack) { // a stack's cards (or a card's stack) change without its own file changing
      if (now.rev === o.d.rev && same(now.cards, o.d.cards) && same(now.inStack, o.d.inStack) && now.feature === o.d.feature) return;
      if (!dirty()) { o.d = now; if (o.stack) drawStackPanel(); else drawPanel(); return; }
    }
    if (now.rev === o.d.rev) return;
    if (!dirty()) { o.d = now; drawPanel(); return; }
    banner("This task just changed on disk. ",
      el("button", { type: "button", onclick: () => { o.d = now; drawPanel(); } }, "Reload"), " ",
      el("button", { type: "button", onclick: () => { o.banner.hidden = true; } }, "Keep editing"));
  }

  // Start workflow, as on a Jira ticket: the feature's name and project, then the
  // server makes the folder, writes the task in as its Ticket, starts the
  // session and moves the task to the board's start column (taskboard.js draws it).
  // A card in a stack is started with its stack: here is the way to it, and out of it.
  function inStackSection(d) {
    const s = d.inStack;
    return el("div", { class: "start-panel", id: "task-in-stack" },
      el("div", { class: "start-title" }, `In the stack ${s.id}`),
      el("div", { class: "small" }, s.title),
      el("div", { class: "small dim" }, s.locked || "It moves with its stack, and becomes part of one feature when the stack is started."),
      el("div", { class: "start-actions" },
        el("a", { href: tasksHref(t.name, st().view, s.id) }, `Open ${s.id} →`), " ",
        el("button", { type: "button", id: "task-take-out", disabled: !!s.locked, title: s.locked || "Back on the board on its own, just after the stack",
          onclick: async () => { if (await t.tb.stackRun("remove", { stack: s.id, id: d.id })) panelChanged(); } }, "Take it out")));
  }

  function startSection(d) {
    const start = columnOf(data().options.startColumn);
    const stack = d.type === "Stack", n = (d.cards || []).length;
    return t.tb.startSection({
      id: d.id,
      noun: stack ? "stack" : "",
      started: d.feature || (data().started || {})[d.id],
      name: d.id, // the feature is named by the task's ID; its title is the feature's subheading
      project: data().options.project || "",
      workdir: data().options.workdir || "",
      moves: !start ? "" : stack ? `${d.id} and its ${n} card${n === 1 ? "" : "s"} move to ${start.name}, and stay together until the workflow is cancelled.${d.kind === "bug" ? " Every card is a bug, so the feature suggests Debug first." : ""}` : `${d.id} moves to ${start.name}.`,
      send: fields => send("/api/tasks/start", { name: t.name, ...fields }),
      close: closePanel,
      after: () => refresh(),
      cancelled: r => {
        const moved = r.movedTo ? `${d.id} is back in ${r.movedTo}. ` : "";
        stripSay(`Workflow cancelled. ${moved}${r.folder === "removed" ? "The empty feature folder was moved to features/.deleted." : r.folder === "archived" ? "The feature stays in Archived." : "The feature folder was kept."}`);
      },
    });
  }

  // ----------------------------------------------------------- events

  // A change on disk (a hand edit, another window) or by this server's own
  // timer: the board is read again (cheap). This page's own changes it has
  // already drawn.
  document.addEventListener("tt-event", e => {
    const ev = e.detail;
    if (ev.type !== "tasks" || (ev.client && ev.client === client)) return;
    if (listBox && listBox.classList.contains("on")) {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => { if (listBox && listBox.classList.contains("on")) renderTasks(listBox); }, 250);
      return;
    }
    if (!t || !ev.name || ev.name !== t.name || !t.box.classList.contains("on")) return;
    t.tb.refreshSoon();
  });

  // Leaving the board for another page closes the panel without asking: the
  // hash has gone already, so there is nothing to stay on.
  window.addEventListener("hashchange", () => { if (t && !location.hash.startsWith("#tasks/")) { stopWrite(t.open); t.open = null; removePanel(); } });

  return { renderTasks, renderTaskBoard };
})();
