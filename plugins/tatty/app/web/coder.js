// How a feature's coder behaves while it builds: two settings on the Build section's panel, kept by the
// server per feature and carried by each new Build session (TT_VERIFY, TT_CRITICS). The server's f.coder is
// { verify, critics, choices }, or null when the installed toolbox is too old to read them (then nothing shows).
// A choice applies from the next Build session.

const CODER_FIELDS = [
  { key: "verify", label: "Human verification", values: {
    "per-unit": "After every work unit", off: "Off (agent checks only)", agent: "Agent decides" } },
  { key: "critics", label: "Critics", values: {
    none: "None", auto: "Coder applies their findings", choose: "I choose what to apply", end: "Review at the end" } },
];

function coderPanel(f) {
  if (!f.coder) return "";
  const note = el("span", { class: "small dim", role: "status" }, "Applies from the next Build session.");
  const rows = CODER_FIELDS.map(fd => {
    const sel = el("select", { id: "coder-" + fd.key, "aria-label": fd.label },
      ...f.coder.choices[fd.key].map(v => el("option", { value: v }, fd.values[v] || v)));
    sel.value = f.coder[fd.key];
    sel.addEventListener("change", async () => {
      sel.disabled = true;
      try {
        const r = await api("/api/coder", { name: f.name, [fd.key]: sel.value });
        f.coder[fd.key] = r[fd.key];
        featureCache.delete(f.name);
        note.textContent = "Saved. Applies from the next Build session.";
      } catch (e) { sel.value = f.coder[fd.key]; note.textContent = String(e.message || e); }
      sel.disabled = false;
    });
    return el("label", { class: "coder-field" }, fd.label + " ", sel);
  });
  return el("div", { class: "coder-panel", id: "coder-panel" }, el("strong", {}, "Coder"), ...rows, note);
}
