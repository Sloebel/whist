interface HandState {
	status?: string;
	handWinner?: number;
	thrownCards?: unknown;
}

export interface RoundData {
	trump?: string;
	claimActivated?: boolean;
	claimApproved?: { player: number } | null;
	handsState?: { [hand: string]: HandState | null } | null;
}

const getHands = (round: RoundData) =>
	Object.entries(round.handsState || {}).map(([key, hand]) => ({ number: Number(key), hand }));

export const getLastFinishedHand = (round: RoundData) =>
	getHands(round)
		.filter(({ hand }) => hand?.status === 'FINISHED')
		.map(({ number, hand }) => ({ number, winner: hand?.handWinner }))
		.sort((a, b) => b.number - a.number)[0];

/**
 * Saves the result of a claim check on the round, or returns undefined when the round
 * has moved on since the check: a card of the next trick is on the table, another trick
 * finished, or the claim is already being played out.
 */
export const applyClaimResult = (
	round: RoundData,
	checkedHand: number,
	claimApproved: { player: number } | null
): RoundData | undefined => {
	const nextTrickStarted = getHands(round).some(
		({ number, hand }) => number > checkedHand && Object.keys(hand?.thrownCards || {}).length > 0
	);

	if (round.claimActivated || nextTrickStarted || getLastFinishedHand(round)?.number !== checkedHand) {
		return undefined;
	}

	return { ...round, claimApproved };
};
