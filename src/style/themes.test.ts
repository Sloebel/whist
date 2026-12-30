import { applySavedTheme, chooseTheme, THEMES } from './themes';

const MANIFEST = '/manifest.json';

beforeEach(() => {
	localStorage.clear();
	document.head.innerHTML = `<link rel="manifest" href="${MANIFEST}">`;
});

// Chrome may stop updating an installed app when its manifest moves.
it.each(THEMES)('keeps the same manifest with the $id theme', ({ id }) => {
	chooseTheme(id);
	applySavedTheme();

	expect(document.documentElement.dataset.theme).toBe(id);
	expect(document.querySelector('link[rel="manifest"]')?.getAttribute('href')).toBe(MANIFEST);
});
