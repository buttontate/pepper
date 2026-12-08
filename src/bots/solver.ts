import type { Card, Seat, Trump } from '../engine/index.ts';
import { TABLES, popcount, type TrumpTable } from './bits.ts';

const BITS = 18;
const SIZE = 1 << BITS;
const MASK = SIZE - 1;
const SHIFT = 32 - BITS;
const FULL = (SIZE * 3) / 4;

/**
 * Exact search with every card visible: the most tricks the counting seats can still take. The counting
 * seats play to make that number as large as they can; every other seat plays to make it as small as it can.
 */
export class Solver {
  private readonly ttKey = new Int32Array(SIZE);
  private readonly ttGen = new Int32Array(SIZE);
  private readonly ttLo = new Int8Array(SIZE);
  private readonly ttHi = new Int8Array(SIZE);
  private gen = 0;
  private stored = 0;
  private readonly h = new Int32Array(4);
  private readonly next = new Int8Array(4);
  private readonly maximising = [false, false, false, false];
  private counting = 0;
  private playing = 4;
  private trump: Trump = 4;
  private t: TrumpTable = TABLES[4]!;

  /**
   * hands: the cards each seat holds now, as masks by seat. sittingOut: a seat that takes no part.
   * counting: a mask of the seats whose tricks are counted (bit s for seat s): a team, or one seat alone.
   */
  setup(hands: ArrayLike<number>, trump: Trump, sittingOut: Seat | null, counting: number): void {
    for (let s = 0; s < 4; s++) this.h[s] = s === sittingOut ? 0 : (hands[s] as number);
    this.trump = trump;
    this.t = TABLES[trump]!;
    this.playing = sittingOut === null ? 4 : 3;
    for (let s = 0; s < 4; s++) {
      let n = (s + 1) & 3;
      if (n === sittingOut) n = (n + 1) & 3;
      this.next[s] = n;
      this.maximising[s] = ((counting >>> s) & 1) === 1;
    }
    this.counting = counting;
    this.gen++;
    this.stored = 0;
  }

  /** The most tricks the counting seats can still take. `trick` holds the cards already played to the trick in progress, the leader's first. */
  best(leader: Seat, trick: readonly Card[]): number {
    const at = this.replay(leader, trick);
    const left = popcount(this.h[at.seat]!);
    if (trick.length === 0) return this.search(leader, -1, left + 1);
    return this.play(at.seat, trick.length, at.onTable, at.led, at.bestStr, at.bestSeat, -1, left + 1);
  }

  /** The same figure after each of `options`, the cards the seat to act might play now. */
  afterEach(options: readonly Card[], leader: Seat, trick: readonly Card[]): number[] {
    const at = this.replay(leader, trick);
    const seat = at.seat;
    const left = popcount(this.h[seat]!);
    const { eff, str } = this.t;
    return options.map((c) => {
      const s = eff[c]!;
      const v = str[c]!;
      let led = at.led;
      let bestStr = at.bestStr;
      let bestSeat = at.bestSeat;
      if (trick.length === 0) {
        led = s;
        bestStr = v;
        bestSeat = seat;
      } else if (v > bestStr && (s === led || s === this.trump)) {
        bestStr = v;
        bestSeat = seat;
      }
      this.h[seat]! ^= 1 << c;
      const r = this.play(
        this.next[seat]!,
        trick.length + 1,
        at.onTable | (1 << c),
        led,
        bestStr,
        bestSeat,
        -1,
        left + 1,
      );
      this.h[seat]! ^= 1 << c;
      return r;
    });
  }

  private replay(leader: Seat, trick: readonly Card[]) {
    const { eff, str } = this.t;
    let seat: number = leader;
    let onTable = 0;
    let led = -1;
    let bestStr = -1;
    let bestSeat = -1;
    trick.forEach((c, i) => {
      const s = eff[c]!;
      const v = str[c]!;
      if (i === 0) {
        led = s;
        bestStr = v;
        bestSeat = seat;
      } else if (v > bestStr && (s === led || s === this.trump)) {
        bestStr = v;
        bestSeat = seat;
      }
      onTable |= 1 << c;
      seat = this.next[seat]!;
    });
    return { seat, onTable, led, bestStr, bestSeat };
  }

