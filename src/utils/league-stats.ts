import { IPlayer, IPlayerScoresSummary } from '../models/IPlayerModel';
import { GameWithMeta } from '../models/IGameModel';
import { LEAGUE_SCORE_THRESHOLD } from '../constants/scores';
import { compareSteps, getCountedRounds, getGameWinners, isHighestBidder, madeBid, rankSeats } from './tie-breakers';

export interface PlayerGameStats {
	gameWins: number;
	totalGamePoints: number;
	highestBidderWins: number;
}

export function findCandidateIndices(cumulativeScores: number[]): number[] {
	const maxScore = Math.max(...cumulativeScores);
	if (maxScore < LEAGUE_SCORE_THRESHOLD) return [];

	return cumulativeScores.reduce<number[]>((acc, score, idx) => {
		if (score === maxScore) acc.push(idx);
		return acc;
	}, []);
}

export function getGamePosition(playersOrder: IPlayer[] | null, leaguePlayers: IPlayer[], leagueIdx: number): number {
	if (playersOrder) {
		const playerKey = leaguePlayers[leagueIdx].key;
		return playersOrder.findIndex(p => p.key === playerKey);
	}

	return leagueIdx;
}

export function computeCumulativeScores(
	perPlayerGames: IPlayerScoresSummary[][],
): number[] {
	return perPlayerGames.map((games) =>
		games.reduce((sum, g) => sum + Number(g.leagueScore || 0), 0),
	);
}

export function computePlayerGameStats(allGamesData: GameWithMeta[], leaguePlayers: IPlayer[]): PlayerGameStats[] {
	const playerStats: PlayerGameStats[] = leaguePlayers.map(() => ({
		gameWins: 0,
		totalGamePoints: 0,
		highestBidderWins: 0
	}));

	for (const game of allGamesData) {
		const scores = [game.totalScore0, game.totalScore1, game.totalScore2, game.totalScore3];
		const winners = getGameWinners(game);

		for (let i = 0; i < leaguePlayers.length; i++) {
			const pos = getGamePosition(game.playersOrder, leaguePlayers, i);
			if (pos === -1) continue;

			playerStats[i].totalGamePoints += scores[pos];

			if (winners.includes(pos)) {
				playerStats[i].gameWins++;
			}
		}

		for (const round of game.rounds) {
			if (!round || round.highestBidder === undefined || round.highestBidder === '') continue;

			const bidderPos = Number(round.highestBidder);
			const bid = Number(round[`bid${bidderPos}`] || 0);
			const won = Number(round[`won${bidderPos}`] || 0);

			if (bid === won) {
				const leagueIdx = leaguePlayers.findIndex(
					(_, idx) => getGamePosition(game.playersOrder, leaguePlayers, idx) === bidderPos
				);
				if (leagueIdx !== -1) {
					playerStats[leagueIdx].highestBidderWins++;
				}
			}
		}
	}

	return playerStats;
}

/** Which of the players who share the most league points wins the league. */
export function resolveLeagueTie(candidates: number[], games: GameWithMeta[], players: IPlayer[]): number {
	const stats = computePlayerGameStats(games, players);
	const lastGame = games.reduce((last, game) => (Number(game.gameID) > Number(last.gameID) ? game : last));
	const lastPlaces = rankSeats(lastGame);

	const getSteps = (player: number) => {
		const { gameWins, totalGamePoints, highestBidderWins } = stats[player];
		if (!lastGame.tieBreakers) return [gameWins, totalGamePoints, highestBidderWins];

		let highestBidder = 0;
		let made = 0;
		let played = 0;

		for (const game of games) {
			const seat = getGamePosition(game.playersOrder, players, player);
			if (seat === -1) continue;

			const rounds = getCountedRounds(game.rounds);
			played += rounds.length;
			made += rounds.filter(round => madeBid(round, seat)).length;
			highestBidder += rounds.filter(round => isHighestBidder(round, seat)).length;
		}

		return [
			gameWins,
			totalGamePoints,
			highestBidder,
			highestBidderWins,
			played ? made / played : 0,
			-lastPlaces.indexOf(getGamePosition(lastGame.playersOrder, players, player))
		];
	};

	return [...candidates].sort((a, b) => compareSteps(getSteps(a), getSteps(b)))[0];
}
