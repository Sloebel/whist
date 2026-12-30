import React from 'react';
import { render } from '@testing-library/react';
import MobileTable from './MobileTable';
import { createEmptyRound } from '../../dataTemplates/gameTpl';
import { IRoundData } from '../../models/IGameModel';

const SEATS = [0, 1, 2, 3];
const players: any = ['Ace', 'Bluff', 'Clover', 'Dealer'].map((playerName, index) => ({ index, playerName }));

const playedRound = (round: number, totals: number[], fell: boolean): IRoundData => ({
	...createEmptyRound(round, 'local'),
	...Object.fromEntries(totals.map((total, seat) => [`aggregateScore${seat}`, total])),
	highestBidder: 0,
	trump: 'NT',
	fell
});

const cellsOf = (row: Element) => [...row.querySelectorAll('.score-cell')].map(cell => cell.textContent);

it('crosses out a fallen round and leaves out its scores, but keeps the trump', () => {
	const rounds = [playedRound(1, [35, 0, 14, -10], false), playedRound(2, [35, 0, 14, -10], true)];
	const leagueScores: any = Object.fromEntries(SEATS.map(seat => [`leagueScore${seat}`, 0]));
	const { container } = render(
		<MobileTable dataSource={rounds} players={players} leagueScores={leagueScores} currentRound={2} gameID="1" />
	);
	const [stands, fallen] = container.querySelectorAll('.table-row');

	expect(stands).not.toHaveClass('round-fell');
	expect(cellsOf(stands)).toEqual(['35NT', '0', '14', '-10']);
	expect(fallen).toHaveClass('round-fell');
	expect(cellsOf(fallen)).toEqual(['NT', '', '', '']);
});
