// The side chat panel ("Ask Claude"): one place, on every page, to ask Claude
// about Tatty, the project, the toolbox workflow or the page on screen, instead of
// going to a terminal. The button after the session badge in the header opens a
// column docked at the right of the window, which stays open from page to page and
// can be dragged wider or narrower. It holds the open project's chats (server.py's
// /api/sidechats): the last one spoken in, a New chat, and a History of the others.
// Every "Ask about …" (selected text, a code block, a question) opens a side chat
// about that piece here (openAbout). Each message is sent with what is on screen
// (pageInfo), and the first with what Tatty knows of the project (the server's
// ask_facts, through /tatty:ask). A chat only reads; its Open in terminal carries
// it on in a real Claude terminal. An answer that arrives while its chat isn't on
// screen marks it unread and comes up as a toast (app.js's toastNote).
// Uses app.js's el, api, $, toastNote, dropToast, pageOpened and timeNode;
// features.js's parseRoute, featureCache, sessionInfo and currentMode; split.js's
// paneActiveTab; chat.js's chatView, chatList and pickChatProject (at call time).
"use strict";

const sideChat = (() => {
  const KEY = "tt-sidechat";              // localStorage: { open, width }
  const W_MIN = 320, W_MAX = 0.6, W_DEFAULT = 440;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { saved = {}; }
  const save = () => localStorage.setItem(KEY, JSON.stringify({ open, width }));
  let open = !!saved.open;
  let width = Number(saved.width) || W_DEFAULT;
  let list = [];        // the project's chats, the last spoken in first (no messages)
  let currentId = "";   // the chat on show
  let view = null;      // chat.js's chatView of it
  let loading = null;   // the read of the list under way
  let built = false;
  const seen = new Map();   // id -> how many messages the person has had in front of them
  const unread = new Set(); // ids answered while not on screen
  let btn, dot, aside, grip, bar, histBtn, hist, bodyBox, sees;

  // ------------------------------------------------------------- building it

  function build() {
    if (built) return true;
    const mod = document.getElementById("mod"), main = document.querySelector("main");
    if (!mod || !main) return false;
    built = true;
    dot = el("span", { class: "dot", hidden: "" });
    btn = el("button", { type: "button", id: "sidechat-btn", class: "sdc-btn", "aria-pressed": "false", "aria-controls": "sidechat",
      title: "Ask Claude about Tatty, this project or this page (read only)" },
      el("span", { class: "sdc-icon", "aria-hidden": "true" }, "💬"), " Ask Claude", dot);
    btn.addEventListener("click", () => toggle());
    mod.after(btn);

    grip = el("div", { class: "sdc-grip", role: "separator", "aria-orientation": "vertical", tabindex: "0",
      "aria-label": "Resize the side chat", title: "Drag to resize · double-click to reset" });
    histBtn = el("button", { type: "button", class: "sdc-hist-btn", "aria-expanded": "false", title: "This project's other chats" }, "History ▾");
    hist = el("div", { class: "sdc-hist", role: "menu", "aria-label": "This project's chats", hidden: "" });
    bar = el("div", { class: "sdc-bar" },
      el("strong", { class: "sdc-name" }, "Ask Claude"),
      el("span", { class: "sdc-acts" },
        el("button", { type: "button", class: "sdc-new", title: "Start a new conversation", onclick: () => newChat() }, "New chat"),
        histBtn,
        el("button", { type: "button", class: "sdc-close", title: "Close the side chat (it is kept)", "aria-label": "Close the side chat",
          onclick: () => toggle(false) }, "×")),
      hist);
    bodyBox = el("div", { class: "sdc-body" });
    sees = el("div", { class: "sdc-sees dim small", title: "Sent with each message, so Claude knows what \"this\" is" });
    aside = el("aside", { id: "sidechat", class: "sidechat", "aria-label": "Ask Claude", hidden: "" }, grip, el("div", { class: "sdc-col" }, bar, bodyBox, sees));
    main.append(aside); // (after the pages and the questions column: the right-hand edge of the window)

    histBtn.addEventListener("click", e => { e.stopPropagation(); showHistory(hist.hidden); });
    document.addEventListener("pointerdown", e => { if (!hist.hidden && !hist.contains(e.target) && e.target !== histBtn) showHistory(false); }, true);
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !hist.hidden) { showHistory(false); histBtn.focus(); } });
    makeGrip();
    window.addEventListener("hashchange", () => { drawSees(); setTimeout(drawSees, 600); }); // (a feature's title arrives once its page has read it)
    window.addEventListener("resize", () => setWidth(width, false));
    document.addEventListener("visibilitychange", () => { if (!document.hidden && open && currentId) markSeen(currentId); });
    return true;
  }

  function makeGrip() {
    let dragging = false;
    const at = e => aside.getBoundingClientRect().right - e.clientX;
    grip.addEventListener("pointerdown", e => {
      if (e.button !== 0) return;
      dragging = true;
      grip.setPointerCapture(e.pointerId);
      document.body.classList.add("sdc-dragging");
      e.preventDefault();
    });
    grip.addEventListener("pointermove", e => { if (dragging) setWidth(at(e), false); });
    const stop = e => {
      if (!dragging) return;
      dragging = false;
      document.body.classList.remove("sdc-dragging");
      setWidth(at(e), true);
    };
    grip.addEventListener("pointerup", stop);
    grip.addEventListener("pointercancel", () => { dragging = false; document.body.classList.remove("sdc-dragging"); setWidth(width, false); });
    grip.addEventListener("dblclick", () => setWidth(W_DEFAULT, true));
    grip.addEventListener("keydown", e => {
      const moves = { ArrowLeft: width + 24, ArrowRight: width - 24 };
      if (!(e.key in moves)) return;
      e.preventDefault();
      setWidth(moves[e.key], true);
    });
  }

  function setWidth(w, keep) {
    const most = Math.max(W_MIN, Math.round(innerWidth * W_MAX));
    const used = Math.round(Math.min(most, Math.max(W_MIN, w || W_DEFAULT)));
    if (keep) { width = used; save(); }
    if (aside) aside.style.width = used + "px"; // (through the DOM: the CSP refuses inline styles)
    if (grip) grip.setAttribute("aria-valuenow", String(used));
  }

  // ------------------------------------------------------------- what is on screen

  const PAGE_NAMES = { modes: "the modes page", hub: "the Hub (the list of projects)", home: "the Features list",
    mrs: "the Merge requests page", worktrees: "the Worktrees page", jira: "the Jira board", tasks: "the Tasks boards",
    qa: "the QA page", designs: "the User Stories boards", documents: "the Documents page", brainstorms: "the Brainstorm page",
    whiteboards: "the Whiteboards page", toolbox: "the Toolbox page", settings: "Settings", shop: "the shop", diagram: "the Project diagram" };
  const FEATURE_PARTS = [["board", "its whiteboard"], ["notepad", "its notepad"], ["diff", "its code diff"], ["commit", "its Commit page"],
    ["mr", "its Merge request page"], ["suggestions", "its Review page"], ["decide", "its Decide page"], ["validate", "its Validate page"]];

  // What the person is looking at, for the chat: { label, route, feature, doc, board, tag }.
  function pageInfo() {
    const r = typeof parseRoute === "function" ? parseRoute() : {};
    const out = { label: "", route: location.hash || "", feature: "", doc: "", board: "", tag: "" };
    const featureWords = name => {
      const f = typeof featureCache !== "undefined" ? featureCache.get(name) : null;
      return `the feature ${name}` + (f && f.title && f.title !== name ? ` ("${f.title}")` : "");
    };
    const docTitle = (name, file) => {
      const f = typeof featureCache !== "undefined" ? featureCache.get(name) : null;
      const meta = f && [...(f.docList || []), ...(f.notes || [])].find(x => x.file === file);
      return meta ? meta.doc || meta.name || file : String(file).replace(/\.md$/i, "");
    };
    if (r.page === "feature") {
      out.feature = r.name;
      const part = r.doc ? `its document ${docTitle(r.name, r.doc)}` : r.diagram ? "its diagram"
        : (FEATURE_PARTS.find(([k]) => r[k]) || [, "its Overview"])[1];
      if (r.doc) out.doc = r.doc;
      out.label = `${featureWords(r.name)}, ${part}`;
    } else if (r.page === "home" && r.tag) {
      const s = (typeof sessionInfo !== "undefined" && sessionInfo.get(r.tag)) || {};
      out.tag = r.tag;
      out.feature = s.feature || "";
      out.label = `the workflow session ${s.name || r.tag}` + (s.feature ? ` of ${featureWords(s.feature)}` : "")
        + (s.status ? ` (${s.status})` : "");
      const t = typeof paneActiveTab === "function" ? paneActiveTab() : null;
      if (t) { out.label += `, with ${docTitle(t.feature, t.file)} of ${t.feature} open beside it`; out.doc = t.file; }
    } else if (r.page === "taskboard") {
      out.board = r.name;
      out.label = `the Tasks board ${r.name}` + (r.task ? `, the task ${r.task}` : r.view !== "board" ? `, its ${r.view}` : "");
    } else if (r.page === "design") {
      out.board = r.name;
      out.label = `the User Stories board ${r.name}` + (r.card ? `, the story ${r.card}` : "");
    } else if (r.page === "document") out.label = `the design document ${r.name}`;
    else if (r.page === "brainstorm") out.label = `the brainstorm ${r.name}` + (r.section && r.section !== "overview" ? `, its part ${r.section}` : "");
    else if (r.page === "whiteboard") out.label = `the whiteboard ${r.name}`;
    else if (r.page === "qabug") out.label = r.id === "new" ? "QA, a new bug" : `QA, the bug ${r.id}`;
    else if (r.page === "qaplan") { out.feature = r.name; out.label = `QA, the test plan of ${featureWords(r.name)}` + (r.area ? `, area ${r.area}` : ""); }
    else if (r.page === "mrs") out.label = r.key ? `the merge request ${r.key}` + (r.tab ? `, its ${r.tab} tab` : "") : PAGE_NAMES.mrs;
    else if (r.page === "mode") out.label = `the home page of the ${typeof currentMode !== "undefined" && currentMode ? currentMode : ""} mode`.replace("  ", " ");
    else out.label = PAGE_NAMES[r.page] || (r.page ? `the ${r.page} page` : "Tatty");
    return out;
  }

  function drawSees() {
    if (!sees) return;
    sees.textContent = "Claude sees: " + pageInfo().label;
  }

  // The feature a link in the panel is read against (features.js's linkTarget): the chat's own, else the page's.
  function feature() {
    const c = chatList.get(currentId);
    return (c && c.feature) || pageInfo().feature || "";
  }

  // ------------------------------------------------------------- the chats

  async function loadList() {
    if (loading) return loading;
    loading = (async () => {
      try {
        const got = await api("/api/sidechats");
        list = Array.isArray(got) ? got : [];
        chatList.clear();
        for (const c of list) {
          chatList.set(c.id, c);
          if (!seen.has(c.id)) seen.set(c.id, c.count || 0); // (what was there when the page opened has been seen)
        }
      } catch { /* the badge says so */ }
      loading = null;
      drawDot();
      if (!hist.hidden) drawHistory();
    })();
    return loading;
  }

  const empty = c => !c.count && c.kind !== "side"; // (a side chat is about something before its first message)

  function mount(id) {
    if (!id) return;
    if (view && view.id === id && view.node.isConnected) { markSeen(id); view.focus(); return; }
    if (view && view.dirty() && !confirm("Discard the message you haven't sent?")) return;
    currentId = id;
    view = chatView(id, { live: true, terminal: true, placeholder: "Ask about Tatty, this project or this page…  (Enter sends, Shift+Enter for a new line)",
      empty: (chatList.get(id) || {}).kind === "side" ? "" : "Ask anything: how to do something in Tatty, where a feature is up to, what a workflow step does, or about the page you are on. Claude can read the project, its features and the toolbox, but can't change anything.",
      extra: () => ({ page: pageInfo() }),
      onSent: c => { const known = chatList.get(c.id); if (known) known.title = c.title; } });
    bodyBox.replaceChildren(view.node);
    markSeen(id);
    drawSees();
    view.focus();
  }

  function markSeen(id) {
    const c = chatList.get(id);
    if (c) seen.set(id, c.count || 0);
    unread.delete(id);
    if (typeof dropToast === "function") dropToast("chat:" + id);
    drawDot();
  }

  function drawDot() {
    if (!dot) return;
    dot.hidden = !unread.size;
    btn.title = unread.size ? `Ask Claude · ${unread.size} answer${unread.size === 1 ? "" : "s"} you haven't read`
      : "Ask Claude about Tatty, this project or this page (read only)";
  }

  // A chat to work in when the panel opens: the one on show, else the last spoken in, else a new one.
  async function ensureChat() {
    await loadList();
    if (currentId && chatList.has(currentId)) return currentId;
    if (list.length) return list[0].id;
    const c = await make({ kind: "main" });
    return c ? c.id : "";
  }

  // POST /api/chat/new; with nowhere to work (no project open, no repository known) it asks which folder.
  async function make(body) {
    let c;
    try { c = await api("/api/chat/new", body); } catch (e) {
      if (e.status !== 400 || body.project || !/project/i.test(e.message || "")) { alert(e.message || e); return null; }
      const project = await pickChatProject(); // chat.js
      if (!project) return null;
      try { c = await api("/api/chat/new", { ...body, project }); } catch (e2) { alert(e2.message || e2); return null; }
    }
    const row = { ...c, messages: undefined, context: undefined, count: 0, last: "", lastTs: c.created || Date.now() / 1000 };
    list = [row, ...list.filter(x => x.id !== c.id)];
    chatList.set(c.id, row);
    seen.set(c.id, 0);
    return c;
  }

  async function newChat() {
    const here = chatList.get(currentId);
    if (here && empty(here) && here.kind === "main" && view && view.node.isConnected) { view.focus(); return; } // (it is new already)
    const reuse = list.find(c => empty(c) && c.kind === "main");
    const c = reuse || await make({ kind: "main" });
    if (!c) return;
    setOpen(true);
    mount(c.id);
  }

  // A side chat about a piece of something ({ source, selected, around }), opened in the panel.
  async function openAbout(context, project = "") {
    if (!build()) return;
    const r = typeof parseRoute === "function" ? parseRoute() : {};
    const c = await make({ kind: "side", tag: r.tag || "", context, project: project || "",
      feature: (context && context.source && context.source.feature) || "" });
    if (!c) return;
    setOpen(true);
    mount(c.id);
  }

  async function openChat(id) {
    if (!build()) return;
    setOpen(true);
    await loadList();
    if (id && chatList.has(id)) mount(id);
    else mount(await ensureChat());
  }

  function setOpen(on) {
    if (!build()) return;
    open = !!on;
    save();
    aside.hidden = !open;
    btn.setAttribute("aria-pressed", String(open));
    btn.classList.toggle("on", open);
    document.body.classList.toggle("sdc-open", open);
    if (open) setWidth(width, false);
    else showHistory(false);
  }

  async function toggle(on) {
    const want = on === undefined ? !open : !!on;
    if (!want) { setOpen(false); return; }
    setOpen(true);
    const id = await ensureChat();
    if (id) mount(id);
  }

  // ------------------------------------------------------------- the history

  function showHistory(on) {
    if (!hist) return;
    hist.hidden = !on;
    histBtn.setAttribute("aria-expanded", String(!!on));
    if (on) { drawHistory(); loadList(); }
  }

  function drawHistory() {
    const rows = list.filter(c => !empty(c) || c.id === currentId);
    if (!rows.length) { hist.replaceChildren(el("p", { class: "dim small sdc-hist-none" }, "No other chats in this project yet.")); return; }
    hist.replaceChildren(...rows.map(c => {
      const when = c.lastTs ? timeNode(c.lastTs * 1000) : "";
      const pick = el("button", { type: "button", role: "menuitem", class: "sdc-hist-pick" + (c.id === currentId ? " on" : ""),
        title: `${c.kind === "side" ? "Side chat" : "Chat"} in ${c.project}` + (c.feature ? ` · ${c.feature}` : ""),
        onclick: () => { showHistory(false); mount(c.id); } },
        unread.has(c.id) ? el("span", { class: "sdc-unread", "aria-label": "Not read yet" }) : "",
        el("span", { class: "sdc-hist-title" }, c.title || "Chat"),
        el("span", { class: "sdc-hist-when dim small" }, c.busy ? "answering…" : when, c.count ? ` · ${c.count} message${c.count === 1 ? "" : "s"}` : ""));
      const x = el("button", { type: "button", class: "sdc-hist-x", title: "Remove this chat from the list (its conversation is kept by Claude Code)",
        "aria-label": "Remove " + (c.title || "the chat"), onclick: () => remove(c) }, "×");
      return el("div", { class: "sdc-hist-row" }, pick, x);
    }));
  }

  async function remove(c) {
    if (c.busy && !confirm("This chat is still answering. Stop it and remove it?")) return;
    try { await api("/api/chat/close", { id: c.id }); } catch (e) { if (e.status !== 404) { alert(e.message || e); return; } }
    gone(c.id);
  }

  // A chat closed (here or in another window): off the list, and off the panel if it was on show.
  function gone(id) {
    list = list.filter(x => x.id !== id);
    chatList.delete(id);
    unread.delete(id);
    if (typeof dropToast === "function") dropToast("chat:" + id);
    drawDot();
    if (!hist.hidden) drawHistory();
    if (id === currentId) {
      currentId = "";
      view = null;
      bodyBox.replaceChildren();
      if (open) ensureChat().then(next => { if (next && !currentId) mount(next); });
    }
  }

  // ------------------------------------------------------------- news of a chat (chat.js passes every "chat" event)

  async function chatEvent(ev) {
    if (!built) return;
    if (ev.closed) { gone(ev.id); return; }
    const finished = ev.done && "ok" in ev; // (a turn's end; a summary's end says done without ok)
    if (!ev.new && !finished) {
      const c = chatList.get(ev.id);
      if (c && "busy" in ev) { c.busy = ev.busy; if (!hist.hidden) drawHistory(); }
      return;
    }
    await loadList(); // (a new chat from another window, or the count of messages after an answer)
    const c = chatList.get(ev.id);
    if (!c || !finished) return; // (not one of this project's side chats)
    const fresh = !ev.ts || ev.ts * 1000 >= pageOpened - 5000; // (the event log is replayed when the page opens)
    const looking = open && currentId === ev.id && !document.hidden;
    if (looking || !fresh) { if (looking) markSeen(ev.id); return; }
    if ((c.count || 0) <= (seen.get(ev.id) || 0)) return;
    unread.add(ev.id);
    drawDot();
    if (!hist.hidden) drawHistory();
    if (typeof toastNote === "function") toastNote("chat:" + ev.id, { kind: ev.ok ? "Claude answered" : "Not answered", bad: !ev.ok,
      title: c.title || "Chat", sub: c.kind === "side" ? "Side chat" + (c.feature ? " · " + c.feature : "") : "Ask Claude",
      go: () => openChat(ev.id) });
  }

  // ------------------------------------------------------------- starting

  // The compact bubble has a chat of its own (chat.js's compactChatView): the panel waits for the full window.
  const bubble = () => document.body.classList.contains("companion") && !document.body.classList.contains("expanded");

  function start() {
    if (!build()) return;
    setWidth(width, false);
    loadList();
    if (open && !bubble()) toggle(true);
    else if (open) setOpen(true); // (shown, by the CSS, once the window is expanded)
    document.addEventListener("tt-expanded", () => { if (open && !currentId) toggle(true); });
  }

  if (typeof token !== "undefined" && token) start();

  return { open: openChat, openAbout, toggle, chatEvent, feature, pageInfo };
})();
