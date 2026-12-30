import { getGameWinners, rankSeats } from './tie-breakers';
import { IRoundData } from '../models/IGameModel';

const TIED = { totalScore0: 100, totalScore1: 100, totalScore2: 0, totalScore3: -50 };

// [highest bidder, bids, tricks]
type Round = [number, number[], number[], object?];

const toRounds = (rounds: Round[]) =>
	rounds.map(([highestBidder, bids, won, more]) => ({
		highestBidder,
		...Object.fromEntries(bids.map((bid, seat) => [`bid${seat}`, bid])),
		...Object.fromEntries(won.map((tricks, seat) => [`won${seat}`, tricks])),
		...more
	})) as unknown as IRoundData[];

const rank = (rounds: Round[], scores = TIED) => rankSeats({ ...scores, rounds: toRounds(rounds), tieBreakers: true });

describe('the game tie-breaker', () => {
	// Seats 0 and 1 have the same score. Seat 1 wins each time, and seat 0 is better at a later step.
	it.each<[string, Round[]]>([
		[
			'1. more rounds as the highest bidder, even without making them',
			[
				[1, [2, 5, 1, 1], [2, 4, 1, 6]],
				[1, [2, 5, 1, 1], [2, 4, 1, 6]],
				[0, [7, 0, 1, 1], [7, 1, 1, 4]]
			]
		],
		[
			'2. made the bid in more rounds as the highest bidder',
			[
				[1, [2, 5, 1, 1], [2, 5, 1, 5]],
				[0, [8, 2, 1, 1], [7, 1, 1, 4]]
			]
		],
		[
			'3. the highest single bid, even without making it',
			[
				[1, [6, 5, 0, 1], [6, 5, 0, 2]],
				[0, [5, 7, 0, 2], [5, 6, 0, 2]]
			]
		],
		[
			'4. the highest single bid that they made',
			[
				[1, [4, 6, 1, 1], [4, 6, 1, 2]],
				[0, [5, 2, 1, 1], [5, 6, 1, 1]],
				[2, [6, 2, 5, 1], [5, 1, 5, 2]]
			]
		],
		[
			'5. made more bids',
			[
				[1, [1, 5, 2, 2], [2, 5, 3, 3]],
				[0, [5, 1, 2, 2], [5, 1, 3, 4]]
			]
		],
		[
			'6. the highest bidder in the last round that counted',
			[
				[0, [5, 1, 1, 1], [5, 1, 1, 6]],
				[1, [1, 5, 1, 1], [1, 5, 1, 6]],
				[2, [5, 5, 5, 5], [4, 4, 4, 1], { fell: true }]
			]
		]
	])('%s', (_step, rounds) => {
		expect(rank(rounds).slice(0, 2)).toEqual([1, 0]);
	});

	it.each([
		[2, 3],
		[0, 1]
	])('6. goes to the first in the order of play after seat %i, when neither was the last highest bidder', (last, winner) => {
		const scores = { totalScore0: 0, totalScore1: 100, totalScore2: 0, totalScore3: 100 };

		expect(rank([[last, [5, 2, 5, 2], [5, 2, 5, 2]]], scores)[0]).toBe(winner);
	});

	it('leaves fallen rounds out of every step', () => {
		expect(
			rank([
				[1, [2, 5, 1, 1], [2, 5, 1, 5]],
				[0, [9, 1, 1, 1], [8, 2, 0, 3], { fell: true }],
				[0, [9, 1, 1, 1], [8, 2, 0, 3], { fell: true }]
			]).slice(0, 2)
		).toEqual([1, 0]);
	});

	it('settles ties for the other places too', () => {
		const scores = { totalScore0: 0, totalScore1: 50, totalScore2: 0, totalScore3: 50 };

		expect(
			rank(
				[
					[3, [1, 1, 1, 5], [1, 1, 1, 5]],
					[2, [1, 1, 5, 1], [1, 1, 5, 1]]
				],
				scores
			)
		).toEqual([3, 1, 2, 0]);
	});

	it('only decides between equal scores', () => {
		expect(rank([[3, [0, 0, 0, 9], [1, 1, 2, 9]]], { ...TIED, totalScore1: 101 })).toEqual([1, 0, 2, 3]);
	});

	it('always finds one winner', () => {
		const same = { totalScore0: 0, totalScore1: 0, totalScore2: 0, totalScore3: 0 };

		for (const last of [0, 1, 2, 3]) {
			const rounds = toRounds([[last, [1, 1, 1, 1], [1, 1, 1, 1]]]);
			expect(getGameWinners({ ...same, rounds, tieBreakers: true })).toEqual([last]);
		}
		expect(getGameWinners({ ...same, rounds: [], tieBreakers: true })).toHaveLength(1);
	});
});

describe('a game that finished before the tie-breakers', () => {
	const game = { ...TIED, rounds: toRounds([[1, [1, 5, 1, 1], [1, 5, 1, 6]]]) };

	it('keeps the places by seat', () => {
		expect(rankSeats(game)).toEqual([0, 1, 2, 3]);
	});

	it('counts as won by everyone with the top score', () => {
		expect(getGameWinners(game)).toEqual([0, 1]);
		expect(getGameWinners({ ...game, tieBreakers: true })).toEqual([1]);
	});
});
