// A document viewer (dv-kit.js and the dv-*.js viewers) on the feature page, for features.js's showDoc: the
// feature's models from /api/doc/models (kept until the feature's documents change), the ctx a viewer draws
// with, the head's depth and layout switches, the reading time and the documents strip, the Trace drawer
// beside the viewer, and landing on an item (an ID, a "#anchor", a heading's words or a ^block).
// A kind with no viewer, a document the server has no model for, or a viewer that fails, falls back to the
// plain markdown page (showDoc does that when dvDoc's draw says no).
// Uses app.js's el and api, features.js's featureHref and norm, and split.js's openInPane, at call time.
"use strict";

const DV_DEPTHS = [["gist", "Gist", "One screen: what it is, where it stands, what needs you"],
  ["read", "Read", "The plain-English layer, the decisions and the outcomes"],
  ["full", "Everything", "Also the detail written for the agents"]];
// The order the documents are written in, for the strip under the title
const DV_FAMILY = [["Ticket"], ["Focus Log"], ["Familiarisation"], ["Debug Log"], ["Debug Report"], ["Tech Plan", "Plan"],
  ["Tech Proposals", "Proposals"], ["Challenges"], ["Future Iterations", "Later"], ["Lite Brief"], ["Task Breakdown", "Breakdown"],
  ["Task Status", "Status"], ["Review Suggestions", "Review"]];
// The working notes that have a viewer, by their path in the feature's folder
const DV_NOTES = [["Focus Log", /^\.tt\/[^/]+ - Familiarisation\/focus-log\.md$/i], ["Debug Log", /^\.tt\/[^/]+ - Debug\/debug-log\.md$/i],
  ["Questions", /^\.tt\/[^/]+ - Questions\/([^/]+)\.md$/i]];

const dvModels = new Map(); // feature name -> { sig, data }; data null when the server has none to give
const dvStates = new Map(); // "<feature>/<file>" -> { ui (the viewer's), trace (the ID the drawer shows) }, for the session

// The kind (and a question list's name) a document has for the viewers, or null: a document's kind as
// /api/feature names it (meta.doc), or a working note's from its path.
function dvKindOf(meta, file) {
  if (!file) return null;
  if (!file.startsWith(".tt/")) return meta && meta.doc && meta.prefix ? { kind: meta.doc, name: "" } : null;
  for (const [kind, rx] of DV_NOTES) {
    const m = file.match(rx);
    if (m) return { kind, name: kind === "Questions" ? m[1] : "" };
  }
  return null;
}
const dvViewer = k => (k && window.DV && window.DV.viewers[k.kind]) || null;

// What the feature's documents were when its models were read: a change to any of them reads them again
const dvSig = f => [...f.docList, ...f.notes].map(d => d.file + "@" + d.updated).join("|");

// The feature's models: { stamp, docs, models, errors, items }, or null (an older server, or a failure)
async function dvFeature(f, fresh) {
  const sig = dvSig(f);
  const hit = dvModels.get(f.name);
  if (hit && hit.sig === sig && !fresh) return hit.data;
  let data = null;
  try { data = await api("/api/doc/models?name=" + encodeURIComponent(f.name)); } catch { data = null; }
  if (data && !Array.isArray(data.docs)) data = null;
  dvModels.set(f.name, { sig, data });
  return data;
}
// The models were read before this document last changed (an edit saved, a session writing it)
function dvStale(data, file, updated) {
  const d = data && data.docs.find(x => x.file === file);
  return !!d && updated != null && Math.abs((d.updated || 0) - updated) > 1;
}

addEventListener("hashchange", () => { if (window.K) K.closePeek(); });

