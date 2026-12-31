---
name: whist-pr
description: Takes a Whist task from issue to merged pull request - creating the issue and board card, the branch, the PR title and description with before and after pictures or clips, and the clean-up after a merge. Use it whenever you are about to create an issue, branch or PR in this repo, write or fix a PR description, add screenshots or a video to a PR, or move a board card, and whenever the owner says "open the PR", "start issue 75", "146 is merged" or "what is next".
---

# Whist pull requests

The rules are in `AGENTS.md` and `CONTRIBUTING.md`. This is the order to do things in, and what has gone wrong before.

The owner reviews, merges and deploys. Never merge a PR, turn on auto-merge, or start the Deploy workflow. If the owner asked for only one of the steps below, do that one and stop.

In Git Bash, `gh` may be missing from the path: `export PATH="$PATH:/c/Program Files/GitHub CLI"`.

## 1. Start

1. Look for an existing issue. If there is none, create it: what is wrong or wanted, and how we know it is done. An unfixed security problem never goes in an issue, because the repo is public.
2. `node .claude/skills/whist-pr/scripts/board.mjs move <issue> "In progress"`. This also adds the issue to the board if it isn't there.
3. `git fetch`, then branch from `origin/master`. Use a separate worktree if the main folder has other work in it. Other sessions have worktrees too: read them if you need to, but don't change them.

## 2. Test

- Follow "Testing a change" in `AGENTS.md`.
- **Read the test's own result.** `npm run test:browser > log; grep ... log` ends with the exit code of `grep`. Look for `1 passed`, and for the number of rounds played. A full game was once reported as passed when it had never started.
- For a bug, check that the new test fails on the old code.
- If the mock app's ports are in use, another session is probably testing. Don't stop it. See "Ports in use" in [references/pictures.md](references/pictures.md).

## 3. Pictures and clips

| Change | What to add |
| --- | --- |
| A bug players can see | A clip of the bug on the old code, and the same steps on the fixed code. Pictures are enough if nothing moves |
| Look or layout | Before and after pictures, in both themes, on a normal and a small phone (390 × 844 and 375 × 548) |
| An animation, or a flow of steps | A before and an after clip |
| Rules, packages, tests, docs | Nothing, unless something on screen changes |

- "Before" is `origin/master`, "after" is the branch, and both show the same steps and data.
- Use mock data only, and show only what this PR changes.
- Look at every picture and clip before uploading it. One "after" clip showed the bug it was meant to show fixed.
- If you drew something because it can't be captured, such as a phone's own screen, say so under it.

How to take them: [references/pictures.md](references/pictures.md).

## 4. Description

Write for the owner, in plain words. Leave out a part that has nothing to say.

```markdown
<What changes for players, in one or two sentences.>

| Before | After |
|---|---|
| ![Before: what it shows](./before.png) | ![After: what it shows](./after.png) |

**Why it happened:** <bugs only: the cause, and when players run into it>

**What changed**
- <the main changes, not a list of files>

**Tested**
- <what was run, with real numbers>

**Not tested:** <what a reader could wrongly assume was tested>

**After the deploy:** <only if someone has to do something>

Closes #<issue>
```

Clips don't fit in a table. Put each on its own line, with an empty line around it: `**Before**`, then `![before](./before.mp4)`.

Write only what happened. If a test is still running, say so, and update the description when it ends.

## 5. Open

1. Run `npm run check`.
2. Push, then create the PR. `--attach` uploads the files, so don't commit them. Paths in the description are relative to the description file:

       gh pr create --base master --title "<type>(<scope>): <what it does>" --body-file pr.md --attach ./before.png --attach ./after.png

   `gh pr edit <pr> --body-file pr.md --attach ...` does the same for an open PR.
3. Read the description back with `gh pr view <pr> --json body`. Every `./file` must have become a `github.com/user-attachments` link. If you can, open the page and look.
4. `board.mjs move <issue> "In review"`.
5. Tell the owner what to wait for before merging. A full game that was started by hand is not in the PR's list of checks, so link to it.

When a commit makes the description wrong, update it. The same goes for the issue, if a decision in it changed.

## 6. After "it's merged"

1. Check it: `gh pr view <pr> --json state`, and that the issue is closed.
2. `board.mjs move <issue> Done`.
3. Remove your own worktree and local branch. Look for uncommitted files first.
4. `board.mjs status` shows the board, the open PRs, and what isn't live yet.
5. If the merge caused conflicts in a PR of this session, update it, and run its tests again. Leave another session's PR to that session.
6. Tell the owner what is next: whether to deploy, whether that includes the function, and which PR to merge after it. Suggest a deploy before merging something large, so a problem is easier to trace.
