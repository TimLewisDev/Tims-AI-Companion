// The document viewers' shared parts (features.js's View mode draws a document with them when its kind has
// a viewer), so every kind of document reads the same way. window.DV holds the viewers; window.K is the kit a
// viewer draws with. dv-page.js puts a viewer on the feature page.
//
// A viewer registers itself:
//   DV.view("Task Breakdown", {
//     layouts: [["route", "Route"], ["table", "Table"]],   // optional; the document head shows a switch
//     render(model, ctx) -> Node,
//   })
// The model is what the server's /api/doc/models gives for the document's kind (app/docmodels).
// ctx = { feature (its name), info ({ key, title, docs: the feature's documents with their kind, name, words }),
//   kind, name (a question list's name), depth ("gist" | "read" | "full"), layout, ui (an object kept across
//   redraws for this document), at (the item or "#anchor" being landed on), items (the feature's IDs: kind,
//   title, gloss, refs), model(kind) -> another document's model or null, redraw(), setDepth(depth, at),
//   open(kind, at, name), trace(id) }
//
// Depth is the reader's choice in the document head: Gist (one screen: what it is, where it stands, what
// needs you), Read (the plain-English layer, the decisions and outcomes), Everything (the agent's detail
// too). Viewers ask K.at(ctx, "read") rather than comparing strings.
//
// Text from the models is inline markdown with the models' link forms: K.inline() turns `code`, **bold**,
// *italic*, [[Kind#anchor|label]] (a link to another document) and IDs (R12, CH3, T07, WU2, §4, P5 ...)
// into nodes; an ID becomes a chip with a hover card (K.idChip). Nothing here writes a style attribute
// (the app's CSP refuses them): widths and positions go through the CSSOM.
"use strict";
(function () {
  const DV = window.DV = { viewers: {}, parts: {} };
  DV.view = (kind, spec) => { DV.viewers[kind] = spec; };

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
  const chip = (text, cls) => el("span", { class: "chip" + (cls ? " " + cls : "") }, text);
  // The first n sentences of s. A full stop inside `code` or a file name (server.py, e.g.) doesn't end one.
  function sentences(s, n) {
    s = String(s || "").trim();
    const out = [];
    let start = 0, code = false;
    for (let i = 0; i < s.length && out.length < n; i++) {
      const c = s[i];
      if (c === "`") code = !code;
      else if (!code && ".!?".includes(c) && (i + 1 === s.length || /\s/.test(s[i + 1])) && !/\b(?:e\.g|i\.e|etc|vs)$/i.test(s.slice(start, i))) {
        out.push(s.slice(start, i + 1).trim()); start = i + 1;
      }
    }
    if (out.length < n && start < s.length) out.push(s.slice(start).trim());
    return out.join(" ");
  }
  const plural = (n, one, many) => `${n} ${n === 1 ? one : (many || one + "s")}`;
  const DEPTHS = ["gist", "read", "full"];
  const at = (ctx, d) => DEPTHS.indexOf(ctx.depth) >= DEPTHS.indexOf(d);

  // The app's statusClass (features.js), widened to the outcomes the documents use
  function statusClass(s) {
    const v = (s || "").toLowerCase();
    if (/^(done|closed|complete|validated|passed|accepted|decided|applied|resolved|root cause|supported|confirmed|written)/.test(v)) return "done";
    if (/(progress|ready|pending|implemented|reopened|default applied|to apply|open|exploring|debugging|draft)/.test(v)) return "now";
    if (/(blocked|failed|blocking|critical|rebutted|major)/.test(v)) return "bad";
    if (/(skipped|dropped|superseded|ruled out|waived|dismissed|removed)/.test(v)) return "skip";
    return "todo";
  }

  // ---------------------------------------------------------------- IDs
  const ID_RE = /(?<![\w-])(?:CD|CH|NB|WU|RS|FI|R|A|S|C|P|T|H|D|Q)\d+[a-z]?(?![\w-])|§\d+[a-z]?/g;
  const LANES = [ // prefix -> lane label, in the order the Trace drawer shows them
    ["R", "Requirements"], ["A", "Approach"], ["S", "Scope"], ["C", "Constraints"], ["CD", "Critical decisions"],
    ["NB", "Review items"], ["P", "Proposals"], ["CH", "Challenges"], ["§", "Plan steps"], ["WU", "Work units"],
    ["T", "Tasks"], ["D", "Build decisions"], ["FI", "Later"], ["H", "Hypotheses"], ["RS", "Review suggestions"], ["Q", "Questions"],
  ];
  const prefixOf = id => (id.match(/^(§|CD|CH|NB|WU|RS|FI|[A-Z])/) || [""])[0];
  const items = ctx => ctx.items || {};
  const item = (ctx, id) => items(ctx)[id] || null;
  const laneOf = (ctx, id) => {
    const p = prefixOf(id), it = item(ctx, id);
    if (p === "A" && it && it.kind === "Lite Brief") return "Acceptance";
    return (LANES.find(([q]) => q === p) || [p, p])[1];
  };
  // What points at an ID (the reverse of refs), worked out once per set of items (a feature's, as read)
  const back = new WeakMap();
  function backrefs(ctx, id) {
    const all = items(ctx);
    if (!back.has(all)) {
      const map = {};
      for (const [k, v] of Object.entries(all)) for (const r of v.refs || []) (map[r] = map[r] || []).push(k);
      back.set(all, map);
    }
    return back.get(all)[id] || [];
  }
  // A task's or unit's state from the Task Status model, if the feature has one
  function statusOf(ctx, id) {
    const st = ctx.model("Task Status");
    const b = st && st.board;
    if (!b) return "";
    return ((b.tasks || {})[id] || (b.units || {})[id] || {}).status || "";
  }

  // ---------------------------------------------------------------- the hover card
  let peek = null, peekTimer = 0;
  function closePeek() { clearTimeout(peekTimer); if (peek) { peek.remove(); peek = null; } }
  function place(card, a) {
    const r = a.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight;
    let x = Math.min(Math.max(8, r.left), innerWidth - w - 8), y = r.bottom + 6;
    if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 6);
    card.style.left = x + "px"; card.style.top = y + "px";
  }
  function peekCard(ctx, id, a) {
    const it = item(ctx, id);
    const st = statusOf(ctx, id) || (it && (it.status || it.outcome)) || "";
    const card = el("div", { class: "peek card dv-peek", role: "tooltip" },
      el("div", { class: "peek-head" }, chip(id, "route"), el("span", { class: "dim small" }, it ? it.kind : "Not found in this feature's documents"),
        st ? chip(st, statusClass(st)) : ""),
      it ? el("div", { class: "peek-title" }, inline(it.title, ctx, { ids: false })) : "",
      it && it.text && it.text !== it.title ? el("div", { class: "peek-body small" }, inline(it.text, ctx, { ids: false })) : "",
      it ? el("div", { class: "peek-foot small" },
        el("button", { type: "button", class: "dv-linkbtn", onclick: () => { closePeek(); ctx.trace(id); } }, "Trace its links"),
        el("button", { type: "button", class: "dv-linkbtn", onclick: () => { closePeek(); ctx.open(it.kind, id); } }, `Open in ${it.kind} ›`)) : "");
    card.addEventListener("pointerleave", closePeek);
    document.body.append(card);
    place(card, a);
    peek = card;
  }
  document.addEventListener("keydown", e => { if (e.key === "Escape") closePeek(); });
  addEventListener("scroll", closePeek, true);

  // An ID as a chip: the hover card after a short wait, a click traces it (Ctrl/Cmd+click opens it).
  // o.gloss: put the item's short meaning after the chip ("R5 Go back to Planning"), for readers who
  // can't be expected to know what R5 is.
  function idChip(id, ctx, o = {}) {
    const it = item(ctx, id);
    const st = o.status === false ? "" : statusOf(ctx, id);
    const a = el("a", { href: "#", class: "dv-id" + (it ? "" : " dv-id-missing") + (st ? " dv-st-" + statusClass(st) : ""), "data-ref": id,
      title: it ? "" : "Not defined in this feature's documents" }, id);
    a.addEventListener("click", e => {
      e.preventDefault(); closePeek();
      if ((e.ctrlKey || e.metaKey) && it) ctx.open(it.kind, id); else ctx.trace(id);
    });
    a.addEventListener("pointerenter", () => { clearTimeout(peekTimer); peekTimer = setTimeout(() => { closePeek(); peekCard(ctx, id, a); }, 300); });
    a.addEventListener("pointerleave", e => { clearTimeout(peekTimer); if (peek && e.relatedTarget && peek.contains(e.relatedTarget)) return; setTimeout(() => { if (peek && !peek.matches(":hover")) closePeek(); }, 120); });
    if (o.gloss && it) return el("span", { class: "dv-idg" }, a, el("span", { class: "dv-gloss" }, inline(it.gloss, ctx, { ids: false })));
    return a;
  }
  const ids = (list, ctx, o) => el("span", { class: "dv-ids" }, (list || []).map(id => idChip(id, ctx, o)));

  // ---------------------------------------------------------------- inline markdown
  // o.ids: false leaves IDs as text (inside a hover card); o.refs: "hide" drops `path:line`
  // references (the reading depths), "chip" (default) shows each as a small file chip.
  function inline(text, ctx, o = {}) {
    const out = document.createDocumentFragment();
    let s = String(text == null ? "" : text);
    if (o.refs === "hide") s = stripRefs(s);
    const rx = /`([^`]+)`|\*\*(.+?)\*\*|\*([^*\s][^*]*?)\*|\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
    let last = 0, m;
    const textPart = t => {
      if (o.ids === false || !ctx) { out.append(t); return; }
      let i = 0, n;
      ID_RE.lastIndex = 0;
      while ((n = ID_RE.exec(t))) { out.append(t.slice(i, n.index), idChip(n[0], ctx)); i = n.index + n[0].length; }
      out.append(t.slice(i));
    };
    while ((m = rx.exec(s))) {
      textPart(s.slice(last, m.index));
      if (m[1] != null) out.append(codeSpan(m[1]));
      else if (m[2] != null) out.append(el("strong", {}, inline(m[2], ctx, o)));
      else if (m[3] != null) out.append(el("em", {}, inline(m[3], ctx, o)));
      else if (m[4] != null) out.append(docLink(m[4], m[5], ctx));
      last = m.index + m[0].length;
    }
    textPart(s.slice(last));
    return out;
  }
  // `path/file.py:12-30` -> a file chip (the name, the full path on hover); other code stays code
  function codeSpan(code) {
    const m = code.match(/^((?:[\w.<> -]+\/)*([\w.-]+\.(?:py|js|css|sh|md|cs|tsx|json|tsv|html|txt)))(:[\d,:-]+)?$/);
    if (m && m[1].includes("/")) return el("code", { class: "dv-path", title: code }, m[2] + (m[3] || ""));
    return el("code", {}, code);
  }
  function docLink(target, label, ctx) {
    const [kind, anchor] = target.split("#");
    const a = el("a", { href: "#", class: "dv-doclink", "data-kind": kind, "data-at": anchor || "",
      title: anchor ? `${kind} › ${anchor.replace(/-/g, " ")}` : kind }, label || kind);
    a.addEventListener("click", e => { e.preventDefault(); if (ctx) ctx.open(kind, anchor ? "#" + anchor : ""); });
    return a;
  }
  // Reading form: path:line references and dated provenance notes taken out
  function stripRefs(s) {
    return String(s)
      .replace(/\s*\((?:[^()]*?`[^`]*:\d[^`]*`[^()]*?)\)/g, "")
      .replace(/\s*`:\d[\d,:-]*`/g, "")
      .replace(/`((?:[\w.<> -]+\/)+[\w.-]+\.\w+):\d[\d,:-]*`/g, "`$1`")
      .replace(/\s*\([^()]*?\b(?:reworded|extended|added|changed|amended|narrowed|dropped|split|moved)\b[^()]*?\d{4}-\d\d-\d\d[^()]*?\)/gi, "")
      .replace(/\s{2,}/g, " ");
  }
  const text = (tag, cls, s, ctx, o) => el(tag, { class: cls || null }, inline(s, ctx, o));
  // The depth's reading form of a text: Gist and Read leave the references out, Everything keeps them
  const read = (tag, cls, s, ctx) => text(tag, cls, s, ctx, { refs: at(ctx, "full") ? "chip" : "hide" });

  // ---------------------------------------------------------------- page parts

  // The one-screen head every viewer starts with.
  // { kicker, title, lead, state: [label, cls] or [], facts: [[n, label, cls?]], needs: [{ text, cls, act: {label, run} }],
  //   know: { title, items: [text] }, warn: [text] }
  function gist(o, ctx) {
    const state = o.state && o.state[0] ? el("div", { class: "dv-state " + (o.state[1] || statusClass(o.state[0])) }, o.state[0],
      o.state[2] ? el("small", {}, o.state[2]) : "") : "";
    const facts = (o.facts || []).filter(Boolean).map(([n, label, cls, on]) =>
      el(on ? "button" : "div", { class: "dv-fact" + (cls ? " " + cls : ""), type: on ? "button" : null, onclick: on || null },
        el("b", {}, String(n)), el("span", {}, label)));
    const needs = (o.needs || []).filter(Boolean);
    return el("section", { class: "dv-gist ag-glass" },
      el("div", { class: "dv-gist-main" },
        o.kicker ? el("div", { class: "dv-kicker" }, o.kicker) : "",
        el("h1", { class: "dv-title" }, inline(o.title || "", ctx, { ids: false })),
        o.lead ? read("p", "dv-lead", o.lead, ctx) : "",
        (o.warn || []).filter(Boolean).map(w => el("div", { class: "dv-callout warn" }, el("b", {}, "⚠ "), inline(w, ctx)))),
      el("div", { class: "dv-gist-side" }, state, facts.length ? el("div", { class: "dv-facts" }, facts) : ""),
      needs.length || o.needsNone ? el("div", { class: "dv-needs" + (needs.length ? "" : " none") },
        el("div", { class: "dv-needs-head" }, needs.length ? "Needs you" : "Needs you: nothing"),
        needs.length ? needs.map(n => el("div", { class: "dv-need " + (n.cls || "") }, el("span", {}, inline(n.text, ctx)),
          n.act ? el("button", { type: "button", class: "dv-act", onclick: n.act.run || (() => {}) }, n.act.label) : ""))
          : el("span", { class: "dim small" }, o.needsNone)) : "",
      o.know && o.know.items.length ? el("div", { class: "dv-know" }, el("div", { class: "dv-needs-head" }, o.know.title || "Know this first"),
        el("ul", {}, o.know.items.map(t => read("li", "", t, ctx)))) : "");
  }

  // A part of the document: a heading with a count and a one-line summary, folded or open.
  // { key, title, count, sub, open (default: open at Read and Everything), body: () => Node, min: depth to show at }
  function section(o, ctx) {
    if (o.min && !at(ctx, o.min)) return "";
    const key = "sec:" + (o.key || o.title);
    const kept = ctx.ui[key];
    const open = ctx.depth === "full" ? kept !== false : kept != null ? kept : o.open != null ? o.open : at(ctx, "read");
    const d = el("details", { class: "dv-sec" + (o.cls ? " " + o.cls : ""), open, "data-id": o.id || null });
    let filled = false;
    const fill = () => { if (!filled && d.open) { filled = true; d.append(el("div", { class: "dv-sec-body" }, o.body())); } };
    d.append(el("summary", {}, el("h2", {}, o.title), o.count != null ? el("span", { class: "dv-count" }, String(o.count)) : "",
      o.sub ? el("span", { class: "dv-sub" }, inline(o.sub, ctx)) : ""));
    // only the reader's own opening or closing is kept: the toggle a fold fires when it is drawn open is not
    d.addEventListener("toggle", () => { if (d.dataset.auto) delete d.dataset.auto; else if (d.open !== open || key in ctx.ui) ctx.ui[key] = d.open; fill(); });
    fill();
    return d;
  }

  // One item of a list: a line you can open. { key, id, anchor, title, chips: [Node], line (one line under
  // the title, while closed), body: () => Node, open, cls }. anchor: a name ctx.open(kind, "#name") lands on.
  function row(o, ctx) {
    const key = "row:" + (o.key || o.id || o.title);
    const open = ctx.ui[key] != null ? ctx.ui[key] : !!o.open;
    const d = el("details", { class: "dv-row" + (o.cls ? " " + o.cls : ""), open, "data-id": o.id || null, "data-anchor": o.anchor || null });
    let filled = false;
    const fill = () => { if (!filled && d.open && o.body) { filled = true; d.append(el("div", { class: "dv-row-body" }, o.body())); } };
    d.append(el("summary", {},
      o.id ? el("span", { class: "dv-num" }, o.id) : "",
      el("span", { class: "dv-row-title" }, inline(o.title, ctx), o.line ? text("span", "dv-row-line", o.line, ctx, { refs: "hide" }) : ""),
      el("span", { class: "dv-row-chips" }, o.chips || [])));
    // only the reader's own opening or closing is kept: the toggle a fold fires when it is drawn open is not
    d.addEventListener("toggle", () => { if (d.dataset.auto) delete d.dataset.auto; else if (d.open !== open || key in ctx.ui) ctx.ui[key] = d.open; fill(); });
    fill();
    return d;
  }

  // The agent's part of an item, folded: "For the agent: Read first (4) · Steps (6)". Open at Everything.
  // parts: [[label, Node or [text]]]
  function agent(parts, ctx, o = {}) {
    if (!at(ctx, "read")) return "";
    parts = parts.filter(([, v]) => v && (!Array.isArray(v) || v.length));
    if (!parts.length) return "";
    const d = el("details", { class: "dv-agent", open: at(ctx, "full") || !!o.open });
    d.append(el("summary", {}, el("span", { class: "dv-agent-tag" }, "For the agent"), " ",
      parts.map(([label, v]) => `${label}${Array.isArray(v) ? ` (${v.length})` : ""}`).join(" · ")),
    ...parts.map(([label, v]) => el("div", { class: "dv-agent-part" }, el("h4", {}, label),
      Array.isArray(v) ? el(o.ordered && label === "Steps" ? "ol" : "ul", {}, v.map(t => text("li", "", t, ctx))) : v)));
    return d;
  }

  const files = list => el("div", { class: "dv-files" }, (list || []).filter(f => f.path).map(f =>
    el("span", { class: "dv-file", title: `${f.op ? f.op + " " : ""}${f.path}${f.why ? ": " + f.why : ""}` },
      f.op ? el("i", { class: "dv-op dv-op-" + f.op }, f.op === "new" || f.op === "create" ? "+" : f.op === "delete" ? "−" : "~") : "",
      f.path.split("/").pop())));

  function bar(done, total, label) {
    const fill = el("span", {});
    fill.style.width = (total ? Math.round(100 * done / total) : 0) + "%";
    return el("span", { class: "dv-bar", title: label || `${done} of ${total}` }, el("span", { class: "bar" }, fill), label ? el("small", {}, label) : "");
  }

  // Buttons that filter a list; counts double as labels. groups: [{ key, values: [[value, count, cls]] }]
  function filters(groups, state, onChange) {
    return el("div", { class: "dv-filters" }, groups.map(g => el("span", { class: "dv-fgroup" },
      g.label ? el("span", { class: "dv-flabel" }, g.label) : "",
      g.values.map(([v, n, cls]) => el("button", { type: "button", class: "chip dv-filter " + (cls || "todo") + (state[g.key] === v ? " on" : ""),
        onclick: () => { state[g.key] = state[g.key] === v ? "" : v; onChange(); } }, `${n} ${v}`)))));
  }

  function tabs(list, cur, pick) {
    return el("div", { class: "dv-tabs", role: "tablist" }, list.map(([id, label, n]) =>
      el("button", { type: "button", role: "tab", class: id === cur ? "on" : "", "aria-selected": String(id === cur), onclick: () => pick(id) },
        label, n != null ? el("span", { class: "dv-count" }, String(n)) : "")));
  }

  const callout = (cls, title, body, ctx) => el("div", { class: "dv-callout " + cls }, title ? el("b", {}, title + " ") : "",
    typeof body === "string" ? inline(body, ctx) : body);

  function ago(epoch) {
    const s = Date.now() / 1000 - epoch;
    if (s < 3600) return Math.max(1, Math.round(s / 60)) + " min ago";
    if (s < 86400) return Math.round(s / 3600) + " h ago";
    return Math.round(s / 86400) + " d ago";
  }
  const minutes = words => { const m = Math.max(1, Math.round(words / 230)); return m < 90 ? `${m} min` : `${(m / 60).toFixed(m < 600 ? 1 : 0)} h`; };

  // ---------------------------------------------------------------- the Trace drawer's body
  // Everything an ID points at, and everything that points at it, by lane.
  function traceBody(ctx, id) {
    const it = item(ctx, id);
    const lanes = (list, title) => {
      if (!list.length) return "";
      const by = new Map();
      for (const x of list) { const l = laneOf(ctx, x); if (!by.has(l)) by.set(l, []); by.get(l).push(x); }
      const order = l => { const i = LANES.findIndex(([, n]) => n === l); return i < 0 ? 99 : i; };
      return el("div", { class: "dv-tr-group" }, el("h4", {}, title),
        [...by].sort((a, b) => order(a[0]) - order(b[0])).map(([lane, xs]) => el("div", { class: "dv-tr-lane" },
          el("div", { class: "dv-tr-lane-name" }, lane, el("span", { class: "dv-count" }, String(xs.length))),
          xs.map(x => {
            const xi = item(ctx, x), st = statusOf(ctx, x) || (xi && (xi.status || xi.outcome)) || "";
            return el("div", { class: "dv-tr-item" }, idChip(x, ctx, { status: false }),
              el("span", { class: "dv-tr-title" }, xi ? inline(xi.gloss, ctx, { ids: false }) : el("span", { class: "dim" }, "not in these documents")),
              st ? chip(st, statusClass(st)) : "");
          }))));
    };
    if (!it) return el("p", { class: "dim" }, `${id} isn't defined in this feature's documents.`);
    const refs = (it.refs || []).filter(r => r !== id), bk = backrefs(ctx, id).filter(r => r !== id && !refs.includes(r));
    return el("div", { class: "dv-trace-body" },
      el("div", { class: "dv-tr-head" }, chip(id, "route"), el("span", { class: "dim small" }, it.kind),
        statusOf(ctx, id) ? chip(statusOf(ctx, id), statusClass(statusOf(ctx, id))) : ""),
      el("h3", {}, inline(it.title, ctx, { ids: false })),
      it.text && it.text !== it.title ? read("p", "dv-tr-text", it.text, ctx) : "",
      it.history && it.history.length ? el("details", { class: "dv-history" }, el("summary", {}, plural(it.history.length, "change") + " since it was first agreed"),
        el("ul", {}, it.history.map(h => text("li", "", h, ctx)))) : "",
      el("button", { type: "button", class: "dv-act", onclick: () => ctx.open(it.kind, id) }, `Open in ${it.kind} ›`),
      lanes(refs, "It points at"), lanes(bk, "Pointed at by"),
      !refs.length && !bk.length ? el("p", { class: "dim small" }, "Nothing else in these documents mentions it.") : "");
  }

  window.K = { el, chip, plural, sentences, at, statusClass, idChip, ids, item, statusOf, backrefs, laneOf, inline, text, read, stripRefs,
    gist, section, row, agent, files, bar, filters, tabs, callout, ago, minutes, traceBody, closePeek, ID_RE };
})();
