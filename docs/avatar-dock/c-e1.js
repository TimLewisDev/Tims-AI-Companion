// E1 Edge shelf: a slim glass strip on the right edge of the screen, one row per feature, banded by project.
// Full = head, ID and what it's doing; Small = heads only; Hidden = a sliver tab that slides the strip out
// when the pointer reaches it. A question makes its avatar hop off the shelf beside its own row.
"use strict";
DockBoard.concept("e1", {
  name: "Edge shelf",
  caption: "a strip on the screen's edge holds every feature's head; it slides away to a sliver tab",
  render(c, dock, pop) {
    const { el } = c;
    const hidden = c.size === "hidden" || c.allIdle;
    const small = c.size === "small" && !c.allIdle;
    const out = c.popped && c.popped.f.id;
    const strip = el("div", { class: "e1-strip dk-glass", "data-cost": hidden ? null : "dock" });
    const waiting = c.waiting.length;
    if (waiting && !hidden) strip.append(el("div", { class: "e1-wait" }, el("span", { class: "dk-count hot" }, "!", ` ${waiting} waiting`)));
    for (const g of c.groups) {
      strip.append(el("div", { class: `e1-band pj${g.p.n}`, title: `${g.p.name}, project ${g.p.n}` },
        el("b", null, String(g.p.n)), small ? null : el("span", null, g.p.name), small ? null : el("span", { class: "e1-n" }, String(g.feats.length))));
      for (const f of g.feats) {
        const av = c.avatar(f, { head: true, px: small ? 34 : 40, small, chip: small ? "auto" : "none", cls: f.id === out ? "out" : "" });
        strip.append(small ? el("div", { class: "e1-cell" }, av)
          : el("div", { class: "e1-row", "data-row": f.id }, av,
            el("div", { class: "e1-txt" }, el("span", { class: "dk-fid" }, f.id), el("span", { class: `e1-doing lv-${c.level(f)}` }, c.doing(f)))));
      }
    }
    const tab = el("div", { class: "e1-tab dk-glass", "data-cost": hidden ? "dock" : null, title: "The features: point here to slide them out" },
      c.needCount ? el("span", { class: "e1-tabbang" }, String(c.needCount)) : null,
      el("span", { class: "e1-tabn" }, c.allIdle ? "z" : String(c.feats.length)));
    const wrap = el("div", { class: `e1 ${hidden ? "hid" : ""} ${small ? "small" : ""} ${c.held ? "held" : ""}` }, tab, strip);
    dock.append(wrap);
    if (!c.popped) return;
    // the popped avatar stands beside its row (or beside the tab, with the strip away), its bubble to the left
    const pp = c.popper(c.popped.f, c.popped.kind, "left");
    pp.style.setProperty("--from-x", "80px");
    pop.append(pp);
    requestAnimationFrame(() => {
      const shown = !hidden || c.held;
      const anchor = shown ? (dock.querySelector(`[data-row="${out}"]`) || dock.querySelector(`.dk-av[data-f="${out}"]`)) : tab;
      const r = c.rect(anchor), s = c.rect(shown ? strip : tab);
      const h = pp.offsetHeight;
      const bottom = Math.max(60, Math.min(1080 - h - 8, 1080 - (r.top + r.bottom) / 2 - 70));
      c.place(pp, { right: Math.round(1920 - s.left + 4), bottom: Math.round(bottom) });
    });
  },
  notes: `
<ul>
<li><b>Where:</b> the right edge, centred; it could take any edge (the left suits a right-hand taskbar).</li>
<li><b>Full</b> shows each feature's head, ID and what it is doing, grouped under its project's band (colour, number, name, count): the whole picture at a glance, at about 260×560.</li>
<li><b>Small</b> keeps only the heads and the short IDs (about 70×450): the states still show in the rings and the avatars' own props.</li>
<li><b>Hidden</b> is a sliver tab at the edge carrying the number of features and a red count of questions; pointing at it slides the full strip out over whatever is there, and it slides back when the pointer leaves. When every feature is idle, Full and Small tuck themselves into the tab too ("z").</li>
<li><b>A question</b>: the avatar hops off its own row (off the tab, with the strip away) and stands beside the strip with its bubble to the left; its row keeps a dashed ghost so you can see whose it is.</li>
<li><b>Good:</b> the familiar sidebar shape, the most information per pixel at Full, predictable place. <b>Less good:</b> it covers the edge of a maximised window (scroll bars), and the drawings are only heads.</li>
</ul>`,
});
