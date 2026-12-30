# Game rules

How the app plays and scores today. If this and the code disagree, the code is what players get.

## A game

- Four players, 13 rounds. Each round has 13 tricks.
- **Local** games use real cards. The app only keeps score.
- **Online** games deal and play in the app. The player who starts the game is the dealer, and seats are shuffled.
- After round 7 the app suggests a break.

## Bidding

Suits rank clubs, diamonds, hearts, spades, no trump.

1. **Opening bid:** at least 5. It sets the trump, and that player becomes the highest bidder.
2. **The others** bid in turn, starting from the next seat. Any number is allowed, including 0.
3. **The last bidder** can't make the four bids add up to 13.

When the bids add up to more than 13 the round is **over**. When they add up to less it is **under**.

**Online, before the opening bid,** players compete for the trump. Each can bid a number and a trump, change it, or pass, in any order. A larger number wins, and the higher suit wins between equal numbers. When three have passed, the remaining player confirms, and that becomes the opening bid. This is behind the `FLUID_HIGHEST_BIDDER_FLOW` flag. Without it, the first player to bid 5 or more is the highest bidder.

**In a local game:**

- If a later player bids 5 or more, the app asks if they are now the highest bidder. Saying yes clears the other bids.
- In round 13 bids can be typed in any order. The first bid of 5 or more leads, and a larger one takes over.

## Play

- The highest bidder leads the first trick. The winner of a trick leads the next.
- Players must follow the suit that was led if they can.
- The highest trump wins. Without a trump, the highest card of the suit that was led wins.

**Claim (online):** after tricks 8 to 11, the app checks if the player who won the last trick is certain to win all the rest. If so, they can claim them, and everyone shows their cards. This is behind the `CLAIM_ENABLED` flag.

## Round score

| Bid | Result | Score |
| --- | --- | --- |
| 1 or more | Exact | tricks × tricks + 10 |
| 1 or more | Missed | −10 for each trick above or below |
| 0 | Exact | 50 if the round is under, 25 if over |
| 0 | Missed | −50 if under, −25 if over, plus 10 for each trick after the first |

For example, a bid of 5 that takes 5 scores 35. A bid of 0 that takes 3 in an over round scores −25 + 20 = −5.

The score is then multiplied by the round's factor, which is normally 1.

## Fallen rounds

A round **falls** when all four players miss their bid. It doesn't count towards the game.

- **Rounds 1 to 11:** the next round's factor is double this round's factor. Two in a row make it 4.
- **Round 12:** doesn't double round 13. If round 12 already had a higher factor, round 13 gets the same one.
- **Round 13:** is replayed as an extra round with the same factor, until a round stands.

Right after a round falls, the totals on screen still include it. The next round corrects them.

## League points

At the end of a game, players get 10, 7, 3 and 1 points by place. Then:

| Final score | Change |
| --- | --- |
| Above 300 | +3 |
| Divides by 100, including 0 | +1 |
| Below 0 | −1 |
| Below −100 | −3 more |

### When players have the same score

Every tie is settled, not only the one for first place. These decide, in order. Fallen rounds don't count.

1. Highest bidder in more rounds, whether or not they made the bid.
2. Made their bid in more rounds as the highest bidder.
3. The highest single bid in the game, whether or not they made it.
4. The highest single bid that they made.
5. The better success rate: the share of rounds where they made their bid.
6. The highest bidder in the last round that counted. If that is neither player, the one who comes first after the highest bidder in the order of play.

## League winner

The league ends when a player has 100 points or more after a game. The player with the most points wins. If they are tied, these decide, in order:

1. Games won. Each game has one winner, as above.
2. Total points in all the league's games.
3. Highest bidder in more rounds, whether or not they made the bid.
4. Made their bid exactly in more rounds as the highest bidder.
5. The better success rate in the league.
6. The higher place in the league's last game.

Fallen rounds don't count here either.

**Older games** finished before these tie-breakers and keep their results. They don't have `tieBreakers` in the database. In those, the earlier seat got the better place, and everyone who shared the top score won the game.
