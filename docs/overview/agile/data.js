// The board's made-up data. Every feature is in the shape Tatty's server gives the page:
// `sections` is sections.py `sections_of()` (one item per section key, with state, docs, stale,
// missing/supplies, chain, next, suggested, canStart, running), and the rest is what /api/feature
// and /api/features carry (docList, notes, decide, validate, gate, unitGate, review, merge, units,
// tasks, unitList, events, sessions). Times are seconds ago. Nothing here is real.
"use strict";
(function () {
  const MIN = 60, H = 3600, D = 86400;

  const CHAINS = {
    explore: ["tt-familiarise", "tt-familiarisation-doc"],
    debug: ["tt-debug", "tt-debug-doc"],
    plan: ["tt-adversarial-plan"],
    breakdown: ["tt-task-breakdown"],
    build: ["tt-execute"],
    review: ["tatty:review", "tatty:apply-review"],
    merge: ["tatty:merge"],
  };
  const LABELS = { explore: "Explore", debug: "Debug", plan: "Plan", breakdown: "Task Breakdown", build: "Build", review: "Review", merge: "Merge" };
  const KEYS = ["explore", "debug", "plan", "breakdown", "build", "review", "merge"];

  // A doc's first lines, for the hover preview.
  function preview(kind, f) {
    const t = f.title;
    const P = {
      "Ticket": [`# ${f.name}: ${t}`, "", f.ask, "", "## Done when", "- " + f.done],
      "Familiarisation": [`# ${f.name} - Familiarisation`, "", "## How it works today", `The code behind "${t}" lives in a few places. The page draws it from the server's view, and the server reads it from the documents on disk.`],
      "Debug Report": [`# ${f.name} - Debug Report`, "", "**Root cause:** confirmed", "A stale cache entry outlives the folder it points at, so the second read answers from the old slot."],
      "Comprehensive Tech Plan": [`# ${f.name} - Comprehensive Tech Plan`, "", `**Status:** ${f.planSigned ? "Signed off" : "Draft"}  **Revision:** ${f.planRev || 1}`, "", "## Requirements", "R1. The person can see at a glance which parts are done."],
      "Tech Plan": [`# ${f.name} - Tech Plan`, "", "The brief version of the comprehensive plan, for a reviewer.", "", "## What changes", "Three files on the server, two on the page."],
      "Tech Proposals": [`# ${f.name} - Tech Proposals`, "", "## TP1: where the state is worked out", "A. On the server (recommended)  B. On the page", "", "**Decision:** A"],
      "Challenges": [`# ${f.name} - Challenges`, "", "## CH4: a section started twice", "*Take:* the second Start is refused until the first has said hello.", "", "**Status:** Accepted, to apply"],
      "Future Iterations": [`# ${f.name} - Future Iterations`, "", "- A per-project default for which sections a new feature needs.", "- Bitbucket hosts for the merge request."],
      "Lite Brief": [`# ${f.name} - Lite Brief`, "", "**Revision:** 1", "", "## Goal", f.ask, "", "## Acceptance", "- " + f.done],
      "Task Breakdown": [`# ${f.name} - Task Breakdown`, "", `Plan read: revision ${f.bdRead || 1}`, "", "## WU1: the server says it", "- T1 the view gains the field", "- T2 the test checks it"],
      "Task Status": [`# ${f.name} - Task Status`, "", `State: ${f.statusState || "In progress"}`, "", "# Work Unit Board", "| ID | Status |", "| WU1 | Done |"],
      "Review Suggestions": [`# ${f.name} - Review Suggestions`, "", "Status: Open · Decided 1 of 4", "", "## RS01 · Medium · correctness", "A refused Start still writes the branch record."],
    };
    return (P[kind] || [`# ${kind}`]).join("\n");
  }

  const SECTION_OF = {
    "Ticket": "", "Familiarisation": "explore", "Debug Report": "debug",
    "Comprehensive Tech Plan": "plan", "Tech Plan": "plan", "Tech Proposals": "plan", "Challenges": "plan",
    "Future Iterations": "plan", "Lite Brief": "plan", "Task Breakdown": "breakdown", "Task Status": "build",
    "Review Suggestions": "review",
  };

  // sec(key, state, extra): one sections_of() item
  function sec(key, state, x = {}) {
    const s = Object.assign({
      key, label: LABELS[key], state, why: "", missing: "", supplies: "", docs: [], skipped: null, stale: [],
      chain: CHAINS[key].slice(), next: null, suggested: false, canStart: false, running: null, quickOk: false,
      needed: true, lockedWhy: "",
    }, x);
    if (state === "skipped" && !s.skipped) s.skipped = "profile";
    if (state === "skipped") s.needed = false;
    if (x.canStart === undefined) s.canStart = !["blocked", "skipped"].includes(state) && !s.running;
    return s;
  }

  // feature(spec): fills docs into sections, the docList, previews and the defaults
  function feature(spec) {
    const f = Object.assign({
      name: "", title: "", ask: "", done: "", folder: "", updated: 0, project: "C:/work/demo", branch: "", base: "main",
      sections: [], docList: [], notes: [], decide: { open: 0, kinds: [] }, validate: { open: 0 }, gate: null, unitGate: null,
      review: { phase: "", total: 0, decided: 0 }, merge: { state: "", url: "", number: 0, base: "main" }, units: { done: 0, total: 0 },
      tasks: { done: 0, total: 0 }, unitList: [], events: [], sessions: [], live: null, commits: 0, toolbox: true,
      quickOk: false, unitsToAnswer: [],
    }, spec);
    f.folder = f.folder || `C:/Tatty/features/${f.name}`;
    f.branch = f.branch || `feature/${f.name}-${f.title.toLowerCase().split(/\s+/).slice(0, 3).join("-").replace(/[^a-z0-9-]/g, "")}`;
    for (const d of f.docList) {
      d.file = d.file || `${f.name} - ${d.doc}.md`;
      d.section = d.section != null ? d.section : SECTION_OF[d.doc] || "";
      d.preview = preview(d.doc, f);
      d.path = `${f.folder}/${d.file}`;
    }
    for (const s of f.sections) {
      s.docs = f.docList.filter(d => d.section === s.key);
      s.quickOk = f.quickOk;
    }
    f.suggested = (f.sections.find(s => s.suggested) || {}).key || "";
    f.live = f.sessions.find(s => ["starting", "running"].includes(s.status)) || null;
    return f;
  }

  const usage = (k, cost, ctx) => ({ input: k * 1000, output: Math.round(k * 90), cacheRead: k * 14000, cacheWrite: k * 600, context: ctx, cost });

  // 1. Fresh: a ticket and nothing else
  const fresh = feature({
    name: "TAT-0051", title: "Pinned searches on the Jira board", updated: 4 * MIN,
    ask: "Let a person pin a Jira search so the board opens on it.", done: "A pinned search is the board's first view after a restart.",
    quickOk: true,
    docList: [{ doc: "Ticket", updated: 4 * MIN }],
    sections: [
      sec("explore", "todo", { suggested: true }),
      sec("debug", "todo", { optional: true }),
      sec("plan", "todo"),
      sec("breakdown", "blocked", { missing: "Needs a signed-off plan.", supplies: "plan" }),
      sec("build", "blocked", { missing: "Needs a Task Status or a lite brief.", supplies: "plan" }),
      sec("review", "blocked", { missing: "Needs commits on the feature's branch.", supplies: "build" }),
      sec("merge", "blocked", { missing: "Needs the review to be done.", supplies: "review" }),
    ],
    events: [{ ago: 4 * MIN, event: "feature.created", text: "Feature made from the ticket" }],
  });

  // 2. Out of order: Debug and Explore done, Plan under way, Build waiting on the plan
  const outoforder = feature({
    name: "TAT-0047", title: "Worktree pool health checks", updated: 22 * MIN,
    ask: "Find the pool slots whose checkout stopped half way, and offer to mend them.", done: "Validate marks each slot ok, look or broken, with the fix it offers.",
    docList: [
      { doc: "Ticket", updated: 3 * D },
      { doc: "Debug Report", updated: 2 * D + 5 * H },
      { doc: "Familiarisation", updated: 2 * D },
      { doc: "Comprehensive Tech Plan", updated: 22 * MIN, revision: 1 },
      { doc: "Tech Proposals", updated: 40 * MIN },
      { doc: "Challenges", updated: 25 * MIN },
    ],
    notes: [{ name: "Focus Log", group: "Familiarisation", file: ".tt/TAT-0047 - Familiarisation/focus-log.md" }],
    sections: [
      sec("explore", "done", { next: null }),
      sec("debug", "done"),
      sec("plan", "doing", { suggested: true, stages: [
        { stage: "Requirements", status: "Done" }, { stage: "Scope & Constraints", status: "Done" }, { stage: "Approach", status: "In progress" },
        { stage: "Technical Design", status: "" }, { stage: "Whole plan", status: "" }, { stage: "Sign-off", status: "" }] }),
      sec("breakdown", "blocked", { missing: "Needs a signed-off plan.", supplies: "plan" }),
      sec("build", "blocked", { missing: "Needs a Task Status or a lite brief.", supplies: "plan" }),
      sec("review", "blocked", { missing: "Needs commits on the feature's branch.", supplies: "build" }),
      sec("merge", "blocked", { missing: "Needs the review to be done.", supplies: "review" }),
    ],
    decide: { open: 2, kinds: ["challenge"] },
    gate: { label: "Technical Design", skippable: false, why: "Technical Design can't be left out of a plan." },
    sessions: [{ tag: "s-47b", name: "TAT-0047 · Worktree pool health checks : Plan", status: "ended", section: "plan", ago: 18 * MIN, usage: usage(410, 3.82, 61) }],
    events: [
      { ago: 3 * D, event: "feature.created", text: "Feature made from the ticket" },
      { ago: 2 * D + 6 * H, event: "debug.root_cause_confirmed", text: "Root cause confirmed" },
      { ago: 2 * D + 5 * H, event: "debug.report_written", text: "Debug Report written" },
      { ago: 2 * D, event: "explore.documented", text: "Familiarisation written" },
      { ago: 5 * H, event: "plan.requirements_closed", text: "Requirements closed" },
      { ago: 2 * H, event: "plan.scope_closed", text: "Scope & Constraints closed" },
    ],
  });

  // 3. Stale: the plan moved on after the breakdown and the review read it
  const stale = feature({
    name: "TAT-0039", title: "Commit page repo picker", updated: 50 * MIN, planSigned: true, planRev: 3, bdRead: 2,
    ask: "Let the Commit page choose the repo and branch a commit goes to.", done: "A commit lands on the branch the person picked.",
    commits: 7,
    docList: [
      { doc: "Ticket", updated: 9 * D },
      { doc: "Familiarisation", updated: 8 * D },
      { doc: "Comprehensive Tech Plan", updated: 50 * MIN, revision: 3 },
      { doc: "Tech Plan", updated: 50 * MIN },
      { doc: "Tech Proposals", updated: 2 * D },
      { doc: "Challenges", updated: 3 * D },
      { doc: "Future Iterations", updated: 5 * D },
      { doc: "Task Breakdown", updated: 4 * D, revision: 2, stale: "The plan is now on revision 3; this breakdown read revision 2." },
      { doc: "Task Status", updated: 3 * H },
      { doc: "Review Suggestions", updated: 6 * H, stale: "The branch has changed since it was reviewed." },
    ],
    sections: [
      sec("explore", "done"),
      sec("debug", "todo", { optional: true }),
      sec("plan", "done"),
      sec("breakdown", "done", { stale: [{ pair: 1, revision: 3, reason: "The plan is now on revision 3; this breakdown read revision 2.", units: ["WU2", "WU3"] }] }),
      sec("build", "doing", { suggested: true }),
      sec("review", "doing", { chain: CHAINS.review.slice(), next: "tatty:apply-review",
        stale: [{ pair: 2, reason: "The branch has changed since it was reviewed.", units: [] }] }),
      sec("merge", "blocked", { missing: "Needs the review to be done.", supplies: "review" }),
    ],
    review: { phase: "decide", total: 4, decided: 1 },
    units: { done: 3, total: 5 }, tasks: { done: 11, total: 17 },
    unitList: [
      { id: "WU1", outcome: "The server lists the repos and worktrees", status: "Done" },
      { id: "WU2", outcome: "The page picks a repo and branch", status: "Done" },
      { id: "WU3", outcome: "Switching the repo to the branch", status: "Done" },
      { id: "WU4", outcome: "The review's Start panel offers them", status: "In progress" },
      { id: "WU5", outcome: "Tests and the design note", status: "Not started" },
    ],
    unitsToAnswer: ["WU2", "WU3"],
    sessions: [{ tag: "s-39d", name: "TAT-0039 · Commit page repo picker : Build", status: "ended", section: "build", ago: 3 * H, usage: usage(880, 7.4, 72) }],
    events: [
      { ago: 9 * D, event: "feature.created", text: "Feature made from the ticket" },
      { ago: 8 * D, event: "explore.documented", text: "Familiarisation written" },
      { ago: 6 * D, event: "plan.signed_off", text: "Plan signed off" },
      { ago: 4 * D, event: "breakdown.written", text: "Task Breakdown written" },
      { ago: 2 * D, event: "build.unit_validated", text: "WU1 validated" },
      { ago: 1 * D, event: "build.unit_validated", text: "WU2 validated" },
      { ago: 7 * H, event: "build.unit_validated", text: "WU3 validated" },
      { ago: 6 * H, event: "review.done", text: "Branch reviewed: 4 suggestions" },
      { ago: 50 * MIN, event: "plan.revised", text: "Plan revised to revision 3" },
    ],
  });

  // 4. Live, needs you: a Build session at work, decisions waiting, a unit at its gate
  const live = feature({
    name: "TAT-0044", title: "Branch & merge panel status line", updated: 40,
    ask: "Say why Create merge request can't start, and show a running merge session.", done: "The panel names the reason and links the session.",
    statusState: "In progress", commits: 2,
    docList: [
      { doc: "Ticket", updated: 1 * D },
      { doc: "Lite Brief", updated: 5 * H, revision: 1 },
      { doc: "Task Status", updated: 40 },
    ],
    sections: [
      sec("explore", "skipped", { why: "Marked not needed" }),
      sec("debug", "todo", { optional: true }),
      sec("plan", "done", { variant: "lite" }),
      sec("breakdown", "skipped", { why: "Not needed on the lite route" }),
      sec("build", "doing", { chain: ["tt-lite-brief", "tt-execute-lite"], running: { tag: "s-44a", name: "TAT-0044 · Branch & merge panel : Build" }, canStart: false }),
      sec("review", "todo", { suggested: true }),
      sec("merge", "blocked", { missing: "Needs the review to be done.", supplies: "review" }),
    ],
    decide: { open: 3, kinds: ["proposal", "challenge"] },
    unitGate: { unit: "WU1", text: "WU1 is validated: commit it, or go on to WU2 in a new session." },
    units: { done: 1, total: 2 }, tasks: { done: 3, total: 6 },
    unitList: [
      { id: "WU1", outcome: "The panel says why it can't start", status: "Done" },
      { id: "WU2", outcome: "A running merge session is linked", status: "In progress" },
    ],
    sessions: [{ tag: "s-44a", name: "TAT-0044 · Branch & merge panel : Build", status: "running", section: "build", mode: "tool", doing: "Editing: features.js", since: 95, agents: ["tt-coder"], usage: usage(260, 2.15, 38) }],
    events: [
      { ago: 1 * D, event: "feature.created", text: "Feature made from a task" },
      { ago: 5 * H, event: "lite.brief_written", text: "Lite Brief written" },
      { ago: 22 * MIN, event: "build.unit_validated", text: "WU1 validated" },
    ],
  });

  // 5. Merged
  const merged = feature({
    name: "TAT-0031", title: "Short feature names", updated: 2 * D, planSigned: true, planRev: 2, bdRead: 2, statusState: "Complete",
    ask: "Name a feature by an ID, with the title as a subheading.", done: "Documents are named <ID> - <kind>.md.",
    commits: 14,
    docList: [
      { doc: "Ticket", updated: 21 * D },
      { doc: "Familiarisation", updated: 20 * D },
      { doc: "Comprehensive Tech Plan", updated: 15 * D, revision: 2 },
      { doc: "Tech Plan", updated: 15 * D },
      { doc: "Tech Proposals", updated: 16 * D },
      { doc: "Challenges", updated: 16 * D },
      { doc: "Task Breakdown", updated: 14 * D, revision: 2 },
      { doc: "Task Status", updated: 6 * D },
      { doc: "Review Suggestions", updated: 4 * D },
    ],
    sections: [
      sec("explore", "done"), sec("debug", "todo", { optional: true }), sec("plan", "done"), sec("breakdown", "done"),
      sec("build", "done"), sec("review", "done"), sec("merge", "done"),
    ].map(s => Object.assign(s, { canStart: false })),
    review: { phase: "merge", total: 6, decided: 6 },
    merge: { state: "merged", url: "https://gitlab.example/tatty/-/merge_requests/128", number: 128, base: "main" },
    units: { done: 4, total: 4 }, tasks: { done: 15, total: 15 },
    unitList: [1, 2, 3, 4].map(n => ({ id: "WU" + n, outcome: ["IDs from the board prefix", "Titles kept apart", "Branch names from the title", "Old features keep their names"][n - 1], status: "Done" })),
    sessions: [{ tag: "s-31m", name: "TAT-0031 · Short feature names : Merge", status: "ended", section: "merge", ago: 2 * D, usage: usage(120, 0.94, 22) }],
    events: [
      { ago: 21 * D, event: "feature.created", text: "Feature made from a task" },
      { ago: 15 * D, event: "plan.signed_off", text: "Plan signed off" },
      { ago: 6 * D, event: "build.complete", text: "Build complete" },
      { ago: 4 * D, event: "merge.opened", text: "Request !128 opened" },
      { ago: 2 * D, event: "merge.merged", text: "Merged" },
    ],
  });

  // The Features list's others
  const exploring = feature({
    name: "TAT-0052", title: "Diagram summaries on request", updated: 2 * MIN,
    ask: "Write a diagram's summary only when the person asks.", done: "No summary is written until More info is pressed.",
    docList: [{ doc: "Ticket", updated: 1 * H }],
    notes: [{ name: "Focus Log", group: "Familiarisation", file: ".tt/TAT-0052 - Familiarisation/focus-log.md" }],
    sections: [
      sec("explore", "doing", { running: { tag: "s-52e", name: "TAT-0052 · Diagram summaries : Explore" }, canStart: false }),
      sec("debug", "todo", { optional: true }), sec("plan", "todo", { suggested: true }),
      sec("breakdown", "blocked", { missing: "Needs a signed-off plan.", supplies: "plan" }),
      sec("build", "blocked", { missing: "Needs a Task Status or a lite brief.", supplies: "plan" }),
      sec("review", "blocked", { missing: "Needs commits on the feature's branch.", supplies: "build" }),
      sec("merge", "blocked", { missing: "Needs the review to be done.", supplies: "review" }),
    ],
    sessions: [{ tag: "s-52e", name: "TAT-0052 · Diagram summaries : Explore", status: "running", section: "explore", mode: "thinking", doing: "Reading diagram.py", since: 34, agents: [], usage: usage(90, 0.71, 19) }],
  });
  const ready = feature({
    name: "TAT-0049", title: "Hub project keys", updated: 1 * D, planSigned: true, planRev: 1, bdRead: 1,
    ask: "Give each Hub project a short key.", done: "New features number under the key.",
    docList: [
      { doc: "Ticket", updated: 4 * D }, { doc: "Comprehensive Tech Plan", updated: 2 * D, revision: 1 },
      { doc: "Tech Proposals", updated: 2 * D }, { doc: "Task Breakdown", updated: 1 * D, revision: 1 },
    ],
    sections: [
      sec("explore", "skipped", { why: "Marked not needed" }), sec("debug", "todo", { optional: true }), sec("plan", "done"),
      sec("breakdown", "done"), sec("build", "todo", { suggested: true }),
      sec("review", "blocked", { missing: "Needs commits on the feature's branch.", supplies: "build" }),
      sec("merge", "blocked", { missing: "Needs the review to be done.", supplies: "review" }),
    ],
    units: { done: 0, total: 3 }, tasks: { done: 0, total: 9 },
  });
  const inreview = feature({
    name: "TAT-0040", title: "Validate worktrees", updated: 3 * H, planSigned: true, statusState: "Complete", commits: 9,
    ask: "Check every pool slot without changing it.", done: "Each slot is ok, look or broken.",
    docList: [
      { doc: "Ticket", updated: 12 * D }, { doc: "Lite Brief", updated: 10 * D, revision: 1 },
      { doc: "Task Status", updated: 5 * D }, { doc: "Review Suggestions", updated: 2 * D },
    ],
    sections: [
      sec("explore", "skipped", { why: "Marked not needed" }), sec("debug", "todo", { optional: true }), sec("plan", "done"),
      sec("breakdown", "skipped", { why: "Not needed on the lite route" }), sec("build", "done"), sec("review", "done"),
      sec("merge", "doing", { suggested: true }),
    ],
    review: { phase: "merge", total: 3, decided: 3 },
    merge: { state: "opened", url: "https://gitlab.example/tatty/-/merge_requests/131", number: 131, base: "main", open: 2 },
    units: { done: 2, total: 2 }, tasks: { done: 5, total: 5 },
  });

  const scenarios = {
    fresh: { label: "Fresh: a ticket only", f: fresh },
    outoforder: { label: "Out of order: Debug and Explore done, Plan under way", f: outoforder },
    stale: { label: "Stale: the plan moved on after the breakdown", f: stale },
    live: { label: "Live: a session at work, decisions waiting", f: live },
    merged: { label: "Merged", f: merged },
  };

  const features = [live, exploring, outoforder, stale, inreview, ready, fresh, merged];
  const archived = [
    { name: "TAT-0018", title: "Compact chat", updated: 30 * D },
    { name: "TAT-0012", title: "Tray app sleeps when idle", updated: 41 * D },
  ];

  // The Engineering home: the task box, and what is going on across the features
  const home = {
    intake: { placeholder: "Type a task: what it is, and what done looks like", effort: "Medium" },
    tiles: [
      { label: "Features", icon: "features", blurb: "Your features, where each stands, and their documents." },
      { label: "Merge requests", icon: "mrs", blurb: "Open requests that involve you, what needs you, and an assisted review of a colleague's." },
      { label: "Project diagram", icon: "diagram", blurb: "How the code fits together: its groups, classes and the links between them." },
      { label: "Worktrees", icon: "worktrees", blurb: "The project's ready worktrees: which feature holds each, the disk they take, and room to add or free them." },
      { label: "All modes", icon: "modes", blurb: "Switch discipline, or add another." },
    ],
  };

  window.BOARD_DATA = { KEYS, LABELS, CHAINS, scenarios, features, archived, home };
})();
