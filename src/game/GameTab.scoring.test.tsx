import React from 'react';
import { act, render } from '@testing-library/react';
import GameTab from './GameTab';
import gameDataTpl from '../dataTemplates/gameTpl';
import { FakeDatabase } from '../test-utils/fake-database';
import { GameMode, IRoundData } from '../models/IGameModel';

// Describes how the app scores today, including results that look accidental.
// Scoring exists twice: `handleSave` for local games and `calculateHandScore` for online games.
// Every test runs on both, so they have to agree.

const mockDatabase = new FakeDatabase();
const mockView: { props?: any } = {};

vi.mock('../firebase', () => ({
	fire: { auth: () => ({ currentUser: { uid: 'ace' } }), database: () => ({ ref: mockDatabase.ref }) }
}));
vi.mock('./GameMobileView', () => ({
	default: (props: object) => {
		mockView.props = props;
		return null;
	}
}));
vi.mock('./MidGameBreakModal/MidGameBreakModal', () => ({ default: () => null }));

const SEATS = [0, 1, 2, 3];
const PLAYERS = ['ace', 'bluff', 'clover', 'dealer'].map(key => ({ key, nickname: key }));

interface Play {
	bids: number[];
	won: number[];
	highestBidder?: number;
	trump?: string;
}

const forSeats = (name: string, values: unknown[]) =>
	Object.fromEntries(values.map((value, seat) => [`${name}${seat}`, value]));

const getRound = (round: number): IRoundData => mockDatabase.get(`games/game1/rounds/${round - 1}`);
const valuesOf = (round: number, name: string) => SEATS.map(seat => getRound(round)[`${name}${seat}`]);
const roundsCount = () => Object.keys(mockDatabase.get('games/game1/rounds')).length;
const totals = () => SEATS.map(seat => mockDatabase.get(`games/game1/totalScore${seat}`));
const summaryOf = (player: string) => mockDatabase.get(`leagueGamesSummary/_1/game1/players/${player}`);
const leaguePoints = () => PLAYERS.map(({ key }) => summaryOf(key).leagueScore);

function startGame(gameMode: GameMode, otherGames: { [key: string]: number[] } = {}) {
	const { gameData, gameSummary } = gameDataTpl(PLAYERS, gameMode);
	const leagueGames: any = { game1: { gameID: 1, gameMode, status: 'ACTIVE' } };
	const summaries: any = { game1: gameSummary };

	Object.entries(otherGames).forEach(([key, points], i) => {
		leagueGames[key] = { gameID: i + 2, gameMode, status: 'FINISHED' };
		summaries[key] = {
			players: Object.fromEntries(PLAYERS.map((player, seat) => [player.key, { leagueScore: points[seat] }]))
		};
	});

	mockDatabase.reset({
		games: { game1: { ...gameData, dealer: 'ace' } },
		leagueGames: { _1: leagueGames },
		leagueGamesSummary: { _1: summaries },
		leagues: { list: { _1: { leagueID: 1, active: true, players: PLAYERS } } }
	});

	const props: any = { players: PLAYERS, loaderStateCb: () => undefined, match: { params: { leagueID: '1', gameID: '1' } } };
	render(<GameTab {...props} />);
}

async function playRound(gameMode: GameMode, round: number, { bids, won, highestBidder = 0, trump = 'SPADE' }: Play) {
	const segment = bids.reduce((a, b) => a + b) - 13;
	const bidding = { ...forSeats('bid', bids), highestBidder, trump };

	if (gameMode === 'local') {
		// Someone types in the bids, then each player's tricks.
		act(() => mockView.props.handleSave({ round, ...bidding }, 3));
		SEATS.forEach(seat => act(() => mockView.props.handleSave({ round, inputMode: 'WON', [`won${seat}`]: won[seat] }, seat)));
	} else {
		// The dealer's browser scores the round when the 13th trick is finished.
		const finished = {
			...bidding,
			...forSeats('won', won),
			segment,
			inputMode: 'WON',
			currentHand: 13,
			handsState: { 13: { status: 'FINISHED', handWinner: 0 } }
		};
		const changes = Object.entries(finished).map(([name, value]) => [`rounds/${round - 1}/${name}`, value]);

		await act(async () => {
			await mockDatabase.update('games/game1', { currentRound: round, ...Object.fromEntries(changes) });
		});
	}

	await act(async () => undefined);
}

