// The merge request parts (mrs.js draws the one Merge requests page, #mrs/<key>, with them): avatars, the status pills,
// hover cards, the overview, a comment thread's head and notes, a recommendation laid out, and the feature's way there.
// A feature's Merge request rail item (#feature/<name>/merge-request) has no page of its own: mrPage finds the request's key
// (GET /api/mr/key) and goes to #mrs/<key>, where the request is shown with what the person may do on it (their own: tick
// comments to change, Work with Claude, edit it; a colleague's: review it).
//
// Things that need attention pulse a few times; what explains them is a hover card (mrPop). The motion follows the
// shop's Motion switch (TattyWallet.motion(), the `still` class), not the system's reduced-motion setting.

const featureMrHref = name => "#feature/" + encodeURIComponent(name) + "/merge-request";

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
// One set of listeners on the document for every node that has a card (a WeakMap says how to build it), so a page of many
// cards costs no listeners to draw; a card never opens while the page is being scrolled.
let mrPopEl = null, mrPopFor = null, mrPopOpen = 0, mrPopClose = 0, mrScrolled = 0;
const mrPopBuild = new WeakMap();
function mrPopHide() {
  clearTimeout(mrPopOpen); clearTimeout(mrPopClose);
  if (mrPopEl) mrPopEl.remove();
  mrPopEl = mrPopFor = null;
}
function mrPopShow(node) {
  const build = mrPopBuild.get(node);
  if (!build || !node.isConnected || performance.now() - mrScrolled < 180) return;
  const body = build();
  if (!body) return;
  mrPopHide();
  mrPopFor = node;
  const card = el("div", { class: "peek card mr-pop", role: "tooltip" }, body);
  card.addEventListener("pointerenter", () => clearTimeout(mrPopClose));
  card.addEventListener("pointerleave", () => { mrPopClose = setTimeout(mrPopHide, 150); });
  document.body.append(card);
  mrPopEl = card;
  if (typeof place === "function") place(card, node); // ids.js: beside it, never off the page
}
const mrPopNode = t => (t && t.closest ? t.closest(".mr-hasPop") : null);
document.addEventListener("keydown", e => { if (e.key === "Escape") mrPopHide(); });
window.addEventListener("scroll", () => { mrScrolled = performance.now(); if (mrPopEl || mrPopOpen) mrPopHide(); }, { capture: true, passive: true });
document.addEventListener("pointerover", e => {
  const node = mrPopNode(e.target);
  if (!node || node.contains(e.relatedTarget)) return;
  clearTimeout(mrPopClose);
  if (mrPopFor === node) return;
  clearTimeout(mrPopOpen);
  mrPopOpen = setTimeout(() => mrPopShow(node), 200);
});
document.addEventListener("pointerout", e => {
  const node = mrPopNode(e.target);
  if (!node || node.contains(e.relatedTarget)) return;
  clearTimeout(mrPopOpen);
  mrPopClose = setTimeout(mrPopHide, 150);
});
document.addEventListener("focusin", e => { const node = mrPopNode(e.target); if (node === e.target) { clearTimeout(mrPopOpen); mrPopOpen = setTimeout(() => mrPopShow(node), 0); } });
document.addEventListener("focusout", e => { if (mrPopNode(e.target) === e.target) mrPopHide(); });

// build() returns the card's content (nodes), or nothing to show no card.
function mrPop(node, build) {
  node.classList.add("mr-hasPop");
  mrPopBuild.set(node, build);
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


// ---- the status pills: what needs attention is bright and pulses; what is fine is calm
const mrSignal = (cls, icon, label, state, build) => {
  const b = el("button", { type: "button", class: "mr-sig " + cls + " " + state }, el("span", { class: "mr-sig-ic", "aria-hidden": "true" }, icon), el("span", { class: "mr-sig-label" }, label));
  return build ? mrPop(b, build) : b;
};
const mrSignals = (mr, counted, onJob) => {  // onJob(check): a job in the checks card opens it (the request's page)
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
      el("ul", { class: "mr-poplist mr-jobs" }, checks.slice(0, 14).map(c => el("li", { class: "job " + c.status }, el("span", { class: "dot" }),
        onJob && c.id ? el("button", { type: "button", class: "linkish mr-job-open", onclick: () => { mrPopHide(); onJob(c); } }, c.name)
          : c.url ? el("a", { href: c.url, target: "_blank", rel: "noopener" }, c.name) : el("span", {}, c.name),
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
// A comment thread's head (where it is, resolved, outdated, how many comments) and its notes.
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
// ---- a recommendation laid out: the verdict, why, what to change and which files (Recommend action / Help me reply)
function mrRecCard(rec, stale) {
  const meta = rec && rec.action ? MR_ACTION[rec.action] : null;
  if (!meta) return "";
  const sec = (label, node) => node ? el("div", { class: "mr-sec" }, el("div", { class: "mr-sec-label" }, label), node) : "";
  const points = (rec.points && rec.points.length) ? el("ul", { class: "mr-points" }, rec.points.map(x => el("li", {}, ...mrInline(x)))) : rec.reasoning ? mrParas(rec.reasoning) : null;
  const ch = rec.change || {};
  const steps = (ch.steps && ch.steps.length) ? el("ol", { class: "mr-steps" }, ch.steps.map(x => el("li", {}, ...mrInline(x)))) : ch.description ? mrParas(ch.description) : null;
  const files = (ch.files && ch.files.length) ? el("div", { class: "mr-fp-list" }, ch.files.map(mrFilePill)) : null;
  return el("div", { class: "mr-rec " + rec.action },
    el("div", { class: "mr-rec-head" }, mrTip(el("span", { class: "mr-action " + rec.action }, el("i", {}, meta.icon), " " + meta.word), meta.tip),
      el("strong", { class: "mr-summary" }, ...mrInline(rec.summary || "")),
      stale ? mrTip(el("span", { class: "chip todo" }, "new replies since"), "There are comments on this thread since the recommendation was made: look again.") : ""),
    sec("Why", points), sec(rec.action === "act" ? "The change" : "What to do", steps), sec("Files", files));
}

// ---- the feature's Merge request rail item: there is one page for every request, so this finds the request's key and goes there
async function mrPage(f, main) {
  main.replaceChildren(spinnerWait("Opening merge request", "md"));
  let d;
  try { d = await api("/api/mr/key?name=" + encodeURIComponent(f.name)); }
  catch (e) { main.replaceChildren(el("p", { class: "st missing pad" }, String(e.message || e))); return; }
  if (!main.isConnected) return;
  if (d.key) { location.replace(mrsHref(d.key)); return; }
  main.replaceChildren(el("div", { class: "mr-page mr-none" }, el("h2", {}, "Merge request"),
    el("div", { class: "card" }, el("p", {}, d.why || "No merge request is recorded for this feature yet."),
      d.link ? el("p", {}, el("a", { class: "go-btn", href: d.link, target: "_blank", rel: "noopener" }, "Open it on the host")) : "",
      d.link ? "" : el("p", { class: "small" }, "Make one from the ", el("a", { href: featureHref(f.name) }, "Branch & merge"), " panel on the Overview, or press Refresh once you have.")),
    el("div", { class: "start-actions" }, el("button", { type: "button", id: "mr-refresh", onclick: () => mrPage(f, main) }, "Refresh"))));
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
