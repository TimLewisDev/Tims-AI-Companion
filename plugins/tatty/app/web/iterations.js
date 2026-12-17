"use strict";
// A feature's iterations: bugs and tasks raised on a feature while or after it is built, each a feature of its own (its
// Ticket, documents, sections and sessions) in a folder inside the feature's (server.py, "iterations").
//
// On the feature's Overview, a strip of tiles between Needs you and the sections: one per iteration, with its id, its
// title, a small track of its sections and where its code goes. + New bug and + New task open the form in a sheet.
// On an iteration's own page (the Overview, as any feature's): the way back to its feature, its kind, where its code
// goes, and the feature's other iterations as chips; Make it a feature and Remove in place of Archive. Its Review is
// left out (the feature's covers it) and its Merge section is "Bring into <feature>": nothing to do on the feature's
// branch, a merge the person presses on a branch of its own, and a session to resolve it when that clashed.
// What waits on the person in an iteration rolls up into its feature's Needs you, the Features table and the
// Engineering home, tagged with its short id (B1, T2).

const ITERATION_MERGE_SKILL = "tatty:iteration-merge";
const ITER_STEP = { explore: "Explore", debug: "Debug", plan: "Plan", breakdown: "Tasks", build: "Build", review: "Review", merge: "Bring" };
const iterClient = Math.random().toString(36).slice(2, 10); // sent with "Write it for me", so its events are this page's

const iterShort = k => (k && k.iteration && k.iteration.short) || (k && k.name) || "";
const iterOwn = it => !!(it && (it.branch || it.mode === "own"));

// Where an iteration's Bring stands: { state, word, text, ready, clash, resolving }.
function iterationBring(k) {
  const it = k.iteration || {}, m = sectionByKey(k, "merge") || {}, built = sectionState(k, "build") === "done";
  const into = it.parentBranch || `${it.parent}'s branch`;
  if (!it.branch) {
    if (it.mode === "own") return { state: m.state || "todo", word: "Not started", text: `It gets a branch of its own from ${into} at its first Start, and is brought in once it is built.` };
    return built ? { state: "done", word: "On the feature's branch", text: `Its commits went straight onto ${into}: there is nothing to bring in.` }
      : { state: m.state || "todo", word: "In once built", text: `It works on ${into}, in ${it.parent}'s checkout, so it is in the feature as soon as it is built and committed.` };
  }
  if (it.brought) return { state: "done", word: "Brought in", text: `Merged into ${into}. Its branch ${it.branch} is kept; its worktree went back to the pool.` };
  if (it.conflict) {
    const files = (it.conflict.files || []);
    if (m.running) return { state: "doing", word: "Being resolved", resolving: true, text: `${m.running.name || "A session"} is merging ${it.branch} into ${into} and resolving the clash.` };
    return { state: "doing", word: "Clashes", clash: true, files,
      text: `Bringing it in clashed with ${into}. Nothing was merged: the merge was stopped and undone, and both branches are as they were.` };
  }
  return built ? { state: "todo", word: "Ready to bring in", ready: true, text: `${it.branch} is built. Bringing it in merges it into ${into}, in ${it.parent}'s checkout.` }
    : { state: "blocked", word: "Not built yet", text: "It is brought in once its Build is done." };
}

// An iteration's one state, for its tile, chip and table row: { g (a section group), word, glyph }.
function iterationState(k) {
  const b = iterationBring(k);
  if (asksFor(k.name).length) return { g: "needs", word: "Waiting for your answer", glyph: "running" };
  if (k.live) return { g: "running", word: "Running", glyph: "running" };
  if (b.clash) return { g: "needs", word: "Clashes: needs resolving", glyph: "stale" };
  if (b.ready) return { g: "needs", word: "Ready to bring in", glyph: "doing" };
  if (featureWaits(k).length) return { g: "needs", word: "Needs you", glyph: "doing" };
  if (b.state === "done") return { g: "done", word: iterOwn(k.iteration) ? "Done, brought in" : "Done, on the branch", glyph: "done" };
  const begun = (k.sections || []).some(s => (s.docs || []).length || s.state === "doing");
  return begun ? { g: "doing", word: "In progress", glyph: "doing" } : { g: "ready", word: "Not started", glyph: "todo" };
}