const FELL: Play = { bids: [5, 3, 2, 2], won: [4, 4, 1, 4] };
const STANDS: Play = { bids: [5, 3, 2, 2], won: [5, 3, 2, 3] };

describe.each<GameMode>(['local', 'remote'])('scoring a %s game', gameMode => {
	const play = (round: number, data: Play) => playRound(gameMode, round, data);
	const playUpTo = async (last: number, data: Play) => {
		for (let round = 1; round <= last; round++) await play(round, data);
	};

	beforeEach(() => startGame(gameMode));

	describe('one round', () => {
		it('gives tricks squared plus 10 for an exact bid', async () => {
			await play(1, { bids: [7, 3, 1, 1], won: [7, 3, 1, 2] });
			expect(valuesOf(1, 'score')).toEqual([59, 19, 11, -10]);
		});

		it('takes 10 for each trick above or below the bid', async () => {
			await play(1, { bids: [6, 4, 2, 2], won: [6, 1, 1, 5] });
			expect(valuesOf(1, 'score')).toEqual([46, -30, -10, -30]);
		});

		it('gives 50 for an exact zero when the bids are under 13', async () => {
			await play(1, { bids: [5, 4, 3, 0], won: [5, 5, 3, 0] });
			expect(valuesOf(1, 'score')).toEqual([35, -10, 19, 50]);
		});

		it('gives 25 for an exact zero when the bids are over 13', async () => {
			await play(1, { bids: [6, 5, 3, 0], won: [6, 4, 3, 0] });
			expect(valuesOf(1, 'score')).toEqual([46, -10, 19, 25]);
		});

		it.each([
			[1, -50],
			[2, -40],
			[4, -20]
		])('a zero bid that takes %i when the bids are under 13 scores %i', async (tricks, score) => {
			await play(1, { bids: [5, 4, 3, 0], won: [5, 8 - tricks, 0, tricks] });
			expect(getRound(1).score3).toBe(score);
		});

		it.each([
			[1, -25],
			[2, -15],
			[4, 5]
		])('a zero bid that takes %i when the bids are over 13 scores %i', async (tricks, score) => {
			await play(1, { bids: [6, 5, 3, 0], won: [6, 7 - tricks, 0, tricks] });
			expect(getRound(1).score3).toBe(score);
		});

		it('saves how far the bids are from 13 and that the tricks add up', async () => {
			await play(1, STANDS);
			expect(getRound(1)).toMatchObject({ segment: -1, check: true, fell: false });
		});
	});

	describe('totals', () => {
		it('adds up the rounds', async () => {
			await play(1, { bids: [7, 3, 1, 1], won: [7, 3, 1, 2] });
			await play(2, { bids: [5, 4, 3, 0], won: [5, 5, 3, 0] });

			expect(valuesOf(2, 'aggregateScore')).toEqual([94, 9, 30, 40]);
			expect(totals()).toEqual([94, 9, 30, 40]);
		});

		it('leaves a fallen round out of the totals of the next round', async () => {
			await play(1, STANDS);
			await play(2, FELL);
			await play(3, { bids: [5, 4, 3, 0], won: [5, 5, 3, 0] });

			expect(valuesOf(1, 'aggregateScore')).toEqual([35, 19, 14, -10]);
			// Round 3 counts twice, because round 2 fell.
			expect(totals()).toEqual([35 + 70, 19 - 20, 14 + 38, -10 + 100]);
		});

		it('leaves a fallen round out of its own totals, but keeps its scores', async () => {
			await play(1, STANDS);
			await play(2, FELL);

			expect(valuesOf(2, 'score')).toEqual([-10, -10, -10, -20]);
			expect(valuesOf(2, 'aggregateScore')).toEqual([35, 19, 14, -10]);
			expect(totals()).toEqual([35, 19, 14, -10]);
		});

		it('starts from zero when round 1 falls', async () => {
			await play(1, FELL);

			expect(valuesOf(1, 'aggregateScore')).toEqual([0, 0, 0, 0]);
			expect(totals()).toEqual([0, 0, 0, 0]);
		});
	});

	describe('a fallen round', () => {
		it('falls only when all four players miss', async () => {
			await play(1, FELL);
			await play(2, { bids: [5, 3, 2, 2], won: [4, 4, 1, 4] });
			await play(3, { bids: [5, 3, 2, 2], won: [5, 4, 1, 3] });

			expect([1, 2, 3].map(round => getRound(round).fell)).toEqual([true, true, false]);
		});

		it('doubles the next round, and doubles again if that falls too', async () => {
			await play(1, FELL);
			expect(getRound(2).factor).toBe(2);

			await play(2, FELL);
			expect(getRound(3).factor).toBe(4);

			await play(3, STANDS);
			expect(valuesOf(3, 'score')).toEqual([140, 76, 56, -40]);
			expect(getRound(4).factor).toBe(1);
		});

		it('does not double round 13 when round 12 falls', async () => {
			await playUpTo(11, STANDS);
			await play(12, FELL);
			expect(getRound(13).factor).toBe(1);
		});

		it('passes an existing factor on from round 12 to round 13', async () => {
			await playUpTo(10, STANDS);
			await play(11, FELL);
			await play(12, FELL);
			expect([12, 13].map(round => getRound(round).factor)).toEqual([2, 2]);
		});

		it('replays round 13 with the same factor until it stands', async () => {
			await playUpTo(10, STANDS);
			await play(11, FELL);
			await play(12, FELL);
			await play(13, FELL);

			expect(roundsCount()).toBe(14);
			expect(getRound(14).factor).toBe(2);
			expect(mockDatabase.get('leagueGames/_1/game1/status')).toBe('ACTIVE');

			await play(14, STANDS);
			expect(roundsCount()).toBe(14);
			expect(mockDatabase.get('leagueGames/_1/game1/status')).toBe('FINISHED');
		});
	});

	describe('league points', () => {
		// Sets the totals just short of these scores, then round 13 adds the rest.
		const finishWith = async (scores: number[]) => {
			const start = SEATS.map(seat => scores[seat] - [35, 19, 14, -10][seat]);

			await act(async () => {
				await mockDatabase.update('games/game1', {
					...forSeats('rounds/0/score', start),
					...forSeats('totalScore', start)
				});
			});
			await play(13, STANDS);
			expect(totals()).toEqual(scores);
		};

		it('gives 10, 7, 3 and 1 by place', async () => {
			await finishWith([150, 90, 210, 30]);
			expect(leaguePoints()).toEqual([7, 3, 10, 1]);
		});

		it('adds 3 above 300, but not at exactly 300', async () => {
			await finishWith([301, 299, 110, 50]);
			expect(leaguePoints()).toEqual([13, 7, 3, 1]);
		});

		it('takes 1 below zero, and 3 more below -100', async () => {
			await finishWith([50, -10, -101, -250]);
			expect(leaguePoints()).toEqual([10, 6, -1, -3]);
		});

		it('adds 1 when the score divides by 100', async () => {
			await finishWith([300, 200, 50, -100]);
			expect(leaguePoints()).toEqual([11, 8, 3, 1]);
		});

		// Looks accidental: 0 divides by 100.
		it('also adds 1 for a final score of exactly 0', async () => {
			await finishWith([50, 40, 30, 0]);
			expect(leaguePoints()).toEqual([10, 7, 3, 2]);
		});

		it('gives the better place to the player who wins the tie-breaker', async () => {
			await act(async () => {
				await mockDatabase.update('games/game1', {
					'rounds/1/highestBidder': 3,
					...forSeats('rounds/1/bid', [2, 3, 2, 5]),
					...forSeats('rounds/1/won', [3, 4, 3, 3])
				});
			});
			// Bluff and Dealer tie. Only Dealer was the highest bidder in a round.
			await finishWith([10, 150, 20, 150]);

			expect(leaguePoints()).toEqual([1, 7, 3, 10]);
		});
	});

	it('counts the success rates and leaves fallen rounds out', async () => {
		await play(1, { bids: [5, 3, 2, 2], won: [5, 3, 2, 3], highestBidder: 0, trump: 'NT' });
		await play(2, { bids: [4, 5, 3, 2], won: [3, 5, 3, 2], highestBidder: 1, trump: 'HART' });
		await play(3, { ...FELL, trump: 'NT' });

		expect(summaryOf('ace')).toEqual({
			leagueScore: 0,
			successRate: { wins: 1, total: 2 },
			successRateHB: { wins: 1, total: 1 },
			successRateLastBidder: { wins: 0, total: 1 },
			successRateNT: { wins: 1, total: 1 },
			successRateOver: { wins: 0, total: 1 },
			successRateUnder: { wins: 1, total: 1 }
		});
		expect(summaryOf('dealer')).toMatchObject({
			successRate: { wins: 1, total: 2 },
			successRateHB: { wins: 0, total: 0 },
			successRateLastBidder: { wins: 0, total: 1 },
			successRateOver: { wins: 1, total: 1 }
		});
	});
});

