// Runs on the compiled code: `npm run typecheck` in the root builds it first.
const test = require('node:test');
const assert = require('node:assert/strict');
const { applyClaimResult, getLastFinishedHand } = require('../lib/claim/claim-approval');

const card = { player: 1, card: '11-S' };
const approved = { player: 1 };
const roundAfterTrick11 = (extra = {}, trick12 = { status: 'ACTIVE', turnOf: 1 }) => ({
	trump: 'SPADE',
	won1: 7,
	handsState: {
		10: { status: 'FINISHED', handWinner: 3 },
		11: { status: 'FINISHED', handWinner: 1 },
		12: trick12
	},
	...extra
});

test('finds the last finished trick', () => {
	assert.deepEqual(getLastFinishedHand(roundAfterTrick11()), { number: 11, winner: 1 });
	assert.equal(getLastFinishedHand({}), undefined);
	// The database can return tricks as a list, with nothing at index 0.
	assert.equal(getLastFinishedHand({ handsState: [null, { status: 'FINISHED', handWinner: 2 }] }).number, 1);
});

test('approves between tricks and keeps the rest of the round', () => {
	const round = roundAfterTrick11();
	assert.deepEqual(applyClaimResult(round, 11, approved), { ...round, claimApproved: approved });
});

test('removes an earlier approval that is no longer valid', () => {
	assert.equal(applyClaimResult(roundAfterTrick11({ claimApproved: approved }), 11, null).claimApproved, null);
});

test('does not approve once a card of the next trick is thrown', () => {
	const round = roundAfterTrick11({}, { status: 'ACTIVE', turnOf: 2, thrownCards: [card] });
	assert.equal(applyClaimResult(round, 11, approved), undefined);
});

test('does not approve when a later trick has finished', () => {
	const round = roundAfterTrick11({}, { status: 'FINISHED', handWinner: 1 });
	assert.equal(applyClaimResult(round, 11, approved), undefined);
});

test('does not change a claim that is being played out', () => {
	const round = roundAfterTrick11({ claimApproved: approved, claimActivated: true });
	assert.equal(applyClaimResult(round, 11, null), undefined);
});
