import React from 'react';
import { render, screen, within } from '@testing-library/react';
import LeagueSummary from './LeagueSummary';

const players = ['Ace', 'Bluff', 'Clover', 'Dealer'].map(nickname => ({ key: nickname.toLowerCase(), nickname }));
const none = { wins: 0, total: 0 };

// One finished game without a no-trump round. Ace was never the highest bidder.
const summary = (stats: object) => ({
	leagueScore: 7,
	successRate: { wins: 8, total: 12 },
	successRateHB: { wins: 0, total: 3 },
	successRateOver: { wins: 3, total: 3 },
	successRateUnder: { wins: 5, total: 9 },
	successRateNT: none,
	successRateLastBidder: { wins: 1, total: 4 },
	...stats
});

const mockData: Record<string, unknown> = {
	'leagueGames/_1': { game1: { gameID: 1, status: 'FINISHED' } },
	'leagueGamesSummary/_1': {
		game1: {
			players: {
				ace: summary({ successRateHB: none }),
				bluff: summary({}),
				clover: summary({}),
				dealer: summary({})
			}
		}
	},
	'games/game1': { rounds: [] }
};

jest.mock('../firebase', () => {
	const ref = (path = ''): any => {
		const snapshot = { val: () => mockData[path] ?? null };
		const query: any = {
			child: (child: string) => ref(child),
			on: (_event: string, callback: (snap: unknown) => void) => callback(snapshot),
			once: () => Promise.resolve(snapshot),
			off: () => undefined
		};
		['orderByChild', 'equalTo', 'orderByKey', 'endAt'].forEach(name => (query[name] = () => query));

		return query;
	};

	return { fire: { database: () => ({ ref: () => ref() }) } };
});

const cellsOf = (title: string) => {
	const row = screen.getByText(title).parentElement as HTMLElement;

	return within(row)
		.getAllByText(/%$/)
		.map(cell => cell.textContent);
};

// The table and the chart need these, and the test browser doesn't have them.
beforeAll(() => {
	window.matchMedia = () => ({ matches: false, addListener: () => undefined, removeListener: () => undefined } as any);
	window.ResizeObserver = class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
});

it('shows 0% when there is nothing to divide by', async () => {
	const { container } = render(<LeagueSummary league={{ leagueID: 1, title: 'Test league', players }} />);
	await screen.findByText('NT Win Rates');

	expect(cellsOf('NT Win Rates')).toEqual(['0%', '0%', '0%', '0%']);
	expect(cellsOf('Highest Bidding Win Rates')).toEqual(['0%', '0%', '0%', '0%']);
	expect(cellsOf('Succes Win Rates')).toEqual(['67%', '67%', '67%', '67%']);
	expect(cellsOf('Over Win Rate')).toEqual(['100%', '100%', '100%', '100%']);
	expect(container.textContent).not.toContain('NaN');
});
