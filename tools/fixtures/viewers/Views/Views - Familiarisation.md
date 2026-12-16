# How settings are saved: Familiarisation

- **Status:** Written 2026-10-21 · **Challenged:** not yet
- **Read at:** `main` @ `abc1234` on 2026-10-21
- **Purpose:** change
- **Focus Log:** `.tt/Views - Familiarisation/focus-log.md` (working notes; deleted when a plan built on this doc is signed off)

> This document describes the code as it is. Nothing in it is an agreed
> requirement or decision.

## The question

"How do settings get saved?", confirmed as: where a new setting has to be added so that it is kept between runs.

## In short

Settings live in one JSON file in the app's home. The loader reads it once at start and fills in defaults for anything missing. Every change goes through one save function, which writes the whole file again. A new setting needs a default, a line in the loader and nothing else.

## How it works today

1. At start, `load_settings` reads `settings.json` from the home folder (`app/settings.py:12-30`).
2. A key that is missing takes its default from `DEFAULTS` (`app/settings.py:5-10`).
3. A change from the page calls `save_settings`, which writes the whole file through a temporary file and a rename (`app/settings.py:34-52`).

## Key parts

| Part | Role | Where |
|---|---|---|
| `DEFAULTS` | the default of every setting | `app/settings.py:5` |
| `load_settings` | reads the file, fills in defaults | `app/settings.py:12` |
| `save_settings` | writes the whole file | `app/settings.py:34` |

## Rules the code imposes

- A setting with no default is dropped when the file is read: `app/settings.py:24`

## Gotchas

- The loader runs twice on resume, so a default that has a side effect runs twice: `app/settings.py:28`

## Open questions

Seeds for requirements. **Not agreed.**

- Should a setting the loader doesn't know be kept in the file or dropped? (from: the loader)
- Does a setting changed in two windows at once keep the last change? (from: saving)

## Not covered

Looked at and deliberately left out (Parked):

- Importing settings from an older version
