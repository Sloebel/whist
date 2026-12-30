import { computePlayerGameStats, findCandidateIndices, resolveTiebreaker } from './league-stats';
import { GameWithMeta } from '../models/IGameModel';

const players = ['a', 'b', 'c', 'd'].map(key => ({ key, nickname: key }));
const stats = (gameWins: number, totalGamePoints: number, highestBidderWins: number) => ({
	gameWins,
	totalGamePoints,
	highestBidderWins
});

describe('the league winner', () => {
	it('needs 100 points', () => {
		expect(findCandidateIndices([99, 40, 10, 5])).toEqual([]);
		expect(findCandidateIndices([100, 40, 10, 5])).toEqual([0]);
	});

	it('is decided by a tiebreak when players share the top score', () => {
		expect(findCandidateIndices([104, 101, 104, 5])).toEqual([0, 2]);
	});

	it.each([
		['game wins', [stats(3, 0, 0), stats(4, 0, 0)]],
		['total points, when game wins are equal', [stats(4, 500, 9), stats(4, 510, 0)]],
		['successful highest bids, when points are equal too', [stats(4, 500, 2), stats(4, 500, 3)]]
	])('goes to the player with more %s', (_name, tied) => {
		expect(resolveTiebreaker([0, 1], tied)).toBe(1);
	});

	it('is the first seat when everything is equal', () => {
		expect(resolveTiebreaker([1, 3], players.map(() => stats(4, 500, 3)))).toBe(1);
	});
});

it('follows each player to their seat in the game', () => {
	const game = {
		playersOrder: [players[3], players[1], players[0], players[2]],
		rounds: [
			{ highestBidder: 0, bid0: 5, won0: 5 },
			{ highestBidder: 2, bid2: 5, won2: 4 }
		],
		...{ totalScore0: 200, totalScore1: 50, totalScore2: 120, totalScore3: 200 }
	} as unknown as GameWithMeta;

	// Seats 0 and 3 share the top score, so both count as a game win.
	expect(computePlayerGameStats([game], players)).toEqual([
		stats(0, 120, 0),
		stats(0, 50, 0),
		stats(1, 200, 0),
		stats(1, 200, 1)
	]);
});
