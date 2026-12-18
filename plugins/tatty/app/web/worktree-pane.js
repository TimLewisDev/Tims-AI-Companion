// The Worktree drawer on a feature's Overview (beside Usage): where the feature's work is, and the changes a person
// can make to it from here: move it to another free slot of the repo's worktree pool, switch its branch, or open the
// Worktrees page. The server's GET /api/worktree says what is possible; POST /api/worktree does the change.

function worktreePane(f) {
  const box = el("div", { class: "worktree-pane", id: "worktree-pane" }, el("p", { class: "dim small" }, "Looking…"));
  const say = el("p", { class: "small", id: "worktree-note", role: "status" });
  const draw = w => {
    if (!w.has) { box.replaceChildren(el("p", { class: "dim" }, w.note || "No branch yet."), openLink()); return; }
    const locked = w.running ? "A session of this feature is running: stop it first." : "";
    const slotSel = el("select", { id: "worktree-slot", "aria-label": "worktree slot", title: "Which free slot takes the feature's branch" },
      ...w.slots.filter(s => s.free || s.current).map(s => el("option", { value: s.slot }, s.slot + (s.current ? " (here)" : ""))));
    slotSel.value = w.slot || (w.slots.find(s => s.free) || {}).slot || "";
    const move = el("button", { type: "button", id: "worktree-move" }, "Move here");
    const branchSel = el("select", { id: "worktree-branch", "aria-label": "branch", title: "Which existing branch is the feature's work on?" },
      ...(w.branches.includes(w.branch) ? w.branches : [w.branch, ...w.branches]).map(n => el("option", { value: n }, n)));
    branchSel.value = w.branch;
    const swap = el("button", { type: "button", id: "worktree-switch" }, "Switch branch");
    const ask = async (body, btn) => {
      move.disabled = swap.disabled = true; btn.textContent = "Working…"; say.className = "small dim"; say.textContent = "";
      try {
        const r = await api("/api/worktree", { name: f.name, ...body });
        featureCache.delete(f.name);
        draw(r);
        say.className = "small"; say.textContent = r.note || "Done.";
      } catch (e) { say.className = "small st missing"; say.textContent = String(e.message || e); move.disabled = swap.disabled = !!locked; btn.textContent = btn === move ? "Move here" : "Switch branch"; }
    };
    move.addEventListener("click", () => ask({ action: "move", slot: slotSel.value }, move));
    swap.addEventListener("click", () => ask({ action: "switch", branch: branchSel.value }, swap));
    const noMove = locked || !w.pool || w.shared || !slotSel.value || slotSel.value === w.slot;
    move.disabled = !!noMove;
    swap.disabled = !!locked || !!w.shared || !w.worktree || branchSel.value === w.branch;
    branchSel.addEventListener("change", () => { swap.disabled = !!locked || !!w.shared || !w.worktree || branchSel.value === w.branch; });
    slotSel.addEventListener("change", () => { move.disabled = !!(locked || !w.pool || w.shared || !slotSel.value || slotSel.value === w.slot); });
    box.replaceChildren(
      el("p", {}, "Branch ", el("code", {}, w.branch), w.worktree ? [" in ", el("code", {}, w.worktree)] : " in the repository's own checkout (no worktree of its own)"),
      w.shared ? el("p", { class: "dim small" }, `It shares ${w.shared}'s checkout, so change it there.`) : "",
      locked ? el("p", { class: "st missing small" }, locked) : "",
      el("div", { class: "worktree-row" }, el("span", { class: "pick-label" }, "Worktree"),
        w.pool ? [slotSel, move] : el("span", { class: "dim small" }, "This repo has no worktree pool: create one on the Worktrees page.")),
      el("div", { class: "worktree-row" }, el("span", { class: "pick-label" }, "Branch"), branchSel, swap,
        w.worktree ? "" : el("span", { class: "dim small" }, "(needs a worktree of its own)")),
      say, openLink());
  };
  const openLink = () => el("p", {}, el("a", { href: "#worktrees", id: "worktree-open" }, "Open the Worktrees page"));
  api("/api/worktree?name=" + encodeURIComponent(f.name)).then(draw).catch(e => box.replaceChildren(el("p", { class: "st missing" }, String(e.message || e))));
  return box;
}
