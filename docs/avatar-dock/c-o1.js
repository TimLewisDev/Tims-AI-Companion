// O1 Orbit and drawer: one main Tatty in the corner (the feature calling you, else the one you went to last)
// with the other features' heads orbiting him. A click on him pulls out a glass drawer from his side, a row
// per feature. Full = main at full size and the orbit; Small = both smaller; Hidden = a small main with "+N",
// the orbit showing only on the pointer. A question swaps the caller in as the main avatar.
"use strict";
DockBoard.concept("o1", {
  name: "Orbit and drawer",
  caption: "one main Tatty with the other features' heads orbiting him; click him for the drawer",
  render(c, dock, pop) {
    const { el, W } = c;
    const hidden = c.size === "hidden" || c.allIdle;
    const px = hidden ? 58 : c.size === "small" ? 74 : 104;
    const mini = hidden ? 30 : c.size === "small" ? 28 : 36;
    const R = hidden ? 92 : c.size === "small" ? 96 : 128;
    const main = c.popped ? c.popped.f : (c.feat(W.last) || c.feats[0]);
    const drawerOpen = (W.ui.drawer || c.held) && !c.popped;
    const others = c.feats.filter(f => f.id !== main.id);
    const [a0, span, rr] = c.popped ? [145, 95, R * 1.05] : [92, 118, R];

    const orbit = el("div", { class: "o1-orbit" });
    others.forEach((f, i) => {
      const t = others.length > 1 ? i / (others.length - 1) : .5;
      const ang = (a0 + t * span) * Math.PI / 180;
      const item = el("div", { class: "o1-item", "data-cost": hidden ? null : "dock" }, c.avatar(f, { head: true, px: mini, small: true }));
      c.place(item, { vars: { "--ox": Math.round(rr * Math.cos(ang)) + "px", "--oy": Math.round(-rr * Math.sin(ang)) + "px", "--dl": (i * -.7) + "s" } });
      orbit.append(item);
    });

    const counts = el("div", { class: "o1-counts" },
      c.needCount ? el("span", { class: "dk-count hot" }, `! ${c.needCount}`) : null,
      hidden ? el("span", { class: "dk-count" }, `+${others.length}`) : null);
    const mainAv = c.avatar(main, { px, cls: "noclick o1-av", chip: "id" });
    mainAv.title = drawerOpen ? "Close the drawer" : "Every feature: open the drawer";
    mainAv.addEventListener("click", e => { e.preventDefault(); W.ui.drawer = !drawerOpen; c.render(); });
    const fig = el("div", { class: "o1-main", "data-cost": "dock" }, c.popped ? null : mainAv, orbit, counts);

    const wrap = el("div", { class: `o1 ${hidden ? "hid" : ""} sz-${c.size} ${drawerOpen ? "drawer" : ""} ${c.held ? "held" : ""}` }, fig);
    if (drawerOpen) wrap.append(o1Drawer(c, main));
    dock.append(wrap);
    if (!c.popped) return;
    const pp = c.popper(c.popped.f, c.popped.kind, "top", { cls: "o1-pop" });
    pp.style.setProperty("--from-x", "0px");
    pop.append(pp);
    c.place(pp, { right: 30, bottom: 58 });
  },
  notes: `
<ul>
<li><b>Where:</b> the corner above the tray, today's Tatty's place. The main avatar is whoever is calling you, else the feature you last went to; the rest orbit his head, banded by colour and number.</li>
<li><b>Full</b> is the main at today's size and the orbit of heads (about 300×300). <b>Small</b> is both smaller. <b>Hidden</b> is a small main with "+N" and a red count; pointing at him brings the orbit out.</li>
<li><b>Click him</b> for the drawer: a glass panel from his side with a row per feature (head, ID, title, stage, what it's doing, Go), grouped by project; picking a row makes it the main and opens it. The orbit gives way to the drawer while it is out.</li>
<li><b>A question</b> swaps the caller in as the main avatar with its bubble above him; the orbit moves round to his lower left to stay clear, and the one that was main joins it. A second question waits as a ! in the orbit.</li>
<li><b>Good:</b> keeps today's Tatty and his whole performance (one full-size avatar acting out what matters most) and the drawer is the clearest list of everything. <b>Less good:</b> the orbit is the largest footprint at rest, and the main avatar changing means the corner "is" a different feature from one minute to the next.</li>
</ul>`,
});

function o1Drawer(c, main) {
  const { el } = c;
  const box = el("div", { class: "o1-drawer dk-glass", "data-cost": "dock" },
    el("div", { class: "o1-dh" }, el("b", null, "Every feature"), el("span", { class: "grow" }),
      el("button", { type: "button", class: "dk-close", "aria-label": "Close", onclick: () => { c.W.ui.drawer = false; c.render(); } }, "×")));
  for (const g of c.groups) {
    box.append(el("div", { class: `o1-band pj${g.p.n}` }, el("b", null, String(g.p.n)), g.p.name, el("span", { class: "grow" }), `${g.feats.length}`));
    for (const f of g.feats) {
      box.append(el("div", { class: `o1-row ${f.id === main.id ? "main" : ""}` },
        c.avatar(f, { head: true, px: 32, small: true, chip: "none" }),
        el("div", { class: "o1-txt" }, el("div", null, el("span", { class: "dk-fid" }, f.id), " ", el("span", { class: "o1-title" }, f.title)),
          el("div", { class: `o1-sub lv-${c.level(f)}` }, `${f.stage} · ${c.doing(f)}`)),
        el("button", { type: "button", class: "dk-go", onclick: () => c.go(f) }, "Go")));
    }
  }
  return box;
}
