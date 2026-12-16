// Lite Brief viewer: one page. A brief is the plan and the breakdown at once for a small change; a person
// wants its goal, what it must do (and, once building, whether each thing does it), the choices taken and
// who took them, what it leaves out, what to know before building, and the work. The unit and its tasks are
// the Task Breakdown viewer's own parts (DV.parts.breakdown), so a brief's card reads like a breakdown's.
"use strict";
(function () {
  const { el, chip, at, statusClass, inline, read, section, ids, idChip, callout, plural } = window.K;
  const sentences = K.sentences;
  const isEng = w => /engineer/i.test(w || "");

  // Each acceptance item's result, from the Task Status: the latest attempt of each unit, the checks that name it
  function acceptance(model, st) {
    const out = {};
    for (const a of model.acceptance) out[a.id] = { result: "", checks: [] };
    if (!st || !st.validation) return out;
    for (const [u, v] of Object.entries(st.validation)) {
      const last = (v.attempts || [])[v.attempts.length - 1];
      if (!last) continue;
      for (const c of last.checks) for (const a of c.acceptance || []) if (out[a]) out[a].checks.push({ u, n: c.n, result: c.result, attempt: last.n });
    }
    for (const o of Object.values(out)) {
      const r = o.checks.map(c => c.result);
      o.result = !r.length ? "" : r.includes("failed") ? "failed" : r.includes("pending") ? "pending" : r.every(x => x === "passed") ? "passed" : r.includes("waived") ? "waived" : "pending";
    }
    return out;
  }
  const MARK = { passed: ["✓", "done", "passed"], failed: ["✗", "bad", "failed"], pending: ["○", "now", "not checked yet"], waived: ["~", "skip", "waived"], "": ["·", "todo", "no check names it"] };

  const BY = { you: ["you chose", "warn"], "the brief": ["the brief's call", "todo"], "default (quick)": ["default (quick)", "skip"], "the code": ["the code settles it", "todo"] };
  const byChip = b => b ? chip(...(BY[b] || [b, "todo"])) : "";

  function decision(d, ctx) {
    // A label that starts the sentence ("A type the person sends (create or save) that is …") reads on into the choice
    const runOn = /^[(a-z]/.test(d.chosen) && !/^(a|an|the|one|two|three|four|small|no|every|each)\b/.test(d.chosen);
    return el("div", { class: "lt-dec" + (d.by === "you" ? " yours" : "") },
      el("div", { class: "lt-dec-head" }, el("b", {}, inline(d.label, ctx)), byChip(d.by)),
      read("div", "lt-dec-chosen", runOn ? `…${d.chosen}` : d.chosen.replace(/^\w/, c => c.toUpperCase()), ctx),
      d.considered && at(ctx, "read") ? el("div", { class: "lt-dec-alt small" }, el("span", { class: "dv-label" }, "Considered "), inline(K.stripRefs(d.considered.replace(/^\w/, c => c.toUpperCase())), ctx)) : "",
      d.note && at(ctx, "read") ? read("div", "lt-dec-note small dim", d.note, ctx) : "");
  }

  function render(model, ctx) {
    const st = ctx.model("Task Status");
    const tasks = model.units.flatMap(u => u.tasks);
    const yours = tasks.filter(t => isEng(t.executor));
    const acc = acceptance(model, st);
    const byYou = model.decisions.filter(d => d.by === "you");
    const title = model.title.replace(/:\s*Lite Brief$/, "");
    const u = model.units[0];

    // Where it stands, from the Task Status when there is one
    let state = ["Not built yet", "todo", "no Task Status yet"];
    const needs = [], warn = [];
    if (st) {
      const p = st.progress || {};
      state = [st.state || "—", "", p.tasks ? `${p.tasks[0]} of ${p.tasks[1]} tasks` : ""];
      for (const [wu, v] of Object.entries(st.validation || {})) {
        const last = (v.attempts || [])[v.attempts.length - 1];
        if (!last || /^done$/i.test(((st.board.units || {})[wu] || {}).status)) continue;
        const failed = last.checks.filter(c => c.result === "failed"), pend = last.checks.filter(c => c.result === "pending" && isEng(c.who));
        const go = { label: "Open the Task Status", run: () => ctx.open("Task Status", "#val-" + wu) };
        if (failed.length) { state[1] = "bad"; state[2] += ` · attempt ${last.n} failed`; needs.push({ cls: "bad", act: go, text: `${wu}'s checks failed (attempt ${last.n}, ${last.run}): ${failed.map(c => `check ${c.n}${c.exit ? ` ${c.exit}` : ""}`).join(", ")}.` }); }
        if (pend.length) needs.push({ act: go, text: `${plural(pend.length, "check")} of yours ${pend.length === 1 ? "has" : "have"} not been run yet.` });
      }
    } else for (const t of yours) needs.push({ text: `${t.id} ${t.title}: yours.` });
    const failedA = model.acceptance.filter(a => acc[a.id].result === "failed").length, passedA = model.acceptance.filter(a => acc[a.id].result === "passed").length;
    // an older brief names no check (or only a waived one) for its acceptance: then there is nothing to count against
    const checkedA = model.acceptance.filter(a => /^(passed|failed|pending)$/.test(acc[a.id].result || "")).length;
    // the code it was read against, without the notes an older brief adds after it
    const readAt = (model.readAt || "").replace(/`/g, "").split(/[;(]/)[0].trim();

    const root = el("div", { class: "dv ltv" });
    root.append(K.gist({
      kicker: `Lite Brief · revision ${model.revision || "?"}${readAt ? " · read against the code at " + readAt : ""}`,
      title,
      lead: at(ctx, "read") ? model.goal : sentences(model.goal, 2),
      state,
      facts: [[model.acceptance.length, "things it must do"], st && checkedA ? [`${passedA}/${model.acceptance.length}`, "checked and passing", failedA ? "bad" : passedA === model.acceptance.length ? "done" : ""] : [tasks.length, "tasks"],
        [byYou.length, "choices you made", byYou.length ? "warn" : ""], [model.notInScope.length, "things it leaves out"]],
      needs, needsNone: st && /^complete/i.test(st.state) ? "built and checked." : st ? "nothing right now." : null,
      know: { title: "Know before building", items: model.openItems.map(o => at(ctx, "read") ? o : sentences(o, 1)) },
      warn,
    }, ctx));

    root.append(section({ key: "acc", id: "acceptance", title: "What it must do", count: model.acceptance.length, open: true,
      sub: st ? `each with its result from the latest check run${failedA ? ` · ${failedA} failing` : ""}` : "the acceptance; the checks prove these",
      body: () => el("ul", { class: "lt-acc", "data-anchor": "acceptance" }, model.acceptance.map(a => {
        const r = acc[a.id], [mark, cls, label] = MARK[r.result] || MARK[""];
        return el("li", { class: "lt-a " + cls, "data-id": a.id },
          el("span", { class: "lt-mark " + cls, title: st ? label : "" }, st ? mark : "☐"),
          idChip(a.id, ctx, { status: false }), read("span", "lt-a-text", a.text, ctx),
          st && at(ctx, "read") ? el("span", { class: "lt-a-checks small dim" }, r.checks.length ? `${label} · ${r.checks.map(c => `${c.u} check ${c.n}`).join(", ")}` : label) : "");
      })) }, ctx));

    root.append(section({ key: "work", title: "The work", count: tasks.length, open: true,
      sub: `one unit, ${plural(tasks.length, "task")}${yours.length ? `, ${yours.length} yours` : ""}; it ends with a check`,
      body: () => el("div", { class: "bd-route" + (at(ctx, "read") ? "" : " compact") }, model.units.map(x => DV.parts.breakdown.unitCard(x, ctx, { status: st }))) }, ctx));

    root.append(section({ key: "change", id: "change", title: "The change, decided", count: model.decisions.length, min: "read",
      sub: `${byYou.length} chosen by you, the rest the brief's own slicing${model.revisions.length ? ` · revised ${model.revisions.length === 1 ? "once" : model.revisions.length + " times"}` : ""}`,
      body: () => el("div", { class: "lt-decs" },
        model.changeLead && at(ctx, "full") ? read("p", "small dim", model.changeLead, ctx) : "",
        model.decisions.filter(d => !d.revision).map(d => decision(d, ctx))) }, ctx));

    root.append(section({ key: "nis", title: "Not in scope", count: model.notInScope.length, min: "read", open: true,
      body: () => el("ul", { class: "lt-nis" }, model.notInScope.map(t => read("li", "", t, ctx))) }, ctx));

    if (model.revisions.length) root.append(section({ key: "rev", title: "Revisions", count: model.revisions.length, min: "read", open: at(ctx, "full"),
      sub: "what changed since the brief was first written",
      body: () => el("ul", {}, model.revisions.map(t => read("li", "", t.replace(/^Revision (\d+):\s*/, "**Revision $1:** "), ctx)), model.decisions.filter(d => d.revision).map(d => read("li", "", `**${d.label}:** ${d.chosen}`, ctx))) }, ctx));

    if (model.today && model.today.items.length) root.append(section({ key: "today", title: "How it works today", count: model.today.items.length, min: "read", open: at(ctx, "full"),
      sub: at(ctx, "full") ? "with the code references" : "the code references left out; Everything shows them",
      body: () => el("div", {}, model.today.lead ? read("p", "small dim", model.today.lead, ctx) : "", el("ul", { class: "lt-today" }, model.today.items.map(t => read("li", "", t, ctx)))) }, ctx));

    root.append(section({ key: "about", title: "Where it was made", min: "full", open: true, body: () => el("dl", { class: "dv-kv" },
      [["Repository", model.repo], ["Read against", model.readAt], ["Written from", model.source], ["Build check", model.buildCheck]]
        .filter(([, v]) => v).flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, inline(v, ctx))])) }, ctx));
    return root;
  }

  DV.view("Lite Brief", {
    render,
  });
})();
