// The iterations mock-up board: the bar along the top, made-up data, three looks and four pages.
// The choice lives in the URL hash (#c=f1&p=overview&k=SF-0052-T1&t=dark), so a view can be linked to and
// screenshotted. What you do on the page (make an iteration, bring one in) changes the data until Reset.
//
// Looks:  F1 "In the list"  iterations are a group of their own under the sections; one picked shows as a card
//         F2 "Strip"        a row of glass tiles between Needs you and the sections, one per iteration
//         F3 "Tracks"       tabs over the section list: the feature, then each iteration, swapped in place
// Pages:  overview (the parent's Overview), new (making one), child (an iteration's own page), table (Features)
// Nothing writes a style attribute (the app's CSP refuses them).
"use strict";
(function () {
  // ---------------------------------------------------------------- building
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "style") throw new Error("no style attributes: the app's CSP refuses them");
      if (k === "class") n.className = v;
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false && kid !== "") n.append(kid.nodeType ? kid : String(kid));
    return n;
  }
  const PATHS = {
    Task: ["M4 4h16v16H4Z", "M8 12.5l2.5 2.5L16 9"],
    Bug: ["M9 7.5a3 3 0 0 1 6 0", "M8 12a4 4 0 0 1 8 0v3a4 4 0 0 1-8 0Z", "M12 11v8", "M8 12H4", "M16 12h4",
      "M8.5 16l-3 2", "M15.5 16l3 2", "M8.5 9l-3-2", "M15.5 9l3-2"],
  };
  function icon(type) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.8",
      "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", width: "15", height: "15" })) svg.setAttribute(k, v);
    for (const d of PATHS[type] || PATHS.Task) { const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); svg.append(p); }
    return el("span", { class: "ttype fu-ic fu-ic-" + type.toLowerCase(), role: "img", "aria-label": type, title: type }, svg);
  }
  function toast(title, sub) {
    const box = document.getElementById("toasts");
    const t = el("div", { class: "toast fu-toast" }, el("div", { class: "what" }, el("div", { class: "kind" }, "Iterations"),
      el("div", { class: "title" }, title), sub ? el("div", { class: "fu-sub" }, sub) : ""));
    box.append(t);
    setTimeout(() => t.remove(), 4200);
  }

  // ---------------------------------------------------------------- the data (made up)
  const PARENT = "SF-0052";
  const S = (key, state, o = {}) => ({ key, state, ...o });
  const LABEL = { explore: "Explore", debug: "Debug", plan: "Plan", breakdown: "Task Breakdown", build: "Build", review: "Review", merge: "Merge" };
  const SHORT = { explore: "Explore", debug: "Debug", plan: "Plan", breakdown: "Breakdown", build: "Build", review: "Review", merge: "Bring" };
  const ORDER = ["explore", "debug", "plan", "breakdown", "build", "review", "merge"];
  const COVERED = `${PARENT}'s Review covers this iteration`;
  function fresh() {
    return {
      parent: {
        name: PARENT, title: "Night-mode reading view for long logs", branch: "feature/SF-0052-night-mode-reading", updated: "12 min ago",
        sections: [
          S("explore", "done", { docs: 2 }), S("debug", "todo"), S("plan", "done", { docs: 1, body: "Planned as a Lite Brief." }),
          S("breakdown", "done", { docs: 1, body: "The Lite Brief stands in for a breakdown." }), S("build", "done", { docs: 1, body: "3 of 3 tasks done, 1 work unit validated." }),
          S("review", "doing", { docs: 1, waits: "2 review suggestions wait for your decision", go: "Review suggestions", body: "Review → Decide: 4 of 6 suggestions decided." }),
          S("merge", "blocked", { missing: "Needs the review to be done.", supplies: "review" }),
        ],
      },
      kids: [
        { name: "SF-0052-B1", kind: "Bug", title: "The night-mode switch forgets its choice after a reload", mode: "shared", source: "Raised on the feature page", src: "feature page", made: "25 min ago",
          ask: "Is the choice meant to follow Windows' own setting, or be kept per window?",
          sections: [S("explore", "todo"), S("debug", "doing", { running: "SF-0052-B1 · Night-mode switch forgets… : Debug", suggested: true, docs: 1, body: "Debug Log open: 2 hypotheses, 1 ruled out." }),
            S("plan", "todo"), S("breakdown", "todo"), S("build", "blocked", { missing: "Needs a Task Status or a lite brief.", supplies: "plan" }),
            S("review", "skipped", { why: COVERED }), S("merge", "todo")],
          bring: "pending" },
        { name: "SF-0052-T1", kind: "Task", title: "Add a sepia shade beside light and dark", mode: "own", slot: "slot-2", branch: "feature/SF-0052-T1-sepia-shade", source: "From review suggestion RS03", src: "review RS03", made: "2 h ago",
          sections: [S("explore", "done", { docs: 1, body: "Quick start: looked round the code with no questions." }), S("debug", "todo"), S("plan", "done", { docs: 1, body: "Lite Brief, revision 1." }),
            S("breakdown", "done", { docs: 1 }), S("build", "done", { docs: 1, body: "2 of 2 tasks done, validated." }), S("review", "skipped", { why: COVERED }), S("merge", "todo")],
          bring: "ready", commits: 3 },
        { name: "SF-0052-T2", kind: "Task", title: "Wider line spacing in long logs", mode: "own", slot: "slot-3", branch: "feature/SF-0052-T2-line-spacing", source: "From merge request !214, a thread on reader.css:88", src: "MR !214", made: "1 h ago",
          sections: [S("explore", "done", { docs: 1 }), S("debug", "todo"), S("plan", "done", { docs: 1 }), S("breakdown", "done", { docs: 1 }), S("build", "done", { docs: 1 }),
            S("review", "skipped", { why: COVERED }), S("merge", "doing")],
          bring: "conflict", commits: 2, clash: "reader.css" },
        { name: "SF-0052-B2", kind: "Bug", title: "A white flash before the dark page draws", mode: "shared", source: "From QA: BUG-14 (failed item A2.3)", src: "QA BUG-14", made: "yesterday",
          sections: [S("explore", "todo"), S("debug", "done", { docs: 2 }), S("plan", "done", { docs: 1 }), S("breakdown", "done", { docs: 1 }), S("build", "done", { docs: 1 }),
            S("review", "skipped", { why: COVERED }), S("merge", "done")],
          bring: "done" },
      ],
      others: [
        { name: "SF-0049", title: "Crash report upload retries", glyphs: "●·●●●●○", done: "5/6", live: "", waits: 0, docs: 7, updated: "1 h ago" },
        { name: "SF-0055", title: "Keyboard shortcuts sheet", glyphs: "◐·○○○○○", done: "0/6", live: "", waits: 1, docs: 1, updated: "3 h ago" },
        { name: "SF-0047", title: "Faster cold start", glyphs: "●·●●●●●", done: "6/6", live: "", waits: 0, docs: 9, updated: "2 days ago" },
      ],
      nextN: { Bug: 3, Task: 3 },
      reviewStale: false,
    };
  }
  let D = fresh();
  const kid = name => D.kids.find(k => k.name === name);
  const short = name => name.slice(PARENT.length + 1);

  // An iteration's Merge section is its "Bring into SF-0052" step: its state and words come from the record.
  function bringOf(k) {
    if (k.mode === "shared") {
      const built = k.sections.find(s => s.key === "build").state === "done";
      return built ? { state: "done", word: "On the feature's branch", text: `Its commits went straight onto ${D.parent.branch}: there is nothing to bring in.` }
        : { state: "todo", word: "Done once built", text: `It is built on ${D.parent.branch} in the feature's checkout, so it is in the feature as soon as it is built and committed.` };
    }
    if (k.bring === "done") return { state: "done", word: "Brought in", text: `Merged into ${D.parent.branch}. Its branch is kept; ${k.slot} was given back to the pool.` };
    if (k.bring === "conflict") return { state: "doing", word: "Clashes", warn: true, text: `${k.clash} was changed on both branches. Nothing was merged: the merge was stopped and undone.` };
    if (k.bring === "resolving") return { state: "doing", word: "Being resolved", running: true, text: `A session is merging ${k.branch} into ${D.parent.branch} and resolving ${k.clash}.` };
    const built = k.sections.find(s => s.key === "build").state === "done";
    return built ? { state: "todo", word: "Ready to bring in", ready: true, text: `${k.commits} commits on ${k.branch} (in ${k.slot}) are not on ${D.parent.branch} yet.` }
      : { state: "blocked", word: "Not built yet", text: "Needs the build to be done." };
  }
  // the sections as the page draws them: an iteration's Merge is its Bring step
  function sectionsOf(f) {
    if (!f.kind) {
      return f.sections.map(s => s.key === "review" && D.reviewStale ? { ...s, state: "doing", stale: "The branch has changed since it was reviewed.", waits: "", body: "Reviewed before an iteration was brought in: review it again." } : s);
    }
    const b = bringOf(f);
    return f.sections.map(s => s.key !== "merge" ? s : { ...s, state: b.state, label: `Bring into ${PARENT}`, body: b.text, bring: b, running: b.running ? `${f.name} · ${f.title.slice(0, 24)}… : Bring` : "" });
  }
  const glyphState = s => (s.running ? "running" : s.stale ? "stale" : s.state);
  const GLYPH = { todo: "○", doing: "◐", done: "●", stale: "◍", skipped: "–", blocked: "⊘", running: "◉" };
  const WORD = { todo: "Ready to start", doing: "In progress", done: "Done", skipped: "Not needed", blocked: "Can't start yet" };
  const word = s => (s.running ? "Running" : s.stale ? "Out of date" : s.bring ? s.bring.word : WORD[s.state]);
  const glyph = (s, big) => el("span", { class: "ag-g st-" + glyphState(s) + (big ? " big" : ""), "aria-hidden": "true" }, GLYPH[glyphState(s)]);
  const GROUPS = [["needs", "Needs you"], ["running", "Running"], ["ready", "Ready to start"], ["doing", "In progress"], ["blocked", "Can't start yet"], ["done", "Done"], ["skipped", "Not needed"]];
  function group(f, s) {
    if (f.kind && f.ask && s.running) return "needs";
    if (s.running) return "running";
    if (s.waits || (s.bring && s.bring.warn)) return "needs";
    if (s.state === "skipped") return "skipped";
    if (s.state === "blocked") return "blocked";
    if (s.state === "done" && !s.stale) return "done";
    if (s.state === "doing" || s.stale) return "doing";
    return "ready";
  }
  // an iteration's one-word state, for its row, tile and tab
  function kidState(k) {
    const ss = sectionsOf(k), b = bringOf(k);
    if (k.ask) return { g: "needs", word: "Waiting for your answer", glyph: "running" };
    if (ss.some(s => s.running)) return { g: "running", word: "Running", glyph: "running" };
    if (b.warn) return { g: "needs", word: "Clashes: needs resolving", glyph: "stale" };
    if (b.ready) return { g: "needs", word: "Ready to bring in", glyph: "doing" };
    if (b.state === "done" && ss.find(s => s.key === "build").state === "done") return { g: "done", word: k.mode === "shared" ? "Done, on the branch" : "Done, brought in", glyph: "done" };
    return { g: "doing", word: "In progress", glyph: "doing" };
  }
  const modeChip = k => el("span", { class: "ag-tag fu-mode " + k.mode, title: k.mode === "own" ? `${k.branch}, in pool ${k.slot}` : `Commits go on ${D.parent.branch}, in the feature's checkout` },
    k.mode === "own" ? `⑂ Own worktree · ${k.slot}` : "⎇ On the feature's branch");
  const live = name => el("span", { class: "ag-livechip sm", title: name }, el("i", { class: "ag-pulse" }), name);

  // ---------------------------------------------------------------- the board's state and bar
  const LOOKS = [["f1", "In the list"], ["f2", "Strip"], ["f3", "Tracks"]];
  const PAGES = [["overview", "Feature Overview"], ["new", "Making one"], ["child", "An iteration"], ["table", "Features table"]];
  const st = { c: "f1", p: "overview", k: "SF-0052-T1", t: "dark", kind: "Bug", pick: "" };
  function read() {
    const q = new URLSearchParams(location.hash.slice(1));
    if (LOOKS.some(([c]) => c === q.get("c"))) st.c = q.get("c");
    if (PAGES.some(([p]) => p === q.get("p"))) st.p = q.get("p");
    if (q.get("k") && kid(q.get("k"))) st.k = q.get("k");
    if (["light", "dark"].includes(q.get("t"))) st.t = q.get("t");
  }
  function write() {
    const h = `#c=${st.c}&p=${st.p}${st.p === "child" ? "&k=" + st.k : ""}&t=${st.t}`;
    if (location.hash !== h) history.replaceState(null, "", h);
  }
  function go(change) { Object.assign(st, change); write(); draw(); }
  function bar() {
    const seg = (id, items, on, key) => document.getElementById(id).replaceChildren(...items.map(([v, label]) =>
      el("button", { type: "button", class: v === on ? "on" : "", onclick: () => go({ [key]: v, pick: key === "c" ? st.pick : "" }) }, key === "c" ? [v.toUpperCase(), el("span", { class: "nm" }, " " + label)] : label)));
    seg("looks", LOOKS, st.c, "c");
    seg("pages", PAGES, st.p, "p");
    const pick = document.getElementById("childpick");
    pick.hidden = st.p !== "child";
    const sel = pick.querySelector("select");
    sel.replaceChildren(...D.kids.map(k => el("option", { value: k.name, selected: k.name === st.k }, `${short(k.name)} · ${k.title} (${kidState(k).word.toLowerCase()})`)));
    sel.onchange = () => go({ k: sel.value });
    for (const b of document.querySelectorAll("#shade button")) { b.classList.toggle("on", b.dataset.v === st.t); b.onclick = () => go({ t: b.dataset.v }); }
    document.getElementById("reset").onclick = () => { D = fresh(); go({ pick: "" }); toast("Board", "Back as it was."); };
    document.getElementById("notesbtn").onclick = () => { const n = document.getElementById("notes"); n.hidden = !n.hidden; notes(); };
    document.getElementById("notesx").onclick = () => { document.getElementById("notes").hidden = true; };
    for (const a of document.querySelectorAll("#appnav a")) a.classList.toggle("on", a.dataset.page === "home");
    const liveN = D.kids.filter(k => sectionsOf(k).some(s => s.running)).length;
    document.getElementById("sesscount").textContent = `${liveN} session${liveN === 1 ? "" : "s"}`;
  }

  // ---------------------------------------------------------------- the parts every look shares
  // the hero: an iteration has a way back to its feature, its kind and where its code goes
  function hero(f) {
    const ss = sectionsOf(f);
    const vis = ss.filter(s => s.state !== "skipped"), done = vis.filter(s => s.state === "done").length;
    const going = ss.filter(s => s.running);
    const crumb = f.kind ? el("a", { class: "ag-tag fu-crumb", href: "#", title: D.parent.title, onclick: e => { e.preventDefault(); go({ p: "overview" }); } }, "← ", el("b", {}, PARENT), " · ", D.parent.title) : "";
    return el("header", { class: "ag-hero" },
      el("div", { class: "ag-hero-l" },
        crumb ? el("div", { class: "fu-crumbline" }, crumb, el("span", { class: "ag-dim small" }, `iteration ${D.kids.indexOf(f) + 1} of ${D.kids.length}`)) : "",
        el("div", { class: "ag-eyebrow" },
          el("span", { class: "ag-idchip" }, f.name),
          f.kind ? el("span", { class: "ag-tag fu-kindtag" }, icon(f.kind), ` ${f.kind} iteration`) : "",
          going.map(s => live(s.running)),
          el("span", { class: "ag-when" }, "updated " + (f.updated || f.made)),
          el("span", { class: "grow" }),
          el("span", { class: "ov-acts" }, f.kind ? el("button", { type: "button", class: "ag-ghost", title: "Make it a feature of its own: its folder moves up to features/" }, "Make it a feature") : "",
            el("button", { type: "button", class: "ag-ghost" }, "Stages"), el("button", { type: "button", class: "ag-ghost" }, "Refresh"),
            el("button", { type: "button", class: "ag-ghost" }, f.kind ? "Remove" : "Archive ▾"))),
        el("h2", { class: "ag-h1" }, f.title),
        el("div", { class: "ag-srcline" },
          el("span", { class: "ag-dchip" }, el("b", {}, "Ticket"), el("small", {}, "r1")),
          f.kind ? [modeChip(f), el("span", { class: "ag-when" }, f.source)] : [el("span", { class: "ag-when" }, D.parent.branch), el("span", { class: "ag-when" }, "C:/work/starfall")]),
        el("div", { class: "ag-pills" }, ["Documents", "Branch & merge", "Build", "Timeline", "Usage"].map(p => el("button", { type: "button", class: "ag-pill" }, p)))),
      el("div", { class: "ag-stat ag-glass", id: "overview-progress" },
        el("div", { class: "ag-num-h" }, "Needed sections done"),
        el("div", { class: "ag-num" }, el("b", {}, String(done)), el("span", {}, "/ " + vis.length)),
        el("div", { class: "ag-kv" },
          f.kind ? [el("div", {}, el("b", {}, short(f.name)), el("small", {}, f.kind.toLowerCase())), el("div", {}, el("b", {}, f.made), el("small", {}, "raised")), el("div", {}, el("b", {}, f.mode === "own" ? "own" : "shared"), el("small", {}, "branch"))]
            : [el("div", {}, el("b", {}, String(D.kids.length)), el("small", {}, "iterations")), el("div", {}, el("b", {}, "1/1"), el("small", {}, "work units")), el("div", {}, el("b", {}, "3/3"), el("small", {}, "tasks"))])));
  }

  // Needs you: the feature's own lines, then each iteration's, tagged with its id (the parent rolls them up)
  function needLines(f) {
    const out = [];
    const line = (tag, text, btn, run) => el("div", { class: "fu-need" }, el("span", { class: "ag-tag fu-needtag" }, tag), el("span", {}, text),
      el("span", { class: "grow" }), el("button", { type: "button", class: "primary sm", onclick: run || (() => toast(btn, "On the real page this opens it.")) }, btn));
    const mine = f.kind ? [f] : [D.parent, ...D.kids];
    for (const x of mine) {
      const tag = x.kind ? short(x.name) : "Review";
      if (!x.kind) { for (const s of sectionsOf(x)) if (s.waits) out.push(line(LABEL[s.key], s.waits, s.go)); continue; }
      if (x.ask) out.push(line(f.kind ? "Debug" : tag, `${x.kind === "Bug" ? "Debug" : "A session"} is waiting for your answer: ${x.ask}`, "Answer"));
      const b = bringOf(x);
      if (b.warn) out.push(line(f.kind ? "Bring" : tag, `${x.clash} clashes with ${PARENT}'s branch, so it couldn't be brought in`, "Resolve with Claude", () => resolve(x)));
      else if (b.ready) out.push(line(f.kind ? "Bring" : tag, `${x.commits} commits are ready to bring into ${PARENT}`, "Bring in", () => bringIn(x)));
    }
    if (D.reviewStale && !f.kind) out.push(line("Review", "An iteration was brought in after the review: the branch has changed since it was reviewed", "Review again"));
    return out;
  }
  function needs(f) {
    const lines = needLines(f);
    if (!lines.length) return el("section", { class: "ag-calm" }, el("span", { class: "ag-calm-i" }, "✓"), "Nothing waits on you right now.");
    return el("section", { class: "ag-needs", "aria-label": "Needs you" }, el("div", { class: "ag-needs-glow" }),
      el("div", { class: "ag-needs-h" }, el("span", { class: "ag-needs-n" }, String(lines.length)), el("b", {}, "Needs you")), el("div", { class: "ag-needs-list" }, lines));
  }

  // the section list: the groups, and (F1) more groups after them
  function sectionRows(f, pickKey, onPick) {
    const ss = sectionsOf(f);
    const out = [];
    for (const [g, label] of GROUPS) {
      const rows = ss.filter(s => group(f, s) === g);
      if (!rows.length) continue;
      out.push(el("div", { class: "ag-grp g-" + g }, el("div", { class: "ag-grp-h" }, label, el("span", {}, String(rows.length))),
        rows.map(s => el("button", { type: "button", class: "ag-row st-" + glyphState(s) + (pickKey === s.key ? " on" : ""), "data-key": s.key, onclick: () => onPick(s.key) },
          glyph(s), el("span", { class: "ag-name" }, s.label || LABEL[s.key], s.suggested ? el("em", {}, "suggested") : ""),
          el("span", { class: "ag-meta" }, s.stale ? el("b", { class: "ag-warn", title: s.stale }, "⚠") : "", s.docs ? `${s.docs} doc${s.docs === 1 ? "" : "s"}` : s.supplies ? "needs " + LABEL[s.supplies] : "")))));
    }
    return out;
  }
  const firstPick = f => { const ss = sectionsOf(f); const by = g => ss.find(s => group(f, s) === g); const s = by("needs") || by("running") || ss.find(s => s.suggested) || by("doing") || by("ready") || ss[0]; return s.key; };

  // one section's card (the front only: the real one turns over to its documents)
  function sectionCard(f, key) {
    const s = sectionsOf(f).find(x => x.key === key);
    const g = glyphState(s);
    const btns = el("div", { class: "sec-btns" });
    if (s.bring) {
      const b = s.bring;
      if (f.mode === "own" && b.ready) btns.append(el("button", { type: "button", class: "primary", id: "fu-bring", onclick: () => bringIn(f) }, `Bring into ${PARENT}`),
        el("span", { class: "sec-why" }, `git merge --no-ff into ${D.parent.branch}, in the feature's checkout`));
      else if (b.warn) btns.append(el("button", { type: "button", class: "primary", onclick: () => resolve(f) }, "Resolve with Claude"),
        el("button", { type: "button", onclick: () => toast("Try again", "Nothing changed on either branch since, so it would clash again.") }, "Try again"),
        el("span", { class: "sec-why" }, "A session merges it in the feature's checkout and resolves the clash; it never pushes."));
      else if (b.state === "blocked") btns.append(el("span", { class: "sec-why" }, b.text));
      else if (b.running) btns.append(el("span", { class: "sec-run" }, "running"));
      else btns.append(el("span", { class: "sec-why" }, "Nothing to press: there is no branch of its own."));
    } else if (s.state === "skipped") {
      btns.append(el("span", { class: "sec-why" }, "Marked not needed" + (s.why ? ": " + s.why : "")));
    } else if (s.state === "blocked") {
      btns.append(el("span", { class: "sec-why" }, s.missing));
    } else if (s.running) {
      btns.append(el("span", { class: "sec-run" }, "running"), el("button", { type: "button" }, "Open session →"));
    } else {
      btns.append(el("button", { type: "button", class: s.state === "done" ? "" : "primary" }, s.state === "done" ? "Start again" : "Start"));
      if (s.key === "plan") btns.append(el("select", { class: "sec-variant", "aria-label": "Full plan or lite brief" }, el("option", {}, "Full plan"), el("option", {}, "Lite brief")));
    }
    const conflictBox = s.bring && s.bring.warn ? el("div", { class: "fu-clash" }, el("b", {}, "Both branches changed:"),
      el("code", {}, `${f.clash}  lines 80–96`), el("span", { class: "ag-dim small" }, `${PARENT}: ${D.parent.branch} · ${short(f.name)}: ${f.branch}`)) : "";
    const flow = s.bring && f.mode === "own" ? el("div", { class: "fu-flow" },
      el("span", { class: "ag-tag" }, f.branch), el("span", { class: "fu-arrow" + (s.bring.state === "done" ? " done" : "") }, s.bring.state === "done" ? "merged ⟶" : "⟶"), el("span", { class: "ag-tag" }, D.parent.branch)) : "";
    return el("section", { class: "sec-row " + s.state, id: "sec-" + s.key, "data-key": s.key },
      el("div", { class: "ag-flip" }, el("div", { class: "ag-face ag-front st-" + g },
        el("div", { class: "ag-ch sec-head" }, glyph(s, true),
          el("div", {}, el("h3", { class: "ag-h2 sec-name" }, s.label || LABEL[s.key]),
            el("div", { class: "ag-word st-" + g }, el("span", { class: "sec-state" }, word(s)), s.why ? el("span", { class: "ag-dim" }, " · " + s.why) : "", s.suggested ? el("span", { class: "sec-mark" }, " · Suggested next") : "")),
          el("span", { class: "grow" }), el("label", { class: "needed" }, el("input", { type: "checkbox", checked: s.state !== "skipped", disabled: s.key === "merge" && !!f.kind }), " Needed")),
        s.running ? el("div", { class: "ag-live" }, el("i", { class: "ag-pulse" }), el("b", {}, s.running), el("span", {}, f.ask ? "Waiting for your answer" : "Thinking…")) : "",
        s.waits ? el("div", { class: "ag-mine" }, "Something here waits on you: see Needs you above.") : "",
        s.stale ? el("div", { class: "ag-mine fu-stale" }, "⚠ " + s.stale) : "",
        s.body ? el("p", { class: "fu-body" }, s.body) : "",
        flow, conflictBox,
        el("div", { class: "ag-docsum" }, el("div", { class: "ag-chips" }, s.docs ? Array.from({ length: s.docs }, (_, i) => el("span", { class: "ag-dchip" }, el("b", {}, ["Lite Brief", "Task Status", "Debug Log"][i % 3]))) : el("span", { class: "ag-dim" }, "Nothing made yet")),
          el("span", { class: "grow" }), el("button", { type: "button", class: "ag-flipbtn" }, "All documents ↻")),
        el("div", { class: "sec-acts" }, btns))));
  }

  // the split: a list on the left, the picked card on the right
  function split(f, opts = {}) {
    const key = sectionsOf(f).some(s => s.key === opts.pick) ? opts.pick : firstPick(f);
    const onPick = k => { if (opts.onPick) opts.onPick(k); else go({ pick: k }); };
    const list = el("nav", { class: "ag-list ag-glass", "aria-label": "Sections" },
      el("div", { class: "ag-list-h" }, el("b", {}, opts.listTitle || "Sections"), el("small", {}, "by what you can do now"), el("span", { class: "grow" }), el("button", { type: "button", class: "ag-ghost" }, "Quick start")),
      el("div", { class: "ag-grp" }, el("div", { class: "ag-grp-h" }, "Source"), el("button", { type: "button", class: "ag-row src" }, el("span", { class: "ag-g src" }, "◆"), el("span", { class: "ag-name" }, "Ticket"), el("span", { class: "ag-meta" }, f.kind ? "from " + f.src : "source"))),
      sectionRows(f, opts.kidPick ? "" : key, onPick), opts.extra || "");
    return el("div", { class: "ag-split" }, list, el("div", { class: "ag-insp", id: "sections" }, opts.card || sectionCard(f, key)));
  }

  // ---------------------------------------------------------------- actions (the board's own, made up)
  function bringIn(k) {
    k.bring = "done";
    D.reviewStale = true;
    toast(`${short(k.name)} brought into ${PARENT}`, `Merge commit on ${D.parent.branch}. ${PARENT}'s Review is out of date now: the branch moved.`);
    draw();
  }
  function resolve(k) {
    k.bring = "resolving";
    toast("Resolve with Claude", `${k.name} · Bring: a session merges ${k.branch} in the feature's checkout and asks before it commits.`);
    draw();
  }
  function make(form) {
    const kind = form.kind, n = D.nextN[kind]++;
    const name = `${PARENT}-${kind[0]}${n}`;
    const own = form.own;
    const first = kind === "Bug" ? "debug" : "explore";
    D.kids.push({ name, kind, title: form.title || (kind === "Bug" ? "A new bug" : "A new task"), mode: own ? "own" : "shared", slot: own ? "slot-4" : "", branch: own ? `feature/${name}-${(form.title || "new").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24).replace(/-$/, "")}` : "",
      source: "Raised on the feature page", src: "feature page", made: "just now", commits: 0,
      sections: ORDER.map(k => k === "review" ? S(k, "skipped", { why: COVERED }) : k === "build" ? S(k, "blocked", { missing: "Needs a Task Status or a lite brief.", supplies: "plan" }) : S(k, "todo", { suggested: k === first })),
      bring: "pending" });
    toast(`${name} made`, `${kind === "Bug" ? "Debug" : "Explore"} is suggested first; any section can be started. Its folder is ${PARENT}/Iterations/${name}.`);
    go({ p: "child", k: name, pick: "" });
  }

  // The form that makes one: the same fields in every look; where it sits is the look's.
  function form(o = {}) {
    const f = { kind: st.kind, title: "", words: "", own: false };
    const kinds = el("span", { class: "seg fu-kinds" });
    const paintKinds = () => kinds.replaceChildren(...["Bug", "Task"].map(k => el("button", { type: "button", class: k === f.kind ? "on" : "", onclick: () => { f.kind = st.kind = k; paintKinds(); hint.textContent = hintText(); } }, icon(k), " " + k)));
    const hintText = () => f.kind === "Bug" ? "It starts with Debug, as a bug does. Any section can be started after: a Lite Brief for the fix, or a full plan."
      : "It starts with Explore or Quick start. It can go the full way too: plan, breakdown, build.";
    const hint = el("p", { class: "ag-dim small fu-hint" }, hintText());
    paintKinds();
    const title = el("input", { class: "fu-in", placeholder: f.kind === "Bug" ? "what goes wrong, e.g. the switch forgets its choice" : "what to change, e.g. add a sepia shade", "aria-label": "Title", oninput: e => { f.title = e.target.value; } });
    const words = el("textarea", { class: "fu-in", rows: 4, placeholder: "In your own words: what you saw, what you expected, anything you know", "aria-label": "In your words", oninput: e => { f.words = e.target.value; } });
    const write = el("button", { type: "button", class: "ag-ghost", title: "A small model reads your words and the feature's documents and fills the box", onclick: () => {
      words.value = "### What happens\nAfter choosing Night in the reading view and reloading, the page opens in Light again.\n\n### Expected\nThe choice is kept per window.\n\n### Acceptance criteria\n- The choice survives a reload\n- A new window starts on Windows' own setting";
      f.words = words.value; toast("Write it for me", "Filled from your words and SF-0052's Lite Brief. Change anything before you make it.");
    } }, "✎ Write it for me");
    const where = el("div", { class: "fu-where" },
      ["shared", "own"].map(m => el("label", { class: "fu-opt" + (m === "shared" ? " on" : "") },
        el("input", { type: "radio", name: "fu-where", value: m, checked: m === "shared", onchange: e => { f.own = e.target.value === "own"; for (const x of where.children) x.classList.toggle("on", x.querySelector("input").checked); warn.hidden = f.own; } }),
        el("span", {}, el("b", {}, m === "shared" ? `On ${PARENT}'s branch` : "Own worktree"),
          el("small", {}, m === "shared" ? `${D.parent.branch}, in the feature's checkout. Nothing extra on disk; it is in the feature once built.`
            : `A child branch from ${D.parent.branch}, in a pool slot (2 free). Safe beside another build; you bring it in when it's done.`)))));
    const warn = el("p", { class: "fu-warn small" }, "⚠ SF-0052-B1's Debug is running in that checkout. Debug only reads, but two builds there at once would edit the same files.");
    return el("section", { class: "fu-form ag-glass" + (o.flat ? " flat" : ""), id: "fu-form" },
      o.noHead ? "" : el("div", { class: "fu-form-h" }, el("h3", { class: "ag-h2" }, `New iteration on ${PARENT}`), el("span", { class: "grow" }), o.close ? el("button", { type: "button", class: "ag-x", onclick: o.close }, "×") : ""),
      el("div", { class: "fu-row" }, kinds, el("span", { class: "ag-dim small" }, `It will be ${PARENT}-${f.kind[0]}${D.nextN[f.kind]}: a folder in ${PARENT}/Iterations with its own documents and sessions.`)),
      title, words, el("div", { class: "fu-row" }, write, el("span", { class: "ag-dim small" }, "Also from: QA's failed items, review suggestions, MR threads, the Tasks and Jira cards")),
      el("h4", { class: "ag-h4" }, "Where its code goes"), where, warn, hint,
      el("div", { class: "fu-row" }, el("button", { type: "button", class: "primary", id: "fu-make", onclick: () => make(f) }, "Make the iteration"), o.close ? el("button", { type: "button", onclick: o.close }, "Cancel") : ""));
  }

  // ---------------------------------------------------------------- F1: a group of its own in the list
  function f1Rows(pick) {
    return el("div", { class: "ag-grp g-fu" },
      el("div", { class: "ag-grp-h fu-grp-h" }, "Iterations", el("span", {}, String(D.kids.length))),
      D.kids.map(k => {
        const s = kidState(k);
        return el("button", { type: "button", class: "ag-row fu-row1" + (pick === k.name ? " on" : "") + " g-" + s.g, "data-key": k.name, onclick: () => go({ pick: k.name }) },
          el("span", { class: "ag-g st-" + s.glyph }, GLYPH[s.glyph]), icon(k.kind),
          el("span", { class: "ag-name" }, el("b", { class: "fu-id" }, short(k.name)), " ", k.title),
          el("span", { class: "ag-meta" }, s.g === "needs" ? el("b", { class: "ag-warn" }, "!") : ""));
      }),
      el("div", { class: "fu-addrow" }, el("button", { type: "button", class: "ag-ghost", id: "fu-new-bug", onclick: () => go({ p: "new", kind: "Bug" }) }, "+ Bug"),
        el("button", { type: "button", class: "ag-ghost", id: "fu-new-task", onclick: () => go({ p: "new", kind: "Task" }) }, "+ Task")));
  }
  // an iteration picked in the list: a card with its own little track, and the way to its page
  function kidCard(k) {
    const s = kidState(k), ss = sectionsOf(k).filter(x => x.state !== "skipped");
    return el("section", { class: "sec-row fu-kidcard" }, el("div", { class: "ag-flip" }, el("div", { class: "ag-face ag-front" },
      el("div", { class: "ag-ch" }, el("span", { class: "ag-g big st-" + s.glyph }, GLYPH[s.glyph]),
        el("div", {}, el("h3", { class: "ag-h2" }, icon(k.kind), " ", short(k.name), " · ", k.title), el("div", { class: "ag-word" }, s.word, el("span", { class: "ag-dim" }, " · " + k.source))),
        el("span", { class: "grow" }), modeChip(k)),
      el("div", { class: "fu-track" }, ss.map(x => el("span", { class: "fu-step st-" + glyphState(x) }, glyph(x), SHORT[x.key]))),
      sectionsOf(k).filter(x => x.running).map(x => el("div", { class: "ag-live" }, el("i", { class: "ag-pulse" }), el("b", {}, x.running), el("span", {}, k.ask ? "Waiting for your answer" : "Thinking…"))),
      el("p", { class: "fu-body" }, bringOf(k).text),
      el("div", { class: "sec-acts" }, el("div", { class: "sec-btns" },
        el("button", { type: "button", class: "primary", onclick: () => go({ p: "child", k: k.name, pick: "" }) }, "Open its page →"),
        bringOf(k).ready ? el("button", { type: "button", onclick: () => bringIn(k) }, `Bring into ${PARENT}`) : "",
        bringOf(k).warn ? el("button", { type: "button", onclick: () => resolve(k) }, "Resolve with Claude") : "",
        k.ask ? el("button", { type: "button" }, "Answer") : "")))));
  }

  // ---------------------------------------------------------------- F2: a strip of tiles
  function f2Strip() {
    return el("section", { class: "fu-strip", "aria-label": "Iterations" },
      el("div", { class: "fu-strip-h" }, el("b", {}, "Iterations"), el("span", { class: "ag-dim small" }, `${D.kids.length} on this feature · built beside it, brought into its branch`), el("span", { class: "grow" }),
        el("button", { type: "button", class: "ag-ghost", id: "fu-new-bug", onclick: () => go({ p: "new", kind: "Bug" }) }, "+ New bug"),
        el("button", { type: "button", class: "ag-ghost", id: "fu-new-task", onclick: () => go({ p: "new", kind: "Task" }) }, "+ New task")),
      el("div", { class: "fu-tiles" }, D.kids.map(k => {
        const s = kidState(k), ss = sectionsOf(k).filter(x => x.state !== "skipped" && !(x.key === "explore" && x.state === "todo" && k.kind === "Bug") && !(x.key === "debug" && x.state === "todo" && k.kind === "Task"));
        return el("button", { type: "button", class: "fu-tile ag-glass g-" + s.g, "data-key": k.name, onclick: () => go({ p: "child", k: k.name, pick: "" }) },
          el("div", { class: "fu-tile-h" }, icon(k.kind), el("b", { class: "fu-id" }, short(k.name)), el("span", { class: "grow" }),
            s.g === "running" || k.ask ? el("i", { class: "ag-pulse" }) : "", s.g === "needs" ? el("span", { class: "ag-tag warn" }, "needs you") : ""),
          el("div", { class: "fu-tile-t" }, k.title),
          el("div", { class: "fu-mini" }, ss.map(x => el("span", { class: "fu-mstep st-" + glyphState(x), title: `${x.label || LABEL[x.key]}: ${word(x)}` }, el("i", {}), el("b", {}, SHORT[x.key])))),
          el("div", { class: "fu-tile-f" }, el("span", { class: "ag-dim small" }, s.word), el("span", { class: "grow" }), el("span", { class: "fu-modeword " + k.mode }, k.mode === "own" ? "⑂ own" : "⎇ shared")));
      })));
  }

  // ---------------------------------------------------------------- F3: tracks
  function f3Tabs(on, onPick) {
    return el("div", { class: "fu-tracks", role: "tablist", "aria-label": "Tracks" },
      el("button", { type: "button", role: "tab", class: "fu-tab main" + (on === "main" ? " on" : ""), onclick: () => onPick("main") }, el("b", {}, PARENT), el("small", {}, "the feature")),
      D.kids.map(k => { const s = kidState(k); return el("button", { type: "button", role: "tab", class: "fu-tab g-" + s.g + (on === k.name ? " on" : ""), title: k.title, onclick: () => onPick(k.name) },
        el("span", { class: "ag-g st-" + s.glyph }, GLYPH[s.glyph]), icon(k.kind), el("b", {}, short(k.name)), el("small", {}, k.title.length > 22 ? k.title.slice(0, 21) + "…" : k.title)); }),
      el("button", { type: "button", role: "tab", class: "fu-tab add" + (on === "new" ? " on" : ""), id: "fu-new-bug", onclick: () => onPick("new") }, "+ New"));
  }
  function trackHead(k) {
    return el("div", { class: "fu-trackhead ag-glass" }, icon(k.kind), el("b", {}, k.name), el("span", {}, k.title), modeChip(k), el("span", { class: "ag-when" }, k.source), el("span", { class: "grow" }),
      el("button", { type: "button", class: "ag-ghost", onclick: () => toast("Its own page", "#feature/" + k.name + ": the same sections, full width.") }, "Own page ↗"));
  }

  // ---------------------------------------------------------------- the pages
  function overviewPage() {
    const f = D.parent;
    const parts = [hero(f), needs(f)];
    if (st.c === "f1") {
      const pickKid = kid(st.pick);
      parts.push(split(f, { pick: pickKid ? "" : st.pick, kidPick: !!pickKid, card: pickKid ? kidCard(pickKid) : null, extra: f1Rows(st.pick) }));
    } else if (st.c === "f2") {
      parts.push(f2Strip(), split(f, { pick: st.pick }));
    } else {
      const k = kid(st.pick && st.pick.split("|")[0]);
      const sec = st.pick && st.pick.includes("|") ? st.pick.split("|")[1] : "";
      parts.push(f3Tabs(k ? k.name : "main", name => go(name === "new" ? { p: "new" } : { pick: name === "main" ? "" : name })));
      if (k) parts.push(trackHead(k), split(k, { pick: sec, onPick: key => go({ pick: k.name + "|" + key }) }));
      else parts.push(split(f, { pick: kid(st.pick) ? "" : st.pick }));
    }
    return el("div", { class: "overview ag fu-" + st.c }, el("div", { class: "ag-page" }, parts));
  }
  function newPage() {
    const f = D.parent;
    if (st.c === "f1") {
      return el("div", { class: "overview ag fu-f1" }, el("div", { class: "ag-page" }, hero(f), needs(f),
        split(f, { kidPick: true, card: form({ close: () => go({ p: "overview" }) }), extra: f1Rows("") })));
    }
    if (st.c === "f2") {
      return el("div", { class: "overview ag fu-f2" }, el("div", { class: "ag-page" }, hero(f), needs(f), f2Strip(), split(f, {})),
        el("div", { class: "ag-scrim", onclick: () => go({ p: "overview" }) }),
        el("aside", { class: "ag-sheet ag-glass solid fu-sheet", "aria-label": "New iteration" },
          el("div", { class: "ag-sheet-h" }, el("h3", {}, `New iteration on ${PARENT}`), el("button", { type: "button", class: "ag-x", onclick: () => go({ p: "overview" }) }, "×")),
          el("div", { class: "ag-sheet-b" }, form({ flat: true, noHead: true }))));
    }
    return el("div", { class: "overview ag fu-f3" }, el("div", { class: "ag-page" }, hero(f), needs(f),
      f3Tabs("new", name => go(name === "new" ? {} : { p: "overview", pick: name === "main" ? "" : name })), form({ close: () => go({ p: "overview" }) })));
  }
  function childPage() {
    const k = kid(st.k) || D.kids[0];
    const pick = st.pick && !kid(st.pick) && !st.pick.includes("|") ? st.pick : "merge";
    if (st.c === "f3") {
      return el("div", { class: "overview ag fu-f3" }, el("div", { class: "ag-page" }, hero(D.parent), needs(D.parent),
        f3Tabs(k.name, name => go(name === "new" ? { p: "new" } : name === "main" ? { p: "overview", pick: "" } : { k: name, pick: "" })),
        trackHead(k), split(k, { pick, onPick: key => go({ pick: key }) })));
    }
    const siblings = st.c === "f2" ? el("div", { class: "fu-sibs" }, el("span", { class: "ag-dim small" }, `Also on ${PARENT}:`),
      D.kids.filter(x => x !== k).map(x => { const s = kidState(x); return el("a", { href: "#", class: "ag-tag fu-sib g-" + s.g, onclick: e => { e.preventDefault(); go({ k: x.name, pick: "" }); } },
        el("span", { class: "ag-g st-" + s.glyph }, GLYPH[s.glyph]), " ", short(x.name)); })) : "";
    return el("div", { class: "overview ag fu-" + st.c }, el("div", { class: "ag-page" }, hero(k), siblings, needs(k), split(k, { pick, onPick: key => go({ pick: key }) })));
  }
  function tablePage() {
    const glyphRow = ss => ss.filter(s => s.key !== "merge" || true).map(s => el("td", { class: "ag-gc", title: `${s.label || LABEL[s.key]}: ${word(s)}` },
      s.key === "debug" && s.state === "todo" ? el("span", { class: "ag-g none" }, "·") : glyph(s)));
    const meter = (a, b) => el("div", { class: "ag-mini" }, el("b", {}, `${a}/${b}`), el("span", { class: "ag-meter fu-meter" }, el("i", { class: "fu-fill-" + Math.round((a / b) * 4) })));
    const counts = f => { const v = sectionsOf(f).filter(s => s.state !== "skipped"); return [v.filter(s => s.state === "done").length, v.length]; };
    const kidsLive = D.kids.filter(k => sectionsOf(k).some(s => s.running));
    const waits = needLines(D.parent).length;
    const p = D.parent;
    const [pd, pn] = counts(p);
    const chipF1 = el("span", { class: "ag-tag fu-count" }, `${D.kids.length} iterations`, kidsLive.length ? el("span", { class: "fu-count-live" }, ` · ${kidsLive.length} live`) : "");
    const pills = el("div", { class: "fu-pills" }, D.kids.map(k => { const s = kidState(k); return el("span", { class: "fu-pill g-" + s.g, title: `${k.title}: ${s.word}` }, el("span", { class: "ag-g st-" + s.glyph }, GLYPH[s.glyph]), short(k.name)); }));
    const parentRow = el("tr", { class: "ag-frow fu-parent" + (kidsLive.length ? " live" : "") },
      el("td", {}, el("a", { class: "ag-fname", href: "#", onclick: e => { e.preventDefault(); go({ p: "overview" }); } },
        st.c === "f2" ? el("span", { class: "fu-caret" }, "▾ ") : "", el("b", {}, p.name), el("span", {}, p.title)),
        st.c === "f1" ? el("div", { class: "ag-fnext" }, "Next: Review · ", chipF1) : st.c === "f3" ? [el("div", { class: "ag-fnext" }, "Next: Review"), pills] : el("div", { class: "ag-fnext" }, "Next: Review")),
      glyphRow(sectionsOf(p)), el("td", {}, meter(pd, pn)),
      el("td", {}, el("span", { class: "ag-tag warn", title: "Its own and its iterations'" }, `${waits} need you`)),
      el("td", {}, kidsLive.length ? live(kidsLive[0].name + " : Debug") : ""), el("td", { class: "ag-dim ag-num-c" }, "6"), el("td", { class: "ag-dim" }, p.updated));
    const subRows = st.c === "f2" ? D.kids.map(k => {
      const [d, n] = counts(k), s = kidState(k);
      const live1 = sectionsOf(k).find(x => x.running);
      return el("tr", { class: "ag-frow fu-sub g-" + s.g },
        el("td", {}, el("a", { class: "ag-fname", href: "#", onclick: e => { e.preventDefault(); go({ p: "child", k: k.name, pick: "" }); } }, el("span", { class: "fu-elbow" }, "└"), icon(k.kind), el("b", {}, short(k.name)), el("span", {}, k.title)),
          el("div", { class: "ag-fnext" }, s.word, " · ", k.mode === "own" ? "own worktree" : "on the branch")),
        glyphRow(sectionsOf(k)), el("td", {}, meter(d, n)),
        el("td", {}, s.g === "needs" ? el("span", { class: "ag-tag warn" }, "1 needs you") : ""), el("td", {}, live1 ? live(live1.running.split(" · ")[0] + " : Debug") : ""),
        el("td", { class: "ag-dim ag-num-c" }, String(sectionsOf(k).reduce((a, x) => a + (x.docs || 0), 0))), el("td", { class: "ag-dim" }, k.made));
    }) : [];
    const other = o => el("tr", { class: "ag-frow" }, el("td", {}, el("a", { class: "ag-fname", href: "#" }, el("b", {}, o.name), el("span", {}, o.title))),
      [...o.glyphs].map(c => el("td", { class: "ag-gc" }, el("span", { class: "ag-g " + ({ "●": "st-done", "◐": "st-doing", "○": "st-todo", "·": "none" })[c] }, c))),
      el("td", {}, el("div", { class: "ag-mini" }, el("b", {}, o.done))), el("td", {}, o.waits ? el("span", { class: "ag-tag warn" }, `${o.waits} needs you`) : ""), el("td", {}, ""),
      el("td", { class: "ag-dim ag-num-c" }, String(o.docs)), el("td", { class: "ag-dim" }, o.updated));
    const COLS = ["E", "D", "P", "B", "Bu", "R", "M"];
    return el("div", { class: "overview ag fu-" + st.c }, el("div", { class: "ag-page" },
      el("div", { class: "fu-tableh" }, el("h2", { class: "ag-h1 fu-small" }, "Features"), el("span", { class: "grow" }), el("button", { type: "button", class: "primary" }, "New feature…")),
      el("section", { class: "ag-ftable", id: "feature-table" },
        el("div", { class: "ag-fbar" }, el("div", { class: "ag-filters" }, ["All 4", "Live 1", "Needs you 2", "Blocked 0", "Stale 0"].map((t, i) => el("button", { type: "button", class: "ag-fchip" + (i ? "" : " on") }, t))),
          el("span", { class: "grow" }), el("input", { type: "search", class: "ag-search", placeholder: "Filter by ID or title" })),
        el("div", { class: "ag-glass ag-tablewrap" }, el("table", { class: "ag-table" },
          el("thead", {}, el("tr", {}, el("th", {}, "Feature"), COLS.map(c => el("th", { class: "ag-gc" }, c)), el("th", {}, "Sections"), el("th", {}, "Needs you"), el("th", {}, "Session"), el("th", { class: "ag-num-c" }, "Docs"), el("th", {}, "Updated"))),
          el("tbody", {}, parentRow, subRows, D.others.map(other)))))));
  }

  // ---------------------------------------------------------------- notes
  const NOTES = {
    f1: { idea: "Iterations are one more group in the section list, under Not needed, with + Bug and + Task. Picking one shows a card in the inspector (its little track, its live line, where its code goes, Open its page / Bring in / Answer). Its own page is the normal feature page with a way back.",
      good: "The least new layout: nothing moves on the page you know. Reads well with 1–4 iterations.", bad: "A long list (8+) pushes the iterations below the fold; the feature's sections and its iterations compete in one column." },
    f2: { idea: "A strip of glass tiles between Needs you and the sections: one per iteration, each with its id, title, a mini track of its sections and shared / own. + New bug / + New task open a sheet from the right. An iteration's page has the siblings as chips under its hero.",
      good: "Iterations are seen at a glance and read as work beside the feature, not part of it. The Features table shows them as sub-rows.", bad: "Takes height on every visit, even with none (would collapse to one line then). Tiles wrap past four." },
    f3: { idea: "Tabs over the split: the feature, then each iteration. A tab swaps the list and card in place for that iteration's own sections, with a head line saying where its code goes; + New is a tab too. The feature's hero and Needs you stay on top whichever track is shown.",
      good: "Never leaves the feature's page; switching between the feature and a fix is one click; the Features table shows them as small pills.", bad: "Two levels of tabs (workflow tabs and tracks) in one window; an iteration has no page of its own to link to (it would still have #feature/<id> for links)." },
  };
  function notes() {
    const n = NOTES[st.c];
    document.getElementById("notesbody").replaceChildren(
      el("h3", {}, `${st.c.toUpperCase()} · ${LOOKS.find(([c]) => c === st.c)[1]}`),
      el("p", {}, n.idea), el("h4", {}, "Good"), el("p", {}, n.good), el("h4", {}, "Watch for"), el("p", {}, n.bad),
      el("h3", {}, "The same in every look"),
      el("ul", {},
        el("li", {}, "An iteration is a feature folder of its own inside the parent's: SF-0052/Iterations/SF-0052-B1, with its own Ticket, documents, sessions and tabs, and any route (Debug, Quick, Lite, the full plan)."),
        el("li", {}, "Its Review is not needed (the feature's Review covers it); its Merge is \"Bring into SF-0052\". On the feature's branch it is done once built; with its own worktree it is a merge you press, and a clash goes to a session to resolve."),
        el("li", {}, "Its waits roll up into the feature's Needs you, tagged with its id, and so into the Features count and the Engineering home."),
        el("li", {}, "Bringing one in after the review makes the feature's Review out of date (try Bring into SF-0052 on T1, then go back to the Overview)."),
        el("li", {}, "Once the feature is merged, no new iterations: make a new feature instead.")),
      el("h3", {}, "Chosen (round one)"),
      el("ul", {},
        el("li", {}, "The look: F2 Strip."),
        el("li", {}, "The name: Iteration (over Follow-up and Side task)."),
        el("li", {}, "The feature's Merge only warns about iterations not in yet; it never waits for them.")),
      el("h3", {}, "Open questions"),
      el("ul", {},
        el("li", {}, "Should an iteration from QA or the MR page open it straight away, or only add it to the list?")));
  }

  // ---------------------------------------------------------------- drawing
  function draw() {
    document.documentElement.dataset.theme = document.documentElement.dataset.shade = st.t;
    bar();
    const page = { overview: overviewPage, new: newPage, child: childPage, table: tablePage }[st.p]();
    document.getElementById("fu-page").replaceChildren(page);
    if (!document.getElementById("notes").hidden) notes();
  }
  read();
  write();
  draw();
  window.FuBoard = { go, data: () => D };
})();
