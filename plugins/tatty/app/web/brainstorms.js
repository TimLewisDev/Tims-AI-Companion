// Design mode's Brainstorm (#brainstorms, #brainstorm/<name>, #brainstorm/<name>/<section>).
// A brainstorm is a feature talked through with Tatty a section at a time (server.py, "brainstorm";
// app/brainstorm.py writes its files). The feature is an Overview and its sections, each mostly written
// text with a short summary and its open questions. Three pages, as the layout board chose
// (docs/brainstorm/layouts.html): the list (Cards or Rows, the person's choice), the feature (a rail of
// its parts, a preview of the one picked, the whole feature's planning session) and a section (the
// contents rail, its text on the notepad, its planning session). A session's chat is chat.js's chatView;
// its replies' quick picks are drawn here, and so is the note under a reply that changed the text
// (brainstormNote, which chat.js calls). Nothing here writes a file: every change is a call to the server.
// Uses app.js's el, api and mdNode, features.js's pageEls, ago, chip, copyable, pickRoot, openSidePanel
// and closeSidePanel, stories.js's pickFile, documents.js's documentHref, notepad.js's makeNotepad and
// chat.js's chatView.
"use strict";

const brainstormHref = (name, section) => "#brainstorm/" + encodeURIComponent(name) + (section ? "/" + encodeURIComponent(section) : "");
const BS_STATUS = { proposed: "proposed", idea: "idea", drafting: "drafting", agreed: "agreed", overview: "" };
const bsStatusChip = st => st && st !== "overview" ? el("span", { class: "chip bs-st-" + st }, BS_STATUS[st]) : "";
const bsDot = st => el("span", { class: "bs-dot bs-st-" + st, title: BS_STATUS[st] || "the whole feature" });
const bsMe = Math.random().toString(36).slice(2, 10); // this window: its own changes aren't news to it
const bsUndone = new Set(); // the replies whose change was undone here (their Undo is gone)

// The note under a planning session's reply (chat.js's chatMessage calls it): what was written, with Undo on
// the newest rewrite, or why the update couldn't be applied.
function brainstormNote(m, chat) {
  const on = chat.brainstorm || {};
  if (m.blockError) return el("div", { class: "bs-note bad small" }, "Couldn't apply this update: " + m.blockError);
  if (m.resolved) return el("div", { class: "bs-note small" }, el("span", { class: "bs-ok" }, "✓ Agreed: the answer waits in the tray to be worked into the text"));
  if (!m.applied) return "";
  const what = m.applied.what || [];
  const words = [what.includes("text") ? "Text rewritten" : "", what.includes("summary") ? "summary" : "",
    what.includes("questions") ? "open questions" : "", what.includes("status") ? "status" : "",
    ...what.filter(w => /proposed$|for other sections$/.test(w))].filter(Boolean);
  const last = [...chat.messages].reverse().find(x => x.applied && (x.applied.what || []).includes("text"));
  const canUndo = what.includes("text") && last === m && !bsUndone.has(m.ts);
  const undo = canUndo ? el("button", { type: "button", class: "bs-undo", onclick: async e => {
    e.target.disabled = true;
    try {
      await api("/api/brainstorm", { name: on.name, action: "undo", section: on.section, client: bsMe });
      bsUndone.add(m.ts);
      e.target.replaceWith(el("span", { class: "dim" }, "Undone"));
    } catch (err) { e.target.disabled = false; e.target.title = String(err.message || err); }
  } }, "Undo") : "";
  return el("div", { class: "bs-note small" }, el("span", { class: "bs-ok" }, "✓ " + (words.length ? words.join(", ") : "Updated")), undo);
}

