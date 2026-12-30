# Tatty guide

A short guide to Tatty for the side chat. Grep it for a page, a button or a
folder. It names what the person sees; when the guide doesn't name a button,
don't guess at one.

## What Tatty is

Tatty is a desktop companion over the TT toolbox's Claude Code workflow. It is a
tray app with a little figure on the desktop (or on the taskbar perch), a compact
speech bubble and a full panel, which can also be opened as a browser tab. Tatty
shows where each feature stands, starts the toolbox's skills in Claude sessions
of their own, and puts their questions to you. The toolbox never depends on
Tatty: Tatty reads its documents and runs its scripts.

## The Hub and projects

- A **project** is a Tatty root folder plus, optionally, the code repo its
  sessions start in.
- **Every project has a window of its own**, with its own Tatty wearing the
  project's number.
- The **Hub** (the **Projects** page) is the launcher, shown when Tatty starts
  and from **Projects…** in the tray menu. Each project is a card with its
  folder, code repo and feature count, and **Open** (or **Show window**),
  **Edit…** (rename it, set the code repo) and **Forget** (takes it off the list;
  its folders stay). **New project** makes one: name, short name (new features
  are numbered `<short name>-0001`), folder and code repo.
- The Hub also sets up the LLM tools: **Connect an LLM**, with Install, Sign in
  and Connect.

## The header

- The project's name and number, the **mode switch**, and the page links.
- The **connection badge**, the gear (**Settings**), the purse (opens the shop)
  and the ☀ / ☾ button (light or dark).
- The **session badge** ("no session") says whether a Claude Code session you
  opened yourself works with Tatty: run `/tatty open` or `/tatty attach` in it.
- **Ask Claude**, right of the session badge, opens the side chat (below).

## Modes

A mode is one of the toolbox's discipline plugins: **Engineering**,
**Production**, **Design** or **QA**. Each mode has its own colour and its own
pages; going to a page switches to its mode. The **All modes** page has a card
for each discipline, and **Add** on one that isn't installed has Claude Code
install it (its skills reach new sessions). **Home** is the mode's home page:
a card for each of its pages.

## The pages

### Projects
The Hub, above.