describe('editing the results of a local round', () => {
	// Only the seats whose tricks change are typed in again, one at a time.
	const editWon = async (round: number, won: { [seat: number]: number }) => {
		for (const [seat, tricks] of Object.entries(won)) {
			await act(async () => mockView.props.handleSave({ round, [`won${seat}`]: tricks }, Number(seat)));
		}
	};

	beforeEach(() => startGame('local'));

	it('adds the round to all four totals when it stands, and takes it out when it falls again', async () => {
		await playRound('local', 1, STANDS);
		await playRound('local', 2, FELL);

		await editWon(2, { 0: 5, 3: 3 });
		expect(getRound(2)).toMatchObject({ fell: false, check: true });
		expect(valuesOf(2, 'score')).toEqual([35, -10, -10, -10]);
		expect(valuesOf(2, 'aggregateScore')).toEqual([70, 9, 4, -20]);
		expect(totals()).toEqual([70, 9, 4, -20]);
		expect(getRound(3).factor).toBe(1);

		await editWon(2, { 0: 4, 3: 4 });
		expect(getRound(2)).toMatchObject({ fell: true, check: true });
		expect(valuesOf(2, 'score')).toEqual([-10, -10, -10, -20]);
		expect(valuesOf(2, 'aggregateScore')).toEqual([35, 19, 14, -10]);
		expect(totals()).toEqual([35, 19, 14, -10]);
		expect(getRound(3).factor).toBe(2);
	});

	it('gives league points from the new totals when round 13 no longer falls', async () => {
		await playRound('local', 13, FELL);
		expect(totals()).toEqual([0, 0, 0, 0]);

		await editWon(13, { 0: 5, 1: 3 });
		expect(roundsCount()).toBe(13);
		expect(totals()).toEqual([35, 19, -10, -20]);
		expect(leaguePoints()).toEqual([10, 7, 2, 0]);
	});
});

