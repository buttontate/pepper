// src/pwa/HomeNotes.tsx
// The offline line and the home-screen note, for Home. The player is never asked about an update.
import { useSyncExternalStore } from 'react';
import type { InstallStore } from './env.ts';
import './home-notes.css';
import { NOTE_TEXT, PROMPT_LABEL } from './installNote.ts';
import type { Updates } from './updates.ts';

export interface HomeNotesProps {
  updates: Pick<Updates, 'getState' | 'subscribe'>;
  install: InstallStore;
}

export function HomeNotes(props: HomeNotesProps) {
  const { offlineReady } = useSyncExternalStore(props.updates.subscribe, props.updates.getState);
  const note = useSyncExternalStore(props.install.subscribe, props.install.getNote);
  return (
    <>
      {offlineReady && <p className="home-note">Ready to play offline</p>}
      {note === 'prompt' && (
        <button type="button" className="btn home-note-button" onClick={() => props.install.prompt()}>
          {PROMPT_LABEL}
        </button>
      )}
      {note !== 'prompt' && note !== 'none' && <p className="home-note">{NOTE_TEXT[note]}</p>}
    </>
  );
}
