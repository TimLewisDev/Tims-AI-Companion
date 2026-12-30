// Tatty's Settings page (#settings, the gear beside the connection badge): the
// updates -- the version running, whether Tatty keeps itself up to date, and
// buttons to look and to install by hand -- the LLM tools that are connected (their
// models feed every picker), the model a workflow session starts on and the model of
// each workflow step (both kept by the toolbox's tt-config) -- what the Jira board
// reads, and how chats work (chat.js): who sums up a side chat's context, and their
// model. The
// server does the work (server.py's "updates") and says how it went as "update"
// events.
// Uses app.js's $, el and api, features.js's pageEls and ago, and models.js's pickers.
"use strict";

let settingsBox = null; // the page's element while it is on screen
let settingsNow = null; // the last /api/settings answer
const settingsModelControls = new Set();
const settingsCatalogRenderers = new Set();
let settingsCatalogRefreshTimer = 0;
let settingsCatalogRefreshPending = false;
let settingsCatalogRefreshRunning = false;
let settingsCatalogRefreshRevision = 0;

function queueSettingsCatalogRefresh() {
  if (!settingsBox || !settingsBox.classList.contains("on")) return;
  settingsCatalogRefreshRevision++;
  settingsCatalogRefreshPending = true;
  clearTimeout(settingsCatalogRefreshTimer);
  settingsCatalogRefreshTimer = setTimeout(refreshSettingsCatalog, 120);
}

async function refreshSettingsCatalog() {
  if (settingsCatalogRefreshRunning) return;
  if (!settingsCatalogRefreshPending || !settingsBox || !settingsBox.classList.contains("on")) return;
  if (settingsBox.contains(document.activeElement)) return;
  const revision = settingsCatalogRefreshRevision;
  settingsCatalogRefreshPending = false;
  settingsCatalogRefreshRunning = true;
  try {
    const [inventory, settings, modelConfig] = await Promise.all([
      loadModels(true), api("/api/settings"), api("/api/model-config")
    ]);
    if (!inventory || !inventory.models) throw new Error("The model catalog is unavailable.");
    if (!settingsBox || !settingsBox.classList.contains("on")) return;
    if (settingsBox.contains(document.activeElement)) {
      settingsCatalogRefreshPending = true;
      return;
    }
    settingsNow = { ...settingsNow, ...settings };
    for (const control of settingsModelControls) {
      if (!control.select.isConnected) { settingsModelControls.delete(control); continue; }
      control.refreshed = true;
      const saved = control.touched ? control.select.value : (settingsNow[control.key] || "");
      control.select.replaceChildren(...settingsModelOptions(inventory, saved, control.first));
      control.select.value = saved;
    }
    for (const render of settingsCatalogRenderers) render(inventory, modelConfig);
  } catch {
    settingsCatalogRefreshPending = settingsCatalogRefreshRevision !== revision;
  } finally {
    settingsCatalogRefreshRunning = false;
    if (settingsCatalogRefreshPending && !settingsBox.contains(document.activeElement)) queueSettingsCatalogRefresh();
  }
}

document.addEventListener("tt-models-changed", queueSettingsCatalogRefresh);
document.addEventListener("focusout", () => {
  if (settingsCatalogRefreshPending) queueSettingsCatalogRefresh();
});

// The gear shows a dot when there is something to do about an update.
function markGear(update) {
  const todo = update && (update.status === "ready" || update.status === "available");
  $("#settings-link .dot").hidden = !todo;
}

async function renderSettings(box) {
  settingsBox = box;
  try { settingsNow = await api("/api/settings"); } catch (e) {
    box.replaceChildren(el("div", { class: "settings-page" }, el("p", {}, "Can't read the settings: " + e.message)));
    return;
  }
  drawSettings();
}

// The patch notes under Updates: closed to start; the last 10 releases, and Show more for 10 more.
const PATCH_NOTES_PAGE = 10;
let patchNotesShown = PATCH_NOTES_PAGE;
let patchNotesOpen = false;
let patchNotesList = null; // /api/releases, read the first time the section is opened

function patchNotes() {
  const box = el("details", { class: "patch-notes", id: "patch-notes" });
  box.open = patchNotesOpen;
  box.append(el("summary", {}, "Patch notes"));
  const body = el("div", { class: "pn-body" });
  box.append(body);
  const draw = () => {
    if (!patchNotesList) { body.replaceChildren(el("p", { class: "dim small" }, "Loading…")); return; }
    if (!patchNotesList.length) { body.replaceChildren(el("p", { class: "dim small" }, "No patch notes in this build.")); return; }
    const items = patchNotesList.slice(0, patchNotesShown).map(r => {
      const at = r.summary.indexOf(": ");
      const title = at > 0 && at < 60 ? r.summary.slice(0, at) : "";
      const text = title ? r.summary.slice(at + 2) : r.summary;
      return el("article", { class: "pn-release" },
        el("h4", {}, "v" + r.version, el("span", { class: "dim small" }, " " + r.date + (title ? " · " + title : ""))),
        el("p", {}, text),
        (r.notes || []).map(n => el("p", { class: "dim small" }, n)));
    });
    const more = patchNotesList.length - patchNotesShown;
    body.replaceChildren(...items, more > 0 ? el("button", { type: "button", id: "patch-notes-more",
      onclick: () => { patchNotesShown += PATCH_NOTES_PAGE; draw(); } }, "Show more (" + more + " older)") : "");
  };
  const load = async () => {
    if (patchNotesList) return draw();
    draw();
    try { patchNotesList = await api("/api/releases"); } catch (e) { patchNotesList = []; }
    draw();
  };
  box.addEventListener("toggle", () => { patchNotesOpen = box.open; if (box.open) load(); });
  if (box.open) load();
  return box;
}

// Search the settings: the box under the title hides every section whose headings, labels, hints and field names
// don't hold all the words typed (option lists don't count: a model's name would match half the page). It is kept
// when the page redraws, and sections that fill in later (the model lists) are filtered as they arrive.
let settingsFind = "";
function settingsSectionText(sec) {
  const parts = [];
  const walk = n => {
    if (n.nodeType === 3) { parts.push(n.nodeValue); return; }
    if (n.nodeType !== 1 || n.tagName === "OPTION" || n.tagName === "SCRIPT" || n.tagName === "STYLE") return;
    for (const a of ["aria-label", "placeholder", "title"]) if (n.getAttribute(a)) parts.push(n.getAttribute(a));
    for (const c of n.childNodes) walk(c);
  };
  walk(sec);
  return parts.join(" ").toLowerCase();
}
function applySettingsFind(page) {
  const words = settingsFind.toLowerCase().split(/\s+/).filter(Boolean);
  let shown = 0;
  for (const sec of page.querySelectorAll(":scope > section")) {
    const text = words.length ? settingsSectionText(sec) : "";
    const hit = words.every(w => text.includes(w));
    if (sec.hidden === hit) sec.hidden = !hit;
    if (hit) shown++;
  }
  const none = page.querySelector("#settings-find-none");
  if (none) none.hidden = shown > 0;
}
function settingsSearch() {
  const box = el("input", { type: "search", id: "settings-find", class: "settings-find", placeholder: "Search settings",
    "aria-label": "Search settings", autocomplete: "off", value: settingsFind });
  const none = el("p", { class: "dim", id: "settings-find-none", hidden: true }, "No settings match.");
  const wrap = el("div", { class: "settings-find-row" }, box, none);
  const page = () => wrap.closest(".settings-page");
  box.addEventListener("input", () => { settingsFind = box.value; const p = page(); if (p) applySettingsFind(p); });
  box.addEventListener("keydown", e => {
    if (e.key === "Escape" && box.value) { e.preventDefault(); box.value = ""; box.dispatchEvent(new Event("input")); }
  });
  // after it is on the page: filter now, and again whenever a section's content changes
  queueMicrotask(() => {
    const p = page();
    if (!p) return;
    applySettingsFind(p);
    let queued = false;
    new MutationObserver(() => {
      if (queued || !settingsFind) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; applySettingsFind(p); });
    }).observe(p, { childList: true, subtree: true });
  });
  return wrap;
}

