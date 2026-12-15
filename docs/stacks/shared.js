// What every look shares, so the looks differ only in how a stack is drawn and how it opens up.
// window.Kit:
//   el(tag, attrs, ...kids), icon(type), chip(text, cls), toast(kind, title, sub), menu(x, y, items, heading)
//   model: the boards as they are now (a copy of data.js, changed by what you do on the page; reset())
//     task(id), stack(id), kind(st), mix(st), sources(st), boardOf(ref), list(listId), placeOf(ref)
//     makeStack(ids, title), addTo(sid, ids), takeOut(tid), move(ref, listId, beforeRef), unstack(sid), reorder(sid, from, to)
//   card(t, ctx), face(st, ctx, opts), mixNode(st), kindChip(st), startedLine(st), stackLabel(st)
//   sel: the cards and stacks picked with Ctrl/Shift+click (a Set of refs); selBar(ctx)
//   wire(root, ctx): drag a card onto a card (a new stack), onto a stack (added), onto a column (moved);
//     a click opens, Ctrl/Shift+click picks, a right-click gives the card's menu
//   motion(), later(fn, ms), stopAll(): timers stopped on every redraw
// Nothing here writes a style attribute (the app's CSP refuses them): positions go through the CSSOM.
"use strict";
(function () {
  const D = window.STACK_DATA;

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
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false && kid !== "") n.append(kid.nodeType ? kid : String(kid));
    return n;
  }

  // The app's type icons (web/tasktype.js), and one for a stack: three cards, one on another.
  const PATHS = {
    Task: ["M4 4h16v16H4Z", "M8 12.5l2.5 2.5L16 9"],
    Bug: ["M9 7.5a3 3 0 0 1 6 0", "M8 12a4 4 0 0 1 8 0v3a4 4 0 0 1-8 0Z", "M12 11v8", "M8 12H4", "M16 12h4",
      "M8.5 16l-3 2", "M15.5 16l3 2", "M8.5 9l-3-2", "M15.5 9l3-2"],
    Story: ["M7 3h10v18l-5-4-5 4Z"],
    Epic: ["M13 2 4 14h7l-1 8 9-12h-7Z"],
    Stack: ["M7 3.5h10", "M5 7h14", "M3 10.5h18v10H3Z"],
  };
  function icon(type) {
    const name = PATHS[type] ? type : "Task";
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.8",
      "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", width: "16", height: "16" })) svg.setAttribute(k, v);
    for (const d of PATHS[name]) { const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); svg.append(p); }
    return el("span", { class: "ttype ttype-" + name.toLowerCase(), role: "img", "aria-label": name, title: name }, svg);
  }
  const chip = (text, cls) => el("span", { class: "chip" + (cls ? " " + cls : "") }, text);

  // ---------------------------------------------------------------- timers, stopped on a redraw
  let timers = [];
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
  const stopAll = () => { for (const t of timers) clearTimeout(t); timers = []; };
  const motion = () => document.body.dataset.motion !== "off";

  // ---------------------------------------------------------------- toasts and menus
  function toast(kind, title, sub) {
    const box = document.getElementById("toasts");
    const t = el("div", { class: "toast sk-toast" }, el("div", { class: "what" }, el("div", { class: "kind" }, kind),
      el("div", { class: "title" }, title), sub ? el("div", { class: "sub" }, sub) : ""),
      el("button", { type: "button", class: "dismiss", "aria-label": "Dismiss", onclick: () => t.remove() }, "×"));
    box.append(t);
    while (box.children.length > 2) box.firstChild.remove();
    setTimeout(() => t.remove(), 5200);
  }

  let openMenu = null;
  function closeMenu() { if (openMenu) { openMenu.remove(); openMenu = null; } }
  document.addEventListener("pointerdown", e => { if (openMenu && !openMenu.contains(e.target)) closeMenu(); }, true);
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeMenu(); });
  // items: [{ label, run, off, why, sub: [items] , danger }] ; a sub list opens beside its item
  function menu(x, y, items, heading) {
    closeMenu();
    const m = el("div", { class: "linkmenu sk-menu", role: "menu" }, heading ? el("div", { class: "linkmenu-head dim small" }, heading) : "");
    for (const it of items) {
      if (it === "-") { m.append(el("hr", { class: "sk-hr" })); continue; }
      const b = el("button", { type: "button", role: "menuitem", class: "linkmenu-item" + (it.danger ? " danger" : "") + (it.sub ? " sk-has-sub" : ""),
        disabled: !!it.off, title: it.off ? it.why || "" : it.title || "" }, it.label, it.sub ? el("span", { class: "sk-arrow" }, "▸") : "");
      b.addEventListener("click", e => {
        e.stopPropagation();
        if (it.sub) { const r = b.getBoundingClientRect(); const keep = m; menu(r.right - 4, r.top - 4, it.sub, it.label); keep.remove(); return; }
        closeMenu(); it.run && it.run();
      });
      m.append(b);
    }
    document.body.append(m);
    const r = m.getBoundingClientRect();
    m.style.left = Math.min(x, innerWidth - r.width - 8) + "px";
    m.style.top = Math.min(y, innerHeight - r.height - 8) + "px";
    openMenu = m;
    const first = m.querySelector("button:not([disabled])");
    if (first) first.focus();
  }

  // ---------------------------------------------------------------- the model
  const clone = x => JSON.parse(JSON.stringify(x));
  const model = {
    reset() {
      this.tasks = new Map([...D.tasks, ...D.jiraTasks].map(t => [t.id, clone(t)]));
      this.stacks = new Map([...D.stacks, ...D.jiraStacks].map(s => [s.id, clone(s)]));
      this.boards = { tasks: clone(D.board), jira: clone(D.jira) };
      this.bugs = clone(D.bugs);
    },
    task(id) { return this.tasks.get(id); },
    stack(id) { return this.stacks.get(id); },
    members(st) { return st.members.map(id => this.task(id)).filter(Boolean); },
    // "bug" when every card is a bug (Debug comes first), "mixed" when the types differ, else "same"
    kind(st) {
      const types = new Set(this.members(st).map(t => t.type));
      return types.size === 1 && types.has("Bug") ? "bug" : types.size > 1 ? "mixed" : "same";
    },
    mix(st) {
      const n = {};
      for (const t of this.members(st)) n[t.type] = (n[t.type] || 0) + 1;
      return ["Story", "Task", "Bug", "Epic"].filter(k => n[k]).map(k => [k, n[k]]);
    },
    sources(st) { return this.members(st).filter(t => t.source).map(t => t.source); },
    // every list of a board: the backlog (Tasks only) and each column
    lists(which) {
      const b = this.boards[which];
      return [...(b.backlog ? [["backlog", "Backlog", b.backlog]] : []), ...b.columns.map(c => [c.id, c.name, c.items])];
    },
    boardOf(ref) {
      for (const w of ["tasks", "jira"]) if (this.lists(w).some(([, , items]) => items.includes(ref))) return w;
      const id = ref.replace(/^@/, "");
      for (const st of this.stacks.values()) if (st.members.includes(id)) return st.jira ? "jira" : "tasks";
      return null;
    },
    placeOf(ref) {
      const w = this.boardOf(ref);
      if (!w) return null;
      for (const [id, name, items] of this.lists(w)) { const i = items.indexOf(ref); if (i >= 0) return { board: w, list: id, name, items, i }; }
      return null;
    },
    stackOf(tid) { for (const st of this.stacks.values()) if (st.members.includes(tid)) return st; return null; },
    listName(which, id) { const l = this.lists(which).find(x => x[0] === id); return l ? l[1] : id; },
    pull(ref) {
      const p = this.placeOf(ref);
      if (p) { p.items.splice(p.i, 1); return p; }
      const st = this.stackOf(ref);
      if (st) st.members.splice(st.members.indexOf(ref), 1);
      return null;
    },
    nextId(which) {
      const b = this.boards[which];
      if (which === "jira") return null;
      return `${b.prefix}-${String(b.next++).padStart(4, "0")}`;
    },
    // A new stack of `ids` (cards, or the cards of stacks), where the first of them is.
    makeStack(ids, title) {
      const firstRef = ids[0];
      const w = this.boardOf(firstRef);
      const at = this.placeOf(firstRef);
      const cards = ids.flatMap(r => r.startsWith("@") ? this.stack(r.slice(1)).members.slice() : [r]);
      const id = this.nextId(w) || cards[0];
      const st = { id, title: title || this.titleFor(cards), members: cards, jira: w === "jira", fresh: true };
      const list = at.items, i = at.i;
      for (const r of ids) { this.pull(r); if (r.startsWith("@")) this.stacks.delete(r.slice(1)); }
      this.stacks.set(id, st);
      list.splice(Math.min(i, list.length), 0, "@" + id);
      return st;
    },
    titleFor(cards) {
      const first = (this.task(cards[0]) || { title: "" }).title;
      return first ? `${first} + ${cards.length - 1}` : "New stack";
    },
    addTo(sid, ids) {
      const st = this.stack(sid);
      for (const r of ids) {
        const cards = r.startsWith("@") ? this.stack(r.slice(1)).members.slice() : [r];
        this.pull(r);
        if (r.startsWith("@")) this.stacks.delete(r.slice(1));
        st.members.push(...cards.filter(c => !st.members.includes(c)));
      }
      st.fresh = true;
      return st;
    },
    takeOut(tid) {
      const st = this.stackOf(tid);
      const p = this.placeOf("@" + st.id);
      st.members.splice(st.members.indexOf(tid), 1);
      p.items.splice(p.i + 1, 0, tid);
      if (st.members.length === 1) { this.unstack(st.id); return { st, gone: true }; }
      return { st, gone: false };
    },
    unstack(sid) {
      const st = this.stack(sid), p = this.placeOf("@" + sid);
      p.items.splice(p.i, 1, ...st.members);
      this.stacks.delete(sid);
    },
    move(ref, listId, which) {
      const lists = this.lists(which);
      const to = lists.find(l => l[0] === listId);
      if (!to) return;
      this.pull(ref);
      to[2].push(ref);
    },
    reorder(sid, from, to) {
      const m = this.stack(sid).members;
      const [x] = m.splice(from, 1);
      m.splice(to, 0, x);
    },
  };
  model.reset();

  // ---------------------------------------------------------------- what a card and a stack show
  const prioClass = p => /highest|critical|urgent|blocker/i.test(p) ? "bad" : /high/i.test(p) ? "now" : "todo";

  // A card, as the app's taskboard.js draws it (cardBody of tasks.js), plus where a QA bug came from.
  function card(t, ctx, opts) {
    opts = opts || {};
    const wf = (ctx.boardData.workflows || {})[t.id];
    const n = el("div", { class: "tcard" + (sel.has(t.id) ? " sk-picked" : "") + (opts.cls ? " " + opts.cls : ""), tabindex: "0", role: "listitem",
      "data-id": t.id, "data-drag": t.id, "data-in": opts.inStack || null, "aria-label": `${t.id}: ${t.title}` },
      el("div", { class: "tcard-top" }, el("span", { class: "ttype-id" }, icon(t.type), el("span", { class: "jkey" }, t.id)),
        t.priority ? chip(t.priority, prioClass(t.priority)) : ""),
      el("div", { class: "tsum" }, t.title),
      t.labels.length || t.source ? el("div", { class: "tlabels" }, t.labels.map(l => el("span", { class: "tlabel" }, l)),
        t.source ? el("span", { class: "tlabel sk-from", title: `Raised in QA as ${t.source}` }, "QA " + t.source) : "") : "",
      wf ? el("div", { class: "small jstarted" }, wf.join(" · ")) : "",
      el("span", { class: "sk-tick", "aria-hidden": "true" }, "✓"));
    return n;
  }

  const stackLabel = st => st.jira ? `${st.id} +${st.members.length - 1}` : st.id;
  function mixNode(st) {
    return el("span", { class: "sk-mix", title: model.mix(st).map(([k, n]) => `${n} ${k.toLowerCase()}${n > 1 ? (k === "Story" ? "" : "s") : ""}`).join(", ").replace(/Storys/g, "stories") },
      model.mix(st).map(([k, n]) => el("span", { class: "sk-mixn" }, icon(k), String(n))));
  }
  function kindChip(st) {
    const k = model.kind(st);
    return k === "bug" ? chip("Bug stack · Debug first", "bad sk-kind") : k === "mixed" ? chip("Mixed", "todo sk-kind") : "";
  }
  function startedLine(st) {
    return st.started ? el("div", { class: "small jstarted sk-wf" }, st.wf.join(" · ")) : "";
  }
  // The stack's face: what every look puts on its top card. opts.top adds nodes to the top row.
  function face(st, ctx, opts) {
    opts = opts || {};
    const src = model.sources(st);
    return [
      el("div", { class: "tcard-top" },
        el("span", { class: "ttype-id" }, icon("Stack"), el("span", { class: "jkey" }, stackLabel(st))),
        el("span", { class: "sk-top-r" }, opts.top || "", el("span", { class: "sk-count", title: `${st.members.length} cards in this stack` }, `${st.members.length} cards`))),
      el("div", { class: "tsum sk-title" }, st.title),
      el("div", { class: "sk-meta" }, mixNode(st), kindChip(st), src.length ? el("span", { class: "dim small", title: src.join(", ") }, `${src.length} from QA`) : "",
        st.started ? chip("Started", "now") : ""),
      startedLine(st),
    ];
  }

  // ---------------------------------------------------------------- picking (Ctrl/Shift+click)
  const sel = new Set();
  function selBar(ctx) {
    const refs = [...sel];
    if (!refs.length) return el("div", { class: "sk-selbar", hidden: true });
    const stacks = refs.filter(r => r.startsWith("@")).map(r => model.stack(r.slice(1))).filter(s => s && !s.started);
    const cards = refs.filter(r => !r.startsWith("@"));
    const one = stacks.length === 1 && cards.length ? stacks[0] : null;
    const go = () => {
      if (one) { model.addTo(one.id, cards); toast("Stack", `${cards.length} added to ${stackLabel(one)}`, one.title); }
      else { const st = model.makeStack(refs); toast("Stack", `${stackLabel(st)} made from ${st.members.length} cards`, "Name it in its panel. Start it like a task."); }
      sel.clear(); window.Kit.picking = false; ctx.redraw();
    };
    const open =[...model.stacks.values()].filter(s => !s.started && !!s.jira === (ctx.which === "jira") && !refs.includes("@" + s.id));
    return el("div", { class: "sk-selbar", role: "toolbar", "aria-label": "Picked cards" },
      el("strong", {}, `${refs.length} picked`),
      el("button", { type: "button", class: "primary", id: "sk-stack-them", disabled: refs.length < 2 && !one, onclick: go },
        one ? `Add ${cards.length} to ${stackLabel(one)}` : "Stack them"),
      el("button", { type: "button", onclick: e => { const r = e.currentTarget.getBoundingClientRect();
        menu(r.left, r.top - 8 - 34 * Math.max(1, open.length), open.length ? open.map(s => ({ label: `${stackLabel(s)} · ${s.title}`,
          run: () => { model.addTo(s.id, refs); sel.clear(); toast("Stack", `Added to ${stackLabel(s)}`, s.title); ctx.redraw(); } }))
          : [{ label: "No stack to add to yet", off: true }], "Add to a stack"); } }, "Add to a stack ▾"),
      el("button", { type: "button", onclick: () => { sel.clear(); ctx.redraw(); } }, "Clear"),
      el("span", { class: "dim small" }, "Ctrl+click or Shift+click to pick more · Esc clears"));
  }
  document.addEventListener("keydown", e => { if (e.key === "Escape" && sel.size && window.Board) { sel.clear(); window.Board.redraw(); } });

  // ---------------------------------------------------------------- the card menu (right-click)
  function cardMenu(ref, x, y, ctx) {
    const isStack = ref.startsWith("@");
    const id = ref.replace(/^@/, "");
    const st = isStack ? model.stack(id) : model.stackOf(id);
    const w = ctx.which;
    const others = [...model.stacks.values()].filter(s => !s.started && !!s.jira === (w === "jira") && s !== st);
    const items = [{ label: "Open", run: () => isStack ? ctx.open(id) : toast("Card", `${id} opens its panel`, "As it does today.") }];
    if (isStack) {
      items.push({ label: "Pick it", run: () => { sel.add(ref); ctx.redraw(); } });
      if (st.started) items.push({ label: "Go to its feature", run: () => window.Board.go({ p: "feature" }) });
      else items.push({ label: "Start workflow…", run: () => ctx.open(id) });
      items.push("-", { label: "Unstack…", danger: true, off: !!st.started, why: "Its feature plans from these cards",
        run: () => { model.unstack(id); toast("Stack", `${stackLabel(st)} unstacked`, `${st.members.length} cards are loose again, where it was.`); ctx.redraw(); } });
    } else {
      items.push({ label: sel.has(id) ? "Unpick" : "Pick (Ctrl+click)", run: () => { sel.has(id) ? sel.delete(id) : sel.add(id); ctx.redraw(); } });
      if (st) items.push({ label: `Take out of ${stackLabel(st)}`, off: !!st.started, why: "Its feature plans from these cards",
        run: () => { const r = model.takeOut(id); toast("Stack", `${id} taken out of ${stackLabel(r.st)}`, r.gone ? "One card left, so the stack is gone." : ""); ctx.redraw(); } });
      else {
        items.push({ label: "New stack with…", title: "Picks this card: Ctrl+click the others, then Stack them", run: () => { sel.add(id); ctx.redraw(); toast("Stack", "Now pick the others", "Ctrl+click each card that goes in, then press Stack them."); } });
        items.push({ label: "Add to stack", sub: others.length ? others.map(s => ({ label: `${stackLabel(s)} · ${s.title}`,
          run: () => { model.addTo(s.id, [id]); toast("Stack", `${id} added to ${stackLabel(s)}`, s.title); ctx.redraw(); } })) : [{ label: "No stack yet", off: true }] });
      }
    }
    items.push("-", { label: `Copy ${isStack ? stackLabel(st) : id}`, run: () => toast("Copied", isStack ? stackLabel(st) : id) });
    const here = model.placeOf(isStack ? ref : (st ? "@" + st.id : ref));
    if (here && (!st || isStack)) {
      for (const [lid, name] of model.lists(w)) {
        items.push({ label: `Move to ${name}`, off: lid === here.list, why: "It is already there",
          run: () => { model.move(ref, lid, w); toast("Moved", `${isStack ? stackLabel(st) + " (all " + st.members.length + ")" : id} to ${name}`); ctx.redraw(); } });
      }
    }
    menu(x, y, items, isStack ? `${stackLabel(st)} · stack of ${st.members.length}` : id);
  }

  // ---------------------------------------------------------------- dragging, clicking, picking
  function wire(root, ctx) {
    let drag = null;
    const refOf = n => n.classList.contains("tstack") ? "@" + n.dataset.stack : n.dataset.drag;
    const startedOf = ref => { const s = ref.startsWith("@") ? model.stack(ref.slice(1)) : model.stackOf(ref); return s && s.started ? s : null; };

    root.addEventListener("contextmenu", e => {
      const n = e.target.closest(".tstack, .tcard[data-drag]");
      if (!n || !root.contains(n)) return;
      e.preventDefault();
      const inner = e.target.closest(".tcard[data-drag]");
      cardMenu(inner && n.contains(inner) && inner !== n ? inner.dataset.drag : refOf(n), e.clientX, e.clientY, ctx);
    });

    root.addEventListener("pointerdown", e => {
      if (e.button !== 0 || e.target.closest("button, a, input, select, .sk-nodrag")) return;
      const inner = e.target.closest(".tcard[data-drag]");
      const tok = e.target.closest(".tstack");
      const n = inner && (!tok || tok.contains(inner)) && inner.dataset.in ? inner : tok || inner;
      if (!n || !root.contains(n)) return;
      drag = { n, ref: refOf(n), x: e.clientX, y: e.clientY, on: false, ghost: null, target: null };
    });
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", onUp);
    ctx.cleanup.push(() => { removeEventListener("pointermove", onMove); removeEventListener("pointerup", onUp); });

    function clearTarget() {
      if (drag && drag.target) { drag.target.n.classList.remove("sk-drop-stack", "sk-drop-add", "sk-drop-col", "sk-drop-no"); drag.target = null; }
    }
    function onMove(e) {
      if (!drag) return;
      if (!drag.on) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
        drag.on = true;
        const r = drag.n.getBoundingClientRect();
        drag.dx = drag.x - r.left; drag.dy = drag.y - r.top;
        drag.ghost = drag.n.cloneNode(true);
        drag.ghost.classList.add("tghost", "sk-ghost");
        drag.ghost.style.width = r.width + "px";
        drag.hint = el("div", { class: "sk-hint" });
        drag.ghost.append(drag.hint);
        document.body.append(drag.ghost);
        drag.n.classList.add("sk-dragging");
        document.body.classList.add("tdrag-on");
      }
      drag.ghost.style.transform = `translate(${e.clientX - drag.dx}px, ${e.clientY - drag.dy}px)`;
      const under = document.elementFromPoint(e.clientX, e.clientY);
      clearTarget();
      if (!under) return;
      const tok = under.closest(".tstack");
      const crd = under.closest(".tcard[data-drag]");
      const col = under.closest("[data-list]");
      let t = null;
      if (tok && root.contains(tok) && "@" + tok.dataset.stack !== drag.ref && !drag.n.contains(tok)) {
        const s = model.stack(tok.dataset.stack);
        t = s.started ? { n: tok, kind: "no", text: `${stackLabel(s)} has started: its feature plans from the cards it had` }
          : drag.ref.startsWith("@") ? { n: tok, kind: "add", text: `Merge into ${stackLabel(s)}`, sid: s.id }
          : { n: tok, kind: "add", text: `Add to ${stackLabel(s)}`, sid: s.id };
      } else if (crd && root.contains(crd) && crd.dataset.drag !== drag.ref && !crd.dataset.in && !drag.n.contains(crd)) {
        t = drag.ref.startsWith("@") ? { n: crd, kind: "add", text: `Add ${crd.dataset.drag} to ${stackLabel(model.stack(drag.ref.slice(1)))}`, intoMe: crd.dataset.drag }
          : { n: crd, kind: "stack", text: `Drop to stack with ${crd.dataset.drag}`, with: crd.dataset.drag };
      } else if (col && root.contains(col)) {
        t = { n: col, kind: "col", text: `Move to ${model.listName(ctx.which, col.dataset.list)}`, list: col.dataset.list };
      }
      if (t && startedOf(drag.ref) && drag.n.dataset.in && t.kind !== "no") t = { n: t.n, kind: "no", text: "Its stack has started: the card stays in it" };
      if (t) { t.n.classList.add("sk-drop-" + t.kind); drag.target = t; }
      drag.hint.textContent = t ? t.text : "";
      drag.hint.hidden = !t;
    }
    function onUp(e) {
      if (!drag) return;
      const d = drag; drag = null;
      if (!d.on) { click(d.n, d.ref, e); return; }
      d.ghost.remove();
      d.n.classList.remove("sk-dragging");
      document.body.classList.remove("tdrag-on");
      const t = d.target;
      if (t) t.n.classList.remove("sk-drop-stack", "sk-drop-add", "sk-drop-col", "sk-drop-no");
      if (!t) return;
      if (t.kind === "no") { toast("Not here", t.text, "Whether a started stack can take more is an open question (Notes)."); return; }
      if (t.kind === "stack") {
        const st = model.makeStack([t.with, d.ref]);
        toast("Stack", `${stackLabel(st)} made: ${t.with} and ${d.ref}`, "Drop more cards on it, or open it to name it.");
      } else if (t.kind === "add") {
        if (t.intoMe) { model.addTo(d.ref.slice(1), [t.intoMe]); toast("Stack", `${t.intoMe} added`, ""); }
        else { model.addTo(t.sid, [d.ref]); toast("Stack", t.text.replace(/^(Add|Merge)/, m => m === "Add" ? "Added" : "Merged"), ""); }
      } else if (t.kind === "col") {
        if (d.n.dataset.in) { model.takeOut(d.ref); }
        model.move(d.ref, t.list, ctx.which);
        const s = d.ref.startsWith("@") ? model.stack(d.ref.slice(1)) : null;
        toast("Moved", `${s ? stackLabel(s) + ", all " + s.members.length + " cards," : d.ref} to ${model.listName(ctx.which, t.list)}`, s ? "A stack moves as one." : "");
      }
      ctx.redraw();
    }
    function click(n, ref, e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) {
        if (n.dataset.in) { toast("Pick", "Pick a whole stack, or take the card out first"); return; }
        sel.has(ref) ? sel.delete(ref) : sel.add(ref);
        ctx.redraw();
        return;
      }
      if ((sel.size || window.Kit.picking) && !n.dataset.in) { sel.has(ref) ? sel.delete(ref) : sel.add(ref); ctx.redraw(); return; }
      if (e.target.closest(".sk-toggle")) return; // a look's own open/close
      if (ref.startsWith("@")) ctx.open(ref.slice(1));
      else toast("Card", `${ref} opens its panel`, "As it does today; Ctrl+click picks it for a stack.");
    }
  }

  window.Kit = { el, icon, chip, toast, menu, closeMenu, model, card, face, mixNode, kindChip, startedLine, stackLabel, sel, selBar, wire,
    cardMenu, motion, later, stopAll, prioClass, D, picking: false, demoRun: 0, demoWay: "", demoSay: "" };
})();
