// npm run test:browser: starts the app on mock data, plays a game, and stops what it started.
import { spawn, spawnSync } from 'node:child_process';
import { createWriteStream, mkdirSync } from 'node:fs';
import { connect } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sleep } from './browser.mjs';
import { playGame } from './play.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const results = join(here, 'results');
const PORTS = [3000, 4000, 5001, 9000, 9099];
const START_LIMIT = 5 * 60 * 1000;

const isUsed = port =>
	new Promise(resolve => {
		const socket = connect(port, '127.0.0.1');
		const answer = used => () => {
			socket.destroy();
			resolve(used);
		};
		socket.once('connect', answer(true)).once('error', answer(false)).setTimeout(1000, answer(false));
	});

// A game that is already open must not be touched, and the test needs fresh data.
for (const port of PORTS) {
	if (await isUsed(port)) {
		console.error(`Port ${port} is in use. Stop the app or the emulators first, then try again.`);
		process.exit(1);
	}
}

mkdirSync(results, { recursive: true });
const appLog = join(results, 'app.log');
const { CI, ...env } = process.env; // with CI set, the app's server stops by itself
const app = spawn(process.execPath, [join(here, '../scripts/start.js'), 'mock'], {
	cwd: join(here, '..'),
	env: { ...env, BROWSER: 'none' },
	stdio: ['ignore', 'pipe', 'pipe'],
	detached: process.platform !== 'win32'
});
const log = createWriteStream(appLog);
app.stdout.pipe(log);
app.stderr.pipe(log);
let appStopped = false;
app.once('exit', () => (appStopped = true));

function stopApp() {
	if (appStopped) return;
	if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(app.pid), '/T', '/F'], { stdio: 'ignore' });
	else process.kill(-app.pid, 'SIGTERM');
}
process.once('exit', stopApp);
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => process.exit(1));

console.log('Starting the app on mock data...');
const isReady = () => fetch('http://localhost:3000/whist').then(response => response.ok, () => false);
const end = Date.now() + START_LIMIT;
while (!appStopped && Date.now() < end && !(await isReady())) await sleep(1000);

if (appStopped || !(await isReady())) {
	console.error(`The app did not start. See ${appLog}`);
	process.exit(1);
}

const problems = await playGame(results);
console.log(problems.length ? `\nFAILED: ${problems.length} problem(s)\n- ${problems.join('\n- ')}` : '\nPASSED');
process.exit(problems.length ? 1 : 0);
