// The Merge request page (#feature/<name>/merge-request; the server's "the merge request page").
// The feature's merge / pull request as its host has it: an overview (status, who is assigned and what the
// reviewers said, labels, the description), its comment threads and its diff. A comment can be looked into by
// an agent that reads the code (Recommend action): act, rebut or ask, with a reply drafted for the person to
// copy. Ticking "Make this change" on comments and pressing "Make N changes" starts a session that edits the
// code, and the Commit page commits it; the ticked comments' replies are then drafted with "Fixed in <sha>".
// A reply is a draft in a box; Post reply sends what is in the box to the host as the person (through glab or gh),
// and that is the only thing here that writes to it.
//
// Things that need attention pulse and glow; what explains them is a hover card (mrPop). The motion follows the
// shop's Motion switch (TattyWallet.motion(), the `still` class), not the system's reduced-motion setting.

const featureMrHref = name => "#feature/" + encodeURIComponent(name) + "/merge-request";
let mrView = null; // the page being shown: {name, main, ...}; one at a time
let mrSoon = 0;
const MR_OVER_KEY = "tt-mr-overview";

document.addEventListener("tt-event", e => {
  const ev = e.detail;
  if (!mrView || !ev || ev.type !== "mr" || ev.name !== mrView.name || !mrView.main.isConnected) return;
  const view = mrView;
  if (ev.busy && !ev.done) {  // an agent is working: say what it is doing where it is, and touch nothing else
    if (ev.thread && ev.step) { const w = view.main.querySelector(`.mr-thread[data-id="${CSS.escape(ev.thread)}"] .mr-step`); if (w) w.textContent = ev.step; }
    return;
  }
  if (ev.thread) view.local.delete(ev.thread);
  clearTimeout(mrSoon);
  mrSoon = setTimeout(() => { if (view === mrView && view.main.isConnected) view.light(); }, 120);
});

// What a read of the page's data says apart from when it was made, to tell a read that found something new from one that did not.
const mrSig = d => JSON.stringify(d, (k, v) => (k === "fetched" ? undefined : v));

const MR_NEAR = 4; // the comment cards drawn whole; later ones are skipped by the browser while they are off the screen (mr.css, .far)

const MR_STATE_CHIP = { opened: "now", merged: "done", closed: "todo" };
const MR_ACTION = {
  act: { word: "Act on it", icon: "✎", tip: "The comment is right: a change is needed." },
  rebut: { word: "Rebut", icon: "↩", tip: "The code is right or the comment is mistaken: reply with the evidence." },
  ask: { word: "Ask", icon: "?", tip: "It can't be told without the reviewer or you: ask." } };
const MR_REVIEW = { approved: ["Approved", "ok", "✓"], changes: ["Changes requested", "bad", "!"], commented: ["Commented", "idle", "…"], pending: ["Waiting", "idle", "○"] };
const MR_STATUS_MARK = { added: ["A", "add"], deleted: ["D", "del"], renamed: ["R", "ren"], modified: ["M", "mod"] };
const mrWhen = s => (s && Date.parse(s) ? ago(Date.parse(s) / 1000) : "");
const mrMotion = () => !window.TattyWallet || TattyWallet.motion();
const mrOpen = t => !t.resolved && t.resolvable !== false;

// ---- small parts
function mrHue(name) { let h = 7; for (const c of String(name || "?")) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }

// A round badge with someone's initials, in a colour of their own.
function mrAvatar(name, size) {
  const parts = String(name || "?").split(/[\s._-]+/).filter(Boolean);
  const a = el("span", { class: "mr-av" + (size ? " " + size : ""), "aria-hidden": "true" }, ((parts[0] || "?")[0] + (parts[1] ? parts[1][0] : "")).toUpperCase());
  a.style.setProperty("--h", String(mrHue(name)));
  return a;
}
const mrWho = (name, extra) => el("span", { class: "mr-who" }, mrAvatar(name), el("span", {}, name || "someone"), extra || "");

