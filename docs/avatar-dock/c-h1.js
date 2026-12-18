// H1 Huddle: every feature's avatar piled into one small cluster in the corner above the tray, with a count.
// Pointing at it (or a click) fans them out in a curving stack, each labelled. Full = a pile of heads; Small = a smaller
// pile; Hidden = the one that matters most (a question, a failure, then work) and "+N". A question makes its
// avatar climb out on top of the pile and grow, with its bubble.
"use strict";
(function () {
  // where each head sits in the pile, front first (x, y from the pile's bottom-right corner, in head widths)
  const PILE = [[0, 0], [-.62, -.12], [.5, -.3], [-.3, -.6], [.3, -.82], [-.85, -.62], [.0, -1.1], [-.7, -1.05]];
  const RANK = { needs: 0, oops: 1, celebrate: 2, work: 3, waiting: 4, asleep: 5 };
  DockBoard.concept("h1", {
    name: "Huddle",
    caption: "the avatars huddle in one small pile in the corner; point at it and they fan out",
    render(c, dock, pop) {
      const { el } = c;
      const hidden = c.size === "hidden" || c.allIdle;
      const px = hidden ? 44 : c.size === "small" ? 34 : 50;
      const out = c.popped && c.popped.f.id;
      const order = c.feats.filter(f => f.id !== out)
        .sort((a, b) => RANK[c.level(a)] - RANK[c.level(b)] || c.feats.indexOf(a) - c.feats.indexOf(b));
      const pad = el("div", { class: "h1-pad" });
      c.place(pad, { height: (order.length + 1) * (Math.max(px, 40) + 16) + 60 });
      const pile = el("div", { class: "h1-pile", "data-cost": "dock" });
      const fan = el("div", { class: "h1-fan" });
      const n = order.length;
      order.forEach((f, i) => {
        const [x, y] = PILE[i % PILE.length];
        // the fan: a stack curving up and to the left (as a dock's stack fans), the most urgent nearest the pile,
        // each label to the left of its head, so no label sits on another head
        const step = Math.max(px, 40) + 16;
        // while one has climbed out on top, the stack would run up into its bubble: they fan out to the left instead
        const fx = c.popped ? -Math.round((i + 1) * (step + 26) + 20) : -Math.round(5 * i * i);
        const fy = c.popped ? -8 : -Math.round((i + 1) * step + 6);
        const av = c.avatar(f, { head: true, px, small: px < 40, chip: "none" });
        const item = el("div", { class: `h1-item ${hidden && i > 0 ? "tucked" : ""}`, "data-i": i },
          av, el("span", { class: `h1-label lv-${c.level(f)}` }, el("b", { class: "dk-fid" }, f.id), el("span", { class: "h1-doing" }, " ", c.doing(f))));
        c.place(item, { vars: { "--px": Math.round(x * px * .9) + "px", "--py": Math.round(y * px * .9) + "px",
          "--fx": fx + "px", "--fy": fy + "px", "--z": String(20 - i) } });
        fan.append(item);
      });
      const urgent = c.needCount ? el("span", { class: "dk-count hot" }, `! ${c.needCount}`) : null;
      const projects = hidden ? null : c.groups.map(g => el("span", { class: `dk-pj pj${g.p.n}` }, el("b", null, String(g.p.n)), `${g.feats.length}`));
      const count = el("div", { class: "h1-count" }, projects, urgent,
        el("span", { class: "dk-count" }, hidden && n > 1 ? `+${n - 1}` : `${c.feats.length} features`));
      pile.append(fan, count);
      const wrap = el("div", { class: `h1 ${hidden ? "hid" : ""} sz-${c.size} ${c.held ? "held" : ""} ${c.popped ? "row" : ""}` }, pad, pile);
      dock.append(wrap);
      if (!c.popped) return;
      // the caller climbs out on top of the pile: it stands on the pile's top, its bubble to the left
      const pp = c.popper(c.popped.f, c.popped.kind, "left");
      pp.style.setProperty("--from-y", "60px");
      pop.append(pp);
      requestAnimationFrame(() => {
        const r = c.rect(pile);
        c.place(pp, { right: Math.round(1920 - r.right - 6), bottom: Math.round(1080 - r.top - 30) });
      });
    },
    notes: `
<ul>
<li><b>Where:</b> the corner above the tray, where today's Tatty stands; it takes about as much room as he does, whatever the number of features.</li>
<li><b>Full</b> is a pile of heads (the most urgent in front, the rest behind it), the count and a dot per project with how many it has. <b>Small</b> is the same pile smaller. <b>Hidden</b> is one head (a question first, then a failure, then work) with "+N".</li>
<li><b>Point at it</b> (or tab to it) and the pile fans out into a stack curving up and to the left (as a dock's stack does), each head labelled with its ID and what it is doing; hover one for its peek card. Moving off collapses it again. While one has climbed out with a question, they fan out to the left along the bottom instead, so they stay clear of its bubble.</li>
<li><b>A question</b>: the caller climbs out on top of the pile and grows to full size, its bubble to the left; the next question waits as a ! on its head in the pile, and the count turns red.</li>
<li><b>Good:</b> the smallest footprint whatever the count; feels like a crowd of Tattys; nothing to arrange. <b>Less good:</b> at rest you can't see which feature is which without pointing at it (in Same + badge especially), and a fan over a busy corner needs click-through for its empty parts.</li>
</ul>`,
  });
})();
