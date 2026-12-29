// The rules, written separately from the app's own code so that a mistake there is noticed.
export const SUIT = { CLUB: 'C', DIAMOND: 'D', HART: 'H', SPADE: 'S' };
export const suit = card => card.split('-')[1];
export const rank = card => +card.split('-')[0];

export function trickWinner(thrown, trump) {
	let best = thrown[0];

	for (const next of thrown.slice(1)) {
		const wins = suit(next.card) === suit(best.card) ? rank(next.card) > rank(best.card) : suit(next.card) === SUIT[trump];
		if (wins) best = next;
	}

	return best.player;
}

export function roundScore(bid, won, totalBids, factor) {
	const zero = totalBids > 13 ? 25 : 50;
	const missed = Math.abs(bid - won);
	let score = -10 * missed;

	if (bid === 0) score = missed ? -zero + 10 * (missed - 1) : zero;
	else if (!missed) score = bid * bid + 10;

	return score * factor;
}

export function leaguePoints(totals) {
	const order = totals.map((_, seat) => seat).sort((a, b) => totals[b] - totals[a]);

	return totals.map(
		(total, seat) =>
			[10, 7, 3, 1][order.indexOf(seat)] +
			(total > 300 ? 3 : 0) -
			(total < 0 ? 1 : 0) -
			(total < -100 ? 3 : 0) +
			(total % 100 === 0 ? 1 : 0)
	);
}

// What a player bids: their longest suit as trump, and roughly the tricks they expect.
export function plan(cards) {
	const lengths = Object.fromEntries(Object.keys(SUIT).map(name => [name, cards.filter(card => suit(card) === SUIT[name]).length]));
	const trump = Object.keys(lengths).sort((a, b) => lengths[b] - lengths[a])[0];
	const high = { 14: 0.9, 13: 0.6, 12: 0.25 };
	const highCards = cards.reduce((sum, card) => sum + (high[rank(card)] || 0), 0);

	return { trump, tricks: name => Math.round(highCards + (lengths[name] ? Math.max(0, lengths[name] - 3) * 0.8 : 0)) };
}
