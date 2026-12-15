// The six pages, the same for every look: only the stack's token (look.stack) changes, and a look may lay
// out the whole board itself (look.board, the swimlanes). window.Pages[page](host, ctx).
// ctx = { which ("tasks" | "jira"), boardData, look, open(sid), redraw(), cleanup[], ui (kept across redraws) }.
"use strict";
(function () {
  const K = window.Kit, el = K.el, M = K.model;

  // ---------------------------------------------------------------- a stack's token
  // What the look draws, with what every token needs: its ref for dragging, picking and the menu.
  function token(st, ctx) {
    const n = ctx.look.stack(st, ctx);
    n.classList.add("tstack");
    if (K.sel.has("@" + st.id)) n.classList.add("sk-picked");
    if (st.fresh) { n.classList.add("sk-fresh"); delete st.fresh; }
    n.dataset.stack = st.id;
    n.dataset.kind = M.kind(st);
    if (st.started) n.dataset.started = "1";
    if (!n.hasAttribute("tabindex")) n.setAttribute("tabindex", "0");
    n.setAttribute("role", "listitem");
    n.setAttribute("aria-label", `Stack ${K.stackLabel(st)}: ${st.title}, ${st.members.length} cards`);
    if (!n.querySelector(":scope > .sk-tick")) n.append(el("span", { class: "sk-tick", "aria-hidden": "true" }, "✓"));
    return n;
  }
  const item = (ref, ctx) => ref.startsWith("@") ? token(M.stack(ref.slice(1)), ctx) : K.card(M.task(ref), ctx);

  // ---------------------------------------------------------------- the board (Tasks or Jira)
  function column(id, name, items, ctx, extra) {
    extra = extra || {};
    const n = items.reduce((a, r) => a + (r.startsWith("@") ? M.stack(r.slice(1)).members.length : 1), 0);
    const stacks = items.filter(r => r.startsWith("@")).length;
    return el("section", { class: "tcol" + (extra.rail ? " trail" : "") + (id === ctx.boardData.done ? " tdone" : ""), "data-col": id, "data-cat": extra.cat || null },
      el("div", { class: "tcol-head" },
        el("h3", {}, name, " ", el("span", { class: "dim tcount", title: stacks ? `${n} cards, ${stacks} in stacks` : `${n} cards` }, String(n))),
        id === ctx.boardData.done ? el("span", { class: "dim small" }, "✓") : "",
        extra.rail ? "" : el("button", { type: "button", class: "tcol-menu", "aria-label": `${name} column menu` }, "⋯")),
      el("div", { class: "tcards", "data-list": id, role: "list", "aria-label": name }, items.map(r => item(r, ctx))),
      extra.rail ? el("a", { class: "small tall", href: "#" }, "All 14 in the backlog →")
        : ctx.which === "tasks" ? el("div", { class: "tquick-row" }, el("input", { class: "tquick", placeholder: "+ Add a task", "aria-label": `Add a task to ${name}` }),
          el("select", { class: "tquick-type", "aria-label": "Type" }, ["Task", "Bug", "Story", "Epic"].map(x => el("option", {}, x)))) : "");
  }

  function boardBar(ctx) {
    const b = ctx.boardData;
    if (ctx.which === "jira") {
      return el("div", { class: "board-bar tasks-bar" },
        el("h2", {}, "Jira"), el("span", { class: "dim" }, "ORB board · example.atlassian.net"),
        el("span", { class: "chip todo sk-jnote", title: "A stack is Tatty's own grouping: Jira is never told about it. Starting one moves every ticket in it to In Progress." },
          "Stacks live in Tatty: Jira isn't changed"),
        el("span", { class: "spacer" }), el("input", { type: "search", placeholder: "Filter (/)", "aria-label": "Filter tickets" }),
        newStackBtn(ctx), el("button", { type: "button" }, "Refresh"));
    }
    return el("div", { class: "board-bar tasks-bar" },
      el("a", { href: "#" }, "← All boards"), el("h2", {}, b.name),
      el("nav", { class: "ttabs", "aria-label": "Lists" }, el("a", { class: "ttab on", href: "#" }, "Board"),
        el("a", { class: "ttab", href: "#" }, "Backlog (14)"), el("a", { class: "ttab", href: "#" }, "Completed (31)")),
      el("span", { class: "spacer" }), el("input", { type: "search", placeholder: "Filter (/)", "aria-label": "Filter tasks" }),
      el("button", { type: "button", class: "primary" }, "+ New task"), newStackBtn(ctx),
      el("button", { type: "button" }, "Clear done (2)"), el("button", { type: "button", class: "small" }, `${b.prefix}-…`));
  }
  function newStackBtn(ctx) {
    return el("button", { type: "button", id: "sk-new-stack", class: K.picking ? "sk-on" : "",
      title: "Pick the cards that go in it, then press Stack them",
      onclick: () => { K.picking = !K.picking; if (!K.picking) K.sel.clear(); ctx.redraw(); if (K.picking) K.toast("Stack", "Click each card that goes in", "Then press Stack them. Esc stops."); } },
      K.icon("Stack"), K.picking ? " Picking…" : " New stack");
  }

  function boardBody(ctx) {
    const b = ctx.boardData;
    if (ctx.look.board) return ctx.look.board(ctx, { item, token, column });
    const cols = [];
    if (b.backlog) cols.push(column("backlog", "Backlog", b.backlog, ctx, { rail: true }));
    for (const c of b.columns) cols.push(column(c.id, c.name, c.items, ctx, c));
    return el("div", { class: "tboard", id: "sk-board" }, cols);
  }

  function boardPage(host, ctx, above) {
    const tools = el("div", { class: "tboard-tools" },
      ctx.which === "tasks" ? el("button", { type: "button", class: "trail-toggle" }, "‹ Hide backlog") : "",
      el("span", { class: "dim small" }, "Drag a card onto another to stack them, or Ctrl+click to pick several. A stack moves as one. Enter opens it."));
    const body = el("div", { class: "tasks-body" }, tools, boardBody(ctx));
    host.replaceChildren(el("div", { class: "tasks-page sk-board-page" + (K.picking ? " sk-picking" : "") }, boardBar(ctx), above || "", body),
      K.selBar(ctx));
    K.wire(body, ctx);
    if (K.picking && !K.sel.size) {
      host.querySelector(".sk-selbar").hidden = false;
      host.querySelector(".sk-selbar").replaceChildren(el("strong", {}, "New stack"), el("span", {}, "Click each card that goes in."),
        el("button", { type: "button", onclick: () => { K.picking = false; ctx.redraw(); } }, "Stop"));
    }
  }

  // ---------------------------------------------------------------- making a stack: the guide and its demos
  const WAYS = [
    ["pick", "Pick, then Stack them", "Ctrl+click (or Shift+click) the cards, or press New stack and click them. A bar comes up: Stack them makes one where the first card was."],
    ["drop", "Drop a card on a card", "Drag a card onto another: they become a stack, in the place of the one you dropped on. The column says so before you let go."],
    ["add", "Add to a stack", "Drop a card on a stack, or right-click a card ▸ Add to stack. Dropping a stack on a stack merges them. Right-click ▸ Take out puts one back."],
  ];
  function makePage(host, ctx) {
    const guide = el("div", { class: "sk-guide" },
      el("div", { class: "sk-guide-head" }, el("strong", {}, "Three ways to make a stack"), el("span", { class: "dim small sk-say" }, K.demoSay || "Try them on the board below, or watch."),
        el("span", { class: "spacer" }),
        el("button", { type: "button", class: "primary", id: "sk-play", onclick: () => play(ctx, ["pick", "drop", "add"]) }, "▶ Play all"),
        el("button", { type: "button", onclick: () => { M.reset(); K.sel.clear(); ctx.redraw(); } }, "Reset the board")),
      el("div", { class: "sk-ways" }, WAYS.map(([k, title, text], i) => el("div", { class: "sk-way" + (K.demoWay === k ? " sk-on" : ""), "data-way": k },
        el("div", { class: "sk-way-n" }, String(i + 1)), el("div", {}, el("strong", {}, title), el("p", { class: "dim small" }, text),
          el("button", { type: "button", class: "small", onclick: () => play(ctx, [k]) }, "Show me"))))));
    boardPage(host, ctx, guide);
  }

  // A demo: a pointer that moves to things and does what a person would, through the same model calls.
  // A demo runs across redraws (each step redraws the board); leaving the page stops it (Board.go bumps K.demoRun).
  async function play(ctx, ways) {
    const run = ++K.demoRun;
    try { await playSteps(ctx, ways, run); } catch (e) { if (e !== "stopped") throw e; }
    K.demoWay = ""; K.demoSay = "";
    document.querySelectorAll(".sk-pointer, .sk-ghost").forEach(n => n.remove());
  }
  async function playSteps(ctx, ways, run) {
    const wait = ms => new Promise((r, no) => setTimeout(() => run === K.demoRun ? r() : no("stopped"), K.motion() ? ms : Math.min(ms, 500)));
    const find = sel => document.querySelector(sel);
    document.querySelectorAll(".sk-pointer, .sk-ghost").forEach(n => n.remove());
    const ptr = el("div", { class: "sk-pointer" + (K.motion() ? " sk-glide" : "") });
    document.body.append(ptr);
    const to = n => { if (!n) return; const r = n.getBoundingClientRect(); ptr.style.transform = `translate(${r.left + r.width * .55}px, ${r.top + r.height * .45}px)`; };
    const tap = async () => { ptr.classList.add("sk-tap"); await wait(220); ptr.classList.remove("sk-tap"); };
    const say = text => { K.demoSay = text; const h = find(".sk-say"); if (h) h.textContent = text; };
    let ghost = null;
    const carry = (n, target) => {
      ghost = n.cloneNode(true); ghost.classList.add("tghost", "sk-ghost", K.motion() ? "sk-glide" : "x");
      const r = n.getBoundingClientRect(); ghost.style.width = r.width + "px"; ghost.style.transform = `translate(${r.left}px, ${r.top}px)`;
      document.body.append(ghost); n.classList.add("sk-dragging");
      requestAnimationFrame(() => { const t = target.getBoundingClientRect(); ghost.style.transform = `translate(${t.left + 18}px, ${t.top + 14}px)`; to(target); });
    };
    const first = find(".sk-way");
    M.reset(); K.sel.clear(); K.picking = false; ctx.redraw({ keepDemo: true });
    for (const w of ways) {
      K.demoWay = w;
      document.querySelectorAll(".sk-way").forEach(x => x.classList.toggle("sk-on", x.dataset.way === w));
      if (w === "pick") {
        say("Ctrl+click SF-0038…"); to(find('[data-drag="SF-0038"]')); await wait(900); await tap();
        K.sel.add("SF-0038"); ctx.redraw({ keepDemo: true }); await wait(300);
        say("…and SF-0039"); to(find('[data-drag="SF-0039"]')); await wait(800); await tap();
        K.sel.add("SF-0039"); ctx.redraw({ keepDemo: true }); await wait(400);
        say("Then Stack them"); to(find("#sk-stack-them")); await wait(900); await tap();
        const st = M.makeStack([...K.sel]); K.sel.clear(); ctx.redraw({ keepDemo: true });
        K.toast("Stack", `${K.stackLabel(st)} made from 2 cards`, "Name it in its panel. Start it like a task.");
        to(find(`[data-stack="${st.id}"]`)); await wait(1500);
      } else if (w === "drop") {
        say("Drag SF-0046 onto SF-0045…"); const a = find('[data-drag="SF-0046"]'), b = find('[data-drag="SF-0045"]');
        to(a); await wait(900); carry(a, b); await wait(900);
        b.classList.add("sk-drop-stack"); await wait(700);
        ghost.remove(); ghost = null;
        const st = M.makeStack(["SF-0045", "SF-0046"]); ctx.redraw({ keepDemo: true });
        K.toast("Stack", `${K.stackLabel(st)} made: SF-0045 and SF-0046`, "Drop more cards on it, or open it to name it.");
        to(find(`[data-stack="${st.id}"]`)); await wait(1500);
      } else if (w === "add") {
        say("Drag SF-0047 onto the Hangar stack…"); const a = find('[data-drag="SF-0047"]'), b = find('[data-stack="SF-0040"]');
        to(a); await wait(900); carry(a, b); await wait(900);
        b.classList.add("sk-drop-add"); await wait(700);
        ghost.remove(); ghost = null;
        M.addTo("SF-0040", ["SF-0047"]); ctx.redraw({ keepDemo: true });
        K.toast("Stack", "SF-0047 added to SF-0040", "Hangar screen polish: 5 cards");
        to(find('[data-stack="SF-0040"]')); await wait(1500);
      }
    }
    K.demoWay = ""; say("Try them on the board below, or watch.");
    if (first) document.querySelectorAll(".sk-way").forEach(x => x.classList.remove("sk-on"));
  }

  // ---------------------------------------------------------------- the stack's panel
  function ticketDoc(st) {
    const ms = M.members(st), kind = M.kind(st);
    const mix = M.mix(st).map(([k, n]) => `${n} ${k === "Story" ? (n > 1 ? "stories" : "story") : k.toLowerCase() + (n > 1 ? "s" : "")}`).join(", ");
    const meta = (pairs) => el("ul", {}, pairs.filter(p => p[1]).map(([k, v]) => el("li", {}, el("strong", {}, k + ":"), " " + v)));
    return el("div", { class: "sk-doc" },
      el("h1", {}, `${K.stackLabel(st)}: ${st.title}`),
      meta([["Type", `Stack of ${ms.length} (${mix})`], ["Starts with", kind === "bug" ? "Debug: every card is a bug" : ""],
        [st.jira ? "Jira" : "Board", st.jira ? "ORB board (the tickets are read, never changed)" : `Starfall, the Tasks board`], ["Copied from Tatty", "2026-12-15 10:42"]]),
      el("h2", {}, "What this stack is for"),
      el("p", {}, st.desc || el("em", {}, "(none yet: the line typed in the panel goes here)")),
      el("h2", {}, "The cards, in the order to take them"),
      el("ol", {}, ms.map(t => el("li", {}, el("code", {}, t.id), " ", t.title, t.type === "Bug" ? el("span", { class: "dim" }, " (bug)") : ""))),
      ms.map(t => [el("h2", {}, `${t.id}: ${t.title}`),
        meta([["Type", t.type], ["Priority", t.priority], ["Labels", t.labels.join(", ")], ["Raised in QA", t.source ? `${t.source} (qa/Bugs)` : ""]]),
        el("p", {}, t.desc || el("em", {}, "(no description)"))]));
  }

  function panelPage(host, ctx) {
    const st = M.stack(ctx.ui.k) || M.stack("SF-0040");
    ctx.which = st.jira ? "jira" : "tasks";
    ctx.boardData = M.boards[ctx.which];
    boardPage(host, ctx);
    const close = () => window.Board.go({ p: ctx.ui.from || (st.jira ? "jira" : "board") });
    const ms = M.members(st), kind = M.kind(st);
    const place = M.placeOf("@" + st.id);
    const startCol = ctx.boardData.columns.find(c => c.id === ctx.boardData.start);
    const locked = !!st.started;

    // the cards, in work order: drag a row's handle to reorder, × takes one out
    const rows = el("div", { class: "sk-members", role: "list", "aria-label": "Cards in this stack" },
      ms.map((t, i) => el("div", { class: "sk-mrow", role: "listitem", "data-i": i },
        el("span", { class: "sk-handle", title: locked ? "Started: the feature plans from these" : "Drag to reorder", "aria-hidden": "true" }, locked ? "🔒" : "⋮⋮"),
        el("span", { class: "sk-mrow-n dim" }, String(i + 1)), K.icon(t.type), el("span", { class: "jkey" }, t.id),
        el("span", { class: "sk-mrow-t" }, t.title),
        t.source ? el("span", { class: "tlabel sk-from" }, "QA " + t.source) : "",
        t.priority ? K.chip(t.priority, K.prioClass(t.priority)) : "",
        locked ? "" : el("button", { type: "button", class: "sk-x", title: "Take it out: it goes back on the board as a loose card", "aria-label": `Take ${t.id} out`,
          onclick: () => { const r = M.takeOut(t.id); K.toast("Stack", `${t.id} taken out`, r.gone ? "One card left, so the stack is gone." : "It's loose again, beside the stack."); if (r.gone) close(); else ctx.redraw(); } }, "×"))));
    if (!locked) reorderable(rows, (from, to) => { M.reorder(st.id, from, to); ctx.redraw(); });

    const loose = M.lists(ctx.which).flatMap(([, , items]) => items.filter(r => !r.startsWith("@")));
    const add = el("input", { class: "tquick", list: "sk-loose", placeholder: "+ Add a card: type its ID or title", "aria-label": "Add a card to the stack", disabled: locked });
    add.addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      const v = add.value.trim().toLowerCase();
      const hit = loose.find(id => id.toLowerCase() === v || M.task(id).title.toLowerCase().includes(v));
      if (!hit) { K.toast("Stack", "No loose card matches", "Cards already in a stack can't be in two."); return; }
      M.addTo(st.id, [hit]); ctx.redraw();
    });
    const facts = [["Where", place ? place.name : "—"], ["Cards", `${ms.length}`], ["Made", "today, 10:31"], ["File", st.jira ? "<home>/jira/stacks.json" : `tasks/Starfall/items/${st.id} - ${st.title}.md`]];

    const start = locked
      ? el("div", { class: "start-panel", id: "stack-workflow" },
        el("div", { class: "start-title" }, "A feature was made from this stack"),
        el("div", {}, K.chip(st.wf[0], "route"), " ", K.chip(st.wf[1], "now"), " ", el("a", { href: "#" }, st.wf[2])),
        el("p", { class: "small dim" }, `All ${ms.length} cards say “in ${st.started}” and move with it. The feature's Ticket lists them in this order.`),
        el("div", { class: "start-actions" }, el("a", { href: "#", onclick: e => { e.preventDefault(); window.Board.go({ p: "feature" }); } }, st.started + " →"), " ",
          el("button", { type: "button", onclick: () => { delete st.started; delete st.wf; K.toast("Workflow cancelled", `${K.stackLabel(st)} is back in To Do`, "The stack stays; only its feature went."); ctx.redraw(); } }, "Cancel workflow")))
      : el("div", { class: "start-panel", id: "stack-start" },
        el("div", { class: "start-title" }, "Start workflow"),
        el("div", { class: "small" }, "One feature for the whole stack: one look round the code, one plan, one branch."),
        el("label", { class: "tfield" }, el("span", { class: "dim small" }, "Feature"), el("input", { value: st.jira ? st.id : st.id, "aria-label": "Feature name" })),
        el("div", { class: "small sk-kv" }, el("span", { class: "dim" }, "Project"), el("span", { class: "copyable" }, el("code", {}, "C:/work/starfall")), el("button", { type: "button", class: "small" }, "Choose…")),
        el("div", { class: "small sk-kv" }, el("span", { class: "dim" }, "Worked on in"), el("span", { class: "dim" }, "the project itself"), el("button", { type: "button", class: "small" }, "Choose…")),
        el("div", { class: "small sk-kv" }, el("span", { class: "dim" }, "Branch"),
          el("input", { class: "branch-name", size: 34, value: `feature/${st.id}-${st.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "")}`, "aria-label": "Branch name" })),
        el("div", { class: "small sk-kv" }, el("label", {}, el("input", { type: "checkbox" }), " Own worktree"), el("span", { class: "spacer" }),
          el("span", { class: "dim" }, "Model"), el("select", { "aria-label": "Model" }, el("option", {}, "Opus 5.5 · high"), el("option", {}, "Sonnet 5.5"))),
        el("ul", { class: "small sk-will" },
          el("li", {}, startCol ? `All ${ms.length} cards move to ${startCol.name}, together.` : ""),
          kind === "bug" ? el("li", { class: "sk-bugnote" }, K.icon("Bug"), " Every card is a bug: the feature's first section is Debug.")
            : el("li", {}, `It's ${kind === "mixed" ? "a mix" : "all " + ms[0].type.toLowerCase() + "s"}: the feature starts with Explore, as a task does.`),
          M.sources(st).length ? el("li", {}, `${M.sources(st).join(", ")} came from QA: their bugs will say which feature is fixing them.`) : "",
          st.jira ? el("li", {}, "Jira: each ticket moves to In Progress. Nothing else is written there.") : ""),
        el("div", { class: "start-actions" }, el("button", { type: "button", class: "primary", id: "stack-start-go", onclick: () => {
          st.started = st.id; st.wf = ["0 of 6 sections done", kind === "bug" ? "Next: Debug" : "Next: Explore", "opening"];
          if (startCol) M.move("@" + st.id, startCol.id, ctx.which);
          K.toast("Workflow", `${st.id} made from ${ms.length} cards`, `Its Ticket lists them all. ${startCol ? "They moved to " + startCol.name + "." : ""}`); ctx.redraw();
        } }, "Start workflow")));

    const panel = el("aside", { class: "tpanel sk-panel", role: "dialog", "aria-label": `Stack ${K.stackLabel(st)}` },
      el("div", { class: "jticket-head" }, K.icon("Stack"), el("span", { class: "jkey" }, K.stackLabel(st)), K.chip(place ? place.name : "", "now"), K.kindChip(st),
        el("span", { class: "spacer" }), el("button", { type: "button", class: "right", "aria-label": "Close", onclick: close }, "×")),
      el("div", { class: "tform" },
        el("label", { class: "tfield" }, el("span", { class: "dim small" }, "Stack name"), el("input", { value: st.title, "aria-label": "Stack name" })),
        el("label", { class: "tfield" }, el("span", { class: "dim small" }, "What it's for (optional: it heads the Ticket)"),
          el("textarea", { rows: "2", placeholder: "e.g. Polish the hangar screen before the fleet update" }, st.desc || "")),
        el("div", { class: "tfield" }, el("div", { class: "tdesc-head" }, el("span", { class: "dim small" }, `The cards, in the order to take them`),
          el("span", { class: "dim small" }, locked ? "Locked: it has started" : "Drag ⋮⋮ to reorder")), rows,
          locked ? "" : add, el("datalist", { id: "sk-loose" }, loose.map(id => el("option", { value: id }, M.task(id).title))))),
      el("dl", { class: "jfacts small" }, facts.flatMap(([k, v]) => [el("dt", { class: "dim" }, k), el("dd", {}, v)])),
      el("div", { class: "start-actions tactions" }, el("button", { type: "button", class: "primary" }, "Save"), el("button", { type: "button", onclick: close }, "Close"),
        el("span", { class: "spacer" }), el("button", { type: "button", class: "tdanger", disabled: locked, title: locked ? "Its feature plans from these cards" : "",
          onclick: () => { M.unstack(st.id); K.toast("Stack", `${K.stackLabel(st)} unstacked`, `${ms.length} cards are loose again, where it was.`); close(); } }, "Unstack…")),
      start,
      el("details", { class: "sk-ticket", open: true }, el("summary", {}, el("strong", {}, "The Ticket the feature plans from"), el("span", { class: "dim small" }, ` · ${st.started || st.id} - Ticket.md`)), ticketDoc(st)));
    // On the page's body, as taskboard.js's showPanel does (inside <main> it would sit under the top bar), just under the board's bar.
    const shade = el("div", { class: "tshade", onclick: close });
    panel.style.top = document.getElementById("sb").offsetHeight + "px";
    document.body.append(shade, panel);
    window.Board.cleanup(() => { shade.remove(); panel.remove(); });
  }

  // Rows that a handle drags up and down; done(from, to) when let go.
  function reorderable(list, done) {
    let d = null;
    list.addEventListener("pointerdown", e => {
      const h = e.target.closest(".sk-handle");
      if (!h) return;
      const row = h.closest(".sk-mrow");
      d = { row, from: +row.dataset.i };
      row.classList.add("sk-lift");
      e.preventDefault();
    });
    const move = e => {
      if (!d) return;
      const rows = [...list.children];
      const over = rows.find(r => { const b = r.getBoundingClientRect(); return e.clientY >= b.top && e.clientY <= b.bottom; });
      if (over && over !== d.row) {
        const b = over.getBoundingClientRect();
        list.insertBefore(d.row, e.clientY < b.top + b.height / 2 ? over : over.nextSibling);
      }
    };
    const up = () => {
      if (!d) return;
      const to = [...list.children].indexOf(d.row);
      d.row.classList.remove("sk-lift");
      const from = d.from; d = null;
      if (to !== from) done(from, to);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    window.Board.cleanup(() => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); });
  }

  // ---------------------------------------------------------------- QA's bugs
  const SEV = { Critical: "bad", Major: "now", Minor: "todo", Trivial: "skip" };
  function qaPage(host, ctx) {
    const ui = ctx.ui;
    ui.qa = ui.qa || new Set();
    const picked = ui.qa;
    const stackOfTask = tid => tid ? M.stackOf(tid) : null;
    const where = b => {
      if (!b.task) return el("span", { class: "dim" }, "—");
      const st = stackOfTask(b.task), p = M.placeOf(b.task) || (st && M.placeOf("@" + st.id));
      return el("span", {}, el("code", {}, b.task), st ? [" in ", el("a", { href: "#", class: "sk-instack", onclick: e => { e.preventDefault(); window.Board.go({ p: "panel", k: st.id, from: "qa" }); } }, K.icon("Stack"), " ", st.id)] : "",
        p ? el("span", { class: "dim" }, ` · ${p.name}`) : "");
    };
    const rows = M.bugs.filter(b => !["Closed", "Verified"].includes(b.status)).map(b => el("tr", { "data-bug": b.id, class: picked.has(b.id) ? "sk-qpick" : "" },
      el("td", {}, el("input", { type: "checkbox", checked: picked.has(b.id), "aria-label": `Pick ${b.id}`,
        onchange: e => { e.target.checked ? picked.add(b.id) : picked.delete(b.id); ctx.redraw(); } })),
      el("td", {}, el("a", { href: "#" }, b.id)), el("td", {}, el("a", { href: "#" }, b.title)),
      el("td", {}, K.chip(b.severity, SEV[b.severity])), el("td", {}, b.status), el("td", { class: "dim" }, b.feature || ""), el("td", { class: "small" }, where(b))));

    const result = ui.qaResult ? resultCard(ctx, ui.qaResult) : "";
    const n = picked.size;
    const bar = n ? el("div", { class: "sk-selbar sk-qabar" }, el("strong", {}, `${n} bug${n > 1 ? "s" : ""} picked`),
      el("button", { type: "button", class: "primary", id: "sk-qa-stack", onclick: e => { const r = e.currentTarget.getBoundingClientRect(); qaMenu(ctx, r.left, r.top, picked); } }, K.icon("Stack"), " Stack these ▾"),
      el("button", { type: "button", onclick: () => { picked.clear(); ctx.redraw(); } }, "Clear"),
      el("span", { class: "dim small" }, "A bug already on a board is moved, not copied.")) : el("div", { class: "sk-selbar", hidden: true });

    host.replaceChildren(el("div", { class: "pad qa-home sk-qa" },
      el("div", { class: "home-head" }, el("div", {}, el("h2", {}, "QA"), el("div", { class: "dim small" }, "Test a feature area by area, and write up the bugs you find."))),
      el("div", { class: "sk-qa-grid" },
        el("div", {},
          el("div", { class: "qa-row" }, el("h3", { class: "qa-h" }, "Bugs"), el("span", { class: "dim small" }, "Tick bugs to fix together, then Stack these."), el("span", { class: "spacer" }),
            el("select", { "aria-label": "Show bugs" }, el("option", {}, "Open"), el("option", {}, "All"))),
          el("table", { class: "qa-table" }, el("thead", {}, el("tr", {}, ["", "ID", "Bug", "Severity", "Status", "Found in", "On a board"].map(h => el("th", {}, h)))), el("tbody", {}, rows))),
        result)), bar);
  }

  function qaMenu(ctx, x, y, picked) {
    const open = [...M.stacks.values()].filter(s => !s.started && !s.jira);
    const doIt = how => {
      const ids = [...picked].map(bid => {
        const b = M.bugs.find(x => x.id === bid);
        if (b.task && M.task(b.task)) return b.task;
        const id = M.nextId("tasks");
        M.tasks.set(id, { id, type: "Bug", title: b.title, priority: b.severity === "Critical" ? "Highest" : b.severity === "Major" ? "High" : "", labels: [], desc: "", source: b.id });
        M.boards.tasks.columns[0].items.push(id);
        b.task = id;
        return id;
      });
      let r;
      if (how === "new") { const st = M.makeStack(ids, ids.length > 1 ? "Bugs from QA" : undefined); r = { kind: "new", st: st.id }; }
      else if (how === "feature") {
        const st = M.makeStack(ids, "Bugs from QA"); st.started = st.id; st.wf = ["0 of 6 sections done", "Next: Debug", "opening"];
        M.move("@" + st.id, "doing", "tasks"); r = { kind: "feature", st: st.id };
      } else { M.addTo(how, ids); r = { kind: "add", st: how }; }
      picked.clear();
      ctx.ui.qaResult = r;
      ctx.redraw();
    };
    K.menu(x, Math.max(8, y - 190), [
      { label: "New stack on the Starfall board", run: () => doIt("new"), title: "Bugs that aren't on the board yet get a card each, in To Do" },
      { label: "Add to a stack", sub: open.map(s => ({ label: `${s.id} · ${s.title}`, run: () => doIt(s.id) })) },
      "-",
      { label: "Straight into a feature", run: () => doIt("feature"), title: "Makes the stack and starts its feature: Debug first" },
    ], `Stack ${picked.size} bug${picked.size > 1 ? "s" : ""}`);
  }

  function resultCard(ctx, r) {
    const st = M.stack(r.st);
    if (!st) return "";
    const p = M.placeOf("@" + st.id);
    const words = { new: `New stack on Starfall, in ${p ? p.name : "To Do"}`, add: `Added to ${st.id}, on Starfall`, feature: `Feature ${st.id} made: Debug first` }[r.kind];
    const tokCtx = { ...ctx, which: "tasks", boardData: M.boards.tasks };
    return el("div", { class: "card sk-result" },
      el("div", { class: "small dim" }, "Done"), el("strong", {}, words),
      el("div", { class: "sk-result-tok" }, token(st, tokCtx)),
      el("div", { class: "start-actions" },
        el("a", { href: "#", onclick: e => { e.preventDefault(); window.Board.go({ p: r.kind === "feature" ? "feature" : "board" }); } }, r.kind === "feature" ? "Go to the feature →" : "See it on the board →"),
        el("button", { type: "button", class: "small", onclick: () => { ctx.ui.qaResult = null; ctx.redraw(); } }, "Dismiss")));
  }

  // ---------------------------------------------------------------- the feature started from a stack
  function featurePage(host, ctx) {
    const f = K.D.feature, st = M.stack(f.stack) || M.stack("SF-0036");
    const ms = M.members(st);
    const NAV = ["Overview", "Whiteboard", "Notepad", "Diagram", "Code Diff", "Commit", "Merge request", "Decisions", "Validation"];
    const stateMark = s => s === "done" ? "✓" : s === "now" ? "●" : "○";
    host.replaceChildren(el("div", { class: "sk-feature" },
      el("nav", { class: "frail sk-frail", "aria-label": "Feature pages" }, NAV.map((x, i) => el("a", { class: "fnav-item" + (i === 0 ? " on" : ""), href: "#" }, x)),
        el("div", { class: "sk-frail-docs dim small" }, "Documents"), f.docs.map(([file, label]) => el("a", { class: "fnav-item small", href: "#", title: file }, label))),
      el("div", { class: "sk-fmain" },
        el("div", { class: "sk-fhead" },
          el("div", { class: "dim small sk-eyebrow" }, "Feature · started from a stack on Starfall"),
          el("h2", { class: "sk-fid" }, st.id), el("div", { class: "sk-ftitle" }, st.title),
          el("div", { class: "sk-fchips" }, el("span", { class: "chip now sk-stackchip" }, K.icon("Stack"), ` Stack of ${ms.length}`), K.mixNode(st), K.kindChip(st),
            el("span", { class: "chip" }, "branch feature/SF-0036-flight-ai-tune-up"))),
        el("section", { class: "card sk-fcards" },
          el("div", { class: "sk-fsec-head" }, el("strong", {}, "The cards it was made from"), el("span", { class: "dim small" }, "In the order the work takes them. Each card on the board says “in SF-0036”.")),
          el("div", { class: "sk-fcards-row" }, ms.map((t, i) => el("a", { class: "sk-fcard", href: "#", onclick: e => { e.preventDefault(); window.Board.go({ p: "board" }); } },
            el("span", { class: "sk-fcard-n dim" }, String(i + 1)), K.icon(t.type), el("span", { class: "jkey" }, t.id), el("span", { class: "sk-fcard-t" }, t.title))))),
        el("section", { class: "card sk-fsecs" },
          el("div", { class: "sk-fsec-head" }, el("strong", {}, "Sections"), el("span", { class: "dim small" }, M.kind(st) === "bug" ? "A bug stack: Debug came first." : "A mixed stack, so it began with Explore, as a task does.")),
          f.sections.map(([name, s]) => el("div", { class: "sk-fsec sk-" + s }, el("span", { class: "sk-fsec-m" }, stateMark(s)), el("span", {}, name),
            s === "now" ? el("span", { class: "dim small" }, f.session) : "", el("span", { class: "spacer" }),
            s === "now" ? el("button", { type: "button", class: "small" }, "Open session") : s === "todo" ? el("span", { class: "dim small" }, "not yet") : el("span", { class: "dim small" }, "done")))),
      ),
      el("aside", { class: "card sk-fdoc" }, el("div", { class: "sk-fsec-head" }, el("strong", {}, "SF-0036 - Ticket.md"), el("span", { class: "dim small" }, "written at Start, one section per card")), ticketDoc(st))));
  }

  window.Pages = {
    board: (h, c) => boardPage(h, c),
    make: makePage,
    panel: panelPage,
    jira: (h, c) => boardPage(h, c),
    qa: qaPage,
    feature: featurePage,
    token,
  };
})();
