// Saving and loading the game and the preferences (spec 8.2, 9.4). Nothing here throws on a bad save: a bad save never crashes the app.
import {
  DEFAULT_SETTINGS,
  gameFromScores,
  gameWinner,
  legalActions,
  viewFor,
  type GameState,
  type HandResult,
  type Seat,
  type Settings,
} from '../engine/index.ts';

export type Speed = 'relaxed' | 'normal' | 'fast';
export interface Prefs {
  settings: Settings;
  speed: Speed;
  learn: boolean;
}
export const DEFAULT_PREFS: Prefs = { settings: DEFAULT_SETTINGS, speed: 'normal', learn: false };

/** The part of localStorage the app uses. */
export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SAVE_KEY = 'pepper:save';
export const PREFS_KEY = 'pepper:prefs';
export const SAVE_VERSION = 1;

export const NOTICE_DISCARDED = 'The saved game could not be read, so it was removed.';
export const NOTICE_REDEALT = 'That hand could not be carried over, so it was dealt again. The scores are unchanged.';

export type LoadResult =
  | { kind: 'none' }
  | { kind: 'ok'; game: GameState }
  | { kind: 'redealt'; game: GameState; notice: string }
  | { kind: 'discarded'; notice: string };

/** UPGRADES[v] turns the game of a version-v save into version v + 1. */
export type Upgrade = (game: unknown) => unknown;
export const UPGRADES: Record<number, Upgrade> = {};

const PHASES = [
  'bidding',
  'trump',
  'partner',
  'discard',
  'handover',
  'opinion',
  'decision',
  'play',
  'trickEnd',
  'handEnd',
  'gameOver',
];
const MODES = ['together', 'card', 'alone'];
const OPINIONS = ['yes', 'maybe', 'no'];
const SPEEDS = ['relaxed', 'normal', 'fast'];

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const isInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x);
const inRange = (x: unknown, lo: number, hi: number): x is number => isInt(x) && x >= lo && x <= hi;
const isSeat = (x: unknown): x is Seat => inRange(x, 0, 3);
const isCard = (x: unknown): x is number => inRange(x, 0, 23);
const isBid = (x: unknown) => inRange(x, 1, 7);
const isTrump = (x: unknown) => inRange(x, 0, 4);
const isBool = (x: unknown): x is boolean => typeof x === 'boolean';
const isOneOf = (x: unknown, names: string[]) => typeof x === 'string' && names.includes(x);
const orNull = (x: unknown, ok: (v: unknown) => boolean) => x === null || ok(x);
const isPair = (x: unknown, ok: (v: unknown) => boolean): x is [number, number] =>
  Array.isArray(x) && x.length === 2 && ok(x[0]) && ok(x[1]);
const isScores = (x: unknown): x is [number, number] => isPair(x, isInt);
const isCards = (x: unknown): x is number[] => Array.isArray(x) && x.every(isCard);

function isSettings(x: unknown): x is Settings {
  return (
    isObj(x) && (x.lowestBid === 1 || x.lowestBid === 3) && (x.noTrumpLead === 'left' || x.noTrumpLead === 'bidder')
  );
}

/** One line of the score sheet: every field, of the right type and in range. */
function isResult(x: unknown): x is HandResult {
  return (
    isObj(x) &&
    inRange(x.number, 1, Number.MAX_SAFE_INTEGER) &&
    isSeat(x.dealer) &&
    isSeat(x.bidder) &&
    isBid(x.bid) &&
    isBool(x.forced) &&
    isTrump(x.trump) &&
    isOneOf(x.mode, MODES) &&
    isBool(x.letGo) &&
    isPair(x.tricks, (t) => inRange(t, 0, 6)) &&
    isBool(x.stoppedEarly) &&
    isScores(x.points) &&
    isScores(x.scoresAfter)
  );
}

interface Kept {
  scores: [number, number];
  settings: Settings;
  history: HandResult[];
  dealer: Seat;
  number: number;
}

/** The parts of a saved game that must survive (9.4), or null when any of them is missing or wrong. */
function keptParts(g: unknown): Kept | null {
  if (!isObj(g) || !isObj(g.hand)) return null;
  const { scores, settings, history } = g;
  const { dealer, number } = g.hand;
  if (!isScores(scores) || !isSettings(settings) || !Array.isArray(history) || !history.every(isResult)) return null;
  if (!isSeat(dealer) || !inRange(number, 1, Number.MAX_SAFE_INTEGER)) return null;
  return { scores, settings, history, dealer, number };
}

function isTrick(x: unknown): boolean {
  return isObj(x) && isSeat(x.leader) && isCards(x.cards) && orNull(x.winner, isSeat);
}

function isHand(h: Obj): boolean {
  return (
    isSettings(h.settings) &&
    isOneOf(h.phase, PHASES) &&
    orNull(h.toAct, isSeat) &&
    Array.isArray(h.hands) &&
    h.hands.length === 4 &&
    h.hands.every(isCards) &&
    Array.isArray(h.calls) &&
    h.calls.length === 4 &&
    h.calls.every((c) => c === null || c === 'pass' || isBid(c)) &&
    orNull(h.bid, isBid) &&
    orNull(h.bidder, isSeat) &&
    isBool(h.forced) &&
    orNull(h.trump, isTrump) &&
    orNull(h.mode, (m) => isOneOf(m, MODES)) &&
    orNull(h.discard, isCard) &&
    orNull(h.handedOver, isCard) &&
    isCards(h.setAside) &&
    orNull(h.sittingOut, isSeat) &&
    orNull(h.opinionBy, isSeat) &&
    orNull(h.opinion, (o) => isOneOf(o, OPINIONS)) &&
    orNull(h.decisionBy, isSeat) &&
    orNull(h.letGo, isBool) &&
    Array.isArray(h.tricks) &&
    h.tricks.every(isTrick) &&
    isPair(h.tricksWon, (t) => inRange(t, 0, 6)) &&
    orNull(h.result, isResult)
  );
}

