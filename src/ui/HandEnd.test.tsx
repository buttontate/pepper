import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { viewFor } from '../engine/index.ts';
import { LINE_4_2, playCards } from '../engine/testkit.ts';
import { gameWon, handScored, midTrick, southMustFollow, southSitsOut, southToLead } from '../app/states.ts';
import { renderTable } from './testkit.tsx';

const centre = () => within(screen.getByTestId('centre'));

describe('the hand result (6.4)', () => {
  it('says what happened to each side, the new totals, and offers Next hand', () => {
    const fake = renderTable(handScored());
    const text = screen.getByTestId('centre');
    expect(text).toHaveTextContent('You bid 4 and took 4: +4');
    expect(text).toHaveTextContent('West and East took 2 tricks: +2');
    expect(text).toHaveTextContent('Us 4 · Them 2');
    expect(
      centre()
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Next hand']);
    fireEvent.click(centre().getByRole('button', { name: 'Next hand' }));
    expect(fake.sent()).toEqual([['nextHand']]);
  });
});

describe('game over (6.1)', () => {
  it('shows the winner and the final score, with New game, Score sheet and Home', () => {
    const fake = renderTable(gameWon(), { canContinue: false });
    expect(screen.getByTestId('centre')).toHaveTextContent('You and North win the game, 31 to 7.');
    expect(
      centre()
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['New game', 'Score sheet', 'Home']);
    fireEvent.click(centre().getByRole('button', { name: 'New game' }));
    fireEvent.click(centre().getByRole('button', { name: 'Home' }));
    expect(fake.sent()).toEqual([['newGame'], ['goHome']]);
    // "Score sheet" is the screen's own business: it asks nothing of the controller.
    fireEvent.click(centre().getByRole('button', { name: 'Score sheet' }));
    expect(fake.sent()).toEqual([['newGame'], ['goHome']]);
  });
});

describe('sitting out (6.3 step 6)', () => {
  it('lets the human watch, or skip to the result', () => {
    const fake = renderTable(southSitsOut());
    expect(screen.getByTestId('seat-0')).toHaveTextContent('sitting out');
    fireEvent.click(screen.getByRole('button', { name: 'Skip to result' }));
    expect(fake.sent()).toEqual([['skipToResult']]);
    // Waiting for a tap: one press carries on, then skips.
    cleanup();
    const waiting = renderTable(southSitsOut(), { waitingForTap: true });
    fireEvent.click(screen.getByRole('button', { name: 'Skip to result' }));
    expect(waiting.sent()).toEqual([['carryOn'], ['skipToResult']]);
  });
});

describe('picking a game up again (6.5)', () => {
  it('says where things stand and waits for a tap', () => {
    const fake = renderTable(midTrick(), { waitingForTap: true });
    expect(screen.getByTestId('centre')).toHaveTextContent("Us 0, Them 0. You bid 4 in spades. North's turn.");
    expect(screen.getByTestId('prompt')).toHaveTextContent('Tap to carry on.');
    fireEvent.click(screen.getByTestId('hand').querySelector('[data-card="JS"]')!);
    expect(fake.sent()).toEqual([['carryOn']]);
    // A tap only carries on, so no card looks playable while the app waits for one.
    cleanup();
    renderTable(southMustFollow(), { waitingForTap: true });
    expect(screen.getByTestId('hand').querySelector('[data-card="AH"]')).toHaveAttribute('data-state', 'idle');
  });
});

describe('the announcer (6.7)', () => {
  it('says what just happened in one polite live region', () => {
    const fake = renderTable(southToLead());
    const region = screen.getByTestId('announcer');
    expect(region).toHaveAttribute('aria-live', 'polite');
    fake.set({ view: viewFor(playCards(southToLead(), 'JC'), 0) });
    expect(region).toHaveTextContent('You led the jack of clubs.');
    fake.set({ view: viewFor(playCards(southToLead(), LINE_4_2), 0) });
    expect(document.querySelectorAll('[aria-live]')).toHaveLength(1);
  });
});

describe('the totals and the winner (Midnight)', () => {
  it('shows the result totals as a scoreboard in the two team colours', () => {
    renderTable(handScored());
    const totals = screen.getByTestId('result-panel').querySelector('.totals')!;
    expect(totals).toHaveTextContent('Us 4 · Them 2');
    expect(totals.querySelector('.score-us')).toHaveTextContent('Us 4');
    expect(totals.querySelector('.score-them')).toHaveTextContent('Them 2');
    expect(screen.getByTestId('result-panel')).toHaveClass('result');
  });
  it('shows the game-over totals the same way, and the winner on the line', () => {
    renderTable(gameWon(), { canContinue: false });
    const panel = screen.getByTestId('game-over');
    const totals = panel.querySelector('.totals')!;
    expect(totals).toHaveTextContent('Us 31 · Them 7');
    expect(totals.querySelector('.score-us')).not.toBeNull();
    expect(totals.querySelector('.score-them')).not.toBeNull();
    expect(panel.querySelector('.game-over-line')).toHaveAttribute('data-winner', 'us');
  });
});
