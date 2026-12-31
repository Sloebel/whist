# Whist

Israeli-style whist for four players. React app on GitHub Pages, with Firebase for sign-in, saved games and one function. Real friends' games live in the live project.

## Commands

- `npm start`: the app on mock data, at http://localhost:3000/whist. Needs Java 25. Sign-ins are printed at the start.
- `npm run check`: lint, types, tests and build. Run it before you finish.
- `npm test -- --run <file>`: one test file.
- `npm run test:browser`: plays a full online game in Chrome, in 15 to 25 minutes. `npm run test:browser:short` plays three rounds in about 5. Stop the app first. GitHub runs the short one on PRs that change the app, and the full one at night if `master` changed. To skip it there, put `[skip-browser-test]` in the PR title, but only when `CONTRIBUTING.md` allows it.
- First time, or after a package update: `npm ci` and `npm --prefix functions ci`.

## Testing a change

- Add unit tests for new logic, including the odd cases.
- If players can see the change, try it in a browser on mock data, and put before and after pictures in the PR.
- If it changes how a game is played or scored, run `npm run test:browser` before opening the PR, and update `browser-test/` in the same PR if the rules changed.

## Never

- Never read from or write to the live Firebase project (`whist-d4d9b`). `npm run start:real` uses it, so only the owner runs that.
- Never deploy or start the Deploy workflow. The owner does that.
- Never describe an unfixed security problem in an issue, branch, commit or PR. The repo is public.
- Never print or commit `.env`.

## Traps

- Hearts are spelled `HART` in the code and in saved games. Don't rename it.
- Database paths put `_` before a league's number: `leagueGames/_12`.
- Per-player fields end in a seat number, not a user id: `bid0` to `bid3`. Seats follow `playersOrder`, or the league's `players` if there is none.
- `rounds` starts at 0, but `round.round` and `currentRound` start at 1.
- An empty bid or result is `''`. `0` is a real bid.
- A game can have more than 13 rounds, because round 13 is replayed if it falls.
- `gameMode` is `local` when people play with real cards and only keep score, and `remote` when they play online.
- In an online game, the dealer's browser deals, picks trick winners and calculates scores.
- Scoring exists twice in `src/game/GameTab.tsx`: `handleSave` (local) and `calculateHandScore` (online). Change both.

## Read when you need it

- `docs/GAME_RULES.md`: bidding, play, scoring and league points
- `docs/DATA_MODEL.md`: what is saved where, and who writes it
- `docs/DEPLOY.md`: releases
- `CONTRIBUTING.md`: issues, branch names, commits and PRs
- `.claude/skills/whist-pr/SKILL.md`: the steps from issue to merged PR, with pictures and clips

Skip `package-lock.json` and `src/images/playCards`. They are large and rarely useful.
