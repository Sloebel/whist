import { defineConfig } from '@playwright/test';

export default defineConfig({
	testDir: '.',
	outputDir: 'results',
	reporter: [['list'], ['html', { outputFolder: 'report', open: 'never' }]],
	timeout: 40 * 60 * 1000, // each fallen round 13 adds a round. A stuck game is noticed after 30 seconds
	workers: 1,
	use: {
		channel: 'chrome', // the installed Chrome, so there is no browser to download
		viewport: { width: 900, height: 1000 },
		actionTimeout: 15000,
		screenshot: 'only-on-failure',
		// Only the list of steps. Recording the pages too takes gigabytes for a game this long.
		trace: { mode: 'retain-on-failure', screenshots: false, snapshots: false }
	},
	webServer: {
		command: 'node scripts/start.js mock',
		cwd: '..',
		url: 'http://localhost:3000/whist',
		// A game that is already open must not be touched, and the test needs fresh data.
		reuseExistingServer: false,
		timeout: 5 * 60 * 1000,
		env: { BROWSER: 'none', CI: '' }
	}
});
