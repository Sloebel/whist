// Plays online games on mock data, with a separate browser session per player, and checks everything on the way.
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { chooseCard, leaguePoints, nextBid, openingBid, plan, roundScore, suit, trickWinner } from './rules.mjs';

const APP = 'http://localhost:3000/whist';
const DATABASE = 'http://127.0.0.1:9000';
const PASSWORD = 'whist123';
const USERS = ['ace', 'bluff', 'clover', 'dealer'];
const TRUMP_BUTTONS = ['SPADE', 'HART', 'DIAMOND', 'CLUB', 'NT'];
const SEATS = [0, 1, 2, 3];
const STUCK_AFTER = 30 * 1000;
// Cards in a hand overlap, so only their top left corner can always be clicked.
const CORNER = { x: 12, y: 20 };

const started = Date.now();
let stats;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const log = (...parts) => console.log(`[${String(Math.round((Date.now() - started) / 1000)).padStart(4)}s]`, ...parts);
// Reports a problem and plays on, so that one run shows them all.
const check = (ok, message) => {
	if (!ok) log('PROBLEM', message);
	expect.soft(!!ok, message).toBe(true);
};
const isNumber = value => typeof value === 'number';
const sum = values => values.reduce((a, b) => a + b, 0);
const sameCards = (a, b) => [...a].sort().join() === [...b].sort().join();

// Reads the local database directly, to compare it with what the players see.
async function read(path) {
	const response = await fetch(`${DATABASE}/${path}.json?ns=demo-whist`, { headers: { Authorization: 'Bearer owner' } });
	return response.json();
}

async function write(path, value, method = 'PUT') {
	const response = await fetch(`${DATABASE}/${path}.json?ns=demo-whist`, {
		method,
		headers: { Authorization: 'Bearer owner' },
		body: JSON.stringify(value)
	});
	if (!response.ok) throw new Error(`could not write ${path}: ${response.status}`);
}

async function readUntil(path, test, what, ms = 8000) {
	for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) {
		const value = await read(path);
		if (test(value)) return value;
	}
	throw new Error(`timed out waiting for ${what}`);
}

const byText = (page, selector, text) =>
	page
		.locator(selector)
		.filter({ hasText: new RegExp(`^\\s*${text}\\s*$`), visible: true })
		.first();
const cardsOf = page => page.locator('.cards-container .play-card');
const cardOf = (page, name) => cardsOf(page).filter({ has: page.locator(`img[src*="/${name}."]`) });
const readHand = page =>
	cardsOf(page).evaluateAll(cards =>
		cards.map(card => ({
			card: (card.querySelector('img').src.match(/(\d+-[CDHS])\./) || [])[1],
			disabled: card.classList.contains('disabled')
		}))
	);

// Runs inside every page, and records if each thrown card moved.
function recordThrownCards() {
	window.__moves = [];

	new MutationObserver(changes => {
		for (const node of changes.flatMap(change => [...change.addedNodes])) {
			const card = node.classList?.contains('thrown-card') ? node : node.querySelector?.('.thrown-card');
			if (!card || card.__seen) continue;

			card.__seen = true;
			const start = card.getBoundingClientRect();
			setTimeout(() => {
				if (!card.isConnected) return;
				const end = card.getBoundingClientRect();
				window.__moves.push(Math.round(start.left) !== Math.round(end.left) || Math.round(start.top) !== Math.round(end.top));
			}, 1200);
		}
	}).observe(document, { childList: true, subtree: true });
}

async function openPage(browser, seen) {
	const context = await browser.newContext();
	await context.addInitScript(recordThrownCards);
	const page = await context.newPage();

	page.on('request', request => /^http/.test(request.url()) && seen.hosts.add(new URL(request.url()).hostname));
	page.on('websocket', socket => seen.hosts.add(new URL(socket.url()).hostname));
	page.on('pageerror', error => seen.crashes.add(error.message));
	page.on('console', message => {
		if (/permission.denied|unspecified index|already exists/i.test(message.text())) seen.refused.add(message.text().slice(0, 200));
	});

	return page;
}

