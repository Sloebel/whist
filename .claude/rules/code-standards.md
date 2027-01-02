---
paths:
  - "src/**/*.{ts,tsx}"
  - "functions/src/**/*.ts"
  - "browser-test/**"
---

# Code

- New game logic (rules, scores, tricks, bots) goes in plain functions, without React or Firebase, with unit tests. `src/utils/tie-breakers.ts` is an example.
- Don't add a third copy of the scoring. See "Traps" in `AGENTS.md`.
- New components are functions with hooks. Don't rewrite an old class component on the way to something else.
- Keep files small enough to read at once. `GamePad.tsx` and `GameTab.tsx` are already too large, so put new parts next to them.
- Add a package only if it saves more than it costs. Say in the PR what it adds to the size of the app.
- Comments say why, not what.