// What waits on the person in an iteration's Bring: [{ key, text, href, go }], as featureWaits has them.
function bringWaits(k) {
  if (!k.iteration || k.iteration.parentMerged) return [];
  const b = iterationBring(k);
  if (b.clash) return [{ key: "merge", text: `It clashes with ${k.iteration.parent}'s branch, so it couldn't be brought in`, href: featureHref(k.name), go: "Resolve" }];
  if (b.ready) return [{ key: "merge", text: `It is built and ready to bring into ${k.iteration.parent}`, href: featureHref(k.name), go: "Bring in" }];
  return [];
}

// The feature an iteration belongs to, from what the page has read: "" when it is not one (or not known yet).
function iterationParentName(name) {
  const own = featureCache.get(name);
  if (own && own.iteration) return own.iteration.parent;
  for (const [n, f] of featureCache) if ((f.iterations || []).some(k => k.name === name)) return n;
  for (const f of (homeData && homeData.features) || []) if ((f.iterations || []).some(k => k.name === name)) return f.name;
  return "";
}

// The lines the iterations add to a feature's Needs you: each of its iterations' waits, tagged with the iteration's id;
// on an iteration's own page, its Bring's.
function iterationNeedLines(f) {
  const line = (label, text, href, go) => el("div", { class: "sec-attn-line it-need", "data-label": label },
    el("span", {}, text), " ", el("a", { href }, go));
  if (f.iteration) return bringWaits(f).map(w => line("Bring", w.text + ".", "#", w.go)).map(n => { n.querySelector("a").addEventListener("click", e => { e.preventDefault(); pickSection("merge"); }); return n; });
  const out = [];
  for (const k of f.iterations || []) for (const w of featureWaits(k)) out.push(line(iterShort(k), `${k.title || k.name}: ${w.text}.`, w.href, w.go));
  return out;
}

// ---------------------------------------------------------------- on the feature's Overview: the strip

function iterationsStrip(f) {
  if (f.iteration) return "";
  const kids = f.iterations || [];
  const merged = featureMerged(f);
  const add = kind => el("button", { type: "button", class: "ag-ghost", id: "iter-new-" + kind.toLowerCase(), disabled: merged,
    title: merged ? "The feature is merged: make a new feature instead." : `A ${kind.toLowerCase()} on ${f.name}, built beside it and brought into its branch`,
    onclick: () => openIterationForm(f, kind) }, "+ New " + kind.toLowerCase());
  return el("section", { class: "it-strip", id: "iterations", "aria-label": "Iterations" },
    el("div", { class: "it-strip-h" }, el("b", {}, "Iterations"),
      el("span", { class: "ag-dim small" }, kids.length ? `${kids.length} on this feature · built beside it, brought into its branch`
        : "None yet: a bug or a change found on this feature, built beside it with sections of its own"),
      el("span", { class: "grow" }), add("Bug"), add("Task")),
    kids.length ? el("div", { class: "it-tiles" }, kids.map(iterationTile)) : "");
}

function iterationTile(k) {
  const s = iterationState(k), it = k.iteration;
  // the steps it takes: not Review (the feature's covers it), and not the other of Explore and Debug while untouched
  const steps = (k.sections || []).filter(x => x.state !== "skipped"
    && !(x.state === "todo" && !(x.docs || []).length && ((x.key === "debug" && it.kind !== "Bug") || (x.key === "explore" && it.kind === "Bug"))));
  const tile = el("a", { class: "it-tile ag-glass g-" + s.g, href: featureHref(k.name), "data-name": k.name, title: `${k.name}: ${k.title || ""}` },
    el("div", { class: "it-tile-h" }, taskTypeIcon(it.kind), el("b", { class: "it-id" }, iterShort(k)), el("span", { class: "grow" }),
      s.g === "running" || asksFor(k.name).length ? el("i", { class: "ag-pulse" }) : "", s.g === "needs" ? el("span", { class: "ag-tag warn" }, "needs you") : ""),
    el("div", { class: "it-tile-t" }, k.title || k.name),
    el("div", { class: "it-mini" }, steps.map(x => el("span", { class: "it-mstep st-" + glyphState(x), title: `${x.label || SECTION_LABELS[x.key]}: ${sectionWord(x)}` },
      el("i"), el("b", {}, ITER_STEP[x.key] || x.key)))),
    el("div", { class: "it-tile-f" }, el("span", { class: "ag-dim small" }, s.word), el("span", { class: "grow" }),
      el("span", { class: "it-modeword" + (iterOwn(it) ? " own" : "") }, iterOwn(it) ? "⑂ own worktree" : "⎇ on the branch")));
  return setContextMenu(tile, () => featureRowMenu(k, featureHref(k.name))); // features.js: Open, Start its next section…
}

