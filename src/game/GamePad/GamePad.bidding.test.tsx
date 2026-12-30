import React, { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { message } from 'antd';
import GamePad from './GamePad';
import { createEmptyRound } from '../../dataTemplates/gameTpl';
import { GameMode, IRoundData } from '../../models/IGameModel';
import { INPUT_MODE } from '../../constants/states';

// Describes how bidding works today.

jest.mock('../../firebase', () => ({ fire: {} }));
jest.mock('../../dialogs/Dialog', () => () => null);

const PLAYERS = ['Ace', 'Bluff', 'Clover', 'Dealer'].map((playerName, index) => ({ playerName, index }));

let saved: IRoundData;

interface Options {
	round?: number;
	device?: number;
	fluid?: boolean;
	data?: Partial<IRoundData>;
	cards?: string[];
}

// Shows the pad for one round and keeps the changes, as the database would.
function showPad(gameMode: GameMode, { round = 1, device = 0, fluid, data, cards = [] }: Options = {}) {
	const Game = () => {
		const [rounds, setRounds] = useState(() =>
			[...Array(13)].map((_, i) => ({ ...createEmptyRound(i + 1, gameMode), ...(i + 1 === round ? data : {}) }))
		);
		saved = rounds[round - 1];

		return (
			<GamePad
				gameMode={gameMode}
				ownCardsState={gameMode === 'remote' ? cards : undefined}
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
const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));
const bids = () => [saved.bid0, saved.bid1, saved.bid2, saved.bid3];

let warnings: string[];

beforeEach(() => {
	jest.useFakeTimers();
	warnings = [];
	jest.spyOn(message, 'warning').mockImplementation(((text: string) => void warnings.push(text)) as any);
	// Ant Design's grid needs it, and the test browser doesn't have it.
	window.matchMedia = () => ({ matches: false, addListener: () => undefined, removeListener: () => undefined } as any);
	window.HTMLMediaElement.prototype.play = () => Promise.resolve();
});

afterEach(() => {
	jest.useRealTimers();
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

describe('the middle of the table in a local game', () => {
	const trumpButton = () => document.querySelector('.trump-btn') as HTMLButtonElement;
	const bidsText = () => document.querySelector('.table-bids')?.textContent;

	it('asks for a trump, and stands out once there is a highest bidder', () => {
		showPad('local');
		expect(trumpButton().textContent).toContain('Choose trump');
		expect(trumpButton().className).not.toContain('btn-action');

		bid(0, 5);
		expect(trumpButton().className).toContain('btn-action');

		fireEvent.click(trumpButton());
		fireEvent.click(button('NT'));
		expect(saved.trump).toBe('NT');
		expect(trumpButton().textContent).toContain('Change');
		expect(trumpButton().className).not.toContain('btn-action');
	});

	it('shows only the trump while the tricks are counted', () => {
		showPad('local', { data: { trump: 'NT', inputMode: INPUT_MODE.WON } });
		expect(trumpButton().textContent).toBe('NT');
		expect(trumpButton().disabled).toBe(true);
	});

	it.each([
		['no bids yet', { segment: '' }, 'Bids: 0'],
		['some bids', { bid0: 6, bid1: 2, segment: -5 }, 'Bids: 8'],
		['all bids, under 13', { bid0: 6, bid1: 2, bid2: 0, bid3: 4, segment: -1 }, '1 under'],
		['all bids, over 13', { bid0: 6, bid1: 5, bid2: 0, bid3: 4, segment: 2 }, '2 over']
	])('sums up the bids: %s', (_, data, text) => {
		showPad('local', { data: data as Partial<IRoundData> });
		expect(bidsText()).toBe(text);
	});
});

describe('the table in an online game', () => {
	const bidsText = () => document.querySelector('.segment')?.textContent;

	it('adds up the bids while bidding', () => {
		showPad('remote', { data: { bid0: 6, bid1: 2, highestBidder: 0, trump: 'NT' } });
		expect(bidsText()).toBe('Bids: 8');
	});

	it('shows the difference from 13 in the play', () => {
		const data = { bid0: 6, bid1: 2, bid2: 0, bid3: 4, segment: -1, inputMode: INPUT_MODE.WON };
		showPad('remote', { data });
		expect(bidsText()).toBe('Bids: -1');
	});

	it('moves the thrown cards with the table when the screen changes', () => {
		let tableTop = 100;
		const offsetTop = jest.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(() => tableTop);
		// The card is clicked inside its positioned parent, which the test browser does not know.
		const parent = jest.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(() => document.body);
		showPad('remote', {
			cards: ['14-S'],
			data: { bid0: 6, bid1: 2, bid2: 0, bid3: 4, segment: -1, highestBidder: 0, trump: 'NT' }
		});
		const cardTop = () => parseFloat((document.querySelector('.thrown-card') as HTMLElement).style.top);
		fireEvent.click(screen.getByRole('switch'));
		fireEvent.click(document.querySelector('.play-card') as HTMLElement);
		fireEvent.click(document.querySelector('.play-card') as HTMLElement);
		const before = cardTop();

		tableTop = 60;
		fireEvent(window, new Event('resize'));
		expect(cardTop()).toBe(before - 40);
		offsetTop.mockRestore();
		parent.mockRestore();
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
