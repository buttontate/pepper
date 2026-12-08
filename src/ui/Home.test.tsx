import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { viewFor } from '../engine/index.ts';
import { handScored } from '../app/states.ts';
import { App } from './App.tsx';
import { fakeController } from './testkit.tsx';

const atHome = { screen: 'home', view: null, canContinue: false } as const;
const withSavedGame = { screen: 'home', view: viewFor(handScored([14, 9]), 0), canContinue: true } as const;

describe('Home (6.1)', () => {
  it('shows the name of the game, New game, How to play and Settings', () => {
    render(<App controller={fakeController(atHome).controller} homeNotes={null} />);
    expect(screen.getByRole('heading', { name: 'Pepper' })).toBeVisible();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['New game', 'How to play', 'Settings']);
  });
  it('puts a chilli and the suit row, both hidden from assistive technology, around the name (Midnight)', () => {
    render(<App controller={fakeController(atHome).controller} homeNotes={null} />);
    const heading = screen.getByRole('heading', { level: 1, name: 'Pepper' });
    expect(heading.querySelectorAll('.chili svg')).toHaveLength(1);
    const suits = heading.nextElementSibling;
    expect(suits).toHaveClass('suits');
    expect(suits?.tagName).toBe('P');
    expect(suits).toHaveAttribute('aria-hidden', 'true');
    expect(suits).toHaveTextContent('♠︎ ♥︎ ♦︎ ♣︎');
    expect(suits?.querySelectorAll('.red')).toHaveLength(2);
  });
  it('offers Continue game, with New game beside it, when a game is saved', () => {
    const fake = fakeController(withSavedGame);
    render(<App controller={fake.controller} homeNotes={null} />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Continue game',
      'New game',
      'How to play',
      'Settings',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Continue game' }));
    expect(fake.sent()).toEqual([['continueGame']]);
  });
  it('asks before New game abandons a saved game, and shows its score (6.1)', () => {
    const fake = fakeController(withSavedGame);
    render(<App controller={fake.controller} homeNotes={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'New game' }));
    const dialog = screen.getByRole('dialog', { name: 'New game' });
    expect(dialog).toHaveTextContent('Start a new game? The game in progress will be abandoned at Us 18, Them 11.');
    expect(fake.sent()).toEqual([]);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep playing' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'New game' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start a new game' }));
    expect(fake.sent()).toEqual([['newGame']]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('says when games cannot be saved on this device (8.2)', () => {
    render(<App controller={fakeController({ ...atHome, cannotSave: true }).controller} homeNotes={null} />);
    expect(screen.getByText('Games cannot be saved on this device.')).toBeVisible();
  });
  it('shows the notes of the app shell below its buttons', () => {
    render(<App controller={fakeController(atHome).controller} homeNotes={<p>Ready to play offline</p>} />);
    expect(within(screen.getByTestId('home-notes')).getByText('Ready to play offline')).toBeVisible();
  });
});
