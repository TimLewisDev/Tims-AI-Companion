// B3 Layered pile: the stack has thickness. Under its face, one thin layer per card, each striped in its
// type's colour and a little narrower than the one above, so a pile shows how many and what mix at a
// glance. "Explode" opens the layers into rows you can read, drag out and reorder from the panel.
"use strict";
(function () {
  const K = window.Kit, el = K.el, M = K.model;
  Board.register({
    id: "b3", name: "Layered pile", kind: "bold",
    tagline: "The stack has a thickness: a striped layer per card under its face; explode it to read them.",
    note: {
      idea: "A pile you can measure: each card is a layer under the face, striped in its type's colour, so a tall striped pile is a big stack and a red one is all bugs, before you read a word. Exploding it pulls the layers apart into rows, like an exploded drawing.",
      make: "As the others. A card dropped on a pile slides in as a new bottom layer, so the pile visibly thickens.",
      crowded: "A pile is a card plus 5px a layer (30px for six). Exploded, about 26px a row, the same as S3's rows. The colour stripes stay readable when the column is narrow.",
      cost: "Medium. The layers are plain elements under the face (no 3D), sized by their index through the CSSOM; exploding is a class, and the rows are small cards, so dragging out reuses the card drag.",
      risks: "Colour does a lot of the work here, so every layer also has its type icon when exploded, and the face says the mix in words. Thin layers are fiddly to point at, so a click anywhere on them explodes the pile rather than picking one.",
    },
    stack(st, ctx) {
      const open = ctx.ui.open.has("b3:" + st.id);
      const ms = M.members(st);
      const layers = el("div", { class: "b3-layers sk-toggle", role: "button", tabindex: "0", title: open ? "Put the layers back" : "Explode: read each card",
        onclick: e => { if (e.target.closest(".b3-row")) return; open ? ctx.ui.open.delete("b3:" + st.id) : ctx.ui.open.add("b3:" + st.id); ctx.redraw(); } },
        ms.map((t, i) => {
          const L = el("div", { class: `b3-layer b3-${t.type.toLowerCase()}` + (open ? " tcard b3-row" : ""), "data-id": t.id,
            ...(open ? { "data-drag": t.id, "data-in": st.id, title: `${t.id}: ${t.title}` } : { title: `${t.id}: ${t.title}` }) },
            open ? [K.icon(t.type), el("span", { class: "jkey" }, t.id), el("span", { class: "b3-t" }, t.title)] : "");
          L.style.setProperty("--i", String(i));
          return L;
        }));
      const face = el("div", { class: "tcard b3-face" }, K.face(st, ctx, { top: el("button", { type: "button", class: "sk-toggle b3-btn", title: open ? "Put the layers back" : "Explode: read each card",
        onclick: () => { open ? ctx.ui.open.delete("b3:" + st.id) : ctx.ui.open.add("b3:" + st.id); ctx.redraw(); } }, open ? "Collapse" : "Explode") }));
      const n = el("div", { class: "b3" + (open ? " b3-open" : "") }, face, layers);
      n.style.setProperty("--n", String(ms.length));
      return n;
    },
  });
})();
