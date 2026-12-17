---
name: iteration-merge
description: >
  Bring an iteration's branch into its feature's branch when Tatty's Bring step
  clashed: merge it in the feature's own checkout, resolve the conflicts with the
  person, check the result and commit the merge. An iteration is a bug or task
  raised on a feature and built on a branch of its own, from the feature's. Never
  pushes, switches branch, rebases, resets or touches the host. Tatty starts this
  from the iteration's "Bring into <feature>" step and writes the facts (the
  feature, the iteration, the folder, both branches, the files that clashed)
  after the command. Use when a message starts with /tatty:iteration-merge.
argument-hint: "Context from Tatty: …"
metadata:
  version: "1.0"
---

# iteration-merge

An iteration of a feature was built on a branch of its own, made from the
feature's branch, and is done. Tatty tried to merge it into the feature's branch
and the merge clashed, so Tatty stopped it and undid it: nothing was merged. Your
job is to do that merge with the person, here, in the feature's own checkout.

## What you are given

The command is followed by plain lines from Tatty:

- `Feature:` the feature's name and `Iteration:` the iteration's.
- `Folder:` the iteration's documents (its Ticket says what it was for; its
  Lite Brief or Tech Plan says what it changed).
- `Repository:` the folder this session started in: the feature's checkout.
- `Into:` the feature's branch, which that checkout is on, and `From:` the
  iteration's branch.
- `Clashed:` the files that clashed when Tatty tried.

If those lines are missing, say this is started from an iteration's Bring step in
Tatty, and stop.

## What you must not do

- **Never push**, and never open or change a merge request: the feature's own
  Merge step does that, after its Review.
- **Never switch branch**, create or delete one, reset, clean, rebase, amend or
  cherry-pick. The merge goes into the branch the checkout is on.
- **Never stage or commit what isn't part of this merge**: `git add` the files
  you resolved, by name, not `-A` or `.`.
- No planning IDs, iteration names or "per review" notes in code or comments.

## How to work

1. **Look first.** `git status`, `git branch --show-current` and
   `git log --oneline -5`. You must be on the `Into:` branch with nothing
   uncommitted. If not, stop and say what you found: Tatty checks this, so
   something changed since.
2. **Read what each side was for.** The iteration's Ticket and brief (in
   `Folder:`) say what it changed; `git log --oneline <Into>..<From>` and
   `git log --oneline <From>..<Into>` show what each branch did since they
   parted.
3. **Merge.** `git merge --no-ff <From>`. It stops on the clashing files.
4. **Resolve.** For each conflicted file, read both sides and the code around
   them, and say in a line what each side was doing before you choose. Keep both
   intents where they can stand together. When they truly clash, or you can't
   tell which is right, **ask the person** instead of picking. Remove every
   conflict marker, then `git add <file>` for each file resolved.
5. **Check.** Search the files you touched for leftover `<<<<<<<`, `=======` and
   `>>>>>>>`. Run the repository's own checks that you can run here, and say
   plainly what you could not run (a Unity compile, say) so the person knows to
   check it.
6. **Commit** once the person has seen what you resolved, with git's own merge
   message (`git commit --no-edit`) unless they ask for other words. Never skip
   the repository's hooks.
7. **Finish** by saying what was merged and resolved, and that Tatty's Bring step
   now shows the iteration brought in (it looks at the branches again). If the
   person wants to stop instead, `git merge --abort` puts the checkout back as it
   was, and say so.
