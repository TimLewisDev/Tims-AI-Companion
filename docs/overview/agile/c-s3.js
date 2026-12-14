// S3 · Artefacts first: the documents are the page. The Overview is a lineage of the feature's
// documents (what was made from what, read from Kit.INPUTS), with the documents still expected drawn
// as dashed ghosts that say which section makes them and what that section waits for. The sections
// are lenses over the lineage: picking one lights its documents and its inputs and opens a side sheet
// with its state and buttons. Features is a wall of document stacks; the Engineering home leads with
// what was made recently.
"use strict";
(function () {
  const K = window.Kit, el = K.el;

  // The plan's companions ride in a stack beside the Comprehensive Tech Plan rather than as nodes.
  const COMPANIONS = ["Tech Plan", "Tech Proposals", "Challenges", "Future Iterations"];
  // Only a tie-breaker for cards side by side in one generation; the generations come from the inputs.
  const TIE = ["Ticket", "Familiarisation", "Debug Report", "Comprehensive Tech Plan", "Lite Brief", "Task Breakdown", "Task Status", "Review Suggestions", "Merge request"];
  const ABBR = { explore: "Ex", debug: "Db", plan: "Pl", breakdown: "Bd", build: "Bu", review: "Rv", merge: "Mg" };
  // Which section a "needs you" item belongs to, so the banner can point the lens at it.
  const NEED_AT = { decide: "plan", gate: "plan", review: "review", unit: "build", answer: "build", validate: "build", mr: "merge" };

  const lensOf = {}; // feature name -> the lens on screen: a section key, or "all"
  const avg = a => a.reduce((t, v) => t + v, 0) / a.length;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const hush = e => e.stopPropagation(); // a button inside a document card must not open the card's menu
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + "s"}`;

  // The document a section is expected to make, if it has made it (a lite brief stands in for the plan).
  const madeBy = (f, s) => f.docList.find(d => d.doc === K.PRIMARY[s.key] || (s.key === "plan" && d.doc === "Lite Brief")) || null;

  // ---------------------------------------------------------------- the lineage, as data
  function lineage(f) {
    const vis = K.visibleSections(f);
    const hasPlan = f.docList.some(d => d.doc === "Comprehensive Tech Plan");
    const nodes = [], byKind = new Map();
    const add = n => { nodes.push(n); byKind.set(n.kind, n); };
    for (const d of f.docList) {
      if (hasPlan && COMPANIONS.includes(d.doc)) continue;
      add({ kind: d.doc, doc: d, section: d.section || "" });
    }
    // the documents the needed sections are expected to make and haven't yet
    for (const s of vis) {
      if (s.state === "skipped" || !K.PRIMARY[s.key] || madeBy(f, s)) continue;
      add({ kind: K.PRIMARY[s.key], section: s.key, ghost: true, s });
    }
    if (f.merge.state) add({ kind: "Merge request", section: "merge", request: true });
    for (const n of nodes) {
      const reads = n.kind === "Ticket" ? [] : n.request ? ["Review Suggestions"] : (K.INPUTS[n.section] || []);
      n.parents = reads.map(k => byKind.get(k)).filter(p => p && p !== n);
    }
    const depth = (n, seen = 0) => n.depth != null ? n.depth : (n.depth = n.parents.length && seen < 12 ? 1 + Math.max(...n.parents.map(p => depth(p, seen + 1))) : 0);
    nodes.forEach(n => depth(n));
    for (const n of nodes) n.children = nodes.filter(c => c.parents.includes(n));
    return { nodes, stack: hasPlan ? f.docList.filter(d => COMPANIONS.includes(d.doc)) : [] };
  }

  // ---------------------------------------------------------------- cards
  function sessionRow(f, s) {
    const sess = K.session(f, s.key);
    return el("div", { class: "s3-run" }, el("i", { class: "s3-pulse" }),
      el("span", {}, el("b", {}, sess ? (K.MODE_WORDS[sess.mode] || "Working") : "Running"), sess && sess.doing ? " · " + sess.doing : ""),
      el("button", { type: "button", class: "s3-mini primary", onkeydown: hush, onclick: e => { hush(e); K.toast(`Opens the ${s.label} session's tab`); } }, "Open session"));
  }

  function docCard(f, n, pick) {
    const d = n.doc, s = d.section ? K.byKey(f, d.section) : null;
    const writing = s && s.running && madeBy(f, s) === d;
    const card = el("article", { class: "s3-card" + (d.doc === "Ticket" ? " src" : "") + (d.stale ? " stale" : "") + (writing ? " writing" : ""), "aria-label": d.doc },
      el("span", { class: "s3-role" }),
      el("div", { class: "s3-card-top" },
        s ? el("button", { type: "button", class: "s3-by", title: `Look through ${s.label}`, onkeydown: hush, onclick: e => { hush(e); pick(s.key); } }, "by " + s.label)
          : el("span", { class: "s3-by src" }, "Source"),
        el("span", { class: "grow" }),
        el("span", { class: "s3-when" }, d.revision ? el("b", { class: "s3-rev" }, "r" + d.revision) : "", K.ago(d.updated))),
      el("h3", { class: "s3-kind" }, d.doc),
      d.doc === "Ticket" ? el("div", { class: "s3-sub" }, f.title) : "",
      d.stale ? el("div", { class: "s3-flag", title: d.stale }, el("b", {}, "⚠ Out of date"), " ", d.stale) : "",
      writing ? sessionRow(f, s) : "");
    return K.wireDoc(card, f, d);
  }

  // A document not made yet: which section makes it, and what that section waits for.
  function ghostCard(f, n, pick) {
    const s = n.s, st = K.stateOf(s);
    const sup = s.state === "blocked" ? K.byKey(f, s.supplies) : null;
    const acts = K.actions(f, s).filter(a => !a.disabled && a.kind !== "session");
    let go = acts.find(a => a.primary) || acts[0];
    if (go && go.label === "Start") go = Object.assign({}, go, { label: "Start " + s.label });
    return el("article", { class: "s3-card ghost st-" + st, tabindex: "0", "aria-label": `${n.kind}, not made yet`, title: `Look through ${s.label}`,
      onclick: () => pick(s.key), onkeydown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(s.key); } } },
      el("span", { class: "s3-role" }),
      el("div", { class: "s3-card-top" }, el("span", { class: "s3-by" }, "from " + s.label), el("span", { class: "grow" }), el("span", { class: "s3-when" }, "not made yet")),
      el("h3", { class: "s3-kind" }, n.kind),
      s.running ? sessionRow(f, s) : [
        sup ? el("div", { class: "s3-need-line" }, el("span", { class: "s3-g st-" + st }, K.glyph(s)), el("span", {}, s.missing)) : "",
        el("div", { class: "s3-ghost-foot" },
          sup ? el("span", { class: "s3-need" }, el("button", { type: "button", class: "s3-link", title: `Look through ${sup.label}`, onclick: e => { hush(e); pick(sup.key); } }, sup.label), " supplies it")
            : el("span", { class: "s3-need" }, el("span", { class: "s3-g st-" + st }, K.glyph(s)), " ", s.suggested ? "suggested next" : K.word(s)),
          go ? K.button(go, "s3-mini") : "")]);
  }

  function requestCard(f) {
    const m = f.merge;
    return el("article", { class: "s3-card request " + m.state, tabindex: "0", onclick: () => K.toast("Opens the Merge request page"), onkeydown: e => { if (e.key === "Enter") K.toast("Opens the Merge request page"); } },
      el("span", { class: "s3-role" }), el("div", { class: "s3-card-top" }, el("span", { class: "s3-by" }, "by Merge"), el("span", { class: "grow" }), el("span", { class: "s3-when" }, "into " + (m.base || f.base))),
      el("div", { class: "s3-req" }, el("h3", { class: "s3-kind" }, `Merge request !${m.number}`),
        el("span", { class: "s3-stamp" }, m.state === "merged" ? "Merged" : "Open" + (m.open ? ` · ${plural(m.open, "comment")}` : ""))));
  }

  function stackNode(f, docs) {
    return el("div", { class: "s3-stack", "aria-label": "Made with the plan" },
      el("div", { class: "s3-stack-h" }, "made with it", el("span", {}, String(docs.length))),
      el("div", { class: "s3-sheets" }, docs.map(d => K.wireDoc(el("div", { class: "s3-sheet" + (d.stale ? " stale" : "") },
        el("b", {}, d.doc), el("span", {}, d.stale ? "⚠ " : "", K.ago(d.updated))), f, d))));
  }

  // ---------------------------------------------------------------- the lineage, drawn
  function graph(f, model, pick) {
    const wrap = el("div", { class: "s3-canvas" });
    const edgeSvg = K.svg("svg", { class: "s3-edges", "aria-hidden": "true" });
    wrap.append(edgeSvg);
    const cards = new Map();
    for (const n of model.nodes) {
      const c = n.request ? requestCard(f) : n.ghost ? ghostCard(f, n, pick) : docCard(f, n, pick);
      c.classList.add("s3-node");
      cards.set(n, c); wrap.append(c);
    }
    const plan = model.nodes.find(n => n.kind === "Comprehensive Tech Plan" && !n.ghost);
    const stack = plan && model.stack.length ? stackNode(f, model.stack) : null;
    if (stack) { stack.classList.add("s3-node"); wrap.append(stack); }
    let edges = [], pills = [], key = "all", t0 = 0;

    function layout(first) {
      const W = Math.max(460, wrap.clientWidth);
      const CW = W < 700 ? 216 : W < 1000 ? 256 : 290;
      wrap.style.setProperty("--s3-cw", CW + "px");
      const SW = stack ? stack.offsetWidth : 0, GX = 52, GY = 28, PAD = 16, TOP = 22;
      const layers = [];
      for (const n of model.nodes) (layers[n.depth] = layers[n.depth] || []).push(n);
      const pos = new Map();
      let y = TOP;
      layers.forEach(L => {
        if (!L) return;
        for (const n of L) n.want = n.parents.length ? avg(n.parents.map(p => pos.get(p).cx)) : W / 2;
        L.sort((a, b) => a.want - b.want || TIE.indexOf(a.kind) - TIE.indexOf(b.kind));
        const extra = n => (n === plan && stack ? SW + 22 : 0);
        const total = L.reduce((t, n) => t + CW + extra(n), 0) + GX * (L.length - 1);
        let x = L.length === 1 ? L[0].want - CW / 2 : avg(L.map(n => n.want)) - (total - extra(L[L.length - 1])) / 2;
        x = clamp(x, PAD, W - PAD - total);
        const xs = L.map(n => { const at = x; x += CW + extra(n) + GX; return at; });
        // links that fan sideways get a little more room, so they curve rather than lie flat
        const fan = Math.max(0, ...L.flatMap((n, i) => n.parents.filter(p => p.depth === n.depth - 1).map(p => Math.abs(xs[i] + CW / 2 - pos.get(p).cx))));
        if (y > TOP && fan > 40) y += 16;
        let h = 0;
        L.forEach((n, i) => {
          const c = cards.get(n), ch = c.offsetHeight, cx0 = xs[i];
          pos.set(n, { x: cx0, y, w: CW, h: ch, cx: cx0 + CW / 2 });
          c.style.left = cx0 + "px"; c.style.top = y + "px";
          h = Math.max(h, ch);
          if (n === plan && stack) {
            const sh = stack.offsetHeight;
            // the stack's label sits in the gap above, so its first sheet lines up with the plan
            const lift = stack.firstChild.offsetHeight;
            stack.style.left = (cx0 + CW + 22) + "px"; stack.style.top = (y - lift) + "px";
            pos.set(stack, { x: cx0 + CW + 22, y: y - lift, w: SW, h: sh });
            h = Math.max(h, sh - lift);
          }
        });
        y += h + GY;
      });
      const H = y - GY + TOP;
      wrap.style.height = H + "px";
      edgeSvg.setAttribute("width", W); edgeSvg.setAttribute("height", H); edgeSvg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      edgeSvg.replaceChildren();
      for (const p of pills) p.remove();
      edges = []; pills = [];

      const g = K.svg("g", {}, edgeSvg);

      const boxes = [...pos.entries()];
      for (const c of model.nodes) {
        const cp = pos.get(c);
        const ps = c.parents.slice().sort((a, b) => pos.get(a).cx - pos.get(b).cx);
        const straight = ps.filter(p => !routed(p, c));
        ps.forEach(p => {
          const pp = pos.get(p);
          const ghost = c.ghost || p.ghost;
          const stale = !!(c.doc && c.doc.stale);
          let d, ex, ey, mx, my;
          if (routed(p, c)) {
            // a "made from" link that skips a generation runs down the margin, clear of the cards between
            const between = boxes.filter(([n, b]) => n.depth > p.depth && n.depth < c.depth).map(([, b]) => b);
            let xw = Math.min(pp.x, cp.x, ...between.map(b => b.x)) - 24, side = -1;
            if (xw < 8) { xw = Math.max(pp.x + pp.w, cp.x + cp.w, ...between.map(b => b.x + b.w)) + 24; side = 1; }
            const x0 = side < 0 ? pp.x : pp.x + pp.w, x1 = side < 0 ? cp.x : cp.x + cp.w, r = 10 * side * -1;
            const y0 = pp.y + Math.min(pp.h / 2, 30), y1 = cp.y + Math.min(cp.h / 2, 30);
            d = `M ${x0} ${y0} H ${xw + r} Q ${xw} ${y0} ${xw} ${y0 + 10} V ${y1 - 10} Q ${xw} ${y1} ${xw + r} ${y1} H ${x1}`;
            ex = x1; ey = y1; mx = xw; my = (y0 + y1) / 2;
          } else {
            const i = straight.indexOf(p), k = straight.length;
            const kids = p.children.filter(ch => !routed(p, ch)).sort((a, b) => pos.get(a).cx - pos.get(b).cx);
            const j = kids.indexOf(c), m = kids.length;
            const x0 = pp.cx + (j - (m - 1) / 2) * 16, y0 = pp.y + pp.h;
            const x1 = cp.cx + (i - (k - 1) / 2) * 16, y1 = cp.y;
            const dy = (y1 - y0) / 2;
            d = `M ${x0} ${y0} C ${x0} ${y0 + dy} ${x1} ${y1 - dy} ${x1} ${y1}`;
            ex = x1; ey = y1; mx = (x0 + x1) / 2; my = (y0 + y1) / 2;
          }
          const path = K.svg("path", { d, class: "s3-e" + (ghost ? " ghost" : "") + (stale ? " stale" : "") }, g);
          const dot = K.svg("circle", { cx: ex, cy: ey, r: 2.6, class: "s3-end" + (ghost ? " ghost" : "") + (stale ? " stale" : "") }, g);
          edges.push({ p, c, path, dot });
          // the revision a document read, on the link it read through
          if (stale && !routed(p, c) && p === straight[straight.length - 1]) {
            const txt = c.kind === "Task Breakdown" && f.bdRead && f.planRev ? `read r${f.bdRead} · plan now r${f.planRev}` : "read before the branch moved";
            const pill = el("span", { class: "s3-pill", title: c.doc.stale }, "⚠ " + txt);
            pill.style.left = mx + "px"; pill.style.top = my + "px";
            wrap.append(pill); pills.push(pill); pill.edge = edges[edges.length - 1];
          }
        });
      }
      if (stack && plan) {
        const a = pos.get(plan), b = pos.get(stack), yy = a.y + 14;
        const path = K.svg("path", { d: `M ${a.x + a.w} ${yy} H ${b.x}`, class: "s3-e sib" }, g);
        path.classList.add("from-left");
        edges.push({ p: plan, c: plan, path, sib: true });
      }
      highlight(key);
      // generation by generation: a card settles, then its "made from" links grow down out of it.
      // A relayout soon after the first (the window settling) redraws the links, so it picks up their timing.
      const STEP = 170, since = first ? 0 : performance.now() - t0;
      if (first) t0 = performance.now();
      if (!first && since < 2600) for (const e of edges) {
        const at = e.p.depth * STEP + (e.sib ? 260 : 150) - since, dur = 340 + Math.max(0, e.c.depth - e.p.depth - 1) * 160;
        if (at + dur <= 0) continue;
        K.anim(e.path, [{ transform: "scaleY(0)", opacity: 0 }, { transform: "scaleY(1)", opacity: 1 }], { duration: dur, delay: Math.max(0, at), easing: "cubic-bezier(.5,0,.3,1)", fill: "backwards" });
        if (e.dot) K.anim(e.dot, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: Math.max(0, at + 300), fill: "backwards" });
      }
      if (first) {
        for (const [n, c] of cards) K.anim(c, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: n.depth * STEP, fill: "backwards" });
        if (stack) K.anim(stack, [{ opacity: 0, transform: "translateX(-8px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: plan.depth * STEP + 220, fill: "backwards" });
        for (const e of edges) {
          const at = e.p.depth * STEP + (e.sib ? 260 : 150);
          K.anim(e.path, [{ transform: "scaleY(0)", opacity: 0 }, { transform: "scaleY(1)", opacity: 1 }], { duration: 340 + Math.max(0, e.c.depth - e.p.depth - 1) * 160, delay: at, easing: "cubic-bezier(.5,0,.3,1)", fill: "backwards" });
          if (e.dot) K.anim(e.dot, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: at + 300, fill: "backwards" });
        }
        for (const p of pills) K.anim(p, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: p.edge.p.depth * STEP + 480, fill: "backwards" });
      }

      // a link needs routing round the margin when it skips a generation and a straight line would cross a card
      function routed(p, c) {
        if (c.depth - p.depth < 2) return false;
        const a = pos.get(p), b = pos.get(c);
        return boxes.some(([n, bx]) => {
          if (!(n.depth > p.depth && n.depth < c.depth) || !bx.h) return false;
          const t = (bx.y + bx.h / 2 - (a.y + a.h)) / Math.max(1, b.y - (a.y + a.h));
          const lx = a.cx + (b.cx - a.cx) * t;
          return lx > bx.x - 10 && lx < bx.x + bx.w + 10;
        });
      }
    }

    // a lens lights what its section made and what it reads, and dims the rest
    function highlight(k) {
      key = k;
      const all = k === "all", reads = all ? [] : K.INPUTS[k] || [];
      const role = n => all ? "" : n.section === k ? "made" : reads.includes(n.kind) ? "read" : "dim";
      for (const [n, c] of cards) {
        const r = role(n);
        c.classList.toggle("is-made", r === "made"); c.classList.toggle("is-read", r === "read"); c.classList.toggle("is-dim", r === "dim");
        const tag = c.querySelector(".s3-role");
        if (tag && r !== "dim") tag.textContent = r === "made" ? (n.ghost ? "expected here" : "made here") : r === "read" ? "it reads this" : "";
      }
      if (stack) { stack.classList.toggle("is-made", !all && k === "plan"); stack.classList.toggle("is-dim", !all && k !== "plan"); }
      for (const e of edges) {
        const lit = !all && (e.sib ? k === "plan" : e.c.section === k);
        const out = !all && !e.sib && e.p.section === k;
        for (const n of [e.path, e.dot]) if (n) { n.classList.toggle("hi", lit); n.classList.toggle("dim", !all && !lit && !out); }
      }
      for (const p of pills) p.classList.toggle("is-dim", p.edge.path.classList.contains("dim"));
    }

    return { wrap, layout, highlight };
  }

  // ---------------------------------------------------------------- the side sheet
  function sectionSheet(f, s, pick) {
    const st = K.stateOf(s);
    const sess = K.session(f, s.key);
    const out = el("aside", { class: "s3-sheetcard", "aria-label": s.label },
      el("div", { class: "s3-sh-head" },
        el("span", { class: "s3-g big st-" + st }, K.glyph(s)),
        el("div", {}, el("h2", {}, s.label), el("div", { class: "s3-word st-" + st }, K.word(s), s.why ? el("span", { class: "s3-dim" }, " · " + s.why) : "")),
        el("span", { class: "grow" }),
        el("button", { type: "button", class: "s3-x", title: "Back to all documents", "aria-label": "Close the lens", onclick: () => pick("all") }, "×")),
      el("label", { class: "s3-switch", title: s.lockedWhy || "Whether this feature needs the section" },
        el("input", { type: "checkbox", role: "switch", checked: s.state !== "skipped", disabled: !!s.lockedWhy,
          onchange: e => K.toast(`${s.label} marked ${e.target.checked ? "needed" : "not needed"} (stages.sh, through /api/stages)`) }),
        el("span", { class: "s3-track" }, el("i")), el("span", {}, "Needed for this feature"), s.suggested ? el("em", { class: "s3-sugg" }, "suggested next") : ""));

    if (s.running) out.append(el("div", { class: "s3-sh-live" },
      el("div", { class: "s3-run-h" }, el("i", { class: "s3-pulse" }), el("b", {}, sess ? K.MODE_WORDS[sess.mode] || "Working" : "Running"),
        sess && sess.since ? el("span", { class: "s3-dim" }, ` for ${sess.since}s`) : ""),
      sess && sess.doing ? el("div", { class: "s3-mono" }, sess.doing) : "",
      sess && (sess.agents || []).length ? el("div", { class: "s3-chips" }, sess.agents.map(a => el("span", { class: "s3-chip" }, a))) : "",
      el("button", { type: "button", class: "primary", onclick: () => K.toast(`Opens the ${s.label} session's tab`) }, "Open session")));

    if (s.state === "blocked") {
      const sup = K.byKey(f, s.supplies);
      out.append(el("div", { class: "s3-sh-wait" }, el("h4", {}, "What it needs"), el("p", {}, s.missing),
        sup ? el("p", { class: "s3-dim" }, "Supplied by ", el("button", { type: "button", class: "s3-link", onclick: () => pick(sup.key) }, sup.label), ` (${K.word(sup).toLowerCase()})`) : ""));
    }

    out.append(el("h4", {}, "Do"), K.actionsNode(f, s, "kit-acts s3-acts"));

    for (const x of s.stale || []) out.append(el("div", { class: "s3-sh-stale" }, el("b", {}, "⚠ Possibly out of date"), el("span", {}, x.reason),
      x.units.length ? el("span", { class: "s3-dim" }, "May affect " + x.units.join(", ")) : ""));

    if (s.key === "plan" && s.stages) out.append(el("h4", {}, "Inside the plan"), el("ol", { class: "s3-steps" }, s.stages.map(r =>
      el("li", { class: /done/i.test(r.status) ? "done" : /progress/i.test(r.status) ? "now" : "" }, el("i"), r.stage, r.status ? el("span", {}, r.status) : ""))));
    if (s.key === "review" && f.review.total) {
      const ph = ["Review", "Decide", "Apply", "Commit", "Merge"], at = { review: 0, decide: 1, apply: 2, commit: 3, merge: 4 }[f.review.phase] || 0;
      out.append(el("h4", {}, "Review's phases", el("span", {}, `decided ${f.review.decided} of ${f.review.total}`)),
        el("ol", { class: "s3-steps row" }, ph.map((p, i) => el("li", { class: i < at || s.state === "done" ? "done" : i === at ? "now" : "" }, el("i"), p))));
    }
    if (s.key === "build" && f.unitList.length) out.append(el("h4", {}, "Work units", el("span", {}, `${f.units.done} of ${f.units.total} · ${f.tasks.done}/${f.tasks.total} tasks`)),
      el("ul", { class: "s3-units" }, f.unitList.map(u => el("li", { class: u.status.toLowerCase().replace(/\s+/g, "") }, el("b", {}, u.id), el("span", {}, u.outcome), el("em", {}, u.status)))));
    if (s.key === "merge" && f.merge.state) out.append(el("h4", {}, "The request"), el("p", { class: "s3-p" }, `!${f.merge.number} · ${f.merge.state} · into ${f.merge.base}`));

    const ins = K.inputsOf(f, s.key);
    if (ins.length) out.append(el("h4", {}, "Reads"), el("div", { class: "s3-minis" }, ins.map(x => x.doc ? mini(f, x.doc) : el("div", { class: "s3-mini-doc ghost" }, el("b", {}, x.kind), el("span", {}, "not made yet")))));
    const made = s.docs;
    out.append(el("h4", {}, "Made", made.length ? el("span", {}, String(made.length)) : ""),
      made.length ? el("div", { class: "s3-minis" }, made.map(d => mini(f, d)))
        : el("p", { class: "s3-dim s3-p" }, K.PRIMARY[s.key] ? `Expected: ${K.PRIMARY[s.key]}, not made yet.` : "Makes no document: its result is the merge request."));
    return out;
  }

  function sessionLine(f, s) {
    const sess = K.session(f, s.key);
    return sess ? el("div", { class: "s3-sessline" }, `${K.MODE_WORDS[sess.mode] || "Working"} · ${sess.doing || ""}${sess.since ? ` · for ${sess.since}s` : ""}`) : "";
  }

  const mini = (f, d) => K.wireDoc(el("div", { class: "s3-mini-doc" + (d.stale ? " stale" : "") }, el("b", {}, d.doc),
    el("span", {}, [d.revision ? "r" + d.revision : "", K.ago(d.updated)].filter(Boolean).join(" · "), d.stale ? el("em", {}, " ⚠ out of date") : "")), f, d);

  function allSheet(f, pick) {
    const ticket = f.docList.find(d => d.doc === "Ticket");
    const users = K.CONSUMERS.Ticket.map(k => K.byKey(f, k)).filter(s => s && !(s.key === "debug" && s.state === "todo"));
    const running = K.visibleSections(f).filter(s => s.running);
    const next = f.merge.state === "merged" ? null : K.visibleSections(f).find(s => s.suggested && !s.running) || null;
    return el("aside", { class: "s3-sheetcard all", "aria-label": "All documents" },
      el("div", { class: "s3-sh-head" }, el("span", { class: "s3-g big src" }, "◇"),
        el("div", {}, el("h2", {}, "All documents"), el("div", { class: "s3-word" }, "Pick a section above to look through it"))),
      running.map(s => el("div", { class: "s3-sh-live" }, el("div", { class: "s3-run-h" }, el("i", { class: "s3-pulse" }), el("b", {}, s.label + " is running"),
        el("button", { type: "button", class: "s3-link", onclick: () => pick(s.key) }, "look through it")), sessionLine(f, s),
        el("button", { type: "button", class: "primary", onclick: () => K.toast(`Opens the ${s.label} session's tab`) }, "Open session"))),
      next ? el("div", { class: "s3-next" }, el("h4", {}, "Suggested next"),
        el("div", { class: "s3-next-h" }, el("span", { class: "s3-g st-" + K.stateOf(next) }, K.glyph(next)), el("b", {}, next.label), el("span", { class: "s3-dim" }, K.word(next)),
          el("span", { class: "grow" }), el("button", { type: "button", class: "s3-link", onclick: () => pick(next.key) }, "look through it")),
        K.actionsNode(f, next, "kit-acts s3-acts")) : "",
      ticket ? [el("h4", {}, "The ask"), el("blockquote", { class: "s3-quote" }, f.ask), el("h4", {}, "Done when"), el("p", { class: "s3-p" }, f.done),
        el("h4", {}, "The ticket is read by"), el("div", { class: "s3-chips" }, users.map(s => el("button", { type: "button", class: "s3-chip st-" + K.stateOf(s), onclick: () => pick(s.key) }, K.glyph(s), " ", s.label)))] : "",
      el("h4", {}, "Reading the lineage"),
      el("ul", { class: "s3-legend" },
        el("li", {}, el("i", { class: "lg-doc" }), "a document; a line means \u201cmade from\u201d"),
        el("li", {}, el("i", { class: "lg-ghost" }), "expected, not made yet"),
        el("li", {}, el("i", { class: "lg-stale" }), "out of date: what it read moved on"),
        el("li", {}, el("i", { class: "lg-run" }), "being written now")));
  }

  // ---------------------------------------------------------------- the drawers: a slim footer of tabs
  function footer(f) {
    const dr = K.drawers(f);
    let open = null;
    const panel = el("div", { class: "s3-drawer", role: "tabpanel" });
    panel.hidden = true;
    const tabs = el("div", { class: "s3-tabs", role: "tablist" }, dr.map(d => el("button", { type: "button", role: "tab", "data-k": d.key, onclick: () => show(d.key) }, d.label)));
    function show(k) {
      open = open === k ? null : k;
      for (const b of tabs.children) { b.classList.toggle("on", b.dataset.k === open); b.setAttribute("aria-selected", b.dataset.k === open ? "true" : "false"); }
      const d = dr.find(x => x.key === open);
      panel.hidden = !d;
      if (!d) return;
      panel.replaceChildren(el("div", { class: "s3-drawer-h" }, el("b", {}, d.label), el("button", { type: "button", class: "s3-x", "aria-label": "Close", onclick: () => show(open) }, "×")), d.node);
      K.anim(panel, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 240 });
    }
    const node = el("footer", { class: "s3-foot" }, panel, el("div", { class: "s3-foot-bar" }, el("span", { class: "s3-foot-k" }, "Also"), tabs, el("span", { class: "grow" }), el("code", { class: "s3-branch" }, f.branch)));
    return { node, show };
  }

  // ---------------------------------------------------------------- the Overview
  function overview(host, ctx) {
    const f = ctx.f, P = K.progress(f), vis = K.visibleSections(f);
    if (!lensOf[f.name]) lensOf[f.name] = "all";
    const foot = footer(f);
    const root = el("div", { class: "s3" });
    const body = el("div", { class: "s3-body" });

    // masthead: the feature, then progress counted in documents (no order in it)
    const merged = f.merge.state === "merged";
    const expected = vis.filter(s => s.state !== "skipped" && K.PRIMARY[s.key]);
    const ticks = expected.map(s => ({ s, d: madeBy(f, s) })).sort((a, b) => (b.d ? 1 : 0) - (a.d ? 1 : 0));
    const last = P.history[0];
    body.append(el("header", { class: "s3-mast" },
      el("div", { class: "s3-mast-t" },
        el("div", { class: "s3-kicker" }, el("span", { class: "s3-id" }, f.name),
          merged ? el("span", { class: "s3-chip ok" }, "Merged !" + f.merge.number) : "",
          f.live ? el("span", { class: "s3-chip live" }, el("i", { class: "s3-pulse" }), "Live · " + (K.byKey(f, f.live.section) || {}).label) : "",
          el("span", { class: "s3-dim" }, "updated " + K.ago(f.updated)),
          ["Stages", "Refresh", "Archive"].map(b => el("button", { type: "button", class: "s3-ghostbtn", onclick: () => K.toast(b === "Stages" ? "Opens the stages menu (stages.js)" : b === "Archive" ? "Archive or delete (archive.js)" : "Reads the feature again") }, b))),
        el("h1", { class: "s3-title" }, f.title)),
      el("div", { class: "s3-ledger" },
        el("div", { class: "s3-fig main", title: "Documents made of those the needed sections are expected to make" },
          el("b", {}, String(P.made), el("small", {}, "/" + P.expected)), el("span", {}, "documents made of those expected"),
          el("span", { class: "s3-ticks" }, ticks.map(t => el("i", { class: t.d ? "made" : "", title: `${t.d ? t.d.doc : K.PRIMARY[t.s.key]}: ${t.d ? "made" : "not made yet"} (${t.s.label})` })))),
        el("div", { class: "s3-fig" }, el("b", {}, String(P.done), el("small", {}, "/" + P.needed)), el("span", {}, "needed sections done")),
        f.units.total ? el("div", { class: "s3-fig" }, el("b", {}, String(f.units.done), el("small", {}, "/" + f.units.total)), el("span", {}, "work units")) : "",
        f.tasks.total ? el("div", { class: "s3-fig" }, el("b", {}, String(f.tasks.done), el("small", {}, "/" + f.tasks.total)), el("span", {}, "tasks")) : "",
        last ? el("button", { type: "button", class: "s3-fig hist", title: "Open the timeline", onclick: () => foot.show("timeline") },
          el("span", { class: "s3-hist-k" }, "Latest · " + plural(P.history.length, "event")), el("span", { class: "s3-hist-t" }, last.text), el("span", { class: "s3-dim" }, K.ago(last.ago))) : "")));

    // needs you: one quiet banner
    const needs = K.needsYou(f);
    const pickRef = { fn: () => {} };
    if (needs.length) body.append(el("section", { class: "s3-needs", "aria-label": "Needs you" },
      el("span", { class: "s3-needs-k" }, "Needs you", el("b", {}, String(needs.length))),
      el("div", { class: "s3-needs-list" }, needs.map(it => {
        const at = K.byKey(f, NEED_AT[it.kind]);
        return el("div", { class: "s3-need k-" + it.kind },
          el("span", { class: "s3-need-t", title: it.text + (it.why ? ` (${it.why})` : "") }, it.text, it.why ? el("span", { class: "s3-dim" }, ` (${it.why})`) : ""),
          at ? el("button", { type: "button", class: "s3-link", title: `Look through ${at.label}`, onclick: () => pickRef.fn(at.key) }, "in " + at.label) : "",
          el("span", { class: "kit-need-acts" }, it.actions.map(a => K.button(a, "s3-mini"))));
      }))));

    // the lenses
    const lenses = el("div", { class: "s3-lenses", role: "tablist", "aria-label": "Look through a section" },
      el("button", { type: "button", role: "tab", class: "s3-lens all", "data-k": "all", onclick: () => pick("all") },
        el("span", { class: "s3-g src" }, "◇"), el("span", { class: "s3-lens-t" }, el("b", {}, "All documents"), el("small", {}, plural(f.docList.length, "made", "made")))),
      vis.map(s => {
        const st = K.stateOf(s);
        return el("button", { type: "button", role: "tab", class: "s3-lens st-" + st, "data-k": s.key, title: `${s.label}: ${K.word(s)}`, onclick: () => pick(lensOf[f.name] === s.key ? "all" : s.key) },
          el("span", { class: "s3-g st-" + st }, K.glyph(s)),
          el("span", { class: "s3-lens-t" }, el("b", {}, s.label, (s.stale || []).length ? el("em", { class: "warn" }, " ⚠") : "", s.suggested ? el("em", {}, " · next") : ""), el("small", {}, K.word(s))));
      }));

    const model = lineage(f);
    const sheetCol = el("div", { class: "s3-sheetcol" });
    const g = graph(f, model, k => pick(k));
    body.append(lenses, el("div", { class: "s3-main" }, el("div", { class: "s3-desk" }, g.wrap), sheetCol));
    root.append(body, foot.node);
    host.append(root);

    function pick(k, quiet) {
      lensOf[f.name] = k;
      for (const b of lenses.children) { const on = b.dataset.k === k; b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false"); }
      g.highlight(k);
      sheetCol.replaceChildren(k === "all" ? allSheet(f, pick) : sectionSheet(f, K.byKey(f, k), pick));
      if (!quiet) K.anim(sheetCol.firstChild, [{ opacity: 0, transform: "translateX(12px)" }, { opacity: 1, transform: "none" }], { duration: 280 });
    }
    pickRef.fn = k => pick(k);
    g.layout(true);
    pick(lensOf[f.name], true);
    let raf = 0;
    const onResize = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => g.layout(false)); };
    window.addEventListener("resize", onResize);
    return () => { window.removeEventListener("resize", onResize); cancelAnimationFrame(raf); };
  }

  // ---------------------------------------------------------------- Features: a wall of document stacks
  function features(host, ctx) {
    const root = el("div", { class: "s3 s3-page" });
    const all = ctx.features;
    const live = all.filter(f => f.live), needing = all.filter(f => K.needsYou(f).length);
    root.append(el("header", { class: "s3-pagehead" },
      el("div", {}, el("div", { class: "s3-kicker" }, el("span", { class: "s3-id" }, "C:/work/demo")), el("h1", { class: "s3-title" }, "Features")),
      el("div", { class: "s3-ledger" },
        el("div", { class: "s3-fig" }, el("b", {}, String(all.length)), el("span", {}, "features")),
        el("div", { class: "s3-fig" }, el("b", {}, String(live.length)), el("span", {}, "sessions live")),
        el("div", { class: "s3-fig" }, el("b", {}, String(needing.length)), el("span", {}, "need you")),
        el("div", { class: "s3-fig" }, el("b", {}, String(all.reduce((t, f) => t + f.docList.length, 0))), el("span", {}, "documents"))),
      el("button", { type: "button", class: "primary", onclick: () => K.toast("Opens the New feature form") }, "New feature…")));

    const grid = el("div", { class: "s3-fgrid" }, all.map(f => featureCard(f, ctx)));
    root.append(grid,
      el("section", { class: "s3-archive" }, el("h4", {}, "Archived", el("span", {}, String(ctx.archived.length))),
        el("div", { class: "s3-spines" }, ctx.archived.map(a => el("button", { type: "button", class: "s3-spine", onclick: () => K.toast(`Opens archived ${a.name}, or brings it back`) },
          el("b", {}, a.name), el("span", {}, a.title), el("em", {}, K.ago(a.updated)))))));
    host.append(root);
    [...grid.children].forEach((c, i) => K.anim(c, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 380, delay: i * 45, fill: "backwards" }));
  }

  function featureCard(f) {
    const n = K.needsYou(f).length, P = K.progress(f);
    const docs = f.docList.slice().sort((a, b) => a.updated - b.updated);
    const newest = docs[0], stale = docs.filter(d => d.stale).length;
    const sheets = Math.min(5, docs.length);
    const open = () => K.openFeature(f);
    return el("article", { class: "s3-fcard" + (f.live ? " live" : "") + (f.merge.state === "merged" ? " merged" : ""), tabindex: "0", onclick: open, onkeydown: e => { if (e.key === "Enter") open(); } },
      el("div", { class: "s3-fc-top" },
        el("span", { class: "s3-id" }, f.name),
        f.live ? el("span", { class: "s3-chip live" }, el("i", { class: "s3-pulse" }), `${K.MODE_WORDS[f.live.mode] || "Working"} · ${(K.byKey(f, f.live.section) || {}).label}`) : "",
        f.merge.state === "merged" ? el("span", { class: "s3-chip ok" }, "Merged !" + f.merge.number) : f.merge.state === "opened" ? el("span", { class: "s3-chip" }, "Request !" + f.merge.number) : "",
        el("span", { class: "grow" }),
        n ? el("span", { class: "s3-chip warn", title: K.needsYou(f).map(x => x.text).join("\n") }, `${n} need${n === 1 ? "s" : ""} you`) : ""),
      el("h3", { class: "s3-fc-title" }, f.title),
      el("div", { class: "s3-fc-mid" },
        el("div", { class: "s3-pile", title: plural(docs.length, "document") },
          Array.from({ length: sheets }, (_, i) => el("i", { class: "p" + (sheets - 1 - i) })),
          el("b", {}, String(docs.length))),
        el("div", { class: "s3-fc-new" },
          el("small", {}, "Newest"),
          newest ? K.wireDoc(el("span", { class: "s3-fc-doc" }, el("b", {}, newest.doc), el("span", {}, K.ago(newest.updated))), f, newest) : "",
          el("span", { class: "s3-dim" }, `${P.made} of ${P.expected} expected made`, stale ? el("em", { class: "warn" }, ` · ⚠ ${stale} out of date`) : ""))),
      el("div", { class: "s3-fc-secs" }, f.sections.map(s => {
        const hide = s.key === "debug" && s.state === "todo", st = K.stateOf(s);
        return el("span", { class: "s3-fc-sec st-" + (hide ? "none" : st), title: hide ? "Debug: not begun" : `${s.label}: ${K.word(s)}` },
          el("i", {}, hide ? "·" : K.glyph(s)), el("small", {}, ABBR[s.key]));
      }), el("span", { class: "grow" }), el("span", { class: "s3-dim" }, K.ago(f.updated))));
  }

  // ---------------------------------------------------------------- the Engineering home
  function home(host, ctx) {
    const root = el("div", { class: "s3 s3-page s3-home" });
    let effort = ctx.home.intake.effort || "Medium";
    const seg = el("span", { class: "s3-effort", role: "radiogroup", "aria-label": "Effort" });
    const paint = () => seg.replaceChildren(...["Low", "Medium", "High"].map(e => el("button", { type: "button", role: "radio", "aria-checked": e === effort ? "true" : "false", class: e === effort ? "on" : "", onclick: () => { effort = e; paint(); } }, e)));
    paint();
    const box = el("textarea", { class: "s3-intake-in", rows: "1", placeholder: ctx.home.intake.placeholder, "aria-label": "Type a task" });
    root.append(el("section", { class: "s3-intake" },
      el("label", { class: "s3-intake-k" }, "A new task"),
      el("div", { class: "s3-intake-row" }, box,
        el("div", { class: "s3-intake-foot" }, el("span", { class: "s3-dim" }, "Effort"), seg,
          el("button", { type: "button", class: "primary", onclick: () => K.toast(`Sends the task to Tatty at ${effort} effort; he asks what he needs (intake)`) }, "Go")))));

    const recent = ctx.features.flatMap(f => f.docList.map(d => ({ f, d }))).sort((a, b) => a.d.updated - b.d.updated).slice(0, 12);
    const grid = el("div", { class: "s3-rgrid" }, recent.map(({ f, d }) => K.wireDoc(el("article", { class: "s3-rdoc" + (d.stale ? " stale" : "") },
      el("div", { class: "s3-card-top" }, el("span", { class: "s3-id" }, f.name), el("span", { class: "s3-when" }, d.revision ? el("b", { class: "s3-rev" }, "r" + d.revision) : "", K.ago(d.updated))),
      el("h3", { class: "s3-kind" }, d.doc),
      el("div", { class: "s3-sub" }, f.title),
      d.stale ? el("div", { class: "s3-flag", title: d.stale }, el("b", {}, "⚠ Out of date"), " ", d.stale) : ""), f, d)));

    const needCol = el("section", { class: "s3-side" }, el("h4", {}, "Needs you", el("span", {}, String(ctx.features.reduce((t, f) => t + K.needsYou(f).length, 0)))),
      ctx.features.filter(f => K.needsYou(f).length).map(f => el("div", { class: "s3-side-f" },
        el("button", { type: "button", class: "s3-side-fh", onclick: () => K.openFeature(f) }, el("b", {}, f.name), el("span", {}, f.title)),
        K.needsYou(f).map(it => el("div", { class: "s3-side-i" }, el("span", { title: it.text }, it.text), K.button(it.actions[0], "s3-mini"))))));
    const runCol = el("section", { class: "s3-side" }, el("h4", {}, "Running now", el("span", {}, String(ctx.features.filter(f => f.live).length))),
      ctx.features.filter(f => f.live).map(f => el("div", { class: "s3-side-run" }, el("i", { class: "s3-pulse" }),
        el("div", {}, el("b", {}, f.live.name), el("span", { class: "s3-dim" }, `${K.MODE_WORDS[f.live.mode] || "Working"} · ${f.live.doing || ""}`)),
        el("button", { type: "button", class: "s3-mini", onclick: () => K.toast("Opens the session's tab") }, "Open session"))));

    root.append(el("div", { class: "s3-homegrid" },
      el("section", { class: "s3-recent" }, el("div", { class: "s3-sechead" }, el("h2", {}, "Recently made"), el("span", { class: "s3-dim" }, "documents across your features, newest first")), grid),
      el("div", { class: "s3-sidecol" }, runCol, needCol)),
      el("nav", { class: "s3-tiles", "aria-label": "Go to" }, ctx.home.tiles.map(t => el("button", { type: "button", class: "s3-tile", onclick: () => t.label === "Features" ? K.go("features") : K.toast("Opens " + t.label) },
        K.icon(t.icon), el("b", {}, t.label), el("span", {}, t.blurb)))));
    host.append(root);
    [...grid.children].forEach((c, i) => K.anim(c, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 360, delay: 60 + i * 40, fill: "backwards" }));
  }

  window.Board.register({
    id: "s3", name: "Artefacts first", kind: "sleek",
    tagline: "The documents are the page: a lineage of what was made from what, with the sections as lenses over it.",
    note: {
      idea: "A feature is the documents it has made. The Overview draws them as paper cards in a lineage: each line means 'made from', read from what each section reads (Ticket → Familiarisation and Debug Report → Comprehensive Tech Plan with its companions stacked beside it → Task Breakdown → Task Status → Review Suggestions → the merge request). Documents a needed section is still expected to make sit in the lineage as dashed ghosts.",
      nonlinear: "Nothing on the page is a step. The lineage is a graph of inputs: a generation is how far a document is from the ticket, so Debug and Familiarisation sit side by side, the ticket's own link into the plan runs down the margin, and a lite brief simply takes the plan's place. The sections are lenses in a row above: picking one lights what it made and what it reads and opens a side sheet with its state, Needed switch, buttons, session, out-of-date reasons, the plan's stages or the review's phases, and for one that can't start, what it needs and which section supplies it (the ghost cards say the same in the lineage).",
      docs: "Every card is a document: its kind, the section that made it, revision and age, and an out-of-date flag on the document itself; the link it read through carries the revision it read (read r2 · plan now r3). The Ticket heads the lineage as the source. The plan's Tech Plan, Proposals, Challenges and Future Iterations are a stack beside it.",
      progress: "Counted in documents: made against those the needed sections are expected to make, with a tick per expected document (made first, so no order), then needed sections done, work units, tasks, and the latest of the history (which opens the timeline).",
      handon: "Every document card, companion sheet, mini row in the side sheet, the Features page's newest document and the home's recent documents open the shared hand-on menu, with only today's targets.",
      reuses: "All from sections_of() and /api/feature: docList with revisions and stale reasons, each section's inputs (the Start panels' reads), sectionButtons(), attentionStrip() as the banner and the dock drawers as the footer tabs.",
      build: "A layout pass the app doesn't have: generations from the inputs table, cards placed by the average of their parents, and the links drawn in one SVG behind them. The rest is today's data and buttons. The Features wall and the home's Recently made need nothing new from the server.",
      risk: "On load the cards rise in generation by generation and each 'made from' link grows down out of its parent (a scaleY on the path, with opacity); a lens change cross-fades opacity on the cards and links. Only the running dot pulses, and nothing ticks, so Remote Desktop has almost nothing to repaint.",
    },
    render: { overview, features, home },
  });
})();
