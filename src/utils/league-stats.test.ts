import { formatSuccessRate } from './league-stats';

describe('formatSuccessRate', () => {
	it('shows 0 when there is nothing to divide by', () => {
		expect(formatSuccessRate({ wins: 0, total: 0 })).toBe('0');
		expect(formatSuccessRate({ wins: 3, total: 0 })).toBe('0');
	});

	it('formats a real rate', () => {
		expect(formatSuccessRate({ wins: 1, total: 3 })).toBe('33');
	});
});
