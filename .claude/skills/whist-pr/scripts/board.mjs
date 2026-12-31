// The project board and what is live.
//   node board.mjs move <issue> <Backlog|Next|In progress|In review|Done>
//   node board.mjs status
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const OWNER = 'Sloebel';
const REPO = `${OWNER}/whist`;
const BOARD = '1';
const INSTALLED = 'C:/Program Files/GitHub CLI/gh.exe';
const GH = existsSync(INSTALLED) ? INSTALLED : 'gh';

const run = (command, args) => execFileSync(command, args, { encoding: 'utf8', maxBuffer: 1e8 }).trim();
const gh = (...args) => run(GH, args);
const ghJson = (...args) => JSON.parse(gh(...args));

const getItems = () => ghJson('project', 'item-list', BOARD, '--owner', OWNER, '--limit', '1000', '--format', 'json').items;

function move(issue, status) {
	const field = ghJson('project', 'field-list', BOARD, '--owner', OWNER, '--format', 'json').fields.find(({ name }) => name === 'Status');
	const option = field.options.find(({ name }) => name.toLowerCase() === status.toLowerCase());
	if (!option) throw new Error(`"${status}" is not one of: ${field.options.map(({ name }) => name).join(', ')}`);

	const { state, url } = ghJson('issue', 'view', issue, '--repo', REPO, '--json', 'state,url');
	if (option.name === 'Done' && state !== 'CLOSED') throw new Error(`Issue ${issue} is still open`);

	// Adding an issue that is already on the board returns its card.
	const { id } = ghJson('project', 'item-add', BOARD, '--owner', OWNER, '--url', url, '--format', 'json');
	const project = ghJson('project', 'view', BOARD, '--owner', OWNER, '--format', 'json').id;
	gh('project', 'item-edit', '--id', id, '--project-id', project, '--field-id', field.id, '--single-select-option-id', option.id);
	console.log(`Issue ${issue}: ${option.name}`);
}

function showStatus() {
	run('git', ['fetch', '--quiet', 'origin']);

	console.log('Board, without Done:');
	for (const { content, status } of getItems()) {
		if (status === 'Done') continue;
		// Drafts can be about security problems, so their titles stay out of logs and answers.
		console.log(`  ${status || 'NO STATUS'}: ${content.number ? `${content.number} ${content.title}` : 'private draft'}`);
	}

	console.log('Open pull requests:');
	for (const pr of ghJson('pr', 'list', '--repo', REPO, '--json', 'number,title,mergeable,statusCheckRollup')) {
		const checks = pr.statusCheckRollup.map(({ name, status, conclusion }) => `${name}: ${(conclusion || status).toLowerCase()}`);
		console.log(`  ${pr.number} ${pr.title}\n    ${[pr.mergeable.toLowerCase(), ...checks].join(', ')}`);
	}

	const [deploy] = ghJson('run', 'list', '--repo', REPO, '--workflow', 'deploy.yml', '--status', 'success', '--limit', '1', '--json', 'headSha,createdAt');
	const range = `${deploy.headSha}..origin/master`;
	const waiting = run('git', ['log', '--format=  %s', range]);
	console.log(`Last deploy: ${deploy.createdAt}. Merged since:\n${waiting || '  nothing'}`);
	if (waiting) console.log(`Function changed: ${run('git', ['diff', '--name-only', range, '--', 'functions']) ? 'yes' : 'no'}`);
}

const [action, issue, ...status] = process.argv.slice(2);

try {
	if (action === 'move' && /^\d+$/.test(issue) && status.length) move(issue, status.join(' '));
	else if (action === 'status') showStatus();
	else throw new Error('Use: board.mjs move <issue> <status>, or board.mjs status');
} catch (error) {
	console.error(error.stderr || error.message);
	process.exitCode = 1;
}
