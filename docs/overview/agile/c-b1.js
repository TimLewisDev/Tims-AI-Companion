// B1 · Constellation: the feature is a glowing core, and its sections are bodies held around it,
// placed by a fixed chart (never in a line). Lit means done, a soft glow means in progress, a comet
// circles one that is running, a dim one is tethered to the section that supplies what it needs,
// and a faint outline is not needed. Documents are satellites of the section that made them; the
// Ticket is the source star beside the core. Picking a section moves the camera onto it: its
// documents fan out as labelled cards and a HUD panel carries its state, buttons and session.
// Features is a star map of small systems; the Engineering home a mission console.
"use strict";
(function () {
  const K = window.Kit, el = K.el;
  const S = (tag, attrs, parent) => K.svg(tag, attrs, parent);

  // The chart: where each section sits around the core, in scene units (the core is at 0,0).
  // Placed so a blocked section's tether is short and never crosses the core; the ring order is
  // deliberately not the workflow's order.
  const VB = { x: -560, y: -330, w: 1120, h: 660 };
  const POS = { explore: [-305, 8], debug: [-226, -143], breakdown: [-85, -220], plan: [190, -160], build: [315, 30], review: [142, 214], merge: [-160, 195] };
  const TICKET = [-92, -96];
  const ABBR = { explore: "Ex", debug: "Db", plan: "Pl", breakdown: "Bd", build: "Bu", review: "Rv", merge: "Mg" };
  // Which section makes a document of a kind (for "comes from" when an input is missing)
  const FROM_KIND = { "Familiarisation": "explore", "Debug Report": "debug", "Comprehensive Tech Plan": "plan", "Tech Plan": "plan", "Lite Brief": "plan",
    "Task Breakdown": "breakdown", "Task Status": "build", "Review Suggestions": "review" };
  const ZK = 2; // the camera's zoom on a section
  const IDENT = "translate(0px, 0px) scale(1) translate(0px, 0px)";
  const rad = a => a * Math.PI / 180;

  // ---------------------------------------------------------------- small helpers
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
  function arc(r, a0, a1) {
    const p = a => [r * Math.cos(rad(a)), r * Math.sin(rad(a))];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }
  function wrap(text, n, max) {
    const out = [];
    for (const w of text.split(/\s+/)) {
      if (out.length && (out[out.length - 1] + " " + w).length <= n) out[out.length - 1] += " " + w;
      else out.push(w);
    }
    if (out.length > max) { out.length = max; out[max - 1] += "…"; }
    return out;
  }
  const needText = m => (m || "").replace(/\.$/, "").replace(/^Needs/, "needs");
  const isMerged = f => f.merge.state === "merged";
  const docMade = (s, kind) => s.docs.some(d => d.doc === kind || (kind === "Comprehensive Tech Plan" && d.doc === "Lite Brief"));

  // The sky: a static starfield drawn once, and one far layer that drifts a pixel at a time (motion on).
  function starfield(seed) {
    const R = rng(seed);
    const layer = (n, cls, rmin, rmax) => {
      const s = S("svg", { class: cls, viewBox: "0 0 1600 1000", preserveAspectRatio: "xMidYMid slice", "aria-hidden": "true" });
      for (let i = 0; i < n; i++) S("circle", { cx: (R() * 1600).toFixed(1), cy: (R() * 1000).toFixed(1), r: (rmin + R() * (rmax - rmin)).toFixed(2),
        opacity: (0.2 + R() * 0.7).toFixed(2), class: R() < 0.12 ? "b1-star warm" : "b1-star" }, s);
      return s;
    };
    return el("div", { class: "b1-sky", "aria-hidden": "true" }, layer(130, "b1-near", 0.45, 1.35), el("div", { class: "b1-far" }, layer(80, "b1-farsvg", 0.35, 0.8)));
  }
  // One set of glow gradients per page (every inline SVG may point at them).
  function defsSvg() {
    const s = S("svg", { class: "b1-defs", width: 0, height: 0, "aria-hidden": "true" });
    const d = S("defs", {}, s);
    for (const k of ["core", "lit", "doing", "warn", "src", "run"]) {
      const g = S("radialGradient", { id: "b1-g-" + k }, d);
      S("stop", { offset: "0", class: `b1-st b1-st-${k} a` }, g);
      S("stop", { offset: "0.42", class: `b1-st b1-st-${k} b` }, g);
      S("stop", { offset: "1", class: `b1-st b1-st-${k} c` }, g);
    }
    return s;
  }
  // a small state mark (legend, panels)
  function mark(st, size) {
    const s = S("svg", { class: "b1-mark st-" + st, viewBox: "-12 -12 24 24", width: size || 18, height: size || 18, "aria-hidden": "true" });
    if (st === "done" || st === "stale") S("circle", { r: 11, fill: `url(#b1-g-${st === "done" ? "lit" : "warn"})` }, s);
    if (st === "doing" || st === "running") S("circle", { r: 11, fill: "url(#b1-g-doing)" }, s);
    S("circle", { class: "b1-ring", r: 7 }, s);
    if (["done", "stale", "doing", "running"].includes(st)) S("circle", { class: "b1-disc", r: 4 }, s);
    if (st === "todo") S("circle", { class: "b1-pin", r: 1.6 }, s);
    if (st === "blocked") S("line", { class: "b1-bar", x1: -4, y1: 4, x2: 4, y2: -4 }, s);
    if (st === "running") S("circle", { class: "b1-comet-dot", cx: 7.8, cy: -6.2, r: 2 }, s);
    return s;
  }
  function legend(cls) {
    return el("div", { class: "b1-legend " + (cls || "") }, [["done", "Done"], ["doing", "In progress"], ["running", "Running"], ["stale", "Out of date"],
      ["blocked", "Can't start yet"], ["todo", "Not started"], ["skipped", "Not needed"]].map(([k, l]) => el("span", {}, mark(k, 16), l)));
  }

  // ---------------------------------------------------------------- the Overview's scene
  function grid(g) {
    const G = S("g", { class: "b1-grid" }, g);
    for (const r of [140, 255, 395]) S("circle", { r, class: "b1-orbit" + (r === 255 ? " mid" : "") }, G);
    for (let a = 0; a < 360; a += 5) {
      const long = a % 30 === 0, r0 = 395, r1 = long ? 409 : 401;
      S("line", { x1: (r0 * Math.cos(rad(a))).toFixed(1), y1: (r0 * Math.sin(rad(a))).toFixed(1), x2: (r1 * Math.cos(rad(a))).toFixed(1), y2: (r1 * Math.sin(rad(a))).toFixed(1), class: "b1-tick" + (long ? " long" : "") }, G);
    }
    for (const [x, y] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) S("line", { x1: x * 420, y1: y * 420, x2: x * 440, y2: y * 440, class: "b1-tick long" }, G);
  }

  function core(f, P, parent) {
    const g = S("g", { class: "b1-core" + (isMerged(f) ? " merged" : "") }, parent);
    S("circle", { r: 175, fill: "url(#b1-g-core)", class: "b1-core-glow" }, g);
    S("circle", { r: 78, class: "b1-core-track" }, g);
    const n = Math.max(1, P.needed), gap = 6;
    for (let i = 0; i < n; i++) S("path", { d: arc(78, -90 + (i * 360) / n + gap / 2, -90 + ((i + 1) * 360) / n - gap / 2), class: "b1-core-seg" + (i < P.done ? " on" : "") }, g);
    // documents made of those expected: a fine ring of beads inside
    const e = Math.max(1, P.expected);
    for (let i = 0; i < P.expected; i++) {
      const a = rad(-90 + (i * 360) / e);
      S("circle", { cx: (69 * Math.cos(a)).toFixed(2), cy: (69 * Math.sin(a)).toFixed(2), r: 1.9, class: "b1-core-bead" + (i < P.made ? " on" : "") }, g);
    }
    S("circle", { r: 62, class: "b1-core-disc" }, g);
    S("text", { class: "b1-core-id", y: -30, "text-anchor": "middle", text: f.name }, g);
    const lines = wrap(f.title, 17, 3);
    lines.forEach((l, i) => S("text", { class: "b1-core-title", y: -11 + i * 14, "text-anchor": "middle", text: l }, g));
    S("text", { class: "b1-core-n", y: lines.length > 2 ? 46 : 38, "text-anchor": "middle", text: `${P.done}/${P.needed}` }, g);
    S("text", { class: "b1-core-cap", y: 102, "text-anchor": "middle", text: `NEEDED SECTIONS DONE · DOCUMENTS ${P.made}/${P.expected}` }, g);
    if (isMerged(f)) S("text", { class: "b1-core-merged", y: 118, "text-anchor": "middle", text: `MERGED · !${f.merge.number} INTO ${f.merge.base || f.base}`.toUpperCase() }, g);
    return g;
  }

  function ticketStar(f, t, parent) {
    const [x, y] = TICKET;
    const L = Math.hypot(x, y);
    S("line", { class: "b1-srcline", x1: (x * 82 / L).toFixed(1), y1: (y * 82 / L).toFixed(1), x2: (x * (1 - 16 / L)).toFixed(1), y2: (y * (1 - 16 / L)).toFixed(1) }, parent);
    const g = S("g", { class: "b1-ticket", transform: `translate(${x} ${y})`, "aria-label": `Ticket, the feature's source document, ${K.ago(t.updated)}` }, parent);
    S("circle", { r: 30, fill: "url(#b1-g-src)", class: "b1-halo" }, g);
    S("circle", { r: 16, class: "b1-hit" }, g);
    S("path", { d: "M0 -14 L2.2 -2.2 L14 0 L2.2 2.2 L0 14 L-2.2 2.2 L-14 0 L-2.2 -2.2 Z", class: "b1-spark" }, g);
    S("circle", { r: 2.6, class: "b1-src-c" }, g);
    S("text", { x: 19, y: -2, class: "b1-src-lab", text: "TICKET" }, g);
    S("text", { x: 19, y: 11, class: "b1-src-sub", text: "source · " + K.ago(t.updated) }, g);
    K.wireDoc(g, f, t);
    return g;
  }

  function tethers(f, vis, parent) {
    const out = [];
    for (const s of vis) {
      if (s.state !== "blocked" || !s.supplies) continue;
      const sup = vis.find(x => x.key === s.supplies);
      if (!sup) continue;
      const [x1, y1] = POS[s.key], [x2, y2] = POS[sup.key];
      const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L;
      const g = S("g", { class: "b1-teth", "data-a": s.key, "data-b": sup.key }, parent);
      S("line", { x1: (x1 + ux * 24).toFixed(1), y1: (y1 + uy * 24).toFixed(1), x2: (x2 - ux * 27).toFixed(1), y2: (y2 - uy * 27).toFixed(1), class: "b1-teth-line" }, g);
      S("circle", { cx: (x2 - ux * 27).toFixed(1), cy: (y2 - uy * 27).toFixed(1), r: 2.4, class: "b1-teth-end" }, g);
      const pill = S("g", { class: "b1-pill", transform: `translate(${((x1 + x2) / 2).toFixed(1)} ${((y1 + y2) / 2).toFixed(1)})` }, g);
      S("rect", { x: -60, y: -9, width: 120, height: 18, rx: 9 }, pill);
      S("text", { "text-anchor": "middle", y: 3.4, text: needText(s.missing) }, pill);
      out.push(g);
    }
    return out;
  }

  function sectionNode(f, s, parent) {
    const st = K.stateOf(s), [x, y] = POS[s.key];
    const g = S("g", { class: `b1-node st-${st}`, transform: `translate(${x} ${y})`, tabindex: "0", role: "button", "data-k": s.key,
      "aria-label": `${s.label}: ${K.word(s)}. Move in on it` }, parent);
    const body = S("g", { class: "b1-body" }, g);
    if (st === "done") S("circle", { class: "b1-halo", r: 46, fill: "url(#b1-g-lit)" }, body);
    if (st === "stale") S("circle", { class: "b1-halo", r: 46, fill: "url(#b1-g-warn)" }, body);
    if (st === "doing" || st === "running") S("circle", { class: "b1-halo b1-breathe", r: 50, fill: "url(#b1-g-doing)" }, body);
    S("circle", { class: "b1-hit", r: 30 }, body);
    S("circle", { class: "b1-ring", r: st === "done" || st === "stale" ? 18 : 16 }, body);
    if (["done", "stale", "doing", "running"].includes(st)) S("circle", { class: "b1-disc", r: st === "done" || st === "stale" ? 10 : 8 }, body);
    if (st === "done" || st === "stale") S("circle", { class: "b1-hot", r: 3.6 }, body);
    if (st === "todo") S("circle", { class: "b1-pin", r: 2.6 }, body);
    if (st === "blocked") S("line", { class: "b1-bar", x1: -7, y1: 7, x2: 7, y2: -7 }, body);
    if (s.running) {
      S("circle", { class: "b1-track", r: 30 }, g);
      const rot = S("g", { class: "b1-comet" }, g);
      S("circle", { r: 34, class: "b1-bbox" }, rot);
      const c = S("g", { transform: "rotate(-40)" }, rot);
      [[0, 4, 1], [-10, 2.8, 0.55], [-19, 2, 0.3], [-27, 1.4, 0.15]].forEach(([a, r, o]) =>
        S("circle", { cx: (30 * Math.cos(rad(a))).toFixed(2), cy: (30 * Math.sin(rad(a))).toFixed(2), r, opacity: o, class: "b1-comet-dot" }, c));
      K.anim(rot, [{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { duration: 9000, iterations: Infinity, easing: "linear" });
    }
    const lab = S("text", { class: "b1-lab", y: 44, "text-anchor": "middle" }, g);
    if (s.suggested) S("tspan", { class: "b1-sug", text: "◆ " }, lab);
    S("tspan", { text: s.label }, lab);
    S("text", { class: "b1-word", y: 58, "text-anchor": "middle", text: K.word(s).toUpperCase() }, g);
    // the documents it made, as satellites on its upper side
    const sats = S("g", { class: "b1-sats" }, g);
    const n = s.docs.length, R = s.running ? 44 : 36;
    s.docs.forEach((d, i) => {
      const a = rad(n === 1 ? -90 : -158 + (i * 136) / (n - 1));
      const sg = S("g", { class: "b1-sat" + (d.stale ? " stale" : ""), transform: `translate(${(R * Math.cos(a)).toFixed(1)} ${(R * Math.sin(a)).toFixed(1)})`,
        "aria-label": `${d.doc}${d.revision ? ", revision " + d.revision : ""}, ${K.ago(d.updated)}${d.stale ? ", out of date" : ""}` }, sats);
      S("circle", { class: "b1-sat-hit", r: 8 }, sg);
      if (d.stale) S("circle", { class: "b1-sat-ring", r: 6.8 }, sg);
      S("circle", { class: "b1-sat-dot", r: d.stale ? 3.8 : 3.4 }, sg);
      K.wireDoc(sg, f, d);
    });
    return g;
  }

  // ---------------------------------------------------------------- the Overview
  const zoomed = {}; // feature name -> the section the camera is on

  function overview(host, ctx) {
    const f = ctx.f, P = K.progress(f), vis = K.visibleSections(f);
    // a deep link for the board's screenshots: index.html?b1z=plan#c=b1&... opens with the camera on Plan
    if (!(f.name in zoomed)) zoomed[f.name] = new URLSearchParams(location.search).get("b1z") || null;
    if (zoomed[f.name] && !vis.some(s => s.key === zoomed[f.name])) zoomed[f.name] = null;
    const ticket = f.docList.find(d => d.doc === "Ticket");
    const root = el("div", { class: "b1 b1-ov" });
    root.append(starfield(hash(f.name)), defsSvg());

    const svg = S("svg", { class: "b1-scene", viewBox: `${VB.x} ${VB.y} ${VB.w} ${VB.h}`, preserveAspectRatio: "xMidYMid meet", role: "group", "aria-label": `${f.name}: its sections around it` });
    const cam = S("g", { class: "b1-cam" }, svg);
    grid(cam);
    const spokes = S("g", { class: "b1-spokes" }, cam);
    for (const s of vis) {
      const [x, y] = POS[s.key], L = Math.hypot(x, y);
      S("line", { x1: (x * 84 / L).toFixed(1), y1: (y * 84 / L).toFixed(1), x2: (x * (1 - 26 / L)).toFixed(1), y2: (y * (1 - 26 / L)).toFixed(1), class: "b1-spoke st-" + K.stateOf(s) }, spokes);
    }
    const teth = tethers(f, vis, S("g", { class: "b1-tethers" }, cam));
    core(f, P, cam);
    if (ticket) ticketStar(f, ticket, cam);
    const nodesG = S("g", { class: "b1-nodes" }, cam);
    const nodes = new Map();
    for (const s of vis) {
      const n = sectionNode(f, s, nodesG);
      n.addEventListener("click", () => focus(s.key, true));
      n.addEventListener("keydown", e => { if (e.target === n && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); focus(s.key, true); } });
      nodes.set(s.key, n);
    }
    root.append(svg);

    const fan = el("div", { class: "b1-fan" });
    const panel = el("section", { class: "b1-hud b1-sec", "aria-live": "polite", hidden: true });
    const crumb = el("span", { class: "b1-crumb" });
    const needs = K.needsYou(f);
    root.append(fan, readout(f, P, crumb, needs, () => focus(null, true)), needsPanel(f, needs), dock(f), legend("b1-ov-legend"), panel);
    host.append(root);

    // size the tether labels to their text, now they are on the page
    for (const p of svg.querySelectorAll(".b1-pill")) {
      const t = p.querySelector("text"), w = t.getComputedTextLength() + 18, r = p.querySelector("rect");
      r.setAttribute("x", (-w / 2).toFixed(1)); r.setAttribute("width", w.toFixed(1));
    }

    let cur = null;
    function geometry() {
      const r = root.getBoundingClientRect(), sr = svg.getBoundingClientRect();
      const s0 = Math.min(sr.width / VB.w, sr.height / VB.h);
      const pw = Math.min(420, r.width * 0.34);
      const fx = (r.width - pw - 16) / 2 + 6, fy = r.height / 2 + 8;
      return { r, s0, pw, fx, fy, cx: sr.left - r.left + sr.width / 2, cy: sr.top - r.top + sr.height / 2 };
    }
    function camFor(key) {
      if (!key) return IDENT;
      const G = geometry(), [x, y] = POS[key];
      const ox = (G.fx - G.cx) / G.s0, oy = (G.fy - G.cy) / G.s0;
      return `translate(${ox.toFixed(2)}px, ${oy.toFixed(2)}px) scale(${ZK}) translate(${-x}px, ${-y}px)`;
    }
    function focus(key, animate) {
      const prev = cur;
      cur = key; zoomed[f.name] = key;
      root.classList.toggle("is-zoom", !!key);
      for (const [k, n] of nodes) { n.classList.toggle("focus", k === key); n.classList.toggle("dim", !!key && k !== key); }
      for (const t of teth) t.classList.toggle("dim", !!key && t.dataset.a !== key && t.dataset.b !== key);
      const to = camFor(key), from = cam.style.transform || IDENT;
      cam.style.transform = to;
      if (animate && from !== to) K.anim(cam, [{ transform: from }, { transform: to }], { duration: 720, easing: "cubic-bezier(.33,.05,.2,1)" });
      paintFan(key, animate);
      panel.hidden = !key;
      if (key) {
        const s = K.byKey(f, key);
        crumb.replaceChildren(el("b", {}, f.name), " › ", s.label);
        panel.replaceChildren(...sectionPanel(f, s, k => focus(k, true)));
        panel.scrollTop = 0;
        if (animate) K.anim(panel, [{ opacity: 0, transform: "translateX(24px)" }, { opacity: 1, transform: "none" }], { duration: 380, delay: 220, fill: "backwards" });
        if (animate) { const h = panel.querySelector("h2"); if (h) h.focus({ preventScroll: true }); }
      } else if (prev && nodes.get(prev) && animate) nodes.get(prev).focus({ preventScroll: true });
    }
    function paintFan(key, animate) {
      fan.replaceChildren();
      if (!key) return;
      const s = K.byKey(f, key), G = geometry();
      const items = s.docs.map(d => ({ d }));
      const exp = K.PRIMARY[key];
      if (exp && !docMade(s, exp)) items.push({ ghost: exp });
      if (!items.length) items.push({ ghost: "" });
      const n = items.length, span = Math.min(240, 60 * (n - 1));
      const rx = Math.max(150, Math.min(275, G.fx - 140)), ry = Math.max(120, Math.min(215, G.fy - 110, G.r.height - G.fy - 110));
      const nodeR = 22 * ZK * G.s0;
      const lines = S("svg", { class: "b1-fan-lines", width: Math.round(G.r.width), height: Math.round(G.r.height), "aria-hidden": "true" });
      // the target lock round the section
      const lock = S("g", { class: "b1-lock", transform: `translate(${G.fx.toFixed(1)} ${G.fy.toFixed(1)})` }, lines);
      const lr = nodeR + 14;
      S("circle", { r: lr.toFixed(1), class: "b1-lock-ring" }, lock);
      for (const a of [0, 90, 180, 270]) S("line", { x1: ((lr + 4) * Math.cos(rad(a))).toFixed(1), y1: ((lr + 4) * Math.sin(rad(a))).toFixed(1), x2: ((lr + 14) * Math.cos(rad(a))).toFixed(1), y2: ((lr + 14) * Math.sin(rad(a))).toFixed(1), class: "b1-lock-tick" }, lock);
      fan.append(lines);
      const cards = [];
      items.forEach((it, i) => {
        const a = rad(n === 1 ? 180 : 180 - span / 2 + (i * span) / (n - 1));
        const px = G.fx + rx * Math.cos(a), py = G.fy + ry * Math.sin(a);
        const lineG = S("g", { class: "b1-fan-l" + (it.ghost != null ? " ghost" : it.d.stale ? " stale" : "") }, lines);
        S("line", { x1: (G.fx + (lr + 2) * Math.cos(a)).toFixed(1), y1: (G.fy + (lr + 2) * Math.sin(a)).toFixed(1), x2: px.toFixed(1), y2: py.toFixed(1) }, lineG);
        S("circle", { cx: px.toFixed(1), cy: py.toFixed(1), r: 2.6 }, lineG);
        let c;
        if (it.ghost != null) {
          c = el("div", { class: "b1-card ghost" },
            el("span", { class: "b1-card-k" }, it.ghost || "No document"),
            el("span", { class: "b1-card-m" }, it.ghost ? (s.state === "blocked" ? "expected · not made yet: it can't start" : "expected · not made yet") : "This section makes no document of its own"));
        } else {
          const d = it.d;
          c = K.wireDoc(el("div", { class: "b1-card" + (d.stale ? " stale" : ""), "aria-label": d.doc },
            el("span", { class: "b1-card-k" }, d.doc, el("i", { "aria-hidden": "true" }, "⋯")),
            el("span", { class: "b1-card-m" }, [d.revision ? "revision " + d.revision : "", K.ago(d.updated)].filter(Boolean).join(" · ")),
            d.stale ? el("span", { class: "b1-card-stale" }, "⚠ out of date") : ""), f, d);
        }
        c.style.left = px.toFixed(1) + "px"; c.style.top = py.toFixed(1) + "px"; // CSSOM
        fan.append(c);
        cards.push([c, px - G.fx, py - G.fy, i]);
      });
      // centre each card on its point, now its height is known
      for (const [c] of cards) c.style.marginTop = -(c.offsetHeight / 2) + "px";
      if (animate) {
        K.anim(lines, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 360, fill: "backwards" });
        for (const [c, dx, dy, i] of cards) K.anim(c, [{ opacity: 0, transform: `translate(${(-dx * 0.55).toFixed(1)}px, ${(-dy * 0.55).toFixed(1)}px) scale(.7)` }, { opacity: 1, transform: "translate(0px, 0px) scale(1)" }],
          { duration: 460, delay: 380 + i * 55, fill: "backwards" });
      }
    }

    const onKey = e => { if (e.key === "Escape" && cur && !document.querySelector(".kit-menu")) focus(null, true); };
    const onResize = () => { if (cur) { cam.style.transform = camFor(cur); paintFan(cur, false); } };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    if (zoomed[f.name]) focus(zoomed[f.name], false);
    return () => { window.removeEventListener("keydown", onKey, true); window.removeEventListener("resize", onResize); };
  }

  function stat(n, label, cls) { return el("div", { class: "b1-stat " + (cls || "") }, el("b", {}, n), el("span", {}, label)); }

  // the top-left readout: telemetry in the whole view, a back bar when the camera is on a section
  function readout(f, P, crumb, needs, back) {
    const last = P.history.slice(0, 2);
    const tally = [[P.doing, "in progress"], [P.running, "running"], [P.blocked, "can't start yet"], [P.stale, "out of date"], [P.skipped, "not needed"]].filter(([n]) => n);
    const runSec = f.sections.find(s => s.running);
    return el("section", { class: "b1-hud b1-readout", "aria-label": "The feature" },
      el("div", { class: "b1-ro-full" },
        el("div", { class: "b1-hud-h" }, "Feature · ", el("b", {}, f.name), el("span", { class: "grow" }),
          isMerged(f) ? el("span", { class: "b1-tag ok" }, "Merged") : "", f.live ? el("span", { class: "b1-tag live" }, el("i", { class: "b1-beat" }), "Live") : ""),
        el("div", { class: "b1-ro-title" }, f.title),
        el("div", { class: "b1-ro-sub" }, "updated " + K.ago(f.updated), " · ", el("code", {}, f.branch)),
        el("div", { class: "b1-stats" },
          stat(`${P.done}/${P.needed}`, "needed sections done"), stat(`${P.made}/${P.expected}`, "documents made"),
          f.units.total ? stat(`${f.units.done}/${f.units.total}`, "work units") : "", f.tasks.total ? stat(`${f.tasks.done}/${f.tasks.total}`, "tasks") : ""),
        tally.length ? el("div", { class: "b1-tally" }, tally.map(([n, l]) => el("span", {}, el("b", {}, String(n)), " " + l))) : "",
        f.live && runSec ? el("div", { class: "b1-ro-live" }, el("i", { class: "b1-beat" }),
          el("span", {}, el("b", {}, runSec.label), ` · ${K.MODE_WORDS[f.live.mode] || "Working"}${f.live.doing ? " · " + f.live.doing : ""}`),
          K.button({ label: "Open session", primary: true, act: `Opens the ${runSec.label} session's tab` })) : "",
        last.length ? el("ul", { class: "b1-ro-hist" }, last.map(e => el("li", {}, el("small", {}, K.ago(e.ago)), e.text))) : ""),
      el("div", { class: "b1-ro-zoom" },
        el("button", { type: "button", class: "b1-back", onclick: back, title: "Back to the whole feature (Esc)" }, "‹ Whole feature"),
        crumb, el("span", { class: "b1-esc" }, "Esc"),
        needs.length ? el("button", { type: "button", class: "b1-needchip", onclick: back, title: "Back to the whole feature, where what needs you is listed" }, `Needs you · ${needs.length}`) : ""));
  }

  function needsPanel(f, items) {
    return el("section", { class: "b1-hud b1-needs" + (items.length ? " alert" : " calm"), "aria-label": "Needs you" },
      el("div", { class: "b1-hud-h" }, el("i", { class: "b1-alert-dot" }), items.length ? `Needs you · ${items.length}` : "Needs you"),
      items.length ? items.map(it => el("div", { class: "b1-need k-" + it.kind },
        el("p", {}, it.text), it.why ? el("p", { class: "b1-why" }, it.why) : "",
        el("div", { class: "b1-need-acts" }, it.actions.map(a => K.button(a)))))
        : el("p", { class: "b1-calm" }, isMerged(f) ? "Nothing waits on you: the feature is merged." : "Nothing waits on you."));
  }

  function dock(f) {
    const dr = K.drawers(f);
    let open = null;
    const body = el("div", { class: "b1-hud b1-drawer", hidden: true, role: "tabpanel" });
    const bar = el("div", { class: "b1-dock", role: "tablist", "aria-label": "Drawers" }, el("span", { class: "b1-dock-k" }, "Drawers"),
      dr.map(d => el("button", { type: "button", role: "tab", "data-k": d.key, onclick: () => {
        open = open === d.key ? null : d.key;
        for (const b of bar.querySelectorAll("button")) { b.classList.toggle("on", b.dataset.k === open); b.setAttribute("aria-selected", String(b.dataset.k === open)); }
        body.hidden = !open;
        body.replaceChildren(...(open ? [el("div", { class: "b1-hud-h" }, d.label), d.node] : []));
        if (open) K.anim(body, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 240 });
      } }, d.label)));
    return el("div", { class: "b1-dockwrap" }, body, bar);
  }

  // the HUD panel for the section the camera is on
  function sectionPanel(f, s, go) {
    const st = K.stateOf(s), acts = K.actions(f, s), sess = K.session(f, s.key);
    const out = [];
    out.push(el("div", { class: "b1-sec-h st-" + st },
      mark(st, 34),
      el("div", { class: "b1-sec-t" }, el("h2", { tabindex: "-1" }, s.label, s.suggested ? el("em", {}, "suggested") : ""),
        el("div", { class: "b1-sec-w" }, K.word(s), s.why ? el("span", {}, " · " + s.why) : "")),
      el("label", { class: "b1-switch", title: s.lockedWhy || "Whether this feature needs the section" },
        el("input", { type: "checkbox", checked: s.state !== "skipped", onchange: e => K.toast(`${s.label} marked ${e.target.checked ? "needed" : "not needed"} (stages.sh, through /api/stages)`) }),
        el("span", { class: "b1-sw", "aria-hidden": "true" }), "Needed")));

    const openSess = acts.find(a => a.kind === "session");
    if (sess || s.running) out.push(el("div", { class: "b1-live" },
      el("div", { class: "b1-live-h" }, el("i", { class: "b1-beat" }), el("b", {}, "Running"), sess ? ` · ${K.MODE_WORDS[sess.mode] || "Working"}` : ""),
      sess ? el("div", { class: "b1-live-d" }, sess.doing || "", sess.since ? el("span", {}, ` · for ${sess.since}s`) : "") : el("div", { class: "b1-live-d" }, s.running.name),
      sess && (sess.agents || []).length ? el("div", { class: "b1-live-a" }, sess.agents.map(a => el("span", { class: "b1-tag" }, a))) : "",
      openSess ? K.button(openSess) : ""));

    if (s.state === "blocked") {
      const sup = K.byKey(f, s.supplies);
      out.push(el("div", { class: "b1-blocked" },
        el("div", { class: "b1-k" }, "Can't start yet"), el("p", {}, s.missing),
        sup ? el("div", { class: "b1-sup" }, "Supplied by ", el("button", { type: "button", class: "b1-link", onclick: () => go(sup.key) }, mark(K.stateOf(sup), 14), sup.label),
          el("span", {}, ` · ${K.word(sup).toLowerCase()}`)) : ""));
    }

    const ins = K.inputsOf(f, s.key);
    if (ins.length) out.push(el("div", { class: "b1-k" }, "Reads"), el("div", { class: "b1-reads" }, ins.map(x => {
      if (x.doc) {
        const chip = K.wireDoc(el("div", { class: "b1-rdoc" + (x.doc.stale ? " stale" : "") }, el("b", {}, x.doc.doc),
          el("span", {}, [x.doc.revision ? "rev " + x.doc.revision : "", K.ago(x.doc.updated)].filter(Boolean).join(" · ")), x.doc.stale ? el("em", {}, "⚠") : ""), f, x.doc);
        const from = x.doc.section ? K.byKey(f, x.doc.section) : null;
        return el("div", { class: "b1-read" }, chip, from ? el("button", { type: "button", class: "b1-link", onclick: () => go(from.key) }, "from " + from.label) : el("span", { class: "b1-src-note" }, "the source"));
      }
      const from = K.byKey(f, FROM_KIND[x.kind]);
      return el("div", { class: "b1-read missing" }, el("div", { class: "b1-rdoc ghost" }, el("b", {}, x.kind), el("span", {}, "not made yet")),
        from ? el("button", { type: "button", class: "b1-link", onclick: () => go(from.key) }, "comes from " + from.label) : "");
    })));

    out.push(el("div", { class: "b1-k" }, "Made", el("span", {}, s.docs.length ? ` · ${s.docs.length}, fanned out beside it` : " · nothing yet")));

    for (const x of s.stale || []) out.push(el("div", { class: "b1-stale" }, el("b", {}, "⚠ Possibly out of date"), el("p", {}, x.reason),
      x.units && x.units.length ? el("p", { class: "b1-dimp" }, "Units it may affect: " + x.units.join(", ")) : ""));

    if (s.key === "plan" && s.stages) out.push(el("div", { class: "b1-k" }, "Inside the plan"), el("ul", { class: "b1-stages" }, s.stages.map(r => {
      const c = /done/i.test(r.status) ? "done" : /progress/i.test(r.status) ? "now" : "";
      return el("li", { class: c }, el("i", {}), r.stage, el("small", {}, r.status || "not yet"));
    })));
    if (s.key === "review" && f.review.total) {
      const ph = ["Review", "Decide", "Apply", "Commit", "Merge"], at = { review: 0, decide: 1, apply: 2, commit: 3, merge: 4 }[f.review.phase] || 0;
      out.push(el("div", { class: "b1-k" }, "Review's phases", el("span", {}, ` · decided ${f.review.decided} of ${f.review.total}`)),
        el("ul", { class: "b1-stages" }, ph.map((p, i) => el("li", { class: i < at || (i === at && s.state === "done") ? "done" : i === at ? "now" : "" }, el("i", {}), p))));
    }
    if (s.key === "build" && f.unitList.length) out.push(el("div", { class: "b1-k" }, "Work units", el("span", {}, ` · ${f.units.done}/${f.units.total}`)), K.drawers(f).find(d => d.key === "build").node);
    if (s.key === "merge" && f.merge.state) out.push(el("div", { class: "b1-k" }, "Request"), el("p", { class: "b1-req" }, `!${f.merge.number} · ${f.merge.state}`, f.merge.open ? ` · ${f.merge.open} comments open` : ""));

    const rest = acts.filter(a => a.kind !== "session");
    out.push(el("div", { class: "b1-k" }, "Do"), rest.length || s.next
      ? el("div", { class: "kit-acts b1-acts" }, s.next ? el("span", { class: "kit-next" }, "Next: " + K.skillName(s.next)) : "", rest.map(a => K.button(a)))
      : el("p", { class: "b1-dimp" }, isMerged(f) ? "Nothing to do: the feature is merged." : s.state === "skipped" ? "Marked not needed. Tick Needed to bring it back." : "Nothing to start here now."));
    out.push(el("p", { class: "b1-foot" }, "Esc or ‹ Whole feature to move back out"));
    return out;
  }

  // ---------------------------------------------------------------- Features: a star map of small systems
  const MINI = 0.17;
  function system(f) {
    const P = K.progress(f), vis = K.visibleSections(f), n = K.needsYou(f).length, R = rng(hash(f.name) ^ 0x9e37);
    const b = el("button", { type: "button", class: "b1-sys" + (f.live ? " live" : "") + (isMerged(f) ? " merged" : ""), onclick: () => K.openFeature(f),
      title: `${f.name} · ${f.title}`, "aria-label": `${f.name}, ${f.title}: ${P.done} of ${P.needed} needed sections done${n ? `, ${n} need you` : ""}${f.live ? ", live" : ""}` });
    b.style.setProperty("--jx", ((R() - 0.5) * 28).toFixed(1) + "px");
    b.style.setProperty("--jy", ((R() - 0.5) * 30).toFixed(1) + "px");
    const sv = S("svg", { class: "b1-sys-svg", viewBox: "-90 -66 180 132", "aria-hidden": "true" });
    if (f.live) { S("circle", { r: 62, class: "b1-sys-glow" }, sv); S("circle", { r: 62, class: "b1-sys-glowline" }, sv); }
    S("ellipse", { rx: 58, ry: 44, class: "b1-sys-orbit" }, sv);
    for (const s of vis) {
      if (s.state !== "blocked" || !s.supplies || !vis.some(x => x.key === s.supplies)) continue;
      const [x1, y1] = POS[s.key], [x2, y2] = POS[s.supplies];
      S("line", { x1: x1 * MINI, y1: y1 * MINI, x2: x2 * MINI, y2: y2 * MINI, class: "b1-sys-teth" }, sv);
    }
    S("circle", { r: 26, fill: "url(#b1-g-core)", class: "b1-sys-cglow" }, sv);
    const ring = Math.max(1, P.needed);
    for (let i = 0; i < ring; i++) S("path", { d: arc(15, -90 + (i * 360) / ring + 6, -90 + ((i + 1) * 360) / ring - 6), class: "b1-core-seg mini" + (i < P.done ? " on" : "") }, sv);
    S("circle", { r: 9, class: "b1-core-disc mini" }, sv);
    for (const s of vis) {
      const st = K.stateOf(s), [x, y] = POS[s.key].map(v => v * MINI);
      const g = S("g", { class: "b1-dot st-" + st, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, sv);
      if (st === "done" || st === "stale") S("circle", { r: 11, fill: `url(#b1-g-${st === "done" ? "lit" : "warn"})` }, g);
      if (st === "doing" || st === "running") S("circle", { r: 12, fill: "url(#b1-g-doing)" }, g);
      S("circle", { class: "b1-ring", r: 5 }, g);
      if (["done", "stale", "doing", "running"].includes(st)) S("circle", { class: "b1-disc", r: 3 }, g);
      if (st === "blocked") S("line", { class: "b1-bar", x1: -2.6, y1: 2.6, x2: 2.6, y2: -2.6 }, g);
      if (s.running) S("circle", { class: "b1-track run", r: 8.5 }, g);
      const L = Math.hypot(x, y) || 1, ux = x / L, uy = y / L;
      const lx = ux * 12, ly = uy * 12 + 3;
      S("text", { class: "b1-dot-l", x: lx.toFixed(1), y: ly.toFixed(1), "text-anchor": Math.abs(ux) > 0.45 ? (ux > 0 ? "start" : "end") : "middle", text: ABBR[s.key] }, g);
      S("title", { text: `${s.label}: ${K.word(s)}` }, g);
    }
    b.append(sv, el("div", { class: "b1-sys-t" },
      el("b", {}, f.name), el("span", { class: "b1-sys-title" }, f.title),
      el("span", { class: "b1-sys-m" }, `${P.done}/${P.needed} sections · ${P.made}/${P.expected} docs · ${K.ago(f.updated)}`),
      f.live ? el("span", { class: "b1-sys-live" }, el("i", { class: "b1-beat" }), `${K.MODE_WORDS[f.live.mode] || "Working"} · ${f.live.doing || ""}`) :
        isMerged(f) ? el("span", { class: "b1-sys-ok" }, `Merged · !${f.merge.number}`) : f.merge.state === "opened" ? el("span", { class: "b1-sys-m" }, `Request !${f.merge.number} open`) : ""),
      n ? el("span", { class: "b1-sys-need", title: `${n} ${n === 1 ? "thing needs" : "things need"} you` }, String(n)) : "");
    return b;
  }

  function features(host, ctx) {
    const root = el("div", { class: "b1 b1-fp" });
    root.append(starfield(4711), defsSvg());
    const live = ctx.features.filter(f => f.live).length, needN = ctx.features.filter(f => K.needsYou(f).length).length;
    const inner = el("div", { class: "b1-page" },
      el("header", { class: "b1-hud b1-bar" },
        el("div", { class: "b1-bar-t" }, el("div", { class: "b1-hud-h" }, "Star map"), el("h2", {}, "Features")),
        stat(String(ctx.features.length), "features"), stat(String(live), "live sessions", "live"), stat(String(needN), "need you", "warn"),
        el("span", { class: "grow" }), legend("b1-bar-legend"),
        el("button", { type: "button", class: "primary", onclick: () => K.toast("Opens the New feature form") }, "New feature…")),
      el("div", { class: "b1-fp-grid" }, ctx.features.map(system)),
      ctx.archived.length ? el("section", { class: "b1-dormant", "aria-label": "Archived features" },
        el("div", { class: "b1-hud-h" }, `Archived · ${ctx.archived.length}`),
        ctx.archived.map(a => el("button", { type: "button", class: "b1-arch", onclick: () => K.toast(`Opens archived ${a.name} (read only), or restores it`) },
          el("i", {}), el("b", {}, a.name), el("span", {}, a.title), el("small", {}, K.ago(a.updated))))) : "");
    root.append(inner);
    host.append(root);
  }

  // ---------------------------------------------------------------- the Engineering home: a mission console
  function home(host, ctx) {
    const root = el("div", { class: "b1 b1-home" });
    root.append(starfield(9001), defsSvg());
    let effort = ctx.home.intake.effort || "Medium";
    const seg = el("div", { class: "b1-effort", role: "radiogroup", "aria-label": "Effort" });
    const paintSeg = () => seg.replaceChildren(...["Low", "Medium", "High"].map(e => el("button", { type: "button", role: "radio", "aria-checked": String(e === effort), class: e === effort ? "on" : "",
      onclick: () => { effort = e; paintSeg(); } }, el("i", {}), e)));
    paintSeg();
    const box = el("textarea", { class: "b1-task", rows: "2", placeholder: ctx.home.intake.placeholder, "aria-label": "Type a task" });
    const consoleBox = el("section", { class: "b1-hud b1-console", "aria-label": "New task" },
      el("div", { class: "b1-hud-h" }, "Mission console", el("span", { class: "grow" }), el("span", { class: "b1-dimh" }, ctx.features.length + " features in flight")),
      el("label", { class: "b1-console-q" }, "What's the task?"),
      box,
      el("div", { class: "b1-console-f" }, el("span", { class: "b1-k" }, "Effort"), seg, el("span", { class: "grow" }),
        el("button", { type: "button", class: "primary b1-go", onclick: () => K.toast(`Sends the task to Tatty at ${effort} effort: he asks what he needs, then sets it up as a feature (intake)`) }, "Go")));

    const liveFs = ctx.features.filter(f => f.live);
    const running = el("section", { class: "b1-hud b1-panel" }, el("div", { class: "b1-hud-h" }, el("i", { class: "b1-beat" }), `Running now · ${liveFs.length}`),
      liveFs.length ? liveFs.map(f => el("div", { class: "b1-run" },
        el("button", { type: "button", class: "b1-run-f", onclick: () => K.openFeature(f) }, el("b", {}, f.name), el("span", {}, f.title)),
        el("div", { class: "b1-run-d" }, el("b", {}, (K.byKey(f, f.live.section) || {}).label || "Session"), ` · ${K.MODE_WORDS[f.live.mode] || "Working"} · ${f.live.doing || ""}`, f.live.since ? el("small", {}, ` · ${f.live.since}s`) : ""),
        K.button({ label: "Open session", act: `Opens ${f.live.name}'s tab` }))) : el("p", { class: "b1-calm" }, "No session is running."));

    const needFs = ctx.features.map(f => [f, K.needsYou(f)]).filter(([, it]) => it.length);
    const needs = el("section", { class: "b1-hud b1-panel b1-needs-x" + (needFs.length ? " alert" : "") },
      el("div", { class: "b1-hud-h" }, el("i", { class: "b1-alert-dot" }), `Needs you · ${needFs.reduce((a, [, it]) => a + it.length, 0)}`),
      needFs.length ? needFs.map(([f, items]) => el("div", { class: "b1-nf" },
        el("button", { type: "button", class: "b1-run-f", onclick: () => K.openFeature(f) }, el("b", {}, f.name), el("span", {}, f.title)),
        items.map(it => el("div", { class: "b1-need row" }, el("p", {}, it.text), el("div", { class: "b1-need-acts" }, it.actions.slice(0, 2).map(a => K.button(a))))))) : el("p", { class: "b1-calm" }, "Nothing waits on you."));

    const recent = ctx.features.flatMap(f => f.docList.map(d => ({ f, d }))).sort((a, b) => a.d.updated - b.d.updated).slice(0, 6);
    const docs = el("section", { class: "b1-hud b1-panel" }, el("div", { class: "b1-hud-h" }, "Recently made"),
      el("div", { class: "b1-beacons" }, recent.map(({ f, d }) => K.wireDoc(el("div", { class: "b1-beacon" + (d.stale ? " stale" : "") },
        el("i", { "aria-hidden": "true" }), el("b", {}, d.doc), el("span", {}, `${f.name} · ${d.revision ? "rev " + d.revision + " · " : ""}${K.ago(d.updated)}`), d.stale ? el("em", {}, "⚠ out of date") : ""), f, d))));

    const tiles = el("nav", { class: "b1-tiles", "aria-label": "Places" }, el("div", { class: "b1-hud-h" }, "Places"), ctx.home.tiles.map(t => el("button", { type: "button", class: "b1-tile",
      onclick: () => t.label === "Features" ? K.go("features") : K.toast("Opens " + t.label) }, K.icon(t.icon), el("b", {}, t.label), el("span", {}, t.blurb))));

    // the console sits on a faint observatory dial (static)
    const dial = S("svg", { class: "b1-dial", viewBox: "-500 -500 1000 1000", "aria-hidden": "true" });
    for (const r of [180, 300, 430]) S("circle", { r, class: "b1-orbit" + (r === 300 ? " mid" : "") }, dial);
    for (let a = 0; a < 360; a += 6) {
      const long = a % 30 === 0, r1 = long ? 452 : 442;
      S("line", { x1: (430 * Math.cos(rad(a))).toFixed(1), y1: (430 * Math.sin(rad(a))).toFixed(1), x2: (r1 * Math.cos(rad(a))).toFixed(1), y2: (r1 * Math.sin(rad(a))).toFixed(1), class: "b1-tick" + (long ? " long" : "") }, dial);
    }
    root.append(dial, el("div", { class: "b1-page b1-home-in" }, consoleBox,
      el("div", { class: "b1-home-grid" }, el("div", { class: "b1-col" }, running, docs), needs, tiles)));
    host.append(root);
  }

  window.Board.register({
    id: "b1", name: "Constellation", kind: "bold",
    tagline: "The feature is a core; its sections hang around it like a star chart, and the camera moves in on the one you pick.",
    note: {
      idea: "An observatory view of one feature. The feature is a glowing core in the middle, ringed by how many of its needed sections are done. Its sections are bodies placed around it by a fixed chart, so each always sits in the same spot and you learn the shape. Done ones are lit, one in progress glows, a running one has a comet going round it, one that can't start is dim and tethered, and one that isn't needed is a faint outline. Click a section and the camera moves in on it: its documents fan out as labelled cards and a HUD panel holds its state, buttons and session.",
      nonlinear: "There is no line to read along. The sections sit around the core in a chart that is deliberately not the workflow's order, and the only lines between them are tethers: a section that can't start is tied by a dashed line to the section that supplies what it needs, labelled with what is missing (needs a signed-off plan). Debug done before Explore, or Review under way with Build not finished, just lights different bodies.",
      docs: "Every document is a small satellite of the section that made it, amber when the document itself is out of date; the Ticket is a bright source star beside the core. Hover shows a document's first lines; on a section, the documents fan out as cards with kind, revision, age and the out-of-date flag, plus a ghost card for the document it is expected to make and hasn't. The HUD lists what the section reads and which section each came from.",
      progress: "The ring round the core has one segment per needed section, lit for each done (a count, not an order); a ring of beads inside counts documents made of those expected. The top-left readout gives the same numbers with work units, tasks, a tally (in progress, can't start, out of date, not needed) and the last two things that happened.",
      handon: "Every satellite, fanned card, Reads chip and the Ticket opens the shared hand-on menu: Open, Open in side panel, Copy path, Side chat about it, Start <the sections that read it> from it, Take to a feature…, Break into user stories….",
      reuses: "Only what sections_of() and /api/feature give today: section state, missing/supplies, docs with their stale flags, the chain buttons (sectionButtons), the attention strip's items (as the Needs you panel), plan stages and review phase, and the dock drawers (as the HUD dock).",
      build: "One SVG scene per feature with a fixed chart of positions, a camera group moved by a CSS transform, and HTML overlays for the HUD, the fanned cards and the drawers. The Features star map is a grid of small inline SVGs; the home is ordinary panels on the same sky. A few days, mostly in drawing and in keeping the overlays clear of each other at small window sizes.",
      risk: "Motion is gated on the board's switch and uses transform and opacity only. Continuous motion is small: one comet group turning on a running section, a soft opacity breath on an in-progress halo and the live beats. The far star layer drifts one pixel every few seconds (stepped), so Remote Desktop sees a few tiny changes, never a moving full screen. The camera move is a 0.7 s transform on one SVG group, instant with motion off. Glows are static gradients, never animated blurs.",
    },
    render: { overview, features, home },
  });
})();
