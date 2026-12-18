# Installing Tatty

## The installer (Windows)

`Tatty-Setup-<version>.exe`, from the repository's
[releases](https://github.com/TimLewisDev/Tims-AI-Companion/releases), installs Tatty for
the current user with no admin rights and no `/tatty install` from inside an LLM.

What it asks: nothing. It copies Tatty itself to `%LOCALAPPDATA%\Tatty\plugin` and its prebuilt
tray app and launcher to `%LOCALAPPDATA%\Tatty\prebuilt`, then runs `bootstrap.ps1` in a visible
console, which, skipping whatever is already there:

1. installs **Git for Windows**, **Python 3** and the **WebView2 runtime** with winget;
2. clones the **TT toolbox** (`github.com/TimLewisDev/Tims-AI-Toolbox`) into
   `%LOCALAPPDATA%\Tatty\toolbox` (a repeat run, or **Repair Tatty**, pulls it instead);
3. runs `tatty.sh install --pin` from the bundled plugin (the Desktop and Start menu
   shortcuts; the tray app and launcher are the prebuilt ones, so **no .NET SDK is needed**).

No LLM tool is installed or needed here. Tatty runs without one; only the agentic features
(headless runs, writing designs and tasks, chats) need one signed in. The **Hub** has a
**Connect an LLM** card for **Claude Code**, **GitHub Copilot CLI** and **Codex CLI**: Install
(winget `Anthropic.ClaudeCode`, `GitHub.Copilot`, `OpenAI.Codex`), Sign in (the tool's own login,
in a terminal window, so Tatty never sees a credential) and Connect (the toolbox's `llms.sh`).
On a first run it is step one of "Get started", next to making the first project. Sessions
load the toolbox from the clone with `--plugin-dir`, so no Claude Code plugin install is
needed; Claude Code's own plugins, if installed, are used instead.

Tatty and the toolbox update themselves from inside the app (see below).

Each step that fails is logged and the rest still run; the log is
`%LOCALAPPDATA%\Tatty\setup.log`. **Repair Tatty** (Start menu) runs it again, and
`bootstrap.ps1 -DryRun` shows what it would do. Uninstalling removes
the program, the shortcuts, Tatty's copy and the toolbox clone; Tatty's own state (the Hub's list, your
projects' folders and chats) stays.

The installer isn't code-signed, so SmartScreen may warn about it. To build it yourself:
`tools\build-installer.ps1` (needs the .NET 9 SDK and Inno Setup 6). The release workflow
(`.github/workflows/release-installer.yml`) builds and attaches it for a `v*` tag, and stops
first unless the tagged commit is on `main`.

The prebuilt exes are the ones built from this version's sources. When the .NET SDK is
present, Tatty still rebuilds from the plugin's sources (they may be newer than the
installer); with no SDK, it uses the prebuilt ones.

## Updating

Nothing to download by hand. Tatty looks for updates a little after it starts and every few
hours (Settings, **Keep Tatty and the toolbox up to date automatically**, on by default; or
**Check for updates** / **Update now** there):

- **The toolbox** (`%LOCALAPPDATA%\Tatty\toolbox`) is fetched and fast-forwarded with git.
  Claude sessions started afterwards use it.
- **Tatty** is compared with the newest GitHub release. A newer one is downloaded
  (`Tatty-Setup-<version>.exe`, checked against GitHub's sha256 of it), and run silently: it
  replaces Tatty's copy, and Tatty closes and opens again by itself, keeping the sessions going.
  In the background this waits until no session, question or job is open; **Update now** only
  waits for questions and jobs. The installer's log is `<Tatty home>\update-setup.log`.

The Start menu's **Repair Tatty** is still there if a setup step failed.

## The Hub

Tatty opens on the **Hub**, a page listing your projects. Each project is a Tatty folder
(`features`, `design`, `tasks`, `archive`) and, optionally, a default code repository.
Opening one opens a window of its own for it (its own server, `<home>\servers\<id>.json`, and
its own Tatty with a flag showing the project's number) and closes the Hub; the project is also
noted as `<home>\root`, which the toolbox's skills read. Open several and you have several
windows at once. **Projects…** in a Tatty's tray menu brings the Hub back, beside the windows
already open.
The list is `<home>\hub.json`; forgetting a project removes only its entry. The project
Tatty used before the Hub existed is listed as the first one and keeps its records where
they were; every other project keeps its session models, branches and archive records
under `<home>\projects\<id>`. `TATTY_ROOT`, or `tatty.sh boot --no-hub` or `--project`,
skip the Hub. From a shell: `tatty.sh hub list`, `hub add --name N [--root DIR]
[--repo DIR] [--open]`, `hub open <id|name>`.

## What Tatty needs

- **The TT toolbox,** installed (its `core` and `engineering` plugins), and
  updated first. Tatty shows the toolbox's workflow, so without it there's nothing
  to show. Its model settings and provider actions need a toolbox whose
  `llms.sh capabilities --tsv` lists `provider-model-config-v1` and
  `provider-actions-v1`; with an older one Tatty blocks them and says to update
  the core plugin, and offers no models. See the toolbox's own install guide.
- **Claude Code** 2.1.275 or later. Tatty's Claude Code side is a plugin with a
  hooks module (a "mod").
- **Python 3.8 or later** on the PATH. The window's server uses the standard
  library only. On Windows the Store's `python3` alias is skipped.
  `TATTY_PYTHON` names another interpreter.
- **Bash.** Git Bash on Windows, as for the toolbox.
- **On Windows, for the tray app:**
  - the WebView2 runtime, which is part of Windows 11;
  - the .NET 9 SDK, only to build the tray app from source (Tatty does it with
    `dotnet build` the first time); the installer ships prebuilt exes, which need
    no SDK.

  Without them, or anywhere other than Windows, Tatty opens in a browser tab
  instead. `TATTY_UI=browser` forces that.

## From the marketplace

Tatty declares a dependency on the toolbox's `core` plugin, from the toolbox's
own marketplace (`tims-ai-toolbox`):
- `{ "name": "core", "marketplace": "tims-ai-toolbox" }` is in the marketplace
  entry and in `plugin.json`;
- `allowCrossMarketplaceDependenciesOn` names that marketplace.

A marketplace can't name another one's source, so add the toolbox's marketplace
first (skip this if you have the toolbox):

```
/plugin marketplace add TimLewisDev/Tims-AI-Toolbox
/plugin install tatty --marketplace TimLewisDev/Tims-AI-Companion
```

Or with both marketplaces added:

```
/plugin marketplace add TimLewisDev/Tims-AI-Companion
/plugin install tatty@tims-ai-companion
```

Installing Tatty installs `core` too when it's missing. Without the toolbox's
marketplace, the install is refused with: *Dependency "core@tims-ai-toolbox"
(required by tatty@tims-ai-companion) not found. Is the "tims-ai-toolbox"
marketplace added?* The dependency has no version range, because the toolbox
doesn't tag releases. Install `engineering@tims-ai-toolbox` as well, for the
workflow skills Tatty starts.

Then `/tatty open` in a session. The first open builds the tray app into
`%LOCALAPPDATA%\Tatty\companion\<version>`, which takes about a minute.

## As a desktop app (Windows)

So that Tatty can be started like any program, with no Claude session open first:

```
/tatty install
```

(or `bash plugins/tatty/scripts/tatty.sh install`). This builds a small launcher
into `%LOCALAPPDATA%\Tatty\launcher` (about a minute, once) and makes a **Tatty**
shortcut, with Tatty's face, on the Desktop and in the Start menu. Right-click
either and choose **Pin to taskbar**.

Starting Tatty from the shortcut (or the pin) brings up, in order:
- the window server;
- the tray app, or brings it forward if it is already running.

To talk to Claude from Tatty, open a chat with the **+** at the end of the
workflow tabs (or of the side panel beside a workflow): each chat is a Claude
conversation of its own, with no terminal, that can read the project but not
change it. The server starts in Tatty's root folder, else your home folder;
`tatty.sh boot --project <dir>` chooses another.

The launcher finds the plugin each time, so updating the plugin doesn't break the
shortcut: it runs the version Claude Code has installed (from the marketplace, which
is GitHub when you installed it with `/plugin marketplace add TimLewisDev/Tims-AI-Companion`).
**Every time it starts, Tatty looks for a newer version first**, and with auto-update on
(the default) installs it and carries on from it, so the shortcut always opens the latest
release; if you are offline it starts the version you have. To run a checkout of this
repository instead, for working on Tatty itself, use `tatty.sh install --pin`: the
launcher then runs that folder (`%LOCALAPPDATA%\Tatty\boot.json` names it) and doesn't look
for updates; `tatty.sh install` without `--pin` goes back. A launcher built before this was a rule keeps starting the
version it last ran, so run `/tatty install` once after updating to rebuild it. `/tatty uninstall` removes the
shortcuts, the launcher and `boot.json`.

## Updating

Tatty updates like any Claude Code plugin: Claude Code reads the marketplace's
catalogue and installs a newer `version` of the plugin into its cache. **A release
must raise `version` in `plugins/tatty/.claude-plugin/plugin.json`** (and be
pushed to GitHub): with the same version, nothing counts as new.

Tatty can do the updating itself. Open **Settings** (the gear beside the
*connected* label in the top bar):

- **Keep Tatty and the toolbox up to date automatically** (on by default). Tatty
  looks each time it is launched (a newer one is installed before it starts; if it
  was already open, it restarts onto the new one when nothing would be cut off), the
  window's server looks 30 seconds after it starts, and every 6 hours after. For
  Tatty and each toolbox plugin installed (`core`, and the disciplines such as
  `engineering`, from the `tims-ai-toolbox` marketplace) it runs
  `claude plugin marketplace update <marketplace>` and then, for each plugin whose
  marketplace version is newer, `claude plugin update <plugin>@<marketplace>`.
- **Check for updates** looks without installing; **Update now** installs. The
  page lists each plugin with the version installed and the latest.
- The gear shows a dot when a version is waiting or has been installed.

An update is *ready*, not live, once installed. For Tatty, the running server and
tray app are the old version until Tatty is restarted (**tray → Quit Tatty**, then
start it again); the tray app is built again for the new version on that start
(about a minute), and the Desktop shortcut finds the new plugin by itself. For the
toolbox, Claude sessions started afterwards use the new version; ones already open
keep the old (`/reload-plugins` picks it up).

Tatty only has Claude Code install the toolbox's plugins; it doesn't read or change
the toolbox for this. As for Tatty, a toolbox release must raise `version` in each
changed plugin's `plugin.json`, or Claude Code sees nothing new.

A copy run from a checkout or with `--plugin-dir` has nothing to update; Settings
says so. Use `git pull`.

## From a local checkout

To use your own copy of this repo, so edits take effect without a release:

```
claude plugin marketplace add TimLewisDev/Tims-AI-Toolbox      # if not added already
claude plugin marketplace add <path to your clone>
claude plugin install tatty@tims-ai-companion
```

**This makes the folder, not GitHub, the source of Tatty's updates:** Settings then
offers whatever version that folder has checked out (a feature branch's, say), and a
release pushed to GitHub is never seen. For Tatty's own use, install from GitHub
instead (`claude plugin marketplace remove tims-ai-companion`, then
`claude plugin marketplace add TimLewisDev/Tims-AI-Companion`, then
`claude plugin install tatty@tims-ai-companion`) and use `--plugin-dir` for a checkout.

A marketplace that is a folder is read from that folder. After an edit,
`/reload-plugins` picks it up, and a server or tray-app change needs
`/tatty close` then `/tatty open`.

## Working on Tatty without installing it

Start a session with the plugin loaded from the checkout:

```
claude --plugin-dir <path to your clone>\plugins\tatty
```

From a checkout, a session that **Start** opens is given the same
`--plugin-dir`, so its mod reports back to Tatty too.

To test against a toolbox checkout instead of the installed toolbox:

```
TATTY_TOOLBOX=/path/to/Tims-AI-Toolbox bash tools/test-tatty.sh
claude plugin validate plugins/tatty
claude plugin test plugins/tatty
```

`tools/test-tatty.sh` takes about twenty minutes in one piece, most of it process
starts. It is split into sections (`--list` shows them, each with the ones it
needs), and these run part of it, or all of it side by side:

```
bash tools/test-tatty.sh --changed          # only what your changes since origin/main could affect, and why
bash tools/test-tatty.sh --only jira,chats  # these sections, and the ones they need
bash tools/test-tatty.sh --parallel 4       # everything, in 4 groups at once
bash tools/test-tatty.sh --changed --parallel -n   # show the plan and run nothing
```

Every run first does the same short base (the server and the `tatty.sh` checks).
`--changed` reads `tools/test-tatty.areas`: which sections a changed file, or a
region of `server.py` (found from its `# ---- name` comments), can affect; a file
with no rule runs everything, and a web file the suite never fetches is reported
as not exercised. `tools/test-tatty.sections` holds what a section needs besides
the shell variables and functions it uses from an earlier one (those are found by
reading the script) and about how long it takes; `--check` tests both tables
against the script. Before a release, run it with no option.

The page can be driven in headless Edge or Chrome with `tools/page-check.py` and
`tools/features-check.py`. Use `attach <port>` for the tray app's own page,
started with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=<port>`.

The tray app's windows have tests of their own, which build and run the exe and
show real windows on the desktop, so they are run on purpose rather than with the
rest:

```bash
bash tools/test-companion.sh                       # every view, in turn
python tools/window-check.py --expect compact      # what the shell makes of it now
python tools/window-check.py --all                 # with the plumbing windows too
```

`window-check.py` computes whether a window *should* be in Alt-Tab by the shell's
rule; the switcher's own list can't be read, so Alt-Tab itself, the taskbar
button's icon and restoring from that button are still checked by eye.

A rebuild needs the running companion to stop first, because it won't build over
its own locked exe: **tray → Quit Tatty**, or `tatty.sh close` and a few seconds
for it to notice.

## Models after you install

- **Defaults.** A fresh install needs no setup: Start and sessions use
  `claude:sonnet` (the toolbox's `session` setting), chats `claude:sonnet`, and
  the helpers (`storiesModel`, `tasksModel`, `qaModel`,
  `qaPlanModel`) `claude:haiku`; reviewing a design document (`docReviewModel`) uses `claude:sonnet`.
  Settings changes any of them.
- **Upgrading.** A saved bare model name is qualified (`sonnet` becomes
  `claude:sonnet`) only if exactly one model in the catalog matches; otherwise it
  stays in Settings marked unresolved until you choose again. If you set
  `TATTY_STORIES_MODEL`, `TATTY_TASKS_MODEL`, `TATTY_QA_MODEL` or
  `TATTY_QA_MODEL_PLAN`, each is imported once on a unique match, else the default
  applies; after that, change them in Settings, because the variables are no
  longer read.
- **When something is unavailable.** Tatty refuses to start the work and says why,
  and never picks another model for you: the provider is disabled in Settings,
  disconnected or `missing` its CLI; the model can't be run by Tatty yet (Codex and
  Copilot sessions are not supported); the catalog can't be scanned or went stale;
  the saved choice is unresolved; or a blank choice has no usable default. Running
  sessions are not interrupted. Fix it in Settings (connect, enable, choose a
  model, refresh) and try again.

## Settings

| Variable | What |
|---|---|
| `TATTY_HOME` | Tatty's state (default `~/.claude/tatty`): the root setting, projects, server.json (the Hub's) and servers/&lt;id&gt;.json (each project's window), settings.json (what Settings saves) |
| `TATTY_ROOT` | use this root folder instead of the setting |
| `TATTY_TOOLBOX` | a toolbox checkout to use instead of the installed toolbox |
| `TATTY_MODES` | the modes (discipline plugins) to offer, e.g. `engineering,design`, instead of the ones installed |
| `TATTY_JOIN` | `1`: this Claude session works with Tatty from the start, as after `/tatty attach` |
| `TATTY_UI` | `browser` to use a browser tab even on Windows |
| `TATTY_PYTHON` | the Python to run the server with |
| `TATTY_CLAUDE` | the claude command to run for updates and headless runs (User Stories, chats), instead of the one on the PATH (tests; a `.sh` runs in bash) |
| `TATTY_JIRA_BASE` | where Jira's REST API calls go, instead of `https://<your site>` (tests; `tools/jira-stub.py` is a stand-in for it) |
| `TATTY_CHAT_BUDGET` | US dollars a chat's turn may spend at most (default 2) |
| `TATTY_CHAT_TIMEOUT` | seconds a chat's turn may take (default 600) |
| `TATTY_UPDATE_FIRST` | seconds after the server starts before it first looks for an update (default 30) |
| `TATTY_IDLE` | seconds of no use before the server stops (default 7200) |
| `TATTY_DRYRUN` | `1`: Start reports the session it would open and opens nothing (tests) |
| `TATTY_PICKER` | a stand-in for the folder dialog (tests) |
