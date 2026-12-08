import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Controller } from '../app/controller.ts';
import { LABELS } from '../app/words.ts';
import { Home } from './Home.tsx';
import { NewGameSheet, Sheet } from './Sheets.tsx';
import { Table } from './Table.tsx';

type Panel = 'menu' | 'thisHand' | 'scoreSheet' | 'howToPlay' | 'settings' | 'newGame' | null;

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