async function signIn(page, user) {
	const menu = byText(page, 'button', 'Resume League');

	await page.goto(`${APP}/login`);
	await page.getByPlaceholder('email').fill(`${user}@whist.test`);
	await page.getByPlaceholder('password').fill(PASSWORD);
	await page.locator('button[type=submit]').click();
	await expect(menu).toBeVisible({ timeout: 60000 });
	await expect(page.locator('.data-mode-badge')).toHaveText('Mock data');

	await page.reload();
	await expect(menu, 'still signed in after a reload').toBeVisible({ timeout: 30000 });
}

async function startGame(pages) {
	const [host, ...guests] = pages;
	const before = Object.keys(await read('leagueGames/_1'));
	const invitation = `Ace from Ready to play invites you to join game ${before.length + 1}`;

	await byText(host, 'button', 'Resume League').click();
	await byText(host, 'a', 'Ready to play').click();
	await host.locator('.drawer-handle').click();
	await expect(byText(host, '.league-menu li', `Game ${before.length}`)).toBeVisible();
	await byText(host, '.league-menu li.ant-menu-item', 'New Game').click();
	// The app opens this dialog twice, one on top of the other. A player can only click the top one.
	await host.locator('.ant-modal button', { hasText: 'OnLine' }).last().click();

	for (const guest of guests) {
		await expect(byText(guest, '.ant-modal-body', invitation)).toBeVisible();
		await byText(guest, '.ant-modal button', 'Join').click();
	}

	const games = await readUntil('leagueGames/_1', value => Object.keys(value).length > before.length, 'the new game');
	const key = Object.keys(games).find(name => !before.includes(name));
	await Promise.all(pages.map(page => expect(cardsOf(page)).toHaveCount(13, { timeout: 20000 })));
	await Promise.all(pages.map(page => page.locator('.toggle-view-btn').click()));

	return { key, players: games[key].playersOrder };
}

