import { readFileSync } from 'fs';
import { join } from 'path';
import { applySavedTheme, chooseTheme, THEMES } from './themes';

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');
const manifestOf = (file: string) => JSON.parse(read(`public/${file}`));
const longHex = (color: string) => (color.length === 4 ? color.replace(/[^#]/g, '$&$&') : color);

describe('the welcome screen of the installed app', () => {
	const href = () => document.querySelector('link[rel="manifest"]')?.getAttribute('href');

	beforeEach(() => {
		localStorage.clear();
		document.head.innerHTML = '<link rel="manifest" href="/manifest.json">';
	});

	it('follows the theme the player chose', () => {
		chooseTheme('classic');
		expect(href()).toMatch(/\/manifest-classic\.json$/);

		chooseTheme('calm');
		expect(href()).toMatch(/\/manifest\.json$/);
	});

	it('follows the saved theme when the app opens', () => {
		localStorage.setItem('theme', 'classic');
		applySavedTheme();
		expect(href()).toMatch(/\/manifest-classic\.json$/);
	});

	it.each([...THEMES, { ...THEMES[0], id: 'removed-theme' }])('is picked by the page itself for $id', ({ id, manifest }) => {
		const [, script] = /<script>([^]*?)<\/script>/.exec(read('public/index.html'))!;
		localStorage.setItem('theme', id);
		// eslint-disable-next-line no-new-func
		new Function(script)();

		expect(href()!.split('/').pop()).toBe(manifest);
	});

	it.each(THEMES)('has the colours of $name', ({ id, manifest }) => {
		const colours = read('src/style/theme-vars.scss').split(`[data-theme='${id}']`)[1].split('}')[0];
		const colour = (name: string) => longHex(new RegExp(`--${name}: (#\\w+);`).exec(colours)![1]);

		expect(manifestOf(manifest).background_color).toBe(colour('page'));
		expect(manifestOf(manifest).theme_color).toBe(colour('header'));
	});

	it('differs only in colours, so the phone sees one app', () => {
		const [first, ...others] = THEMES.map(({ manifest }) => ({
			...manifestOf(manifest),
			background_color: '',
			theme_color: ''
		}));

		expect(first.id).toBe(first.start_url);
		others.forEach(other => expect(other).toEqual(first));
	});
});
