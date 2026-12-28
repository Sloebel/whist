// Plays one full online game on mock data, with one browser page per player, and checks everything on the way.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openBrowser, sleep } from './browser.mjs';
import { SUIT, leaguePoints, plan, rank, roundScore, suit, trickWinner } from './rules.mjs';

const APP = 'http://localhost:3000/whist';
const DATABASE = 'http://127.0.0.1:9000';
const PASSWORD = 'whist123';
const USERS = ['ace', 'bluff', 'clover', 'dealer'];
const TRUMP_BUTTONS = ['SPADE', 'HART', 'DIAMOND', 'CLUB', 'NT'];
const SEATS = [0, 1, 2, 3];
const TIME_LIMIT = 25 * 60 * 1000;
const STUCK_AFTER = 30 * 1000;

const started = Date.now();
const problems = [];
const stats = { rounds: 0, tricks: 0, cards: 0, claims: 0, fell: 0 };

const log = (...parts) => console.log(`[${String(Math.round((Date.now() - started) / 1000)).padStart(4)}s]`, ...parts);
const check = (ok, message) => {
	if (!ok) {
		problems.push(message);
		log('PROBLEM', message);
	}
	return ok;
};
const isNumber = value => typeof value === 'number';
const sum = values => values.reduce((a, b) => a + b, 0);
const sameCards = (a, b) => [...a].sort().join() === [...b].sort().join();

// Reads the local database directly, to compare it with what the players see.
async function read(path) {
	const response = await fetch(`${DATABASE}/${path}.json?ns=demo-whist`, { headers: { Authorization: 'Bearer owner' } });
	return response.json();
}

async function readUntil(path, test, what, ms = 8000) {
	for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) {
		const value = await read(path);
		if (test(value)) return value;
	}
	throw new Error(`timed out waiting for ${what}`);
}

const button = (selector, text) => `__test.byText('${selector}', '${text}')`;

async function signIn(page, user) {
	await page.goto(`${APP}/login`);
	await page.type('input[placeholder=email]', `${user}@whist.test`);
	await page.type('input[placeholder=password]', PASSWORD);
	await page.click(`document.querySelector('button[type=submit]')`, 'the log in button');
	await page.until(button('button', 'Resume League'), 'the main menu', 60000);
	check(await page.read(`document.querySelector('.data-mode-badge')?.textContent === 'Mock data'`), `${page.name}: not on mock data`);

	await page.read('location.reload()').catch(() => undefined);
	await sleep(500);
	await page.until(button('button', 'Resume League'), 'the main menu after a reload', 30000);
}

async function startGame(pages) {
	const [host, ...guests] = pages;
	const before = Object.keys(await read('leagueGames/_1'));
	const invitation = `Ace from Ready to play invites you to join game ${before.length + 1}`;

	await host.click(button('button', 'Resume League'), 'Resume League');
	await host.click(button('a', 'Ready to play'), 'the league');
	await host.click(`document.querySelector('.drawer-handle')`, 'the league menu');
	await host.until(button('.league-menu li', `Game ${before.length}`), 'the existing games');
	await sleep(500);
	await host.click(button('.league-menu li.ant-menu-item', 'New Game'), 'New Game');
	await host.click(button('.ant-modal button', 'OnLine'), 'OnLine');

	for (const guest of guests) {
		await guest.until(button('.ant-modal-body', invitation), 'the invitation');
		await guest.click(button('.ant-modal button', 'Join'), 'Join');
	}

	const games = await readUntil('leagueGames/_1', value => Object.keys(value).length > before.length, 'the new game');
	const key = Object.keys(games).find(name => !before.includes(name));
	await Promise.all(pages.map(page => page.until('__test.hand().length === 13', '13 cards', 20000)));
	await Promise.all(pages.map(page => page.click(`document.querySelector('.toggle-view-btn')`, 'the table button')));

	return { key, players: games[key].playersOrder };
}

