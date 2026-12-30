import { getCardThrownUpdate, getClaimCompletedUpdate } from './game-utils';
import { GAME_STATUS, IHandsState, IRoundData, IThrownCard } from '../models/IGameModel';

// Trick 11 is finished and trick 12 has the given cards on the table.
const roundInTrick12 = (thrownCards: IThrownCard[]) => {
	const handsState: IHandsState = { 12: { status: GAME_STATUS.ACTIVE, turnOf: 1, thrownCards } };

	for (let hand = 1; hand <= 11; hand++) {
		handsState[hand] = { status: GAME_STATUS.FINISHED, handWinner: 1, thrownCards: [] };
	}

	return { round: 1, currentHand: 12, won0: 0, won1: 7, won2: 1, won3: 3, handsState } as unknown as IRoundData;
};
const lead = { player: 1, card: '11-S' };
const second = { player: 2, card: '8-H' };

describe('getCardThrownUpdate', () => {
	it('withdraws a claim approval with the first card of a trick', () => {
		expect(getCardThrownUpdate(roundInTrick12([]), lead.card, lead.player, 12)).toEqual({
			'handsState/12/status': 'ACTIVE',
			'handsState/12/turnOf': 2,
			'handsState/12/thrownCards': [lead],
			claimApproved: null
		});
	});

	it('leaves the approval alone for the other cards', () => {
		const update = getCardThrownUpdate(roundInTrick12([lead]), second.card, second.player, 12);

		expect(update['handsState/12/thrownCards']).toEqual([lead, second]);
		expect(update).not.toHaveProperty('claimApproved');
	});

	it('gives the turn to nobody after the fourth card', () => {
		const cards = [lead, second, { player: 3, card: '5-D' }];

		expect(getCardThrownUpdate(roundInTrick12(cards), '8-D', 0, 12)['handsState/12/turnOf']).toBeNull();
	});

	it('starts the first trick of a round', () => {
		const update = getCardThrownUpdate(undefined, lead.card, lead.player, 1);

		expect(update['handsState/1/thrownCards']).toEqual([lead]);
	});
});

describe('getClaimCompletedUpdate', () => {
	it.each([
		['between tricks', []],
		['in the middle of a trick', [lead, second]]
	])('gives the claimer all the tricks left when claimed %s', (_, thrownCards) => {
		const update = getClaimCompletedUpdate(roundInTrick12(thrownCards), 1);

		expect(update.won1).toBe(9);
		expect(update.currentHand).toBe(13);
		expect((update.handsState as IHandsState)[12]).toEqual({ status: 'FINISHED', handWinner: 1, thrownCards: [] });
		expect((update.handsState as IHandsState)[13].status).toBe('FINISHED');
	});
});
