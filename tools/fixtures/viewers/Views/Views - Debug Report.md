# Debug Report: desktop Tatty keeps the old behaviour after an update

- **Status:** Written 2026-11-12 · **Outcome:** Root cause found
- **Read at:** working tree @ `bb7c424` (clean), 2026-11-12
- **Debug Log:** `.tt/Views - Debug/debug-log.md` (working notes)

> This report records what was found while debugging. The fix direction is the
> engineer's intent, not a reviewed design.

## The problem
- **Symptom:** "I updated and restarted but I don't see the new desktop behaviour. No waiting pose, no status words."
- **Expected:** after the update's restart the desktop Tatty runs the new version and takes the waiting pose while a command runs · **Actual:** the page reports the new version, but the desktop Tatty behaves exactly as the old one did
- **Reproduction:** with the desktop Tatty open, update from 0.35.2 to 0.35.3 from Settings and let it restart; start a long command in a joined session. Every time.
- **Since / last good:** first seen on the 0.35.2 to 0.35.3 update; a fresh install of 0.35.3 is fine

## In short
The update restarts Tatty's server but not the desktop Tatty: the old TtCompanion.exe keeps running.
When the server moves to its new address, the old desktop Tatty simply follows it there, so nothing notices that it is out of date.
It goes on drawing with the old version's code, which has no waiting pose and no status words.
A fresh install is fine because there is no old desktop Tatty to follow the new server.

## Root cause
An update restarts the server only. `serve` starts the new server and writes its address to `server.json` (`plugins/tatty/app/server.py:18210-18236`), and the desktop Tatty already running, built from the old version, reads that file and reconnects (`FollowNewServer`, `plugins/tatty/app/companion/App.xaml.cs:412-447`). Nothing compares the running exe's version with the server's (`plugins/tatty/app/server.py:18102-18150`), so the old exe keeps drawing with the old code. It reproduces every time the desktop Tatty is open during an update (experiments 4 and 5) and goes away when the old exe is quit and the server starts the new one (experiment 6).

## What was tried
| # | What was tried | Who | Result | Points to |
|---|---|---|---|---|
| 1 | Read `/api/status` and opened Settings | engineer | 0.35.3, with the new Settings rows | H1 ruled out |
| 2 | Deleted `avatar-art.xml` and restarted Tatty | engineer | The same old behaviour | H2 ruled out |
| 3 | Watched the events ledger while a joined session ran `sleep 20` | agent | `activity` events arrived, counting one running command | H3 ruled out |
| 4 | Listed the running desktop Tatty with `Get-Process TtCompanion` and its Path column | engineer | One process, from the 0.35.2 folder | H4 supported |
| 5 | Added a log line to `FollowNewServer` printing the exe's version, then updated again | agent | The log showed 0.35.2 reconnecting to the 0.35.3 server | H4 supported |
| 6 | Quit the desktop Tatty by hand and let the server start it again | engineer | The waiting pose and the status words appeared | H4 root cause |

## What it wasn't
| Hypothesis | Why not |
|---|---|
| The update did not finish, so the server is still the old version | `/api/status` reports 0.35.3 and Settings shows the new rows (experiment 1) |
| The desktop Tatty draws an old saved look (`avatar-art.xml`) instead of the new one | Deleting the file and restarting changed nothing (experiment 2) |
| The session never sends the new activity events, so there is nothing to act out (engineer's) | The events ledger shows `activity` events counting one running command (experiment 3) |

## Evidence
- An update's restart starts a new server and writes its address to `server.json` (`plugins/tatty/app/server.py:18210-18236`)
- A running TtCompanion.exe watches `server.json` and reconnects to whatever address it finds there (`FollowNewServer`, `plugins/tatty/app/companion/App.xaml.cs:412-447`)
- Nothing at server start looks for a desktop Tatty of another version (`serve`, `plugins/tatty/app/server.py:18102-18150`)
- Each version's desktop Tatty is built into its own folder, `%LOCALAPPDATA%\Tatty\companion\<version>\bin` (`plugins/tatty/app/server.py:17988`)

## Fix direction
At serve start, find any running desktop Tatty for this home and project; if it is another version, build the new one, quit the old one and start the new one. Older ones that don't listen for the quit signal get `taskkill`.

## Open questions
- Is a desktop Tatty for another project replaced too, or only the one for this project?

## Temporary edits
Every temporary edit made while debugging has been removed:

| Path | What | Removed |
|---|---|---|
| `plugins/tatty/app/companion/App.xaml.cs` | A log line in `FollowNewServer` printing the exe's version | yes |
