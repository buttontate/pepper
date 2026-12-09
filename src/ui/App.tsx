import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Controller } from '../app/controller.ts';
import type { Tip } from '../app/learn.ts';
import type { SeatView } from '../engine/index.ts';
import { happened } from '../app/words.ts';
import { createBackStack, type BackStack } from './backStack.ts';
import { Home } from './Home.tsx';
import {
  HowToPlaySheet,
  MenuSheet,
  NewGameSheet,
  ScoreSheet,
  SettingsSheet,
  ThisHandSheet,
  type MenuChoice,
} from './Sheets.tsx';
import { Table } from './Table.tsx';
import { WhySheet } from './WhySheet.tsx';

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
  // The tip that "Why?" explains; it counts as an open panel, and the tip itself stays on the table.
  const [why, setWhy] = useState<Tip | null>(null);
  // Every new game starts a new round, so the table starts afresh: no draft, pick or confirmation carries over.
  const [round, setRound] = useState(0);
  const newGame = () => {
    setRound((r) => r + 1);
    controller.newGame();
  };
  const close = () => setPanel(null);

  const open = panel !== null || why !== null;
  useEffect(() => {
    if (open) controller.pause();
    else controller.resume();
  }, [controller, open]);

  // The back gesture closes the open panel, and otherwise returns Home. Nothing is discarded: the game is saved.
  const onBack = useEffectEvent(() => {
    if (why !== null) setWhy(null);
    else if (panel !== null) setPanel(null);
    else controller.goHome();
  });
  const backStack = useRef<BackStack | null>(null);
  useEffect(() => {
    const stack = createBackStack(window, () => onBack());
    backStack.current = stack;
    return () => {
      stack.dispose();
      backStack.current = null;
    };
  }, []);
  const depth = (snap.screen === 'table' ? 1 : 0) + (open ? 1 : 0);
  useEffect(() => {
    backStack.current?.setDepth(depth);
  }, [depth]);

  const startNewGame = () => {
    if (snap.canContinue) setPanel('newGame');
    else newGame();
  };

  const choose = (choice: MenuChoice) => {
    if (choice === 'home') {
      close();
      controller.goHome();
    } else if (choice === 'newGame') {
      if (snap.canContinue) setPanel('newGame');
      else {
        close();
        newGame();
      }
    } else setPanel(choice);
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
          key={round}
          snap={snap}
          controller={controller}
          covered={open}
          onMenu={() => setPanel('menu')}
          onScoreSheet={() => setPanel('scoreSheet')}
          onNewGame={newGame}
          onWhy={(tip) => setWhy(tip)}
        />
      )}
      {why !== null && <WhySheet tip={why} onClose={() => setWhy(null)} />}
      {panel === 'newGame' && snap.view !== null && (
        <NewGameSheet
          view={snap.view}
          onConfirm={() => {
            close();
            newGame();
          }}
          onClose={close}
        />
      )}
      {panel === 'menu' && <MenuSheet onChoose={choose} onClose={close} />}
      {panel === 'thisHand' && snap.view !== null && <ThisHandSheet view={snap.view} onClose={close} />}
      {panel === 'scoreSheet' && snap.view !== null && <ScoreSheet view={snap.view} onClose={close} />}
      {panel === 'howToPlay' && <HowToPlaySheet snap={snap} onClose={close} />}
      {panel === 'settings' && <SettingsSheet snap={snap} controller={controller} onClose={close} />}
    </div>
  );
}
