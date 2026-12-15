// B2 Swimlanes: every stack is a lane across the whole board, as Jira does swimlanes by epic. The lane's
// head is the stack (drag it to move the whole lane to another column); its cards sit in its column's cell.
// The loose cards are in the "Not in a stack" lane at the bottom.
"use strict";
(function () {
  const K = window.Kit, el = K.el, M = K.model;
  Board.register({
    id: "b2", name: "Swimlanes", kind: "bold",
    tagline: "Each stack is a lane across the whole board, its cards in its column; loose cards in the last lane.",
    note: {
      idea: "The board turns sideways: a stack gets a lane of its own across every column, with a head saying what it is, and its cards laid out in the column it is in. Everyone who has used Jira's swimlanes by epic knows how to read it, and every card in a stack is always in full view.",
      make: "As the others; dropping a card on a lane's head adds it. Drag a lane's head to another column's cell to move the whole stack there. The cell says \"moves all 4\" before you let go.",
      crowded: "Each lane is as tall as its stack, and as a stack's cards move together, a lane only ever fills one cell: the board gets long and mostly empty. Folding a lane to its head helps. It earns its space only if a stack's cards could move on their own (an open question).",
      cost: "Large. A second board layout in taskboard.js (rows × columns, a sticky head row), its own drop targets, and the column menu, hidden columns and the backlog rail all have to work in it. Jira's page would need it too.",
      risks: "The biggest change to the board people already use. Loose cards drop to the bottom lane, out of their usual place. A board with many stacks scrolls a lot.",
    },
    // Anywhere else a stack is shown (QA's result card): the lane's head on its own.
    stack(st, ctx) { return head(st, ctx, !!ctx.inBoard); },
    board(ctx, parts) {
      const b = ctx.boardData;
      const cols = b.columns; // (the backlog is its own page here: lanes are for the board)
      const lanes = [];
      for (const c of cols) for (const r of c.items) if (r.startsWith("@")) lanes.push({ st: M.stack(r.slice(1)), col: c.id });
      const grid = el("div", { class: "b2-grid", id: "sk-board" });
      grid.style.setProperty("--cols", String(cols.length));
      grid.append(...cols.map(c => el("div", { class: "b2-colhead" }, el("h3", {}, c.name, " ",
        el("span", { class: "dim tcount" }, String(c.items.reduce((a, r) => a + (r.startsWith("@") ? M.stack(r.slice(1)).members.length : 1), 0)))))));
      for (const { st, col } of lanes) {
        const fold = ctx.ui.open.has("b2:" + st.id);
        const h = parts.token(st, { ...ctx, inBoard: true });
        grid.append(el("div", { class: "b2-lanehead" }, h));
        if (fold) continue;
        for (const c of cols) {
          const here = c.id === col;
          grid.append(el("div", { class: "b2-cell" + (here ? " b2-here" : ""), "data-list": c.id, role: "list", "aria-label": `${st.title}, ${c.name}` },
            here ? M.members(st).map(t => K.card(t, ctx, { inStack: st.id })) : el("span", { class: "b2-empty dim small" }, `drop the lane here: all ${st.members.length} move`)));
        }
      }
      grid.append(el("div", { class: "b2-lanehead b2-loosehead" }, el("strong", {}, "Not in a stack"), el("span", { class: "dim small" }, " loose cards, where they always were")));
      for (const c of cols) grid.append(el("div", { class: "b2-cell b2-loose", "data-list": c.id, role: "list", "aria-label": c.name },
        c.items.filter(r => !r.startsWith("@")).map(r => K.card(M.task(r), ctx))));
      return el("div", { class: "b2-wrap" }, grid);
    },
  });

  function head(st, ctx, inBoard) {
    const fold = ctx.ui.open.has("b2:" + st.id);
    const chev = el("button", { type: "button", class: "sk-toggle b2-chev", "aria-expanded": String(!fold), title: fold ? "Show the lane" : "Fold the lane",
      onclick: () => { fold ? ctx.ui.open.delete("b2:" + st.id) : ctx.ui.open.add("b2:" + st.id); ctx.redraw(); } }, fold ? "▸" : "▾");
    const f = K.face(st, ctx);
    return el("div", { class: "b2-head" + (inBoard ? "" : " b2-solo") }, chev,
      el("div", { class: "b2-id" }, f[0].firstChild), el("div", { class: "b2-name" }, st.title), f[2], f[3] || "",
      el("span", { class: "spacer" }), el("span", { class: "sk-count" }, `${st.members.length} cards`),
      el("span", { class: "dim small b2-where" }, (M.placeOf("@" + st.id) || { name: "" }).name));
  }
})();