const { renderBrainstorms, renderBrainstorm } = (() => {
  let current = null; // the page drawn now: {name, section, reload()}
  // answers being written under open questions ("<brainstorm>|<part>|<question>" -> the text), kept while you go to
  // another section and back (for as long as the window is open)
  const bsAnswerDrafts = new Map();

  // ----------------------------------------------------------- the list

  async function renderBrainstorms(box) {
    current = { name: null, reload: () => renderBrainstorms(box) };
    closeSidePanel();
    box.replaceChildren(el("p", { class: "dim pad" }, "Looking for brainstorms…"));
    let d;
    try { d = await api("/api/brainstorms"); } catch (e) { box.replaceChildren(el("p", { class: "st missing pad" }, String(e.message || e))); return; }
    if (!current || current.name !== null) return;
    const view = localStorage.getItem("tt-brainstorms-view") === "rows" ? "rows" : "cards";
    const open = () => openSidePanel("New brainstorm", msg => newForm(d, msg));
    const seg = el("div", { class: "bs-seg", role: "group", "aria-label": "Show as" },
      ...[["cards", "Cards"], ["rows", "Rows"]].map(([v, label]) => el("button", { type: "button", class: v === view ? "on" : "", "aria-pressed": String(v === view),
        onclick: () => { localStorage.setItem("tt-brainstorms-view", v); renderBrainstorms(box); } }, label)));
    const head = el("div", { class: "home-head" },
      el("div", {}, el("h2", {}, "Brainstorm"),
        el("div", { class: "dim small root-line" }, "Talk a feature through a section at a time, then export it as a design document. In ", copyable(d.folder))),
      el("div", { class: "actions" }, seg,
        el("button", { type: "button", class: "primary", id: "new-brainstorm", disabled: !d.isSet, onclick: open }, "New brainstorm…")));
    const warn = !d.isSet
      ? el("div", { class: "card toolbox-missing" }, el("strong", {}, "Choose Tatty's root folder first. "),
        "Brainstorms live in its brainstorms folder. ", el("button", { type: "button", onclick: () => pickRoot(d) }, "Choose…"))
      : !d.claude ? el("div", { class: "card toolbox-missing" }, "There's no claude command on this machine's PATH, so the planning sessions can't answer. Connect an LLM in the Hub.") : "";
    const counts = b => ["agreed", "drafting", "idea", "proposed"].map(st => [st, b.statuses.filter(x => x === st).length]).filter(([, n]) => n)
      .map(([st, n]) => el("span", { class: "chip bs-st-" + st }, `${n} ${st}`));
    const exported = b => b.exported === "stale" ? el("span", { class: "chip bs-stale" }, "Exported · out of date")
      : b.exported === "fresh" ? el("span", { class: "chip done" }, "Exported · up to date") : el("span", { class: "chip todo" }, "Not exported");
    // right-clicking a brainstorm in the list (split.js's setContextMenu): the ways to use it
    const menu = (b, node) => setContextMenu(node, () => ({ heading: b.title, label: "Ways to use this brainstorm", items: [
      { label: "Open", ok: true, title: "Go to the brainstorm", run: () => { location.hash = brainstormHref(b.name); } },
      { label: "Copy folder path", ok: true, title: d.folder + "/" + b.name, run: () => navigator.clipboard.writeText(d.folder + "/" + b.name) },
      { label: "Delete brainstorm…", ok: !b.busy, why: "Tatty is answering in it", title: "Moves it out of the list into the brainstorms folder's .deleted; an exported document stays in Documents",
        run: async () => {
          if (!confirm(`Delete the brainstorm "${b.title}"? It leaves the list; its folder is kept in .deleted, and an exported document stays in Documents.`)) return;
          try { await api("/api/brainstorms/delete", { name: b.name }); renderBrainstorms(box); } catch (e) { alert(String(e.message || e)); }
        } }] }));
    let list;
    if (!d.brainstorms.length) {
      list = el("div", { class: "card empty-state" }, el("p", {}, "No brainstorms yet. ", el("strong", {}, "New brainstorm…"),
        " starts one, from nothing or from documents you have. Tatty asks about the feature, writes the Overview, and splits it into sections you talk through one at a time."),
        d.isSet ? el("button", { type: "button", class: "primary", onclick: open }, "New brainstorm…") : "");
    } else if (view === "rows") {
      list = el("div", { class: "bs-rows" }, el("div", { class: "bs-row bs-row-head" }, el("span", {}, "Brainstorm"), el("span", {}, "What it is"),
        el("span", {}, "Sections"), el("span", {}, "Export"), el("span", { class: "bs-when" }, "Changed")),
        ...d.brainstorms.map(b => menu(b, el("a", { class: "bs-row", href: brainstormHref(b.name) },
          el("strong", {}, b.title), el("span", { class: "bs-first" }, b.first || "—"),
          el("span", { class: "bs-dots" }, b.statuses.length ? [...b.statuses.map(bsDot), el("span", { class: "dim small" }, " " + b.statuses.length)] : el("span", { class: "dim" }, "none yet")),
          exported(b), el("span", { class: "bs-when dim" }, b.busy ? "● answering" : ago(b.updated))))));
    } else {
      list = el("div", { class: "fgrid" }, ...d.brainstorms.map(b => menu(b, el("a", { class: "fcard board-card bs-lcard", href: brainstormHref(b.name) },
        el("div", { class: "fcard-top" }, el("strong", {}, b.title), b.busy ? chip("● Answering", "live") : ""),
        el("div", { class: "bs-first" }, b.first || "Not started yet."),
        el("div", {}, b.statuses.length ? counts(b) : el("span", { class: "dim small" }, "No sections yet")),
        el("div", { class: "fcard-foot dim small" }, exported(b), " · changed ", ago(b.updated))))));
    }
    box.replaceChildren(warn, head, list);
  }

  function newForm(d, msg) {
    const name = el("input", { placeholder: "the feature, e.g. Crafting queue", "aria-label": "Brainstorm name", id: "brainstorm-name" });
    const files = [], docs = new Set();
    const fileList = el("ul", { class: "bs-picked small", id: "brainstorm-files" });
    const paintFiles = () => fileList.replaceChildren(...files.map((f, i) => el("li", {}, f, " ",
      el("button", { type: "button", class: "linkish", onclick: () => { files.splice(i, 1); paintFiles(); } }, "remove"))));
    const pick = el("button", { type: "button", onclick: async () => {
      try {
        const p = await pickFile("Choose a document to start from", files[files.length - 1] || "");
        if (p && !files.includes(p)) {
          files.push(p);
          paintFiles();
          if (!name.value) name.value = p.replace(/^.*[\\/]/, "").replace(/\.(md|markdown|txt)$/i, "");
        }
      } catch (e) { msg.textContent = String(e.message || e); }
    } }, "Add a file…");
    const docList = el("div", { class: "bs-docs small", id: "brainstorm-docs" }, el("span", { class: "dim" }, "Reading Documents…"));
    api("/api/documents").then(r => {
      docList.replaceChildren(...(r.documents.length ? r.documents.map(x => el("label", { class: "bs-doc" },
        el("input", { type: "checkbox", onchange: e => { if (e.target.checked) docs.add(x.name); else docs.delete(x.name); } }), " ", x.name))
        : [el("span", { class: "dim" }, "No documents in Documents.")]));
    }, () => docList.replaceChildren(el("span", { class: "dim" }, "Couldn't read Documents.")));
    const go = el("button", { type: "submit", class: "primary", id: "brainstorm-go" }, "Create");
    return el("form", { class: "card new-feature", id: "new-brainstorm-form", onsubmit: async e => {
      e.preventDefault();
      go.disabled = true;
      try {
        const r = await api("/api/brainstorms/new", { name: name.value, files, documents: [...docs] });
        closeSidePanel();
        location.hash = brainstormHref(r.name);
      } catch (err) { msg.textContent = String(err.message || err); go.disabled = false; }
    } },
      el("strong", {}, "New brainstorm"),
      el("div", { class: "row" }, name),
      el("div", { class: "bs-form-lbl small dim" }, "Start from (optional): Tatty reads these first"),
      el("div", { class: "row" }, pick), fileList,
      el("div", { class: "bs-form-lbl small dim" }, "From Documents"), docList,
      el("div", { class: "row" }, go),
      el("p", { class: "dim small" }, "Made in ", el("code", {}, d.folder + "/<name>"), ". The documents are copied in; the originals stay as they are."));
  }

  // ----------------------------------------------------------- shared parts

  // The bar above both pages: where you are, and (on the feature) the sections' counts and the export.
  function featureBar(B, onExport) {
    const parts = B.order.map(id => B.parts[id]);
    const n = st => parts.filter(p => p.status === st).length;
    return el("div", { class: "bs-bar" },
      el("span", { class: "bs-crumb" }, el("a", { href: "#brainstorms" }, "Brainstorm"), " › ", el("strong", {}, B.title)),
      ...["agreed", "drafting", "idea", "proposed"].filter(st => n(st)).map(st => el("span", { class: "chip bs-st-" + st }, `${n(st)} ${st}`)),
      el("span", { class: "spacer" }),
      el("button", { type: "button", id: "bs-add", onclick: () => openSidePanel("New section", msg => addForm(B, msg)) }, "+ Section"),
      el("button", { type: "button", id: "bs-sources", title: B.sources.map(s => s.name).join("\n"), onclick: () => openSidePanel("Sources", msg => sourcesPanel(B, msg)) },
        `Sources (${B.sources.length}) · Code (${B.code.length})`),
      B.exported === "stale" ? el("span", { class: "chip bs-stale", title: "Changed since the last export" }, "Exported · out of date")
        : B.exported === "fresh" ? el("a", { class: "chip done", href: documentHref(B.exports[B.exports.length - 1].doc) }, "Exported · up to date") : "",
      el("button", { type: "button", class: "primary", id: "bs-export", onclick: onExport }, "Export feature design"));
  }
  // The summary box: the part's summary, and its open questions. q (optional) makes each question something to act on:
  // q.talk(question) and q.answer(question, text) send it to the part's planning session, q.dismiss(question) sets it aside.
  const sameQ = (a, b) => { const n = s => String(s).toLowerCase().split(/\s+/).join(" ").replace(/[?. ]+$/, ""); return n(a) === n(b); };
  function sumbox(p, q) {
    const item = text => {
      if (!q) return el("li", {}, el("span", { class: "bs-q" }, text));
      const thread = (p.threads || []).find(t => sameQ(t.question, text));
      const answered = (p.answers || []).find(a => sameQ(a.question, text));
      const li = el("li", { class: "bs-qi" });
      // an answer being written survives the page drawing again (a session's reply, another window): q.drafts holds it
      const key = q.name + "|" + p.id + "|" + text;
      const answerBox = () => {
        const input = el("textarea", { class: "bs-qa-text", rows: 2, placeholder: "Your answer, in your own words…", "aria-label": "Your answer" });
        input.value = q.drafts.get(key) || "";
        const send = el("button", { type: "submit", class: "primary" }, "Send");
        const close = () => { q.drafts.delete(key); form.remove(); };
        const form = el("form", { class: "bs-qa", onsubmit: e => { e.preventDefault(); if (input.value.trim()) { const a = input.value.trim(); close(); q.answer(text, a); } } },
          input, el("div", { class: "bs-qa-acts" }, send, el("button", { type: "button", onclick: close }, "Cancel")));
        input.addEventListener("input", () => q.drafts.set(key, input.value));
        input.addEventListener("focus", () => { q.focus.key = key; });
        // (a box taken away by the page drawing again keeps its focus for the box drawn in its place)
        input.addEventListener("blur", () => setTimeout(() => { if (input.isConnected && q.focus.key === key) q.focus.key = ""; }));
        input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } if (e.key === "Escape") close(); });
        return { form, input };
      };
      li.append(el("span", { class: "bs-q" }, text),
        answered ? el("span", { class: "chip done bs-q-mark", title: answered.answer }, "✓ Answered") : "",
        thread && !answered ? el("span", { class: "chip bs-q-mark" + (thread.busy ? " live" : ""), title: "A thread is open on it" }, thread.busy ? "● In a thread" : "In a thread") : "",
        el("span", { class: "bs-q-acts" },
          el("button", { type: "button", class: "linkish bs-q-talk", title: thread ? "Go to its thread" : "Talk it through in a thread of its own, beside the planning session (several can run at once)", onclick: () => q.talk(text) }, thread ? "Open its thread" : "Talk it through"),
          el("button", { type: "button", class: "linkish bs-q-check", title: "Read the code for what the systems do now, and compare it to this question", onclick: () => q.check(text) }, "Check the code"),
          el("button", { type: "button", class: "linkish bs-q-answer", title: "Answer it here: it waits in the tray, and Work in writes all the waiting answers into the text at once", onclick: () => {
            const had = li.querySelector(".bs-qa");
            if (had) { q.drafts.delete(key); had.remove(); return; }
            q.drafts.set(key, "");
            const { form, input } = answerBox();
            li.append(form);
            input.focus();
          } }, answered ? "Change answer…" : "Answer…"),
          el("button", { type: "button", class: "linkish bs-q-dismiss", title: "Not helpful: set it aside (Tatty won't ask it again)", onclick: () => { q.drafts.delete(key); q.dismiss(text); } }, "✕ Not helpful")));
      if (q.drafts.has(key)) {
        const { form, input } = answerBox();
        li.append(form);
        if (q.focus.key === key) requestAnimationFrame(() => { input.focus(); input.setSelectionRange(input.value.length, input.value.length); });
      }
      return li;
    };
    return el("div", { class: "bs-sumbox" },
      el("div", { class: "bs-lbl" }, "Summary"),
      el("div", { class: "bs-sum" }, p.summary || el("span", { class: "dim" }, "No summary yet: it is written as the session agrees things.")),
      p.open.length ? el("ul", { class: "bs-qs" }, p.open.map(item)) : "",
      (p.dismissed || []).length ? setAside(p, q) : "",
      q ? tray(p, q) : "");
  }
  // The answers agreed (typed, or settled in a thread) and waiting to be worked into the text: each can be edited or
  // dropped, and Work in writes them all in with one model call.
  function tray(p, q) {
    const list = p.answers || [];
    if (!list.length) return "";
    const n = list.length, plural = n === 1 ? "answer" : "answers";
    const why = p.merging ? "" : p.busy ? "Tatty is writing this part now" : "";
    const card = a => {
      const editing = q.editing.has(a.id);
      const box = editing ? el("textarea", { class: "bs-qa-text", rows: 3, "aria-label": "The answer" }) : null;
      if (box) box.value = q.drafts.get("edit|" + a.id) ?? a.answer;
      if (box) box.addEventListener("input", () => q.drafts.set("edit|" + a.id, box.value));
      return el("li", { class: "bs-tray-card" },
        el("div", { class: "bs-tray-q small" }, a.question),
        editing ? box : el("div", { class: "bs-tray-a" }, a.answer),
        el("div", { class: "bs-tray-acts small" },
          el("span", { class: "dim" }, a.from === "thread" ? "Settled in a thread" : "Typed by you", a.heading ? ` · under ${a.heading}` : ""),
          el("span", { class: "spacer" }),
          editing
            ? [el("button", { type: "button", class: "primary", onclick: () => { q.editing.delete(a.id); q.drafts.delete("edit|" + a.id); q.editAnswer(a.id, box.value); } }, "Save"),
               el("button", { type: "button", onclick: () => { q.editing.delete(a.id); q.drafts.delete("edit|" + a.id); q.redraw(); } }, "Cancel")]
            : [el("button", { type: "button", class: "linkish", disabled: !!p.merging, onclick: () => { q.editing.add(a.id); q.redraw(); } }, "Edit"),
               el("button", { type: "button", class: "linkish bs-q-dismiss", disabled: !!p.merging, onclick: () => q.dropAnswer(a.id) }, "Drop")]));
    };
    return el("div", { class: "bs-tray", id: "bs-tray" },
      el("div", { class: "bs-tray-head" }, el("strong", {}, `Ready to work in (${n})`), el("span", { class: "spacer" }),
        p.merging ? el("span", { class: "dim small" }, `● Working ${n} ${plural} into the text…`)
          : el("button", { type: "button", class: "primary", id: "bs-merge", disabled: !!why, title: why || "One model call writes every answer here into the text, and takes their questions off the list",
              onclick: () => q.merge() }, `Work in ${n} ${plural}`)),
      el("ul", { class: "bs-tray-list" }, list.map(card)));
  }
  // The questions set aside as not helpful, folded under a line that counts them: each can be restored (open again).
  function setAside(p, q) {
    const box = el("details", { class: "bs-set-aside" },
      el("summary", { class: "dim small" }, `${p.dismissed.length} set aside as not helpful`),
      el("ul", { class: "bs-aside-list" }, p.dismissed.map(text => el("li", {},
        el("span", { class: "bs-q" }, text),
        q ? el("button", { type: "button", class: "linkish bs-q-restore", title: "Helpful after all: open it again", onclick: () => q.restore(text) }, "↺ Restore") : ""))));
    if (q) {
      box.open = q.aside.has(p.id);
      box.addEventListener("toggle", () => { if (box.open) q.aside.add(p.id); else q.aside.delete(p.id); });
    }
    return box;
  }
  // A title that can be renamed in place (sections only): the ✎ beside it turns it into a box; Enter saves, Escape leaves it.
  function titleNode(tag, cls, B, p, after) {
    const node = el(tag, { class: cls }, el("span", { class: "bs-name" }, p.title), ...(after || []));
    if (p.id === "overview") return node;
    const edit = el("button", { type: "button", class: "linkish bs-rename", title: "Rename the section", "aria-label": "Rename the section", onclick: () => {
      const box = el("input", { class: "bs-rename-box", "aria-label": "The section's name" });
      box.value = p.title;
      let finished = false;
      const done = async save => {
        if (finished) return;
        finished = true;
        const v = box.value.trim();
        if (save && v && v !== p.title) {
          box.disabled = true;
          try { await act(B, "rename", p.id, v); } catch (e) { box.disabled = false; box.title = String(e.message || e); finished = false; return; }
          node.querySelector(".bs-name").textContent = v;
        }
        box.replaceWith(node);
        if (save && v && v !== p.title) current && current.reload();
      };
      box.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); done(true); } if (e.key === "Escape") done(false); });
      box.addEventListener("blur", () => done(true));
      node.replaceWith(box);
      box.focus();
      box.select();
    } }, "✎");
    node.insertBefore(edit, node.children[1] || null);
    return node;
  }
  function addForm(B, msg) {
    const title = el("input", { "aria-label": "The section's title", id: "bs-add-title", placeholder: "e.g. Notifications" });
    const go = el("button", { type: "submit", class: "primary", id: "bs-add-go" }, "Add");
    return el("form", { class: "card new-feature", onsubmit: async e => {
      e.preventDefault();
      go.disabled = true;
      try {
        const r = await api("/api/brainstorm", { name: B.name, action: "add", value: title.value, client: bsMe });
        closeSidePanel();
        location.hash = brainstormHref(B.name, r.section);
      } catch (err) { msg.textContent = String(err.message || err); go.disabled = false; }
    } }, el("strong", {}, "New section"), el("div", { class: "row" }, title), el("div", { class: "row" }, go),
      el("p", { class: "dim small" }, "It starts empty; its planning session asks what it is for and writes it up as you agree things."));
  }
  function sourcesPanel(B, msg) {
    const add = el("button", { type: "button", onclick: async () => {
      try {
        const p = await pickFile("Choose a document to add", "");
        if (!p) return;
        await api("/api/brainstorm", { name: B.name, action: "add-source", value: p, client: bsMe });
        closeSidePanel();
        current && current.reload();
      } catch (e) { msg.textContent = String(e.message || e); }
    } }, "Add a document…");
    const addCode = el("button", { type: "button", id: "bs-add-code", onclick: async () => {
      try {
        const p = await pickFolder("Choose the codebase to read", (B.code || [])[0] || "");
        if (!p) return;
        await api("/api/brainstorm", { name: B.name, action: "add-code", value: p, client: bsMe });
        closeSidePanel();
        current && current.reload();
      } catch (e) { msg.textContent = String(e.message || e); }
    } }, "Add a code folder…");
    return el("div", { class: "card new-feature" }, el("strong", {}, "What it started from"),
      B.sources.length ? el("ul", { class: "small" }, B.sources.map(s => el("li", {}, s.name, el("span", { class: "dim" }, ` (${s.from === "document" ? "from Documents" : "a file"})`))))
        : el("p", { class: "dim small" }, "None: it started from the conversation."),
      el("div", { class: "row" }, add),
      el("p", { class: "dim small" }, "Copies kept in the brainstorm's sources folder. A session reads them when it starts."),
      el("strong", {}, "Code the session may read"),
      B.code.length ? el("ul", { class: "small" }, B.code.map(c => el("li", {}, el("span", { title: c }, c.split("/").slice(-2).join("/") || c), " ",
        el("button", { type: "button", class: "linkish", onclick: async () => {
          try { await api("/api/brainstorm", { name: B.name, action: "remove-code", value: c, client: bsMe }); closeSidePanel(); current && current.reload(); }
          catch (e) { msg.textContent = String(e.message || e); }
        } }, "remove"))))
        : el("p", { class: "dim small" }, "None yet: the session can't see the systems, so it may ask what the code already answers."),
      el("div", { class: "row" }, addCode),
      el("p", { class: "dim small" }, "Read only. The session looks here for what exists now before it asks, and \"Check the code\" on an open question compares it to the systems."));
  }
  function partForm(B, p, msg) {
    const title = el("input", { "aria-label": "The section's title", id: "bs-rename" });
    title.value = p.title;
    const save = el("button", { type: "submit", class: "primary" }, "Rename");
    const remove = el("button", { type: "button", class: "danger", onclick: async () => {
      if (!confirm(`Remove ${p.title}? Its text is kept in the brainstorm's history folder.`)) return;
      try {
        await api("/api/brainstorm", { name: B.name, action: "remove", section: p.id, client: bsMe });
        closeSidePanel();
        location.hash = brainstormHref(B.name);
      } catch (e) { msg.textContent = String(e.message || e); }
    } }, "Remove the section");
    return el("form", { class: "card new-feature", onsubmit: async e => {
      e.preventDefault();
      try {
        await api("/api/brainstorm", { name: B.name, action: "rename", section: p.id, value: title.value, client: bsMe });
        closeSidePanel();
        current && current.reload();
      } catch (err) { msg.textContent = String(err.message || err); }
    } }, el("strong", {}, "Section"), el("div", { class: "row" }, title, save), el("div", { class: "row" }, remove));
  }
  async function act(B, action, section, value) {
    return api("/api/brainstorm", { name: B.name, action, section, value, client: bsMe });
  }
  async function exportIt(B, note) {
    const send = async body => {
      const r = await api("/api/brainstorm/export", { name: B.name, ...body });
      note(el("span", {}, "Exported to Documents: ", el("a", { href: documentHref(r.doc) }, r.doc), "."));
      current && current.reload();
    };
    try { await send({}); } catch (e) {
      if (e.status === 409 && e.data && e.data.changed) {
        if (confirm(`${e.data.doc} was changed in Documents since the last export.\n\nOK: overwrite it with this export.\nCancel: keep it, and export as a new document instead.`)) {
          try { await send({ overwrite: true }); } catch (e2) { note(String(e2.message || e2), true); }
        } else {
          const doc = prompt("Export as a new document called:", `${B.title} - Feature Design (2)`);
          if (doc) try { await send({ doc }); } catch (e2) { note(String(e2.message || e2), true); }
        }
      } else if (e.status === 409 && e.data && e.data.doc) {
        const doc = prompt(`${e.message}\n\nExport as a document called:`, `${B.title} - Feature Design (2)`);
        if (doc) try { await send({ doc }); } catch (e2) { note(String(e2.message || e2), true); }
      } else note(String(e.message || e), true);
    }
  }

  // The planning session's chat for a part, mounted once: chatView, with the quick picks under the last reply and,
  // before the first message, a word on how to start.
  // getB: the brainstorm as the page has it now (it is read again as things change)
  async function mountChat(slot, getB, sid, opts = {}) {
    const B = getB();
    slot.replaceChildren(el("p", { class: "dim pad" }, "Opening the planning session…"));
    let r;
    try { r = await api("/api/brainstorm/session", { name: B.name, section: sid, new: !!opts.fresh }); } catch (e) {
      // not a dead end: try again (it is tried again by itself once the part's answer or merge is in), or go back
      slot.retry = () => { slot.retry = null; mountChat(slot, getB, sid, opts); };
      slot.replaceChildren(el("div", { class: "pad bs-chat-failed" }, el("p", { class: "st missing" }, String(e.message || e)),
        el("button", { type: "button", id: "bs-chat-retry", onclick: () => slot.retry && slot.retry() }, "Try again"), " ",
        opts.fresh ? el("button", { type: "button", onclick: () => { slot.retry = null; mountChat(slot, getB, sid, {}); } }, "Back to the open session") : ""));
      return null;
    }
    slot.retry = null;
    const p = B.parts[sid];
    const picks = el("div", { class: "bs-picks", id: "bs-picks" });
    const starter = sid === "overview"
      ? (B.sources.length ? "Read the sources and tell me what you understand the feature to be." : "Let's start: ask me about the feature.")
      : (p.text.trim() ? `Let's carry on with ${p.title}. Where does it stand?` : `Let's write ${p.title}. Ask me about it.`);
    let view = null, lastChat = null;
    const pendKey = `tt-bs-send:${B.name}:${sid}`; // a message waiting to go, from an open question (it goes once the session is free)
    const draftKey = `tt-bs-draft:${B.name}:${sid}`; // the message being written in this part's session box
    const vopts = { bare: true, live: true, terminal: true,
      placeholder: "Say it in your own words…  (Enter sends, Shift+Enter for a new line)",
      empty: sid === "overview"
        ? "Tell Tatty what the feature is, in your own words, or press Start and it reads the sources first. It plays back what it understood, writes the Overview once you agree, and proposes the sections."
        : "Tatty asks what this section is for, plays back what it understood, and writes it up once you say yes.",
      onDraw: chat => {
        lastChat = chat;
        slot.chatState = chat; // (the page's start prompt follows whether the session has begun)
        if (slot.drawn) slot.drawn();
        const typed = view && view.node.querySelector(".chat-box");
        if (typed && !typed.value) localStorage.removeItem(draftKey); // (sent, or emptied: nothing to keep)
        const pend = sessionStorage.getItem(pendKey);
        if (pend && !chat.busy && view) { sessionStorage.removeItem(pendKey); setTimeout(() => view.send(pend)); }
        const last = chat.messages[chat.messages.length - 1];
        const form = view && view.node.querySelector(".chat-form");
        if (form && picks.parentNode !== view.node) view.node.insertBefore(picks, form);
        if (!chat.messages.length && !chat.busy) {
          picks.replaceChildren(el("button", { type: "button", class: "primary", id: "bs-start", onclick: () => view.send(starter) }, "Start"),
            el("span", { class: "dim small" }, "or say it your way below"));
        } else if (last && last.role === "claude" && (last.picks || []).length && !chat.busy) {
          // on the whole feature's session, a pick that names a section opens that section's session instead
          const partOf = t => sid === "overview" ? Object.values(getB().parts).find(x => x.id !== "overview" && x.title.toLowerCase() === t.toLowerCase()) : null;
          picks.replaceChildren(...last.picks.map(t => el("button", { type: "button", class: "bs-pick", title: partOf(t) ? "Open its planning session" : null,
            onclick: () => { const x = partOf(t); if (x) location.hash = brainstormHref(getB().name, x.id); else view.send(t); } }, partOf(t) ? t + " →" : t)),
            el("span", { class: "dim small" }, "or say it your way below"));
        } else picks.replaceChildren();
      } };
    view = chatView(r.chat.id, vopts);
    // A message half written is kept while you go elsewhere (another section, another page, Tatty closed): in
    // localStorage, per brainstorm part, so a New session keeps it too. It goes once it is sent or emptied.
    const box = view.node.querySelector(".chat-box");
    if (box) {
      const kept = localStorage.getItem(draftKey);
      if (kept && !box.value) box.value = kept;
      box.addEventListener("input", () => { if (box.value.trim()) localStorage.setItem(draftKey, box.value); else localStorage.removeItem(draftKey); });
    }
    // drawn again when the page reads the brainstorm again: a pick may name a section that has only just been proposed
    slot.repaintPicks = () => { if (lastChat && view.node.isConnected) vopts.onDraw(lastChat); };
    // send text in this session: now, or when the answer it is giving is in
    slot.start = () => { if (view && lastChat && !lastChat.busy && !lastChat.messages.length) view.send(starter); };
    slot.queue = text => { sessionStorage.setItem(pendKey, text); if (lastChat && view.node.isConnected) vopts.onDraw(lastChat); };
    const head = el("div", { class: "bs-chat-head" }, el("strong", {}, sid === "overview" ? "The whole feature" : "Planning session"),
      el("span", { class: "spacer" }),
      el("button", { type: "button", id: "bs-new-session", title: "Close this session and start a fresh one (what is written stays)", onclick: async () => {
        if (!confirm("Start a new session? This one is closed; what is written stays, and the new session starts from it.")) return;
        mountChat(slot, getB, sid, { fresh: true });
      } }, "New session"));
    slot.replaceChildren(head, view.node);
    return view;
  }

  // The divider on the planning session's left edge: drag it to give the session more of the page (or less), the arrow
  // keys move it, a double-click puts it back. The width is the person's, kept in localStorage for both pages, and
  // set through the grid's --bs-chat-w (the CSS keeps it between 300px and what leaves the text room).
  const BS_CHAT_W = "tt-bs-chat-w", BS_CHAT_DEFAULT = 380;
  function chatDivider(three) {
    const setW = (w, keep) => {
      // (at most what leaves the middle 300px, after the rail and the divider itself)
      const most = Math.max(300, three.clientWidth - (three.firstChild ? three.firstChild.offsetWidth : 0) - d.offsetWidth - 300);
      w = Math.round(Math.min(most, Math.max(300, w)));
      three.style.setProperty("--bs-chat-w", w + "px"); // (through the CSSOM: the CSP refuses inline styles)
      d.setAttribute("aria-valuenow", String(w));
      if (keep) localStorage.setItem(BS_CHAT_W, String(w));
      return w;
    };
    const d = el("div", { class: "bs-div", role: "separator", "aria-orientation": "vertical", tabindex: "0",
      "aria-label": "Resize the planning session", title: "Drag to resize the planning session · double-click to reset" });
    const saved = parseInt(localStorage.getItem(BS_CHAT_W) || "", 10);
    if (saved > 0) three.style.setProperty("--bs-chat-w", saved + "px");
    let dragging = false;
    const widthAt = e => three.getBoundingClientRect().right - e.clientX;
    d.addEventListener("pointerdown", e => {
      if (e.button !== 0) return;
      dragging = true;
      d.setPointerCapture(e.pointerId);
      three.classList.add("bs-dragging");
      e.preventDefault();
    });
    d.addEventListener("pointermove", e => { if (dragging) setW(widthAt(e), false); });
    const stop = (e, keep) => {
      if (!dragging) return;
      dragging = false;
      three.classList.remove("bs-dragging");
      if (keep) setW(widthAt(e), true);
    };
    d.addEventListener("pointerup", e => stop(e, true));
    d.addEventListener("pointercancel", e => stop(e, false));
    d.addEventListener("dblclick", () => { localStorage.removeItem(BS_CHAT_W); three.style.removeProperty("--bs-chat-w"); });
    d.addEventListener("keydown", e => {
      const now = chatSlotWidth(three);
      const moves = { ArrowLeft: now + 40, ArrowRight: now - 40, Home: 10000, End: 300 };
      if (!(e.key in moves)) return;
      e.preventDefault();
      setW(moves[e.key], true);
    });
    return d;
  }
  const chatSlotWidth = three => (three.lastChild && three.lastChild.offsetWidth) || BS_CHAT_DEFAULT;

  // ----------------------------------------------------------- one brainstorm

  async function renderBrainstorm(box, name, section) {
    closeSidePanel();
    const me = { name, section: section || "", reload: null };
    current = me;
    box.replaceChildren(el("p", { class: "dim pad" }, "Opening the brainstorm…"));
    let B;
    const read = async () => api(`/api/brainstorm?name=${encodeURIComponent(name)}`);
    try { B = await read(); } catch (e) { box.replaceChildren(el("p", { class: "st missing pad" }, String(e.message || e))); return; }
    if (current !== me) return;
    if (section && !B.parts[section]) { location.hash = brainstormHref(name); return; }
    const note = el("div", { class: "bs-note-line small", role: "status", hidden: true });
    const say = (text, bad) => { note.hidden = !text; note.className = "bs-note-line small" + (bad ? " bad" : ""); note.replaceChildren(text || ""); };
    const bar = el("div");
    const rail = el("nav", { class: "bs-rail", "aria-label": "The feature's parts" });
    const mid = el("div", { class: "bs-mid" });
    // the right-hand column: the part's planning session, and a tab for each thread open on one of its questions
    const chatSlot = el("div", { class: "bs-chat" });
    const threadSlot = el("div", { class: "bs-chat", hidden: true });
    const tabStrip = el("div", { class: "bs-tabs", role: "tablist", "aria-label": "Planning session and threads", hidden: true });
    const chatBox = el("div", { class: "bs-chatbox" }, tabStrip, chatSlot, threadSlot);
    const three = el("div", { class: "bs-three" + (section ? " bs-section" : "") });
    three.append(rail, mid, chatDivider(three), chatBox);
    const tabKey = `tt-bs-tab:${name}:${section || "overview"}`;
    let activeTab = sessionStorage.getItem(tabKey) || "main", threadView = null;
    function paintTabs() {
      const threads = (B.parts[section || "overview"] || {}).threads || [];
      if (activeTab !== "main" && !threads.some(t => t.id === activeTab)) { activeTab = "main"; chatSlot.hidden = false; threadSlot.hidden = true; }
      tabStrip.hidden = !threads.length;
      const tab = (id, label, extra, title) => el("span", { class: "bs-tab" + (id === activeTab ? " on" : ""), role: "presentation" },
        el("button", { type: "button", role: "tab", "aria-selected": String(id === activeTab), title: title || label, onclick: () => showTab(id) }, label, extra || ""),
        id === "main" ? "" : el("button", { type: "button", class: "linkish bs-tab-x", title: "Close this thread (an answer it agreed stays in the tray)", "aria-label": "Close this thread",
          onclick: async () => { try { await api("/api/chat/close", { id }); } catch (e) { say(String(e.message || e), true); } if (activeTab === id) showTab("main"); reload(); } }, "×"));
      tabStrip.replaceChildren(tab("main", "Planning session"),
        ...threads.map(t => tab(t.id, t.question.length > 28 ? t.question.slice(0, 27) + "…" : t.question,
          t.busy ? el("span", { class: "bs-tab-mark live" }, " ●") : t.answered ? el("span", { class: "bs-tab-mark ok" }, " ✓") : "", t.question)));
    }
    function showTab(id) {
      const threads = (B.parts[section || "overview"] || {}).threads || [];
      if (id !== "main" && !threads.some(t => t.id === id)) id = "main";
      activeTab = id;
      if (id === "main") sessionStorage.removeItem(tabKey); else sessionStorage.setItem(tabKey, id);
      chatSlot.hidden = id !== "main";
      threadSlot.hidden = id === "main";
      if (id !== "main" && (!threadView || threadView.id !== id)) {
        const t = threads.find(x => x.id === id);
        const picks = el("div", { class: "bs-picks" });
        threadView = chatView(id, { bare: true, live: true, terminal: true, placeholder: "Answer in your own words…  (Enter sends, Shift+Enter for a new line)",
          empty: "This thread settles one question. It looks at the code first, plays back the answer, and once you agree, the answer waits in the tray to be worked into the text with the others.",
          onDraw: chat => {
            const form = threadView && threadView.node.querySelector(".chat-form");
            if (form && picks.parentNode !== threadView.node) threadView.node.insertBefore(picks, form);
            const last = chat.messages[chat.messages.length - 1];
            picks.replaceChildren(...(last && last.role === "claude" && !chat.busy ? (last.picks || []) : []).map(x =>
              el("button", { type: "button", class: "bs-pick", onclick: () => threadView.send(x) }, x)));
          } });
        threadSlot.replaceChildren(el("div", { class: "bs-chat-head" }, el("strong", { class: "bs-thread-q" }, t.question)), threadView.node);
      }
      paintTabs();
    }
    box.replaceChildren(el("div", { class: "bs-page" }, bar, note, three));
    let pad = null, padKey = "";
    // An empty Overview with a session not yet begun: say how to begin, here where the eye is, not only in the chat's Start.
    const startBox = el("div", { class: "bs-startbox" });
    function paintStart() {
      const ov = B.parts.overview, chat = chatSlot.chatState;
      const showing = (section || sessionStorage.getItem("tt-bs-pick:" + name) || "overview") === "overview";
      if (!showing || !ov || ov.text.trim() || !chat || chat.busy || chat.messages.length) { startBox.replaceChildren(); return; }
      startBox.replaceChildren(B.sources.length
        ? el("div", { class: "card bs-start" }, el("strong", {}, "Ready to start"),
            el("p", { class: "small" }, `Tatty reads ${B.sources.length === 1 ? "the source" : "the " + B.sources.length + " sources"} first, says what it understood, and asks about the rest.`),
            el("div", { class: "row" }, el("button", { type: "button", class: "primary", id: "bs-start-sources", onclick: () => chatSlot.start && chatSlot.start() }, "Start reading the sources"),
              el("button", { type: "button", id: "bs-start-add", onclick: () => openSidePanel("Sources", msg => sourcesPanel(B, msg)) }, "Add another source…")))
        : el("div", { class: "card bs-start" }, el("strong", {}, "Nothing here yet"),
            el("p", { class: "small" }, "Add a document for Tatty to read first, or start by telling it about the feature in the chat."),
            el("div", { class: "row" }, el("button", { type: "button", class: "primary", id: "bs-start-add", onclick: () => openSidePanel("Sources", msg => sourcesPanel(B, msg)) }, "Add a source…"))));
    }

    const paintBar = () => bar.replaceChildren(section ? sectionBar() : featureBar(B, () => exportIt(B, say)));
    function sectionBar() {
      const p = B.parts[section];
      return el("div", { class: "bs-bar" },
        el("span", { class: "bs-crumb" }, el("a", { href: "#brainstorms" }, "Brainstorm"), " › ", el("a", { href: brainstormHref(name) }, B.title), " › ", titleNode("strong", "bs-crumb-name", B, p)),
        bsStatusChip(p.status), p.busy ? chip("● Tatty is writing", "live") : "",
        el("span", { class: "spacer" }),
        p.status === "proposed" ? [el("button", { type: "button", onclick: () => act(B, "accept", section).then(reload) }, "✓ Keep this section"),
          el("button", { type: "button", onclick: () => act(B, "reject", section).then(() => { location.hash = brainstormHref(name); }) }, "✕ Drop it")]
          : section !== "overview" ? el("button", { type: "button", id: "bs-agree", onclick: () => {
            // a section with questions still open isn't settled: agreeing it anyway is the person's call, made knowingly
            const list = p.open.map(q => "• " + q).join("\n");
            if (p.status !== "agreed" && p.open.length && !confirm(`${p.title} still has ${p.open.length} open question${p.open.length > 1 ? "s" : ""}:\n\n${list}\n\nMark it agreed anyway?`)) return;
            act(B, "status", section, p.status === "agreed" ? "drafting" : "agreed").then(reload);
          }, title: p.open.length ? `${p.open.length} open question${p.open.length > 1 ? "s" : ""} still to settle` : null },
            p.status === "agreed" ? "Reopen" : "Mark agreed") : "",
        section !== "overview" ? el("button", { type: "button", title: "Rename or remove", onclick: () => openSidePanel("Section", msg => partForm(B, p, msg)) }, "⋯") : "");
    }

    // the rail: the Overview, then the sections in order (drag to reorder on the feature page)
    function paintRail() {
      const pick = section || sessionStorage.getItem("tt-bs-pick:" + name) || "overview";
      const item = (id, i) => {
        const p = B.parts[id];
        const a = el("a", { class: "bs-item" + (pick === id ? " on" : "") + (p.status === "proposed" ? " proposed" : ""), href: section ? brainstormHref(name, id) : "#",
          "data-part": id, draggable: !section && id !== "overview" ? "true" : null,
          onclick: section ? null : e => { e.preventDefault(); sessionStorage.setItem("tt-bs-pick:" + name, id); paintRail(); paintMid(); } },
          el("div", { class: "bs-item-t" }, bsDot(p.status), el("span", { class: "bs-item-name" }, (i != null ? `${i + 1}. ` : "") + p.title),
            p.busy ? el("span", { class: "bs-live", title: "Tatty is answering" }, "●") : "",
            p.open.length ? el("span", { class: "bs-n", title: p.open.join("\n") }, `${p.open.length} ?`) : ""),
          section ? "" : el("div", { class: "bs-item-s" }, p.summary || (id === "overview" ? "Not written yet." : "Not talked through yet.")));
        if (!section && id !== "overview") {
          a.addEventListener("dragstart", e => { e.dataTransfer.setData("text/plain", id); a.classList.add("dragging"); });
          a.addEventListener("dragend", () => a.classList.remove("dragging"));
          a.addEventListener("dragover", e => e.preventDefault());
          a.addEventListener("drop", async e => {
            e.preventDefault();
            const from = e.dataTransfer.getData("text/plain");
            if (!from || from === id) return;
            const order = B.order.filter(x => x !== from);
            order.splice(order.indexOf(id), 0, from);
            try { await act(B, "reorder", "", order); reload(); } catch (err) { say(String(err.message || err), true); }
          });
        }
        return a;
      };
      rail.replaceChildren(el("div", { class: "bs-rail-lbl" }, section ? B.title : "The feature"), item("overview"),
        el("div", { class: "bs-rail-lbl" }, "Sections"), ...B.order.map((id, i) => item(id, i)),
        el("button", { type: "button", class: "bs-add-row", onclick: () => openSidePanel("New section", msg => addForm(B, msg)) }, "+ Section"));
    }

    // the middle: on the feature page, a preview of the part picked; on a section, its text on the notepad
    function paintMid() {
      if (section) return paintText();
      let pick = sessionStorage.getItem("tt-bs-pick:" + name) || "overview";
      if (!B.parts[pick]) pick = "overview";
      const p = B.parts[pick];
      const body = p.text.trim() ? mdNode(p.text) : el("div", { class: "bs-empty" }, el("strong", {}, "Nothing written yet."),
        pick === "overview" ? " Talk the feature through in the chat on the right." : " Open its planning session to write it.");
      if (p.changed && p.changed.length) markChanged(body, p.changed);
      paintStart();
      mid.replaceChildren(el("div", { class: "bs-preview" }, startBox,
        titleNode("h2", "bs-title", B, p, [bsStatusChip(p.status)]),
        el("div", { class: "bs-acts" },
          p.status === "proposed"
            ? [el("button", { type: "button", class: "primary", onclick: () => act(B, "accept", pick).then(reload) }, "✓ Keep"),
               el("button", { type: "button", onclick: () => act(B, "reject", pick).then(() => { sessionStorage.removeItem("tt-bs-pick:" + name); reload(); }) }, "✕ Drop"),
               el("span", { class: "dim small" }, "Proposed by Tatty")]
            : el("a", { class: "go-btn", href: brainstormHref(name, pick), id: "bs-open" }, pick === "overview" ? "Open the Overview" : "Open the planning session"),
          p.words ? el("span", { class: "dim small" }, `~${p.words} words`) : "",
          p.updatedFile ? el("span", { class: "dim small" }, "· changed " + ago(p.updatedFile) + (p.by === "tatty" ? " by Tatty" : p.by === "you" ? " by you" : "")) : ""),
        sumbox(p, questions(pick)), el("div", { class: "bs-text md" }, body)));
    }
    function markChanged(view, changed) {
      const want = new Set(changed.map(s => s.replace(/\s+/g, " ").trim()));
      for (const n of view.querySelectorAll("h2, h3, h4, p, ul, ol, table, pre, blockquote")) {
        if (n.parentElement !== view) continue;
        if (want.has(n.textContent.replace(/\s+/g, " ").trim()) || [...want].some(w => w.replace(/[#*`_>-]/g, "").replace(/\s+/g, " ").trim() === n.textContent.replace(/\s+/g, " ").trim()))
          n.classList.add("bs-chg");
      }
    }

    // an open question's actions: talk it through or answer it in the part's planning session (here, when this page
    // holds it; else on the part's own page, where it is sent once the session opens), or set it aside
    const qaDrafts = bsAnswerDrafts, qaFocus = { key: "" }, qaAside = new Set(), qaEditing = new Set(); // answers being written, lists unfolded and tray cards being edited, kept as the page draws again
    // a thread on one question: here, its tab beside the planning session; on another part, that part's page with it open
    async function openThread(sid, question, text) {
      let r;
      try { r = await api("/api/brainstorm/thread", { name, section: sid, question, text }); } catch (e) { say(String(e.message || e), true); return; }
      say("");
      if ((section || "overview") === sid) { await reload(); showTab(r.chat.id); return; }
      sessionStorage.setItem(`tt-bs-tab:${name}:${sid}`, r.chat.id);
      location.hash = brainstormHref(name, sid);
    }
    function questions(sid) {
      const run = async f => { try { await f(); say(""); } catch (e) { say(String(e.message || e), true); } reload(); };
      return {
        name, drafts: qaDrafts, focus: qaFocus, editing: qaEditing, redraw: () => reload(),
        talk: q => openThread(sid, q, "Let's settle this question."),
        check: q => {
          if (!B.code.length) { say("Add a code folder first, so the session has the systems to read.", true); openSidePanel("Sources", msg => sourcesPanel(B, msg)); return; }
          openThread(sid, q, "Check this question against the code first: what do the systems do now, and where? Then ask me what I want to do about it.");
        },
        answer: (q, a) => run(() => api("/api/brainstorm", { name, action: "answer", section: sid, value: q, answer: a, client: bsMe })),
        merge: () => run(() => api("/api/brainstorm/merge", { name, section: sid })),
        editAnswer: (id, value) => run(() => api("/api/brainstorm", { name, action: "answer-edit", section: sid, id, value, client: bsMe })),
        dropAnswer: id => run(() => api("/api/brainstorm", { name, action: "answer-drop", section: sid, id, client: bsMe })),
        dismiss: async q => {
          try { await act(B, "dismiss", sid, q); reload(); } catch (e) { say(String(e.message || e), true); }
        },
        restore: async q => {
          try { await act(B, "restore", sid, q); reload(); } catch (e) { say(String(e.message || e), true); }
        },
        aside: qaAside, // the parts whose list of set-aside questions is unfolded (kept as the page draws again)
      };
    }

    // a section's text: the summary box above the notepad; read-only while its session writes
    function paintText() {
      const p = B.parts[section];
      const key = String(!!p.busy);
      const head = el("div", { class: "bs-text-head" },
        el("span", { class: "dim small" }, p.busy ? "Tatty is writing this section: it can't be edited until the answer is in."
          : p.updatedFile ? `Changed ${ago(p.updatedFile)}${p.by === "tatty" ? " by Tatty" : p.by === "you" ? " by you" : ""}` : "Nothing written yet"),
        el("span", { class: "spacer" }),
        p.undo && !p.busy ? el("button", { type: "button", id: "bs-undo", title: "Put the text back as it was before its last change", onclick: async () => {
          try { await act(B, "undo", section); reload(); } catch (e) { say(String(e.message || e), true); }
        } }, "↶ Undo last change") : "");
      if (pad && padKey === key && mid.contains(pad.element)) {
        // the same pad: a change made elsewhere (the session's rewrite, an Undo, another window) is read again,
        // unless the person has something unsaved in it (the pad says so, and saves or shows the conflict itself)
        mid.querySelector(".bs-text-head").replaceWith(head);
        mid.querySelector(".bs-sumbox").replaceWith(sumbox(p, questions(section)));
        if (pad.getText() !== p.text) pad.refresh();
        else pad.redraw();
        return;
      }
      if (pad) pad.destroy();
      padKey = key;
      const url = `/api/brainstorm/text?name=${encodeURIComponent(name)}&section=${encodeURIComponent(section)}`;
      pad = makeNotepad({ id: "bspad", text: p.text, updated: p.updatedFile, mode: p.text.trim() ? "view" : "edit", readOnly: p.busy,
        placeholder: p.busy ? "" : "Nothing written yet. Talk it through in the planning session, or write it here yourself.",
        save: (text, expected) => api("/api/brainstorm/text", { name, section, text, expected, client: bsMe }),
        reload: () => api(url),
        marks: text => (B.parts[section].changed || []).map((c, i) => { const at = text.indexOf(c); return at >= 0 ? { from: at, to: at + c.length, id: "chg" + i } : null; }).filter(Boolean) });
      paintStart();
      mid.replaceChildren(el("div", { class: "bs-textpage" }, startBox, head, sumbox(p, questions(section)), pad.element));
    }

    async function reload() {
      try { B = await read(); } catch (e) { say(String(e.message || e), true); return; }
      if (current !== me) return;
      if (section && !B.parts[section]) { location.hash = brainstormHref(name); return; }
      // (a name being typed in a rename box is never drawn over: that part is drawn again once it is saved)
      const renaming = n => !!n.querySelector(".bs-rename-box");
      if (!renaming(bar)) paintBar();
      paintRail();
      if (!renaming(mid)) paintMid();
      if (chatSlot.repaintPicks) chatSlot.repaintPicks();
      paintStart();
      paintTabs();
    }
    me.reload = reload;
    paintBar();
    paintRail();
    paintMid();
    chatSlot.drawn = paintStart;
    mountChat(chatSlot, () => B, section || "overview");
    showTab(activeTab);

    let timer = 0;
    const onEvent = e => {
      const ev = e.detail;
      if (current !== me) { document.removeEventListener("tt-event", onEvent); return; }
      if (ev.type !== "brainstorm" || ev.name !== name) return;
      if (ev.done && ev.merged !== undefined && (ev.section === (section || "overview") || !section))
        say(ev.error ? "Couldn't work the answers in: " + ev.error : `Worked ${ev.merged} ${ev.merged === 1 ? "answer" : "answers"} into the text.`, !!ev.error);
      if (ev.done && chatSlot.retry && ev.section === (section || "overview")) setTimeout(() => chatSlot.retry && chatSlot.retry(), 300);
      clearTimeout(timer);
      timer = setTimeout(reload, 250);
    };
    document.addEventListener("tt-event", onEvent);
  }

  return { renderBrainstorms, renderBrainstorm };
})();

// the list follows other windows' new brainstorms
document.addEventListener("tt-event", e => {
  if (e.detail.type === "brainstorm" && e.detail.what === "list" && parseRoute().page === "brainstorms") renderBrainstorms(pageEls.brainstorms);
});