async function play(pages, results) {
	const { key, players } = await startGame(pages);
	const names = players.map(player => player.nickname);
	const pageOf = uid => pages[USERS.indexOf(uid.replace('mock-', ''))];
	const seats = players.map(player => pageOf(player.key));
	const dealer = pageOf(await read(`games/${key}/dealer`));
	const expected = { totals: [0, 0, 0, 0], factors: {} };
	const plans = {};
	const done = new Set();
	const tried = { outOfTurn: false, wrongSuit: 0, picture: false };
	log(`game started, seats: ${names.join(', ')}`);

	const roundPath = number => `games/${key}/rounds/${number - 1}`;

	async function checkDeal(number) {
		await Promise.all(pages.map(page => page.until('__test.hand().length === 13', `the cards of round ${number}`)));
		const hands = await Promise.all(seats.map(page => page.read('__test.hand().map(({ card }) => card)')));
		const saved = await read(`cardsByGame/${key}/round${number}/cardsState`);

		check(new Set(hands.flat()).size === 52, `round ${number}: not 52 different cards`);
		SEATS.forEach(seat =>
			check(sameCards(hands[seat], saved[players[seat].key]), `round ${number}: ${names[seat]} sees the wrong cards`)
		);
		plans[number] = hands.map(plan);
	}

	async function bidForTrump(number) {
		const tricksWith = seat => plans[number][seat].tricks(plans[number][seat].trump);
		const [first, second] = [...SEATS].sort((a, b) => tricksWith(b) - tricksWith(a));
		// Some rounds have no trump, and some have a lower bid first.
		const trump = number % 5 === 0 ? 'NT' : plans[number][first].trump;
		const outbids = number % 4 === 2;
		const bid = Math.min(9, Math.max(outbids ? 6 : 5, plans[number][first].tricks(trump)));

		const saved = (seat, test) =>
			readUntil(`${roundPath(number)}/trumpBidding`, value => value?.[seat] && test(value[seat]), `${names[seat]}'s trump bid`);
		const offer = async (seat, tricks, suitName) => {
			await seats[seat].click(button('.dial-pad button', tricks), `bid ${tricks}`);
			await seats[seat].click(
				`[...document.querySelectorAll('.cards-modal-dialog .card-btn')].filter(__test.visible)[${TRUMP_BUTTONS.indexOf(suitName)}]`,
				`trump ${suitName}`
			);
			await saved(seat, entry => entry.number === tricks && entry.trump === suitName);
			await sleep(120);
		};

		if (outbids) await offer(second, 5, plans[number][second].trump);
		await offer(first, bid, trump);
		for (const seat of SEATS.filter(other => other !== first)) {
			await seats[seat].click(`document.querySelector('.pass-switch, button.pass-btn')`, 'Pass');
			await saved(seat, entry => entry.passed);
			await sleep(120);
		}
		await seats[first].click(button('.confirm-trump-bid button', 'Confirm Bid'), 'Confirm Bid');

		const round = await readUntil(roundPath(number), value => isNumber(value.highestBidder), 'the confirmed bid');
		check(
			round.highestBidder === first && round[`bid${first}`] === bid && round.trump === trump,
			`round ${number}: the winning bid was saved wrongly`
		);
	}

	async function bidNext(number, round) {
		const seat = round.currentBidder;
		const others = sum(SEATS.map(other => round[`bid${other}`]).filter(isNumber));
		let bid = Math.min(4, plans[number][seat].tricks(round.trump));

		if ((seat + 1) % 4 === round.highestBidder && others + bid === 13) {
			const blocked = seats[seat].until(`${button('.dial-pad button', bid)}?.disabled`, 'the last bid', 5000);
			check(await blocked.catch(() => false), `round ${number}: the last player can make the bids add up to 13`);
			bid += bid > 0 ? -1 : 1;
		}
		await seats[seat].click(button('.dial-pad button', bid), `${names[seat]}'s bid of ${bid}`);
		await readUntil(`${roundPath(number)}/bid${seat}`, isNumber, `${names[seat]}'s bid`);
	}

	async function claim(round) {
		const { player } = round.claimApproved;

		if (!round.claimActivated) {
			await seats[player].click(`document.querySelector('.claim-btn')`, 'Claim Cards');
			stats.claims++;
		} else {
			for (const seat of SEATS) {
				if (seat === player || round.revealedCards?.[seat]) continue;
				await seats[seat].click(`document.querySelector('.drop-cards-btn')`, 'Drop Cards');
			}
		}
		await sleep(300);
	}

	async function throwCard(number, round, seat, thrown) {
		const trick = round.currentHand;
		const page = seats[seat];
		const where = `round ${number} trick ${trick}`;

		// Wait for the answer about a claim, so the test always claims when it can.
		if (trick >= 9 && !thrown.length) {
			const approved = await readUntil(`${roundPath(number)}/claimApproved`, Boolean, 'a claim', 4500).catch(() => null);
			if (approved) return;
		}

		await page.until(`!document.querySelector('.cards-container .play-card.thrown')`, 'the last card to leave the hand');
		const hand = await page.read('__test.hand()');
		check(hand.length === 14 - trick, `${where}: ${names[seat]} holds ${hand.length} cards`);

		const lead = thrown[0] && suit(thrown[0].card);
		const sameSuit = hand.filter(({ card }) => suit(card) === lead);
		const allowed = sameSuit.length ? sameSuit : hand;
		const isPicked = `!!document.querySelector('.play-card.pre-selected')`;

		if (!tried.outOfTurn && !thrown.length) {
			tried.outOfTurn = true;
			const other = seats[(seat + 1) % 4];
			await other.read(`document.querySelector('.cards-container .play-card').click()`);
			await sleep(200);
			check(!(await other.read(isPicked)), 'a player can pick a card out of turn');
		}
		if (tried.wrongSuit < 3 && sameSuit.length && sameSuit.length < hand.length) {
			tried.wrongSuit++;
			await page.until('__test.hand().some(({ disabled }) => disabled)', 'the wrong suits to be blocked', 5000).catch(() => false);
			await page.read(`__test.card('${hand.find(({ card }) => suit(card) !== lead).card}').click()`);
			await sleep(150);
			check(!(await page.read(isPicked)), 'a player can pick a card without following suit');
		}

		const isTrump = card => suit(card) === SUIT[round.trump];
		const byStrength = allowed.map(({ card }) => card).sort((a, b) => isTrump(a) - isTrump(b) || rank(a) - rank(b));
		const card = round[`won${seat}`] < round[`bid${seat}`] ? byStrength.at(-1) : byStrength[0];

		// The first tap picks the card and the second one throws it.
		await page.until(
			`(e => e && (e.classList.contains('pre-selected') || (e.click(), false)))(__test.card('${card}'))`,
			`${card} to be picked`
		);
		await page.click(`__test.card('${card}')`, `throwing ${card}`);
		await readUntil(
			`${roundPath(number)}/handsState/${trick}/thrownCards`,
			cards => (cards || []).some(item => item.player === seat && item.card === card),
			`${card} from ${names[seat]} to be saved`
		);
		stats.cards++;

		if (!tried.picture && thrown.length === 2) {
			tried.picture = true;
			await sleep(600);
			await Promise.all(pages.map(each => each.screenshot(join(results, `table-${each.name}.jpg`))));
		}
	}

	function checkRound(number, round) {
		const bids = SEATS.map(seat => round[`bid${seat}`]);
		const won = SEATS.map(seat => round[`won${seat}`]);
		const fell = SEATS.every(seat => bids[seat] !== won[seat]);
		const factor = expected.factors[number] || 1;
		const scores = SEATS.map(seat => roundScore(bids[seat], won[seat], sum(bids), factor));
		// A fallen round's own totals include it. It is left out from the next round on.
		const running = SEATS.map(seat => expected.totals[seat] + scores[seat]);

		if (fell) {
			stats.fell++;
			expected.factors[number + 1] = number < 12 ? factor * 2 : factor;
		} else {
			expected.totals = running;
		}

		check(sum(won) === 13, `round ${number}: the tricks are ${won}`);
		check(sum(bids) !== 13, `round ${number}: the bids add up to 13`);
		check(!!round.fell === fell, `round ${number}: fell is ${round.fell}, expected ${fell}`);
		check(round.factor === factor, `round ${number}: the factor is ${round.factor}, expected ${factor}`);
		SEATS.forEach(seat => {
			const [score, total] = [round[`score${seat}`], round[`aggregateScore${seat}`]];
			check(score === scores[seat], `round ${number}: ${names[seat]} scored ${score}, expected ${scores[seat]}`);
			check(total === running[seat], `round ${number}: ${names[seat]}'s total is ${total}, expected ${running[seat]}`);
		});

		stats.rounds++;
		const notes = [factor > 1 && `x${factor}`, fell && 'FELL', round.claimActivated && 'claimed'].filter(Boolean).join(' ');
		log(`round ${number} ${round.trump}: bids ${bids}, won ${won}, scores ${scores}, totals ${expected.totals} ${notes}`);
	}

	async function takeBreak() {
		await Promise.all(
			pages.map(page => page.until(`[...document.querySelectorAll('.mid-game-break-content')].some(__test.visible)`, 'the break'))
		);
		for (const page of pages.filter(other => other !== dealer)) {
			check(!(await page.read(`!!${button('.ant-modal button', 'Continue')}`)), `${page.name} can end the break without being the dealer`);
			await page.click(button('.ant-modal button', 'Close'), 'Close');
		}
		await dealer.click(button('.ant-modal button', 'Continue'), 'Continue');
	}

	async function checkEnd() {
		await readUntil(`games/${key}/status`, status => status === 'FINISHED', 'the game to be finished');
		await readUntil(`leagueGames/_1/${key}/status`, status => status === 'FINISHED', 'the league to list it as finished');
		await sleep(1500);

		const game = await read(`games/${key}`);
		const totals = SEATS.map(seat => game[`totalScore${seat}`]);
		check(totals.join() === expected.totals.join(), `the final totals are ${totals}, expected ${expected.totals}`);

		const summary = await read(`leagueGamesSummary/_1/${key}/players`);
		const points = SEATS.map(seat => summary[players[seat].key].leagueScore);
		check(points.join() === leaguePoints(totals).join(), `the league points are ${points}, expected ${leaguePoints(totals)}`);

		for (const page of pages) {
			const moves = await page.read('__test.moves');
			check(moves.length > 20 && moves.every(Boolean), `${page.name}: a thrown card did not move`);
			await page.click(`document.querySelector('.my-carousel-slides-container.panel') && document.querySelector('.toggle-view-btn')`, 'the score table');
		}
		await sleep(800);
		const tables = await Promise.all(
			pages.map(page =>
				page.read(
					`[...document.querySelectorAll('.game-table .table-row')].map(row => [...row.querySelectorAll('.table-cell')].map(cell => cell.textContent.trim()))`
				)
			)
		);
		check(new Set(tables.map(table => JSON.stringify(table))).size === 1, 'the four players see different score tables');
		// The last two rows are the final totals and the league points.
		const shown = tables[0].at(-2).slice(1).map(Number);
		check(shown.join() === totals.join(), `the score table shows ${shown}, expected ${totals}`);
		await pages[0].screenshot(join(results, 'final-table.jpg'));
		log('final:', SEATS.map(seat => `${names[seat]} ${totals[seat]} (${points[seat]} league points)`).join(', '));
	}

	let game;
	let last = { game: '', time: Date.now() };

	try {
		for (;;) {
			game = await read(`games/${key}`);
			const number = game.currentRound;
			const round = game.rounds[number - 1];

			if (JSON.stringify(game) !== last.game) last = { game: JSON.stringify(game), time: Date.now() };
			if (Date.now() - last.time > STUCK_AFTER) throw new Error('the game is stuck');
			if (Date.now() - started > TIME_LIMIT) throw new Error('the game took too long');

			if (round.check) {
				if (!done.has(number)) checkRound(number, round);
				done.add(number);
				if (number >= 13 && !round.fell) return await checkEnd();

				if (number === 7) await takeBreak();
				else await dealer.click(button('.round-navigation button', `Round ${number + 1}`), `Round ${number + 1}`);
				await readUntil(`games/${key}/currentRound`, value => value !== number, `round ${number + 1}`);
			} else if (!plans[number]) {
				await checkDeal(number);
			} else if (round.inputMode === 'BID') {
				if (!isNumber(round.highestBidder)) await bidForTrump(number);
				else if (isNumber(round.currentBidder)) await bidNext(number, round);
				else await sleep(100);
			} else if (round.claimApproved) {
				await claim(round);
			} else {
				const trick = round.handsState?.[round.currentHand];
				const thrown = trick?.thrownCards || [];
				const seat = trick ? trick.turnOf : round.highestBidder;

				if (trick?.status === 'FINISHED' && !done.has(`${number}/${round.currentHand}`)) {
					done.add(`${number}/${round.currentHand}`);
					stats.tricks++;
					const winner = trickWinner(thrown, round.trump);
					check(
						trick.handWinner === winner,
						`round ${number} trick ${round.currentHand}: ${names[trick.handWinner]} won, expected ${names[winner]}`
					);
				}
				if (trick?.status !== 'FINISHED' && thrown.length < 4 && isNumber(seat)) await throwCard(number, round, seat, thrown);
				else await sleep(80);
			}
		}
	} catch (error) {
		const number = game?.currentRound;
		writeFileSync(join(results, 'stuck-game.json'), JSON.stringify({ number, round: game?.rounds[number - 1] }, null, 2));
		throw error;
	}
}

export async function playGame(results) {
	mkdirSync(results, { recursive: true });
	const browser = await openBrowser();
	const pages = [];

	try {
		for (const user of USERS) pages.push(await browser.openPage(user));
		await Promise.all(pages.map((page, i) => signIn(page, USERS[i])));
		log('four players signed in');
		await play(pages, results);
	} catch (error) {
		check(false, error.message);
		for (const page of pages) await page.screenshot(join(results, `stuck-${page.name}.jpg`)).catch(() => undefined);
	}

	const { hosts, crashes, refused } = browser.seen;
	const outside = [...hosts].filter(host => !['localhost', '127.0.0.1'].includes(host));
	check(!outside.length, `the pages contacted ${outside.join(', ')}`);
	check(!crashes.length, `page errors: ${[...new Set(crashes)].slice(0, 5).join(' | ')}`);
	check(!refused.length, `the database refused: ${[...new Set(refused)].slice(0, 5).join(' | ')}`);
	await browser.close();

	log(`${stats.rounds} rounds, ${stats.tricks} tricks, ${stats.cards} cards, ${stats.claims} claims, ${stats.fell} fallen rounds`);
	return problems;
}
