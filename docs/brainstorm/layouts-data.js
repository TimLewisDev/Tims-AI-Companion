// The sample the layout board draws: one feature ("Crafting queue") brainstormed part way,
// in the shape the app will keep it (an Overview, written sections in order, each with a short
// summary and its open questions), plus the sessions so far and the scripted turns that play
// when a quick pick is pressed. Nothing here is real.
"use strict";

const BB_DATA = {
  title: "Crafting queue",
  rev: 14,
  sources: ["Crafting GDD v2.md", "Economy notes.md", "Competitor teardown.md"],
  exports: [{ doc: "Crafting queue - Feature Design", rev: 11, at: "yesterday 16:40" }],
  overview: {
    summary: "Players line up several crafts and come back later to collect them, instead of waiting at the workbench.",
    open: ["Does VIP add slots, speed, or both?", "Who owns the gem prices?"],
    text: `## Why
Crafting today blocks the player at the workbench for the whole craft. Players told us they leave the game rather than wait. A queue lets them set up several crafts, go and play, and come back to a pile of finished items.

## What it is
- A **queue** of up to five crafts that run one after another.
- **Real-time timers** that keep running while the player is offline.
- **Speed-ups** paid in gems, and **help** from guild members.
- A clear moment to **collect** what's finished, and a **notification** when it is.

## How the sections fit
Queue slots decide what is waiting. Timers decide how long each craft takes and how it can be shortened. Collecting is where the items reach the player. Notifications tell them it's time to come back.

## Out of scope
Crafting recipes themselves, and the gem shop.`,
  },
  order: ["queue", "timers", "collect", "notify", "guild", "refunds"],
  sections: {
    queue: {
      title: "Queue slots", status: "agreed", sessions: 2, when: "2 days ago",
      summary: "Up to five crafts wait in line; the first one crafts while the rest wait their turn. VIP adds two slots.",
      open: [],
      text: `## The queue
The queue sits on the workbench panel as a row of slots. The first slot is the one crafting; the others wait their turn, left to right.

- **5 slots** for every player, **7 with VIP**.
- Ingredients are taken **when a craft is queued**, not when it starts, so a queued craft can never fail for lack of materials.
- The player can **drag to reorder** waiting crafts. The one already crafting can't be moved.

## Adding a craft
From the craft menu, the player picks a recipe and presses **Queue**. The recipe shows its time and its cost before they confirm. If every slot is full, Queue is greyed out with "Queue full".`,
    },
    timers: {
      title: "Timers & speed-ups", status: "drafting", sessions: 3, when: "10 minutes ago",
      summary: "Timers run on the server clock and never pause offline; gems skip the time left, at a price that falls as it runs down.",
      open: ["Can guild members help each other's crafts?", "Do cancelled crafts give anything back?"],
      text: `## How long a craft takes
Each recipe has a duration, from a few seconds to 24 hours at most. The timer runs on the **server clock**: going offline, closing the game or switching device pauses nothing. Coming back shows exactly what finished while the player was away.

## Speeding up
The player can pay gems to finish the current craft at once.

- The price **scales with the time left**: the closer it is to done, the cheaper it is.
- Speeding up only ever affects the craft in the first slot.
- There is no partial speed-up; it is all or nothing.`,
    },
    collect: {
      title: "Collecting", status: "drafting", sessions: 1, when: "yesterday",
      summary: "Finished crafts wait in their slot until collected; a full bag blocks collecting with a clear warning.",
      open: ["Should crafts collect themselves on login?"],
      text: `## Collecting
A finished craft stays in its slot, glowing, until the player collects it. Tapping the slot collects it; **Collect all** collects every finished craft at once.

## A full bag
If the bag is full, collecting is blocked and the slot shows "Bag full". The craft is never lost: it waits in the slot until there is room.`,
    },
    notify: {
      title: "Notifications", status: "idea", sessions: 1, when: "yesterday",
      summary: "Tell the player a craft is done, without spamming them.",
      open: ["One push per craft, or one per batch?", "Can players turn them off per type?"],
      text: `## Idea
When a craft finishes, the player gets a push notification, and the queue icon shows a badge with the number of finished crafts. Not agreed yet: how often to send them.`,
    },
    guild: {
      title: "Guild help", status: "proposed", sessions: 0, when: "",
      summary: "Guild members tap to take a little time off each other's crafts.",
      open: [], text: "",
    },
    refunds: {
      title: "Cancel & refunds", status: "proposed", sessions: 0, when: "",
      summary: "Cancelling a craft gives back some or all of its ingredients.",
      open: [], text: "",
    },
  },
  // the sessions so far: "" is the whole feature's, the rest are per section
  chats: {
    "": [
      { who: "you", text: "Here's the crafting GDD and the economy notes. I want players to queue crafts and come back later." },
      { who: "agent", text: "I've read the 3 sources. As I understand it:\n• players line up several crafts\n• each craft takes real time, and gems can skip it\n• finished crafts wait to be collected\nIs that right?" },
      { who: "you", text: "Yes, and guild members should be able to help each other." },
      { who: "agent", text: "I've written the Overview and split the feature into 6 sections. The last two are proposals for you to keep or drop. Which one shall we start with?",
        applied: "Overview written · 6 sections (2 proposed)", picks: ["Queue slots", "Timers & speed-ups", "Guild help"] },
    ],
    timers: [
      { who: "agent", text: "Let's shape Timers. The GDD gives each recipe a duration and lets the player pay to skip. While a craft is running and the player goes offline, should it keep running?" },
      { who: "you", text: "Keep running, that's the point. They come back later and collect." },
      { who: "agent", text: "So: timers run on the server clock, going offline pauses nothing, and coming back shows what finished. Is that right?" },
      { who: "you", text: "Yes. And speeding up should cost less as the time left goes down." },
      { who: "agent", text: "I've written both into the section. Next: can a guild member speed up someone else's craft?",
        applied: "Section rewritten · 2 parts changed", picks: ["Yes, once per craft", "Yes, as often as they like", "No"] },
    ],
    queue: [
      { who: "agent", text: "Queue slots is agreed: 5 slots (7 with VIP), ingredients taken when queued, drag to reorder. Anything you'd like to change?",
        picks: ["Looks right", "Change the slot count", "Talk about reordering"] },
    ],
    collect: [
      { who: "agent", text: "Collecting so far: a finished craft waits in its slot, and a full bag blocks collecting. Should crafts collect themselves when the player logs in?",
        picks: ["Yes, automatically", "No, they tap", "Only with VIP"] },
    ],
    notify: [
      { who: "agent", text: "Notifications is still an idea. Should the player get one push per finished craft, or one per batch?",
        picks: ["One per craft", "One per batch", "Let them choose"] },
    ],
  },
  // what the timers session does when a pick is pressed (the board's only scripted turns)
  script: {
    "Yes, once per craft": {
      reply: "So: each guild member can help once per craft, each help takes 5 minutes off, and help never finishes a craft on its own. Is that right?",
      picks: ["Yes", "Change the 5 minutes"],
    },
    "Yes": {
      reply: "Written into the section, and that open question is gone. One more: when a craft is cancelled, do its ingredients come back?",
      picks: ["All of them", "Half of them", "None"],
      change: "guild-help",
    },
  },
  guildHelp: {
    text: `## Guild help
A player can ask their guild for help with the craft in their first slot.

- Each guild member can help **once per craft**.
- Each help takes **5 minutes** off the time left.
- Help can bring a craft down to its last minute but **never finishes it** on its own.`,
    summary: "Server-clock timers that never pause offline; gems skip the time left; guild members can each take 5 minutes off once.",
  },
  // the other brainstorms the list page shows
  others: [
    { title: "Guild wars season", statuses: ["agreed", "drafting", "drafting"], first: "A four-week season where guilds fight over map regions for weekly rewards.", exported: "up to date", when: "3 days ago" },
    { title: "Onboarding v2", statuses: [], first: "Not started: add a source or say what the feature is.", exported: null, when: "today" },
  ],
};