// One document drawn by its viewer. o: { f, file, kind, name, data, head (the .doc-head to fill),
// fallback (draws the plain markdown into a node: for a viewer that fails on a redraw) }.
// Returns { wrap (the body with the Trace drawer beside it), draw(body, at) -> true, or false to fall back,
// land(at) -> true when it handled the landing, show(on), update(data) } or null when there is no viewer.
function dvDoc(o) {
  const { f, file, kind, name, head } = o;
  const viewer = window.DV && DV.viewers[kind];
  if (!viewer) return null;
  let data = o.data;
  const skey = f.name + "/" + file;
  if (!dvStates.has(skey)) dvStates.set(skey, { ui: {}, trace: "" });
  const state = dvStates.get(skey);
  const depthKey = "tt-dv-depth:" + kind, layoutKey = "tt-dv-layout:" + kind;
  const depthOf = () => { const z = localStorage.getItem(depthKey); return DV_DEPTHS.some(([d]) => d === z) ? z : "read"; };
  const layoutOf = () => {
    const ls = viewer.layouts;
    if (!ls || !ls.length) return "";
    const l = localStorage.getItem(layoutKey);
    return ls.some(([x]) => x === l) ? l : ls[0][0];
  };
  let target = null;   // the body drawn into
  let landing = "";    // the at the last draw was asked to land on (a tabbed viewer opens the tab that holds it)
  let drawn = false;   // the viewer's output is on screen (not the fallback)
  const ctx = {
    feature: f.name, kind, name, ui: state.ui, moment: "now",
    get info() { return { key: f.name, title: f.title || "", docs: data.docs }; },
    get items() { return data.items || {}; },
    get depth() { return depthOf(); },
    get layout() { return layoutOf(); },
    get at() { return landing; },
    model: k => ((data.errors || {})[k] ? null : (data.models || {})[k] || null),
    redraw: () => { draw(target, ""); },
    setDepth: (z, at) => { localStorage.setItem(depthKey, z); draw(target, at || ""); if (at) land(at); },
    open: (k, at, n) => open(k, at, n),
    trace: id => { state.trace = id; drawTrace(); },
  };

  // ---------------------------------------------------------------- the head
  const traceEl = el("aside", { class: "dv-trace", hidden: true, "aria-label": "Trace" });
  const depthBox = el("div", { class: "dv-depth", role: "group", "aria-label": "How much to show" },
    el("span", { class: "dv-depth-label" }, "Show"),
    DV_DEPTHS.map(([id, label, title]) => el("button", { type: "button", class: "mode-btn", "data-depth": id, title,
      onclick: () => { if (depthOf() === id) return; localStorage.setItem(depthKey, id); draw(target, ""); } }, label)));
  const layoutBox = viewer.layouts && viewer.layouts.length > 1 ? el("div", { class: "dv-depth dv-layout", role: "group", "aria-label": "Layout" },
    el("span", { class: "dv-depth-label" }, "Layout"),
    viewer.layouts.map(([id, label]) => el("button", { type: "button", class: "mode-btn", "data-layout": id,
      onclick: () => { if (layoutOf() === id) return; localStorage.setItem(layoutKey, id); draw(target, ""); } }, label))) : null;
  const reading = el("span", { class: "dim small dv-reading" });
  let family = el("nav", { class: "dv-family", "aria-label": "This feature's documents" });
  const drawFamily = () => {
    const docs = data.docs.filter(x => !x.note || x.kind === "Focus Log" || x.kind === "Debug Log");
    const present = DV_FAMILY.map(([k, short]) => [k, short, docs.find(x => x.kind === k)]).filter(([, , d]) => d);
    family.replaceChildren(...present.flatMap(([k, short, d], i) => {
      const a = el("a", { href: featureHref(f.name, d.file), class: "dv-fam" + (k === kind ? " on" : ""), title: k }, short || k);
      a.addEventListener("click", e => { if (typeof openInPane === "function" && openInPane(f.name, d.file, "")) e.preventDefault(); });
      return [i ? el("span", { class: "dv-fam-sep" }, "›") : "", a];
    }));
  };
  drawFamily();
  // after the View | Edit switch: the depth (and layout) switches; after the "changed" line: the reading time
  const toggle = head.querySelector(".mode-toggle");
  if (toggle) toggle.after(...[depthBox, layoutBox].filter(Boolean)); else head.append(...[depthBox, layoutBox].filter(Boolean));
  const changed = head.querySelector(".doc-changed");
  if (changed) changed.after(reading); else head.append(reading);
  head.append(family);

  function show(on) {
    for (const n of [depthBox, layoutBox, reading, family]) if (n) n.hidden = !on;
    head.classList.toggle("dv-head", on);
    if (!on) { traceEl.hidden = true; drawn = false; }
  }
  const markHead = () => {
    for (const b of depthBox.querySelectorAll("[data-depth]")) b.classList.toggle("on", b.dataset.depth === depthOf());
    if (layoutBox) for (const b of layoutBox.querySelectorAll("[data-layout]")) b.classList.toggle("on", b.dataset.layout === layoutOf());
  };

  // ---------------------------------------------------------------- drawing
  function draw(body, at) {
    if (!body) return false;
    target = body;
    landing = at || "";
    const model = ctx.model(kind);
    const doc = data.docs.find(x => x.file === file);
    if (!model || !doc) { drawn = false; return false; }
    K.closePeek();
    let node;
    try { node = viewer.render(model, ctx); } catch (e) {
      console.warn(`${kind} viewer failed; showing the markdown`, e);
      drawn = false;
      if (o.fallback && body.isConnected) { body.replaceChildren(o.fallback()); show(false); }
      return false;
    }
    body.replaceChildren(node);
    if (node.nodeType === 1 && typeof setContextMenu === "function") setContextMenu(node, linkMenu);
    drawn = true;
    show(true);
    markHead();
    const words = ((body.innerText || body.textContent || "").match(/\S+/g) || []).length;
    reading.textContent = `≈ ${K.minutes(words)} to read as shown · the file ≈ ${K.minutes(doc.words || 0)}`;
    drawTrace();
    return true;
  }
  function drawTrace() {
    const id = state.trace;
    traceEl.hidden = !id || !drawn;
    if (!id || !drawn) { traceEl.replaceChildren(); return; }
    traceEl.style.top = Math.max(0, head.offsetHeight - 4) + "px"; // held just under the head as the page scrolls
    traceEl.replaceChildren(
      el("div", { class: "dv-trace-top" }, el("b", {}, "Trace"), el("span", { class: "dim small" }, "what it touches across the documents"),
        el("button", { type: "button", class: "x", "aria-label": "Close the trace", onclick: () => { state.trace = ""; drawTrace(); } }, "×")),
      K.traceBody(ctx, id));
    traceEl.scrollTop = 0;
  }

  // ---------------------------------------------------------------- going places
  function open(k, at, n) {
    K.closePeek();
    const d = data.docs.find(x => x.kind === k && (!n || x.name === n)) || data.docs.find(x => x.kind === k);
    if (!d) { missing(`This feature has no ${k}.`); return; }
    if (d.file === file) { if (at) land(at); return; }
    if (typeof openInPane === "function" && openInPane(f.name, d.file, at || "")) return;
    location.hash = featureHref(f.name, d.file, at || "");
  }
  // Right-clicking an ID or a document link in the viewer: split.js's ways to open it (an ID can also be
  // traced); anywhere else in it, the page's usual menu (null)
  function linkMenu(e) {
    K.closePeek();
    const a = e.target.closest && e.target.closest("a.dv-id, a.dv-doclink");
    if (!a || typeof linkItems !== "function") return null;
    if (a.classList.contains("dv-id")) {
      const id = a.dataset.ref, it = ctx.items[id];
      const d = it && data.docs.find(x => x.kind === it.kind);
      if (!d) return null;
      return { items: [...linkItems({ name: f.name, file: d.file, at: id }),
        { label: "Trace its links", ok: true, title: "What it touches across the documents", run: () => ctx.trace(id) }],
        label: "Open this link", heading: id };
    }
    const d = data.docs.find(x => x.kind === a.dataset.kind);
    return d ? { items: linkItems({ name: f.name, file: d.file, at: a.dataset.at || "" }), label: "Open this link" } : null;
  }
  function missing(text) {
    const old = head.querySelector(".at-missing");
    if (old) old.remove();
    head.append(el("span", { class: "at-missing small st missing" }, text));
  }
  // The element an at names in the viewer's output, or null
  function find(at) {
    const root = target;
    if (!root || !at) return null;
    const q = (attr, v) => root.querySelector(`[${attr}="${CSS.escape(v)}"]`);
    if (at.startsWith("#")) { const s = at.slice(1); return q("data-anchor", s) || q("data-id", s) || q("data-id", s.toUpperCase()); }
    const id = at.startsWith("^") ? at.slice(1).toUpperCase() : at; // a block id (^r1) is its item's ID
    const hit = q("data-id", id) || q("data-id", at);
    if (hit) return hit;
    // a heading's words: the anchor they make, or a section or row of that title
    const slug = at.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (slug && (q("data-anchor", slug) || q("data-id", slug))) return q("data-anchor", slug) || q("data-id", slug);
    const want = norm(at.split("#").pop());
    const title = [...root.querySelectorAll(".dv-sec > summary h2, .dv-row-title")].find(h => norm(h.textContent) === want);
    return title ? title.closest("details") : null;
  }
  // Scroll to what at names, opening whatever folds hold it, and flash it. A folded section draws its body
  // only when opened, so the folded ones are opened, looked in, and folded back unless they hold it (data-auto:
  // a fold opened or closed here, not by the reader, so the kit doesn't keep it).
  function land(at, opened) {
    if (!at || !target || !drawn) return;
    const old = head.querySelector(".at-missing");
    if (old) old.remove();
    let n = find(at);
    if (!n && !opened && landing !== at) { draw(target, at); n = find(at); } // a tabbed viewer opens the tab that holds it
    if (!n && !opened) {
      const shut = [...target.querySelectorAll("details.dv-sec:not([open])")];
      if (shut.length) { for (const d of shut) { d.dataset.auto = "1"; d.open = true; } setTimeout(() => land(at, shut), 80); return; }
    }
    for (const d of opened || []) if (!n || !d.contains(n)) { d.dataset.auto = "1"; d.open = false; }
    if (!n) { missing(`“${at}” isn't in this document; showing it from the top.`); return; }
    for (let p = n.parentElement; p && p !== target; p = p.parentElement) if (p.tagName === "DETAILS") p.open = true;
    if (n.tagName === "DETAILS") n.open = true;
    n.style.scrollMarginTop = head.offsetHeight + 8 + "px"; // clear of the head, which stays at the top
    n.scrollIntoView({ block: "start" });
    for (const x of target.querySelectorAll(".target-flash")) x.classList.remove("target-flash");
    void n.offsetWidth; // restart the highlight
    n.classList.add("target-flash");
    n.addEventListener("animationend", () => n.classList.remove("target-flash"), { once: true });
  }

  const wrap = body => {
    const w = el("div", { class: "dv-wrap" }, body, traceEl);
    // features.js's goToTarget asks the viewer first: true when it is on screen and took the landing
    w.dvLand = at => { if (!drawn || !at) return false; land(at); return true; };
    return w;
  };
  return {
    wrap, draw, land, show,
    get drawn() { return drawn; },
    update(next) { data = next; drawFamily(); },
  };
}