  /** At the start of a trick. */
  private search(leader: number, alpha: number, beta: number): number {
    const h = this.h;
    const rem = h[0]! | h[1]! | h[2]! | h[3]!;
    if (rem === 0) return 0;
    const n = popcount(h[leader]!);
    if (alpha >= n) return n;
    if (beta <= 0) return 0;
    const key = rem * 4 + leader;
    const { ttGen, ttKey, gen } = this;
    let idx = Math.imul(key, 0x9e3779b1) >>> SHIFT;
    let lo = 0;
    let hi = n;
    while (ttGen[idx] === gen) {
      if (ttKey[idx] === key) {
        lo = this.ttLo[idx]!;
        hi = this.ttHi[idx]!;
        break;
      }
      idx = (idx + 1) & MASK;
    }
    if (lo >= beta) return lo;
    if (hi <= alpha) return hi;
    if (lo === hi) return lo;
    const a = alpha > lo ? alpha : lo;
    const b = beta < hi ? beta : hi;
    const v = this.play(leader, 0, 0, -1, -1, -1, a, b);
    if (v <= a) {
      if (v < hi) hi = v;
    } else if (v >= b) {
      if (v > lo) lo = v;
    } else {
      lo = v;
      hi = v;
    }
    idx = Math.imul(key, 0x9e3779b1) >>> SHIFT;
    while (ttGen[idx] === gen && ttKey[idx] !== key) idx = (idx + 1) & MASK;
    if (ttGen[idx] !== gen) {
      if (this.stored >= FULL) return v;
      this.stored++;
    }
    ttGen[idx] = gen;
    ttKey[idx] = key;
    this.ttLo[idx] = lo;
    this.ttHi[idx] = hi;
    return v;
  }

  /** Seat p plays the k-th card of a trick. */
  private play(
    p: number,
    k: number,
    onTable: number,
    led: number,
    bestStr: number,
    bestSeat: number,
    alpha: number,
    beta: number,
  ): number {
    if (k === this.playing) {
      const gain = (this.counting >>> bestSeat) & 1;
      return gain + this.search(bestSeat, alpha - gain, beta - gain);
    }
    const h = this.h;
    const { suit, order, str, suitsTrumpFirst } = this.t;
    let legal = h[p]!;
    if (k > 0) {
      const follow = legal & suit[led]!;
      if (follow !== 0) legal = follow;
    }
    const maximising = this.maximising[p]!;
    const others = (h[0]! | h[1]! | h[2]! | h[3]! | onTable) & ~h[p]!;
    let best = maximising ? -1 : 99;
    const np = this.next[p]!;
    const trump = this.trump;
    for (let si = 0; si < 4; si++) {
      const s = suitsTrumpFirst[si]!;
      if ((legal & suit[s]!) === 0) continue;
      const ord = order[s]!;
      let prevMine = false;
      for (let i = 0; i < ord.length; i++) {
        const c = ord[i]!;
        const bit = 1 << c;
        if ((legal & bit) !== 0) {
          if (prevMine) continue;
          prevMine = true;
          h[p]! ^= bit;
          let nl = led;
          let nb = bestStr;
          let ns = bestSeat;
          const v = str[c]!;
          if (k === 0) {
            nl = s;
            nb = v;
            ns = p;
          } else if (v > bestStr && (s === led || s === trump)) {
            nb = v;
            ns = p;
          }
          const r = this.play(np, k + 1, onTable | bit, nl, nb, ns, alpha, beta);
          h[p]! ^= bit;
          if (maximising) {
            if (r > best) {
              best = r;
              if (r > alpha) {
                alpha = r;
                if (alpha >= beta) return best;
              }
            }
          } else if (r < best) {
            best = r;
            if (r < beta) {
              beta = r;
              if (alpha >= beta) return best;
            }
          }
        } else if ((others & bit) !== 0) prevMine = false;
      }
    }
    return best;
  }
}