describe.each<GameMode>(['local', 'remote'])('the league winner after a %s game', gameMode => {
	const finishGame = async () => {
		for (let round = 1; round <= 13; round++) await playRound(gameMode, round, STANDS);
	};

	it('is not set before someone reaches 100', async () => {
		startGame(gameMode, { game0: [60, 87, 10, 10] });
		await finishGame();

		// Ace gets 10 + 3 for a score above 300, and ends on 73. Bluff ends on 94.
		expect(leaguePoints().slice(0, 2)).toEqual([13, 7]);
		expect(mockDatabase.get('leagues/list/_1')).toMatchObject({ active: true });
		expect(mockDatabase.get('leagues/list/_1').winner).toBeUndefined();
	});

	it('is the player with the most points, once someone reaches 100', async () => {
		startGame(gameMode, { game0: [90, 95, 10, 10] });
		await finishGame();

		expect(mockDatabase.get('leagues/list/_1')).toMatchObject({ active: false, winner: PLAYERS[0] });
	});

	it('is decided by the league tie-breaker when players share the most points', async () => {
		// Ace gets 13 and Bluff 7, so both end on 100. Bluff won the first game and Ace this one,
		// and Bluff has more points in all games.
		startGame(gameMode, { game0: [87, 93, 10, 10] });
		await act(async () => {
			await mockDatabase.update('games', { game0: { totalScore0: 10, totalScore1: 900, totalScore2: 0, totalScore3: 0 } });
		});
		await finishGame();

		expect(mockDatabase.get('leagues/list/_1')).toMatchObject({ active: false, winner: PLAYERS[1] });
	});
});
