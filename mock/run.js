// Runs inside `firebase emulators:exec`: fills the emulators, then starts the app.
const path = require('path');
const { spawn } = require('child_process');
const { PASSWORD, PLAYERS, createSeedData } = require('./seed-data');

const root = path.join(__dirname, '..');
const { FIREBASE_AUTH_EMULATOR_HOST: auth, FIREBASE_DATABASE_EMULATOR_HOST: database } = process.env;

// Without these the admin SDK would talk to real Firebase servers.
if (!auth || !database) {
	console.error('The emulators are not running. Use: npm run start:mock');
	process.exit(1);
}

const admin = require(path.join(root, 'functions/node_modules/firebase-admin'));

async function seed() {
	const app = admin.initializeApp({ projectId: 'demo-whist', databaseURL: `http://${database}?ns=demo-whist` });

	await Promise.all(
		PLAYERS.map(({ key, email, nickname }) =>
			app.auth().createUser({ uid: key, email, password: PASSWORD, displayName: nickname })
		)
	);
	await app.database().ref().set(createSeedData());
	await app.delete();
}

seed().then(
	() => {
		console.log('\nMOCK DATA. Nothing here touches the real games.');
		console.log(`Sign in as any of these, password ${PASSWORD}:`);
		PLAYERS.forEach(({ email }) => console.log(`  ${email}`));
		console.log('Each browser tab keeps its own player, so four tabs can play a full game.\n');

		const app = spawn(process.execPath, [require.resolve('react-app-rewired/bin/index.js'), 'start'], {
			cwd: root,
			stdio: 'inherit',
			env: { ...process.env, REACT_APP_DATA_MODE: 'mock' }
		});
		app.on('exit', code => process.exit(code || 0));
	},
	error => {
		console.error('Could not fill the emulators with mock data:', error);
		process.exit(1);
	}
);