/** The cards in the four hands, the set-aside cards, every trick and the discard are exactly 24 and all different. */
function holdsEveryCardOnce(h: Obj): boolean {
  const cards = [
    ...(h.hands as number[][]).flat(),
    ...(h.setAside as number[]),
    ...(h.tricks as { cards: number[] }[]).flatMap((t) => t.cards),
  ];
  if (h.discard !== null) cards.push(h.discard as number);
  return cards.length === 24 && new Set(cards).size === 24;
}

/** The check of a whole saved game: structural and cheap. */
export function isPlayable(g: unknown): g is GameState {
  if (!keptParts(g) || !isObj(g)) return false;
  if (typeof g.seed !== 'string' || !/^[0-9a-f]{32}$/.test(g.seed)) return false;
  if (!Array.isArray(g.rng) || g.rng.length !== 4 || !g.rng.every((n) => inRange(n, 0, 4294967295))) return false;
  if (g.human !== 0 || !inRange(g.turn, 0, Number.MAX_SAFE_INTEGER) || !orNull(g.winner, (w) => w === 0 || w === 1))
    return false;
  const hand = g.hand as Obj;
  if (!isHand(hand) || !holdsEveryCardOnce(hand)) return false;
  try {
    const state = g as unknown as GameState;
    viewFor(state, 0);
    return legalActions(state).length > 0 || state.hand.phase === 'gameOver';
  } catch {
    return false;
  }
}

function readStored(kv: KeyValue, key: string): unknown {
  try {
    const raw = kv.getItem(key);
    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export function loadGame(
  kv: KeyValue,
  freshSeed: () => string,
  opts: { version?: number; upgrades?: Record<number, Upgrade> } = {},
): LoadResult {
  const version = opts.version ?? SAVE_VERSION;
  const upgrades = opts.upgrades ?? UPGRADES;
  let raw: string | null;
  try {
    raw = kv.getItem(SAVE_KEY);
  } catch {
    return { kind: 'none' };
  }
  if (raw === null) return { kind: 'none' };
  const discarded: LoadResult = { kind: 'discarded', notice: NOTICE_DISCARDED };
  let save: unknown;
  try {
    save = JSON.parse(raw);
  } catch {
    return discarded;
  }
  if (!isObj(save) || !inRange(save.v, 1, Number.MAX_SAFE_INTEGER)) return discarded;

  const saved: unknown = save.game;
  let game = saved;
  let carried = true;
  try {
    for (let v = save.v; v < version; v++) {
      const step = upgrades[v];
      if (step === undefined) throw new Error(`No upgrade from version ${v}`);
      game = step(game);
    }
  } catch {
    carried = false;
  }
  if (carried && isPlayable(game)) return { kind: 'ok', game };

  const kept = (carried ? keptParts(game) : null) ?? keptParts(saved);
  if (kept === null || gameWinner(kept.scores) !== null) return discarded;
  const handNumber = kept.history.length + 1;
  // A hand that is not on the score sheet yet is dealt again; one that was scored is followed by the next hand, dealt by the seat to the left.
  const dealer = kept.number === handNumber ? kept.dealer : (((kept.dealer + 1) % 4) as Seat);
  try {
    const redealt = gameFromScores({
      seed: freshSeed(),
      settings: kept.settings,
      human: 0,
      scores: kept.scores,
      history: kept.history,
      dealer,
      handNumber,
    });
    return { kind: 'redealt', game: redealt, notice: NOTICE_REDEALT };
  } catch {
    return discarded;
  }
}

/** Throws when the device refuses the write. */
export function saveGame(kv: KeyValue, game: GameState): void {
  kv.setItem(SAVE_KEY, JSON.stringify({ v: SAVE_VERSION, game }));
}

export function clearGame(kv: KeyValue): void {
  try {
    kv.removeItem(SAVE_KEY);
  } catch {
    // A device that will not forget a save is not worth a crash.
  }
}

export function loadPrefs(kv: KeyValue): Prefs {
  const p = readStored(kv, PREFS_KEY);
  if (!isObj(p) || !inRange(p.v, 1, Number.MAX_SAFE_INTEGER) || !isSettings(p.settings) || !isOneOf(p.speed, SPEEDS))
    return DEFAULT_PREFS;
  return {
    settings: { lowestBid: p.settings.lowestBid, noTrumpLead: p.settings.noTrumpLead },
    speed: p.speed as Speed,
    learn: p.learn === true,
  };
}

/** Throws when the device refuses the write. */
export function savePrefs(kv: KeyValue, prefs: Prefs): void {
  kv.setItem(
    PREFS_KEY,
    JSON.stringify({ v: SAVE_VERSION, settings: prefs.settings, speed: prefs.speed, learn: prefs.learn }),
  );
}