function drawSettings() {
  if (!settingsBox || !settingsNow) return;
  const s = settingsNow, u = s.update;
  const busy = u.status === "checking" || u.status === "updating";
  const auto = el("input", { type: "checkbox", id: "auto-update" });
  auto.checked = s.autoUpdate;
  auto.addEventListener("change", async () => {
    try { settingsNow = await api("/api/settings", { autoUpdate: auto.checked }); } catch (e) { alert(String(e)); }
    drawSettings();
  });
  const act = async action => {
    try { await api("/api/update", { action }); } catch (e) { if (e.status !== 409) alert(String(e)); }
  };
  const look = el("button", { type: "button", id: "update-check", onclick: () => act("check") }, "Check for updates");
  const install = el("button", { type: "button", id: "update-apply", class: "primary", onclick: () => act("apply") },
    "Update now");
  look.disabled = busy;
  install.disabled = busy;
  const when = u.checked ? `Last checked ${ago(u.checked)}.` : "Not checked yet.";
  const words = { checking: "Looking for a newer version…", updating: "Installing the update…", idle: "" }[u.status];
  settingsBox.replaceChildren(el("div", { class: "settings-page" },
    el("h2", {}, "Settings"),
    settingsSearch(),
    el("section", {},
      el("h3", {}, "Updates"),
      el("p", {}, "Tatty ", el("strong", {}, s.version)),
      el("label", { class: "opt-row" }, auto,
        el("span", {}, el("strong", {}, "Keep Tatty and the toolbox up to date automatically"),
          el("br"), el("span", { class: "dim small" },
            "Looks when Tatty starts and every few hours, and installs newer versions of Tatty and the toolbox. The installed Tatty restarts itself to update, once no session or job is running; otherwise Tatty's takes effect the next time you start it. The toolbox's, in Claude sessions you start after."))),
      (u.plugins || []).length ? el("table", { class: "plugins", id: "update-plugins" },
        el("tr", {}, el("th", {}, "Plugin"), el("th", {}, "Installed"), el("th", {}, "Latest"), el("th", {})),
        (u.plugins || []).map(r => el("tr", { class: r.status }, el("td", {}, r.name), el("td", {}, r.installed || "?"),
          el("td", {}, r.available || "?"), el("td", { class: "dim small" }, { ready: "installed, not in use yet", available: "update waiting", current: "up to date" }[r.status] || "")))) : null,
      el("p", { class: "upd-status " + u.status, id: "update-status" }, words !== undefined && words !== "" ? words : (u.message || "")),
      restartPanel(u),
      el("p", { class: "dim small" }, when),
      el("div", { class: "actions" }, look, u.status === "available" || (!s.autoUpdate && u.status !== "checkout") ? install : null),
      patchNotes()),
    themeSettings(s),
    perchSettings(s),
    llmSettings(),
    sessionSettings(),
    stepSettings(),
    chatSettings(s),
    branchSettings(s),
    unitySettings(s),
    sectionSkillSettings(),
    mergeSkillSettings(),
    mrSettings(s),
    mrsSettings(s),
    jiraSettings(s),
    helperModelSettings(s),
    debugSettings()));
}

// Debug: Tatty coins out of nowhere, for trying the shop (wallet.js shows them arriving). Locked
// behind a password the server checks (server.py's debug_coins); once it is right, this window
// remembers it until it closes (sessionStorage), and forgets it again with Lock.
const DEBUG_PASS = "tt-debug";
function debugSettings() {
  const box = el("section", { id: "debug-settings" });
  const head = () => el("h3", {}, "Debug");
  const draw = () => {
    const pass = sessionStorage.getItem(DEBUG_PASS) || "";
    const msg = el("span", { class: "dim small", id: "debug-said" });
    if (!pass) {
      const pw = el("input", { type: "password", id: "debug-password", placeholder: "Password", autocomplete: "off", "aria-label": "Debug password" });
      const unlock = async () => {
        try {
          await api("/api/debug/coins", { password: pw.value, amount: 0 });
          sessionStorage.setItem(DEBUG_PASS, pw.value);
          draw();
        } catch (e) {
          msg.textContent = e.status === 403 ? "That isn't it." : e.message;
          pw.select();
        }
      };
      pw.addEventListener("keydown", e => { if (e.key === "Enter") unlock(); });
      box.replaceChildren(head(), el("p", { class: "dim small" }, "Tools for trying Tatty out. Locked."),
        el("div", { class: "actions" }, pw, el("button", { type: "button", id: "debug-unlock", onclick: unlock }, "Unlock"), msg));
      return;
    }
    const amount = el("input", { type: "number", id: "debug-amount", value: "100", step: "1", min: "0", "aria-label": "Coins to award or take" });
    const unlocks = el("div", { id: "debug-unlocks", class: "debug-unlocks" });
    // a refused password locks the section again; anything else is shown
    const failed = e => { if (e.status === 403) { sessionStorage.removeItem(DEBUG_PASS); draw(); return; } msg.textContent = e.message; };
    // n coins in (positive) or out (negative) of this project's wallet
    const give = async n => {
      if (!n) return;
      try {
        const r = await api("/api/debug/coins", { password: pass, amount: n });
        msg.textContent = `Balance: ${r.coins.toLocaleString()}`;
      } catch (e) { failed(e); }
    };
    const takeAll = async () => {
      try {
        const have = (await api("/api/debug/coins", { password: pass, amount: 0 })).coins;
        if (have) await give(-have); else msg.textContent = "Balance: 0";
      } catch (e) { failed(e); }
    };
    // the unlocks that can be taken away again: the free ones can't be (Tatty is always at least himself)
    const drawUnlocks = async () => {
      let w;
      try { w = await api("/api/wallet"); } catch (e) { unlocks.replaceChildren(el("span", { class: "dim small" }, e.message)); return; }
      const cat = w.catalogue, free = new Set(cat.avatars.filter(a => !a.price).map(a => a.id));
      const name = id => (([...cat.avatars, ...cat.items].find(x => x.id === id)) || {}).name || id;
      const mine = w.owned.filter(id => !free.has(id));
      const lock = async id => {
        try {
          await api("/api/debug/lock", { password: pass, id });
          msg.textContent = id === "all" ? "Every unlock is locked again." : `${name(id)} is locked again.`;
          drawUnlocks();
        } catch (e) { failed(e); }
      };
      unlocks.replaceChildren(
        el("p", { class: "dim small" }, "Unlocked" + (w.project ? ` in ${w.project.name}` : "") + ": " + (mine.length ? "lock one to buy it again." : "nothing to take away.")),
        mine.length ? el("div", { class: "actions" },
          ...mine.map(id => el("button", { type: "button", class: "debug-relock", "data-id": id, title: "Take this unlock away (no refund)", onclick: () => lock(id) }, `Lock ${name(id)}`)),
          el("button", { type: "button", id: "debug-relock-all", onclick: () => lock("all") }, "Lock all")) : "");
    };
    box.replaceChildren(head(),
      el("p", { class: "dim small" }, "Award or take Tatty coins in this project's wallet: they arrive in the purse like any others. Coins and unlocks belong to the project."),
      el("div", { class: "actions" },
        ...[10, 100, 1000].map(n => el("button", { type: "button", class: "debug-give", onclick: () => give(n) }, `+${n}`)),
        ...[10, 100, 1000].map(n => el("button", { type: "button", class: "debug-take", onclick: () => give(-n) }, `−${n}`)),
        amount,
        el("button", { type: "button", id: "debug-award", class: "primary", onclick: () => give(Math.abs(parseInt(amount.value, 10)) || 0) }, "Award"),
        el("button", { type: "button", id: "debug-take", onclick: () => give(-Math.abs(parseInt(amount.value, 10)) || 0) }, "Take"),
        el("button", { type: "button", id: "debug-take-all", onclick: takeAll }, "Take all"),
        el("button", { type: "button", id: "debug-lock", onclick: () => { sessionStorage.removeItem(DEBUG_PASS); draw(); } }, "Lock"),
        msg),
      unlocks);
    drawUnlocks();
  };
  draw();
  return box;
}

