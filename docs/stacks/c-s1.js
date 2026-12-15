// S1 Deck: the stack is one card with the edges of the cards under it showing, like a deck on a table.
// "▾ Show" lays the cards out in place under it; "▴ Hide" puts them back.
"use strict";
(function () {
  const K = window.Kit, el = K.el, M = K.model;
  Board.register({
    id: "s1", name: "Deck", kind: "sleek",
    tagline: "One card with the edges of the others under it; Show lays them out in place.",
    note: {
      idea: "The closest to a card: the stack is the same size as a task, so the board's rhythm doesn't change. Two or three edges under it say \"there's more than one\" at a glance; their count and the type mix say how many and what. A bug stack's edges are red.",
      make: "All three ways work on it: Ctrl+click and Stack them, a card dropped on a card, a card dropped on the deck. Show is the only new control on the card.",
      crowded: "Best of the six: a deck takes one card's height plus 8px, however many cards it has. Shown, it grows by a short card per member, so a six-card deck opened in the backlog pushes the rest down; Hide is always at the top.",
      cost: "Small. card() gets a branch for a stack: the same .tcard face, two pseudo-edges and a list that opens. Drag and drop need one new target kind (a card over a card). No new layout.",
      risks: "Shown cards inside a column can be mistaken for loose ones; they are indented and joined by a line, and their own drag takes them out of the stack. The edges are subtle in the light theme.",
    },
    stack(st, ctx) {
      const open = ctx.ui.open.has(st.id);
      const just = ctx.ui.justOpened === st.id; // the deal plays once, when it is shown, not on every redraw
      if (just) ctx.ui.justOpened = null;
      const toggle = el("button", { type: "button", class: "sk-toggle s1-toggle", "aria-expanded": String(open),
        title: open ? "Put the cards back in the deck" : "Lay the cards out under it",
        onclick: () => { if (open) ctx.ui.open.delete(st.id); else { ctx.ui.open.add(st.id); ctx.ui.justOpened = st.id; } ctx.redraw(); } }, open ? "▴ Hide" : "▾ Show");
      const n = el("div", { class: `s1 s1-n${Math.min(st.members.length, 3)}${open ? " s1-open" : ""}${just ? " s1-just" : ""}` },
        el("i", { class: "s1-edge s1-e2", "aria-hidden": "true" }), el("i", { class: "s1-edge s1-e1", "aria-hidden": "true" }),
        el("div", { class: "tcard s1-face" }, K.face(st, ctx, { top: toggle })),
        open ? el("div", { class: "s1-list" }, M.members(st).map(t => K.card(t, ctx, { inStack: st.id, cls: "s1-member" }))) : "");
      return n;
    },
  });
})();
