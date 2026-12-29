# Browser test

Plays a whole online game in Chrome on mock data, with four signed-in players, through the real screens. It uses [Playwright](https://playwright.dev).

    npm run test:browser

It starts the mock app, plays, and stops everything it started. It takes 15 to 25 minutes, and needs Google Chrome and the same Java as `npm start`. Stop the app first if it is running.

**It fails if:**

- the cards dealt, trick winners, scores, factors, totals or league points are wrong
- a player can play out of turn, not follow suit, or make the bids add up to 13
- a button can't be clicked with a mouse, for example because something covers it
- a thrown card doesn't move, or the four players see different score tables
- the game stops, a page crashes, the database refuses a write, or a page contacts anything but this computer

The expected results come from `rules.mjs`, which is written separately from the app's own code on purpose.

**See what happened:** `npx playwright show-report browser-test/report` opens the report, with pictures of the table. If the test failed, it also has every player's screen and a recording of each step.

**On GitHub:** the "Browser test" workflow runs it on pull requests that change the app, the function, the mock data or the packages. After it is on `master`, it can also be started from Actions > Browser test > Run workflow. To see the report, open the run, download `browser-test-report` under **Artifacts**, unzip it and open `index.html`. It is kept for 14 days. To skip the test, see [CONTRIBUTING.md](../CONTRIBUTING.md#the-browser-test).

**Not covered:** Reset Bids, a player disconnecting, and phone-sized screens. Cards are random, so a round 13 that falls is played only when it happens.

| File | What it does |
| --- | --- |
| `playwright.config.mjs` | Playwright's settings, and how to start the mock app |
| `game.spec.mjs` | Plays the game and checks it |
| `rules.mjs` | Works out the expected results and what the players bid |
