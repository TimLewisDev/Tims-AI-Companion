// How a feature's coder behaves while it builds. Two settings, kept by the server per feature and carried by
// each new Build session: how a validated work unit is verified, and what the critic agents' findings lead to.
// The server's f.coder is { verify, critics, choices }, or null when the installed toolbox is too old to read
// them (then nothing shows). The menu is split.js's showMenu; a choice applies from the next Build session.

const CODER_LABELS = {
  verify: { title: "Human verification", "per-unit": "After every work unit", off: "Off (agent checks only)", agent: "Agent decides" },
  critics: { title: "Critics", none: "None", auto: "Coder applies their findings", choose: "I choose what to apply", end: "Review at the end" },
};

let reopenCoder = null; // the feature whose menu to open again once the page has redrawn after a change

function coderButton(f) {
  if (!f.coder) return "";
  const btn = el("button", { type: "button", id: "feature-coder", "aria-haspopup": "menu", "aria-expanded": "false",
    title: "How the coder verifies work units and uses critics. Applies from the next Build session." }, "Coder ▾");
  let closedAt = 0;
  const closed = () => { btn.setAttribute("aria-expanded", "false"); closedAt = Date.now(); };
  const change = async (key, value) => {
    btn.setAttribute("aria-expanded", "false");
    try { await api("/api/coder", { name: f.name, [key]: value }); } catch (e) { alert(e.message || e); return; }
    reopenCoder = f.name;
    featureCache.delete(f.name);
    route();
  };
  const rows = key => f.coder.choices[key].map(v => ({
    label: (f.coder[key] === v ? "● " : "○ ") + CODER_LABELS[key][v], ok: true,
    title: CODER_LABELS[key].title + ": " + CODER_LABELS[key][v], run: () => change(key, v) }));
  const open = () => {
    const r = btn.getBoundingClientRect();
    btn.setAttribute("aria-expanded", "true");
    showMenu(Math.max(4, r.right - 280), r.bottom + 4,
      [{ label: CODER_LABELS.verify.title, ok: false, why: "Choose one" }, ...rows("verify"),
       { label: CODER_LABELS.critics.title, ok: false, why: "Choose one" }, ...rows("critics")],
      "Coder", "Applies from the next Build session", closed); // split.js
  };
  btn.addEventListener("click", () => { if (Date.now() - closedAt >= 250) open(); });
  if (reopenCoder === f.name) {
    reopenCoder = null;
    const again = n => { if (btn.isConnected) open(); else if (n < 40) setTimeout(() => again(n + 1), 50); };
    setTimeout(() => again(0), 0);
  }
  return btn;
}
