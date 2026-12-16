"""Future Iterations -> the model dv-plan.js draws: the work left out on purpose."""
import re
from . import mdlib
from .k_plan import ranges

KINDS = ["Future Iterations"]


def _extract(path, feat, kind):
    text = mdlib.read(path)
    lines = text.split("\n")
    title = next((l[2:].strip() for l in lines if l.startswith("# ")), "")
    blocks = mdlib.heading_blocks(lines, 2)
    hf = mdlib.fields(blocks[0][1])
    intro = " ".join(p for p in mdlib.paragraphs([l for l in blocks[0][1] if not l.startswith("- ")]) if not p.startswith("#"))
    out = []
    for h, body in blocks[1:]:
        m = re.match(r"^(\d+)\.\s+(.*)$", h or "")
        if not m:
            continue
        f = mdlib.fields(body)
        out.append({"id": "FI" + m.group(1), "n": int(m.group(1)), "title": mdlib.links(m.group(2)),
                    "description": mdlib.links(f.get("description", "")), "rationale": mdlib.links(f.get("rationale", "")),
                    "benefits": mdlib.links(f.get("expected benefits", "")), "risks": mdlib.links(f.get("risks/tradeoffs", "")),
                    "impact": mdlib.links(f.get("estimated impact", "")), "why": mdlib.ids_in(mdlib.links(f.get("why excluded", ""))),
                    "whyText": mdlib.links(f.get("why excluded", ""))})
    return {"title": title, "revision": mdlib.links(hf.get("plan revision", "")), "intro": mdlib.links(intro), "items": out, **mdlib.stats(text)}


def extract(*args):
    return ranges(_extract(*args))
