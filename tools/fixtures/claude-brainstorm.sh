#!/usr/bin/env bash
# A stand-in for `claude -p` in a brainstorm's planning session (features-check.py --brainstorm, and by hand): it answers
# the way the /tatty:brainstorm skill does, from what it is asked, and reports it as stream-json. The whole feature's
# session plays the feature back, then (after "Yes") writes the Overview and proposes three sections; a section's
# session (Queue slots) asks a question with quick picks, plays the answer back, and after "Yes" writes the section.
# It keeps where the Overview is up to in the brainstorm's folder (its working folder), .tt/stand-in-overview.
# A thread (/tatty:brainstorm-thread) on the Overview's question asks with picks and, after "Two", settles it; the merge
# (one call, --output-format json, its system prompt "You edit one part ...") adds each answer under a heading of its own.
prompt=$(cat)
PY=python3; command -v python3 >/dev/null 2>&1 && python3 -c 1 2>/dev/null || PY=python
case "$*" in *"You edit one part of a feature design document"*)
	PROMPT="$prompt" $PY - <<'EOF'
import json, os, re
p = os.environ["PROMPT"].replace("\r\n", "\n")
text = re.search(r"<text>\n(.*?)\n</text>", p, re.S).group(1)
part = re.search(r"\(section id: ([a-z0-9-]+)\)", p).group(1)
answers = re.findall(r"\d+\. Question: (.*?)\n(?:   Heading: .*?\n)?   Answer: (.*?)(?=\n\d+\. Question|\n</answers>)", p, re.S)
opened = re.search(r"Open questions:\n(.*?)</part>", p, re.S).group(1)
still = [q[2:] for q in opened.splitlines() if q.startswith("- ") and q[2:] not in [a[0] for a in answers]]
new = text + "".join(f"\n\n## {q.rstrip('?')}\n{a}" for q, a in answers)
B = "```"
r = f"~~~~tatty-text\n{new}\n~~~~\n\n{B}tatty-brainstorm\n" + json.dumps({"section": part, "summary": "Players line up crafts and come back later to collect them.", "open": still}) + f"\n{B}"
print(json.dumps({"type": "result", "subtype": "success", "is_error": False, "result": r, "total_cost_usd": 0.004}))
EOF
	exit 0 ;; esac
sid=""; prev=""
for a in "$@"; do [ "$prev" = --session-id ] && sid=$a; prev=$a; done
# Claude Code keeps a conversation once there is a message in it (the next turn resumes it)
[ -n "$sid" ] && mkdir -p "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects/stand-in" && : >"${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects/stand-in/$sid.jsonl"
sleep 1 >/dev/null
PROMPT="$prompt" $PY - <<'EOF'
import json, os
p = os.environ["PROMPT"]
mark = os.path.join(".tt", "stand-in-overview")
B = "```"
def block(d): return f"\n\n{B}tatty-brainstorm\n{json.dumps(d)}\n{B}"
def text(t): return f"\n\n~~~~tatty-text\n{t}\n~~~~"
said = p.strip()
def thread(d): return f"\n\n{B}tatty-thread\n{json.dumps(d)}\n{B}"
ov_open = {"section": "overview", "summary": "Players line up crafts and come back later to collect them.", "open": ["Does VIP add slots?"]}
if "/tatty:brainstorm-thread" in p or os.path.exists(os.path.join(".tt", "stand-in-thread")) and said in ("Two", "Four"):
    os.makedirs(".tt", exist_ok=True)
    open(os.path.join(".tt", "stand-in-thread"), "w").close()
    if said in ("Two", "Four"):
        r = (f"So: VIP adds {said.lower()} more queue slots. Is that right?\n\nI agree it with you now."
             + thread({"status": "resolved", "answer": f"VIP players get {said.lower()} more queue slots.", "heading": "VIP",
                       "findings": [{"claim": "Queue size is one number for everyone", "file": "Code/Queue.cs"}]}))
    else:
        r = "The code has one queue size for everyone. How many more slots should VIP add?" + thread({"status": "talking", "picks": ["Two", "Four"]})
