// The parts of the Challenges and Task Breakdown documents that the hover card of a planning ID shows (ids.js):
// a challenge as a card, and a task's or unit's plain English and facts. The documents themselves are drawn by
// their viewers (dv-page.js, dv-*.js), or as plain markdown.
// Uses app.js's el, inline and chip, at call time.
"use strict";


const rich = (tag, cls, text) => { const n = el(tag, { class: cls }); n.innerHTML = inline(text); return n; };
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// The document's lines, without a BOM, CRs or a header block copied from the sibling
// documents (front matter, or "# Tags … ---").
function docLines(src) {
  const lines = src.replace(/^\uFEFF/, "").replace(/\r/g, "").split("\n");
  if (/^---\s*$/.test(lines[0]) || /^#\s+Tags\b/i.test(lines[0])) {
    const end = lines.findIndex((l, i) => i > 0 && /^---\s*$/.test(l));
    if (end > 0) return lines.slice(end + 1);
  }
  return lines;
}

// ------------------------------------------------------------- challenges

// The shape tt-adversarial-plan writes:
//   # <Feature>: Challenges          ## At a glance (a table; the cards replace it)
//   ## <Stage> — challenged <date> @ `sha`      **Target:** … · **Lens:** … · **Found:** …
//   ### CH<n> — <title>              - **Severity:** blocking · **Target:** R2
//                                    - **Outcome:** Open      - **Resolution:** —
// and, tolerated, a hand-written list:  ## <Stage>   - **CH1** <text>. Resolved: <how>
const CH_FIELD = /\*\*([^*:]+?)(?::\*\*|\*\*:)\s*(.*?)(?=\s+·\s+\*\*[^*:]+?(?::\*\*|\*\*:)|$)/g;
const CH_NONE = /^[—–-]*$/;

