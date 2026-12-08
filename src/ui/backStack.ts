// The app has no addresses of its own, so the browser's history is used for one thing only: one entry per
// open layer, so that the Android back gesture closes a panel, then returns Home, then leaves the app (9.5).

/** The part of `window` the back stack uses. */
export interface BackWindow {
  history: { state: unknown; pushState(data: unknown, unused: string): void; go(delta: number): void };
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface BackStack {
  /** How many things the back gesture should close before it leaves the app: 0 at Home, 1 at the table, 2 with a panel open. */
  setDepth(depth: number): void;
  dispose(): void;
}

/** How many entries a reload left behind. */
function heldAtStart(state: unknown): number {
  if (typeof state === 'object' && state !== null && 'pepper' in state) {
    const count = (state as { pepper: unknown }).pepper;
    if (typeof count === 'number' && Number.isInteger(count) && count > 0) return count;
  }
  return 0;
}

/** `onBack` is called once for each layer the back gesture closes. */
export function createBackStack(win: BackWindow, onBack: () => void): BackStack {
  let held = heldAtStart(win.history.state);
  let wanted = held;
  let touched = false;
  /** Pops that `setDepth` caused and that are still to arrive. */
  let ignoring = 0;

  const sync = () => {
    if (!touched) return;
    if (held > wanted) {
      ignoring++;
      win.history.go(wanted - held);
      held = wanted;
    }
    while (held < wanted) {
      held++;
      win.history.pushState({ pepper: held }, '');
    }
  };

  const onPop = () => {
    if (ignoring > 0) {
      ignoring--;
      return;
    }
    if (held > 0) held--;
    onBack();
  };
  const onTouch = () => {
    win.removeEventListener('pointerdown', onTouch);
    win.removeEventListener('keydown', onTouch);
    touched = true;
    sync();
  };

  win.addEventListener('popstate', onPop);
  win.addEventListener('pointerdown', onTouch);
  win.addEventListener('keydown', onTouch);

  return {
    setDepth(depth) {
      wanted = depth;
      sync();
    },
    dispose() {
      win.removeEventListener('popstate', onPop);
      win.removeEventListener('pointerdown', onTouch);
      win.removeEventListener('keydown', onTouch);
    },
  };
}