// ---------------------------------------------------------------- the form that makes one, in a sheet

// pre: what it starts with when raised from somewhere else: { title, text, source: {kind, ref, label}, from (words for
// where), made(answer) (instead of going to the new iteration's page) }.
function openIterationForm(f, kind, pre = {}) {
  for (const old of document.querySelectorAll(".it-host")) old.remove();
  const host = el("div", { class: "ag it-host" }); // (the glass's colours, over whatever page it is on)
  const st = { kind: kind === "Task" ? "Task" : "Bug", own: false, runId: "", undo: null };
  const branch = (f.merge || {}).branch || "";
  const msg = el("p", { class: "small it-msg", role: "status" });

  const kinds = el("span", { class: "it-kinds", role: "radiogroup", "aria-label": "Bug or task" });
  const named = el("span", { class: "ag-dim small" });
  const hint = el("p", { class: "ag-dim small it-hint" });
  const paintKind = () => {
    kinds.replaceChildren(...["Bug", "Task"].map(k => el("button", { type: "button", class: k === st.kind ? "on" : "", role: "radio", "aria-checked": k === st.kind ? "true" : "false",
      onclick: () => { st.kind = k; paintKind(); } }, taskTypeIcon(k), " " + k)));
    const next = (f.iterationNext || {})[st.kind];
    named.textContent = next ? `It will be ${next}: a folder in ${f.name}/Iterations with its own documents and sessions.` : "";
    title.placeholder = st.kind === "Bug" ? "What goes wrong, e.g. the switch forgets its choice after a reload" : "What to change, e.g. add a sepia shade beside light and dark";
    hint.textContent = st.kind === "Bug" ? "It starts with Debug, as a bug does. Any section can be started after: a Lite Brief for the fix, or a full plan."
      : "It starts with Explore or Quick start. It can go the whole way too: plan, breakdown, build.";
  };
  const title = el("input", { class: "it-in", id: "iter-title", "aria-label": "Title", maxlength: "200" });
  const words = el("textarea", { class: "it-in", id: "iter-words", rows: "6", "aria-label": "In your words",
    placeholder: "In your own words: what you saw, what you expected, anything you know" });
  title.value = pre.title || "";
  words.value = pre.text || "";

  // "Write it for me": a small model writes the box from the title, the words and the feature's documents (the
  // server's "taskwrite" events, as a task's on the Tasks board); nothing is kept until Make is pressed.
  const writeBtn = el("button", { type: "button", class: "ag-ghost", id: "iter-write", title: "A small model reads your words and the feature's Ticket and plan, and fills the box" }, "✎ Write it for me");
  const writeNote = el("span", { class: "ag-dim small" });
  const undo = el("button", { type: "button", class: "ag-ghost", hidden: true, onclick: () => { if (st.undo !== null) words.value = st.undo; st.undo = null; undo.hidden = true; writeNote.textContent = ""; } }, "Undo");
  const stopWrite = () => {
    if (!st.runId) return;
    const runId = st.runId;
    st.runId = "";
    api("/api/iteration", { action: "write-cancel", feature: f.name, runId, client: iterClient }).catch(() => {});
  };
  writeBtn.addEventListener("click", async () => {
    if (st.runId) { stopWrite(); writeBtn.textContent = "✎ Write it for me"; writeNote.textContent = "Stopped."; return; }
    if (!title.value.trim() && !words.value.trim()) { writeNote.textContent = "Give it a title or a line first."; return; }
    const runId = "i" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    st.runId = runId;
    writeBtn.textContent = "Stop writing";
    writeNote.textContent = "Starting…";
    try {
      await api("/api/iteration", { action: "write", feature: f.name, kind: st.kind, title: title.value.trim(), note: words.value.trim(),
        runId, shape: "both", context: "board", client: iterClient });
    } catch (e) {
      if (st.runId === runId) { st.runId = ""; writeBtn.textContent = "✎ Write it for me"; writeNote.textContent = String(e.message || e); }
    }
  });
  const onEvent = e => {
    const ev = e.detail;
    if (!sheet.isConnected) { document.removeEventListener("tt-event", onEvent); return; }
    if (ev.type !== "taskwrite" || ev.name !== f.name || !st.runId || (ev.run ? ev.run.runId : ev.runId) !== st.runId) return;
    if (!ev.done) { writeNote.textContent = (ev.run && ev.run.step) || "Writing…"; return; }
    st.runId = "";
    writeBtn.textContent = "✎ Write it for me";
    if (!ev.ok) { writeNote.textContent = ev.error === "Stopped." ? "Stopped." : `Couldn't write it: ${ev.error}`; return; }
    st.undo = words.value;
    words.value = ev.text || "";
    undo.hidden = false;
    writeNote.textContent = `Written${ev.cost ? ` for $${ev.cost.toFixed(2)}` : ""}. Read it and change anything before you make it.`;
  };
  document.addEventListener("tt-event", onEvent);

  // where its code goes: the feature's branch (the default), or a branch of its own in a worktree pool slot
  const going = [...(f.sessions || []).filter(s => LIVE.has((sessionInfo.get(s.tag) || s).status)).map(s => s.name || "A session"),
    ...(f.iterations || []).filter(k => k.live && !iterOwn(k.iteration)).map(k => k.live.name || k.name)];
  const warn = el("p", { class: "it-warn small", hidden: !going.length },
    `⚠ ${going[0] || ""}${going.length > 1 ? ` (and ${going.length - 1} more)` : ""} ${going.length > 1 ? "are" : "is"} running in ${f.name}'s checkout. `
    + "On the feature's branch this iteration would work in the same files: choose Own worktree to keep them apart.");
  const where = el("div", { class: "it-where", role: "radiogroup", "aria-label": "Where its code goes" },
    ["shared", "own"].map(m => {
      const input = el("input", { type: "radio", name: "iter-where", value: m, id: "iter-where-" + m });
      input.checked = m === "shared";
      input.addEventListener("change", () => {
        st.own = m === "own" && input.checked;
        for (const o of where.children) o.classList.toggle("on", o.querySelector("input").checked);
        warn.hidden = st.own || !going.length;
      });
      return el("label", { class: "it-opt" + (m === "shared" ? " on" : "") }, input,
        el("span", {}, el("b", {}, m === "shared" ? `On ${f.name}'s branch` : "Own worktree"),
          el("small", {}, m === "shared"
            ? (branch ? `${branch}, in the feature's checkout. Nothing more on disk; it is in the feature once it is built.`
              : `${f.name} has no branch yet: start one of its sections first. Its commits go on that branch, in the feature's checkout.`)
            : `A branch of its own from ${branch || "the feature's branch"}, in a worktree pool slot. Safe beside another build; you bring it in when it is built.`)));
    }));

  const make = el("button", { type: "button", class: "primary", id: "iter-make" }, "Make the iteration");
  make.addEventListener("click", async () => {
    if (!title.value.trim()) { msg.textContent = "Say what it is first: the title."; title.focus(); return; }
    make.disabled = true;
    msg.textContent = "";
    try {
      const r = await api("/api/iteration", { action: "new", feature: f.name, kind: st.kind, title: title.value.trim(), text: words.value.trim(),
        isolate: st.own, source: pre.source || { kind: "feature" } });
      close();
      featureCache.delete(f.name);
      if (pre.made) pre.made(r); else location.hash = featureHref(r.name);
    } catch (e) { msg.textContent = String(e.message || e); make.disabled = false; }
  });

  const close = () => {
    if (st.runId && !confirm("It is still being written. Stop it and close?")) return;
    stopWrite();
    document.removeEventListener("tt-event", onEvent);
    host.remove();
  };
  const scrim = el("div", { class: "ag-scrim it-scrim", onclick: close });
  const sheet = el("aside", { class: "ag-sheet ag-glass solid it-sheet", "aria-label": "New iteration", id: "iter-form" },
    el("div", { class: "ag-sheet-h" }, el("h3", {}, `New iteration on ${f.name}`), el("button", { type: "button", class: "ag-x", title: "Close (Esc)", onclick: close }, "×")),
    el("div", { class: "ag-sheet-b it-form" },
      pre.from ? el("p", { class: "ag-dim small it-from" }, pre.from) : "",
      el("div", { class: "it-row" }, kinds, named),
      el("label", { class: "it-field" }, el("span", { class: "ag-dim small" }, "Title"), title),
      el("label", { class: "it-field" }, el("span", { class: "ag-dim small" }, "In your words"), words),
      el("div", { class: "it-row" }, writeBtn, undo, writeNote),
      el("h4", { class: "ag-h4" }, "Where its code goes"), where, warn, hint,
      el("div", { class: "it-row" }, make, el("button", { type: "button", onclick: close }, "Cancel")), msg));
  sheet.addEventListener("keydown", e => {
    if (e.key === "Escape") { e.stopPropagation(); close(); }
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); make.click(); }
  });
  paintKind();
  host.append(scrim, sheet);
  document.body.append(host);
  glide(sheet, [{ opacity: 0, transform: "translateX(24px)" }, { opacity: 1, transform: "none" }], 300);
  title.focus();
}

