import { effectiveSuit, isTrump, strength, type Card, type Trump } from '../engine/index.ts';

/** All 24 cards as one mask: bit c is card c. */
export const ALL_CARDS = 0xffffff;

export function popcount(x: number): number {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

export function maskOf(cards: readonly Card[]): number {
  let m = 0;
  for (const c of cards) m |= 1 << c;
  return m;
}

/** The cards of a mask, ascending. */
export function cardsOf(mask: number): Card[] {
  const out: Card[] = [];
  for (let m = mask; m !== 0; m &= m - 1) out.push(31 - Math.clz32(m & -m));
  return out;
}

export interface TrumpTable {
  /** The suit each card counts as. */
  eff: Int8Array;
  /** The strength of each card, as the engine's strength(). */
  str: Int8Array;
  /** The cards that count as each suit, as masks by suit. */
  suit: Int32Array;
  /** The trumps as a mask; 0 at no trump. */
  trumps: number;
  /** The cards that count as each suit, strongest first. */
  order: Card[][];
  /** The four suits with trump first: the order in which the search tries them. */
  suitsTrumpFirst: number[];
}

function build(trump: Trump): TrumpTable {
  const eff = new Int8Array(24);
  const str = new Int8Array(24);
  const suit = new Int32Array(4);
  const order: Card[][] = [[], [], [], []];
  let trumps = 0;
  for (let c = 0; c < 24; c++) {
    const s = effectiveSuit(c, trump);
    eff[c] = s;
    str[c] = strength(c, trump);
    suit[s]! |= 1 << c;
    (order[s] as Card[]).push(c);
    if (isTrump(c, trump)) trumps |= 1 << c;
  }
  for (const o of order) o.sort((a, b) => (str[b] as number) - (str[a] as number));
  const suitsTrumpFirst = [0, 1, 2, 3].sort((a, b) => Number(b === trump) - Number(a === trump));
  return { eff, str, suit, trumps, order, suitsTrumpFirst };
}

/** One table for each choice of trump, 0 to 4. */
export const TABLES: readonly TrumpTable[] = ([0, 1, 2, 3, 4] as Trump[]).map(build);
