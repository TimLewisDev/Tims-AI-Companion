// B1 Binder: the stack is a card with index tabs down its right edge, one per card in it, coloured by type.
// Pointing at a tab flips the face over to that card; leaving the tabs flips it back.
"use strict";
(function () {
  const K = window.Kit, el = K.el, M = K.model;
  Board.register({
    id: "b1", name: "Binder", kind: "bold",
    tagline: "A card with an index tab per card down its edge; point at a tab and the face flips to it.",
    note: {
      idea: "A ring binder: the face is the stack, and the coloured tabs along its edge are the cards in it, in work order. The tabs alone say how many, what kind (bug red, story green, task blue) and in what order; pointing at one flips the face to that card, like turning to a page.",
      make: "As the others. A card dropped on a binder grows a new tab at the bottom, which is easy to see happen. Tabs drag out, and right-click on a tab gives that card's menu.",
      crowded: "A binder is a card's height; the tabs stick out 12px to the right, so the column needs a little padding. Past seven cards the tabs get short; at ten they'd need to scroll, so a big stack shows seven and a \"+n\" tab.",
      cost: "Medium to large. A 3D flip needs a front and a back face kept the same height, and the tabs are a second pointer target on the card. The flip must not fire mid-drag.",
      risks: "Flipping on hover can feel busy when the pointer crosses a column; a short delay before it flips helps. With Motion off it swaps without the turn. The tabs are small at 200% scaling over Remote Desktop.",
    },
    stack(st, ctx) {
      const ms = M.members(st), shown = ms.slice(0, 7);
      const front = el("div", { class: "tcard b1-front" }, K.face(st, ctx));
      const back = el("div", { class: "tcard b1-back", "aria-hidden": "true" });
      const inner = el("div", { class: "b1-inner" }, front, back);
      let timer = 0;
      const show = t => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          back.replaceChildren(
            el("div", { class: "tcard-top" }, el("span", { class: "ttype-id" }, K.icon(t.type), el("span", { class: "jkey" }, t.id)),
              el("span", { class: "dim small" }, `${ms.indexOf(t) + 1} of ${ms.length} in ${K.stackLabel(st)}`)),
            el("div", { class: "tsum" }, t.title),
            t.desc ? el("div", { class: "small dim b1-desc" }, t.desc) : "",
            t.source ? el("div", { class: "tlabels" }, el("span", { class: "tlabel sk-from" }, "QA " + t.source)) : "");
          n.classList.add("b1-flipped");
        }, 120);
      };
      const hide = () => { clearTimeout(timer); timer = setTimeout(() => n.classList.remove("b1-flipped"), 140); };
      const tabs = el("div", { class: "b1-tabs" }, shown.map((t, i) => {
        const tab = el("div", { class: `tcard b1-tab b1-${t.type.toLowerCase()}`, "data-drag": t.id, "data-in": st.id, "data-id": t.id, title: `${t.id}: ${t.title}` },
          el("span", {}, String(i + 1)));
        tab.addEventListener("pointerenter", () => { if (!document.body.classList.contains("tdrag-on")) show(t); });
        tab.addEventListener("pointerleave", hide);
        return tab;
      }), ms.length > 7 ? el("div", { class: "b1-tab b1-plus", title: `${ms.length - 7} more` }, `+${ms.length - 7}`) : "");
      const n = el("div", { class: "b1" }, inner, tabs);
      return n;
    },
  });
})();
