import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameFromDeal, parseCards, viewFor, type Card, type GameState } from '../engine/index.ts';
import { bid, pass, run } from '../engine/testkit.ts';
import { bidTip, countHand, discardTip, partnerTip, trumpTip, type Tip } from '../app/learn.ts';
import { firstToSpeak, southMustDeclare } from '../app/states.ts';
import { DEFAULT_PREFS } from '../app/storage.ts';
import { renderTable } from './testkit.tsx';
import { WhySheet } from './WhySheet.tsx';

const ON = { prefs: { ...DEFAULT_PREFS, learn: true } };
const MOCKUP = [
  parseCards('JH AH 10H AC 9S 10D'),
  parseCards('10S JS QS KS AS 9H'),
  parseCards('QH KH 9D JD QD KD'),
  parseCards('AD 9C 10C JC QC KC'),
];
const mockupFirst = (): GameState => gameFromDeal({ hands: MOCKUP, dealer: 3 });
const mockupDeclares = (level: 4 | 5 | 7): GameState => run(mockupFirst(), bid(0, level), pass(1), pass(2), pass(3));

function dealSouth(south: string, dealer: 0 | 1 | 2 | 3) {
  const mine = parseCards(south);
  const rest: Card[] = Array.from({ length: 24 }, (_, c) => c).filter((c) => !mine.includes(c));
  return gameFromDeal({ hands: [mine, rest.slice(0, 6), rest.slice(6, 12), rest.slice(12)], dealer });
}

const show = (tip: Tip) => {
  const onClose = vi.fn();
  render(<WhySheet tip={tip} onClose={onClose} />);
  return { onClose, dialog: screen.getByRole('dialog') };
};
const bidOf = (state: GameState) => bidTip(viewFor(state, 0))!;
const headings = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
/** The table's rows as [first, second, third] texts. */
const rows = () => [...document.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent));
/** The texts of what follows a heading of the sheet, up to the next heading. */
const section = (heading: string) => {
  const out: string[] = [];
  let el = screen.getByRole('heading', { level: 3, name: heading }).nextElementSibling;
  for (; el !== null && el.tagName !== 'H3'; el = el.nextElementSibling) out.push(el.textContent ?? '');
  return out;
};

afterEach(cleanup);

describe('the count sheet (Learn mode 5.6)', () => {
  it('shows the sum, the table, the totals and the bid on the mockup hand', () => {
    const { dialog } = show(bidOf(mockupFirst()));
    expect(dialog).toHaveAccessibleName('How your hand counts');
    expect(dialog).toHaveTextContent('J♥︎ 1 · A♥︎ 1 · 10♥︎ ½ · A♣︎ 1 · partner 1 = 4½ → bid 4');
    expect(headings()).toEqual(['Each card, with ♥︎ as trump', 'Why this trump', 'From count to bid']);
    expect(rows()).toEqual([
      ['J♥︎', 'Right bower, the top trump', '1'],
      ['A♥︎', 'Ace of trump, with three or more trumps', '1'],
      ['10♥︎', 'Another trump', '½'],
      ['A♣︎', 'An ace, your only club', '1'],
      ['9♠︎ 10♦︎', 'Too low to take a trick', '0'],
      ['', 'Partner along', '+1'],
      ['', 'Your count', '4½'],
    ]);
    expect(dialog).toHaveTextContent('♠︎ 2 · ♥︎ 4½ · ♦︎ 3½ · ♣︎ 1 · no trump 3');
    expect(dialog).toHaveTextContent('4½ rounds down to a bid of 4.');
    expect(dialog).toHaveTextContent(
      'A rule of thumb. The computer players think each hand through more carefully, so now and then they bid differently.',
    );
  });
  it('shows a row for the deduction only when trumps are short', () => {
    show(bidOf(dealSouth('JS AS AH AD 9C 10H', 3)));
    expect(rows().map((r) => r[1])).toContain('Short of three trumps');
    expect(rows().find((r) => r[1] === 'Short of three trumps')![2]).toBe('−½');
    cleanup();
    show(bidOf(mockupFirst()));
    expect(rows().map((r) => r[1])).not.toContain('Short of three trumps');
  });
  it('gives the kings and queens that count only when the bidder leads at no trump a row of their own', () => {
    // With the left-hand player leading at no trump, the rule of thumb never names no trump on a hand that holds such a
    // card, so the tip is built by hand.
    const hand = parseCards('AS KS QS AH 9H 9D');
    const all = ([0, 1, 2, 3, 4] as const).map((t) => countHand(hand, t, false));
    show({ step: 'trump', trump: 4, best: all[4]!, all });
    expect(rows()).toEqual([
      ['A♠︎', 'An ace', '1'],
      ['A♥︎', 'An ace', '1'],
      ['K♠︎ Q♠︎', 'Counts only when the bidder leads at no trump', '0'],
      ['9♥︎ 9♦︎', 'Too low to take a trick', '0'],
      ['', 'Partner along', '+1'],
      ['', 'Your count', '3'],
    ]);
  });
  it('says at no trump which card counts and the heading says no trump', () => {
    const afterBid = run(dealSouth('AS AH AD AC 9S 9H', 3), bid(0, 4), pass(1), pass(2), pass(3));
    show(trumpTip(viewFor(afterBid, 0))!);
    expect(headings()[0]).toBe('Each card, at no trump');
  });
  it('shows the trump sentence for a trump tip, instead of From count to bid', () => {
    const { dialog } = show(trumpTip(viewFor(mockupDeclares(4), 0))!);
    expect(dialog).toHaveAccessibleName('How your hand counts');
    expect(headings()).toEqual(['Each card, with ♥︎ as trump', 'Why this trump', 'Naming the trump']);
    expect(dialog).toHaveTextContent('= 4½ with partner');
    expect(dialog).toHaveTextContent('Name the trump with the biggest count. Here that is ♥︎: 4½ with partner.');
    expect(headings()).not.toContain('From count to bid');
  });
  it('names a tie for the most under "Why this trump", for a bid tip and a trump tip', () => {
    const tied = dealSouth('JS 9H KH AH KC AC', 3);
    const declared = run(tied, bid(0, 3), pass(1), pass(2), pass(3));
    for (const tip of [bidOf(tied), trumpTip(viewFor(declared, 0))!]) {
      show(tip);
      expect(section('Why this trump')).toEqual([
        'Every trump is counted the same way, and ♥︎ counts the most. With partner: ♠︎ 3½ · ♥︎ 4½ · ♦︎ 2 · ♣︎ 4½ · no trump 3',
        '♥︎ and ♣︎ count the same; a tie goes to the first of ♠︎, ♥︎, ♦︎, ♣︎, no trump.',
      ]);
      cleanup();
    }
    show(bidOf(mockupFirst()));
    expect(section('Why this trump')).toHaveLength(1);
  });
  it.each([
    ['little pepper', firstToSpeak(), 'is little pepper: you ask for all six tricks'],
    ['a pass below the lowest', dealSouth('9S 10S 9H 10H 9D 10D', 3), 'is below the lowest bid of 3, so pass.'],
  ])('gives the sentence for %s', (_name, state, sentence) => {
    const { dialog } = show(bidOf(state));
    expect(dialog).toHaveTextContent(sentence);
  });
});

