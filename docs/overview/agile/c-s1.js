// S1 · Bento modules: the feature as a calm grid of widgets. Every section is a tile whose size says
// how much it wants from you right now (what needs you and what is running are large, what is done or
// not needed is small), so the grid is arranged by what can be done, never by a pipeline's order. Each
// tile has a state ring, its documents as chips along its foot, and, when it can't start, a
// "needs ← Plan" tag that finds the tile that supplies it. Features is a grid of compact cards with a
// seven-segment ring each; the Engineering home puts the task box in the hero tile.
"use strict";
(function () {
  const K = window.Kit, el = K.el;

  // which section a "needs you" item belongs to, so the tile can say so and grow
  const NEED_SEC = { decide: "plan", gate: "plan", review: "review", unit: "build", answer: "build", validate: "build", mr: "merge" };
  // short words for the legends (the tiles themselves use Kit.word)
  const SHORT = { done: "done", running: "running", doing: "in progress", stale: "out of date", todo: "not started", blocked: "can't start yet", skipped: "not needed" };
  // the order the header ring fills in: by state, so it reads as an amount, not a sequence
  const FILL = { done: 0, stale: 1, running: 2, doing: 3, todo: 4, blocked: 5, skipped: 6 };
  // among tiles of one size, the ones you can act on lead
  const LEAD = { running: 0, stale: 1, doing: 2, todo: 3, blocked: 4, done: 5, skipped: 6 };
  const COLS = 12; // the bento's grid, in half-tile columns

  const shortAgo = s => (s == null ? "" : s < 60 ? "now" : s < 3600 ? Math.round(s / 60) + "m" : s < 86400 ? Math.round(s / 3600) + "h" : Math.round(s / 86400) + "d");
  const dur = s => (s < 60 ? s + "s" : Math.floor(s / 60) + "m " + String(s % 60).padStart(2, "0") + "s");
  const needsOf = (f, key) => K.needsYou(f).filter(n => NEED_SEC[n.kind] === key);
  const isHidden = s => s.key === "debug" && s.state === "todo";

  // ---------------------------------------------------------------- rings
  // an arc from turn a0 to a1 (0 is the top, clockwise)
  function arc(cx, cy, r, a0, a1) {
    const p = a => [cx + r * Math.sin(a * 2 * Math.PI), cy - r * Math.cos(a * 2 * Math.PI)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1 - a0 > 0.5 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }
  // how far a section's own ring is filled: done is whole; in progress uses what it knows inside
  function fill(f, s) {
    if (s.state === "done") return 1;
    if (s.state !== "doing" && !s.running) return 0;
    if (s.key === "plan" && s.stages) return (s.stages.filter(x => /done/i.test(x.status)).length + 0.5 * s.stages.filter(x => /progress/i.test(x.status)).length) / s.stages.length;
    if (s.key === "build" && f.units.total) return Math.max(0.08, f.units.done / f.units.total);
    if (s.key === "review" && f.review.total) return Math.max(0.08, f.review.decided / f.review.total);
    return 0.5;
  }
  function inner(f, s) {
    if (s.key === "plan" && s.stages && s.state === "doing") return `${s.stages.filter(x => /done/i.test(x.status)).length}/${s.stages.length}`;
    if (s.key === "build" && f.units.total && s.state === "doing") return `${f.units.done}/${f.units.total}`;
    if (s.key === "review" && f.review.total && s.state === "doing") return `${f.review.decided}/${f.review.total}`;
    if (s.state === "done" && !(s.stale || []).length) return "✓";
    if ((s.stale || []).length) return "!";
    return { blocked: "⊘", skipped: "–", todo: "" }[s.state] || "";
  }
  const rings = []; // drawn in on first show
  function ring(f, s, size) {
    const st = K.stateOf(s), R = 16, fr = fill(f, s);
    const g = K.svg("svg", { viewBox: "0 0 40 40", class: "s1-ring-svg", "aria-hidden": "true" });
    K.svg("circle", { cx: 20, cy: 20, r: R, class: "s1-ring-track" }, g);
    const draw = K.svg("g", { class: "s1-ring-draw" }, g);
    if (fr >= 1) K.svg("circle", { cx: 20, cy: 20, r: R, class: "s1-ring-arc" }, draw);
    else if (fr > 0) K.svg("path", { d: arc(20, 20, R, 0, fr), class: "s1-ring-arc" }, draw);
    if (s.running) {
      const orbit = K.svg("g", { class: "s1-orbit" }, g);
      K.svg("circle", { cx: 20, cy: 20 - R, r: 3, class: "s1-orbit-dot" }, orbit);
      orbit.style.transform = `rotate(${fr * 360}deg)`; // CSSOM; the motion switch spins it
    }
    rings.push(draw);
    return el("span", { class: `s1-ring ${size} st-${st}`, title: `${s.label}: ${K.word(s)}` }, g, el("span", { class: "s1-ring-c" }, inner(f, s)));
  }
  // the header's ring: one segment per needed section, filled by state
  function bigRing(f, vis) {
    const need = vis.filter(s => s.state !== "skipped").sort((a, b) => FILL[K.stateOf(a)] - FILL[K.stateOf(b)]);
    const P = K.progress(f), n = need.length, gap = n > 1 ? 0.026 : 0;
    const g = K.svg("svg", { viewBox: "0 0 120 120", class: "s1-big-svg", "aria-hidden": "true" });
    need.forEach((s, i) => {
      const p = n > 1 ? K.svg("path", { d: arc(60, 60, 50, i / n + gap, (i + 1) / n - gap), class: "s1-seg st-" + K.stateOf(s) }, g)
        : K.svg("circle", { cx: 60, cy: 60, r: 50, class: "s1-seg st-" + K.stateOf(s) }, g);
      K.svg("title", { text: `${s.label}: ${K.word(s)}` }, p);
      K.anim(p, [{ opacity: 0 }, { opacity: 1 }], { duration: 380, delay: 120 + i * 90, fill: "backwards" });
    });
    return el("div", { class: "s1-big", title: `${P.done} of the ${P.needed} needed sections are done` }, g,
      el("div", { class: "s1-big-c" }, el("b", {}, `${P.done}/${P.needed}`), el("span", {}, "needed done")));
  }
  // the Features cards' ring: seven fixed places, one per section, like a dial
  function miniRing(f, keys, cls) {
    const n = keys.length, gap = 0.018;
    const g = K.svg("svg", { viewBox: "0 0 48 48", class: "s1-mini-svg", "aria-hidden": "true" });
    keys.forEach((k, i) => {
      const s = K.byKey(f, k);
      const st = !s ? "none" : isHidden(s) ? "none" : K.stateOf(s);
      const p = K.svg("path", { d: arc(24, 24, 19, i / n + gap, (i + 1) / n - gap), class: "s1-seg st-" + st }, g);
      K.svg("title", { text: s ? `${s.label}: ${isHidden(s) ? "not begun" : K.word(s)}` : k }, p);
    });
    return el("span", { class: "s1-mini " + (cls || "") }, g);
  }

  // ---------------------------------------------------------------- small parts
  function docChip(f, d, cls) {
    return K.wireDoc(el("span", { class: "s1-chip" + (d.stale ? " stale" : "") + (cls ? " " + cls : "") },
      K.icon("doc"), el("span", { class: "s1-chip-k" }, d.doc),
      el("span", { class: "s1-chip-m" }, [d.revision ? "rev " + d.revision : "", shortAgo(d.updated)].filter(Boolean).join(" · ")),
      d.stale ? el("span", { class: "s1-chip-stale" }, "⚠ out of date") : ""), f, d);
  }
  function toggle(s) {
    return el("label", { class: "s1-needed", title: s.lockedWhy || "Whether this feature needs the section" },
      el("input", { type: "checkbox", checked: s.state !== "skipped", "aria-label": `${s.label} is needed`,
        onchange: e => K.toast(`${s.label} marked ${e.target.checked ? "needed" : "not needed"} (stages.sh, through /api/stages)`) }),
      el("span", { class: "s1-sw", "aria-hidden": "true" }, el("i")), el("span", { class: "s1-needed-l" }, "Needed"));
  }
  const pulse = () => el("i", { class: "s1-pulse", "aria-hidden": "true" });
  // a running "for 1m 35s" that counts on with the motion switch on
  function since(sess) {
    const n = el("span", { class: "s1-since" }, "for " + dur(sess.since || 0));
    const t0 = performance.now();
    K.ticker(t => { n.textContent = "for " + dur((sess.since || 0) + Math.floor((t - t0) / 1000)); }, 1);
    return n;
  }
  function stat(n, label, sub) {
    return el("div", { class: "s1-stat" }, el("b", {}, n), el("span", {}, label), sub ? el("small", {}, sub) : "");
  }
  // the section's buttons, with Open session moved to its live strip
  function acts(f, s) {
    const list = K.actions(f, s).filter(a => a.kind !== "session");
    if (!list.length && !s.next) return "";
    return el("div", { class: "kit-acts s1-acts" }, s.next ? el("span", { class: "kit-next" }, "Next: " + K.skillName(s.next)) : "", list.map(a => K.button(a)));
  }

  // ---------------------------------------------------------------- placing the tiles
  // A dense packing worked out here (not left to CSS) so the small tiles can be tried in other orders
  // to leave no gaps, and any gap left is closed by widening a neighbour.
  function simulate(items, cols) {
    const occ = [];
    const free = (r, c, w, h) => { if (c + w > cols) return false; for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) if (occ[y] && occ[y][x] != null) return false; return true; };
    const put = (i, r, c, w, h) => { for (let y = r; y < r + h; y++) { occ[y] = occ[y] || []; for (let x = c; x < c + w; x++) occ[y][x] = i; } };
    const at = items.map((it, i) => {
      const w = Math.min(it.w, cols);
      for (let r = 0; ; r++) for (let c = 0; c + w <= cols; c++) if (free(r, c, w, it.h)) { put(i, r, c, w, it.h); return { r, c, w, h: it.h }; }
    });
    const rows = occ.length;
    let holes = 0;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (!occ[y] || occ[y][x] == null) holes++;
    return { at, occ, rows, holes, free, put };
  }
  function pack(head, tail, cols) {
    let best = null;
    const perms = (arr, pre, out) => {
      if (out.length > 720) return;
      if (!arr.length) { out.push(pre); return; }
      arr.forEach((x, i) => perms(arr.filter((_, j) => j !== i), pre.concat([x]), out));
    };
    const orders = [];
    perms(tail.map((_, i) => i), [], orders);
    // the medium tiles may also take a wider shape; try each mix of shapes with each order of the small ones
    const flex = head.filter(it => it.alt);
    for (let mask = 0; mask < (1 << flex.length); mask++) {
      const shaped = head.map(it => (it.alt && (mask >> flex.indexOf(it)) & 1 ? Object.assign({}, it, { w: it.alt }) : it));
      const tried = new Set();
      for (const o of orders) {
        const sig = o.map(i => tail[i].w + "x" + tail[i].h).join(",");
        if (tried.has(sig)) continue;
        tried.add(sig);
        const items = shaped.concat(o.map(i => tail[i]));
        const sim = simulate(items, cols);
        if (!best || sim.holes < best.sim.holes || (sim.holes === best.sim.holes && sim.rows < best.sim.rows)) best = { sim, items };
        if (best.sim.holes === 0) break;
      }
      if (best.sim.holes === 0) break;
    }
    const { sim, items } = best;
    // a last row of single-row tiles shares the row out between them
    for (let y = 0; y < sim.rows; y++) {
      const inRow = sim.at.map((p, i) => [p, i]).filter(([p]) => p.r <= y && p.r + p.h > y);
      if (!inRow.length || inRow.some(([p]) => p.h !== 1)) continue;
      const total = inRow.reduce((a, [p]) => a + p.w, 0);
      if (total >= cols) continue;
      inRow.sort((a, b) => a[0].c - b[0].c);
      let c = 0, left = cols;
      inRow.forEach(([p], k) => { const w = k === inRow.length - 1 ? left : Math.max(1, Math.round(p.w * cols / total)); p.c = c; p.w = w; c += w; left -= w; });
    }
    // any gap that is left: widen a neighbour into it, then let one grow down
    const occ = [];
    sim.at.forEach((p, i) => { for (let y = p.r; y < p.r + p.h; y++) { occ[y] = occ[y] || []; for (let x = p.c; x < p.c + p.w; x++) occ[y][x] = i; } });
    const empty = (y, x) => y < sim.rows && x < cols && (!occ[y] || occ[y][x] == null);
    for (const dir of ["right", "down"]) {
      let moved = true;
      while (moved) {
        moved = false;
        sim.at.forEach((p, i) => {
          let ok;
          if (dir === "right") {
            ok = p.c + p.w < cols;
            for (let y = p.r; ok && y < p.r + p.h; y++) ok = empty(y, p.c + p.w);
            if (ok) { for (let y = p.r; y < p.r + p.h; y++) { occ[y] = occ[y] || []; occ[y][p.c + p.w] = i; } p.w++; moved = true; }
          } else {
            ok = p.r + p.h < sim.rows;
            for (let x = p.c; ok && x < p.c + p.w; x++) ok = empty(p.r + p.h, x);
            if (ok) { occ[p.r + p.h] = occ[p.r + p.h] || []; for (let x = p.c; x < p.c + p.w; x++) occ[p.r + p.h][x] = i; p.h++; moved = true; }
          }
        });
      }
    }
    items.forEach((it, i) => {
      const p = sim.at[i];
      it.node.style.gridColumn = `${p.c + 1} / span ${p.w}`; // CSSOM
      it.node.style.gridRow = `${p.r + 1} / span ${p.h}`;
    });
    return items.map(it => it.node);
  }

  // ---------------------------------------------------------------- the Overview
  function overview(host, ctx) {
    const f = ctx.f, P = K.progress(f), vis = K.visibleSections(f), needs = K.needsYou(f);
    const merged = f.merge.state === "merged";
    rings.length = 0;
    const root = el("div", { class: "s1" });
    const tiles = new Map(); // key -> node, for the needs ← tags

    function flash(key) {
      const t = tiles.get(key);
      if (!t) return;
      t.scrollIntoView({ block: "nearest", behavior: ctx.motion ? "smooth" : "auto" });
      for (const x of tiles.values()) x.classList.remove("s1-flash");
      t.classList.add("s1-flash");
      K.anim(t, [{ transform: "scale(1)" }, { transform: "scale(1.012)" }, { transform: "scale(1)" }], { duration: 520 });
      K.later(() => t.classList.remove("s1-flash"), 1700);
    }
    const hint = (key, on) => { const t = tiles.get(key); if (t) t.classList.toggle("s1-hint", on); };

    // the header and the source
    const counts = {};
    for (const s of vis) { const st = K.stateOf(s); counts[st] = (counts[st] || 0) + 1; }
    const head = el("header", { class: "s1-tile s1-head" },
      bigRing(f, vis),
      el("div", { class: "s1-hmain" },
        el("div", { class: "s1-hid" }, el("span", { class: "s1-id" }, f.name),
          merged ? el("span", { class: "s1-pill ok" }, "Merged") : "",
          f.live ? el("span", { class: "s1-pill live" }, pulse(), "Live") : "",
          el("span", { class: "s1-dim" }, "updated " + K.ago(f.updated)),
),
        el("h1", {}, f.title),
        el("div", { class: "s1-legend" }, Object.keys(FILL).filter(k => counts[k]).map(k => el("span", { class: "st-" + k }, el("i"), `${counts[k]} ${SHORT[k]}`))),
        P.history.length ? el("ul", { class: "s1-hist", "aria-label": "Lately" }, P.history.slice(0, 3).map(e => el("li", {}, el("span", {}, e.text), el("small", {}, K.ago(e.ago))))) : ""),
      el("div", { class: "s1-stats" },
        stat(`${P.made}/${P.expected}`, "documents made", "of those expected"),
        stat(f.units.total ? `${f.units.done}/${f.units.total}` : "–", "work units", f.units.total ? "validated" : "none yet"),
        stat(f.tasks.total ? `${f.tasks.done}/${f.tasks.total}` : "–", "tasks", f.tasks.total ? "done" : "none yet"),
        stat(String(P.docs), "documents", "in the folder"),
        el("div", { class: "s1-hbtns" }, [["Stages", "Opens the stages menu (stages.js)"], ["Refresh", "Reads the feature again"], ["Archive", "Archive or delete (archive.js)"]].map(([b, t]) =>
          el("button", { type: "button", class: "s1-ghost", onclick: () => K.toast(t) }, b)))));

    const ticket = f.docList.find(d => d.doc === "Ticket");
    const readers = (K.CONSUMERS.Ticket || []).map(k => K.byKey(f, k)).filter(s => s && !isHidden(s));
    const src = el("article", { class: "s1-tile s1-src" },
      el("div", { class: "s1-kick" }, el("span", { class: "s1-src-mark", "aria-hidden": "true" }, "◆"), "Source"),
      ticket ? docChip(f, ticket, "big") : el("span", { class: "s1-dim" }, "No ticket"),
      el("p", { class: "s1-ask" }, f.ask),
      el("div", { class: "s1-readby" }, el("span", { class: "s1-dim" }, "Read by"),
        readers.map(s => el("button", { type: "button", class: "s1-mini-link st-" + K.stateOf(s), onclick: () => flash(s.key), onmouseenter: () => hint(s.key, true), onmouseleave: () => hint(s.key, false) },
          el("i"), s.label))));
    tiles.set("ticket", src);
    root.append(el("div", { class: "s1-top" }, head, src));

    // the sections: sized by what they want from you now
    const focusKeys = vis.filter(s => s.running || needsOf(f, s.key).length || s.state === "doing" || (merged && s.key === "merge")).map(s => s.key);
    function tierOf(s) {
      if (focusKeys.includes(s.key)) return "l";
      if (s.state === "todo" && s.suggested && s.canStart) return focusKeys.length ? "m" : "l";
      if ((s.stale || []).length) return "m";
      if (s.state === "skipped") return "x";
      return "w";
    }
    const SIZE = { l: [6, 2], m: [4, 2], w: [4, 1], x: [2, 1] };
    const ordered = vis.slice().sort((a, b) => {
      const ta = "lmwx".indexOf(tierOf(a)), tb = "lmwx".indexOf(tierOf(b));
      if (ta !== tb) return ta - tb;
      const ra = a.running ? 0 : needsOf(f, a.key).length ? 1 : 2, rb = b.running ? 0 : needsOf(f, b.key).length ? 1 : 2;
      return ra - rb || LEAD[K.stateOf(a)] - LEAD[K.stateOf(b)];
    });
    const sized = ordered.map(s => {
      const t = tierOf(s), node = sectionTile(f, s, t, vis, flash, hint);
      tiles.set(s.key, node);
      return { node, tier: t, w: SIZE[t][0], h: SIZE[t][1], alt: t === "m" ? 6 : 0 };
    });
    const nt = needsTile(f, needs, flash, hint);
    tiles.set("needs", nt.node);
    const head1 = sized.filter(x => x.tier === "l");
    const rest = sized.filter(x => x.tier !== "l");
    let headItems, tailItems;
    if (needs.length) {
      // the needs tile sits beside the first large tile
      headItems = head1.length ? [head1[0], nt].concat(head1.slice(1), rest.filter(x => x.tier === "m")) : [nt].concat(rest.filter(x => x.tier === "m"));
      tailItems = rest.filter(x => x.tier !== "m");
    } else {
      headItems = head1.concat(rest.filter(x => x.tier === "m"));
      tailItems = rest.filter(x => x.tier !== "m").concat([nt]);
    }
    const bento = el("div", { class: "s1-bento", "aria-label": "Sections" }, pack(headItems, tailItems, COLS));
    root.append(
      el("div", { class: "s1-row-h" }, el("h2", {}, "Sections"), el("span", { class: "s1-dim" }, "Sized by what each wants from you now. A section that can't start says what it needs, and from where.")),
      bento);

    // the drawers, one step away: small tiles that open across the row
    const dr = K.drawers(f);
    const drow = el("div", { class: "s1-drawers" });
    for (const d of dr) {
      const body = el("div", { class: "s1-dw-b" }, d.node);
      body.hidden = true;
      const btn = el("button", { type: "button", class: "s1-dw-h", "aria-expanded": "false" }, drawerFace(f, d), el("span", { class: "s1-dw-x", "aria-hidden": "true" }, "+"));
      const tile = el("section", { class: "s1-tile s1-dw s1-lift", "data-k": d.key }, btn, body);
      btn.addEventListener("click", () => {
        const open = !tile.classList.contains("open");
        for (const t of drow.children) { t.classList.remove("open"); t.querySelector(".s1-dw-b").hidden = true; t.querySelector(".s1-dw-h").setAttribute("aria-expanded", "false"); }
        if (open) {
          tile.classList.add("open"); body.hidden = false; btn.setAttribute("aria-expanded", "true");
          K.anim(body, [{ opacity: 0, transform: "translateY(-4px)" }, { opacity: 1, transform: "none" }], { duration: 240 });
        }
      });
      drow.append(tile);
    }
    root.append(el("div", { class: "s1-row-h" }, el("h2", {}, "One step away"), el("span", { class: "s1-dim" }, "Branch & merge, the session, the build's units, the timeline and the usage.")), drow);

    host.append(root);

    // first show: the tiles settle in, the rings draw round
    [...bento.children].forEach((t, i) => K.anim(t, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: 40 + i * 35, fill: "backwards" }));
    rings.forEach((r, i) => K.anim(r, [{ opacity: 0, transform: "rotate(-100deg)" }, { opacity: 1, transform: "rotate(0deg)" }], { duration: 700, delay: 140 + i * 45, fill: "backwards" }));
  }

  function sectionTile(f, s, tier, vis, flash, hint) {
    const st = K.stateOf(s), here = needsOf(f, s.key), sess = K.session(f, s.key), big = tier === "l" || tier === "m";
    const node = el("article", { class: `s1-tile s1-sec s1-lift t-${tier} st-${st}` + (here.length ? " has-needs" : ""), "data-key": s.key });
    node.append(el("div", { class: "s1-th" },
      ring(f, s, tier === "l" ? "lg" : tier === "x" ? "sm" : "md"),
      el("div", { class: "s1-tt" },
        el("h3", {}, s.label, s.suggested && f.merge.state !== "merged" ? el("em", { class: "s1-sugg" }, "Suggested") : ""),
        el("div", { class: "s1-word st-" + st }, K.word(s), s.why ? el("span", { class: "s1-dim" }, " · " + s.why) : "")),
      here.length ? el("button", { type: "button", class: "s1-needbadge", title: here.map(n => n.text).join("\n"), onclick: () => flash("needs") }, `${here.length} need${here.length === 1 ? "s" : ""} you`) : "",
      tier === "x" ? "" : toggle(s)));
    if (tier === "x") { node.append(el("div", { class: "s1-x-foot" }, toggle(s))); return node; }

    const body = el("div", { class: "s1-tb" });
    // running: what the session is doing, and the way into it
    if (s.running) body.append(el("div", { class: "s1-live" }, pulse(),
      el("b", {}, sess ? K.MODE_WORDS[sess.mode] || "Working" : "Running"), sess && sess.doing ? el("span", { class: "s1-live-d" }, sess.doing) : "",
      sess ? since(sess) : "", ((sess && sess.agents) || []).map(a => el("span", { class: "s1-tag" }, a)),
      el("span", { class: "grow" }), el("button", { type: "button", class: "primary", onclick: () => K.toast(`Opens the ${s.label} session's tab`) }, "Open session")));
    // can't start: what it needs, and which tile supplies it
    if (s.state === "blocked") {
      const sup = K.byKey(f, s.supplies);
      body.append(el("div", { class: "s1-block" },
        sup ? el("button", { type: "button", class: "s1-dep st-" + K.stateOf(sup), title: `${sup.label} supplies it (${K.word(sup).toLowerCase()})`, onclick: () => flash(sup.key), onmouseenter: () => hint(sup.key, true), onmouseleave: () => hint(sup.key, false) },
          el("span", {}, "needs"), el("span", { class: "s1-dep-a", "aria-hidden": "true" }, "←"), el("b", {}, sup.label), el("i")) : "",
        el("span", { class: "s1-missing" }, s.missing)));
    }
    // what waits on this one
    const unblocks = vis.filter(x => x.state === "blocked" && x.supplies === s.key);
    if (unblocks.length && s.state !== "blocked") body.append(el("div", { class: "s1-unblocks" }, el("span", { class: "s1-dim" }, "Unblocks"),
      unblocks.map(x => el("button", { type: "button", class: "s1-mini-link st-blocked", onclick: () => flash(x.key), onmouseenter: () => hint(x.key, true), onmouseleave: () => hint(x.key, false) }, el("i"), x.label))));
    for (const x of s.stale || []) body.append(el("div", { class: "s1-stale" }, el("b", {}, "⚠"), el("span", {}, x.reason, x.units.length ? el("span", { class: "s1-dim" }, " Possibly affected: " + x.units.join(", ")) : "")));
    if (big) {
      if (here.length && tier === "l") body.append(el("ul", { class: "s1-here" }, here.map(n => el("li", {}, n.text))));
      if (s.key === "plan" && s.stages) body.append(steps("Inside the plan", s.stages.map(r => [r.stage, /done/i.test(r.status) ? "done" : /progress/i.test(r.status) ? "now" : ""])));
      if (s.key === "review" && f.review.total) {
        const ph = ["Review", "Decide", "Apply", "Commit", "Merge"], at = { review: 0, decide: 1, apply: 2, commit: 3, merge: 4 }[f.review.phase] || 0;
        body.append(steps(`Review's steps · ${f.review.decided} of ${f.review.total} decided`, ph.map((p, i) => [p, f.merge.state === "merged" || i < at ? "done" : i === at ? "now" : ""])));
      }
      if (s.key === "build" && f.unitList.length) body.append(el("div", { class: "s1-units" }, el("span", { class: "s1-dim" }, `Work units ${f.units.done}/${f.units.total}`),
        f.unitList.map(u => el("span", { class: "s1-unit " + u.status.toLowerCase().replace(/\s+/g, ""), title: `${u.id}: ${u.outcome} (${u.status})` }, u.id))));
      if (tier === "l" && s.state === "todo" && s.chain.length > 1) body.append(steps("Its skills", s.chain.map(id => [K.skillName(id), s.next === id ? "now" : ""])));
      if (tier === "l") {
        const ins = K.inputsOf(f, s.key);
        if (ins.length) body.append(el("div", { class: "s1-reads" }, el("span", { class: "s1-dim" }, "Reads"),
          ins.map(x => x.doc ? docChip(f, x.doc, "in") : el("span", { class: "s1-chip missing" }, x.kind, el("span", { class: "s1-chip-m" }, "not made yet")))));
      }
    }
    if (s.key === "merge" && f.merge.state) body.append(el("div", { class: "s1-mr" }, el("b", {}, `!${f.merge.number}`), ` ${f.merge.state} into ${f.merge.base}`,
      el("button", { type: "button", onclick: () => K.toast("Opens the Merge request page") }, `Open merge request !${f.merge.number}`)));
    node.append(body);
    const a = acts(f, s);
    if (a) node.append(a);
    if (s.docs.length) node.append(el("div", { class: "s1-foot" }, s.docs.map(d => docChip(f, d))));
    else if (big && s.state !== "done") node.append(el("div", { class: "s1-foot none" }, el("span", { class: "s1-dim" }, s.state === "blocked" ? "Nothing made yet: it can't start." : "Nothing made yet.")));
    return node;
  }

  function steps(title, list) {
    return el("div", { class: "s1-steps" }, el("span", { class: "s1-dim" }, title),
      el("div", { class: "s1-steps-r" }, list.map(([label, st]) => el("span", { class: "s1-step " + st }, el("i"), label))));
  }

  function needsTile(f, needs, flash, hint) {
    if (!needs.length) return { tier: "x", w: 2, h: 1, node: el("article", { class: "s1-tile s1-calm", "data-key": "needs" },
      el("span", { class: "s1-calm-m", "aria-hidden": "true" }, "✓"), el("b", {}, "Nothing waits on you"), el("span", { class: "s1-dim" }, "Decisions, reviews and gates land here.")) };
    const node = el("article", { class: "s1-tile s1-needs", "data-key": "needs" },
      el("div", { class: "s1-needs-h" }, el("h3", {}, "Needs you"), el("span", { class: "s1-count" }, String(needs.length))),
      el("div", { class: "s1-needlist" }, needs.map(it => {
        const key = NEED_SEC[it.kind], sec = key && K.byKey(f, key);
        return el("div", { class: "s1-need k-" + it.kind },
          el("div", { class: "s1-need-t" }, el("span", {}, it.text), it.why ? el("small", {}, it.why) : "",
            sec ? el("button", { type: "button", class: "s1-at", onclick: () => flash(key), onmouseenter: () => hint(key, true), onmouseleave: () => hint(key, false) }, "in " + sec.label) : ""),
          el("div", { class: "kit-need-acts s1-need-acts" }, it.actions.map(a => K.button(a))));
      })));
    return { tier: "l", w: 6, h: 2, node };
  }

  // a drawer's face: the one line worth seeing before it opens
  function drawerFace(f, d) {
    const last = f.sessions[0], u = last && last.usage;
    const face = {
      merge: [String(f.commits), "commits ahead", f.merge.state ? `!${f.merge.number} ${f.merge.state} · ${f.merge.base}` : f.branch],
      session: last ? [last.status === "running" ? K.MODE_WORDS[last.mode] || "Working" : "Ended", last.status === "running" ? last.doing || "" : K.ago(last.ago), last.name] : ["–", "", ""],
      build: [`${f.units.done}/${f.units.total}`, "units validated", `${f.tasks.done} of ${f.tasks.total} tasks`],
      timeline: [String(f.events.length), f.events.length === 1 ? "event" : "events", (K.progress(f).history[0] || {}).text || ""],
      usage: u ? ["$" + u.cost.toFixed(2), `${u.context}% context`, `${Math.round(u.input / 1000)}k in · ${Math.round(u.output / 1000)}k out`] : ["–", "", ""],
    }[d.key] || [d.label, "", ""];
    return el("span", { class: "s1-dw-face" }, el("small", {}, d.label), el("span", { class: "s1-dw-v" }, el("b", {}, face[0]), el("span", {}, face[1])), el("span", { class: "s1-dw-s" }, face[2]));
  }

  // ---------------------------------------------------------------- Features: compact cards
  let ffilter = "all";
  function features(host, ctx) {
    const keys = ctx.D.KEYS;
    const tests = { all: () => true, live: f => !!f.live, needs: f => K.needsYou(f).length > 0 };
    const root = el("div", { class: "s1 s1-feat" });
    const grid = el("div", { class: "s1-fgrid" });
    const seg = el("div", { class: "s1-seg", role: "group", "aria-label": "Show" });
    const needCount = ctx.features.reduce((a, f) => a + K.needsYou(f).length, 0);
    function paint() {
      seg.replaceChildren(...[["all", "All"], ["live", "Live"], ["needs", "Needs you"]].map(([k, l]) => el("button", { type: "button", class: ffilter === k ? "on" : "", "aria-pressed": String(ffilter === k), onclick: () => { ffilter = k; paint(); } },
        l, el("span", {}, String(ctx.features.filter(tests[k]).length)))));
      const list = ctx.features.filter(tests[ffilter]);
      grid.replaceChildren(...list.map(f => card(f, keys)), legendTile(ctx), archivedTile(ctx));
      [...grid.children].forEach((t, i) => K.anim(t, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 380, delay: i * 30, fill: "backwards" }));
    }
    root.append(el("div", { class: "s1-ftop" },
      el("div", { class: "s1-ftitle" }, el("small", {}, "Engineering"), el("h1", {}, "Features")),
      el("div", { class: "s1-fsum" },
        stat(String(ctx.features.length), "features"),
        stat(String(ctx.features.filter(f => f.live).length), "live sessions"),
        stat(String(needCount), "things need you")),
      el("span", { class: "grow" }), seg,
      el("button", { type: "button", class: "primary", onclick: () => K.toast("Opens the New feature form") }, "New feature…")), grid);
    paint();
    host.append(root);
  }

  function card(f, keys) {
    const needs = K.needsYou(f), P = K.progress(f), wide = !!f.live || needs.length > 0;
    const open = () => K.openFeature(f);
    const node = el("article", { class: "s1-tile s1-fcard s1-lift" + (wide ? " wide" : "") + (f.live ? " live" : ""), tabindex: "0", role: "link", "aria-label": `${f.name} ${f.title}`,
      onclick: open, onkeydown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } } });
    node.append(el("div", { class: "s1-fc-h" },
      el("span", { class: "s1-fc-ring" }, miniRing(f, keys), el("span", { class: "s1-fc-c" }, `${P.done}/${P.needed}`)),
      el("div", { class: "s1-fc-t" },
        el("div", { class: "s1-fc-id" }, el("span", { class: "s1-id" }, f.name),
          f.merge.state === "merged" ? el("span", { class: "s1-pill ok" }, "Merged") : f.merge.state === "opened" ? el("span", { class: "s1-pill" }, `!${f.merge.number} open`) : ""),
        el("b", {}, f.title)),
      needs.length ? el("span", { class: "s1-ncount", title: needs.map(n => n.text).join("\n") }, el("b", {}, String(needs.length)), el("small", {}, "need you")) : ""));
    if (wide) {
      const b = el("div", { class: "s1-fc-b" });
      if (f.live) {
        const sec = K.byKey(f, f.live.section);
        b.append(el("div", { class: "s1-fc-live" }, pulse(), el("b", {}, sec ? sec.label : "Session"), el("span", {}, `${K.MODE_WORDS[f.live.mode] || "Working"} · ${f.live.doing || ""}`)));
      }
      for (const n of needs.slice(0, f.live ? 1 : 2)) b.append(el("div", { class: "s1-fc-need" }, el("i"), n.text));
      if (needs.length > (f.live ? 1 : 2)) b.append(el("div", { class: "s1-fc-more s1-dim" }, `and ${needs.length - (f.live ? 1 : 2)} more`));
      node.append(b);
    }
    const stale = f.sections.filter(s => (s.stale || []).length).length;
    node.append(el("div", { class: "s1-fc-f" },
      el("span", {}, `${f.docList.length} doc${f.docList.length === 1 ? "" : "s"}`),
      stale ? el("span", { class: "s1-warn" }, `⚠ ${stale} out of date`) : "",
      P.blocked ? el("span", {}, `${P.blocked} can't start yet`) : "",
      el("span", { class: "grow" }), el("span", { class: "s1-dim" }, K.ago(f.updated))));
    return node;
  }

  function legendTile(ctx) {
    const keys = ctx.D.KEYS, n = keys.length;
    const dial = el("div", { class: "s1-dial" });
    const g = K.svg("svg", { viewBox: "0 0 48 48", class: "s1-mini-svg", "aria-hidden": "true" });
    keys.forEach((k, i) => K.svg("path", { d: arc(24, 24, 19, i / n + 0.018, (i + 1) / n - 0.018), class: "s1-seg st-key" }, g));
    dial.append(g);
    const ABBR = { explore: "Ex", debug: "Db", plan: "Pl", breakdown: "Bd", build: "Bu", review: "Rv", merge: "Mg" };
    keys.forEach((k, i) => {
      const a = (i + 0.5) / n * 2 * Math.PI;
      const lab = el("span", { class: "s1-dial-l", title: ctx.D.LABELS[k] }, ABBR[k] || k);
      lab.style.left = (50 + 47 * Math.sin(a)) + "%"; // CSSOM
      lab.style.top = (50 - 47 * Math.cos(a)) + "%";
      dial.append(lab);
    });
    return el("aside", { class: "s1-tile s1-legendtile" }, dial,
      el("div", {}, el("small", { class: "s1-kick" }, "Reading the ring"),
        el("p", { class: "s1-dim" }, "Each section has its own place on the dial; it is coloured by its state, not filled in order."),
        el("div", { class: "s1-legend" }, ["done", "doing", "running", "stale", "todo", "blocked", "skipped"].map(k => el("span", { class: "st-" + k }, el("i"), SHORT[k])))));
  }
  function archivedTile(ctx) {
    return el("aside", { class: "s1-tile s1-arch" }, el("small", { class: "s1-kick" }, `Archived · ${ctx.archived.length}`),
      ctx.archived.map(a => el("button", { type: "button", class: "s1-arch-i", onclick: () => K.toast(`Opens ${a.name} (archived)`) }, el("span", { class: "s1-id" }, a.name), el("span", {}, a.title), el("small", {}, K.ago(a.updated)))));
  }

  // ---------------------------------------------------------------- the Engineering home
  function home(host, ctx) {
    rings.length = 0;
    const root = el("div", { class: "s1 s1-home" });
    let effort = ctx.home.intake.effort || "Medium";
    const seg = el("div", { class: "s1-seg s1-effort", role: "radiogroup", "aria-label": "Effort" });
    const paintSeg = () => seg.replaceChildren(...["Low", "Medium", "High"].map(e => el("button", { type: "button", role: "radio", "aria-checked": String(e === effort), class: e === effort ? "on" : "", onclick: () => { effort = e; paintSeg(); } }, e)));
    paintSeg();
    const box = el("textarea", { class: "s1-intake", rows: "3", placeholder: ctx.home.intake.placeholder, "aria-label": "Type a task" });
    const hero = el("section", { class: "s1-tile s1-hero" },
      el("small", { class: "s1-kick" }, "New task"),
      el("h1", {}, "What are we working on?"),
      box,
      el("div", { class: "s1-hero-f" }, el("span", { class: "s1-dim" }, "Effort"), seg, el("span", { class: "grow" }),
        el("span", { class: "s1-dim s1-hero-n" }, "Tatty asks what he needs, then sets it up as a feature."),
        el("button", { type: "button", class: "primary s1-go", onclick: () => K.toast(`Sends the task to Tatty at ${effort} effort, who asks what he needs (intake)`) }, "Go")));

    const all = ctx.features.map(f => ({ f, items: K.needsYou(f) })).filter(x => x.items.length);
    const total = all.reduce((a, x) => a + x.items.length, 0);
    const live = ctx.features.filter(f => f.live);
    const glance = el("section", { class: "s1-tile s1-glance" },
      el("small", { class: "s1-kick" }, "At a glance"),
      el("div", { class: "s1-glance-n" }, el("b", {}, String(total)), el("span", {}, "things need you", el("small", {}, `across ${all.length} features`))),
      el("div", { class: "s1-glance-f" }, all.map(({ f, items }) => el("button", { type: "button", class: "s1-glance-i", onclick: () => K.openFeature(f) },
        el("span", { class: "s1-id" }, f.name), el("span", { class: "s1-glance-t" }, f.title), el("b", {}, String(items.length))))),
      el("div", { class: "s1-glance-r" }, stat(String(live.length), "live"), stat(String(ctx.features.length), "features"),
        el("button", { type: "button", class: "s1-ghost", onclick: () => K.go("features") }, "All features →")));

    const liveStrip = el("section", { class: "s1-tile s1-livestrip" },
      el("div", { class: "s1-ls-h" }, pulse(), el("h3", {}, "Live now"), el("span", { class: "s1-dim" }, `${live.length} session${live.length === 1 ? "" : "s"}`)),
      el("div", { class: "s1-ls-r" }, live.length ? live.map(f => {
        const sec = K.byKey(f, f.live.section);
        return el("div", { class: "s1-ls-i" },
          sec ? ring(f, sec, "md") : "",
          el("button", { type: "button", class: "s1-ls-f", onclick: () => K.openFeature(f) }, el("span", { class: "s1-id" }, f.name), el("b", {}, `${f.title} · ${sec ? sec.label : ""}`),
            el("span", { class: "s1-dim" }, `${K.MODE_WORDS[f.live.mode] || "Working"} · ${f.live.doing || ""} · `, since(f.live))),
          el("button", { type: "button", class: "primary", onclick: () => K.toast("Opens the session's tab") }, "Open session"));
      }) : el("span", { class: "s1-dim" }, "Nothing is running.")));

    const inbox = el("section", { class: "s1-tile s1-inbox" },
      el("div", { class: "s1-needs-h" }, el("h3", {}, "Needs you"), el("span", { class: "s1-count" }, String(total))),
      el("div", { class: "s1-ib" }, all.map(({ f, items }) => el("div", { class: "s1-ib-f" },
        el("button", { type: "button", class: "s1-ib-name", onclick: () => K.openFeature(f) }, el("span", { class: "s1-id" }, f.name), el("b", {}, f.title), el("span", { class: "s1-dim" }, "→")),
        items.map(it => el("div", { class: "s1-ib-i" }, el("span", {}, it.text), el("span", { class: "kit-need-acts s1-need-acts" }, it.actions.slice(0, 2).map(a => K.button(a)))))))));

    const recent = ctx.features.flatMap(f => f.docList.map(d => ({ f, d }))).sort((a, b) => a.d.updated - b.d.updated).slice(0, 7);
    const docs = el("section", { class: "s1-tile s1-recent" }, el("h3", {}, "Recently made"),
      el("div", { class: "s1-rd" }, recent.map(({ f, d }) => K.wireDoc(el("div", { class: "s1-rd-i" + (d.stale ? " stale" : "") },
        el("span", { class: "s1-rd-ic" }, K.icon("doc")), el("span", { class: "s1-rd-t" }, el("b", {}, d.doc), el("small", {}, `${f.name} · ${K.ago(d.updated)}${d.revision ? " · rev " + d.revision : ""}`)),
        d.stale ? el("span", { class: "s1-warn", title: d.stale }, "⚠") : ""), f, d))));

    const tiles = el("div", { class: "s1-apps" }, ctx.home.tiles.map(t => el("button", { type: "button", class: "s1-tile s1-app s1-lift", onclick: () => t.label === "Features" ? K.go("features") : K.toast("Opens " + t.label) },
      el("span", { class: "s1-app-ic" }, K.icon(t.icon)), el("b", {}, t.label), el("span", {}, t.blurb))));

    root.append(el("div", { class: "s1-hgrid" }, hero, glance, liveStrip, inbox, docs), el("div", { class: "s1-row-h" }, el("h2", {}, "Go to")), tiles);
    host.append(root);
    rings.forEach((r, i) => K.anim(r, [{ opacity: 0, transform: "rotate(-100deg)" }, { opacity: 1, transform: "rotate(0deg)" }], { duration: 700, delay: 140 + i * 60, fill: "backwards" }));
    [...root.querySelectorAll(".s1-tile")].forEach((t, i) => K.anim(t, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 400, delay: i * 35, fill: "backwards" }));
  }

  window.Board.register({
    id: "s1", name: "Bento modules", kind: "sleek",
    tagline: "The sections as widgets in a bento grid, sized by what each wants from you now.",
    note: {
      idea: "Apple-widget calm: the feature is a grid of soft tiles. A section's tile is large when it needs you, is running or is under way, medium when it is the suggested next one or out of date, and small when it is done, can't start or isn't needed. The grid packs itself densely, so the large tiles lead and the small ones fill in round them.",
      nonlinear: "Nothing is drawn as a line. A tile's place and size come from its state, so Debug done before Explore, or Review under way while Build still has a unit to answer, sit side by side. A tile that can't start carries a 'needs ← Plan' tag; hovering it lights the supplying tile, clicking it scrolls there and highlights it. A supplying tile says what it unblocks.",
      docs: "Every tile shows its documents as chips along its foot: kind, revision, age, and an 'out of date' flag on the stale document itself. Large tiles also show what they read, found or 'not made yet'. The Ticket has its own Source tile beside the header, with the sections that read it.",
      progress: "The header's segmented ring has one segment per needed section, filled by state (done first), so it reads as an amount with no order in it. Beside it: a count per state, the last three events, and documents made of those expected, units, tasks and the folder's document count.",
      handon: "Every chip (section feet, Reads, the Source tile, the home's Recently made) goes through the shared hand-on menu: hover for the first lines, click or right-click for Open, Open in side panel, Copy path, Side chat about it, Start <the sections that read it> from it, Take to a feature…, Break into user stories….",
      reuses: "sections_of() for each tile (state, missing/supplies, chain, next, running, stale), sectionButtons() for its buttons, attentionStrip() content for the Needs you tile, the dock drawers for the One step away row. The Features ring is the same per-section states /api/features already sends.",
      build: "A new overview() layout and a small packing routine (the tiles are placed by script so the small ones can be reordered to leave no gaps, and gaps left are closed by widening a neighbour). The ring is a small SVG helper. Features cards and the home's hero tile are new CSS over existing data.",
      risk: "Gentle and one-off: tiles settle in and the rings sweep round once on first show (transform and opacity only), tiles lift 2px on hover. The only continuous motion is the running section's orbit dot and the pulse on live dots, a handful of tiny elements; the session timers tick once a second. All of it is off with the Motion switch.",
    },
    render: { overview, features, home },
  });
})();
