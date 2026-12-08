import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Controller } from '../app/controller.ts';
import type { SeatView } from '../engine/index.ts';
import { LABELS, happened } from '../app/words.ts';
import { Home } from './Home.tsx';
import { NewGameSheet, Sheet } from './Sheets.tsx';
import { Table } from './Table.tsx';

type Panel = 'menu' | 'thisHand' | 'scoreSheet' | 'howToPlay' | 'settings' | 'newGame' | null;

/** Says what just happened, once, in a live region that draws nothing. */
function Announcer({ controller }: { controller: Controller }) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const [seen, setSeen] = useState<{ view: SeatView | null; text: string }>({ view: snap.view, text: '' });
  if (seen.view !== snap.view) {
    const view = snap.view;
    const lines = view === null ? [] : happened(seen.view, view);
    setSeen({ view, text: lines.length > 0 ? lines.join(' ') : seen.text });
  }
  return (
    <div className="visually-hidden" aria-live="polite" data-testid="announcer">
      {seen.text}
    </div>
  );
}

export function App({ controller, homeNotes }: { controller: Controller; homeNotes: ReactNode }) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const [panel, setPanel] = useState<Panel>(null);
  const close = () => setPanel(null);

  useEffect(() => {
    if (panel === null) controller.resume();
    else controller.pause();
  }, [controller, panel]);

  const startNewGame = () => {
    if (snap.canContinue) setPanel('newGame');
    else controller.newGame();
  };

  return (
    <div className="app">
      <Announcer controller={controller} />
      {snap.screen === 'home' && (
        <Home
          snap={snap}
          covered={panel !== null}
          homeNotes={homeNotes}
          onNewGame={startNewGame}
          onContinue={() => controller.continueGame()}
          onHowToPlay={() => setPanel('howToPlay')}
          onSettings={() => setPanel('settings')}
        />
      )}
      {snap.screen === 'table' && snap.view !== null && (
        <Table
          snap={snap}
          controller={controller}
          covered={panel !== null}
          onMenu={() => setPanel('menu')}
          onScoreSheet={() => setPanel('scoreSheet')}
        />
      )}
      {panel === 'newGame' && snap.view !== null && (
        <NewGameSheet
          view={snap.view}
          onConfirm={() => {
            close();
            controller.newGame();
          }}
          onClose={close}
        />
      )}
      {/* Tasks 9 to 12 fill these panels. */}
      {panel === 'howToPlay' && (
        <Sheet title={LABELS.howToPlay} onClose={close}>
          {null}
        </Sheet>
      )}
      {panel === 'settings' && (
        <Sheet title={LABELS.settings} onClose={close}>
          {null}
        </Sheet>
      )}
    </div>
  );
}
