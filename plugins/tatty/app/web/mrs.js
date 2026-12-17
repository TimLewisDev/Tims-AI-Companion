"use strict";
// The Merge requests page (#mrs, #mrs/<key>[/<tab>]): every open request of the project that involves the person, who
// needs what from them, and one page for any request, the one place a request is shown (a feature's Merge request rail
// item comes here too, mr.js's mrPage). On a colleague's request: an assisted review (its files with lines to pick, its
// discussion, the review Tatty writes, a chat that can read the code). On the person's own: Recommend action on a comment,
// Make this change ticks that Make N changes hands to the Work with Claude session (server.py's "working on your own
// request": it edits the branch and commits, and never pushes: Push is a button), and Edit for the request's own fields.
// Tatty sends nothing on its own: a comment, a reply, a resolve or an edit goes only from the confirm sheet, which shows the
// exact text and where it lands (the server checks that sheet's hash again before it sends). Uses mr.js's parts
// (mrSignals, mrOverviewTab, mrThreadHead, mrRecCard, ...), diff.js's diffTable and chat.js's chatView. Everything from the
// host is set as text, never as markup.

const mrsHref = (key, tab) => "#mrs" + (key ? "/" + encodeURIComponent(key) + (tab && tab !== "overview" ? "/" + tab : "") : "");
const MRS_REASON = { "review-requested": "review requested", "new-commits": "new commits", "new-comments": "new comments", new: "new" };
const MRS_ROLE = { author: "yours", reviewer: "you review", assignee: "assigned", mentioned: "mentioned" };
const MRS_GROUP = {
  needs: ["Needs me", "A review asked of you, or comments on your own request."],
  mine: ["My merge requests", "Requests you opened."],
  watching: ["Watching", "Ones you have looked at, are assigned or mentioned in, that don't need you now."],
};
const MRS_SEV = { blocker: "bad", major: "bad", minor: "todo", nit: "todo" };
const MRS_AGAIN_VERDICT = { addressed: ["addressed", "done"], partly: ["partly addressed", "todo"], "not-addressed": ["not addressed", "bad"], unclear: ["your call", "route"], nochange: ["nothing changed", "route"] };
const MRS_AGAIN_WHY = { replied: "the author replied", changed: "the file changed", resolved: "marked resolved" };
let mrsView = null; // the page on screen
let mrsSoon = 0;

// ---- the count on the nav link and the Engineering home's tile
function mrsPaintBadge(n) {
  for (const a of document.querySelectorAll('.pnav a[data-page="mrs"], .mode-tile[href="#mrs"]')) {
    if (n > 0) a.dataset.badge = String(n); else delete a.dataset.badge;
  }
}
document.addEventListener("tt-event", e => {
  const ev = e.detail;
  if (!ev || ev.type !== "mrs") return;
  if (ev.list) mrsPaintBadge(ev.needsMe || 0);
  if (mrsView && mrsView.box.isConnected) mrsView.onEvent(ev);
});
// (one quiet read at the start for the count: it never asks the host)
setTimeout(() => api("/api/mrs?quiet=1").then(d => mrsPaintBadge(d.counts.needsMe)).catch(() => {}), 3000);

const mrsErr = e => String((e && e.message) || e);
const mrsLater = (fn, ms = 300) => { clearTimeout(mrsSoon); mrsSoon = setTimeout(fn, ms); };
const mrsTyping = box => document.activeElement && /^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName) && box.contains(document.activeElement);

async function renderMrs(box, key, tab) {
  if (mrsView && mrsView.stop) mrsView.stop();
  if (key) return mrsDetail(box, key, ["overview", "files", "discussion", "checks", "review"].includes(tab) ? tab : "overview");
  return mrsInbox(box);
}

// ================================================================ the inbox
async function mrsInbox(box) {
  const root = el("div", { class: "mrs-page mrs-inbox" });
  box.replaceChildren(root);
  let data = null, reading = false, failed = "";
  const view = mrsView = { box, key: "", stop() { clearTimeout(mrsSoon); }, onEvent(ev) { if (ev.list) mrsLater(() => load(false)); } };

  const row = (r, i) => {
    const mark = data.kind === "github" ? "#" : "!";
    const a = el("a", { class: "mrs-row" + (r.unread ? " unread" : "") + (r.needsMe ? " needs" : ""), href: mrsHref(r.key), "data-key": r.key },
      el("span", { class: "mrs-dot", "aria-hidden": "true" }), mrAvatar(r.author),
      el("span", { class: "mrs-main" }, el("strong", { class: "mrs-title" }, r.title || "(no title)"),
        el("span", { class: "mrs-sub dim small" }, `${mark}${r.id} · `, el("code", {}, r.source), " → ", el("code", {}, r.target), ` · ${r.author || "someone"}`)),
      el("span", { class: "mrs-chips" },
        r.roles.map(x => el("span", { class: "chip route" }, MRS_ROLE[x] || x)),
        r.reasons.map(x => el("span", { class: "chip now" }, MRS_REASON[x] || x)),
        r.draft ? el("span", { class: "chip todo" }, "draft") : "", r.conflicts ? el("span", { class: "chip bad" }, "conflicts") : "",
        r.busy ? el("span", { class: "chip now" }, "Tatty is on it") : "",
        r.notes ? el("span", { class: "dim small", title: "comments" }, `✎ ${r.notes}`) : ""),
      el("span", { class: "dim small mrs-age" }, mrWhen(r.updated)));
    a.style.setProperty("--i", String(Math.min(i, 14)));
    return a;
  };

  const draw = () => {
    if (!data) { root.replaceChildren(el("p", { class: "dim pad" }, "Reading…")); return; }
    root.classList.toggle("still", !mrMotion());
    const refresh = el("button", { type: "button", id: "mrs-refresh", disabled: reading, onclick: () => load(true) }, reading ? [spinnerMark("sp-mark"), " Reading…"] : "Refresh");
    const head = el("div", { class: "mrs-head" }, el("h2", {}, "Merge requests"),
      el("span", { class: "dim small" }, data.path ? `${data.path} · ${data.kind}` + (data.me ? ` · you are ${data.me}` : "") : ""), refresh,
      el("a", { href: "#settings", class: "small" }, data.poll ? `checks every ${data.poll} min` : "checking is off"));
    const why = failed || data.why;
    const notice = data.unsupported
      ? el("div", { class: "card mrs-unsupported", id: "mrs-unsupported" }, el("h4", {}, "This host isn't supported yet"), el("p", {}, data.why),
        el("p", { class: "small dim" }, "Only GitLab and GitHub can be read here. If this is a self-hosted GitLab or GitHub, tell Tatty in Settings → Merge request page."))
      : why ? el("p", { class: "st missing", id: "mrs-why" }, why) : "";
    const repo = el("div", { class: "mrs-repo small dim" }, "Repository: ", el("code", {}, data.repo || "none chosen"), " ",
      el("button", { type: "button", class: "linkish", id: "mrs-repo", onclick: async () => {
        try { const got = await api("/api/pick-folder", { title: "The repository whose merge requests to show" }); if (got.path) { await api("/api/mrs/repo", { repo: got.path }); load(true); } }
        catch (e) { alert(mrsErr(e)); }
      } }, "change"));
    const groups = ["needs", "mine", "watching"].map(g => {
      const rows = data.groups[g];
      if (!rows.length) return "";
      let n = 0;
      return el("section", { class: "mrs-group " + g, "data-group": g }, el("h3", {}, MRS_GROUP[g][0], el("span", { class: "chip " + (g === "needs" ? "now" : "todo") }, String(rows.length)),
        el("span", { class: "dim small" }, MRS_GROUP[g][1])), el("div", { class: "mrs-rows" }, rows.map(r => row(r, n++))));
    });
    const empty = !data.unsupported && !why && !data.counts.total
      ? el("div", { class: "card mrs-empty", id: "mrs-empty" }, el("p", {}, data.read ? "Nothing open involves you in this repository." : "Nothing has been read yet."), el("p", { class: "small dim" }, "Open requests you wrote, review, are assigned or are mentioned in show up here.")) : "";
    root.replaceChildren(head, repo, notice, ...groups, empty);
  };

  const load = async force => {
    if (force) { reading = true; failed = ""; draw(); }
    try { data = await api("/api/mrs" + (force ? "?force=1" : "?quiet=1")); mrsPaintBadge(data.counts.needsMe); }
    catch (e) { failed = mrsErr(e); }
    reading = false;
    if (view === mrsView && box.isConnected) draw();
  };
  draw();
  await load(false);
  await load(true);
}

// What is being sent to a host (key|item), kept across pages so the same thing isn't sent twice while it is on its way.
const mrsSending = new Set();
let mrsToastN = 0;
// A toast (app.js's) for a post that goes on behind the page: "busy" stays until it lands, "ok" goes by itself, "bad" stays.
function mrsToast(kind, title, sub, key, id) {
  id = id || "mrs-send-" + (++mrsToastN);
  const go = el("button", { type: "button", class: "go-btn", onclick: () => { dropToast(id); if (!location.hash.startsWith(mrsHref(key))) location.hash = mrsHref(key); } }, "Go");
  const x = el("button", { type: "button", class: "dismiss", title: "Dismiss", "aria-label": "Dismiss", onclick: () => dropToast(id) }, "×");
  const node = el("div", { class: "toast mrs-toast " + kind, role: kind === "bad" ? "alert" : "status" },
    el("div", { class: "what" }, el("div", { class: "kind" }, kind === "busy" ? [spinnerMark("mr-spin"), " Merge request"] : "Merge request"),
      el("div", { class: "title" }, title), sub ? el("div", { class: "sub" }, sub) : ""), go, x);
  toasts.delete(id); toasts.set(id, { ev: {}, node });
  drawToasts();
  if (kind === "ok") setTimeout(() => { const t = toasts.get(id); if (t && t.node === node) dropToast(id); }, 4000);
  return id;
}

