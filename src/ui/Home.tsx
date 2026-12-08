import type { ReactNode } from 'react';
import type { Snapshot } from '../app/controller.ts';
import { Chili } from './Chili.tsx';
import { CANNOT_SAVE_LINE, LABELS } from '../app/words.ts';

export interface HomeProps {
  snap: Snapshot;
  covered: boolean;
  homeNotes: ReactNode;
  onNewGame(): void;
  onContinue(): void;
  onHowToPlay(): void;
  onSettings(): void;
}

export function Home({ snap, covered, homeNotes, onNewGame, onContinue, onHowToPlay, onSettings }: HomeProps) {
  const newGameClass = snap.canContinue ? 'btn' : 'btn primary';
  return (
    <main className="home" data-testid="home" data-covered={covered}>
      <h1>
        <Chili n={1} />
        <span>{LABELS.title}</span>
      </h1>
      <p className="suits" aria-hidden="true">
        ♠︎ <span className="red">♥︎</span> <span className="red">♦︎</span> ♣︎
      </p>
      <div className="stack">
        {snap.canContinue && (
          <button type="button" className="btn primary" onClick={onContinue}>
            {LABELS.continueGame}
          </button>
        )}
        <button type="button" className={newGameClass} onClick={onNewGame}>
          {LABELS.newGame}
        </button>
        <button type="button" className="btn" onClick={onHowToPlay}>
          {LABELS.howToPlay}
        </button>
        <button type="button" className="btn" onClick={onSettings}>
          {LABELS.settings}
        </button>
      </div>
      {snap.notice !== null && <p role="status">{snap.notice}</p>}
      {snap.cannotSave && <p role="status">{CANNOT_SAVE_LINE}</p>}
      <div data-testid="home-notes">{homeNotes}</div>
    </main>
  );
}