// Count a number up from zero (once, when it first shows), or just set it when the motion is off.
function mrCount(node, n) {
  node.textContent = String(n);
  if (!mrMotion() || n < 2) return;
  const t0 = performance.now(), ms = 650;
  const step = now => {
    if (!node.isConnected) return;
    const k = Math.min(1, (now - t0) / ms);
    node.textContent = String(Math.round(n * (1 - Math.pow(1 - k, 3))));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---- hover cards: what explains a pill or a chip, beside it, closing when the pointer leaves
let mrPopEl = null, mrPopFor = null, mrPopOpen = 0, mrPopClose = 0;
function mrPopHide() {
  clearTimeout(mrPopOpen); clearTimeout(mrPopClose);
  if (mrPopEl) mrPopEl.remove();
  mrPopEl = mrPopFor = null;
}
document.addEventListener("keydown", e => { if (e.key === "Escape") mrPopHide(); });
window.addEventListener("scroll", () => mrPopHide(), true);

// build() returns the card's content (nodes), or nothing to show no card.
function mrPop(node, build) {
  const show = () => {
    const body = build();
    if (!body || !node.isConnected) return;
    mrPopHide();
    mrPopFor = node;
    const card = el("div", { class: "peek card mr-pop", role: "tooltip" }, body);
    card.addEventListener("pointerenter", () => clearTimeout(mrPopClose));
    card.addEventListener("pointerleave", () => { mrPopClose = setTimeout(mrPopHide, 150); });
    document.body.append(card);
    mrPopEl = card;
    if (typeof place === "function") place(card, node); // ids.js: beside it, never off the page
  };
  node.classList.add("mr-hasPop");
  node.addEventListener("pointerenter", () => { clearTimeout(mrPopClose); if (mrPopFor === node) return; clearTimeout(mrPopOpen); mrPopOpen = setTimeout(show, 200); });
  node.addEventListener("pointerleave", () => { clearTimeout(mrPopOpen); mrPopClose = setTimeout(mrPopHide, 150); });
  node.addEventListener("focus", () => { clearTimeout(mrPopOpen); mrPopOpen = setTimeout(show, 0); });
  node.addEventListener("blur", () => mrPopHide());
  return node;
}
const mrTip = (node, text) => mrPop(node, () => el("div", { class: "mr-tip" }, text));

// ---- text a model wrote, laid out: `backticked` names and names that look like code (a path, Foo.Bar, FooBar,
// fooBar, foo(), foo_bar, FOO_BAR) become code pills, **bold** stays bold. Built as nodes, never as markup.
const MR_IDENT = new RegExp([
  "(\\b(?:[\\w.-]+/)+[\\w.-]+\\.[A-Za-z]{1,6}\\b)",               // a path with a folder: src/a/b.cs
  "(\\b[A-Za-z_]\\w*(?:\\.[A-Za-z_]\\w*)+(?:\\(\\))?)",          // Foo.Bar, Foo.Bar()
  "(\\b[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)+\\b)",                   // FooBar
  "(\\b[a-z]+(?:[A-Z][a-z0-9]*)+\\b)",                           // fooBar
  "(\\b[A-Za-z_]\\w*\\(\\))",                                    // foo()
  "(\\b[a-z0-9]+(?:_[a-z0-9]+)+\\b)",                            // foo_bar
  "(\\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\\b)"].join("|"), "g");      // FOO_BAR
const MR_PLAIN = /^(e\.g|i\.e|etc|vs|a\.m|p\.m)\.?$/i;
function mrIdents(text) {
  const out = [];
  let at = 0, m;
  MR_IDENT.lastIndex = 0;
  while ((m = MR_IDENT.exec(text))) {
    const tok = m[0];
    const dotted = m[2] && !m[1];
    const plain = MR_PLAIN.test(tok) || (dotted && !/[A-Z(]/.test(tok) && !tok.split(".").some(x => x.length >= 4));
    if (plain) continue;
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push(el("code", { class: "mr-code ident" }, tok));
    at = m.index + tok.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
function mrInline(text) {
  const out = [];
  for (const part of String(text || "").split(/(`[^`\n]+`)/)) {
    if (part.length > 2 && part[0] === "`" && part.endsWith("`")) { out.push(el("code", { class: "mr-code" }, part.slice(1, -1))); continue; }
    for (const seg of part.split(/(\*\*[^*\n]+\*\*)/)) {
      if (seg.length > 4 && seg.startsWith("**") && seg.endsWith("**")) out.push(el("strong", {}, ...mrIdents(seg.slice(2, -2))));
      else out.push(...mrIdents(seg));
    }
  }
  return out;
}
// Plain paragraphs and "- " bullets (a recommendation made before it came as points and steps).
function mrParas(text) {
  const lines = String(text || "").split("\n").map(l => l.trim()).filter(Boolean);
  if (lines.length > 1 && lines.every(l => /^([-*]|\d+\.)\s+/.test(l))) return el("ul", { class: "mr-points" }, lines.map(l => el("li", {}, ...mrInline(l.replace(/^([-*]|\d+\.)\s+/, "")))));
  return el("div", { class: "mr-paras" }, lines.map(l => el("p", {}, ...mrInline(l))));
}
function mrFilePill(path) {
  const i = path.lastIndexOf("/");
  return mrPop(el("span", { class: "mr-fp" }, el("i", { "aria-hidden": "true" }, "▤"), i >= 0 ? el("span", { class: "mr-fp-dir" }, path.slice(0, i + 1)) : "", el("strong", {}, path.slice(i + 1))),
    () => el("code", {}, path));
}

// ---- parts both the feature's page and the Merge requests page draw

// ---- the status pills: what needs attention is bright and pulses; what is fine is calm
const mrSignal = (cls, icon, label, state, build) => {
  const b = el("button", { type: "button", class: "mr-sig " + cls + " " + state }, el("span", { class: "mr-sig-ic", "aria-hidden": "true" }, icon), el("span", { class: "mr-sig-label" }, label));
  return build ? mrPop(b, build) : b;
};
const mrSignals = (mr, counted) => {
  const out = [];
  const open = mr.threads.filter(mrOpen);
  const num = el("b", {}, "");
  const comments = mrSignal("comments", "✎", "", open.length ? "warn" : "ok", () => open.length ? el("div", {}, el("strong", {}, `${open.length} comment${open.length === 1 ? "" : "s"} waiting`),
    el("ul", { class: "mr-poplist" }, open.slice(0, 6).map(t => el("li", {}, el("code", {}, t.path ? `${t.path.split("/").pop()}${t.line ? ":" + t.line : ""}` : "general"), " ", (t.notes[0].body || "").split("\n")[0].slice(0, 80))),
      open.length > 6 ? el("li", { class: "dim" }, `and ${open.length - 6} more`) : "")) : el("div", {}, "Every comment is resolved."));
  comments.querySelector(".mr-sig-label").replaceChildren(num, ` open comment${open.length === 1 ? "" : "s"}`);
  if (!counted) mrCount(num, open.length); else num.textContent = String(open.length);
  out.push(comments);
  const checks = mr.checks || [];
  const pipe = (mr.pipeline || {}).status;
  if (checks.length || pipe) {
    const failed = checks.filter(c => c.status === "failed"), running = checks.filter(c => c.status === "running");
    const state = pipe === "failed" || failed.length ? "bad" : pipe === "running" || running.length ? "run" : "ok";
    const label = failed.length ? `${failed.length} of ${checks.length} checks failed` : state === "bad" ? "Checks failed" : state === "run" ? (running.length ? `${running.length} check${running.length === 1 ? "" : "s"} running` : "Checks running") : "Checks passed";
    out.push(mrSignal("checks", state === "ok" ? "✓" : state === "bad" ? "✕" : "◔", label, state, () => checks.length ? el("div", {}, el("strong", {}, label),
      el("ul", { class: "mr-poplist mr-jobs" }, checks.slice(0, 14).map(c => el("li", { class: "job " + c.status }, el("span", { class: "dot" }), c.url ? el("a", { href: c.url, target: "_blank", rel: "noopener" }, c.name) : el("span", {}, c.name),
        el("span", { class: "dim small" }, c.note ? ` ${c.note}` : ""))), checks.length > 14 ? el("li", { class: "dim" }, `and ${checks.length - 14} more`) : "")) :
      el("div", {}, label, mr.pipeline && mr.pipeline.url ? [" ", el("a", { href: mr.pipeline.url, target: "_blank", rel: "noopener" }, "open the pipeline")] : "")));
  }
  const mg = mr.mergeable || {};
  if (mg.status) {
    const word = { ok: "Ready to merge", conflicts: "Merge conflicts", blocked: "Can't merge yet", checking: "Checking" }[mg.status] || "Unknown";
    out.push(mrSignal("merge", mg.status === "ok" ? "⇢" : mg.status === "conflicts" ? "⚠" : "⏸", word, mg.status === "ok" ? "ok" : mg.status === "conflicts" ? "bad" : mg.status === "blocked" ? "warn" : "idle",
      () => el("div", {}, el("strong", {}, word), (mg.reasons || []).length ? el("ul", { class: "mr-poplist" }, mg.reasons.map(r => el("li", {}, r))) : el("p", { class: "dim small" }, mg.status === "ok" ? "Nothing stands in its way." : "The host hasn't said why."))));
  }
  const ap = mr.approvals || { have: 0, need: 0 };
  const approvers = (mr.reviewers || []).filter(r => r.state === "approved");
  if (ap.need || approvers.length) {
    const done = ap.need ? ap.have >= ap.need : approvers.length > 0;
    out.push(mrSignal("approvals", done ? "✓" : "◐", ap.need ? `${ap.have} of ${ap.need} approvals` : `${approvers.length} approved`, done ? "ok" : "warn",
      () => el("div", {}, el("strong", {}, ap.need ? `${ap.have} of ${ap.need} approvals` : "Approved by"), approvers.length ? el("ul", { class: "mr-poplist" }, approvers.map(r => el("li", {}, mrWho(r.name)))) : el("p", { class: "dim small" }, "Nobody has approved yet."))));
  }
  const rv = mr.reviewers || [];
  if (rv.length) {
    const changes = rv.filter(r => r.state === "changes"), waiting = rv.filter(r => r.state === "pending");
    const state = changes.length ? "bad" : waiting.length ? "idle" : "ok";
    const label = changes.length ? `${changes.length} asked for changes` : waiting.length ? `${waiting.length} reviewer${waiting.length === 1 ? "" : "s"} waiting` : "Reviewed";
    out.push(mrSignal("reviewers", changes.length ? "!" : waiting.length ? "○" : "✓", label, state, () => mrReviewerList(rv)));
  }
  return out;
};

const mrReviewerList = rv => el("div", {}, el("strong", {}, "Reviewers"), el("ul", { class: "mr-poplist" }, rv.map(r => {
  const [word, cls, icon] = MR_REVIEW[r.state] || MR_REVIEW.pending;
  return el("li", {}, mrWho(r.name), el("span", { class: "mr-rv " + cls }, el("i", {}, icon), " " + word + (r.at ? " · " + mrWhen(r.at) : "")));
})));

const mrReviewerChips = rv => rv.length ? rv.map(r => {
  const [word, cls, icon] = MR_REVIEW[r.state] || MR_REVIEW.pending;
  const chip = el("span", { class: "mr-person " + cls }, mrAvatar(r.name), el("span", { class: "mr-pn" }, r.name), el("span", { class: "mr-badge", "aria-label": word }, icon));
  return mrPop(chip, () => el("div", {}, mrWho(r.name), el("div", { class: "mr-rv " + cls }, el("i", {}, icon), " " + word + (r.at ? " · " + mrWhen(r.at) : ""))));
}) : [el("span", { class: "dim small" }, "none asked")];

// ---- the overview: a panel above every tab (folds away), and the tab with the rest
const mrPeopleBlock = mr => el("div", { class: "mr-people" },
  el("div", { class: "mr-prow" }, el("span", { class: "mr-plabel" }, "Author"), mrWho(mr.author)),
  el("div", { class: "mr-prow" }, el("span", { class: "mr-plabel" }, "Assigned"), (mr.assignees || []).length ? el("span", { class: "mr-chips" }, mr.assignees.map(n => mrWho(n))) : el("span", { class: "dim small" }, "nobody")),
  el("div", { class: "mr-prow" }, el("span", { class: "mr-plabel" }, "Reviewers"), el("span", { class: "mr-chips" }, mrReviewerChips(mr.reviewers || []))),
  (mr.labels || []).length ? el("div", { class: "mr-prow" }, el("span", { class: "mr-plabel" }, "Labels"), el("span", { class: "mr-chips" }, mr.labels.map(l => {
    const c = el("span", { class: "mr-label" }, l); c.style.setProperty("--h", String(mrHue(l))); return c; }))) : "",
  mr.milestone ? el("div", { class: "mr-prow" }, el("span", { class: "mr-plabel" }, "Milestone"), el("span", {}, "◎ " + mr.milestone)) : "");

const mrFolders = mr => {
  const by = new Map();
  for (const file of mr.files) { const k = file.path.includes("/") ? file.path.slice(0, file.path.indexOf("/")) : "(top)"; const v = by.get(k) || { add: 0, del: 0, n: 0 }; v.add += file.add; v.del += file.del; v.n++; by.set(k, v); }
  const rows = [...by.entries()].sort((a, b) => (b[1].add + b[1].del) - (a[1].add + a[1].del)).slice(0, 12);
  const top = Math.max(1, ...rows.map(r => r[1].add + r[1].del));
  return el("div", { class: "mr-folders" }, rows.map(([k, v]) => {
    const bar = el("span", { class: "mr-bar-fill" }); bar.style.setProperty("--w", String(Math.max(3, Math.round(100 * (v.add + v.del) / top))));
    const split = el("i", { class: "mr-split" }); split.style.setProperty("--add", String(v.add + v.del ? Math.round(100 * v.add / (v.add + v.del)) : 0));
    bar.append(split);
    return el("div", { class: "mr-folder" }, el("code", {}, k), bar, el("span", { class: "dim small" }, `${v.n} file${v.n === 1 ? "" : "s"} · +${v.add} −${v.del}`));
  }));
};

const mrOverviewTab = mr => {
  const talk = new Map();
  for (const t of mr.threads) for (const n of t.notes) talk.set(n.author || "someone", (talk.get(n.author || "someone") || 0) + 1);
  return el("div", { class: "mr-grid" },
    el("div", { class: "card mr-fulldesc" }, el("h4", {}, "Description"), mr.description ? mdNode(mr.description) : el("p", { class: "dim" }, "No description.")),
    el("div", { class: "mr-side" },
      el("div", { class: "card" }, el("h4", {}, "Details"), el("dl", { class: "mr-dl" },
        el("dt", {}, "Branch"), el("dd", {}, el("code", {}, mr.source || "?"), " → ", el("code", {}, mr.target || "?")),
        el("dt", {}, "Created"), el("dd", {}, mrWhen(mr.created) || "—"), el("dt", {}, "Updated"), el("dd", {}, mrWhen(mr.updated) || "—"),
        el("dt", {}, "Changes"), el("dd", {}, `${mr.stats ? mr.stats.files : mr.files.length} files · +${mr.stats ? mr.stats.add : 0} −${mr.stats ? mr.stats.del : 0}` + (mr.commits ? ` · ${mr.commits} commit${mr.commits === 1 ? "" : "s"}` : "")),
        mr.sha ? [el("dt", {}, "Head"), el("dd", {}, el("code", {}, mr.sha.slice(0, 10)))] : "")),
      talk.size ? el("div", { class: "card" }, el("h4", {}, "In the conversation"), el("div", { class: "mr-chips" }, [...talk.entries()].sort((a, b) => b[1] - a[1]).map(([n, c]) => mrWho(n, el("span", { class: "chip route" }, String(c)))))) : "",
      mr.files.length ? el("div", { class: "card" }, el("h4", {}, "Where the change is"), mrFolders(mr)) : ""));
};
// A comment thread's head (where it is, resolved, outdated, how many comments) and its notes: shared by both pages.
// where(t) is called when the place is pressed.
const mrThreadHead = (t, where) => {
  const at = t.path ? `${t.path}${t.line ? ":" + t.line : ""}` : "";
  return el("div", { class: "mr-thread-head" },
    t.notes[0] ? mrAvatar(t.notes[0].author) : "",
    at ? mrPop(el("button", { type: "button", class: "mr-where", onclick: () => where && where(t) }, at),
      () => el("div", {}, el("code", {}, t.path), el("p", { class: "small dim" }, `Line ${t.line || "?"}. Click to see the file's diff.` + (t.outdated ? " The code has changed since this comment was made." : "")))) : el("span", { class: "chip route" }, "general"),
    t.resolved ? el("span", { class: "chip done" }, "resolved") : "",
    t.outdated ? mrTip(el("span", { class: "chip todo" }, "outdated"), "The code under this comment has changed since it was made, so the line may have moved.") : "",
    el("span", { class: "dim small" }, `${t.notes.length} comment${t.notes.length === 1 ? "" : "s"}`),
    t.url ? el("a", { class: "small mr-host", href: t.url, target: "_blank", rel: "noopener" }, "on the host ↗") : "");
};
const mrNotes = t => t.notes.map(n => el("div", { class: "mr-note" },
  el("div", { class: "mr-note-head" }, mrAvatar(n.author, "sm"), el("strong", { class: "mr-author" }, n.author || "someone"), el("span", { class: "dim small" }, mrWhen(n.created))), mdNode(n.body || "")));
// Whatever scrolls the page: the nearest scrolling ancestor, else the document.
function mrScroller(node) {
  for (let n = node.parentElement; n && n !== document.body; n = n.parentElement) {
    const o = getComputedStyle(n).overflowY;
    if ((o === "auto" || o === "scroll") && n.scrollHeight > n.clientHeight) return n;
  }
  return document.scrollingElement || document.documentElement;
}

// Replace a card with its new drawing without moving what the person is looking at: the first card or heading still
// in view is the anchor, and the page is scrolled by however far it was pushed (an answer arriving in a card above
// it makes that card taller). If the anchor is the card itself, the new card takes its place as the anchor.
function mrReplaceKeepingView(root, old, nu) {
  const sc = mrScroller(root);
  const docWide = sc === document.scrollingElement || sc === document.documentElement || sc === document.body;
  const line = docWide ? 56 : sc.getBoundingClientRect().top + 4; // (under the app's own header)
  let anchor = [...root.querySelectorAll(".mr-thread, .mr-group > h4")].find(c => c.getBoundingClientRect().bottom > line + 24) || null;
  const before = anchor ? anchor.getBoundingClientRect().top : 0;
  old.replaceWith(nu);
  if (anchor === old) anchor = nu;
  if (!anchor) return;
  const d = anchor.getBoundingClientRect().top - before;
  if (Math.abs(d) < 0.5) return;
  if (docWide) window.scrollBy({ top: d, behavior: "instant" }); else sc.scrollTop += d;
}

async function mrPage(f, main) {
  const enc = encodeURIComponent;
  const view = mrView = { name: f.name, main, data: null, tab: "overview", all: false, file: "", pending: false, said: "", prevOpen: null, ticked: 0,
    counted: false, over: localStorage.getItem(MR_OVER_KEY) !== "closed", more: false, cheer: false,
    local: new Set(), entered: new Set(), stale: new Set(), queue: Promise.resolve() };
  const root = el("div", { class: "mr-page" });
  const skeleton = () => el("div", { class: "mr-skel-wrap" }, [0, 1, 2].map(i => el("div", { class: "card mr-skel" }, el("span", {}), el("span", {}), el("span", {}))));
  main.replaceChildren(root);
  root.replaceChildren(spinnerWait("Opening merge request", "md"), skeleton());

  const busyNow = () => new Set([...(view.data ? view.data.busy : []), ...view.local]);
  // what Tatty keeps about one comment (a thread nobody has touched has none yet)
  const tstate = tid => { const m = view.data.state; return m[tid] || (m[tid] = { recommendation: null, selected: false, draft: { text: "", edited: false, commit: "" }, result: null }); };

  const overviewPanel = mr => {
    const rv = mr.reviewers || [];
    const brief = [`${rv.length} reviewer${rv.length === 1 ? "" : "s"}`, (mr.assignees || []).length ? `${mr.assignees.length} assigned` : "", (mr.labels || []).length ? `${mr.labels.length} label${mr.labels.length === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ");
    const head = el("button", { type: "button", class: "mr-over-head", id: "mr-over-toggle", "aria-expanded": String(view.over) },
      el("span", { class: "mr-chev", "aria-hidden": "true" }, "▸"), el("strong", {}, "Overview"), el("span", { class: "dim small" }, view.over ? "" : brief));
    head.addEventListener("click", () => { view.over = !view.over; localStorage.setItem(MR_OVER_KEY, view.over ? "open" : "closed"); redrawOver(); });
    const desc = el("div", { class: "mr-desc" + (view.more ? " more" : "") }, mr.description ? mdNode(mr.description) : el("p", { class: "dim" }, "No description."));
    const body = view.over ? el("div", { class: "mr-over-body" }, el("div", { class: "mr-over-desc" }, desc,
      mr.description && mr.description.length > 280 ? el("button", { type: "button", class: "linkish", id: "mr-more", onclick: () => { view.more = !view.more; redrawOver(); } }, view.more ? "Show less" : "Read more") : ""),
      mrPeopleBlock(mr)) : "";
    return el("section", { class: "mr-over card" + (view.over ? " open" : ""), id: "mr-over" }, head, body);
  };

  // the panel alone: folding it or reading more never draws the hero, the pills or the comments again
  const redrawOver = () => {
    const old = root.querySelector("#mr-over");
    if (!old || !view.data || !view.data.mr) return draw();
    mrPopHide();
    const nu = overviewPanel(view.data.mr);
    old.replaceWith(nu);
  };

  // ---- one comment thread
  const threadCard = (t, i, enter) => {
    const st = tstate(t.id);
    const rec = st.recommendation || {};
    const draft = st.draft || { text: "", edited: false, commit: "" };
    const working = busyNow().has(t.id);
    const stale = rec.action && rec.seen != null && rec.seen < t.notes.length;
    const head = mrThreadHead(t, () => { view.tab = "diff"; view.file = t.path; drawBody(); });
    const notes = mrNotes(t);
    // Recommend action: the button turns to a spinner at once; the agent's steps appear as one line that changes in place
    const recommend = el("button", { type: "button", class: (rec.action ? "" : "primary") + (working ? " busy" : ""), id: "mr-recommend", disabled: working },
      working ? [spinnerMark("mr-spin"), " Working…"] : rec.action ? "Look again" : "Recommend action");
    recommend.addEventListener("click", () => {
      view.local.add(t.id);
      paintThread(t.id);  // working, now: no waiting on the server to say so
      view.queue = view.queue.then(async () => {
        try { await api("/api/mr/recommend", { name: f.name, thread: t.id }); }
        catch (e) { view.local.delete(t.id); alert(e.message || e); }
        await view.light();
        view.local.delete(t.id);
        if (!busyNow().has(t.id)) paintThread(t.id);
      });
    });
    const stop = working ? el("button", { type: "button", onclick: () => api("/api/mr/cancel", { name: f.name, thread: t.id }) }, "Stop") : "";
    const staleChip = stale ? mrTip(el("span", { class: "chip todo" }, "new replies since"), "There are comments on this thread since the recommendation was made: look again.") : "";
    const meta = rec.action ? MR_ACTION[rec.action] : null;
    const sec = (label, node) => node ? el("div", { class: "mr-sec" }, el("div", { class: "mr-sec-label" }, label), node) : "";
    const points = (rec.points && rec.points.length) ? el("ul", { class: "mr-points" }, rec.points.map(x => el("li", {}, ...mrInline(x)))) : rec.reasoning ? mrParas(rec.reasoning) : null;
    const ch = rec.change || {};
    const steps = (ch.steps && ch.steps.length) ? el("ol", { class: "mr-steps" }, ch.steps.map(x => el("li", {}, ...mrInline(x)))) : ch.description ? mrParas(ch.description) : null;
    const files = (ch.files && ch.files.length) ? el("div", { class: "mr-fp-list" }, ch.files.map(mrFilePill)) : null;
    const recCard = meta ? el("div", { class: "mr-rec " + rec.action },
      el("div", { class: "mr-rec-head" }, mrTip(el("span", { class: "mr-action " + rec.action }, el("i", {}, meta.icon), " " + meta.word), meta.tip), el("strong", { class: "mr-summary" }, ...mrInline(rec.summary || "")), staleChip),
      sec("Why", points), sec(rec.action === "act" ? "The change" : "What to do", steps), sec("Files", files)) : "";
    const failed = rec.error ? el("p", { class: "st missing mr-error" }, rec.error) : "";
    // Make this change: the switch moves and the page answers at once (the card's ring, the bar's count, the reply drafted
    // from the recommendation); the server is told behind it, and only a wait for the agent shows a spinner
    const tick = el("input", { type: "checkbox", id: "mr-tick", "aria-label": "Make this change" });
    tick.checked = !!st.selected;
    const spin = (() => { const m = spinnerMark("mr-spin mr-tick-spin"); m.hidden = true; return m; })();
    const reply = el("textarea", { class: "mr-draft", rows: 3, "aria-label": "Draft reply", spellcheck: "true", placeholder: "A reply to this comment, for you to post on the host" });
    reply.value = draft.text || "";
    const card = el("div", { class: ["card", "mr-thread", i >= MR_NEAR ? "far" : "", enter ? "enter" : "", t.resolved ? "resolved" : "", t.outdated ? "outdated" : "", working ? "working" : "", st.selected ? "chosen" : "",
      !t.resolved && t.resolvable !== false && (!rec.action || stale) ? "needs" : "", rec.action === "act" && !st.selected && !t.resolved ? "ready" : ""].filter(Boolean).join(" "), "data-id": t.id });
    tick.addEventListener("change", () => {
      const on = tick.checked, s = tstate(t.id), r = s.recommendation || {};
      s.selected = on;
      card.classList.toggle("chosen", on);
      card.classList.toggle("ready", !on && r.action === "act" && !t.resolved);
      if (on && r.draftReply && !s.draft.text && !s.draft.edited) { s.draft.text = r.draftReply; reply.value = r.draftReply; }
      updateBar();
      const waits = on && !r.action;  // nobody has looked into it yet: the agent has to
      if (waits) { view.local.add(t.id); paintThread(t.id); } else spin.hidden = false;
      view.queue = view.queue.then(async () => {
        try { await api("/api/mr/select", { name: f.name, thread: t.id, on }); }
        catch (e) { s.selected = !on; view.local.delete(t.id); alert(e.message || e); }
        spin.hidden = true;
        await view.light();
        if (waits && !busyNow().has(t.id)) { view.local.delete(t.id); paintThread(t.id); }
        updateBar();
      });
    });
    const result = st.result && st.result.status ? mrTip(el("span", { class: "chip " + (st.result.status === "applied" ? "done" : st.result.status === "blocked" ? "bad" : "todo") }, st.result.status), st.result.text || st.result.status) : "";
    let saving = 0;
    reply.addEventListener("input", () => {
      const s = tstate(t.id); s.draft.text = reply.value; s.draft.edited = true;  // (kept here too, so a repaint doesn't lose it)
      clearTimeout(saving); saving = setTimeout(() => api("/api/mr/draft", { name: f.name, thread: t.id, text: reply.value }).catch(() => {}), 500);
    });
    reply.addEventListener("blur", () => { if (view.stale.delete(t.id)) paintThread(t.id); });
    const copy = el("button", { type: "button", onclick: async () => { try { await navigator.clipboard.writeText(reply.value); copy.textContent = "Copied"; setTimeout(() => { copy.textContent = "Copy reply"; }, 1500); } catch { reply.select(); } } }, "Copy reply");
    // Post reply: what is in the box goes to the host as the person; it waits behind a spinner, and a refusal says why and keeps the text
    let posting = false;
    const postErr = el("p", { class: "st missing mr-error", id: "mr-post-error", hidden: true });
    const post = el("button", { type: "button", class: "primary", id: "mr-post", disabled: !(draft.text || "").trim() }, "Post reply");
    reply.addEventListener("input", () => { post.disabled = posting || !reply.value.trim(); });
    post.addEventListener("click", async () => {
      const text = reply.value.trim();
      if (!text || posting) return;
      posting = true; post.disabled = true; reply.disabled = true; postErr.hidden = true;
      post.replaceChildren(spinnerMark("mr-spin"), " Posting…");
      try {
        const r = await api("/api/mr/reply", { name: f.name, thread: t.id, text });
        const at = view.data.mr.threads.findIndex(x => x.id === t.id);
        if (at >= 0 && r.thread) view.data.mr.threads[at] = r.thread;
        if (r.draft) tstate(t.id).draft = r.draft;
        view.data.mr.fetched = Date.now() / 1000;
        paintThread(t.id);  // the reply is in the thread now, and the box is empty
      } catch (e) {
        posting = false; reply.disabled = false; post.textContent = "Post reply"; post.disabled = !reply.value.trim();
        postErr.textContent = String(e.message || e); postErr.hidden = false;
      }
    });
    card.append(head, ...notes,
      el("div", { class: "mr-actions" }, recommend, stop, el("label", { class: "mr-switch" }, tick, el("span", { class: "mr-knob", "aria-hidden": "true" }), el("span", {}, "Make this change"), spin), result,
        working ? el("span", { class: "dim small mr-step" }, (view.data.step && view.data.step[t.id]) || "Starting…") : ""),
      failed, recCard,
      el("div", { class: "mr-reply" }, el("div", { class: "dim small mr-reply-label" }, "Your reply: sent only when you press Post reply",
        draft.commit ? mrTip(el("span", { class: "chip done" }, `committed as ${draft.commit}`), "The change was committed here: the draft says so.") : "",
        draft.posted ? mrTip(el("span", { class: "chip done" }, "posted " + ago(draft.posted)), "Your reply was posted to the merge request: it is in the thread above.") : ""),
        reply, postErr, el("div", { class: "start-actions" }, post, copy)));
    card.style.setProperty("--i", String(Math.min(i, 12)));
    card.dataset.pos = String(i);
    return card;
  };

  // Redraw one card in place (never the page): where an agent finishes, a tick lands, a draft is committed.
  function paintThread(tid) {
    const old = root.querySelector(`.mr-thread[data-id="${CSS.escape(tid)}"]`);
    const t = view.data && view.data.mr && view.data.mr.threads.find(x => x.id === tid);
    if (!old || !t) return;
    if (old.contains(document.activeElement) && document.activeElement.classList.contains("mr-draft")) { view.stale.add(tid); return; }  // not under someone typing
    mrReplaceKeepingView(root, old, threadCard(t, Number(old.dataset.pos) || 0, false));
  }
  function updateBar() {
    const old = root.querySelector(".mr-bar");
    if (old) old.replaceWith(changeBar());
  }

  // ---- the tabs
  const discussion = () => {
    const mr = view.data.mr;
    const real = mr.threads.filter(t => !t.resolved || view.all);
    const groups = new Map();
    for (const t of real) { const k = t.path || ""; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
    const keys = [...groups.keys()].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
    const open = mr.threads.filter(mrOpen).length, resolved = mr.threads.filter(t => t.resolved).length;
    const toggle = el("label", { class: "small" }, el("input", { type: "checkbox", id: "mr-all" }), ` Show the ${resolved} resolved`);
    toggle.querySelector("input").checked = view.all;
    toggle.querySelector("input").addEventListener("change", e => { view.all = e.target.checked; drawBody(); });
    let n = 0;
    return el("div", {}, view.cheer ? el("div", { class: "mr-cheer", id: "mr-cheer" }, el("span", {}, "✓"), " Every comment is resolved. Nicely done.") : "",
      el("div", { class: "mr-bar-top" }, el("strong", {}, `${open} open comment${open === 1 ? "" : "s"}`), resolved ? toggle : ""),
      keys.length ? keys.map(k => el("section", { class: "mr-group" }, el("h4", {}, k || "General comments"), groups.get(k).map(t => { const enter = !view.entered.has(t.id); view.entered.add(t.id); return threadCard(t, n++, enter); })))
        : el("p", { class: "dim pad" }, mr.threads.length ? "Every comment is resolved." : "No comments yet."));
  };

  const diffTab = () => {
    const mr = view.data.mr;
    const counts = {};
    for (const t of mr.threads) if (t.path) counts[t.path] = (counts[t.path] || 0) + 1;
    const pane = el("div", { class: "mr-diff-pane" }, el("p", { class: "dim small" }, mr.files.length ? "Choose a file." : "No changed files."));
    const list = el("div", { class: "mr-files" }, mr.files.map(file => {
      const [mark, kind] = MR_STATUS_MARK[file.status] || MR_STATUS_MARK.modified;
      const fill = el("i", { class: "mr-split" }); fill.style.setProperty("--add", String(file.add + file.del ? Math.round(100 * file.add / (file.add + file.del)) : 0));
      const b = el("button", { type: "button", class: "mr-file" + (view.file === file.path ? " open" : ""), "data-path": file.path },
        el("span", { class: "mr-mark " + kind }, mark), el("span", { class: "mr-fname" }, file.path.split("/").pop()), el("span", { class: "dim small mr-fdir" }, file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/")) : ""),
        el("span", { class: "mr-fcount" }, el("span", { class: "add" }, "+" + file.add), el("span", { class: "del" }, "−" + file.del), el("span", { class: "mr-minibar" }, fill),
          counts[file.path] ? el("span", { class: "chip now" }, String(counts[file.path])) : ""));
      mrPop(b, () => el("div", {}, el("code", {}, file.path), el("p", { class: "small dim" }, `${file.status || "modified"} · +${file.add} −${file.del}` + (counts[file.path] ? ` · ${counts[file.path]} comment${counts[file.path] === 1 ? "" : "s"}` : ""))));
      b.addEventListener("click", () => { view.file = file.path; for (const o of list.children) o.classList.toggle("open", o === b); showFile(file.path); });
      return b;
    }));
    const showFile = async path => {
      pane.replaceChildren(el("p", { class: "dim small" }, "Reading the diff…"));
      let d;
      try { d = await api("/api/mr/diff?name=" + enc(f.name) + "&path=" + enc(path)); } catch (e) { pane.replaceChildren(el("p", { class: "st missing" }, String(e.message || e))); return; }
      const here = mr.threads.filter(t => t.path === path);
      pane.replaceChildren(el("div", { class: "cd-head" }, el("code", { class: "mono" }, path)),
        d.binary ? el("p", { class: "dim" }, "A binary file: no text to show.") : d.hunks.length ? el("div", { class: "diff-scroll" }, diffTable(d.hunks)) : el("p", { class: "dim" }, "No lines changed."),
        d.cut ? el("p", { class: "diff-note" }, "Only the first part of this file's change is shown.") : "",
        here.length ? el("div", { class: "mr-onfile" }, el("h4", {}, `${here.length} comment${here.length === 1 ? "" : "s"} on this file`), here.map(t => el("div", { class: "mr-onfile-row" },
          el("span", { class: "chip route" }, t.line ? "line " + t.line : "file"), el("span", {}, (t.notes[0].body || "").split("\n")[0].slice(0, 140)),
          el("button", { type: "button", class: "linkish", onclick: () => { view.tab = "discussion"; drawBody(); const c = root.querySelector(`.mr-thread[data-id="${CSS.escape(t.id)}"]`); if (c) c.scrollIntoView({ block: "center" }); } }, "open")))) : "");
    };
    if (view.file && mr.files.some(x => x.path === view.file)) showFile(view.file);
    return el("div", { class: "mr-diff" }, list, pane);
  };

  // ---- the page
  const changeBar = () => {
    const ticked = Object.values(view.data.state || {}).filter(s => s.selected && !(s.result && s.result.status === "applied")).length;
    const go = el("button", { type: "button", class: "primary", id: "mr-change", disabled: !ticked || view.pending }, ticked ? `Make ${ticked} change${ticked === 1 ? "" : "s"}` : "Make changes");
    go.addEventListener("click", () => startChange());
    const bar = el("div", { class: "mr-bar" + (ticked ? " lit" : "") }, go, el("span", { class: "dim small", id: "mr-said" }, view.said || (ticked ? "Starts a session that edits the code for the ticked comments. You commit it from the Commit page." : "Tick Make this change on the comments to act on.")));
    if (ticked !== view.ticked) { view.ticked = ticked; if (ticked) bar.classList.add("bump"); }
    return bar;
  };

  const startChange = async () => {
    view.pending = true; view.said = ""; updateBar();
    try {
      tell("allow-foreground");
      const r = await api("/api/mr/change", { name: f.name });
      if (r.waiting) { view.said = `Looking into ${r.waiting.length} comment${r.waiting.length === 1 ? "" : "s"} first; the session starts when they are done.`; updateBar(); return; }
      view.pending = false;
      featureCache.delete(f.name);
      if (r.ok) {
        sessionInfo.set(r.tag, { tag: r.tag, feature: f.name, name: r.name, command: r.command, project: r.project, started: Date.now() / 1000, status: "starting" });
        location.hash = "#workflows/" + enc(r.tag);
        return;
      }
      view.said = "Couldn't open a terminal here. Run this yourself: " + (r.said || "");
    } catch (e) { view.pending = false; view.said = String(e.message || e); }
    updateBar();
  };

  function draw() {
    const d = view.data;
    if (!d) return;
    mrPopHide();
    root.classList.toggle("still", !mrMotion());
    const mr = d.mr;
    if (!mr) {
      root.replaceChildren(el("h2", {}, "Merge request"), el("div", { class: "card" }, el("p", {}, d.why || "No merge request is recorded for this feature yet."),
        el("p", { class: "small" }, "Make one from the ", el("a", { href: featureHref(f.name) }, "Branch & merge"), " panel on the Overview, or press Refresh once you have.")),
        el("div", { class: "start-actions" }, el("button", { type: "button", id: "mr-refresh", onclick: () => view.reload("", true) }, "Refresh")));
      return;
    }
    const st = mr.stats || { add: 0, del: 0, files: mr.files.length };
    const hero = el("div", { class: "mr-hero " + (mr.state || "") },
      el("div", { class: "mr-hero-top" },
        el("h2", {}, mr.title || "Merge request", el("span", { class: "dim mr-id" }, mr.id ? ` ${mr.provider === "github" ? "#" : "!"}${mr.id}` : "")),
        el("span", { class: "mr-links" }, mr.url ? el("a", { class: "go-btn", id: "mr-go", href: mr.url, target: "_blank", rel: "noopener" }, "Go to MR") : "",
          el("button", { type: "button", id: "mr-refresh", onclick: () => view.reload("", true) }, "Refresh"))),
      el("div", { class: "mr-meta" }, mr.state ? el("span", { class: "chip " + (MR_STATE_CHIP[mr.state] || "todo") }, mr.state) : "", mr.draft ? el("span", { class: "chip todo" }, "draft") : "",
        mr.author ? mrWho(mr.author) : "", mr.source ? el("span", { class: "mr-branches" }, el("code", {}, mr.source), " → ", el("code", {}, mr.target)) : "",
        el("span", { class: "dim small mr-stats" }, `${st.files} file${st.files === 1 ? "" : "s"} `, el("span", { class: "add" }, "+" + st.add), " ", el("span", { class: "del" }, "−" + st.del), mr.commits ? ` · ${mr.commits} commit${mr.commits === 1 ? "" : "s"}` : "",
          mr.updated ? ` · updated ${mrWhen(mr.updated)}` : "")),
      el("div", { class: "mr-signals", id: "mr-signals" }, mrSignals(mr, view.counted)));
    const notes = [d.why ? el("p", { class: "st missing", id: "mr-why" }, d.why) : "",
      mr.local ? el("p", { class: "small dim" }, "Only the branch's own diff is shown: comments aren't read for this host here.") : "",
      d.onSource === false ? el("p", { class: "small st missing", id: "mr-branch" }, `The repository is on ${d.branch || "a detached HEAD"}, not the merge request's branch ${mr.source}: a recommendation reads the code as it is checked out.`) : ""];
    const openN = mr.threads.filter(mrOpen).length;
    const tabs = [["overview", "Overview"], ["discussion", `Discussion · ${openN}`], ["diff", `Diff · ${mr.files.length}`]];
    root.replaceChildren(hero, ...notes, overviewPanel(mr), el("div", { class: "mr-tabs", role: "tablist" }, tabs.map(([k, label]) => el("button", { type: "button", role: "tab", "data-tab": k,
      class: view.tab === k ? "on" : "", "aria-selected": String(view.tab === k), onclick: () => { view.tab = k; drawBody(); } }, label,
      k === "discussion" && openN ? el("span", { class: "mr-dot", "aria-hidden": "true" }) : ""))), el("div", { class: "mr-body" }, bodyOf(mr)), view.tab === "discussion" && !mr.local ? changeBar() : "");
    view.counted = true;
    // the hero and the panel fade in once, when the page first arrives, not again on every redraw
    if (!root.classList.contains("settled")) setTimeout(() => root.classList.add("settled"), 700);
  }

  const bodyOf = mr => (view.tab === "diff" ? diffTab() : view.tab === "discussion" ? discussion() : mrOverviewTab(mr));

  // A tab, or anything that only changes what is under the tabs: that and the change bar are drawn again, and the hero, the
  // pills and the overview panel (and the scroll position of the page above them) are left as they are.
  function drawBody() {
    const mr = view.data && view.data.mr;
    if (!mr || !root.querySelector(".mr-body")) return draw();
    mrPopHide();
    root.classList.toggle("still", !mrMotion());
    for (const b of root.querySelectorAll(".mr-tabs button")) { const on = b.dataset.tab === view.tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); }
    root.querySelector(".mr-body").replaceChildren(bodyOf(mr));
    const bar = root.querySelector(".mr-bar"), want = view.tab === "discussion" && !mr.local;
    if (want && !bar) root.append(changeBar()); else if (want) bar.replaceWith(changeBar()); else if (bar) bar.remove();
  }

  // A full read of the request (and the host, when its copy is old): on opening and on Refresh.
  view.reload = async (thread, force) => {
    let d;
    try { d = await api("/api/mr?name=" + enc(f.name) + (force ? "&force=1" : "")); }
    catch (e) { if (!view.data) root.replaceChildren(el("p", { class: "st missing pad" }, String(e.message || e))); return; }
    if (view !== mrView || !main.isConnected) return;
    // A read that comes back the same as what is drawn changes nothing: the page, its scroll and what is being typed stay.
    // (The forced read on opening, and every event that ends in a read, mostly find nothing new.)
    root.classList.toggle("still", !mrMotion()); // (the Motion switch, even when the read changes nothing to draw)
    const sig = mrSig(d);
    if (view.data && sig === view.drawnSig && !(view.pending && d.mr && !d.busy.length)) return;
    view.data = d;
    const openNow = d.mr ? d.mr.threads.filter(mrOpen).length : null;
    const celebrate = view.prevOpen != null && view.prevOpen > 0 && openNow === 0 && d.mr && d.mr.threads.length > 0;
    view.prevOpen = openNow;
    const typing = document.activeElement && document.activeElement.classList.contains("mr-draft") && root.contains(document.activeElement);
    if (view.pending && d.mr && !d.busy.length) { view.pending = false; startChange(); return; }
    if (typing) return;
    if (celebrate) view.cheer = true;
    view.drawnSig = sig;
    draw();
    if (celebrate && mrMotion() && window.TattyWallet && TattyWallet.burst) {
      const pill = root.querySelector(".mr-sig.comments");
      if (pill) { const r = pill.getBoundingClientRect(); TattyWallet.burst({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, 22, { reach: 100 }); }
    }
  };
  // What changes while the page is open (a recommendation, a tick, a draft, who is working) comes from Tatty's own files,
  // quickly, and only the cards that differ are drawn again.
  view.light = async () => {
    if (!view.data || !view.data.mr) return view.reload("", false);
    let d;
    try { d = await api("/api/mr/state?name=" + enc(f.name)); } catch (e) { return; }
    if (view !== mrView || !main.isConnected) return;
    const before = view.data.state, was = new Set(view.data.busy);
    const ids = new Set([...Object.keys(before), ...Object.keys(d.state)]);
    const changed = [...ids].filter(id => JSON.stringify(before[id]) !== JSON.stringify(d.state[id]) || was.has(id) !== d.busy.includes(id));
    view.data.state = d.state; view.data.busy = d.busy; view.data.step = d.step;
    for (const id of changed) paintThread(id);
    updateBar();
    if (view.pending && !d.busy.length) { view.pending = false; startChange(); }
  };
  await view.reload("", false);
}

// The feature page's way to this page once a request exists: this is where to look after it. It is not tied to
// the step the workflow is on (a session may be running, a break waiting), and says in a line what needs attention.
function mrGateButton(f) {
  const m = f.merge || {};
  if (!m.url || m.skipped) return "";
  const n = m.mr || {};
  const bits = [];
  if (n.open) bits.push(["warn", `${n.open} open comment${n.open === 1 ? "" : "s"}`]);
  if (n.failed) bits.push(["bad", `${n.failed} check${n.failed === 1 ? "" : "s"} failing`]);
  if (n.changes) bits.push(["bad", "changes requested"]);
  if (n.merge === "conflicts") bits.push(["bad", "conflicts"]);
  else if (n.merge === "ok" && !bits.length) bits.push(["ok", "ready to merge"]);
  const attention = bits.some(b => b[0] !== "ok") && m.state !== "merged";
  const label = m.state === "merged" ? "View merge request" : "Open merge request";
  const id = m.number ? ` ${m.host === "github" ? "#" : "!"}${m.number}` : "";
  return el("div", { class: "action mr-gate", id: "mr-gate" },
    el("a", { class: "go-btn action-main" + (attention ? " gate-pulse" : ""), id: "gate-mr", href: featureMrHref(f.name) }, label + id),
    bits.length ? el("div", { class: "mr-gate-sum" }, bits.map(([k, text]) => el("span", { class: "mr-gate-chip " + k }, text))) : "");
}
