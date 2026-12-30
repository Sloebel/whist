// Invented players, leagues and games for `npm run start:mock`.
// Same output on every run: the "random" numbers come from a fixed seed.

const PASSWORD = 'whist123';

const PLAYERS = ['Ace', 'Bluff', 'Clover', 'Dealer', 'Echo'].map(nickname => {
	const id = nickname.toLowerCase();

	return { key: `mock-${id}`, nickname, name: `${nickname} Mock`, email: `${id}@whist.test` };
});

const TRUMPS = ['CLUB', 'DIAMOND', 'HART', 'SPADE', 'NT'];
const SEATS = [0, 1, 2, 3];

let state = 20;
function random() {
	state = (state * 1103515245 + 12345) % 2147483648;
	return state / 2147483648;
}
const between = (min, max) => min + Math.floor(random() * (max - min + 1));

function emptyRound(round) {
	const data = {
		round,
		segment: '',
		totalBids: '',
		trump: '',
		check: false,
		factor: 1,
		fell: false,
		highestBidder: '',
		inputMode: 'BID'
	};

	SEATS.forEach(i => Object.assign(data, { [`score${i}`]: '', [`aggregateScore${i}`]: '', [`bid${i}`]: '', [`won${i}`]: '' }));

	return data;
}

// Bids that respect the rules: the opener bids 5+, the total is never 13, tricks add up to 13.
function randomPlay(highestBidder) {
	const bids = SEATS.map(i => (i === highestBidder ? between(5, 7) : between(0, 4)));
	const last = (highestBidder + 3) % 4;

	if (bids.reduce((a, b) => a + b) === 13) bids[last] += bids[last] === 0 ? 1 : -1;

	const won = [...bids];
	let left = 13 - won.reduce((a, b) => a + b);

	while (left !== 0) {
		const seat = between(0, 3);
		if (left > 0) {
			won[seat]++;
			left--;
		} else if (won[seat] > 0) {
			won[seat]--;
			left++;
		}
	}

	return { bids, won };
}

function score(bid, won, segment, factor) {
	const zero = segment > 0 ? 25 : 50;
	const diff = Math.abs(won - bid);
	const base = bid === won ? (bid === 0 ? zero : bid * bid + 10) : bid === 0 ? -zero + (diff - 1) * 10 : diff * -10;

	return base * factor;
}

function createGame(gameID, players, finished) {
	const rounds = Array.from({ length: 13 }, (_, i) => emptyRound(i + 1));
	const played = finished ? 13 : 5;
	const totals = [0, 0, 0, 0];

	for (let r = 0; r < played; r++) {
		const highestBidder = between(0, 3);
		let play;

		// A round falls when all four miss. Keep it out of round 13, which would add a round.
		do play = randomPlay(highestBidder);
		while (r === 12 && SEATS.every(i => play.bids[i] !== play.won[i]));

		const { bids, won } = play;
		const totalBids = bids.reduce((a, b) => a + b);
		const segment = totalBids - 13;
		const round = rounds[r];
		const fell = SEATS.every(i => bids[i] !== won[i]);

		Object.assign(round, {
			highestBidder,
			segment,
			totalBids,
			fell,
			trump: TRUMPS[between(0, 4)],
			check: true,
			inputMode: 'WON'
		});

		SEATS.forEach(i => {
			round[`bid${i}`] = bids[i];
			round[`won${i}`] = won[i];
			round[`score${i}`] = score(bids[i], won[i], segment, round.factor);
			if (!fell) totals[i] += round[`score${i}`];
			round[`aggregateScore${i}`] = totals[i];
		});

		if (fell && r + 1 < 12) rounds[r + 1].factor = round.factor * 2;
		else if (fell && round.factor > 1) rounds[r + 1].factor = round.factor;
	}

	const status = finished ? 'FINISHED' : 'ACTIVE';
	const game = { gameID, dealer: '', rounds, currentRound: finished ? 13 : played + 1, status };
	SEATS.forEach(i => (game[`totalScore${i}`] = totals[i]));

	return { game, listing: { gameID, gameMode: 'local', status }, summary: { players: summarize(rounds, totals, players, finished) } };
}

function summarize(rounds, totals, players, finished) {
	const counted = rounds.filter(r => r.check && !r.fell);
	const order = [...SEATS].sort((a, b) => totals[b] - totals[a]);
	const summary = {};

	SEATS.forEach(i => {
		const rate = filter => {
			const matching = counted.filter(filter);
			return { wins: matching.filter(r => r[`bid${i}`] === r[`won${i}`]).length, total: matching.length };
		};
		const total = totals[i];
		let leagueScore = 0;

		if (finished) {
			leagueScore = [10, 7, 3, 1][order.indexOf(i)];
			if (total < 0) leagueScore--;
			if (total % 100 === 0) leagueScore++;
			if (total > 300) leagueScore += 3;
			if (total < -100) leagueScore -= 3;
		}

		summary[players[i].key] = {
			leagueScore,
			successRate: rate(() => true),
			successRateHB: rate(r => r.highestBidder === i),
			successRateOver: rate(r => r.segment > 0),
			successRateUnder: rate(r => r.segment < 0),
			successRateNT: rate(r => r.trump === 'NT'),
			successRateLastBidder: rate(r => r.highestBidder === (i + 1) % 4)
		};
	});

	return summary;
}

function createSeedData() {
	state = 20;
	const four = PLAYERS.slice(0, 4).map(({ key, nickname }) => ({ key, nickname }));
	const data = {
		users: {},
		featureFlags: { CLAIM_ENABLED: true, FLUID_HIGHEST_BIDDER_FLOW: true },
		leagues: { lastID: 3, list: {} },
		leagueGames: {},
		leagueGamesSummary: {},
		games: {}
	};

	PLAYERS.forEach(({ key, name, nickname, email }) => (data.users[key] = { name, nickname, email }));

	const addLeague = (leagueID, title, description) => {
		data.leagues.list[`_${leagueID}`] = { leagueID, title, description, players: four, active: true };
		data.leagueGames[`_${leagueID}`] = {};
		data.leagueGamesSummary[`_${leagueID}`] = {};
	};
	const totals = four.map(() => 0);
	const addGame = (leagueID, gameID, finished) => {
		// Sorts before the keys of new games, like in the live data, where keys are in the order the games were added.
		const key = `-Lmock-${leagueID}-${String(gameID).padStart(2, '0')}`;
		const { game, listing, summary } = createGame(gameID, four, finished);

		data.games[key] = game;
		data.leagueGames[`_${leagueID}`][key] = listing;
		data.leagueGamesSummary[`_${leagueID}`][key] = summary;

		return four.map(({ key }) => summary.players[key].leagueScore);
	};

	addLeague(1, 'Ready to play', 'Three finished games. Start a new one here.');
	[1, 2, 3].forEach(id => addGame(1, id, true));

	addLeague(2, 'Game in progress', 'The second game is in round 6.');
	addGame(2, 1, true);
	addGame(2, 2, false);

	addLeague(3, 'Finished league', 'Has a winner. Shows up in the score board.');
	const isWon = () => Math.max(...totals) >= 100 && totals.filter(t => t === Math.max(...totals)).length === 1;
	for (let id = 1; !isWon(); id++) addGame(3, id, true).forEach((points, i) => (totals[i] += points));
	Object.assign(data.leagues.list._3, { active: false, winner: four[totals.indexOf(Math.max(...totals))] });

	return data;
}

module.exports = { PASSWORD, PLAYERS, createSeedData };