// ================================================================ one request
async function mrsDetail(box, key, tab0) {
  const root = el("div", { class: "mrs-page mrs-detail" });
  root.classList.toggle("still", !mrMotion());
  root.append(el("div", { class: "sp-wait" }, makeSpinner({ size: "lg", label: "Opening merge request" }).node));   // until the first read draws over it
  box.replaceChildren(root);
  const enc = encodeURIComponent;
  const view = mrsView = { box, key, tab: tab0, data: null, file: "", pickedFor: "", all: false, ask: null, side: "ask", work: null, steps: {}, said: "", ticked: null,
    panels: new Map(), stale: new Set(), queue: Promise.resolve(), pending: false, waitFor: null, later: false, editDraft: null, job: "", pipeTimer: 0,
    stop() { clearTimeout(mrsSoon); clearTimeout(lightSoon); clearTimeout(view.pipeTimer); } };
  let lightSoon = 0;
  const api1 = (route, body) => api("/api/mrs/" + route, { key, ...body });
  const pending = () => (view.data.state.pending || []).filter(p => p.status !== "posted");
  const busy = id => view.data.busy.includes(id);
  const spun = text => [spinnerMark("mr-spin"), " " + text];                                       // a button's "working": the ring and the words
  const startRun = async (btn, text, route, body, id) => {                                             // the button is the spinner before the server has answered
    btn.disabled = true; btn.replaceChildren(...spun(text));
    try { await api1(route, body); if (!busy(id)) view.data.busy.push(id); }
    catch (e) { alert(mrsErr(e)); }
    if (id === "review" || id === "rereview") drawBody(); else paintThread(id);  // (what it is doing comes as events; its end is a light read)
  };

  // What the server says about this request: a step of a run is written where it shows; a run that starts or ends, a tick, a
  // commit that answers ticked comments is a light read of what Tatty keeps (no host, no git); the branch moving reads the
  // work strip; only a post (the host changed) reads the request again.
  view.onEvent = ev => {
    if (ev.key !== key) return;
    if (ev.work) { refreshWork(); return; }            // the branch moved: only the strip over the session is read again
    if (ev.busy && ev.step && !ev.done) { view.steps[ev.tid] = ev.step; const s = root.querySelector(`[data-step="${CSS.escape(ev.tid)}"]`); if (s) s.textContent = ev.step; return; }
    if (ev.tid || ev.light) { clearTimeout(lightSoon); lightSoon = setTimeout(light, 120); return; }
    mrsLater(() => reload(false));
  };

  // ---- the confirm sheet: what will be sent, exactly, and where; the server sends only what this hash covers.
  // (It reads the request again itself once the post lands, so its callers don't.)
  // Send closes the sheet at once: the post goes on behind it, under a toast that says how it went (on any page), so
  // nobody waits on the host. It resolves true once it went, false if it was cancelled or didn't go.
  const sheet = async (items, heading) => {
    const sig = items.map(i => key + "|" + JSON.stringify(i));
    if (sig.some(x => mrsSending.has(x))) { mrsToast("busy", "Still sending", "That is already on its way: see the note when it lands.", key); return false; }
    let p;
    try { p = await api1("preview", { items }); } catch (e) { alert(mrsErr(e)); return false; }
    const ok = await new Promise(resolve => {
      const close = yes => { document.removeEventListener("keydown", onKey); back.remove(); resolve(yes); };
      const onKey = e => { if (e.key === "Escape") close(false); };
      const go = el("button", { type: "button", class: "primary", id: "mrs-send", onclick: () => close(true) }, `Send ${p.actions.length === 1 ? "this" : p.actions.length}`);
      const cancel = el("button", { type: "button", id: "mrs-cancel", onclick: () => close(false) }, "Cancel");
      const back = el("div", { class: "mrs-sheet-back", role: "dialog", "aria-modal": "true", "aria-label": heading },
        el("div", { class: "mrs-sheet card" }, el("h3", {}, heading),
          el("p", { class: "dim small" }, `This goes to ${p.host === "github" ? "GitHub" : "GitLab"} under your name, exactly as shown. Nothing else is sent.`),
          el("div", { class: "mrs-sheet-list" }, p.actions.map(a => el("div", { class: "mrs-send-item " + a.type },
            el("div", { class: "mrs-send-head" }, el("strong", {}, a.label), el("span", { class: "dim small" }, " on "), el("code", {}, a.where)),
            a.type === "resolve" ? el("p", { class: "small" }, a.on ? "Mark the thread resolved." : "Reopen the thread.") : el("pre", { class: "mrs-send-text" }, a.body)))),
          el("div", { class: "start-actions" }, go, cancel)));
      document.addEventListener("keydown", onKey);
      document.body.append(back);
      go.focus();
    });
    if (!ok) return false;
    const id = mrsToast("busy", "Sending…", heading, key);
    sig.forEach(x => mrsSending.add(x));
    try {
      const r = await api1("post", { items, confirm: p.digest });
      const bad = r.results.filter(x => !x.ok);
      if (bad.length) { mrsToast("bad", `${bad.length} of ${r.results.length} didn't go`, bad[0].note || "The host refused it.", key, id); return false; }
      mrsToast("ok", "Sent", heading, key, id);
      return true;
    } catch (e) {
      mrsToast("bad", "Didn't go", `${mrsErr(e)} Nothing is lost: send it again from the request.`, key, id);
      return false;
    } finally { sig.forEach(x => mrsSending.delete(x)); if (view === mrsView && box.isConnected) reload(true); }
  };

  // ---- the files
  const selectable = (table, path, onPick) => {
    let sel = null;
    const rows = () => [...table.tBodies[0].rows];
    const paint = () => {
      const all = rows();
      const [lo, hi] = sel ? [Math.min(sel.a, sel.b), Math.max(sel.a, sel.b)] : [-1, -2];
      all.forEach((tr, i) => tr.classList.toggle("mrs-sel", i >= lo && i <= hi && !!tr.querySelector("td.ln")));
    };
    const describe = () => {
      const all = rows();
      const [lo, hi] = [Math.min(sel.a, sel.b), Math.max(sel.a, sel.b)];
      const hunk = [], nums = [];
      let last = null;
      for (const tr of all.slice(lo, hi + 1)) {
        const c = tr.cells;
        if (c.length < 4 || !tr.querySelector("td.ln")) continue;
        const ok = k => c[k].className.includes("del") ? "-" : c[k].className.includes("add") ? "+" : c[k].className.includes("ctx") ? " " : "";
        if (ok(1) === "-") hunk.push("-" + c[1].textContent);
        if (ok(3) === "+") hunk.push("+" + c[3].textContent);
        if (ok(1) === " ") hunk.push(" " + c[1].textContent);
        if (c[2].textContent || c[0].textContent) nums.push(c[2].textContent || c[0].textContent);
        last = c;
      }
      if (!last) return null;
      const oldN = Number(last[0].textContent) || 0, newN = Number(last[2].textContent) || 0;
      const side = newN && oldN ? "both" : newN ? "new" : "old";
      return { path, line: newN, oldLine: oldN, side, lines: nums.length > 1 ? `${nums[0]}-${nums[nums.length - 1]}` : nums[0] || "", hunk: hunk.join("\n") };
    };
    table.addEventListener("click", e => {
      const td = e.target.closest("td.ln");
      if (!td || !td.textContent) return;
      const idx = rows().indexOf(td.parentElement);
      if (e.shiftKey && sel) sel.b = idx; else if (sel && sel.a === idx && sel.b === idx) sel = null; else sel = { a: idx, b: idx };
      paint();
      onPick(sel ? describe() : null);
    });
    return { clear() { sel = null; paint(); onPick(null); } };
  };

  const lineRow = (table, n, side) => [...table.tBodies[0].rows].find(tr => tr.cells.length >= 4 && tr.querySelector("td.ln") && (side === "old" ? tr.cells[0].textContent : tr.cells[2].textContent) === String(n));
  const inlineCard = (table, n, side, node) => {
    const at = lineRow(table, n, side);
    if (!at) return false;
    let after = at;
    while (after.nextElementSibling && after.nextElementSibling.classList.contains("mrs-inline")) after = after.nextElementSibling;
    after.after(el("tr", { class: "mrs-inline" }, el("td", { colspan: "4" }, node)));
    return true;
  };

  const composer = (start, onSave, onCancel) => {
    const ta = el("textarea", { rows: 3, class: "mr-draft mrs-compose", "aria-label": "Your comment", spellcheck: "true", placeholder: "Your comment on these lines" });
    ta.value = start || "";
    const save = el("button", { type: "button", class: "primary", id: "mrs-compose-save" }, "Keep as a draft");
    save.addEventListener("click", () => { if (ta.value.trim()) onSave(ta.value.trim()); });
    const node = el("div", { class: "card mrs-compose-card" }, ta, el("div", { class: "start-actions" }, save, el("button", { type: "button", onclick: onCancel }, "Cancel"),
      el("span", { class: "dim small" }, "Not sent yet: you send it with the others from the Review tab.")));
    requestAnimationFrame(() => ta.focus());
    return node;
  };

  const pendingCard = p => {
    const ta = el("textarea", { rows: 3, class: "mr-draft", "aria-label": "Draft comment", spellcheck: "true" });
    ta.value = p.body;
    let t = 0;
    ta.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => api1("comment", { op: "edit", cid: p.cid, body: ta.value }).catch(() => {}), 600); });
    return el("div", { class: "card mrs-pending", "data-cid": p.cid }, el("div", { class: "mrs-pending-head" }, el("span", { class: "chip now" }, "draft"),
      el("span", { class: "dim small" }, p.from === "review" ? "Tatty's review" : p.from === "chat" ? "from the chat" : "yours"),
      p.severity ? el("span", { class: "chip " + (MRS_SEV[p.severity] || "todo") }, p.severity) : "",
      el("button", { type: "button", class: "linkish", onclick: async () => { await api1("comment", { op: "drop", cid: p.cid }); reload(false); } }, "drop")), ta);
  };

  const filesTab = () => {
    const mr = view.data.mr;
    const counts = {};
    for (const t of mr.threads) if (t.path) counts[t.path] = (counts[t.path] || 0) + 1;
    for (const p of pending()) if (p.path) counts[p.path] = (counts[p.path] || 0) + 1;
    const pane = el("div", { class: "mr-diff-pane mrs-pane" }, el("p", { class: "dim small" }, mr.files.length ? "Choose a file." : "No changed files."));
    const list = el("div", { class: "mr-files" }, mr.files.map(file => {
      const [mark, kind] = MR_STATUS_MARK[file.status] || MR_STATUS_MARK.modified;
      const fill = el("i", { class: "mr-split" }); fill.style.setProperty("--add", String(file.add + file.del ? Math.round(100 * file.add / (file.add + file.del)) : 0));
      const b = el("button", { type: "button", class: "mr-file" + (view.file === file.path ? " open" : ""), "data-path": file.path },
        el("span", { class: "mr-mark " + kind }, mark), el("span", { class: "mr-fname" }, file.path.split("/").pop()), el("span", { class: "dim small mr-fdir" }, file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/")) : ""),
        el("span", { class: "mr-fcount" }, el("span", { class: "add" }, "+" + file.add), el("span", { class: "del" }, "−" + file.del), el("span", { class: "mr-minibar" }, fill),
          counts[file.path] ? el("span", { class: "chip now" }, String(counts[file.path])) : ""));
      b.addEventListener("click", () => { view.file = file.path; for (const o of list.children) o.classList.toggle("open", o === b); showFile(file.path); });
      return b;
    }));
    const showFile = async path => {
      pane.replaceChildren(el("p", { class: "dim small" }, "Reading the diff…"));
      let d;
      try { d = await api("/api/mrs/diff?key=" + enc(key) + "&path=" + enc(path)); } catch (e) { pane.replaceChildren(el("p", { class: "st missing" }, mrsErr(e))); return; }
      const bar = el("div", { class: "mrs-pickbar", id: "mrs-pickbar", hidden: true });
      const slot = el("div", { class: "mrs-compose-slot" });
      const table = d.hunks.length && !d.binary ? diffTable(d.hunks) : null;
      let picked = null;
      const sel = table ? selectable(table, path, p => {
        picked = p;
        bar.hidden = !p;
        bar.replaceChildren(...(p ? [el("span", { class: "dim small" }, `${path.split("/").pop()}:${p.lines}`),
          el("button", { type: "button", class: "primary", id: "mrs-pick-ask", onclick: () => ask(p) }, "Ask Tatty"),
          el("button", { type: "button", id: "mrs-pick-comment", onclick: () => slot.replaceChildren(composer("", async body => {
            await api1("comment", { op: "add", path, line: p.line, oldLine: p.oldLine, side: p.side, body });
            slot.replaceChildren(); sel.clear(); reload(false);
          }, () => slot.replaceChildren())) }, "Comment"),
          el("button", { type: "button", id: "mrs-pick-explain", onclick: () => ask(null, `Explain what changed in ${path} and anything in it I should look at closely.`) }, "Explain file")] : []));
      }) : null;
      if (table) {
        for (const t of mr.threads.filter(x => x.path === path && x.line)) {
          inlineCard(table, t.line, "new", el("div", { class: "card mrs-thread-inline" + (t.resolved ? " resolved" : "") }, mrNotes(t).slice(0, 3),
            el("button", { type: "button", class: "linkish", onclick: () => showTab("discussion") }, "open in Discussion")));
        }
        for (const p of pending().filter(x => x.path === path)) inlineCard(table, p.side === "old" ? p.oldLine : p.line, p.side === "old" ? "old" : "new", pendingCard(p));
      }
      const loose = pending().filter(x => x.path === path && table && !lineRow(table, x.side === "old" ? x.oldLine : x.line, x.side === "old" ? "old" : "new"));
      pane.replaceChildren(el("div", { class: "cd-head" }, el("code", { class: "mono" }, path), el("span", { class: "dim small" }, " click a line number to pick it; shift-click to pick a range")),
        d.binary ? el("p", { class: "dim" }, "A binary file: no text to show.") : table ? el("div", { class: "diff-scroll" }, table) : el("p", { class: "dim" }, "No lines changed."),
        d.cut ? el("p", { class: "diff-note" }, "Only the first part of this file's change is shown.") : "", slot, bar, loose.map(pendingCard));
      pane.dataset.picked = picked ? "1" : "";
    };
    if (view.file && mr.files.some(x => x.path === view.file)) showFile(view.file);
    return el("div", { class: "mr-diff" }, list, pane);
  };

  // ---- the chat
  const ask = async (p, prefill) => {
    view.ask = view.ask || { open: true };
    view.ask.open = true;
    view.side = "ask";
    try {
      const r = await api1("chat", { context: p ? { path: p.path, lines: p.lines, hunk: p.hunk } : {} });
      const cv = chatView(r.chat.id, { bare: true, placeholder: "Ask about this change…  (Enter sends)", empty: "Ask about the change. Tatty reads the changed files as the request has them, and can't change anything." });
      view.ask.chat = cv; view.ask.id = r.chat.id;
      const quote = p ? (r.reused ? `About ${p.path} lines ${p.lines}:\n\`\`\`diff\n${p.hunk}\n\`\`\`\n` : "") : "";
      drawAsk();
      if (cv.setText) cv.setText(prefill || quote);
      cv.focus();
    } catch (e) { alert(mrsErr(e)); }
  };

  // The side column holds two sessions: Ask Tatty (reads only) and, on a request the person opened, Work with Claude
  // (edits the branch's files and runs a short git list). Each keeps its chat node, which is moved, never rebuilt.
  const drawAsk = () => {
    const slot = root.querySelector(".mrs-ask");
    if (!slot) return;
    slot.hidden = !(view.ask && view.ask.open);
    root.classList.toggle("asking", !slot.hidden);
    if (slot.hidden) return;
    const w = view.data && view.data.work;
    const which = view.side === "work" && w ? "work" : "ask";
    if (which === "ask" && !(view.ask && view.ask.chat)) return;
    const tab = (k, label) => el("button", { type: "button", role: "tab", id: "mrs-side-" + k, class: which === k ? "on" : "", "aria-selected": String(which === k),
      onclick: () => { if (k === "ask" && !view.ask.chat) { ask(null); return; } view.side = k; drawAsk(); if (k === "work") ensureWork(); } }, label);
    slot.replaceChildren(el("div", { class: "mrs-ask-head" }, el("span", { class: "mrs-side-tabs", role: "tablist" }, tab("ask", "Ask Tatty"), w ? tab("work", "Work with Claude") : ""),
      el("button", { type: "button", class: "linkish", id: "mrs-ask-close", onclick: () => { view.ask.open = false; drawAsk(); } }, "hide")),
      which === "work" ? workBody(w) : view.ask.chat.node);
  };

  // ---- the session that works on your own request
  const openWork = () => {
    view.ask = view.ask || { open: true };
    view.ask.open = true;
    view.side = "work";
    drawAsk();
    ensureWork();
  };

  const ensureWork = async () => {
    const w = view.data && view.data.work;
    if (!w || !w.can || (view.work && view.work.chat)) return;
    if (view.workOpening) return view.workOpening;
    view.workOpening = openWorkChat(w).finally(() => { view.workOpening = null; });
    return view.workOpening;
  };
  const openWorkChat = async w => {
    try {
      const r = await api1("work/chat", {});
      const cv = chatView(r.chat.id, { bare: true, placeholder: `Tell Claude what to do on ${w.branch}…  (Enter sends)`,
        empty: `Claude works on ${w.branch} in ${w.dir}. It can edit files and run git (merge, commit), and never pushes: pushing is the button above, after you have seen the commits.` });
      view.work = { chat: cv, id: r.chat.id, error: "" };
    } catch (e) { view.work = { chat: null, id: "", error: mrsErr(e) }; }
    drawAsk();
  };

  const refreshWork = async () => {
    let d;
    const at = view.reads;  // (a full read that lands first is newer: this one is dropped)
    try { d = await api("/api/mrs/one?key=" + enc(key)); } catch { return; }
    if (view !== mrsView || !box.isConnected || !view.data || at !== view.reads) return;
    view.data.work = d.work;
    if (view.ask && view.ask.open && view.side === "work") { drawAsk(); ensureWork(); }
    const hero = root.querySelector("#mrs-work-open");
    if (hero) hero.hidden = !d.work;
    if (mrSig(d.state) !== mrSig(view.data.state)) light();  // (a commit may have answered ticked comments)
  };

  // what the person is shown before a push: the commits, and the hash the server checks again
  const pushSheet = async () => {
    let p;
    try { p = await api1("work/push-preview", {}); } catch (e) { alert(mrsErr(e)); return false; }
    return new Promise(resolve => {
      const close = ok => { document.removeEventListener("keydown", onKey); back.remove(); resolve(ok); };
      const onKey = e => { if (e.key === "Escape") close(false); };
      const said = el("p", { class: "st missing", id: "mrs-push-said" });
      const go = el("button", { type: "button", class: "primary", id: "mrs-push-go" }, `Push ${p.commits.length || "the"} commit${p.commits.length === 1 ? "" : "s"}`);
      go.addEventListener("click", async () => {
        go.disabled = true; said.textContent = ""; go.replaceChildren(...spun("Pushing…"));
        try { await api1("work/push", { confirm: p.digest }); close(true); }
        catch (e) { said.textContent = mrsErr(e); go.disabled = false; go.textContent = "Push again"; }
      });
      const back = el("div", { class: "mrs-sheet-back", role: "dialog", "aria-modal": "true", "aria-label": "Push this branch" },
        el("div", { class: "mrs-sheet card" }, el("h3", {}, "Push this branch"),
          el("p", { class: "dim small" }, "A plain push of ", el("code", {}, p.branch), " to ", el("code", {}, p.remote),
            ": it is never forced, and nothing else is sent. If the remote has moved on it is refused."),
          p.onRemote ? "" : el("p", { class: "small" }, "This branch isn't on the remote as far as Tatty has fetched, so every commit on it goes."),
          el("div", { class: "mrs-sheet-list" }, p.commits.length ? p.commits.map(c => el("div", { class: "mrs-send-item" }, el("code", {}, c.sha), " ", c.subject)) : el("p", { class: "dim small" }, "No commits are listed.")),
          said, el("div", { class: "start-actions" }, go, el("button", { type: "button", id: "mrs-push-cancel", onclick: () => close(false) }, "Cancel"))));
      document.addEventListener("keydown", onKey);
      document.body.append(back);
      go.focus();
    });
  };

  // the strip over the session: where the branch is, what state it is in, and what could be said next
  const workBody = w => {
    const say = text => { if (view.work && view.work.chat) { view.work.chat.setText(text); view.work.chat.focus(); } };
    const note = el("p", { class: "dim small", id: "mrs-work-said" });
    const err = e => { note.textContent = mrsErr(e); };
    const st = w.state || { dirty: 0, conflicts: [], merging: false, rebasing: false };
    const chips = [];
    if (w.dir) {
      chips.push(el("span", { class: "chip done" }, "on " + w.branch));
      if (st.conflicts.length) chips.push(el("span", { class: "chip bad" }, `${st.conflicts.length} conflict${st.conflicts.length === 1 ? "" : "s"}`));
      else if (st.merging) chips.push(el("span", { class: "chip now" }, "merge not committed"));
      if (st.dirty) chips.push(el("span", { class: "chip todo" }, `${st.dirty} uncommitted`));
      chips.push(!w.onRemote ? el("span", { class: "chip todo" }, "not on " + w.remote)
        : w.unpushed.length ? el("span", { class: "chip now" }, `${w.unpushed.length} not pushed`) : el("span", { class: "chip done" }, "pushed"));
      if (w.behind) chips.push(el("span", { class: "chip route" }, `${w.behind} behind ${w.remote}`));
    }
    const actions = [];
    if (!w.dir && w.switch) {
      actions.push(el("button", { type: "button", class: "primary", id: "mrs-work-switch", onclick: async e => {
        if (!confirm(`Switch the repository from ${w.current || "a detached HEAD"} to ${w.branch}?\n\nThis changes the files in ${w.repo}. Git refuses if your uncommitted changes would be overwritten.`)) return;
        const b = e.currentTarget; b.disabled = true; b.replaceChildren(...spun("Switching…"));
        try { await api1("work/switch", {}); await refreshWork(); ensureWork(); } catch (x) { b.disabled = false; b.textContent = `Switch to ${w.branch}`; err(x); }
      } }, `Switch to ${w.branch}`));
    }
    if (w.dir) {
      const ready = !!(view.work && view.work.chat) && w.can;
      const quick = (id, label, text) => el("button", { type: "button", id, disabled: !ready, onclick: () => say(text) }, label);
      if (st.conflicts.length) actions.push(quick("mrs-work-resolve", "Resolve the conflicts", "Resolve the conflicts. For each file tell me what each side was doing before you choose, and ask me when they truly clash. Don't commit until I've seen what you did."));
      else if (!st.merging) actions.push(quick("mrs-work-merge-target", `Merge ${w.target} in`, `Fetch ${w.remote} and merge ${w.remote}/${w.target} into this branch. If it stops on conflicts, resolve them and tell me what each side was doing in each file before you choose.`));
      actions.push(el("button", { type: "button", id: "mrs-work-merge-other", disabled: !ready, onclick: () => {
        const name = prompt("Which branch should be merged in? (a branch name, as it is on " + w.remote + ")", "");
        if (name && name.trim()) say(`Fetch ${w.remote} and merge ${w.remote}/${name.trim()} into this branch. If it stops on conflicts, resolve them and tell me what each side was doing in each file before you choose.`);
      } }, "Merge another branch…"));
      const pushable = (w.unpushed.length || !w.onRemote) && !st.conflicts.length && !st.merging && !w.behind;
      actions.push(el("button", { type: "button", class: pushable ? "primary" : "", id: "mrs-work-push", disabled: !pushable,
        title: pushable ? "Show the commits, then push this branch" : st.conflicts.length || st.merging ? "Finish the merge first" : w.behind ? `${w.remote}/${w.branch} has commits this branch doesn't: merge them in first` : "Nothing to push",
        onclick: async () => { note.textContent = ""; try { if (await pushSheet()) refreshWork(); } catch (x) { err(x); } } }, w.unpushed.length ? `Push ${w.unpushed.length} commit${w.unpushed.length === 1 ? "" : "s"}…` : "Push…"));
    }
    const files = st.conflicts.length ? el("p", { class: "small mrs-work-files" }, "Conflicts in: ", st.conflicts.slice(0, 6).map(f => el("code", {}, f.split("/").pop())).flatMap((n, i) => i ? [", ", n] : [n]),
      st.conflicts.length > 6 ? ` and ${st.conflicts.length - 6} more` : "") : "";
    const why = !w.can && w.why ? el("p", { class: "st missing", id: "mrs-work-why" }, w.why) : view.work && view.work.error ? el("p", { class: "st missing", id: "mrs-work-why" }, view.work.error) : "";
    const strip = el("div", { class: "mrs-work-strip card", id: "mrs-work-strip" }, el("div", { class: "mrs-work-chips" }, chips),
      el("div", { class: "dim small" }, w.dir ? `Works in ${w.dir}` : `${w.repo}`), why, files, el("div", { class: "start-actions" }, actions), note);
    return el("div", { class: "mrs-work", id: "mrs-work" }, strip, view.work && view.work.chat ? view.work.chat.node
      : w.can ? el("p", { class: "dim small" }, ...spun("Starting the session…")) : "");
  };

  // ---- the discussion
  // A card is drawn once: its head and notes (the costly part, the markdown) stay, and only the part under them (the buttons,
  // the recommendation, the reply) is drawn again when what Tatty keeps about the thread changes, in place, with no measuring.
  // A tick answers at once (the card's look, the bar's count, the reply drafted from the recommendation); the server is told behind it.
  const own = () => (view.data.roles || []).includes("author");
  const replyOf = tid => view.data.state.replies[tid] || (view.data.state.replies[tid] = { text: "", edited: false, recommendation: null });
  const threadOf = tid => view.data.mr.threads.find(t => t.id === tid);
  const panelOf = tab => view.panels.get(tab) || null;
  const ticked = () => view.data.mr.threads.filter(t => { const s = view.data.state.replies[t.id]; return s && s.selected && !(s.result && s.result.status === "applied"); }).length;

  const cardLook = (card, t) => {
    const st = view.data.state.replies[t.id] || {}, rec = st.recommendation || {};
    const stale = rec.action && rec.seen != null && rec.seen < t.notes.length;
    const mine = own() && !t.resolved;
    card.classList.toggle("working", busy(t.id));
    card.classList.toggle("chosen", mine && !!st.selected);
    card.classList.toggle("needs", !t.resolved && t.resolvable !== false && (!rec.action || stale));
    card.classList.toggle("ready", mine && rec.action === "act" && !st.selected);
  };

  const threadDyn = t => {
    const st = replyOf(t.id), rec = st.recommendation || {}, working = busy(t.id), mine = own();
    const stale = rec.action && rec.seen != null && rec.seen < t.notes.length;
    const help = el("button", { type: "button", class: "mrs-help" + (rec.action ? "" : " primary"), disabled: working, onclick: () => startRun(help, "Working…", "recommend", { tid: t.id }, t.id) },
      working ? spun("Working…") : rec.action ? "Look again" : mine ? "Recommend action" : "Help me reply");
    const parts = [help, working ? el("span", { class: "dim small mr-step", "data-step": t.id }, view.steps[t.id] || "Starting") : "",
      working ? el("button", { type: "button", onclick: () => api1("cancel", { tid: t.id }) }, "Stop") : ""];
    const reply = el("textarea", { class: "mr-draft", rows: 3, "aria-label": "Your reply", spellcheck: "true", placeholder: "Your reply to this thread" });
    reply.value = st.text || "";
    if (mine && !t.resolved) {  // Make this change: only on the person's own request
      const tick = el("input", { type: "checkbox", class: "mrs-tick", "aria-label": "Make this change" });
      tick.checked = !!st.selected;
      tick.addEventListener("change", () => {
        const on = tick.checked, s = replyOf(t.id), r = s.recommendation || {};
        s.selected = on;
        if (on && r.draftReply && !s.text && !s.edited) { s.text = r.draftReply; reply.value = r.draftReply; }
        const card = tick.closest(".mr-thread");
        if (card) cardLook(card, t);
        updateBar();
        view.queue = view.queue.then(async () => {
          try {
            const got = await api1("select", { tid: t.id, on });
            if (got.reply) view.data.state.replies[t.id] = got.reply;
            if (got.waiting && !busy(t.id)) { view.data.busy.push(t.id); paintThread(t.id); }
          } catch (e) { s.selected = !on; tick.checked = !on; if (card) cardLook(card, t); updateBar(); alert(mrsErr(e)); }
        });
      });
      parts.splice(1, 0, el("label", { class: "mr-switch" }, tick, el("span", { class: "mr-knob", "aria-hidden": "true" }), el("span", {}, "Make this change")));
      // or take it on later, as an iteration of the request's feature (iterations.js): the reply draft says where it went
      if (view.data.feature) parts.push(el("button", { type: "button", class: "linkish mrs-iterate", title: `A task of its own on ${view.data.feature}, built beside it and brought into its branch`,
        onclick: () => {
          const at = t.path ? `${t.path}${t.line ? ":" + t.line : ""}` : "";
          const first = ((t.notes[0] || {}).body || "").split("\n").map(x => x.trim()).find(Boolean) || "A change asked for in review";
          openIterationFor(view.data.feature, "Task", {
            title: first.replace(/[`*_#>]/g, "").slice(0, 120), source: { kind: "mr", ref: `${key} ${t.id}`, label: at || "a general comment" },
            from: `From a merge request thread${at ? " on " + at : ""}. Nothing is sent: the reply draft gets a line saying where it went.`,
            text: [at ? `Where: ${at}` : "", ...t.notes.map(n => `${n.author || "someone"}: ${n.body || ""}`)].filter(Boolean).join("\n\n"),
            made: r => {
              const s = replyOf(t.id), line = `(Tracked as iteration ${r.name}.)`;
              if (!(s.text || "").includes(line)) { s.text = (s.text ? s.text.trimEnd() + "\n\n" : "") + line; s.edited = true; }
              api1("draft", { tid: t.id, text: s.text }).catch(() => {});
              paintThread(t.id);
            } });
        } }, "Make an iteration"));
      const res = st.result && st.result.status;
      if (res) parts.push(mrTip(el("span", { class: "chip " + (res === "applied" ? "done" : res === "blocked" ? "bad" : "todo") }, res === "applied" ? "made" : res),
        res === "applied" ? `Made${st.result.text ? " " + st.result.text : ""}: its reply draft says so.` : st.result.text || res));
    }
    let saving = 0;
    reply.addEventListener("input", () => {
      const s = replyOf(t.id); s.text = reply.value; s.edited = true;  // (kept here too, so a redraw doesn't lose it)
      clearTimeout(saving); saving = setTimeout(() => api1("draft", { tid: t.id, text: reply.value }).catch(() => {}), 500);
    });
    reply.addEventListener("blur", () => { if (view.stale.delete(t.id)) paintThread(t.id); });
    const post = el("button", { type: "button", class: "primary mrs-post-reply", onclick: async () => {
      if (!reply.value.trim()) { reply.focus(); return; }
      clearTimeout(saving);
      await api1("draft", { tid: t.id, text: reply.value });
      await sheet([{ kind: "reply", tid: t.id }], "Send this reply");
    } }, "Post reply…");
    const resolve = t.resolvable !== false ? el("button", { type: "button", class: "mrs-resolve", onclick: async () => {
      await sheet([{ kind: "resolve", tid: t.id, on: !t.resolved }], t.resolved ? "Reopen this thread" : "Resolve this thread"); } },
      t.resolved ? "Reopen…" : "Resolve…") : "";
    const copy = el("button", { type: "button", class: "linkish mrs-copy", onclick: async () => {
      try { await navigator.clipboard.writeText(reply.value); copy.textContent = "Copied"; setTimeout(() => { copy.textContent = "Copy"; }, 1500); } catch { reply.select(); } } }, "Copy");
    const label = el("div", { class: "dim small mr-reply-label" }, st.sent ? "Your last reply went out. Write another if you like." : "Your reply: a draft until you press Post reply",
      st.commit ? mrTip(el("span", { class: "chip done" }, `made in ${st.commit}`), "The change was committed: the draft says so.") : "");
    return el("div", { class: "mr-dyn" }, el("div", { class: "mr-actions" }, parts),
      rec.error ? el("p", { class: "st missing mr-error" }, rec.error) : "", mrRecCard(rec, stale),
      el("div", { class: "mr-reply" }, label, reply, el("div", { class: "start-actions" }, post, resolve, copy)));
  };

  const threadCard = (t, i) => {
    const card = el("div", { class: "card mr-thread mrs-thread" + (i >= MR_NEAR ? " far" : "") + (t.resolved ? " resolved" : "") + (t.outdated ? " outdated" : ""), "data-id": t.id },
      mrThreadHead(t, x => { view.file = x.path; showTab("files"); }), el("div", { class: "mr-notes" }, mrNotes(t)), threadDyn(t));
    cardLook(card, t);
    return card;
  };

  // one card's lower part again, where it is: never under someone typing in it (it is drawn when they leave the box)
  function paintThread(tid) {
    const panel = panelOf("discussion"), t = view.data && view.data.mr && threadOf(tid);
    const card = panel && panel.querySelector(`.mr-thread[data-id="${CSS.escape(tid)}"]`);
    if (!card || !t) return;
    const typing = document.activeElement && card.contains(document.activeElement) && document.activeElement.classList.contains("mr-draft");
    if (typing) { view.stale.add(tid); return; }
    card.querySelector(".mr-dyn").replaceWith(threadDyn(t));
    cardLook(card, t);
  }

  // ---- Make N changes (the person's own request): the ticked comments go to the Work with Claude session, which makes and commits them
  const changeBar = () => {
    const n = ticked();
    const go = el("button", { type: "button", class: "primary", id: "mrs-change", disabled: !n || view.pending },
      view.pending ? spun("Getting ready…") : n ? `Make ${n} change${n === 1 ? "" : "s"}` : "Make changes");
    go.addEventListener("click", () => startChanges());
    return el("div", { class: "mr-bar" + (n ? " lit" : ""), id: "mrs-bar" }, go, el("span", { class: "dim small", id: "mrs-said" },
      view.said || (n ? "Work with Claude makes them on the branch and commits; you push when you have seen the commits." : "Tick Make this change on the comments to act on.")));
  };
  function updateBar() {
    const panel = panelOf("discussion"), old = panel && panel.querySelector("#mrs-bar");
    if (old) old.replaceWith(changeBar());
  }
  const startChanges = async () => {
    view.pending = true; view.said = ""; view.waitFor = null; updateBar();
    let r;
    try { r = await api1("work/changes", {}); }
    catch (e) {
      view.pending = false; view.said = mrsErr(e); updateBar();
      if (e.data && e.data.switch) openWork();
      return;
    }
    if (r.waiting) {  // looked into first: the bar carries on by itself once they are done (light)
      view.waitFor = r.waiting;
      for (const id of r.waiting) if (!busy(id)) { view.data.busy.push(id); paintThread(id); }
      view.said = `Looking into ${r.waiting.length} comment${r.waiting.length === 1 ? "" : "s"} first; the changes start when that is done.`;
      updateBar();
      return;
    }
    view.pending = false;
    openWork();
    await ensureWork();
    if (view.work && view.work.chat) { view.work.chat.send(r.message); view.said = "Sent to Work with Claude, beside this page."; }
    else view.said = (view.work && view.work.error) || "The session couldn't start.";
    updateBar();
  };

  const discussion = () => {
    const mr = view.data.mr;
    const threads = mr.threads.filter(t => !t.resolved || view.all);
    const resolved = mr.threads.filter(t => t.resolved).length;
    const toggle = el("label", { class: "small" }, el("input", { type: "checkbox", id: "mrs-all" }), ` Show the ${resolved} resolved`);
    toggle.querySelector("input").checked = view.all;
    toggle.querySelector("input").addEventListener("change", e => { view.all = e.target.checked; view.panels.delete("discussion"); showTab("discussion"); });
    const groups = new Map();
    for (const t of threads) { const k = t.path || ""; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
    const keys = [...groups.keys()].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
    let n = 0;
    return el("div", { class: "mrs-discussion" }, el("div", { class: "mr-bar-top" }, el("strong", {}, `${mr.threads.filter(mrOpen).length} open`), resolved ? toggle : ""),
      keys.length ? keys.map(k => el("section", { class: "mr-group" }, el("h4", {}, k || "General comments"), groups.get(k).map(t => threadCard(t, n++))))
        : el("p", { class: "dim pad" }, mr.threads.length ? "Every thread is resolved." : "No comments yet."),
      own() && mr.state === "opened" ? changeBar() : "");
  };

  // ---- editing the request (the person's own): the fields, then the confirm sheet with exactly what changes
  const editSheet = () => {
    const mr = view.data.mr;
    const was = { title: mr.title || "", description: mr.description || "", draft: !!mr.draft, labels: mr.labels || [], assignees: mr.assignees || [], reviewers: (mr.reviewers || []).map(r => r.name) };
    const v = view.editDraft && view.editDraft.sha === mr.sha ? view.editDraft : { sha: mr.sha, ...was, labels: was.labels.join(", "), assignees: was.assignees.join(", "), reviewers: was.reviewers.join(", ") };
    const close = () => { document.removeEventListener("keydown", onKey); back.remove(); };
    const onKey = e => { if (e.key === "Escape") close(); };
    const title = el("input", { type: "text", id: "mrs-edit-title", value: v.title, "aria-label": "Title" });
    const draft = el("input", { type: "checkbox", id: "mrs-edit-draft" }); draft.checked = !!v.draft;
    const desc = el("textarea", { id: "mrs-edit-desc", rows: 10, "aria-label": "Description", spellcheck: "true" }); desc.value = v.description;
    const list = (id, value, hint) => el("input", { type: "text", id, value, placeholder: hint, spellcheck: "false" });
    const labels = list("mrs-edit-labels", v.labels, "bug, ui");
    const assignees = list("mrs-edit-assignees", v.assignees, "user names, by commas");
    const reviewers = list("mrs-edit-reviewers", v.reviewers, "user names, by commas");
    const split = s => s.split(",").map(x => x.trim()).filter(Boolean);
    const said = el("p", { class: "st missing", id: "mrs-edit-said" });
    const next = el("button", { type: "button", class: "primary", id: "mrs-edit-next" }, "Check and send…");
    next.addEventListener("click", async () => {
      view.editDraft = { sha: mr.sha, title: title.value, description: desc.value, draft: draft.checked, labels: labels.value, assignees: assignees.value, reviewers: reviewers.value };
      const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
      const items = [];
      if (title.value.trim() !== was.title.trim()) items.push({ kind: "edit", field: "title", value: title.value });
      if (desc.value.trim() !== was.description.trim()) items.push({ kind: "edit", field: "description", value: desc.value });
      if (draft.checked !== was.draft) items.push({ kind: "edit", field: "draft", value: draft.checked });
      for (const [field, box] of [["labels", labels], ["assignees", assignees], ["reviewers", reviewers]]) if (!same(split(box.value), was[field])) items.push({ kind: "edit", field, value: split(box.value) });
      if (!items.length) { said.textContent = "Nothing is changed."; return; }
      close();
      if (await sheet(items, "Change this request")) view.editDraft = null;
    });
    const row = (label, node, note) => el("label", { class: "mrs-edit-row" }, el("span", { class: "mrs-edit-label" }, label), node, note ? el("span", { class: "dim small" }, note) : "");
    const back = el("div", { class: "mrs-sheet-back", role: "dialog", "aria-modal": "true", "aria-label": "Edit this request" },
      el("div", { class: "mrs-sheet card mrs-edit" }, el("h3", {}, "Edit this request"),
        el("p", { class: "dim small" }, "Nothing goes until you have seen exactly what changes on the next sheet and pressed Send."),
        row("Title", title), el("label", { class: "mrs-edit-row mrs-edit-check" }, draft, el("span", {}, "Draft (not ready to merge)")),
        row("Description", desc), row("Labels", labels), row("Assignees", assignees), row("Reviewers", reviewers, "The whole list: a name taken out is no longer asked."),
        said, el("div", { class: "start-actions" }, next, el("button", { type: "button", id: "mrs-edit-cancel", onclick: close }, "Cancel"))));
    document.addEventListener("keydown", onKey);
    document.body.append(back);
    title.focus();
  };

  // ---- looking again at the comments you made: only the threads you began that the author answered or changed code for
  const againCard = () => {
    const d = view.data, threads = d.mr.threads, cands = d.again || [], running = busy("rereview");
    const results = ((d.state.rereview || {}).results || []).filter(x => threads.some(t => t.id === x.tid));
    if (!cands.length && !results.length && !running) return "";
    const thread = tid => threads.find(t => t.id === tid) || {};
    const whereBtn = tid => { const t = thread(tid); return t.path ? el("button", { type: "button", class: "mr-where", onclick: () => { view.file = t.path; view.panels.delete("files"); showTab("files"); } }, `${t.path}:${t.line || ""}`) : el("span", { class: "chip route" }, "general"); };
    const picks = new Map();
    const label = n => n ? `Re-review ${n} addressed comment${n === 1 ? "" : "s"}` : "Nothing ticked";
    const go = el("button", { type: "button", class: "primary", id: "mrs-again", disabled: running || !cands.length,
      onclick: () => startRun(go, "Looking again…", "again", { tids: [...picks].filter(([, b]) => b.checked).map(([t]) => t) }, "rereview") }, running ? spun("Looking again…") : label(cands.length));
    const rows = cands.map(c => {
      const box = el("input", { type: "checkbox", class: "mrs-again-pick", "aria-label": "Re-review this comment" });
      box.checked = true;
      box.addEventListener("change", () => { const n = [...picks.values()].filter(b => b.checked).length; go.disabled = running || !n; if (!running) go.textContent = label(n); });
      picks.set(c.tid, box);
      return el("div", { class: "mrs-again-row" }, box, whereBtn(c.tid), c.why.map(w => el("span", { class: "chip route" }, MRS_AGAIN_WHY[w] || w)),
        el("span", { class: "dim small" }, ((thread(c.tid).notes || [])[0] || {}).body ? ((thread(c.tid).notes[0].body).split("\n")[0].slice(0, 90)) : ""));
    });
    const card = x => {
      const st = d.state.replies[x.tid] || {};
      const [word, chip] = MRS_AGAIN_VERDICT[x.verdict] || MRS_AGAIN_VERDICT.unclear;
      const reply = el("textarea", { class: "mr-draft", rows: 3, "aria-label": "Your reply", spellcheck: "true", placeholder: "Your reply to this thread" });
      reply.value = st.text || "";
      let saving = 0;
      reply.addEventListener("input", () => { clearTimeout(saving); saving = setTimeout(() => api1("draft", { tid: x.tid, text: reply.value }).catch(() => {}), 500); });
      const send = el("button", { type: "button", class: "mrs-again-reply", onclick: async () => {
        await api1("draft", { tid: x.tid, text: reply.value });
        await sheet([{ kind: "reply", tid: x.tid }], "Send this reply");
      } }, "Post reply…");
      const t = thread(x.tid);
      const resolve = el("button", { type: "button", class: x.resolve && !t.resolved ? "primary mrs-again-resolve" : "mrs-again-resolve", onclick: async () => {
        await sheet([{ kind: "resolve", tid: x.tid, on: !t.resolved }], t.resolved ? "Reopen this thread" : "Resolve this thread");
      } }, t.resolved ? "Reopen…" : "Resolve…");
      return el("div", { class: "card mrs-again-card", "data-tid": x.tid }, el("div", { class: "mrs-pending-head" }, whereBtn(x.tid), el("span", { class: "chip " + chip }, word),
        t.resolved ? el("span", { class: "chip route" }, "resolved") : ""), x.summary ? el("p", {}, x.summary) : "",
        x.verdict === "nochange" ? "" : el("div", { class: "mr-reply" }, reply, el("div", { class: "start-actions" }, send, resolve)));
    };
    const res = d.state.rereview || {};
    return el("div", { class: "card mrs-again", id: "mrs-again-card" }, el("div", { class: "mr-rec-head" }, el("strong", {}, "Your comments, again")),
      el("p", { class: "dim small" }, "The comments you made that the author has answered, or whose file has changed since. Tatty looks only at those threads and only at whether each one is dealt with: it doesn't review anything else. Nothing is sent until you confirm."),
      rows.length ? el("div", { class: "mrs-again-list" }, rows) : "",
      el("div", { class: "start-actions" }, go, running ? el("button", { type: "button", onclick: () => api1("cancel", { tid: "rereview" }) }, "Stop") : "",
        running ? el("span", { class: "dim small mr-step", "data-step": "rereview" }, view.steps.rereview || "Starting") : "",
        res.model && !running ? el("span", { class: "dim small" }, `${res.model}${res.cost ? " · $" + res.cost.toFixed(2) : ""}`) : ""),
      res.error ? el("p", { class: "st missing" }, res.error) : "", results.map(card));
  };

  // ---- the review
  const reviewTab = () => {
    const d = view.data, rev = d.state.review, running = busy("review");
    const go = depth => { const btn = el("button", { type: "button", class: depth === "quick" ? "primary" : "", id: "mrs-review-" + depth, disabled: running || !d.mr,
      onclick: () => startRun(btn, "Reviewing…", "review", { depth }, "review") },
      depth === "quick" ? (running ? spun("Reviewing…") : rev ? "Review again (quick)" : "Review this (quick)") : "Deep review");
    return btn; };
    const run = el("div", { class: "mrs-run card" }, el("div", { class: "start-actions" }, go("quick"), go("deep"),
      running ? el("button", { type: "button", onclick: () => api1("cancel", { tid: "review" }) }, "Stop") : "",
      running ? el("span", { class: "dim small mr-step", "data-step": "review" }, view.steps.review || "Starting") : ""),
      el("p", { class: "dim small" }, "Quick: one reader, a small budget. Deep: a bigger budget and helpers, so it costs more. Either reads the changed files and writes comments for you to keep or drop. Nothing is sent until you confirm."),
      rev && rev.error ? el("p", { class: "st missing" }, rev.error) : "");
    const summary = rev && rev.summary ? el("div", { class: "card mrs-summary" }, el("div", { class: "mr-rec-head" }, el("strong", {}, "Tatty's reading"),
      el("span", { class: "chip " + (rev.risk === "high" ? "bad" : rev.risk === "low" ? "done" : "todo") }, `${rev.risk} risk`),
      el("span", { class: "dim small" }, `${rev.depth} · ${rev.model}${rev.cost ? " · $" + rev.cost.toFixed(2) : ""}`)), mdNode(rev.summary),
      (rev.questions || []).length ? el("div", {}, el("h4", {}, "Questions for the author"), el("ul", {}, rev.questions.map(q => el("li", {}, q)))) : "") : "";
    const drafts = pending();
    const checks = new Map();
    const list = drafts.map(p => {
      const box = el("input", { type: "checkbox", "aria-label": "Send this comment", class: "mrs-keep" });
      box.checked = !view.ticked || view.ticked.has(p.cid);
      box.addEventListener("change", () => { view.ticked = new Set([...checks].filter(([, b]) => b.checked).map(([c]) => c)); sendBtn.disabled = !view.ticked.size; sendBtn.textContent = label(view.ticked.size); });
      checks.set(p.cid, box);
      const where = p.path ? el("button", { type: "button", class: "mr-where", onclick: () => { view.file = p.path; view.panels.delete("files"); showTab("files"); } }, `${p.path}:${p.side === "old" ? p.oldLine : p.line || ""}`) : el("span", { class: "chip route" }, "general");
      const c = pendingCard(p);
      c.querySelector(".mrs-pending-head").prepend(box, where);
      return c;
    });
    const label = n => n ? `Send ${n} comment${n === 1 ? "" : "s"} as a review…` : "Nothing ticked";
    const initial = drafts.filter(p => !view.ticked || view.ticked.has(p.cid)).length;
    const sendBtn = el("button", { type: "button", class: "primary", id: "mrs-send-review", disabled: !initial, onclick: async () => {
      const items = [...checks].filter(([, b]) => b.checked).map(([cid]) => ({ kind: "comment", cid }));
      if (items.length && await sheet(items, `Send ${items.length} comment${items.length === 1 ? "" : "s"} as one review`)) view.ticked = null;
    } }, label(initial));
    const failedOnes = drafts.filter(p => p.status === "failed");
    return el("div", {}, run, againCard(), summary,
      el("div", { class: "mr-bar-top" }, el("strong", {}, `${drafts.length} comment${drafts.length === 1 ? "" : "s"} waiting`), drafts.length ? sendBtn : ""),
      failedOnes.length ? el("p", { class: "st missing" }, `${failedOnes.length} didn't go: ${failedOnes[0].error || "the host refused it"}. They are still here.`) : "",
      drafts.length ? list : el("p", { class: "dim pad" }, "No comments waiting. Pick lines on the Files tab and press Comment, or run a review."));
  };

  // ---- the pipeline: its jobs, a job's log, and what can be done about one that failed
  // A job's log is read from the host when it is opened (GET /api/mrs/job), drawn once as text with the lines that look like
  // errors marked, and scrolled to the last of them. From a failed job: Work on it with Claude (your own request: the log goes
  // to the session beside the page), Ask Tatty about it (anyone's), or Rerun, which goes through the confirm sheet.
  const checksOf = () => (view.data.mr && view.data.mr.checks) || [];
  const STATUS_WORD = { failed: "failed", running: "running", passed: "passed", skipped: "skipped" };
  const openJob = jid => {  // (showing the tab draws the job open in it)
    view.job = jid || "";
    if (view.tab !== "checks") { history.replaceState(null, "", mrsHref(key, "checks")); showTab("checks"); } else drawJob();
  };

  const askJob = async c => {
    view.ask = view.ask || { open: true };
    view.ask.open = true;
    view.side = "ask";
    try {
      const r = await api1("chat", { context: { job: c.id }, new: true });
      const cv = chatView(r.chat.id, { bare: true, placeholder: "Ask about this job…  (Enter sends)", empty: `Ask about ${c.name}. Tatty reads its log and the changed files, and can't change anything.` });
      view.ask.chat = cv; view.ask.id = r.chat.id;
      drawAsk();
      if (cv.setText) cv.setText(c.status === "failed" ? `Why did ${c.name} fail, and is it this change's fault?` : `What does ${c.name} do?`);
      cv.focus();
    } catch (e) { alert(mrsErr(e)); }
  };

  const workJob = async (c, note) => {
    note.textContent = "";
    let r;
    try { r = await api1("work/job", { job: c.id }); }
    catch (e) { note.textContent = mrsErr(e); if (e.data && e.data.switch) openWork(); return; }
    openWork();
    await ensureWork();
    if (view.work && view.work.chat) { view.work.chat.send(r.message); note.textContent = "Sent to Work with Claude, beside this page."; }
    else note.textContent = (view.work && view.work.error) || "The session couldn't start.";
  };

  const logView = (c, got) => {
    const errs = new Set(got.errors), pre = el("pre", { class: "mrs-log", tabindex: "0", "aria-label": `The log of ${c.name}` });
    let run = [];
    const flush = () => { if (run.length) { pre.append(run.join("\n") + "\n"); run = []; } };
    got.lines.forEach((ln, i) => { if (errs.has(i)) { flush(); pre.append(el("span", { class: "mrs-log-err", "data-ln": i }, ln + "\n")); } else run.push(ln); });
    flush();
    return pre;
  };

  function drawJob() {
    const panel = panelOf("checks");
    if (!panel) return;
    for (const r of panel.querySelectorAll(".mrs-job")) { const on = r.dataset.id === view.job; r.classList.toggle("on", on); r.setAttribute("aria-expanded", String(on)); }
    const old = panel.querySelector(".mrs-joblog");
    if (old) old.remove();
    const c = checksOf().find(x => x.id === view.job);
    const row = c && panel.querySelector(`.mrs-job[data-id="${CSS.escape(c.id)}"]`);
    if (!c || !row) return;
    const note = el("span", { class: "dim small", id: "mrs-job-said" });
    const body = el("div", { class: "mrs-joblog-body" }, el("p", { class: "dim small" }, ...spun("Reading the log…")));
    const acts = [];
    if (c.status === "failed" && own() && view.data.work) acts.push(el("button", { type: "button", class: "primary", id: "mrs-job-work", onclick: () => workJob(c, note) }, "Work on it with Claude"));
    acts.push(el("button", { type: "button", id: "mrs-job-ask", onclick: () => askJob(c) }, "Ask Tatty about it"));
    if (c.status !== "running" && c.id && c.run) acts.push(el("button", { type: "button", id: "mrs-job-rerun", onclick: () => sheet([{ kind: "retry", job: c.id }], `Run ${c.name} again`) }, "Rerun…"));
    const again = el("button", { type: "button", class: "linkish", id: "mrs-job-again", onclick: () => load(true) }, "Read again");
    const box2 = el("div", { class: "card mrs-joblog", "data-job": c.id }, el("div", { class: "start-actions" }, acts, again,
      c.url ? el("a", { class: "linkish", href: c.url, target: "_blank", rel: "noopener" }, "Open it on the host ↗") : "", note), body);
    row.after(box2);
    const load = async force => {
      body.replaceChildren(el("p", { class: "dim small" }, ...spun("Reading the log…")));
      let got;
      try { got = await api("/api/mrs/job?key=" + enc(key) + "&id=" + enc(c.id) + (force ? "&force=1" : "")); }
      catch (e) { if (box2.isConnected) body.replaceChildren(el("p", { class: "st missing" }, mrsErr(e))); return; }
      if (!box2.isConnected) return;
      const pre = logView(c, got);
      const jump = got.errors.length ? el("button", { type: "button", class: "linkish", id: "mrs-job-first", onclick: () => { const f = pre.querySelector(".mrs-log-err"); if (f) pre.scrollTop = f.offsetTop - pre.offsetTop - 40; } }, "First error") : "";
      body.replaceChildren(el("div", { class: "dim small mrs-log-head" }, got.cut ? `The last ${got.lines.length} lines` : `${got.lines.length} lines`,
        got.errors.length ? ` · ${got.errors.length} look like errors ` : " · nothing in it looks like an error ", jump), pre);
      const last = [...pre.querySelectorAll(".mrs-log-err")].pop();
      requestAnimationFrame(() => { pre.scrollTop = last ? last.offsetTop - pre.offsetTop - pre.clientHeight / 3 : pre.scrollHeight; });
    };
    if (c.log) load(false);
    else body.replaceChildren(el("p", { class: "dim small" }, "This check comes from outside the repository's pipeline: its output is on the page it links to."));
  }

  const checksTab = () => {
    const mr = view.data.mr, checks = checksOf();
    const failed = checks.filter(c => c.status === "failed");
    const runs = [...new Set(failed.filter(c => c.id && c.run).map(c => c.run))];
    const rerun = runs.length ? el("button", { type: "button", id: "mrs-rerun-failed", onclick: () => sheet(runs.map(r => ({ kind: "retry", run: r })), "Run the failed jobs again") },
      `Rerun ${failed.length === 1 ? "the failed job" : "the " + failed.length + " failed jobs"}…`) : "";
    const order = { failed: 0, running: 1, passed: 2, skipped: 3 };
    const rows = [...checks].sort((a, b) => (order[a.status] ?? 4) - (order[b.status] ?? 4)).map(c =>
      el("button", { type: "button", class: "mrs-job job " + c.status, "data-id": c.id || "", "aria-expanded": "false", disabled: !c.id && !c.url,
        onclick: () => { if (!c.id) { if (c.url) window.open(c.url, "_blank", "noopener"); return; } view.job = view.job === c.id ? "" : c.id; drawJob(); } },
        el("span", { class: "dot", "aria-hidden": "true" }), el("strong", {}, c.name), el("span", { class: "dim small" }, ` ${STATUS_WORD[c.status] || c.status}${c.note ? " · " + c.note : ""}`),
        c.id ? "" : el("span", { class: "dim small" }, " · outside check ↗")));
    const word = failed.length ? `${failed.length} of ${checks.length} failed` : checks.some(c => c.status === "running") ? "Running" : "All passed";
    return el("div", { class: "mrs-checks" }, el("div", { class: "mr-bar-top" }, el("strong", {}, word), rerun,
      mr.pipeline && mr.pipeline.url ? el("a", { class: "linkish", href: mr.pipeline.url, target: "_blank", rel: "noopener" }, "Open the pipeline ↗") : "",
      checks.some(c => c.status === "running") ? el("span", { class: "dim small" }, "Read again every 30 s while a job runs.") : ""),
      checks.length ? el("div", { class: "mrs-jobs" }, rows) : el("p", { class: "dim pad" }, "No pipeline jobs on this request."));
  };

  // ---- the page
  const MARK = () => (view.data.kind === "github" ? "#" : "!");
  const tabLabel = k => {
    const d = view.data, mr = d.mr, nPend = pending().length;
    const nFail = (mr.checks || []).filter(c => c.status === "failed").length, nRun = (mr.checks || []).filter(c => c.status === "running").length;
    return k === "files" ? `Files · ${mr.files.length}` : k === "discussion" ? `Discussion · ${mr.threads.filter(mrOpen).length}`
      : k === "checks" ? `Checks${nFail ? " · " + nFail + " failed" : nRun ? " · running" : ""}`
      : k === "review" ? `Review${nPend ? " · " + nPend + " draft" + (nPend === 1 ? "" : "s") : ""}${(d.again || []).length ? " · " + d.again.length + " to re-check" : ""}` : "Overview";
  };
  function draw() {
    const d = view.data;
    if (!d) return;
    mrPopHide();
    root.classList.toggle("still", !mrMotion());
    const mr = d.mr;
    view.panels = new Map();
    const back = el("div", { class: "mrs-back small" }, el("a", { href: "#mrs" }, "← Merge requests"),
      d.feature ? [el("span", { class: "dim" }, " · "), el("a", { href: featureHref(d.feature), id: "mrs-feature" }, "← " + d.feature)] : "");
    if (!mr) {
      root.replaceChildren(back, el("div", { class: "card" }, el("p", {}, d.why || "This merge request couldn't be read.")),
        el("div", { class: "start-actions" }, el("button", { type: "button", id: "mrs-refresh", onclick: () => reload(true) }, "Refresh")));
      return;
    }
    const st = mr.stats || { add: 0, del: 0, files: mr.files.length };
    const mine = own() && mr.state === "opened";
    const hero = el("div", { class: "mr-hero " + (mr.state || "") },
      el("div", { class: "mr-hero-top" }, el("h2", {}, mr.title || "Merge request", el("span", { class: "dim mr-id" }, ` ${MARK()}${mr.id}`)),
        el("span", { class: "mr-links" }, mr.url ? el("a", { class: "go-btn", id: "mrs-go", href: mr.url, target: "_blank", rel: "noopener" }, "Go to MR") : "",
          el("button", { type: "button", id: "mrs-refresh", onclick: () => reload(true) }, "Refresh"),
          mine ? el("button", { type: "button", id: "mrs-edit", title: "Change its title, description, draft mark, labels, assignees or reviewers", onclick: editSheet }, "Edit…") : "",
          d.work ? el("button", { type: "button", class: "primary", id: "mrs-work-open", title: "Open a session beside this page that works on your branch with you", onclick: openWork }, "Work on it") : "",
          el("button", { type: "button", id: "mrs-ask-open", onclick: () => ask(null) }, "Ask Tatty"))),
      el("div", { class: "mr-meta" }, mr.state ? el("span", { class: "chip " + (MR_STATE_CHIP[mr.state] || "todo") }, mr.state) : "", mr.draft ? el("span", { class: "chip todo" }, "draft") : "",
        mr.author ? mrWho(mr.author) : "", mr.source ? el("span", { class: "mr-branches" }, el("code", {}, mr.source), " → ", el("code", {}, mr.target)) : "",
        d.roles.map(x => el("span", { class: "chip route" }, MRS_ROLE[x] || x)),
        el("span", { class: "dim small mr-stats" }, `${st.files} file${st.files === 1 ? "" : "s"} `, el("span", { class: "add" }, "+" + st.add), " ", el("span", { class: "del" }, "−" + st.del),
          mr.commits ? ` · ${mr.commits} commit${mr.commits === 1 ? "" : "s"}` : "", mr.updated ? ` · updated ${mrWhen(mr.updated)}` : "")),
      el("div", { class: "mr-signals", id: "mrs-signals" }, signals(mr)));
    const tabs = ["overview", "files", "discussion", ...((mr.checks || []).length ? ["checks"] : []), "review"];
    if (view.tab === "checks" && !tabs.includes("checks")) view.tab = "overview";
    const main = el("div", { class: "mrs-main-col" }, back, hero,
      d.why ? el("p", { class: "st missing", id: "mrs-why" }, d.why) : "",
      el("div", { class: "mr-tabs", role: "tablist" }, tabs.map(k => el("button", { type: "button", role: "tab", "data-tab": k, class: view.tab === k ? "on" : "", "aria-selected": String(view.tab === k),
        onclick: () => { history.replaceState(null, "", mrsHref(key, k)); showTab(k); } }, tabLabel(k)))),
      el("div", { class: "mr-body" }));
    const askCol = el("aside", { class: "mrs-ask card", hidden: true });
    root.replaceChildren(main, askCol);
    showTab(view.tab);
    drawAsk();
  }

  // the status pills, where the checks pill opens the Checks tab and a job in its card opens that job
  const signals = mr => {
    const out = mrSignals(mr, true, c => openJob(c.id));
    const pill = out.find(n => n.classList && n.classList.contains("checks"));
    if (pill && (mr.checks || []).length) pill.addEventListener("click", () => { const f = (mr.checks || []).find(c => c.status === "failed" && c.id); if (f && !view.job) view.job = f.id; openJob(view.job); });
    return out;
  };
  const bodyOf = tab => (tab === "files" ? filesTab() : tab === "discussion" ? discussion() : tab === "review" ? reviewTab() : tab === "checks" ? checksTab()
    : el("div", {}, el("div", { class: "card" }, mrPeopleBlock(view.data.mr)), mrOverviewTab(view.data.mr)));

  // A tab is drawn the first time it is shown and kept (hidden) while another is: going back to it is showing it again, with its
  // scroll, the file open in it and what is typed in it. Only what a read changes draws a tab again (see light and reload).
  function showTab(tab) {
    const body = root.querySelector(".mr-body");
    if (!view.data || !view.data.mr || !body) return draw();
    mrPopHide();
    view.tab = tab;
    for (const b of root.querySelectorAll(".mr-tabs button")) { const on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); }
    let panel = view.panels.get(tab);
    if (!panel || !panel.isConnected) {
      panel = el("div", { class: "mrs-panel", "data-panel": tab }, bodyOf(tab));
      const old = view.panels.get(tab);
      if (old && old.isConnected) old.replaceWith(panel); else body.append(panel);
      view.panels.set(tab, panel);
    }
    for (const p of body.children) p.hidden = p !== panel;
    if (tab === "checks" && view.job && !panel.querySelector(".mrs-joblog")) drawJob();
  }
  const drawBody = () => { view.panels.delete(view.tab); for (const p of root.querySelectorAll(".mr-body > .mrs-panel")) if (!view.panels.has(p.dataset.panel)) p.remove(); showTab(view.tab); };
  const relabel = () => { for (const b of root.querySelectorAll(".mr-tabs button")) b.textContent = tabLabel(b.dataset.tab); };

  async function reload(force) {
    let d;
    try { d = await api("/api/mrs/one?key=" + enc(key) + (force ? "&force=1" : "")); }
    catch (e) { if (!view.data) root.replaceChildren(el("p", { class: "st missing pad" }, mrsErr(e))); return; }
    if (view !== mrsView || !box.isConnected) return;
    // A read that comes back the same as what is drawn changes nothing, so nothing is drawn: the forced read on opening and the
    // events that end in a read mostly find nothing new, and a redraw in the middle of a click or a session helps no one.
    root.classList.toggle("still", !mrMotion()); // (the Motion switch, even when the read changes nothing to draw)
    pipeWatch(d);
    const sig = mrSig(d);
    if (view.data && sig === view.drawnSig) return;
    const ciOnly = m => m && mrSig({ ...m, checks: 0, pipeline: 0, mergeable: 0, updated: 0 });
    const was = view.data;
    const pipeOnly = was && was.mr && d.mr && mrSig(was.mr) !== mrSig(d.mr) && ciOnly(was.mr) === ciOnly(d.mr) && mrSig(was.roles) === mrSig(d.roles)
      && root.querySelector(".mr-body") && !(was.mr.checks || []).length === !(d.mr.checks || []).length;
    // (only the pipeline moved, a job ran or a rerun began: drawn even while someone types, as nothing they type in is drawn again)
    if (!pipeOnly && mrsTyping(root)) { view.later = true; return; }  // (drawn when the person leaves the box: see the focusout below)
    const sameMr = was && was.mr && d.mr && mrSig(was.mr) === mrSig(d.mr) && mrSig(was.roles) === mrSig(d.roles);
    view.data = d;
    view.drawnSig = sig;
    view.reads = (view.reads || 0) + 1;
    if (pipeOnly) {  // the pills, the Checks tab and the tab names, nothing else
      const sigs = root.querySelector("#mrs-signals");
      if (sigs) { mrPopHide(); sigs.replaceChildren(...signals(d.mr)); }
      const p = view.panels.get("checks");
      if (p) { p.remove(); view.panels.delete("checks"); }
      if (view.tab === "checks") showTab("checks");
      relabel();
      apply(was);
      if (mrSig(was.work) !== mrSig(d.work)) { const w = root.querySelector("#mrs-work-open"); if (w) w.hidden = !d.work; drawAsk(); }
      return;
    }
    if (sameMr && root.querySelector(".mr-body")) {  // the request is as drawn: only what Tatty keeps changed (or the work strip)
      view.data.mr = was.mr;
      apply(was);
      if (mrSig(was.work) !== mrSig(d.work)) { const w = root.querySelector("#mrs-work-open"); if (w) w.hidden = !d.work; drawAsk(); }
      return;
    }
    draw();
  }

  // What Tatty keeps changed (a recommendation, a tick, a draft, who is working): the cards that differ are drawn again, the
  // other tabs only if what they show changed. Nothing here asks the host or git.
  function apply(was) {
    const d = view.data, before = (was.state && was.state.replies) || {}, now = d.state.replies, wasBusy = new Set(was.busy || []);
    const ids = new Set([...Object.keys(before), ...Object.keys(now), ...wasBusy, ...d.busy]);
    for (const id of ids) if (mrSig(before[id]) !== mrSig(now[id]) || wasBusy.has(id) !== d.busy.includes(id)) paintThread(id);
    updateBar();
    const other = ["pending", "review", "rereview"].some(k => mrSig(was.state[k]) !== mrSig(d.state[k])) || ["review", "rereview"].some(k => wasBusy.has(k) !== d.busy.includes(k))
      || mrSig(was.again) !== mrSig(d.again);
    if (other) {
      for (const k of ["files", "review"]) if (k !== view.tab) { const p = view.panels.get(k); if (p) p.remove(); view.panels.delete(k); }
      if (view.tab === "files" || view.tab === "review") drawBody();
    }
    relabel();
    if (view.pending && view.waitFor && !view.waitFor.some(id => d.busy.includes(id))) startChanges();
  }
  // While a job runs the request is read again every 30 s (when the window is seen), so its end shows without a Refresh.
  function pipeWatch(d) {
    clearTimeout(view.pipeTimer);
    const m = d && d.mr;
    if (!m || !((m.checks || []).some(c => c.status === "running") || (m.pipeline || {}).status === "running")) return;
    view.pipeTimer = setTimeout(() => { if (view !== mrsView || !box.isConnected) return; if (document.hidden) pipeWatch(view.data); else reload(true); }, 30000);
  }
  const light = async () => {
    if (!view.data || !view.data.mr) return reload(false);
    let got;
    try { got = await api("/api/mrs/state?key=" + enc(key)); } catch { return; }
    if (view !== mrsView || !box.isConnected || !view.data) return;
    const was = { ...view.data, state: view.data.state, busy: view.data.busy };
    view.data = { ...view.data, state: got.state, busy: got.busy };
    view.steps = { ...view.steps, ...got.step };
    apply(was);
    view.drawnSig = null;  // (the next full read compares against what is shown now, not what was read before)
  };
  root.addEventListener("focusout", e => {
    if (!/^(TEXTAREA|INPUT)$/.test(e.target.tagName) || !view.later) return;
    setTimeout(() => { if (!mrsTyping(root) && view.later) { view.later = false; reload(false); } }, 0);
  });

  // a chat's "Add as comment" button (chat.js): the block becomes comments waiting to be sent
  const onAdd = async e => {
    const { key: k, comments, button } = e.detail;
    if (k !== key) return;
    try {
      for (const c of comments) if (c && c.body) await api1("comment", { op: "add", path: String(c.path || ""), line: Number(c.line) || 0, side: "new", body: String(c.body), from: "chat" });
      if (button) { button.textContent = "Added: see Review"; button.disabled = true; }
      reload(false);
    } catch (err) { alert(mrsErr(err)); }
  };
  document.addEventListener("mrs-add-comment", onAdd);
  const stop = view.stop;
  view.stop = () => { stop(); document.removeEventListener("mrs-add-comment", onAdd); };

  // looking at it clears what was news
  api1("seen", {}).catch(() => {});
  await reload(false);
  reload(true);
}

// In a request's chat (chat.js): a fenced tatty-comment block (one {path, line, body}, or a list) gets an "Add as comment" button.
function mrCommentButtons(body, chat) {
  for (const pre of body.querySelectorAll('pre[data-lang="tatty-comment"]')) {
    let got;
    try { got = JSON.parse(pre.textContent); } catch { continue; }
    const comments = (Array.isArray(got) ? got : [got]).filter(c => c && typeof c === "object" && c.body);
    if (!comments.length) continue;
    pre.after(el("button", { type: "button", class: "mrs-add-comment", onclick: e => document.dispatchEvent(new CustomEvent("mrs-add-comment", { detail: { key: chat.mr, comments, button: e.currentTarget } })) },
      `Add as comment${comments.length === 1 ? "" : "s"}`));
  }
}