describe('the partner sheet (Learn mode 5.6)', () => {
  it('lays out both ways and the test games', () => {
    const afterBid = mockupDeclares(4);
    const { dialog } = show(partnerTip(viewFor(afterBid, 0))!);
    expect(dialog).toHaveAccessibleName('Partner or a card?');
    expect(headings()).toEqual([
      'Bring partner along: a bid of 1 to 4',
      'Take a card: a bid of 5, or little pepper',
      'Big pepper',
    ]);
    expect(dialog).toHaveTextContent('You bid 4 → bring partner along');
    expect(dialog).toHaveTextContent(
      "In the computer players' test games, a bid of 5 was made 76 times in 100 with a card, and 69 with partner along.",
    );
    expect(dialog).toHaveTextContent('You always play alone, and no card is passed.');
  });
  it('says take a card on a bid of 5', () => {
    const { dialog } = show(partnerTip(viewFor(southMustDeclare(5), 0))!);
    expect(dialog).toHaveTextContent('You bid 5 → take a card');
  });
});

describe('the discard sheet (Learn mode 5.6)', () => {
  it('gives the rule, the suit and what the partner hands over', () => {
    const { dialog } = show(discardTip(viewFor(mockupDeclares(5), 0), 1)!);
    expect(dialog).toHaveAccessibleName('Which card to discard');
    expect(dialog).toHaveTextContent(
      "the lowest card that isn't a trump or an ace, from the shortest suit that has one",
    );
    expect(dialog).toHaveTextContent('Discard 9♠︎.');
    expect(dialog).toHaveTextContent('Your spades are your shortest suit with a card to spare: 1 card.');
    expect(dialog).toHaveTextContent(
      'Then your partner hands you their highest trump, or with no trump their highest card.',
    );
  });
  it('says when every card is a trump or an ace', () => {
    const low = run(dealSouth('JC AC KC 9C AS AH', 3), bid(0, 4), pass(1), pass(2), pass(3));
    const { dialog } = show(discardTip(viewFor(low, 0), 3)!);
    expect(dialog).toHaveTextContent('Every card you hold is a trump or an ace, so the lowest trump goes.');
  });
});

describe('a sheet closes (Learn mode 5.6)', () => {
  it('has Close, and Escape', () => {
    const { onClose, dialog } = show(bidOf(mockupFirst()));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('Why? in the app (Learn mode 5.6)', () => {
  it('opens the count sheet, pauses the game and returns to the table with the tip', () => {
    const fake = renderTable(mockupFirst(), ON);
    fireEvent.click(screen.getByTestId('learn-line'));
    const dialog = screen.getByRole('dialog', { name: 'How your hand counts' });
    expect(fake.calls).toContainEqual(['pause']);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fake.calls.at(-1)).toEqual(['resume']);
    expect(screen.getByTestId('learn-line')).toBeVisible();
    expect(fake.sent()).toEqual([]);
  });
  it('opens the count sheet from the trump step, and the partner and discard sheets from theirs', () => {
    renderTable(mockupDeclares(5), ON);
    const centre = () => within(screen.getByTestId('centre'));
    /** Taps the line, finds the sheet it opens and what it says, and closes it. */
    const why = (title: string, says: string) => {
      fireEvent.click(screen.getByTestId('learn-line'));
      const dialog = screen.getByRole('dialog', { name: title });
      expect(dialog).toHaveTextContent(says);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).toBeNull();
    };
    why('How your hand counts', 'Name the trump with the biggest count. Here that is ♥︎');
    fireEvent.click(centre().getByRole('button', { name: /^Hearts/ }));
    why('Partner or a card?', 'You bid 5 → take a card');
    fireEvent.click(centre().getByRole('button', { name: /^Take a card/ }));
    why('Which card to discard', 'Discard 9♠︎.');
  });
  it('closes with the back gesture, which stays on the table', () => {
    const fake = renderTable(mockupFirst(), ON);
    fireEvent.click(screen.getByTestId('learn-line'));
    expect(screen.getByRole('dialog', { name: 'How your hand counts' })).toBeVisible();
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('learn-line')).toBeVisible();
    expect(fake.calls.at(-1)).toEqual(['resume']);
    expect(fake.sent()).toEqual([]);
  });
});
