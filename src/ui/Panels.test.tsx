import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { viewFor } from '../engine/index.ts';
import { DEAL_A, bid, decide, discard, handover, pass, partner, run, trump } from '../engine/testkit.ts';
import { gameFromDeal } from '../engine/index.ts';
import { firstToSpeak, forcedDealer, southDecides, southHandsOver, southMustDeclare } from '../app/states.ts';
import { renderTable } from './testkit.tsx';

const centre = () => within(screen.getByTestId('centre'));
const buttons = () =>
  centre()
    .getAllByRole('button')
    .map((b) => b.textContent);
const tap = (name: string | RegExp) => fireEvent.click(centre().getByRole('button', { name }));
const chooseInDialog = (name: string) =>
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }));
const handCodes = () =>
  within(screen.getByTestId('hand'))
    .getAllByRole('button')
    .map((c) => c.getAttribute('data-card'));
const handCard = (code: string) => screen.getByTestId('hand').querySelector(`[data-card="${code}"]`)!;

describe('bidding (6.3 step 2)', () => {
  it('has one button per allowed bid plus Pass, and says one call each', () => {
    renderTable(firstToSpeak());
    expect(buttons()).toEqual([
      'Pass',
      '3',
      '4',
      '5',
      'Little pepperall six tricks · 7',
      'Big pepperall six, alone · 14',
    ]);
    expect(screen.getByTestId('centre')).toHaveTextContent('No bid yet. Your call. One call each.');
  });
  it('takes Pass and a number with one tap', () => {
    const fake = renderTable(firstToSpeak());
    tap('Pass');
    tap('4');
    expect(fake.sent()).toEqual([
      ['act', pass(0)],
      ['act', bid(0, 4)],
    ]);
  });
  it('asks before a pepper and spells out the stakes', () => {
    const fake = renderTable(firstToSpeak());
    tap(/^Little pepper/);
    expect(fake.sent()).toEqual([]);
    expect(screen.getByTestId('centre')).toHaveTextContent(
      'Little pepper: your side must take all six tricks. Make it and you gain 7 and they lose 7. Lose one trick and you lose 7 and they gain 7.',
    );
    tap('Back');
    expect(buttons()).toHaveLength(6);
    tap(/^Big pepper/);
    expect(screen.getByTestId('centre')).toHaveTextContent(
      'Big pepper: you play alone and must take all six tricks. Make it and you gain 14 and they lose 14. Lose one trick and you lose 14 and they gain 14.',
    );
    tap('Bid big pepper');
    expect(fake.sent()).toEqual([['act', bid(0, 7)]]);
    // The pepper confirmation is still open here (the fake does not move the game on); a new game closes it.
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    chooseInDialog('New game');
    chooseInDialog('Start a new game');
    fake.set({ view: viewFor(firstToSpeak(), 0) });
    expect(buttons()).toHaveLength(6);
  });
  it('has no Pass for the forced dealer, and says why', () => {
    renderTable(forcedDealer());
    expect(buttons()).not.toContain('Pass');
    expect(screen.getByTestId('centre')).toHaveTextContent(
      'You are the dealer and the others all passed, so you must bid. One call each.',
    );
  });
});