// What an installed update leaves to restart (server.py's "restarting"): this server,
// when Tatty itself was updated, and the sessions going. A restart keeps the sessions:
// they are written down and the new server takes them back, each one saying hello
// again by itself. Sessions started before the update still have the old mod and
// skills until they are started again.
function restartPanel(u) {
  const r = u.restart;
  if (!r || (!r.server && !r.stale)) return null;
  const going = r.sessions.length, plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const say = el("p", { class: "dim small", id: "restart-say" });
  const go = el("button", { type: "button", id: "update-restart", class: "primary" }, "Restart Tatty");
  go.addEventListener("click", async () => {
    const risks = [r.openQuestions && `${plural(r.openQuestions, "unanswered question")} will be lost`,
      r.busy && `${plural(r.busy, "background job")} will be stopped`].filter(Boolean);
    if (risks.length && !confirm(risks.join(" and ") + ". Restart anyway?")) return;
    go.disabled = true;
    say.textContent = "Restarting…";
    try {
      const a = await api("/api/restart", {});
      restarting = true;
      say.textContent = `Restarting${a.kept ? `, keeping ${plural(a.kept, "session")}` : ""}. The tray window reconnects by itself; a browser tab needs reopening.`;
    } catch (e) { say.textContent = ""; go.disabled = false; alert(e.message || e); }
  });
  return el("div", { class: "restart-panel", id: "restart-panel" },
    r.server ? el("p", { id: "restart-server" }, `Tatty ${u.installed} is installed, but this server is still ${u.running}. Restarting loads it.`) : null,
    going ? el("p", { class: "dim small", id: "restart-sessions" },
      `${plural(going, "session")} going: ${r.sessions.map(s => s.name || s.tag).join(", ")}.`,
      r.server ? " They are kept, and reattach by themselves after the restart." : "") : null,
    r.stale ? el("p", { class: "dim small", id: "restart-stale" },
      `${plural(r.stale, "session")} started before the update, so still on the old mod and skills until started again.`) : null,
    r.server ? [go, say] : null);
}

// Theme (theme.js): the button in the header flips light and dark; this is where to
// go back to following Windows. Saved as it changes.
function themeSettings(s) {
  const radio = (value, label, hint) => {
    const input = el("input", { type: "radio", name: "theme", id: "theme-" + (value || "windows"), value });
    input.checked = (s.theme || "") === value;
    input.addEventListener("change", async () => {
      const saved = window.TattyTheme ? await TattyTheme.set(value) : null;
      if (saved) settingsNow = saved;
    });
    return el("label", { class: "opt-row" }, input, el("span", {}, el("strong", {}, label), el("br"), el("span", { class: "dim small" }, hint)));
  };
  const section = el("section", { id: "theme-settings" },
    el("h3", {}, "Theme"),
    el("p", { class: "dim small" }, "The ☀ / ☾ button beside the gear switches between light and dark. Your choice is kept; Match Windows goes back to following Windows' own setting."),
    radio("", "Match Windows", "Light or dark as Windows is."),
    radio("light", "Light", ""),
    radio("dark", "Dark", ""));
  // the header button changes it too: keep the choice shown here in step
  const follow = e => {
    if (!section.isConnected) { document.removeEventListener("tt-theme", follow); return; }
    const want = $("#theme-" + (e.detail || "windows"));
    if (want) want.checked = true;
  };
  document.addEventListener("tt-theme", follow);
  return section;
}

// The taskbar perch (the tray app's PerchWindow): how big its Tattys are drawn. One setting for every project's
// perch: each tray app reads perchScale from Tatty's settings.json and follows it within a couple of seconds, so it is
// saved while the slider moves (a moment after it stops), not only when it is let go.
function perchSettings(s) {
  // one slider: its setting, its range, saved while it moves (a moment after it stops)
  const scale = (key, label, aria, min, max, resetLabel) => {
    const value = el("output", { id: `set-${key}-value`, for: `set-${key}` }, s[key] + "%");
    const slider = el("input", { id: `set-${key}`, type: "range", min: String(min), max: String(max), step: "5", value: String(s[key]), "aria-label": aria });
    let soon = null, sent = s[key];
    const save = async () => {
      const want = Math.max(min, Math.min(max, Math.round(Number(slider.value) || 100)));
      if (want === sent) return;
      sent = want;
      try { settingsNow = await api("/api/settings", { [key]: want }); } catch (e) { alert(String(e)); }
    };
    slider.addEventListener("input", () => { value.textContent = slider.value + "%"; clearTimeout(soon); soon = setTimeout(save, 250); });
    slider.addEventListener("change", () => { clearTimeout(soon); save(); });
    const reset = el("button", { type: "button", id: `set-${key}-reset`, onclick: () => { slider.value = "100"; value.textContent = "100%"; save(); } }, resetLabel);
    return el("div", { class: "field-row" }, el("strong", {}, label), el("span", { class: "perch-scale" }, slider, value, reset));
  };
  return el("section", { id: "perch-settings" },
    el("h3", {}, "Taskbar perch"),
    el("p", { class: "dim small" }, "The little Tattys standing on the taskbar, one for each feature running. These sizes are for every project's perch. Whether they are Full, Small or Hidden, and which edge of the screen it stands on, is in Tatty's own menu (right-click him or the tray icon: Taskbar perch) or by dragging the perch; the labels follow it: above the Tattys on the bottom, below on the top, beside them on a side."),
    scale("perchScale", "Size", "Size of the taskbar perch, in percent", 75, 250, "Normal size"),
    scale("perchLabelScale", "Labels", "Size of the labels beside the Tattys on the perch, in percent", 50, 250, "Normal size"));
}

// Chats (chat.js): who writes the summary of what a side chat is about, and the
// model chats answer with. Each is saved as it changes; the next chat uses it.
function chatSettings(s) {
  const radio = (value, label, hint) => {
    const input = el("input", { type: "radio", name: "chat-summary", id: "chat-summary-" + value, value });
    input.checked = s.chatSummary === value;
    input.addEventListener("change", async () => {
      try { settingsNow = await api("/api/settings", { chatSummary: value }); } catch (e) { alert(String(e)); }
    });
    return el("label", { class: "opt-row" }, input, el("span", {}, el("strong", {}, label), el("br"), el("span", { class: "dim small" }, hint)));
  };
  const model = settingsModelSelect("chatModel", s.chatModel);
  return el("section", { id: "chat-settings" },
    el("h3", {}, "Chats"),
    el("p", { class: "dim small" }, "A side chat starts with what you picked out of a workflow and a summary of it, put in front of your first message."),
    radio("tatty", "Tatty writes the summary", "Where the piece came from, in a line. Free, and at once."),
    radio("model", "A small model writes the summary", "Two or three sentences on what the piece is about. Costs a little, and takes a few seconds."),
    el("label", { class: "field-row" }, el("strong", {}, "Model"), model,
      el("span", { class: "dim small" }, "The model chats answer with. Blank: Tatty's default.")));
}

