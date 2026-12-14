// X1 · Glass inspector: S2's compact list grouped by what you can do now, dressed in B3's glass over a
// slow gradient backdrop, with a slim big-type hero, B3's glowing Needs-you banner, and the inspector as
// one glass card that turns over to show the section's documents. Features is S2's table and the
// Engineering home S2's command bar and inbox, in the same glass.
"use strict";
(function () {
  const K = window.Kit, el = K.el;

  const GROUPS = [
    ["needs", "Needs you"], ["running", "Running"], ["ready", "Ready to start"], ["doing", "In progress"],
    ["blocked", "Can't start yet"], ["done", "Done"], ["skipped", "Not needed"],
  ];
  // which section a "needs you" item belongs to
  const NEED_OF = { decide: "plan", gate: "plan", validate: "build", review: "review", unit: "build", answer: "build", mr: "merge" };
  function groupOf(f, s, needs) {
    if (s.running) return "running";
    if (needs.some(n => NEED_OF[n.kind] === s.key)) return "needs";
    if (s.state === "skipped") return "skipped";
    if (s.state === "blocked") return "blocked";
    if (s.state === "done" && !(s.stale || []).length) return "done";
    if (s.state === "doing" || (s.stale || []).length) return "doing";
    return "ready";
  }

  // ---------------------------------------------------------------- shared parts
  // the backdrop: two big layers of soft blobs, drawn once and only ever moved by transform
  function mesh() {
    return el("div", { class: "x1-mesh", "aria-hidden": "true" }, el("div", { class: "x1-mesh-in" },
      el("div", { class: "x1-ml a" }, el("i", { class: "x1-bl x1-bl1" }), el("i", { class: "x1-bl x1-bl2" })),
      el("div", { class: "x1-ml b" }, el("i", { class: "x1-bl x1-bl3" })),
      el("div", { class: "x1-grid" })));
  }
  function shell(cls) {
    const page = el("div", { class: "x1-page" });
    return { root: el("div", { class: "x1 " + cls }, mesh(), page), page };
  }
  const meta = d => [d.revision ? "revision " + d.revision : "", K.ago(d.updated)].filter(Boolean).join(" · ");
  const label = (f, k) => (K.byKey(f, k) || {}).label || "";
  const btn = (a, cls) => K.button(a, "x1-btn " + (cls || ""));

  function docRow(f, d, extra) {
    return K.wireDoc(el("div", { class: "x1-doc" + (d.stale ? " stale" : "") },
      K.icon("doc"),
      el("span", { class: "x1-doc-t" }, el("b", {}, d.doc), el("small", {}, meta(d), extra ? el("em", {}, " · ", extra) : "")),
      d.stale ? el("span", { class: "x1-doc-flag", title: d.stale }, "⚠ out of date") : el("span", { class: "x1-doc-go", "aria-hidden": "true" }, "⋯")), f, d);
  }

  // the feature with the person's Needed switches applied (a mock: nothing is saved)
  let viewFor = "", overrides = new Map(), picked = {}, flipped = false;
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

  // ---------------------------------------------------------------- the Overview
  function overview(host, ctx) {
    const f0 = ctx.f;
    // ?x1flip=1 opens with the card turned over (for screenshots)
    if (viewFor !== f0.name) { viewFor = f0.name; overrides = new Map(); flipped = new URLSearchParams(location.search).get("x1flip") === "1"; }
    const needs = K.needsYou(f0);
    const merged = f0.merge.state === "merged";
    const { root, page } = shell("x1-ov");

    // ---- the hero: the title in big type, and the numeral beside it
    const ticket = f0.docList.find(d => d.doc === "Ticket");
    const stat = el("div", { class: "x1-stat x1-glass" });
    const pills = el("div", { class: "x1-pills", role: "toolbar", "aria-label": "Drawers" });
    page.append(el("header", { class: "x1-hero" },
      el("div", { class: "x1-hero-l" },
        el("div", { class: "x1-eyebrow" },
          el("span", { class: "x1-idchip" }, f0.name),
          merged ? el("span", { class: "x1-okchip" }, "✓ Merged") : "",
          f0.live ? el("span", { class: "x1-livechip" }, el("i", { class: "x1-pulse" }), `${label(f0, f0.live.section)} · ${K.MODE_WORDS[f0.live.mode] || "Live"}`) : "",
          el("span", { class: "x1-when" }, "updated " + K.ago(f0.updated)),
          el("span", { class: "grow" }),
          ["Stages", "Refresh", "Archive"].map(b => el("button", { type: "button", class: "x1-ghost", onclick: () => K.toast(b === "Stages" ? "Opens the stages menu (stages.js)" : b === "Archive" ? "Archive or delete (archive.js)" : "Reads the feature again") }, b))),
        el("h1", { class: "x1-h1" }, f0.title),
        el("div", { class: "x1-srcline" },
          ticket ? K.wireDoc(el("span", { class: "x1-srcdoc" }, K.icon("doc"), el("b", {}, "Ticket"), el("small", {}, "source · " + K.ago(ticket.updated))), f0, ticket) : "",
          el("span", { class: "x1-ask" }, f0.ask)),
        pills),
      stat));

    // ---- the drawers: glass pills opening one glass sheet
    const dr = K.drawers(f0);
    let openKey = null;
    const sheetTitle = el("b", {}), sheetBody = el("div", { class: "x1-sheet-b" });
    const scrim = el("div", { class: "x1-scrim", hidden: true, onclick: () => openSheet(null) });
    const sheet = el("aside", { class: "x1-sheet x1-glass solid", hidden: true, role: "dialog", "aria-label": "Drawer" },
      el("div", { class: "x1-sheet-h" }, sheetTitle, el("button", { type: "button", class: "x1-x", "aria-label": "Close", onclick: () => openSheet(null) }, "×")), sheetBody);
    function openSheet(key) {
      openKey = openKey === key ? null : key;
      for (const b of pills.children) b.classList.toggle("on", b.dataset.k === openKey);
      sheet.hidden = scrim.hidden = !openKey;
      if (!openKey) return;
      const d = dr.find(x => x.key === openKey);
      sheetTitle.textContent = d.label;
      sheetBody.replaceChildren(d.node);
      K.anim(sheet, [{ opacity: 0, transform: "translateX(24px)" }, { opacity: 1, transform: "none" }], { duration: 300 });
    }
    pills.append(...dr.map(d => el("button", { type: "button", class: "x1-pill", "data-k": d.key, onclick: () => openSheet(d.key) }, d.label)));
    const onKey = e => { if (e.key === "Escape" && openKey) openSheet(null); };
    document.addEventListener("keydown", onKey);

    // ---- needs you: the glowing banner, compact
    page.append(needs.length
      ? el("section", { class: "x1-needs", "aria-label": "Needs you" }, el("div", { class: "x1-needs-glow" }),
        el("div", { class: "x1-needs-h" }, el("span", { class: "x1-needs-n" }, String(needs.length)), el("b", {}, "Needs you")),
        el("div", { class: "x1-needs-list" }, needs.map(it => el("div", { class: "x1-nrow" },
          NEED_OF[it.kind] ? el("button", { type: "button", class: "x1-nsec", title: "Show it in the inspector", onclick: () => pick(NEED_OF[it.kind]) }, label(f0, NEED_OF[it.kind])) : el("span", { class: "x1-nsec" }, "Feature"),
          el("span", { class: "x1-ntext" }, it.text),
          el("span", { class: "x1-nacts" }, it.actions.map(a => btn(a)))))))
      : el("section", { class: "x1-calm" }, el("span", { class: "x1-calm-i" }, "✓"), merged ? "Merged. Nothing waits on you." : "Nothing waits on you right now."));

    // ---- the list and the inspector card
    const list = el("nav", { class: "x1-list x1-glass", "aria-label": "Sections" });
    const insp = el("section", { class: "x1-insp", "aria-live": "polite" });
    page.append(el("div", { class: "x1-split" }, list, insp));
    page.append(scrim, sheet);
    host.append(root);

    let f = effective(f0);
    const rows = new Map();
    function drawStat() {
      const P = K.progress(f);
      stat.replaceChildren(
        el("div", { class: "x1-num-h" }, "Needed sections done"),
        el("div", { class: "x1-num" }, el("b", {}, String(P.done)), el("span", {}, "/ " + P.needed)),
        el("div", { class: "x1-kv" },
          el("div", {}, el("b", {}, `${P.made}/${P.expected}`), el("small", {}, "documents")),
          el("div", {}, el("b", {}, f.units.total ? `${f.units.done}/${f.units.total}` : "–"), el("small", {}, "work units")),
          el("div", {}, el("b", {}, f.tasks.total ? `${f.tasks.done}/${f.tasks.total}` : "–"), el("small", {}, "tasks"))),
        P.history[0] ? el("div", { class: "x1-last" }, el("span", {}, P.history[0].text), el("small", {}, K.ago(P.history[0].ago))) : "");
    }
    // the list, drawn again after a Needed switch; rows glide from where they were (FLIP)
    function drawList() {
      const before = new Map([...rows].map(([k, r]) => [k, r.getBoundingClientRect()]));
      rows.clear();
      const vis = K.visibleSections(f);
      const kids = [];
      if (ticket) {
        const r = el("button", { type: "button", class: "x1-row src", onclick: () => pick("ticket") },
          el("span", { class: "x1-g src" }, "◆"), el("span", { class: "x1-name" }, "Ticket"), el("span", { class: "x1-meta" }, "source"));
        rows.set("ticket", r);
        kids.push(el("div", { class: "x1-grp" }, el("div", { class: "x1-grp-h" }, "Source"), r));
      }
      for (const [g, gl] of GROUPS) {
        const ss = vis.filter(s => groupOf(f, s, needs) === g);
        if (!ss.length) continue;
        kids.push(el("div", { class: "x1-grp g-" + g }, el("div", { class: "x1-grp-h" }, gl, el("span", {}, String(ss.length))),
          ss.map(s => {
            const st = K.stateOf(s);
            const r = el("button", { type: "button", class: "x1-row st-" + st, onclick: () => pick(s.key) },
              el("span", { class: "x1-g st-" + st }, K.glyph(s)),
              el("span", { class: "x1-name" }, s.label, s.suggested ? el("em", {}, "suggested") : ""),
              el("span", { class: "x1-meta" },
                (s.stale || []).length ? el("b", { class: "x1-warn", title: s.stale[0].reason }, "⚠") : "",
                s.docs.length ? `${s.docs.length} doc${s.docs.length === 1 ? "" : "s"}` : s.state === "blocked" ? "needs " + label(f, s.supplies) : ""));
            rows.set(s.key, r);
            return r;
          })));
      }
      list.replaceChildren(el("div", { class: "x1-list-h" }, el("b", {}, "Sections"), el("small", {}, "by what you can do now")), ...kids);
      for (const [k, r] of rows) r.classList.toggle("on", k === picked[f.name]);
      for (const [k, r] of rows) {
        const a = before.get(k);
        if (!a) continue;
        const b = r.getBoundingClientRect(), dy = a.top - b.top;
        if (Math.abs(dy) > 1) K.anim(r, [{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(.2,.8,.2,1)" });
      }
    }
    function pick(key, quiet) {
      if (picked[f.name] !== key) flipped = false;
      picked[f.name] = key;
      for (const [k, r] of rows) r.classList.toggle("on", k === key);
      insp.replaceChildren(key === "ticket" ? ticketCard(f, ticket) : sectionCard(f, K.byKey(f, key), needs, { pick, toggle, flip }));
      if (!quiet) K.anim(insp, [{ opacity: 0, transform: "translateX(14px)" }, { opacity: 1, transform: "none" }], { duration: 260 });
    }
    function toggle(key, on) {
      overrides.set(key, on);
      f = effective(f0);
      drawStat(); drawList(); pick(key, true);
      K.toast(`${label(f, key)} marked ${on ? "needed" : "not needed"} (stages.sh, through /api/stages)`);
    }
    function flip() {
      flipped = !flipped;
      const fl = insp.querySelector(".x1-flip");
      if (fl) setFlip(fl, flipped);
    }

    if (!picked[f.name] || (picked[f.name] !== "ticket" && !K.byKey(f, picked[f.name]))) {
      const vis = K.visibleSections(f);
      const first = ["needs", "running", "ready", "doing"].map(g => vis.find(s => groupOf(f, s, needs) === g)).find(Boolean);
      picked[f.name] = first ? first.key : "ticket";
    }
    drawStat(); drawList(); pick(picked[f.name], true);
    K.anim(insp, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 420 });
    return () => document.removeEventListener("keydown", onKey);
  }

  function setFlip(fl, on) {
    fl.classList.toggle("on", on);
    fl.querySelector(".x1-front").inert = on;
    fl.querySelector(".x1-back").inert = !on;
  }

  // the inspector: one glass card, the section on the front and its documents on the back
  function sectionCard(f, s, needs, h) {
    const st = K.stateOf(s);
    const sess = K.session(f, s.key);
    const mine = needs.filter(n => NEED_OF[n.kind] === s.key);
    const ins = K.inputsOf(f, s.key);
    const staleDocs = s.docs.filter(d => d.stale).length + ins.filter(x => x.doc && x.doc.stale).length;
    const flipBtn = text => el("button", { type: "button", class: "x1-flipbtn", title: "Turn the card over", onclick: h.flip }, text);
    const needed = el("label", { class: "x1-switch", title: s.lockedWhy || "Whether this feature needs the section" },
      el("input", { type: "checkbox", checked: s.state !== "skipped", onchange: e => h.toggle(s.key, e.target.checked) }), el("i", {}), "Needed");

    const front = el("div", { class: "x1-face x1-front st-" + st },
      el("div", { class: "x1-ch" },
        el("span", { class: "x1-g big st-" + st }, K.glyph(s)),
        el("div", {}, el("h2", { class: "x1-h2" }, s.label), el("div", { class: "x1-word st-" + st }, K.word(s), s.why ? el("span", { class: "x1-dim" }, " · " + s.why) : "")),
        el("span", { class: "grow" }), needed),
      sess ? el("div", { class: "x1-live" }, el("i", { class: "x1-pulse" }), el("b", {}, K.MODE_WORDS[sess.mode] || "Working"), el("span", {}, sess.doing || ""),
        el("span", { class: "x1-dim" }, `for ${sess.since}s`), (sess.agents || []).map(a => el("span", { class: "x1-tag" }, a)),
        el("span", { class: "grow" }), btn({ label: "Open session", primary: true, act: "Opens the session's tab" })) : "",
      mine.length ? el("div", { class: "x1-mine" }, "Waiting on you: ", mine.map(n => n.text).join("; "), " ↑") : "",
      s.state === "blocked" ? el("div", { class: "x1-blocked" }, el("b", {}, "Can't start yet. "), s.missing,
        K.byKey(f, s.supplies) ? el("div", { class: "x1-dim" }, "It comes from ", el("button", { type: "button", class: "x1-link", onclick: () => h.pick(s.supplies) }, label(f, s.supplies)), ` (${K.word(K.byKey(f, s.supplies)).toLowerCase()}).`) : "") : "",
      (s.stale || []).map(x => el("div", { class: "x1-stale" }, "⚠ ", x.reason, x.units.length ? el("span", { class: "x1-dim" }, " Possibly affected: " + x.units.join(", ")) : "")),
      inner(f, s),
      el("div", { class: "x1-docsum" },
        el("div", { class: "x1-chips" }, s.docs.length
          ? s.docs.map(d => K.wireDoc(el("span", { class: "x1-dchip" + (d.stale ? " stale" : ""), title: d.stale || meta(d) }, K.icon("doc"), d.doc, d.revision ? el("small", {}, "r" + d.revision) : ""), f, d))
          : el("span", { class: "x1-dim" }, "Nothing made yet")),
        el("span", { class: "grow" }),
        ins.length ? el("span", {}, el("b", {}, String(ins.filter(x => x.doc).length)), ` of ${ins.length} read`) : "",
        staleDocs ? el("span", { class: "x1-warn" }, `⚠ ${staleDocs} out of date`) : "",
        flipBtn("All documents ↻")),
      el("div", { class: "x1-acts" }, s.next ? el("span", { class: "x1-dim" }, "Next: " + K.skillName(s.next)) : "",
        K.actions(f, s).filter(a => !(sess && a.kind === "session")).map(a => btn(a))));

    const back = el("div", { class: "x1-face x1-back" },
      el("div", { class: "x1-ch" }, el("div", {}, el("h2", { class: "x1-h2" }, s.label, el("small", {}, " · documents")), el("div", { class: "x1-word" }, "What it reads, and what it made")),
        el("span", { class: "grow" }), flipBtn("↻ Back")),
      ins.length ? [el("h4", { class: "x1-h4" }, "Reads"), el("div", { class: "x1-docs" }, ins.map(x => x.doc
        ? docRow(f, x.doc, x.doc.section ? "from " + label(f, x.doc.section) : "from the ticket")
        : el("div", { class: "x1-missing" }, x.kind, " · not made yet")))] : "",
      el("h4", { class: "x1-h4" }, "Made"),
      s.docs.length ? el("div", { class: "x1-docs" }, s.docs.map(d => docRow(f, d))) : el("p", { class: "x1-dim" }, s.state === "blocked" ? "Nothing yet: it can't start." : "Nothing made yet."));

    const fl = el("div", { class: "x1-flip" }, front, back);
    setFlip(fl, flipped);
    return fl;
  }

  // what only some sections have: the plan's stages, review's steps, the build's units, the request
  function inner(f, s) {
    if (s.key === "plan" && s.stages) return el("div", { class: "x1-steps" }, s.stages.map(r =>
      el("span", { class: "x1-step " + (/done/i.test(r.status) ? "done" : /progress/i.test(r.status) ? "now" : "") }, r.stage)));
    if (s.key === "review" && f.review.total) {
      const ph = ["Review", "Decide", "Apply", "Commit", "Merge"], at = { review: 0, decide: 1, apply: 2, commit: 3, merge: 4 }[f.review.phase] || 0;
      return el("div", { class: "x1-steps" }, ph.map((p, i) => el("span", { class: "x1-step " + (i < at ? "done" : i === at ? "now" : "") }, p)),
        el("span", { class: "x1-dim" }, `decided ${f.review.decided} of ${f.review.total}`));
    }
    if (s.key === "build" && f.unitList.length) return el("div", { class: "x1-steps" }, f.unitList.map(u =>
      el("span", { class: "x1-step " + (u.status === "Done" ? "done" : u.status === "In progress" ? "now" : ""), title: u.outcome }, u.id)));
    if (s.key === "merge" && f.merge.state) return el("div", { class: "x1-dim" }, `Request !${f.merge.number} · ${f.merge.state}`);
    return "";
  }

  function ticketCard(f, d) {
    const users = K.CONSUMERS["Ticket"].map(k => K.byKey(f, k)).filter(Boolean);
    return el("div", { class: "x1-face x1-front solo" },
      el("div", { class: "x1-ch" }, el("span", { class: "x1-g big src" }, "◆"), el("div", {}, el("h2", { class: "x1-h2" }, "Ticket"), el("div", { class: "x1-word" }, "Where the feature starts"))),
      el("div", { class: "x1-docs" }, docRow(f, d)),
      el("pre", { class: "x1-quote" }, d.preview),
      el("h4", { class: "x1-h4" }, "Read by"),
      el("div", { class: "x1-steps" }, users.map(s => el("span", { class: "x1-step " + (s.state === "done" ? "done" : s.state === "doing" ? "now" : "") }, K.glyph(s), " ", s.label))));
  }

  // ---------------------------------------------------------------- Features: S2's table, in glass
  let filter = "all";
  function features(host, ctx) {
    const COLS = [["explore", "Ex"], ["debug", "Db"], ["plan", "Pl"], ["breakdown", "Bd"], ["build", "Bu"], ["review", "Rv"], ["merge", "Mg"]];
    const tests = {
      all: () => true, live: f => !!f.live, needs: f => K.needsYou(f).length > 0,
      blocked: f => f.sections.some(s => s.state === "blocked" && s.key !== "merge" && s.key !== "review"),
      stale: f => f.sections.some(s => (s.stale || []).length),
    };
    const { root, page } = shell("x1-feat");
    const tbody = el("tbody"), chips = el("div", { class: "x1-filters" });
    const q = el("input", { type: "search", placeholder: "Filter by ID or title", class: "x1-search", oninput: () => paint() });
    const live = ctx.features.filter(f => f.live).length, waiting = ctx.features.filter(tests.needs).length;
    function paint() {
      chips.replaceChildren(...[["all", "All"], ["live", "Live"], ["needs", "Needs you"], ["blocked", "Waiting on a section"], ["stale", "Out of date"]].map(([k, l]) =>
        el("button", { type: "button", class: "x1-fchip" + (filter === k ? " on" : ""), onclick: () => { filter = k; paint(); } }, l, el("span", {}, String(ctx.features.filter(tests[k]).length)))));
      const words = q.value.trim().toLowerCase();
      tbody.replaceChildren(...ctx.features.filter(tests[filter]).filter(f => !words || (f.name + " " + f.title).toLowerCase().includes(words)).map(f => {
        const n = K.needsYou(f).length, P = K.progress(f);
        return el("tr", { tabindex: "0", class: f.live ? "live" : "", onclick: () => K.openFeature(f), onkeydown: e => { if (e.key === "Enter") K.openFeature(f); } },
          el("td", {}, el("div", { class: "x1-fname" }, el("b", {}, f.name), el("span", {}, f.title))),
          COLS.map(([k]) => { const s = K.byKey(f, k); const hide = !s || (k === "debug" && s.state === "todo");
            return el("td", { class: "x1-gc", title: hide ? "" : `${s.label}: ${K.word(s)}` }, el("span", { class: "x1-g " + (hide ? "none" : "st-" + K.stateOf(s)) }, hide ? "·" : K.glyph(s))); }),
          el("td", {}, el("div", { class: "x1-mini" }, el("b", {}, `${P.done}/${P.needed}`), meter(P.done, P.needed))),
          el("td", {}, n ? el("span", { class: "x1-tag warn" }, `${n} need you`) : ""),
          el("td", {}, f.live ? el("span", { class: "x1-livechip sm" }, el("i", { class: "x1-pulse" }), K.MODE_WORDS[f.live.mode] || "Live") : ""),
          el("td", { class: "x1-dim" }, String(f.docList.length)),
          el("td", { class: "x1-dim" }, K.ago(f.updated)));
      }));
    }
    page.append(
      el("header", { class: "x1-fhero" },
        el("div", {}, el("div", { class: "x1-eyebrow" }, el("span", { class: "x1-idchip" }, "Engineering")), el("h1", { class: "x1-h1" }, "Features")),
        el("div", { class: "x1-fstats" },
          el("div", {}, el("b", {}, String(ctx.features.length)), el("small", {}, "features")),
          el("div", {}, el("b", {}, String(live)), el("small", {}, "live")),
          el("div", { class: waiting ? "warn" : "" }, el("b", {}, String(waiting)), el("small", {}, "need you"))),
        el("span", { class: "grow" }), q, btn({ label: "New feature…", primary: true, act: "Opens the New feature form" })),
      chips,
      el("div", { class: "x1-glass x1-tablewrap" }, el("table", { class: "x1-table" },
        el("thead", {}, el("tr", {}, el("th", {}, "Feature"), COLS.map(([k, a]) => el("th", { class: "x1-gc", title: ctx.D.LABELS[k] }, a)),
          el("th", {}, "Sections"), el("th", {}, "Needs you"), el("th", {}, "Session"), el("th", {}, "Docs"), el("th", {}, "Updated"))), tbody)),
      el("details", { class: "x1-arch" }, el("summary", {}, `Archived (${ctx.archived.length})`), ctx.archived.map(a => el("div", {}, el("b", {}, a.name), " ", a.title, el("span", { class: "x1-dim" }, " · " + K.ago(a.updated))))));
    paint();
    host.append(root);
  }
  function meter(n, of) {
    const m = el("span", { class: "x1-meter" }), i = el("i");
    i.style.transform = `scaleX(${of ? n / of : 0})`; // CSSOM
    m.append(i);
    return m;
  }

  // ---------------------------------------------------------------- the Engineering home: command bar + inbox, in glass
  function home(host, ctx) {
    const { root, page } = shell("x1-home");
    let effort = ctx.home.intake.effort || "Medium";
    const seg = el("span", { class: "x1-effort" });
    const paintSeg = () => seg.replaceChildren(...["Low", "Medium", "High"].map(e => el("button", { type: "button", class: e === effort ? "on" : "", onclick: () => { effort = e; paintSeg(); } }, e)));
    paintSeg();
    const box = el("input", { class: "x1-cmd-in", placeholder: ctx.home.intake.placeholder, "aria-label": "Type a task" });
    const waiting = ctx.features.reduce((n, f) => n + K.needsYou(f).length, 0);
    page.append(
      el("header", { class: "x1-hhero" }, el("h1", { class: "x1-h1" }, "What are we building?"),
        el("span", { class: "x1-dim" }, `${ctx.features.length} features · ${ctx.features.filter(f => f.live).length} live · ${waiting} waiting on you`)),
      el("div", { class: "x1-cmd x1-glass" }, el("span", { class: "x1-cmd-k" }, "›"), box, seg,
        btn({ label: "Go", primary: true, act: "Sends the task to Tatty, who asks what he needs (intake)" })));

    const inbox = el("section", { class: "x1-needs x1-inbox", "aria-label": "Needs you" }, el("div", { class: "x1-needs-glow" }),
      el("div", { class: "x1-needs-h" }, el("span", { class: "x1-needs-n" }, String(waiting)), el("b", {}, "Needs you")),
      el("div", { class: "x1-needs-list" }, ctx.features.filter(f => K.needsYou(f).length).map(f => el("div", { class: "x1-ib" },
        el("button", { type: "button", class: "x1-ib-f", onclick: () => K.openFeature(f) }, el("b", {}, f.name), el("span", {}, f.title)),
        K.needsYou(f).map(it => el("div", { class: "x1-nrow" }, el("span", { class: "x1-ntext" }, it.text), el("span", { class: "x1-nacts" }, it.actions.map(a => btn(a)))))))));
    const running = el("section", { class: "x1-glass x1-side" }, el("h3", { class: "x1-h3" }, "Running now"),
      ctx.features.filter(f => f.live).map(f => el("div", { class: "x1-run" }, el("i", { class: "x1-pulse" }),
        el("div", {}, el("b", {}, f.live.name), el("span", { class: "x1-dim" }, `${K.MODE_WORDS[f.live.mode] || "Working"} · ${f.live.doing}`)),
        btn({ label: "Open", act: "Opens the session's tab" }))));
    const recent = ctx.features.flatMap(f => f.docList.map(d => ({ f, d }))).sort((a, b) => a.d.updated - b.d.updated).slice(0, 6);
    const docs = el("section", { class: "x1-glass x1-side" }, el("h3", { class: "x1-h3" }, "Recently made"),
      el("div", { class: "x1-docs" }, recent.map(({ f, d }) => docRow(f, d, f.name))));
    page.append(el("div", { class: "x1-homegrid" }, inbox, el("div", { class: "x1-col" }, running, docs)),
      el("div", { class: "x1-tiles" }, ctx.home.tiles.map(t => el("button", { type: "button", class: "x1-tile x1-glass", onclick: () => t.label === "Features" ? K.go("features") : K.toast("Opens " + t.label) },
        K.icon(t.icon), el("b", {}, t.label), el("span", {}, t.blurb)))));
    host.append(root);
  }

  window.Board.register({
    id: "x1", name: "Glass inspector", kind: "blend",
    tagline: "S2's compact list and inspector, in B3's glass, with its big-type hero and glowing Needs-you banner.",
    note: {
      idea: "The middle ground between S2 and B3. S2's dense list grouped by what you can do now stays on the left; the inspector on the right becomes one B3 glass card, with the section on its front and its documents on its back. B3's slow gradient backdrop, its glass surfaces, a slimmer big-type hero with the sections-done numeral, and its glowing Needs-you banner dress it.",
      nonlinear: "As in S2, a section's place in the list comes from its state, not its order. Flip a Needed switch and the rows glide to their new groups, as B3's cards do. A section that can't start says what it needs and links to the one that supplies it.",
      docs: "The front of the card counts what the section made and read (and how many are out of date); 'Documents ↻' turns it over to the Reads and Made lists, each document with its revision, age and stale flag. The Ticket is pinned as the source, and in the hero.",
      progress: "The hero's numeral is needed sections done; beside it documents made of those expected, work units, tasks and the last thing that happened. The Features table gains a small meter per feature.",
      handon: "Every document opens the shared hand-on menu: Open, Open in side panel, Copy path, Side chat about it, Start the sections that read it, Take to a feature…, Break into user stories….",
      reuses: "The same data and buttons as S2 (sections_of(), sectionButtons(), attentionStrip(), the dock drawers). Only the look and the card are new.",
      build: "Close to S2's cost: a new overview() layout, the table and the inbox, plus a page backdrop and the card's flip. The glass is plain CSS; no new data.",
      risk: "Medium motion: the backdrop drifts by transform only, the banner's glow breathes (opacity), rows glide on a change and the card slides in and turns over. The glass is faked (no backdrop blur), since the backdrop moves under it.",
    },
    render: { overview, features, home },
  });
})();
