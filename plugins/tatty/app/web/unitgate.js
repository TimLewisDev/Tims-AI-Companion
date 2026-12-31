// The break after a validated work unit (the server's "the break after a validated work unit").
// When the workflow has marked a unit Done and another unit follows, a card in the attention strip says so
// and offers two buttons: Commit work (one click: the files the workflow's task results name, nothing
// else, never a push) and Continue to the next unit (always a new session). The Continue button closes
// the card; Commit does not, so the unit can be committed before moving on or not at all.

function unitGateCard(f) {
  const g = f.unitGate;
  if (!g) return "";
  const note = el("p", { class: "small", id: "unit-gate-note", role: "status" },
    g.committed ? el("span", {}, "Committed as ", el("code", {}, g.committed), ". Nothing was pushed.") : "");
  const commit = el("button", { type: "button", id: "unit-commit" }, g.committed ? "Commit more work" : "Commit work");
  const nextWord = () => (committed ? `Continue to ${g.next}` : `Continue to ${g.next} without committing`);
  let committed = !!g.committed;
  const next = el("button", { type: "button", class: "primary", id: "unit-continue" }, nextWord());
  const say = (cls, ...nodes) => note.replaceChildren(el("span", { class: cls }, ...nodes));
  commit.addEventListener("click", async () => {
    commit.disabled = next.disabled = true;
    say("dim small", "Committing…");
    try {
      const r = await api("/api/unit-commit", { name: f.name });
      featureCache.delete(f.name);
      commit.textContent = "Commit more work";
      committed = true;
      next.textContent = nextWord();
      say("", "Committed ", el("code", {}, r.commit), ` ${r.subject}. ${r.files} file${r.files === 1 ? "" : "s"}; nothing was pushed.` +
        (r.others ? ` ${r.others} other changed file${r.others === 1 ? " was" : "s were"} left uncommitted.` : ""));
    } catch (e) { say("st missing commit-error", String(e.message || e)); }
    commit.disabled = next.disabled = false;
  });
  next.addEventListener("click", async () => {
    commit.disabled = next.disabled = true;
    say("dim small", "Opening a new session…");
    tell("allow-foreground");
    try {
      const r = await api("/api/unit-continue", { name: f.name });
      featureCache.delete(f.name);
      if (r.ok) {
        sessionInfo.set(r.tag, { tag: r.tag, feature: f.name, name: r.name, command: r.command, project: r.project,
          started: Date.now() / 1000, status: "starting" });
        location.hash = "#workflows/" + encodeURIComponent(r.tag);
        return;
      }
      say("st missing", "Couldn't open a terminal here. Run this yourself: ", el("code", {}, r.said || ""));
    } catch (e) { say("st missing", String(e.message || e)); }
    commit.disabled = next.disabled = false;
  });
  return el("div", { class: "stand primary unit-gate", id: "unit-gate", "data-unit": g.unit },
    el("p", {}, el("strong", {}, `Work unit ${g.unit} is validated`), g.outcome ? ` (${g.outcome})` : "",
      `. Commit it now if you like, then carry on with ${g.next}.`),
    el("div", { class: "start-actions" }, commit, next), note);
}

// ---- the break the workflow waits at (the server's "breaks the workflow waits at")
// Where a toolbox skill would stop and ask "continue, or stop here?" it records the wait and ends its turn;
// the card in the attention strip shows Continue / Skip / Stop and this sends the answer. The running session is
// told to read it; with none open, Continue and Skip ask which section to start next.
//
// Continue in new session (fresh): the server closes the open session, answers the break and names the section the next
// step belongs to; its Start panel is opened, and the Start that follows says `handoff` so the new session is told to read
// the answer (server.py NEW_SESSION_NOTE). pendingHandoff holds that between the two, for a little while.
let pendingHandoff = null; // { name, key, at }
const handoffFor = (name, key) => !!pendingHandoff && pendingHandoff.name === name && pendingHandoff.key === key && Date.now() - pendingHandoff.at < 30 * 60 * 1000;

// Opens the section's Start panel once the page has drawn the closed session's section as startable (the Overview's Start
// button is disabled while a session of it is running, and the page is drawn again a moment after it closes). From any
// other page (most often the closed session's own workflow tab) the feature's Overview is opened first. Where it is not
// startable in a while the strip asks which section instead, as a break with no session open does.
function startWhenReady(name, key) {
  // (the button of a page that is shown: a card not picked yet is hidden, and a hidden page may keep an old one)
  const shown = b => { const page = b.closest('[id^="page-"]'); return !page || page.classList.contains("on"); };
  const buttons = () => [...document.querySelectorAll("#start-" + key)];
  const here = [...document.querySelectorAll(".overview.ag")].some(o => o.dataset.feature === name && shown(o));
  // (opened from elsewhere, the Overview a hidden page kept is old: only the one drawn after it opens counts)
  const stale = here ? [] : buttons();
  if (!here) location.hash = featureHref(name);
  const ready = () => buttons().some(b => shown(b) && !b.disabled && !stale.includes(b));
  let tries = 0;
  const wait = setInterval(() => {
    const go = ready();
    if (go || ++tries > 100) {
      clearInterval(wait);
      if (go) startFromOverview(key); // overview.js
      else { sectionAsk = { name }; route(); }
    }
  }, 150);
}

async function gateAnswer(f, choice, buttons, fresh = false) {
  for (const b of buttons) b.disabled = true;
  try {
    const r = await api("/api/gate", { name: f.name, choice, ...(fresh ? { fresh: true } : {}) });
    featureCache.delete(f.name);
    if (r.fresh && r.section) {
      pendingHandoff = { name: f.name, key: r.section, at: Date.now() };
      startWhenReady(f.name, r.section);
      return;
    }
    if (r.ask) sectionAsk = { name: f.name };
    route();
  } catch (e) {
    alert(e.message || e);
    for (const b of buttons) b.disabled = b.id === "gate-skip" && b.title !== "" ? true : false;
  }
}

// A break was recorded (or answered) for a feature: draw its page again if it is the one open.
function gateSeen(ev) {
  if (!ev.feature) return;
  featureCache.delete(ev.feature);
  if (pageEls.feature.classList.contains("on") && featureView && featureView.name === ev.feature) refreshFeature(ev.feature);
  else needsChanged(ev.feature); // (a workflow tab of it, or the lists: the break shows there too)
}
