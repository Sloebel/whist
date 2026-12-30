import { IRoundData, TotalScoreTypeMap } from '../models/IGameModel';

// The rules are in docs/GAME_RULES.md. In every list of steps a higher number wins, and the first difference decides.

const SEATS = [0, 1, 2, 3];

export interface FinishedGame extends TotalScoreTypeMap {
	rounds: IRoundData[];
	// Set on games that finished with the tie-breakers. Older games keep the results they had.
	tieBreakers?: boolean;
}

const isFilled = (value: unknown) => value !== undefined && value !== null && value !== '';
export const isHighestBidder = (round: IRoundData, seat: number) =>
	isFilled(round.highestBidder) && Number(round.highestBidder) === seat;
export const madeBid = (round: IRoundData, seat: number) => Number(round[`bid${seat}`]) === Number(round[`won${seat}`]);

// Fallen rounds don't count.
export const getCountedRounds = (rounds: IRoundData[]) =>
	rounds.filter(
		round => round && !round.fell && SEATS.every(seat => isFilled(round[`bid${seat}`]) && isFilled(round[`won${seat}`]))
	);

export const compareSteps = (a: number[], b: number[]) => {
	const step = a.findIndex((value, i) => value !== b[i]);
	return step === -1 ? 0 : b[step] - a[step];
};

const getScores = (game: TotalScoreTypeMap) => [
	Number(game.totalScore0 || 0),
	Number(game.totalScore1 || 0),
	Number(game.totalScore2 || 0),
	Number(game.totalScore3 || 0)
];

function getGameSteps(rounds: IRoundData[], seat: number): number[] {
	const asHighestBidder = rounds.filter(round => isHighestBidder(round, seat));
	const made = rounds.filter(round => madeBid(round, seat));
	const highestBid = (from: IRoundData[]) => Math.max(-1, ...from.map(round => Number(round[`bid${seat}`])));
	const lastHighestBidder = Number(rounds[rounds.length - 1]?.highestBidder || 0);

	return [
		asHighestBidder.length,
		asHighestBidder.filter(round => madeBid(round, seat)).length,
		highestBid(rounds),
		highestBid(made),
		// Everyone plays the same rounds, so more bids made is a better success rate.
		made.length,
		// 0 for the last highest bidder, then -1, -2 and -3 in the order of play. Never the same for two seats.
		-((seat - lastHighestBidder + 4) % 4)
	];
}

/** The four seats from first place to last. */
export function rankSeats(game: FinishedGame): number[] {
	const scores = getScores(game);
	const rounds = getCountedRounds(game.rounds);
	const steps = SEATS.map(seat => (game.tieBreakers ? getGameSteps(rounds, seat) : []));

	return [...SEATS].sort((a, b) => scores[b] - scores[a] || compareSteps(steps[a], steps[b]));
}

/** One seat, or every seat with the top score in a game from before the tie-breakers. */
export function getGameWinners(game: FinishedGame): number[] {
	const ranked = rankSeats(game);
	const scores = getScores(game);

	return game.tieBreakers ? [ranked[0]] : ranked.filter(seat => scores[seat] === scores[ranked[0]]);
}
