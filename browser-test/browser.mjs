// Controls a separate, empty Chrome through its debugging port, so the test needs no extra packages.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const CHROME = [
	process.env.CHROME_PATH,
	'C:/Program Files/Google/Chrome/Application/chrome.exe',
	'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'/usr/bin/google-chrome',
	'/usr/bin/chromium'
].find(path => path && existsSync(path));

// Runs inside every page: finds things on screen, and records where each thrown card starts and ends.
function pageHelpers() {
	const visible = element => !!element && element.getClientRects().length > 0;
	const cards = () => [...document.querySelectorAll('.cards-container .play-card')];
	const moves = [];

	window.__test = {
		moves,
		visible,
		byText: (selector, text) =>
			[...document.querySelectorAll(selector)].find(element => visible(element) && element.textContent.trim() === text),
		hand: () =>
			cards().map(element => ({
				card: (element.querySelector('img').src.match(/(\d+-[CDHS])\./) || [])[1],
				disabled: element.classList.contains('disabled')
			})),
		card: name => cards().find(element => element.querySelector('img').src.includes(`/${name}.`))
	};

	new MutationObserver(changes => {
		for (const node of changes.flatMap(change => [...change.addedNodes])) {
			const card = node.classList?.contains('thrown-card') ? node : node.querySelector?.('.thrown-card');
			if (!card || card.__seen) continue;

			card.__seen = true;
			const start = card.getBoundingClientRect();
			setTimeout(() => {
				if (!card.isConnected) return;
				const end = card.getBoundingClientRect();
				moves.push(Math.round(start.left) !== Math.round(end.left) || Math.round(start.top) !== Math.round(end.top));
			}, 1200);
		}
	}).observe(document, { childList: true, subtree: true });
}

export async function openBrowser() {
	if (!CHROME) throw new Error('Google Chrome was not found. Set CHROME_PATH to its location.');

	const profile = mkdtempSync(join(tmpdir(), 'whist-browser-test-'));
	const options = [
		'--headless=new',
		'--remote-debugging-port=0',
		`--user-data-dir=${profile}`,
		'--no-first-run',
		'--no-default-browser-check',
		'--disable-background-timer-throttling',
		'--disable-renderer-backgrounding',
		'--disable-backgrounding-occluded-windows',
		'--disable-background-networking',
		'--mute-audio',
		'--window-size=900,1000',
		'about:blank'
	];
	const chrome = spawn(CHROME, options, { stdio: 'ignore' });
	const portFile = join(profile, 'DevToolsActivePort');
	let address;

	for (let i = 0; i < 200 && !address; i++) {
		await sleep(100);
		const [port, path] = existsSync(portFile) ? readFileSync(portFile, 'utf8').trim().split(/\r?\n/) : [];
		if (path) address = `ws://127.0.0.1:${port}${path}`;
	}
	if (!address) {
		chrome.kill();
		throw new Error('Chrome did not start.');
	}

	const socket = new WebSocket(address);
	await new Promise((resolve, reject) => Object.assign(socket, { onopen: resolve, onerror: reject }));

	const waiting = new Map();
	const seen = { hosts: new Set(), crashes: [], refused: [] };
	let lastId = 0;

	socket.onmessage = ({ data }) => {
		const { id, error, result, method, params } = JSON.parse(data);

		if (id) {
			const { resolve, reject } = waiting.get(id);
			waiting.delete(id);
			return error ? reject(new Error(error.message)) : resolve(result);
		}

		const url = { 'Network.requestWillBeSent': params.request?.url, 'Network.webSocketCreated': params.url }[method] || '';
		if (/^(http|ws)/.test(url)) seen.hosts.add(new URL(url).hostname);

		if (method === 'Runtime.exceptionThrown') {
			const { exception, text } = params.exceptionDetails;
			seen.crashes.push(exception?.description?.split('\n')[0] || text);
		}
		if (method === 'Runtime.consoleAPICalled') {
			const text = params.args.map(arg => arg.value ?? arg.description ?? '').join(' ');
			if (/permission.denied|unspecified index|already exists/i.test(text)) seen.refused.push(text.slice(0, 200));
		}
	};

	const send = (method, params = {}, sessionId) =>
		new Promise((resolve, reject) => {
			waiting.set(++lastId, { resolve, reject });
			socket.send(JSON.stringify({ id: lastId, method, params, sessionId }));
		});

	async function openPage(name) {
		const { targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow: true });
		const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
		const toPage = (method, params) => send(method, params, sessionId);

		for (const domain of ['Page', 'Runtime', 'Network']) await toPage(`${domain}.enable`);
		await toPage('Emulation.setFocusEmulationEnabled', { enabled: true });
		await toPage('Page.addScriptToEvaluateOnNewDocument', { source: `(${pageHelpers})()` });

		const page = {
			name,
			goto: url => toPage('Page.navigate', { url }),
			async read(expression) {
				const { result, exceptionDetails } = await toPage('Runtime.evaluate', {
					expression,
					returnByValue: true,
					awaitPromise: true
				});
				if (exceptionDetails) throw new Error(`${name}: ${exceptionDetails.exception?.description || exceptionDetails.text}`);
				return result.value;
			},
			async until(expression, what, ms = 15000) {
				for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) {
					if (await page.read(`!!(${expression})`).catch(() => false)) return true;
				}
				throw new Error(`${name}: timed out waiting for ${what}`);
			},
			click: (element, what, ms) =>
				page.until(`(() => { const e = ${element}; if (!e || e.disabled) return false; e.click(); return true; })()`, what, ms),
			async type(selector, text) {
				await page.until(`(e => e && (e.focus(), true))(document.querySelector('${selector}'))`, selector);
				await toPage('Input.insertText', { text });
			},
			async screenshot(file) {
				const { data } = await toPage('Page.captureScreenshot', { format: 'jpeg', quality: 70 });
				writeFileSync(file, Buffer.from(data, 'base64'));
			}
		};

		return page;
	}

	async function close() {
		const closed = new Promise(resolve => chrome.once('exit', resolve));
		await Promise.race([send('Browser.close').catch(() => undefined), sleep(3000)]);
		await Promise.race([closed, sleep(5000)]);
		chrome.kill();
		rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
	}

	return { openPage, close, seen };
}
