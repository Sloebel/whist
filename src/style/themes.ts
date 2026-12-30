export interface ITheme {
	id: string;
	name: string;
	/**
	 * File in public/ with the colours of the welcome screen of the installed app.
	 * All files need the same `id`, and public/index.html picks the file when the app opens.
	 */
	manifest: string;
}

const STORAGE_KEY = 'theme';

// The colours of each theme are in theme-vars.scss, under the same id. The first one is the default.
export const THEMES: ITheme[] = [
	{ id: 'calm', name: 'Calm green', manifest: 'manifest.json' },
	{ id: 'classic', name: 'Classic green', manifest: 'manifest-classic.json' }
];

export const getSavedTheme = (): string => {
	const saved = localStorage.getItem(STORAGE_KEY);

	return THEMES.some(({ id }) => id === saved) ? (saved as string) : THEMES[0].id;
};

const applyTheme = (id: string) => {
	const root = document.documentElement;
	root.dataset.theme = id;

	// the phone's status bar follows the app header
	const headerColor = getComputedStyle(root).getPropertyValue('--header').trim();
	if (headerColor) {
		document.querySelector('meta[name="theme-color"]')?.setAttribute('content', headerColor);
	}

	// the phone reads the welcome screen from here when the app is installed
	const manifest = THEMES.find(theme => theme.id === id)?.manifest;
	if (manifest) {
		document.querySelector('link[rel="manifest"]')?.setAttribute('href', `${process.env.PUBLIC_URL}/${manifest}`);
	}
};

export const applySavedTheme = () => applyTheme(getSavedTheme());

export const chooseTheme = (id: string) => {
	localStorage.setItem(STORAGE_KEY, id);
	applyTheme(id);
};