// The form from another page (QA, a review suggestion, a merge request thread, a board card): the feature is read first.
async function openIterationFor(name, kind, pre = {}) {
  let f;
  try { f = await api("/api/feature?name=" + encodeURIComponent(name)); }
  catch (e) { alert(`${name}: ${e.message || e}`); return; }
  if (f.iteration) { alert(`${name} is an iteration of ${f.iteration.parent}: add this one to ${f.iteration.parent} instead.`); return; }
  if (featureMerged(f)) { alert(`${name} is merged, so it takes no more iterations: make a new feature instead.`); return; }
  openIterationForm(f, kind, pre);
}

// Links to the iterations made from something ([{name, title}]), for the page it was raised on.
const iterationLinks = rows => ((rows || []).length ? el("span", { class: "it-made" }, "Iteration: ",
  rows.map((r, i) => [i ? ", " : "", el("a", { href: featureHref(r.name), title: r.title || "" }, r.name)])) : "");

// ---------------------------------------------------------------- on an iteration's own page

// Above its eyebrow: the way back to its feature, and which of the feature's iterations it is.
function iterationCrumb(f) {
  const it = f.iteration;
  if (!it) return "";
  const n = (it.siblings || []).length + 1;
  return el("div", { class: "it-crumbline" },
    el("a", { class: "ag-tag it-crumb", id: "iter-parent", href: featureHref(it.parent), title: `Back to ${it.parent}` }, "← ", el("b", {}, it.parent), it.parentTitle ? " · " + it.parentTitle : ""),
    el("span", { class: "ag-dim small" }, n > 1 ? `one of its ${n} iterations` : "its iteration"),
    it.parentMerged ? el("span", { class: "ag-tag" }, "the feature is merged") : "");
}

