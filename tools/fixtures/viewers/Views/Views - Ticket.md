# Views: Desktop Tatty keeps the old look

- **Type:** Bug
- **Typed in:** Engineering home
- **Created:** 2026-11-12

_A test fixture for the document viewers: an invented bug. The names, line numbers and dates are made up._

## Description
After updating Tatty and letting it restart, the desktop Tatty still behaves as the old version did: it doesn't take the new "waiting" pose while a command runs, and the new status words don't appear. The page itself shows the new version.

## Acceptance criteria
- After an update and its restart, the desktop Tatty is the new version's, with no need to quit it by hand.
- A desktop Tatty that is already the right version is left alone.

## In the person's own words
> I updated and restarted but I don't see the new desktop behaviour. No waiting pose, no status words.

## Working folder
Write **Repo:** `<tatty repo>` in every document.
