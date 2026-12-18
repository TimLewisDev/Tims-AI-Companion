// P1 Taskbar perch: tiny avatars standing along the top edge of the taskbar, left of the tray, grouped by
// project with a coloured ledge. Full = little whole avatars with their ID flag; Small = heads peeking over
// the edge; Hidden = ducked behind the taskbar with only the tops of their heads (and any "!") showing.
// A question makes one stand up and grow above its place, with its bubble.
"use strict";
DockBoard.concept("p1", {
  name: "Taskbar perch",
  caption: "tiny avatars stand on the taskbar's edge by the tray; they duck behind it when hidden",
  render(c, dock, pop) {
    const { el } = c;
    const hidden = c.size === "hidden" || c.allIdle;
    const small = c.size === "small" || hidden;
    const out = c.popped && c.popped.f.id;
    const row = el("div", { class: "p1-row", "data-cost": "dock" });
    for (const g of c.groups) {
      const grp = el("div", { class: `p1-grp pj${g.p.n}` }, el("span", { class: "p1-ledge" }, el("b", null, String(g.p.n))));
      for (const f of g.feats) {
        grp.append(small
          ? c.avatar(f, { head: true, px: 30, small: true, cls: f.id === out ? "out" : "" })
          : c.avatar(f, { px: 46, box: [-2, -8, 108, 140], cls: f.id === out ? "out" : "" }));
      }
      row.append(grp);
    }
    const wrap = el("div", { class: `p1 ${hidden ? "hid" : ""} ${small ? "small" : ""} ${c.held ? "held" : ""}` }, row);
    dock.append(wrap);
    if (!c.popped) return;
    // the caller stands up out of the row and grows, its bubble to its left (the tray is to its right)
    const pp = c.popper(c.popped.f, c.popped.kind, "left");
    pp.style.setProperty("--from-y", "80px");
    pop.append(pp);
    requestAnimationFrame(() => {
      const slot = dock.querySelector(`.dk-av[data-f="${out}"]`);
      const r = c.rect(slot), fig = pp.querySelector(".dk-fig");
      const right = 1920 - (r.left + r.right) / 2 - fig.offsetWidth / 2;
      const row = c.rect(dock.querySelector(".p1-row"));
      c.place(pp, { right: Math.round(Math.max(8, right)), bottom: Math.round(1080 - row.top - 14) });
    });
  },
  notes: `
<ul>
<li><b>Where:</b> along the top edge of the taskbar, just left of the tray, as if they were sitting on it; each project's avatars stand on a ledge in its colour with its number.</li>
<li><b>Full</b> is little whole avatars (about 46 px wide), their ID flag above them: the states read well because their props show. <b>Small</b> is heads peeking over the edge. <b>Hidden</b> ducks them behind the taskbar: only the tops of their heads and any red ! show, and pointing at the row brings them back up.</li>
<li><b>A question</b>: the caller stands up out of the row and grows to full size just above its own place (clear of its neighbours' flags), its bubble to the left; its place keeps a dashed ghost.</li>
<li><b>Good:</b> takes no screen a window uses (the strip above the taskbar is the last place anything sits), near the clock and the tray where people already look for alerts, and it reads like a row of taskbar buttons. <b>Less good:</b> it needs the taskbar at the bottom (a side or auto-hidden taskbar needs another home), and the row grows with the count: eight whole avatars are about 500 px.</li>
</ul>`,
});
