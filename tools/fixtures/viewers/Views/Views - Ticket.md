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

<!-- tatty:linked-jira ABC-7 -->

## Linked Jira ticket ABC-7

## ABC-7: The status words read wrong in the tray

- **Type:** Bug
- **Status:** To Do
- **Priority:** Medium
- **Jira:** [ABC-7](https://example.atlassian.net/browse/ABC-7)
- **Copied from Jira:** 2026-12-30 10:00

### Description

The tray's status words say *Working* while Tatty waits for an answer.

#### Acceptance criteria

- [ ] While waiting for an answer, the tray says Waiting.
- [ ] While a command runs, it says Working.
- [ ] Nothing else in the tray changes.


<!-- /tatty:linked-jira ABC-7 -->

<!-- tatty:linked-task T-0042 -->

## Linked Tasks card T-0042

## T-0042: Show the update's version on the desktop Tatty

- **Status:** Backlog
- **Priority:** Low
- **Type:** Task
- **Created:** 2026-12-01
- **Task:** T-0042 on the Tasks board "Game"
- **Copied from Tatty Tasks:** 2026-12-30 10:00

### Description

Put the version the desktop Tatty runs in its tooltip, so an old one is easy to spot.

### Acceptance criteria

- The tooltip names the version.


<!-- /tatty:linked-task T-0042 -->
