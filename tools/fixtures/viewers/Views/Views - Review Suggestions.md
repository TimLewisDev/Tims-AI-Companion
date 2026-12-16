# Views - Review Suggestions

- **Repository:** C:/work/demo
- **Branch:** fix/old-desktop-look
- **Base:** main
- **Reviewed:** abc1234
- **Report:** —
- **Status:** Open
- **Decided:** 1 of 2

## At a glance

| ID | Severity | Where | Summary | Decision | Result |
|----|----------|-------|---------|----------|--------|
| RS01 | major | `plugins/tatty/app/server.py:18120-18131` | The version check compares strings, so 0.35.10 counts as older than 0.35.9 | A | — |
| RS02 | minor | `plugins/tatty/app/server.py:18140` | The quit event name repeats a literal that the window also builds | — | — |

## RS01 — The version check compares strings, so 0.35.10 counts as older than 0.35.9

- **Severity:** major
- **Dimension:** correctness
- **Where:** plugins/tatty/app/server.py:18120-18131
- **Finding:**
  replace_old_companion compares the folder names as text.
  A version past .9 sorts before it, so the old exe would be kept.
- **Options:**
  - **A** — Compare as numbers: Split on dots and compare the parts as integers *(recommended)*
  - **B** — Compare the build stamp: Read the exe's build time instead of its folder name
  - **C** — Leave as is
- **Decision:** A
- **Note:** numbers it is
- **Result:** —

## RS02 — The quit event name repeats a literal that the window also builds

- **Severity:** minor
- **Dimension:** maintainability
- **Where:** plugins/tatty/app/server.py:18140
- **Finding:**
  The name is written out twice; one place should build it.
- **Options:**
  - **A** — One helper: Move the name into a function both call *(recommended)*
  - **B** — Leave as is
- **Decision:** —
- **Note:** —
- **Result:** —
