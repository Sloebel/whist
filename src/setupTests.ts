import '@testing-library/jest-dom/vitest';

vi.mock('lottie-react', async () => {
	const React = await import('react');

	return {
		default: React.forwardRef(() => React.createElement('div', { 'data-testid': 'lottie-mock' }))
	};
});
