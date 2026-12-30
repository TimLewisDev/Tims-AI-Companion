// Explore-family viewers: the Ticket (where the feature came from), the Focus Log (the exploration's
// working notes) and the Familiarisation document (how the code works today). The Ticket is already
// written for people, so its viewer stays light: where it came from, the ask, the acceptance criteria and,
// for a stack, its cards. The Focus Log and the Familiarisation document are a third path:line
// references; their viewers lead with the focus, "In short" and the open questions, and keep the
// references for Everything.
"use strict";
(function () {
  const { el, chip, at, statusClass, inline, text, read, row, section, agent, ids, callout, plural } = window.K;
  const sentences = K.sentences;
  const DONE_AS = { carry: "carried", answer: "answered", drop: "dropped" };
  const cap = s => String(s || "").replace(/^\w/, c => c.toUpperCase());

  // One of the feature's question lists, by its name, at an item
  const openList = (ctx, name, at) => ctx.open("Questions", at, name);

  // Markdown blocks (k_familiarisation.blocks) at the reader's depth: references out until Everything
  function blocksNode(blocks, ctx) {
    return el("div", { class: "fx-blocks" }, (blocks || []).map(b => {
      if (b.t === "p") return read("p", "", b.text, ctx);
      if (b.t === "h") return text("h4", "fx-h", b.text, ctx);
      if (b.t === "list") return el("ul", {}, b.items.map(t => read("li", "", t, ctx)));
      if (b.t === "code") return el("details", { class: "fx-pic", open: at(ctx, "full") }, el("summary", {}, "The picture"), el("pre", {}, b.text));
      if (b.t === "table") return el("div", { class: "fx-tablewrap" }, el("table", { class: "dv-table fx-table" },
        el("thead", {}, el("tr", {}, b.head.map(h => el("th", {}, inline(h, ctx))))),
        el("tbody", {}, b.rows.map(r => el("tr", {}, r.map(c => read("td", "", c, ctx)))))));
      return "";
    }));
  }

  const checklist = (list, ctx, idp) => el("ul", { class: "fx-check" }, list.map((t, i) => el("li", { "data-id": idp ? idp + (i + 1) : null },
    el("span", { class: "fx-box", "aria-hidden": "true" }), read("span", "", t, ctx))));

  // ================================================================ Ticket
  const ORIGIN_CLASS = { "Design document": "now", "Tasks card": "todo", "Stack of cards": "warn", "Bug stack": "bad", "Jira issue": "now", "Typed into Tatty": "todo" };

  // The feature's tickets: the one it was started from, then each linked to it afterwards (Link ticket…), a tab
  // each. Landing on a ticket's key ("ABC-7" or "#ABC-7") opens its tab.
  const ticketTab = (t, i) => t.key || (i ? "linked-" + i : "main");
  const acceptanceOf = t => t.cards && t.cards.length ? t.cards.reduce((n, c) => n + c.acceptance.length, 0) : t.acceptance.length;

  function ticket(m, ctx) {
    const all = [m, ...(m.linked || [])];
    if (all.length === 1) return ticketBody(m, ctx, null);
    const ids = all.map(ticketTab);
    const land = (ctx.at || "").replace(/^#/, "").toUpperCase();
    if (land && ids.includes(land)) ctx.ui.tab = land;
    const cur = ids.includes(ctx.ui.tab) ? ctx.ui.tab : ids[0];
    const pick = id => { ctx.ui.tab = id; ctx.redraw(); };
    const root = el("div", { class: "dv fxv fx-tickets" });
    root.append(K.tabs(all.map((t, i) => [ids[i], i === 0 && !m.noMain ? `${t.key || "The ticket"} · started from` : t.key || `Linked ${i}`, acceptanceOf(t)]), cur, pick));
    const i = ids.indexOf(cur);
    const body = ticketBody(all[i], ctx, { main: i === 0 && !m.noMain, others: all.length - 1, next: () => pick(ids[1]) });
    body.dataset.id = cur; // what landing on the ticket's key finds
    root.append(body);
    return root;
  }

  // One ticket. many: null when the feature has only the one, else { main (this is the one it was started from),
  // others (how many more), next() (opens the first linked one) }.
  function ticketBody(m, ctx, many) {
    const stack = m.cards && m.cards.length > 0;
    const acc = stack ? m.cards.reduce((n, c) => n + c.acceptance.length, 0) : m.acceptance.length;
    const meta = Object.fromEntries(m.meta);
    const lead = stack ? `${plural(m.cards.length, "card")} put together as one feature, to be explored, planned and built together, in this order.`
      : at(ctx, "read") ? m.ask : sentences(m.ask, 2);
    const where = [m.provenance, meta.task ? `${meta.task}.` : "", meta.stack ? `${meta.stack}.` : "", meta["typed in"] ? `Typed into the box on Tatty's ${meta["typed in"]}.` : "",
      [meta.status && `Status when copied: ${meta.status}`, meta.priority && `priority ${meta.priority}`, meta.labels && `labels ${meta.labels}`].filter(Boolean).join(" · ")].filter(Boolean);
    const linked = many && !many.main;
    const root = el("div", { class: "dv fxv" });
    root.append(K.gist({
      kicker: `Ticket · ${linked ? "linked " + m.origin : m.origin}${m.copied ? " · copied " + m.copied : ""}`,
      title: m.title, lead,
      state: [m.origin, ORIGIN_CLASS[m.origin] || "todo", linked ? "linked to the feature afterwards, a frozen copy" : "a frozen copy of where the feature came from"],
      facts: [stack ? [m.cards.length, "cards in the stack", "warn"] : null, [acc, stack ? "acceptance criteria across the cards" : "acceptance criteria", acc ? "" : "warn"],
        !stack && m.parts.length ? [m.parts.length, "parts to its description"] : null,
        many && many.main ? [many.others, many.others === 1 ? "ticket linked afterwards" : "tickets linked afterwards", "now", many.next] : null],
      know: { title: "Where it came from", items: where },
      warn: !stack && !acc ? ["It names no acceptance criteria: the planning will have to propose them."] : [],
    }, ctx));

    if (stack) {
      root.append(section({ key: "cards", title: "The cards", count: m.cards.length, open: true, sub: m.cardsNote ? sentences(m.cardsNote, 1) : "",
        body: () => el("div", { class: "fx-rows" }, m.cards.map((c, i) => row({ key: c.id, id: c.id, title: c.title,
          line: at(ctx, "read") ? c.ask.replace(/\*\*/g, "") : "",
          chips: [chip(c.type || "Task", "todo"), c.acceptance.length ? chip(plural(c.acceptance.length, "criterion", "criteria"), "todo") : "", el("span", { class: "dim small" }, `${i + 1} of ${m.cards.length}`)],
          body: () => el("div", { class: "fx-card" },
            c.ask ? read("p", "dv-plain", c.ask, ctx) : "",
            c.details.length && at(ctx, "read") ? el("div", {}, el("div", { class: "dv-label" }, "Details"), el("ul", {}, c.details.map(t => read("li", "", t, ctx)))) : "",
            c.acceptance.length ? el("div", {}, el("div", { class: "dv-label" }, "Acceptance criteria"), checklist(c.acceptance, ctx)) : "",
            at(ctx, "full") ? el("p", { class: "small dim" }, [c.status && `Status ${c.status}`, c.labels && `labels ${c.labels}`].filter(Boolean).join(" · "), c.story ? [" · from ", inline(c.story, ctx)] : "") : "") }, ctx))) }, ctx));
    } else {
      if (m.acceptance.length) root.append(section({ key: "acc", title: "Acceptance criteria", count: m.acceptance.length, open: true,
        sub: "how you will know it's done", body: () => checklist(m.acceptance, ctx, "acc") }, ctx));
      // A design document's first part is its own introduction (the ask, then its list); its other H1s are parts
      const design = m.origin === "Design document";
      const parts = design ? m.parts.slice(1) : m.parts;
      const introBullets = design && m.parts[0] ? m.parts[0].bullets : [];
      if (parts.length || m.description.length > 1 || introBullets.length) root.append(section({ key: "asks", title: design ? "The design document" : "What it asks", count: parts.length || null,
        sub: design ? "as the designer wrote it" : "", body: () => el("div", { class: "fx-parts" },
          m.description.slice(1).map(p => read("p", "dv-plain", p, ctx)),
          introBullets.length ? el("ul", { class: "fx-intro" }, introBullets.map(t => read("li", "", t, ctx))) : "",
          parts.length ? el("div", { class: "fx-grid" }, parts.map(p => el("div", { class: "fx-part" }, el("h4", {}, inline(p.title, ctx)),
            p.paras.map(t => read("p", "", t, ctx)), p.bullets.length ? el("ul", {}, p.bullets.map(t => read("li", "", t, ctx))) : ""))) : "") }, ctx));
    }
    root.append(section({ key: "details", title: "Everything it carries", min: "full", open: true, body: () => el("div", {},
      el("dl", { class: "dv-kv" }, m.meta.flatMap(([k, v]) => [el("dt", {}, cap(k)), el("dd", {}, inline(v, ctx))])),
      m.working ? agent([["Working folder", [m.working]]], ctx) : "") }, ctx));
    return root;
  }

  DV.view("Ticket", {
    render: ticket,
  });

  // ================================================================ Focus Log
  const INTEREST_CLASS = { Focus: "now", Context: "todo", Parked: "skip", Unrated: "warn" };

  function focusLog(m, ctx) {
    const by = n => m.topics.filter(t => t.interest === n).length;
    const qs = m.topics.reduce((n, t) => n + t.questions.length, 0);
    const stateCls = { Exploring: "now", "Focus confirmed": "done", Documented: "done" }[m.state] || "todo";
    const root = el("div", { class: "dv fxv" });
    const know = [];
    if (m.state === "Documented") know.push(`Written up${m.stateDate ? " on " + m.stateDate : ""} as the [[Familiarisation|Familiarisation document]]: read that first.`);
    else if (m.state === "Focus confirmed") know.push("The focus is confirmed; the write-up comes next.");
    else know.push("Still exploring: the focus statement is a draft until it is confirmed.");
    know.push("These are working notes: they are deleted once a plan built on them is signed off.");
    root.append(K.gist({
      kicker: `Focus Log · working notes${m.mode ? " · " + m.mode : ""}${m.pace ? " · " + m.pace : ""}`,
      title: m.title, lead: m.focus,
      state: [m.state || "—", stateCls, m.stateDate || (m.confirmed ? m.confirmed : "")],
      facts: [[by("Focus"), "topics in focus", "now"], [by("Context"), "for context"], by("Parked") ? [by("Parked"), "parked"] : null,
        by("Unrated") ? [by("Unrated"), "not rated yet", "warn"] : null, [qs, "open questions", qs ? "warn" : ""]],
      know: { title: "Where it stands", items: know },
      needs: by("Unrated") && m.state === "Exploring" ? [{ text: `${plural(by("Unrated"), "topic")} still need${by("Unrated") === 1 ? "s" : ""} your rating (Focus, Context or Parked).` }] : [],
    }, ctx));
    if (m.change && m.change.length) root.append(section({ key: "change", title: "The change wanted", count: m.change.length, open: true, sub: "the facts a Lite Brief is written from",
      body: () => el("dl", { class: "dv-kv" }, m.change.flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, read("span", "", v, ctx))])) }, ctx));
    root.append(section({ key: "topics", title: "What was explored", count: m.topics.length, open: true, sub: "each topic and how much it matters to you",
      body: () => el("div", { class: "fx-rows" }, m.topics.map((t, i) => row({ key: "t" + i, title: t.title, open: false,
        line: at(ctx, "read") ? (t.engineer[0] || t.questions[0] || "") : "",
        chips: [chip(t.interest, INTEREST_CLASS[t.interest] || "todo"), t.questions.length ? chip(plural(t.questions.length, "question"), "warn") : ""],
        body: () => el("div", { class: "fx-topic" },
          t.engineer.length ? el("div", {}, el("div", { class: "dv-label" }, "You said"), t.engineer.map(q => read("blockquote", "fx-quote", q, ctx))) : "",
          t.questions.length ? el("div", {}, el("div", { class: "dv-label" }, "Still open"), el("ul", {}, t.questions.map(q => read("li", "", q, ctx)))) : "",
          !t.engineer.length && !t.questions.length ? el("p", { class: "dim small" }, "Nothing recorded from you or left open on this topic.") : "",
          agent([["What the agent showed you", t.shown.map(([k, v]) => `**${k}:** ${v}`)], ["Research notes", t.research.map(r => "`" + r + "`")]], ctx)) }, ctx))) }, ctx));
    root.append(section({ key: "where", title: "Where it was read", min: "full", open: true, body: () => el("dl", { class: "dv-kv" },
      [["Seed", m.seed], ["Purpose", m.purpose], ["Repository", m.repo], ["Base", m.base], ["Status", m.status]].filter(([, v]) => v)
        .flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, inline(v, ctx))])) }, ctx));
    return root;
  }

  DV.view("Focus Log", {
    render: focusLog,
  });

  // ================================================================ Familiarisation
  const sha = s => ((s || "").match(/`([0-9a-f]{7,})`/) || [])[1] || "";
  const dateIn = s => ((s || "").match(/(\d{4}-\d\d-\d\d)/) || [])[1] || "";

  function familiarisation(m, ctx) {
    const challenged = /^not yet/i.test(m.challenged) || !m.challenged ? "" : dateIn(m.challenged) || m.challenged;
    const focus = m.question.find(p => /^(The )?confirmed focus/i.test(p));
    const lead = focus ? cap(focus.replace(/^(The )?confirmed focus\s*(\([^)]*\))?:?\s*/i, "").replace(/^"(.*)"\.?$/, "$1")) : m.question[0] || "";
    const qs = ctx.model("Questions");
    const oqList = qs && qs.lists && qs.lists["open-questions"];
    const answer = i => oqList ? oqList.questions.find(q => new RegExp(`^Open question ${i + 1}\\b`).test(q.ref)) : null;
    const answered = m.openQuestions.filter((_, i) => answer(i) && answer(i).decision).length;
    const root = el("div", { class: "dv fxv" });
    const gist = K.gist({
      kicker: `Familiarisation · how the code works today${sha(m.readAt) ? " · read at " + sha(m.readAt) : ""}${dateIn(m.readAt) ? " on " + dateIn(m.readAt) : ""}`,
      title: m.title, lead: at(ctx, "read") ? lead : sentences(lead, 2),
      state: challenged ? ["Challenged", "done", challenged] : ["Not challenged yet", "now", m.written ? "written " + m.written : ""],
      facts: [[m.openQuestions.length, oqList ? `open questions, ${answered} answered in planning` : "open questions", m.openQuestions.length - answered ? "warn" : "done",
        () => { ctx.ui["sec:oq"] = true; ctx.open("Familiarisation", "#open-questions"); }],
      [m.steps.length, "steps in how it works"], [m.keyParts.length, "key parts of the code"], [m.gotchas.length, "gotchas", m.gotchas.length ? "warn" : ""]],
      know: { title: "In short", items: m.inShort },
    }, ctx);
    gist.querySelector(".dv-gist-main").append(el("p", { class: "fx-disclaimer" }, "Describes the code as it is: nothing in it is an agreed requirement or decision."));
    root.append(gist);

    root.append(section({ key: "how", title: "How it works today", count: m.steps.length, open: true,
      sub: at(ctx, "full") ? `${m.refs} code references, shown as file chips` : `the ${m.refs} code references are left out until Everything`,
      body: () => el("div", { class: "fx-rows" },
        m.intro.some(b => b.t === "code") || at(ctx, "full") ? blocksNode(m.intro.filter(b => b.t === "code" || at(ctx, "full")), ctx) : "",
        m.steps.map(s => row({ key: "step" + s.n, id: s.n ? "§" + s.n : "", title: s.title,
          line: at(ctx, "read") ? sentences(K.stripRefs((s.blocks.find(b => b.t === "p") || {}).text || ""), 1) : "",
          chips: [at(ctx, "full") ? chip(plural(s.refs, "ref"), "todo") : "", el("span", { class: "dim small" }, `≈ ${K.minutes(s.words)}`)],
          body: () => blocksNode(s.blocks, ctx) }, ctx))) }, ctx));
    root.append(section({ key: "parts", title: "Key parts", count: m.keyParts.length, open: false, sub: "the pieces of code that matter here",
      body: () => el("div", { class: "fx-grid" }, m.keyParts.map(p => el("div", { class: "fx-part" }, el("h4", {}, inline(p.part, ctx)), read("p", "", p.role, ctx),
        at(ctx, "full") ? text("p", "small dim", p.where, ctx) : ""))) }, ctx));
    root.append(section({ key: "rules", title: "Rules the code imposes", count: m.rules.length, open: false, sub: "what any change has to live with",
      body: () => el("div", { class: "fx-callouts" }, m.rules.map(r => el("div", { class: "dv-callout info" }, read("span", "", r, ctx)))) }, ctx));
    root.append(section({ key: "gotchas", title: "Gotchas", count: m.gotchas.length, open: false, sub: "what is easy to get wrong",
      body: () => el("div", { class: "fx-callouts" }, m.gotchas.map(r => el("div", { class: "dv-callout warn" }, read("span", "", r, ctx)))) }, ctx));
    if (m.contracts.length) root.append(section({ key: "contracts", title: "Data and contracts", count: m.contracts.length, open: false, min: "read",
      body: () => el("ul", {}, m.contracts.map(t => read("li", "", t, ctx))) }, ctx));
    root.append(section({ key: "oq", id: "open-questions", title: "Open questions", count: m.openQuestions.length,
      sub: oqList ? `seeds for the requirements; ${answered} of ${m.openQuestions.length} answered when planning started` : "seeds for the requirements, not agreed",
      body: () => el("div", { class: "fx-rows", "data-anchor": "open-questions" }, m.openQuestions.map((q, i) => {
        const a = answer(i);
        return el("div", { class: "fx-oq", "data-id": "oq" + (i + 1) },
          el("span", { class: "fx-oqn" }, String(i + 1)),
          el("div", {}, read("div", "", q.text, ctx), q.from ? el("div", { class: "small dim" }, "from the topic: ", q.from) : ""),
          a ? el("button", { type: "button", class: "chip fx-ans " + (a.decision ? statusClass(a.decision === "drop" ? "dropped" : "done") : "warn"),
            title: `In the open-questions list as ${a.id}: ${a.decisionTitle || "not decided"}${a.appliedText ? " · " + a.appliedText : ""}`,
            onclick: () => openList(ctx, "open-questions", a.id) }, a.decision ? `${DONE_AS[a.decision] || a.decision} · ${a.id} ›` : `undecided · ${a.id} ›`)
            : oqList ? el("span", { class: "dim small fx-notasked" }, "not in the planning's list") : "");
      })) }, ctx));
    if (m.notCovered.length) root.append(section({ key: "nc", title: "Not covered", open: false, min: "read",
      body: () => el("div", {}, m.notCovered.map(t => read("p", "", t, ctx))) }, ctx));
    root.append(section({ key: "where", title: "Where it was read", min: "full", open: true, body: () => el("dl", { class: "dv-kv" },
      [["Status", m.status], ["Read at", m.readAt], ["Purpose", m.purpose], ["Repository", m.repo], ["Focus Log", m.focusLog]].filter(([, v]) => v)
        .flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, inline(v, ctx))])) }, ctx));
    return root;
  }

  DV.view("Familiarisation", {
    render: familiarisation,
  });
})();
