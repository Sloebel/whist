// npm run start:mock  local emulators with invented data (needs Java)
// npm run start:real  the live Firebase project
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const FIREBASE_TOOLS = 'firebase-tools@16.0.1';
const JAVA_VERSION = 25;

const root = path.join(__dirname, '..');
const mode = process.argv[2];

function stop(message) {
	console.error(`\n${message}\n`);
	process.exit(1);
}

function run(command, args, options = {}) {
	const child = spawn(command, args, { cwd: root, stdio: 'inherit', ...options });
	child.on('exit', code => process.exit(code || 0));
}

function startReal() {
	const envFiles = ['.env', '.env.local', '.env.development', '.env.development.local'];

	if (!process.env.REACT_APP_DATABASE_URL && !envFiles.some(file => fs.existsSync(path.join(root, file)))) {
		stop('No .env file found. Real mode needs the Firebase settings (REACT_APP_...) in .env.');
	}

	console.log("\nREAL DATA. Everything you change here changes your friends' games.\n");
	run(process.execPath, [require.resolve('react-app-rewired/bin/index.js'), 'start'], {
		env: { ...process.env, REACT_APP_DATA_MODE: 'real' }
	});
}

function startMock() {
	const java = spawnSync('java', ['-version'], { encoding: 'utf8' });
	const version = Number((/version "(\d+)/.exec(`${java.stderr}${java.stdout}`) || [])[1] || 0);

	if (version < JAVA_VERSION) {
		stop(
			`Mock mode needs Java ${JAVA_VERSION} or newer for the database emulator (found: ${version || 'none'}).\n` +
				`On Windows: winget install EclipseAdoptium.Temurin.${JAVA_VERSION}.JDK\nThen open a new terminal and try again.`
		);
	}

	if (!fs.existsSync(path.join(root, 'functions/node_modules'))) {
		stop('The functions packages are missing. Run: npm --prefix functions ci');
	}

	const build = spawnSync('npm --prefix functions run build', { cwd: root, stdio: 'inherit', shell: true });
	if (build.status !== 0) stop('The functions did not compile.');

	// Project ids that start with "demo-" can never reach a real Firebase project.
	run(
		`npx --yes ${FIREBASE_TOOLS} emulators:exec --ui --config firebase.mock.json --project demo-whist "node mock/run.js"`,
		[],
		{ shell: true }
	);
}

if (mode === 'real') startReal();
else if (mode === 'mock') startMock();
else stop('Usage: node scripts/start.js mock|real');
