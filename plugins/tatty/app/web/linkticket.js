// Link ticket…: a Jira ticket (on the board, or any key Jira has) or a Tasks card linked to a feature that exists
// already, such as one made from a design document. Linked, the ticket moves with the feature as if the feature had
// been started from it (In Progress now, In Review when its request opens). Several tickets can be linked, each can
// be unlinked; Jira's status stays where it is when one is. The feature's hero (overview.js) draws linkedChips(f).

const JIRA_KEY_RE = /^[A-Za-z][A-Za-z0-9_]+-\d+$/;

// The chips of what was linked afterwards, each with its Unlink, and the Link ticket… button.
function linkedChips(f) {
  if (f.iteration) return "";
  const unlink = (label, work) => el("button", { type: "button", class: "ag-unlink", title: `Unlink ${label} (its status stays where it is)`,
    "aria-label": `Unlink ${label}`, onclick: async e => {
      e.currentTarget.disabled = true;
      try { await work(); featureCache.delete(f.name); route(); } catch (err) { e.currentTarget.disabled = false; alert(String(err.message || err)); }
    } }, "×");
  const chips = [
    ...(f.linked || []).map(c => el("span", { class: "ag-tag ag-linked", "data-key": c.id },
      el("a", { href: "#jira", title: c.title }, taskTypeIcon(c.type), " ", c.id),
      unlink(c.id, () => api("/api/jira/unlink", { feature: f.name, key: c.id })))),
    ...(f.task && f.task.late ? [el("span", { class: "ag-tag ag-linked", "data-key": f.task.id },
      el("a", { href: tasksHref(f.task.board, "board", f.task.id), title: `On the ${f.task.board} board` }, f.task.id),
      unlink(f.task.id, () => api("/api/tasks/unlink", { name: f.task.board, feature: f.name, id: f.task.id })))] : []),
  ];
  const add = f.linkable === false ? "" : el("button", { type: "button", class: "ag-ghost", id: "feature-link-ticket",
    title: "Link a Jira ticket or a Tasks card to this feature: it moves with the feature",
    onclick: () => openSidePanel("Link a ticket", msg => linkTicketForm(f, msg)) }, "Link ticket…");
  return [...chips, add];
}

function linkTicketForm(f, msg) {
  const done = async work => {
    msg.textContent = "";
    try {
      const r = await work();
      closeSidePanel();
      featureCache.delete(f.name);
      route();
      return r;
    } catch (err) { msg.textContent = String(err.message || err); }
  };
  const filter = el("input", { id: "link-filter", "aria-label": "Search tickets, or type a Jira key", placeholder: "Search, or type a Jira key like STAR-1234" });
  const list = el("div", { class: "link-list", id: "link-list" });
  const tabs = [["jira", "Jira"], ...(f.task ? [] : [["tasks", "Tasks"]])];
  let tab = "jira", jira = null, board = "", boards = null, cards = [];
  const row = (id, title, extra, go) => el("button", { type: "button", class: "link-row", "data-key": id, onclick: go },
    el("b", {}, id), " ", el("span", {}, title), extra ? el("span", { class: "dim small" }, ` · ${extra}`) : "");
  const say = text => list.replaceChildren(el("p", { class: "dim small" }, text));

  function paint() {
    const q = filter.value.trim().toLowerCase();
    if (tab === "jira") {
      if (!jira) return say("Reading the Jira board…");
      if (!jira.connected) return list.replaceChildren(el("p", { class: "dim small" }, "Jira isn't connected: ", el("a", { href: "#settings", onclick: closeSidePanel }, "connect it in Settings"), "."));
      const typed = filter.value.trim().toUpperCase();
      const free = JIRA_KEY_RE.test(typed) && !(jira.started || {})[typed]
        ? [row(typed, "Link this key (read from Jira)", "", () => done(() => api("/api/jira/link", { feature: f.name, key: typed })))] : [];
      const rows = (jira.issues || []).filter(i => !(jira.started || {})[i.key] && (!q || `${i.key} ${i.summary}`.toLowerCase().includes(q)))
        .slice(0, 60).map(i => row(i.key, i.summary, i.status, () => done(() => api("/api/jira/link", { feature: f.name, key: i.key }))));
      list.replaceChildren(...free, ...rows);
      if (!free.length && !rows.length) say("No open ticket matches. Type its key to link one that isn't on the board.");
    } else {
      if (!boards) return say("Reading the Tasks boards…");
      if (!boards.length) return say("There are no Tasks boards yet.");
      const rows = cards.filter(t => !q || `${t.id} ${t.title}`.toLowerCase().includes(q)).slice(0, 80)
        .map(t => row(t.id, t.title, t.status || "", () => done(() => api("/api/tasks/link", { name: board, feature: f.name, id: t.id }))));
      list.replaceChildren(...rows);
      if (!rows.length) say("No card here is free to link (a stack, or a card with a workflow already, can't be).");
    }
  }
  const boardPick = el("select", { id: "link-board", "aria-label": "Tasks board", hidden: true, onchange: () => loadBoard(boardPick.value) });
  async function loadBoard(name) {
    board = name;
    cards = [];
    paint();
    try {
      const b = await api("/api/tasks/board?name=" + encodeURIComponent(name));
      const all = [...(b.unsorted || []), ...((b.backlog || {}).items || []), ...(b.columns || []).flatMap(c => c.tasks || [])];
      cards = all.filter(t => t.type !== "Stack" && !t.feature && !(b.started || {})[t.id]);
    } catch (err) { msg.textContent = String(err.message || err); }
    paint();
  }
  function open(which) {
    tab = which;
    for (const b of tabEls) b.classList.toggle("on", b.dataset.tab === which);
    boardPick.hidden = which !== "tasks";
    if (which === "jira" && !jira) api("/api/jira").then(j => { jira = j; paint(); }).catch(err => { msg.textContent = String(err.message || err); });
    if (which === "tasks" && !boards) api("/api/tasks").then(t => {
      boards = (t.boards || []).map(b => b.name);
      boardPick.replaceChildren(...boards.map(n => el("option", { value: n }, n)));
      if (boards.length) loadBoard(boards[0]); else paint();
    }).catch(err => { msg.textContent = String(err.message || err); });
    paint();
  }
  const tabEls = tabs.map(([k, label]) => el("button", { type: "button", class: "link-tab", "data-tab": k, onclick: () => open(k) }, label));
  filter.addEventListener("input", paint);
  open("jira");
  return el("div", { class: "card new-feature link-ticket", id: "link-ticket-form" },
    el("strong", {}, `Link a ticket to ${f.name}`),
    el("div", { class: "link-tabs" }, tabEls), boardPick, el("div", { class: "row" }, filter), list,
    el("p", { class: "dim small" }, "The ticket moves with this feature: it goes to In Progress now (a card to its board's start column), and a Jira ticket to In Review when the request opens. ",
      "Its text is added to the feature's Ticket. Unlinking leaves its status alone."));
}
