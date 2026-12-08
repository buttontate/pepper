import type { Action, SeatView } from '../engine/index.ts';
import { ruleOfThumb, type Decision } from '../bots/index.ts';

export interface BotRequest {
  id: number;
  turn: number;
  view: SeatView;
  seed: number;
}

export interface BotReply {
  id: number;
  turn: number;
  action: Action;
  note: Decision['note'];
}

/** The part of a Web Worker the client uses, so that a test can pass a fake. */
export interface WorkerLike {
  postMessage(message: BotRequest): void;
  terminate(): void;
  onmessage: ((event: { data: BotReply }) => void) | null;
  onerror: ((event: unknown) => void) | null;
}

export interface Bots {
  /** Never rejects. */
  ask(view: SeatView, seed: number, turn: number): Promise<Action>;
  /** True once the worker is given up for the session (spec 7.4). */
  fellBack(): boolean;
  /** Answers everything waiting by the fallback, counting no miss, for when the page was frozen mid-question. */
  cancel(): void;
}

export const ANSWER_TIMEOUT_MS = 8000;

interface Waiting {
  view: SeatView;
  resolve: (action: Action) => void;
  timer: ReturnType<typeof setTimeout>;
}

export function createBots(makeWorker: () => WorkerLike, fallback: (view: SeatView) => Action = ruleOfThumb): Bots {
  let worker: WorkerLike | null = null;
  let answered = false; // the current worker has answered at least once
  let misses = 0;
  let givenUp = false;
  let nextId = 1;
  const waiting = new Map<number, Waiting>();

  const settle = (id: number, action: Action) => {
    const w = waiting.get(id);
    if (!w) return;
    clearTimeout(w.timer);
    waiting.delete(id);
    w.resolve(action);
  };
  const settleAll = () => {
    for (const [id, w] of [...waiting]) settle(id, fallback(w.view));
  };
  const dropWorker = () => {
    const old = worker;
    worker = null;
    answered = false;
    if (old) {
      old.onmessage = null;
      old.onerror = null;
      old.terminate();
    }
  };
  const giveUp = () => {
    givenUp = true;
    dropWorker();
    settleAll();
  };
  const miss = () => {
    misses += 1;
    if (misses >= 2) {
      giveUp();
      return;
    }
    dropWorker();
    settleAll();
  };

  const start = (): WorkerLike | null => {
    if (worker) return worker;
    try {
      const w = makeWorker();
      w.onmessage = (event) => {
        if (w !== worker) return;
        const reply = event.data;
        if (!waiting.has(reply.id)) return;
        answered = true;
        settle(reply.id, reply.action);
        if (reply.note === 'error') {
          // The simulation failed, not the worker: the answer stands but counts as a miss.
          misses += 1;
          if (misses >= 2) giveUp();
        } else {
          misses = 0;
        }
      };
      w.onerror = () => {
        if (w !== worker) return;
        if (answered) miss();
        else giveUp();
      };
      worker = w;
      return w;
    } catch {
      giveUp();
      return null;
    }
  };

  return {
    ask(view, seed, turn) {
      if (givenUp) return Promise.resolve(fallback(view));
      const w = start();
      if (!w) return Promise.resolve(fallback(view));
      return new Promise<Action>((resolve) => {
        const id = nextId++;
        const timer = setTimeout(() => {
          if (waiting.has(id)) miss();
        }, ANSWER_TIMEOUT_MS);
        waiting.set(id, { view, resolve, timer });
        try {
          w.postMessage({ id, turn, view, seed });
        } catch {
          giveUp();
        }
      });
    },
    fellBack: () => givenUp,
    cancel: settleAll,
  };
}
