import {
  applyAction,
  decisionSeed,
  legalActions,
  newGame,
  viewFor,
  type Action,
  type GameState,
  type HandResult,
  type Opinion,
  type Seat,
  type Settings,
  type Team,
} from '../src/engine/index.ts';
import { ruleOfThumb } from '../src/bots/ruleOfThumb.ts';
import type { Player } from './players.ts';

/** What the gates need to know about one finished hand. */
export interface HandRecord {
  result: HandResult;
  /**
   * The chance of success the bidder gave the contract it played (Decision.chance), from its choice of partner or alone,
   * or of trump on big pepper. null when that player gives none.
   */
  estimate: number | null;
  opinion: Opinion | null;
  opinionBy: Seat | null;
  /** Whether the cards of the seat that gave the opinion took a trick; a hand let go is played out to find out. null with no opinion. */
  opinionTookTrick: boolean | null;
}

export interface GameRecord {
  winner: Team | null;
  hands: HandRecord[];
  /** Decisions by kind of note, and actions refused as illegal. All three must be 0 in an evaluation. */
  illegal: number;
  capped: number;
  errors: number;
}

export interface PlayOptions {
  /** Stop after this many hands; the game then has no winner. */
  maxHands?: number;
  /** Play out hands that were let go, on the side, to see whether the opinion was right (gate 6). */
  playOutLetGo?: boolean;
}

const CONTINUE: Action = { type: 'continue' };
const same = (a: Action, b: Action): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Plays from `start` until the game is over or `maxHands` hands have finished. */
export function playFrom(start: GameState, players: Player[], options: PlayOptions = {}): GameRecord {
  const record: GameRecord = { winner: null, hands: [], illegal: 0, capped: 0, errors: 0 };
  let ruleOnly = false;
  let estimate: number | null = null;

  /** One decision: asks the player, checks the answer, and falls back to version 1 for the rest of the hand if it is illegal. */
  const step = (g: GameState): GameState => {
    const seat = g.hand.toAct;
    if (seat === null) return applyAction(g, CONTINUE);
    const view = viewFor(g, seat);
    let action: Action;
    if (ruleOnly) action = ruleOfThumb(view);
    else {
      const d = players[seat]!(view, decisionSeed(g, seat));
      if (d.note === 'capped') record.capped++;
      if (d.note === 'error') record.errors++;
      if (legalActions(g).some((a) => same(a, d.action))) {
        action = d.action;
        if (d.chance !== null) estimate = d.chance;
      } else {
        record.illegal++;
        ruleOnly = true;
        action = ruleOfThumb(view);
      }
    }
    return applyAction(g, action);
  };

  const tookTrick = (g: GameState): boolean => g.hand.tricks.some((t) => t.winner === g.hand.opinionBy);

  let g = start;
  while (g.hand.phase !== 'gameOver' && record.hands.length < (options.maxHands ?? Infinity)) {
    if (g.hand.phase !== 'handEnd') {
      const before = g;
      g = step(g);
      if (g.hand.phase === 'handEnd') {
        const h = g.hand;
        let opinionTookTrick: boolean | null = h.opinion === null ? null : tookTrick(g);
        if (h.letGo === true && options.playOutLetGo) {
          let side = applyAction(before, { type: 'decide', seat: before.hand.toAct as Seat, play: true });
          while (side.hand.phase !== 'handEnd') side = step(side);
          opinionTookTrick = tookTrick(side);
        }
        record.hands.push({
          result: h.result as HandResult,
          estimate,
          opinion: h.opinion,
          opinionBy: h.opinionBy,
          opinionTookTrick,
        });
        ruleOnly = false;
        estimate = null;
      }
    } else g = applyAction(g, CONTINUE);
  }
  record.winner = g.winner;
  return record;
}

export function playGame(
  opts: { seed: string; settings: Settings; human: Seat | null; players: Player[] } & PlayOptions,
): GameRecord {
  return playFrom(newGame({ seed: opts.seed, settings: opts.settings, human: opts.human }), opts.players, opts);
}