describe("the bidder's declaration (6.3 step 3)", () => {
  it('offers the five trumps, and says what no trump and clubs change', () => {
    renderTable(southMustDeclare());
    expect(buttons()).toEqual(['Spades ♠︎', 'Hearts ♥︎', 'Diamonds ♦︎', 'Clubs ♣︎they must play', 'No trumpWest leads']);
  });
  it('re-sorts the hand to show the trump chosen, and Back returns to the step before', () => {
    const fake = renderTable(southMustDeclare());
    expect(handCodes()).toEqual(['AS', 'KS', 'JS', 'AH', '9D', 'JC']);
    tap(/^Hearts/);
    expect(handCodes()).toEqual(['AH', 'AS', 'KS', 'JS', '9D', 'JC']);
    expect(screen.getByTestId('centre')).toHaveTextContent('You named hearts.');
    tap('Back');
    tap(/^Spades/);
    expect(handCodes()).toEqual(['JS', 'JC', 'AS', 'KS', 'AH', '9D']);
    expect(fake.sent()).toEqual([]);
    // A new game starts with a fresh draft: the old choice of spades is gone.
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    chooseInDialog('New game');
    chooseInDialog('Start a new game');
    fake.set({ view: viewFor(southMustDeclare(), 0) });
    expect(buttons()).toEqual(['Spades ♠︎', 'Hearts ♥︎', 'Diamonds ♦︎', 'Clubs ♣︎they must play', 'No trumpWest leads']);
  });
  it('sends trump and partner together, and nothing before that', () => {
    const fake = renderTable(southMustDeclare());
    tap(/^Spades/);
    expect(fake.sent()).toEqual([]);
    tap('Bring partner along');
    expect(fake.sent()).toEqual([['actAll', [trump(0, 0), partner(0, 'together')]]]);
    // toEqual is blind to key order, and the engine compares actions as JSON (ruling F15).
    const legalTrump = viewFor(southMustDeclare(), 0).legal.find((a) => a.type === 'trump' && a.trump === 0);
    const sent = (fake.sent()[0]?.[1] as unknown[])[0];
    expect(JSON.stringify(sent)).toBe(JSON.stringify(legalTrump));
  });
  it('raises the card tapped, names it on the button, and lets the choice change', () => {
    const fake = renderTable(southMustDeclare());
    tap(/^Spades/);
    tap(/^Take a card/);
    expect(centre().queryByRole('button', { name: /^Discard/ })).toBeNull();
    fireEvent.click(handCard('AH'));
    expect(handCard('AH')).toHaveAttribute('data-selected', 'true');
    expect(centre().getByRole('button', { name: 'Discard ace of hearts' })).toBeVisible();
    fireEvent.click(handCard('9D'));
    expect(handCard('AH')).toHaveAttribute('data-selected', 'false');
    expect(fake.sent()).toEqual([]);
    tap('Discard 9 of diamonds');
    expect(fake.sent()).toEqual([['actAll', [trump(0, 0), partner(0, 'card'), discard(0, '9D')]]]);
  });
  it('replaces the second step with one line on big pepper', () => {
    const fake = renderTable(southMustDeclare(7));
    tap(/^Spades/);
    expect(screen.getByTestId('centre')).toHaveTextContent(
      'Big pepper: you play alone. No card is passed and your partner sits out.',
    );
    expect(buttons()).toEqual(['Play alone', 'Back']);
    tap('Play alone');
    expect(fake.sent()).toEqual([['actAll', [trump(0, 0)]]]);
  });
});

describe('handing over a card (6.3 step 4)', () => {
  it('confirms the card by name', () => {
    const fake = renderTable(southHandsOver());
    expect(screen.getByTestId('centre')).toHaveTextContent(
      'North is taking a card. Tap the card to hand over. You then sit out.',
    );
    fireEvent.click(handCard('JS'));
    expect(fake.sent()).toEqual([]);
    tap('Hand over jack of spades');
    expect(fake.sent()).toEqual([['act', handover(0, 'JS')]]);
  });
});

describe('play it or let them have it (6.3 step 5)', () => {
  it('writes the outcome under each choice, with the totals, against a bid of 4', () => {
    const fake = renderTable(southDecides(4, [14, 23]));
    expect(buttons()).toEqual([
      'Play the hand: 1 point a trick. Take none and lose 4. Set them and they lose 4.',
      'Let them have it: Them +4, to 27. Us no change.',
    ]);
    // The partner's opinion is a quotation of its own at North's seat, not one more note (owner, 2026-12-08).
    const quoted = [...screen.getByTestId('seat-2').querySelectorAll('q')].map((q) => q.textContent);
    expect(quoted).toEqual(['Maybe']);
    tap(/^Let them have it/);
    expect(fake.sent()).toEqual([['act', decide(0, false)]]);
  });
  it('says so when letting them have it would end the game', () => {
    const fake = renderTable(southDecides(4, [14, 26]));
    expect(buttons()[1]).toBe('Let them have it: Them +4, to 30: they win the game.');
    tap(/^Play the hand/);
    expect(fake.sent()).toEqual([['act', decide(0, true)]]);
  });
});

