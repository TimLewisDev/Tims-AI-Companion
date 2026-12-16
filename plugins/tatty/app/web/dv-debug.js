// Debug Log and Debug Report viewers: a case file. The Log is the pair-debugging session's working notes
// (hypotheses, what was seen, what was tried, temporary edits) kept so a fresh session can resume; the Report
// is the closed case written from it. A person wants the symptom, the answer in short, the root cause and the
// fix direction, with the reasoning a click away: the hypotheses as a board by status (each with its for and
// against), the experiments as a timeline, and the temporary edits as a checklist. While a Log is open it
// says where the case stands instead.
"use strict";
(function () {
  const { el, chip, at, statusClass, inline, read, section, idChip, callout, plural, tabs } = window.K;
  const dash = s => !s || /^[—–-]$/.test(String(s).trim());
  const sentences = K.sentences;
  const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const yoursRe = /\s*\((?:the )?engineer's(?: idea)?\)\s*$/i;
  const COLS = [["Root cause", "done"], ["Supported", "now"], ["Open", "todo"], ["Ruled out", "skip"]];

  // "H2 ruled out", "H4 supported", "H4 root cause": what an experiment did to a hypothesis
  function verdicts(points) {
    const out = [];
    const rx = /\b(H\d+)\b[^.;,]*?\b(ruled out|root cause|supported|supports|weakened|open)\b/gi;
    let m;
    while ((m = rx.exec(points || ""))) out.push([m[1], /root/i.test(m[2]) ? "Root cause" : /ruled/i.test(m[2]) ? "Ruled out" : /support/i.test(m[2]) ? "Supported" : "Open"]);
    return out;
  }

  // The case as the viewer draws it: the Log's own, or wound back to half way through its experiments
  function caseOf(m, ctx, isReport) {
    let hyps = (m.hypotheses || []).map(h => ({ ...h }));
    if (isReport) {
      // The Report keeps the hypotheses' words but not their IDs: join them back to the Log's
      const log = ctx.model("Debug Log");
      const byText = new Map(((log && log.hypotheses) || []).map(h => [norm(h.text), h]));
      const root = ((log && log.hypotheses) || []).find(h => /root cause/i.test(h.status));
      hyps = [
        ...(m.status.kind === "confirmed" && root ? [{ ...root }] : []),
        ...(m.standing || []).map(s => ({ ...(byText.get(norm(s.text)) || {}), text: s.text, status: s.status, for: s.for })),
        ...(m.wasnt || []).map(w => ({ ...(byText.get(norm(w.text)) || {}), text: w.text, status: "Ruled out", against: w.why, for: (byText.get(norm(w.text)) || {}).for || "" })),
      ];
    }
    return { hyps, exps: m.experiments, temps: m.temps, status: m.status, rootCause: m.rootCause, fix: m.fix, short: m.short };
  }

  // ---------------------------------------------------------------- parts
  function problem(m, ctx) {
    return el("div", { class: "db-problem" },
      m.symptom ? el("blockquote", { class: "db-quote" }, inline(m.symptom, ctx)) : "",
      el("div", { class: "db-ea" },
        el("div", { class: "db-exp" }, el("div", { class: "dv-label" }, "Expected"), read("p", "", m.expected, ctx)),
        el("div", { class: "db-act" }, el("div", { class: "dv-label" }, "Actual"), read("p", "", m.actual, ctx))),
      at(ctx, "read") ? el("dl", { class: "dv-kv" }, [["Reproduce", m.reproduction], ["Since", m.since]].filter(([, v]) => v && !dash(v))
        .flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, read("span", "", v, ctx))])) : "");
  }

  function hypCard(h, ctx) {
    const yours = yoursRe.test(h.text);
    const t = h.text.replace(yoursRe, "");
    return el("div", { class: "db-hyp " + statusClass(h.status), "data-id": h.id || null },
      el("div", { class: "db-hyp-head" }, h.id ? idChip(h.id, ctx, { status: false }) : "", yours ? chip("your idea", "warn") : ""),
      read("div", "db-hyp-text", t, ctx),
      at(ctx, "read") && !dash(h.for) && h.for ? el("div", { class: "db-for small" }, el("b", {}, "For "), read("span", "", h.for, ctx)) : "",
      at(ctx, "read") && !dash(h.against) && h.against ? el("div", { class: "db-against small" }, el("b", {}, "Against "), read("span", "", h.against, ctx)) : "",
      at(ctx, "read") && !dash(h.next) && h.next && !/root cause|ruled out/i.test(h.status) ? el("div", { class: "db-next small" }, el("b", {}, "Next "), read("span", "", h.next, ctx)) : "");
  }
  function board(C, ctx) {
    const cols = COLS.map(([s, cls]) => [s, cls, C.hyps.filter(h => new RegExp("^" + s, "i").test(h.status || "Open") || (s === "Open" && !COLS.some(([x]) => new RegExp("^" + x, "i").test(h.status || ""))))])
      .filter(([, , hs]) => hs.length);
    return el("div", { class: "db-board" }, cols.map(([s, cls, hs]) => el("div", { class: "db-col " + cls },
      el("div", { class: "db-col-head" }, s, el("span", { class: "dv-count" }, String(hs.length))),
      hs.length ? hs.map(h => hypCard(h, ctx)) : el("p", { class: "small dim" }, "none"))));
  }

  function timeline(C, ctx) {
    return el("ol", { class: "db-timeline" }, C.exps.map(e => el("li", { class: "db-step" },
      el("span", { class: "db-step-n" }, e.n),
      el("div", { class: "db-step-body" },
        el("div", { class: "db-step-what" }, read("span", "", e.what, ctx), chip(/engineer|you/i.test(e.who) ? "you" : e.who || "agent", /engineer|you/i.test(e.who) ? "warn" : "todo")),
        el("div", { class: "db-step-result small" }, el("span", { class: "dim" }, "→ "), read("span", "", e.result, ctx)),
        el("div", { class: "db-step-points" }, verdicts(e.points).map(([h, v]) => el("span", { class: "db-verdict " + statusClass(v) }, idChip(h, ctx, { status: false }), " ", v.toLowerCase())))))));
  }

  function temps(C, ctx) {
    return el("ul", { class: "db-temps" }, C.temps.map(t => {
      const gone = /^yes/i.test(t.removed);
      return el("li", { class: gone ? "gone" : "left" }, el("span", { class: "db-box" }, gone ? "☑" : "☐"),
        el("span", {}, inline(t.path, ctx), " ", read("span", "dim", t.what, ctx)), chip(gone ? "removed" : "still in the code", gone ? "done" : "bad"));
    }));
  }

  // ---------------------------------------------------------------- the page
  function render(m, ctx, isReport) {
    const C = caseOf(m, ctx, isReport);
    const conf = C.status.kind === "confirmed";
    const count = s => C.hyps.filter(h => new RegExp("^" + s, "i").test(h.status || "")).length;
    const left = C.temps.filter(t => !/^yes/i.test(t.removed));
    const open = C.hyps.filter(h => !/root cause|ruled out/i.test(h.status || ""));
    const stateLabel = conf ? "Root cause found" : C.status.kind === "unresolved" ? "Unresolved" : "Debugging";
    const title = m.title.replace(/^\w/, c => c.toUpperCase());

    const needs = [];
    if (left.length) needs.push({ cls: "bad", text: `${plural(left.length, "temporary edit is", "temporary edits are")} still in the code: ${left.map(t => t.path).join(", ")}. ${isReport ? "" : "Removed before the session ends."}` });
    if (!conf && open.length) needs.push({ text: `${plural(open.length, "idea")} still open: ${open.map(h => h.id || "").filter(Boolean).join(", ")}. ${C.status.next ? "Next: " + C.status.next : "The next experiment tests it."}` });
    if ((m.open || []).length && (conf || isReport)) needs.push({ text: `${plural(m.open.length, "open question")}: ${m.open[0]}${m.open.length > 1 ? " …" : ""}` });

    const root = el("div", { class: "dv dbv" });
    root.append(K.gist({
      kicker: isReport ? `Debug Report · the closed case · written ${C.status.documented || C.status.date || "?"}` : `Debug Log · working notes${C.status.date ? " · " + C.status.date : ""}`,
      title,
      lead: C.short.length ? C.short.join(" ") : m.symptom,
      state: [stateLabel, conf ? "done" : C.status.kind === "unresolved" ? "bad" : "now", conf ? C.status.date : ""],
      facts: [[C.hyps.length, "ideas tested"], [count("Ruled out"), "ruled out", "skip"], [C.exps.length, "experiments"],
        [left.length, "temporary edits left", left.length ? "bad" : "done"]],
      needs, needsNone: conf ? "the cause is confirmed; the fix is a separate change." : null,
      know: C.fix && !at(ctx, "read") ? { title: "Fix direction", items: [C.fix] } : { items: [] },
      warn: m.draft ? ["This is a draft: the Debug Log is not complete yet."] : [],
    }, ctx));

    root.append(section({ key: "problem", title: "The problem", open: true, sub: at(ctx, "read") ? "in the person's words, what should happen, what does" : "", body: () => problem(m, ctx) }, ctx));
    if (conf && C.rootCause) root.append(callout("ok db-root", "Root cause.", read("span", "", at(ctx, "read") ? C.rootCause : sentences(K.stripRefs(C.rootCause), 2), ctx), ctx));
    if (C.fix && at(ctx, "read")) root.append(callout("info", "Fix direction.", read("span", "", C.fix, ctx), ctx));
    root.append(section({ key: "board", id: "hypotheses", title: isReport ? "What it was, and what it wasn't" : "Hypotheses", count: C.hyps.length, open: at(ctx, "read"),
      sub: `${count("Root cause") ? "1 root cause · " : ""}${count("Ruled out")} ruled out${open.length ? ` · ${open.length} open` : ""}`,
      body: () => board(C, ctx) }, ctx));
    root.append(section({ key: "exps", id: "experiments", title: "What was tried", count: C.exps.length, min: "read", sub: "in order, each with what it showed", body: () => timeline(C, ctx) }, ctx));
    if ((m.observations || []).length) root.append(section({ key: "obs", title: isReport ? "Evidence" : "What was seen in the code", count: m.observations.length, min: "read", open: at(ctx, "full"),
      sub: at(ctx, "full") ? "with the references" : "the references left out; Everything shows them",
      body: () => el("ul", {}, m.observations.map(o => read("li", "", o, ctx))) }, ctx));
    root.append(section({ key: "temps", title: "Temporary edits", count: C.temps.length, min: "read", open: !!left.length || at(ctx, "full"),
      sub: C.temps.length ? (left.length ? `${left.length} still in the code` : "all removed") : m.tempsNone ? "none were made" : "none",
      body: () => C.temps.length ? temps(C, ctx) : el("p", { class: "small dim" }, "None were made.") }, ctx));
    if ((m.open || []).length) root.append(section({ key: "open", title: "Open questions", count: m.open.length, min: "read", body: () => el("ul", {}, m.open.map(q => read("li", "", q, ctx))) }, ctx));
    root.append(section({ key: "where", title: "Where it was debugged", min: "full", open: true, body: () => el("dl", { class: "dv-kv" },
      [["Repository", m.repo], ["Code at", m.target], ["Working notes", m.log], ["Report", m.status.documented && !isReport ? `written ${m.status.documented}` : ""]]
        .filter(([, v]) => v).flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, inline(v, ctx))])) }, ctx));
    return root;
  }

  DV.view("Debug Log", {
    render: (m, ctx) => render(m, ctx, false),
  });
  DV.view("Debug Report", {
    render: (m, ctx) => render(m, ctx, true),
  });
})();
