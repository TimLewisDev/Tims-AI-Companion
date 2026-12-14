// B2 · Signal flow: the feature as a patch of modules on a blueprint sheet. Each section is a node
// with input sockets (the documents it reads) and output jacks (the documents it makes); a wire runs
// from a jack to every socket that reads it. The layout comes from what reads what (Kit.INPUTS /
// Kit.CONSUMERS), not from an order: a lit wire is a document that exists, an unlit one is waiting,
// an amber flickering one is out of date, a skipped module is bypassed. A running session sends
// packets along its module's wires. Features is a wall of small boards; the Engineering home a patch bay.
"use strict";
(function () {
  const K = window.Kit, el = K.el, S = K.svg;

  // which section makes each kind of document ("ticket" is the feature's source)
  const MAKER = {
    "Ticket": "ticket", "Familiarisation": "explore", "Debug Report": "debug",
    "Comprehensive Tech Plan": "plan", "Tech Plan": "plan", "Tech Proposals": "plan", "Challenges": "plan",
    "Future Iterations": "plan", "Lite Brief": "plan", "Task Breakdown": "breakdown", "Task Status": "build",
    "Review Suggestions": "review",
  };
  // the sheet has two bands: what shapes the work (top) and what builds and lands it (bottom)
  const BAND = { ticket: 1, explore: 1, debug: 1, plan: 1, breakdown: 1, build: 2, review: 2, merge: 2 };
  const OUT_ORDER = ["Comprehensive Tech Plan", "Lite Brief", "Tech Plan", "Tech Proposals", "Challenges", "Future Iterations"];
  // the section a "needs you" item belongs to, so a lamp can point at its module
  const NEED_AT = { decide: "plan", gate: "plan", validate: "build", review: "review", unit: "build", answer: "build", mr: "merge" };
  const NEED_WORD = { decide: "Decide", gate: "Plan break", validate: "Validate", review: "Review", unit: "Unit gate", answer: "Revision", mr: "Merge request" };
  const REVIEW_PH = ["Review", "Decide", "Apply", "Commit", "Merge"];
  const REVIEW_AT = { review: 0, decide: 1, apply: 2, commit: 3, merge: 4 };

  const docOf = (f, kind) => f.docList.find(d => d.doc === kind) || null;
  const docMeta = d => [d.revision ? "rev " + d.revision : "", K.ago(d.updated)].filter(Boolean).join(" · ");
  const lc = t => (t ? t.charAt(0).toLowerCase() + t.slice(1) : "");
  const shown = (f, key) => { const s = K.byKey(f, key); return s && K.visibleSections(f).includes(s) ? s : null; };
  const labelOf = (f, key) => (key === "ticket" ? "the ticket" : (K.byKey(f, key) || {}).label || key);
  const fx = n => Math.round(n * 10) / 10;

  // ---------------------------------------------------------------- what a module reads and makes
  function inputsFor(f, s) {
    const ins = K.inputsOf(f, s.key).map(x => ({ kind: x.kind, doc: x.doc }));
    if (s.key === "plan") { // the plan can also read what Explore and Debug make: show those sockets, marked optional
      for (const [kind, key] of [["Familiarisation", "explore"], ["Debug Report", "debug"]]) {
        const src = shown(f, key);
        if (!ins.some(x => x.kind === kind) && src && src.state !== "skipped") ins.push({ kind, doc: null, optional: true });
      }
      ins.sort((a, b) => K.INPUTS.plan.indexOf(a.kind) - K.INPUTS.plan.indexOf(b.kind));
    }
    return ins;
  }
  function outputsFor(f, s) {
    if (s.key === "merge") return [{ kind: "Merge request", mr: true }];
    const docs = s.docs.slice().sort((a, b) => rank(a.doc) - rank(b.doc));
    const outs = docs.map(d => ({ kind: d.doc, doc: d }));
    const p = K.PRIMARY[s.key];
    const lite = s.key === "plan" && docs.some(d => d.doc === "Lite Brief");
    if (p && s.state !== "skipped" && !docs.some(d => d.doc === p) && !lite) outs.unshift({ kind: p, doc: null });
    return outs;
    function rank(k) { const i = OUT_ORDER.indexOf(k); return i < 0 ? 99 : i; }
  }
  function socketNote(f, s, x, first) {
    if (x.doc) return el("small", {}, "from " + labelOf(f, MAKER[x.kind]) + " · " + docMeta(x.doc));
    if (s.state === "blocked" && first) {
      const sup = K.byKey(f, s.supplies);
      return el("small", { class: "b2-wait" }, el("b", {}, "waiting on " + (sup ? sup.label : "another section")), ": " + lc(s.missing));
    }
    if (s.state === "skipped") return el("small", {}, "bypassed");
    return el("small", {}, x.optional ? "optional · not made yet" : "not made yet");
  }
  function needsBy(f) {
    const out = {};
    for (const it of K.needsYou(f)) { const k = NEED_AT[it.kind]; if (k) out[k] = (out[k] || 0) + Math.max(1, it.n || 1); }
    return out;
  }

  // ---------------------------------------------------------------- wire routing: right-angle traces with rounded corners
  function rounded(pts, r) {
    const P = [];
    for (const p of pts) { const q = P[P.length - 1]; if (!q || Math.abs(q.x - p.x) > 0.5 || Math.abs(q.y - p.y) > 0.5) P.push(p); }
    const Q = [P[0]];
    for (let i = 1; i < P.length - 1; i++) {
      const a = Q[Q.length - 1], b = P[i], c = P[i + 1];
      if (Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) > 0.01) Q.push(b);
    }
    if (P.length > 1) Q.push(P[P.length - 1]);
    let d = `M${fx(Q[0].x)},${fx(Q[0].y)}`;
    for (let i = 1; i < Q.length - 1; i++) {
      const a = Q[i - 1], b = Q[i], c = Q[i + 1];
      const l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(c.x - b.x, c.y - b.y), rr = Math.min(r, l1 / 2, l2 / 2);
      d += ` L${fx(b.x - (b.x - a.x) / l1 * rr)},${fx(b.y - (b.y - a.y) / l1 * rr)} Q${fx(b.x)},${fx(b.y)} ${fx(b.x + (c.x - b.x) / l2 * rr)},${fx(b.y + (c.y - b.y) / l2 * rr)}`;
    }
    const z = Q[Q.length - 1];
    return d + ` L${fx(z.x)},${fx(z.y)}`;
  }
  // a: the jack, b: the socket, sr/dr: the two modules' boxes, via: a corridor or channel to run along
  function route(a, b, sr, dr, via, sl, dl, o) {
    const sg = sr.right + o.g + sl * o.lane, dg = dr.left - o.g - dl * o.lane;
    if (via == null && dg > a.x + 2) return [a, { x: dg, y: a.y }, { x: dg, y: b.y }, b];
    if (via == null) via = Math.max(sr.bottom, dr.bottom) + o.g;
    return [a, { x: sg, y: a.y }, { x: sg, y: via }, { x: dg, y: via }, { x: dg, y: b.y }, b];
  }

  // ---------------------------------------------------------------- Overview
  const picked = {}; // feature name -> the module in the inspector ("ticket", a section key, or null when closed)

  function overview(host, ctx) {
    const f = ctx.f, P = K.progress(f);
    const api = { nodes: new Map(), ins: new Map(), outs: new Map(), inIndex: new Map(), outIndex: new Map(), packets: [], needs: needsBy(f) };
    if (!(f.name in picked)) {
      const n = K.needsYou(f)[0], run = f.sections.find(s => s.running);
      picked[f.name] = (n && NEED_AT[n.kind]) || (run && run.key) || f.suggested || (f.merge.state ? "merge" : "ticket");
    }

    const root = el("div", { class: "b2 b2-ov" });
    const insp = el("aside", { class: "b2-insp", "aria-live": "polite", "aria-label": "Module inspector" });
    const g = el("div", { class: "b2-graph" });
    const wires = S("svg", { class: "b2-wires", "aria-hidden": "true" });
    g.append(wires);
    const sheet = el("div", { class: "b2-sheet" }, g);
    const main = el("div", { class: "b2-main" }, sheet, insp);
    const rk = rack(f);

    api.pick = (key, again) => {
      if (!again && picked[f.name] === key && !insp.hidden) return;
      picked[f.name] = key;
      for (const [k, n] of api.nodes) n.classList.toggle("sel", k === key);
      insp.hidden = !key;
      main.classList.toggle("open", !!key);
      insp.replaceChildren(key ? (key === "ticket" ? ticketPane(f, api) : sectionPane(f, K.byKey(f, key), api)) : "");
      if (key) K.anim(insp, [{ opacity: 0, transform: "translateX(28px)" }, { opacity: 1, transform: "none" }], { duration: 260 });
    };
    api.drawer = rk.open;

    root.append(topStrip(f, P, api), lamps(f, api), main, rk.node);
    buildGraph(f, g, api);
    host.append(root);
    api.pick(picked[f.name], true);

    const relayout = () => layoutWires(f, g, wires, api);
    relayout();
    const ro = new ResizeObserver(() => relayout());
    ro.observe(g);

    // packets: a few small dots moved along the running module's wires (transform only)
    K.ticker(t => {
      for (const p of api.packets) {
        const u = ((t / 1000) * 64 / p.L + p.phase) % 1;
        const q = p.path.getPointAtLength(u * p.L);
        p.g.setAttribute("transform", `translate(${fx(q.x)},${fx(q.y)})`);
        p.g.setAttribute("opacity", String(u < 0.08 ? u / 0.08 : u > 0.92 ? (1 - u) / 0.08 : 1));
      }
    }, 30);
    return () => ro.disconnect();
  }

  function topStrip(f, P, api) {
    const merged = f.merge.state === "merged";
    const ticks = el("span", { class: "b2-ticks", "aria-hidden": "true" });
    for (let d = 13; d >= 0; d--) {
      const n = f.events.filter(e => Math.floor(e.ago / 86400) === d).length;
      ticks.append(el("i", { class: n ? "n" + Math.min(n, 3) : "" }));
    }
    const last = P.history[0];
    const leds = [["run", P.running, "running"], ["stale", P.stale, "out of date"], ["skip", P.skipped, "skipped"]].filter(([, n]) => n);
    return el("div", { class: "b2-top" },
      el("div", { class: "b2-id" },
        el("span", { class: "b2-eyebrow" }, "Signal flow · feature"),
        el("div", { class: "b2-idline" }, el("b", {}, f.name), el("span", {}, f.title),
          merged ? el("span", { class: "b2-tag ok" }, "Merged !" + f.merge.number) : "",
          f.live ? el("span", { class: "b2-tag live" }, el("i", { class: "b2-runlamp" }), "Live · " + (K.MODE_WORDS[f.live.mode] || "Working")) : ""),
        el("span", { class: "b2-sub" }, "updated " + K.ago(f.updated) + " · ", el("code", {}, f.branch))),
      el("div", { class: "b2-meters", role: "group", "aria-label": "Progress" },
        meter("Sections", P.done, P.needed, "needed, done", leds.map(([k, n, w]) => el("span", { class: "b2-led " + k, title: `${n} ${w}` }, el("i"), `${n} ${w}`))),
        meter("Documents", P.made, P.expected, `made of expected · ${P.docs} in all`),
        meter("Units", f.units.done, f.units.total, f.units.total ? "work units done" : "no build yet"),
        meter("Tasks", f.tasks.done, f.tasks.total, f.tasks.total ? "tasks done" : "no tasks yet"),
        el("button", { type: "button", class: "b2-meter log", title: "Open the timeline", onclick: () => api.drawer("timeline") },
          el("small", {}, "History"), ticks,
          el("span", { class: "b2-msub" }, last ? `${last.text} · ${K.ago(last.ago)}` : "nothing yet"))));
  }
  function meter(label, val, total, sub, extra) {
    const N = Math.min(total || 0, 18), lit = total ? Math.round((val / total) * N) : 0;
    const cells = el("span", { class: "b2-cells", "aria-hidden": "true" });
    for (let i = 0; i < N; i++) cells.append(el("i", { class: i < lit ? "on" : "" }));
    return el("div", { class: "b2-meter" + (total ? "" : " empty") },
      el("small", {}, label), el("b", {}, total ? `${val}/${total}` : "—"), cells,
      el("span", { class: "b2-msub" }, sub), extra && extra.length ? el("span", { class: "b2-leds" }, extra) : "");
  }

  // what needs you: a row of indicator lamps, each with its buttons and the module it belongs to
  function lamps(f, api) {
    const items = K.needsYou(f);
    if (!items.length) return el("div", { class: "b2-lamps none" }, el("span", { class: "b2-lamps-h" }, "Needs you"),
      el("span", { class: "b2-lampc off" }, el("i", { class: "b2-lampi" }), el("span", { class: "b2-lamp-t" }, "Nothing waits on you.")));
    return el("div", { class: "b2-lamps" }, el("span", { class: "b2-lamps-h" }, "Needs you", el("b", {}, String(items.length))),
      items.map((it, i) => {
        const at = NEED_AT[it.kind];
        const lamp = el("i", { class: "b2-lampi" });
        lamp.style.setProperty("animation-delay", (i * 0.37).toFixed(2) + "s");
        return el("div", { class: "b2-lampc k-" + it.kind },
          lamp,
          el("div", { class: "b2-lamp-b" },
            el("span", { class: "b2-lamp-k" }, NEED_WORD[it.kind] || it.kind,
              at ? el("button", { type: "button", class: "b2-lamp-at", title: "Show the module", onclick: () => api.pick(at) }, "at " + labelOf(f, at) + " ›") : ""),
            el("span", { class: "b2-lamp-t", title: it.why || "" }, it.text),
            el("span", { class: "kit-need-acts b2-lamp-acts" }, it.actions.map(a => K.button(a)))));
      }));
  }

  // ---------------------------------------------------------------- the modules
  function buildGraph(f, g, api) {
    api.read = new Set(K.visibleSections(f).flatMap(s => inputsFor(f, s).map(x => x.kind)));
    const ticket = docOf(f, "Ticket");
    if (ticket) g.append(ticketNode(f, ticket, api));
    for (const key of ["explore", "debug", "plan", "breakdown", "build", "review", "merge"]) {
      const s = K.byKey(f, key);
      if (!s) continue;
      if (key === "debug" && !shown(f, "debug")) { g.append(ghostDebug(f, s)); continue; }
      g.append(nodeEl(f, s, api));
    }
    api.corr = el("i", { class: "b2-corr", "aria-hidden": "true" });
    api.chan = el("i", { class: "b2-chan", "aria-hidden": "true" });
    g.append(api.corr, api.chan, titleBlock(f));
  }

  function nodeEl(f, s, api) {
    const st = K.stateOf(s), needs = api.needs[s.key] || 0;
    const node = el("div", {
      class: `b2-node a-${s.key} st-${st}` + (s.state === "skipped" ? " skipped" : "") + (needs ? " needs" : ""),
      tabindex: "0", role: "button", "aria-label": `${s.label}: ${K.word(s)}. Inspect`,
      onclick: () => api.pick(s.key),
      onkeydown: e => { if ((e.key === "Enter" || e.key === " ") && e.target === node) { e.preventDefault(); api.pick(s.key); } },
    });
    node.append(el("div", { class: "b2-nh" }, el("i", { class: "b2-lamp" }), el("b", {}, s.label),
      s.suggested ? el("em", {}, "suggested") : "", el("span", { class: "grow" }),
      needs ? el("span", { class: "b2-needpip", title: `${needs} waiting on you` }, String(needs)) : ""));
    node.append(el("div", { class: "b2-nw" }, el("span", { class: "b2-glyph" }, K.glyph(s)), el("span", {}, K.word(s)), s.why ? el("span", { class: "b2-why" }, " · " + s.why) : ""));

    if (s.running) {
      const sess = K.session(f, s.key);
      node.append(el("div", { class: "b2-runstrip" }, el("i", { class: "b2-runlamp" }),
        el("span", {}, sess ? `${K.MODE_WORDS[sess.mode] || "Working"} · ${sess.doing || ""}` : "Running"),
        K.button({ label: "Open session", primary: true, act: `Opens the ${s.label} session's tab` })));
    }
    if (s.key === "plan" && s.stages) node.append(pips(s.stages.map(r => [r.stage, /done/i.test(r.status) ? "done" : /progress/i.test(r.status) ? "now" : ""]), "Plan stages"));
    if (s.key === "review" && f.review.total) {
      const at = REVIEW_AT[f.review.phase] || 0;
      node.append(pips(REVIEW_PH.map((p, i) => [p, i < at ? "done" : i === at ? "now" : ""]), `Decided ${f.review.decided}/${f.review.total}`));
    }
    if (s.key === "build" && f.unitList.length) node.append(pips(f.unitList.map(u => [`${u.id}: ${u.outcome} (${u.status})`, /done/i.test(u.status) ? "done" : /progress/i.test(u.status) ? "now" : ""]), `Units ${f.units.done}/${f.units.total}`));

    // reads
    const ins = inputsFor(f, s);
    if (ins.length) {
      let firstMissing = true;
      node.append(el("div", { class: "b2-ports in" }, el("span", { class: "b2-pt" }, "Reads"), ins.map((x, i) => {
        const note = socketNote(f, s, x, !x.doc && firstMissing);
        if (!x.doc) firstMissing = false;
        const sock = el("i", { class: "b2-sock" });
        const port = el("div", { class: "b2-port in" + (x.doc ? " has" : " miss") + (x.doc && x.doc.stale ? " stale" : "") },
          sock, el("span", { class: "b2-pl" }, el("b", {}, x.kind, x.doc && x.doc.stale ? el("span", { class: "b2-warn", title: x.doc.stale }, " ⚠") : ""), note));
        if (x.doc) K.wireDoc(port, f, x.doc);
        const id = s.key + "|" + x.kind;
        api.ins.set(id, sock); api.inIndex.set(id, i);
        return port;
      })));
    }
    if (s.state === "blocked" && !ins.some(x => !x.doc)) {
      const sup = K.byKey(f, s.supplies);
      node.append(el("div", { class: "b2-waitrow" }, el("i", { class: "b2-sock" }),
        el("small", { class: "b2-wait" }, el("b", {}, "waiting on " + (sup ? sup.label : "another section")), ": " + lc(s.missing))));
    }
    // makes
    const outs = outputsFor(f, s);
    node.append(el("div", { class: "b2-ports out" }, el("span", { class: "b2-pt" }, s.key === "merge" ? "Lands" : "Makes"), outs.map((x, i) => {
      const jack = el("i", { class: "b2-jack" });
      if (x.mr) {
        return el("div", { class: "b2-port out" + (f.merge.state ? " has" : " miss") },
          el("span", { class: "b2-pl" }, el("b", {}, "Merge request"), el("small", {}, f.merge.state ? `!${f.merge.number} ${f.merge.state} · into ${f.merge.base}` : "none yet")), jack);
      }
      const spare = x.doc && !api.read.has(x.kind); // a document no module reads: a spare jack, one line
      const port = el("div", { class: "b2-port out" + (x.doc ? " has" : " miss") + (x.doc && x.doc.stale ? " stale" : "") + (spare ? " spare" : "") },
        el("span", { class: "b2-pl" }, el("b", {}, x.doc && x.doc.stale ? el("span", { class: "b2-warn", title: x.doc.stale }, "⚠ ") : "", x.kind),
          el("small", {}, x.doc ? docMeta(x.doc) + (x.doc.stale ? " · out of date" : "") : s.state === "blocked" ? "can't be made yet" : "not made yet")), jack);
      if (x.doc) K.wireDoc(port, f, x.doc);
      const id = s.key + "|" + x.kind;
      api.outs.set(id, jack); api.outIndex.set(id, i);
      return port;
    })));

    // the foot: the one button that matters most here
    const acts = K.actions(f, s).filter(a => a.kind !== "session");
    // a done module's "Start again" lives in the inspector; the foot keeps only what moves the feature on
    const first = acts.find(a => a.primary && !a.disabled && !/ again$/.test(a.label)) || acts.find(a => !a.disabled && !/ again$/.test(a.label));
    if (first) node.append(el("div", { class: "b2-nf" }, first ? K.button(first) : "", el("span", { class: "grow" }),
      el("span", { class: "b2-more", "aria-hidden": "true" }, "inspect ›")));
    api.nodes.set(s.key, node);
    return node;
  }

  function pips(list, label) {
    return el("div", { class: "b2-pips", title: label }, el("span", { class: "b2-pt" }, label),
      el("span", { class: "b2-pipr" }, list.map(([name, c]) => el("i", { class: c, title: name }))));
  }

  function ticketNode(f, d, api) {
    const node = el("div", { class: "b2-node a-ticket st-src", tabindex: "0", role: "button", "aria-label": "Ticket: the feature's source. Inspect",
      onclick: () => api.pick("ticket"), onkeydown: e => { if ((e.key === "Enter" || e.key === " ") && e.target === node) { e.preventDefault(); api.pick("ticket"); } } });
    const jack = el("i", { class: "b2-jack" });
    const port = K.wireDoc(el("div", { class: "b2-port out has" + (d.stale ? " stale" : "") },
      el("span", { class: "b2-pl" }, el("b", {}, "Ticket"), el("small", {}, docMeta(d))), jack), f, d);
    node.append(
      el("div", { class: "b2-nh" }, el("i", { class: "b2-lamp" }), el("b", {}, "Source")),
      el("div", { class: "b2-nw" }, el("span", { class: "b2-glyph" }, "◆"), el("span", {}, "Where it starts")),
      el("p", { class: "b2-ask" }, f.ask),
      el("div", { class: "b2-ports out" }, el("span", { class: "b2-pt" }, "Makes"), port));
    api.outs.set("ticket|Ticket", jack); api.outIndex.set("ticket|Ticket", 0);
    api.nodes.set("ticket", node);
    return node;
  }

  // Debug is listed only once begun (as the app does): until then it is an empty slot you can patch in
  function ghostDebug(f, s) {
    const a = K.actions(f, s).find(x => !x.disabled);
    return el("div", { class: "b2-ghost a-debug" },
      el("span", { class: "b2-pt" }, "Empty slot"),
      el("b", {}, "Debug"), el("span", {}, "Optional: patch it in when there's a bug to chase. It reads the ticket."),
      a ? el("div", { class: "b2-nf" }, K.button(Object.assign({}, a, { primary: false }))) : "");
  }

  function titleBlock(f) {
    return el("div", { class: "b2-tblock", "aria-hidden": "true" },
      el("div", { class: "b2-tb-r" }, el("small", {}, "Sheet"), el("b", {}, f.name)),
      el("div", { class: "b2-tb-r" }, el("small", {}, "Base"), el("b", {}, f.merge.base || f.base)),
      el("div", { class: "b2-legend" },
        el("span", { class: "lit" }, el("i"), "document made"), el("span", { class: "off" }, el("i"), "waiting"),
        el("span", { class: "stale" }, el("i"), "out of date"), el("span", { class: "bypass" }, el("i"), "bypassed"),
        el("span", { class: "pk" }, el("i"), "session at work")));
  }

  // ---------------------------------------------------------------- the wires, measured from the modules on screen
  function layoutWires(f, g, svgEl, api) {
    svgEl.replaceChildren();
    api.packets = [];
    const gr = g.getBoundingClientRect();
    if (!gr.width) return;
    svgEl.setAttribute("viewBox", `0 0 ${fx(gr.width)} ${fx(gr.height)}`);
    svgEl.setAttribute("width", fx(gr.width)); svgEl.setAttribute("height", fx(gr.height));
    const rel = r => ({ left: r.left - gr.left, right: r.right - gr.left, top: r.top - gr.top, bottom: r.bottom - gr.top });
    const ctr = e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2 - gr.left, y: r.top + r.height / 2 - gr.top }; };
    const box = key => rel(api.nodes.get(key).getBoundingClientRect());
    const corrY = ctr(api.corr).y, chanY = ctr(api.chan).y;
    const O = { g: 14, lane: 7 };
    const back = S("g", { class: "b2-wl" }, svgEl);
    const list = [];

    for (const [id, sock] of api.ins) {
      const [key, kind] = id.split("|"), maker = MAKER[kind];
      const jack = api.outs.get(maker + "|" + kind);
      if (!jack || !api.nodes.has(maker) || !api.nodes.has(key)) continue;
      const doc = docOf(f, kind), dst = K.byKey(f, key);
      const cls = dst && dst.state === "skipped" ? "bypass" : doc ? (doc.stale ? "stale" : "lit") : "off";
      let via = null;
      if (BAND[maker] === 1 && BAND[key] === 2) via = chanY + (kind === "Lite Brief" ? 5 : -5);
      else if (maker === "ticket" && key === "plan") via = corrY;
      const d = rounded(route(ctr(jack), ctr(sock), box(maker), box(key), via, api.outIndex.get(maker + "|" + kind) || 0, api.inIndex.get(id) || 0, O), 8);
      const grp = S("g", { class: "b2-w " + cls }, back);
      S("title", { text: `${kind}: ${labelOf(f, maker)} → ${labelOf(f, key)}` }, grp);
      if (cls === "lit" || cls === "stale") S("path", { d, class: "b2-wglow" }, grp);
      const core = S("path", { d, class: "b2-wcore" }, grp);
      sock.parentNode.classList.add("w-" + cls);
      jack.parentNode.classList.add("patched");
      list.push({ key, maker, core, cls });
    }

    // a skipped module: a dashed bypass over its top, and the module greyed
    for (const [key, n] of api.nodes) {
      const s = K.byKey(f, key);
      if (!s || s.state !== "skipped") continue;
      const r = rel(n.getBoundingClientRect()), y = r.top + 26;
      const d = rounded([{ x: r.left - 2, y }, { x: r.left - 10, y }, { x: r.left - 10, y: r.top - 12 }, { x: r.right + 10, y: r.top - 12 }, { x: r.right + 10, y }, { x: r.right + 2, y }], 8);
      const grp = S("g", { class: "b2-w bypass arc" }, back);
      S("path", { d, class: "b2-wcore" }, grp);
      S("text", { x: fx((r.left + r.right) / 2), y: fx(r.top - 17), "text-anchor": "middle", class: "b2-wtext", text: "bypassed · not needed" }, grp);
    }

    // packets on the running module's wires (still, spaced along the wire, when motion is off)
    const run = f.sections.filter(s => s.running).map(s => s.key);
    const live = list.filter(w => run.includes(w.key) || run.includes(w.maker)).slice(0, 4);
    const per = live.length ? Math.max(1, Math.min(3, Math.floor(12 / live.length))) : 0;
    for (const w of live) {
      w.core.parentNode.classList.add("busy");
      const L = w.core.getTotalLength();
      for (let i = 0; i < per; i++) {
        const pg = S("g", { class: "b2-pk" }, svgEl);
        S("circle", { r: 6.5, class: "b2-pk-halo" }, pg);
        S("circle", { r: 2.8, class: "b2-pk-dot" }, pg);
        const p = { path: w.core, L, phase: (i + 0.5) / per, g: pg };
        const q = w.core.getPointAtLength(p.phase * L);
        pg.setAttribute("transform", `translate(${fx(q.x)},${fx(q.y)})`);
        api.packets.push(p);
      }
    }
  }

  // ---------------------------------------------------------------- the inspector
  function docCard(f, d) {
    return K.wireDoc(el("div", { class: "b2-doc" + (d.stale ? " stale" : "") },
      el("i", { class: "b2-doc-jack" }),
      el("div", { class: "b2-doc-t" }, el("b", {}, d.doc), el("span", {}, docMeta(d))),
      d.stale ? el("span", { class: "b2-doc-flag", title: d.stale }, "⚠ out of date") : "",
      el("span", { class: "b2-doc-go", "aria-hidden": "true" }, "⋯")), f, d);
  }

  function neededSwitch(s) {
    let on = s.state !== "skipped";
    const b = el("button", { type: "button", role: "switch", class: "b2-switch" + (on ? " on" : ""), "aria-checked": String(on), disabled: !!s.lockedWhy,
      title: s.lockedWhy || "Whether this feature needs the section",
      onclick: () => {
        on = !on; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on));
        K.toast(`${s.label} marked ${on ? "needed" : "not needed"} (stages.sh, through /api/stages)`);
      } },
      el("span", { class: "b2-sw-track" }, el("span", { class: "b2-sw-l off" }, "Off"), el("span", { class: "b2-sw-l on" }, "On"), el("i", { class: "b2-sw-knob" })),
      el("span", { class: "b2-sw-cap" }, "Needed"));
    return b;
  }

  function sectionPane(f, s, api) {
    const st = K.stateOf(s), sess = K.session(f, s.key);
    const body = el("div", { class: "b2-ib" });
    const head = el("div", { class: "b2-ih st-" + st },
      el("span", { class: "b2-ig" }, K.glyph(s)),
      el("div", { class: "b2-iht" }, el("span", { class: "b2-eyebrow" }, "Module"), el("h2", {}, s.label),
        el("div", { class: "b2-iword" }, K.word(s), s.why ? el("span", { class: "b2-why" }, " · " + s.why) : "")),
      el("span", { class: "grow" }), neededSwitch(s),
      el("button", { type: "button", class: "b2-x", "aria-label": "Close the inspector", onclick: () => api.pick(null) }, "×"));

    if (s.running) body.append(el("div", { class: "b2-irun" }, el("i", { class: "b2-runlamp" }),
      el("div", {}, el("b", {}, sess ? K.MODE_WORDS[sess.mode] || "Working" : "Running"),
        sess ? el("span", {}, `${sess.doing || ""} · for ${sess.since}s`) : "",
        sess && (sess.agents || []).length ? el("span", { class: "b2-chips" }, sess.agents.map(a => el("span", { class: "b2-chip" }, a))) : ""),
      el("span", { class: "grow" }), K.button({ label: "Open session", primary: true, act: `Opens the ${s.label} session's tab` })));

    if (s.state === "blocked") {
      const sup = K.byKey(f, s.supplies);
      body.append(el("div", { class: "b2-iblock" }, el("span", { class: "b2-pt" }, "Waiting on a signal"),
        el("p", {}, s.missing),
        sup ? el("p", { class: "b2-from" }, "Supplied by ", el("button", { type: "button", class: "b2-link", onclick: () => api.pick(sup.key) }, sup.label), ` · ${K.word(sup).toLowerCase()}`) : ""));
    }

    const ins = inputsFor(f, s);
    if (ins.length) body.append(el("h4", {}, "Reads"), el("div", { class: "b2-idocs" }, ins.map(x => x.doc
      ? el("div", { class: "b2-iin" }, docCard(f, x.doc), el("span", { class: "b2-from" }, "from ", el("button", { type: "button", class: "b2-link", onclick: () => api.pick(MAKER[x.kind]) }, labelOf(f, MAKER[x.kind]))))
      : el("div", { class: "b2-imiss" }, el("i", { class: "b2-sock" }), el("span", {}, el("b", {}, x.kind), ` · ${x.optional ? "optional, " : ""}not made yet`,
        MAKER[x.kind] ? [" · from ", el("button", { type: "button", class: "b2-link", onclick: () => api.pick(MAKER[x.kind]) }, labelOf(f, MAKER[x.kind]))] : "")))));

    if (s.key !== "merge") body.append(el("h4", {}, "Makes", s.docs.length ? el("span", {}, String(s.docs.length)) : ""),
      s.docs.length ? el("div", { class: "b2-idocs" }, s.docs.map(d => docCard(f, d)))
        : el("p", { class: "b2-dim" }, s.state === "blocked" ? "Nothing yet: it can't start." : s.state === "skipped" ? "Nothing: it's bypassed." : "Nothing made yet."));

    for (const x of s.stale || []) body.append(el("div", { class: "b2-istale" }, el("b", {}, "⚠ Out of date. "), x.reason,
      x.units && x.units.length ? el("span", {}, " Possibly affected: " + x.units.join(", ")) : ""));

    if (s.key === "plan" && s.stages) body.append(el("h4", {}, "Inside the plan"), el("ol", { class: "b2-steps" }, s.stages.map(r => {
      const c = /done/i.test(r.status) ? "done" : /progress/i.test(r.status) ? "now" : "";
      return el("li", { class: c }, el("i"), el("span", {}, r.stage), el("small", {}, r.status || "not yet"));
    })));
    if (s.key === "review" && f.review.total) {
      const at = REVIEW_AT[f.review.phase] || 0;
      body.append(el("h4", {}, "Review's phases", el("span", {}, `decided ${f.review.decided}/${f.review.total}`)), el("ol", { class: "b2-steps row" },
        REVIEW_PH.map((p, i) => el("li", { class: i < at ? "done" : i === at ? "now" : "" }, el("i"), el("span", {}, p)))));
    }
    if (s.key === "build" && f.unitList.length) body.append(el("h4", {}, "Work units", el("span", {}, `${f.units.done}/${f.units.total}`)), K.drawers(f).find(d => d.key === "build").node);
    if (s.key === "merge") body.append(el("h4", {}, "Request"), el("p", { class: "b2-dim" }, f.merge.state ? `!${f.merge.number} · ${f.merge.state} · into ${f.merge.base}` : "No request yet."));

    if (K.actions(f, s).length || s.next) body.append(el("h4", {}, "Do"), K.actionsNode(f, s, "kit-acts b2-acts"));
    else body.append(el("h4", {}, "Do"), el("p", { class: "b2-dim" }, f.merge.state === "merged" ? "Nothing: the feature is merged." : "Nothing to start here now."));
    return el("div", { class: "b2-ipane" }, head, body);
  }

  function ticketPane(f, api) {
    const d = docOf(f, "Ticket");
    const users = K.CONSUMERS["Ticket"].map(k => K.byKey(f, k)).filter(Boolean);
    return el("div", { class: "b2-ipane" },
      el("div", { class: "b2-ih st-src" }, el("span", { class: "b2-ig" }, "◆"),
        el("div", { class: "b2-iht" }, el("span", { class: "b2-eyebrow" }, "Source"), el("h2", {}, "Ticket"), el("div", { class: "b2-iword" }, "Where the feature starts")),
        el("span", { class: "grow" }), el("button", { type: "button", class: "b2-x", "aria-label": "Close the inspector", onclick: () => api.pick(null) }, "×")),
      el("div", { class: "b2-ib" },
        el("h4", {}, "The document"), el("div", { class: "b2-idocs" }, docCard(f, d)),
        el("pre", { class: "b2-quote" }, d.preview),
        el("h4", {}, "Feeds"), el("div", { class: "b2-feeds" }, users.map(s => el("button", { type: "button", class: "b2-chip st-" + K.stateOf(s), onclick: () => api.pick(s.key) }, K.glyph(s), " ", s.label, el("small", {}, " · " + K.word(s).toLowerCase()))))));
  }

  // ---------------------------------------------------------------- the drawers: a rack of units along the bottom
  function rack(f) {
    const dr = K.drawers(f), last = f.sessions[0];
    const sum = {
      merge: f.merge.state ? `!${f.merge.number} ${f.merge.state}` : `${f.commits} commits ahead`,
      session: last ? (last.status === "running" ? K.MODE_WORDS[last.mode] || "running" : "ended " + K.ago(last.ago)) : "",
      build: f.unitList.length ? `${f.unitList.filter(u => u.status === "Done").length} done` : "",
      timeline: `${f.events.length} events`,
      usage: last && last.usage ? "$" + last.usage.cost.toFixed(2) : "",
    };
    let tab = null;
    const panel = el("div", { class: "b2-rack-panel", hidden: true });
    const tabs = el("div", { class: "b2-rack-tabs", role: "tablist", "aria-label": "Drawers" });
    const node = el("div", { class: "b2-rack" }, panel, tabs);
    const open = key => {
      tab = tab === key ? null : key;
      for (const b of tabs.children) { b.classList.toggle("on", b.dataset.k === tab); b.setAttribute("aria-selected", String(b.dataset.k === tab)); }
      const d = dr.find(x => x.key === tab);
      panel.hidden = !d;
      panel.replaceChildren(d ? el("div", { class: "b2-rack-h" }, el("b", {}, d.label), el("button", { type: "button", class: "b2-x", "aria-label": "Close", onclick: () => open(tab) }, "×")) : "", d ? d.node : "");
      if (d) K.anim(panel, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 200 });
    };
    tabs.append(el("span", { class: "b2-rack-l" }, "Rack"), ...dr.map(d => el("button", { type: "button", role: "tab", class: "b2-unit", "data-k": d.key, "aria-selected": "false", onclick: () => open(d.key) },
      el("i", { class: "b2-screw" }), el("i", { class: "b2-uled" + (d.key === "session" && last && last.status === "running" ? " run" : "") }),
      el("span", { class: "b2-unit-t" }, el("b", {}, d.label), sum[d.key] ? el("small", {}, sum[d.key]) : ""), el("i", { class: "b2-screw" }))));
    return { node, open };
  }

  // ---------------------------------------------------------------- Features: a wall of small boards
  const MINI = { ticket: [6, 36], explore: [82, 10], debug: [82, 62], plan: [158, 36], breakdown: [234, 36], build: [82, 106], review: [158, 106], merge: [234, 106] };
  const MW = 58, MH = 18, MCORR = 45, MCHAN = 94;
  const MINI_WIRES = [
    ["ticket", "explore", "Ticket"], ["ticket", "debug", "Ticket"], ["ticket", "plan", "Ticket"],
    ["explore", "plan", "Familiarisation"], ["debug", "plan", "Debug Report"],
    ["plan", "breakdown", "Comprehensive Tech Plan"], ["breakdown", "build", "Task Breakdown"], ["plan", "build", "Lite Brief"],
    ["build", "review", "Task Status"], ["review", "merge", "Review Suggestions"],
  ];
  const MINI_LANE = { "plan|Ticket": 0, "plan|Familiarisation": 1, "plan|Debug Report": 2, "build|Task Breakdown": 0, "build|Lite Brief": 1 };

  function miniBoard(f, packets) {
    const v = S("svg", { viewBox: "0 0 300 128", class: "b2-mini", role: "img", "aria-label": `${f.name}: ` + K.visibleSections(f).map(s => `${s.label} ${K.word(s).toLowerCase()}`).join(", ") });
    const r = k => ({ left: MINI[k][0], right: MINI[k][0] + MW, top: MINI[k][1], bottom: MINI[k][1] + MH });
    const cy = k => MINI[k][1] + MH / 2;
    const has = k => k === "ticket" || shown(f, k);
    const bd = K.byKey(f, "breakdown"), lite = !!docOf(f, "Lite Brief");
    const wl = S("g", {}, v), run = f.live ? f.live.section : "";
    for (const [a, b, kind] of MINI_WIRES) {
      if (!has(a) || !has(b)) continue;
      if (kind === "Lite Brief" && !lite && !(bd && bd.state === "skipped")) continue;
      if (kind === "Task Breakdown" && bd && bd.state === "skipped") continue;
      const doc = docOf(f, kind), dst = K.byKey(f, b);
      const cls = dst && dst.state === "skipped" ? "bypass" : doc ? (doc.stale ? "stale" : "lit") : "off";
      let via = null;
      if (BAND[a] === 1 && BAND[b] === 2) via = MCHAN + (kind === "Lite Brief" ? 3 : -3);
      else if (a === "ticket" && b === "plan") via = MCORR;
      const d = rounded(route({ x: r(a).right, y: cy(a) }, { x: r(b).left, y: cy(b) }, r(a), r(b), via, kind === "Lite Brief" ? 1 : 0, MINI_LANE[b + "|" + kind] || 0, { g: 6, lane: 3 }), 4);
      const grp = S("g", { class: "b2-w " + cls }, wl);
      const core = S("path", { d, class: "b2-wcore" }, grp);
      if (run && (a === run || b === run) && cls !== "bypass" && packets.length < 12) packets.push({ path: core, L: 0, phase: (packets.length * 0.37 + 0.2) % 1, g: null, svg: v });
    }
    for (const k of Object.keys(MINI)) {
      const s = k === "ticket" ? null : K.byKey(f, k);
      const ghost = k === "debug" && !shown(f, "debug");
      const st = k === "ticket" ? "src" : ghost ? "ghost" : K.stateOf(s);
      const grp = S("g", { class: "b2-mn st-" + st, transform: `translate(${MINI[k][0]},${MINI[k][1]})` }, v);
      S("title", { text: k === "ticket" ? "Ticket: the source" : ghost ? "Debug: not begun (optional)" : `${s.label}: ${K.word(s)}` }, grp);
      S("rect", { width: MW, height: MH, rx: 4, class: "b2-mn-box" }, grp);
      S("rect", { width: 3, height: MH - 6, x: 3, y: 3, rx: 1.5, class: "b2-mn-led" }, grp);
      S("text", { x: 10, y: 12.4, class: "b2-mn-t", text: k === "ticket" ? "Ticket" : s.label === "Task Breakdown" ? "Breakdown" : s.label }, grp);
    }
    for (const p of packets.filter(p => p.svg === v)) {
      p.L = p.path.getTotalLength();
      p.g = S("g", { class: "b2-pk small" }, v);
      S("circle", { r: 4.5, class: "b2-pk-halo" }, p.g);
      S("circle", { r: 2, class: "b2-pk-dot" }, p.g);
      const q = p.path.getPointAtLength(p.phase * p.L);
      p.g.setAttribute("transform", `translate(${fx(q.x)},${fx(q.y)})`);
    }
    return v;
  }

  function features(host, ctx) {
    const packets = [];
    const live = ctx.features.filter(f => f.live).length;
    const needAll = ctx.features.reduce((n, f) => n + K.needsYou(f).length, 0);
    const root = el("div", { class: "b2 b2-feat" });
    root.append(el("div", { class: "b2-top" },
      el("div", { class: "b2-id" }, el("span", { class: "b2-eyebrow" }, "Signal flow · the wall"),
        el("div", { class: "b2-idline" }, el("b", {}, "Features"), el("span", {}, `${ctx.features.length} boards · ${live} live · ${needAll} lamps lit`))),
      el("span", { class: "grow" }),
      el("button", { type: "button", class: "b2-btn primary", onclick: () => K.toast("Opens the New feature form") }, "New feature…")));
    const wall = el("div", { class: "b2-wall" });
    for (const f of ctx.features) {
      const n = K.needsYou(f).length, P = K.progress(f);
      const card = el("button", { type: "button", class: "b2-card" + (f.live ? " live" : "") + (n ? " needs" : "") + (f.merge.state === "merged" ? " merged" : ""), onclick: () => K.openFeature(f) },
        el("span", { class: "b2-card-glow", "aria-hidden": "true" }),
        el("span", { class: "b2-card-h" },
          el("span", { class: "b2-card-n" }, el("b", {}, f.name), el("span", {}, f.title)),
          el("span", { class: "b2-cl" + (n ? " on" : ""), title: n ? K.needsYou(f).map(x => x.text).join("\n") : "Nothing waits on you" }, el("i"), n ? `${n} need${n === 1 ? "s" : ""} you` : "quiet")),
        miniBoard(f, packets),
        el("span", { class: "b2-card-f" },
          el("span", {}, el("b", {}, `${P.done}/${P.needed}`), " sections"),
          el("span", {}, el("b", {}, String(f.docList.length)), " docs"),
          f.units.total ? el("span", {}, el("b", {}, `${f.units.done}/${f.units.total}`), " units") : "",
          el("span", { class: "grow" }),
          f.live ? el("span", { class: "b2-tag live" }, el("i", { class: "b2-runlamp" }), `${(K.byKey(f, f.live.section) || {}).label} · ${K.MODE_WORDS[f.live.mode] || "Working"}`)
            : f.merge.state === "merged" ? el("span", { class: "b2-tag ok" }, "Merged") : el("span", { class: "b2-dim" }, K.ago(f.updated))));
      wall.append(card);
    }
    root.append(wall,
      el("div", { class: "b2-legend wide" },
        el("span", { class: "lit" }, el("i"), "document made"), el("span", { class: "off" }, el("i"), "waiting"),
        el("span", { class: "stale" }, el("i"), "out of date"), el("span", { class: "bypass" }, el("i"), "bypassed"),
        el("span", { class: "pk" }, el("i"), "session at work")),
      el("h3", { class: "b2-h3" }, `Archived · unpowered (${ctx.archived.length})`),
      el("div", { class: "b2-arch" }, ctx.archived.map(a => el("button", { type: "button", class: "b2-archc", onclick: () => K.toast(`Opens archived ${a.name} (read only)`) },
        el("i", { class: "b2-screw" }), el("b", {}, a.name), el("span", {}, a.title), el("small", {}, "archived " + K.ago(a.updated))))));
    host.append(root);
    K.ticker(t => {
      for (const p of packets) {
        const u = ((t / 1000) * 34 / p.L + p.phase) % 1;
        const q = p.path.getPointAtLength(u * p.L);
        p.g.setAttribute("transform", `translate(${fx(q.x)},${fx(q.y)})`);
      }
    }, 24);
  }

  // ---------------------------------------------------------------- the Engineering home: a patch bay
  function home(host, ctx) {
    const root = el("div", { class: "b2 b2-home" });
    const EFF = ["Low", "Medium", "High"];
    let effort = EFF.includes(ctx.home.intake.effort) ? ctx.home.intake.effort : "Medium";
    const knob = el("i", { class: "b2-3w-knob" });
    const opts = el("span", { class: "b2-3w-l" });
    const track = el("span", { class: "b2-3w-track" }, el("i", { class: "b2-3w-det" }), el("i", { class: "b2-3w-det" }), el("i", { class: "b2-3w-det" }), knob);
    const paint = () => {
      knob.className = "b2-3w-knob p" + EFF.indexOf(effort);
      opts.replaceChildren(...EFF.map(e => el("button", { type: "button", role: "radio", "aria-checked": String(e === effort), class: e === effort ? "on" : "", onclick: () => { effort = e; paint(); } }, e)));
    };
    paint();
    track.addEventListener("click", e => {
      const r = track.getBoundingClientRect();
      effort = EFF[Math.max(0, Math.min(2, Math.round(((e.clientX - r.left) / r.width) * 2)))]; paint();
    });
    const box = el("textarea", { class: "b2-in", rows: "2", placeholder: ctx.home.intake.placeholder, "aria-label": "Type a task" });
    root.append(el("section", { class: "b2-console" },
      el("div", { class: "b2-jackin", "aria-hidden": "true" }, jackSvg(), el("small", {}, "Input")),
      el("div", { class: "b2-console-b" }, el("span", { class: "b2-eyebrow" }, "Patch in a new task"), box),
      el("div", { class: "b2-3w", role: "radiogroup", "aria-label": "Effort" }, el("span", { class: "b2-eyebrow" }, "Effort"), track, opts),
      el("button", { type: "button", class: "b2-go", onclick: () => K.toast(`Sends the task to Tatty at ${effort} effort, who asks what he needs (intake)`) }, el("i"), "Go")));

    // running now: one channel strip per live session
    const lives = ctx.features.filter(f => f.live);
    const chans = el("section", { class: "b2-panel b2-chans" }, el("h3", { class: "b2-h3" }, "Running now", el("span", {}, String(lives.length))),
      lives.length ? lives.map((f, i) => {
        const s = f.live, sec = K.byKey(f, s.section) || {};
        const bars = el("span", { class: "b2-bars", "aria-hidden": "true" });
        for (let b = 0; b < 9; b++) {
          const bar = el("i");
          const lvl = 0.3 + 0.6 * Math.abs(Math.sin((b + 1) * 1.7 + i * 2.1));
          bar.style.transform = `scaleY(${lvl.toFixed(2)})`;
          bar.style.setProperty("animation-duration", (0.5 + ((b * 7 + i * 3) % 5) * 0.13).toFixed(2) + "s");
          bar.style.setProperty("animation-delay", (-((b * 0.19 + i * 0.4) % 1)).toFixed(2) + "s");
          bars.append(bar);
        }
        return el("div", { class: "b2-ch" },
          el("span", { class: "b2-ch-n" }, el("small", {}, "CH"), el("b", {}, String(i + 1)), el("i", { class: "b2-runlamp" })),
          bars,
          el("div", { class: "b2-ch-b" },
            el("b", {}, `${f.name} · ${sec.label || s.section}`), el("span", {}, f.title),
            el("small", {}, `${K.MODE_WORDS[s.mode] || "Working"} · ${s.doing || ""} · for ${s.since}s`),
            (s.agents || []).length ? el("span", { class: "b2-chips" }, s.agents.map(a => el("span", { class: "b2-chip" }, a))) : ""),
          el("div", { class: "b2-ch-a" }, K.button({ label: "Open session", primary: true, act: `Opens ${s.name}'s tab` }),
            el("button", { type: "button", class: "b2-btn", onclick: () => K.openFeature(f) }, "Board")));
      }) : el("p", { class: "b2-dim" }, "No session is running."));

    // needs you across features: lamps grouped by feature
    const needF = ctx.features.filter(f => K.needsYou(f).length);
    let li = 0;
    const needs = el("section", { class: "b2-panel b2-hneeds" }, el("h3", { class: "b2-h3" }, "Needs you", el("span", {}, String(needF.reduce((n, f) => n + K.needsYou(f).length, 0)))),
      needF.map(f => el("div", { class: "b2-hn" },
        el("button", { type: "button", class: "b2-hn-f", onclick: () => K.openFeature(f) }, el("b", {}, f.name), el("span", {}, f.title), el("span", { class: "b2-more" }, "board ›")),
        K.needsYou(f).map(it => {
          const lamp = el("i", { class: "b2-lampi" });
          lamp.style.setProperty("animation-delay", ((li++) * 0.29).toFixed(2) + "s");
          return el("div", { class: "b2-lampc k-" + it.kind }, lamp,
            el("div", { class: "b2-lamp-b" }, el("span", { class: "b2-lamp-k" }, NEED_WORD[it.kind] || it.kind), el("span", { class: "b2-lamp-t" }, it.text),
              el("span", { class: "kit-need-acts b2-lamp-acts" }, it.actions.slice(0, 2).map(a => K.button(a)))));
        }))));

    // recently made documents: labelled cable ends
    const recent = ctx.features.flatMap(f => f.docList.map(d => ({ f, d }))).sort((a, b) => a.d.updated - b.d.updated).slice(0, 8);
    const cables = el("section", { class: "b2-panel b2-cables" }, el("h3", { class: "b2-h3" }, "Recently made"),
      el("div", { class: "b2-cablel" }, recent.map(({ f, d }) => K.wireDoc(el("div", { class: "b2-cable c-" + (d.section || "ticket") + (d.stale ? " stale" : "") },
        plugSvg(), el("div", { class: "b2-cable-t" }, el("b", {}, d.doc, d.stale ? el("span", { class: "b2-warn", title: d.stale }, " ⚠") : ""),
          el("span", {}, `${f.name} · ${docMeta(d)}`))), f, d))));

    root.append(el("div", { class: "b2-bay" }, chans, needs, cables),
      el("div", { class: "b2-mods" }, ctx.home.tiles.map(t => el("button", { type: "button", class: "b2-mod", onclick: () => t.label === "Features" ? K.go("features") : K.toast("Opens " + t.label) },
        el("i", { class: "b2-screw tl" }), el("i", { class: "b2-screw br" }),
        el("span", { class: "b2-mod-i" }, K.icon(t.icon)), el("b", {}, t.label), el("span", {}, t.blurb), el("i", { class: "b2-mod-jack" })))));
    host.append(root);
  }

  function jackSvg() {
    const v = S("svg", { viewBox: "0 0 48 48", class: "b2-jacksvg" });
    S("circle", { cx: 24, cy: 24, r: 20, class: "j-ring" }, v);
    S("circle", { cx: 24, cy: 24, r: 13, class: "j-nut" }, v);
    S("circle", { cx: 24, cy: 24, r: 5.5, class: "j-hole" }, v);
    return v;
  }
  function plugSvg() {
    const v = S("svg", { viewBox: "0 0 44 18", class: "b2-plug", "aria-hidden": "true" });
    S("path", { d: "M0 9 H10", class: "p-cable" }, v);
    S("rect", { x: 10, y: 3, width: 16, height: 12, rx: 2.5, class: "p-sleeve" }, v);
    S("rect", { x: 26, y: 6, width: 8, height: 6, rx: 1, class: "p-neck" }, v);
    S("path", { d: "M34 7.2 H40 a1.8 1.8 0 0 1 0 3.6 H34 Z", class: "p-tip" }, v);
    return v;
  }

  window.Board.register({
    id: "b2", name: "Signal flow", kind: "bold",
    tagline: "A node graph on a blueprint sheet: documents are the signals, sections the modules that read and make them.",
    note: {
      idea: "A node editor (Blender, Unreal, TouchDesigner) or a modular synth, drawn as a technical sheet: each section is a module with sockets for what it reads and jacks for what it makes, and the documents are the wires between them. You read a feature by following where the signal is lit.",
      nonlinear: "Modules sit where their inputs put them: the Ticket feeds Explore, Debug and Plan side by side; Familiarisation and the Debug Report are optional sockets on Plan; Plan feeds Task Breakdown, or Build straight through a Lite Brief. Nothing is first or last. A module that can't start has an unlit socket that says what it is waiting on and which module supplies it; a skipped one is greyed with a dashed bypass over it.",
      docs: "Every output jack is a document, labelled with its kind, revision and age; hover for its first lines, click or right-click for where it can go. A lit wire is a document that exists; a dotted one is waiting; an amber one (flickering, with ⚠ on the jack and the socket) is out of date. The Ticket is the source module on the left. Plan's other documents (proposals, challenges, future iterations) are unpatched jacks.",
      progress: "A cluster of segment meters, none of which implies an order: needed sections done (with LEDs for running, out of date and skipped), documents made of those expected, work units, tasks, and a 14-day history strip with the last event (click it for the timeline).",
      handon: "Every document (jacks, sockets, inspector cards, the home's cable ends) uses the shared hand-on menu: Open, Open in side panel, Copy path, Side chat about it, Start <a section that reads it> from it, Take to a feature…, Break into user stories….",
      reuses: "Only sections_of() and /api/feature data: the inputs come from the same reads/makes table the Start panels use. The module's button and the inspector's are sectionButtons(); the lamps are attentionStrip(); the rack is the dock's drawers.",
      build: "The most new code of the round: a graph layout (two bands and a fixed slot per section, so no layout engine), wires measured from the modules with a ResizeObserver, and an inspector. The Features wall reuses the same routing at a fixed small size. About a day for the overview, half a day each for the other two.",
      risk: "Motion is gated on the Motion switch: up to 12 packets moved by transform at 30 fps along the running module's wires, an opacity flicker on out-of-date wires, opacity blinks on the lamps, and transform-only level meters on the home. With motion off the packets stand still on the wire, so a running module is still visible. Nothing repaints the whole page.",
    },
    render: { overview, features, home },
  });
})();
