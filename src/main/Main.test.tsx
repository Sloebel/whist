import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route } from 'react-router-dom';
import Main from './Main';
import { FakeDatabase } from '../test-utils/fake-database';

const mockDatabase = new FakeDatabase();

vi.mock('../firebase', () => ({
	fire: { auth: () => ({ currentUser: { uid: 'ace' } }), database: () => ({ ref: mockDatabase.ref }) },
	auth: {}
}));
vi.mock('../authentication/withAuthorization', () => ({ default: () => (component: unknown) => component }));
vi.mock('./MainMenu', () => ({ default: () => null }));

interface IGame {
	key: string;
	league: number;
	status?: string;
	round?: number;
	players?: string[];
}

// Game keys sort by the time the game was started. Each game's number is ten times its league's.
function openMenu(games: IGame[]) {
	const data: any = { leagues: { list: {} }, leagueGames: {}, games: {} };

	games.forEach(({ key, league, status = 'ACTIVE', round, players = ['ace'] }) => {
		data.leagues.list[`_${league}`] = {
			leagueID: league,
			title: `League ${league}`,
			active: true,
			players: players.map(key => ({ key }))
		};
		data.leagueGames[`_${league}`] = { ...data.leagueGames[`_${league}`], [key]: { gameID: league * 10, status } };
		data.games[key] = { currentRound: round };
	});
	mockDatabase.reset(data);

	render(
		<MemoryRouter>
			<Route component={Main} />
			<Route render={({ location }) => <div data-testid="path">{location.pathname}</div>} />
		</MemoryRouter>
	);
}

const path = () => screen.getByTestId('path').textContent;
const otherGames = () => screen.queryAllByRole('button', { name: /round/ }).map(({ textContent }) => textContent);

it('shows one game without a list', async () => {
	openMenu([{ key: 'a', league: 1, round: 6 }]);

	expect(await screen.findByText('League 1')).toBeInTheDocument();
	expect(screen.getByText('Game 10, round 6')).toBeInTheDocument();
	expect(screen.queryByText('Also in progress')).not.toBeInTheDocument();

	fireEvent.click(screen.getByText('Continue game'));
	expect(path()).toBe('/league/1/game/10');
});

it('puts the newest game in the card and opens the others from the list', async () => {
	openMenu([
		{ key: 'b', league: 1, round: 3 },
		{ key: 'c', league: 2, round: 9 },
		{ key: 'a', league: 3 }
	]);

	expect(await screen.findByRole('heading', { name: 'League 2' })).toBeInTheDocument();
	expect(otherGames()).toEqual(['League 1Game 10, round 3', 'League 3Game 30, round 1']);

	fireEvent.click(screen.getByText('League 1'));
	expect(path()).toBe('/league/1/game/10');
});

it('lists three other games at most, without the oldest', async () => {
	openMenu(['e', 'd', 'c', 'b', 'a'].map((key, i) => ({ key, league: i + 1, round: 1 })));

	expect(await screen.findByRole('heading', { name: 'League 1' })).toBeInTheDocument();
	expect(otherGames()).toHaveLength(3);
	expect(screen.queryByText('League 5')).not.toBeInTheDocument();
});

it('leaves out finished games, other people\'s leagues and older games of the same league', async () => {
	openMenu([
		{ key: 'a', league: 1, round: 2 },
		{ key: 'b', league: 1, round: 5 },
		{ key: 'c', league: 2, status: 'FINISHED' },
		{ key: 'd', league: 3, players: ['bluff'] }
	]);

	expect(await screen.findByText('Game 10, round 5')).toBeInTheDocument();
	expect(otherGames()).toEqual([]);
});

it('says so when there is no game in progress', async () => {
	openMenu([{ key: 'a', league: 1, status: 'FINISHED' }]);

	expect(await screen.findByText('No game in progress')).toBeInTheDocument();
	expect(screen.getByText('Resume a league to start a new game.')).toBeInTheDocument();
});