// `fixed.cards` has the cards of each round by seat, instead of the ones the app dealt.
// `fixed.played` has the results of rounds that are filled in after round 1 instead of played.
async function play(pages, testInfo, fixed = {}) {
	const { key, players } = await startGame(pages);
	const names = players.map(player => player.nickname);
	const pageOf = uid => pages[USERS.indexOf(uid.replace('mock-', ''))];
	const seats = players.map(player => pageOf(player.key));
	const dealer = pageOf(await read(`games/${key}/dealer`));
	const expected = { totals: [0, 0, 0, 0], factors: {}, counted: [] };
	const plans = {};
	const cards = {};
	const done = new Set();
	const tried = { outOfTurn: false, wrongSuit: 0, picture: false };
	log(`game started, seats: ${names.join(', ')}`);

	const attachPicture = async (page, name) =>
		testInfo.attach(name, { body: await page.screenshot({ type: 'jpeg', quality: 70 }), contentType: 'image/jpeg' });
	const roundPath = number => `games/${key}/rounds/${number - 1}`;

	const readHands = () => Promise.all(seats.map(async page => (await readHand(page)).map(({ card }) => card)));

	async function checkDeal(number) {
		const path = `cardsByGame/${key}/round${number}/cardsState`;
		await Promise.all(pages.map(page => expect(cardsOf(page)).toHaveCount(13)));

		const wanted = fixed.cards?.[number];
		if (wanted) {
			const dealt = await readHands();
			check(new Set(dealt.flat()).size === 52, `round ${number}: the app did not deal 52 different cards`);
			await write(path, Object.fromEntries(SEATS.map(seat => [players[seat].key, wanted[seat]])));
			await expect(async () => expect(await readHands()).toEqual(wanted)).toPass({ timeout: 10000 });
		}

		const hands = await readHands();
		const saved = await read(path);
		cards[number] = hands;
		log(`round ${number} cards: ${hands.map((hand, seat) => `${names[seat]} ${hand.join(' ')}`).join(' | ')}`);

		check(new Set(hands.flat()).size === 52, `round ${number}: not 52 different cards`);
		SEATS.forEach(seat =>
			check(sameCards(hands[seat], saved[players[seat].key]), `round ${number}: ${names[seat]} sees the wrong cards`)
		);
		plans[number] = hands.map(plan);
	}

	async function bidForTrump(number) {
		const { first, second, trump, outbids, bid } = openingBid(number, plans[number]);

		const saved = (seat, test) =>
			readUntil(`${roundPath(number)}/trumpBidding`, value => value?.[seat] && test(value[seat]), `${names[seat]}'s trump bid`);
		const offer = async (seat, tricks, suitName) => {
			await byText(seats[seat], '.dial-pad button', tricks).click();
			await seats[seat]
				.locator('.cards-modal-dialog .card-btn')
				.filter({ visible: true })
				.nth(TRUMP_BUTTONS.indexOf(suitName))
				.click();
			await saved(seat, entry => entry.number === tricks && entry.trump === suitName);
			await sleep(120);
		};

		if (outbids) await offer(second, 5, plans[number][second].trump);
		await offer(first, bid, trump);
		for (const seat of SEATS.filter(other => other !== first)) {
			await seats[seat].locator('.pass-switch, button.pass-btn').click();
			await saved(seat, entry => entry.passed);
			await sleep(120);
		}
		await byText(seats[first], '.confirm-trump-bid button', 'Confirm Bid').click();

		const round = await readUntil(roundPath(number), value => isNumber(value.highestBidder), 'the confirmed bid');
		check(
			round.highestBidder === first && round[`bid${first}`] === bid && round.trump === trump,
			`round ${number}: the winning bid was saved wrongly`
		);
	}

	async function bidNext(number, round) {
		const seat = round.currentBidder;
		const others = sum(SEATS.map(other => round[`bid${other}`]).filter(isNumber));
		const { bid, blocked } = nextBid(seat, round.highestBidder, others, round.trump, plans[number]);

		if (blocked !== null) {
			const disabled = expect(byText(seats[seat], '.dial-pad button', blocked)).toBeDisabled({ timeout: 5000 });
			check(await disabled.then(() => true, () => false), `round ${number}: the last player can make the bids add up to 13`);
			stats.blocked++;
		}
		await byText(seats[seat], '.dial-pad button', bid).click();
		await readUntil(`${roundPath(number)}/bid${seat}`, isNumber, `${names[seat]}'s bid`);
	}

	async function claim(round) {
		const { player } = round.claimApproved;

		if (!round.claimActivated) {
			await seats[player].locator('.claim-btn').click();
			stats.claims++;
		} else {
			for (const seat of SEATS) {
				if (seat === player || round.revealedCards?.[seat]) continue;
				await seats[seat].locator('.drop-cards-btn').click();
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

		await expect(page.locator('.cards-container .play-card.thrown')).toHaveCount(0);
		const hand = await readHand(page);
		check(hand.length === 14 - trick, `${where}: ${names[seat]} holds ${hand.length} cards`);

		const lead = thrown[0] && suit(thrown[0].card);
		const sameSuit = hand.filter(({ card }) => suit(card) === lead);
		const picked = each => each.locator('.play-card.pre-selected').count();

		if (!tried.outOfTurn && !thrown.length) {
			tried.outOfTurn = true;
			const other = seats[(seat + 1) % 4];
			await cardsOf(other).first().click({ position: CORNER, force: true });
			await sleep(200);
			check(!(await picked(other)), 'a player can pick a card out of turn');
		}
		if (tried.wrongSuit < 3 && sameSuit.length && sameSuit.length < hand.length) {
			tried.wrongSuit++;
			const wrong = cardOf(page, hand.find(({ card }) => suit(card) !== lead).card);
			await expect(wrong).toHaveClass(/disabled/, { timeout: 5000 }).catch(() => false);
			await wrong.click({ position: CORNER, force: true });
			await sleep(150);
			check(!(await picked(page)), 'a player can pick a card without following suit');
		}

		const needsMore = round[`won${seat}`] < round[`bid${seat}`];
		const card = chooseCard(hand.map(each => each.card), lead, round.trump, needsMore);

		// The first tap picks the card and the second one throws it.
		const chosen = cardOf(page, card);
		await expect(async () => {
			if (!(await picked(page))) await chosen.click({ position: CORNER, timeout: 3000 });
			await expect(chosen).toHaveClass(/pre-selected/, { timeout: 1000 });
		}).toPass({ timeout: 15000 });
		await chosen.click({ position: CORNER });
		await readUntil(
			`${roundPath(number)}/handsState/${trick}/thrownCards`,
			cards => (cards || []).some(item => item.player === seat && item.card === card),
			`${card} from ${names[seat]} to be saved`
		);
		stats.cards++;

		if (!tried.picture && thrown.length === 2) {
			tried.picture = true;
			await sleep(600);
			await Promise.all(pages.map(each => attachPicture(each, `table of ${USERS[pages.indexOf(each)]}`)));
		}
	}

	// Works out a round's scores, and moves the expected totals and factors on.
	function score(number, highestBidder, bids, won) {
		const fell = SEATS.every(seat => bids[seat] !== won[seat]);
		const factor = expected.factors[number] || 1;
		const scores = SEATS.map(seat => roundScore(bids[seat], won[seat], sum(bids), factor));
		// A fallen round's own totals include it. It is left out from the next round on.
		const running = SEATS.map(seat => expected.totals[seat] + scores[seat]);

		if (fell) {
			expected.factors[number + 1] = number < 12 ? factor * 2 : factor;
		} else {
			expected.totals = running;
			expected.counted.push({ highestBidder, bids, won });
		}

		return { fell, factor, scores, running };
	}

	function checkRound(number, round) {
		const bids = SEATS.map(seat => round[`bid${seat}`]);
		const won = SEATS.map(seat => round[`won${seat}`]);
		const { fell, factor, scores, running } = score(number, round.highestBidder, bids, won);
		if (fell) stats.fell++;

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

	// Fills in the rounds after round 1, so the next one to play is near the end.
	async function fillIn(results) {
		const rounds = {};

		results.forEach(({ highestBidder, trump, bids, won }, i) => {
			const number = i + 2;
			const { fell, factor, scores, running } = score(number, highestBidder, bids, won);
			const round = { factor, fell, highestBidder, trump, check: true, inputMode: 'WON', segment: sum(bids) - 13 };

			SEATS.forEach(seat =>
				Object.assign(round, {
					[`bid${seat}`]: bids[seat],
					[`won${seat}`]: won[seat],
					[`score${seat}`]: scores[seat],
					[`aggregateScore${seat}`]: running[seat]
				})
			);
			for (const [field, value] of Object.entries(round)) rounds[`rounds/${number - 1}/${field}`] = value;
			done.add(number);
		});

		const last = results.length + 1;
		rounds[`rounds/${last}/factor`] = expected.factors[last + 1] || 1;
		await write(`games/${key}`, { ...rounds, currentRound: last }, 'PATCH');
		log(`rounds 2 to ${last} filled in, totals ${expected.totals}`);
	}

	async function takeBreak() {
		await Promise.all(
			pages.map(page => expect(page.locator('.mid-game-break-content').filter({ visible: true })).not.toHaveCount(0))
		);
		for (const page of pages.filter(other => other !== dealer)) {
			check(!(await byText(page, '.ant-modal button', 'Continue').count()), `${USERS[pages.indexOf(page)]} can end the break without being the dealer`);
			await byText(page, '.ant-modal button', 'Close').click();
		}
		await byText(dealer, '.ant-modal button', 'Continue').click();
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
		stats.tied = new Set(totals).size < 4;
		const expectedPoints = leaguePoints(totals, expected.counted);
		check(points.join() === expectedPoints.join(), `the league points are ${points}, expected ${expectedPoints}`);

		for (const page of pages) {
			const moves = await page.evaluate(() => window.__moves);
			check(moves.length > 20 && moves.every(Boolean), `${USERS[pages.indexOf(page)]}: a thrown card did not move`);
			await expect(page.locator('.my-carousel-slides-container.panel')).toBeAttached();
			await page.locator('.toggle-view-btn').click();
		}
		await sleep(800);
		const tables = await Promise.all(
			pages.map(page =>
				page
					.locator('.game-table .table-row')
					.evaluateAll(rows => rows.map(row => [...row.querySelectorAll('.table-cell')].map(cell => cell.textContent.trim())))
			)
		);
		check(new Set(tables.map(table => JSON.stringify(table))).size === 1, 'the four players see different score tables');
		// The last two rows are the final totals and the league points.
		// A cell can also show the trump, such as "-53NT".
		const shown = tables[0].at(-2).slice(1).map(text => parseInt(text, 10));
		check(shown.join() === totals.join(), `the score table shows ${shown}, expected ${totals}`);
		await attachPicture(pages[0], 'final table');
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

			if (round.check) {
				if (!done.has(number)) checkRound(number, round);
				done.add(number);
				if (number >= 13 && !round.fell) return await checkEnd();

				if (number === 1 && fixed.played) {
					const factor = game.rounds[1].factor;
					check(factor === (expected.factors[2] || 1), `round 2: the factor is ${factor}`);
					await fillIn(fixed.played);
					continue;
				}

				if (number === 7) await takeBreak();
				else await byText(dealer, '.round-navigation button', `Round ${number + 1}`).click();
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
		const body = JSON.stringify({ number, round: game?.rounds[number - 1] }, null, 2);
		await testInfo.attach('saved round', { body, contentType: 'application/json' });
		throw error;
	} finally {
		// To play the same cards again: browser-test/README.md
		const file = testInfo.outputPath('cards.json');
		writeFileSync(file, JSON.stringify({ cards }));
		await testInfo.attach('cards.json', { path: file, contentType: 'application/json' });
	}
}

async function playGame(browser, testInfo, fixed) {
	stats = { rounds: 0, tricks: 0, cards: 0, claims: 0, fell: 0, blocked: 0, tied: false };
	const seen = { hosts: new Set(), crashes: new Set(), refused: new Set() };
	const pages = await Promise.all(USERS.map(() => openPage(browser, seen)));

	try {
		await Promise.all(pages.map((page, i) => signIn(page, USERS[i])));
		log('four players signed in');
		await play(pages, testInfo, fixed);
	} finally {
		const outside = [...seen.hosts].filter(host => !['localhost', '127.0.0.1'].includes(host));
		check(!outside.length, `the pages contacted ${outside.join(', ')}`);
		check(!seen.crashes.size, `page errors: ${[...seen.crashes].slice(0, 5).join(' | ')}`);
		check(!seen.refused.size, `the database refused: ${[...seen.refused].slice(0, 5).join(' | ')}`);
		log(`${stats.rounds} rounds, ${stats.tricks} tricks, ${stats.cards} cards, ${stats.claims} claims, ${stats.fell} fallen rounds`);
	}
}

test('four players play a short game with fixed cards', { tag: '@short' }, async ({ browser }, testInfo) => {
	await playGame(browser, testInfo, JSON.parse(readFileSync(new URL('short-game.json', import.meta.url), 'utf8')));

	// These cards were picked because all of this happens. If it doesn't, the test no longer covers it.
	expect(stats).toMatchObject({ rounds: 3, claims: 2, fell: 2, blocked: 1, tied: true });
});

test('four players play a full online game', { tag: '@full' }, async ({ browser }, testInfo) => {
	await playGame(browser, testInfo, process.env.CARDS ? JSON.parse(readFileSync(process.env.CARDS, 'utf8')) : undefined);
});
