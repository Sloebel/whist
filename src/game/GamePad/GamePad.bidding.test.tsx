import React, { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { message } from 'antd';
import GamePad from './GamePad';
import { createEmptyRound } from '../../dataTemplates/gameTpl';
import { GameMode, IRoundData } from '../../models/IGameModel';

// Describes how bidding works today.

vi.mock('../../firebase', () => ({ fire: {} }));
vi.mock('../../dialogs/Dialog', () => ({ default: () => null }));

const PLAYERS = ['Ace', 'Bluff', 'Clover', 'Dealer'].map((playerName, index) => ({ playerName, index }));

let saved: IRoundData;

interface Options {
	round?: number;
	device?: number;
	fluid?: boolean;
	data?: Partial<IRoundData>;
}

// Shows the pad for one round and keeps the changes, as the database would.
function showPad(gameMode: GameMode, { round = 1, device = 0, fluid, data }: Options = {}) {
	const Game = () => {
		const [rounds, setRounds] = useState(() =>
			[...Array(13)].map((_, i) => ({ ...createEmptyRound(i + 1, gameMode), ...(i + 1 === round ? data : {}) }))
		);
		saved = rounds[round - 1];

		return (
			<GamePad
				gameMode={gameMode}
				ownCardsState={gameMode === 'remote' ? [] : undefined}
				currentRound={round}
				allRounds={rounds}
				players={PLAYERS}
				devicePlayerIndex={device}
				isDealer
				fluidHighestBidderEnabled={fluid}
				onCardThrown={() => undefined}
				onChange={row => setRounds(all => all.map(item => (item.round === round ? row : item)))}
			/>
		);
	};

	render(<Game />);
}

const button = (name: number | string) => screen.getByRole('button', { name: String(name) }) as HTMLButtonElement;
const choosePlayer = (seat: number) => fireEvent.click(screen.getAllByRole('radio').find(isSeat(seat)) as HTMLElement);
const isSeat = (seat: number) => (radio: HTMLElement) => (radio as HTMLInputElement).value === String(seat);
const bid = (seat: number, number: number) => {
	choosePlayer(seat);
	fireEvent.click(button(number));
};
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const bids = () => [saved.bid0, saved.bid1, saved.bid2, saved.bid3];

let warnings: string[];

beforeEach(() => {
	vi.useFakeTimers();
	warnings = [];
	vi.spyOn(message, 'warning').mockImplementation(((text: string) => void warnings.push(text)) as any);
	// Ant Design's grid needs it, and the test browser doesn't have it.
	window.matchMedia = () => ({ matches: false, addListener: () => undefined, removeListener: () => undefined } as any);
	window.HTMLMediaElement.prototype.play = () => Promise.resolve();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('bidding in a local game', () => {
	it('needs an opening bid of at least 5', () => {
		showPad('local');
		bid(1, 4);
		expect(bids()).toEqual(['', '', '', '']);
		expect(warnings).toHaveLength(1);

		bid(1, 5);
		expect(bids()).toEqual(['', 5, '', '']);
		expect(saved.highestBidder).toBe(1);
	});

	it('goes around the table from the highest bidder', () => {
		showPad('local');
		bid(1, 6);
		bid(3, 2);
		expect(bids()).toEqual(['', 6, '', '']);

		bid(2, 0);
		bid(3, 2);
		bid(0, 1);
		expect(bids()).toEqual([1, 6, 0, 2]);
		expect(warnings).toHaveLength(1);
	});

	it('does not let a player change a bid after the next player has bid', () => {
		showPad('local');
		bid(0, 5);
		bid(1, 2);
		bid(0, 7);

		expect(bids()).toEqual([5, 2, '', '']);
		expect(warnings).toHaveLength(1);
	});

	it('stops the last bidder from making the total 13', () => {
		showPad('local');
		bid(0, 5);
		bid(1, 3);
		bid(2, 2);
		choosePlayer(3);

		expect(button(3).disabled).toBe(true);
		expect([0, 1, 2, 4, 5].map(number => button(number).disabled)).toEqual([false, false, false, false, false]);
	});

	it('lets the others make any bid', () => {
		showPad('local');
		bid(0, 9);
		choosePlayer(1);

		expect([0, 1, 2, 3, 4].some(number => button(number).disabled)).toBe(false);
	});

	it('saves a later bid of 5 or more, and asks if it is now the highest', () => {
		showPad('local');
		bid(0, 5);
		bid(1, 6);
		expect(bids()).toEqual([5, 6, '', '']);
		expect(saved.highestBidder).toBe(0);
		wait(500);
		expect(screen.getByText('Change Highest Bidder?')).toBeTruthy();

		// Saying yes clears the other bids.
		fireEvent.click(button('OK'));
		expect(bids()).toEqual(['', 6, '', '']);
		expect(saved.highestBidder).toBe(1);
	});

	it('takes bids in any order in round 13, and the highest bid leads', () => {
		showPad('local', { round: 13 });
		bid(2, 2);
		bid(0, 5);
		bid(1, 5);
		expect(saved.highestBidder).toBe(0);

		bid(3, 6);
		expect(bids()).toEqual([5, 5, 2, 6]);
		expect(saved.highestBidder).toBe(3);
		expect(warnings).toHaveLength(0);
	});
});

describe('bidding in an online game', () => {
	it('needs an opening bid of at least 5, then the next player bids', () => {
		showPad('remote');
		bid(0, 4);
		expect(bids()).toEqual(['', '', '', '']);
		expect(warnings).toHaveLength(1);

		fireEvent.click(button(5));
		expect(saved).toMatchObject({ bid0: 5, highestBidder: 0, currentBidder: 1 });
	});

	it('lets only the player whose turn it is bid', () => {
		const data = { highestBidder: 0, bid0: 5, trump: 'SPADE' };
		showPad('remote', { device: 2, data });

		expect(button(1).disabled).toBe(true);
	});

	it('starts the play after the last bid', () => {
		// Seat 3 is last. Its turn arrives after seat 2 bids.
		let bidOfClover: (() => void) | undefined;
		const Game = () => {
			const [round, setRound] = useState<IRoundData>({
				...createEmptyRound(1, 'remote'),
				...{ highestBidder: 0, trump: 'SPADE', bid0: 5, bid1: 3, currentBidder: 2 }
			});
			saved = round;
			bidOfClover = () => setRound(data => ({ ...data, bid2: 2, currentBidder: 3 }));

			return (
				<GamePad
					gameMode="remote"
					ownCardsState={[]}
					currentRound={1}
					allRounds={[round]}
					players={PLAYERS}
					devicePlayerIndex={3}
					onCardThrown={() => undefined}
					onChange={setRound}
				/>
			);
		};
		render(<Game />);
		act(() => bidOfClover?.());

		expect(button(3).disabled).toBe(true);
		fireEvent.click(button(4));
		expect(bids()).toEqual([5, 3, 2, 4]);
		expect(saved.inputMode).toBe('BID');

		wait(1500);
		expect(saved.inputMode).toBe('WON');
	});
});

describe('bidding for trump in an online game', () => {
	const passed = { passed: true as const };
	const entry = (number: number, trump: string) => ({ number, trump });
	const pad = (trumpBidding: IRoundData['trumpBidding']) => {
		showPad('remote', { fluid: true, data: { trumpBidding } });
		// The pad picks this device's own seat when something changes.
		fireEvent.click(button('sound'));
	};
	const highest = () => document.querySelector('.trump-highest-bidder')?.textContent;

	it('needs a bid of at least 5, and then a trump', () => {
		pad({});
		fireEvent.click(button(4));
		expect(warnings).toHaveLength(1);

		fireEvent.click(button(6));
		wait(500);
		fireEvent.click(button('NT'));
		expect(saved.trumpBidding).toEqual({ 0: entry(6, 'NT') });
		expect(saved.highestBidder).toBe('');
	});

	it('puts the larger number first, whatever the trump', () => {
		pad({ 1: entry(6, 'NT'), 2: entry(7, 'CLUB') });
		expect(highest()).toContain('Clover');
	});

	it.each([
		['DIAMOND', 'CLUB'],
		['HART', 'DIAMOND'],
		['SPADE', 'HART'],
		['NT', 'SPADE']
	])('puts %s above %s for the same number', (higher, lower) => {
		pad({ 1: entry(6, higher), 2: entry(6, lower) });
		expect(highest()).toContain('Bluff');
	});

	it('lets the highest bidder confirm only after the other three pass', () => {
		pad({ 0: entry(6, 'HART'), 1: passed, 2: passed });
		expect(screen.queryByText('Confirm Bid')).toBeNull();
	});

	it('sets the trump, the opening bid and the next bidder when confirmed', () => {
		pad({ 0: entry(6, 'HART'), 1: passed, 2: passed, 3: passed });
		fireEvent.click(screen.getByText('Confirm Bid'));

		expect(saved).toMatchObject({ highestBidder: 0, bid0: 6, trump: 'HART', currentBidder: 1 });
		expect(saved.trumpBidding).toBeUndefined();
	});
});