// Branches (see "branches and merging" in the server): every workflow Tatty starts works on a branch of its
// own, named from this prefix and the feature's name. Saved when the box is left.
function branchSettings(s) {
  const input = el("input", { id: "set-branchPrefix", value: s.branchPrefix, "aria-label": "Branch prefix" });
  input.addEventListener("change", async () => {
    try { settingsNow = await api("/api/settings", { branchPrefix: input.value.trim() }); input.value = settingsNow.branchPrefix; }
    catch (e) { alert(String(e)); }
  });
  return el("section", { id: "branch-settings" },
    el("h3", {}, "Branches"),
    el("p", { class: "dim small" }, "A workflow started from Tatty works on a new branch of its own, made when it first starts, so two workflows don't trample each other. Tatty switches branches, and commits only when you press Commit on a feature's page: pushing and opening the request are yours (the Review step's merge phase helps)."),
    el("label", { class: "field-row" }, el("strong", {}, "Branch prefix"), input,
      el("span", { class: "dim small" }, "Letters, digits, - and _, each part ending in /: feature/ gives feature/ABC-12-fix-the-thing.")));
}

// Unity (see "Open in Unity" on the Worktrees page): the folder the Unity Hub installs its Editors into, when it
// isn't the usual one. Each Editor is a folder named for its version inside it. Saved when the box is left.
function unitySettings(s) {
  const input = el("input", { id: "set-unityEditorsRoot", value: s.unityEditorsRoot || "", placeholder: "Usual places", "aria-label": "Unity Editors folder", autocomplete: "off" });
  input.addEventListener("change", async () => {
    try { settingsNow = await api("/api/settings", { unityEditorsRoot: input.value.trim() }); input.value = settingsNow.unityEditorsRoot; }
    catch (e) { alert(String(e)); }
  });
  return el("section", { id: "unity-settings" },
    el("h3", {}, "Unity"),
    el("p", { class: "dim small" }, "The Worktrees page's Open in Unity starts the Editor version a project was saved with. Tatty looks in the Unity Hub's usual folders; if your Editors are somewhere else, say where."),
    el("label", { class: "field-row" }, el("strong", {}, "Editors folder"), input,
      el("span", { class: "dim small" }, "The folder that holds a folder per version, such as D:\\Unity\\Editor (which has 2022.3.10f1 inside). Blank: the usual places.")));
}

// Skills for each section: the skills a section's Start runs, in order. Your default (kept in the settings)
// sits beside this project's own chain (kept by /api/section-skills); a project without one uses your default.
// The Merge row also reads the older Merge request skill setting below as this project's override.
const SECTION_SKILL_ROWS = [["explore"], ["debug"], ["plan"], ["plan:lite", "Small change"], ["breakdown"], ["build"],
  ["build:nobreakdown", "No breakdown"], ["review"], ["merge"]];
const LEGACY_MERGE_TAG = "from your earlier Merge skill setting; changing it here replaces that setting";

// An ordered chain of chips, each with up, down and remove, and an Add skill menu. Any change calls onChange(list).
function chainEditor(chain, onChange, skills) {
  const list = [...chain];
  const label = id => (skills.find(x => x.id === id) || {}).label || id;
  const change = next => onChange([...next]);
  const swap = (i, j) => { const next = [...list]; [next[i], next[j]] = [next[j], next[i]]; change(next); };
  const chips = list.map((id, i) => {
    const gone = skills.length > 0 && !skills.some(x => x.id === id);
    const btn = (text, title, disabled, fn) => {
      const b = el("button", { type: "button", class: "small", title, "aria-label": title + " " + label(id), onclick: fn }, text);
      b.disabled = disabled;
      return b;
    };
    return el("span", { class: "chip" + (gone ? " skip" : ""), title: id },
      label(id), " ",
      btn("up", "Move earlier", i === 0, () => swap(i, i - 1)),
      btn("down", "Move later", i === list.length - 1, () => swap(i, i + 1)),
      btn("×", "Remove", list.length <= 1, () => change(list.filter((_, k) => k !== i))));
  });
  const free = skills.filter(x => !list.includes(x.id));
  const add = el("select", { class: "small", "aria-label": "Add skill" }, el("option", { value: "" }, "Add skill"),
    free.map(x => el("option", { value: x.id }, x.label || x.id)));
  add.disabled = !free.length;
  add.addEventListener("change", () => { if (add.value) change([...list, add.value]); });
  const dropped = skills.length ? list.filter(id => !skills.some(x => x.id === id)) : [];
  return el("div", {},
    el("div", { class: "actions" }, chips, add),
    dropped.map(id => el("div", { class: "dim small" }, `Dropped ${id}: that skill isn't installed`)));
}

function sectionSkillSettings() {
  const body = el("div", {});
  const box = el("section", { id: "section-skills-settings" },
    el("h3", {}, "Skills for each section"),
    el("p", { class: "dim small" }, "Each section runs its skills in order. Your default applies to every project; a project can replace it for itself. A row saves when it changes."),
    body);
  let data = null, project = "", projectId = "", legacy = "";
  const sameChain = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const rows = new Map();
  const drawRow = key => {
    const tr = rows.get(key);
    if (!tr) return;
    const skills = data.skills || [];
    const [, variant] = SECTION_SKILL_ROWS.find(r => r[0] === key);
    const base = data.defaults[key] || [];
    const mine = data.user[key] || base;
    const proj = data.project[key];
    const legacyHere = key === "merge" && !proj && !!legacy;
    const fail = e => { alert(e.message || e); drawRow(key); };
    const done = () => {
      drawRow(key);
      const mark = tr.querySelector(".ss-saved");
      mark.textContent = "Saved";
      setTimeout(() => { mark.textContent = ""; }, 3000);
    };
    const saveUser = async chain => {
      const table = { ...data.user, [key]: chain };
      if (sameChain(chain, base)) delete table[key];
      try {
        settingsNow = await api("/api/settings", { sectionSkills: table });
        data.user = settingsNow.sectionSkills || table;
        done();
      } catch (e) { fail(e); }
    };
    const clearOld = async () => {
      if (key === "merge" && legacy) { await api("/api/merge/skill", { skill: "" }); legacy = ""; }
    };
    const saveProject = async chain => {
      try {
        const r = await api("/api/section-skills", { section: key, skills: chain, project: projectId });
        data.project = r.table || data.project;
        await clearOld();
        done();
      } catch (e) { fail(e); }
    };
    const useDefault = async () => {
      try {
        if (proj) data.project = (await api("/api/section-skills", { section: key, skills: null, project: projectId })).table || data.project;
        await clearOld();
        done();
      } catch (e) { fail(e); }
    };
    const useBtn = el("button", { type: "button", class: "small", id: "use-default-" + key, onclick: useDefault }, "Use the default");
    let projectCell;
    if (proj || legacyHere) {
      projectCell = el("td", {}, chainEditor(proj || mine, saveProject, skills),
        legacyHere ? el("div", { class: "dim small" }, `${LEGACY_MERGE_TAG}: ${legacy}`) : null,
        el("div", {}, useBtn));
    } else {
      const onlyHere = el("button", { type: "button", class: "small", id: "override-" + key, onclick: () => saveProject(mine) },
        "Use for this project only");
      projectCell = el("td", {}, el("div", { class: "actions" }, mine.map(id => el("span", { class: "chip todo" }, (skills.find(x => x.id === id) || {}).label || id))),
        el("div", { class: "dim small" }, "Uses your default"), el("div", {}, onlyHere));
    }
    tr.replaceChildren(
      el("td", {}, el("strong", {}, SECTION_LABELS[key.split(":")[0]] || key), variant ? el("div", { class: "dim small" }, variant) : null,
        el("span", { class: "dim small ss-saved" })),
      el("td", {}, chainEditor(mine, saveUser, skills)),
      projectCell);
  };
  Promise.all([api("/api/hub").catch(() => null), api("/api/merge/skill").catch(() => null)]).then(async ([hub, merge]) => {
    const open = hub && (hub.projects || []).find(p => p.open);
    project = open ? open.name : "";
    projectId = open ? open.id : "";
    const d = await api("/api/section-skills" + (projectId ? "?project=" + encodeURIComponent(projectId) : ""));
    data = { skills: d.skills || [], defaults: d.defaults || {}, user: d.user || {}, project: d.project || {} };
    legacy = (merge && merge.skill) || "";
    rows.clear();
    for (const [key] of SECTION_SKILL_ROWS) rows.set(key, el("tr", { id: "section-skills-" + key.replace(":", "-") }));
    body.replaceChildren(el("table", { class: "plugins", id: "section-skills-table" },
      el("tr", {}, el("th", {}, "Section"), el("th", {}, "Your default"), el("th", {}, project ? `This project (${project})` : "This project")),
      [...rows.values()]));
    for (const key of rows.keys()) drawRow(key);
  }).catch(() => body.replaceChildren(el("p", { class: "dim small" }, "Couldn't read the skills table.")));
  return box;
}

