import { useEffect, useRef, type ReactNode } from 'react';
import type { SeatView } from '../engine/index.ts';
import { abandonLine, LABELS } from '../app/words.ts';

/** A panel over the whole screen. Focus moves into it and goes back where it was; Escape closes it. */
export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const before = document.activeElement;
    ref.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);

  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
      <div className="sheet-head">
        <h2>{title}</h2>
        <button type="button" className="btn" onClick={onClose}>
          {LABELS.close}
        </button>
      </div>
      <div className="sheet-body">{children}</div>
    </div>
  );
}

export function NewGameSheet({ view, onConfirm, onClose }: { view: SeatView; onConfirm(): void; onClose(): void }) {
  return (
    <Sheet title={LABELS.newGame} onClose={onClose}>
      <div className="stack">
        <p>{abandonLine(view.scores)}</p>
        <button type="button" className="btn primary" onClick={onConfirm}>
          {LABELS.startNewGame}
        </button>
        <button type="button" className="btn" onClick={onClose}>
          {LABELS.keepPlaying}
        </button>
      </div>
    </Sheet>
  );
}
