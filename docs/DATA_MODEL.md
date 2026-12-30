# Data model

Everything is in the Firebase Realtime Database. The types are in `src/models`, new games start from `src/dataTemplates/gameTpl.ts`, and `mock/seed-data.js` has a complete example.

Two kinds of key:

- `_<leagueID>`: a league's number with `_` in front, such as `_12`
- `<gameKey>`: a key made by Firebase. It is different from `gameID`, the game's number in its league: 1, 2, 3…

## Overview

| Path | What it holds | Written by |
| --- | --- | --- |
| `users/<uid>` | `name`, `nickname`, `email` | The user, at sign-up |
| `leagues/lastID` | The last league number used | Whoever creates a league |
| `leagues/list/_<leagueID>` | A league | Its creator. Later whoever starts a game, and the browser that finds the winner |
| `leagueGames/_<leagueID>/<gameKey>` | The league's list of games | Whoever starts the game, then the scoring browser |
| `games/<gameKey>` | One game with all its rounds | Its players, and the claim function |
| `leagueGamesSummary/_<leagueID>/<gameKey>/players/<uid>` | League points and success rates for one game | The scoring browser |
| `cardsByGame/<gameKey>/round<n>/cardsState/<uid>` | A player's cards in an online round | The dealer deals them, then each player removes their own |
| `notifications/gameInvites` | Invitations to online games | The player who invites, and those who join |
| `featureFlags` | `CLAIM_ENABLED`, `FLUID_HIGHEST_BIDDER_FLOW` | The owner, in the Firebase console |

The **scoring browser** is the dealer's in an online game. In a local game it is the one where the results are typed in.

## League

| Field | Meaning |
| --- | --- |
| `leagueID`, `title`, `description` | |
| `players` | Four of `{ key, nickname }`. `key` is the user id |
| `active` | `true` until there is a winner |
| `winner` | `{ key, nickname }`, once the league ends |
| `isDemo` | `true` for a demo league |
| `blockedBy` | The user id of a player who is starting a game, so two people don't start one at the same time. Only that player can clear it. It's cleared when the game is saved, or when the player leaves without starting one |

## League game

| Field | Meaning |
| --- | --- |
| `gameID` | The game's number in the league |
| `gameMode` | `local` or `remote` |
| `status` | `ACTIVE` or `FINISHED` |
| `playersOrder` | The seats, if they differ from the league's `players`. Always set online |

## Game

| Field | Meaning |
| --- | --- |
| `dealer` | User id of the dealer online, `''` in a local game |
| `currentRound` | Starts at 1 |
| `totalScore0` to `totalScore3` | Totals by seat |
| `status` | `ACTIVE` or `FINISHED` |
| `tieBreakers` | `true` when the game finished with the [tie-breakers](GAME_RULES.md#when-players-have-the-same-score). Older games don't have it, and keep their results |
| `rounds` | 13 rounds, or more if round 13 falls. Round 1 is `rounds[0]` |

### Round

Fields that end in `0` to `3` belong to that seat. An empty value is `''`.

| Field | Meaning |
| --- | --- |
| `round` | Starts at 1 |
| `inputMode` | `BID`, then `WON` |
| `bid0`…, `won0`…, `score0`… | Bid, tricks and score |
| `aggregateScore0`… | Total up to this round |
| `highestBidder` | Seat |
| `trump` | `CLUB`, `DIAMOND`, `HART`, `SPADE` or `NT` |
| `segment` | The bids minus 13. Above 0 is over, below 0 is under |
| `check` | `true` when the tricks add up to 13 |
| `fell`, `factor` | See [GAME_RULES.md](GAME_RULES.md#fallen-rounds) |

Only online:

| Field | Meaning |
| --- | --- |
| `currentBidder` | Seat that bids next |
| `trumpBidding` | By seat: `{ number, trump }` or `{ passed: true }`. Removed once confirmed |
| `passedPlayers` | Seats that passed, when `FLUID_HIGHEST_BIDDER_FLOW` is off |
| `currentHand` | The trick being played, 1 to 13 |
| `handsState/<hand>` | One trick: `status`, `turnOf`, `thrownCards` and, when finished, `handWinner` |
| `claimApproved` | `{ player }`, set by the claim function |
| `claimActivated` | `true` after the player claims |
| `revealedCards/<seat>` | The cards shown after a claim |

`thrownCards` is a list of `{ player, card }` in the order they were played. A **card** is a number and a suit: `2-C` to `14-S`. 11 to 14 are jack, queen, king and ace. The suits are `C`, `D`, `H` and `S`.

## Game summary

For each player: `leagueScore`, and `{ wins, total }` for each of these. Fallen rounds don't count.

| Field | Rounds it counts |
| --- | --- |
| `successRate` | All |
| `successRateHB` | As highest bidder |
| `successRateLastBidder` | As last bidder |
| `successRateOver`, `successRateUnder` | Over and under |
| `successRateNT` | No trump |

## Invitations

- `notifications/gameInvites/<inviteKey>`: `inviteKey`, `leagueID`, `leagueTitle`, `newGameId`, `inviter`, and `joinedPlayers` with the user ids of those who joined
- `notifications/gameInvites/invitedPlayers/<uid>`: the invitations waiting for that user

The game is created when the other three have joined.

## The function

`validateClaim` (`functions/src/claim`) gets only a league, a game and a round. It reads the rest from the database, checks the claim, and saves or removes `claimApproved`.
