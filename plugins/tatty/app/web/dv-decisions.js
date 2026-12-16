// Decision-record viewers: the Tech Proposals and the Challenges.
//
// Tech Proposals hold every decision the plan rests on, each with the same structure (question, options
// table, per-option sections, recommendation, decision). Read top to bottom it is 38 near-identical
// blocks, a quarter of them replaced by later ones. A person wants: which still need a look, what was
// chosen, where they went against the recommendation, and how a decision changed when it was reopened.
// The viewer groups by that, shows the options side by side only when a row is opened, and folds the
// superseded ones.
// Challenges hold every adversary finding per planning stage, with the agent's assumption, evidence and
// take. A person wants how serious they were, what changed because of them, and what is still open: the
// viewer leads with severity × outcome counts and a stage strip, and keeps the reasoning under
// "For the agent".
"use strict";
(function () {
  const { el, chip, at, plural, statusClass, inline, text, read, row, section, agent, ids, idChip, callout } = window.K;

  const sentences = K.sentences;
  const cap = s => String(s || "").replace(/^\w/, c => c.toUpperCase());
  const blank = s => !s || /^[—–-]$/.test(String(s).trim());
  // Open a row at Read from the Gist
  const goRead = (ctx, at) => ctx.setDepth("read", at);
  const landing = ctx => (ctx.at || "").replace(/^#/, "");
  const goto = (ctx, id) => at(ctx, "read") ? ctx.open(ctx.kind, id) : goRead(ctx, id);

  // ======================================================================== Tech Proposals
  const isLook = p => /default applied|^open/i.test(p.status);
  const isSup = p => /^superseded/i.test(p.status);

  // Reopen / supersede links, as chains: P2 → P5 → P25 → P30
  function chainsOf(items) {
    const next = {}, prev = {};
    for (const p of items) if (p.reopens && p.reopens.id) { next[p.reopens.id] = p.id; prev[p.id] = p.reopens.id; }
    for (const p of items) if (p.supersededBy && !next[p.id]) { next[p.id] = p.supersededBy; if (!prev[p.supersededBy]) prev[p.supersededBy] = p.id; }
    const chainFor = id => {
      const seen = new Set([id]);
      let a = id; while (prev[a] && !seen.has(prev[a])) { a = prev[a]; seen.add(a); }
      const out = [a]; while (next[out[out.length - 1]] && !out.includes(next[out[out.length - 1]])) out.push(next[out[out.length - 1]]);
      return out;
    };
    const roots = items.filter(p => !prev[p.id] && next[p.id]).map(p => chainFor(p.id));
    return { chainFor, roots };
  }

  function optionCards(p, ctx) {
    return el("div", { class: "dc-opts" + (p.options.length > 2 ? " three" : "") }, p.options.map(o => el("div", {
      class: "dc-opt" + (o.chosen ? " chosen" : "") + (o.recommended ? " rec" : "") },
      el("div", { class: "dc-opt-head" }, el("b", { class: "dc-opt-key" }, o.key), el("span", { class: "dc-opt-title" }, inline(o.title, ctx)),
        el("span", { class: "dc-opt-tags" }, o.chosen ? chip(isLook(p) ? "Applied for now" : "Chosen", isLook(p) ? "warn" : "done") : "", o.recommended ? chip("Recommended", "todo") : "")),
      o.line ? read("p", "dc-opt-line", o.line, ctx) : "",
      o.benefit ? el("p", { class: "dc-pro" }, el("i", {}, "+"), read("span", "", o.benefit, ctx)) : "",
      o.risk ? el("p", { class: "dc-con" }, el("i", {}, "−"), read("span", "", o.risk, ctx)) : "",
      at(ctx, "full") && (o.effort || o.fits) ? el("dl", { class: "dv-kv dc-opt-more" }, o.effort ? [el("dt", {}, "Effort"), el("dd", {}, inline(o.effort, ctx))] : "",
        o.fits ? [el("dt", {}, "Fits the codebase"), el("dd", {}, read("span", "", o.fits, ctx))] : "") : "")));
  }

  function proposalBody(p, ctx, chains, byId) {
    const d = p.decision || {};
    const chain = chains.chainFor(p.id);
    const rec = p.options.find(o => o.recommended), chosen = p.options.find(o => o.chosen);
    return el("div", { class: "dc-body" },
      chain.length > 1 ? el("div", { class: "dc-chain" }, el("span", { class: "dv-label" }, "This decision's history "),
        chain.map((id, i) => [i ? el("span", { class: "dc-arrow" }, "→") : "", el("span", { class: "dc-link" + (id === p.id ? " here" : "") + (byId[id] && isSup(byId[id]) ? " old" : "") }, idChip(id, ctx, { status: false }))]),
        p.reopens ? el("div", { class: "small dim" }, "Reopens ", idChip(p.reopens.id, ctx), " because ", inline(p.reopens.why, ctx)) : "") : "",
      isSup(p) ? callout("", "Replaced by", el("span", {}, idChip(p.supersededBy, ctx), " ", el("span", { class: "dv-gloss" }, "“" + cap((byId[p.supersededBy] || {}).question || "") + "”"),
        ", which decides it now."), ctx) : "",
      p.context ? read("p", "dv-plain", at(ctx, "full") ? p.context : sentences(K.stripRefs(p.context).replace(/^Reopens P\d+ because\s*/i, ""), 3), ctx) : "",
      optionCards(p, ctx),
      el("dl", { class: "dv-kv dc-dec" },
        isLook(p) ? [el("dt", {}, "Applied for now"), el("dd", {}, read("span", "", d.appliedForNow || (chosen ? `${chosen.key}: ${chosen.title}` : ""), ctx),
          el("div", { class: "small dim" }, "The recommendation was applied so planning could go on; nobody has chosen it yet."))] : "",
        !isLook(p) && d.chosen ? [el("dt", {}, "Chosen"), el("dd", {}, inline(d.chosen, ctx), p.differs && rec ? el("span", { class: "dc-differs-note" }, ` (the recommendation was ${rec.key}: `, inline(rec.title, ctx), ")") : "")] : "",
        !isLook(p) && (d.by || d.when) ? [el("dt", {}, "By"), el("dd", {}, [d.by, d.when].filter(Boolean).join(", "))] : "",
        !blank(d.why) ? [el("dt", {}, "Why"), el("dd", {}, read("span", "", d.why, ctx))] : "",
        p.decides && p.decides.length ? [el("dt", {}, "Decides"), el("dd", {}, el("span", { class: "dc-glossed" }, p.decides.map(id => idChip(id, ctx, { gloss: true }))))] : "",
        at(ctx, "full") && d.notChosen ? [el("dt", {}, "Not chosen"), el("dd", {}, inline(d.notChosen, ctx))] : ""),
      at(ctx, "full") && p.recommendation ? el("p", { class: "small" }, el("span", { class: "dv-label" }, "The recommendation "), read("span", "", p.recommendation, ctx)) : "",
      Object.keys(p.detail || {}).length ? agent(Object.entries(p.detail).map(([k, lines]) => [`Option ${k}`, lines.map(t => t.replace(/^-\s+/, ""))]), ctx) : "");
  }

  function proposalRow(p, ctx, chains, byId) {
    const chosen = p.options.find(o => o.chosen);
    const line = isSup(p) ? `Replaced by ${p.supersededBy}` : chosen ? `${isLook(p) ? "Applied for now" : "Chose"} ${chosen.key}: ${K.stripRefs(chosen.title)}` : "";
    return row({ id: p.id, title: cap(p.question), line,
      cls: isSup(p) ? "dc-sup" : isLook(p) ? "dc-look" : "",
      chips: [at(ctx, "read") ? el("span", { class: "dc-type" }, p.type.replace(/ decision$/, "")) : "",
        p.differs && !isSup(p) ? chip("not the recommendation", "warn") : "",
        !/^decided/i.test(p.status) ? chip(isSup(p) ? "Superseded" : p.status, statusClass(p.status)) : ""],
      body: () => proposalBody(p, ctx, chains, byId) }, ctx);
  }

  function proposals(model, ctx) {
    const items = model.items, byId = Object.fromEntries(items.map(p => [p.id, p]));
    const chains = chainsOf(items);
    const looks = items.filter(isLook), sup = items.filter(isSup), decided = items.filter(p => !isLook(p) && !isSup(p));
    const differs = items.filter(p => p.differs && !isSup(p));
    const f = ctx.ui.dcf = ctx.ui.dcf || { type: "", diff: "", q: "" };
    const chainLines = chains.roots.map(c => `${c.join(" → ")}: now ${c[c.length - 1]}, “${cap((byId[c[c.length - 1]] || {}).question || "")}”`);
    const land = landing(ctx);
    const root = el("div", { class: "dv dcv" });
    root.append(K.gist({
      kicker: `Tech Proposals · ${plural(items.length, "decision point")} · updated ${model.updated}`,
      title: model.title.replace(/:\s*Tech Proposals$/, ""),
      lead: `Every decision the plan rests on, with its options side by side. ${decided.length} are decided${looks.length ? `, ${looks.length} were applied by default and wait for a look` : ""}${sup.length ? `, and ${sup.length} were replaced when a later proposal reopened them` : ""}.`,
      state: looks.length ? [`${looks.length} to look at`, "now", "applied by default"] : ["All decided", "done", plural(decided.length, "decision")],
      facts: [[decided.length, "decided", "done"], looks.length ? [looks.length, "applied by default", "warn", () => goto(ctx, looks[0].id)] : null,
        differs.length ? [differs.length, "times you chose differently from the recommendation", "now", () => { f.diff = "not the recommendation"; at(ctx, "read") ? ctx.redraw() : goRead(ctx, "#decided"); }] : null,
        sup.length ? [sup.length, "superseded, folded", "skip"] : null],
      needs: at(ctx, "read") ? (looks.length ? [{ text: `${plural(looks.length, "proposal was", "proposals were")} applied by default and ${looks.length === 1 ? "waits" : "wait"} for your look: ${looks.map(p => p.id).join(", ")}. They are first in the list below.`,
        act: { label: "Look at " + looks[0].id, run: () => goto(ctx, looks[0].id) } }] : [])
        : looks.map(p => { const o = p.options.find(x => x.chosen); return { text: `${p.id} ${cap(p.question)}${o ? ` *For now: ${o.key}, ${K.stripRefs(o.title)}.*` : ""}`, act: { label: "Look", run: () => goto(ctx, p.id) } }; }),
      needsNone: "every proposal is decided.",
      know: { title: "Decisions that were reopened", items: at(ctx, "read") ? [] : chainLines },
    }, ctx));
    // the decision map: one tile per proposal, in order
    root.append(el("div", { class: "dc-map ag-glass" }, el("div", { class: "dc-map-head" }, el("span", { class: "dv-label" }, "Every proposal"),
      el("span", { class: "dc-legend small dim" }, el("i", { class: "dc-tile done" }), "decided ", el("i", { class: "dc-tile warn" }), "default applied ",
        el("i", { class: "dc-tile skip" }), "superseded ", el("i", { class: "dc-tile done diff" }), "not the recommendation")),
    el("div", { class: "dc-tiles" }, items.map(p => el("button", { type: "button", class: `dc-tile ${isSup(p) ? "skip" : isLook(p) ? "warn" : "done"}${p.differs ? " diff" : ""}`,
      title: `${p.id} · ${p.status}${p.differs ? " · not the recommendation" : ""} · ${p.question}`, onclick: () => goto(ctx, p.id) }, p.id.slice(1))))));
    if (!at(ctx, "read")) return root;

    const types = new Map(); for (const p of items) if (!isSup(p)) types.set(p.type, (types.get(p.type) || 0) + 1);
    const q = f.q.toLowerCase();
    const keep = p => (!f.type || p.type === f.type) && (!f.diff || p.differs) && (!q || (p.id + " " + p.question + " " + p.options.map(o => o.title).join(" ")).toLowerCase().includes(q));
    const bar = el("div", { class: "dc-bar" }, K.filters([
      { key: "type", label: "Kind", values: [...types].map(([v, n]) => [v, n, "todo"]) },
      { key: "diff", label: "", values: [["not the recommendation", differs.length, "warn"]] }], f, () => ctx.redraw()),
    el("input", { class: "dv-search", type: "search", placeholder: "Find a proposal…", value: f.q, onchange: e => { f.q = e.target.value; ctx.redraw(); } }));
    root.append(bar);
    const group = (key, title, list, o) => list.filter(keep).length ? section({ key, id: key, title, count: list.filter(keep).length, ...o,
      body: () => el("div", { class: "dc-rows" }, list.filter(keep).map(p => proposalRow(p, ctx, chains, byId))) }, ctx) : "";
    root.append(
      group("look", "Needs a look", looks, { sub: "applied by default so planning could go on; open for your review" }),
      group("decided", "Decided", decided, { sub: differs.length ? `${differs.length} went against the recommendation` : "" }),
      group("superseded", "Superseded", sup, { open: sup.some(p => p.id === land), sub: "replaced by a later proposal; kept for the record" }),
      chains.roots.length ? section({ key: "chains", id: "chains", title: "Decisions that were reopened", count: chains.roots.length, open: false, sub: "each chain ends at the proposal that decides it now",
        body: () => el("ul", { class: "dc-chains" }, chainLines.map(t => el("li", {}, inline(t, ctx)))) }, ctx) : "");
    return root;
  }

  DV.view("Tech Proposals", {
    render: proposals,
  });

  // ======================================================================== Challenges
  const SEV = [["blocking", "bad"], ["significant", "warn"], ["minor", "todo"]];
  const sevCls = s => (SEV.find(([k]) => k === (s || "").toLowerCase()) || ["", "todo"])[1];
  const outCls = o => /rebut/i.test(o) ? "todo" : /^open/i.test(o) ? "now" : /partly|part/i.test(o) ? "warn" : statusClass(o);
  const slug = s => "stage-" + String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  function chRow(c, ctx) {
    const ch = c.changed || [];
    const open = /^open/i.test(c.outcome);
    return row({ id: c.id, title: c.title, line: cap(c.question),
      cls: open ? "dc-look" : /rebut/i.test(c.outcome) ? "dc-sup" : "",
      chips: [ch.length ? el("span", { class: "dc-changed", title: "Changed " + ch.join(", ") }, "changed ", ids(ch.slice(0, 3), ctx), ch.length > 3 ? ` +${ch.length - 3}` : "") : "",
        chip(c.severity, sevCls(c.severity)), chip(c.outcome || "—", outCls(c.outcome))],
      body: () => el("div", { class: "dc-body" },
        c.target ? el("p", { class: "small dim" }, el("span", { class: "dv-label" }, "Aimed at "), inline(K.stripRefs(c.target), ctx)) : "",
        el("div", {}, el("div", { class: "dv-label" }, "Question for you"), read("p", "dv-plain", cap(c.question), ctx)),
        open ? callout("info", "The planner's take:", el("span", {}, chip("recommend " + (c.recommend || "?"), c.recommend === "accept" ? "done" : "warn"), " ", read("span", "", sentences(K.stripRefs(c.take), 1), ctx)), ctx) : "",
        c.resolution ? el("div", { class: "dc-res" + (/rebut/i.test(c.outcome) ? " rebut" : "") },
          el("div", { class: "dv-label" }, (/rebut/i.test(c.outcome) ? "Rebutted" : "What was decided") + (c.resolved ? ` · ${c.resolved}` : "")), read("p", "", c.resolution, ctx),
          ch.length ? el("p", { class: "small" }, el("span", { class: "dv-label" }, "Changed "), el("span", { class: "dc-glossed" }, ch.map(id => idChip(id, ctx, { gloss: ch.length <= 3 })))) : "") : "",
        c.toApply ? callout("warn", "Accepted, not applied yet.", "", ctx) : "",
        agent([["The assumption it attacks", c.assumption ? text("p", "", c.assumption, ctx) : ""], ["Why it may be wrong", c.why ? text("p", "", c.why, ctx) : ""],
          ["Evidence", c.evidence ? text("p", "", c.evidence, ctx) : ""], ["The planner's take", c.take ? text("p", "", c.take, ctx) : ""]], ctx)) }, ctx);
  }

  function sevBar(items) {
    const b = el("span", { class: "dc-sevbar", title: SEV.map(([k]) => `${items.filter(c => c.severity === k).length} ${k}`).join(", ") });
    for (const [k, cls] of SEV) {
      const n = items.filter(c => c.severity === k).length; if (!n) continue;
      const s = el("span", { class: "dc-sev " + cls }); s.style.width = (100 * n / items.length) + "%"; b.append(s);
    }
    return b;
  }
  const outcomeLine = items => {
    const m = new Map(); for (const c of items) m.set(c.outcome || "—", (m.get(c.outcome || "—") || 0) + 1);
    if (m.size === 1) { const [o] = [...m.keys()]; return /^open/i.test(o) ? "all open" : "all " + o.toLowerCase(); }
    return [...m].map(([o, n]) => `${n} ${o.toLowerCase()}`).join(", ");
  };

  function challenges(model, ctx) {
    const all = model.stages.flatMap(s => s.items);
    const open = all.filter(c => /^open/i.test(c.outcome)), rebutted = all.filter(c => /rebut/i.test(c.outcome));
    const accepted = all.filter(c => /^accept/i.test(c.outcome)), toApply = all.filter(c => c.toApply);
    const sevN = k => all.filter(c => c.severity === k).length;
    const last = model.stages[model.stages.length - 1];
    const openStage = model.stages.find(s => s.items.some(c => /^open/i.test(c.outcome)));
    const f = ctx.ui.chf = ctx.ui.chf || { sev: "", out: "" };
    const land = landing(ctx);
    const root = el("div", { class: "dv dcv chv" });
    root.append(K.gist({
      kicker: `Challenges · ${plural(model.stages.length, "stage")} challenged${last && last.date ? " · last on " + last.date : ""}`,
      title: model.title.replace(/:\s*Challenges$/, ""),
      lead: `After each planning stage an adversary attacked its reasoning, using only the written documents and the code. ${plural(all.length, "challenge")}: ` +
        [accepted.length ? `${accepted.length} accepted and applied` : "", rebutted.length ? `${rebutted.length} rebutted` : "", open.length ? `${open.length} waiting for your decision` : ""].filter(Boolean).join(", ") + ".",
      state: open.length ? [`${open.length} to decide`, "now", openStage ? openStage.name : ""] : ["All resolved", "done", plural(model.stages.length, "stage") + " closed"],
      facts: [[sevN("blocking"), "blocking", sevN("blocking") ? "bad" : ""], [sevN("significant"), "significant", "warn"], [sevN("minor"), "minor"],
        open.length ? [open.length, "open", "now", () => goto(ctx, open[0].id)] : [accepted.length, "accepted", "done"]],
      needs: [open.length ? { text: `Decide ${plural(open.length, "challenge")} from ${openStage.name}: ${open[0].id}${open.length > 1 ? " to " + open[open.length - 1].id : ""}. ${open.filter(c => c.severity === "blocking").length ? `${open.filter(c => c.severity === "blocking").map(c => c.id).join(", ")} ${open.filter(c => c.severity === "blocking").length === 1 ? "is" : "are"} blocking.` : ""}`,
        act: { label: "Start with " + open[0].id, run: () => goto(ctx, open[0].id) } } : null,
        toApply.length ? { text: `${plural(toApply.length, "challenge")} accepted but not applied yet: ${toApply.map(c => c.id).join(", ")}.` } : null],
      needsNone: "every challenge is resolved.",
    }, ctx));
    // the stage strip
    root.append(el("div", { class: "dc-stages" }, model.stages.map(s => el("button", { type: "button", class: "dc-stage ag-glass" + (s.items.some(c => /^open/i.test(c.outcome)) ? " open" : ""),
      onclick: () => goto(ctx, "#" + slug(s.name)), title: s.found },
    el("div", { class: "dc-stage-head" }, el("b", {}, s.name), el("span", { class: "dv-count" }, String(s.items.length))),
    sevBar(s.items), el("span", { class: "small dim" }, outcomeLine(s.items) + (s.date ? " · " + s.date : ""))))));
    if (!at(ctx, "read")) return root;

    // severity × outcome
    const outs = [...new Set(all.map(c => c.outcome || "—"))];
    root.append(el("div", { class: "dc-matrixwrap" }, el("table", { class: "dc-matrix" },
      el("thead", {}, el("tr", {}, el("th", {}, ""), outs.map(o => el("th", {}, o)), el("th", {}, "All"))),
      el("tbody", {}, SEV.filter(([k]) => sevN(k)).map(([k, cls]) => el("tr", {}, el("th", {}, chip(k, cls)),
        outs.map(o => { const n = all.filter(c => c.severity === k && (c.outcome || "—") === o).length;
          return el("td", {}, n ? el("button", { type: "button", class: "dc-cell" + (f.sev === k && f.out === o ? " on" : ""), onclick: () => { const same = f.sev === k && f.out === o; f.sev = same ? "" : k; f.out = same ? "" : o; ctx.redraw(); } }, String(n)) : el("span", { class: "dim" }, "·")); }),
        el("td", { class: "dim" }, String(sevN(k))))))),
    K.filters([{ key: "sev", label: "Severity", values: SEV.filter(([k]) => sevN(k)).map(([k, cls]) => [k, sevN(k), cls]) },
      { key: "out", label: "Outcome", values: outs.map(o => [o, all.filter(c => (c.outcome || "—") === o).length, outCls(o)]) }], f, () => ctx.redraw())));

    const keep = c => (!f.sev || c.severity === f.sev) && (!f.out || (c.outcome || "—") === f.out);
    const filtered = f.sev || f.out;
    for (const s of model.stages) {
      const list = s.items.filter(keep);
      if (!list.length) continue;
      const cur = list.filter(c => !/rebut/i.test(c.outcome)), reb = list.filter(c => /rebut/i.test(c.outcome));
      root.append(section({ key: "st:" + s.name, id: slug(s.name), title: s.name, count: list.length,
        open: !!(filtered || s.items.some(c => /^open/i.test(c.outcome) || c.id === land) || model.stages.length === 1 || land === slug(s.name)),
        sub: [s.date, s.found, outcomeLine(s.items)].filter(Boolean).join(" · "),
        body: () => el("div", { class: "dc-rows" }, cur.map(c => chRow(c, ctx)),
          reb.length ? (filtered ? reb.map(c => chRow(c, ctx)) : el("details", { class: "dv-history dc-reb" }, el("summary", {}, `${plural(reb.length, "challenge")} rebutted: kept, not applied`), reb.map(c => chRow(c, ctx)))) : "") }, ctx));
    }
    return root;
  }

  DV.view("Challenges", {
    render: challenges,
  });
})();