### Home
The mode's home. The **Engineering home** starts with the **task box**: type a
task in plain words and Claude asks at most three short questions, then shows
a card (title, summary, done when, project, branch name, **Own worktree**, the
model). **Create and open** makes the feature and its Ticket and opens its page;
nothing starts until you start a section. **Start over** clears the box. Below
it: a **Needs you** inbox across the features (each with **Go**), **Running
now**, **Recently made**, and the tiles, including **Project diagram** (a class
diagram of the repository's C# code).

### Features (Engineering)
A table of the features: live ones first, a glyph per section, a meter of the
sections done, what needs you, a live chip, the document count and when it
changed. Filter chips **All, Live, Needs you, Blocked, Stale** and a search box.
**New feature…** makes one. **Archived (n)** at the foot lists archived
features with **Restore**. Right-click a row for Pin, Unpin and more. Along the
top is a strip of **workflow tabs**: one per running session (see "Workflow
tabs").

### Merge requests (Engineering)
The open requests that involve you, in **Needs me**, **My merge requests** and
**Watching**, read from GitLab or GitHub. A request opens to its overview,
files, discussion, review and **Checks** (the pipeline's jobs and logs). On a
colleague's request Tatty helps you review (**Review**, **Ask Tatty**,
**Explain file**, draft comments). On your own: **Recommend action** and **Help
me reply** on a comment, **Make this change** ticks that **Make N changes** hands
to the **Work with Claude** session (it edits and commits on the branch, never
pushes), **Push…**, and **Edit…** for the title, description, labels and
reviewers. Nothing is posted until you confirm the exact text on the confirm
sheet.

### Worktrees (Engineering)
The project's worktree pool: ready worktrees (slots) a feature claims when it
starts with **Own worktree**. Each slot shows its state, branch and the feature
holding it. Buttons: add a slot, **Free up**, delete, **Refresh**, **Validate**
(checks every slot and offers a fix), and **Open in Unity** for a Unity project.

### Jira (Production)
Your Jira board, a column per status, read with your own API token (Settings >
Jira). Drag a card to move the ticket. A ticket opens in a panel with **Move to**
and **Start workflow**, which makes a feature named by the ticket's key with the
ticket as its Ticket, and moves the ticket to In Progress. Cards can be stacked
(below).

### Tasks (Production)
Task boards of Tatty's own, for a project without Jira. Columns (To Do, In
Progress, In Review, QA Ready, Done by default), a backlog rail, **+ Add a
task**, **+ Add column**, **Clear done**, and a **Completed** page with your
streaks. A task panel has the fields, **Write it for me** (Claude writes the
detail or acceptance criteria), **Edit whole file**, Save and Delete, and **Start
workflow**, which makes a feature from the task.

### QA (QA)
Features under test and the bugs. **New bug**: describe it in your own words and
**Draft it with Claude** fills the form; **Save bug** keeps it; **Create in Jira**
files it. **Start testing** a feature, then **Break it into areas with Claude**;
each area is a checklist with **Pass, Fail, Blocked, Skip**, and **Raise a bug**
on a failure. Ticked bugs can become Tasks cards with **Stack these**.

### User Stories (Design)
Story boards: a design document's user stories as sticky notes on a whiteboard,
grouped by colour. **New from a design document…** makes a board and drafts the
stories. Accept, edit or reject each; **＋** adds one, with **Write it for me**.
**Export to Tasks** puts accepted stories on a Tasks board.

### Documents (Design)
Write a design document on the notepad, select text in Preview and **Comment**,
and **Review this document** to have it checked for what it is missing. Each
suggestion has **Accept** (then **Confirm** adds its wording) or **Reject**. **Take
to a feature** makes a feature with the document as its Ticket; **Break into user
stories** makes a User Stories board from it.

### Brainstorm (Design)
Talk a feature through a section at a time: an Overview and numbered sections,
each with a summary and open questions, and a **planning session** beside it.
Open questions have **Talk it through** and **Check the code** (a thread in a
tab), **Answer…** and **✕ Not helpful**. Answers wait in a tray; **Work in N
answers** writes them into the text. **Export** writes one design document into
Documents.

### Whiteboards (Design)
Blank whiteboards: text, comments and lines. **New** and **Delete**.

### Toolbox
Three tabs: **Status** (the toolbox status of any folder), **Connections**
(**Check again** runs each check) and **Docs** (**Where to start**, **Topics**,
or read about a skill).

## A feature

### Starting one
A feature is named by an ID; its title is a subheading. It is made by **New
feature…**, by **Start workflow** on a Tasks card or a Jira ticket, by **Create
and open** in the Engineering home's task box, or by **Take to a feature** in
Documents. Making it starts no session. A Jira ticket or Tasks card can also be
joined to a feature that exists with **Link ticket…** on its page: its text goes
into the feature's Ticket, which then shows a tab for each ticket.

### Its page
- A **rail** on the left: **Overview**, **Documents**, **Whiteboard**, **Notepad**,
  **Code Diff** (the code the build changes, task by task), **Diagram**, **Review
  suggestions**, **Commit** and **Merge request**. It folds to a strip.
- The **Overview**: the ID, title and ticket, **Cancel workflow**, **Stages ▾**
  (which stages the workflow includes), **Refresh** and **Archive** (with
  **Delete…** behind its caret). The **Needs you** banner, **Active sessions**,
  and the sections: Explore, Debug, Plan, Task Breakdown, Build, Review and Merge,
  grouped as Needs you, Running, Ready to start, In progress, Can't start yet,
  Done and Not needed. **Quick start** shows for a feature with nothing planned yet.
- Pick a section to see its card: why it is in that state, a **Needed** toggle,
  its documents, and a **Start** per skill. **Turn over** shows what it reads and
  makes. The drawers: Documents, Branch & merge, Last session, Build, Timeline,
  Usage and Worktree.
- A document opens in **View** (a viewer made to read, with **Show**: Gist, Read
  or Everything) or **Edit**. Planning IDs are links with hover cards; clicking
  one opens **Trace**.

### Start, Continue, Skip
**Start** opens a Claude session for that section in a terminal, on the model
chosen in the Start panel, and on a branch of its own (in a worktree slot with
**Own worktree**). When the workflow stops at a break the banner offers
**Continue**, **Continue in new session**, **Skip** and **Stop**. A lost session
offers **Resume** and **Continue in a new session**.

### Workflow tabs
Each running session has a tab on the Features page: the question waiting,
the activity, a box to message the session, and **Previously answered**. A
status bar says what it is doing (thinking, a tool, subagents, waiting for you).
Documents clicked there open in a side panel beside it. Closing the tab (×) stops
the session.

### Questions, Decide and Validate
A session's own question appears as a card on its workflow tab. Questions
written down for you (challenges, proposals, question lists) are on the
**Decide** page, one at a time: pick, add a note, **Decide**; they go to the
session together after the last. A work unit's checks are on the **Validate**
page (passed, failed, waived). The banner's pulsing button goes to whichever
waits.

### Build, Commit, Review, Merge
- After a validated work unit, **Commit work** commits the files its tasks
  named, and **Continue** starts the next unit.
- The **Commit** page lists the changed files (the workflow's ticked), with a
  suggested message: **Commit selected** or **Commit everything**. Tatty never
  pushes here.
- **Review** runs a branch review; the **Review** page puts each suggestion to
  you with its options (or **Make it an iteration**); Apply makes the chosen
  changes, then Commit.
- **Merge** commits what is left, pushes and opens the request, asking first.
  **Check now**, **I opened the request** and **Mark merged** say where it is. The
  feature is Done when its request is merged.

### Iterations
A bug or task found on a feature before it merges: **+ New bug** or **+ New
task** on the Overview (also from QA, a review suggestion, a merge request thread
or a started card). It is a small feature of its own (`<feature>-B1`, `-T1`), on
the feature's branch or in its own worktree, then **Bring into <feature>**
(**Resolve with Claude** on a clash). **Make it a feature** or **Remove** on its page.

### Stacks
On the Tasks or Jira board, drop a card on another (or Ctrl+click and **Stack
them**) to make one feature from several. One Start writes one Ticket; a stack
of bugs starts with Debug.

### Archive and Delete
**Archive** ends its sessions and moves the folder to the archive; **Restore**
brings it back. **Delete…** is for good and asks you to type "I understand".

## Questions and toasts

A running session that needs you shows up everywhere: a **Needs you** toast at
the top of the window with **Go**, the banner on the feature, the Needs you
inbox, and Tatty himself (he stands and chimes; click him to go to it). **Ask
about this** on a question card, the Decide page or the bubble opens the side
chat about that question, its options and the feature's documents. The side chat
explains; you still answer on the card or the Decide page.

## The side chat

- **Ask Claude** in the header opens it, as a docked column beside any page.
- **One conversation per project**, kept across restarts. **New chat** starts
  another; **History** has the earlier ones.
- **Read-only**: it reads Tatty's folders, the code and the toolbox's skills,
  and never changes a file or runs a command.
- It knows the page you are on as you send, so "this" and "here" mean that page.
- Right-click selected text, or a code block's **Ask about it**, opens a side
  chat about that piece.
- When an answer arrives while you are elsewhere, a toast says so (its **Go**
  opens that chat), and a dot on **Ask Claude** and in **History** marks it
  until you look.
- Drag the column's left edge to make it wider or narrower.
- **Open in terminal** carries the conversation on in a real Claude terminal.
- Its model is set in Settings > Chats.

## Settings

Settings has a search box. Its sections include **Updates** (keep Tatty and the
toolbox up to date automatically, Patch notes, Restart Tatty), **Theme** (Match
Windows, Light, Dark), **Taskbar perch** (size), **Connections**, **Workflow
session** and **Step models** (the models sessions and steps use), **Chats** (who
writes the summary of a picked piece, and the chat model), **Branches** (branch
prefix), **Unity**, **Skills for each section**, the merge request sections,
**Jira** (site, email, API token), **Helper models**, and **Debug** (locked by a
password).

## Coins and the shop

Tatty coins are earned for finishing things (milestones, merge requests, tasks)
and for decisions. The purse beside the gear opens the **shop**: avatars for
Tatty and accessories, bought with coins. Each project has its own wallet.

## Avatars, the perch and the bubble

- **The taskbar perch**: a little Tatty per feature with work going on, along
  the taskbar beside the project's own. It does what that feature's sessions are
  doing, wears a "!" when it asks, and pops out with a question. Right-click one
  for **Pop out**, **Pin**, **New look**; Tatty's menu sets **Taskbar perch**
  (Full size, Small, Hidden until pointed at, Hidden until active, Off).
- **Tatty's menu** (right-click him or the tray icon): Animations, Sound,
  Effects, Keep Tatty on the desktop, Preview, Projects….
- **The compact bubble**: what is calling for you, and a **Chat / Questions**
  switch; questions can be answered there. **Full panel** opens the full window.

## Where Tatty keeps things

- **Tatty's root folder** (default `~/Tatty`, one per project):
  - `features/<ID>/`: a feature's documents (`<ID> - Ticket.md`,
    `<ID> - Tech Plan.md`, …), `.tt/` (the toolbox's working files), `Notepad.md`,
    the Review Suggestions document and `Iterations/<name>/`.
  - `tasks/<board>/`: `board.json` and `items/<ID> - <title>.md`.
  - `design/<board>/`: User Stories boards. `documents/<name>/`: design documents.
    `brainstorms/<name>/`: brainstorms.
  - `qa/Bugs/` and `qa/Plans/<feature>/`.
  - `archive/<name>/`: archived features.
- **Tatty's home**, `~/.claude/tatty`:
  - `settings.json` (Settings), `hub.json` (the projects), `chats/` (chat
    conversations), `boards/` and `whiteboards/`, `jira/`, `tasks-index/`,
    `decide-drafts/`, `sessions.json` (sessions that can be got back),
    `branches.json`, `server.json` and `server.log`.
  - `projects/<id>/`: each project's own records (wallet, feature IDs, titles,
    pins, perch looks). The first project keeps these in the home itself.
- **`%LOCALAPPDATA%\Tatty`** (Windows): the launcher and tray app builds,
  `avatar.json` (Tatty's menu choices), the perch files and WebView2 data; for an
  installer install also the plugin and the toolbox.

## Can't do here

The side chat can only read. To change something, use Tatty's own buttons, tell
the feature's workflow session (its tab's message box), or press **Open in
terminal** and carry on in a real Claude terminal.