// Merge request (see "the skill that opens a feature's merge request" in the server): which of your skills
// the merge step uses to open the request, for this project. Blank (Auto) leaves it to the session, which
// looks through the skills it can see. Tatty names none itself: the list is what this project, you and your
// plugins have. Saved when the box is left.
function mergeSkillSettings() {
  const input = el("input", { id: "set-mergeSkill", list: "set-mergeSkill-list", placeholder: "Auto", "aria-label": "Merge request skill", autocomplete: "off" });
  const list = el("datalist", { id: "set-mergeSkill-list" });
  const about = el("div", { class: "dim small", id: "set-mergeSkill-about" });
  let skills = [];
  const describe = () => {
    const hit = skills.find(x => x.name === input.value.trim());
    about.textContent = hit ? `${hit.from}${hit.description ? ": " + hit.description : ""}` : input.value.trim() ? "Not one of the skills found: it is used as typed." : "";
  };
  api("/api/merge/skill").then(r => {
    skills = r.skills || [];
    input.value = r.skill || "";
    list.replaceChildren(...skills.map(x => el("option", { value: x.name }, `${x.from}${x.description ? ": " + x.description.slice(0, 80) : ""}`)));
    describe();
  }).catch(() => { about.textContent = "Couldn't list the skills."; });
  input.addEventListener("input", describe);
  input.addEventListener("change", async () => {
    try { const r = await api("/api/merge/skill", { skill: input.value.trim() }); input.value = r.skill; describe(); }
    catch (e) { alert(String(e.message || e)); }
  });
  return el("section", { id: "merge-skill-settings" },
    el("h3", {}, "Merge request"),
    el("p", { class: "dim small" }, "When a feature reaches its merge step, Tatty starts a session that commits, pushes and opens the request. It can use one of your own skills to open the request (a project's merge request skill, for instance), so the title and description follow your team's template. This is for the current project."),
    el("label", { class: "field-row" }, el("strong", {}, "Skill"), input, list,
      el("span", { class: "dim small" }, "Leave blank for Auto: the session looks through the skills it can see for one that opens merge requests, and otherwise uses glab or gh.")),
    about);
}

// The Merge request page (mr.js): what kind of host this project's requests are on, when its name doesn't
// say, and the model that looks into a comment. Tatty reads the host (glab, gh), and posts only a reply you press Post reply on.
function mrSettings(s) {
  const host = el("select", { id: "set-mrHost", "aria-label": "Merge request host" },
    [["", "Automatic (from the git remote's name)"], ["gitlab", "GitLab"], ["github", "GitHub"], ["bitbucket", "Bitbucket"], ["other", "Something else"]].map(([v, l]) => el("option", { value: v }, l)));
  api("/api/merge/skill").then(r => { host.value = r.mrHost || ""; }).catch(() => {});
  host.addEventListener("change", async () => {
    try { const r = await api("/api/mr/host", { host: host.value }); host.value = r.mrHost; } catch (e) { alert(String(e.message || e)); }
  });
  const model = el("input", { id: "set-mrModel", value: s.mrModel, placeholder: "sonnet", "aria-label": "Model for looking into comments" });
  model.addEventListener("change", async () => {
    try { settingsNow = await api("/api/settings", { mrModel: model.value.trim() }); } catch (e) { alert(String(e)); }
  });
  return el("section", { id: "mr-settings" },
    el("h3", {}, "Merge request page"),
    el("p", { class: "dim small" }, "The feature's Merge request page reads the request, its comments and its diff through glab (GitLab) or gh (GitHub), signed in as you. Tatty posts nothing there but a reply you write and press Post reply on (as you, through the same tool), and never resolves, approves or merges."),
    el("label", { class: "field-row" }, el("strong", {}, "Host"), host,
      el("span", { class: "dim small" }, "Set it when the repository's address doesn't say (a self-hosted server). Other hosts show the link and the branch's own diff.")),
    el("label", { class: "field-row" }, el("strong", {}, "Model"), model,
      el("span", { class: "dim small" }, "The model that looks into a comment, reading the code. Blank: sonnet.")));
}

// The Merge requests page (mrs.js): how often the list is read (through glab or gh: no model, no tokens), whether a new
// request that needs you rings the bubble, and the model that reviews.
function mrsSettings(s) {
  const save = async body => { try { settingsNow = await api("/api/settings", body); } catch (e) { alert(String(e)); } };
  const poll = el("input", { id: "set-mrsPoll", type: "number", min: "0", max: "1440", value: String(s.mrsPoll), "aria-label": "Minutes between reads of the list" });
  poll.addEventListener("change", () => save({ mrsPoll: Math.max(0, Math.min(1440, Math.round(Number(poll.value) || 0))) }));
  const alerts = el("input", { id: "set-mrsAlerts", type: "checkbox", "aria-label": "Alert when a request needs me" });
  alerts.checked = !!s.mrsAlerts;
  alerts.addEventListener("change", () => save({ mrsAlerts: alerts.checked }));
  const model = el("input", { id: "set-mrsModel", value: s.mrsModel, placeholder: "sonnet", "aria-label": "Model for reviewing" });
  model.addEventListener("change", () => save({ mrsModel: model.value.trim() }));
  return el("section", { id: "mrs-settings" },
    el("h3", {}, "Merge requests page"),
    el("p", { class: "dim small" }, "The list of requests that involve you is read through glab (GitLab) or gh (GitHub), signed in as you: no model and no tokens. A review or a chat uses the model below. Tatty sends a comment, reply or resolve only after you confirm its exact text."),
    el("label", { class: "field-row" }, el("strong", {}, "Check every"), poll, el("span", { class: "dim small" }, "minutes. 0 turns checking off (Refresh on the page still reads it).")),
    el("label", { class: "field-row" }, el("strong", {}, "Alert me"), alerts, el("span", { class: "dim small" }, "in the bubble when a request starts needing you.")),
    el("label", { class: "field-row" }, el("strong", {}, "Model"), model, el("span", { class: "dim small" }, "The model that reviews and answers about a request. Blank: sonnet.")));
}

