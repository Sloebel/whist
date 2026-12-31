# Taking pictures and clips

`scripts/clip.mjs` signs in to the mock app in the installed Chrome, takes pictures and records clips. Write a short script outside the repo and import it by its full path:

```js
import { pathToFileURL } from 'node:url';
const { launch, signIn, record, tap } = await import(pathToFileURL(process.env.CLIP));

const browser = await launch();
const ace = await signIn(browser, 'ace', { theme: 'classic', width: 390, height: 680 });

await ace.screenshot({ path: 'menu.png' });

const clip = record({ Ace: ace });
await clip.say('Ace opens the list of leagues');
await tap(ace, 'button', 'Resume League');
await clip.say('BUG: the list is empty', 3000);
await clip.save('before.mp4');
await browser.close();
```

- **Players:** `ace`, `bluff`, `clover`, `dealer`. `record({ Ace: ace, Bluff: bluff })` shows them side by side.
- **Captions:** `say(text, ms)` shows a caption for that long. Captions that start with `BUG` are red, and with `Fixed` green.
- **Length:** aim for less than 30 seconds. Skip what doesn't matter, for example by writing to the mock database, and say so in a caption.
- **Checking a clip:** `save` also writes `before.mp4.png`, with frames from the whole clip. Look at that picture before uploading.
- **Setting up a situation:** the mock database accepts writes with the header `Authorization: Bearer owner`. `browser-test/game.spec.mjs` has examples, and also plays whole rounds.

Run the app for the "before" from a worktree of `origin/master`, and for the "after" from the branch. Both need `npm ci` and `npm --prefix functions ci`. Start each with `BROWSER=none npm start`, and stop only what you started.

## Ports in use

The mock app uses 3000 (app), 4000, 5001, 9000 and 9099. To run next to another session, change the ports in your own worktree and **don't commit it**:

| File | Change |
| --- | --- |
| `firebase.mock.json` | The four emulator ports. Also add `"hub": { "port": 4410 }` and `"logging": { "port": 4510 }` |
| `src/firebase/fire.ts` | The database, sign-in and functions ports |
| `vite.config.mts` | 3000 |
| `browser-test/game.spec.mjs`, `browser-test/playwright.config.mjs` | 3000 and 9000, only for the browser test |

For `clip.mjs`, set `APP_URL`, for example `http://localhost:3100/whist`. Before committing, undo the changes and check `git diff` for the new numbers.