// what every layout option is, for the pitch line and the side-by-side view
const BB_OPTIONS = {
  list: {
    A: { name: "Cards", pitch: "One card per brainstorm: the Overview's first line, the sections by status, and whether the export is up to date.",
         good: ["quick to scan", "matches Documents' list"], cost: ["three across, so long titles wrap"] },
    B: { name: "Rows", pitch: "A compact list, one row per brainstorm, newest first.",
         good: ["fits many brainstorms", "easy to compare"], cost: ["plainer"] },
  },
  feature: {
    A: { name: "Outline + chat", pitch: "The Overview and each section as a summary card in a column, in order; the whole-feature chat on the right.",
         good: ["the whole feature at a glance", "reorder by dragging", "the chat is always there"], cost: ["you open a section to read its text"] },
    B: { name: "Reading view", pitch: "The feature document as one page: the Overview, then each section folded to its summary, opened in place. Contents on the left, the chat in a drawer.",
         good: ["reads like the export will", "nothing is more than a click away"], cost: ["the chat is a drawer", "a long page"] },
    C: { name: "Three panes", pitch: "Sections in a rail; the one you pick previews in the middle (summary, open questions, then its text); the chat on the right.",
         good: ["browse sections without leaving the page", "email-client familiar"], cost: ["three columns get narrow on a small window"] },
  },
  section: {
    A: { name: "Text + chat", pitch: "The section's text on the left (edit it yourself on the notepad), its planning session on the right.",
         good: ["see the text change as you talk", "the simplest to build"], cost: ["no quick way to the next section"] },
    B: { name: "Chat first", pitch: "The conversation takes the room; the draft text sits in a panel beside it and highlights what changed.",
         good: ["best for talking things through", "changes are easy to spot"], cost: ["the text is in a narrower panel"] },
    C: { name: "Three panes", pitch: "The other sections in a rail, the text in the middle at a reading width, the session in the right-hand margin.",
         good: ["jump between sections", "the text reads like a document"], cost: ["the chat is narrow"] },
  },
};