elif "Let's talk through the open question" in p:  # (from the summary box's Talk it through)
    r = "Does VIP add queue slots, make crafts faster, or both?" + block({**ov_open, "picks": ["Slots", "Speed", "Both"]})
elif "About the open question" in p:  # (from the summary box's Answer)
    r = "So VIP adds two more slots. Is that right?" + block({**ov_open, "picks": ["Right", "Not quite"]})
elif "section id: overview" in p:
    r = ("I've read the sources. As I understand it:\n- players line up several crafts\n- each takes real time; gems skip it\n- finished crafts wait to be collected\n\nIs that right?"
         + block({"section": "overview", "summary": "Players line up crafts and come back later to collect them.", "open": [], "picks": ["Yes", "Mostly", "No"]}))
elif said == "Yes" and not os.path.exists(mark):
    os.makedirs(".tt", exist_ok=True)
    open(mark, "w").close()
    r = ("I've written the Overview and split the feature into three sections. Which one shall we start with?"
         + text("## Why\nCrafting blocks the player at the workbench. A queue lets them set up several crafts and come back later.\n\n"
                "## What it is\n- A **queue** of up to five crafts\n- **Real-time timers** that keep running offline\n- A clear moment to **collect**\n\n"
                "## Out of scope\nThe recipes themselves.")
         + block({"section": "overview", "summary": "Players line up crafts and come back later to collect them.", "open": ["Does VIP add slots?"],
                  "picks": ["Queue slots", "Timers", "Collecting"],
                  "propose": [{"id": "queue", "title": "Queue slots", "summary": "How many crafts can wait, and in what order."},
                              {"id": "timers", "title": "Timers", "summary": "How long a craft takes, and skipping it."},
                              {"id": "collecting", "title": "Collecting", "summary": "Getting finished crafts into the bag."}]}))
elif "section id: queue" in p:
    r = ("Queue slots is empty so far. First: how many crafts can wait in the queue at once?"
         + block({"section": "queue", "summary": "", "open": ["How many slots?", "Can crafts be reordered?"], "picks": ["Three", "Five", "Ten"]}))
elif said == "Five":
    r = ("So: five crafts can wait, and the first one crafts while the rest wait their turn. Is that right?"
         + block({"section": "queue", "summary": "", "open": ["How many slots?", "Can crafts be reordered?"], "picks": ["Yes", "Not quite"]}))
elif said == "Yes":
    r = ("Written in. Next: can the player drag waiting crafts to change their order?"
         + text("## The queue\nThe queue is a row of **five slots** on the workbench panel. The first slot crafts; the others wait their turn, left to right.\n\n"
                "## Adding a craft\nThe player picks a recipe and presses **Queue**. Its ingredients are taken at once.")
         + block({"section": "queue", "summary": "Five slots; the first crafts while the rest wait.", "status": "drafting",
                  "open": ["Can crafts be reordered?"], "picks": ["Yes, drag them", "No"]}))
elif said == "Yes, drag them":
    r = ("Added: waiting crafts can be dragged. Anything else on the queue?"
         + text("## The queue\nThe queue is a row of **five slots** on the workbench panel. The first slot crafts; the others wait their turn, left to right.\n\n"
                "## Adding a craft\nThe player picks a recipe and presses **Queue**. Its ingredients are taken at once.\n\n"
                "## Reordering\nThe player can **drag** a waiting craft to another slot. The one crafting can't be moved.")
         + block({"section": "queue", "summary": "Five slots; the first crafts while the rest wait, and waiting crafts can be dragged.", "open": []}))
else:
    r = "Noted. What else?" + block({"section": "queue", "summary": "Five slots; the first crafts while the rest wait.", "open": []})
print(json.dumps({"type": "system", "subtype": "init"}))
print(json.dumps({"type": "assistant", "message": {"content": [{"type": "text", "text": r}]}}))
print(json.dumps({"type": "result", "subtype": "success", "is_error": False, "result": r, "total_cost_usd": 0.03}))
EOF