function settingsModelOptions(data, saved, first) {
  const providers = new Map((data.providers || []).map(p => [p.provider, p]));
  const catalogUsable = data.available !== false && data.compatible !== false
    && (!data.catalog || data.catalog.usable);
  const models = catalogUsable ? (data.models || []).filter(m => {
    const provider = providers.get(m.provider);
    return provider && provider.state === "connected" && settingsNow.providerEnabled[m.provider] !== false;
  }) : [];
  const options = modelOptions(models, first);
  if (!saved) return options;
  const value = saved;
  const candidate = models.find(m => modelValue(m) === value);
  const existing = options.flatMap(group => group.tagName === "OPTGROUP" ? [...group.children] : [group])
    .find(option => option.value === value);
  if (candidate && candidate.runnable && existing) {
    existing.selected = true;
  } else if (existing) {
    existing.disabled = true;
    existing.selected = true;
    existing.textContent = `${candidate ? candidate.label : saved} (unavailable)`;
  } else {
    const known = (data.models || []).find(m => modelValue(m) === value);
    options.push(el("option", { value, disabled: true, selected: true },
      `${known ? known.label : saved} (unavailable)`));
  }
  return options;
}

function retainEffort(select, models, model, saved, first) {
  const list = effortsOf(models, model);
  const options = effortOptions(list, first);
  if (saved && !list.includes(saved)) {
    options.push(el("option", { value: saved, disabled: true, selected: true }, `${saved} (unavailable)`));
  }
  select.replaceChildren(...options);
  select.value = saved || "";
}

function settingsModelSelect(key, saved, first = "Tatty's default") {
  const select = el("select", { id: "set-" + key, "aria-label": key === "chatModel" ? "Model" : `${key} model` },
    el("option", { value: "" }, first));
  const control = { key, select, first, refreshed: false, touched: false };
  settingsModelControls.add(control);
  select.addEventListener("change", async () => {
    control.touched = true;
    try { settingsNow = await api("/api/settings", { [key]: select.value }); }
    catch (e) { alert(String(e)); }
  });
  loadModels().then(d => {
    if (!select.isConnected || control.refreshed) return;
    select.replaceChildren(...settingsModelOptions(d || {}, saved, first));
    select.value = saved || "";
  });
  return select;
}

// The Jira board's reading (jira.js): which tickets, and the sign-in it reads them with (your site, your email and
// an Atlassian API token). The token is sent once, kept by Tatty and never shown again.
function jiraSettings(s) {
  const jql = el("input", { id: "set-jiraJql", value: s.jiraJql, class: "wide", "aria-label": "Tickets (JQL)" });
  jql.addEventListener("change", async () => {
    try { settingsNow = await api("/api/settings", { jiraJql: jql.value.trim() }); } catch (e) { alert(String(e)); }
  });
  const site = el("input", { id: "set-jiraAuthSite", "aria-label": "Jira site", placeholder: "example.atlassian.net", autocomplete: "off" });
  const email = el("input", { id: "set-jiraAuthEmail", type: "email", "aria-label": "Atlassian email", autocomplete: "off" });
  const token = el("input", { id: "set-jiraAuthToken", type: "password", "aria-label": "Atlassian API token", autocomplete: "off" });
  const said = el("p", { class: "small", id: "jira-auth-said" });
  const state = el("p", { class: "dim small", id: "jira-auth-state" });
  const connect = el("button", { type: "button", id: "jira-connect", class: "primary" }, "Connect");
  const disconnect = el("button", { type: "button", id: "jira-disconnect" }, "Disconnect");
  const link = el("a", { id: "jira-token-page", href: "https://id.atlassian.com/manage-profile/security/api-tokens", target: "_blank", rel: "noopener" }, "Create an API token");
  const draw = a => {
    site.value = a.site || a.boardSite || site.value;
    email.value = a.email || email.value;
    token.value = "";
    token.placeholder = a.configured ? "Saved: paste a new one to replace it" : "Paste your API token";
    state.textContent = a.configured ? `Connected to ${a.site} as ${a.email}.` : "Not connected: Jira's board and tickets can't be read until it is.";
    disconnect.hidden = !a.configured;
    if (a.tokenPage) link.href = a.tokenPage;
  };
  api("/api/jira/auth").then(draw).catch(() => {});
  connect.addEventListener("click", async () => {
    said.className = "small dim";
    said.textContent = "Signing in to Jira…";
    try {
      const a = await api("/api/jira/auth", { site: site.value, email: email.value, token: token.value });
      draw(a);
      said.className = "small ok";
      said.textContent = `Connected${a.who ? " as " + a.who : ""}.`;
    } catch (e) { said.className = "small st missing"; said.textContent = String(e.message || e); }
  });
  disconnect.addEventListener("click", async () => {
    try { draw(await api("/api/jira/auth", { clear: true })); said.className = "small dim"; said.textContent = "Disconnected: Tatty has forgotten the token."; }
    catch (e) { said.className = "small st missing"; said.textContent = String(e.message || e); }
  });
  return el("section", { id: "jira-settings" },
    el("h3", {}, "Jira"),
    el("p", { class: "dim small" }, "The production mode's board reads your tickets from Jira directly with your own Atlassian API token: no model and no tokens spent. ", link, ", then paste it here. It is kept on this machine (protected for your Windows account) and never shown again."),
    state,
    el("label", { class: "field-row" }, el("strong", {}, "Site"), site, el("span", { class: "dim small" }, "Your Jira's address, e.g. example.atlassian.net.")),
    el("label", { class: "field-row" }, el("strong", {}, "Email"), email, el("span", { class: "dim small" }, "The address you sign in to Atlassian with.")),
    el("label", { class: "field-row" }, el("strong", {}, "API token"), token, el("span", { class: "dim small" }, "Checked with Jira when you press Connect.")),
    el("div", { class: "start-actions" }, connect, " ", disconnect),
    said,
    el("label", { class: "field-row" }, el("strong", {}, "Tickets (JQL)"), jql, el("span", { class: "dim small" }, "Which tickets the board shows.")));
}

function helperModelSettings(s) {
  const rows = [
    ["storiesModel", "Stories model", "The model used to write stories."],
    ["tasksModel", "Tasks model", "The model used to write tasks."],
    ["qaModel", "QA model", "The model used to investigate QA findings."],
    ["qaPlanModel", "QA planning model", "The model used to plan QA work."],
    ["docReviewModel", "Document review model", "The model that looks for what a design document is missing."],
    ["brainstormModel", "Brainstorm model", "The model a brainstorm's planning sessions and threads talk with and write the sections."],
    ["brainstormMergeModel", "Brainstorm merge model", "The model that works a part's agreed answers into its text, in one call. Editing only, so a smaller model will often do."]
  ];
  return el("section", { id: "helper-model-settings" },
    el("h3", {}, "Helper models"),
    ...rows.map(([key, label, hint]) => el("label", { class: "field-row" },
      el("strong", {}, label), settingsModelSelect(key, s[key]), el("span", { class: "dim small" }, hint))));
}

// The LLM tools: claude, copilot and codex. Connecting one lists the models it
// offers; the pickers and the step table below take their choices from that list.
// A tool other than claude is listed but can't run a step or a session yet.
const LLM_STATE = {
  connected: "Connected", available: "Installed, not connected", missing: "Connected, but the tool is gone",
  "not installed": "Not installed",
};

