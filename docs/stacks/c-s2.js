// S2 Fan: the stack's cards are held like a hand of cards behind its face, their corners showing.
// Pointing at the stack spreads them so each card's type and ID can be read; each one can be pointed at,
// dragged out or right-clicked on its own.
"use strict";
(function () {
  const K = window.Kit, el = K.el, M = K.model;
  Board.register({
    id: "s2", name: "Fan", kind: "sleek",
    tagline: "Its cards are held like a hand behind the face; point at it and they spread.",
    note: {
      idea: "The deck again, but the cards behind it are fanned like a hand, so their corners (type colour, ID) show even at rest, and spread further when you point at the stack. You can see what is in a stack without opening anything.",
      make: "As the others. Dropping a card on a fan adds a new corner at the right of the hand, which says \"it went in\" more plainly than a count going up.",
      crowded: "A fan is about 22px taller than a card (the corners above the face) whatever its size; past six cards the corners get thin, so the hand shows six and a \"+n\".",
      cost: "Medium. The leaves are absolutely placed and rotated through the CSSOM (no style attributes), and pointing at one must win over the card under it. The column's scroll box clips the spread a little at the edges, so the angles are kept small.",
      risks: "Hover-only reading: on touch, and for keyboard users, the spread comes on focus instead. Small rotated text is harder to read at 200% scaling over Remote Desktop; the corners show only the ID, and the full title is in a tooltip.",
    },
    stack(st, ctx) {
      const ms = M.members(st), shown = ms.slice(0, 6), n = shown.length;
      const leaves = shown.map((t, i) => {
        const leaf = el("div", { class: `tcard s2-leaf s2-${t.type.toLowerCase()}`, "data-drag": t.id, "data-in": st.id, "data-id": t.id, title: `${t.id}: ${t.title}`, tabindex: "-1" },
          el("span", { class: "s2-corner" }, K.icon(t.type), el("span", { class: "jkey" }, t.id.split("-").pop())));
        const mid = (n - 1) / 2;
        leaf.style.setProperty("--a", String(i - mid));
        leaf.style.setProperty("--i", String(i));
        return leaf;
      });
      const box = el("div", { class: `s2 s2-n${n}` },
        el("div", { class: "s2-hand" }, leaves, ms.length > 6 ? el("span", { class: "s2-more dim" }, `+${ms.length - 6}`) : ""),
        el("div", { class: "tcard s2-face" }, K.face(st, ctx)));
      box.style.setProperty("--n", String(n));
      return box;
    },
  });
})();
