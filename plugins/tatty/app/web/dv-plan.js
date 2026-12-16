// Plan-family viewers: the Tech Plan and Future Iterations.
//
// The Tech Plan (an older folder's Comprehensive Tech Plan) is the one authority a breakdown is made from, so it
// carries everything an agent needs (Repo Facts alone can be half of it, with path:line evidence on every line).
// A person wants what is being built, what was decided and why, and how far it has got: the Gist says so in a
// paragraph (its In short, or an older folder's short Tech Plan's summary) and a build strip, and the Summary tab
// does what the old short Tech Plan did (key decisions, scope, risks, what is open for review, the footprint),
// worked out from the plan itself. The other tabs show one part at a
// time, current text first, with each item's links to the decisions, challenges and tasks around it; the
// technical ground is kept for Everything. Future Iterations is a short list of cards, each saying why it was
// left out.
"use strict";
(function () {
  const { el, chip, at, plural, statusClass, inline, text, read, row, section, agent, files, bar, ids, idChip, callout } = window.K;

  const sentences = K.sentences;
  // The first n words; a code span or bold cut in half is closed again
  const words = (s, n) => {
    const w = String(s || "").split(/\s+/);
    if (w.length <= n) return String(s || "");
    let t = w.slice(0, n).join(" ").replace(/[,;:(]$/, "");
    if ((t.match(/`/g) || []).length % 2) t += "`";
    if ((t.replace(/`[^`]*`/g, "").match(/\*\*/g) || []).length % 2) t += "**";
    return t + "…";
  };
  // A short headline from an item's text: its first sentence, clipped, references out
  const headline = (s, n = 18) => words(sentences(K.stripRefs(s), 1).replace(/[.]$/, ""), n);
  const byPrefix = (list, p) => list.filter(x => new RegExp("^" + p + "\\d").test(x));
  const isDone = s => /^done$/i.test(s || "");
  // A Stages table's "Next" line, said to the reader: "engineer decides CH1 …" -> "You decide CH1 …"
  const nextLine = s => String(s || "").replace(/^(the )?engineer (\w+?)s\b/i, "you $2").replace(/^engineer\b/i, "you").replace(/^\w/, c => c.toUpperCase());

  // Where the page was asked to land (the /at/ of the link), so a tabbed viewer can open the right tab.
  const landing = ctx => (ctx.at || "").replace(/^#/, "");
  // Change the depth from inside a viewer
  const toDepth = (ctx, z) => ctx.setDepth(z);

  // ---------------------------------------------------------------- shared: build state of a plan step
  // §N -> the units that check its Done-when (the breakdown's coverage), their state from the Task Status
  function stepBuild(ctx, step) {
    const bd = ctx.model("Task Breakdown"), st = ctx.model("Task Status");
    const cov = bd && (bd.coverage || []).find(c => c.step === step);
    if (!cov) return { units: [], tasks: [], status: "", has: false };
    const units = cov.units || [], tasks = cov.tasks || [];
    if (!st) return { units, tasks, status: "", has: true };
    const ts = tasks.map(t => K.statusOf(ctx, t)), us = units.map(u => K.statusOf(ctx, u));
    const doneT = ts.filter(isDone).length;
    const status = units.length && isDone(us[0]) ? "Done" : doneT || us.some(s => /progress|ready/i.test(s)) ? "In progress" : "Todo";
    return { units, tasks, status, doneT, has: true };
  }

  // What points at an item, as chips by lane (decisions, challenges, tasks), with the tasks' state
  function traceChips(ctx, id) {
    const bk = K.backrefs(ctx, id), out = [];
    // a non-goal (S) is named by the tasks that must not do it, so its tasks aren't "built by"
    const P = byPrefix(bk, "P"), CH = byPrefix(bk, "CH"), T = /^S\d/.test(id) ? [] : byPrefix(bk, "T");
    if (P.length) out.push(el("span", { class: "pl-tc", title: "Decided in " + P.join(", ") }, plural(P.length, "decision")));
    if (CH.length) out.push(el("span", { class: "pl-tc", title: "Challenged in " + CH.join(", ") }, plural(CH.length, "challenge")));
    if (T.length) {
      const d = T.filter(t => isDone(K.statusOf(ctx, t))).length, st = ctx.model("Task Status");
      out.push(st ? chip(`${d}/${T.length} tasks`, d === T.length ? "done" : d ? "now" : "todo") : el("span", { class: "pl-tc" }, plural(T.length, "task")));
    }
    return out;
  }
  // The same links written out, for an open item
  function traceBlock(ctx, id, o = {}) {
    const bk = K.backrefs(ctx, id).filter(x => x !== id);
    const it = K.item(ctx, id), refs = (it && it.refs || []).filter(x => x !== id);
    const lanes = [
      ["Decided in", byPrefix(bk, "P"), true],
      ["Challenged in", byPrefix(bk, "CH"), false],
      ["Plan steps", byPrefix(bk, "§"), true],
      [/^S\d/.test(id) ? "Tasks told not to do it" : "Built by", byPrefix(bk, "T"), false],
      ["Linked plan items", [...new Set([...refs, ...bk].filter(x => /^(R|A|S|C|CD|NB)\d/.test(x)))], false],
    ].filter(([, l]) => l.length && !(o.skip || []).includes(l));
    if (!lanes.length) return "";
    return el("dl", { class: "dv-kv pl-trace" }, lanes.flatMap(([k, l, gloss]) => [el("dt", {}, k),
      el("dd", {}, gloss && l.length <= 4 ? el("span", { class: "pl-glossed" }, l.map(x => idChip(x, ctx, { gloss: true }))) : ids(l, ctx))]));
  }
  // A list of proposals as chips: the current ones with their state when it isn't Decided, the superseded
  // ones only counted ("+1 earlier"), so the reader sees what decides it now
  function currentProps(list, ctx, props) {
    const st = p => props ? ((props.items.find(x => x.id === p) || {}).status || "") : "";
    const old = (list || []).filter(p => /^superseded/i.test(st(p))), cur = (list || []).filter(p => !old.includes(p));
    return [...cur.map(p => { const s = st(p); return el("span", { class: "pl-pchip" }, idChip(p, ctx), s && !/^decided/i.test(s) ? chip(s, statusClass(s)) : ""); }),
      old.length ? el("span", { class: "pl-tc", title: "Earlier proposals, since replaced: " + old.join(", ") }, `+${old.length} earlier`) : ""];
  }
  // An item's dated changes, folded
  const history = (h, ctx) => h && h.length ? el("details", { class: "dv-history" },
    el("summary", {}, plural(h.length, "change") + " since it was first agreed"), el("ul", {}, h.map(x => text("li", "", x, ctx)))) : "";
  const subs = (sub, ctx) => Object.entries(sub || {}).filter(([, v]) => v && v !== "—").map(([k, v]) =>
    el("p", { class: "pl-sub" }, el("span", { class: "dv-label" }, k === "why" ? "Why " : k + " "), read("span", "", v, ctx)));

  // One plan item (R, A, S, C) as a row
  function itemRow(x, ctx, o = {}) {
    return row({ id: x.id, title: headline(x.text, o.words || 18), cls: x.removed ? "pl-removed" : "",
      chips: o.chips === false ? [] : [...(x.history && x.history.length ? [el("span", { class: "pl-tc", title: x.history.join(" ") }, "amended")] : []), ...traceChips(ctx, x.id)],
      body: () => el("div", { class: "pl-item" }, read("p", "dv-plain", x.text, ctx), subs(x.sub, ctx), o.extra ? o.extra(x) : "",
        traceBlock(ctx, x.id), history(x.history, ctx)) }, ctx);
  }

  // ======================================================================== Tech Plan
  const TABS = [["summary", "Summary"], ["req", "Requirements"], ["approach", "Approach"], ["scope", "Scope & constraints"],
    ["decisions", "Decisions"], ["steps", "Steps"], ["tech", "Technical ground"]];
  function tabFor(at) {
    if (!at) return "";
    // the Summary tab's own parts first: "key-decisions" and "scope-summary" would match the tabs below
    // (the document's own heading anchors, "open-items-dont-block" and the like, by their start)
    if (/^(in-short|key-decisions|scope-summary|risks|open-for-review|footprint|order)$|^(change-log|context|open-items|stages)/.test(at)) return "summary";
    if (/^R\d/.test(at) || /requirement/.test(at)) return "req";
    if (/^A\d/.test(at) || /approach|rejected|alternative/.test(at)) return "approach";
    if (/^(S|C)\d/.test(at) || /scope|constraint|non-goal/.test(at)) return "scope";
    if (/^(CD|NB)\d/.test(at) || /critical|review-item|decision/.test(at)) return "decisions";
    if (/^§/.test(at) || /implementation|step/.test(at)) return "steps";
    if (/repo-facts|affected|pressure/.test(at)) return "tech";
    return "";
  }

  function plan(model, ctx) {
    const props = ctx.model("Tech Proposals"), bd = ctx.model("Task Breakdown"), st = ctx.model("Task Status"), chm = ctx.model("Challenges");
    const reqs = model.requirements.flatMap(g => g.items), live = reqs.filter(r => !r.removed);
    const cons = model.constraints.flatMap(g => g.items);
    const drift = bd && bd.notes ? (bd.notes.decisions || []).length : 0;
    const defaults = props ? props.items.filter(p => /default applied/i.test(p.status)) : [];
    const openCh = chm ? chm.stages.flatMap(s => s.items).filter(c => /^open/i.test(c.outcome)) : [];
    const doneSteps = st ? model.steps.filter(s => stepBuild(ctx, s.id).status === "Done").length : 0;
    const land = landing(ctx);
    if (tabFor(land)) ctx.ui.tab = tabFor(land);
    const counts = { req: live.length, approach: model.approach.length, scope: model.scope.length + cons.length,
      decisions: model.cds.length + model.nbs.length, steps: model.steps.length, tech: model.repoFacts.count || model.affected.length || 0 };
    const pick = id => { ctx.ui.tab = id; if (!at(ctx, "read")) toDepth(ctx, "read"); else ctx.redraw(); };

    // ---- the gist
    const date = (model.status.match(/\d{4}-\d\d-\d\d/) || [""])[0];
    const needs = [];
    if (model.draft && model.next) needs.push({ text: "Next: " + nextLine(model.next),
      act: openCh.length ? { label: "Open the challenges", run: () => ctx.open("Challenges", openCh[0].id) } : null });
    if (defaults.length) needs.push({ text: `${plural(defaults.length, "decision was", "decisions were")} applied by default and ${defaults.length === 1 ? "is" : "are"} open for your review: ${defaults.map(p => p.id).join(", ")}.`,
      act: { label: "Review them", run: () => ctx.open("Tech Proposals", defaults[0].id) } });
    const root = el("div", { class: "dv plv" });
    root.append(K.gist({
      kicker: model.draft ? `Tech Plan · draft · at ${model.stage || "the start"}` : `Tech Plan · revision ${model.revision || "?"} · signed off ${date}`,
      title: model.title.replace(/:\s*(Comprehensive )?Tech Plan$/, ""),
      // what is being built, in a paragraph (the In short section); a draft has only its Context so far
      lead: model.inShort ? (at(ctx, "read") ? model.inShort : sentences(model.inShort, 3)) : sentences(model.context, 2),
      state: model.draft ? ["Draft", "now", "not for breakdown yet"] : st ? [st.state === "Complete" ? "Built" : "Building", st.state === "Complete" ? "done" : "now",
        `${doneSteps} of ${model.steps.length} steps built`] : ["Signed off", "done", `revision ${model.revision} · not built yet`],
      facts: model.draft ? [[model.stages.filter(s => /closed|done|complete/i.test(s.status)).length + " / " + model.stages.length, "planning stages closed"],
        openCh.length ? [openCh.length, "challenges to decide", "warn", () => ctx.open("Challenges", openCh[0].id)] : null]
        : [[live.length, "requirements", "", () => pick("req")], [model.approach.length, "approach choices", "", () => pick("approach")],
          [model.cds.length + model.nbs.length, "decisions in the plan", "", () => pick("decisions")], [model.steps.length, "steps to build it", "", () => pick("steps")]],
      needs, needsNone: model.draft ? null : "the plan is signed off and every decision in it is made.",
      warn: drift ? [`The breakdown took ${plural(drift, "decision")} that this plan doesn't record: its Change Log stops at revision ${model.revision}. [[Task Breakdown#decisions|See them in the breakdown]].`] : [],
      know: { title: "Know this first", items: model.draft ? [
        "A draft grows one planning stage at a time; each stage is challenged before the next starts. The empty parts below say which stage writes them."]
        : [model.prereq ? "Before building: " + model.prereq : "", model.order ? sentences(model.order, 1) : ""].filter(Boolean) },
    }, ctx));

    if (model.draft) root.append(stagesStrip(model, ctx));
    else if (model.steps.length) root.append(buildStrip(model, ctx));

    // ---- Gist: a map of the parts, each one a way in (the strip above stands for the steps)
    if (!at(ctx, "read")) {
      root.append(el("div", { class: "pl-map" }, partCards(model, ctx, { live, cons, counts, pick, strip: !model.draft })));
      if (!tabFor(land)) return root;
    }
    const tabsShown = TABS.filter(([id]) => id === "summary" || counts[id]);
    const cur = tabsShown.some(([id]) => id === ctx.ui.tab) ? ctx.ui.tab : "summary";
    if (tabsShown.length > 1) root.append(K.tabs(tabsShown.map(([id, label]) => [id, label, id === "summary" ? null : counts[id]]), cur, id => { ctx.ui.tab = id; ctx.redraw(); }));
    const body = { summary: summaryTab, req: reqTab, approach: approachTab, scope: scopeTab, decisions: decisionsTab, steps: stepsTab, tech: techTab }[cur];
    root.append(el("div", { class: "pl-tab", "data-anchor": cur }, body(model, ctx, { live, cons, drift, defaults, props, st })));
    return root;
  }

  // The draft's Stages table as a progress strip: one pill per stage, the current one marked
  function stagesStrip(model, ctx) {
    const curI = model.stages.findIndex(s => !/closed|done|complete/i.test(s.status));
    return el("div", { class: "pl-stages ag-glass", "data-anchor": "stages" },
      el("div", { class: "dv-label" }, "Planning progress"),
      el("ol", { class: "pl-stage-row" }, model.stages.map((s, i) => {
        const c = /closed|done|complete/i.test(s.status) ? "done" : i === curI ? "now" : "todo";
        return el("li", { class: "pl-stage st-" + c, title: `${s.stage}: ${s.status}` },
          el("span", { class: "pl-stage-dot" }, c === "done" ? "✓" : String(i + 1)),
          el("span", { class: "pl-stage-name" }, s.stage),
          el("span", { class: "pl-stage-st" }, s.status),
          at(ctx, "read") && s.challenges && !/^[—–-]$/.test(s.challenges.trim()) ? el("span", { class: "pl-stage-ch" },
            inline(s.challenges.replace(/\[\[[^\]]*\]\]\s*/g, "").replace(/^\((.*)\)$/, "$1"), ctx)) : "");
      })),
      "");
  }

  function partCards(model, ctx, { live, cons, counts, pick, strip }) {
    const card = (id, title, n, lines, foot) => el("button", { type: "button", class: "pl-part ag-glass", onclick: () => pick(id) },
      el("div", { class: "pl-part-head" }, el("b", {}, title), el("span", { class: "dv-count" }, String(n))),
      el("ul", {}, lines.slice(0, 4).map(l => el("li", {}, inline(l, ctx, { ids: false })))),
      foot ? el("div", { class: "pl-part-foot" }, foot) : "");
    const st = ctx.model("Task Status");
    const built = model.steps.filter(s => stepBuild(ctx, s.id).status === "Done").length;
    return [
      card("req", "Requirements", live.length, model.requirements.map(g => `${g.group} (${g.items.filter(i => !i.removed).length})`)),
      card("approach", "Approach", model.approach.length, model.approach.map(a => `${a.id} ${headline(a.text, 9)}`), `${model.rejected.length} alternatives turned down`),
      card("scope", "Scope & constraints", counts.scope, model.scope.map(s => "Not: " + headline(s.text, 8)), `${cons.length} constraints`),
      card("decisions", "Decisions", counts.decisions, model.cds.map(c => `${c.id} ${words(c.decision, 9)}`), `${model.nbs.length} smaller review items`),
      card("steps", "Steps", model.steps.length, model.steps.map(s => `${s.id} ${words(s.title, 9)}`), st ? bar(built, model.steps.length, `${built} of ${model.steps.length} built`) : ""),
      card("tech", "Technical ground", counts.tech, [`${model.repoFacts.count || 0} checked repo facts`, `${model.affected.length} affected files`, `${model.pressure.length} pressure points`], "for the agents: shown at Everything"),
    ].filter((c, i) => [live.length, model.approach.length, counts.scope, counts.decisions, strip ? 0 : model.steps.length, counts.tech][i]);
  }

  // ---- Summary: what the short Tech Plan gave a reader, worked out from the plan
  function summaryTab(model, ctx, { drift, defaults, props }) {
    const later = [["Requirements", "what the feature must do (the R items)", model.requirements.length],
      ["Scope & Constraints", "what is in and out, and the hard limits (S, C)", model.scope.length + model.constraints.length],
      ["Approach", "how it will be built, and the options turned down (A)", model.approach.length],
      ["Technical Design", "the checked repo facts, the critical decisions (CD) and the outline of steps", model.cds.length + (model.repoFacts.count || 0)],
      ["Sign-off", "the In short paragraph, the full steps, the affected files and the open items", model.affected.length]].filter(([, , n]) => !n);
    const fi = ctx.model("Future Iterations");
    const keyDecisions = [...model.approach.filter(a => !a.removed), ...model.cds];
    const out = model.scope.filter(x => !x.removed);
    const goTo = id => ctx.open("Tech Plan", id);
    return el("div", { class: "pl-col" },
      model.draft && later.length ? section({ key: "later", title: "Still to be written", count: later.length, open: true, sub: "each part is written by its own planning stage",
        body: () => el("ul", { class: "pl-later" }, later.map(([stage, what]) => el("li", {}, el("b", {}, stage), ": " + what))) }, ctx) : "",
      keyDecisions.length ? section({ key: "keydec", id: "key-decisions", title: "Key decisions", count: keyDecisions.length, open: true,
        sub: "how it will be built, and the choices it can't be built without",
        body: () => el("div", { class: "pl-cards" }, keyDecisions.map(d => keyDecisionCard(d, ctx, props, goTo))) }, ctx) : "",
      model.scopeIn || out.length ? section({ key: "scopesum", id: "scope-summary", title: "Scope", count: out.length ? out.length + " left out" : null, open: true,
        body: () => el("div", { class: "pl-cols" },
          el("div", { class: "pl-in" }, el("h3", {}, "In"), read("p", "", model.scopeIn, ctx)),
          el("div", { class: "pl-out" }, el("h3", {}, "Left out"), el("ul", { class: "pl-outlist" }, out.map(x => el("li", {}, idChip(x.id, ctx, { status: false }), " ", inline(headline(x.text, 14), ctx)))),
            el("button", { type: "button", class: "dv-linkbtn small", onclick: () => { ctx.ui.tab = "scope"; ctx.redraw(); } }, "The scope in full, with the constraints ›"))) }, ctx) : "",
      model.pressure.length ? section({ key: "risks", id: "risks", title: "Risks to watch", count: model.pressure.length, open: true, sub: "where the design rubs against the code",
        body: () => el("ul", { class: "pl-risks" }, model.pressure.map(p => el("li", {}, el("b", {}, inline(K.stripRefs(p.area), ctx)), ": ", read("span", "", headline(p.pressure, 24), ctx),
          at(ctx, "read") ? el("div", { class: "small dim" }, "Handled by: ", read("span", "", headline(p.handling, 28), ctx)) : ""))) }, ctx) : "",
      defaults.length ? section({ key: "openrev", id: "open-for-review", title: "Open for review", count: defaults.length, open: true, sub: "applied by default for now; you can still change them",
        body: () => el("div", { class: "pl-rows" }, defaults.map(p => { const o = (p.options || []).find(x => x.chosen) || {};
          return row({ id: p.id, title: p.question, line: o.title ? `For now: ${o.key}, ${K.stripRefs(o.title)}` : "", chips: [chip(p.status, statusClass(p.status))],
            body: () => el("div", { class: "pl-item" }, o.benefit ? el("p", {}, el("span", { class: "dv-label" }, "Why this one "), read("span", "", o.benefit, ctx)) : "",
              el("button", { type: "button", class: "dv-act pl-self", onclick: () => ctx.open("Tech Proposals", p.id) }, `See ${p.id}'s options in the Tech Proposals ›`)) }, ctx); })) }, ctx) : "",
      model.affected.length ? section({ key: "footprint", id: "footprint", title: "Footprint", open: false, sub: footprintLine(model.affected),
        body: () => footprint(model.affected, ctx) }, ctx) : "",
      !model.draft ? section({ key: "changes", id: "change-log", title: "Changes since sign-off", count: model.changelog.length, open: !!drift,
        sub: drift ? "the breakdown has decisions this log doesn't" : "",
        body: () => el("div", {}, el("table", { class: "dv-table pl-log" }, el("thead", {}, el("tr", {}, ["Revision", "Date", "What changed", "By"].map(h => el("th", {}, h)))),
          el("tbody", {}, model.changelog.map(c => el("tr", {}, el("td", {}, c.rev), el("td", {}, c.date), el("td", {}, inline(c.change, ctx), c.ids.length ? [" ", ids(c.ids, ctx)] : ""), el("td", { class: "dim" }, c.source))))),
          drift ? callout("warn", "Behind the breakdown:", `${plural(drift, "decision")} taken while breaking the plan down are only in the breakdown's notes. [[Task Breakdown#decisions|Read them there]].`, ctx) : "") }, ctx) : "",
      model.order ? section({ key: "order", title: "The order of work", open: false, id: "order", sub: headline(model.order, 14), body: () => el("div", {},
        model.prereq ? read("p", "", "**Before starting:** " + model.prereq, ctx) : "", read("p", "", model.order, ctx)) }, ctx) : "",
      section({ key: "ctx", id: "context", title: "Context", open: !model.inShort && !at(ctx, "read"), sub: model.inShort ? "the problem it solves, as the ticket put it" : "the whole of it; its first sentences are above",
        body: () => read("p", "dv-plain", model.context, ctx) }, ctx),
      model.openItems.length ? section({ key: "openitems", id: "open-items", title: "Open items", count: model.openItems.length, open: false, sub: "none of them blocks the build",
        body: () => el("ul", {}, model.openItems.map(t => read("li", "", t, ctx))) }, ctx) : "",
      !model.draft ? section({ key: "related", title: "Related documents", open: at(ctx, "read"), body: () => el("ul", { class: "pl-related" },
        [["Tech Proposals", "every decision with its options side by side"],
          ["Challenges", "what each stage's adversary found, and what changed"], ["Task Breakdown", "the plan as work units and tasks"],
          fi ? ["Future Iterations", `${plural(fi.items.length, "thing")} deliberately left for later`] : null]
          .filter(Boolean).filter(([k]) => ctx.info.docs.some(d => d.kind === k)).map(([k, why]) => el("li", {}, inline(`[[${k}|${k}]]`, ctx), el("span", { class: "dim" }, " · " + why)))) }, ctx) : "");
  }

  // A key decision (a chosen approach A, or a critical decision CD) as a card: what, why, and the way to its detail
  function keyDecisionCard(d, ctx, props, goTo) {
    const isCD = /^CD\d/.test(d.id);
    const ps = isCD ? d.proposal : props ? props.items.filter(p => (p.decides || []).includes(d.id)).map(p => p.id) : [];
    const decided = props ? props.items.filter(p => ps.includes(p.id) && /^decided/i.test(p.status)) : [];
    const p = decided[decided.length - 1], o = p && (p.options || []).find(x => x.chosen);
    const real = v => v && !/^[\s—–-]*$/.test(v) ? v : "";
    const why = isCD ? "" : real(d.sub && d.sub.why) || real(p && p.decision && p.decision.why) || real(o && o.benefit);
    return el("div", { class: "pl-card ag-glass", "data-id": d.id },
      el("div", { class: "pl-card-head" }, idChip(d.id, ctx, { status: false }), el("span", { class: "pl-card-ps" }, currentProps(ps, ctx, props))),
      el("p", { class: "pl-card-title" }, inline(isCD ? K.stripRefs(d.decision) : headline(d.text, 16), ctx)),
      isCD ? el("p", { class: "pl-card-why" }, el("span", { class: "dv-label" }, "Decided "), read("span", "", headline(d.outcome, 22), ctx))
        : why ? el("p", { class: "pl-card-why" }, el("span", { class: "dv-label" }, "Why "), read("span", "", headline(why, 22), ctx)) : "",
      el("button", { type: "button", class: "dv-linkbtn small", onclick: () => goTo(d.id) }, isCD ? "In Decisions ›" : "In Approach ›"));
  }

  // The Affected Files table as the short plan's footprint: what is new, what changes, what goes
  const FOOT = [["new", "New"], ["changed", "Changed"], ["deleted", "Removed"]];
  const footOf = f => /^new/i.test(f.status) ? "new" : /^changed|^modified/i.test(f.status) ? "changed" : /^deleted|^removed/i.test(f.status) ? "deleted" : "";
  const fileCount = f => (String(f.file).match(/`[^`]+`/g) || [f.file]).length;
  function footprintLine(affected) {
    return FOOT.map(([k, label]) => [label, affected.filter(f => footOf(f) === k).reduce((n, f) => n + fileCount(f), 0)])
      .filter(([, n]) => n).map(([label, n]) => `${label.toLowerCase()}: ${plural(n, "file")}`).join(" · ");
  }
  function footprint(affected, ctx) {
    return el("dl", { class: "dv-kv pl-foot" }, FOOT.flatMap(([k, label]) => {
      const fs = affected.filter(f => footOf(f) === k);
      if (!fs.length) return [];
      const areas = [...new Set(fs.map(f => K.stripRefs(f.area).replace(/\s*\([^)]*\)\s*$/, "")))];
      return [el("dt", {}, label), el("dd", {}, k === "new" || fs.length <= 4 ? el("ul", { class: "pl-aff" }, fs.map(f => el("li", {}, inline(f.file, ctx), el("span", { class: "dim small" }, " · " + K.stripRefs(f.area)))))
        : el("span", {}, `${plural(fs.reduce((n, f) => n + fileCount(f), 0), "file")} across `, areas.join(", ")))];
    }));
  }

  // The build, step by step: one segment per step, coloured by its state; a segment opens the step's panel
  function buildStrip(model, ctx) {
    const st = ctx.model("Task Status");
    const builds = model.steps.map(s => ({ s, b: stepBuild(ctx, s.id) }));
    const built = builds.filter(x => x.b.status === "Done").length;
    const open = builds.find(x => x.s.id === ctx.ui.tpStep);
    return el("div", { class: "pl-strip ag-glass", "data-anchor": "steps-strip" },
      el("div", { class: "pl-strip-head" }, el("span", { class: "dv-label" }, "The build, step by step"),
        st ? bar(built, model.steps.length, `${built} of ${model.steps.length} built`) : el("span", { class: "dim small" }, "no Task Status yet")),
      el("div", { class: "pl-segs" }, builds.map(({ s, b }) => el("button", { type: "button", class: "pl-seg st-" + statusClass(b.status || "todo") + (open && open.s === s ? " on" : ""),
        title: `${s.id} ${K.stripRefs(s.title)}${b.status ? " · " + b.status : ""}`, onclick: () => { ctx.ui.tpStep = ctx.ui.tpStep === s.id ? "" : s.id; ctx.redraw(); } },
        el("b", {}, s.id), el("span", {}, words(K.stripRefs(s.title), 7))))),
      open ? stepPanel(open, ctx) : "");
  }
  function stepPanel({ s, b }, ctx) {
    const it = K.item(ctx, s.id), delivers = (it && it.refs || []).filter(x => /^(R|A|S|C|CD|NB)\d/.test(x));
    return el("div", { class: "pl-steppanel" },
      el("div", { class: "pl-steppanel-head" }, el("span", { class: "dv-num" }, s.id), el("b", {}, inline(s.title, ctx)), b.status ? chip(b.status, statusClass(b.status)) : ""),
      delivers.length ? el("p", { class: "small" }, el("span", { class: "dv-label" }, "Delivers "), el("span", { class: "pl-glossed" }, delivers.map(id => idChip(id, ctx, { gloss: at(ctx, "read") })))) : "",
      s.done.length ? el("div", {}, el("div", { class: "dv-label" }, "Done when"),
        el("ul", { class: "pl-checks" }, s.done.slice(0, at(ctx, "read") ? 99 : 2).map(d => el("li", { class: b.status === "Done" ? "ok" : "" }, read("span", "", at(ctx, "read") ? d.text : headline(d.text, 20), ctx))),
          !at(ctx, "read") && s.done.length > 2 ? el("li", { class: "dim" }, `and ${s.done.length - 2} more`) : "")) : "",
      b.has ? el("p", { class: "small" }, el("span", { class: "dv-label" }, "Built in "), ids(b.units, ctx), b.tasks.length ? [" · ", ids(b.tasks, ctx)] : "") : "",
      el("button", { type: "button", class: "dv-linkbtn small", onclick: () => ctx.open("Tech Plan", s.id) }, `${s.id} in full, with its files ›`));
  }

  // ---- Requirements
  function reqTab(model, ctx) {
    return el("div", { class: "pl-col", "data-anchor": "requirements" }, model.requirements.map((g, i) => {
      const live = g.items.filter(x => !x.removed), gone = g.items.filter(x => x.removed);
      return section({ key: "rg" + i, title: g.group, count: live.length, sub: live.map(x => x.id).join(" · "),
        body: () => el("div", { class: "pl-rows" }, live.map(x => itemRow(x, ctx)),
          gone.length ? el("details", { class: "dv-history" }, el("summary", {}, plural(gone.length, "requirement") + " removed"), gone.map(x => itemRow(x, ctx))) : "") }, ctx);
    }));
  }

  // ---- Approach
  function approachTab(model, ctx, { props }) {
    const decides = id => props ? (props.items.find(p => p.id === id) || {}).decides || [] : [];
    const turnedDown = a => model.rejected.filter(r => (r.proposal || []).some(p => decides(p).includes(a)) && !/superseded/i.test(r.alt));
    const altRow = r => el("tr", {}, el("td", {}, inline(r.alt.replace(/^P\d+\s*(\([^)]*\)\s*)?/, ""), ctx, { refs: "hide" })),
      el("td", {}, read("span", "", r.why, ctx)), el("td", {}, ids(r.proposal, ctx)));
    const altTable = list => el("table", { class: "dv-table pl-alts" }, el("thead", {}, el("tr", {}, ["Option", "Why not", "Proposal"].map(h => el("th", {}, h)))), el("tbody", {}, list.map(altRow)));
    const cur = model.rejected.filter(r => !/superseded/i.test(r.alt)), old = model.rejected.filter(r => /superseded/i.test(r.alt));
    return el("div", { class: "pl-col" },
      section({ key: "chosen", id: "chosen-approach", title: "The chosen approach", count: model.approach.length, open: true, body: () => el("div", { class: "pl-rows" },
        model.approach.map(a => itemRow(a, ctx, { extra: x => { const td = turnedDown(x.id); return td.length ? el("details", { class: "pl-td" },
          el("summary", {}, plural(td.length, "option") + " turned down for it"), altTable(td)) : ""; } }))) }, ctx),
      model.implied ? section({ key: "implied", title: "What follows from it", open: false, sub: "the consequences the plan accepted", body: () => read("p", "dv-plain", model.implied, ctx) }, ctx) : "",
      model.rejected.length ? section({ key: "rejected", id: "rejected-alternatives", title: "Alternatives turned down", count: cur.length, open: false,
        sub: old.length ? `plus ${old.length} from decisions later reopened, folded` : "", body: () => el("div", {}, altTable(cur),
          old.length ? el("details", { class: "dv-history" }, el("summary", {}, `${plural(old.length, "option")} from decisions that were later reopened`), altTable(old)) : "") }, ctx) : "");
  }

  // ---- Scope & constraints
  function scopeTab(model, ctx) {
    return el("div", { class: "pl-col" },
      section({ key: "scope", id: "scope-non-goals", title: "Scope", open: true, body: () => el("div", { class: "pl-cols" },
        el("div", { class: "pl-in" }, el("h3", {}, "In"), read("p", "", model.scopeIn, ctx)),
        el("div", { class: "pl-out" }, el("h3", {}, "Left out"), el("div", { class: "pl-rows" }, model.scope.filter(s => !s.removed).map(s => itemRow(s, ctx, { words: 12, chips: false }))))) }, ctx),
      model.constraints.map((g, i) => section({ key: "cg" + i, id: i ? null : "constraints", title: "Constraints: " + g.group, count: g.items.length,
        body: () => el("div", { class: "pl-rows" }, g.items.filter(x => !x.removed).map(x => itemRow(x, ctx))) }, ctx)));
  }

  // ---- Decisions (CD + NB)
  function decisionsTab(model, ctx, { props }) {
    const propChips = list => currentProps(list, ctx, props);
    return el("div", { class: "pl-col" },
      section({ key: "cds", id: "critical-decisions", title: "Critical decisions", count: model.cds.length, sub: "the choices the plan can't be built without", body: () => el("div", { class: "pl-rows" },
        model.cds.map(c => row({ id: c.id, title: c.decision, line: headline(c.outcome, 22), chips: propChips(c.proposal),
          body: () => el("div", { class: "pl-item" }, el("div", { class: "dv-label" }, "What was decided"), read("p", "dv-plain", c.outcome, ctx),
            c.proposalText ? el("p", { class: "small dim" }, "Through ", inline(c.proposalText, ctx)) : "", traceBlock(ctx, c.id)) }, ctx))) }, ctx),
      model.nbs.length ? section({ key: "nbs", id: "review-items", title: "Smaller review items", count: model.nbs.length, open: /^NB\d/.test(landing(ctx)), sub: "each applied with a default you can revisit",
        body: () => el("div", { class: "pl-rows" }, model.nbs.map(n => row({ id: n.id, title: n.item, line: "Applied: " + K.stripRefs(n.applied), chips: propChips(n.proposal),
          body: () => el("dl", { class: "dv-kv" }, el("dt", {}, "Applied"), el("dd", {}, read("span", "", n.applied, ctx)),
            n.alt ? [el("dt", {}, "The alternative"), el("dd", {}, read("span", "", n.alt, ctx))] : "",
            el("dt", {}, "Proposal"), el("dd", {}, propChips(n.proposal))) }, ctx))) }, ctx) : "");
  }

  // ---- Steps
  function stepsTab(model, ctx, { st }) {
    return el("div", { class: "pl-col", "data-anchor": "implementation-plan" },
      model.order ? callout("info", "Order:", el("span", {}, inline(sentences(K.stripRefs(model.order), at(ctx, "full") ? 9 : 2), ctx)), ctx) : "",
      el("div", { class: "pl-rows" }, model.steps.map(s => {
        const b = stepBuild(ctx, s.id);
        const fs = s.files.filter(f => f.path);
        return row({ id: s.id, title: s.title, line: s.done.length ? `${plural(s.done.length, "check")}: ${headline(s.done[0].text, 14)}` : "",
          chips: [fs.length ? el("span", { class: "pl-tc", title: fs.map(f => f.path).join("\n") }, plural(fs.length, "file")) : "",
            b.status ? chip(b.status, statusClass(b.status)) : ""],
          body: () => el("div", { class: "pl-item" },
            s.done.length ? el("div", {}, el("div", { class: "dv-label" }, "Done when"),
              el("ul", { class: "pl-checks" }, s.done.map(d => el("li", { class: b.status === "Done" ? "ok" : "" }, read("span", "", d.text, ctx))))) : "",
            b.has ? el("p", { class: "small" }, el("span", { class: "dv-label" }, "Built in "), ids(b.units, ctx, { gloss: false }),
              b.tasks.length ? [" · ", st ? `${b.doneT} of ${plural(b.tasks.length, "task")} done ` : plural(b.tasks.length, "task") + " ", ids(b.tasks, ctx)] : "") : "",
            fs.length ? el("div", {}, el("div", { class: "dv-label" }, "Files"), files(fs)) : "",
            agent([["Work", s.work]], ctx)) }, ctx);
      })));
  }

  // ---- Technical ground (Everything only)
  function techTab(model, ctx) {
    const rf = model.repoFacts;
    if (!at(ctx, "full")) return el("div", { class: "pl-col" }, callout("info", "Written for the agents.",
      `This is the ground the plan stands on: ${plural(rf.count || 0, "repo fact")} checked against the code (${Math.round(100 * (rf.words || 0) / (model.words || 1))}% of the document), ${plural(model.affected.length, "affected file")} and ${plural(model.pressure.length, "pressure point")}. Switch to Everything to see it.`, ctx),
      el("button", { type: "button", class: "dv-act pl-self", onclick: () => toDepth(ctx, "full") }, "Show everything"));
    const byStatus = new Map();
    for (const f of model.affected) { const k = f.status || "other"; if (!byStatus.has(k)) byStatus.set(k, []); byStatus.get(k).push(f); }
    return el("div", { class: "pl-col" },
      model.pressure.length ? section({ key: "pressure", id: "pressure-points", title: "Pressure points", count: model.pressure.length, sub: "where the design rubs against the code, and how it's handled",
        body: () => el("div", { class: "pl-rows" }, model.pressure.map((p, i) => row({ key: "pp" + i, title: p.area, line: headline(p.pressure, 18),
          body: () => el("dl", { class: "dv-kv" }, el("dt", {}, "The pressure"), el("dd", {}, text("span", "", p.pressure, ctx)), el("dt", {}, "Handled by"), el("dd", {}, text("span", "", p.handling, ctx))) }, ctx))) }, ctx) : "",
      section({ key: "affected", id: "affected-files", title: "Affected files", count: model.affected.length, open: false, body: () => el("div", { class: "pl-col" },
        [...byStatus].map(([k, fs]) => el("div", {}, el("div", { class: "dv-label" }, `${k} (${fs.length})`),
          el("ul", { class: "pl-aff" }, fs.map(f => el("li", {}, inline(f.file, ctx), el("span", { class: "dim small" }, " · " + f.area))))))) }, ctx),
      rf.count ? section({ key: "facts", id: "repo-facts", title: "Repo facts", count: rf.count, open: false, sub: `${rf.words.toLocaleString()} words, in ${plural(rf.groups.length, "group")}`,
        body: () => el("div", { class: "pl-col" }, text("p", "small dim", rf.intro, ctx),
          rf.groups.map((g, i) => !g.count && !g.sample.length ? el("div", { class: "dv-label" }, inline(g.title, ctx), g.note ? el("span", { class: "pl-rf-note" }, " ", inline(g.note, ctx)) : "") : row({ key: "rf" + i, title: g.title, line: g.note, chips: [el("span", { class: "dv-count" }, String(g.count))],
            body: () => el("div", {}, el("ul", {}, g.sample.map(t => text("li", "", t, ctx)))) }, ctx))) }, ctx) : "",
      model.verified ? el("p", { class: "small dim" }, "Checked against ", inline(model.verified, ctx)) : "");
  }

  DV.view("Tech Plan", {
    render: plan,
  });

  // ======================================================================== Future Iterations
  function iterations(model, ctx) {
    const cp = ctx.model("Tech Plan");
    const scopeIds = new Set(cp ? cp.scope.map(s => s.id) : []);
    const dup = it => it.why.length && it.why.every(id => scopeIds.has(id) || /^S\d/.test(id));
    const dups = model.items.filter(dup).length;
    const root = el("div", { class: "dv plv fiv" });
    root.append(K.gist({
      kicker: `Future Iterations · revision ${model.revision || "?"}`,
      title: model.title.replace(/:\s*Future Iterations$/, ""),
      lead: "Work that came up during planning and was deliberately left out, with why. " + (dups ? `${dups === model.items.length ? "Every one" : plural(dups, "item")} of these is already one of the plan's \"left out\" scope items.` : ""),
      state: [plural(model.items.length, "item"), "todo", "for later"],
      facts: [[model.items.length, "left for later"], dups ? [dups, "the same as the plan's scope", "skip"] : null],
    }, ctx));
    root.append(el("div", { class: "pl-cards fi-cards" }, model.items.map(it => el("article", { class: "pl-card ag-glass", "data-id": it.id },
      el("div", { class: "pl-card-head" }, el("span", { class: "dv-num" }, it.id), dup(it) ? el("span", { class: "pl-tc", title: "Also in the plan's Scope / Non-Goals" }, "also in the plan's scope") : ""),
      el("h3", { class: "pl-card-title" }, inline(it.title, ctx)),
      it.description ? read("p", "", it.description, ctx) : "",
      el("div", { class: "fi-why" }, el("span", { class: "dv-label" }, "Left out because "),
        it.why.length ? el("span", { class: "pl-glossed" }, it.why.map(id => idChip(id, ctx, { gloss: true }))) : read("span", "", it.whyText, ctx)),
      at(ctx, "read") && it.rationale ? read("p", "small dim", it.rationale, ctx) : "",
      at(ctx, "full") ? el("dl", { class: "dv-kv" }, [["Benefits", it.benefits], ["Risks", it.risks], ["Impact", it.impact]].filter(([, v]) => v)
        .flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, read("span", "", v, ctx))])) : ""))));
    return root;
  }

  DV.view("Future Iterations", {
    render: iterations,
  });
})();
