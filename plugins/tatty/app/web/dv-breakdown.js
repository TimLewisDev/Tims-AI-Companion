// Task Breakdown viewer. The breakdown is ~90% agent instructions (Steps, Read first, checks); a person
// wants the route: which units come in which order, what each one lets you do, which tasks are theirs,
// how they will know it works, and the few things they must know before starting (which the document
// keeps at its very end). Two layouts: Route (units in order, tasks as pills you open one at a time) and
// Table (every task in one filterable list). The unit and task parts are shared with the Lite Brief
// viewer through DV.parts.breakdown.
"use strict";
(function () {
  const { el, chip, at, statusClass, inline, text, read, row, section, agent, files, bar, ids, idChip, callout, plural } = window.K;

  const isEng = x => /engineer/i.test(x || "");
  const who = x => isEng(x) ? (/agent/i.test(x) ? chip("Agent + you", "warn") : chip("You", "warn")) : chip("Agent", "todo");
  const sentences = K.sentences;

  // ---------------------------------------------------------------- one task
  function taskPanel(t, ctx, st) {
    const status = st ? K.statusOf(ctx, t.id) : "";
    const facts = [
      t.dependsOn && t.dependsOn.length ? ["Needs first", ids(t.dependsOn, ctx)] : null,
      t.planStep && t.planStep.length ? ["Plan step", el("span", {}, t.planStep.map(id => idChip(id, ctx, { gloss: true })))] : null,
      t.traces && t.traces.length ? ["Delivers", el("span", { class: "bd-traces" }, t.traces.filter(x => !x.startsWith("§")).map(id => idChip(id, ctx, { gloss: at(ctx, "read") })))] : null,
    ].filter(Boolean);
    return el("div", { class: "bd-task", "data-id": t.id },
      el("div", { class: "bd-task-head" }, el("span", { class: "dv-num" }, t.id), el("h4", {}, inline(t.title, ctx)), who(t.executor),
        status ? chip(status, statusClass(status)) : ""),
      t.plain ? read("p", "dv-plain", t.plain, ctx) : "",
      at(ctx, "read") && t.goal ? el("p", { class: "bd-goal" }, el("span", { class: "dv-label" }, "In technical terms "), inline(K.stripRefs(t.goal), ctx)) : "",
      facts.length ? el("dl", { class: "dv-kv" }, facts.flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v)])) : "",
      t.files && t.files.some(f => f.path) ? el("div", {}, el("div", { class: "dv-label" }, `Files it touches (${t.files.filter(f => f.path).length})`), files(t.files)) : "",
      (t.engineerDecisions || []).length ? callout("info", "Decided by you while breaking down:", el("span", {}, t.engineerDecisions.map(d => inline(d.replace(/^\*\*Engineer decision[^*]*\*\*:?\s*/, ""), ctx)))) : "",
      agent([["Read first", t.readFirst], ["Steps", t.steps], ["Not in this task", t.notIn],
        ["Validated in", t.validatedIn ? text("p", "", t.validatedIn, ctx) : ""]], ctx, { ordered: true }));
  }

  // ---------------------------------------------------------------- one work unit, on the route
  function unitCard(u, ctx, o = {}) {
    const st = o.status;
    const ustat = st ? K.statusOf(ctx, u.id) : "";
    const tasks = u.tasks;
    const done = tasks.filter(t => /^(done|implemented)$/i.test(K.statusOf(ctx, t.id))).length; // built, if not yet checked
    const key = "bd:open:" + u.id;
    const openTask = ctx.ui[key] || "";
    const panel = el("div", { class: "bd-task-slot" });
    const showTask = id => {
      ctx.ui[key] = ctx.ui[key] === id ? "" : id;
      for (const b of pills.querySelectorAll(".bd-pill")) b.classList.toggle("on", b.dataset.task === ctx.ui[key]);
      const t = tasks.find(x => x.id === ctx.ui[key]);
      panel.replaceChildren(t ? taskPanel(t, ctx, st) : "");
    };
    const pills = el("div", { class: "bd-pills", role: "list" }, tasks.map(t => {
      const s = K.statusOf(ctx, t.id);
      return el("button", { type: "button", role: "listitem", class: `bd-pill st-${statusClass(s)}${isEng(t.executor) ? " eng" : ""}${openTask === t.id ? " on" : ""}`,
        "data-task": t.id, "data-id": t.id, title: `${t.id} · ${t.title}${isEng(t.executor) ? " · yours" : ""}${s ? " · " + s : ""}`, onclick: () => showTask(t.id) },
      el("b", {}, t.id), at(ctx, "read") ? el("span", {}, inline(t.title, ctx, { ids: false })) : "");
    }));
    if (openTask) { const t = tasks.find(x => x.id === openTask); if (t) panel.append(taskPanel(t, ctx, st)); }
    const yours = u.checks.filter(c => isEng(c.who)), auto = u.checks.filter(c => !isEng(c.who));
    const prev = o.prev;
    const needs = (u.dependsOn || []).filter(d => d !== prev);
    return el("article", { class: `bd-unit st-${statusClass(ustat)}`, "data-id": u.id },
      el("div", { class: "bd-node", "aria-hidden": "true" }, u.id.replace("WU", "")),
      el("div", { class: "bd-ubody ag-glass" },
        el("div", { class: "bd-uhead" },
          el("span", { class: "dv-num" }, u.id),
          el("h3", {}, inline(u.name, ctx)),
          el("span", { class: "bd-uchips" }, u.validatedBy ? who(u.validatedBy) : "", ustat ? chip(ustat, statusClass(ustat)) : "",
            st && tasks.length ? bar(done, tasks.length, `${done}/${tasks.length} built`) : "")),
        u.outcome && at(ctx, "read") ? el("p", { class: "bd-outcome" }, el("span", { class: "dv-label" }, "After this you can "), inline(u.outcome, ctx)) : "",
        u.plain && at(ctx, "read") ? read("p", "dv-plain bd-uplain", at(ctx, "full") ? u.plain : sentences(u.plain, 2), ctx) : "",
        needs.length ? el("p", { class: "small dim" }, "Needs ", ids(needs, ctx), " done first") : "",
        pills, panel,
        at(ctx, "read") && u.checks.length ? el("div", { class: "bd-checks" },
          el("div", { class: "dv-label" }, "How you'll know it works"),
          yours.length ? el("ul", { class: "bd-yours" }, yours.map(c => el("li", {}, chip(c.who === "Engineer" ? "You" : "You + agent", "warn"), " ", read("span", "", c.text, ctx)))) : "",
          auto.length ? el("details", { class: "bd-auto", open: at(ctx, "full") }, el("summary", {}, `${plural(auto.length, "check")} the agent runs by itself`),
            el("ul", {}, auto.map(c => read("li", "", c.text, ctx)))) : "",
          u.why ? read("p", "small dim", "Checked together because " + u.why.replace(/^\w/, c => c.toLowerCase()), ctx) : "") : "",
        agent([["How you'll be asked to check it", u.engineerSteps], ["The check commands", u.agentCheckLines.length ? el("pre", {}, u.agentCheckLines.join("\n")) : ""]], ctx)));
  }

  // ---------------------------------------------------------------- the table layout
  function table(model, ctx, st) {
    const all = model.units.flatMap(u => u.tasks.map(t => ({ t, u })));
    const f = ctx.ui.bdf = ctx.ui.bdf || { status: "", who: "", q: "" };
    const list = el("tbody", {});
    const count = (pick) => { const m = new Map(); for (const x of all) { const v = pick(x); if (v) m.set(v, (m.get(v) || 0) + 1); } return [...m]; };
    const draw = () => {
      const q = f.q.toLowerCase();
      list.replaceChildren(...all.filter(({ t }) => (!f.status || K.statusOf(ctx, t.id) === f.status) && (!f.who || (f.who === "Yours" ? isEng(t.executor) : !isEng(t.executor)))
        && (!q || (t.id + " " + t.title + " " + t.plain).toLowerCase().includes(q))).flatMap(({ t, u }) => {
        const open = ctx.ui["bdt:" + t.id];
        const s = K.statusOf(ctx, t.id);
        const tr = el("tr", { class: "bd-trow" + (open ? " on" : ""), "data-id": t.id, onclick: e => { if (e.target.closest("a")) return; ctx.ui["bdt:" + t.id] = !open; draw(); } },
          el("td", {}, el("span", { class: "dv-num" }, t.id)),
          el("td", {}, el("div", { class: "bd-ttitle" }, inline(t.title, ctx)), at(ctx, "read") ? el("div", { class: "small dim bd-tplain" }, inline(sentences(t.plain, 1), ctx, { refs: "hide" })) : ""),
          el("td", {}, idChip(u.id, ctx, { status: false })), el("td", {}, who(t.executor)), el("td", {}, s ? chip(s, statusClass(s)) : ""),
          el("td", {}, ids(t.planStep, ctx)), el("td", {}, ids((t.traces || []).filter(x => !x.startsWith("§")), ctx)));
        return open ? [tr, el("tr", { class: "bd-tdetail" }, el("td", { colspan: "7" }, taskPanel(t, ctx, st)))] : [tr];
      }));
      for (const b of bar.querySelectorAll(".dv-filter")) b.remove();
      bar.prepend(K.filters([
        { key: "status", label: "Status", values: count(({ t }) => K.statusOf(ctx, t.id)).map(([v, n]) => [v, n, statusClass(v)]) },
        { key: "who", label: "Who", values: [["Yours", all.filter(x => isEng(x.t.executor)).length, "warn"], ["Agent's", all.filter(x => !isEng(x.t.executor)).length, "todo"]] },
      ], f, draw));
    };
    const search = el("input", { class: "dv-search", type: "search", placeholder: "Find a task…", value: f.q, oninput: e => { f.q = e.target.value; draw(); } });
    const bar = el("div", { class: "bd-tbar" }, search);
    draw();
    return el("div", { class: "bd-table" }, bar,
      el("table", { class: "dv-table" }, el("thead", {}, el("tr", {}, ["ID", "Task", "Unit", "Who", "Status", "Plan", "Delivers"].map(h => el("th", {}, h)))), list));
  }

  // ---------------------------------------------------------------- the coverage grid
  function coverage(model, ctx) {
    const units = model.units.map(u => u.id);
    return el("div", { class: "bd-matrix" },
      el("div", { class: "bd-mrow head" }, el("span", {}, ""), units.map(u => el("span", { title: u }, u.replace("WU", "")))),
      model.coverage.map(c => el("div", { class: "bd-mrow" }, el("span", {}, idChip(c.step, ctx, { gloss: true })),
        units.map(u => el("span", { class: c.units.includes(u) ? (c.units[0] === u ? "dot main" : "dot") : "", title: c.units.includes(u) ? `${c.step}'s checks run in ${u}` : "" }))),
      el("p", { class: "small dim" }, "A filled dot is the unit that checks the step's \"Done when\" items first; a ring, a later unit that checks it again.")));
  }

  function render(model, ctx) {
    const st = ctx.model("Task Status");
    const tasks = model.units.flatMap(u => u.tasks);
    const yours = tasks.filter(t => isEng(t.executor));
    const notes = model.notes || {};
    const decisions = notes.decisions || [];
    const doneUnits = st ? model.units.filter(u => /^done$/i.test(K.statusOf(ctx, u.id))).length : 0;
    const curUnit = st ? model.units.find(u => /progress|ready|failed|blocked/i.test(K.statusOf(ctx, u.id))) : null;
    const open = yours.filter(t => !/^done$/i.test(K.statusOf(ctx, t.id)));
    const needs = [];
    if (st && curUnit) {
      const mine = curUnit.tasks.filter(t => isEng(t.executor) && !/^done$/i.test(K.statusOf(ctx, t.id)));
      for (const t of mine) needs.push({ text: `${t.id} ${t.title}: yours, in ${curUnit.id}`, act: { label: "Show me", run: () => { ctx.ui["bd:open:" + curUnit.id] = t.id; ctx.open("Task Breakdown", t.id); } } });
      if (/engineer/i.test(curUnit.validatedBy)) needs.push({ text: `When ${curUnit.id}'s tasks are done, you check it: ${plural(curUnit.checks.filter(c => isEng(c.who)).length, "check")} of yours.` });
    } else if (!st && open.length) needs.push({ text: `${plural(open.length, "task")} on the route ${open.length === 1 ? "is" : "are"} yours: ${open.map(t => t.id).join(", ")}.` });
    const stateLine = st ? [st.state || "—", "", st.progress && st.progress.units ? `${st.progress.units[0]} of ${st.progress.units[1]} units done` : ""] : ["Not started", "todo", "no Task Status yet"];

    const root = el("div", { class: "dv bdv" + (ctx.layout === "table" ? " is-table" : "") });
    root.append(K.gist({
      kicker: `Task Breakdown · from the plan's revision ${String(model.planRead || "").replace(/^revision\s*/, "") || "?"}`,
      title: model.title.replace(/:\s*Task Breakdown$/, ""),
      lead: sentences(model.overview, at(ctx, "full") ? 99 : at(ctx, "read") ? 3 : 2),
      state: stateLine,
      facts: [[model.units.length, "work units, in order"], [tasks.length, "tasks"], [yours.length, "of them yours", yours.length ? "warn" : ""],
        decisions.length ? [decisions.length, "decisions made while breaking down", "warn", () => { ctx.ui["sec:decisions"] = true; ctx.open("Task Breakdown", "#decisions"); }] : null],
      needs, needsNone: st && !curUnit ? (st.state === "Complete" ? "the build is complete." : "nothing right now.") : null,
      know: { title: "Know before you start", items: notes.ordering || [] },
      warn: decisions.length ? [`${plural(decisions.length, "decision was", "decisions were")} taken while writing this breakdown and the plan doesn't have them yet: it needs amending through \`/tt-tech-plan-review\`.`] : [],
    }, ctx));

    if (at(ctx, "read") && !at(ctx, "full") && sentences(model.overview, 99) !== sentences(model.overview, 3))
      root.append(section({ key: "overview", title: "The whole overview", open: false, sub: "the summary above is its first three sentences", body: () => read("p", "dv-plain", model.overview, ctx) }, ctx));
    if (ctx.layout === "table") root.append(section({ key: "tasks", title: "Every task", count: tasks.length, open: true, body: () => table(model, ctx, st) }, ctx));
    else root.append(section({
      key: "route", title: "The route", count: model.units.length, open: true,
      sub: `${model.units.length} work units, one after another; each ends with a check${st ? ` · ${doneUnits} done` : ""}`,
      body: () => el("div", { class: "bd-route" + (at(ctx, "read") ? "" : " compact") }, model.units.map((u, i) => unitCard(u, ctx, { status: st, prev: i ? model.units[i - 1].id : "" }))),
    }, ctx));

    root.append(
      decisions.length ? section({ key: "decisions", id: "decisions", title: "Decisions taken while breaking down", count: decisions.length, open: false,
        sub: "the plan needs amending to match", body: () => el("div", { class: "bd-decs", "data-anchor": "decisions" },
          decisions.map((d, i) => row({ key: "dec" + i, title: d.resolution, line: d.found, chips: [el("span", { class: "small dim" }, inline(d.ref, ctx, { refs: "hide" }))],
            body: () => el("dl", { class: "dv-kv" }, el("dt", {}, "Plan reference"), el("dd", {}, inline(d.ref, ctx)), el("dt", {}, "What was found"), el("dd", {}, read("span", "", d.found, ctx)),
              el("dt", {}, "What you decided"), el("dd", {}, read("span", "", d.resolution, ctx))) }, ctx))) }, ctx) : "",
      (notes.open || []).length ? section({ key: "open", title: "Open items the writers raised", count: notes.open.length, open: false, sub: "none blocks starting",
        body: () => el("ul", {}, notes.open.map(t => read("li", "", t, ctx))) }, ctx) : "",
      (notes.corrections || []).length ? section({ key: "corr", title: "Corrections made to the plan's references", count: notes.corrections.length, open: false, min: "read",
        sub: "no decision needed", body: () => el("ul", {}, notes.corrections.map(c => el("li", {}, inline(c.ref, ctx), ": ", read("span", "", c.resolution, ctx)))) }, ctx) : "",
      model.coverage.length ? section({ key: "coverage", title: "Plan coverage", count: model.coverage.length, open: false, min: "read",
        sub: "which unit checks each plan step", body: () => coverage(model, ctx) }, ctx) : "",
      section({ key: "about", title: "Where it was made", min: "full", open: true, body: () => el("dl", { class: "dv-kv" },
        [["Repository", model.repo], ["Second repository", model.secondRepo], ["Checked against", model.verified], ["Build check", model.buildCheck], ["Order", model.parallel]]
          .filter(([, v]) => v).flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, inline(v, ctx))])) }, ctx));
    return root;
  }

  DV.parts.breakdown = { unitCard, taskPanel, who, isEng, sentences };

  DV.view("Task Breakdown", {
    layouts: [["route", "Route"], ["table", "Table"]],
    render,
  });
})();
