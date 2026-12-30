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

// The winning bid for the trump, and a lower one that comes first in some rounds.
export function openingBid(number, plans) {
	const tricksWith = seat => plans[seat].tricks(plans[seat].trump);
	const [first, second] = [0, 1, 2, 3].sort((a, b) => tricksWith(b) - tricksWith(a));
	// Some rounds have no trump, and some have a lower bid first.
	const trump = number % 5 === 0 ? 'NT' : plans[first].trump;
	const outbids = number % 4 === 2;

	return { first, second, trump, outbids, bid: Math.min(9, Math.max(outbids ? 6 : 5, plans[first].tricks(trump))) };
}

// The other bids. The last player can't make the four bids add up to 13.
export function nextBid(seat, highestBidder, otherBids, trump, plans) {
	const wanted = Math.min(4, plans[seat].tricks(trump));
	const blocked = (seat + 1) % 4 === highestBidder && otherBids + wanted === 13;

	return { bid: blocked ? wanted + (wanted > 0 ? -1 : 1) : wanted, blocked: blocked ? wanted : null };
}

// Plays the strongest allowed card while the player needs more tricks, and the weakest after that.
export function chooseCard(hand, lead, trump, needsMore) {
	const sameSuit = hand.filter(card => suit(card) === lead);
	const isTrump = card => suit(card) === SUIT[trump];
	const byStrength = [...(sameSuit.length ? sameSuit : hand)].sort((a, b) => isTrump(a) - isTrump(b) || rank(a) - rank(b));

	return needsMore ? byStrength.at(-1) : byStrength[0];
}
