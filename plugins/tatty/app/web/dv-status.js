// Task Status viewer: the build dashboard. The document is the executor's working memory (a header the
// agent rewrites, every validation attempt with its commands, a risk list that only grows, one long Step Log
// entry per task); a person wants to know where the build stands, whether anything needs them, whether
// anything went wrong on the way, and what changed from the plan. It opens on that, lays the units out as a
// strip (status and one dot per check attempt), shows each unit's latest checks with earlier attempts folded,
// and turns the Step Log into an activity feed. It checks the header against the attempts and says so when
// they disagree. Plain English comes from the Task Breakdown or the Lite Brief, whichever the feature has.
"use strict";
(function () {
  const { el, chip, at, statusClass, inline, text, read, row, section, ids, idChip, callout, plural, files } = window.K;

  const none = s => !s || /^(none|nothing|n\/a|—|-)\.?$/i.test(String(s).trim());
  const unitId = s => (String(s || "").match(/^WU\d+[a-z]?/) || [""])[0];
  const isDone = s => /^done$/i.test(s || "");
  const isBuilt = s => /^(done|implemented)$/i.test(s || "");
  const isEng = w => /engineer/i.test(w || "");
  const who = w => isEng(w) ? chip(/agent/i.test(w) ? "You + agent" : "You", "warn") : chip("Agent", "todo");
  const RESULT = { passed: ["passed", "done"], failed: ["failed", "bad"], pending: ["not run yet", "now"], waived: ["waived", "skip"] };
  const result = r => { const [l, c] = RESULT[String(r || "").toLowerCase()] || [r || "—", "todo"]; return chip(l, c + " st-res"); };
  const clip = (s, n) => { s = String(s || ""); if (s.length <= n) return s; const cut = s.slice(0, n); const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("; ")); return (end > n * 0.5 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, "") + "…"); };
  const noIds = s => String(s || "").replace(/\s*\((?:plan\s+)?(?:§\d+[a-z]?|[A-Z]{1,2}\d+[a-z]?)(?:[,\s]+(?:§\d+[a-z]?|[A-Z]{1,2}\d+[a-z]?))*\)/g, "");
  const firstSentence = s => (String(s || "").match(/^[\s\S]*?[.!?](?=\s|$)/) || [String(s || "")])[0];

  // The plan the status works from: the breakdown's units and tasks, or the Lite Brief's one unit
  function planOf(ctx) {
    const kind = ctx.model("Task Breakdown") ? "Task Breakdown" : ctx.model("Lite Brief") ? "Lite Brief" : "";
    const m = kind ? ctx.model(kind) : null;
    const units = {}, tasks = {};
    for (const u of (m && m.units) || []) { units[u.id] = u; for (const t of u.tasks || []) tasks[t.id] = t; }
    return { kind, units, tasks };
  }

  // Everything the page needs, worked out once.
  function derive(m, ctx) {
    const b = m.board;
    const uSt = id => (b.units[id] || {}).status || "", tSt = id => (b.tasks[id] || {}).status || "";
    const order = b.order.units;
    const attempts = {};
    for (const u of order) attempts[u] = ((m.validation || {})[u] || {}).attempts || [];
    const latest = u => attempts[u][attempts[u].length - 1] || null;
    const cur = unitId(m.currentUnit) || order.find(u => !isDone(uSt(u))) || "";
    const curA = cur ? latest(cur) : null;
    const failedNow = curA && /fail/i.test(curA.outcome) && !isDone(uSt(cur)) ? curA.checks.filter(c => /failed/i.test(c.result)) : [];
    const pendingYours = curA && !isDone(uSt(cur)) ? curA.checks.filter(c => /pending/i.test(c.result) && isEng(c.who)) : [];
    const waived = order.flatMap(u => (latest(u) ? latest(u).checks : []).filter(c => /waived/i.test(c.result)).map(c => ({ u, c })));
    const retried = order.filter(u => attempts[u].length > 1);
    // Risks: the document only ever appends. Newest first, repeats dropped.
    const seen = new Set();
    let repeats = 0;
    const risks = (m.risks || [])
      .slice().sort((a, z) => (z.date || "").localeCompare(a.date || "") || z.n - a.n)
      .filter(r => { const k = r.text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); if (seen.has(k)) { repeats++; return false; } seen.add(k); return true; });
    const changes = [
      ...(m.decisions || []).map(d => ({ type: "decision", ...d })),
      ...(m.changes || []).map(c => ({ type: "change", ...c })),
    ].sort((a, z) => (z.date || "").localeCompare(a.date || ""));
    const steps = b.order.tasks.filter(t => (m.steps || {})[t]).reverse();
    return { b, uSt, tSt, order, attempts, latest, cur, curA, failedNow, pendingYours, waived, retried, risks, repeats, changes, steps, plan: planOf(ctx) };
  }

  const unitName = (D, u) => (D.plan.units[u] && D.plan.units[u].name) || ((D.b.units[u] || {}).outcome) || u;
  const checkLabel = c => `check ${c.n}`;

  // ---------------------------------------------------------------- the unit strip
  function strip(D, m, ctx) {
    const panel = el("div", { class: "st-strip-panel" });
    const show = u => {
      ctx.ui.stTile = ctx.ui.stTile === u ? "" : u;
      for (const t of tiles.children) t.classList.toggle("on", t.dataset.tile === ctx.ui.stTile);
      panel.replaceChildren(ctx.ui.stTile ? unitChecks(D, ctx.ui.stTile, ctx, true) : "");
    };
    const tiles = el("div", { class: "st-strip" + (at(ctx, "read") ? "" : " compact"), role: "list" }, D.order.map(u => {
      const s = D.uSt(u), a = D.attempts[u], here = u === D.cur;
      const tasks = (D.b.units[u] || {}).tasks || [];
      const done = tasks.filter(t => isBuilt(D.tSt(t))).length;
      return el("button", { type: "button", role: "listitem", class: `st-tile st-${statusClass(s)}${here ? " cur" : ""}${ctx.ui.stTile === u ? " on" : ""}`, "data-tile": u,
        title: `${u} · ${unitName(D, u)} · ${s || "Todo"}${a.length ? ` · ${plural(a.length, "check attempt")}` : ""}`,
        onclick: () => at(ctx, "read") && D.attempts[u].length ? ctx.open("Task Status", "#val-" + u) : show(u) },
        el("span", { class: "st-tile-top" }, el("b", {}, u), el("span", { class: "st-dots" }, a.map(x => el("i", { class: "st-dot " + statusClass(x.outcome), title: `attempt ${x.n}: ${x.outcome}${x.run ? ", " + x.run : ""}` })))),
        at(ctx, "read") ? el("span", { class: "st-tile-name" }, inline(unitName(D, u), ctx, { ids: false })) : "",
        el("span", { class: "st-tile-foot" }, here && m.currentTask && !none(m.currentTask) ? `${m.currentTask} now` : isDone(s) ? "done" : tasks.length ? `${done}/${tasks.length} tasks built` : (s || "to do").toLowerCase()));
    }));
    if (ctx.ui.stTile) panel.append(unitChecks(D, ctx.ui.stTile, ctx, true));
    return el("div", { class: "st-strip-wrap" }, tiles, panel);
  }

  // ---------------------------------------------------------------- one unit's checks
  function checkLine(c, ctx) {
    const note = c.note || (/failed/i.test(c.result) && c.exit ? c.exit : "");
    return el("li", { class: "st-check r-" + String(c.result || "").toLowerCase() },
      el("span", { class: "st-check-head" }, result(c.result), who(c.who), el("span", { class: "st-check-n" }, checkLabel(c))),
      el("span", { class: "st-check-text" }, read("span", "", at(ctx, "full") ? c.text : noIds(c.text), ctx),
        c.acceptance && c.acceptance.length && at(ctx, "read") && !at(ctx, "full") ? el("span", { class: "st-acc" }, " · proves ", ids(c.acceptance, ctx, { status: false })) : ""),
      note && !/passed/i.test(c.result) ? read("span", "st-check-note", clip(note, at(ctx, "full") ? 400 : 180), ctx) : "",
      at(ctx, "full") && c.cmd ? el("pre", { class: "st-cmd" }, `$ ${c.cmd}${c.exit ? "\n→ " + c.exit : ""}${c.output && !/^0 line/.test(c.output) ? "\n" + c.output : ""}`) : "");
  }

  function unitChecks(D, u, ctx, compact) {
    const a = D.attempts[u], last = a[a.length - 1];
    const pu = D.plan.units[u];
    const same = (a, b) => String(a || "").toLowerCase().replace(/\W+/g, "") === String(b || "").toLowerCase().replace(/\W+/g, "");
    let outcome = (D.b.units[u] || {}).outcome || (pu && pu.outcome);
    if (same(outcome, unitName(D, u)) && !compact) outcome = "";
    const head = el("div", { class: "st-unit-head" },
      compact ? [el("span", { class: "dv-num" }, u), el("b", {}, inline(unitName(D, u), ctx))] : "",
      compact && D.uSt(u) ? chip(D.uSt(u), statusClass(D.uSt(u))) : "");
    if (!last) return el("div", { class: "st-unit" + (compact ? " card" : ""), "data-id": compact ? null : u }, head,
      outcome ? el("p", { class: "small" }, el("span", { class: "dv-label" }, "After this you can "), inline(outcome, ctx)) : "",
      el("p", { class: "dim small" }, "No check has been run on this unit yet."));
    const earlier = a.slice(0, -1);
    const checks = compact && !at(ctx, "read") ? last.checks.filter(c => !/passed/i.test(c.result)) : last.checks;
    return el("div", { class: "st-unit" + (compact ? " card" : "") }, head,
      outcome && at(ctx, "read") ? el("p", { class: "small" }, el("span", { class: "dv-label" }, "After this you can "), inline(outcome, ctx)) : "",
      el("div", { class: "st-attempt-head small dim" }, `Attempt ${last.n}${a.length > 1 ? ` of ${a.length}` : ""}`, last.run ? ` · ${last.run}` : "",
        last.why && !/^first run$/i.test(last.why) ? [" · ", inline(last.why, ctx)] : "", " · ", chip(last.outcome || "—", statusClass(last.outcome))),
      checks.length ? el("ul", { class: "st-checks" }, checks.map(c => checkLine(c, ctx))) : el("p", { class: "small dim" }, plural(last.checks.length, "check") + ", all passed."),
      earlier.length ? el("details", { class: "st-earlier", open: at(ctx, "full") },
        el("summary", {}, `Earlier ${earlier.length === 1 ? "attempt" : "attempts"}: `, earlier.map((x, i) => [i ? ", " : "", `${x.n} ${String(x.outcome || "").toLowerCase()}`]),
          " · what failed"),
        earlier.map(x => el("div", { class: "st-old" },
          el("div", { class: "small dim" }, `Attempt ${x.n}${x.run ? " · " + x.run : ""}${x.why && !/^first run$/i.test(x.why) ? " · " : ""}`, x.why && !/^first run$/i.test(x.why) ? inline(x.why, ctx) : "", " · ", chip(x.outcome || "—", statusClass(x.outcome))),
          el("ul", { class: "st-checks" }, (at(ctx, "full") ? x.checks : x.checks.filter(c => !/passed/i.test(c.result))).map(c => checkLine(c, ctx)))))) : "");
  }

  function checksSection(D, ctx) {
    const units = D.order.filter(u => D.attempts[u].length || u === D.cur);
    const first = units.filter(u => D.attempts[u].length === 1 && isDone(D.attempts[u][0].outcome)).length;
    return section({ key: "checks", id: "checks", title: "Checks, unit by unit", count: units.length,
      sub: [first ? `${first} passed first time` : "", D.retried.length ? `${D.retried.length} needed another try` : "", D.waived.length ? `${plural(D.waived.length, "check")} waived` : ""].filter(Boolean).join(" · ") || "the latest attempt of each unit",
      body: () => el("div", { class: "st-units" }, units.map(u => {
        const a = D.attempts[u], last = a[a.length - 1];
        const counts = {};
        for (const c of last ? last.checks : []) counts[c.result] = (counts[c.result] || 0) + 1;
        const line = last ? [`${plural(last.checks.length, "check")}: ` + Object.entries(counts).map(([k, n]) => `${n} ${RESULT[k] ? RESULT[k][0] : k}`).join(", "),
          a.length > 1 ? `attempt ${last.n} of ${a.length}${last.why ? ", " + last.why : ""}` : ""].filter(Boolean).join(" · ") : "not checked yet";
        const r = row({ key: "val-" + u, id: u, title: unitName(D, u), line, open: u === D.cur && !isDone(D.uSt(u)),
          chips: [el("span", { class: "st-dots" }, a.map(x => el("i", { class: "st-dot " + statusClass(x.outcome), title: `attempt ${x.n}: ${x.outcome}` }))),
            chip(D.uSt(u) || "Todo", statusClass(D.uSt(u)))],
          body: () => unitChecks(D, u, ctx, false) }, ctx);
        r.dataset.anchor = "val-" + u;
        return r;
      })) }, ctx);
  }

  // ---------------------------------------------------------------- what changed while building
  function changesSection(D, ctx) {
    if (!D.changes.length) return "";
    const yours = D.changes.filter(c => c.type === "decision" || c.who === "you").length;
    return section({ key: "changes", id: "changes", title: "What changed while building", count: D.changes.length, min: "read",
      sub: `from the plan, ${yours === D.changes.length ? "all approved by you" : `${yours} approved by you`}`,
      body: () => el("div", { class: "st-changes" }, D.changes.map((c, i) => c.type === "decision"
        ? row({ key: "dec" + i, title: c.decision, line: c.resolution, chips: [chip("decision", "now"), ids(c.ids, ctx), el("span", { class: "small dim st-date" }, c.date)],
          body: () => el("dl", { class: "dv-kv" }, el("dt", {}, "Decided"), el("dd", {}, read("span", "", c.decision, ctx)), el("dt", {}, "Resolution"), el("dd", {}, read("span", "", c.resolution, ctx))) }, ctx)
        : row({ key: "chg" + i, title: K.stripRefs(c.change), line: c.why ? "because " + c.why.replace(/^\w/, x => x.toLowerCase()) : "",
          chips: [c.who === "you" ? chip("you approved", "warn") : chip(c.by || "agent", "todo"), el("span", { class: "small dim st-date" }, c.date)],
          body: () => el("dl", { class: "dv-kv" }, el("dt", {}, "Touches"), el("dd", {}, c.ids.length ? ids(c.ids, ctx, { gloss: false }) : inline(c.what, ctx)),
            el("dt", {}, "The change"), el("dd", {}, read("span", "", c.change, ctx)), el("dt", {}, "Why"), el("dd", {}, read("span", "", c.why, ctx)),
            el("dt", {}, "Approved by"), el("dd", {}, c.by || "—")) }, ctx))) }, ctx);
  }

  // ---------------------------------------------------------------- risks
  function riskItem(r, ctx) {
    return el("li", { class: "st-risk" }, el("span", { class: "st-risk-date" }, r.date || ""), read("span", "st-risk-text", r.text, ctx), r.ids.length ? ids(r.ids, ctx) : "");
  }
  function risksSection(D, ctx) {
    if (!D.risks.length) return "";
    const show = at(ctx, "full") ? 10 : 4;
    return section({ key: "risks", id: "risks", title: "Risks noted while building", count: D.risks.length, min: "read",
      sub: `newest first${D.repeats ? ` · ${plural(D.repeats, "repeat")} dropped` : ""} · the document never marks one closed`,
      body: () => el("div", {}, el("ul", { class: "st-risks" }, D.risks.slice(0, show).map(r => riskItem(r, ctx))),
        D.risks.length > show ? el("details", { class: "st-more" }, el("summary", {}, `${D.risks.length - show} older`),
          el("ul", { class: "st-risks" }, D.risks.slice(show).map(r => riskItem(r, ctx)))) : "") }, ctx);
  }

  // ---------------------------------------------------------------- the Step Log, as an activity feed
  function stepBody(t, s, D, ctx) {
    return el("div", { class: "st-step" },
      s.full && s.summary ? read("p", "", s.summary, ctx) : read("p", "", s.first, ctx),
      s.files && s.files.length ? el("div", {}, el("div", { class: "dv-label" }, `Files (${s.filesCount || s.files.length})`), files(s.files)) : s.filesNote ? read("p", "small dim", s.filesNote, ctx) : "",
      s.validation ? el("p", { class: "small" }, el("span", { class: "dv-label" }, "Checked "), inline(s.validation, ctx)) : "",
      s.toValidate && s.toValidate.length ? el("div", {}, el("div", { class: "dv-label" }, "What the unit's check should look at"), el("ul", {}, s.toValidate.map(x => read("li", "", x, ctx)))) : "",
      s.concerns && s.concerns.length ? el("div", {}, el("div", { class: "dv-label" }, `Concerns raised (${s.concernCount})`), el("ul", {}, s.concerns.map(x => read("li", "", x, ctx)))) : "");
  }
  function activitySection(D, m, ctx) {
    if (!D.steps.length) return "";
    const line = t => {
      const s = m.steps[t], pt = D.plan.tasks[t];
      const gloss = at(ctx, "full") ? s.first : (pt && pt.plain ? firstSentence(pt.plain) : s.first);
      if (at(ctx, "full")) return row({ key: "step-" + t, id: t, title: s.title, line: gloss,
        chips: [pt && isEng(pt.executor) ? chip("yours", "warn") : "", s.filesCount ? el("span", { class: "small dim" }, plural(s.filesCount, "file")) : "", chip(D.tSt(t) || s.status, statusClass(D.tSt(t) || s.status))],
        body: () => stepBody(t, s, D, ctx) }, ctx);
      return el("div", { class: "st-act", "data-id": t }, idChip(t, ctx, { status: false }),
        el("span", { class: "st-act-main" }, el("b", {}, inline(s.title, ctx, { ids: false })), gloss ? read("span", "st-act-gloss", gloss, ctx) : ""),
        el("span", { class: "st-act-side" }, pt && isEng(pt.executor) ? chip("yours", "warn") : "", chip(D.tSt(t) || s.status, statusClass(D.tSt(t) || s.status))));
    };
    const show = 8;
    return section({ key: "activity", id: "activity", title: "Activity", count: D.steps.length, min: "read", open: at(ctx, "full") ? true : D.cur ? true : false,
      sub: `one line per task, newest first${at(ctx, "full") ? " · open one for its Step Log entry" : ""}`,
      body: () => el("div", { class: "st-feed" }, D.steps.slice(0, show).map(line),
        D.steps.length > show ? el("details", { class: "st-more" }, el("summary", {}, `${D.steps.length - show} earlier`), el("div", { class: "st-feed" }, D.steps.slice(show).map(line))) : "") }, ctx);
  }

  // ---------------------------------------------------------------- the agent's own notes
  function resumeSection(D, m, ctx) {
    const r = m.resume || {};
    const done = m.progress && m.progress.tasks ? m.progress.tasks[0] : 0;
    const stale = /no task files yet/i.test(r.reconcile || "") && done > 0;
    return section({ key: "resume", title: "Resume here", min: "full", open: true, sub: "what the next session of the executor reads first",
      body: () => el("div", {},
        el("dl", { class: "dv-kv" }, [["Read", r.read], ["Reconcile", r.reconcile], ["Waiting on", r.waiting], ["Next", r.next], ["Blocking", m.blocking], ["Brief read", m.briefRead]]
          .filter(([, v]) => v).flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, inline(v, ctx))])),
        stale ? callout("warn", "Stale line:", `"no task files yet" is still there with ${plural(done, "task")} done; the line is the template's and nothing updates it.`, ctx) : "") }, ctx);
  }

  // Waived checks did not pass and were accepted anyway: name them when there are a few, sum them up when not
  function waivedNote(D) {
    const w = D.waived;
    if (w.length <= 2) return w.map(({ u, c }) => `**${u} ${checkLabel(c)} was waived** (accepted without passing): ${clip(noIds(K.stripRefs(c.text)), 90)}` +
      (c.note ? ` (${clip(c.note.replace(/^(Engineer waived|Waived by the engineer)[.:]?\s*/i, ""), 130)})` : ""));
    const units = [...new Set(w.map(x => x.u))];
    const tally = new Map();
    for (const { c } of w) { const f = (c.text.match(/`(?:bash\s+)?(?:[\w.-]+\/)*([\w.-]+\.(?:sh|py|js))\b[^`]*`/) || [])[1]; if (f) tally.set(f, (tally.get(f) || 0) + 1); }
    const top = [...tally].sort((a, z) => z[1] - a[1]).slice(0, 3);
    return [`**${w.length} checks were waived** (accepted without passing), in ${plural(units.length, "unit")}` +
      (top.length ? `; most are runs of ${top.map(([f, n]) => `\`${f}\` (${n})`).join(", ")}` : "") + ". Each unit's checks name them."];
  }

  function render(m, ctx) {
    const D = derive(m, ctx);
    const p = m.progress || {}, [u0, u1] = p.units || [0, D.order.length], [t0, t1] = p.tasks || [0, D.b.order.tasks.length];
    const complete = /^complete/i.test(m.state);
    const r = m.resume || {};
    // The lead: where it stands, in a sentence a person can take in
    let lead;
    if (complete) lead = `Built and checked: all ${plural(u1, "work unit")} and ${plural(t1, "task")} are done.` +
      (D.retried.length ? ` ${D.retried.length} of the units failed a check the first time and passed after a fix.` : "");
    else if (D.cur) {
      const tasks = (D.b.units[D.cur] || {}).tasks || [], name = unitName(D, D.cur);
      lead = `Now on ${D.cur}: ${name.replace(/^\w/, c => c.toUpperCase()).replace(/\.$/, "")}. ` +
        (tasks.length && tasks.every(t => isBuilt(D.tSt(t))) ? `All ${plural(tasks.length, "task")} built.` : `${tasks.filter(t => isBuilt(D.tSt(t))).length} of its ${plural(tasks.length, "task")} built.`) +
        (!none(m.next) ? ` Next: ${m.next.replace(/\.$/, "")}.` : "");
    } else lead = `${u0} of ${plural(u1, "work unit")} done.`;

    const needs = [];
    const showCur = { label: "Show me", run: () => ctx.open("Task Status", "#val-" + D.cur) };
    if (!none(m.blocking)) needs.push({ text: `Blocked: ${m.blocking}`, cls: "bad" });
    if (D.failedNow.length) needs.push({ cls: "bad", act: showCur,
      text: `${D.cur} failed its checks (attempt ${D.curA.n}): ${D.failedNow.map(c => `${checkLabel(c)}${c.exit ? ` (${c.exit})` : ""}`).join(", ")}. Decide: fix and re-run, or waive.` });
    if (D.pendingYours.length) needs.push({ act: showCur,
      text: `${plural(D.pendingYours.length, "check")} in ${D.cur} ${D.pendingYours.length === 1 ? "is" : "are"} yours to run: ${D.pendingYours.map(c => c.n).join(", ")}.` });
    if (D.cur && !D.curA) {
      const pu = D.plan.units[D.cur];
      for (const t of ((pu && pu.tasks) || []).filter(t => isEng(t.executor) && !isDone(D.tSt(t))))
        needs.push({ text: `${t.id} ${t.title}: yours, in ${D.cur}`, act: { label: "Show me", run: () => ctx.open(D.plan.kind, t.id) } });
      if (pu && isEng(pu.validatedBy)) needs.push({ text: `When ${D.cur}'s tasks are done, you check it: ${plural(pu.checks.filter(c => isEng(c.who)).length, "check")} of yours.` });
    }
    // The header against the attempts: the agent rewrites the header; the attempts are the record
    const warn = [];
    if (D.failedNow.length && !/fail|block/i.test(m.state))
      warn.push(`The header says **${m.state}**${none(r.waiting) ? " and that it is waiting on nothing" : ""}, but ${D.cur}'s last check run (attempt ${D.curA.n}, ${D.curA.run}) **failed**` +
        (D.pendingYours.length ? ` and ${plural(D.pendingYours.length, "check")} of yours ${D.pendingYours.length === 1 ? "was" : "were"} never run` : "") + ". The attempt is the record; the header is behind it.");
    else if (D.pendingYours.length && none(r.waiting))
      warn.push(`The header says it is waiting on nothing, but ${plural(D.pendingYours.length, "check")} of yours in ${D.cur} ${D.pendingYours.length === 1 ? "is" : "are"} still to run.`);
    const know = [
      ...waivedNote(D),
      D.risks.length ? `Newest risk (${D.risks[0].date}): ${clip(D.risks[0].text, 220)}` : "",
    ].filter(Boolean);

    const root = el("div", { class: "dv stv" });
    root.append(K.gist({
      kicker: `Task Status · updated ${m.updated || "?"}`,
      title: `${ctx.feature}: ${ctx.info ? ctx.info.title : ""}`,
      lead,
      state: [m.state || "—", complete ? "done" : D.failedNow.length ? "bad" : "", `${u0} of ${u1} units · ${t0} of ${t1} tasks`],
      facts: [[`${u0}/${u1}`, "work units done", u0 === u1 ? "done" : "now"], [`${t0}/${t1}`, "tasks done"],
        [D.retried.length, "units needed another try", D.retried.length ? "warn" : "", D.retried.length ? () => ctx.open("Task Status", "#checks") : null],
        [D.risks.length, "risks noted", "", D.risks.length ? () => { ctx.ui["sec:risks"] = true; ctx.open("Task Status", "#risks"); } : null]],
      needs, needsNone: complete ? "the build is complete." : "nothing right now.",
      know: { title: "Know this", items: know },
      warn,
    }, ctx));
    root.append(section({ key: "strip", title: "Work units", count: D.order.length, open: true,
      sub: at(ctx, "read") ? "a dot per check attempt (red failed, green passed) · click a unit for its checks" : "a dot per check attempt · click one for its checks",
      body: () => strip(D, m, ctx) }, ctx));
    const pu = D.cur && D.plan.units[D.cur];
    if (pu && !complete && DV.parts.breakdown && at(ctx, "read"))
      root.append(section({ key: "now", title: `Where it stands: ${D.cur}`, open: true, sub: `its tasks, from the ${D.plan.kind}`,
        body: () => el("div", { class: "bd-route stv-now" }, DV.parts.breakdown.unitCard(pu, ctx, { status: m })) }, ctx));
    if (at(ctx, "read")) root.append(checksSection(D, ctx));
    root.append(changesSection(D, ctx), risksSection(D, ctx), activitySection(D, m, ctx),
      (m.improvements || []).length ? section({ key: "impr", title: "Improvements the executor noted", count: m.improvements.length, min: "read", open: false,
        body: () => el("ul", {}, m.improvements.map(x => read("li", "", x, ctx))) }, ctx) : "",
      resumeSection(D, m, ctx),
      section({ key: "where", title: "Where it is built", min: "full", open: true, body: () => el("dl", { class: "dv-kv" },
        [["Branch", m.branch], ["Documents", (m.documents || "").replace(/^\*\*Documents:\*\*\s*/, "")], ["Updated", m.updated]]
          .filter(([, v]) => v).flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, inline(v, ctx))])) }, ctx));
    return root;
  }

  DV.view("Task Status", {
    render,
  });
})();
