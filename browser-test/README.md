# Browser test

Plays online games in Chrome on mock data, with four signed-in players, through the real screens. It uses [Playwright](https://playwright.dev).

| Command | What it plays | Time |
| --- | --- | --- |
| `npm run test:browser:short` | Three rounds with fixed cards | About 5 minutes |
| `npm run test:browser` | A full game with random cards | 15 to 25 minutes |

Each one starts the mock app, plays, and stops everything it started. They need Google Chrome and the same Java as `npm start`. Stop the app first if it is running.

**It fails if:**

- the cards dealt, trick winners, scores, factors, totals or league points are wrong
- a player can play out of turn, not follow suit, or make the bids add up to 13
- a button can't be clicked with a mouse, for example because something covers it
- a thrown card doesn't move, or the four players see different score tables
- the game stops, a page crashes, the database refuses a write, or a page contacts anything but this computer

The expected results come from `rules.mjs`, which is written separately from the app's own code on purpose.

**See what happened:** `npx playwright show-report browser-test/report` opens the report, with pictures of the table. If the test failed, it also has every player's screen and a recording of each step.

**The short game** plays round 1 and rounds 13 and 14. The rounds between them are filled in, straight into the mock database. `short-game.json` has the cards and those results. They were picked so that rounds 1 and 13 fall, a player can't make the bids add up to 13, two rounds end with a claim, and two players tie for first. The test fails if any of these but the tie stops happening, for example after a change to how the players bid.

**Play the same cards again:** every report has a `cards.json` with the cards of each round. Save it, and give its path to the full game:

    $env:CARDS = 'cards.json'; npm run test:browser; $env:CARDS = ''

**On GitHub:** the "Browser test" workflow plays the short game on pull requests that change the app, the function, the mock data or the packages. The "Nightly browser test" workflow plays the full game at night, if `master` changed since the last nightly run. To play the full game on any branch, open Actions > Browser test > Run workflow and choose the branch. To see the report, open the run, download `browser-test-report` under **Artifacts**, unzip it and open `index.html`. It is kept for 14 days. To skip the test, see [CONTRIBUTING.md](../CONTRIBUTING.md#the-browser-test).

**Not covered:** Reset Bids, a player disconnecting, and phone-sized screens. The break after round 7 and rounds without a trump are only in the full game.

| File | What it does |
| --- | --- |
| `playwright.config.mjs` | Playwright's settings, and how to start the mock app |
| `game.spec.mjs` | Plays the game and checks it |
| `rules.mjs` | Works out the expected results, and what the players bid and play |
| `short-game.json` | The cards and results of the short game |
