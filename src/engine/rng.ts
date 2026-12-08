// src/engine/rng.ts
import type { Card } from './cards.ts';

export type RngState = [number, number, number, number];

function fmix32(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

const rotl = (x: number, k: number): number => ((x << k) | (x >>> (32 - k))) >>> 0;

export function nextUint32(s: RngState): number {
  const result = Math.imul(rotl(Math.imul(s[1], 5) >>> 0, 7), 9) >>> 0;
  const t = (s[1] << 9) >>> 0;
  s[2] = (s[2] ^ s[0]) >>> 0;
  s[3] = (s[3] ^ s[1]) >>> 0;
  s[1] = (s[1] ^ s[2]) >>> 0;
  s[0] = (s[0] ^ s[3]) >>> 0;
  s[2] = (s[2] ^ t) >>> 0;
  s[3] = rotl(s[3], 11);
  return result;
}

export function nextBelow(s: RngState, n: number): number {
  const limit = 0x100000000 - (0x100000000 % n);
  let r = nextUint32(s);
  while (r >= limit) r = nextUint32(s);
  return r % n;
}

export function shuffle<T>(s: RngState, items: T[]): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = nextBelow(s, i + 1);
    const x = items[i] as T;
    items[i] = items[j] as T;
    items[j] = x;
  }
}

function seedWords(seedHex: string): number[] {
  if (!/^[0-9a-f]{32}$/.test(seedHex)) throw new Error('A seed is 32 lower-case hex characters');
  return [0, 1, 2, 3].map((i) => parseInt(seedHex.slice(i * 8, i * 8 + 8), 16));
}

function warmedUp(words: number[]): RngState {
  const s = words as RngState;
  if ((s[0] | s[1] | s[2] | s[3]) === 0) s[0] = 1;
  for (let i = 0; i < 8; i++) nextUint32(s);
  return s;
}

export function rngFromSeed(seedHex: string): RngState {
  return warmedUp(seedWords(seedHex).map((w, i) => fmix32(w ^ Math.imul(0x9e3779b9, i + 1))));
}

export function rngFromNumber(n: number): RngState {
  return warmedUp([1, 2, 3, 4].map((i) => fmix32((n ^ Math.imul(0x85ebca6b, i)) >>> 0)));
}

export function hashSeed(seedHex: string, ...parts: number[]): number {
  let h = 0x811c9dc5;
  for (const w of seedWords(seedHex)) h = fmix32(h ^ w);
  for (const p of parts) h = fmix32(Math.imul(h, 31) ^ (p >>> 0));
  return h;
}

export function dealHands(s: RngState): Card[][] {
  const deck = Array.from({ length: 24 }, (_, i) => i);
  shuffle(s, deck);
  return [0, 1, 2, 3].map((seat) => deck.slice(seat * 6, seat * 6 + 6).sort((a, b) => a - b));
}
