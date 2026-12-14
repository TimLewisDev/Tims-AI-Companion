// S2 · Inspector: a dense list of the sections, grouped by what can be done with each now (not by
// their order), and an inspector for the one picked: what it reads and where that came from, what
// it made, its buttons and its session. Features is a table; the Engineering home a command bar
// over an inbox of what needs you across features.
"use strict";
(function () {
  const K = window.Kit, el = K.el;

  // The groups the list falls into: what you can do with a section now, never its place in a pipeline.
  const GROUPS = [
    ["needs", "Needs you"], ["running", "Running"], ["ready", "Ready to start"], ["doing", "In progress"],
    ["blocked", "Can't start yet"], ["done", "Done"], ["skipped", "Not needed"],
  ];
  function groupOf(f, s) {
    const needs = K.needsYou(f);
    if (s.running) return "running";
    if ((s.key === "plan" && needs.some(n => n.kind === "gate" || n.kind === "decide"))
      || (s.key === "review" && needs.some(n => n.kind === "review"))
      || (s.key === "build" && needs.some(n => n.kind === "unit" || n.kind === "answer"))
      || (s.key === "merge" && needs.some(n => n.kind === "mr"))) return "needs";
    if (s.state === "skipped") return "skipped";
    if (s.state === "blocked") return "blocked";
    if (s.state === "done" && !(s.stale || []).length) return "done";
    if (s.state === "doing" || (s.stale || []).length) return "doing";
    return "ready";
  }

  let picked = {}; // feature name -> the section key on screen (or "ticket")

  function overview(host, ctx) {
    const f = ctx.f, P = K.progress(f);
    const vis = K.visibleSections(f);
    if (!picked[f.name]) {
      const g = vis.map(s => [s, groupOf(f, s)]);
      const first = ["needs", "running", "ready", "doing"].map(k => g.find(x => x[1] === k)).find(Boolean);
      picked[f.name] = first ? first[0].key : f.suggested || "ticket";
    }
    const root = el("div", { class: "s2" });

    // the top line
    const merged = f.merge.state === "merged";
    root.append(el("div", { class: "s2-top" },
      el("span", { class: "s2-id" }, f.name), el("span", { class: "s2-title" }, f.title),
      merged ? el("span", { class: "s2-chip ok" }, "Merged") : "",
      f.live ? el("span", { class: "s2-chip live" }, el("i", { class: "s2-pulse" }), "Live") : "",
      el("span", { class: "s2-when" }, "updated " + K.ago(f.updated)),
      el("span", { class: "grow" }),
      ["Stages", "Refresh", "Archive"].map(b => el("button", { type: "button", class: "s2-ghost", onclick: () => K.toast(b === "Stages" ? "Opens the stages menu (stages.js)" : b === "Archive" ? "Archive or delete (archive.js)" : "Reads the feature again") }, b))));

    // progress: counts, and a bar of states grouped by state (so no order is implied), plus the last two weeks' activity
    const counts = [["done", P.done], ["doing", P.doing], ["blocked", P.blocked], ["todo", P.needed - P.done - P.doing - P.blocked]].filter(([, n]) => n > 0);
    const bar = el("div", { class: "s2-bar", title: "Needed sections by state" }, counts.map(([k, n]) => {
      const seg = el("span", { class: "s2-seg " + k });
      seg.style.flexGrow = String(n); // CSSOM
      return seg;
    }));
    const spark = el("div", { class: "s2-spark", title: "What happened, the last 14 days" });
    for (let d = 13; d >= 0; d--) {
      const n = f.events.filter(e => Math.floor(e.ago / 86400) === d).length;
      const b = el("i", { class: n ? "on" : "" });
      b.style.height = (n ? 6 + n * 7 : 2) + "px";
      spark.append(b);
    }
    root.append(el("div", { class: "s2-progress" },
      stat(`${P.done}/${P.needed}`, "needed sections done"),
      stat(`${P.made}/${P.expected}`, "documents made"),
      f.units.total ? stat(`${f.units.done}/${f.units.total}`, "work units") : "",
      f.tasks.total ? stat(`${f.tasks.done}/${f.tasks.total}`, "tasks") : "",
      el("div", { class: "s2-barwrap" }, bar, el("div", { class: "s2-legend" }, counts.map(([k, n]) => el("span", { class: k }, `${n} ${K.WORDS[k].toLowerCase()}`)))),
      spark));

    // what needs you, in one band
    const needs = K.needsYou(f);
    if (needs.length) root.append(el("div", { class: "s2-needs" }, el("span", { class: "s2-needs-h" }, `Needs you · ${needs.length}`), K.needsYouNode(f, "s2-needlist")));

    // the list and the inspector
    const list = el("nav", { class: "s2-list", "aria-label": "Sections" });
    const pane = el("section", { class: "s2-pane", "aria-live": "polite" });
    const rows = new Map();
    const ticket = f.docList.find(d => d.doc === "Ticket");
    const pick = key => {
      picked[f.name] = key;
      for (const [k, r] of rows) r.classList.toggle("on", k === key);
      pane.replaceChildren(key === "ticket" ? ticketPane(f, ticket) : sectionPane(f, K.byKey(f, key), pick));
      K.anim(pane, [{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 220 });
    };
    // the source document first, pinned
    if (ticket) {
      const r = el("button", { type: "button", class: "s2-row src", onclick: () => pick("ticket") },
        el("span", { class: "s2-g src" }, "◆"), el("span", { class: "s2-name" }, "Ticket"), el("span", { class: "s2-meta" }, "source · " + K.ago(ticket.updated)));
      rows.set("ticket", r);
      list.append(el("div", { class: "s2-grp" }, el("div", { class: "s2-grp-h" }, "Source"), r));
    }
    for (const [g, label] of GROUPS) {
      const ss = vis.filter(s => groupOf(f, s) === g);
      if (!ss.length) continue;
      list.append(el("div", { class: "s2-grp g-" + g }, el("div", { class: "s2-grp-h" }, label, el("span", {}, String(ss.length))),
        ss.map(s => {
          const st = K.stateOf(s);
          const r = el("button", { type: "button", class: "s2-row st-" + st, onclick: () => pick(s.key) },
            el("span", { class: "s2-g st-" + st }, K.glyph(s)),
            el("span", { class: "s2-name" }, s.label, s.suggested ? el("em", {}, "suggested") : ""),
            el("span", { class: "s2-meta" },
              (s.stale || []).length ? el("b", { class: "s2-warn", title: s.stale[0].reason }, "⚠") : "",
              s.docs.length ? `${s.docs.length} doc${s.docs.length === 1 ? "" : "s"}` : s.state === "blocked" ? "needs " + (K.byKey(f, s.supplies) || {}).label : ""));
          rows.set(s.key, r);
          return r;
        })));
    }
    list.addEventListener("keydown", e => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const keys = [...rows.keys()], i = keys.indexOf(picked[f.name]);
      const k = keys[(i + (e.key === "ArrowDown" ? 1 : keys.length - 1)) % keys.length];
      pick(k); rows.get(k).focus(); e.preventDefault();
    });

    // the drawers, as tabs under the inspector
    const dr = K.drawers(f);
    let tab = null;
    const tbody = el("div", { class: "s2-tabbody" });
    const tabs = el("div", { class: "s2-tabs", role: "tablist" }, dr.map(d => el("button", { type: "button", role: "tab", "data-k": d.key, onclick: () => {
      tab = tab === d.key ? null : d.key;
      for (const b of tabs.children) b.classList.toggle("on", b.dataset.k === tab);
      tbody.replaceChildren(tab ? dr.find(x => x.key === tab).node : "");
      tbody.hidden = !tab;
    } }, d.label)));
    tbody.hidden = true;

    root.append(el("div", { class: "s2-split" }, list, el("div", { class: "s2-right" }, pane, el("div", { class: "s2-more" }, tabs, tbody))));
    host.append(root);
    pick(picked[f.name]);
  }

  const stat = (n, label) => el("div", { class: "s2-stat" }, el("b", {}, n), el("span", {}, label));

  function docCard(f, d) {
    return K.wireDoc(el("div", { class: "s2-doc" + (d.stale ? " stale" : "") },
      K.icon("doc"),
      el("div", { class: "s2-doc-t" }, el("b", {}, d.doc), el("span", {}, [d.revision ? `revision ${d.revision}` : "", K.ago(d.updated)].filter(Boolean).join(" · "))),
      d.stale ? el("span", { class: "s2-doc-flag", title: d.stale }, "⚠ out of date") : "",
      el("span", { class: "s2-doc-go", "aria-hidden": "true" }, "⋯")), f, d);
  }

  function sectionPane(f, s, pick) {
    const st = K.stateOf(s);
    const sess = K.session(f, s.key);
    const head = el("div", { class: "s2-ph" },
      el("span", { class: "s2-g big st-" + st }, K.glyph(s)),
      el("div", {}, el("h2", {}, s.label), el("div", { class: "s2-word st-" + st }, K.word(s), s.why ? el("span", { class: "s2-why" }, " · " + s.why) : "")),
      el("span", { class: "grow" }),
      el("label", { class: "s2-needed", title: s.lockedWhy || "Whether this feature needs the section" },
        el("input", { type: "checkbox", checked: s.state !== "skipped", onchange: e => K.toast(`${s.label} marked ${e.target.checked ? "needed" : "not needed"} (stages.sh, through /api/stages)`) }), " Needed"));
    const body = el("div", { class: "s2-pb" });

    if (sess) body.append(el("div", { class: "s2-live" },
      el("i", { class: "s2-pulse" }), el("b", {}, K.MODE_WORDS[sess.mode] || "Working"), el("span", {}, sess.doing || ""),
      el("span", { class: "s2-dim" }, `for ${sess.since}s`), (sess.agents || []).map(a => el("span", { class: "s2-chip" }, a)),
      el("span", { class: "grow" }), el("button", { type: "button", class: "primary", onclick: () => K.toast("Opens the session's tab") }, "Open session")));

    if (s.state === "blocked") {
      const sup = K.byKey(f, s.supplies);
      body.append(el("div", { class: "s2-blocked" }, el("b", {}, "Can't start yet. "), s.missing,
        sup ? el("div", { class: "s2-from" }, "It comes from ", el("button", { type: "button", class: "s2-link", onclick: () => pick(sup.key) }, sup.label), ` (${K.word(sup).toLowerCase()}).`) : ""));
    }

    // what it reads, and where each came from
    const ins = K.inputsOf(f, s.key);
    if (ins.length) body.append(el("h4", {}, "Reads"), el("div", { class: "s2-ins" }, ins.map(x => x.doc
      ? el("div", { class: "s2-in" }, docCard(f, x.doc), el("span", { class: "s2-from" }, "from ", x.doc.section ? el("button", { type: "button", class: "s2-link", onclick: () => pick(x.doc.section) }, K.byKey(f, x.doc.section).label) : el("button", { type: "button", class: "s2-link", onclick: () => pick("ticket") }, "the ticket")))
      : el("div", { class: "s2-in missing" }, el("span", { class: "s2-missing" }, x.kind, " · not made yet")))));

    // what it made
    body.append(el("h4", {}, "Made", s.docs.length ? el("span", {}, String(s.docs.length)) : ""),
      s.docs.length ? el("div", { class: "s2-docs" }, s.docs.map(d => docCard(f, d))) : el("p", { class: "s2-dim" }, s.state === "blocked" ? "Nothing yet: it can't start." : "Nothing made yet."));

    for (const x of s.stale || []) body.append(el("div", { class: "s2-stale" }, "⚠ ", x.reason, x.units.length ? el("span", {}, " Possibly affected: " + x.units.join(", ")) : ""));

    if (s.key === "plan" && s.stages) body.append(el("h4", {}, "Inside the plan"), el("div", { class: "s2-stages" }, s.stages.map(r =>
      el("span", { class: "s2-stage " + (/done/i.test(r.status) ? "done" : /progress/i.test(r.status) ? "now" : "") }, r.stage))));
    if (s.key === "review" && f.review.total) {
      const ph = ["Review", "Decide", "Apply", "Commit", "Merge"], at = { review: 0, decide: 1, apply: 2, commit: 3, merge: 4 }[f.review.phase] || 0;
      body.append(el("h4", {}, "Review's steps"), el("div", { class: "s2-stages" }, ph.map((p, i) => el("span", { class: "s2-stage " + (i < at ? "done" : i === at ? "now" : "") }, p))),
        el("p", { class: "s2-dim" }, `Decided ${f.review.decided} of ${f.review.total} suggestions`));
    }
    if (s.key === "build" && f.unitList.length) body.append(el("h4", {}, "Work units", el("span", {}, `${f.units.done}/${f.units.total}`)), K.drawers(f).find(d => d.key === "build").node);
    if (s.key === "merge" && f.merge.state) body.append(el("h4", {}, "Request"), el("p", {}, `!${f.merge.number} · ${f.merge.state}`));

    body.append(el("h4", {}, "Do"), K.actionsNode(f, s, "kit-acts s2-acts"));
    return el("div", {}, head, body);
  }

  function ticketPane(f, d) {
    const users = (K.CONSUMERS["Ticket"]).map(k => K.byKey(f, k)).filter(Boolean);
    return el("div", {},
      el("div", { class: "s2-ph" }, el("span", { class: "s2-g big src" }, "◆"), el("div", {}, el("h2", {}, "Ticket"), el("div", { class: "s2-word" }, "Where the feature starts"))),
      el("div", { class: "s2-pb" },
        el("h4", {}, "The document"), el("div", { class: "s2-docs" }, docCard(f, d)),
        el("pre", { class: "s2-quote" }, d.preview),
        el("h4", {}, "Read by"), el("div", { class: "s2-readby" }, users.map(s => el("span", { class: "s2-chip st-" + K.stateOf(s) }, K.glyph(s), " ", s.label)))));
  }

  // ---------------------------------------------------------------- Features: a table
  let filter = "all";
  function features(host, ctx) {
    const COLS = [["explore", "Ex"], ["debug", "Db"], ["plan", "Pl"], ["breakdown", "Bd"], ["build", "Bu"], ["review", "Rv"], ["merge", "Mg"]];
    const tests = {
      all: () => true, live: f => !!f.live, needs: f => K.needsYou(f).length > 0,
      blocked: f => f.sections.some(s => s.state === "blocked" && s.key !== "merge" && s.key !== "review"),
      stale: f => f.sections.some(s => (s.stale || []).length),
    };
    const root = el("div", { class: "s2 s2-feat" });
    const tbody = el("tbody");
    const chips = el("div", { class: "s2-filters" });
    const q = el("input", { type: "search", placeholder: "Filter by ID or title", class: "s2-search", oninput: () => paint() });
    function paint() {
      chips.replaceChildren(...[["all", "All"], ["live", "Live"], ["needs", "Needs you"], ["blocked", "Waiting on a section"], ["stale", "Out of date"]].map(([k, l]) =>
        el("button", { type: "button", class: "s2-fchip" + (filter === k ? " on" : ""), onclick: () => { filter = k; paint(); } }, l, el("span", {}, String(ctx.features.filter(tests[k]).length)))));
      const words = q.value.trim().toLowerCase();
      tbody.replaceChildren(...ctx.features.filter(tests[filter]).filter(f => !words || (f.name + " " + f.title).toLowerCase().includes(words)).map(f => {
        const n = K.needsYou(f).length, P = K.progress(f);
        return el("tr", { tabindex: "0", onclick: () => K.openFeature(f), onkeydown: e => { if (e.key === "Enter") K.openFeature(f); } },
          el("td", {}, el("div", { class: "s2-fname" }, el("b", {}, f.name), el("span", {}, f.title))),
          COLS.map(([k]) => { const s = K.byKey(f, k); const st = s ? K.stateOf(s) : ""; const hide = k === "debug" && s && s.state === "todo";
            return el("td", { class: "s2-gc", title: s && !hide ? `${s.label}: ${K.word(s)}` : "" }, s && !hide ? el("span", { class: "s2-g st-" + st }, K.glyph(s)) : el("span", { class: "s2-g none" }, "·")); }),
          el("td", {}, `${P.done}/${P.needed}`),
          el("td", {}, n ? el("span", { class: "s2-chip warn" }, `${n} need you`) : ""),
          el("td", {}, f.live ? el("span", { class: "s2-chip live" }, el("i", { class: "s2-pulse" }), K.MODE_WORDS[f.live.mode] || "Live") : ""),
          el("td", { class: "s2-dim" }, String(f.docList.length)),
          el("td", { class: "s2-dim" }, K.ago(f.updated)));
      }));
    }
    root.append(
      el("div", { class: "s2-top" }, el("h2", {}, "Features"), el("span", { class: "s2-dim" }, `${ctx.features.length} features · ${ctx.features.filter(f => f.live).length} live`),
        el("span", { class: "grow" }), q, el("button", { type: "button", class: "primary", onclick: () => K.toast("Opens the New feature form") }, "New feature…")),
      chips,
      el("table", { class: "s2-table" }, el("thead", {}, el("tr", {}, el("th", {}, "Feature"), COLS.map(([k, a]) => el("th", { class: "s2-gc", title: ctx.D.LABELS[k] }, a)),
        el("th", {}, "Sections"), el("th", {}, "Needs you"), el("th", {}, "Session"), el("th", {}, "Docs"), el("th", {}, "Updated"))), tbody),
      el("details", { class: "s2-arch" }, el("summary", {}, `Archived (${ctx.archived.length})`), ctx.archived.map(a => el("div", {}, el("b", {}, a.name), " ", a.title, el("span", { class: "s2-dim" }, " · " + K.ago(a.updated))))));
    paint();
    host.append(root);
  }

  // ---------------------------------------------------------------- the Engineering home: command bar + inbox
  function home(host, ctx) {
    const root = el("div", { class: "s2 s2-home" });
    let effort = "Medium";
    const seg = el("span", { class: "s2-effort" });
    const paintSeg = () => seg.replaceChildren(...["Low", "Medium", "High"].map(e => el("button", { type: "button", class: e === effort ? "on" : "", onclick: () => { effort = e; paintSeg(); } }, e)));
    paintSeg();
    const box = el("input", { class: "s2-cmd-in", placeholder: ctx.home.intake.placeholder, "aria-label": "Type a task" });
    root.append(el("div", { class: "s2-cmd" }, el("span", { class: "s2-cmd-k" }, "›"), box, seg,
      el("button", { type: "button", class: "primary", onclick: () => K.toast("Sends the task to Tatty, who asks what he needs (intake)") }, "Go")));

    const inbox = el("section", { class: "s2-inbox" }, el("h3", {}, "Needs you"));
    for (const f of ctx.features) {
      const items = K.needsYou(f);
      if (!items.length) continue;
      inbox.append(el("div", { class: "s2-ib" },
        el("button", { type: "button", class: "s2-ib-f", onclick: () => K.openFeature(f) }, el("b", {}, f.name), el("span", {}, f.title)),
        items.map(it => el("div", { class: "s2-ib-i" }, el("span", {}, it.text), el("span", { class: "kit-need-acts" }, it.actions.slice(0, 2).map(a => K.button(a)))))));
    }
    const liveBox = el("section", { class: "s2-side" }, el("h3", {}, "Running now"),
      ctx.features.filter(f => f.live).map(f => el("div", { class: "s2-run" }, el("i", { class: "s2-pulse" }),
        el("div", {}, el("b", {}, f.live.name), el("span", { class: "s2-dim" }, `${K.MODE_WORDS[f.live.mode] || "Working"} · ${f.live.doing}`)),
        el("button", { type: "button", onclick: () => K.toast("Opens the session's tab") }, "Open"))));
    const recent = ctx.features.flatMap(f => f.docList.map(d => ({ f, d }))).sort((a, b) => a.d.updated - b.d.updated).slice(0, 6);
    const docsBox = el("section", { class: "s2-side" }, el("h3", {}, "Recently made"),
      recent.map(({ f, d }) => K.wireDoc(el("div", { class: "s2-rdoc" }, K.icon("doc"), el("div", {}, el("b", {}, d.doc), el("span", { class: "s2-dim" }, `${f.name} · ${K.ago(d.updated)}`))), f, d)));
    root.append(el("div", { class: "s2-homegrid" }, inbox, el("div", { class: "s2-col" }, liveBox, docsBox)),
      el("div", { class: "s2-tiles" }, ctx.home.tiles.map(t => el("button", { type: "button", class: "s2-tile", onclick: () => t.label === "Features" ? K.go("features") : K.toast("Opens " + t.label) },
        K.icon(t.icon), el("b", {}, t.label), el("span", {}, t.blurb)))));
    host.append(root);
  }

  window.Board.register({
    id: "s2", name: "Inspector", kind: "sleek",
    tagline: "A dense list grouped by what you can do now, and an inspector for the section picked.",
    note: {
      idea: "Tools like Linear: one quiet list on the left, the detail on the right. The list is grouped by what can be done with each section right now (Needs you, Running, Ready to start, In progress, Can't start yet, Done, Not needed), so there is no first or last section, only what is actionable.",
      nonlinear: "A section's place comes from its state, so Debug done before Explore, or Review before Build is finished, reads naturally. A section that can't start says what it needs and links straight to the section that supplies it (Can't start yet → It comes from Plan).",
      docs: "The inspector splits a section's documents into Reads (its inputs, each with the section it came from, or 'not made yet') and Made (its outputs, with revision, age and an out-of-date flag on the document itself). The Ticket is pinned as the source at the top of the list.",
      progress: "Counts across the top (needed sections done, documents made of those expected, units, tasks), a bar of the needed sections grouped by state, and a 14-day activity sparkline from the timeline events.",
      handon: "Every document card opens the shared hand-on menu: Open, Open in side panel, Copy path, Side chat about it, Start <the sections that read it> from it, Take to a feature…, Break into user stories….",
      reuses: "All of it comes from what sections_of() and /api/feature already give. The section buttons are sectionButtons(); the needs band is attentionStrip(); the tabs under the inspector are today's dock drawers.",
      build: "The least work of the six: a new overview() layout with the same data and buttons. The Features table replaces featureTile with rows; the home's inbox is a new read across features (needsYou per feature is already in /api/features' data or one more field).",
      risk: "Almost no motion: a short fade when the inspector changes and a pulse on running dots. Nothing ticks.",
    },
    render: { overview, features, home },
  });
})();
