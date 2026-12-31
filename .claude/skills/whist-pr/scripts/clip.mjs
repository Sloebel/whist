// Pictures and clips of the mock app: ../references/pictures.md
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const APP = process.env.APP_URL || 'http://localhost:3000/whist';
const PASSWORD = 'whist123'; // every mock player, see mock/seed-data.js
const GAP = 24;
const TOP = 96;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export const launch = () => chromium.launch({ channel: 'chrome' });

/** Taps the top visible element with exactly this text. */
export const tap = (page, selector, text) =>
	page.locator(selector).filter({ hasText: new RegExp(`^\\s*${text}\\s*$`), visible: true }).last().click();

export async function signIn(browser, player, { theme = 'calm', width = 390, height = 680 } = {}) {
	const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
	await context.addInitScript(id => localStorage.getItem('theme') || localStorage.setItem('theme', id), theme);
	// The red Firebase banner covers the bottom of the screen. Players never see it.
	await context.addInitScript(() =>
		document.addEventListener('DOMContentLoaded', () => {
			const style = document.createElement('style');
			style.textContent = '.firebase-emulator-warning { display: none !important; }';
			document.head.append(style);
		})
	);

	const page = await context.newPage();
	await page.goto(`${APP}/login`);
	await page.getByPlaceholder('email').fill(`${player}@whist.test`);
	await page.getByPlaceholder('password').fill(PASSWORD);
	await page.locator('button[type=submit]').click();
	// The button is grey until the leagues are loaded.
	await page.locator('button:enabled', { hasText: 'Resume League' }).waitFor({ timeout: 60000 });
	await page.getByText('Looking for your game').waitFor({ state: 'hidden' });
	await sleep(1000); // the header is still moving

	// Never record the live app, which has real players in it.
	if ((await page.locator('.data-mode-badge').textContent()) !== 'Mock data') throw new Error('This is not the mock app');

	return page;
}

/** Records pages side by side, named by the keys of `players`. */
export function record(players) {
	const names = Object.keys(players);
	const pages = Object.values(players);
	const frames = [];
	const started = Date.now();
	let caption = '';
	let recording = true;

	const loop = (async () => {
		while (recording) {
			const frame = { time: Date.now() - started, caption };
			frame.images = await Promise.all(
				pages.map(async page => (await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64'))
			);
			frames.push(frame);
			await sleep(50);
		}
	})();
	loop.catch(() => undefined); // reported by save()

	return {
		async say(text, ms = 2000) {
			caption = text;
			await sleep(ms);
		},
		async save(file) {
			recording = false;
			await loop;

			const context = await pages[0].context().browser().newContext();
			try {
				const { video, sheet } = await encode(await context.newPage(), names, pages.map(page => page.viewportSize()), frames);
				writeFileSync(file, Buffer.from(video, 'base64'));
				writeFileSync(`${file}.png`, Buffer.from(sheet, 'base64'));
				console.log(`${file}: ${Math.round(frames.at(-1).time / 1000)} s, ${Math.round((video.length * 0.75) / 1024)} KB. Look at ${file}.png`);
			} finally {
				await context.close();
			}
		}
	};
}

// Chrome makes the video itself, so nothing else has to be installed.
async function encode(page, names, sizes, frames) {
	const even = size => size + (size % 2); // H.264 needs even sizes
	const width = even(Math.max(520, sizes.reduce((sum, size) => sum + size.width + GAP, GAP)));
	const height = even(Math.max(...sizes.map(size => size.height)) + TOP + GAP);

	await page.evaluate(() => (window.frames_ = []));
	for (let i = 0; i < frames.length; i += 40) {
		await page.evaluate(part => void window.frames_.push(...part), frames.slice(i, i + 40));
	}

	return page.evaluate(
		async ({ names, sizes, width, height, GAP, TOP }) => {
			const decode = async data => createImageBitmap(await (await fetch(`data:image/jpeg;base64,${data}`)).blob());
			const toBase64 = async blob => {
				const url = await new Promise(resolve => {
					const reader = new FileReader();
					reader.onload = () => resolve(reader.result);
					reader.readAsDataURL(blob);
				});
				return url.slice(url.indexOf('base64,') + 7);
			};
			const frames = [];
			for (const frame of window.frames_) frames.push({ ...frame, images: await Promise.all(frame.images.map(decode)) });

			const canvas = Object.assign(document.createElement('canvas'), { width, height });
			const context = canvas.getContext('2d');
			const left = (width - sizes.reduce((sum, size) => sum + size.width + GAP, -GAP)) / 2;

			const draw = ({ caption, images }) => {
				context.fillStyle = '#20242b';
				context.fillRect(0, 0, width, height);
				context.textAlign = 'center';
				context.font = '600 20px system-ui';
				context.fillStyle = caption.startsWith('BUG') ? '#ff8a80' : caption.startsWith('Fixed') ? '#8ce99a' : '#fff';
				context.fillText(caption, width / 2, 38, width - GAP);

				let x = left;
				images.forEach((image, i) => {
					context.fillStyle = '#ffd166';
					context.fillText(names[i], x + sizes[i].width / 2, 80);
					context.drawImage(image, x, TOP, sizes[i].width, sizes[i].height);
					x += sizes[i].width + GAP;
				});
			};

			// Twelve frames in one picture, to check the clip without playing it.
			const scale = 0.5;
			const sheet = Object.assign(document.createElement('canvas'), { width: width * scale * 4, height: height * scale * 3 });
			for (let i = 0; i < 12; i++) {
				draw(frames[Math.round((i / 11) * (frames.length - 1))]);
				sheet.getContext('2d').drawImage(canvas, (i % 4) * width * scale, Math.floor(i / 4) * height * scale, width * scale, height * scale);
			}

			draw(frames[0]);
			const recorder = new MediaRecorder(canvas.captureStream(25), {
				mimeType: 'video/mp4;codecs=avc1.42E01F',
				videoBitsPerSecond: 1500000
			});
			const chunks = [];
			recorder.ondataavailable = event => chunks.push(event.data);
			const stopped = new Promise(resolve => (recorder.onstop = resolve));
			recorder.start();

			const start = performance.now();
			await new Promise(resolve => {
				const timer = setInterval(() => {
					const time = performance.now() - start;
					draw(frames.findLast(frame => frame.time <= time) || frames[0]);
					if (time > frames.at(-1).time + 500) {
						clearInterval(timer);
						resolve();
					}
				}, 40);
			});
			recorder.stop();
			await stopped;

			return {
				video: await toBase64(new Blob(chunks)),
				sheet: await toBase64(await new Promise(resolve => sheet.toBlob(resolve)))
			};
		},
		{ names, sizes, width, height, GAP, TOP }
	);
}
