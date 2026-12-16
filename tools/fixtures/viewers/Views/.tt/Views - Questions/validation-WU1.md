# Validation: WU1

- **Feature:** Views
- **For:** the engineer's checks of WU1
- **Status:** Open
- **Decided:** 1 of 2

## Q1 — After an update and its restart, the desktop Tatty is the new version's
- **Ref:** WU1 check 1
- **Context:**
  Update from Settings with the desktop Tatty open, let it restart,
  then start a long command in a joined session.
- **Take:** It should take the waiting pose within a second.
- **Options:**
  - **pass** — It works: The new pose and words show *(recommended)*
  - **fail** — It doesn't: Say what you saw *(needs a note)*
- **Decision:** pass (It works)
- **Note:** —
- **Applied:** 2026-12-15: recorded in the Task Status

## Q2 — A desktop Tatty that is already the right version is left alone
- **Ref:** WU1 check 2
- **Context:**
  Restart the server without updating; the desktop Tatty should not blink.
- **Options:**
  - **pass** — It works: Nothing restarts *(recommended)*
  - **fail** — It doesn't: Say what you saw *(needs a note)*
- **Decision:** —
- **Note:** —
- **Applied:** —
