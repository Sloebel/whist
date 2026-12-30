import { getDatabase } from 'firebase-admin/database';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import * as admin from 'firebase-admin';
import { canClaimRemainingCards } from './claim-utils';

interface ValidateClaimData {
	leagueID: string | number;
	gameKey: string;
	round: number;
}

interface HandState {
	status?: string;
	handWinner?: number;
}

const PLAYERS_COUNT = 4;
// The app offers a claim only after one of these tricks.
const FIRST_CLAIM_HAND = 8;
const LAST_CLAIM_HAND = 11;

// The database returns lists as arrays, or as objects when items are missing.
const toCards = (raw: unknown): string[] =>
	Object.values(raw || {}).filter((card): card is string => typeof card === 'string');

const getLastFinishedHand = (handsState: { [hand: string]: HandState | null } | null) =>
	Object.entries(handsState || {})
		.filter(([, hand]) => hand?.status === 'FINISHED')
		.map(([key, hand]) => ({ number: Number(key), winner: hand?.handWinner }))
		.sort((a, b) => b.number - a.number)[0];

export const validateClaim = onCall({ cors: true }, async request => {
	if (!request.auth) {
		throw new HttpsError('unauthenticated', 'Must be authenticated to validate a claim.');
	}

	// The caller only says which round to check. Everything else is read from the saved game.
	const { leagueID, gameKey, round } = (request.data || {}) as ValidateClaimData;

	if (
		!/^\d+$/.test(String(leagueID)) ||
		typeof gameKey !== 'string' ||
		!/^[\w-]+$/.test(gameKey) ||
		!Number.isInteger(round) ||
		round < 1
	) {
		throw new HttpsError('invalid-argument', 'Missing or invalid fields.');
	}

	const db = getDatabase(admin.getApp());
	const read = async (path: string) => (await db.ref(path).once('value')).val();

	const leagueGame = await read(`leagueGames/_${leagueID}/${gameKey}`);

	if (!leagueGame) {
		throw new HttpsError('not-found', 'Game not found.');
	}

	const players = Object.values(
		leagueGame.playersOrder || (await read(`leagues/list/_${leagueID}/players`)) || {}
	) as { key: string }[];

	if (!players.some(player => player.key === request.auth?.uid)) {
		throw new HttpsError('permission-denied', 'Only players of this game can validate a claim.');
	}

	const roundPath = `games/${gameKey}/rounds/${round - 1}`;
	const [currentRound, roundData, cardsState] = await Promise.all([
		read(`games/${gameKey}/currentRound`),
		read(roundPath),
		read(`cardsByGame/${gameKey}/round${round}/cardsState`)
	]);

	const lastHand = getLastFinishedHand(roundData?.handsState);

	if (
		currentRound !== round ||
		!roundData?.trump ||
		roundData.claimActivated ||
		!lastHand ||
		lastHand.number < FIRST_CLAIM_HAND ||
		lastHand.number > LAST_CLAIM_HAND
	) {
		return { claimApproved: false };
	}

	const claimingPlayer = lastHand.winner as number;
	const cardsByPlayer = players.map(player => toCards(cardsState?.[player.key]));

	const isValid =
		cardsByPlayer.length === PLAYERS_COUNT &&
		cardsByPlayer.every(cards => cards.length > 0) &&
		canClaimRemainingCards(cardsByPlayer[claimingPlayer] || [], { ...cardsByPlayer }, claimingPlayer, roundData.trump);

	if (isValid) {
		await db.ref(roundPath).update({ claimApproved: { player: claimingPlayer } });
	} else if (roundData.claimApproved) {
		await db.ref(`${roundPath}/claimApproved`).remove();
	}

	return { claimApproved: isValid };
});