function parseChallenges(src) {
  const lines = docLines(src);
  const doc = { title: "", intro: [], stages: [], count: 0 };
  let stage = null, item = null, last = null; // the stage, challenge and field being read
  const newStage = (name, date, sha) => doc.stages.push(stage = { name, date, sha, notes: [], items: [] });
  for (const l of lines) {
    let m;
    if ((m = l.match(/^#\s+(.+)$/))) { if (!doc.title) doc.title = m[1]; continue; }
    if ((m = l.match(/^##\s+(.+)$/))) {
      item = last = null;
      if (/^at a glance\b/i.test(m[1])) { stage = null; continue; }
      const s = m[1].match(/^(.+?)\s+[—–-]+\s+challenged\s+(\S+)(?:\s+@\s+`?([0-9a-f]+)`?)?/i);
      if (s) newStage(s[1], s[2], s[3] || ""); else newStage(m[1], "", "");
      continue;
    }
    if (!stage) { if (doc.title && !doc.stages.length && !/^\|/.test(l)) doc.intro.push(l); continue; }
    if ((m = l.match(/^###\s+CH(\d+)\s*[—–:-]*\s*(.*)$/i))) {
      stage.items.push(item = { n: +m[1], title: m[2].trim(), fields: {}, extra: [] });
      doc.count++; last = null;
      continue;
    }
    if ((m = l.match(/^\s*[-*]\s+\*\*CH(\d+)\*\*[:.]?\s*(.*)$/i))) { // hand-written list item
      const [, text, how] = m[2].match(/^(.*?)(?:\s*Resolved:\s*(.*))?$/) || [];
      stage.items.push(item = { n: +m[1], title: "", body: text, fields: how ? { outcome: "Resolved", resolution: how } : { outcome: "Open" }, extra: [] });
      doc.count++; last = null;
      continue;
    }
    if (item && /^\s*[-*]\s+\*\*/.test(l)) {
      last = null;
      for (const f of l.matchAll(CH_FIELD)) {
        const key = f[1].trim().toLowerCase();
        item.fields[key] = f[2].trim();
        last = key;
      }
      continue;
    }
    if (item && last && /^\s{2,}\S/.test(l)) { item.fields[last] += " " + l.trim(); continue; } // a wrapped field
    if (!l.trim()) continue;
    if (!item) stage.notes.push(l.trim()); // under the stage heading: Target · Lens · Found
    else if (/^\*\*/.test(l)) { item = last = null; stage.notes.push(l.trim()); } // after the last card: lens points
  }
  return doc.count ? doc : null;
}

const CH_KNOWN = ["severity", "target", "assumption attacked", "why it may be wrong", "evidence",
  "question for the engineer", "outcome", "resolution"];
const word = v => (v || "").trim().split(/[\s.,;:(]/)[0];
const sevOf = f => word(f.severity).toLowerCase();
const outcomeOf = f => { const w = word(f.outcome); return w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ""; };
const SEV_CLASS = { blocking: "bad", significant: "warn", minor: "todo" };
const OUTCOME_CLASS = { Open: "warn", Accepted: "done", Resolved: "done", Deferred: "now", Rebutted: "todo", Dismissed: "todo" };

// One challenge as a card (parseChallenges's item): the card a CH link shows on hover (ids.js).
function challengeCard(it) {
  const f = it.fields, sev = sevOf(f), out = outcomeOf(f);
  const heading = `CH${it.n}` + (it.title ? ` — ${it.title}` : "");
  const facts = [["Target", f.target], ["Assumption attacked", f["assumption attacked"]], ["Evidence", f.evidence],
    ["Question for the engineer", f["question for the engineer"]],
    ...Object.keys(f).filter(k => !CH_KNOWN.includes(k)).map(k => [k[0].toUpperCase() + k.slice(1), f[k]])]
    .filter(([, v]) => v && !CH_NONE.test(v));
  const why = it.body || f["why it may be wrong"];
  // The heading text is what the document's own "### CH3 — title" would render, so a
  // link such as [[Challenges#CH3]] finds it (findTarget matches headings by text).
  const h = el("h3", { class: "ch-title", id: `h-${slug(heading)}` }, el("span", { class: "ch-num" }, `CH${it.n}`), " ");
  h.append(rich("span", "", it.title));
  return el("article", { class: "card chcard" + (sev ? " sev-" + sev : "") },
    el("div", { class: "ch-top" }, h,
      sev ? chip(sev, SEV_CLASS[sev] || "todo") : "", out ? chip(out, OUTCOME_CLASS[out] || "todo") : ""),
    why ? rich("p", "ch-why", why) : "",
    facts.length ? el("dl", { class: "ch-facts" }, facts.flatMap(([k, v]) => [el("dt", {}, k), rich("dd", "", v)])) : "",
    f.resolution && !CH_NONE.test(f.resolution) ? el("div", { class: "ch-resolution" }, el("strong", {}, "Resolution "), rich("span", "", f.resolution)) : "");
}

// ------------------------------------------------------------- task breakdown

const SEPARATOR = /^\s*\|?[\s:|-]+\|?\s*$/;

// A unit's or card's lines -> { plain: its "In plain English" text, meta: the rows of its
// "| **Key** | value |" table, body: the rest }.
function splitCard(lines) {
  const out = { plain: "", meta: {}, body: [] };
  let skipSeparator = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    let m;
    if (!out.plain && (m = l.match(/^\*\*In plain English:\*\*\s*(.*)$/))) {
      const buf = [m[1]];
      while (i + 1 < lines.length && lines[i + 1].trim() && !/^(\||\*\*|#|-|\d+\.|`{3})/.test(lines[i + 1].trim())) buf.push(lines[++i].trim());
      out.plain = buf.join(" ").trim();
    } else if (/^\s*\|\s*\|\s*\|\s*$/.test(l)) skipSeparator = true; // the empty header of a key/value table
    else if (skipSeparator && SEPARATOR.test(l)) skipSeparator = false;
    else if ((m = l.match(/^\s*\|\s*\*\*([^*|]+)\*\*\s*\|(.*)\|\s*$/))) out.meta[m[1].trim().toLowerCase()] = m[2].trim();
    else out.body.push(l);
  }
  return out;
}