function llmSettings() {
  const box = el("section", { id: "llm-settings" }, el("h3", {}, "Connections"),
    el("p", { class: "dim small" }, "The LLM tools Tatty and the toolbox can use. Their models fill the pickers below; today only Claude's can run a workflow."));
  const body = el("div", {});
  const note = el("p", { class: "dim small", id: "llm-note" });
  box.append(body, note);
  const actionInfo = {
    install: { label: "Install", path: "/api/llm-setup", action: "install" },
    "sign-in": { label: "Sign in", path: "/api/llm-setup", action: "signin" },
    connect: { label: "Connect", path: "/api/llms", action: "connect" },
    disconnect: { label: "Disconnect", path: "/api/llms", action: "disconnect" },
    refresh: { label: "Refresh", path: "/api/llms", action: "refresh" }
  };
  const act = async (action, provider) => {
    note.textContent = "Working…";
    try {
      const operation = actionInfo[action];
      const result = await api(operation.path, { action: operation.action, provider });
      const [d] = await Promise.all([api("/api/llms"), loadModels(true)]);
      note.textContent = result.said || d.said || "";
      draw(d);
    } catch (e) { note.textContent = ""; alert(e.message || e); }
  };
  const draw = d => {
    const message = d.compatible === false
      ? "This toolbox is too old to connect LLMs. Update the core plugin."
      : !d.catalog || !d.catalog.usable
        ? d.error || "The model catalog is unavailable. Refresh the connections and try again."
        : "";
    body.replaceChildren(el("table", { class: "plugins", id: "llm-table" },
      el("tr", {}, el("th", {}, "Tool"), el("th", {}, "State"), el("th", {}, "Version"), el("th", {}, "Models"), el("th", {})),
      (d.providers || []).map(p => {
        const here = d.models.filter(m => m.provider === p.provider);
        const listed = here.length ? here.map(m => m.id).join(", ") : "none";
        const buttons = (p.actions || []).filter(action => actionInfo[action]).map(action =>
          el("button", { type: "button", id: `llm-${action}-${p.provider}`, onclick: () => act(action, p.provider) }, actionInfo[action].label));
        const enabled = el("input", { type: "checkbox", "aria-label": `Enable ${p.provider} in Tatty` });
        enabled.checked = settingsNow.providerEnabled[p.provider] !== false;
        enabled.addEventListener("change", async () => {
          enabled.disabled = true;
          try {
            settingsNow = await api("/api/settings", { providerEnabled: { [p.provider]: enabled.checked } });
            queueSettingsCatalogRefresh();
          } catch (e) { enabled.checked = !enabled.checked; alert(e.message || e); }
          finally { enabled.disabled = false; }
        });
        buttons.push(el("label", { class: "opt-row" }, enabled, "Enabled in Tatty"));
        return el("tr", { class: p.state === "connected" ? "current" : "", id: "llm-" + p.provider },
          el("td", {}, p.provider), el("td", {}, LLM_STATE[p.state] || p.state), el("td", { class: "dim small" }, p.version || "-"),
          el("td", { class: "dim small" }, `${listed}${here.some(m => !m.runnable) ? " (not yet runnable)" : ""}`),
          el("td", {}, buttons));
      })),
      message ? el("p", { class: "dim small", id: "llm-catalog-message" }, message) : null);
  };
  const refresh = inventory => {
    if (!box.isConnected) { settingsCatalogRenderers.delete(refresh); return; }
    draw(inventory);
  };
  settingsCatalogRenderers.add(refresh);
  loadModels(true).then(d => {
    if (d) draw(d);
    else body.replaceChildren(el("p", { class: "dim small" }, "Can't read the connections or model catalog."));
  });
  return box;
}

// The model and effort a workflow session starts on when a Start doesn't choose
// (the toolbox's `session` setting in its tt-config), which the Start panels offer first.
function sessionSettings() {
  const box = el("section", { id: "session-settings" }, el("h3", {}, "Workflow session"),
    el("p", { class: "dim small" }, "The model and effort Start launches the main Claude session with, for /tt-workflow and /tt-workflow-lite. A running session can't be switched, so this is set when it starts; each Start can still choose its own. A family name (sonnet) follows its latest model; the versions listed under it pin one."));
  loadModels(true).then(d => {
    if (!d || !d.models) { box.append(el("p", { class: "dim small" }, "Can't read the models.")); return; }
    // No blank model here: every Start that doesn't choose uses this one, so it must name a model.
    const sessionModelOptions = (data, saved) => {
      const options = settingsModelOptions(data, saved, "Choose a model");
      options[0].disabled = true;
      return options;
    };
    const model = el("select", { id: "set-sessionModel", "aria-label": "Model" },
      ...sessionModelOptions(d, d.session.model));
    const effort = el("select", { id: "set-sessionEffort", "aria-label": "Effort" });
    const fillEfforts = saved => retainEffort(effort, d.models, model.value,
      saved === undefined ? effort.value : saved);
    const save = async () => {
      if (!model.value) return;
      try {
        const r = await api("/api/model-config", { action: "set", role: "session", model: model.value, effort: effort.value || "-" });
        d.session = { model: model.value, effort: effort.value };
        modelsAsked = null;
        return r;
      } catch (e) { alert(e.message || e); }
    };
    model.addEventListener("change", () => { fillEfforts(); save(); });
    effort.addEventListener("change", save);
    model.value = d.session.model || "";
    fillEfforts(d.session.effort);
    box.append(el("label", { class: "field-row" }, el("strong", {}, "Model"), model, el("span", { class: "dim small" }, "What a Start begins on when it doesn't choose.")),
      el("label", { class: "field-row" }, el("strong", {}, "Effort"), effort, el("span", { class: "dim small" }, "How hard it thinks.")));
    const refresh = (inventory, modelConfig) => {
      if (!box.isConnected) { settingsCatalogRenderers.delete(refresh); return; }
      const selectedModel = model.value, selectedEffort = effort.value;
      d = { ...d, ...(modelConfig || {}), models: inventory.models || d.models,
        session: (modelConfig && modelConfig.session) || d.session };
      model.replaceChildren(...sessionModelOptions({ ...inventory, models: d.models }, selectedModel));
      model.value = selectedModel;
      fillEfforts(selectedEffort);
    };
    settingsCatalogRenderers.add(refresh);
  });
  return box;
}

