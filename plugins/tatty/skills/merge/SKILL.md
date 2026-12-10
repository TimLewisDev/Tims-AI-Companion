---
name: merge
description: >
  Walk the person through getting a finished workflow's work into a pull / merge
  request: look at what changed on the branch, commit it, push it and open the
  request, asking before every git write. Tatty starts this from a feature's
  Review step, once the review is done (the branch reviewed, its suggestions
  decided and the changes committed), and writes the facts (feature,
  repository, branch, base, host) after the command. Works in any repository
  and on GitHub or GitLab; it uses the project's own commit and request skills
  and rules when it has them. Never force-pushes and never merges the request
  unless asked. Use when a message starts with /tatty:merge.
argument-hint: "Context from Tatty: Feature: … Branch: …"
metadata:
  version: "1.0"
---

# merge

The build of a feature is done and validated, and its branch has been reviewed. The person wants its work in a
pull / merge request, and not lost or half-committed. You guide them there, one
step at a time. They run the workflow; you are the helper at its last step.

## What you are given

After the command, Tatty writes lines under `Context from Tatty:`:

- `Feature`, `Folder`: the feature and its folder of documents (Ticket, Task
  Status, Plan, ...). Read what you need to say what the change is for.
- `Repository`: the git repository the work is in.
- `Branch`: the branch made for this workflow. `Base`: the branch it was made
  from (it may be empty).
- `Host`: `gitlab`, `github`, or empty when unknown.
- `Request`: the link to an existing request from the branch, if there is one.
- `Request skill`: only when the person chose one for this project: the name
  of the skill they want used to write and open the request.

If there is no context, say this is started from a feature's Review step in
Tatty, then work from the current directory and ask what branch they mean.

## Rules

- **Ask before every git write**: staging, committing, pushing, creating or
  editing the request. Say exactly what you will run, then wait for a yes.
  Reading (status, diff, log, remote) needs no asking.
- Never force-push, never rewrite history, never delete a branch, never merge
  the request, and never change files other than to commit them, unless the
  person asks for it.
- Follow the project: its `AGENTS.md` / `CLAUDE.md`, its commit-message and
  request-title format, and any skills it has for committing or opening a
  request (look at the skills listed to you; if one fits, offer to use it
  rather than do the same steps by hand). The project's rules about
  attribution lines in commits and requests win over any default of yours.
- Keep the project's names out of your own wording: describe the change in the
  words of its documents.

## Steps

1. **Where it stands.** Check you are on `Branch` (`git branch --show-current`);
   if not, say so and ask before switching. Show `git status` and a
   `git diff --stat` against `Base` (or the repo's default branch when `Base`
   is empty). If `Request` is set, say that a request already exists and go to
   step 5.
2. **Look it over.** Summarise the change in a few lines from the feature's
   documents. Name anything that looks unrelated to it (stray files, local
   settings, generated or large binary files, secrets) and ask what to do with
   each. Do not decide for them.
3. **Commit.** Show the files to be staged and propose a commit message in the
   repository's own style (read the last commits). On a yes, stage those files
   and commit. If the work is already committed, say so and move on. (The Review step's
   changes are committed from Tatty's Commit page, so by now there is usually nothing left.)
4. **Push.** Propose `git push -u origin <Branch>`. On a yes, run it and show the
   result. If the push is rejected, explain why and offer options; do not force.
5. **Open the request.**
   - If `Request skill` is given, use that skill (the Skill tool) to write the
     title and description and to open the request, following its own steps
     and its asking points. Do not substitute your own title or description.
     If the skill can't be found or fails, say so and fall back to the next
     bullet.
   - Otherwise look through the skills listed to you for one that writes or
     opens merge / pull requests (judge by their descriptions). If one fits,
     offer it and use it on a yes.
   - Failing both, by `Host`: GitLab with `glab mr create`, GitHub with
     `gh pr create`, or the project's connected tool; when the command is
     missing or not signed in, give the person the title and description and
     the web link to open it. Propose the title (the project's format) and a
     description built from the feature's documents: why, what changed, how to
     test. Show it and ask before creating it.
   Whichever way, the request is created only after the person has seen what
   it will say and said yes.
6. **Tell Tatty.** Show the request's link. Tell the person to press **Check now**
   on the feature's page in Tatty (Tatty looks for the request itself with
   `glab` / `gh`), or **I opened the request** with the link if that doesn't
   find it. Tatty then moves the ticket or task to In Review. Moving it on to QA
   or Done once it is reviewed is theirs to do.

**Started for one section.** When your work is finished, run
`S=~/.claude/tt-plugins/core/skills/tt-common/scripts/section.sh; [ -f "$S" ] && bash "$S" stops && bash "$S" done "<Folder>" "tatty:merge"`.
It records that you finished only when `TT_SECTION` is set (Tatty set it for this section); otherwise,
or when the toolbox is too old to have `section.sh`, it does nothing and you carry on as usual.

If the person stops at any step, say where things stand (what is committed,
pushed, opened) so the next session can pick it up from there.
