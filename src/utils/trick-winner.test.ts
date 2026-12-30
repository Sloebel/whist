import { calcIfRoundFell, calculateHandWinner, cardsList, dealCards } from './game-utils';
import { IRoundData } from '../models/IGameModel';

jest.mock('../firebase', () => ({ fire: {} }));

const winnerOf = (trump: string, ...cards: string[]) => {
	const thrownCards = cards.map((card, i) => ({ player: (i + 1) % 4, card }));

	return calculateHandWinner({ trump, currentHand: 1, handsState: { 1: { thrownCards } } } as unknown as IRoundData).card;
};

describe('who wins a trick', () => {
	it('is the highest card of the suit that was led', () => {
		expect(winnerOf('NT', '9-H', '14-S', '12-H', '2-H')).toBe('12-H');
	});

	it('compares cards as numbers', () => {
		expect(winnerOf('NT', '9-H', '10-H', '2-H', '3-H')).toBe('10-H');
	});

	it('is any trump over the suit that was led', () => {
		expect(winnerOf('CLUB', '14-H', '2-C', '13-H', '12-H')).toBe('2-C');
	});

	it('is the highest trump when there are several', () => {
		expect(winnerOf('DIAMOND', '14-H', '3-D', '11-D', '14-S')).toBe('11-D');
	});
});

it('deals 13 different cards to each player', () => {
	const hands = dealCards(['a', 'b', 'c', 'd'].map(key => ({ key, nickname: key })));

	expect(Object.values(hands).map(hand => hand.length)).toEqual([13, 13, 13, 13]);
	expect(Object.values(hands).flat().sort()).toEqual([...cardsList].sort());
});

it('does not call a round fallen before every player has a bid and a result', () => {
	const round = { bid0: 1, won0: 2, bid1: 1, won1: 2, bid2: 1, won2: 2, bid3: 1, won3: '' } as unknown as IRoundData;

	expect(calcIfRoundFell(round)).toBe(false);
	expect(calcIfRoundFell({ ...round, won3: 2 })).toBe(true);
});
