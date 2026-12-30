# Working on Whist

One task → one issue → one branch → one pull request → one commit on `master`.

## Tasks

- Every task is a GitHub issue, tracked on the project board: **Backlog → Next → In progress → In review → Done**.
- Keep one task in progress at a time.
- An issue says what is wrong or wanted, and how we know it is done.
- This repo is public. Never describe an unfixed security problem in an issue, branch name, commit or PR. Track it as a draft item on the private board.

## Branches

`<type>/<issue>-<short-description>`, lowercase, words joined with hyphens:

    feat/72-reset-password
    fix/75-tied-league-points
    chore/71-mock-data-mode

Leave the number out if there is no issue. Always branch from an up-to-date `master`, and never commit to `master` directly.

## Commit messages and PR titles

Because we squash, **the PR title becomes the commit on `master`**. It follows [Conventional Commits](https://www.conventionalcommits.org/):

    <type>(<optional scope>): <what the change does>

- Start with a verb in the imperative: "add", not "added" or "adding".
- Aim for 60 characters or fewer, with no full stop. GitHub adds ` (#PR)` at the end.
- Explain why in the PR description if it isn't obvious.

| Type | Use it for |
| --- | --- |
| `feat` | Something new for players |
| `fix` | A bug fix |
| `refactor` | Code restructured, same behaviour |
| `test` | Tests only |
| `docs` | Documentation only |
| `chore` | Tooling, dependencies, config |

Scopes: `game`, `league`, `stats`, `auth`, `functions`, `db`.

| Instead of | Write |
| --- | --- |
| `fixing regression issue` | `fix(game): restore bids after a claim` |
| `pass button` | `feat(game): add pass button to bidding` |
| `node 22 upgrade` | `chore: upgrade to Node 22` |

Commits inside a branch can be informal, since the squash replaces them.

## Pull requests

1. Keep it to one task. If the title needs "and", consider splitting it.
2. Run `npm run check`: lint, types, tests and build. GitHub runs the same command on every pull request.
3. In the description, say what changed, how it was tested, and `Closes #<issue>`.
4. Once approved, choose **Squash and merge**, then delete the branch.
5. Update your copy:

       git checkout master
       git pull --ff-only
       git branch -D <branch>

   `-D` is needed because git can't tell that a squashed branch was merged. Check that the PR is merged first.

### The browser test

If a pull request changes the app, the function, the mock data or the packages, GitHub also plays a short game in Chrome. This takes about 5 minutes, and isn't required for merging. A full game is played at night if `master` changed. The run's page has the report, with pictures, under **Artifacts**. See [browser-test/README.md](browser-test/README.md).

**To skip it,** put `[skip-browser-test]` at the end of the PR title:

    test(stats): cover an empty league [skip-browser-test]

- Skip it only when the change can't affect how a game is played or shown, such as code comments, unit tests or the statistics page. Say why in the description.
- Don't skip it for package updates, or because it fails.
- The title is read when the PR is opened and at each push. After changing the title, push again for it to count.
- `npm run check` still runs.
- Remove `[skip-browser-test]` from the commit title when you squash and merge.

## Releases

See [docs/DEPLOY.md](docs/DEPLOY.md).
