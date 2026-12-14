// B3 · Kinetic glass deck: the feature as a hero (a big "done of needed" numeral) over a deck of glass
// section cards that sorts itself by what you can do now. Cards move to their new places when a state
// changes (FLIP), tilt under the pointer and turn over to show their documents. Under the deck a depth
// filmstrip holds every document; one can be dragged onto a section that reads it. Features is a
// masonry of glass cards; the Engineering home a big-type intake over glass panels. A slow gradient
// mesh (two pre-rendered layers, moved only by transform) sits behind all three.
"use strict";
(function () {
  const K = window.Kit, el = K.el;

  // What you can do with a section now; this, never a pipeline position, decides where its card lies.
  const GROUPS = [
    ["needs", "Needs you"], ["running", "Running"], ["ready", "Ready"], ["doing", "In progress"],
    ["blocked", "Can't start yet"], ["done", "Done"], ["skipped", "Not needed"],
  ];
  const GL = Object.fromEntries(GROUPS);
  const RANK = Object.fromEntries(GROUPS.map(([k], i) => [k, i]));
  // Which section a "needs you" item belongs to, so its card can say so (the banner stays the one place).
  const NEED_OF = { decide: "plan", gate: "plan", review: "review", unit: "build", answer: "build", validate: "build", mr: "merge" };
  const NEED_SHORT = {
    decide: n => `${n.n} decision${n.n === 1 ? "" : "s"}`, gate: () => "a break", review: n => `${n.n} suggestion${n.n === 1 ? "" : "s"}`,
    unit: () => "a unit gate", answer: () => "a unit to answer", validate: n => `${n.n} check${n.n === 1 ? "" : "s"}`, mr: () => "the request",
  };
  // "2 decisions, a break, 2 units to answer": the card's pointer to the banner, one phrase per kind
  function shortNeeds(items) {
    const by = new Map();
    for (const n of items) by.set(n.kind, (by.get(n.kind) || []).concat(n));
    return [...by].map(([k, ns]) => k === "answer" ? (ns.length === 1 ? "a unit to answer" : `${ns.length} units to answer`) : NEED_SHORT[k](ns[0])).join(", ");
  }
  // Which section makes a document kind (for "not made yet · made by …").
  const MAKER = Object.fromEntries(Object.entries(K.PRIMARY).map(([k, v]) => [v, k]));

  function groupOf(f, s, needs) {
    if (s.state !== "skipped" && needs.some(n => NEED_OF[n.kind] === s.key) && f.merge.state !== "merged") return "needs";
    if (s.running) return "running";
    if (s.state === "skipped") return "skipped";
    if (s.state === "blocked") return "blocked";
    if (s.state === "done" && !(s.stale || []).length) return "done";
    if (s.state === "doing" || (s.stale || []).length) return "doing";
    return "ready";
  }
  function sorted(f, needs, keys) {
    return K.visibleSections(f).map(s => ({ s, g: groupOf(f, s, needs) }))
      .sort((a, b) => RANK[a.g] - RANK[b.g] || (b.s.suggested ? 1 : 0) - (a.s.suggested ? 1 : 0) || keys.indexOf(a.s.key) - keys.indexOf(b.s.key));
  }

  // ---------------------------------------------------------------- shared parts
  // the gradient mesh: two large layers of soft blobs, drawn once and only ever moved by transform
  function mesh() {
    return el("div", { class: "b3-mesh", "aria-hidden": "true" }, el("div", { class: "b3-mesh-in" },
      el("div", { class: "b3-ml a" }, el("i", { class: "b3-bl b3-bl1" }), el("i", { class: "b3-bl b3-bl2" }), el("i", { class: "b3-bl b3-bl3" })),
      el("div", { class: "b3-ml b" }, el("i", { class: "b3-bl b3-bl4" }), el("i", { class: "b3-bl b3-bl5" })),
      el("div", { class: "b3-grid" })));
  }
  function shell(cls) {
    const page = el("div", { class: "b3-page" });
    return { root: el("div", { class: "b3 " + cls }, mesh(), page), page };
  }
  const meta = d => [d.revision ? "revision " + d.revision : "", K.ago(d.updated)].filter(Boolean).join(" · ");
  const secLabel = (f, key) => (K.byKey(f, key) || {}).label || "";
  const secs = n => n < 60 ? `${n}s` : `${Math.floor(n / 60)} min ${n % 60 ? (n % 60) + "s" : ""}`.trim();

  // a document row: kind, revision and age, and the stale flag on the document itself
  function docRow(f, d, extra) {
    return K.wireDoc(el("div", { class: "b3-doc" + (d.stale ? " stale" : "") },
      el("span", { class: "b3-doc-ic" }, K.icon("doc")),
      el("span", { class: "b3-doc-t" }, el("b", {}, d.doc), el("small", {}, meta(d), extra ? el("em", {}, " · " + extra) : "")),
      d.stale ? el("span", { class: "b3-doc-flag", title: d.stale }, "⚠ out of date") : ""), f, d);
  }
  // deal a set of nodes in: a short staggered rise (motion on only)
  function deal(nodes, from, step, delay0) {
    nodes.forEach((n, i) => K.anim(n, [{ opacity: 0, transform: from }, { opacity: 1, transform: "none" }],
      { duration: 620, delay: (delay0 || 0) + i * (step || 55), fill: "backwards", easing: "cubic-bezier(.16,.84,.24,1)" }));
  }

  // ---------------------------------------------------------------- the Overview
  let viewFor = "", overrides = new Map(), flipped = new Set(), stash = null;


  // the feature as drawn, with the person's Needed toggles applied (a mock: nothing is saved)
  function effective(f) {
    if (!overrides.size) return f;
    return Object.assign({}, f, { sections: f.sections.map(s => {
      if (!overrides.has(s.key)) return s;
      const on = overrides.get(s.key);
      if (!on && s.state !== "skipped") return Object.assign({}, s, { state: "skipped", skipped: "person", why: "Marked not needed", canStart: false, next: null, suggested: false, needed: false });
      if (on && s.state === "skipped") return Object.assign({}, s, { state: "todo", skipped: null, why: "", canStart: true, needed: true });
      return s;
    }) });
  }

  function overview(host, ctx) {
    const f = ctx.f, keys = ctx.D.KEYS;
    if (viewFor !== f.name) { viewFor = f.name; overrides = new Map(); flipped = new Set(); }
    const before = stash; stash = null;
    const needs = K.needsYou(f);
    const merged = f.merge.state === "merged";
    let fx = effective(f);

    const { root, page } = shell("b3-ov");
    const slots = new Map();

    // ---- the hero
    const ticket = f.docList.find(d => d.doc === "Ticket");
    const statBox = el("div", { class: "b3-stat b3-glass" });
    const sess0 = f.live;
    const dr = K.drawers(f);
    const pills = el("div", { class: "b3-pills", role: "toolbar", "aria-label": "Drawers" });
    const heroL = el("div", { class: "b3-hero-l" },
      el("div", { class: "b3-eyebrow" },
        el("span", { class: "b3-idchip" }, f.name),
        merged ? el("span", { class: "b3-okchip" }, "✓ Merged") : "",
        sess0 ? el("span", { class: "b3-livechip" }, el("i", { class: "b3-pulse" }), `${secLabel(f, sess0.section)} · ${K.MODE_WORDS[sess0.mode] || "Live"}`) : "",
        el("span", { class: "b3-when" }, "updated " + K.ago(f.updated))),
      el("h1", { class: "b3-h1" }, f.title),
      el("p", { class: "b3-ask" }, f.ask),
      ticket ? el("div", { class: "b3-srcline" }, el("span", { class: "b3-faint" }, "Source"),
        K.wireDoc(el("span", { class: "b3-srcdoc" }, K.icon("doc"), el("b", {}, "Ticket"), el("small", {}, K.ago(ticket.updated))), f, ticket),
        el("span", { class: "b3-faint" }, "Done when: " + f.done)) : "",
      pills);
    page.append(el("header", { class: "b3-hero" }, heroL, statBox));

    // ---- the drawers: glass pills that open one glass sheet
    const sheetBody = el("div", { class: "b3-sheet-b" });
    const sheetTitle = el("b", {});
    let openKey = null;
    const scrim = el("div", { class: "b3-scrim", hidden: true, onclick: () => openSheet(null) });
    const sheet = el("aside", { class: "b3-sheet b3-glass solid", hidden: true, role: "dialog", "aria-label": "Drawer" },
      el("div", { class: "b3-sheet-h" }, sheetTitle, el("button", { type: "button", class: "b3-x", "aria-label": "Close", onclick: () => openSheet(null) }, "×")), sheetBody);
    function openSheet(key) {
      openKey = openKey === key ? null : key;
      for (const b of pills.children) b.classList.toggle("on", b.dataset.k === openKey);
      sheet.hidden = scrim.hidden = !openKey;
      if (!openKey) return;
      const d = dr.find(x => x.key === openKey);
      sheetTitle.textContent = d.label;
      sheetBody.replaceChildren(d.node);
      K.anim(sheet, [{ opacity: 0, transform: "translateX(28px) scale(.98)" }, { opacity: 1, transform: "none" }], { duration: 360 });
    }
    const DR_IC = { merge: "⑂", session: "◉", build: "▤", timeline: "◷", usage: "◔" };
    pills.append(...dr.map(d => el("button", { type: "button", class: "b3-pill", "data-k": d.key, onclick: () => openSheet(d.key) }, el("span", { class: "b3-pill-i" }, DR_IC[d.key] || "•"), d.label)));
    const onKey = e => { if (e.key === "Escape" && openKey) openSheet(null); };
    document.addEventListener("keydown", onKey);

    // ---- needs you: one glowing banner, the only place the items and their buttons live
    const banner = needs.length
      ? el("section", { class: "b3-needs", "aria-label": "Needs you" }, el("div", { class: "b3-needs-glow" }),
        el("div", { class: "b3-needs-h" }, el("span", { class: "b3-needs-n" }, String(needs.length)),
          el("div", {}, el("b", {}, "Needs you"), el("small", {}, "Everything waiting on you, in one place"))),
        el("div", { class: "b3-needs-list" }, needs.map(it => el("div", { class: "b3-nrow k-" + it.kind },
          NEED_OF[it.kind] ? el("button", { type: "button", class: "b3-nsec", title: "Show its card", onclick: () => ping(NEED_OF[it.kind]) }, secLabel(f, NEED_OF[it.kind])) : el("span", { class: "b3-nsec" }, "Feature"),
          el("span", { class: "b3-ntext" }, it.text, it.why ? el("small", {}, " · " + it.why) : ""),
          el("span", { class: "b3-nacts" }, it.actions.map(a => K.button(a, "b3-btn")))))))
      : el("section", { class: "b3-calm" }, el("span", { class: "b3-calm-i" }, "✓"), merged ? "Merged. Nothing waits on you." : "Nothing waits on you right now.");
    page.append(banner);

    // ---- the deck
    const legend = el("div", { class: "b3-legend" });
    const deck = el("div", { class: "b3-deck", role: "list", "aria-label": "Sections, sorted by what you can do now" });
    page.append(el("div", { class: "b3-deck-h" },
      el("div", {}, el("h2", { class: "b3-h2" }, "Sections"),
        el("p", { class: "b3-caption" }, el("span", { class: "b3-sortmark", "aria-hidden": "true" }, "⇅"), "Sorted by what you can do now, not by any order. Turn a card over for its documents.")),
      legend), deck);

    function ping(key) {
      const slot = slots.get(key);
      if (!slot) return;
      slot.scrollIntoView({ block: "nearest", behavior: K.motion() ? "smooth" : "auto" });
      mark(key, "Here");
      K.later(() => mark(null), 1400);
      K.anim(slot, [{ transform: "none" }, { transform: "translateY(-8px) scale(1.02)" }, { transform: "none" }], { duration: 700 });
    }
    function mark(key, text) {
      for (const [k, slot] of slots) {
        const on = k === key;
        slot.classList.toggle("b3-supplier", on);
        if (on) slot.querySelector(".b3-cue-t").textContent = text || "";
      }
    }
    const flipOf = key => {
      const slot = slots.get(key);
      const fl = slot && slot.querySelector(".b3-flip");
      if (!fl) return;
      const on = !flipped.has(key);
      if (on) flipped.add(key); else flipped.delete(key);
      setFlip(fl, on);
    };
    function setFlip(fl, on) {
      fl.classList.toggle("on", on);
      fl.querySelector(".b3-front").inert = on;
      fl.querySelector(".b3-back").inert = !on;
    }

    function card(s, g) {
      const st = K.stateOf(s);
      const acts = K.actions(fx, s);
      const sess = K.session(f, s.key);
      const mine = needs.filter(n => NEED_OF[n.kind] === s.key);
      const docs = s.docs;
      const flipBtn = (label, cls) => el("button", { type: "button", class: "b3-flipbtn " + (cls || ""), title: "Turn the card over", onclick: () => flipOf(s.key) }, label);
      const front = el("div", { class: `b3-face b3-front g-${g} st-${st}` },
        s.running ? el("div", { class: "b3-scan", "aria-hidden": "true" }, el("i")) : "",
        el("div", { class: "b3-shine", "aria-hidden": "true" }),
        el("div", { class: "b3-ctop" },
          el("span", { class: "b3-glabel g-" + g }, el("i"), GL[g] + (s.running && g !== "running" ? " · running" : "") + (g === "doing" && s.state === "done" ? " · out of date" : "")),
          s.suggested ? el("span", { class: "b3-sugg" }, "Suggested") : "",
          el("span", { class: "grow" }),
          flipBtn(el("span", {}, "↻ ", docs.length ? `${docs.length} doc${docs.length === 1 ? "" : "s"}` : "Inputs"))),
        el("div", { class: "b3-chead" }, el("span", { class: "b3-glyph st-" + st }, K.glyph(s)), el("h3", {}, s.label)),
        el("div", { class: "b3-word st-" + st }, K.word(s), s.why ? el("span", {}, " · " + s.why) : ""));

      if ((s.stale || []).length) front.append(el("div", { class: "b3-stalef" }, "⚠ ", s.stale[0].reason.split(";")[0].replace(/\.$/, ""), " ", el("button", { type: "button", class: "b3-link", onclick: () => flipOf(s.key) }, "why")));

      if (s.running) {
        const open = acts.find(a => a.kind === "session");
        front.append(el("div", { class: "b3-live" }, el("i", { class: "b3-pulse" }),
          el("div", { class: "b3-live-t" }, el("b", {}, sess ? K.MODE_WORDS[sess.mode] || "Working" : "Running"),
            el("span", {}, sess ? [sess.doing, sess.since ? "for " + secs(sess.since) : ""].filter(Boolean).join(" · ") : s.running.name),
            sess && (sess.agents || []).length ? el("span", { class: "b3-agents" }, sess.agents.map(a => el("em", {}, a))) : ""),
          open ? K.button(open, "b3-btn") : ""));
      }
      if (mine.length) front.append(el("button", { type: "button", class: "b3-wants", onclick: () => { banner.scrollIntoView({ block: "nearest", behavior: K.motion() ? "smooth" : "auto" }); K.anim(banner, [{ transform: "none" }, { transform: "scale(1.012)" }, { transform: "none" }], { duration: 600 }); } },
        el("span", {}, "Waiting on you: " + shortNeeds(mine)), el("b", { "aria-hidden": "true" }, "↑")));

      if (s.state === "blocked") {
        const sup = K.byKey(fx, s.supplies);
        let supAct = acts.find(a => a.kind === "supply");
        if (supAct && sup && sup.state === "blocked") supAct = Object.assign({}, supAct, { disabled: true, reason: `${sup.label} can't start yet either` });
        front.append(el("div", { class: "b3-need", onpointerenter: () => sup && mark(sup.key, `Supplies what ${s.label} needs`), onpointerleave: () => mark(null) },
          el("div", { class: "b3-need-h" }, "What it needs"),
          el("div", { class: "b3-need-t" }, s.missing.replace(/\.$/, ""), sup ? [el("span", { class: "b3-faint" }, " · from "), el("button", { type: "button", class: "b3-link strong", onclick: () => ping(sup.key) }, sup.label)] : ""),
          sup ? el("div", { class: "b3-need-s" }, el("span", { class: "b3-glyph sm st-" + K.stateOf(sup) }, K.glyph(sup)),
            sup.state === "blocked" ? `${sup.label} can't start yet either: ${sup.missing.replace(/^Needs/, "it needs").replace(/\.$/, "")}` : `${sup.label} is ${K.word(sup).toLowerCase()}`) : "",
          supAct ? el("div", { class: "b3-need-a" }, K.button(supAct, "b3-btn")) : ""));
      }

      // a section you could start now says what it would read, and whether each input is there
      if (g === "ready") {
        const ins = K.inputsOf(fx, s.key);
        if (ins.length) front.append(el("div", { class: "b3-inner" }, el("div", { class: "b3-mini-h" }, "It would read"),
          el("div", { class: "b3-reads" }, ins.map(x => x.doc
            ? K.wireDoc(el("span", { class: "b3-read" }, el("i", { class: "ok" }, "✓"), x.doc.doc, el("small", {}, x.doc.section ? secLabel(f, x.doc.section) : "source")), fx, x.doc)
            : el("span", { class: "b3-read missing" }, el("i", {}, "○"), x.kind, el("small", {}, "not made yet"))))));
      }
      if (s.key === "plan" && s.stages) {
        const now = s.stages.find(r => /progress/i.test(r.status));
        front.append(el("div", { class: "b3-inner" }, el("div", { class: "b3-mini-h" }, "Inside the plan", el("span", {}, now ? "now: " + now.stage : `${s.stages.filter(r => /done/i.test(r.status)).length} of ${s.stages.length} closed`)),
          el("div", { class: "b3-stg-grid" }, s.stages.map(r => el("span", { class: "b3-stg " + (/done/i.test(r.status) ? "done" : /progress/i.test(r.status) ? "now" : ""), title: `${r.stage}: ${r.status || "Not started"}` }, el("i"), r.stage)))));
      }
      if (s.key === "review" && f.review.total) {
        const ph = ["Review", "Decide", "Apply", "Commit", "Merge"], at = { review: 0, decide: 1, apply: 2, commit: 3, merge: 4 }[f.review.phase] || 0;
        const all = s.state === "done";
        front.append(el("div", { class: "b3-inner" }, el("div", { class: "b3-mini-h" }, "Review's phases", el("span", {}, `decided ${f.review.decided} of ${f.review.total}`)),
          el("div", { class: "b3-ph-row" }, ph.map((p, i) => el("span", { class: "b3-stg " + (all || i < at ? "done" : i === at ? "now" : "") }, el("i"), p)))));
      }
      if (s.key === "build" && f.units.total) front.append(el("div", { class: "b3-inner" },
        el("div", { class: "b3-mini-h" }, "Work units", el("span", {}, `${f.units.done}/${f.units.total} units · ${f.tasks.done}/${f.tasks.total} tasks`)),
        el("div", { class: "b3-units" }, f.unitList.map(u => el("span", { class: "b3-unit " + u.status.toLowerCase().replace(/\s+/g, "") + ((f.unitsToAnswer || []).includes(u.id) ? " ask" : ""), title: `${u.id}: ${u.outcome} (${u.status})` }, u.id)))));
      if (s.key === "merge" && f.merge.state) front.append(el("div", { class: "b3-inner" }, el("div", { class: "b3-mini-h" }, "Request", el("span", {}, `!${f.merge.number} ${f.merge.state} into ${f.merge.base}`))));

      const rest = acts.filter(a => a.kind !== "session" && a.kind !== "supply");
      const locked = !!s.running || !!s.lockedWhy || merged;
      front.append(el("div", { class: "b3-cfoot" },
        el("label", { class: "b3-switch" + (locked ? " locked" : ""), title: s.lockedWhy || (s.running ? "It is running" : merged ? "The feature is merged" : "Whether this feature needs the section") },
          el("input", { type: "checkbox", role: "switch", checked: s.state !== "skipped", disabled: locked, onchange: e => toggle(s, e.target.checked) }),
          el("span", { class: "b3-track" }, el("span", { class: "b3-knob" })), "Needed"),
        el("span", { class: "grow" }),
        s.next ? el("span", { class: "b3-next" }, "Next: " + K.skillName(s.next)) : "",
        rest.length ? el("span", { class: "b3-acts" }, rest.map(a => K.button(a, "b3-btn"))) : ""));

      // the back: what it made, what it reads, and why it may be out of date
      const ins = K.inputsOf(fx, s.key);
      const back = el("div", { class: `b3-face b3-back g-${g}` },
        el("div", { class: "b3-ctop" }, el("span", { class: "b3-glabel plain" }, el("i"), "Behind the card"), el("span", { class: "grow" }), flipBtn("↺ Front")),
        el("h3", { class: "b3-back-t" }, s.label, el("small", {}, K.word(s))),
        el("div", { class: "b3-mini-h" }, "Made", el("span", {}, docs.length ? String(docs.length) : "")),
        docs.length ? el("div", { class: "b3-docs" }, docs.map(d => docRow(fx, d))) : el("p", { class: "b3-empty" }, s.state === "blocked" ? "Nothing yet: it can't start." : s.state === "skipped" ? "Nothing: it isn't needed." : "Nothing made yet."),
        ins.length ? [el("div", { class: "b3-mini-h" }, "Reads"), el("div", { class: "b3-docs" }, ins.map(x => x.doc
          ? docRow(fx, x.doc, x.doc.section ? "from " + secLabel(f, x.doc.section) : "source")
          : el("div", { class: "b3-doc missing" }, el("span", { class: "b3-doc-ic" }, "○"), el("span", { class: "b3-doc-t" }, el("b", {}, x.kind), el("small", {}, "not made yet" + (MAKER[x.kind] ? " · made by " + secLabel(f, MAKER[x.kind]) : ""))))))] : "",
        (s.stale || []).length ? [el("div", { class: "b3-mini-h warn" }, "Why it may be out of date"), (s.stale).map(x => el("div", { class: "b3-reason" }, x.reason, x.units.length ? el("small", {}, "Possibly affected: " + x.units.join(", ")) : ""))] : "");

      const fl = el("div", { class: "b3-flip" }, front, back);
      setFlip(fl, flipped.has(s.key));
      return el("div", { class: "b3-tilt" }, fl);
    }

    function toggle(s, on) {
      const orig = K.byKey(f, s.key);
      if ((orig.state !== "skipped") === on) overrides.delete(s.key); else overrides.set(s.key, on);
      K.toast(`${s.label} marked ${on ? "needed" : "not needed"} (stages.sh, through /api/stages)`);
      paint(true);
    }

    // ---- drag a document onto a section that reads it (a shortcut for the menu's "Start X from it")
    let drag = null;
    function targets(doc) {
      const items = K.docTargets(fx, doc).filter(t => t.group === "Start with it");
      const m = new Map();
      for (const k of K.CONSUMERS[doc.doc] || []) {
        const s = K.byKey(fx, k);
        const t = s && items.find(i => i.label === `Start ${s.label} from it`);
        if (t) m.set(k, Object.assign({}, t, { sec: s.label }));
      }
      return m;
    }
    function endDrag() {
      drag = null;
      root.classList.remove("b3-dragging");
      for (const slot of slots.values()) slot.classList.remove("b3-drop-ok", "b3-drop-no", "b3-drop-over");
    }
    function makeSlot(key) {
      const slot = el("div", { class: "b3-slot", role: "listitem", "data-key": key }, el("div", { class: "b3-cue", "aria-hidden": "true" }, el("span", { class: "b3-cue-t" })));
      slot.addEventListener("dragover", e => {
        const t = drag && drag.t.get(key);
        if (!t) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = t.disabled ? "none" : "copy";
        slot.classList.add("b3-drop-over");
      });
      slot.addEventListener("dragleave", e => { if (!slot.contains(e.relatedTarget)) slot.classList.remove("b3-drop-over"); });
      slot.addEventListener("drop", e => {
        const t = drag && drag.t.get(key);
        e.preventDefault();
        endDrag();
        if (!t) return;
        K.toast(t.disabled ? `Can't start ${t.sec} from it: ${t.reason}` : t.act);
        K.anim(slot, [{ transform: "scale(.97)" }, { transform: "scale(1.02)" }, { transform: "none" }], { duration: 480 });
      });
      return slot;
    }

    // ---- paint: (re)build the cards, sort the deck, and FLIP the cards from where they were
    function measure() { const m = new Map(); for (const [k, s] of slots) m.set(k, s.getBoundingClientRect()); return m; }
    function flipFrom(old) {
      let fresh = 0;
      for (const [k, slot] of slots) {
        const a = old.get(k), b = slot.getBoundingClientRect();
        if (!a) { K.anim(slot, [{ opacity: 0, transform: "translateY(24px) scale(.94)" }, { opacity: 1, transform: "none" }], { duration: 520, delay: 120 + fresh++ * 50, fill: "backwards" }); continue; }
        const dx = a.left - b.left, dy = a.top - b.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        slot.classList.add("b3-moving");
        const an = K.anim(slot, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 720, easing: "cubic-bezier(.2,.85,.2,1)" });
        if (an) an.onfinish = an.oncancel = () => slot.classList.remove("b3-moving"); else slot.classList.remove("b3-moving");
      }
    }
    function paint(animate) {
      const old = animate ? measure() : null;
      fx = effective(f);
      const items = sorted(fx, needs, keys);
      for (const k of [...slots.keys()]) if (!items.some(x => x.s.key === k)) { slots.get(k).remove(); slots.delete(k); }
      for (const { s, g } of items) {
        let slot = slots.get(s.key);
        if (!slot) { slot = makeSlot(s.key); slots.set(s.key, slot); }
        slot.className = "b3-slot g-" + g;
        slot.replaceChildren(slot.querySelector(".b3-cue"), card(s, g));
        deck.append(slot);
      }
      // the legend: how many cards each group holds, in the deck's own order
      const counts = GROUPS.map(([k, l]) => [k, l, items.filter(x => x.g === k).length]).filter(x => x[2]);
      legend.replaceChildren(...counts.map(([k, l, n]) => el("span", { class: "b3-lg g-" + k }, el("i"), `${n} ${l.toLowerCase()}`)));
      stats(items);
      if (old) flipFrom(old);
    }

    // ---- the progress card: a big numeral, then documents, units, tasks and the latest history
    function stats(items) {
      const P = K.progress(fx);
      const rows = [
        ["Documents", `${P.made}/${P.expected}`, `expected made · ${P.docs} in all`],
        ["Work units", f.units.total ? `${f.units.done}/${f.units.total}` : "–", f.units.total ? "validated" : "no breakdown yet"],
        ["Tasks", f.tasks.total ? `${f.tasks.done}/${f.tasks.total}` : "–", f.tasks.total ? "done" : "none yet"],
      ];
      statBox.replaceChildren(
        el("div", { class: "b3-num-h" }, "Needed sections done"),
        el("div", { class: "b3-num" }, el("b", {}, String(P.done)), el("span", {}, "/ " + P.needed)),
        el("div", { class: "b3-kv" }, rows.map(([h, v, sub]) => el("div", {}, el("small", {}, h), el("b", {}, v), el("span", {}, sub)))),
        el("ul", { class: "b3-hist" }, P.history.slice(0, 3).map(e => el("li", {}, el("span", {}, e.text), el("small", {}, K.ago(e.ago))))));
    }

    // ---- the depth filmstrip: every document, Ticket first as the source
    const docsAll = f.docList.slice().sort((a, b) => (a.doc === "Ticket" ? -1 : b.doc === "Ticket" ? 1 : 0));
    const strip = el("div", { class: "b3-film", role: "list" }, docsAll.map(d => {
      const src = d.doc === "Ticket";
      const feeds = (K.CONSUMERS[d.doc] || []).map(k => secLabel(f, k)).filter(Boolean);
      const tile = K.wireDoc(el("div", { class: "b3-ft" + (src ? " src" : "") + (d.stale ? " stale" : ""), role: "listitem", draggable: "true" },
        el("div", { class: "b3-ft-top" }, src ? el("span", { class: "b3-srcbadge" }, "Source") : el("span", { class: "b3-ft-sec" }, secLabel(f, d.section) || "Feature"),
          d.stale ? el("span", { class: "b3-doc-flag", title: d.stale }, "⚠ out of date") : ""),
        el("span", { class: "b3-ft-ic" }, K.icon("doc")),
        el("b", { class: "b3-ft-k" }, d.doc),
        el("small", { class: "b3-ft-m" }, meta(d)),
        el("span", { class: "b3-ft-feeds" }, feeds.length ? "Feeds " + feeds.join(" · ") : "Read in View")), f, d);
      tile.addEventListener("dragstart", e => {
        tile.dispatchEvent(new PointerEvent("pointerleave")); // hides the hover preview
        K.closeMenu();
        drag = { doc: d, t: targets(d) };
        e.dataTransfer.effectAllowed = "copy";
        e.dataTransfer.setData("text/plain", d.path);
        root.classList.add("b3-dragging");
        for (const [k, slot] of slots) {
          const t = drag.t.get(k);
          slot.classList.toggle("b3-drop-ok", !!t && !t.disabled);
          slot.classList.toggle("b3-drop-no", !!t && !!t.disabled);
          if (t) slot.querySelector(".b3-cue-t").textContent = t.disabled ? t.reason : `Drop to start ${t.sec} from ${d.doc}`;
        }
      });
      tile.addEventListener("dragend", endDrag);
      return tile;
    }));
    page.append(el("div", { class: "b3-deck-h film" },
      el("div", {}, el("h2", { class: "b3-h2" }, "Documents", el("span", { class: "b3-h2n" }, String(f.docList.length))),
        el("p", { class: "b3-caption" }, "Drag one onto a section that reads it to start that section from it. Click one for everything it can do."))),
    el("div", { class: "b3-film-wrap" }, strip));

    root.append(scrim, sheet);
    host.append(root);
    paint(false);

    // ---- tilt: the card under the pointer leans toward it (one rAF per move, reset on leave)
    let raf = 0, hot = null, px = 0, py = 0;
    function applyTilt() {
      raf = 0;
      if (!hot) return;
      const r = hot.getBoundingClientRect(), t = hot.querySelector(".b3-tilt"), sh = hot.querySelector(".b3-front .b3-shine");
      const nx = (px - r.left) / r.width - 0.5, ny = (py - r.top) / r.height - 0.5;
      if (t) t.style.transform = `rotateX(${(-ny * 7).toFixed(2)}deg) rotateY(${(nx * 9).toFixed(2)}deg)`;
      if (sh) sh.style.transform = `translate(${Math.round(px - r.left)}px, ${Math.round(py - r.top)}px)`;
    }
    function cool() {
      if (hot) { const t = hot.querySelector(".b3-tilt"); if (t) t.style.transform = ""; hot.classList.remove("b3-hot"); }
      hot = null;
    }
    deck.addEventListener("pointermove", e => {
      if (!K.motion() || e.pointerType === "touch" || drag) return;
      const slot = e.target.closest(".b3-slot");
      if (slot !== hot) { cool(); hot = slot; if (slot) slot.classList.add("b3-hot"); }
      if (!slot) return;
      px = e.clientX; py = e.clientY;
      if (!raf) raf = requestAnimationFrame(applyTilt);
    });
    deck.addEventListener("pointerleave", cool);

    // ---- first draw: deal the hero and the deck in; a redraw of the same page: FLIP from the old places
    if (before) flipFrom(before);
    else {
      deal([heroL, statBox], "translateY(18px)", 90);
      deal([banner], "translateY(14px)", 0, 160);
      deal([...slots.values()], "translateY(46px) rotateX(10deg) scale(.95)", 70, 220);
      deal([...strip.children], "translateX(40px)", 40, 420);
    }

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      stash = measure();
    };
  }

  // ---------------------------------------------------------------- Features: a masonry of glass cards
  function ring(f, P) {
    const r = el("div", { class: "b3-ring", title: "One dot per section, round a circle: none comes first" });
    f.sections.forEach((s, i) => {
      const hidden = s.key === "debug" && s.state === "todo";
      const p = el("i", { class: "b3-pip st-" + (hidden ? "none" : K.stateOf(s)), title: hidden ? "Debug: not begun" : `${s.label}: ${K.word(s)}` });
      p.style.transform = `rotate(${(i * 360 / 7).toFixed(2)}deg) translateY(-25px)`;
      r.append(p);
    });
    r.append(el("b", {}, String(P.done), el("small", {}, "/" + P.needed)));
    return r;
  }
  function featCard(f, keys) {
    const P = K.progress(f), needs = K.needsYou(f);
    const merged = f.merge.state === "merged";
    const now = sorted(f, needs, keys).filter(x => ["needs", "running", "ready", "doing"].includes(x.g)).slice(0, 3);
    const open = () => K.openFeature(f);
    return el("div", { class: "b3-fc b3-glass" + (f.live ? " live" : "") + (merged ? " merged" : ""), role: "button", tabindex: "0", "aria-label": `${f.name} ${f.title}`,
      onclick: open, onkeydown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } } },
      el("div", { class: "b3-fc-top" }, el("span", { class: "b3-idchip" }, f.name),
        f.live ? el("span", { class: "b3-livechip" }, el("i", { class: "b3-pulse" }), "Live") : merged ? el("span", { class: "b3-okchip" }, "✓ Merged") : "",
        el("span", { class: "grow" }),
        needs.length ? el("span", { class: "b3-badge", title: needs.map(n => n.text).join("\n") }, `${needs.length} need${needs.length === 1 ? "s" : ""} you`) : ""),
      el("h3", { class: "b3-fc-title" }, f.title),
      el("div", { class: "b3-fc-mid" }, ring(f, P),
        el("div", { class: "b3-fc-now" }, now.length ? now.map(x => el("div", { class: "b3-fc-row g-" + x.g },
          el("span", { class: "b3-glyph sm st-" + K.stateOf(x.s) }, K.glyph(x.s)), el("b", {}, x.s.label), el("span", {}, GL[x.g])))
          : el("div", { class: "b3-fc-row" }, el("span", { class: "b3-glyph sm st-done" }, "●"), el("b", {}, merged ? "All done" : "Nothing to start"), el("span", {}, merged ? "merged" : "")))),
      f.live ? el("div", { class: "b3-fc-live" }, el("b", {}, `${secLabel(f, f.live.section)} · ${K.MODE_WORDS[f.live.mode] || "Working"}`), el("span", {}, f.live.doing || "")) : "",
      needs.length ? el("ul", { class: "b3-fc-needs" }, needs.slice(0, 2).map(n => el("li", {}, n.text)), needs.length > 2 ? el("li", { class: "more" }, `and ${needs.length - 2} more`) : "") : "",
      el("div", { class: "b3-fc-foot" }, el("span", {}, K.icon("doc"), `${f.docList.length} document${f.docList.length === 1 ? "" : "s"}`),
        el("span", {}, `${P.done}/${P.needed} needed done`), el("span", { class: "grow" }), el("span", {}, K.ago(f.updated))));
  }

  function features(host, ctx) {
    stash = null;
    const { root, page } = shell("b3-feat");
    const fs = ctx.features, live = fs.filter(f => f.live), waiting = fs.filter(f => K.needsYou(f).length);
    const hero = el("header", { class: "b3-fhero" },
      el("div", {}, el("div", { class: "b3-eyebrow" }, el("span", { class: "b3-idchip" }, "Engineering"), el("span", { class: "b3-when" }, ctx.f.project || "C:/work/demo")),
        el("h1", { class: "b3-h1 xl" }, "Features"),
        el("p", { class: "b3-lede" }, `${fs.length} features. `, el("b", { class: "acc" }, `${live.length} live`), " right now, ", el("b", { class: "warn" }, `${waiting.length} waiting on you`), ".")),
      el("div", { class: "b3-fhero-r" },
        live.map(f => el("button", { type: "button", class: "b3-livepill", onclick: () => K.toast("Opens the session's tab") }, el("i", { class: "b3-pulse" }),
          el("span", {}, el("b", {}, f.live.name), el("small", {}, `${K.MODE_WORDS[f.live.mode] || "Working"} · ${f.live.doing}`)), el("em", {}, "Open session"))),
        el("button", { type: "button", class: "b3-btn primary big", onclick: () => K.toast("Opens the New feature form") }, "New feature…")));
    const grid = el("div", { class: "b3-masonry" }, fs.map(f => featCard(f, ctx.D.KEYS)));
    const arch = el("section", { class: "b3-arch" }, el("h2", { class: "b3-h2" }, "Archived", el("span", { class: "b3-h2n" }, String(ctx.archived.length))),
      el("div", { class: "b3-arch-row" }, ctx.archived.map(a => el("button", { type: "button", class: "b3-archc b3-glass", onclick: () => K.toast(`Opens ${a.name} from the archive`) },
        el("span", { class: "b3-idchip" }, a.name), el("b", {}, a.title), el("small", {}, "archived · " + K.ago(a.updated))))));
    page.append(hero, grid, arch);
    host.append(root);
    deal([hero], "translateY(16px)", 0);
    deal([...grid.children], "translateY(36px) scale(.97)", 55, 120);
  }

  // ---------------------------------------------------------------- the Engineering home
  function home(host, ctx) {
    stash = null;
    const { root, page } = shell("b3-home");
    const fs = ctx.features;

    // the task box, with the effort as a segmented glass control
    const levels = ["Low", "Medium", "High"];
    let effort = levels.includes(ctx.home.intake.effort) ? ctx.home.intake.effort : "Medium";
    const thumb = el("span", { class: "b3-seg-thumb", "aria-hidden": "true" });
    const seg = el("div", { class: "b3-seg", role: "radiogroup", "aria-label": "Effort" }, thumb,
      levels.map(l => el("button", { type: "button", role: "radio", "data-v": l, onclick: () => { effort = l; paintSeg(); } }, l)));
    function paintSeg() {
      thumb.style.transform = `translateX(${levels.indexOf(effort) * 100}%)`;
      for (const b of seg.querySelectorAll("button")) { const on = b.dataset.v === effort; b.classList.toggle("on", on); b.setAttribute("aria-checked", on ? "true" : "false"); }
    }
    paintSeg();
    const box = el("textarea", { class: "b3-intake-in", rows: "2", placeholder: ctx.home.intake.placeholder, "aria-label": "Type a task" });
    const go = () => K.toast(`Sends the task to Tatty at ${effort} effort; he asks what he needs, then sets it up as a feature (intake)`);
    box.addEventListener("keydown", e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) go(); });
    const hero = el("header", { class: "b3-hhero" },
      el("div", { class: "b3-eyebrow" }, el("span", { class: "b3-idchip" }, "Engineering home"), el("span", { class: "b3-when" }, `${fs.length} features · ${fs.filter(f => f.live).length} live`)),
      el("h1", { class: "b3-h1 xl" }, "What are we building?"));
    const intake = el("div", { class: "b3-intake b3-glass" }, box,
      el("div", { class: "b3-intake-bar" }, el("span", { class: "b3-faint" }, "Effort"), seg, el("span", { class: "grow" }),
        el("span", { class: "b3-faint kbd" }, "Ctrl+Enter"), el("button", { type: "button", class: "b3-btn primary big", onclick: go }, "Go →")));

    // running now, and needs you across features
    const live = fs.filter(f => f.live);
    const runBox = el("section", { class: "b3-panel b3-glass" }, el("div", { class: "b3-panel-h" }, el("h2", { class: "b3-h2" }, "Running now"), el("span", { class: "b3-h2n" }, String(live.length))),
      live.length ? live.map(f => el("div", { class: "b3-run" }, el("i", { class: "b3-pulse" }),
        el("div", { class: "b3-run-t" }, el("button", { type: "button", class: "b3-link strong", onclick: () => K.openFeature(f) }, `${f.name} · ${f.title}`),
          el("span", {}, `${secLabel(f, f.live.section)} · ${K.MODE_WORDS[f.live.mode] || "Working"} · ${f.live.doing}`)),
        K.button({ label: "Open session", act: `Opens the ${secLabel(f, f.live.section)} session's tab` }, "b3-btn"))) : el("p", { class: "b3-empty" }, "Nothing is running."));
    const waiting = fs.filter(f => K.needsYou(f).length);
    const needBox = el("section", { class: "b3-panel b3-glass warm" }, el("div", { class: "b3-needs-glow" }),
      el("div", { class: "b3-panel-h" }, el("h2", { class: "b3-h2" }, "Needs you"), el("span", { class: "b3-h2n warn" }, String(waiting.reduce((n, f) => n + K.needsYou(f).length, 0)))),
      waiting.map(f => el("div", { class: "b3-hn" },
        el("button", { type: "button", class: "b3-hn-f", onclick: () => K.openFeature(f) }, el("span", { class: "b3-idchip" }, f.name), el("b", {}, f.title), el("span", { class: "b3-go" }, "→")),
        K.needsYou(f).map(it => el("div", { class: "b3-hn-i" }, el("span", {}, it.text), el("span", { class: "b3-nacts" }, it.actions.slice(0, 2).map(a => K.button(a, "b3-btn"))))))));

    // recently made documents: a horizontal glass strip
    const recent = fs.flatMap(f => f.docList.map(d => ({ f, d }))).sort((a, b) => a.d.updated - b.d.updated).slice(0, 8);
    const strip = el("div", { class: "b3-film home" }, recent.map(({ f, d }) => K.wireDoc(el("div", { class: "b3-ft" + (d.stale ? " stale" : "") },
      el("div", { class: "b3-ft-top" }, el("span", { class: "b3-ft-sec" }, f.name), d.stale ? el("span", { class: "b3-doc-flag", title: d.stale }, "⚠") : ""),
      el("span", { class: "b3-ft-ic" }, K.icon("doc")), el("b", { class: "b3-ft-k" }, d.doc), el("small", { class: "b3-ft-m" }, meta(d)),
      el("span", { class: "b3-ft-feeds" }, f.title)), f, d)));

    const tiles = el("div", { class: "b3-tiles" }, ctx.home.tiles.map(t => el("button", { type: "button", class: "b3-tile b3-glass", onclick: () => t.label === "Features" ? K.go("features") : K.toast("Opens " + t.label) },
      el("span", { class: "b3-tile-ic" }, K.icon(t.icon)), el("b", {}, t.label), el("span", {}, t.blurb))));

    page.append(hero, intake,
      el("div", { class: "b3-hgrid" }, needBox, el("div", { class: "b3-col" }, runBox, tiles)),
      el("div", { class: "b3-deck-h film" }, el("div", {}, el("h2", { class: "b3-h2" }, "Recently made"), el("p", { class: "b3-caption" }, "The newest documents across features. Click one for where it can go."))),
      el("div", { class: "b3-film-wrap" }, strip));
    host.append(root);
    deal([hero, intake], "translateY(18px)", 90);
    deal([needBox, runBox], "translateY(28px)", 80, 200);
    deal([...strip.children], "translateX(36px)", 40, 320);
    deal([...tiles.children], "translateY(20px)", 45, 380);
  }

  window.Board.register({
    id: "b3", name: "Kinetic glass deck", kind: "bold",
    tagline: "A deck of glass section cards that sorts itself by what you can do now, over a slow gradient mesh.",
    note: {
      idea: "A product-launch page for one feature: big type for its title and a big numeral for the needed sections done, over a deck of large glass cards, one per section. The deck sorts itself by what you can do now (Needs you, Running, Ready, In progress, Can't start yet, Done, Not needed) and each card carries its group's label. When a state changes the cards glide to their new places, so the sort is something you can watch happen.",
      nonlinear: "There is no first card. The deck's caption says it is sorted by what you can do now, the legend counts the groups, and a card's position changes the moment its state does (try the Needed switch, or switch features: the cards FLIP from where they were). A card that can't start names what it needs and the section that supplies it ('Needs a signed-off plan · from Plan'), with that section's Start; hovering the need lights up the supplier's card, and when the supplier can't start either it says why.",
      docs: "Every card turns over (↻) to show what the section made (kind, revision, age, and an out-of-date flag on the document itself), what it reads (each input found, with where it came from, or 'not made yet · made by …') and the stale reasons with the units they may affect. Under the deck, a depth filmstrip holds every document of the feature with the Ticket first, badged Source.",
      progress: "The hero's numeral is needed sections done of those needed; beside it the group counts (no order in them), documents made of those expected, work units, tasks and the three latest events. The full timeline is one pill away.",
      handon: "Every document (card backs, the filmstrip, the hero's Ticket, the home's strip) opens the shared hand-on menu with only today's targets. As a shortcut, a filmstrip document can be dragged onto a section card: the cards that read it light up (those that can't take it, because they are running or not needed, say why) and a drop opens that section's existing Start panel with the document as its input. The menu's 'Start X from it' stays the primary way.",
      reuses: "The cards are sections_of() items with sectionButtons() for their buttons; the banner is attentionStrip(); the pills open today's dock drawers (Branch & merge, Session, Build units, Timeline, Usage) in one glass sheet. The drop targets are exactly the menu's 'Start X from it' items, so the drag adds no new capability.",
      build: "A new overview() layout plus a small FLIP helper (measure, reorder, animate the difference) and a tilt handler. Drag and drop is the browser's own HTML drag events on the filmstrip. The Features masonry is CSS columns; the home reuses the intake box and tiles with new styling. One local helper not in the kit: a 'which section makes this kind' lookup (the inverse of PRIMARY) for missing inputs.",
      risk: "The glass is fake glass (a translucent gradient fill, a 1px highlight border and a static shadow), not backdrop-filter: the mesh moves under every card, so a real blur would re-render every frame over Remote Desktop. The mesh is two pre-rendered layers of radial blobs drifting by transform over 50-70 seconds. The tilt is one rAF per pointer move and resets on leave; the FLIP, deal-in, sheet and drop pulse are short WAAPI transform/opacity animations through Kit.anim. Continuous motion is only the mesh, the running card's light sweep, pulse dots and the needs glow (opacity). With Motion off nothing moves, the tilt is off and cards flip instantly.",
    },
    render: { overview, features, home },
  });
})();