describe('the Midnight panels (Midnight)', () => {
  const panel = () => screen.getByTestId('centre');
  const chilies = (el: Element) => el.querySelectorAll('.chili svg').length;
  const eastLittlePepper = () => run(gameFromDeal({ hands: DEAL_A, dealer: 2 }), bid(3, 6));
  const northThree = () => run(gameFromDeal({ hands: DEAL_A, dealer: 1 }), bid(2, 3), pass(3));

  it("heads the bid panel with the bidder's bid, keeping its words", () => {
    renderTable(northThree());
    expect(panel()).toHaveTextContent('North bid 3. Your call. One call each.');
    const head = panel().querySelector('.high-bid')!;
    expect(head).toHaveAttribute('data-team', 'us');
    expect(head.querySelector('.hb-num')).toHaveTextContent('3');
    expect(head.querySelector('.hb-who')).toHaveTextContent('North bid');
  });
  it("shows a pepper to beat with its chilli, in the bidder's team colour", () => {
    renderTable(eastLittlePepper());
    const head = panel().querySelector('.high-bid')!;
    expect(head).toHaveAttribute('data-team', 'them');
    expect(chilies(head)).toBe(1);
    expect(panel()).toHaveTextContent('East bid little pepper. Your call.');
  });
  it('gives no headline to no bid yet, or to the forced dealer', () => {
    renderTable(firstToSpeak());
    expect(panel().querySelector('.high-bid')).toBeNull();
    cleanup();
    renderTable(forcedDealer());
    expect(panel().querySelector('.high-bid')).toBeNull();
  });
  it('colours the calls by kind, with chillies on the peppers', () => {
    renderTable(firstToSpeak());
    const call = (kind: string) => [...panel().querySelectorAll(`[data-call="${kind}"]`)] as HTMLElement[];
    expect(call('pass')).toHaveLength(1);
    expect(call('number').map((b) => b.dataset.bid)).toEqual(['3', '4', '5']);
    const [little] = call('little');
    const [big] = call('big');
    expect(little).toHaveTextContent(/^Little pepper/);
    expect(chilies(little!)).toBe(1);
    expect(chilies(big!)).toBe(2);
    expect(little!.dataset.bid).toBe('6');
    expect(big!.dataset.bid).toBe('7');
  });
  it('keeps the pepper confirmation in its pepper colour, and Back as a ghost', () => {
    renderTable(firstToSpeak());
    tap(/^Big pepper/);
    const confirm = centre().getByRole('button', { name: 'Bid big pepper' });
    expect(confirm).toHaveAttribute('data-call', 'big');
    expect(confirm).toHaveAttribute('data-bid', '7');
    expect(chilies(confirm)).toBe(2);
    expect(centre().getByRole('button', { name: 'Back' })).toHaveClass('ghost');
  });
  it('marks the trump keys, with the name before the symbol in the text', () => {
    renderTable(southMustDeclare());
    const keys = [...panel().querySelectorAll('[data-trump]')];
    expect(keys.map((k) => k.getAttribute('data-trump'))).toEqual(['0', '1', '2', '3', '4']);
    const hearts = keys[1]!;
    expect([...hearts.children].map((c) => c.className)).toEqual(['trump-name', 'trump-suit']);
    expect(hearts.querySelector('.trump-suit')).toHaveAttribute('data-red', 'true');
    expect(keys[0]!.querySelector('.trump-suit')).toHaveAttribute('data-red', 'false');
    expect(keys[4]!.querySelector('.trump-suit')).toBeNull();
    expect(keys[4]).toHaveTextContent('No trump');
  });
  it('gives Back the class ghost on every step that has one', () => {
    renderTable(southMustDeclare());
    tap(/^Hearts/);
    expect(centre().getByRole('button', { name: 'Back' })).toHaveClass('ghost');
    tap(/^Take a card/);
    expect(centre().getByRole('button', { name: 'Back' })).toHaveClass('ghost');
  });
  it('marks the decide buttons', () => {
    renderTable(southDecides(4, [14, 23]));
    expect(centre().getByRole('button', { name: /^Play the hand/ })).toHaveAttribute('data-decide', 'play');
    expect(centre().getByRole('button', { name: /^Let them have it/ })).toHaveAttribute('data-decide', 'let-go');
    expect(panel().querySelectorAll('[data-decide] .label')).toHaveLength(2);
  });
  it('gives the story panel its class', () => {
    renderTable(gameFromDeal({ hands: DEAL_A, dealer: 0 }));
    expect(screen.getByTestId('story')).toHaveClass('story');
  });
});
