// Review-family viewers: the Review Suggestions (the branch review's findings, each with options and a
// decision) and the Questions lists (the pre-written questions a stage or a validation put to the person).
// Both are lists of decisions, so both lead with what is left to decide and what each decision did, and
// keep the reasoning behind each one a click away.
"use strict";
(function () {
  const { el, chip, at, statusClass, inline, text, read, row, section, plural } = window.K;
  const cap = s => String(s || "").replace(/^\w/, c => c.toUpperCase());
  const openList = (ctx, name, at) => ctx.open("Questions", at, name);

  // The options a person chose between: the chosen one ticked, the recommended one marked
  function options(list, chosen, ctx) {
    return el("ol", { class: "rv-opts" }, list.map(o => el("li", { class: "rv-opt" + (o.key === chosen ? " on" : "") + (o.recommended ? " rec" : "") },
      el("span", { class: "rv-okey" }, o.key === chosen ? "✓" : o.key.length <= 2 ? o.key : "•"),
      el("div", {}, el("div", { class: "rv-otitle" }, inline(o.title, ctx), o.recommended ? el("span", { class: "rv-rec" }, "recommended") : "",
        o.key === chosen ? el("span", { class: "rv-chosen" }, "chosen") : ""),
        o.detail && at(ctx, "read") ? read("div", "rv-odetail", o.detail, ctx) : ""))));
  }

  // ================================================================ Review Suggestions
  const SEV = [["critical", "Critical", "bad"], ["major", "Major", "bad"], ["minor", "Minor", "warn"], ["nit", "Nits", "todo"]];
  const RESULT_CLASS = { Applied: "done", Skipped: "skip", Blocked: "bad" };
  const dim = d => (d || "").replace(/-/g, " ");

  function review(m, ctx) {
    const ui = ctx.ui, f = ui.f = ui.f || { sev: "", dim: "", res: "" };
    const all = m.items;
    const count = (k, v) => all.filter(i => i[k] === v).length;
    const undecided = all.filter(i => !i.decision);
    const results = ["Applied", "Skipped", "Blocked"].map(r => [r, count("result", r)]).filter(([, n]) => n);
    const sevs = SEV.map(([k, label, cls]) => [k, label, cls, count("severity", k)]).filter(s => s[3]);
    const dims = [...new Set(all.map(i => dim(i.dimension)))].map(d => [d, all.filter(i => dim(i.dimension) === d).length]).sort((a, b) => b[1] - a[1]);
    const lead = `${plural(all.length, "suggestion")}: ${sevs.map(([k, label, , n]) => `${n} ${n === 1 ? label.toLowerCase().replace(/s$/, "") : label.toLowerCase()}`).join(", ")}. `
      + (undecided.length ? `${undecided.length} still wait${undecided.length === 1 ? "s" : ""} for your decision.`
        : results.length ? `All decided; ${results.map(([r, n]) => `${n} ${r.toLowerCase()}`).join(", ")}.` : "All decided; none applied yet.");
    const pick = (k, v) => () => { f[k] = f[k] === v ? "" : v; ctx.redraw(); };
    const root = el("div", { class: "dv rvv" });
    root.append(K.gist({
      kicker: `Review Suggestions · ${m.branch || "the branch"}${m.base ? " against " + m.base : ""}`,
      title: `Review of ${m.branch || "the branch"}`, lead,
      state: [m.status || "—", statusClass(m.status), m.decided ? `${m.decided[0]} of ${m.decided[1]} decided` : ""],
      facts: [...sevs.map(([k, label, cls, n]) => [n, label.toLowerCase(), cls, pick("sev", k)]),
        ...results.map(([r, n]) => [n, r.toLowerCase(), RESULT_CLASS[r], pick("res", r)])],
      needs: undecided.length ? [{ text: `${plural(undecided.length, "suggestion")} to decide, one at a time.`, act: { label: "Open the Review step ›" } }] : [],
      needsNone: undecided.length ? "" : m.status === "Applied" ? "every suggestion is decided and the changes are made" : "every suggestion is decided",
      know: { title: "What the review looked at", items: [dims.map(([d, n]) => `${n} ${d}`).join(" · "),
        m.reviewed ? `The branch as it was at \`${m.reviewed.slice(0, 7)}\`; anything committed since was not reviewed.` : ""].filter(Boolean) },
    }, ctx));

    const shown = all.filter(i => (!f.sev || i.severity === f.sev) && (!f.dim || dim(i.dimension) === f.dim) && (!f.res || i.result === f.res));
    const bar = el("div", { class: "rv-bar" }, K.filters([
      { key: "sev", label: "Severity", values: sevs.map(([k, label, cls, n]) => [k, n, cls]) },
      { key: "dim", label: "Kind", values: dims.map(([d, n]) => [d, n, "todo"]) },
      results.length > 1 ? { key: "res", label: "Result", values: results.map(([r, n]) => [r, n, RESULT_CLASS[r]]) } : null].filter(Boolean), f, () => ctx.redraw()),
      f.sev || f.dim || f.res ? el("span", { class: "dim small" }, `${shown.length} of ${all.length} shown · `,
        el("button", { type: "button", class: "dv-linkbtn", onclick: () => { f.sev = f.dim = f.res = ""; ctx.redraw(); } }, "show all")) : "");
    root.append(bar);

    const rowOf = i => row({ key: i.id, id: i.id, title: i.short || i.summary, cls: "rv-sev-" + i.severity,
      line: at(ctx, "read") ? i.rest : "",
      chips: [el("span", { class: "rv-dim" }, dim(i.dimension)), at(ctx, "read") && i.where ? inline("`" + i.where + "`", ctx) : "",
        i.decision ? chip(i.result ? `${i.decision} · ${i.result.toLowerCase()}` : `${i.decision} chosen`, i.result ? RESULT_CLASS[i.result] : "now") : chip("to decide", "warn")],
      body: () => el("div", { class: "rv-body" },
        i.rest ? read("p", "dv-plain", cap(i.rest), ctx) : "",
        at(ctx, "read") && i.finding ? el("div", {}, el("div", { class: "dv-label" }, "What the review found"), read("p", "rv-finding", i.finding, ctx)) : "",
        i.options.length ? el("div", {}, el("div", { class: "dv-label" }, i.decision ? "The choice" : "The options"), options(i.options, i.decision, ctx)) : "",
        i.note ? el("div", { class: "rv-note" }, el("span", { class: "dv-label" }, "Your note "), inline(i.note, ctx)) : "",
        i.result ? el("details", { class: "rv-done", open: at(ctx, "full") },
          el("summary", {}, chip(i.result, RESULT_CLASS[i.result] || "todo"), " What was changed"), read("p", "", i.resultText, ctx)) : "",
        at(ctx, "full") && i.where ? el("p", { class: "small dim" }, "Where: ", inline("`" + i.where + "`", ctx)) : "") }, ctx);

    for (const [k, label, , n] of sevs) {
      const list = shown.filter(i => i.severity === k);
      if (!list.length) continue;
      root.append(section({ key: "sev-" + k, title: label, count: list.length + (list.length < n ? ` of ${n}` : ""),
        open: k === "critical" || k === "major" || at(ctx, "read") || !!f.sev || !!f.dim || !!f.res,
        sub: { critical: "must be fixed before merging", major: "should be fixed before merging", minor: "worth fixing", nit: "small tidy-ups" }[k],
        body: () => el("div", { class: "rv-rows" }, list.map(rowOf)) }, ctx));
    }
    if (!shown.length) root.append(el("p", { class: "dim" }, "Nothing matches the filters."));
    root.append(section({ key: "head", title: "Where it was reviewed", min: "full", open: true, body: () => el("dl", { class: "dv-kv" },
      [["Repository", m.repository], ["Branch", m.branch], ["Base", m.base], ["Reviewed at", m.reviewed && "`" + m.reviewed + "`"], ["Full report", m.report && "`" + m.report + "` (temporary)"]]
        .filter(([, v]) => v).flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, inline(v, ctx))])) }, ctx));
    return root;
  }

  DV.view("Review Suggestions", {
    render: review,
  });

  // ================================================================ Questions
  const VERDICT = { passed: "done", accept: "done", carry: "done", answer: "done", keep: "done", waived: "skip", drop: "skip", leave: "skip", reject: "skip",
    failed: "bad", fix: "warn", risks: "warn", rerun: "warn", reword: "now", some: "warn" };
  const TALLY = { passed: "passed", waived: "waived", failed: "failed", fix: "fix task added", risks: "kept as risks", keep: "kept", accept: "accepted",
    reword: "reworded", reject: "rejected", carry: "carried", answer: "answered now", drop: "dropped", rerun: "run again", leave: "left", some: "some fixed" };
  const checkOf = t => (t.match(/^Check (\d+[a-z]?)\s*:\s*/i) || []);
  const shortName = L => cap(L.title.replace(/ from the .*$/, "").replace(/^(WU\d+) validation(, attempt \d+)?$/i, (_, u, a) => `${u}${a ? " (" + a.replace(/^, /, "") + ")" : ""}`));

  function questions(model, ctx) {
    // no list named: the feature's first Questions document
    const first = ((ctx.info.docs || []).find(d => d.kind === "Questions" && model.lists[d.name]) || {}).name;
    const name = ctx.name && model.lists[ctx.name] ? ctx.name : first || model.order[0];
    const L = model.lists[name];
    if (!L) return el("div", { class: "dv-none" }, el("p", {}, "No question lists in this feature."));
    const qs = L.questions, undecided = qs.filter(q => !q.decision);
    const tallies = {};
    for (const q of qs) if (q.decision) tallies[q.decision] = (tallies[q.decision] || 0) + 1;
    const root = el("div", { class: "dv rvv" });
    const kicker = L.validation ? "Questions · a work unit's validation" : `Questions · ${name.replace(/-/g, " ")}`;
    root.append(K.gist({
      kicker, title: cap(L.title), lead: L.for,
      state: [L.status || "—", statusClass(L.status), L.decided ? `${L.decided[0]} of ${L.decided[1]} decided` : ""],
      facts: Object.entries(tallies).sort((a, b) => b[1] - a[1]).map(([k, n]) => [n, TALLY[k] || k, VERDICT[k] || "todo"]),
      needs: undecided.length ? [{ text: `${plural(undecided.length, "question")} to decide.`, act: { label: "Answer in Tatty ›" } }] : [],
      needsNone: undecided.length ? "" : "every question is decided",
    }, ctx));

    // every list of the feature, to move between them (the rail lists them too)
    if (model.order.length > 1) root.append(el("nav", { class: "rv-lists", "aria-label": "The feature's question lists" },
      el("span", { class: "dv-flabel" }, "Lists"),
      model.order.map(n => { const x = model.lists[n]; const done = x.decided && x.decided[0] === x.decided[1];
        return el("button", { type: "button", class: "rv-list" + (n === name ? " on" : ""), title: x.for, onclick: () => openList(ctx, n) },
          shortName(x), el("span", { class: "rv-lcount " + (done ? "done" : "warn") }, x.decided ? `${x.decided[0]}/${x.decided[1]}` : "")); })));

    const rowOf = q => {
      const [, chk] = checkOf(q.title);
      const title = chk ? cap(q.title.slice(checkOf(q.title)[0].length)) : q.title;
      const cls = q.decision ? VERDICT[q.decision] || statusClass(q.decisionTitle) : "warn";
      return row({ key: q.id, id: q.id, title, cls: "rv-q rv-v-" + cls,
        line: at(ctx, "read") ? (q.decision ? `${q.decisionTitle}${q.appliedText && q.appliedText !== "recorded" ? " · " + q.appliedText : ""}` : q.take) : "",
        chips: [chk ? el("span", { class: "rv-dim" }, "check " + chk) : q.ref && !/^Open question/.test(q.ref) ? el("span", { class: "rv-dim" }, q.ref) : "",
          q.decision ? chip(TALLY[q.decision] || q.decision, cls) : chip("to decide", "warn")],
        body: () => el("div", { class: "rv-body" },
          // a validation's long context is the check's own instructions: its first sentence, the rest folded
          q.context && L.validation && q.context.length > 400 ? el("div", {}, read("p", "dv-plain", (q.context.match(/^[\s\S]*?[.!?](?=\s|$)/) || [q.context])[0], ctx),
            el("details", { class: "rv-done", open: at(ctx, "full") }, el("summary", {}, "How the check was run"), read("p", "", q.context, ctx)))
            : q.context ? read("p", "dv-plain", q.context, ctx) : "",
          q.take ? el("p", { class: "rv-take" }, el("span", { class: "dv-label" }, "The agent's take "), read("span", "", q.take, ctx)) : "",
          q.options.length ? el("div", {}, el("div", { class: "dv-label" }, q.decision ? "The choice" : "The options"), options(q.options, q.decision, ctx)) : "",
          q.note ? el("div", { class: "rv-note" }, el("span", { class: "dv-label" }, "Your note "), inline(q.note, ctx)) : "",
          q.applied ? el("p", { class: "small dim" }, `Applied ${q.applied}: `, inline(q.appliedText, ctx)) : "",
          /^Open question/.test(q.ref) && ctx.model("Familiarisation") ? el("p", { class: "small" }, el("button", { type: "button", class: "dv-linkbtn",
            onclick: () => ctx.open("Familiarisation", at(ctx, "read") ? "oq" + q.ref.replace(/\D/g, "") : "#open-questions") }, `${q.ref} in the Familiarisation document ›`)) : "") }, ctx);
    };
    root.append(section({ key: "qs", title: L.validation ? "The checks" : "The questions", count: qs.length, open: qs.length <= 12 || at(ctx, "read"),
      sub: L.validation ? "what you confirmed, waived or sent back" : "what was asked, and what each answer did",
      body: () => el("div", { class: "rv-rows" + (L.validation ? " rv-checks" : "") }, qs.map(rowOf)) }, ctx));
    root.append(section({ key: "about", title: "About this list", min: "full", open: true, body: () => el("dl", { class: "dv-kv" },
      [["File", `\`${name}.md\``], ["For", L.for], ["Feature", L.feature], ["Status", L.status]].filter(([, v]) => v)
        .flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, inline(v, ctx))])) }, ctx));
    return root;
  }

  DV.view("Questions", {
    render: questions,
  });
})();
