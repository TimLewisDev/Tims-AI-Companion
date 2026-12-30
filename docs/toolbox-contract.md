# What Tatty takes from the TT toolbox

Tatty is a companion to the [TT toolbox](https://github.com/TimLewisDev/Tims-AI-Toolbox):
a user interface over its workflow, never part of it. The dependency runs one
way:

- **Tatty reads the toolbox.** It reads the toolbox's documents and records and
  runs a few of its scripts: most read only, and the ones that change a
  toolbox record (`stages.sh set`, `breaks.sh answer`, `decide.sh set`,
  `status-set.sh --reopen`, `status-record.sh answer`, `plan-archive.sh`) run
  only on a person's click, and are the toolbox's own writers. It writes a
  document only on a person's action: a feature's document when it is saved in
  Edit mode (see below), a ticket's document into a new feature folder made for
  it when a Jira ticket's or a task's **Start workflow** creates the feature
  (see "Jira"), a task's document likewise (see "Tasks"), and a User Stories
  document, through the toolbox's own `stories.sh`, when a person changes a
  story on the board (see "User Stories"). That Start makes the feature and
  opens its page without starting a session. It can also ask Claude Code to
  install one of the toolbox's discipline plugins, on a person's click (see
  below); that is Claude Code's doing, and changes nothing of the toolbox's.
- **The toolbox does not call Tatty.** Nothing in the toolbox calls Tatty, checks
  for it or waits for it. It does know about one kind of caller: one that starts
  a skill for a single section of a feature. Such a caller sets `TT_SECTION` (the
  section's key) and `TT_SECTION_RUN` (an id of its own); the skill reads them
  through `section.sh`, ends at its own end instead of asking what comes next,
  and records that it finished in `<feature>/.tt/section-finished.tsv`. The
  toolbox does not know the caller is Tatty. With neither variable set every
  skill works the same with or without Tatty installed; for those two variables
  "every skill works the same with or without Tatty installed" no longer holds,
  because a skill started that way stops where it would have asked a question.

Everything Tatty relies on is listed here. These are the toolbox's public
interfaces: its scripts' command lines and its files on disk. A change to one of
them is a change Tatty has to follow, and the tests in `tools/test-tatty.sh` run
against a real toolbox to catch it.

## Depending on the toolbox

As a plugin, Tatty declares a dependency on the toolbox's `core` plugin, from
the toolbox's own marketplace. It is
`{ "name": "core", "marketplace": "tims-ai-toolbox" }`, in this repo's
`.claude-plugin/marketplace.json` (with `allowCrossMarketplaceDependenciesOn`)
and in `plugins/tatty/.claude-plugin/plugin.json`.
- Installing Tatty installs `core` when it's missing.
- Without the toolbox's marketplace, the install is refused.
- The dependency goes one way only: the toolbox names nothing of Tatty's.

### Minimum versions

Tatty's section actions need `core` 0.12.0 and `engineering` 0.9.0 (`SECTION_MIN`
in `plugins/tatty/app/server.py`; the page reads the installed version from each
plugin's `plugin.json`). Below either, sections and their states are still
worked out from the documents, so existing features show. Starting the Debug
or Merge section, revising, starting a fresh plan, answering a unit and the
stop-at-the-end behaviour answer 409 "The installed toolbox is too old for
this: update its <core|engineering> plugin." and the page disables them.
The rename of the plan to Tech Plan did not raise them: a toolbox from before it
writes only the older names (the Comprehensive Tech Plan and its short Tech Plan
summary), and Tatty reads those too.

## Finding the toolbox

Tatty looks in this order (`toolbox_core()` in `plugins/tatty/app/server.py`):

1. `TATTY_TOOLBOX`, if set. It names a toolbox checkout (`plugins/core/skills/…`
   under it), or a core plugin folder (`skills/…`), or a core skills folder.
   Use it for development and tests.
2. The toolbox's own pointer folder,
   `${TT_PLUGINS_HOME:-${CLAUDE_CONFIG_DIR:-~/.claude}/tt-plugins}/core/skills`.
   Each toolbox plugin's SessionStart hook (`hooks/register.sh`) keeps it
   pointing at that plugin's install.

`tt-common/scripts/workflow-state.sh` is still the file by which Tatty
recognises an installed toolbox (`toolbox_core()`). It is no longer how Tatty
works out where a feature stands: that comes from the feature's documents
(`plugins/tatty/app/sections.py`).

When neither has it, Tatty still runs: its pages say "Tatty can't find the TT
toolbox", and nothing else breaks.

## Which disciplines are installed (Tatty's modes)

The toolbox's discipline plugins -- `engineering`, `design`, `qa`, `production` --
are Tatty's **modes**: its landing page offers the ones installed, its title bar
switches between them, and the mode is the only thing that sets the app's accent
colour. `core` is the base every discipline installs, so it is not one of them.

Tatty reads the same pointer folders the toolbox keeps for itself
(`installed_modes()` in `plugins/tatty/app/server.py`): a discipline is
installed when `${TT_PLUGINS_HOME:-${CLAUDE_CONFIG_DIR:-~/.claude}/tt-plugins}/<plugin>`
is there, or `<TATTY_TOOLBOX>/plugins/<plugin>` in a checkout. Existence only:
nothing inside is read for this. A plugin's pointer appears when a session has
loaded it, so Claude Code's own records
(`${CLAUDE_CONFIG_DIR:-~/.claude}/plugins/installed_plugins.json`, the
toolbox's marketplace only) are read as well, and one just added counts at once.
`TATTY_MODES` names the modes instead, for development and the tests.

With no discipline plugin installed Tatty still shows everything it can drive
from `core` alone: its landing page offers the disciplines to add, and no page
is hidden.

### Adding a discipline

**Add** on the modes page installs that plugin, which is the one thing Tatty
does beyond reading. It is still not a change to the toolbox: Claude Code does
the installing, through the command a person would run themselves --
`claude plugin install <plugin>@<marketplace>`, the marketplace `core` was
installed from (`install_mode` and `toolbox_market()`). Only the names
above, only on a click, never with `-y`, and the toolbox's own files are
untouched. The plugin's skills and hooks reach Claude Code in sessions started
afterwards, as they would after any install.

## Scripts Tatty runs (read-only)

All of these are under the core plugin's `skills/` folder.

| Script | For | Used in Tatty |
|---|---|---|
| `tt-common/scripts/workflow-state.sh --tsv <folder>` | where each feature in a folder stands, and its next command (columns `prefix kind phase skill verb arg text hint stage`) | the Toolbox page's Status tab, and recognising an installed toolbox |
| `tt-common/scripts/tatty.sh banner` | the greeting's robot and quip | a fresh window's first card |
| `tt-guide/scripts/guide.sh about [topic]`, `guide.sh start` | the toolbox's own docs | the Toolbox page's Docs tab |
| `tt-connections/scripts/connections.sh status <folder>` | the project's connections | the Toolbox page's Connections tab |
| `tt-common/scripts/ids.sh index <feature folder>` | every planning ID the feature's documents define, one row each: `ID file line form gloss` (form `heading`, `item` or `row`), from the document that owns its prefix | ID links and their hover cards (below) |

### Working by section

| Script | For | Used in Tatty |
|---|---|---|
| `tt-common/scripts/status-set.sh <task status.md> --reopen <unit> --revision <N>` | sets a Done unit and every task of it that is not Dropped to Todo in one write, and records `build.unit_reopened`; it refuses a unit that is not Done (exit 2, nothing written) | Reopen on the page (`POST /api/section/answer`) |
| `tt-common/scripts/status-record.sh <status.md> answer --unit <ID> --revision <N> --answer reopened\|accepted [--date <d>]` | adds a row to the Task Status's `# Plan Answers` table; it refuses a Task Status with no such section (exit 2, nothing written) | Accept as it is, and after a reopen (`POST /api/section/answer`) |
| `tt-common/scripts/plan-read.sh get <document>` and `plan-read.sh set <document> <revision> [--date <YYYY-MM-DD>]` | the revision a breakdown's `plan read:` line or a lite Task Status's `Brief read:` line holds | run by `tt-execute` and `tt-execute-lite`, not by Tatty; Tatty reads the same line by text (`sections.py`) |
| `tt-common/scripts/continue-preflight.sh <task status.md> <task breakdown.md> [--plan <plan.md>] [--repo <dir>] [--touched <unit>,<unit>]` | with `--touched`, prints `plan-hold: <unit> has no answer for revision <N>` for each listed unit with no `# Plan Answers` row for the plan's revision, and `plan: brief revision A -> B (drift)` for a lite brief | not run by Tatty: it passes `touched <units>` as an argument to `tt-execute` and `tt-execute-lite` |
| `tt-common/scripts/plan-archive.sh <folder> <prefix> [--dry-run]` | moves a superseded plan set into `<folder>/.tt/<prefix> - Earlier versions/<stamp>/` with a `MANIFEST.tsv` (`<name>` TAB `file\|folder`) and a copy of the old plan-stage lines of the profile (`workflow-stages.tsv`), turns the plan rows that were off back on through `stages.sh set`, records `plan.archived` and prints the folder. The set it moves is the Tech Plan (in an older folder also the Comprehensive Tech Plan, the plan's older name), Tech Proposals, Challenges, Future Iterations, Task Breakdown, Task Status and Lite Brief documents; the folders in `.tt` named `<prefix> - Plan`, `- Task Breakdown`, `- Questions`, `- Task Status` and `- Review`; and the file `.tt/break`. Exit 1 (refused, or a move failed and was undone) is a 409 | "Start a fresh plan" (`POST /api/section/fresh`); Tatty checks that no session of the owning section runs first, because the script does not |
| `tt-common/scripts/keep-earlier.sh <folder> <path>...` | copies a file aside, with `cp -p`, to `.tt/<prefix> - Earlier versions/<stamp>/` before a skill writes over it | run by the Explore and Debug skills and by `brief-log.sh`, never by Tatty; listed because those folders are under `.tt`, which Tatty's folder cache covers |
| `tt-common/scripts/brief-log.sh <folder> <prefix> --from plan\|ticket [--text <file>]` | writes a minimal Focus Log, `.tt/<prefix> - Familiarisation/focus-log.md`, from a signed-off plan or from the feature's ticket (or the intake text, with `--text`); from a ticket the acceptance and the build check are written marked `(proposed)`. `brief-log.sh mini-plan <focus log> <out file>` is `tt-task-breakdown`'s own use | Plan's lite variant, Build with no breakdown and Task Breakdown with no plan, through the toolbox script finder |
| `tt-common/scripts/section.sh mode`, `stops`, `done <folder> <skill>`, `finished <folder>` | the one question every skill asks (`stops` exits 0 when `TT_SECTION` is set and is not `quick`) and the finished marker | through the environment Tatty sets and the file it reads |
| `tt-common/scripts/coder-mode.sh verify`, `critics` | how the coder behaves in a Build: `verify` (`per-unit`, `off`, `agent`) and `critics` (`none`, `auto`, `choose`, `end`), read by the skills from `TT_VERIFY` and `TT_CRITICS` | Tatty keeps the two choices per feature (`coder-settings.json`, `POST /api/coder`) and exports them to Build sessions only; the Coder settings on the Build section's panel. A toolbox without the script offers no menu |

### Choosing a feature's stages

| Script | For | Used in Tatty |
|---|---|---|
| `tt-common/scripts/stages.sh show --tsv <feature folder>` | the 13 stages the feature's workflow includes, one row each, in order: `explore debug plan requirements scope approach design whole-plan signoff breakdown build review merge`. Columns `key label level on locked why` (`level` `top` or `plan`; `locked` 1 when the stage must stay, with `why`) | the Stages menu and each section row's Needed / Not needed toggle (`web/stages.js`, `web/features.js`) |
| `stages.sh set <feature folder> <stage> on\|off` | a person's tick in the Stages menu or a section's Needed toggle | the toolbox keeps the choice in `<feature>/.tt/workflow-stages.tsv` and updates a draft plan's Stages table; exit 1 (refused, its reason on stderr) is a 409 |

Only Requirements, Technical Design and Sign-off are locked, and only while
Plan is on. Plan and Breakdown are independent of each other. `debug` and
`merge` are top-level rows that are not in a draft plan's Stages table. A Review
or Merge skipped by an older Tatty (a skip record, or a merged-and-skipped
branch record) is shown as skipped and cannot be turned on again. The profile
has no `route`.

The toolbox owns the choice and its workflow follows it: Tatty stores nothing of its own.
`plan-archive.sh` is the one script besides `stages.sh set` that causes a profile change, and it
does so by calling `stages.sh set`. A toolbox without `stages.sh` is not an error; the page just
offers no Stages button.

### Deciding a workflow's questions

| Script | For | Used in Tatty |
|---|---|---|
| `tt-common/scripts/decide.sh pending --tsv <feature folder>` | the items the folder's script-owned documents are waiting on, one row each: `doc kind id state group severity title` (`kind` `challenge` from the Challenges doc, `proposal` from the Tech Proposals doc, `question` from a question list in `.tt/<Prefix> - Questions/`; `state` `open`, or `apply` once decided and waiting for the session). Tatty passes `doc` back relative to the feature's folder: a document's name, or the list's `.tt/…` path (nothing else is accepted) | the attention strip (the "questions wait" line) and the Decide page |
| `decide.sh show <doc> <id>` | one item's fields (`<field><TAB><value>`) and its options (`option key title detail recommended needs-note`) | the Decide page, one item at a time |
| `decide.sh set <doc> <id> <option> [--note <text>]` | a person's choice on the Decide page | the document's own writer records it (`challenges.sh`, `proposals.sh` or `questions.sh`); exit 1 (refused, its reason on stderr) is a 409 |

Sessions Tatty starts carry `TT_DECIDE=elsewhere` (beside `TATTY_SESSION`). The toolbox reads it
through `decide.sh mode`: its skills then write the questions down and end the turn instead of asking
them in the terminal. When the folder's last open item is decided, Tatty puts "Continue: I've decided
the challenges in Tatty …" in the inbox of the feature's running session, which applies them; with
no session open, the feature's next Start resumes and applies them. The toolbox knows nothing of
Tatty: `TT_DECIDE` is its own setting, and a session without it asks in the chat as before. A toolbox
without `decide.sh` is not an error; the page just offers no Decide page.

| Command | What it gives or does | Tatty's use |
|---|---|---|
| `tt-common/scripts/breaks.sh show --tsv <feature folder>` | one line `waiting kind step label skippable why answer`, or nothing when the workflow isn't stopped at a break (`kind` `challenge`, `stage` or `skill`; `skippable` `1` or `0`, with the reason in `why`) | the attention strip: Continue / Skip / Stop |
| `breaks.sh answer <feature folder> continue\|skip\|stop` | records the answer; a skip is carried out at once by the owning script (`stages.sh skip-challenge`, or `stages.sh set <stage> off`). A skip may now skip any stage whose profile row is unlocked; for Merge or Debug it writes only the profile row (`merge<TAB>off`). Exit 1 (refused, its reason on stderr) is a 409 | the gate's buttons (`POST /api/gate`) |
| `breaks.sh clear <feature folder>` | removes the wait | Tatty, after an answer with no session open to read it |

Sessions Tatty starts also carry `TT_BREAK=elsewhere`, read by the toolbox through `breaks.sh mode`: where a
skill would stop and ask "continue, or stop here?" (after a planning stage, before an adversary challenge,
before the next skill) it records the wait, says so and ends its turn. The record is the toolbox's,
`<feature>/.tt/break`, and a `workflow.waiting` row in the ledger tells Tatty to read it again. Tatty puts
"Continue: I've answered the break in Tatty (<choice>) …" in the running session's inbox, and the session reads
the answer with `breaks.sh take`; with no session open, Continue starts nothing: `POST /api/gate` answers `{ok, choice, ask: true, sections}` and the page asks which section to start (`choice: "stop"` is unchanged). A
toolbox without `breaks.sh` is not an error: Tatty then leaves `TT_BREAK` unset and the page shows no gate.

The page can't name any other command. The server runs only these (and the
design plugin's `stories.sh`, below, `decide.sh` and `breaks.sh` above, the scripts of "Working by section" above, and the model scripts in "Models and LLM
connections", below), by argv, with no shell.

## What the toolbox now offers Tatty

Each fact here is the toolbox's; Tatty reads or runs it and never writes it
itself. Every change to a toolbox record goes through the toolbox's own script.

**Stage profile.** See "Choosing a feature's stages" above.

**Per-unit plan answers.** The Task Status has a `# Plan Answers` section after
`# Breakdown Changes`, with the header line `| Unit | Revision | Answer | Date |`.
There is one row per answer and a row is never edited or removed. Answer is
`reopened` or `accepted`; the latest row for a unit and the plan's current
revision decide whether a Done unit is answered. A breakdown's header has a
`plan read:` line, and a lite Task Status has `Brief read: revision <N>, <date>`
(a status without it means "not checked").

**Earlier versions.** The folder `.tt/<prefix> - Earlier versions/<stamp>/`
holds a superseded plan set with its `MANIFEST.tsv` and `workflow-stages.tsv`
(`plan-archive.sh`), and the dated copies `keep-earlier.sh` makes of a file a
skill is about to write over (the original's path with each `/` written `__`).

**Stopping at a skill's own end.** `TT_SECTION` is one of `explore debug plan
breakdown build review merge`, or `quick`, which is not a stop. `TT_SECTION_RUN`
is an opaque id (Tatty sends the session's tag). A skill that stops writes one
line to `<feature>/.tt/section-finished.tsv`, with four tab-separated columns:
`<epoch seconds>`, the section, the run id, the skill. `tt-execute` and
`tt-execute-lite` stop after every work unit, so they write a line per unit.

**Events.** "The ledger as it is written" below says how rows are read. Three rows are
new: `plan.revised` (qualifier: the new revision), `build.unit_reopened`
(qualifier `<unit>-r<N>`) and `plan.archived` (qualifier: the archive folder's
name). Tatty reads none of them: its `MILESTONES` does not name them, so each
is ignored like any row Tatty does not recognise.

**Documents Tatty reads for a section's state.** The plan's or Lite Brief's
`Revision:` (first 40 lines) and `## Change Log`; the breakdown's `plan read`
(first 25 lines) and `## Task Map` (columns found by header text); the Task
Status's Work Unit Board and `# Plan Answers`; `.tt/` working notes by name
(`focus-log.md`, `debug-log.md`); and the draft plan's `Status:` line.

**What `/api/feature` carries.** `sections`, a list of `{key, label, state, why,
missing, supplies, docs, stale, chain, next, suggested, canStart, running,
skipped, quickOk}` (a plan item also carries `stages` on a feature's own page),
and a top-level `suggested`, which is the key of the suggested section (a
string) or `null`, while each section item carries its own boolean `suggested`.
The earlier top-level fields `phase`, `route`, `stage`, `text`, `next`, `rows`, `action`
and `liteFirst`, and the profile's `route`, are gone; `toolbox` stays.

## Files Tatty reads

| File | For |
|---|---|
| `<feature>/<Prefix> - <Doc>.md` and `<feature>/.tt/**/*.md` | a feature's documents and working notes: their order, the Stages table of a draft Tech Plan, the Work Unit and Task Boards of a Task Status, `Repo` paths. The plan is `<Prefix> - Tech Plan.md`. Tatty reads an older folder too: its `<Prefix> - Comprehensive Tech Plan.md` is the plan (its kind is Tech Plan), and the short summary the toolbox used to write beside a signed-off plan, under the name `<Prefix> - Tech Plan.md` (it has a `**Mirrors revision:**` line in its first 40 lines, which a plan never has), is listed after the plan as a "Tech Plan summary": shown as plain markdown, never taken for the plan |
| a feature's Tech Plan (under either name, never a Tech Plan summary; else its Lite Brief), Task Status and `.tt/**/results/*.md` | its diagrams: the plan's `## Implementation Plan` (`### §n.` steps, their `**Files:**` lists and code), `## Affected Files` and `## Chosen Approach` for the Plan diagram; the Task Board's `Work unit` column and each result's `## Files Modified` (`change \`path\``) for a Review diagram's work units. Read only; if a heading or column is missing the diagram has no steps or units, nothing fails |
| `${TT_EVENTS_HOME:-~/.claude/tt-events}/events.jsonl` | a feature's timeline and its project, and **followed as it is written** for the milestones Tatty celebrates (`folder`, `event`, `ts`, `key`, `prefix`, `qualifier`, `route`, `project`, …; see the toolbox's `tt-common/events.md`, which names a companion app as a reader) |
| `${TT_WORKFLOW_HOME:-~/.claude/tt-workflow}/links.tsv`, `lite-links.tsv` | which project a feature folder is linked to, and the other way: which feature a session's project (its git root) is linked to |
| `${CLAUDE_CONFIG_DIR:-~/.claude}/sessions/*.json` | open sessions' names, so a new one isn't given the same name; a session's `cwd`, by its `sessionId` |
| `${TT_CONFIG_DIR:-~/.claude/tt-config}/` and `${TT_LLMS_HOME:-~/.claude/tt-llms}/` | the model choices and the LLM connections: read, and changed, only through `model-config.sh` and `llms.sh` (below), never as files |

### Planning IDs: links and hover cards

Wherever Tatty shows a feature's words (a question from a session, its options,
a reply, a document in View), an ID the feature defines (`R12`, `CH5`, `P3`,
`CD2`, `§4`, `T07`, ...) is a link to its item: it opens the owning document at
that item, and hovering it shows the item as a card. An ID the feature doesn't
define stays plain text, and so does everything without the toolbox's
`ids.sh index`.

- **Which feature.** A session Start opened is its feature's. Any other joined
  session sends its Claude session id with each post; Tatty finds the session's
  `cwd` in `sessions/*.json`, its git root, and the feature folder under Tatty's
  root that `links.tsv` or `lite-links.tsv` links that project to.
- **Where an ID is.** `ids.sh index` follows the toolbox's Anchors rule
  (`tt-common/planning-protocol.md`): each ID is defined once, in the document
  that owns its prefix, as a heading that starts with it, a bullet that opens
  with it in bold (and ends with its block id, ` ^r12`), or a table row whose
  first cell it is. A card is that heading's section, that bullet, or that row
  under its table's header.
- Tatty finds an item in a rendered document the same three ways, so a
  document written before block ids still opens at the bullet.

The toolbox's skills keep writing IDs as they do in chat (`R12 (what it says)`);
nothing in a question is written for Tatty.

### The ledger as it is written: milestones

Tatty follows the ledger file while it is open (`watch_ledger` in
`plugins/tatty/app/server.py`) and makes a fuss of the rows in `MILESTONES`: the
explore, plan, breakdown, lite, build and debug events of
`tt-common/events.md`'s catalogue, each with a tier (a plan signed off and a
build complete are the big ones). This is still only reading:

- the file is read forwards from wherever the last look ended, and never
  written, locked or rotated;
- a row Tatty doesn't recognise is ignored, as that document asks of every
  reader, so the toolbox can add events without Tatty knowing;
- rows are de-duplicated on the ledger's own `key`, and a window starts from the
  end of the file as it stands, so nothing is celebrated twice and nothing
  historical is celebrated at all;
- the toolbox still knows nothing of any of this: it records what it always
  recorded, whether or not Tatty is installed.

Of a row, Tatty also reads `skill` (named in the window's alert) and `folder`,
which it matches to a feature under its root to know which page a click should
open. A row without them still celebrates; it just opens no page.

### Documents: View and Edit

A document opens in **View**, which lays it out by its kind for a person to
read. Every kind the workflow writes has a viewer: the Ticket, the Familiarisation
and its Focus Log, the Tech Plan, Tech Proposals, Challenges, Future Iterations,
the Lite Brief, Task Breakdown and Task Status, the Debug Log and Debug Report,
the Review Suggestions and the question lists under `.tt/<Prefix> - Questions/`.
The server reads each document into a model (`plugins/tatty/app/docmodels/`, one
`k_<kind>.py` a kind, all of a feature's at once from `GET /api/doc/models`), and
the page draws it at the depth the reader picks: Gist, Read or Everything.
Tatty identifies the kind by file name only (a working note by its path under
`.tt/`), and adds nothing to the toolbox's templates for it. A model reads what
the toolbox's templates and scripts write: the headings and their IDs
(`## WU<n> — `, `### T<nn> — `, `### CH<n> — `, `### §<n>`, `## P<n> — `,
`- **R1:** `), the `- **Field:** value` bullets and the tables they name, the
`Status:` and `Revision:` header lines. A change to one of those shapes is a
change to this contract. It reads older documents too: a plan under its old name
is the Tech Plan, and an older plan's short summary lends its paragraph to the
plan's In short. A document a model can't read is shown as plain markdown.

In **Edit** a person changes the document's markdown and saves it
(`POST /api/doc/save`). This is the only place Tatty writes a toolbox document:

- only a `.md` file directly in a feature folder or under its `.tt/`, the same
  files it reads;
- only if the file hasn't changed since the page read it (its modified time is
  checked), because the toolbox's skills edit these files in place too; a
  changed file is refused and the person picks: overwrite, or load the disk
  version;
- written whole and atomically, keeping the file's own line ends.

Tatty never edits a document on its own, except the Review Suggestions document, which is Tatty's own (written by `suggestions.sh`, never by hand).

## User Stories (the design mode)

The design mode's board works on the design plugin's `tt-user-stories` skill.
Tatty finds the plugin like core: under a `TATTY_TOOLBOX` checkout
(`plugins/design`, or beside the plugin folder it names), through the pointer
folder `${TT_PLUGINS_HOME:-~/.claude/tt-plugins}/design`, else at the
`installPath` Claude Code recorded for `design@<marketplace>`. Without it the
board says so and offers the modes page.

A board is a folder `<root>/design/<name>/` that Tatty makes: it holds a copy of
the design document the person picked (so the skill reads only inside the
folder) and `<name> - User Stories.md`, which is the skill's document:

| Command | When | Used in Tatty |
|---|---|---|
| `tt-user-stories/scripts/stories.sh init <design doc> <stories doc>` | a new board | starts the document |
| `stories.sh list <doc> --tsv` | every time the board is read | the stories, groups and retired rows, and each story's hash; `problem:` lines on stderr mean a hand edit broke the layout |
| `stories.sh edit <doc> <id> <spec> --if <hash>`, `accept`, `reject <reason>`, `group add\|describe\|rename\|remove` | a person's click: Save, ✓, 🗑, the group panel | the change; exit 3 (the story changed since it was read) is a 409 and the board reloads |
| `stories.sh add <doc> <spec> [--proposed]` | a new story's Save on the board (`--proposed` for Write it for me) | the new story's ID, on stdout |

The spec Tatty writes for an edit is the script's own format (`stories.sh
--help`), from the fields the person filled in. Tatty never writes the
document's markdown itself.

**Write it for me** (a new story said in a line) is `stories.sh add --proposed`
of a placeholder, then the `alter` run below on it, with the line in its note.

**Export to Tasks** only reads the document (`stories.sh list --tsv`): the
tasks it makes are Tatty's own files on a Tasks board (see "Tasks"), and which
task each story became is kept in `<home>/boards/`, not in the document. It
runs no skill.

To **write** stories, Tatty runs the skill headless, on a person's click
(**Write stories**, **Look for more**, a new board, or **Ask for changes** on a
Proposed card):

```
claude -p --output-format stream-json --verbose
  --tools Bash,Read,Glob,Grep,Skill
  --allowedTools Read Glob Grep Skill "Bash(bash *stories.sh*)"
  --permission-mode dontAsk --setting-sources user --no-session-persistence
  --strict-mcp-config --max-budget-usd <TATTY_STORIES_BUDGET, default 5>
  [--plugin-dir <design> --plugin-dir <core>]   (only for a checkout)
```

with the prompt on stdin: `/design:tt-user-stories draft "<design doc>"
"<stories doc>"`, or `/design:tt-user-stories alter "<stories doc>" <id>
"<note file>"`. It runs in the board's folder, with the alteration note in a
folder of Tatty's own (`<home>/runs/`, given with `--add-dir`, removed after).
The run can read, and write only through `stories.sh` (the skill passes its
specs on stdin): it has no Write or Edit tool, and anything else asked for is
refused, never prompted. `TATTY_SESSION` is taken out of its environment, so the
Tatty mod stays out of it; on Windows `CLAUDE_CODE_GIT_BASH_PATH` is set to the
Git Bash the server uses, so the run has a Bash tool (without it a child claude
may get PowerShell, where `bash stories.sh` can't run). One run at a time; Stop
kills it. The page sees each tool call as a step, then which stories are new or
rewritten and what the run cost.

## Design review (the Documents area)

Design mode's **Documents** page works on the design plugin's `tt-design-review` skill, found the way
`tt-user-stories` is (above). A document is a folder `<root>/documents/<name>/` Tatty makes: `<name>.md` is the
design document (Tatty and the person write it; Obsidian may too), and `<name> - Design Review.md` is the skill's
document, written only by `tt-design-review/scripts/design-review.sh`. Without the plugin Documents still opens,
and its review section says what is missing.

| Command | When | Used in Tatty |
|---|---|---|
| `design-review.sh list <review> --tsv --doc <design doc>` | every time the document is read | `meta` rows (title, source, reviewed, and `doc`: the design doc's hash) and one `dr` row per suggestion: id, area, status (Open, Accepted, Rejected, Added), why, where, wording, edited, added under, added text, reason, hash; `problem:` lines on stderr mean a hand edit broke the layout |
| `design-review.sh decide <review> <DR-id> accept\|reject [<reason>]\|reopen [--if <hash>]` | Accept, Reject, Not yet, Reopen | the change; exit 3 (the suggestion changed since it was read) is a 409 and the card reloads |
| `design-review.sh wording <review> <DR-id> <text file> [--where <heading>\|end] [--if <hash>]` | the wording or the place edited on an Accepted card (saved a moment after the last keystroke) | the new wording, marked edited |
| `design-review.sh confirm <review> <DR-id> --doc <design doc> [--if <hash>]` | Confirm | adds the wording to the design doc as whole blocks at the end of the section under the `where` heading (or a new `## <area>` section at the end) and records the added text; prints `under: <heading>` or `new section: <heading>` |

A document can also be taken on from the same page. **To a feature** writes the copy as the new feature's
`<ID> - Ticket.md`, like a task or an intake (the toolbox sees a folder holding only a ticket, and the person starts
the workflow from Tatty). **To user stories** is the User Stories board's own route (above): `stories.sh init`, then
the draft run.

Tatty never writes the review's markdown itself, and adds to the design document only through `confirm` (the
person's own typing is a plain save). Confirm is refused by Tatty, before the script runs, when the document's
modified time is not the one the page saved.

To **review**, Tatty runs the skill headless on a person's click (**Review this document**):

```
claude -p --output-format stream-json --verbose
  --tools Bash,Read,Glob,Grep,Skill
  --allowedTools Read Glob Grep Skill "Bash(bash *design-review.sh*)"
  --permission-mode dontAsk --setting-sources user --no-session-persistence
  --strict-mcp-config --max-budget-usd <TATTY_DOCREVIEW_BUDGET, default 2>
  --model <docReviewModel> [--plugin-dir <design> --plugin-dir <core>]   (the plugin only for a checkout)
```

with the prompt on stdin: `/design:tt-design-review review "<design doc>" "<review doc>" ["<comments file>"]`. It
runs in the document's folder with the same environment rules as the stories run (no `TATTY_SESSION`,
`CLAUDE_CODE_GIT_BASH_PATH` set on Windows). The comments file, when the person has open comments, is a copy
Tatty writes under `<home>/runs/` (given with `--add-dir`, removed after): JSON `[{quote, text, heading,
resolved}]`, hints about where the author feels the document is thin. The run has no Write or Edit tool. One run
per document; Stop kills it. The page sees each tool call as a step, then how many suggestions were added and
what the run cost.

## Commands Tatty starts

(Besides the User Stories runs above.)

**Start session** opens a new Claude session that runs the first skill of the
chain of one section of the feature (or the `step` named), through
`POST /api/start {name, section, step?, ...}`. No command is read from
`workflow-state.sh`. Those are the toolbox's own skills, run as a person would
run them. Tatty's launcher (`launch()` in `server.py`) only opens the terminal: it
names the session, sets `TATTY_SESSION`, and starts `claude` in the project. A
Start may also choose the model and effort the session runs on, which the
launcher forces with `claude --model <m> --effort <e>` before `-n`: a running
session can't be switched, so only a launch can set them. With no choice made,
the toolbox's `session` setting (below) applies, and when that is left to the
session no flag is added. The choice is kept per feature (`session-models.json`)
so the feature's chats answer on the same model. The choices made on a Jira or task
card or in the intake box (project, work folder, branch settings, model) are kept for the
feature's first Start and applied there.

- **The chain.** Each section runs a list of skills, in order. The default chain
  of each section is in `SECTION_CHAINS` in `sections.py`: Explore
  `tt-familiarise`, `tt-familiarisation-doc`; Debug `tt-debug`, `tt-debug-doc`; Plan
  `tt-adversarial-plan`; Task Breakdown `tt-task-breakdown`; Build `tt-execute`;
  Review `tatty:review`, `tatty:apply-review`; Merge `tatty:merge`. Two variants have
  their own chains: Plan's lite variant (`tt-lite-brief`) and Build with no breakdown
  (`tt-lite-brief`, `tt-execute-lite`). A user's table is kept in settings
  (`sectionSkills`), and a project's override is saved through
  `POST /api/section-skills {project, section, skills|null}` in that project's
  `project-settings.json` (`null` goes back to the default). A project's table wins over
  the user's, which wins over the default. A skill that is not installed is dropped
  from the list with a note. The older merge-skill setting (`mergeSkill`) is not a
  chain: its name is passed to the Merge session as a `Request skill:` line.
- **The environment** every session carries: `TATTY_SESSION`, `TT_DECIDE=elsewhere`,
  `TT_BREAK=elsewhere` (when the toolbox has `breaks.sh`), and, for a section,
  `TT_SECTION` and `TT_SECTION_RUN` (the session's tag).
- **One live session per section.** A second Start of a section that has one is a
  409 `{error, session}`. Starting another section meanwhile is allowed, and the
  answer carries a warning when their documents overlap (Plan and Build share the plan).
- **Revise, fresh and answer** go through `POST /api/section/revise` (Plan's review,
  `tt-tech-plan-review` on the plan's path alone, or `tt-lite-brief revise` for a lite brief),
  `POST /api/section/fresh` (`plan-archive.sh`, then the Plan section's chain) and
  `POST /api/section/answer` (`status-set.sh --reopen`, or `status-record.sh answer`).
  Each is refused with a 409 while the owning section runs, once the merge state is
  `merged`, and below the minimum versions.
- **The quick shortcut** is `{"section": "quick"}`, with `TT_SECTION=quick`; it starts the
  toolbox's `tt-workflow-quick` on the folder and is accepted only when the feature
  has no plan, breakdown, Familiarisation document or Debug Log.
- **Review and Merge** run `/tatty:review`, `/tatty:apply-review` and `/tatty:merge`.
- **The unit gate.** Continue on a finished work unit starts a Build section session for
  the next unit.

Tatty keeps the project it was told in its own `projects.tsv`, which wins over a link;
it does not link the folder (`links.tsv`, `lite-links.tsv`) as the toolbox's workflow
skills do. Before a Start Tatty runs `tt-event.sh reconcile <folder>` with the
feature's project as the working directory (`tt-workflow` ran it on every read of
the state; the ledger names the project as the git root it runs in, so the
directory matters), except for a review, which only reads.

### Starting a task by typing (the Engineering home's box)

The box on the Engineering mode home (`#mode`) makes a feature from a few words,
and is Tatty's own: it adds nothing to the toolbox.

- **The conversation** is a chat of kind `intake` (see "Chats"): read-only, no
  feature yet, working in the open project's repo. Its first message goes after
  `/tatty:intake` (Tatty's skill) and a `<facts>` block (the repository, the
  next feature ID). When the skill understands, its reply ends with one fenced
  `tatty-task` JSON block (`title`, `summary`, `acceptance[]`, `kind`,
  `unknowns[]`); the server checks and clamps it, keeps it as the chat's
  `task` and takes it out of the text, and the page shows it as a card.
- **The card** is the person's to change; nothing is made until **Create and
  open** (`POST /api/intake/start`). That makes the next-ID feature with the title,
  writes its Ticket document (`# <ID>: <title>`, the summary, the acceptance criteria and
  the person's own messages), keeps the choices of project, work folder, branch and
  model in the feature record, and answers `{ok, feature, link, ticket}`. The page goes
  to `#feature/<name>`, and the person starts the first section from there, where the
  saved choices are applied. No session is started.
- **Bug or feature.** There is no choice between them. A bug is a feature whose first
  section is Debug, which the summary may suggest (`kind` `bug` shows a hint on the card).

**Start workflow** on a Jira ticket (below) and on a task (see "Tasks") now makes the
feature the same way: it creates the feature folder with the ticket (or the task) as its
Ticket document, keeps the card's choices for the first Start, and opens the feature's
page. It starts no session, and there is no "Start lite". When the task is given a work
folder apart from the project, Tatty adds a "Working folder" section to the ticket,
saying where code, git and `verify-refs.sh --repo` belong; the toolbox itself is
unchanged.

## Jira

The production mode's **Jira** page shows the person's tickets in the open
sprints as a board, and starts a workflow from one. This is Tatty's own: the
toolbox has no part in it. What it does, and the limits it keeps:

- **Directly, with the person's own API token.** Tatty calls Jira Cloud's REST API
  (`jirarest.py`) with an Atlassian API token the person made for the purpose, signed
  in as Basic email:token. It runs no Claude and spends no tokens, so a board is read
  in about a second. The site, the email and the token are typed once under Jira in
  Settings and **checked against Jira (`/myself`) before they are kept**: a token Jira
  refuses is not saved. They are kept in `<home>/jira/auth.json` (never in `settings.json`):
  the token protected for the Windows user (DPAPI), elsewhere in a file only the user
  can read. The page is told whether Jira is connected, the site and the email, **never
  the token**; it is never put in a message, an event, a log or a URL, and a redirect is
  refused, so the sign-in cannot follow one to another address. **Disconnect** deletes
  the file. (This replaces the earlier route through the Atlassian MCP server and a
  headless Claude run, under which Tatty never held a token.) A scoped token, which
  Atlassian serves from another address, isn't supported: make an ordinary one.
- **Read as the page opens, and in the background.** Nothing costs anything now, so
  the Jira page reads the board when it opens (when it is older than two minutes) and
  every five minutes while it is on screen; **Refresh** reads it at once. The board is
  one search with the JQL in Settings (`jiraJql`), paged, in Jira's order; right after,
  the server reads **every ticket that is new, or whose `updated` time has changed
  since it was kept** (four at a time, a `jira` event as each lands), so the cards and
  the panels fill in with no click. The answer is checked and cleaned again by the
  server (a ticket without a proper key is dropped; a description, which Jira gives
  as Atlassian Document Format, becomes Markdown, and a picture becomes a note, since
  its link opens only in a signed-in browser).
- **Changes in Jira.** Transitions, never other fields, each by the
  transition whose target (or name) is the status, found in the ticket's
  transitions (asked of Jira at the moment of the move, so it is never an old list), never a fixed
  id: **In Progress** on **Start workflow**, as soon as its feature is made (no
  session is started; a ticket already under way is left alone, and the person can
  move it by hand with the ticket panel's **Move to** row); **In Review** once the feature's
  pull / merge request is seen open (see "Branches and merging" in the design
  notes); and any status the person picks in the ticket panel's **Move to** row
  or drops the ticket's card on. A ticket already in the status is left alone.
  (The QA mode adds one more write: creating an issue from a saved bug. See "QA".)
- **One document written.** Start workflow makes the feature
  `<root>/features/<KEY>` (refused if it exists and isn't empty)
  and writes `<name> - Ticket.md` in it: the ticket's fields, its description,
  sub-tasks and links, and, when the work is done in another folder than the
  one the session runs in, a `## Working folder` section. The workflow plans
  from it; Tatty never touches it again.
- **Columns are Tatty's.** The person's order for the columns and which are
  hidden are kept in Tatty's home (`jira/layout.json`); nothing about them is
  written to Jira.

## QA

The QA mode's pages (`qa.js`; see "QA (the QA mode)" in the design notes) run
the toolbox's `qa` plugin. Tatty only runs its scripts and reads their output:

- **`tt-qa-bug/scripts/bug.sh`**: `new`, `edit`, `set` (with `--if <hash>` so a
  bug that moved since it was read is refused), `show --tsv`, `list --tsv`,
  `validate`, `check`. The only writer of `BUG-NN - <title>.md`. Tatty hands it a
  spec on stdin and reads `list --tsv` / `show --tsv` back.
- **`tt-qa-test-plan/scripts/test.sh`**: `init`, `area add`, `item add`, `edit`,
  `remove`, `status`, `check`, `list --tsv`, `summary --tsv`, `verify`. The only
  writer of a feature's Test Plan and its `- Results.tsv` (one row per verdict, the
  last for an item wins). A model's draft of a plan is written by Tatty calling
  `area add` and `item add`, never by the model.
- **The skills** (`/tt-qa-bug`, `/tt-qa-test-plan`, `/tt-qa-test-run`) are what
  **Talk it through in Claude** and the other "in a Claude session" buttons start,
  through `launch` as any session; they write through the same scripts.

What Tatty keeps: `<root>/qa/Bugs/` and `<root>/qa/Plans/<feature>/`. The files
are the toolbox's; Tatty keeps nothing about them of its own.

**Jira.** A saved bug can be created in Jira (**Create in Jira**): one call to
Jira's REST API with the Jira board's sign-in (Settings), the project key typed by
the person and the bug as the description (Markdown turned into Atlassian Document
Format). If Jira doesn't have the issue type, the project's nearest is used. This is
the one write beyond a transition; it creates one issue from one saved bug and then
sets the bug's `Jira` line to the new key (`bug.sh set`). It never edits or deletes an issue.

## Tasks

The production mode's **Tasks** page keeps task boards for a project that uses
no tracker of its own. Like the Jira board it is Tatty's own, and the toolbox
has no part in it:

- **Boards live in Tatty's root,** `<root>/tasks/<board>/`: a `board.json` and
  an `items` folder of markdown files, one per task. Unlike `features/`, this is
  Tatty's own content, written whenever a person changes a task. It is never the
  toolbox's: no skill reads or writes it.
- **The files are a person's too.** They can be edited by hand (in Obsidian,
  say) and Tatty keeps up. A change Tatty makes rewrites only the field or the
  section it is changing.
- **"Write it for me" needs nothing of the toolbox.** The panel can have a
  headless `claude -p` write a task's Description from its title and a rough
  line (`--tools ""`, or `Read,Glob,Grep` with `--add-dir <folder>` when the
  person lets it read the project; `--setting-sources user`, no session kept).
  The answer goes to the page, not to the file. The model is the `tasksModel`
    setting (default `claude:haiku`; the old `TATTY_TASKS_MODEL` is imported once, see
    design.md). Env: `TATTY_TASKS_BUDGET` (default 1),
  `TATTY_TASKS_BUDGET_PROJECT` (default 2) and `TATTY_TASKS_TIMEOUT`.
- **One document written for the toolbox.** **Start workflow** makes the feature
  `<root>/features/<ID>` (refused if it exists and isn't empty) and
  writes `<name> - Ticket.md` in it: the task's fields, its description and its
  other sections. The workflow plans from it; Tatty never touches it again,
  except that **Cancel workflow** moves a feature folder holding nothing but
  this ticket to `<root>/features/.deleted` (a folder with any other file is
  left alone). A person's **Archive** moves a feature folder to
  `<root>/archive`, and **Delete** removes it (the real folder, when it is a link
  into a vault) after "I understand" is typed. The task's own file names the feature (`- **Feature:**`) until
  then. Cancel also ends the sessions Tatty started for the feature, through
  the process id in Claude's own `sessions/<pid>.json` registry.

## Chats

A chat (see design.md, "Chats") is a headless Claude conversation Tatty runs on
a person's message, never on its own:

- **Only reading.** `--tools Read,Glob,Grep,Skill`, the same allowed, and
  `--permission-mode dontAsk`: no Write, Edit or Bash. So a chat can't change the
  project or a document, and can't get in the way of a workflow running in it.
  Skills run through Skill only as far as reading goes; one that needs its
  scripts says it can't run them.
- **Not one of Tatty's sessions.** `TATTY_SESSION` and `TATTY_JOIN` are stripped,
  so the mod stays out, and its events carry no tag: nothing of it reaches a
  workflow's panel or inbox.
- **The conversation is Claude Code's own**, kept in its projects folder like any
  other (`--session-id`, then `--resume`). Tatty keeps only its own record of it
  (`chats/`, below).
- **The side chat's skill is Tatty's** (`/tatty:ask`, in this plugin, with its
  `guide.md`), not the toolbox's: the toolbox is unchanged, and the skill does
  nothing useful outside Tatty, which writes the blocks it reads (what Tatty
  knows of the project, the page on screen, and the piece a side chat is about).
  A side chat panel turn may also read Tatty's root, the toolbox's plugin folders
  and the skill's own folder (`--add-dir`), so it can explain the workflow from
  the toolbox's own skills; it still only reads.
- **The intake skill is Tatty's too** (`/tatty:intake`): the box on the Engineering
  home is a chat of kind `intake`, with no tab and no feature, whose skill
  understands a typed task and ends a summary with a `tatty-task` block (see
  "Starting a task by typing" above).
- **So is the brainstorm skill** (`/tatty:brainstorm`): a Brainstorm's planning
  sessions (design mode) are chats of kind `brainstorm`, read-only like the rest.
  The skill never writes a file: its replies end with a `tatty-brainstorm` block
  (and a section's new text in a `~~~~tatty-text` fence), which Tatty applies
  through its own `app/brainstorm.py`. Nothing of the toolbox is used for it.
- **The one chat that may change files is Tatty's too** (`/tatty:mr-work`, kind
  `mrwork`): the Merge requests page's Work with Claude session on a request the
  person opened. Unlike every other chat it may edit files and run a short list of
  git commands, in the checkout that has the request's branch (checked before
  every turn); it can never push, reset, clean, rebase, amend or switch branch.
  Only `/api/mrs/work/chat` makes one (`/api/chat/new` refuses the kind), and the
  page's Push button, behind a confirm sheet, does the one plain push. Nothing of
  the toolbox is used for it.

## Models and LLM connections

Settings shows three things, all kept by the toolbox and changed only through its
scripts, on a person's click, by argv:

| Script | For |
|---|---|
| `tt-connections/scripts/llms.sh status --tsv`, `models --tsv`, `connect <tool>`, `disconnect <tool>`, `refresh [tool]` | the LLM tools (claude, copilot, codex) that are connected, and the models they offer. Only claude's can run a workflow today; the others are listed greyed out. Tatty never signs a tool in. |
| `tt-common/scripts/model-config.sh list --tsv`, `modes`, `get session` | the model and effort of each step that starts a subagent, the modes that hold them, and the `session` setting |
| `tt-common/scripts/model-config.sh set <role> <model> <effort>`, `use`, `save`, `reset`, `delete` | changing them: the Step models table, the Workflow session setting and the mode controls |
| `tt-common/scripts/model-config.sh family list --tsv`, `family set <family> <id\|->`, `family env`; `tt-connections/scripts/llms.sh versions --tsv` | the version each family name (sonnet, opus, haiku, fable) means: the Model versions table under the Step models, and the `ANTHROPIC_DEFAULT_<FAMILY>_MODEL=<id>` lines Tatty exports when it starts a session (and a headless `claude -p`) |

The Start panels offer the connected, runnable models, starting from the
`session` setting. Tatty has no built-in model list: a toolbox without `llms.sh`,
with a catalog that can't be scanned, or with one that scans to no models offers
nothing, and Settings says why; one without `model-config.sh list --tsv` shows no
step table.

**The versioned contract.** Tatty uses the model settings and provider actions
only when `tt-connections/scripts/llms.sh capabilities --tsv` prints both of these
exact tokens, one per line:

| Token | Meaning |
|---|---|
| `provider-model-config-v1` | model configuration is provider-qualified and checked against the runnable catalog |
| `provider-actions-v1` | provider status rows carry the supported-actions field |

A missing script, a failed command, a missing token or an unsupported version
(say `provider-actions-v2` alone) makes the toolbox too old: Tatty shows "update
the core plugin" and offers no model or provider feature. It never infers support
from provider status or catalog rows.

**Supported actions.** `llms.sh status --tsv` keeps its earlier columns and
appends one last field per provider: the actions it supports, comma-separated, or
`-` for none. The only IDs are `install`, `sign-in`, `connect`, `disconnect` and
`refresh`. Tatty maps each to a fixed button and toolbox verb and shows only the
ones listed, so Claude has Disconnect when its row says so; it never runs command
text taken from the metadata. A provider reported `missing` (connected, but its
CLI is gone) is not available for models or new work until the CLI is installed.

**Provider-qualified identity.** A model choice is one string,
`provider:model-id` (`claude:sonnet`), in `model-config.sh` arguments and output,
the role registry, the shipped modes and the family pins. The same id from two
providers is two choices. `set`, `use` and `args` accept a value only if the
runnable catalog has that exact row; there is no static alias fallback. The
runtime-facing `get`, `args`, `stage-note` and `family env` give Claude choices as
the bare native id and refuse any other provider. The shipped `session` role is
`claude:sonnet`.

**Migration and failure.** A saved bare value is qualified only when exactly one
catalog row matches it. One that matches none or several stays visible in `list`
as unresolved; `get`, `args` and `stage-note` fail with a message asking for a new
choice, and `save` won't copy it into a mode. `model-config.sh args` fails when
there is no runnable catalog, and every caller stops with that message rather than
launch `claude` without model flags.

**Families.** `family set <family> claude:<id>` stores the qualified pin and
`family list` shows it; `family env` prints only the bare id, and a non-Claude
value is refused. While Claude is unavailable a pin is kept and shown as
unavailable, `family set` is refused, and anything that needs `family env` (a
Start, a headless run) is blocked.

**Tatty's own choices.** The toolbox keeps only the `session` role and the step
models. Tatty keeps the rest in its settings, in the same `provider:model-id`
form, each checked against this catalog: `chatModel`, `storiesModel`,
`tasksModel`, `qaModel`, `qaPlanModel` and `docReviewModel`.

Not part of this contract: running a Codex or Copilot session. Their models are
listed, disabled, and stay that way until the toolbox can run them.

`llms.sh models --tsv` may carry a sixth column, the scope: `any` for an alias,
`session` for a specific version (Sonnet 5.5, Sonnet 4.5, ...), which `claude
--model` takes but the Agent tool behind a step does not. Tatty lists a version
under its alias in the Start panels and the Workflow session setting, and leaves
it out of the Step models table (`model-config.sh` refuses it for any role but
`session` as well). A row with five columns is `any`, so an older toolbox shows
the aliases only.

A step is run with its family name, which the Agent tool can't give a version,
and the name means whatever `ANTHROPIC_DEFAULT_<FAMILY>_MODEL` says in the
environment of the session that spawns the subagent. A session Tatty starts
doesn't inherit one from a Claude session (the terminal it opens is not a child
of one), so Claude Code falls back to an older model (Sonnet 4.5 on Bedrock).
Tatty therefore asks `model-config.sh family env` at each start and exports what
it prints in the session's launcher script, and in the environment of its
headless runs. The toolbox decides the values: a version chosen in the Model
versions table, else the newest it lists, leaving alone a variable the person's
own environment or `settings.json` already sets. A toolbox without `family`
shows no table and exports nothing.

## Branches and merging

Neither the toolbox's skills nor its scripts create a branch, commit, push or
open a request (they are told not to), and its last phase is `complete`. Both
are therefore Tatty's own, outside the workflow's records:

- Before a session starts, Tatty runs `git switch -c` (the first Start of a
  feature with no documents) or `git switch` (a later one) in the feature's
  repository. It reads the branch back through the toolbox's usual means (the
  session's repository), so nothing in the toolbox changes. It never stages,
  commits or pushes.
- After `complete`, Tatty shows a Merge step and, on Start, opens a session that
  runs its own skill `/tatty:merge` (in this plugin). That session does the
  git writes a step at a time, after asking, as the person's own Claude session.
- Tatty finds the request with `glab` or `gh` when they are installed and signed
  in, read-only; otherwise the person says it by hand.
- The feature's **Merge request** rail item (`#feature/<name>/merge-request`) opens the request on the
  Merge requests page (`#mrs/<key>`), the one page for every request: Tatty works out the request's key
  from the feature's repository and branch and records, in `<project home>/mrs/links.json`, the repository
  it is in and that the feature made it (so it is the person's own, whatever the inbox lists). It is read
  the same way as any request there: `glab api projects/<path>/merge_requests/<n>`, `.../discussions` and
  `.../changes` (GitLab), `gh pr view`, `gh api graphql` (review threads and comments) and `gh pr diff`
  (GitHub), all as argv with no shell. On a request the person opened, "Recommend action" runs a headless
  `claude -p` that may read the request's changed files (Read, Glob, Grep); ticking "Make this change" on
  comments and pressing "Make N changes" writes them to `<project home>/mrs/<key>.changes.md` and sends the
  Work with Claude session (`/tatty:mr-work`) a message to make and commit them; once the branch has that
  commit, the ticked comments' reply drafts say "Fixed in <sha>". The request's Checks tab lists its
  pipeline jobs; a job's log is read when it is opened (`glab api projects/<path>/jobs/<id>/trace`, or
  `gh api repos/<path>/actions/jobs/<id>/logs`), kept cleaned in `<project home>/mrs/<key>.jobs/<id>.log`,
  and can be sent to the Work with Claude session (on the person's own request) or asked about in Ask
  Tatty. Every write to the host (a reply, a resolve, an edit of the request's title, description, draft
  mark, labels, assignees or reviewers, running a job or a pipeline's failed jobs again) goes only from
  the confirm sheet, as for any request there. Only GitLab and GitHub are read; another host
  says so and links to the request. The toolbox is not involved.

## What Tatty keeps of its own

- `${TATTY_HOME:-${CLAUDE_CONFIG_DIR:-~/.claude}/tatty}/`:
  - `root`: Tatty's root folder, whose `features` folder Tatty lists;
  - `projects.tsv`: the projects chosen per feature (moved along by Archive and
    Restore, dropped by Delete);
  - `archived.json`: when each archived feature was archived;
  - `branches.json`: per feature, the git branch Tatty made for its workflow
    (repository, branch, the branch it was made from) and the state of its
    pull / merge request (see below);
  - `settings.json`: what the Settings page sets (including `sectionSkills`, the user's table of skills for each section);
  - `diagrams/` (in the project's home): the generated diagrams (`project.json`,
    `review-<hash>.json`, `plan-<hash>.json`), each repository's parsed C# files
    by git blob (`index-<hash>.json`), the hover summaries (`summaries.json`),
    the Project diagram's repository and folders left out (`settings.json`), and
    where boxes were dragged (`boards/`);
  - `session-models.json`: the model and effort each feature's workflow was
    started on, for its chats;
  - `sessions-cache.json`: the sessions going (and their feed) when an update
    left the server to restart, written for the restart and used once by the new
    server, which deletes it (and ignores one older than ten minutes);
  - `jira/`: the Jira sign-in (`auth.json`: the token is protected, never shown), the Jira board as last fetched (`board.json`), the tickets read
    (`issues/<KEY>.json`), which feature was started from which ticket
    (`started.tsv`) and the status each ticket was in when its feature was made
    (`begun.json`), and the person's column order, hidden columns and card places
    (`layout.json`);
  - `boards/<key>.json`: a User Stories board's or a feature's whiteboard:
    where each card sits, the view, the text fields, comments and lines on it,
    each group's colour, and which task each exported story became (never in
    the stories document);
  - `whiteboards/<name>.json`: a blank whiteboard (`.deleted/` holds the
    deleted ones);
  - `tasks-index/<key>.json`: each task board's index (each task file's size,
    time and summary), so a big board opens without reading every file;
  - `chats/<id>.json`: each chat: its kind, folder, feature, the Claude
    conversation's id, what a side chat is about, the messages and the cost
    (an intake chat also its understood `task`, and `started`: the feature it became);
  - `routes.json` (in the project's own folder): an old file is left in place and ignored;
  - in the project's own folder: `project-settings.json` (the project's section-skills
    override, `sectionSkills`, and the merge request skill, `mergeSkill`),
    `start-choices.json` (the choices made where a feature was created, kept for its
    first Start and cleared by it), `section-runs.json` (the sessions that make up
    each section's current run) and `unit-gates.json` (the work unit a person has
    moved on from);
  - `server.json` and `server.log`.
- `%LOCALAPPDATA%\Tatty\`, on Windows:
  - the launcher's build, and `boot.json`: which Tatty the launcher runs (the one
    Claude Code has installed, unless a checkout was pinned on purpose);
  - the tray app's build;
  - its WebView2 data;
  - the full panel's last size and position.
- `<root>/tasks/`: the task boards (see "Tasks").
- `<root>/documents/<name>/`: a design document (`<name>.md`), its review (`<name> - Design Review.md`, only
  `design-review.sh` writes it) and `.tt/<name> - Comments.json` (the comments on its passages, Tatty's own) and `.tt/<name> - Links.json` (the features and
  User Stories boards it was taken to). See "Design review".
- The feature's repository: on a person's click on the Commit page, `git add` and
  `git commit` of the files chosen (never a push, never `--no-verify`, no trailer added); Tatty
  reads the workflow's task results (`.tt/**/results/*.md`, "Files Modified") to say which
  changed files are the workflow's own.
- `<root>/archive/<name>/`: the features a person archived, as they were (a
  link stays a link). Tatty lists them and Restore moves one back; it doesn't
  read their documents.

None of these are the toolbox's. The toolbox's records (the event ledger, the
workflow links, a feature's stage profile, its Task Status and its plan archive)
are changed only through the toolbox's own scripts, and only on a person's click;
Tatty never edits one itself. Settings changes the model choices and LLM
connections through the toolbox's own scripts (above). Tatty writes a document
only on a person's action: a feature's document on a Save in Edit mode, the
ticket's when Start workflow makes a feature (from a Jira ticket or a task), a
User Stories document through `stories.sh`, or a Design Review document and the
design document it adds to through `design-review.sh`. The Review Suggestions
document, skips and the merge block are Tatty's own.
