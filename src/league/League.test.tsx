import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route } from 'react-router-dom';
import League from './League';
import LeagueService from '../services/LeagueSrv';
import { FakeDatabase } from '../test-utils/fake-database';
import { GameMode } from '../models/IGameModel';

const mockDatabase = new FakeDatabase();
const BLOCKED_BY = 'leagues/list/_1/blockedBy';

vi.mock('../firebase', () => ({
	fire: { auth: () => ({ currentUser: { uid: 'bluff' } }), database: () => ({ ref: mockDatabase.ref }) }
}));
vi.mock('../authentication/withAuthorization', () => ({ default: () => (component: unknown) => component }));
vi.mock('../game/GameTab', () => ({ default: () => null }));
vi.mock('../leagueSummary/LeagueSummary', () => ({ default: () => null }));
vi.mock('../dialogs/Dialog', () => ({
	default: ({ dialogProps }: { dialogProps: { onAfterClose: (mode: GameMode) => void } }) => (
		<>
			<button onClick={() => dialogProps.onAfterClose('local' as GameMode)}>Frontal</button>
			<button onClick={() => dialogProps.onAfterClose('remote' as GameMode)}>OnLine</button>
		</>
	)
}));

const players = ['ace', 'bluff', 'clover', 'dealer'].map(key => ({ key, nickname: key }));
const games = (): any[] => Object.values(mockDatabase.get('leagueGames/_1') || {});
const newGame = () => screen.getByText('New Game').closest('li') as HTMLElement;
const isGrey = () => newGame().getAttribute('aria-disabled') === 'true';

function openLeague({ status = 'FINISHED', blockedBy }: { status?: string; blockedBy?: string } = {}) {
	mockDatabase.reset({
		leagues: { list: { _1: { leagueID: 1, title: 'League', players, blockedBy } } },
		leagueGames: { _1: { game1: { gameID: 1, status } } }
	});
	// The database rule: while a player blocks the league, only that player can change it.
	mockDatabase.isAllowed = path =>
		!path.startsWith('leagues/list/_1') || ['bluff', null].includes(mockDatabase.get(BLOCKED_BY));

	return showLeague();
}

function showLeague() {
	const view = render(
		<MemoryRouter initialEntries={['/league/1']}>
			<Route path="/league/:leagueID" component={League} />
		</MemoryRouter>
	);
	fireEvent.click(view.container.querySelector('.drawer-handle') as Element);

	return view;
}

// The app shows this dialog twice, one on top of the other.
const findChoice = async (mode: string) => (await screen.findAllByText(mode))[0];

async function choose(mode: 'Frontal' | 'OnLine') {
	fireEvent.click(newGame());
	fireEvent.click(await findChoice(mode));
}

let everyoneJoins: () => void;

beforeEach(() => {
	vi.spyOn(console, 'error').mockImplementation(() => undefined);
	vi.spyOn(console, 'log').mockImplementation(() => undefined);
	vi
		.spyOn(LeagueService, 'invitePlayers')
		.mockImplementation(() => new Promise(resolve => (everyoneJoins = () => resolve(true))));
});

afterEach(() => vi.restoreAllMocks());

test('a frontal game starts and frees the league', async () => {
	openLeague();
	await choose('Frontal');

	await waitFor(() => expect(games()).toHaveLength(2));
	expect(games()[1]).toMatchObject({ gameID: 2, gameMode: 'local', status: 'ACTIVE' });
	expect(mockDatabase.get(BLOCKED_BY)).toBeNull();
});

test('an online game frees the league too, and the player who starts it is the dealer', async () => {
	openLeague();
	await choose('OnLine');
	expect(mockDatabase.get(BLOCKED_BY)).toBe('bluff');

	await act(async () => everyoneJoins());

	await waitFor(() => expect(games()).toHaveLength(2));
	expect(Object.values<any>(mockDatabase.get('games'))[0].dealer).toBe('bluff');
	expect(mockDatabase.get(BLOCKED_BY)).toBeNull();
});

test('New Game is grey while a game is running', () => {
	openLeague({ status: 'ACTIVE' });
	expect(isGrey()).toBe(true);

	act(() => void mockDatabase.update('leagueGames/_1/game1', { status: 'FINISHED' }));
	expect(isGrey()).toBe(false);
});

test('New Game is grey while the others join, also after leaving the page and coming back', async () => {
	const { unmount } = openLeague();
	await choose('OnLine');
	expect(isGrey()).toBe(true);

	unmount();
	showLeague();
	expect(isGrey()).toBe(true);

	await act(async () => everyoneJoins());
	await waitFor(() => expect(games()).toHaveLength(2));
});

test('a game does not start if another one started in the meantime', async () => {
	openLeague();
	await choose('OnLine');
	await mockDatabase.update('leagueGames/_1', { game2: { gameID: 2, status: 'ACTIVE' } });

	await act(async () => everyoneJoins());

	expect(await screen.findByText('Last Game is not finished yet!!')).toBeTruthy();
	expect(games()).toHaveLength(2);
	expect(mockDatabase.get(BLOCKED_BY)).toBeNull();
});

test('leaving the page with the dialog open frees the league', async () => {
	const { unmount } = openLeague();
	fireEvent.click(newGame());
	await findChoice('Frontal');
	expect(mockDatabase.get(BLOCKED_BY)).toBe('bluff');

	unmount();
	expect(mockDatabase.get(BLOCKED_BY)).toBeNull();
});

test("the player's own old block is cleared when the league opens", () => {
	openLeague({ blockedBy: 'bluff' });
	expect(mockDatabase.get(BLOCKED_BY)).toBeNull();
});

test('a player cannot start a game while another player is starting one', async () => {
	openLeague({ blockedBy: 'ace' });
	fireEvent.click(newGame());

	expect(await screen.findByText('One of the players is blocking!!')).toBeTruthy();
	expect(screen.queryByText('Frontal')).toBeNull();
	expect(mockDatabase.get(BLOCKED_BY)).toBe('ace');
	expect(isGrey()).toBe(false);
});