// The model and effort of each workflow step, through the toolbox's tt-config: the
// steps that start a subagent apply them when it starts; a step that runs in your
// own session is advisory (the session's model is the one above).
function stepSettings() {
  const box = el("section", { id: "step-settings" }, el("h3", {}, "Step models"),
    el("p", { class: "dim small" }, "Which model and effort each step of the workflow uses for its subagents, in the active mode. Steps marked advisory run in your own session, which the toolbox can only recommend a model for. A step takes a model family (sonnet, opus, haiku, fable); the version a family means is chosen just below, and a specific version can also be chosen for the session above."));
  const body = el("div", {});
  const note = el("p", { class: "dim small", id: "step-note" });
  box.append(body, note);
  let now = null;
  const act = async change => {
    note.textContent = "Working…";
    try { now = await api("/api/model-config", change); note.textContent = now.said || ""; draw(); }
    catch (e) { note.textContent = ""; alert(e.message || e); }
  };
  // Which version each family means: a subagent is started with the family name (sonnet), and the session
  // Start launches is given the version, so the name means it. Not part of a mode. Nothing when the toolbox can't say.
  const familyTable = () => {
    if (!now.families || !now.families.length) return null;
    const rows = now.families.map(f => {
      const newest = f.versions[0];
      const sel = el("select", { id: "family-" + f.family, "aria-label": `${f.family} version` },
        el("option", { value: "" }, f.source === "own" ? `Your own setting (${f.label || f.effective})` : `Newest${newest ? ` (${newest.label})` : ""}`),
        f.versions.map(v => el("option", { value: v.id }, v.label)));
      const selected = f.versions.find(v => v.id === f.chosen);
      if (f.chosen && !selected) sel.append(el("option", { value: f.chosen, disabled: true }, `${f.chosen} (unavailable)`));
      if (f.unavailable && selected) {
        const option = [...sel.options].find(item => item.value === f.chosen);
        option.disabled = true;
        option.textContent = `${selected.label} (unavailable)`;
      }
      sel.value = f.chosen || "";
      sel.disabled = !!f.unavailable;
      sel.addEventListener("change", () => act({ action: "family", family: f.family, model: sel.value || "-" }));
      return el("tr", { id: "family-row-" + f.family, class: f.chosen ? "current" : "" },
        el("td", {}, f.family), el("td", {}, sel), el("td", { class: "dim small" }, f.label || f.effective || "-"));
    });
    return el("div", { id: "family-versions" },
      el("h4", {}, "Model versions"),
      el("p", { class: "dim small" }, "The version each family name means for the steps below. Newest follows the newest the toolbox lists. Applies to workflow sessions started from now on; one already running keeps its version."),
      el("table", { class: "plugins", id: "family-table" },
        el("tr", {}, el("th", {}, "Family"), el("th", {}, "Version"), el("th", {}, "Runs as")), rows));
  };
  const draw = () => {
    if (!now || !now.available) {
      body.replaceChildren(el("p", { class: "dim small" }, "This toolbox is too old to configure models. Update the core plugin."));
      return;
    }
    const active = now.modes.find(m => m.name === now.mode) || { kind: "" };
    const modeSel = el("select", { id: "step-mode", "aria-label": "Mode" }, now.modes.map(m => el("option", { value: m.name }, `${m.name} (${m.kind})`)));
    modeSel.value = now.mode;
    modeSel.addEventListener("change", () => act({ action: "use", mode: modeSel.value }));
    const saveName = el("input", { id: "step-save-name", placeholder: "name", "aria-label": "Name for a new mode" });
    const tools = el("div", { class: "actions" }, el("span", { class: "dim small" }, "Mode "), modeSel, " ",
      saveName, el("button", { type: "button", id: "step-save", onclick: () => saveName.value.trim() && act({ action: "save", name: saveName.value.trim() }) }, "Save as new mode"),
      active.kind === "shipped, edited" ? el("button", { type: "button", id: "step-reset", onclick: () => act({ action: "reset", mode: now.mode }) }, "Reset edits") : null,
      active.kind === "saved" ? el("button", { type: "button", id: "step-delete", onclick: () => act({ action: "delete", mode: now.mode }) }, "Delete mode") : null);
    const row = r => {
      const model = el("select", { id: `step-${r.role}-model`, "aria-label": `${r.role} model` },
        ...settingsModelOptions({ ...now.inventory, models: now.models }, r.model === "-" ? "" : r.model, "Session's own"));
      const effort = el("select", { id: `step-${r.role}-effort`, "aria-label": `${r.role} effort` });
      const fill = saved => retainEffort(effort, now.models, model.value,
        saved === undefined ? effort.value : saved, "Default");
      model.value = r.model === "-" ? "" : r.model;
      fill();
      effort.value = r.effort === "-" ? "" : r.effort;
      const save = () => act({ action: "set", role: r.role, model: model.value || "-", effort: effort.value || "-" });
      model.addEventListener("change", () => { fill(); save(); });
      effort.addEventListener("change", save);
      const changed = r.model !== r.defaultModel || r.effort !== r.defaultEffort;
      return el("tr", { id: "step-" + r.role, class: changed ? "current" : "" },
        el("td", {}, r.kind === "main" ? el("span", {}, r.role, " ", el("span", { class: "dim small" }, "advisory")) : r.role),
        el("td", { class: "dim small" }, r.label), el("td", {}, model), el("td", {}, effort));
    };
    body.replaceChildren(tools, familyTable(), el("table", { class: "plugins", id: "step-table" },
      el("tr", {}, el("th", {}, "Step"), el("th", {}, "What it does"), el("th", {}, "Model"), el("th", {}, "Effort")),
      now.roles.filter(r => r.role !== "session").map(row)));
  };
  Promise.all([api("/api/model-config"), loadModels()]).then(([d, inventory]) => {
    now = { ...d, inventory };
    draw();
    const refresh = (freshInventory, modelConfig) => {
      if (!box.isConnected) { settingsCatalogRenderers.delete(refresh); return; }
      const values = new Map([...body.querySelectorAll("input, select, textarea")].map(control => [control.id, control.value]));
      now = { ...(modelConfig || now), inventory: freshInventory,
        models: (freshInventory.models || (modelConfig && modelConfig.models) || now.models).filter(m => m.scope !== "session") };
      draw();
      for (const [id, value] of values) {
        const control = [...body.querySelectorAll("input, select, textarea")].find(item => item.id === id);
        if (!control) continue;
        if (/-model$/.test(id)) {
          control.replaceChildren(...settingsModelOptions({ ...now.inventory, models: now.models }, value, "Session's own"));
          control.value = value;
        } else if (/-effort$/.test(id)) {
          const role = id.slice("step-".length, -"-effort".length);
          const selectedModel = [...body.querySelectorAll("select")].find(item => item.id === `step-${role}-model`);
          retainEffort(control, now.models, selectedModel && selectedModel.value, value, "Default");
        } else if (id.startsWith("family-")) {
          if (value && ![...control.options].some(option => option.value === value)) {
            control.append(el("option", { value, disabled: true, selected: true }, `${value} (unavailable)`));
          }
          control.value = value;
        } else control.value = value;
      }
    };
    settingsCatalogRenderers.add(refresh);
  }).catch(() => body.replaceChildren(el("p", { class: "dim small" }, "Can't read the step models.")));
  return box;
}

// What the server says about an update, as it happens.
let restartAsked = 0;
let restarting = false; // a restart was asked for: leave its panel as it is
document.addEventListener("tt-event", async e => {
  // The sessions going change as they start and end: ask again (at most every two seconds)
  // while the page says something is waiting to restart.
  const r = settingsNow && settingsNow.update && settingsNow.update.restart;
  if (e.detail.type === "session" && r && (r.server || r.stale) && settingsBox && settingsBox.classList.contains("on")
      && !restarting && Date.now() - restartAsked > 2000) {
    restartAsked = Date.now();
    try {
      settingsNow.update = (await api("/api/settings")).update;
      const old = $("#restart-panel"), fresh = restartPanel(settingsNow.update);
      if (old && fresh) old.replaceWith(fresh); else if (old) old.remove();  // only the panel: the rest may be mid-edit
    } catch { /* the connection badge says so */ }
  }
  if (e.detail.type !== "update") return;
  const { type, seq, ts, ...update } = e.detail;
  if (settingsNow) settingsNow.update = { ...settingsNow.update, ...update };
  markGear(update);
  if (settingsBox && settingsBox.classList.contains("on")) drawSettings();
});

// The dot on the gear needs the state before the page is ever opened.
booted.then(async () => {
  try {
    const s = await api("/api/settings");
    settingsNow = s;
    markGear(s.update);
  } catch { /* the connection badge says so */ }
});
