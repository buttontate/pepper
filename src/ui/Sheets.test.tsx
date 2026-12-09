import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { gameWon, handScored, midTrick, southToLead } from '../app/states.ts';
import { scoreLine } from '../app/words.ts';
import { DEFAULT_PREFS } from '../app/storage.ts';
import { renderTable } from './testkit.tsx';

const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
const choose = (name: string) => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }));
const open = (name: string) => {
  openMenu();
  choose(name);
  return screen.getByRole('dialog', { name });
};

describe('the menu (6.1)', () => {
  it('holds This hand, Score sheet, How to play, Settings, Home and New game', () => {
    renderTable(midTrick());
    openMenu();
    const names = within(screen.getByRole('dialog', { name: 'Menu' }))
      .getAllByRole('button')
      .map((b) => b.textContent);
    expect(names).toEqual(['Close', 'This hand', 'Score sheet', 'How to play', 'Settings', 'Home', 'New game']);
  });
  it('stops the computer players while it is open, and returns to the exact point when closed', () => {
    const fake = renderTable(midTrick());
    expect(fake.calls).toEqual([['resume']]);
    openMenu();
    choose('Settings');
    expect(fake.calls).toEqual([['resume'], ['pause']]);
    choose('Close');
    expect(fake.calls).toEqual([['resume'], ['pause'], ['resume']]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('keeps the table under an open panel out of sight and out of reach, and closes on Escape', () => {
    renderTable(midTrick());
    openMenu();
    expect(screen.getByTestId('table')).toHaveAttribute('data-covered', 'true');
    expect(screen.getByRole('dialog')).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('table')).toHaveAttribute('data-covered', 'false');
  });
  it('asks before New game abandons the game', () => {
    const fake = renderTable(southToLead([14, 9]));
    openMenu();
    choose('New game');
    expect(screen.getByRole('dialog', { name: 'New game' })).toHaveTextContent('abandoned at Us 14, Them 9.');
    expect(fake.sent()).toEqual([]);
    choose('Start a new game');
    expect(fake.sent()).toEqual([['newGame']]);
  });
});

describe('This hand (6.8)', () => {
  it('lists everything that has happened in the hand, in order', () => {
    renderTable(midTrick());
    const lines = within(open('This hand'))
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(lines.slice(0, 5)).toEqual([
      'You bid 4.',
      'West passed.',
      'North passed.',
      'East passed.',
      'You named spades.',
    ]);
    expect(lines).toContain('West: maybe');
    expect(lines).toContain("East: we'll play");
    expect(lines[lines.length - 1]).toMatch(/^Trick 1: You led J/);
  });
});

describe('Score sheet (6.1)', () => {
  it('opens when the score strip is tapped (6.2)', () => {
    renderTable(southToLead([14, 9]));
    fireEvent.click(screen.getByTestId('score-strip'));
    expect(screen.getByRole('dialog', { name: 'Score sheet' })).toBeVisible();
  });
  it('has one line per hand: who bid what, in which trump, the result and the running score', () => {
    renderTable(handScored([14, 9]));
    const rows = within(open('Score sheet'))
      .getAllByRole('row')
      .map((row) => row.textContent);
    expect(rows).toEqual(['HandBidResultUsThem', '1You bid 4 in spadesmade18 (+4)11 (+2)']);
  });
  it('Midnight: the total is coloured by team and its table is the score-sheet table', () => {
    renderTable(handScored([14, 9]));
    const sheet = open('Score sheet');
    const total = sheet.querySelector('.sheet-score');
    expect(total).toHaveTextContent(scoreLine([18, 11]));
    expect(total?.querySelector('.score-us')).not.toBeNull();
    expect(total?.querySelector('.score-them')).not.toBeNull();
    expect(sheet.querySelector('table')).toHaveClass('sheet-table', 'score-sheet');
    expect(sheet.querySelector('th.th-us')).toHaveTextContent('Us');
    expect(sheet.querySelector('th.th-them')).toHaveTextContent('Them');
  });
  it('Midnight: the scoring table in How to play is not the score-sheet table', () => {
    renderTable(midTrick());
    expect(open('How to play').querySelector('table')).not.toHaveClass('score-sheet');
  });
  it('opens from the game-over panel (6.1 item 4)', () => {
    renderTable(gameWon(), { canContinue: false });
    fireEvent.click(within(screen.getByTestId('centre')).getByRole('button', { name: 'Score sheet' }));
    expect(screen.getByRole('dialog', { name: 'Score sheet' })).toBeVisible();
  });
});

describe('How to play (6.1)', () => {
  it('has the rules, the scoring table, the hand-over rule, the settings and the Safari limits', () => {
    renderTable(midTrick());
    const sheet = open('How to play');
    expect(
      within(sheet)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual([
      'The game',
      'Card ranking',
      'Bidding',
      'The bidder',
      'Play it or let them have it',
      'Play',
      'Scoring',
      'Your settings',
      'Keeping your game',
    ]);
    expect(within(sheet).getAllByRole('row')).toHaveLength(8);
    expect(sheet).toHaveTextContent('Little pepper made (all six tricks)plus 7minus 7');
    expect(sheet).toHaveTextContent('their highest trump, or failing that their highest card (an ace first)');
    expect(sheet).toHaveTextContent("Lowest bid: 3. Who leads at no trump: the player to the bidder's left.");
    expect(sheet).toHaveTextContent('can be deleted by Safari after about a week without a visit');
    expect(sheet).toHaveTextContent('A game begun in Safari does not appear in the home-screen app.');
    expect(sheet).not.toHaveTextContent('started under different rules');
  });
  it('says when the hand in progress started under different rules (6.1 item 5)', () => {
    renderTable(midTrick(), { prefs: { ...DEFAULT_PREFS, settings: { lowestBid: 1, noTrumpLead: 'bidder' } } });
    const sheet = open('How to play');
    expect(sheet).toHaveTextContent('Lowest bid: 1. Who leads at no trump: the bidder.');
    expect(sheet).toHaveTextContent(
      "The hand in progress started under different rules. Lowest bid: 3. Who leads at no trump: the player to the bidder's left. Your changes apply from the next hand.",
    );
  });
});

describe('Settings (6.1)', () => {
  it('shows the two rules, the game speed and the version', () => {
    renderTable(midTrick());
    const sheet = open('Settings');
    const pressed = within(sheet)
      .getAllByRole('button', { pressed: true })
      .map((b) => b.textContent);
    expect(pressed).toEqual(['3', "The player to the bidder's left", 'Normal', 'Off']);
    expect(within(sheet).getByRole('group', { name: 'Game speed' })).toHaveTextContent('RelaxedNormalFast');
    expect(within(sheet).getByTestId('version')).toHaveTextContent('Version 0.0.0-test');
    const heads = within(sheet)
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent);
    expect(heads).toEqual([
      'Lowest bid (applies from the next hand)',
      'Who leads at no trump (applies from the next hand)',
      'Game speed',
      'Learn mode',
    ]);
    expect(sheet).not.toHaveTextContent('simpler method');
  });
  it('has a Learn mode group after Game speed, off by default, that calls setLearn (Learn mode 5.1)', () => {
    const fake = renderTable(midTrick());
    const sheet = open('Settings');
    expect(within(sheet).getByRole('group', { name: 'Learn mode' })).toHaveTextContent('OffOn');
    expect(within(sheet).getByRole('button', { name: 'Off' })).toHaveAttribute('aria-pressed', 'true');
    choose('On');
    expect(fake.sent()).toEqual([['setLearn', true]]);
  });
  it('shows On pressed when Learn mode is on (Learn mode 5.1)', () => {
    renderTable(midTrick(), { prefs: { ...DEFAULT_PREFS, learn: true } });
    const sheet = open('Settings');
    expect(within(sheet).getByRole('button', { name: 'On' })).toHaveAttribute('aria-pressed', 'true');
  });
  it('sends each change to the controller', () => {
    const fake = renderTable(midTrick());
    open('Settings');
    choose('1');
    choose('The bidder');
    choose('Fast');
    expect(fake.sent()).toEqual([
      ['setSettings', { lowestBid: 1, noTrumpLead: 'left' }],
      ['setSettings', { lowestBid: 3, noTrumpLead: 'bidder' }],
      ['setSpeed', 'fast'],
    ]);
  });
  it('says when the computer players are using their simpler method (7.4)', () => {
    renderTable(midTrick(), { botsFellBack: true });
    expect(open('Settings')).toHaveTextContent('The computer players are using their simpler method on this device.');
  });
});
