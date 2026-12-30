import { computePlayerGameStats, findCandidateIndices, resolveLeagueTie } from './league-stats';
import { GameWithMeta } from '../models/IGameModel';

const players = ['a', 'b', 'c', 'd'].map(key => ({ key, nickname: key }));

// [highest bidder, bids, tricks]
type Round = [number, number[], number[], object?];

let gameID = 0;

function game(scores: number[], rounds: Round[] = [], more: object = {}): GameWithMeta {
	return {
		gameKey: `game${++gameID}`,
		gameID,
		playersOrder: null,
		tieBreakers: true,
		...Object.fromEntries(scores.map((score, seat) => [`totalScore${seat}`, score])),
		rounds: rounds.map(([highestBidder, bids, won, extra]) => ({
			highestBidder,
			...Object.fromEntries(bids.map((bid, seat) => [`bid${seat}`, bid])),
			...Object.fromEntries(won.map((tricks, seat) => [`won${seat}`, tricks])),
			...extra
		})),
		...more
	} as unknown as GameWithMeta;
}

const winner = (games: GameWithMeta[], candidates = [0, 1]) => resolveLeagueTie(candidates, games, players);

describe('the league winner', () => {
	it('needs 100 points', () => {
		expect(findCandidateIndices([99, 40, 10, 5])).toEqual([]);
		expect(findCandidateIndices([100, 40, 10, 5])).toEqual([0]);
	});

	it('is decided by a tie-breaker when players share the top score', () => {
		expect(findCandidateIndices([104, 101, 104, 5])).toEqual([0, 2]);
	});

	// Players 0 and 1 are tied. Player 1 wins each time, and player 0 is better at a later step.
	it.each<[string, () => GameWithMeta[]]>([
		['1. more games won', () => [game([10, 20, 0, 0]), game([10, 20, 0, 0]), game([500, 0, 0, 0])]],
		['2. more points in all games', () => [game([10, 300, 0, 0]), game([20, 0, 0, 0], [[0, [5, 1, 1, 1], [5, 2, 3, 3]]])]],
		[
			'3. more rounds as the highest bidder, even without making them',
			() => [
				game([10, 20, 0, 0], [
					[1, [1, 5, 1, 1], [1, 4, 1, 7]],
					[1, [1, 5, 1, 1], [1, 4, 1, 7]]
				]),
				game([20, 10, 0, 0], [[0, [5, 1, 1, 1], [5, 2, 1, 5]]])
			]
		],
		[
			'4. made the bid in more rounds as the highest bidder',
			() => [
				game([10, 20, 0, 0], [
					[1, [1, 5, 1, 1], [1, 5, 1, 6]],
					[2, [1, 1, 5, 1], [1, 2, 5, 5]]
				]),
				game([20, 10, 0, 0], [[0, [5, 1, 1, 1], [4, 2, 1, 6]]])
			]
		],
		[
			'5. the better success rate',
			() => [
				game([10, 20, 0, 0], [[1, [1, 5, 1, 1], [2, 5, 1, 5]]]),
				game([20, 10, 0, 0], [[0, [5, 1, 1, 1], [5, 1, 1, 6]]])
			]
		],
		[
			"6. the higher place in the league's last game",
			() => [
				game([20, 10, 0, 0], [[1, [1, 5, 1, 1], [1, 5, 1, 6]]]),
				game([10, 20, 0, 0], [[0, [5, 1, 1, 1], [5, 1, 1, 6]]])
			]
		]
	])('%s', (_step, games) => {
		expect(winner(games())).toBe(1);
	});

	it('uses the game tie-breaker for the place in the last game', () => {
		const games = [
			game([15, 15, 100, 0], [[0, [5, 1, 1, 1], [5, 1, 1, 6]]]),
			game([15, 15, 100, 0], [[1, [1, 5, 1, 1], [1, 5, 1, 6]]])
		];

		expect(winner(games)).toBe(1);
	});

	it('leaves fallen rounds out', () => {
		const games = [
			game([10, 20, 0, 0], [
				[1, [1, 5, 1, 1], [1, 5, 1, 6]],
				[0, [9, 1, 1, 1], [8, 2, 0, 3], { fell: true }]
			]),
			game([20, 10, 0, 0], [[2, [1, 1, 5, 1], [2, 1, 5, 5]]])
		];

		expect(winner(games)).toBe(1);
	});

	it('follows the players when the seats change between games', () => {
		const playersOrder = [players[1], players[0], players[2], players[3]];
		const games = [
			game([20, 10, 0, 0], [[0, [5, 1, 1, 1], [5, 1, 1, 6]]]),
			// Player 1 sits in seat 0 here.
			game([20, 10, 0, 0], [[0, [5, 1, 1, 1], [5, 1, 1, 6]]], { playersOrder })
		];

		expect(winner(games)).toBe(1);
	});

	it('keeps the old tie-breaks when the last game finished before the new ones', () => {
		const old = { tieBreakers: false };
		// Everything counts equal in the old tie-breaks, so the first player wins, though player 1 was highest bidder more.
		const games = [game([10, 20, 0, 0], [[1, [1, 5, 1, 1], [1, 4, 1, 7]]], old), game([20, 10, 0, 0], [], old)];

		expect(winner(games)).toBe(0);
	});
});

describe('games won', () => {
	const order = [players[3], players[1], players[0], players[2]];
	const rounds: Round[] = [
		[0, [5, 1, 1, 1], [5, 2, 3, 3]],
		[2, [1, 1, 5, 1], [2, 2, 4, 5]]
	];
	const wins = (tieBreakers?: boolean) =>
		computePlayerGameStats([game([200, 50, 120, 200], rounds, { playersOrder: order, tieBreakers })], players);

	it('follows each player to their seat, and counts one winner', () => {
		expect(wins(true)).toEqual([
			{ gameWins: 0, totalGamePoints: 120, highestBidderWins: 0 },
			{ gameWins: 0, totalGamePoints: 50, highestBidderWins: 0 },
			{ gameWins: 0, totalGamePoints: 200, highestBidderWins: 0 },
			{ gameWins: 1, totalGamePoints: 200, highestBidderWins: 1 }
		]);
	});

	it('still counts for everyone with the top score in a game from before the tie-breakers', () => {
		expect(wins(undefined).map(({ gameWins }) => gameWins)).toEqual([0, 0, 1, 1]);
	});
});
