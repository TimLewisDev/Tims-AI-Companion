// S3 Tray: the stack is a taller card with a row per card in it: type, ID and title, always readable.
// The chevron folds it to its head; a fold is remembered per stack.
"use strict";
(function () {
  const K = window.Kit, el = K.el, M = K.model;
  const MAX = 4;
  Board.register({
    id: "s3", name: "Tray", kind: "sleek",
    tagline: "A taller card with a row per card in it; fold it to just its head.",
    note: {
      idea: "The plainest: nothing to point at or open to know what is in a stack, every card's type, ID and title is a row on it. It reads like a small list, which is what a stack is. Folded, it is a card with a count.",
      make: "As the others. A card dropped on a tray lands as its last row; rows drag out of it, and the panel reorders them.",
      crowded: "The tallest of the sleek three: about 24px a row, four rows and a \"+2 more\" at most, so a six-card tray is about one and a half cards tall. Fold the ones you aren't working on.",
      cost: "Small. One new card layout in card(); the rows are small cards, so dragging one out reuses the card drag. Folding needs a little local state (localStorage, as the backlog rail does).",
      risks: "Rows look enough like cards that a column of trays can read as a long list; the tray's tint and head keep it apart. A tray is not a deck, so \"these move together\" says less than S1 or S2 do.",
    },
    stack(st, ctx) {
      const fold = ctx.ui.open.has("s3:" + st.id); // (here, the shared set means folded)
      const ms = M.members(st);
      const all = ctx.ui.open.has(st.id + ":all");
      const rows = (all ? ms : ms.slice(0, MAX)).map(t => el("div", { class: "tcard s3-row", "data-drag": t.id, "data-in": st.id, "data-id": t.id, title: `${t.id}: ${t.title}` },
        K.icon(t.type), el("span", { class: "jkey" }, t.id), el("span", { class: "s3-t" }, t.title), t.source ? el("span", { class: "s3-qa", title: "Raised in QA as " + t.source }, "QA") : ""));
      const more = !all && ms.length > MAX ? el("button", { type: "button", class: "sk-toggle s3-more", onclick: () => { ctx.ui.open.add(st.id + ":all"); ctx.redraw(); } }, `+${ms.length - MAX} more`) : "";
      const chev = el("button", { type: "button", class: "sk-toggle s3-chev", "aria-expanded": String(!fold), title: fold ? "Unfold" : "Fold to its head",
        onclick: () => { fold ? ctx.ui.open.delete("s3:" + st.id) : ctx.ui.open.add("s3:" + st.id); ctx.redraw(); } }, fold ? "▸ Unfold" : "▾ Fold");
      return el("div", { class: "s3" + (fold ? " s3-fold" : "") },
        el("div", { class: "s3-head" }, K.face(st, ctx, { top: chev })),
        fold ? "" : el("div", { class: "s3-rows" }, rows, more));
    },
  });
})();