// In the eyebrow, beside its id.
const iterationKindTag = f => (f.iteration ? el("span", { class: "ag-tag it-kindtag" }, taskTypeIcon(f.iteration.kind), ` ${f.iteration.kind} iteration`) : "");

// Where its code goes, as a chip.
function iterationModeChip(f) {
  const it = f.iteration;
  if (!it) return "";
  const own = iterOwn(it);
  return el("span", { class: "ag-tag it-mode" + (own ? " own" : ""), title: own ? (it.branch ? `${it.branch}, in a worktree of its own` : "A branch of its own at its first Start")
    : `Its commits go on ${it.parentBranch || `${it.parent}'s branch`}, in the feature's checkout` },
    own ? (it.branch ? `⑂ ${it.branch}` : "⑂ Own worktree") : "⎇ On the feature's branch");
}

// The feature's other iterations, as chips under the title.
function iterationSiblings(f) {
  const kids = (f.iteration && f.iteration.siblings) || [];
  if (!kids.length) return "";
  return el("div", { class: "it-sibs", id: "iter-siblings" }, el("span", { class: "ag-dim small" }, `Also on ${f.iteration.parent}:`),
    kids.map(k => { const s = iterationState(k); return el("a", { class: "ag-tag it-sib g-" + s.g, href: featureHref(k.name), title: `${k.title || k.name}: ${s.word}` },
      el("span", { class: "ag-g st-" + s.glyph, "aria-hidden": "true" }, SECTION_GLYPH[s.glyph] || "○"), " ", taskTypeIcon(k.iteration.kind), " ", iterShort(k)); }));
}

// In place of Archive: make it a feature of its own, or take it back while it has nothing but its Ticket.
function iterationActions(f) {
  const it = f.iteration;
  const detach = el("button", { type: "button", class: "ag-ghost", id: "iter-detach", title: "Its folder moves up to features/ and it leaves the feature" }, "Make it a feature");
  detach.addEventListener("click", async () => {
    if (!confirm(`Make ${f.name} a feature of its own? Its folder moves up to features/, and it no longer belongs to ${it.parent}. Its branch stays as it is.`)) return;
    detach.disabled = true;
    try { await api("/api/iteration", { action: "detach", feature: f.name }); featureCache.delete(f.name); featureCache.delete(it.parent); route(); }
    catch (e) { alert(e.message || e); detach.disabled = false; }
  });
  const remove = el("button", { type: "button", class: "ag-ghost", id: "iter-remove", disabled: !f.ticketOnly,
    title: f.ticketOnly ? "Its folder and its Ticket go; its number isn't given again" : "Only while it has nothing but its Ticket: archive or delete its feature instead, or make it a feature of its own" }, "Remove");
  remove.addEventListener("click", async () => {
    if (!confirm(`Remove ${f.name}? Its folder and its Ticket go.`)) return;
    remove.disabled = true;
    try { await api("/api/iteration", { action: "remove", feature: f.name }); featureCache.delete(it.parent); location.hash = featureHref(it.parent); }
    catch (e) { alert(e.message || e); remove.disabled = false; }
  });
  return [detach, remove];
}

// Its Bring section's body: the branches it goes from and into, and a clash's files.
function iterationBringBody(f) {
  const it = f.iteration, b = iterationBring(f);
  const into = it.parentBranch || `${it.parent}'s branch`;
  return el("div", { class: "it-bring", id: "iter-bring-body" },
    el("p", { class: "it-body" }, b.text),
    it.branch ? el("div", { class: "it-flow" }, el("span", { class: "ag-tag" }, it.branch),
      el("span", { class: "it-arrow" + (b.state === "done" ? " done" : "") }, b.state === "done" ? "merged ⟶" : "⟶"), el("span", { class: "ag-tag" }, into)) : "",
    b.clash ? el("div", { class: "it-clash" }, el("b", {}, "Changed on both branches:"),
      (b.files || []).length ? b.files.map(p => el("code", {}, p)) : el("span", {}, "git didn't say which files.")) : "");
}

// Its Bring section's buttons, in place of Start.
function iterationBringButtons(f, s, open) {
  const it = f.iteration, b = iterationBring(f);
  const btns = el("div", { class: "sec-btns" });
  const msg = el("span", { class: "sec-why", role: "status" });
  const act = async (action, btn) => {
    btn.disabled = true;
    msg.textContent = action === "bring" ? "Bringing it in…" : "Looking…";
    try {
      const r = await api("/api/iteration", { action, feature: f.name });
      msg.textContent = action === "check" && !r.brought ? `It isn't in ${it.parentBranch || it.parent} yet.` : "";
      if (action === "check" && !r.brought) { btn.disabled = false; return; }
    } catch (e) { msg.textContent = String(e.message || e); }
    featureCache.delete(f.name);
    featureCache.delete(it.parent);
    route();
  };
  if (it.parentMerged) btns.append(el("span", { class: "sec-why" }, `${it.parent} is merged: this iteration can't be brought in any more.`));
  else if (b.ready) {
    const bring = el("button", { type: "button", class: "primary", id: "iter-bring", title: `git merge --no-ff ${it.branch}, in ${it.parent}'s checkout` }, `Bring into ${it.parent}`);
    bring.addEventListener("click", () => act("bring", bring));
    btns.append(bring, el("span", { class: "sec-why" }, `A merge into ${it.parentBranch || "the feature's branch"}, in the feature's checkout. Nothing is pushed.`));
  } else if (b.clash) {
    const resolve = el("button", { type: "button", class: "primary", id: "start-merge", title: "A session merges it in the feature's checkout and resolves the clash with you; it never pushes" }, "Resolve with Claude");
    resolve.disabled = !s.canStart;
    resolve.addEventListener("click", () => open("merge", { step: ITERATION_MERGE_SKILL }));
    const again = el("button", { type: "button", id: "iter-bring-again", title: "Try the merge again (after a change on either branch)" }, "Try again");
    again.addEventListener("click", () => act("bring", again));
    const check = el("button", { type: "button", id: "iter-check", title: "You merged it yourself: Tatty looks for it in the feature's branch" }, "I merged it");
    check.addEventListener("click", () => act("check", check));
    btns.append(resolve, again, check);
  } else if (b.resolving) btns.append(el("span", { class: "sec-run" }, "running"));
  else if (b.state !== "done") btns.append(el("span", { class: "sec-why" }, it.branch || it.mode === "own" ? b.text : "Nothing to press: it has no branch of its own."));
  btns.append(msg);
  return el("div", { class: "sec-acts" }, s.running ? el("span", { class: "sec-run" }, "running") : "", btns);
}

// The Branch drawer of an iteration: where its code is, in place of the feature's merge request.
function iterationBranchCard(f) {
  const it = f.iteration;
  return el("section", { class: "card merge-card" }, el("h4", {}, "Branch"),
    el("div", { class: "small" }, iterOwn(it)
      ? (it.branch ? ["Branch ", el("code", {}, it.branch), " from ", el("code", {}, it.parentBranch || it.parent), ", in a worktree of its own."]
        : ["A branch of its own from ", el("code", {}, it.parentBranch || `${it.parent}'s branch`), " is made at its first Start."])
      : ["On ", el("code", {}, it.parentBranch || `${it.parent}'s branch`), ", in the feature's checkout."]),
    el("div", { class: "small dim" }, `It has no merge request of its own: it goes into ${it.parent}'s.`));
}

// In the feature's Branch and merge drawer: its iterations that aren't in its branch yet. A warning, not a block.
function iterationsNotIn(f) {
  const out = (f.iterations || []).filter(k => iterationBring(k).state !== "done");
  if (!out.length || featureMerged(f)) return "";
  return el("div", { class: "st missing small", id: "merge-iterations" },
    `Not in the branch yet: ${out.map(k => `${iterShort(k)} (${iterationState(k).word.toLowerCase()})`).join(", ")}. A request made now leaves ${out.length === 1 ? "it" : "them"} out.`);
}

// A sub-row of the Features table, under its feature's.
function iterationRow(k) {
  const s = iterationState(k), it = k.iteration;
  const needed = (k.sections || []).filter(x => x.state !== "skipped");
  const done = needed.filter(x => x.state === "done").length;
  const waits = featureWaits(k).length;
  const meter = el("span", { class: "ag-meter" }), fill = el("i");
  fill.style.transform = `scaleX(${needed.length ? done / needed.length : 0})`;
  meter.append(fill);
  const href = featureHref(k.name);
  const row = el("tr", { class: "ag-frow it-sub g-" + s.g + (k.live ? " live" : ""), "data-name": k.name },
    el("td", {}, el("a", { class: "ag-fname", href }, el("span", { class: "it-elbow", "aria-hidden": "true" }, "└"), taskTypeIcon(it.kind), el("b", {}, iterShort(k)), el("span", {}, k.title || "")),
      el("div", { class: "ag-fnext" }, s.word, " · ", iterOwn(it) ? "own worktree" : "on the branch")),
    TABLE_COLS.map(([key]) => {
      const x = sectionByKey(k, key);
      const none = !x || (key === "debug" && x.state === "todo") || (key === "explore" && x.state === "todo" && it.kind === "Bug");
      return el("td", { class: "ag-gc", title: none ? "" : `${x.label || SECTION_LABELS[key]}: ${sectionWord(x)}` },
        none ? el("span", { class: "ag-g none", "aria-hidden": "true" }, "·") : sectionGlyph(x));
    }),
    el("td", {}, el("div", { class: "ag-mini" }, el("b", {}, `${done}/${needed.length}`), meter)),
    el("td", {}, waits ? el("span", { class: "ag-tag warn" }, `${waits} need${waits === 1 ? "s" : ""} you`) : ""),
    el("td", {}, k.live ? el("span", { class: "ag-livechip sm", title: k.live.name }, el("i", { class: "ag-pulse" }), k.live.name) : ""),
    el("td", { class: "ag-dim ag-num-c" }, String(k.docs)),
    el("td", { class: "ag-dim" }, ago(k.updated)));
  row.addEventListener("click", e => { if (!e.target.closest("a")) location.hash = href; });
  return setContextMenu(row, () => featureRowMenu(k, href));
}

// An iteration was made, brought in, clashed, made a feature or removed: whatever shows it or its feature is read again.
document.addEventListener("tt-event", e => {
  const ev = e.detail;
  if (ev.type !== "iteration") return;
  for (const n of [ev.feature, ev.child]) if (n) featureCache.delete(n);
  needsChanged(ev.feature);
  if (ev.child) needsChanged(ev.child);
});
