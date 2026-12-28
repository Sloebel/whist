# Browser test

Plays a whole online game in Chrome on mock data, with four signed-in players, through the real screens.

    npm run test:browser

It starts the mock app, plays, and stops everything it started. It takes 10 to 15 minutes, and needs Google Chrome and the same Java as `npm start`. If Chrome is in an unusual place, set `CHROME_PATH`.

**It fails if:**

- the cards dealt, trick winners, scores, factors, totals or league points are wrong
- a player can play out of turn, not follow suit, or make the bids add up to 13
- a thrown card doesn't move, or the four players see different score tables
- the game stops, a page crashes, the database refuses a write, or a page contacts anything but this computer

The expected results come from `rules.mjs`, which is written separately from the app's own code on purpose.

Screenshots go to `browser-test/results`. If the game stops, they show every player's screen, and `stuck-game.json` has the saved round.

**Not covered:** Reset Bids, a player disconnecting, and phone-sized screens. Cards are random, so a round 13 that falls is played only when it happens.

| File | What it does |
| --- | --- |
| `run.mjs` | Starts and stops the mock app around the test |
| `play.mjs` | Plays the game and checks it |
| `browser.mjs` | Controls Chrome |
| `rules.mjs` | Works out the expected results and what the players bid |
