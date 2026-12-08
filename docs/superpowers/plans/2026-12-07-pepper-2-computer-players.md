# Pepper Computer Players Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The rule-of-thumb player (version 1), the simulation player that ships, and an evaluation harness that proves the nine gates of spec 7.5 and records the reported figures, ending with a committed report that passes.

**Architecture:** `src/bots/` is plain TypeScript with no dependency. It turns a per-seat view from the engine into a decision and never sees a `GameState`. The simulation player deals the cards it cannot see many times, solves each deal exactly with a small search over bit masks, and picks the option with the best average; the rule-of-thumb player supplies its conventions, its tie-breaks and its fallback. `eval/` is a Node-only harness that plays the players against each other through the engine, runs the nine gates, and writes the report that plan 5's deploy gate reads.

**Tech Stack:** TypeScript 6.0 (strict, erasable syntax only), Vitest 5, Node 26 (which runs `.ts` files directly) with its built-in `worker_threads`. No new package.

**Spec:** `docs/superpowers/specs/2026-12-07-pepper-web-app-design.md`. This plan implements section 7 (the computer players), the "Computer players" row of 8.1, the evaluation part of section 10 and 11.1 item 4.

**Plan 2 of 5.** Plan 1 (`docs/superpowers/plans/2026-12-07-pepper-1-rules-engine.md`) must be finished: `npm run check` passes. Every engine name used here is defined in plan 1's Interfaces blocks. Plan 3 runs `decide` in a Web Worker and owns the fallback of spec 7.4 ("Off the main thread", "Fallback"); this plan makes `decide` safe to call there. Plan 5 runs the commands of Task 15 on GitHub and reads `evaluation/report.json`.

## Global Constraints

- Plan 1's numbering holds everywhere: seats 0 to 3 are South, West, North, East; a card is `suit * 6 + rank` with suits 0 to 3 spades, hearts, diamonds, clubs and ranks 0 to 5 for 9, 10, J, Q, K, A; no trump is 4; bids are levels 1 to 7 with 6 little pepper and 7 big pepper; team 0 is South and North.
- A computer player receives a `SeatView` and a 32-bit seed, never a `GameState`. Nothing under `src/bots/` imports from anywhere but `../engine/index.ts` and its own folder (tests may also import `../engine/testkit.ts`). Task 9 adds a test that reads the sources and fails on any other import.
- `src/bots/` must run unchanged in a browser, a Web Worker and Node: no `Math.random`, `Date`, timers, `window`, `document`, storage, network or Node module. The only clock it reads is `performance.now()`, and only as the default of `DecideOptions.now`. All randomness comes from `rngFromNumber(seed)`.
- Everything under `src/` must run on Chrome 100 and Safari 15.4. It is type-checked against the ES2022 library: no `toSorted`, `findLast` or `Object.groupBy`; `structuredClone` is allowed; no top-level `await`; no regular-expression lookbehind. `eval/` and `scripts/` are Node only and are not held to this.
- This plan adds no dependency of any kind, runtime or development.
- **Version 1 is frozen.** Once Task 3 passes, no later task and no tuning may change `src/bots/count.ts` or `src/bots/ruleOfThumb.ts`. Version 1 is the yardstick of gate 4, the tie-breaker, the model behind the call-fit weights and the fallback (spec 7.3), so a change to it moves every figure.
- Every number the simulation player can be tuned with lives in `src/bots/tuning.ts`. The gates measure exactly the numbers that ship (spec 7.5).
- The gates run on fixed lists of seeds that are never used for tuning; tuning uses a second family of seeds that no gate can produce (Task 9). Nothing is ever adjusted to move a reported figure (spec 7.5, section 14).
- The simulation player never chooses at random. Options as good as the best for the game and within the tie margin of its points go to version 1, and anything still equal is settled by the order spades, hearts, diamonds, clubs, then no trump (spec 7.4 "Ties").
- Hand counts are held as twice the count of spec 7.3, so that halves are whole numbers: 2 is one trick.
- A set of seats is a 4-bit mask with bit `s` for seat `s`: `0b0101` is South and North, `0b1010` is West and East. A set of cards is a 24-bit mask with bit `c` for card `c`.
- The evaluation report is produced on the developer's machine and committed by the developer. No workflow ever commits, because every commit in the public history must belong to the owner's account, `buttontate`.
- Tests sit beside the code as `*.test.ts`. A test that pins a spec rule names it in its title, for example `(7.5 gate 3)`. The test code in this plan is written for reading and its lines are long: before every commit run `npm run format`, then `npm run typecheck` and `npm run lint`.
- To run one test by name, Vitest 5 matches the full name joined with ` > `. A name that matches nothing still exits 0 with every test skipped, so read the counts.
- Git: never change git configuration, never pass `--author`, never push, and never create a remote. Nothing is published by this plan.

## Review Focus

Five conditions the spec implies but does not spell out, most likely first. Each is the kind of thing that hurts a player without failing any gate, and each is pinned by a test in the task named.

1. **A decision asked for a second time.** After a reload the controller asks again and must get the same answer (spec 8.2). The same view and seed give the same `Decision`, also when the view has been through `JSON.stringify` and `JSON.parse`, and whatever was decided in between. Pinned in Task 8.
2. **Late in a hand, when what is known leaves very few possible deals, or one.** The sampler must still return a deal that fits everything known, quickly, and never give up. Pinned in Task 6.
3. **A partner sitting out.** Three players, a pile of cards out of play, and a seat with no cards appear in every part: the search, what a seat knows, the sampler and whole hands. Pinned in Tasks 4, 5 and 8.
4. **The left bower led, seen from the middle of the trick.** A seat that does not follow has shown out of trump, not out of the suit printed on the jack. Pinned in Tasks 4 and 5.
5. **A slow phone.** When the 3-second cap passes, `decide` still returns a legal action and marks it `'capped'`; when the simulation throws, it returns version 1's choice and marks it `'error'`. Pinned in Task 8.

Two more that the spec does name are pinned as well: a human who bids wildly cannot push a deal's weight to nothing (Task 6, and gate 7 measures the effect), and scores far below zero or both near 30 change only the game-ending part of an option's value (Tasks 7 and 8).

## File Structure

```
src/bots/
  bits.ts         cards as bit masks; one table per trump: the compact copy of the rules (spec 7.4)
  count.ts        the hand count of spec 7.3, in halves. Frozen after Task 3
  ruleOfThumb.ts  version 1: every decision of spec 7.3, also among a subset of the legal actions. Frozen after Task 3
  solver.ts       exact search with every card visible
  knowledge.ts    what a seat can work out from its view: unseen cards, who is out of which suit, pile sizes
  types.ts        Decision, DecideOptions, Tuning
  tuning.ts       the numbers that ship, and the 3-second cap
  sampler.ts      deals the unseen cards at random to fit what is known; the call-fit weight of a deal
  utility.ts      what a result is worth: the game result and the points difference, kept apart; the bias correction
  simulation.ts   decide and decideWith: one function for each kind of decision
  index.ts        the public surface: decide, ruleOfThumb, Decision, DecideOptions
  testkit.ts      test data: the reference hands of version 1
eval/
  seeds.ts        gateSeed and tuningSeed; how much each gate plays
  players.ts      Player; simulation, rule, random, highestBid, oneOver, hybrid
  playGame.ts     plays a game between four players through the engine and records what the gates need
  purity.test.ts  src/bots imports nothing but the engine and reads no clock but the one it is given
  gates/
    search.ts     gate 3: the search against the engine
    fair.ts       gate 2: hidden cards rearranged
    forced.ts     gate 9: positions with a provably best action
    long.ts       gates 1, 4, 5, 6 and 7 and the reported figures, as a list of independent items
    timing.ts     gate 8
  positions/forced.json   the positions of gate 9
  pool.ts, worker.ts      spread items over worker threads; split them into shards
  report.ts       builds the report from the records; writes it in plain words
  cli.ts          all | shard | merge | timing | tune, as main(argv) so that its refusals can be tested
  legal300.slow.test.ts   the 300-hand legality run of spec section 10
scripts/
  source-hash.ts  one hash of the engine and computer-player sources, the same on Windows and Linux
evaluation/
  report.json, report.md  the committed report of the last full evaluation
```

What later plans rely on, exactly: `decide`, `ruleOfThumb`, `Decision` and `DecideOptions` from `src/bots/index.ts` (Task 8); `npm run eval`, `node eval/cli.ts shard <k> <n> --out <dir>`, `node eval/cli.ts merge <dir> --compare <file>` and `node eval/cli.ts timing` (Task 15); `SOURCE_PATHS` and `sourceHash()` from `scripts/source-hash.ts` (Task 13); `sourceHash` and `passed` in `evaluation/report.json` (Tasks 14 and 17); and `eval/legal300.slow.test.ts` (Task 12).

---

### Task 1: Cards as bit masks, and the hand count

**Files:**
- Create: `src/bots/bits.ts`, `src/bots/count.ts`, `src/bots/testkit.ts`
- Test: `src/bots/bits.test.ts`, `src/bots/count.test.ts`

**Interfaces:**
- Consumes, from `src/engine/index.ts`: `Card`, `Trump`, `Call`, `effectiveSuit`, `isTrump`, `strength`, `parseCards`.
- Produces:
  - from `src/bots/bits.ts`: `ALL_CARDS = 0xffffff`; `popcount(x: number): number`; `maskOf(cards: readonly Card[]): number`; `cardsOf(mask: number): Card[]` (ascending); `TABLES: readonly TrumpTable[]`, one for each trump 0 to 4, where

```ts
export interface TrumpTable {
  /** The suit each card counts as, by card. */
  eff: Int8Array;
  /** The strength of each card, exactly the engine's strength(). */
  str: Int8Array;
  /** The cards that count as each suit, as a mask by suit. */
  suit: Int32Array;
  /** The trumps as a mask; 0 at no trump. */
  trumps: number;
  /** The cards that count as each suit, strongest first. */
  order: Card[][];
  /** The four suits with trump first: the order in which the search tries them. */
  suitsTrumpFirst: number[];
}
```

  - from `src/bots/count.ts`: `count2(hand: number, trump: Trump, bidderLeadsNoTrump: boolean): number`, twice the hand count of spec 7.3 for the six cards of the mask `hand`, alone (with partner along is this plus 2); `bestTrump(hand: number, bidderLeadsNoTrump: boolean): { trump: Trump; count2: number }`, the trump with the best count, equal counts going to the first of spades, hearts, diamonds, clubs, no trump.
  - from `src/bots/testkit.ts`: `mask(codes: string): number` (`maskOf(parseCards(codes))`) and `VECTORS`, below.

`VECTORS` is the test data for version 1. Every row was produced by two implementations written separately from the words of spec 7.3, which agreed on all 134,596 possible hands. Copy it exactly.

```ts
// src/bots/testkit.ts
import { parseCards, type Call, type Trump } from '../engine/index.ts';
import { maskOf } from './bits.ts';

/** A hand written as card codes, as a mask. */
export const mask = (codes: string): number => maskOf(parseCards(codes));

/**
 * Reference hands for version 1 (spec 7.3). Each row: the hand; twice its count alone for spades, hearts, diamonds, clubs and
 * no trump when the bidder's left leads at no trump; the same when the bidder leads; its calls under the default settings as
 * first to speak, as forced dealer, with lowest bid 1, and over a bid of 4; the trump it names; its call as first to speak and
 * its trump when the bidder leads at no trump; then for each of the five trumps its discard, the card it hands over, and its opinion.
 */
// prettier-ignore
export const VECTORS: [string, number[], number[], Call[], Trump, Call, Trump, string, string, string][] = [
  ['JS JC AS KS AH 9D', [10, 1, 3, 8, 4], [10, 1, 3, 8, 6], [6, 6, 6, 6], 0, 6, 0, '9D 9D JC 9D 9D', 'JS AH 9D JC AS', 'yes maybe maybe yes yes'],
  ['QS 10S KH QH AD KD', [4, 4, 1, 0, 2], [4, 4, 1, 0, 5], [3, 3, 3, 'pass'], 0, 3, 4, 'QH 10S 10S 10S 10S', 'QS KH AD AD AD', 'maybe maybe maybe maybe yes'],
  ['9S JH 10H 9H QD JD', [-1, 6, 5, -3, 0], [-1, 6, 5, -3, 0], [4, 4, 4, 'pass'], 1, 4, 1, 'JD 9S 9S 9S 9S', '9S JH JD QD QD', 'no yes yes no no'],
  ['AC KC QC 10C 9C 10D', [-1, -1, 1, 6, 2], [-1, -1, 1, 6, 5], [4, 4, 4, 'pass'], 3, 4, 3, '10D 10D 9C 10D 10D', 'AC AC 10D AC AC', 'maybe maybe maybe yes yes'],
  ['JS JC AS KS QS 10S', [12, -1, -1, 5, 2], [12, -1, -1, 5, 5], [7, 7, 7, 7], 0, 7, 0, '10S JC JC 10S JC', 'JS AS AS JC AS', 'yes maybe maybe yes yes'],
  ['AS KS QS AH KH QH', [6, 6, 1, 1, 4], [6, 6, 1, 1, 10], [4, 4, 4, 'pass'], 0, 6, 4, 'QH QS QS QS QS', 'AS AH AS AS AS', 'yes yes maybe maybe yes'],
  ['AS 9S AH 9H AD AC', [7, 7, 5, 5, 8], [7, 7, 5, 5, 8], [5, 5, 5, 5], 4, 5, 4, '9H 9S 9S 9S 9S', 'AS AH AD AC AS', 'maybe maybe maybe maybe yes'],
  ['AH 9H AD 9D AC 9C', [3, 5, 5, 5, 6], [3, 5, 5, 5, 6], [4, 4, 4, 'pass'], 4, 4, 4, '9H 9D 9H 9H 9H', 'AH AH AD AC AH', 'maybe maybe maybe maybe yes'],
  ['9S 10S 9H 10H 9D 10D', [1, 1, 1, -3, 0], [1, 1, 1, -3, 0], ['pass', 3, 1, 'pass'], 0, 'pass', 0, '9H 9S 9S 9S 9S', '10S 10H 10D 10S 10S', 'no no no no no'],
  ['JH JD AH KH 9S 9C', [1, 8, 6, 1, 2], [1, 8, 6, 1, 4], [5, 5, 5, 5], 1, 5, 1, 'JD 9S 9S 9S 9S', '9S JH JD 9C AH', 'maybe yes yes maybe yes'],
  ['JD AD KD QD 10D 9C', [-1, 1, 7, 1, 2], [-1, 1, 7, 1, 5], [4, 4, 4, 'pass'], 2, 4, 2, '9C 9C 9C 10D 9C', 'AD JD JD 9C AD', 'maybe maybe yes maybe yes'],
  ['JS AS 9H 10H QD KC', [2, 3, 1, 3, 2], [2, 3, 1, 3, 2], ['pass', 3, 2, 'pass'], 1, 'pass', 1, 'QD QD KC QD QD', 'JS 10H QD JS AS', 'yes maybe maybe yes yes'],
  ['JS JC AS 9H 10H QH', [6, 5, -1, 5, 2], [6, 5, -1, 5, 2], [4, 4, 4, 'pass'], 0, 4, 0, '9H JC JC 9H JC', 'JS QH AS JC AS', 'yes maybe maybe yes yes'],
  ['AS KS 9H AD KD 10D', [3, 4, 7, 2, 4], [3, 4, 7, 2, 8], [4, 4, 4, 'pass'], 2, 5, 4, '9H KS 9H 9H 9H', 'AS 9H AD AS AS', 'maybe maybe yes maybe yes'],
  ['JC AC KC AS KS 9H', [8, 4, 2, 8, 4], [8, 4, 2, 8, 8], [5, 5, 5, 5], 0, 5, 0, '9H KS 9H 9H 9H', 'JC 9H AS JC AS', 'yes maybe maybe yes yes'],
  ['JS 9S AH 10H AD 9D', [6, 3, 3, 3, 4], [6, 3, 3, 3, 4], [4, 4, 4, 'pass'], 0, 4, 0, '10H 9S 9S 9S 9S', 'JS AH AD JS AH', 'yes maybe maybe maybe yes'],
];
```

- [ ] **Step 1: Write the failing tests**

```ts
// src/bots/bits.test.ts
import { describe, expect, it } from 'vitest';
import { effectiveSuit, isTrump, parseCard, parseCards, strength, type Trump } from '../engine/index.ts';
import { ALL_CARDS, TABLES, cardsOf, maskOf, popcount } from './bits.ts';

describe('cards as bit masks', () => {
  it('turns cards into a mask and back, ascending', () => {
    const hand = parseCards('JS JC AS KS AH 9D');
    expect(cardsOf(maskOf(hand))).toEqual([...hand].sort((a, b) => a - b));
    expect([popcount(maskOf(hand)), popcount(ALL_CARDS), popcount(0)]).toEqual([6, 24, 0]);
  });
});

describe('the table for each trump', () => {
  it('ranks seven trumps with both bowers on top, and leaves the other suit of that colour five cards (5.3 rules 1 to 3)', () => {
    const spades = TABLES[0]!;
    expect(spades.order[0]).toEqual(parseCards('JS JC AS KS QS 10S 9S'));
    expect(spades.order[3]).toEqual(parseCards('AC KC QC 10C 9C'));
    expect(spades.order[1]).toEqual(parseCards('AH KH QH JH 10H 9H'));
    expect(cardsOf(spades.trumps)).toEqual(parseCards('9S 10S JS QS KS AS JC'));
    expect([spades.eff[parseCard('JC')], spades.suit[3]]).toEqual([0, maskOf(parseCards('AC KC QC 10C 9C'))]);
  });

  it('has no trumps and no bowers at no trump (5.3 rule 4)', () => {
    expect(TABLES[4]!.trumps).toBe(0);
    expect(TABLES[4]!.order[3]).toEqual(parseCards('AC KC QC JC 10C 9C'));
  });

  it('agrees with the engine on every card under every trump (7.4 "Its own copy of the rules")', () => {
    for (const trump of [0, 1, 2, 3, 4] as Trump[]) {
      const t = TABLES[trump]!;
      for (let c = 0; c < 24; c++) {
        expect([t.eff[c], t.str[c], ((t.trumps >>> c) & 1) === 1]).toEqual([effectiveSuit(c, trump), strength(c, trump), isTrump(c, trump)]);
      }
    }
  });

  it('lists the trump suit first for the search', () => {
    expect(TABLES[2]!.suitsTrumpFirst).toEqual([2, 0, 1, 3]);
    expect(TABLES[4]!.suitsTrumpFirst).toEqual([0, 1, 2, 3]);
  });
});
```

```ts
// src/bots/count.test.ts
import { describe, expect, it } from 'vitest';
import type { Trump } from '../engine/index.ts';
import { bestTrump, count2 } from './count.ts';
import { VECTORS, mask } from './testkit.ts';

const TRUMPS: Trump[] = [0, 1, 2, 3, 4];
const S = 0, NT = 4;

describe('the hand count (7.3), in halves', () => {
  it.each(VECTORS)('counts %s for each trump under both no-trump leads', (hand, left, bidder) => {
    expect(TRUMPS.map((t) => count2(mask(hand), t, false))).toEqual(left);
    expect(TRUMPS.map((t) => count2(mask(hand), t, true))).toEqual(bidder);
  });

  it('counts 1 for each trump in unbroken order from the right bower down', () => {
    expect(count2(mask('JS JC AS KS QS 10S'), S, false)).toBe(12);
    expect(count2(mask('JS AS KS 9H 10H 9D'), S, false)).toBe(5);   // the run stops at the missing left bower: 1 + 1 + 1/2
  });

  it('counts the left bower and the ace of trump 1 only with three or more trumps, and any other trump 1/2', () => {
    expect(count2(mask('JC 10S 9S 9H 10H 9D'), S, false)).toBe(4);
    expect(count2(mask('AS 10S 9S 9H 10H 9D'), S, false)).toBe(4);
    expect(count2(mask('JC 9S 9H 10H 9D 10D'), S, false)).toBe(1);  // 1/2 + 1/2, less 1/2 for being a trump short
    expect(count2(mask('AS 9S 9H 10H 9D 10D'), S, false)).toBe(1);
  });

  it('counts an outside ace 1 in a suit of at most two cards, else 1/2, and a king 1/2 beside its ace', () => {
    expect(count2(mask('9S 10S QS AH 9H 9D'), S, false)).toBe(5);
    expect(count2(mask('9S 10S QS AH 10H 9H'), S, false)).toBe(4);
    expect(count2(mask('9S 10S QS AH KH 9D'), S, false)).toBe(6);
    expect(count2(mask('9S 10S QS KH QH 9D'), S, false)).toBe(3);
    expect(count2(mask('9S 10S QS AC KC JC'), S, false)).toBe(8);   // the left bower is a trump, not a third club
  });

  it('takes off 1/2 for each trump short of three', () => {
    expect(count2(mask('9H 10H QH 9D 10D QD'), S, false)).toBe(-3);
  });

  it('counts only aces at no trump when the left of the bidder leads, and kings and queens too when the bidder leads', () => {
    expect(count2(mask('AS AH AD AC 9S 9H'), NT, false)).toBe(8);
    expect([count2(mask('AS KS QS 9H 10H 9D'), NT, false), count2(mask('AS KS QS 9H 10H 9D'), NT, true)]).toEqual([2, 5]);
    expect([count2(mask('KS 9S KH 9D 10D QD'), NT, false), count2(mask('KS 9S KH 9D 10D QD'), NT, true)]).toEqual([0, 1]);
    expect(count2(mask('AS QS 9S 9H 10H 9D'), NT, true)).toBe(2);   // a queen needs both the ace and the king
  });
});

describe('the best trump (7.3 "Trump")', () => {
  it.each(VECTORS)('names the right trump for %s', (hand, left, bidder, _calls, trump, _callB, trumpB) => {
    expect(bestTrump(mask(hand), false)).toEqual({ trump, count2: Math.max(...left) });
    expect(bestTrump(mask(hand), true)).toEqual({ trump: trumpB, count2: Math.max(...bidder) });
  });

  it('settles equal counts in the order spades, hearts, diamonds, clubs, no trump', () => {
    expect(bestTrump(mask('JS AS 9H 10H QD KC'), false)).toEqual({ trump: 1, count2: 3 });   // hearts and clubs both count 3
    expect(bestTrump(mask('JC AC KC AS KS 9H'), false)).toEqual({ trump: 0, count2: 8 });   // spades and clubs both count 8
  });
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run src/bots/bits.test.ts src/bots/count.test.ts`
Expected: FAIL, because `./bits.ts` does not exist.

- [ ] **Step 3: Implement `src/bots/bits.ts`, `src/bots/count.ts` and `src/bots/testkit.ts`**

Build each `TrumpTable` once, at module load, from the engine's `effectiveSuit`, `strength` and `isTrump`, so the compact copy of the rules cannot drift from the engine's. `order[s]` is sorted by `str`, highest first.

`count2` follows the "Hand count" paragraph of spec 7.3 word for word, doubled. For a trump suit, walk `order[trump]` from the right bower down: a held card still in the unbroken run counts 2; after the first gap a held card counts 1, except the left bower (index 1) and the ace (index 2), which count 2 when the hand holds three or more trumps. An ace outside trump counts 2 when `popcount(hand & suit[s]) <= 2`, else 1, and a king beside it counts 1. Then take off 1 for each trump short of three. At no trump each ace counts 2; only when `bidderLeadsNoTrump`, a king counts 2 with its ace or 1 with any other card of its suit, and a queen counts 1 with both ace and king.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/bots/bits.test.ts src/bots/count.test.ts`
Expected: PASS, 43 tests in 2 files.

- [ ] **Step 5: Commit**

```bash
git add src/bots/bits.ts src/bots/bits.test.ts src/bots/count.ts src/bots/count.test.ts src/bots/testkit.ts
git commit -m "Add bit-mask card tables and the rule-of-thumb hand count"
```

---

### Task 2: Version 1 before the first lead

**Files:**
- Create: `src/bots/ruleOfThumb.ts`
- Test: `src/bots/ruleOfThumb.test.ts`

**Interfaces:**
- Consumes: Task 1; from the engine `Action`, `Bid`, `Call`, `Card`, `Opinion`, `Seat`, `SeatView`, `Trump`, `bidValue`, `gameWinner`.
- Produces, from `src/bots/ruleOfThumb.ts`:
  - `bidForCount(alone2: number, current: Bid | null, lowestBid: 1 | 3, forced: boolean): Call`: the call of spec 7.3 "Bidding" for a hand whose best count alone is `alone2` halves, when `current` is the bid to beat
  - `ruleDiscard(hand: number, trump: Trump, among?: number): Card`: spec 7.3 "Discard". `among` is a mask of the cards that may be chosen and defaults to `hand`; suit lengths are always those of `hand`
  - `ruleHandover(hand: number, trump: Trump): Card`; `ruleOpinion(hand: number, trump: Trump): Opinion`
  - `ruleLetsGo(own: Opinion, partners: Opinion): boolean`: spec 7.3 "Play or let them have it", before the rule about winning the game
  - `bidWinsGame(scores: [number, number], bidder: Seat, bid: Bid): boolean`: would the bid value, added to the bidding side's score, win the game for it (`gameWinner`)
  - `ruleOfThumbAmong(view: SeatView, candidates: Action[]): Action`: version 1's choice among `candidates`, a non-empty part of `view.legal` in the engine's order; throws when it is empty
  - `ruleOfThumb(view: SeatView): Action`, which is `ruleOfThumbAmong(view, view.legal)`

- [ ] **Step 1: Write the failing test**

```ts
// src/bots/ruleOfThumb.test.ts
import { describe, expect, it } from 'vitest';
import { cardCode, gameFromDeal, parseCards, viewFor, type Bid, type GameState, type Seat, type Trump } from '../engine/index.ts';
import { DEAL_A, bid, decide, discard, handover, opinion, partner, pass, run, southBids, trump } from '../engine/testkit.ts';
import { bidForCount, bidWinsGame, ruleDiscard, ruleHandover, ruleLetsGo, ruleOfThumb, ruleOfThumbAmong, ruleOpinion } from './ruleOfThumb.ts';
import { VECTORS, mask } from './testkit.ts';

const TRUMPS: Trump[] = [0, 1, 2, 3, 4];
const codes = (cards: number[]) => cards.map(cardCode).join(' ');
/** What version 1 does for whoever is to act. */
const choice = (g: GameState) => ruleOfThumb(viewFor(g, g.hand.toAct as Seat));
const dealA = () => gameFromDeal({ hands: DEAL_A, dealer: 3, human: null });
/** A deal in which South holds nothing worth a bid. */
const WEAK = ['9S 10S 9H 10H 9D 10D', 'JS QS KS AS JH QH', 'KH AH JD QD KD AD', '9C 10C JC QC KC AC'].map((h) => parseCards(h));

describe('version 1 bidding (7.3 "Bidding")', () => {
  it.each(VECTORS)('calls on %s', (_hand, left, bidder, calls, _trump, callB) => {
    const alone = Math.max(...left);
    expect([bidForCount(alone, null, 3, false), bidForCount(alone, null, 3, true), bidForCount(alone, null, 1, false), bidForCount(alone, 4, 3, false)]).toEqual(calls);
    expect(bidForCount(Math.max(...bidder), null, 3, false)).toBe(callB);
  });

  it('bids big pepper on a count alone of 6, little pepper on a count with partner of 6 or more, else that count rounded down', () => {
    expect([12, 11, 10, 9, 8, 7, 6, 5, 4].map((alone2) => bidForCount(alone2, null, 3, false))).toEqual([7, 6, 6, 5, 5, 4, 4, 3, 3]);
    expect([3, 2, 1, 0, -3].map((alone2) => bidForCount(alone2, null, 3, false))).toEqual(['pass', 'pass', 'pass', 'pass', 'pass']);
    expect([3, 2, 1, 0, -1, -3].map((alone2) => bidForCount(alone2, null, 1, false))).toEqual([2, 2, 1, 1, 'pass', 'pass']);
  });

  it('makes its bid only if it beats the current bid, and as forced dealer falls back to the lowest allowed bid', () => {
    expect([bidForCount(8, 4, 3, false), bidForCount(8, 5, 3, false), bidForCount(12, 6, 3, false)]).toEqual([5, 'pass', 7]);
    expect([bidForCount(0, null, 3, true), bidForCount(0, null, 1, true), bidForCount(-3, null, 1, true)]).toEqual([3, 1, 1]);
  });

  it('bids through the engine: first to speak, over a bid, and as forced dealer', () => {
    expect(choice(dealA())).toEqual(bid(0, 6));
    expect(choice(run(dealA(), bid(0, 4)))).toEqual(pass(1));
    expect(choice(run(dealA(), pass(0), pass(1), pass(2)))).toEqual(bid(3, 4));
    const weak = run(gameFromDeal({ hands: WEAK, dealer: 0, human: null }), pass(1), pass(2), pass(3));
    expect(choice(weak)).toEqual(bid(0, 3));
    const low = run(gameFromDeal({ hands: WEAK, dealer: 0, human: null, settings: { lowestBid: 1, noTrumpLead: 'left' } }), pass(1), pass(2), pass(3));
    expect(choice(low)).toEqual(bid(0, 1));
  });
});

describe('version 1 after the bid (7.3)', () => {
  it.each(VECTORS)('discards, hands over and gives its opinion with %s', (hand, _l, _b, _c, _t, _cb, _tb, discards, handovers, opinions) => {
    expect(codes(TRUMPS.map((t) => ruleDiscard(mask(hand), t)))).toBe(discards);
    expect(codes(TRUMPS.map((t) => ruleHandover(mask(hand), t)))).toBe(handovers);
    expect(TRUMPS.map((t) => ruleOpinion(mask(hand), t)).join(' ')).toBe(opinions);
  });

  it('names the trump with the best count ("Trump")', () => {
    expect(choice(run(dealA(), bid(0, 4), pass(1), pass(2), pass(3)))).toEqual(trump(0, 0));
    expect(choice(run(dealA(), pass(0), pass(1), pass(2), bid(3, 3)))).toEqual(trump(3, 3));
  });

  it('takes a card on a bid of 5 or little pepper and brings partner along on 1 to 4 ("Partner or alone")', () => {
    expect(([3, 4, 5, 6] as Bid[]).map((level) => choice(southBids(level, 0)))).toEqual([partner(0, 'together'), partner(0, 'together'), partner(0, 'card'), partner(0, 'card')]);
  });

  it('discards and hands over through the engine ("Discard", "Hand-over rule")', () => {
    const g = run(southBids(5, 0), partner(0, 'card'));
    expect(choice(g)).toEqual(discard(0, '9D'));
    expect(choice(run(g, discard(0, '9D')))).toEqual(handover(2, '9S'));
  });

  it('says what its cards say ("Opinion")', () => {
    expect(choice(run(southBids(4, 0), partner(0, 'together')))).toEqual(opinion(1, 'maybe'));
    expect(choice(run(southBids(4, 4), partner(0, 'together')))).toEqual(opinion(1, 'yes'));
  });

  it('lets a bid go when neither opinion is yes and at least one is no ("Play or let them have it")', () => {
    expect([ruleLetsGo('maybe', 'no'), ruleLetsGo('no', 'maybe'), ruleLetsGo('no', 'no')]).toEqual([true, true, true]);
    expect([ruleLetsGo('maybe', 'maybe'), ruleLetsGo('yes', 'no'), ruleLetsGo('no', 'yes')]).toEqual([false, false, false]);
    const table = run(southBids(4, 0), partner(0, 'together'));
    expect(choice(run(table, opinion(1, 'no')))).toEqual(decide(3, false));    // East itself would say maybe
    expect(choice(run(table, opinion(1, 'maybe')))).toEqual(decide(3, true));
    expect(choice(run(southBids(4, 4), partner(0, 'together'), opinion(1, 'no')))).toEqual(decide(3, true));   // East holds an ace: yes
  });

  it('never lets a bid go when its value would win the game for the bidding side', () => {
    expect([bidWinsGame([26, 10], 0, 4), bidWinsGame([25, 10], 0, 4), bidWinsGame([10, 26], 0, 4), bidWinsGame([10, 23], 1, 6)]).toEqual([true, false, false, true]);
    expect(bidWinsGame([26, 30], 0, 4)).toBe(false);   // 30 all is a tie, and a tie plays on
    const table = run(southBids(4, 0, { scores: [26, 10] }), partner(0, 'together'), opinion(1, 'no'));
    expect(choice(table)).toEqual(decide(3, true));
  });
});

describe('version 1 among some of the legal actions (7.4 "Ties")', () => {
  it('applies its rule to those options only', () => {
    const naming = viewFor(run(dealA(), bid(0, 4), pass(1), pass(2), pass(3)), 0);
    expect(ruleOfThumbAmong(naming, [trump(0, 1), trump(0, 3), trump(0, 4)])).toEqual(trump(0, 3));   // clubs counts 8, no trump 4, hearts 1
    const discarding = viewFor(run(southBids(5, 0), partner(0, 'card')), 0);
    expect(ruleOfThumbAmong(discarding, [discard(0, 'AH'), discard(0, 'KS')])).toEqual(discard(0, 'KS'));   // neither is spare: the lowest trump offered
    expect(() => ruleOfThumbAmong(naming, [])).toThrow();
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/bots/ruleOfThumb.test.ts`
Expected: FAIL, because `./ruleOfThumb.ts` does not exist.

- [ ] **Step 3: Implement `src/bots/ruleOfThumb.ts`**

Spec 7.3 is the authority; read it beside this step. What it leaves to the code:

- `bidForCount`: big pepper when `alone2 >= 12`; little pepper when `alone2 + 2 >= 12`; otherwise the level `Math.floor((alone2 + 2) / 2)` when that is at least `lowestBid`. Make the bid only if it is higher than `current`; otherwise `'pass'`, or `lowestBid` when `forced`.
- In `ruleOfThumbAmong`, a seat is the forced dealer when `view.seat === view.dealer && view.bid === null`. The count uses `view.settings.noTrumpLead === 'bidder'`.
- `ruleDiscard`: try the suits in the order spades, hearts, diamonds, clubs, leaving out the trump suit; a suit qualifies when `among` holds a card of it that is not its ace; the suit with the fewest cards in `hand` wins and the first tried wins a tie; discard its lowest such card. If no suit qualifies, the lowest trump in `among`; if there is none, the lowest card in `among`.
- `ruleHandover`: the highest trump by `str`; with no trump in hand, or at no trump, the card with the highest `str`, the first of spades, hearts, diamonds, clubs winning a tie (so an ace before anything else).
- `ruleOpinion` at a trump suit: "yes" with `order[trump][0]`; or `order[trump][1]` and two or more trumps held; or `order[trump][2]` and three or more. "No" when the hand holds none of `order[trump][0..4]` and no ace. At no trump: "yes" with any ace; "no" without a king that has another card of its suit beside it.
- Deciding to play: the seat's own opinion is `ruleOpinion` of its own hand, its partner's is `view.opinion`. Let go when `ruleLetsGo(own, partner's)` and not `bidWinsGame(view.scores, view.bidder, view.bid)`.
- "Among those options only": for a trump, the candidate with the best `count2`, the first in the engine's order winning a tie; for a discard, `ruleDiscard(hand, trump, among)`; for every other kind before the first lead, version 1's own choice when it is among the candidates and otherwise the first candidate.
- In phase `play`, return the first candidate for now. Task 3 replaces that.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/bots/ruleOfThumb.test.ts`
Expected: PASS, 42 tests.

- [ ] **Step 5: Commit**

```bash
git add src/bots/ruleOfThumb.ts src/bots/ruleOfThumb.test.ts
git commit -m "Add the rule-of-thumb player's bidding, declaration, opinion and let-go rules"
```

---

### Task 3: Version 1 playing a card, and the freeze

**Files:**
- Modify: `src/bots/ruleOfThumb.ts`
- Test: `src/bots/ruleOfThumb.play.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces: `ruleOfThumbAmong` and `ruleOfThumb` now choose a card in phase `play` by spec 7.3 "Playing a card". Also exported from `src/bots/ruleOfThumb.ts`: `seatsOfTrick(leader: Seat, count: number, sittingOut: Seat | null): Seat[]`, the seats that played the first `count` cards of a trick, in order.

- [ ] **Step 1: Write the failing test**

The first line is the one in which every card was checked by hand against spec 7.3: Deal A, South bids 4 in spades with partner along, the other team plays.

```ts
// src/bots/ruleOfThumb.play.test.ts
import { describe, expect, it } from 'vitest';
import { applyAction, cardCode, gameFromDeal, parseCards, viewFor, type GameState, type Seat } from '../engine/index.ts';
import { CONTINUE, DEAL_A, bid, decide, opinion, partner, pass, play, playCards, run, southBids, trump } from '../engine/testkit.ts';
import { ruleOfThumb, ruleOfThumbAmong, seatsOfTrick } from './ruleOfThumb.ts';

/** Version 1 plays every seat from `g` to the end of the hand. Returns the cards in the order played, a gap between tricks. */
function playOut(g: GameState): { line: string; end: GameState } {
  const tricks: string[][] = [[]];
  while (g.hand.phase !== 'handEnd') {
    if (g.hand.toAct === null) {
      g = applyAction(g, CONTINUE);
      if (g.hand.phase === 'play') tricks.push([]);
      continue;
    }
    const action = ruleOfThumb(viewFor(g, g.hand.toAct));
    if (action.type === 'play') tricks[tricks.length - 1]!.push(cardCode(action.card));
    g = applyAction(g, action);
  }
  return { line: tricks.map((t) => t.join(' ')).join('  '), end: g };
}
const view = (g: GameState) => viewFor(g, g.hand.toAct as Seat);
/** South bids 4 in spades with partner along; the other team plays. South is to lead. */
const table = () => run(southBids(4, 0), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));

describe('version 1 playing a card (7.3 "Playing a card")', () => {
  it('plays Deal A the way the rules say, card for card', () => {
    const { line, end } = playOut(table());
    expect(line).toBe('JS 10S 9S 9C  JC QS 9H 10D  AH QH 10H 10C  9D KD JD QC  AD QD KC KS  AS KH JH AC');
    expect(end.hand.result).toMatchObject({ tricks: [5, 1], points: [4, 1] });
  });

  it('plays a whole hand from the deal, every decision its own (little pepper with a card, three players)', () => {
    const { line, end } = playOut(gameFromDeal({ hands: DEAL_A, dealer: 3, human: null }));
    expect(line).toBe('JS 10S 9C  JC QS 10D  AH QH 10C  AS KH QC  KS KD KC  9S AD AC');
    expect(end.hand.result).toMatchObject({ bidder: 0, bid: 6, trump: 0, mode: 'card', letGo: false, tricks: [6, 0], points: [7, -7] });
  });

  it('leads its highest trump on the bidding side while the other team may hold one, then its highest card outside trump', () => {
    expect(ruleOfThumb(view(table()))).toEqual(play(0, 'JS'));
    const drawn = playCards(table(), 'JS 10S 9S 9C  JC QS 9H 10D');   // every trump is now played or in South's hand
    expect(ruleOfThumb(view(run(drawn, CONTINUE)))).toEqual(play(0, 'AH'));
  });

  it('leads an ace on the other team, else the lowest card of its longest suit', () => {
    const westLeads = run(playCards(table(), 'JS 10S 9S 9C  JC QS 9H 10D  AH QH 10H 10C  9D KD JD QC'), CONTINUE);
    expect(ruleOfThumb(view(westLeads))).toEqual(play(1, 'AD'));
    // At no trump the bidder's left leads. North holds KH AH JD QD KD AD: the ace of hearts before the ace of diamonds.
    const hands = ['9S 10S 9H 10H 9D 10D', 'JS QS KS AS JH QH', 'KH AH JD QD KD AD', '9C 10C JC QC KC AC'].map((h) => parseCards(h));
    const northLeads = view(run(gameFromDeal({ hands, dealer: 0, human: null }), bid(1, 4), pass(2), pass(3), pass(0), trump(1, 4), partner(1, 'together'), opinion(2, 'yes'), decide(0, true)));
    expect(ruleOfThumb(northLeads)).toEqual(play(2, 'AH'));
    const noAce = northLeads.legal.filter((a) => a.type === 'play' && a.card % 6 !== 5);
    expect(ruleOfThumbAmong(northLeads, noAce)).toEqual(play(2, 'JD'));   // diamonds is the longest suit; its lowest card that is offered
  });

  it('follows with its lowest card when its partner is winning, else its lowest card that wins, else its lowest card', () => {
    const second = run(table(), play(0, 'JS'));
    expect(ruleOfThumb(view(second))).toEqual(play(1, '10S'));                        // cannot beat the right bower
    expect(ruleOfThumb(view(run(second, play(1, '10S'))))).toEqual(play(2, '9S'));   // partner is winning; must follow
    const ruff = run(playCards(table(), 'JS 10S 9S 9C  JC QS 9H 10D  AH QH 10H 10C  9D KD JD QC'), CONTINUE, play(1, 'AD'), play(2, 'QD'), play(3, 'KC'));
    expect(ruleOfThumb(view(ruff))).toEqual(play(0, 'KS'));                           // the lower of two trumps that win
  });

  it('counts a card outside trump as lower than any trump, then goes by rank ("Lowest")', () => {
    const v = view(run(table(), play(0, 'JS'), play(1, '10S'), play(2, '9S')));       // East holds no spade: any card
    expect(ruleOfThumb(v)).toEqual(play(3, '9C'));
    expect(ruleOfThumbAmong(v, [play(3, 'AC'), play(3, '10D')])).toEqual(play(3, '10D'));
  });

  it('knows who played each card of a trick, a seat that sits out being skipped', () => {
    expect([seatsOfTrick(3, 4, null), seatsOfTrick(1, 3, 2), seatsOfTrick(0, 2, 1), seatsOfTrick(2, 0, null)]).toEqual([[3, 0, 1, 2], [1, 3, 0], [0, 2], []]);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/bots/ruleOfThumb.play.test.ts`
Expected: FAIL: `seatsOfTrick` is not exported, and the first line played is not the one expected.

- [ ] **Step 3: Implement card play in `src/bots/ruleOfThumb.ts`**

Spec 7.3 "Playing a card" is the authority. What it leaves to the code:

- "Lowest" compares `str` (every card outside trump is below every trump), then takes the first of spades, hearts, diamonds, clubs by effective suit. "Highest" is the highest `str`, with the same order for ties.
- The bidding side is `view.seat % 2 === view.bidder % 2`. "The other team may still hold a trump" is true when some trump is neither in `view.hand`, nor in any trick, nor `view.myDiscard`, and at least one of the seats `(seat + 1) % 4` and `(seat + 3) % 4` has not shown out. A seat has shown out of trump when, in some trick whose first card is a trump, its own card is not a trump.
- Leading otherwise: the ace with the lowest card number among the candidates outside trump; else, among the suits outside trump that have a candidate, the one with the most cards in the whole hand (the first of spades, hearts, diamonds, clubs wins a tie), and its lowest candidate; else the lowest trump.
- Following: find the card winning the trick so far (a trump beats a card outside trump; otherwise the higher `str` in the suit led). If `seatsOfTrick` says it was played by `(view.seat + 2) % 4`, the lowest candidate. Otherwise the lowest candidate that beats it, or the lowest candidate when none does.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/bots`
Expected: PASS, 92 tests in 4 files.

- [ ] **Step 5: Commit, and freeze version 1**

```bash
git add src/bots/ruleOfThumb.ts src/bots/ruleOfThumb.play.test.ts
git commit -m "Add the rule-of-thumb player's card play: version 1 is complete"
```

From this commit on, `src/bots/count.ts` and `src/bots/ruleOfThumb.ts` do not change (Global Constraints). If a later task seems to need a change to either, stop and report it instead.

---

### Task 4: The exact search

**Files:**
- Create: `src/bots/solver.ts`
- Test: `src/bots/solver.test.ts`

**Interfaces:**
- Consumes: `TABLES`, `popcount` and `TrumpTable` from Task 1; `Card`, `Seat`, `Trump` from the engine.
- Produces, from `src/bots/solver.ts`:

```ts
/** Exact search with every card visible. The counting seats play to take as many tricks as they can; every other seat plays to hold them to as few as it can. */
export class Solver {
  /** hands: the cards each seat holds now, as masks by seat (index 4 and beyond is ignored). sittingOut: a seat that takes no part.
   *  counting: a mask of the seats whose tricks are counted: a team, or one seat alone. */
  setup(hands: ArrayLike<number>, trump: Trump, sittingOut: Seat | null, counting: number): void;
  /** The most tricks the counting seats can still take. `trick` holds the cards already played to the trick in progress, the leader's first. */
  best(leader: Seat, trick: readonly Card[]): number;
  /** The same figure after each of `options`, the cards the seat to act might play now. */
  afterEach(options: readonly Card[], leader: Seat, trick: readonly Card[]): number[];
}
```

One `Solver` is made once and used for every deal: `setup` must not allocate.

- [ ] **Step 1: Write the failing test**

The test carries its own slow search, written with the engine's `legalCards` and `trickWinnerIndex` and sharing nothing with the fast one. The numbers for Deal A were produced by the fast search after it agreed with the slow one.

```ts
// src/bots/solver.test.ts
import { describe, expect, it } from 'vitest';
import { effectiveSuit, legalCards, nextBelow, parseCards, rngFromNumber, shuffle, trickWinnerIndex, type Card, type Seat, type Trump } from '../engine/index.ts';
import { DEAL_A } from '../engine/testkit.ts';
import { maskOf } from './bits.ts';
import { Solver } from './solver.ts';
import { mask } from './testkit.ts';

const US = 0b0101;
const THEM = 0b1010;
const solver = new Solver();
const A = DEAL_A.map(maskOf);
/** Tricks the counting seats take on a whole deal, from the first lead. */
const whole = (hands: number[], trump: Trump, sittingOut: Seat | null, counting: number, leader: Seat): number => {
  solver.setup(hands, trump, sittingOut, counting);
  return solver.best(leader, []);
};
const without = (hands: Card[][], seat: Seat, card: Card): Card[][] => hands.map((h, s) => (s === seat ? h.filter((x) => x !== card) : h));

/** The same question answered slowly and plainly with the engine's own rules: every line of play is tried. */
function brute(hands: Card[][], trump: Trump, sittingOut: Seat | null, counting: Seat[], leader: Seat, trick: Card[]): number {
  const seats = ([0, 1, 2, 3] as Seat[]).filter((s) => s !== sittingOut);
  const from = (s: Seat) => seats.map((_, k) => seats[(seats.indexOf(s) + k) % seats.length]!);
  const go = (hs: Card[][], lead: Seat, played: Card[]): number => {
    const turn = from(lead);
    if (played.length === turn.length) {
      const winner = turn[trickWinnerIndex(played, trump)]!;
      return (counting.includes(winner) ? 1 : 0) + (hs[winner]!.length === 0 ? 0 : go(hs, winner, []));
    }
    const seat = turn[played.length]!;
    const led = played.length === 0 ? null : effectiveSuit(played[0]!, trump);
    const results = legalCards(hs[seat]!, led, trump).map((c) => go(without(hs, seat, c), lead, [...played, c]));
    return counting.includes(seat) ? Math.max(...results) : Math.min(...results);
  };
  return go(hands, leader, trick);
}

describe('the exact search', () => {
  it('agrees with a plain search of every line on 2,000 random positions', () => {
    const rng = rngFromNumber(20261207);
    const seen = { three: 0, oneSeat: 0, midTrick: 0, noTrump: 0 };
    for (let i = 0; i < 2000; i++) {
      const sittingOut = (nextBelow(rng, 2) === 0 ? null : nextBelow(rng, 4)) as Seat | null;
      const seats = ([0, 1, 2, 3] as Seat[]).filter((s) => s !== sittingOut);
      const size = 1 + nextBelow(rng, sittingOut === null ? 3 : 4); // up to three cards each with four players, four with three
      const trump = nextBelow(rng, 5) as Trump;
      const deck = Array.from({ length: 24 }, (_, c) => c);
      shuffle(rng, deck);
      let hands: Card[][] = [[], [], [], []];
      seats.forEach((s, k) => (hands[s] = deck.slice(k * size, k * size + size).sort((a, b) => a - b)));
      const leader = seats[nextBelow(rng, seats.length)]!;
      const trick: Card[] = [];
      let seat = leader;
      const legal = () => legalCards(hands[seat]!, trick.length === 0 ? null : effectiveSuit(trick[0]!, trump), trump);
      for (let k = nextBelow(rng, seats.length); k > 0; k--) {
        const options = legal(); // some seats have already played to the trick
        const c = options[nextBelow(rng, options.length)]!;
        hands = without(hands, seat, c);
        trick.push(c);
        seat = seats[(seats.indexOf(seat) + 1) % seats.length]!;
      }
      const pick = seats[nextBelow(rng, seats.length)]!;
      const counting: Seat[] = nextBelow(rng, 3) === 0 ? [pick] : seats.filter((s) => s % 2 === pick % 2);
      solver.setup(hands.map(maskOf), trump, sittingOut, maskOf(counting));
      expect(solver.best(leader, trick)).toBe(brute(hands, trump, sittingOut, counting, leader, trick));
      expect(solver.afterEach(legal(), leader, trick)).toEqual(legal().map((c) => brute(without(hands, seat, c), trump, sittingOut, counting, leader, [...trick, c])));
      if (sittingOut !== null) seen.three++;
      if (counting.length === 1) seen.oneSeat++;
      if (trick.length > 0) seen.midTrick++;
      if (trump === 4) seen.noTrump++;
    }
    expect(Math.min(seen.three, seen.oneSeat, seen.midTrick, seen.noTrump)).toBeGreaterThanOrEqual(300);
  });

  it('solves Deal A with four players: South with partner in each suit, and at no trump under both leads', () => {
    expect(([0, 1, 2, 3] as Trump[]).map((t) => whole(A, t, null, US, 0))).toEqual([5, 6, 6, 2]);
    expect([whole(A, 4, null, US, 1), whole(A, 4, null, US, 0)]).toEqual([4, 4]);
    expect(([0, 1, 2, 3] as Trump[]).map((t) => whole(A, t, null, THEM, 1))).toEqual([1, 1, 1, 4]); // West bids instead
    solver.setup(A, 0, null, US);
    expect(solver.afterEach([...DEAL_A[0]!].sort((a, b) => a - b), 0, [])).toEqual([5, 5, 5, 5, 5, 5]);
  });

  it('solves Deal A with three players: a partner sitting out takes no part (Review Focus 3)', () => {
    expect(([0, 1, 2, 3] as Trump[]).map((t) => whole(A, t, 2, US, 0))).toEqual([5, 3, 3, 2]); // South alone, North out
    expect([whole(A, 3, null, THEM, 3), whole(A, 3, 1, THEM, 3)]).toEqual([4, 3]); // East in clubs, with West and without
    const afterExchange = [mask('JS JC AS KS AH 9S'), A[1]!, 0, A[3]!]; // 9D out, North's 9S in
    expect(whole(afterExchange, 0, 2, US, 0)).toBe(6);
  });

  it('counts one seat alone, with its own partner playing against it', () => {
    expect([0b0001, 0b0010, 0b0100, 0b1000].map((seat) => whole(A, 0, null, seat, 0))).toEqual([5, 1, 0, 0]);
  });

  it('answers in the middle of a trick, the left bower led (Review Focus 4)', () => {
    const hands = [mask('JS AS KS AH 9D'), A[1]!, A[2]!, A[3]!]; // South has led the jack of clubs at spades
    solver.setup(hands, 0, null, US);
    expect(solver.best(0, parseCards('JC'))).toBe(5);
    expect(solver.afterEach(parseCards('10S QS'), 0, parseCards('JC'))).toEqual([5, 5]); // West must follow with a spade
  });

  it('gives the same answer when asked again, whatever was solved in between', () => {
    const first = whole(A, 1, null, US, 0);
    for (let t = 0; t < 5; t++) whole(A, t as Trump, 2, THEM, 1);
    expect(whole(A, 1, null, US, 0)).toBe(first);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/bots/solver.test.ts`
Expected: FAIL: `./solver.ts` does not exist.

- [ ] **Step 3: Implement `src/bots/solver.ts`**

A plain alpha-beta search over bit masks. The test fixes what it answers; the points below are what makes it fast enough for gate 8.

- Held between calls: the four hands as masks in an `Int32Array(4)` (the hand of a seat sitting out is 0), the trump's `TrumpTable`, for each seat the next seat to play (a seat sitting out is skipped), for each seat whether it is a counting seat, and the number of cards in a trick (4, or 3).
- Two functions call each other: `search(leader, alpha, beta)` at the start of a trick, and `play(seat, k, onTable, led, bestStr, bestSeat, alpha, beta)` for the k-th card of a trick. Both return the tricks the counting seats take from there on. When the trick is complete, `play` returns 1 if `bestSeat` is a counting seat, else 0, plus `search(bestSeat, ...)` with the window lowered by the same amount.
- Legal cards: the seat's cards in `suit[led]` (which puts the left bower with the trumps), or its whole hand when it has none or is leading. A card becomes the best so far when its `str` is higher and it counts as the suit led or as trump.
- A counting seat keeps the largest result and raises `alpha`; any other seat keeps the smallest and lowers `beta`; stop when `alpha >= beta`.
- With `n` tricks left the answer lies between 0 and `n`: `search` returns `n` when `alpha >= n` and 0 when `beta <= 0`.
- **A table of positions already searched,** read and written in `search` only. The key is `remaining * 4 + leader`, where `remaining` is the four hands joined with `|`: within one `setup` every card has one owner, so the cards left and the leader fix the position. An entry holds a lower and an upper bound on the answer. A result at or below the window's lower edge tightens the upper bound, one at or above its upper edge tightens the lower bound, and one strictly between sets both. Use 2^18 entries in typed arrays, found by open addressing from `Math.imul(key, 0x9e3779b1) >>> 14`. `setup` empties the table by adding 1 to a generation number stored with each entry, never by clearing the arrays. Stop adding keys when it is three quarters full.
- **Equal cards.** Walking one suit of `order` from its strongest card: after trying one of the seat's own cards, skip its following cards until a card is met that another seat holds or that lies on the table. Cards played in earlier tricks do not end the run. Such cards always give the same result.
- **Order of trying:** the suits in `suitsTrumpFirst`, each from its strongest card.
- `best` and `afterEach` replay `trick` to find the seat to act, the suit led and the best card so far, then search with the full window from -1 to one more than the cards the seat holds. `afterEach` takes each option out of the hand, calls `play` for the next seat, and puts it back.

Nothing is allocated inside `search` or `play`.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/bots/solver.test.ts`
Expected: PASS, 6 tests. The first takes a second or two: that is the slow search, not the fast one. Speed is not pinned here, because a time limit in a unit test fails on a busy machine: gate 8 (Task 11) measures whole decisions.

- [ ] **Step 5: Commit**

```bash
git add src/bots/solver.ts src/bots/solver.test.ts
git commit -m "Add the exact search over bit masks"
```

---

### Task 5: What a seat can know

**Files:**
- Create: `src/bots/knowledge.ts`
- Test: `src/bots/knowledge.test.ts`

**Interfaces:**
- Consumes: `ALL_CARDS`, `TABLES`, `maskOf`, `popcount` (Task 1); `seatsOfTrick` (Task 3); `SeatView` from the engine.
- Produces, from `src/bots/knowledge.ts`:

```ts
/** What a seat can work out about the cards it cannot see (spec 7.2). Masks are by card; lists are by seat. */
export interface Knowledge {
  seat: Seat;
  /** The seat's own cards. */
  hand: number;
  /** Cards the seat cannot place: not its own, not played, not its own discard. */
  unseen: number;
  /** How many unseen cards each seat holds. 0 for the seat itself and for a seat sitting out. */
  need: number[];
  /** How many unseen cards are out of play. */
  pile: number;
  /** The cards each seat may hold: all but the suits it has shown out of. */
  allowed: number[];
  /** The cards each seat has played this hand. */
  played: number[];
}
export function knowledgeOf(view: SeatView): Knowledge;
```

- [ ] **Step 1: Write the failing test**

```ts
// src/bots/knowledge.test.ts
import { describe, expect, it } from 'vitest';
import { gameFromDeal, viewFor } from '../engine/index.ts';
import { CONTINUE, DEAL_A, decide, discard, handover, opinion, partner, play, playCards, run, southBids } from '../engine/testkit.ts';
import { ALL_CARDS, popcount } from './bits.ts';
import { knowledgeOf } from './knowledge.ts';
import { mask } from './testkit.ts';

/** South bids 4 in spades with partner along; the other team plays. South is to lead. */
const table = () => run(southBids(4, 0), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));
const SPADES_AS_TRUMP = mask('JS JC AS KS QS 10S 9S');

describe('what a seat can know (7.2)', () => {
  it('starts from its own hand and the count of every other', () => {
    const k = knowledgeOf(viewFor(table(), 1));
    expect([k.seat, k.hand, k.unseen]).toEqual([1, mask('QS 10S KH QH AD KD'), ALL_CARDS & ~mask('QS 10S KH QH AD KD')]);
    expect([k.need, k.pile, k.played]).toEqual([[6, 0, 6, 6], 0, [0, 0, 0, 0]]);
    expect(k.allowed).toEqual([ALL_CARDS, ALL_CARDS, ALL_CARDS, ALL_CARDS]);
  });

  it('works before trump is named', () => {
    const k = knowledgeOf(viewFor(gameFromDeal({ hands: DEAL_A, dealer: 3 }), 3));
    expect([popcount(k.unseen), k.need, k.pile]).toEqual([18, [6, 6, 6, 0], 0]);
  });

  it('marks a seat that does not follow as out of that suit, the left bower counting as a trump (Review Focus 4)', () => {
    const g = run(table(), play(0, 'JC'), play(1, '10S'), play(2, '9S'), play(3, '9C')); // the left bower led; East has no spade
    const k = knowledgeOf(viewFor(g, 1));
    expect(k.allowed).toEqual([ALL_CARDS, ALL_CARDS, ALL_CARDS, ALL_CARDS & ~SPADES_AS_TRUMP]);
    expect(k.played).toEqual([mask('JC'), mask('10S'), mask('9S'), mask('9C')]);
    expect([k.unseen, k.need]).toEqual([ALL_CARDS & ~mask('QS 10S KH QH AD KD JC 9S 9C'), [5, 0, 5, 5]]);
  });

  it('reads a trick in progress', () => {
    const g = run(table(), play(0, 'JC'), play(1, '10S'), play(2, '9S'), play(3, '9C'), CONTINUE, play(0, '9D'), play(1, 'AD'));
    const k = knowledgeOf(viewFor(g, 2));
    expect([k.need, popcount(k.unseen)]).toEqual([[4, 4, 0, 5], 13]);
    expect(k.allowed[3]).toBe(ALL_CARDS & ~SPADES_AS_TRUMP);
  });

  it('notes a seat that throws a plain card on a plain lead as out of the suit led only', () => {
    const g = playCards(table(), 'JS 10S 9S 9C  JC QS 9H 10D  AH QH 10H 10C'); // East throws a club on the ace of hearts
    const k = knowledgeOf(viewFor(g, 0));
    expect(k.allowed[3]).toBe(ALL_CARDS & ~SPADES_AS_TRUMP & ~mask('AH KH QH JH 10H 9H'));
    expect(k.allowed[2]).toBe(ALL_CARDS & ~SPADES_AS_TRUMP); // North threw a heart on the second spade
  });

  it('puts the cards that are out of play in a pile of the right size when the bidder took a card (Review Focus 3)', () => {
    const g = run(southBids(5, 0), partner(0, 'card'), discard(0, '9D'), handover(2, '9S'), opinion(1, 'maybe'), decide(3, true));
    const south = knowledgeOf(viewFor(g, 0));
    expect([south.hand, popcount(south.unseen), south.need, south.pile]).toEqual([mask('JS JC AS KS AH 9S'), 17, [0, 6, 0, 6], 5]);
    const west = knowledgeOf(viewFor(g, 1));
    expect([popcount(west.unseen), west.need, west.pile]).toEqual([18, [6, 0, 0, 6], 6]);
  });

  it('puts all six cards of a partner who sits out a big pepper in the pile', () => {
    const k = knowledgeOf(viewFor(southBids(7, 0), 1));
    expect([k.need, k.pile]).toEqual([[6, 0, 0, 6], 6]);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/bots/knowledge.test.ts`
Expected: FAIL: `./knowledge.ts` does not exist.

- [ ] **Step 3: Implement `src/bots/knowledge.ts`**

- `hand` is `maskOf(view.hand)`. The cards the seat has seen are its hand, `view.myDiscard` when it is not null, and every card in `view.tricks`. `unseen` is `ALL_CARDS` without them.
- For each trick, `seatsOfTrick(trick.leader, trick.cards.length, view.sittingOut)` says who played each card; add it to that seat's `played`. A card whose effective suit (the trump's `eff`) differs from that of the trick's first card takes `suit[led]` out of that seat's `allowed`. Before trump is named there are no tricks to read.
- `need[s]` is `view.cardCounts[s]`, and 0 for the seat itself. `pile` is the number of unseen cards less the sum of `need`.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/bots/knowledge.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
git add src/bots/knowledge.ts src/bots/knowledge.test.ts
git commit -m "Add what a seat can work out from its view"
```

---

### Task 6: Dealing the unseen cards, and how well a deal fits the calls

**Files:**
- Create: `src/bots/types.ts`, `src/bots/tuning.ts`, `src/bots/sampler.ts`
- Test: `src/bots/sampler.test.ts`

**Interfaces:**
- Consumes: `Knowledge` (Task 5); `cardsOf`, `count2`, `bestTrump` (Task 1); `bidForCount`, `ruleHandover`, `ruleOpinion` (Task 2); `shuffle`, `RngState`, `SeatView` from the engine.
- Produces:
  - from `src/bots/types.ts`: `Decision`, `DecideOptions`, `Tuning`, below.
  - from `src/bots/tuning.ts`: `TUNING: Tuning`, below, and `CAP_MS = 3000`.
  - from `src/bots/sampler.ts`: `TRIES = 200`; `type Deal = number[]` (the cards of seats 0 to 3 as masks, then the cards out of play at index 4); `sampleDeal(k: Knowledge, rng: RngState, out: Deal): void`; `dealWeight(view: SeatView, k: Knowledge, deal: readonly number[], tuning: Tuning): number`; `sixesBeforeExchange(current: number, outOfPlay: number, trump: Trump, handedOver: Card | null, discard: Card | null, ruleApplies: boolean): [number, number][]`, described in Step 3.

```ts
// src/bots/types.ts
import type { Action } from '../engine/index.ts';

export interface Decision {
  /** Always one of view.legal. */
  action: Action;
  /** On a bid: the chance, 0 to 1, that the player gives this bid of succeeding (made, or let go). null otherwise. */
  estimate: number | null;
  /**
   * On the bidder's last choice before the other team decides (partner or alone; on big pepper, the trump): the chance,
   * 0 to 1, that the contract chosen (its level, trump and way) succeeds (made, or let go). null otherwise. Gate 6 checks it.
   */
  chance: number | null;
  /** 'capped': the 3-second safety cap cut the thinking short. 'error': the simulation failed and the rule-of-thumb choice was used. */
  note: 'capped' | 'error' | null;
}

export interface DecideOptions {
  /** A clock in milliseconds. Default: performance.now. Tests pass a fake. */
  now?: () => number;
}

/** Every number the simulation player can be tuned with (spec section 14). */
export interface Tuning {
  /** Dealt hands for each kind of decision. */
  dealsBid: number;
  dealsTrump: number;
  dealsPartner: number;
  dealsDiscard: number;
  dealsOpinion: number;
  dealsDecision: number;
  dealsPlay: number;
  /** The chance of success a bid needs, by level 1 to 7. Index 0 is not used. */
  bidThresholds: number[];
  /** Bias corrections by how the hand is played. Above 0 mixes in the result one trick lower, below 0 one trick higher. */
  shiftTogether: number;
  shiftCard: number;
  shiftAlone: number;
  /** Say "yes" above the first share, "no" below the second. */
  opinionYes: number;
  opinionNo: number;
  /** Call-fit weights: the least a seat's factor can be, and the factors one and two levels away. */
  weightFloor: number;
  weightOneAway: number;
  weightTwoAway: number;
  /** The factor for an opinion one step from the rule-of-thumb opinion. */
  weightOpinionNear: number;
  /** Options as good as the best for the game and within this much of its average points go to the rule of thumb. */
  tieMargin: number;
}
```

These are the numbers the evaluation of Task 17 measured. Task 16 says where they came from and how they may change.

```ts
// src/bots/tuning.ts
import type { Tuning } from './types.ts';

/** The numbers that ship. The gates of spec 7.5 measure exactly these. */
export const TUNING: Tuning = {
  dealsBid: 40,
  dealsTrump: 60,
  dealsPartner: 80,
  dealsDiscard: 60,
  dealsOpinion: 60,
  dealsDecision: 80,
  dealsPlay: 80,
  bidThresholds: [0, 0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 0.9],
  shiftTogether: 0.33,
  shiftCard: 0,
  shiftAlone: -0.2,
  opinionYes: 0.8,
  opinionNo: 0.2,
  weightFloor: 0.1,
  weightOneAway: 0.6,
  weightTwoAway: 0.3,
  weightOpinionNear: 0.5,
  tieMargin: 0.05,
};

/** The safety cap of spec 7.4, in milliseconds. */
export const CAP_MS = 3000;
```

- [ ] **Step 1: Create the two files above, and write the failing test**

```ts
// src/bots/sampler.test.ts
import { describe, expect, it } from 'vitest';
import { gameFromDeal, parseCards, rngFromNumber, viewFor, type Bid, type GameState, type Opinion, type Seat } from '../engine/index.ts';
import { DEAL_A, bid, decide, discard, handover, opinion, partner, pass, playCards, run, southBids, trump } from '../engine/testkit.ts';
import { ALL_CARDS, maskOf, popcount } from './bits.ts';
import { knowledgeOf, type Knowledge } from './knowledge.ts';
import { dealWeight, sampleDeal, sixesBeforeExchange } from './sampler.ts';
import { mask } from './testkit.ts';
import { TUNING } from './tuning.ts';

const A = DEAL_A.map(maskOf);
const dealA = () => gameFromDeal({ hands: DEAL_A, dealer: 3, human: null });
const deals = (k: Knowledge, count: number, seed = 1): number[][] => {
  const rng = rngFromNumber(seed);
  return Array.from({ length: count }, () => {
    const deal = [0, 0, 0, 0, 0];
    sampleDeal(k, rng, deal);
    return deal;
  });
};
/** The weight West's view gives a deal in which South holds `south`. The weights never look at where the other cards lie. */
const weightFor = (g: GameState, south: string): number => {
  const view = viewFor(g, 1);
  return dealWeight(view, knowledgeOf(view), [mask(south), A[1]!, ALL_CARDS & ~mask(south) & ~A[1]!, 0, 0], TUNING);
};

describe('dealing the unseen cards (7.4)', () => {
  it('gives every seat the right number of cards it may hold, uses every unseen card once, and repeats from the same seed', () => {
    const g = playCards(run(southBids(5, 0), partner(0, 'card'), discard(0, '9D'), handover(2, '9S'), opinion(1, 'maybe'), decide(3, true)), 'JS 10S 9C  AH QH 10C');
    for (const seat of [0, 1, 3] as Seat[]) {
      const k = knowledgeOf(viewFor(g, seat));
      for (const deal of deals(k, 200)) {
        expect(deal[seat]).toBe(k.hand);
        expect(deal.map(popcount)).toEqual([...k.need.map((n, s) => (s === seat ? popcount(k.hand) : n)), k.pile]);
        expect(deal.reduce((a, b) => a | b, 0)).toBe(k.unseen | k.hand);
        for (const s of [0, 1, 2, 3]) if (s !== seat) expect(deal[s]! & ~k.allowed[s]!).toBe(0);
      }
      expect(deals(k, 20, 7)).toEqual(deals(k, 20, 7));
      expect(deals(k, 20, 7)).not.toEqual(deals(k, 20, 8));
    }
  });

  it('still deals when what is known leaves a single layout, however unlikely a blind shuffle is to find it (Review Focus 2)', () => {
    const [hearts, diamonds, clubs] = [mask('9H 10H JH'), mask('9D 10D JD'), mask('9C 10C JC')];
    const k: Knowledge = { seat: 0, hand: mask('AS KS QS'), unseen: hearts | diamonds | clubs, need: [0, 3, 3, 3], pile: 0, allowed: [ALL_CARDS, hearts, diamonds, clubs], played: [0, 0, 0, 0] };
    for (const deal of deals(k, 300)) expect(deal).toEqual([k.hand, hearts, diamonds, clubs, 0]);
    const loose: Knowledge = { ...k, need: [0, 3, 3, 0], pile: 3, allowed: [ALL_CARDS, hearts, diamonds | clubs, ALL_CARDS] };
    const piles = new Set(deals(loose, 300).map((deal) => deal[4]));
    expect(piles.size).toBeGreaterThan(5); // the cards out of play may be any three that North could also hold
    for (const pile of piles) expect([pile! & hearts, popcount(pile!)]).toEqual([0, 3]);
  });

  it('throws only when no deal fits at all', () => {
    const k: Knowledge = { seat: 0, hand: 0, unseen: mask('9H 10H'), need: [0, 1, 1, 0], pile: 0, allowed: [ALL_CARDS, mask('9D'), ALL_CARDS, ALL_CARDS], played: [0, 0, 0, 0] };
    expect(() => deals(k, 1)).toThrow();
  });
});

describe('how well a deal fits the calls (7.4 "Fitting the calls")', () => {
  const southBid4 = run(dealA(), bid(0, 4));

  it('gives 1 to a hand that would have made the same call, 0.6 one level away, 0.3 two away, and the floor beyond', () => {
    expect(weightFor(southBid4, 'JS 9S AH 10H AD 9D')).toBe(1); // version 1 bids 4
    expect(weightFor(southBid4, 'JC AC KC AS KS 9H')).toBe(TUNING.weightOneAway); // 5
    expect(weightFor(southBid4, 'JS JC AS KS AH 9D')).toBe(TUNING.weightTwoAway); // little pepper
    expect(weightFor(southBid4, 'JS JC AS KS QS 10S')).toBe(TUNING.weightFloor); // big pepper
    expect(weightFor(southBid4, '9S 10S 9H 10H 9D 10D')).toBe(TUNING.weightFloor); // would pass
  });

  it('never gives nothing: a pass with a strong hand and a bid with a weak one keep the floor (7.5 gate 7)', () => {
    const passed = run(dealA(), pass(0));
    expect(weightFor(passed, 'JS JC AS KS AH 9D')).toBe(TUNING.weightFloor);
    expect(weightFor(passed, '9S 10S 9H 10H 9D 10D')).toBe(1);
    expect(TUNING.weightFloor).toBeGreaterThan(0);
  });

  it('multiplies the factors of every seat that has called', () => {
    const view = viewFor(run(dealA(), bid(0, 4), pass(1)), 2);
    const k = knowledgeOf(view);
    expect(dealWeight(view, k, [...A, 0], TUNING)).toBe(TUNING.weightTwoAway); // South holds a little pepper; West's pass over a 4 fits its cards
    const strongWest = [A[0]!, mask('AC KC QC 10C 9C AD'), A[2]!, mask('QS 10S KH QH KD 10D'), 0]; // this West would bid 5 over the 4
    expect(dealWeight(view, k, strongWest, TUNING)).toBeCloseTo(TUNING.weightTwoAway * TUNING.weightFloor, 12);
  });

  it("gives a forced dealer's lowest bid no weight, and a higher forced bid the factor of the level it chose (7.4)", () => {
    // East, the dealer, holds a hand worth a bid of 5 and is forced to bid. West and North hold bids and passed: the floor twice.
    const hands = ['9S 10S 9H 10H 9D 10D', 'JS QS KS AS JH QH', 'KH AH JD QD KD AD', '9C 10C JC QC KC AC'].map((h) => parseCards(h));
    const factor = (level: Bid): number => {
      const view = viewFor(run(gameFromDeal({ hands, dealer: 3, human: null }), pass(0), pass(1), pass(2), bid(3, level)), 0);
      expect(view.forced).toBe(true);
      return dealWeight(view, knowledgeOf(view), [...hands.map(maskOf), 0], TUNING) / (TUNING.weightFloor * TUNING.weightFloor);
    };
    expect(factor(3)).toBeCloseTo(1, 12); // the lowest bid carries no weight
    expect(factor(5)).toBeCloseTo(1, 12); // the bid version 1 makes as forced dealer
    expect(factor(4)).toBeCloseTo(TUNING.weightOneAway, 12);
    expect(factor(7)).toBeCloseTo(TUNING.weightTwoAway, 12);
  });

  it('judges the bidder by the trump it named once it has named one', () => {
    const before = run(dealA(), bid(0, 4), pass(1), pass(2), pass(3));
    const named = run(before, trump(0, 3)); // South's clubs count 4 alone: a bid of 5, one away
    expect(weightFor(named, 'JS JC AS KS AH 9D') / weightFor(before, 'JS JC AS KS AH 9D')).toBeCloseTo(TUNING.weightOneAway / TUNING.weightTwoAway, 12);
  });

  it('weighs an opinion: one step from what version 1 would say 0.5, yes against no the floor', () => {
    const said = (o: Opinion, west = A[1]!) => {
      const view = viewFor(run(southBids(4, 0), partner(0, 'together'), opinion(1, o)), 3);
      return dealWeight(view, knowledgeOf(view), [A[0]!, west, A[2]!, A[3]!, 0], TUNING);
    };
    expect([said('yes') / said('maybe'), said('no') / said('maybe')]).toEqual([TUNING.weightOpinionNear, TUNING.weightOpinionNear]); // West's cards say maybe
    const bower = mask('JS 9S 9H 10H 9D 10D'); // this West would say yes
    expect(said('no', bower) / said('yes', bower)).toBeCloseTo(TUNING.weightFloor, 12);
  });

  describe('a bidder who took a card, and the partner who passed it (Review Focus 3)', () => {
    const g = run(southBids(5, 0), partner(0, 'card'), discard(0, '9D'), handover(2, '9S'));
    const EAST = mask('AC KC QC 10C 9C JH'); // passes over the 5 as version 1 would

    it('puts back the six cards each held before the exchange, every way the hand-over rule allows', () => {
      // North can only have passed the jack of clubs, with the jack of spades as the discard: any other discard leaves North the jack of spades.
      expect(sixesBeforeExchange(mask('JC KS 9S AH QD JD'), mask('JS AS 10H 9H 10D 9D'), 0, null, null, true)).toEqual([[mask('JS KS 9S AH QD JD'), mask('JC AS 10H 9H 10D 9D')]]);
      expect(sixesBeforeExchange(mask('KS 9S AH QD JD 10D'), mask('JS AS JC 10H 9H 9D'), 0, null, null, true)).toEqual([]); // North always keeps a higher spade
      expect(sixesBeforeExchange(mask('JC KS 9S AH QD JD'), mask('JS AS 10H 9H 10D 9D'), 0, null, null, false)).toHaveLength(36); // a human partner may pass any card
      expect(sixesBeforeExchange(mask('JS JC AS KS AH 9S'), mask('JH 10H 9H QD JD 9D'), 0, parseCards('9S')[0]!, parseCards('9D')[0]!, true)).toEqual([[A[0]!, A[2]!]]); // the bidder knows both cards
    });

    it('judges the bidder, seen from the other team, on its six before the exchange; the floor when no way fits', () => {
      const west = viewFor(g, 1);
      const k = knowledgeOf(west);
      // South held JS KS 9S AH QD JD, worth 4: one away from its 5. North held JC AS 10H 9H 10D 9D and passed as it would.
      expect(dealWeight(west, k, [mask('JC KS 9S AH QD JD'), A[1]!, 0, EAST, mask('JS AS 10H 9H 10D 9D')], TUNING)).toBeCloseTo(TUNING.weightOneAway, 12);
      expect(dealWeight(west, k, [mask('KS 9S AH QD JD 10D'), A[1]!, 0, EAST, mask('JS AS JC 10H 9H 9D')], TUNING)).toBeCloseTo(TUNING.weightFloor, 12);
    });

    it("judges the partner, seen from the bidder's own seat, on the cards set aside and the card it passed", () => {
      const south = viewFor(g, 0);
      const k = knowledgeOf(south);
      expect(dealWeight(south, k, [k.hand, A[1]!, 0, A[3]!, mask('JH 10H 9H QD JD')], TUNING)).toBe(1); // North's six as dealt, worth 4
      expect(dealWeight(south, k, [k.hand, mask('QS 10S KH QH 10H 9H'), 0, A[3]!, mask('JH QD JD AD KD')], TUNING)).toBeCloseTo(TUNING.weightFloor, 12); // this North would have bid little pepper
    });

    it('reads a big pepper partner from the pile', () => {
      const big = viewFor(southBids(7, 0), 1);
      expect(dealWeight(big, knowledgeOf(big), [A[0]!, A[1]!, 0, A[3]!, A[2]!], TUNING)).toBeCloseTo(TUNING.weightOneAway, 12); // South one away; North, in the pile, and East pass as they would
    });
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/bots/sampler.test.ts`
Expected: FAIL: `./sampler.ts` does not exist.

- [ ] **Step 3: Implement `src/bots/sampler.ts`**

`sampleDeal` first tries plain shuffles, which is the fair way to deal and nearly always works at once. Write it exactly so, because the random numbers it uses decide every later figure:

```ts
export function sampleDeal(k: Knowledge, rng: RngState, out: Deal): void {
  const cards = cardsOf(k.unseen);
  for (let attempt = 0; attempt < TRIES; attempt++) {
    shuffle(rng, cards);
    let at = 0;
    let ok = true;
    for (let s = 0; s < 4 && ok; s++) {
      let m = s === k.seat ? k.hand : 0;
      for (let i = 0; i < k.need[s]!; i++) m |= 1 << cards[at++]!;
      if (s !== k.seat && (m & ~k.allowed[s]!) !== 0) ok = false;
      out[s] = m;
    }
    if (ok) {
      let pile = 0;
      while (at < cards.length) pile |= 1 << cards[at++]!;
      out[4] = pile;
      return;
    }
  }
  build(k, rng, cards, out);
}
```

`build` is the way out when 200 shuffles all fail (Review Focus 2). It places the unseen cards one at a time, the card with the fewest possible holders first. A holder is a seat that still needs a card and is allowed this one, or the pile while it has room. The holders of a card are tried in an order shuffled with `rng`; when a card fits nowhere, go back and move the card before it. It throws `No deal fits what this seat knows` only when every arrangement has been tried, which a view from the engine can never cause.

`dealWeight` is spec 7.4 "Fitting the calls": a product of one factor for each seat other than `view.seat`. For each such seat:

- **Its six cards as dealt** are `deal[s] | k.played[s]`. For the partner of a big pepper bidder (`view.mode === 'alone'`) they are the pile, `deal[4]`. A bidder who has taken a card and its partner are judged apart, below.
- **Its call,** when it has made one. Work out what version 1 would have called: `bidForCount(count, highest, view.settings.lowestBid, forced)`, where `count` is `count2` for the trump named when the seat is the bidder and trump is named, else `bestTrump(...).count2`; `highest` is the highest bid among the seats that called before it, starting left of the dealer; and `forced` is true for the bidder when `view.forced`. The factor is 1 when the two calls are the same, `weightOneAway` and `weightTwoAway` when both are bids one and two levels apart, and `weightFloor` otherwise, which includes a pass against any bid. A forced bid of `view.settings.lowestBid` has no factor at all; a forced dealer who bid higher chose that level, and is judged like any bidder.
- **Its opinion,** when `view.opinionBy` is the seat: 1 when `ruleOpinion(six, trump)` says the same, `weightOpinionNear` when one of the two is "maybe", `weightFloor` for "yes" against "no".

**After an exchange** (`view.mode === 'card'` and the bidder's partner holds no cards), the bidder's six cards as dealt are no longer in any one place. `sixesBeforeExchange` puts them back, together with the partner's: `current` is the bidder's six now (`deal[bidder] | k.played[bidder]`) and `outOfPlay` is `deal[4]`, with `view.myDiscard` added when the seat knows it. For each card `h` of `current` that may have come over (only `view.handedOver` when the seat knows it) and each card `d` of `outOfPlay` that may have been the discard (only `view.myDiscard` when known), the partner's six were `outOfPlay` without `d` and with `h`, and the bidder's were `current` without `h` and with `d`. With `ruleApplies`, which is true unless the partner is `view.human` (a human may hand over any card), keep only the pairs in which `ruleHandover` of the partner's six is `h`. The factor for the two seats is the average, over the pairs kept, of the bidder's call factor on its six times the partner's call factor on its six (a seat that is `view.seat` counts 1). When no pair is kept the factor is `weightFloor`.

No factor is ever below `weightFloor`, so no deal is ever ruled out.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/bots/sampler.test.ts`
Expected: PASS, 13 tests.

- [ ] **Step 5: Commit**

```bash
git add src/bots/types.ts src/bots/tuning.ts src/bots/sampler.ts src/bots/sampler.test.ts
git commit -m "Add the sampler of unseen cards and the call-fit weights"
```

---

### Task 7: What a result is worth

**Files:**
- Create: `src/bots/utility.ts`
- Test: `src/bots/utility.test.ts`

**Interfaces:**
- Consumes: `scoreHand`, `gameWinner`, `tricksPromised`, `Bid`, `Mode`, `Seat`, `Team` from the engine; `Tuning` (Task 6).
- Produces, from `src/bots/utility.ts`:

```ts
export interface Stakes {
  bid: Bid;
  bidder: Seat;
  scores: [number, number];
  /** The team whose point of view the value takes. */
  team: Team;
}
/** The points for the team less the points for the other team when the hand is played and the bidding side takes `tricks`. */
export function playedValue(stakes: Stakes, tricks: number): number;
/** 1 when that result wins the game for the team, -1 when it loses it, 0 when the game goes on. */
export function playedGame(stakes: Stakes, tricks: number): number;
/** The points difference when the other team lets the bid go. */
export function letGoValue(stakes: Stakes): number;
/** The game result when the other team lets the bid go: 1, -1 or 0. */
export function letGoGame(stakes: Stakes): number;
/** playedValue for 0 to 6 tricks. */
export function valueTable(stakes: Stakes): number[];
/** playedGame for 0 to 6 tricks. */
export function gameTable(stakes: Stakes): number[];
/** 1 where the bid is made, 0 where it is set, for 0 to 6 tricks. */
export function madeTable(bid: Bid): number[];
/** The correction for the known bias: mixes table[tricks] with the entry one trick lower (shift > 0) or higher (shift < 0). */
export function corrected(table: readonly number[], tricks: number, shift: number): number;
/** shiftTogether, shiftCard or shiftAlone. */
export function shiftFor(mode: Mode, tuning: Tuning): number;
```

- [ ] **Step 1: Write the failing test**

```ts
// src/bots/utility.test.ts
import { describe, expect, it } from 'vitest';
import { TUNING } from './tuning.ts';
import { corrected, gameTable, letGoGame, letGoValue, madeTable, playedGame, playedValue, shiftFor, valueTable, type Stakes } from './utility.ts';

const south4 = (scores: [number, number], team: 0 | 1 = 0): Stakes => ({ bid: 4, bidder: 0, scores, team });

describe('what an option is worth (7.4 "What is maximised")', () => {
  it('is the points for the side less the points for the other side, by the table in 5.10', () => {
    expect(valueTable(south4([0, 0]))).toEqual([-10, -9, -8, -7, 2, 3, 8]); // set with 3: -4 and +3; made with 6: +4 and -4
    expect(valueTable(south4([0, 0], 1))).toEqual([10, 9, 8, 7, -2, -3, -8]);
    expect(valueTable({ bid: 6, bidder: 1, scores: [0, 0], team: 1 })).toEqual([-14, -14, -14, -14, -14, -14, 14]);
    expect(valueTable({ bid: 7, bidder: 1, scores: [0, 0], team: 0 })).toEqual([28, 28, 28, 28, 28, 28, -28]);
    expect([letGoValue(south4([0, 0])), letGoValue(south4([0, 0], 1)), letGoValue({ bid: 7, bidder: 3, scores: [0, 0], team: 1 })]).toEqual([4, -4, 14]);
  });

  it('scores the game apart, 1 for winning it and -1 for losing it, when a side can reach 30 on this hand', () => {
    expect(gameTable(south4([0, 0]))).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect([valueTable(south4([26, 10])), gameTable(south4([26, 10]))]).toEqual([[-10, -9, -8, -7, 2, 3, 8], [0, 0, 0, 0, 1, 1, 1]]);
    expect([letGoValue(south4([26, 10])), letGoGame(south4([26, 10])), letGoGame(south4([26, 10], 1))]).toEqual([4, 1, -1]);
    expect(gameTable(south4([28, 29]))).toEqual([-1, -1, -1, -1, 1, 1, 1]); // set with 3: 24 to 32, the other team wins
    expect(playedGame(south4([26, 28]), 4)).toBe(0); // 30 all is a tie, and a tie plays on (5.11 rule 2)
    expect([playedValue(south4([-40, 3]), 3), playedGame(south4([-40, 3]), 3)]).toEqual([-7, 0]); // far below zero changes nothing
  });

  it('knows when a bid is made', () => {
    expect([madeTable(4), madeTable(6), madeTable(7)]).toEqual([[0, 0, 0, 0, 1, 1, 1], [0, 0, 0, 0, 0, 0, 1], [0, 0, 0, 0, 0, 0, 1]]);
  });

  it('corrects the known bias by mixing in the result one trick away (7.4 "Known bias")', () => {
    const table = valueTable(south4([0, 0]));
    expect(corrected(table, 4, 0.5)).toBe(-2.5); // half of +2, half of -7
    expect(corrected(table, 4, 0)).toBe(2);
    expect(corrected(table, 0, 0.5)).toBe(-10); // there is no trick lower than none
    expect(corrected(table, 5, -0.5)).toBe(5.5); // half of +3, half of +8
    expect(corrected(table, 6, -0.5)).toBe(8); // and none higher than six
    expect(corrected(madeTable(6), 6, 0.25)).toBe(0.75);
    expect([shiftFor('together', TUNING), shiftFor('card', TUNING), shiftFor('alone', TUNING)]).toEqual([TUNING.shiftTogether, TUNING.shiftCard, TUNING.shiftAlone]);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/bots/utility.test.ts`
Expected: FAIL: `./utility.ts` does not exist.

- [ ] **Step 3: Implement `src/bots/utility.ts`**

- The points come from the engine and nowhere else: `scoreHand({ bid, letGo: false, bidderTricks: tricks, otherTricks: 6 - tricks })` for a hand that is played, `scoreHand({ bid, letGo: true, bidderTricks: 0, otherTricks: 0 })` for one let go.
- Put the two results in team order (the bidding side is `bidder % 2`). The points value is the points of `stakes.team` less the points of the other team. The game value is 1 when `gameWinner` of the scores with these points added is `stakes.team`, -1 when it is the other team, and 0 when it is null, which includes a tie at or past 30. The two are kept apart, so that no number of points can ever outweigh the game (Task 8).
- `corrected(table, tricks, shift)`: for `shift >= 0` it is `(1 - shift) * table[tricks] + shift * table[max(tricks - 1, 0)]`; for `shift < 0` it is `(1 + shift) * table[tricks] - shift * table[min(tricks + 1, 6)]`. This is the whole of the bias correction: a share of the dealt hands is counted as if the bidding side had taken one trick fewer, or one more.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/bots/utility.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add src/bots/utility.ts src/bots/utility.test.ts
git commit -m "Add the value of a result: the game, the points difference, the bias correction"
```

---

### Task 8: The simulation player

**Files:**
- Create: `src/bots/simulation.ts`, `src/bots/index.ts`
- Test: `src/bots/simulation.test.ts`

**Interfaces:**
- Consumes: everything from Tasks 1 to 7; `rngFromNumber`, `SeatView`, `Action` from the engine.
- Produces:
  - from `src/bots/simulation.ts`:
    - `decideWith(tuning: Tuning, view: SeatView, seed: number, options?: DecideOptions): Decision`
    - `decide(view: SeatView, seed: number, options?: DecideOptions): Decision`, which is `decideWith(TUNING, ...)`
    - `firstLeader(bidder: Seat, trump: Trump, noTrumpLead: 'left' | 'bidder'): Seat` (spec 5.9 rule 2)
    - `nearBest(view: SeatView, tieMargin: number, options: Action[], games: number[], totals: number[], weight: number): Action`
  - from `src/bots/index.ts`, the only file plans 3 and 5 import from: `decide`, `ruleOfThumb`, and the types `Decision` and `DecideOptions`.

`decide` throws only when `view.legal` is empty. The caller passes `decisionSeed(state, seat)` as the seed (plan 1).

- [ ] **Step 1: Write the failing test**

```ts
// src/bots/simulation.test.ts
import { describe, expect, it } from 'vitest';
import { applyAction, decisionSeed, gameFromDeal, legalActions, parseCards, viewFor, type GameState, type Seat, type SeatView, type Trump } from '../engine/index.ts';
import { CONTINUE, DEAL_A, bid, decide as decideAction, discard, handover, opinion, partner, pass, play, run, southBids, trump } from '../engine/testkit.ts';
import { decide, ruleOfThumb } from './index.ts';
import { firstLeader, nearBest } from './simulation.ts';
import { CAP_MS, TUNING } from './tuning.ts';

const dealA = (scores: [number, number] = [0, 0]) => gameFromDeal({ hands: DEAL_A, dealer: 3, human: null, scores });
const viewOf = (g: GameState): SeatView => viewFor(g, g.hand.toAct as Seat);
const ask = (g: GameState) => decide(viewOf(g), decisionSeed(g, g.hand.toAct as Seat));
const broken = (): number => {
  throw new Error('the clock was read');
};
/** Six sure tricks in spades for South; East deals. */
const SURE = ['JS JC AS KS QS 10S', '9S AH KH QH JH 10H', '9H AD KD QD JD 10D', '9D AC KC QC 10C 9C'].map((h) => parseCards(h));
/** South holds nothing worth a bid. */
const WEAK = ['9S 10S 9H 10H 9D 10D', 'JS QS KS AS JH QH', 'KH AH JD QD KD AD', '9C 10C JC QC KC AC'].map((h) => parseCards(h));
/** South bids 4 in spades with partner along; the other team plays. South is to lead. */
const table = () => run(southBids(4, 0), partner(0, 'together'), opinion(1, 'maybe'), decideAction(3, true));
/** South bids 5 in spades and takes a card: North sits out. South is to lead. */
const three = () => run(southBids(5, 0), partner(0, 'card'), discard(0, '9D'), handover(2, '9S'), opinion(1, 'maybe'), decideAction(3, true));

/** Plays a hand to its end with `decide` in every seat, checking each answer on the way. Returns how many decisions were made. */
function playHand(g: GameState): number {
  let decisions = 0;
  while (g.hand.phase !== 'handEnd') {
    if (g.hand.toAct === null) {
      g = applyAction(g, CONTINUE);
      continue;
    }
    const d = ask(g);
    expect(legalActions(g)).toContainEqual(d.action);
    expect(d.note).toBeNull();
    expect(d.estimate === null).toBe(d.action.type !== 'bid');
    expect(d.chance === null).toBe(!(d.action.type === 'partner' || (d.action.type === 'trump' && g.hand.bid === 7)));
    decisions++;
    g = applyAction(g, d.action);
  }
  return decisions;
}

describe('decide: always an answer (7.4)', () => {
  it('throws only when the seat has nothing to decide', () => {
    expect(() => decide(viewFor(dealA(), 1), 1)).toThrow();
  });

  it('returns the only legal action at once, and always hands over by the rule of 7.3, without dealing and without reading the clock', () => {
    expect(decide(viewOf(run(dealA(), bid(0, 7))), 1, { now: broken })).toEqual({ action: pass(1), estimate: null, chance: null, note: null });
    const g = run(southBids(5, 0), partner(0, 'card'), discard(0, '9D'));
    expect(decide(viewOf(g), 1, { now: broken })).toEqual({ action: handover(2, '9S'), estimate: null, chance: null, note: null });
  });

  it('answers with the rule-of-thumb choice, marked, when the 3-second cap passes before one dealt hand is finished (Review Focus 5)', () => {
    for (const g of [dealA(), run(dealA(), bid(0, 4), pass(1), pass(2), pass(3)), southBids(4, 0), table(), three()]) {
      let calls = 0;
      const d = decide(viewOf(g), 1, { now: () => (calls++ === 0 ? 0 : CAP_MS + 1) });
      expect(d).toEqual({ action: ruleOfThumb(viewOf(g)), estimate: null, chance: null, note: 'capped' });
    }
  });

  it('answers with the best so far, marked, when the cap passes after some dealt hands (Review Focus 5)', () => {
    for (const g of [dealA(), southBids(4, 0), table(), three()]) {
      let calls = 0;
      const d = decide(viewOf(g), 1, { now: () => (calls++ < 6 ? 0 : CAP_MS + 1) });
      expect(d.note).toBe('capped');
      expect(viewOf(g).legal).toContainEqual(d.action);
    }
    let calls = 0;
    expect(decide(viewOf(table()), 1, { now: () => (calls++, 0) }).note).toBeNull();
    expect(calls).toBe(1 + TUNING.dealsPlay); // read once at the start and once before each dealt hand
  });

  it('answers with the rule-of-thumb choice, marked, when the simulation fails (Review Focus 5)', () => {
    for (const g of [dealA(), table()]) expect(decide(viewOf(g), 1, { now: broken })).toEqual({ action: ruleOfThumb(viewOf(g)), estimate: null, chance: null, note: 'error' });
  });
});

describe('decide: repeatable (7.4)', () => {
  const positions = () => [
    dealA(),
    run(dealA(), bid(0, 4), pass(1), pass(2), pass(3)),
    southBids(4, 0),
    run(southBids(5, 0), partner(0, 'card')),
    run(southBids(4, 0), partner(0, 'together')),
    run(southBids(4, 0), partner(0, 'together'), opinion(1, 'maybe')),
    table(),
    run(table(), play(0, 'JC')),
    three(),
  ];

  it('gives the same answer to the same view and seed, also after a save and reload, whatever it was asked in between (Review Focus 1)', () => {
    const first = positions().map((g) => ask(g));
    const again = positions()
      .reverse()
      .map((g) => decide(JSON.parse(JSON.stringify(viewOf(g))) as SeatView, decisionSeed(g, g.hand.toAct as Seat)));
    expect(again.reverse()).toEqual(first);
    for (const d of first) expect(d.note).toBeNull();
  });

  it('gives an estimate with a bid, the chance of the contract chosen with partner or alone, and nothing with anything else', () => {
    const [bidding, naming, choosing] = positions().map((g) => ask(g));
    expect(bidding!.action.type).toBe('bid');
    expect(bidding!.estimate).toBeGreaterThanOrEqual(TUNING.bidThresholds[(bidding!.action as { bid: number }).bid]!);
    expect(bidding!.estimate).toBeLessThanOrEqual(1);
    expect([bidding!.chance, naming!.estimate, naming!.chance, choosing!.action.type, choosing!.estimate]).toEqual([null, null, null, 'partner', null]);
    expect(choosing!.chance).toBeGreaterThan(0);
    expect(choosing!.chance).toBeLessThanOrEqual(1);
    expect(ask(gameFromDeal({ hands: WEAK, dealer: 3, human: null }))).toEqual({ action: pass(0), estimate: null, chance: null, note: null });
  });
});

describe('decide: each kind of decision (7.4)', () => {
  it('bids big pepper on six sure tricks and names the suit (7.5 gate 9)', () => {
    const g = gameFromDeal({ hands: SURE, dealer: 3, human: null });
    const first = ask(g);
    expect(first.action).toEqual(bid(0, 7));
    expect(first.estimate).toBeCloseTo(1, 9);
    const naming = ask(run(g, bid(0, 7), pass(1), pass(2), pass(3)));
    expect(naming.action).toEqual(trump(0, 0));
    expect(naming.chance).toBeCloseTo(1, 9); // on big pepper the trump is the bidder's last choice
  });

  it('as forced dealer bids the lowest allowed bid when no level reaches its threshold, and says how likely that bid is', () => {
    const d = ask(run(gameFromDeal({ hands: WEAK, dealer: 0, human: null }), pass(1), pass(2), pass(3)));
    expect(d.action).toEqual(bid(0, 3));
    expect(d.estimate).toBeGreaterThanOrEqual(0);
    expect(d.estimate).toBeLessThan(TUNING.bidThresholds[3]!);
    const low = run(gameFromDeal({ hands: WEAK, dealer: 0, human: null, settings: { lowestBid: 1, noTrumpLead: 'left' } }), pass(1), pass(2), pass(3));
    expect(ask(low).action).toEqual(bid(0, 1));
  });

  it('never lets a bid go when its value would win the game for the bidding side (7.4)', () => {
    const g = run(southBids(4, 0, { scores: [26, 10] }), partner(0, 'together'), opinion(1, 'no'));
    expect(ask(g).action).toEqual(decideAction(3, true));
    const pepper = run(dealA([23, 10]), bid(0, 6), pass(1), pass(2), pass(3), trump(0, 0), partner(0, 'together'), opinion(1, 'no'));
    expect(ask(pepper).action).toEqual(decideAction(3, true));
  });

  it('plays whole hands legally with four players and with three, a partner sitting out (Review Focus 3)', { timeout: 60_000 }, () => {
    expect(playHand(dealA())).toBeGreaterThan(20);
    expect(playHand(three())).toBe(18);
    expect(playHand(run(dealA(), bid(0, 7), pass(1), pass(2), pass(3)))).toBeGreaterThan(3);
  });

  it('plays on when the scores are far below zero or both near 30', { timeout: 60_000 }, () => {
    for (const scores of [[-40, -38], [29, 29], [28, -12], [-9, 29]] as [number, number][]) playHand(dealA(scores));
  });
});

describe('the first lead (5.9 rule 2, 7.4 "Its own copy of the rules")', () => {
  it('names the same first leader as the engine for every bidder, trump, lead setting and way of playing', () => {
    let checked = 0;
    for (const noTrumpLead of ['left', 'bidder'] as const)
      for (const bidder of [0, 1, 2, 3] as Seat[])
        for (const t of [0, 1, 2, 3, 4] as Trump[])
          for (const way of ['together', 'card', 'alone'] as const) {
            let g = gameFromDeal({ hands: DEAL_A, dealer: ((bidder + 3) % 4) as Seat, human: null, settings: { lowestBid: 3, noTrumpLead } });
            while (g.hand.phase !== 'play') {
              const seat = g.hand.toAct as Seat;
              const legal = legalActions(g);
              const want = legal.find((a) => (a.type === 'bid' && a.bid === (way === 'alone' ? 7 : 5)) || (a.type === 'trump' && a.trump === t) || (a.type === 'partner' && a.mode === way) || (a.type === 'decide' && a.play));
              g = applyAction(g, g.hand.phase === 'bidding' && seat !== bidder ? pass(seat) : (want ?? legal[0]!));
            }
            expect([noTrumpLead, bidder, t, way, g.hand.mode, firstLeader(bidder, t, noTrumpLead)]).toEqual([noTrumpLead, bidder, t, way, way, g.hand.toAct]);
            checked++;
          }
    expect(checked).toBe(120);
  });
});

describe('near ties go to version 1 (7.4 "Ties")', () => {
  const naming = () => viewFor(run(dealA(), bid(0, 4), pass(1), pass(2), pass(3)), 0);
  const trumps = [trump(0, 0), trump(0, 1), trump(0, 2), trump(0, 3), trump(0, 4)];
  const NONE = [0, 0, 0, 0, 0]; // no option changes the game

  it('takes the best option when no other is within the margin', () => {
    expect(nearBest(naming(), 0.05, trumps, NONE, [19.8, 20, 0, 19.8, 19.89], 2)).toEqual(trump(0, 1));
  });

  it('gives the options whose averages are within the margin of the best to the rule of thumb, and no others', () => {
    // Two dealt hands of weight 1: averages 10 for hearts, 9.955 for no trump, 9.9 for clubs. South's count is 8 in clubs, 4 at no trump, 1 in hearts.
    expect(nearBest(naming(), 0.05, trumps, NONE, [0, 20, 0, 19.8, 19.91], 2)).toEqual(trump(0, 4));
    expect(nearBest(naming(), 0.05, trumps, NONE, [0, 20, 0, 19.91, 19.91], 2)).toEqual(trump(0, 3));
    expect(nearBest(naming(), 0.05, trumps, NONE, [20, 20, 20, 20, 20], 2)).toEqual(trump(0, 0));
  });

  it('puts the game first: only the options that win or save it as often as the best go on to the points (7.4 "What is maximised")', () => {
    expect(nearBest(naming(), 0.05, trumps, [0, 0.05, 0, 0, 0], [20, -20, 0, 0, 0], 2)).toEqual(trump(0, 1)); // hearts wins the game on 2.5% more of the weight
    expect(nearBest(naming(), 0.05, trumps, [0.3, 0.1 + 0.2, 0, 0, 0], [20, 0, 0, 0, 0], 2)).toEqual(trump(0, 0)); // equal but for rounding: the points decide
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/bots/simulation.test.ts`
Expected: FAIL: `./index.ts` does not exist.

- [ ] **Step 3: Implement `src/bots/simulation.ts` and `src/bots/index.ts`**

Spec 7.4 is the authority: its table says, for each decision, what is compared, what the search works out and what a fixed rule supplies. One `Solver` is made when the module loads.

**`decideWith`,** in this order:

1. No legal action: throw `This seat has nothing to decide`. One legal action: return it with `estimate`, `chance` and `note` null.
2. `fallback = ruleOfThumb(view)`. This is "the first option considered" of spec 7.4. In phase `handover` return it: the hand-over rule is never replaced.
3. Everything else is inside one `try`. Read the clock once for the start time (`options.now`, or `performance.now`), make `rngFromNumber(seed)` and `knowledgeOf(view)`, and call the function for the phase. Return its action, `estimate` and `chance`, or `fallback` with both null when it returns null, with `note: 'capped'` when the cap was passed and null otherwise. In the `catch`, return `fallback` with `estimate: null`, `chance: null` and `note: 'error'`.

**The dealing loop** is shared by every phase: `simulate(deals, each)`. Before each dealt hand it reads the clock, and when more than `CAP_MS` has passed since the start it marks the run as capped and stops. Otherwise it calls `sampleDeal` and `dealWeight` and gives the deal and its weight to `each`. A phase whose loop finished no dealt hand returns null.

**Two totals for each option.** Spec 7.4 "What is maximised" puts winning or losing the game first and the points second. Every phase that compares options therefore adds up two weighted totals: `games`, from `gameTable` or `letGoGame` (Task 7), and `totals`, from `valueTable` or `letGoValue`. Keeping them apart, rather than adding a large number for the game, means no difference in points can ever weigh against a difference in the game.

**`nearBest`** applies the game, then the tie rule: keep the options whose game total is at least the best game total less `SAME_GAME * weight`, with `SAME_GAME = 1e-9` (two sums of the same weights in another order can differ by rounding, and those count as equal). Of those, keep the ones whose points total is at least `best - tieMargin * weight`, where `best` is the highest points total among them, in their given order; one such option is the answer; several go to `ruleOfThumbAmong(view, those)`.

Below, `mine` is the mask of the acting seat's team, `stakes` is `{ bid, bidder, scores: view.scores, team: view.seat % 2 }`, and `leader` is `firstLeader` for the bidder.

- **Card to play** (`dealsPlay`). The trick in progress is the last of `view.tricks`. On each deal: `setup(deal, trump, view.sittingOut, mask of the bidder's team)`, then `afterEach(the legal cards, trick.leader, trick.cards)`. With `n` the tricks the bidding side has already won plus the result, add `weight * valueTable(stakes)[n]` to each card's points total and `weight * gameTable(stakes)[n]` to its game total. No bias correction. Then `nearBest`.
- **Discard** (`dealsDiscard`). On each deal the card that comes back is `ruleHandover(deal[partner], trump)`. For each card of the hand: the hand without it and with the card that comes back, `setup(hands, trump, partner, mine)`, and with `tricks = best(leader, [])` add `weight * corrected(valueTable(stakes), tricks, shiftCard)` to the points total and the same with `gameTable` to the game total. Then `nearBest`.
- **Opinion** (`dealsOpinion`). `setup(deal, trump, view.sittingOut, 1 << view.seat)`: the seat's own cards alone, every other seat playing to stop them. The share of the weight in which `best(leader, []) >= 1` gives "yes" above `opinionYes`, "no" below `opinionNo`, else "maybe" (spec 7.4: "above an upper threshold", "below a lower one").
- **Play or let them have it** (`dealsDecision`). When `bidWinsGame(view.scores, bidder, bid)`, play, without dealing. Otherwise the totals for playing are the sums of `weight * corrected(valueTable(stakes), best(leader, []), shiftFor(view.mode))` and the same with `gameTable`, with the bidder's team counting; the totals for letting go are `letGoValue(stakes)` and `letGoGame(stakes)` times the whole weight. Then `nearBest`.
- **Contracts,** shared by the three decisions of a bidder: `contracts(deals, levels, trumps, ways)`, with ways 0 with partner along, 1 alone with a card, 2 big pepper. On each deal, for each trump:
  - the tricks for each way: way 0 is `setup(deal, trump, null, mine)`; way 1 swaps the seat's `ruleDiscard(hand, trump)` for `ruleHandover(deal[partner], trump)` and sets up with the partner sitting out; way 2 sets up the deal as it is with the partner sitting out. Each is `best(firstLeader(seat, trump, setting), [])`.
  - whether the other team would let it go: never at clubs; otherwise `ruleLetsGo` of the `ruleOpinion` of the two opponents' dealt hands.
  - for each level and each way that goes with it (way 2 with level 7 only, ways 0 and 1 with levels 1 to 6): when it would be let go and `bidWinsGame` is false for that level, add `weight * letGoGame`, `weight * letGoValue` and `weight` to its game, value and chance; otherwise add `weight * corrected(gameTable, tricks, shift)`, `weight * corrected(valueTable, tricks, shift)` and `weight * corrected(madeTable(level), tricks, shift)`, with the shift of that way.

  The best contract at a level is the trump and way with the highest game total, and among those equal in the game (within `SAME_GAME * weight`) the highest value; the first in the order of trumps, then ways, wins a tie. Its chance is its chance total over the whole weight.
- **Bid** (`dealsBid`, the legal bid levels, all five trumps, all three ways: 15 searches for each dealt hand). From the highest legal level down, bid the first whose best contract has a chance at or above `bidThresholds[level]`, with that chance as `estimate`. If none does: pass when passing is legal, with `estimate` null; otherwise the lowest legal bid with its own chance as `estimate`. `chance` is null.
- **Trump** (`dealsTrump`, the level bid, all five trumps, ways 0 and 1, or way 2 on big pepper). Each trump's game and points totals are those of its best contract. Then `nearBest`. On big pepper the trump is the bidder's last choice, so `chance` is the chance of the best contract at the trump chosen; otherwise `chance` is null.
- **Partner or alone** (`dealsPartner`, the level bid, the trump named, ways 0 and 1). The totals are those of the two ways. Then `nearBest`, and `chance` is the chance total of the way chosen over the whole weight.

`estimate` is what the bidder believed when it bid; `chance` is what it believed of the contract it actually chose, level, trump and way, at its last choice. Gate 6 checks `chance` (Task 14).

`src/bots/index.ts` is three lines: it exports `ruleOfThumb`, `decide`, and the types `DecideOptions` and `Decision`.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/bots`
Expected: PASS, 138 tests in 9 files, in a few seconds: most of it is the whole hands played by the simulation.

- [ ] **Step 5: Commit**

```bash
git add src/bots/simulation.ts src/bots/index.ts src/bots/simulation.test.ts
git commit -m "Add the simulation player"
```

---

### Task 9: The harness: seeds, players, and playing a game

**Files:**
- Create: `eval/seeds.ts`, `eval/players.ts`, `eval/playGame.ts`
- Test: `eval/seeds.test.ts`, `eval/playGame.test.ts`, `eval/purity.test.ts`

**Interfaces:**
- Consumes: `decideWith`, `ruleOfThumb`, `TUNING`, `Decision`, `Tuning` from `src/bots/`; `newGame`, `applyAction`, `legalActions`, `viewFor`, `decisionSeed`, `nextBelow`, `rngFromNumber` and the engine's types.
- Produces:
  - from `eval/seeds.ts`: the file below.
  - from `eval/players.ts`: `type Player = (view: SeatView, seed: number) => Decision`, and
    - `NO_CLOCK: DecideOptions = { now: () => 0 }`: a clock that stands still
    - `simulation(tuning: Tuning = TUNING): Player`: `decideWith(tuning, view, seed, NO_CLOCK)`
    - `rule: Player`: version 1, with `estimate`, `chance` and `note` null
    - `random: Player`: `view.legal[nextBelow(rngFromNumber(seed), view.legal.length)]`
    - `highestBid: Player` (gate 7): the highest bid in `view.legal` when there is one, else version 1
    - `oneOver(tuning?): Player` (reported): the simulation player, except that in the bidding it makes the bid one level above its own (7 at most), or the lowest allowed bid where it would pass. When that bid is not legal its own call stands. A changed bid carries `estimate: null` and `chance: null`.
    - `hybrid(tuning?): Player` (reported): version 1 before the first lead, the simulation player in phase `play`
    - `withOverrides(tuning: Tuning, pairs: string[]): Tuning`: a copy with `name=value` applied; `bidThresholds.5=0.8` changes one entry of the list. It throws on a name `Tuning` does not have and on a value that is not a number.
  - from `eval/playGame.ts`:

```ts
/** What the gates need to know about one finished hand. */
export interface HandRecord {
  result: HandResult;
  /** The chance of success the bidder gave the contract it played (Decision.chance), from its choice of partner or alone, or of trump on big pepper. null when that player gives none. */
  estimate: number | null;
  opinion: Opinion | null;
  opinionBy: Seat | null;
  /** Whether the cards of the seat that gave the opinion took a trick. null with no opinion. */
  opinionTookTrick: boolean | null;
}
export interface GameRecord {
  winner: Team | null;
  hands: HandRecord[];
  /** Actions refused as illegal, decisions cut short by the cap, decisions that fell back after an error. All must be 0 in an evaluation. */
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
/** Plays from `start` until the game is over or `maxHands` hands have finished. `players` is by seat. */
export function playFrom(start: GameState, players: Player[], options?: PlayOptions): GameRecord;
export function playGame(opts: { seed: string; settings: Settings; human: Seat | null; players: Player[] } & PlayOptions): GameRecord;
```

Every simulation player of the harness thinks with `NO_CLOCK`, `oneOver` and `hybrid` included. The 3-second cap can then never cut a decision short, so every figure of the evaluation is the same on any machine, however busy it is, and a run split into parts gives the same figures as a run in one piece. Gate 8 alone uses the real clock.

A seed is 32 hex digits (plan 1). Gate seeds start with `a1` and a byte for the gate; tuning seeds start with `b2`; so no seed can be both.

```ts
// eval/seeds.ts
/** One byte for each list of seeds the evaluation uses. */
export const FAMILIES = { legal: 0x01, fair: 0x02, search: 0x03, strength: 0x04, random: 0x05, selfPlay: 0x06, extraPartner: 0x60, extraAlone: 0x61, extraLittle: 0x62, extraBig: 0x63, wild: 0x07, oneOver: 0x71, timing: 0x08, legal300: 0x0a } as const;
export type Family = keyof typeof FAMILIES;

const hex = (n: number, width: number): string => n.toString(16).padStart(width, '0');
export const GATE_PREFIX = 'a1';
export const TUNING_PREFIX = 'b2';

/** The i-th seed of a gate's list. Never used for tuning. */
export function gateSeed(family: Family, i: number): string {
  return GATE_PREFIX + hex(FAMILIES[family], 2) + '0'.repeat(20) + hex(i, 8);
}

/** The i-th tuning seed. Never used by a gate. */
export function tuningSeed(i: number): string {
  return TUNING_PREFIX + '0'.repeat(22) + hex(i, 8);
}

/**
 * How much each gate plays (spec 7.5), fixed in advance. legal: hands. strength and sameBidding: seeds, each played twice.
 * random, selfPlay, wild, oneOver: games. extra...: the most extra hands dealt for each rare group of gate 6.
 * fairPositions, searchPositions: positions. groupMinimum: the fewest bids a group of gate 6 may hold. forcedMinimum: the fewest positions of gate 9.
 */
export const COUNTS = { legal: 10_000, strength: 2_000, sameBidding: 2_000, random: 200, selfPlay: 1_000, extraPartner: 3_000, extraAlone: 200, extraLittle: 1_000, extraBig: 1_000, wild: 300, oneOver: 300, fairPositions: 80, searchPositions: 1_000, groupMinimum: 400, forcedMinimum: 20 } as const;

/** The small version of every long gate that `npm test` plays. */
export const SMALL = { legal: 4, strength: 1, sameBidding: 1, random: 1, selfPlay: 1, extraPartner: 1, extraAlone: 1, extraLittle: 1, extraBig: 1, wild: 1, oneOver: 1 } as const;

/** What the tune command plays, on tuning seeds only. */
export const TUNE = { strength: 400, selfPlay: 300, extraBig: 200 } as const;
```

- [ ] **Step 1: Create `eval/seeds.ts` as above, and write the failing tests**

```ts
// eval/seeds.test.ts
import { describe, expect, it } from 'vitest';
import { rngFromSeed } from '../src/engine/index.ts';
import { COUNTS, FAMILIES, GATE_PREFIX, TUNING_PREFIX, gateSeed, tuningSeed, type Family } from './seeds.ts';

describe('the seeds of the evaluation (7.5)', () => {
  const families = Object.keys(FAMILIES) as Family[];

  it('builds seeds the engine accepts, a list of its own for each gate', () => {
    expect([gateSeed('legal', 0), gateSeed('strength', 1999), tuningSeed(255)]).toEqual(['a1010000000000000000000000000000', 'a10400000000000000000000000007cf', 'b20000000000000000000000000000ff']);
    for (const family of families) expect(() => rngFromSeed(gateSeed(family, 4_000_000))).not.toThrow();
    const seeds = families.flatMap((family) => [0, 1, 2].map((i) => gateSeed(family, i)));
    expect(new Set(seeds).size).toBe(seeds.length);
  });

  it('keeps the gate seeds and the tuning seeds apart: no seed can be both', () => {
    expect(GATE_PREFIX).not.toBe(TUNING_PREFIX);
    for (const family of families) expect(gateSeed(family, 7).startsWith(GATE_PREFIX)).toBe(true);
    expect(tuningSeed(7).startsWith(TUNING_PREFIX)).toBe(true);
  });

  it('fixes in advance how much each gate plays, as spec 7.5 says', () => {
    expect(COUNTS).toMatchObject({ legal: 10_000, searchPositions: 1_000, strength: 2_000, sameBidding: 2_000, random: 200, selfPlay: 1_000, wild: 300, oneOver: 300, groupMinimum: 400, forcedMinimum: 20 });
  });
});
```

```ts
// eval/playGame.test.ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type Seat } from '../src/engine/index.ts';
import { TUNING } from '../src/bots/tuning.ts';
import { playGame } from './playGame.ts';
import { highestBid, hybrid, oneOver, random, rule, simulation, withOverrides, type Player } from './players.ts';
import { gateSeed } from './seeds.ts';

const game = (players: Player[], extra: { human?: Seat | null; maxHands?: number; playOutLetGo?: boolean } = {}) => playGame({ seed: gateSeed('legal300', 0), settings: DEFAULT_SETTINGS, human: null, players, ...extra });
const RULES = [rule, rule, rule, rule];

describe('playing a game between four players', () => {
  it('plays to the end, sends continue itself, records every hand, and stops early when asked', () => {
    const r = game(RULES);
    expect(r.winner).not.toBeNull();
    expect([r.illegal, r.capped, r.errors]).toEqual([0, 0, 0]);
    const last = r.hands[r.hands.length - 1]!.result;
    expect(last.number).toBe(r.hands.length);
    expect(Math.max(...last.scoresAfter)).toBeGreaterThanOrEqual(30);
    expect(game(RULES)).toEqual(r);
    const two = game(RULES, { maxHands: 2 });
    expect([two.hands.length, two.winner]).toEqual([2, null]);
  });

  it('records an illegal action, never applies it, and lets version 1 finish the hand (7.5 gate 1)', () => {
    const cheat: Player = (view) => ({ action: { type: 'pass', seat: ((view.seat + 1) % 4) as Seat }, estimate: null, chance: null, note: null });
    const r = game([cheat, rule, rule, rule], { maxHands: 3 });
    expect([r.hands.length, r.illegal]).toEqual([3, 3]); // once in each hand: the rest of the hand is version 1's
    expect(game(RULES, { maxHands: 3 }).hands).toEqual(r.hands);
  });

  it('counts decisions that were capped and decisions that fell back after an error', () => {
    const marked = (note: 'capped' | 'error'): Player => (view, seed) => ({ ...rule(view, seed), note });
    const capped = game([marked('capped'), rule, rule, rule], { maxHands: 1 });
    const failed = game([rule, marked('error'), rule, rule], { maxHands: 1 });
    expect([capped.capped, capped.errors, failed.errors, failed.capped].map((n) => n > 0)).toEqual([true, false, true, false]);
  });

  it('keeps, as the estimate, the chance the bidder gave the contract it chose with its last choice (7.5 gate 6)', () => {
    const sure: Player = (view, seed) => {
      const d = rule(view, seed);
      if (d.action.type === 'bid') return { ...d, estimate: 0.99 }; // the estimate given with the bid is not the one kept
      const last = d.action.type === 'partner' || (d.action.type === 'trump' && view.bid === 7);
      return last ? { ...d, chance: (view.seat + 1) / 10 } : d;
    };
    for (const h of game([sure, sure, sure, sure], { maxHands: 6 }).hands) expect(h.estimate).toBe((h.result.bidder + 1) / 10);
    for (const h of game(RULES, { maxHands: 6 }).hands) expect(h.estimate).toBeNull();
  });

  it('plays out a hand that was let go, on the side, to see whether the opinion was right (7.5 gate 6)', () => {
    /** Says no and lets every bid go; everything else as version 1. */
    const quitter: Player = (view, seed) => {
      const want = view.legal.find((a) => (a.type === 'opinion' && a.opinion === 'no') || (a.type === 'decide' && !a.play));
      return want === undefined ? rule(view, seed) : { action: want, estimate: null, chance: null, note: null };
    };
    const quitters = [quitter, quitter, quitter, quitter];
    const r = game(quitters, { maxHands: 8, playOutLetGo: true });
    expect(r.hands.some((h) => h.result.letGo)).toBe(true);
    for (const h of r.hands) {
      expect(h.result.letGo).toBe(h.result.trump !== 3); // only clubs must be played (5.8)
      expect([h.opinion, typeof h.opinionTookTrick]).toEqual(h.result.letGo ? ['no', 'boolean'] : [null, 'object']);
      if (h.result.letGo) expect(h.result.tricks).toEqual([0, 0]); // the side play leaves the real hand alone
    }
    expect(game(quitters, { maxHands: 8 }).hands.map((h) => h.result)).toEqual(r.hands.map((h) => h.result));
  });
});

describe('the players of the harness', () => {
  it('random: any legal action, the same for the same seed', () => {
    const r = game([random, random, random, random], { maxHands: 5 });
    expect([r.hands.length, r.illegal]).toEqual([5, 0]);
    expect(game([random, random, random, random], { maxHands: 5 })).toEqual(r);
  });

  it('highest bid: the highest bid available on every hand, whatever it holds (7.5 gate 7)', () => {
    const r = game([highestBid, rule, rule, rule], { human: 0, maxHands: 3 });
    expect(r.hands.every((h) => h.result.bid === 7)).toBe(true);
    expect([r.hands.some((h) => h.result.bidder === 0), r.illegal]).toEqual([true, 0]);
  });

  it('one over and hybrid: the simulation player, changed only where they say', { timeout: 60_000 }, () => {
    const [sim, over, both] = [simulation(), oneOver(), hybrid()];
    const bids: [number | 'pass', number | 'pass'][] = [];
    const level = (d: ReturnType<Player>) => (d.action.type === 'bid' ? d.action.bid : 'pass');
    const watchOver: Player = (view, seed) => {
      const [mine, theirs] = [over(view, seed), sim(view, seed)];
      if (view.phase !== 'bidding') expect(mine).toEqual(theirs);
      else bids.push([level(theirs), level(mine)]);
      return mine;
    };
    const watchBoth: Player = (view, seed) => {
      const mine = both(view, seed);
      expect(mine).toEqual(view.phase === 'play' ? sim(view, seed) : rule(view, seed));
      return mine;
    };
    const r = game([watchOver, rule, watchBoth, rule], { human: 0, maxHands: 3 });
    expect([r.illegal, bids.length]).toEqual([0, 3]);
    for (const [theirs, mine] of bids) expect(theirs === 'pass' ? mine === 'pass' || mine === 3 : mine === Math.min(theirs + 1, 7)).toBe(true);
  });

  it('changes one tuning number at a time for the tune command, and refuses a name it does not know', () => {
    const t = withOverrides(TUNING, ['dealsPlay=20', 'bidThresholds.7=0.95']);
    expect([t.dealsPlay, t.bidThresholds[7], t.bidThresholds[6], t.dealsBid]).toEqual([20, 0.95, TUNING.bidThresholds[6], TUNING.dealsBid]);
    expect(TUNING.dealsPlay).not.toBe(20);
    expect(() => withOverrides(TUNING, ['dealsplay=20'])).toThrow();
    expect(() => withOverrides(TUNING, ['dealsPlay=many'])).toThrow();
  });
});
```

The third test guards the Global Constraints by reading the sources of `src/bots/`.

```ts
// eval/purity.test.ts
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DIR = new URL('../src/bots/', import.meta.url);
const read = (file: string): string => readFileSync(new URL(file, DIR), 'utf8');
const files = readdirSync(DIR).filter((f) => f.endsWith('.ts'));
/** The files that ship: everything but the tests and their data. */
const shipped = files.filter((f) => !f.endsWith('.test.ts') && f !== 'testkit.ts');
const code = (file: string): string[] => read(file).split('\n').filter((line) => !/^\s*(\/\/|\/?\*)/.test(line));

describe('src/bots stands alone (7.2, 8.1)', () => {
  it('imports nothing but the engine index and its own folder; a test may also import vitest and the engine testkit', () => {
    expect(shipped).toHaveLength(11);
    for (const file of files) {
      const allowed = ['../engine/index.ts', ...(shipped.includes(file) ? [] : ['vitest', '../engine/testkit.ts'])];
      const others = [...read(file).matchAll(/from '([^']+)'/g)].map((m) => m[1]!).filter((path) => !allowed.includes(path) && !/^\.\/[A-Za-z.]+\.ts$/.test(path));
      expect(others, file).toEqual([]);
    }
  });

  it('uses nothing of the browser or of Node, no randomness of its own, and no clock but the one default in simulation.ts', () => {
    const banned = /Math\.random|Date\.now|new Date|setTimeout|setInterval|window\.|document\.|globalThis|localStorage|sessionStorage|fetch\(|require\(|import\(|process\.(env|argv|hrtime)|node:/;
    for (const file of shipped) expect(code(file).filter((line) => banned.test(line)), file).toEqual([]);
    expect(shipped.filter((file) => code(file).some((line) => line.includes('performance')))).toEqual(['simulation.ts']);
    expect(code('simulation.ts').filter((line) => line.includes('performance'))).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run eval/seeds.test.ts eval/playGame.test.ts eval/purity.test.ts`
Expected: FAIL in `eval/playGame.test.ts`: `./playGame.ts` does not exist. The other two files pass already.

- [ ] **Step 3: Implement `eval/players.ts` and `eval/playGame.ts`**

The players are a few lines each, as listed under Interfaces. `playFrom`:

- Loop until the phase is `gameOver` or `maxHands` hands have finished. When `toAct` is null, apply `{ type: 'continue' }`.
- Otherwise ask `players[seat](viewFor(g, seat), decisionSeed(g, seat))`. Count a `'capped'` and an `'error'` note. An action that is not among `legalActions(g)` (compare as JSON) is counted in `illegal` and never applied: version 1 makes that decision and every later decision of the hand, for every seat.
- The estimate kept for a hand is the last `chance` that was not null among the actions applied: the bidder's choice of partner or alone, or its trump on big pepper (Task 8). It is the chance the bidder gave the contract that was actually played. The estimate that came with the bid is not kept: the bidder may later choose a trump or a way it did not expect when it bid.
- When a hand ends, record its `result`, the estimate, `opinion`, `opinionBy`, and `opinionTookTrick`: whether any trick of the hand was won by the seat that gave the opinion.
- With `playOutLetGo`, a hand that was let go is also played out on the side: take the state before the decision, apply `{ type: 'decide', play: true }` for the same seat, and let the same players finish that hand. `opinionTookTrick` comes from the side play. The real game goes on from the hand that was let go.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run eval/seeds.test.ts eval/playGame.test.ts eval/purity.test.ts`
Expected: PASS, 14 tests in 3 files.

- [ ] **Step 5: Commit**

```bash
git add eval/seeds.ts eval/players.ts eval/playGame.ts eval/seeds.test.ts eval/playGame.test.ts eval/purity.test.ts
git commit -m "Add the evaluation harness: seeds, players and playing a game"
```

---

### Task 10: Gates 3 and 2: the search agrees with the engine, and fairness

**Files:**
- Create: `eval/gates/search.ts`, `eval/gates/fair.ts`
- Test: `eval/gates/search.test.ts`, `eval/gates/fair.test.ts`

**Interfaces:**
- Consumes: `Solver`, `maskOf`, `ruleOfThumb`, `firstLeader` (Task 8); `simulation`, `gateSeed`, `COUNTS` (Task 9); from the engine `newGame`, `applyAction`, `legalActions`, `viewFor`, `decisionSeed`, `scoreHand`, `rngFromSeed`, `rngFromNumber`, `nextBelow`, `shuffle`.
- Produces:
  - from `eval/gates/search.ts`: `COMBOS: Settings[]`, the four combinations of the two settings in the order `{3, left}`, `{3, bidder}`, `{1, left}`, `{1, bidder}`; `searchPosition(i: number): GameState`; `checkSearch(start: GameState): SearchCheck`, where

```ts
export interface SearchCheck {
  ok: boolean;
  players: 3 | 4;
  trump: Trump;
  bid: Bid;
  lead: 'left' | 'bidder';
  /** The position is the first lead of the hand, where the search's own first leader (firstLeader) was checked against the engine's. */
  firstLead: boolean;
  /** Tricks the search says the bidding side ends the hand with. */
  predicted: number;
  tricks: [number, number];
  points: [number, number];
}
```

  - from `eval/gates/fair.ts`: `KINDS: Phase[]`, the eight kinds of decision in the order `bidding`, `trump`, `partner`, `discard`, `handover`, `opinion`, `decision`, `play`; `fairPosition(i: number): GameState`; `rearranged(g: GameState, seat: Seat, rng: RngState): GameState`; `checkFair(i: number): { sameView: boolean; sameDecision: boolean; moved: boolean }`.

- [ ] **Step 1: Write the failing tests**

```ts
// eval/gates/search.test.ts
import { describe, expect, it } from 'vitest';
import { COUNTS } from '../seeds.ts';
import { checkSearch, searchPosition } from './search.ts';

describe('the search agrees with the engine (7.5 gate 3)', () => {
  const checks = Array.from({ length: COUNTS.searchPositions }, (_, i) => checkSearch(searchPosition(i)));
  const count = (want: (c: (typeof checks)[number]) => boolean) => checks.filter(want).length;

  it('predicts the tricks and the points of its own best line on all 1,000 positions, and the first leader where a hand starts', () => {
    expect(checks.filter((c) => !c.ok)).toEqual([]);
  });

  it('covers four and three players, suit and no trump, pepper and not, both lead settings', () => {
    for (const n of [count((c) => c.players === 4), count((c) => c.players === 3), count((c) => c.trump === 4), count((c) => c.trump !== 4), count((c) => c.bid >= 6), count((c) => c.bid < 6)]) expect(n).toBeGreaterThanOrEqual(100);
    expect(count((c) => c.trump === 4 && c.lead === 'left')).toBeGreaterThanOrEqual(50);
    expect(count((c) => c.trump === 4 && c.lead === 'bidder')).toBeGreaterThanOrEqual(50);
    expect(count((c) => c.bid >= 6 && c.predicted === 6)).toBeGreaterThanOrEqual(5); // some peppers that are made
    expect(count((c) => c.firstLead)).toBeGreaterThanOrEqual(40);
    expect(count((c) => c.firstLead && c.trump === 4 && c.lead === 'left')).toBeGreaterThanOrEqual(3); // the left of the bidder leads
  });
});
```

```ts
// eval/gates/fair.test.ts
import { describe, expect, it } from 'vitest';
import { viewFor, type Seat } from '../../src/engine/index.ts';
import { COUNTS } from '../seeds.ts';
import { KINDS, checkFair, fairPosition } from './fair.ts';

/** Every field of a view, in alphabetical order. A new field must be looked at before it is added here. */
const KEYS = ['bid', 'bidder', 'calls', 'cardCounts', 'dealer', 'decisionBy', 'forced', 'hand', 'handNumber', 'handedOver', 'history', 'human', 'legal', 'letGo', 'mode', 'myDiscard', 'opinion', 'opinionBy', 'phase', 'result', 'scores', 'seat', 'settings', 'sittingOut', 'toAct', 'tricks', 'tricksWon', 'trump', 'winner'];

describe('fair (7.5 gate 2)', () => {
  const positions = Array.from({ length: COUNTS.fairPositions }, (_, i) => fairPosition(i));

  it('covers every kind of decision, and gives a view with exactly the agreed fields: no seed, no generator, no set-aside cards', () => {
    for (const kind of KINDS) expect(positions.filter((g) => g.hand.phase === kind)).toHaveLength(COUNTS.fairPositions / 8);
    for (const g of positions) expect(Object.keys(viewFor(g, g.hand.toAct as Seat)).sort()).toEqual(KEYS);
  });

  it('gives the same view and the same decision when the hidden cards are rearranged', { timeout: 120_000 }, () => {
    const checks = positions.map((_, i) => checkFair(i));
    expect(checks.filter((c) => !c.sameView || !c.sameDecision)).toEqual([]);
    expect(checks.filter((c) => c.moved).length).toBeGreaterThanOrEqual(COUNTS.fairPositions - 2);
  });
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run eval/gates/search.test.ts eval/gates/fair.test.ts`
Expected: FAIL: `./search.ts` and `./fair.ts` do not exist.

- [ ] **Step 3: Implement the two gates**

**`searchPosition(i)`** is a hand in play, reached from `newGame({ seed, settings: COMBOS[i % 4], human: null })` with `seed = gateSeed('search', i)`. Draw from `rngFromSeed(seed)`, in this order: the bidder (`nextBelow(rng, 4)`); the level, one of the levels the setting allows (1 to 7, or 3 to 7); the trump, one of `[0, 1, 2, 3, 4, 4]` (no trump twice, so that it is common enough); and the number of cards to play first, `nextBelow(rng, 16)`. Until the phase is `play`: in the bidding the bidder bids the level and everyone else passes; the trump named is the one drawn; the decision is always to play; every other action is drawn among the legal ones. Then play that many cards drawn among the legal ones, sending `continue` after each trick, and stop one card early when the next card would end the hand.

**`checkSearch(start)`** sets the solver up from the true hands (`g.hand.hands`) with the bidding side counting. `predicted` is the tricks that side has won plus `best` for the trick in progress. It then plays the hand out through the engine: at each turn it sets up again from the hands as they are, calls `afterEach` for the legal cards, and plays the first card with the largest result for a seat of the bidding side, the smallest for any other seat. `ok` is true when the engine's result has `predicted` tricks for the bidding side and `6 - predicted` for the other, and exactly the points of `scoreHand({ bid, letGo: false, bidderTricks: predicted, otherTricks: 6 - predicted })`. One allowance: on a pepper the search says is set, the engine stops the hand at the first trick lost, so there the tricks are only checked to be fewer than 6, and the points must still agree. `firstLead` is true when no card of the hand has been played yet (one trick, empty); there `ok` also needs `firstLeader(bidder, trump, settings.noTrumpLead)` (Task 8) to be the engine's leader of that trick. The simulation player sets up every search before the first lead with its own `firstLeader`, so this is where its copy of the rule meets the engine's. Of the 1,000 positions, 54 are first leads, 19 of them at no trump. The unit test of Task 8 checks the same rule over every bidder, trump, lead setting and way of playing.

**`fairPosition(i)`** is a decision of kind `KINDS[i % 8]` with more than one legal action, reached by version 1 playing every seat of `newGame({ seed, settings, human })` with `seed = gateSeed('fair', i)`. Draw from `rngFromSeed(seed)`, in this order: the settings, `COMBOS[nextBelow(rng, 4)]`; the human, seat 0 when `nextBelow(rng, 2)` is 0, else null; and how many such decisions to pass over first: `nextBelow(rng, 12)` for a card to play, `nextBelow(rng, 4)` for a bid, none otherwise. When the kind wanted is a discard or a hand-over, every bidder is made to take a card.

**`rearranged(g, seat, rng)`** is a copy of the state in which every card `seat` cannot see has been moved: the other seats' hands, `hand.setAside`, and `hand.discard` unless `seat` is the bidder. Put them in one list, `shuffle(rng, list)`, and deal them back in the same sizes, each hand sorted by card number. When a card was handed over and `seat` is on the other team from the bidder, `hand.handedOver` then becomes a card of the bidder's new hand, drawn with `nextBelow(rng, n)` after the deal.

**`checkFair(i)`** rearranges `fairPosition(i)` with `rngFromNumber(i)` and compares, as JSON, the two views and the two answers of the harness's `simulation()` player (Task 9), each asked with its own `decisionSeed`. `moved` says whether the rearranged hand differs from the original at all.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run eval/gates/search.test.ts eval/gates/fair.test.ts`
Expected: PASS, 4 tests in 2 files, in about five seconds, and up to fifteen on a busy machine.

- [ ] **Step 5: Commit**

```bash
git add eval/gates/search.ts eval/gates/fair.ts eval/gates/search.test.ts eval/gates/fair.test.ts
git commit -m "Add gates 2 and 3: fairness, and the search against the engine"
```

---

### Task 11: Gates 9 and 8: forced answers, and speed

**Files:**
- Create: `eval/gates/forced.ts`, `eval/positions/forced.json`, `eval/gates/timing.ts`
- Test: `eval/gates/forced.test.ts`, `eval/gates/timing.test.ts`

**Interfaces:**
- Consumes: `decide`, `knowledgeOf`, `Solver`, `valueTable`, `TABLES`, `cardsOf`, `maskOf`, `ruleOfThumb`; `simulation` (Task 9); `COMBOS` (Task 10); `gateSeed`, `COUNTS`; from the engine `gameFromDeal`, `newGame`, `applyAction`, `viewFor`, `decisionSeed`, `parseCard`, `parseCards`, `tricksPromised`.
- Produces:
  - from `eval/gates/forced.ts`:

```ts
/** One entry of eval/positions/forced.json (spec 7.5 gate 9). */
export interface ForcedPosition {
  name: string;
  /** How the best action is proved. */
  proof: 'sure-tricks' | 'game-ending' | 'enumerated';
  /** The four hands as dealt, South first, separated by '/'. */
  deal: string;
  dealer: Seat;
  scores: [number, number];
  settings: Settings;
  human: Seat | null;
  /** What happened before the position, one word for each action, in order. */
  line: string;
  seat: Seat;
  /** The provably best action, as one word. */
  best: string;
}
/** The action a word stands for, made by whoever is to act: '-' or a level in the bidding; S H D C N for trump; together or card; a card code; yes, maybe or no; play or letgo. */
export function actionOf(g: GameState, word: string): Action;
/** The game at the position: `gameFromDeal` of the deal, then the line, with `continue` sent after each finished trick. */
export function stateOf(p: ForcedPosition): GameState;
/** Every way the cards a seat cannot see may lie, given what it knows for certain: masks for seats 0 to 3, then the cards out of play. */
export function layouts(view: SeatView): number[][];
/** For a card to play: the legal card proved best over every layout, or null when there is none. */
export function provenCard(view: SeatView): { best: Card | null; layouts: number };
export function loadForced(): ForcedPosition[];
/** Proves again that `best` is the best action of a stored position, by the kind of proof it names. */
export function proved(p: ForcedPosition): boolean;
/** Does the simulation player pick the best action? */
export function picked(p: ForcedPosition): boolean;
```

  - from `eval/gates/timing.ts`: `QUOTAS`, how many positions of each kind gate 8 times: `{ bidding: 80, trump: 40, partner: 40, discard: 30, handover: 10, opinion: 40, decision: 40, play: 120 }`, 400 in all; `WARM_UP = 50`; `P95_MS = 300`; `MAX_MS = 1000`; `interface TimedPosition { view: SeatView; seed: number }`; `timingPositions(): TimedPosition[]`; `judge(times: number[], capped: number, errors: number): TimingResult`; `runTiming(positions?: TimedPosition[], now?: () => number): TimingResult`, where

```ts
export interface TimingResult {
  positions: number;
  /** Milliseconds: the time within which 95% of the decisions finished, and the slowest. */
  p95: number;
  max: number;
  capped: number;
  errors: number;
  passed: boolean;
}
```

- [ ] **Step 1: Create `eval/positions/forced.json`**

Exactly this content. The first three positions are the ones spec 7.5 names. The other 24 are decisions with a provably best card, taken from first hands that version 1 played against itself. Do not edit a position to make a test pass: a position that stops proving or stops being picked is a finding to report.

```json
[
  {"name": "a hand that cannot fail a big pepper", "proof": "sure-tricks", "deal": "JS JC AS KS QS 10S / 9S AH KH QH JH 10H / 9H AD KD QD JD 10D / 9D AC KC QC 10C 9C", "dealer": 3, "scores": [0, 0], "settings": {"lowestBid": 3, "noTrumpLead": "left"}, "human": null, "line": "", "seat": 0, "best": "7"},
  {"name": "the trick that sets a pepper", "proof": "enumerated", "deal": "JS AD 9C 10C JC AC / 10S AS 10D JD QC KC / 9S QS JH KH 9D KD / KS 9H 10H QH AH QD", "dealer": 3, "scores": [0, 0], "settings": {"lowestBid": 3, "noTrumpLead": "bidder"}, "human": null, "line": "6 - - - C card 9C KH JC QC 9H JS KC 10H AD 10D QD KH 10S", "seat": 3, "best": "AH"},
  {"name": "a let-go that would end the game", "proof": "game-ending", "deal": "JS JC AS KS AH 9D / QS 10S KH QH AD KD / 9S JH 10H 9H QD JD / AC KC QC 10C 9C 10D", "dealer": 3, "scores": [23, 10], "settings": {"lowestBid": 3, "noTrumpLead": "left"}, "human": null, "line": "6 - - - S together no", "seat": 3, "best": "play"},
  {"name": "found 1", "proof": "enumerated", "deal": "9S 10S KS QH QC AC / KH AH 9D JD QD 9C / QS AS 10H 10D AD 10C / JS 9H JH KD JC KC", "dealer": 1, "scores": [0, 0], "settings": {"lowestBid": 3, "noTrumpLead": "left"}, "human": null, "line": "3 - - 4 D together maybe play JD 10D KD 9S QD AD JH 10S KC AC 9C 10C KS", "seat": 1, "best": "9D"},
  {"name": "found 2", "proof": "enumerated", "deal": "AS 10H 10D JD KC AC / JS QH KH AH 9D KD / 10S QS KS JH JC QC / 9S 9H QD AD 9C 10C", "dealer": 0, "scores": [0, 0], "settings": {"lowestBid": 1, "noTrumpLead": "left"}, "human": null, "line": "3 - - 4 D together maybe play JD 9D JH QD 10D KD 10S AD 9C KC JS JC AS QH QS 9S", "seat": 0, "best": "AC"},
  {"name": "found 3", "proof": "enumerated", "deal": "KS AS 10H 10D JD KC / JS 9H JH AD 9C AC / QS QH AH 9D KD QC / 9S 10S KH QD 10C JC", "dealer": 3, "scores": [0, 0], "settings": {"lowestBid": 3, "noTrumpLead": "bidder"}, "human": null, "line": "3 4 - - C together JS QC 10C KC AC 9D JC 10H KH 10D 9H AH QS 9S KS", "seat": 1, "best": "9C"},
  {"name": "found 4", "proof": "enumerated", "deal": "KH JD QD KD JC KC / 9S QS AS JH 10D AD / 10S KS 9H AH 10C AC / JS 10H QH 9D 9C QC", "dealer": 0, "scores": [0, 0], "settings": {"lowestBid": 1, "noTrumpLead": "left"}, "human": null, "line": "4 - - - S together maybe play AS 10S JS JC QH KH JH 9H JD AD KS 9D AH 10H QD 9S 10D", "seat": 2, "best": "10C"},
  {"name": "found 5", "proof": "enumerated", "deal": "9S 10S QH KD JC KC / QS KS 9H 9D 10D JD / JS AS 10H AH AD 9C / JH KH QD 10C QC AC", "dealer": 2, "scores": [0, 0], "settings": {"lowestBid": 1, "noTrumpLead": "left"}, "human": null, "line": "3 - - 4 C together JS 10C KC 9H 9C QC JC 9D KD 10D AD QD AS AC 9S QS JH QH", "seat": 1, "best": "JD"},
  {"name": "found 6", "proof": "enumerated", "deal": "KS 9H 9D KD 10C KC / 10H QH KH 10D JD AD / 9S 10S AH JC QC AC / JS QS AS JH QD 9C", "dealer": 3, "scores": [0, 0], "settings": {"lowestBid": 1, "noTrumpLead": "bidder"}, "human": null, "line": "2 4 5 - S card QC KS yes play JC JS 10H JH QH AH KS AS 10D", "seat": 3, "best": "QS"},
  {"name": "found 7", "proof": "enumerated", "deal": "9S KH 9D JD 10C AC / QS JH 10D QD AD 9C / AS 10H QH KD JC KC / 10S JS KS 9H AH QC", "dealer": 2, "scores": [0, 0], "settings": {"lowestBid": 1, "noTrumpLead": "left"}, "human": null, "line": "4 - - - S together maybe play JS 9S QS AS KS 9D 9C JC 10H AH KH JH QC", "seat": 0, "best": "AC"},
  {"name": "found 8", "proof": "enumerated", "deal": "KS AS 9H QD 10C JC / 9S 10H JH AH 9D 10D / 10S KH KD AD 9C KC / JS QS QH JD QC AC", "dealer": 1, "scores": [0, 0], "settings": {"lowestBid": 1, "noTrumpLead": "bidder"}, "human": null, "line": "3 - - 4 D together maybe play JH KD JD QD AC 10C 9S 9C QS KS 9D 10S 10D AD JS 9H", "seat": 2, "best": "KC"},
  {"name": "found 9", "proof": "enumerated", "deal": "10H 9D KD 10C QC KC / 9S 9H QH KH 10D JC / JS KS AS JH AH 9C / 10S QS JD QD AD AC", "dealer": 3, "scores": [0, 0], "settings": {"lowestBid": 1, "noTrumpLead": "left"}, "human": null, "line": "2 - 4 - S together maybe play JS 10S 9D 9S AS QS 10H JC 9H JH JD 10C AH", "seat": 3, "best": "QD"},
  {"name": "found 10", "proof": "enumerated", "deal": "9S 10S QS 9H JH QC / QH 9D 10D AD 10C AC / JS KH AH JD KD KC / KS AS 10H QD 9C JC", "dealer": 0, "scores": [0, 0], "settings": {"lowestBid": 1, "noTrumpLead": "bidder"}, "human": null, "line": "4 - - - D together yes play AD JD QD JH AH 10H 9H QH JS KS 9S 10C AS 10S AC", "seat": 2, "best": "KD"},
  {"name": "found 11", "proof": "enumerated", "deal": "KH KD AD 9C JC AC / JS 10H QH 9D 10D QC / 10S KS AS 9H AH QD / 9S QS JH JD 10C KC", "dealer": 0, "scores": [0, 0], "settings": {"lowestBid": 3, "noTrumpLead": "bidder"}, "human": null, "line": "- 4 - 5 C card KH AS JC QC 10C AC JS KC 10H JH 9C AS 9D", "seat": 3, "best": "9S"},
  {"name": "found 12", "proof": "enumerated", "deal": "JS QS 10H QD 9C 10C / 9S JH KH JD KD KC / 10S AS 9H AH 9D 10D / KS QH AD JC QC AC", "dealer": 0, "scores": [0, 0], "settings": {"lowestBid": 1, "noTrumpLead": "left"}, "human": null, "line": "3 - 4 - C together JC 9C KC 9H AC JS 9S 9D QS JH 10S KS", "seat": 3, "best": "QC"},
  {"name": "found 13", "proof": "enumerated", "deal": "KS 9H 9D 10D AD KC / JH KH AH JD QD JC / 9S 10S QS AS 10C AC / JS 10H QH KD 9C QC", "dealer": 1, "scores": [0, 0], "settings": {"lowestBid": 1, "noTrumpLead": "bidder"}, "human": null, "line": "4 - - 5 H card QD QH maybe play JH 9S 9H JD 10S 9D JC AC KC AS KS QH AH 10C", "seat": 0, "best": "10D"},
  {"name": "found 14", "proof": "enumerated", "deal": "QS AS KH 10D QD KC / 10S 10H 9D AD 10C AC / JS KS JH QH 9C JC / 9S 9H AH JD KD QC", "dealer": 1, "scores": [0, 0], "settings": {"lowestBid": 3, "noTrumpLead": "left"}, "human": null, "line": "3 - - - S together maybe play JS 9S QS 10S JC 9H AS 9D QH AH KH 10H JD QD AD", "seat": 2, "best": "KS"},
  {"name": "found 15", "proof": "enumerated", "deal": "QS 9H KH KD JC KC / 9S KS AS AH 9C AC / 9D 10D JD AD 10C QC / 10S JS 10H JH QH QD", "dealer": 1, "scores": [0, 0], "settings": {"lowestBid": 3, "noTrumpLead": "bidder"}, "human": null, "line": "4 - - 5 S card 9C JS maybe play JS 9D QS AS 10D JC 9H AH 10C", "seat": 1, "best": "KS"},
  {"name": "found 16", "proof": "enumerated", "deal": "9S KS 10D KD JC KC / QS QH KH JD QD QC / JS AS JH AH 9D AD / 10S 9H 10H 9C 10C AC", "dealer": 3, "scores": [0, 0], "settings": {"lowestBid": 1, "noTrumpLead": "left"}, "human": null, "line": "3 - 5 - D card JS KD maybe play JH 9H JD QH AH 10H AD 9C QD KD 10S QS AS", "seat": 3, "best": "10C"},
  {"name": "found 17", "proof": "enumerated", "deal": "JS QH 9D KD AD 9C / QS AS 10H KH JC KC / 10S 9H AH JD QC AC / 9S KS JH 10D QD 10C", "dealer": 1, "scores": [0, 0], "settings": {"lowestBid": 1, "noTrumpLead": "bidder"}, "human": null, "line": "4 - - - H together yes play JD JH QH 10H 9S JS QS 10S AS 9H KS 9D AH 10D 9C KH", "seat": 2, "best": "AC"},
  {"name": "found 18", "proof": "enumerated", "deal": "JS 10H KD 10C QC KC / KS AS JH AH QD JC / QS QH 10D JD 9C AC / 9S 10S 9H KH 9D AD", "dealer": 2, "scores": [0, 0], "settings": {"lowestBid": 3, "noTrumpLead": "left"}, "human": null, "line": "- 3 4 - S together maybe play JC QS 9S JS 10C KS 9C 9H AS 10D 10S 10H", "seat": 1, "best": "AH"},
  {"name": "found 19", "proof": "enumerated", "deal": "QS QH KH AH JC KC / 9S KS 10H 9D KD AC / JS AS JD AD 9C 10C / 10S 9H JH 10D QD QC", "dealer": 1, "scores": [0, 0], "settings": {"lowestBid": 3, "noTrumpLead": "bidder"}, "human": null, "line": "5 - - - C card JD JC JC QC AC JS 9H 9S AS 10S KS AD 10D", "seat": 1, "best": "9D"},
  {"name": "found 20", "proof": "enumerated", "deal": "JS 9H AH 9C KC AC / KS AS JH 10D KD JC / 10S QS 9D JD AD 10C / 9S 10H QH KH QD QC", "dealer": 3, "scores": [0, 0], "settings": {"lowestBid": 3, "noTrumpLead": "left"}, "human": null, "line": "5 - - - C card 9H 10C JS JC QC AS 9S 9C AH JH 10H AC 10D QH KC", "seat": 1, "best": "KS"},
  {"name": "found 21", "proof": "enumerated", "deal": "KS JH KH JD QD KD / 10S QS AS 9H 10D 9C / 9S JS QH AH JC KC / 10H 9D AD 10C QC AC", "dealer": 0, "scores": [0, 0], "settings": {"lowestBid": 3, "noTrumpLead": "bidder"}, "human": null, "line": "3 4 - - S together maybe play JS 9D KS 10S JC 10H JH QS 9S 10C JD AS 9H QH", "seat": 3, "best": "QC"},
  {"name": "found 22", "proof": "enumerated", "deal": "JS KS 9H KD QC AC / 10H 9D 10D JD AD 10C / AS KH AH QD 9C JC / 9S 10S QS JH QH KC", "dealer": 3, "scores": [0, 0], "settings": {"lowestBid": 1, "noTrumpLead": "left"}, "human": null, "line": "3 4 - - D together maybe play JD QD JH KD 10H KH QH 9H AS 9S JS 9D 10C JC KC", "seat": 0, "best": "AC"},
  {"name": "found 23", "proof": "enumerated", "deal": "10H QH JD 9C QC KC / 9S AS 9H AH 10D AC / 10S JS KS KH 9D 10C / QS JH QD KD AD JC", "dealer": 3, "scores": [0, 0], "settings": {"lowestBid": 1, "noTrumpLead": "bidder"}, "human": null, "line": "3 4 - - N together maybe play AS 10S QS 9C AH KH JH 10H AC 10C JC QC 9S JS QD JD", "seat": 2, "best": "KS"},
  {"name": "found 24", "proof": "enumerated", "deal": "QS JH 10D QD 10C QC / JS 10H AH 9C JC KC / 10S AS KH 9D AD AC / 9S KS 9H QH JD KD", "dealer": 1, "scores": [0, 0], "settings": {"lowestBid": 3, "noTrumpLead": "left"}, "human": null, "line": "4 - - 5 C card 10H KS JC AC 10C JS 9D QC AH KH JH KS", "seat": 2, "best": "AS"}
]
```

- [ ] **Step 2: Write the failing tests**

```ts
// eval/gates/forced.test.ts
import { describe, expect, it } from 'vitest';
import { COUNTS } from '../seeds.ts';
import { loadForced, picked, proved } from './forced.ts';

describe('right when the answer is forced (7.5 gate 9)', () => {
  const positions = loadForced();

  it('keeps at least 20 positions, the three named ones among them', () => {
    expect(positions.length).toBeGreaterThanOrEqual(COUNTS.forcedMinimum);
    expect(positions.slice(0, 3).map((p) => p.name)).toEqual(['a hand that cannot fail a big pepper', 'the trick that sets a pepper', 'a let-go that would end the game']);
  });

  it.each(positions)('proves the best action again: $name', (p) => {
    expect(proved(p)).toBe(true);
  });

  it.each(positions)('picks the best action: $name', (p) => {
    expect(picked(p)).toBe(true);
  });
});
```

```ts
// eval/gates/timing.test.ts
import { describe, expect, it } from 'vitest';
import type { Phase } from '../../src/engine/index.ts';
import { MAX_MS, P95_MS, QUOTAS, judge, runTiming, timingPositions } from './timing.ts';

describe('quick (7.5 gate 8)', () => {
  const positions = timingPositions();
  const fast = new Array<number>(19).fill(100);

  it('times a fixed set of 400 positions that covers every kind of decision, each with more than one legal option', () => {
    const kinds: Phase[] = ['bidding', 'trump', 'partner', 'discard', 'handover', 'opinion', 'decision', 'play'];
    expect(Object.keys(QUOTAS).sort()).toEqual([...kinds].sort());
    expect(positions).toHaveLength(400);
    for (const kind of kinds) expect(positions.filter((p) => p.view.phase === kind)).toHaveLength(QUOTAS[kind]!);
    expect(positions.every((p) => p.view.legal.length > 1)).toBe(true);
    expect(timingPositions()).toEqual(positions);
  });

  it('passes when 95% of the decisions finish within 300 milliseconds and none takes more than 1 second', () => {
    expect([P95_MS, MAX_MS]).toEqual([300, 1000]);
    expect(judge([...fast, 900], 0, 0)).toEqual({ positions: 20, p95: 100, max: 900, capped: 0, errors: 0, passed: true });
    expect(judge([900, ...fast.slice(1), 301, 301], 0, 0)).toMatchObject({ positions: 21, p95: 301, passed: false });
    expect(judge([...fast, 1001], 0, 0)).toMatchObject({ p95: 100, max: 1001, passed: false });
    expect(judge([...new Array<number>(19).fill(300), 1000], 0, 0).passed).toBe(true); // the bars themselves pass
  });

  it('fails on a decision that was capped or fell back after an error', () => {
    expect([judge(fast, 1, 0).passed, judge(fast, 0, 1).passed, judge(fast, 0, 0).passed]).toEqual([false, false, true]);
  });

  it('times each decision on its own, after a warm-up that is not timed', { timeout: 60_000 }, () => {
    let at = 0;
    const clock = () => (at += 7); // every reading is 7 ms after the last, so every decision appears to take 7 ms
    const some = positions.filter((_, i) => i % 50 === 0);
    expect(runTiming(some, clock)).toEqual({ positions: 8, p95: 7, max: 7, capped: 0, errors: 0, passed: true });
    expect(at).toBe(7 * 2 * 8);
  });
});
```

- [ ] **Step 3: Run the tests to see them fail**

Run: `npx vitest run eval/gates/forced.test.ts eval/gates/timing.test.ts`
Expected: FAIL: `./forced.ts` and `./timing.ts` do not exist.

- [ ] **Step 4: Implement `eval/gates/forced.ts`**

`loadForced` reads the JSON file beside it (`new URL('../positions/forced.json', import.meta.url)`). `picked` asks the harness's `simulation()` player (Task 9) with `decisionSeed` and compares its action, as JSON, with `actionOf(g, p.best)`. `proved` first checks that `p.seat` is the seat to act, then by kind of proof:

- **`enumerated`,** a card to play. `layouts(view)` places every unseen card of `knowledgeOf(view)` in every seat that still needs a card and is allowed it, or in the pile while it has room, and lists every complete arrangement. On each layout, set the solver up with the bidder's team counting, call `afterEach` for the legal cards, and turn each result into a value with `valueTable`, exactly as the simulation player does. `provenCard` returns the card that is at least as good as every other legal card on every layout and better than each of them on at least a fifth of the layouts. The fifth is there so that 80 dealt hands cannot miss the difference. The position is proved when that card is `best`.
- **`sure-tricks`.** The bid is 7 and the hand is the six highest trumps of one suit (`TABLES[t].order[t].slice(0, 6)`): the bidder leads, and every lead is the highest card left.
- **`game-ending`.** The action is to play; letting go, applied through the engine, ends the game with the bidding side as `winner`; and on the cards as dealt the search says the bid is set (`best` for the bidding side is below `tricksPromised(bid)`). Letting go loses the game for certain, playing can do no worse than lose it, and on these cards it does better.

- [ ] **Step 5: Implement `eval/gates/timing.ts`**

- `timingPositions`: version 1 plays itself through the games `gateSeed('timing', j)` for j = 0, 1, 2 and so on, with settings `COMBOS[j % 4]` and no human. A decision with more than one legal action becomes a position (its view and its `decisionSeed`) while its kind still has room in `QUOTAS` and the game has given fewer than 2 positions of that kind, or 6 for a card to play. Stop when all 400 are found.
- `judge`: sort the times; `p95` is the entry at index `ceil(n * 0.95) - 1`, `max` the last. It passes when `p95 <= P95_MS`, `max <= MAX_MS`, and nothing was capped or fell back.
- `runTiming`: decide the first `WARM_UP` positions without timing them, then time every position once, one after the other, with `decide(view, seed)` from `src/bots/index.ts`: the player that ships, on the real clock. `now` defaults to `performance.now`.

- [ ] **Step 6: Run the tests to see them pass**

Run: `npx vitest run eval/gates/forced.test.ts eval/gates/timing.test.ts`
Expected: PASS, 59 tests in 2 files.

- [ ] **Step 7: Commit**

```bash
git add eval/gates/forced.ts eval/positions/forced.json eval/gates/timing.ts eval/gates/forced.test.ts eval/gates/timing.test.ts
git commit -m "Add gates 8 and 9: timing, and positions with a forced answer"
```

---

### Task 12: The long gates as a list of independent items

**Files:**
- Create: `eval/gates/long.ts`, `eval/pool.ts`, `eval/worker.ts`
- Test: `eval/gates/long.test.ts`, `eval/legal300.slow.test.ts`

**Interfaces:**
- Consumes: `playFrom`, `GameRecord`, the players, `gateSeed`, `tuningSeed`, `COUNTS`, `SMALL` (Task 9); `COMBOS` (Task 10); `bestTrump`, `bidForCount`, `bidWinsGame`, `maskOf`; from the engine `newGame`, `gameFromDeal`, `gameFromScores`, `dealHands`, `rngFromSeed`, `nextBelow`, `tricksPromised`, `DEFAULT_SETTINGS`; `Worker`, `parentPort` and `workerData` from `node:worker_threads`.
- Produces:
  - from `eval/gates/long.ts`:

```ts
/** The kinds of long work, in the order the report lists them. */
export const KINDS = ['legal', 'strength', 'sameBidding', 'random', 'selfPlay', 'extraPartner', 'extraAlone', 'extraLittle', 'extraBig', 'wild', 'oneOver'] as const;
export type Kind = (typeof KINDS)[number];
/** One unit of work: one hand, one game, or one seed played both ways. */
export interface Item {
  kind: Kind;
  index: number;
}
/** What the gates need to know about one finished hand. */
export interface HandSummary {
  bidder: Seat;
  bid: Bid;
  forced: boolean;
  trump: Trump;
  mode: Mode;
  letGo: boolean;
  /** Made, or let go. */
  success: boolean;
  /** The chance of success the bidder gave the contract it played (HandRecord.estimate). */
  estimate: number | null;
  /** Letting the bid go would have won the game for the bidding side, so the other team could not let it go (7.3, 7.4). */
  winsIfLetGo: boolean;
  opinion: Opinion | null;
  /** Whether the cards of the seat that gave the opinion took a trick. */
  tookTrick: boolean | null;
}
export interface ItemRecord extends Item {
  games: number;
  /** Games won by the side under test: the simulation team, or the scripted player's team for wild and oneOver. */
  wins: number;
  illegal: number;
  capped: number;
  errors: number;
  /** Filled for the kinds whose figures are about hands: selfPlay, the four extras, and wild. */
  hands: HandSummary[];
}
export interface RunOptions {
  tuning: Tuning;
  /** 'gate': the fixed lists of spec 7.5. 'tuning': the other family, for the tune command. */
  seeds: 'gate' | 'tuning';
  /** Stops every game after this many hands. Only the small versions set it. */
  maxHands?: number;
}
/** How many items of each kind a run has. */
export type Counts = Record<Kind, number>;
/** What version 1 would bid as first to speak on the strong hand, for each kind of extra hand (spec 7.5 gate 6). */
export const EXTRA_BIDS: Partial<Record<Kind, Bid[]>> = { extraPartner: [3, 4], extraAlone: [5], extraLittle: [6], extraBig: [6, 7] };
/** A deal in which one seat, drawn from the seed, holds a hand on which version 1 would bid one of `levels`; the rest at random. */
export function extraDeal(seed: string, levels: Bid[]): { hands: number[][]; dealer: Seat };
export function runItem(item: Item, options: RunOptions): ItemRecord;
/** Every kind in the order of KINDS, each with index 0 to its count less 1. */
export function itemsFor(counts: Counts): Item[];
/** In the order of KINDS, then by index, whatever order the records were made in. */
export function inOrder(records: ItemRecord[]): ItemRecord[];
```

  - from `eval/pool.ts`:
    - `runItems(items: Item[], options: RunOptions, threads: number, onDone?: (done: number) => void): Promise<ItemRecord[]>`: runs every item and returns the records `inOrder`. `threads` is the number of worker threads; 0 runs everything in the calling thread.
    - `shardOf(items: Item[], k: number, n: number): Item[]`: the k-th of n equal parts, k from 1: the items whose place in the list, divided by n, leaves k - 1.

An item depends on nothing but its kind, its index and the options. That is what lets a run be spread over threads, split into parts on other machines, and put together again with the same figures.

- [ ] **Step 1: Write the failing tests**

```ts
// eval/gates/long.test.ts
import { describe, expect, it } from 'vitest';
import { maskOf } from '../../src/bots/bits.ts';
import { bestTrump } from '../../src/bots/count.ts';
import { bidForCount } from '../../src/bots/ruleOfThumb.ts';
import { TUNING } from '../../src/bots/tuning.ts';
import { runItems, shardOf } from '../pool.ts';
import { COUNTS, SMALL, gateSeed } from '../seeds.ts';
import { EXTRA_BIDS, KINDS, extraDeal, inOrder, itemsFor, runItem, type Counts } from './long.ts';

const counts = (from: Partial<Counts>): Counts => Object.fromEntries(KINDS.map((k) => [k, from[k] ?? 0])) as Counts;
const SMALL_RUN = { tuning: TUNING, seeds: 'gate', maxHands: 2 } as const;

describe('the long gates, in small (7.5 gates 1, 4, 5, 6 and 7 and the reported figures)', () => {
  const items = itemsFor(counts(SMALL));
  const full = itemsFor(counts(COUNTS));

  it('lists the work of a full evaluation: 21,000 items, in the order of the kinds', () => {
    expect(full).toHaveLength(21_000);
    expect([full[0], full[9_999], full[10_000], full[20_999]]).toEqual([{ kind: 'legal', index: 0 }, { kind: 'legal', index: 9_999 }, { kind: 'strength', index: 0 }, { kind: 'oneOver', index: 299 }]);
    expect(items.map((i) => i.kind)).toEqual(['legal', 'legal', 'legal', 'legal', ...KINDS.slice(1)]);
  });

  it('plays every kind without an illegal action, a capped decision or an error, the same in one thread, in two, and in parts', { timeout: 300_000 }, async () => {
    const records = await runItems(items, SMALL_RUN, 0);
    expect(records.map((r) => [r.kind, r.index])).toEqual(items.map((i) => [i.kind, i.index]));
    for (const r of records) {
      expect([r.kind, r.illegal, r.capped, r.errors]).toEqual([r.kind, 0, 0, 0]);
      expect(r.games).toBe(r.kind === 'strength' || r.kind === 'sameBidding' ? 2 : 1);
      expect(r.hands.length > 0).toBe(r.kind === 'selfPlay' || r.kind.startsWith('extra') || r.kind === 'wild');
    }
    for (const h of records.find((r) => r.kind === 'selfPlay')!.hands) {
      expect(h.estimate).toBeGreaterThanOrEqual(0);
      expect(h.estimate).toBeLessThanOrEqual(1);
      expect(h.opinion === null).toBe(h.trump === 3);
      expect(h.tookTrick === null).toBe(h.opinion === null);
    }
    expect(records.find((r) => r.kind === 'wild')!.hands.every((h) => h.bid === 7)).toBe(true);
    const some = items.filter((i) => i.kind === 'legal' || i.kind === 'extraBig');
    const expected = records.filter((r) => r.kind === 'legal' || r.kind === 'extraBig');
    expect(await runItems(some, SMALL_RUN, 2)).toEqual(expected);
    const parts = [await runItems(shardOf(some, 2, 2), SMALL_RUN, 0), await runItems(shardOf(some, 1, 2), SMALL_RUN, 0)];
    expect(inOrder(parts.flat())).toEqual(expected);
  });

  it('splits the work into equal parts that together are the whole, each with some of every kind', () => {
    const parts = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((k) => shardOf(full, k, 12));
    expect(parts.map((p) => p.length)).toEqual(new Array<number>(12).fill(1750));
    const blank = { games: 0, wins: 0, illegal: 0, capped: 0, errors: 0, hands: [] };
    expect(inOrder(parts.flat().map((i) => ({ ...i, ...blank }))).map(({ kind, index }) => ({ kind, index }))).toEqual(full);
    for (const part of parts) for (const kind of KINDS) expect(part.some((i) => i.kind === kind)).toBe(true);
  });

  it('deals an extra hand with one strong hand of the kind wanted, the same for the same seed (7.5 gate 6)', () => {
    for (const kind of ['extraPartner', 'extraAlone', 'extraLittle', 'extraBig'] as const) {
      const levels = EXTRA_BIDS[kind]!;
      for (let i = 0; i < 20; i++) {
        const deal = extraDeal(gateSeed(kind, i), levels);
        const calls = deal.hands.map((hand) => bidForCount(bestTrump(maskOf(hand), false).count2, null, 3, false));
        expect(calls.some((call) => call !== 'pass' && levels.includes(call))).toBe(true);
        expect(deal.hands.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, c) => c));
        expect(extraDeal(gateSeed(kind, i), levels)).toEqual(deal);
      }
    }
  });

  it('uses the other family of seeds for tuning', () => {
    const gate = runItem({ kind: 'extraBig', index: 0 }, { tuning: TUNING, seeds: 'gate' });
    const tuning = runItem({ kind: 'extraBig', index: 0 }, { tuning: TUNING, seeds: 'tuning' });
    expect([gate.games, tuning.games, tuning.illegal, tuning.errors]).toEqual([1, 1, 0, 0]);
    expect(tuning.hands).not.toEqual(gate.hands);
  });
});
```

The 300-hand run of spec section 10 is its own slow test, so that `npm run test:slow`, which plan 5 runs on every push, has a file to run:

```ts
// eval/legal300.slow.test.ts
import { expect, it } from 'vitest';
import { COMBOS } from './gates/search.ts';
import { playGame } from './playGame.ts';
import { simulation } from './players.ts';
import { gateSeed } from './seeds.ts';

it('the simulation players play 300 hands without an illegal action or an error (spec section 10)', () => {
  const sim = simulation();
  let hands = 0;
  for (let i = 0; i < 300; i++) {
    const r = playGame({ seed: gateSeed('legal300', i), settings: COMBOS[i % 4]!, human: i % 8 < 4 ? 0 : null, players: [sim, sim, sim, sim], maxHands: 1 });
    expect([i, r.illegal, r.errors]).toEqual([i, 0, 0]);
    hands += r.hands.length;
  }
  expect(hands).toBe(300);
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run eval/gates/long.test.ts`
Expected: FAIL: `../pool.ts` does not exist.

- [ ] **Step 3: Implement `eval/gates/long.ts`, `eval/pool.ts` and `eval/worker.ts`**

`runItem` plays one item. With `seeds: 'gate'` the seed is `gateSeed(kind, index)`, except that `sameBidding` uses the `strength` seed of the same index, so that both play the same deals. With `seeds: 'tuning'` it is `tuningSeed(index)` for every kind. `sim` is `simulation(options.tuning)`. A game is stopped after `maxHands` hands, or after 200 when `maxHands` is not given, and a game that was stopped is not won by anyone.

A game played from the start is `newGame({ seed, settings: DEFAULT_SETTINGS, human })`: the default settings, and the first dealer drawn by the engine from the seed (plan 1). `human` is null for `strength`, `sameBidding`, `random` and `selfPlay`, and seat 0 for `wild` and `oneOver`, whose scripted player in seat 0 stands in for a person. Every figure of Task 17 depends on these choices.

| Kind | What is played | `wins` counts | Hands kept |
|---|---|---|---|
| `legal` | One hand. From `rngFromSeed(seed)` draw, in order, team 0's score and team 1's score, each `SCORES[nextBelow(rng, 10)]` with `SCORES = [0, 0, 0, 12, 20, 25, 28, 29, -8, -40]`, then the dealer, `nextBelow(rng, 4)`. Start from `gameFromScores({ seed, settings: COMBOS[index % 4], human, scores, history: [], dealer, handNumber: 1 })`, where the human is seat 0 when `floor(index / 4)` is even and null otherwise. `sim` in every seat, `maxHands: 1` | nothing | no |
| `strength` | Two games from the start: `sim` in seats 0 and 2 against `rule`, then the same seed with `sim` in seats 1 and 3 | the simulation team's wins | no |
| `sameBidding` | The same two games with `hybrid(tuning)` in place of `sim` | the hybrid team's wins | no |
| `random` | One game from the start: `sim` as team `index % 2` against `random` | the simulation team's win | no |
| `selfPlay` | One game from the start, `sim` in every seat, `playOutLetGo` | nothing | yes |
| the four extras | One hand: `gameFromDeal` with the hands and dealer of `extraDeal(seed, EXTRA_BIDS[kind])`, the default settings, no human and the same seed; `sim` in every seat, `maxHands: 1`, `playOutLetGo` | nothing | yes |
| `wild` | One game from the start with the human in seat 0: `highestBid` there, `sim` in the other three | team 0's win | yes |
| `oneOver` | One game from the start with the human in seat 0: `oneOver(tuning)` there, `sim` in the other three | team 0's win | no |

Every record adds up the games played and the `illegal`, `capped` and `errors` of its games. A hand kept becomes a `HandSummary` from its `HandRecord`: the fields of the result, `success` as `letGo` or the bidding side's tricks reaching `tricksPromised(bid)`, the estimate, `winsIfLetGo` as `bidWinsGame` of the scores before the hand (`scoresAfter` less `points`), the opinion, and `tookTrick` from `opinionTookTrick`.

`extraDeal`: from `rngFromSeed(seed)` draw the dealer, then a seat, then call `dealHands(rng)` until `bidForCount(bestTrump(maskOf(hands[seat]), false).count2, null, 3, false)` is one of the levels.

`runItems` with `threads` above 0 starts that many `Worker`s (no more than there are items) on `new URL('./worker.ts', import.meta.url)` with `workerData: options`. Each worker is sent one item, and the next one each time it sends a record back. When every record is in, all workers are terminated, also after an error, and the records are returned `inOrder`. `eval/worker.ts` is four lines: on each message from `parentPort`, post back `runItem(item, workerData)`.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run eval/gates/long.test.ts`
Expected: PASS, 5 tests, in about ten seconds.

Run: `npm run test:slow`
Expected: PASS, 1 test in 1 file, in about two minutes on the machine named in Task 17. Until this task the command exits 1 with "No test files found", as plan 1 says: this is the first slow test.

- [ ] **Step 5: Commit**

```bash
git add eval/gates/long.ts eval/pool.ts eval/worker.ts eval/gates/long.test.ts eval/legal300.slow.test.ts
git commit -m "Add the long gates as independent items, worker threads and the 300-hand run"
```

---

### Task 13: The source hash

**Files:**
- Create: `scripts/source-hash.ts`
- Test: `eval/sourceHash.test.ts`

**Interfaces:**
- Consumes: `git` on the path; `node:child_process`, `node:crypto`, `node:fs`.
- Produces, from `scripts/source-hash.ts`: `SOURCE_PATHS = ['src/engine', 'src/bots']` and `sourceHash(cwd?: string): string`, 64 hex characters. Run as a program, `node scripts/source-hash.ts` prints the hash. Plan 5's deploy gate imports both names and compares `sourceHash()` with the `sourceHash` field of the committed report.

The hash must answer one question: are the engine and the computer players, as they are on disk now, the ones the committed report measured? So it reads the working files, not git's index and not the last commit; it sees a file git does not track yet; and it gives the same answer on Windows and Linux whatever the line endings on disk.

- [ ] **Step 1: Write the failing test**

The test builds a small repository in a temporary folder. It stages the files and then changes them on disk without staging again, which is exactly what plan 5 does to check its gate.

```ts
// eval/sourceHash.test.ts
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { SOURCE_PATHS, sourceHash } from '../scripts/source-hash.ts';

const dir = mkdtempSync(join(tmpdir(), 'pepper-hash-'));
const write = (file: string, text: string): void => {
  mkdirSync(join(dir, file, '..'), { recursive: true });
  writeFileSync(join(dir, file), text);
};
execFileSync('git', ['init', '-q'], { cwd: dir });
write('.gitattributes', '* text=auto eol=lf\n');
write('src/engine/a.ts', 'export const a = 1;\nexport const b = 2;\n');
write('src/bots/index.ts', 'export const c = 3;\n');
write('src/bots/b.test.ts', 'test 1\n');
write('src/app/c.ts', 'export const d = 4;\n');
write('evaluation/report.json', '{}\n');
execFileSync('git', ['add', '-A'], { cwd: dir, stdio: 'ignore' }); // staged: from here on git's index holds these contents
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('the source hash', () => {
  const first = sourceHash(dir);

  it('covers the engine and the computer players, and is 64 hex characters', () => {
    expect(SOURCE_PATHS).toEqual(['src/engine', 'src/bots']);
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(sourceHash(dir)).toBe(first);
  });

  it('is the same whether the files on disk end their lines the Windows way or the Linux way', () => {
    write('src/engine/a.ts', 'export const a = 1;\r\nexport const b = 2;\r\n');
    expect(sourceHash(dir)).toBe(first);
  });

  it('ignores tests, the report and everything outside the two folders', () => {
    write('src/bots/b.test.ts', 'test 2\n');
    write('src/bots/new.test.ts', 'test 3\n');
    write('src/app/c.ts', 'export const d = 5;\n');
    write('evaluation/report.json', '{"passed":true}\n');
    expect(sourceHash(dir)).toBe(first);
  });

  it('reads the files as they are on disk, not as they were staged: an edit that is not staged changes it', () => {
    write('src/bots/index.ts', 'export const c = 3;\n// temporary\n');
    expect(sourceHash(dir)).not.toBe(first);
    write('src/bots/index.ts', 'export const c = 3;\n');
    expect(sourceHash(dir)).toBe(first);
  });

  it('sees a new file that git does not track yet, and a tracked file deleted from disk', () => {
    write('src/bots/extra.ts', 'export const e = 5;\n');
    expect(sourceHash(dir)).not.toBe(first);
    rmSync(join(dir, 'src/bots/extra.ts'));
    expect(sourceHash(dir)).toBe(first);
    rmSync(join(dir, 'src/engine/a.ts'));
    expect(sourceHash(dir)).not.toBe(first);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run eval/sourceHash.test.ts`
Expected: FAIL: `../scripts/source-hash.ts` does not exist.

- [ ] **Step 3: Write `scripts/source-hash.ts`**

Every detail here was needed to make the test pass on Windows, so take it as it is. `git ls-files --cached --others --exclude-standard` lists tracked and untracked files but not ignored ones. `git hash-object` reads each file from disk and gives the id git would store for it, after the line-ending rules of `.gitattributes`, so a checkout with Windows line endings hashes the same. The list is sorted by plain string comparison, not by locale.

```ts
// scripts/source-hash.ts
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The folders that decide what the computer players do. The evaluation report is never inside them. */
export const SOURCE_PATHS = ['src/engine', 'src/bots'];

/**
 * One hash for the sources a committed evaluation report must match. It reads the files as they are on disk now, staged or not,
 * tracked or not (ignored files apart), and hashes git's blob id of each, which git works out after normalising line endings,
 * so Windows and Linux agree. Files named *.test.ts are left out. `cwd` is the repository; tests pass another.
 */
export function sourceHash(cwd: string = process.cwd()): string {
  const git = (args: string[], input?: string): string => execFileSync('git', args, { cwd, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['pipe', 'pipe', 'inherit'] });
  const listed = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...SOURCE_PATHS]).split('\0');
  const files = [...new Set(listed)].filter((f) => f !== '' && !f.endsWith('.test.ts') && existsSync(join(cwd, f))).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (files.length === 0) throw new Error(`No source files under ${SOURCE_PATHS.join(', ')}`);
  const ids = git(['hash-object', '--stdin-paths'], files.join('\n') + '\n').trim().split('\n');
  if (ids.length !== files.length) throw new Error('git hash-object returned an unexpected number of ids');
  const hash = createHash('sha256');
  files.forEach((file, i) => hash.update(`${ids[i]}  ${file}\n`));
  return hash.digest('hex');
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(sourceHash());
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run eval/sourceHash.test.ts`
Expected: PASS, 5 tests.

Run: `node scripts/source-hash.ts`
Expected: one line of 64 hex characters. It changes whenever a file under `src/engine` or `src/bots` that is not a test changes, so it will differ from any hash printed in this plan.

- [ ] **Step 5: Commit**

```bash
git add scripts/source-hash.ts eval/sourceHash.test.ts
git commit -m "Add the hash of the engine and computer-player sources"
```

---

### Task 14: The report

**Files:**
- Create: `eval/report.ts`
- Test: `eval/report.test.ts`

**Interfaces:**
- Consumes: `KINDS`, `inOrder`, `HandSummary`, `ItemRecord`, `Kind` (Task 12); `checkFair`, `checkSearch`, `searchPosition` (Task 10); `loadForced`, `proved`, `picked`, `TimingResult` (Task 11); `COUNTS`; `Tuning`.
- Produces, from `eval/report.ts`:

```ts
/** The bars of spec 7.5. */
export const BARS = { strength: 0.55, random: 0.95, calibration: 0.1, yes: 0.8, no: 0.2, wild: 0.05 } as const;
export interface Share {
  of: number;
  count: number;
  /** count / of, or null when `of` is 0. */
  share: number | null;
}
export const GROUPS = ['partner', 'alone', 'little', 'big'] as const;
/** The levels at which a bidder may take a card: every bid but big pepper. */
export const LEVELS = [1, 2, 3, 4, 5, 6] as const;
export type Level = (typeof LEVELS)[number];
export type Group = (typeof GROUPS)[number];
export interface GroupFigure {
  bids: number;
  /** Extra hands looked at, and how many of their bids were added to the group. */
  dealt: number;
  added: number;
  estimate: number | null;
  succeeded: number | null;
  passed: boolean;
}
export interface QuickGates {
  fair: { passed: boolean; positions: number; different: number };
  search: { passed: boolean; positions: number; disagreements: number };
  forced: { passed: boolean; positions: number; unproved: number; wrong: number };
}
export interface Machine {
  platform: string;
  arch: string;
  cpu: string;
  threads: number;
  node: string;
}
export interface Report {
  sourceHash: string;
  passed: boolean;
  tuning: Tuning;
  machine: Machine;
  /** Over all the long gates: decisions cut short by the cap, decisions that fell back after an error, illegal actions. All must be 0. */
  faults: { capped: number; errors: number; illegal: number };
  gates: {
    legal: { passed: boolean; hands: number; illegal: number };
    fair: QuickGates['fair'];
    search: QuickGates['search'];
    strength: { passed: boolean } & Share;
    random: { passed: boolean } & Share;
    calibrated: { passed: boolean; groups: Record<Group, GroupFigure>; opinions: { yes: Share; maybe: Share; no: Share } };
    wild: { passed: boolean; games: number } & Share;
    /** null in a merged report: timing is measured apart, by the `timing` command. */
    quick: TimingResult | null;
    forced: QuickGates['forced'];
  };
  reported: {
    /** The bids on which the bidder took a card, of all bids in self-play; bigPepper: the bids of 7 beside them; byLevel: the same share at each level 1 to 6. */
    takesCard: Share & { bigPepper: number; byLevel: Record<Level, Share> };
    chosen3to5: Share;
    forced: Share;
    chosen3to5LetGo: Share;
    chosen3to5Clubs: Share;
    peppers: Share;
    letGo: Share;
    sameBidding: Share;
    oneOver: Share;
  };
}
/** Gates 2, 3 and 9, which take seconds and run in the calling thread. */
export function runQuick(): QuickGates;
export function groupOf(h: HandSummary): Group;
/** `expected` is how many items of each kind the run should have; a gate whose records fall short of it fails. */
export function buildReport(input: { records: ItemRecord[]; expected: Record<Kind, number>; quick: QuickGates; timing: TimingResult | null; sourceHash: string; tuning: Tuning; machine: Machine }): Report;
/** The part of a report that must come out the same on every machine and from any number of parts. */
export function repeatable(report: Report): unknown;
/** The report in plain words, for the owner. */
export function toMarkdown(report: Report): string;
```

Plan 5 reads three things, and their names are fixed here: `sourceHash` and `passed` at the top of `evaluation/report.json`, and, to show the owner, the share at `reported.takesCard.share`, which `evaluation/report.md` states in the sentence under the heading `## How often your partner takes a card`.

- [ ] **Step 1: Write the failing test**

`passing()` is a made-up set of records on which every gate passes. Each test changes one thing.

```ts
// eval/report.test.ts
import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/bots/tuning.ts';
import { KINDS, type Counts, type HandSummary, type ItemRecord, type Kind } from './gates/long.ts';
import type { TimingResult } from './gates/timing.ts';
import { buildReport, groupOf, repeatable, toMarkdown, type Machine, type QuickGates } from './report.ts';

const hand = (over: Partial<HandSummary> = {}): HandSummary => ({ bidder: 1, bid: 4, forced: false, trump: 0, mode: 'together', letGo: false, success: true, estimate: 0.9, winsIfLetGo: false, opinion: 'maybe', tookTrick: true, ...over });
const record = (kind: Kind, index: number, over: Partial<ItemRecord> = {}): ItemRecord => ({ kind, index, games: 1, wins: 0, illegal: 0, capped: 0, errors: 0, hands: [], ...over });
const many = <T>(n: number, make: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => make(i));
const QUICK: QuickGates = { fair: { passed: true, positions: 80, different: 0 }, search: { passed: true, positions: 1000, disagreements: 0 }, forced: { passed: true, positions: 27, unproved: 0, wrong: 0 } };
const TIMING: TimingResult = { positions: 400, p95: 120, max: 180, capped: 0, errors: 0, passed: true };
const MACHINE: Machine = { platform: 'linux', arch: 'x64', cpu: 'a test machine', threads: 4, node: 'v26.4.0' };
const NONE = Object.fromEntries(KINDS.map((k) => [k, 0])) as Counts;
const EXPECTED: Counts = { ...NONE, legal: 2, strength: 20, sameBidding: 2, random: 20, selfPlay: 1, extraBig: 500, wild: 1, oneOver: 2 };

/** A set of records on which every gate passes. Big pepper has 100 bids in self-play and takes the rest from extra hands. */
function passing(): ItemRecord[] {
  const selfPlay = [
    ...many(400, (i) => hand({ success: i < 330 })), // with partner: estimated 90%, succeeded 82.5%
    ...many(400, (i) => hand({ bid: 5, mode: 'card', estimate: 0.8, success: i < 300, opinion: 'yes', tookTrick: i < 360 })),
    ...many(400, (i) => hand({ bid: 6, mode: 'card', estimate: 0.85, success: i < 340, opinion: 'no', tookTrick: i < 40 })),
    ...many(100, () => hand({ bid: 7, mode: 'alone', estimate: 0.95 })),
    ...many(40, (i) => hand({ bid: 3, forced: true, estimate: 0.3, success: i < 10, trump: 3, opinion: null, tookTrick: null })),
    ...many(60, () => hand({ bid: 4, letGo: true, estimate: 0.9 })),
  ];
  const wild = [...many(100, (i) => hand({ bidder: 0, bid: 7, mode: 'alone', letGo: i < 5, estimate: null })), ...many(30, () => hand({ bidder: 0, bid: 7, mode: 'alone', trump: 3, estimate: null })), ...many(20, () => hand({ bidder: 0, bid: 7, mode: 'alone', winsIfLetGo: true, estimate: null })), ...many(50, () => hand({ letGo: true }))];
  return [
    record('legal', 0),
    record('legal', 1),
    ...many(20, (i) => record('strength', i, { games: 2, wins: i < 2 ? 2 : 1 })), // 22 of 40
    record('sameBidding', 0, { games: 2, wins: 1 }),
    record('sameBidding', 1, { games: 2, wins: 2 }),
    ...many(20, (i) => record('random', i, { wins: i < 19 ? 1 : 0 })), // 19 of 20
    record('selfPlay', 0, { hands: selfPlay }),
    ...many(500, (i) => record('extraBig', i, { hands: [hand(i % 5 === 0 ? { bid: 6, mode: 'card' } : { bid: 7, mode: 'alone', estimate: 0.95, success: i % 10 !== 1 })] })),
    record('wild', 0, { hands: wild }),
    record('oneOver', 0, { wins: 1 }),
    record('oneOver', 1),
  ];
}
const build = (records: ItemRecord[], timing: TimingResult | null = TIMING, machine = MACHINE, quick = QUICK) => buildReport({ records, expected: EXPECTED, quick, timing, sourceHash: 'abc', tuning: TUNING, machine });
const change = (kind: Kind, index: number, over: (r: ItemRecord) => Partial<ItemRecord>) => passing().map((r) => (r.kind === kind && r.index === index ? { ...r, ...over(r) } : r));

describe('the evaluation report (7.5)', () => {
  it('passes when every gate passes, and carries what plan 5 reads', () => {
    const r = build(passing());
    expect(r).toMatchObject({ sourceHash: 'abc', passed: true, tuning: TUNING, machine: MACHINE, faults: { capped: 0, errors: 0, illegal: 0 } });
    expect(Object.keys(r.gates)).toEqual(['legal', 'fair', 'search', 'strength', 'random', 'calibrated', 'wild', 'quick', 'forced']);
    expect(r.gates.legal).toEqual({ passed: true, hands: 2, illegal: 0 });
    expect(JSON.parse(JSON.stringify(r))).toEqual(r);
  });

  it('measures gate 4 and gate 5 against their bars: 55% and 95% (7.5 gates 4 and 5)', () => {
    expect(build(passing()).gates).toMatchObject({ strength: { passed: true, of: 40, count: 22, share: 0.55 }, random: { passed: true, of: 20, count: 19, share: 0.95 } });
    expect(build(change('strength', 0, () => ({ wins: 1 })))).toMatchObject({ passed: false, gates: { strength: { passed: false, count: 21 } } });
    expect(build(change('random', 0, () => ({ wins: 0 })))).toMatchObject({ passed: false, gates: { random: { passed: false, count: 18 } } });
  });

  it('groups bids by the final bid and how the hand was played, and holds each group to 10 points (7.5 gate 6)', () => {
    const hands = [hand(), hand({ bid: 3, forced: true }), hand({ bid: 5, mode: 'card' }), hand({ bid: 6, mode: 'together' }), hand({ bid: 6, mode: 'card' }), hand({ bid: 7, mode: 'alone' })];
    expect(hands.map(groupOf)).toEqual(['partner', 'partner', 'alone', 'little', 'little', 'big']);
    const g = build(passing()).gates.calibrated.groups;
    expect(g.partner).toMatchObject({ bids: 500, dealt: 0, added: 0, passed: true }); // 400 chosen, 40 forced, 60 let go
    expect(g.partner.estimate).toBeCloseTo((440 * 0.9 + 40 * 0.3 + 20 * 0.9) / 500, 9);
    expect(g.partner.succeeded).toBeCloseTo((330 + 10 + 60) / 500, 9);
    expect([g.alone.bids, g.alone.passed, g.little.bids, g.little.passed]).toEqual([400, true, 400, true]);
    const off = change('selfPlay', 0, (r) => ({ hands: r.hands.map((h) => (h.bid === 5 ? { ...h, estimate: 0.9 } : h)) })); // 90% against 75%
    expect(build(off).gates.calibrated).toMatchObject({ passed: false, groups: { alone: { passed: false }, partner: { passed: true } } });
  });

  it('fills a rare group from the extra hands, in order, only until it holds 400 bids (7.5 gate 6)', () => {
    const big = build(passing()).gates.calibrated.groups.big;
    expect(big).toMatchObject({ bids: 400, dealt: 375, added: 300, passed: true }); // every fifth extra hand ended as a little pepper
    expect(big.succeeded).toBeCloseTo((100 + 300 - 38) / 400, 9);
    const few = build(passing().filter((r) => r.kind !== 'extraBig' || r.index < 100));
    expect(few.gates.calibrated).toMatchObject({ passed: false, groups: { big: { bids: 180, dealt: 100, added: 80, passed: false } } });
  });

  it('holds opinions to their bars: yes takes a trick 80% of the time or more, no 20% or less (7.5 gate 6)', () => {
    const o = build(passing()).gates.calibrated.opinions;
    expect([o.yes, o.no]).toEqual([{ of: 400, count: 360, share: 0.9 }, { of: 400, count: 40, share: 0.1 }]);
    const wrong = change('selfPlay', 0, (r) => ({ hands: r.hands.map((h) => (h.opinion === 'no' ? { ...h, tookTrick: true } : h)) }));
    expect(build(wrong).gates.calibrated.passed).toBe(false);
  });

  it("counts the wild player's own bids that could be let go, not in clubs and not worth the game, and how many were (7.5 gate 7)", () => {
    expect(build(passing()).gates.wild).toEqual({ passed: true, games: 1, of: 100, count: 5, share: 0.05 });
    const fooled = change('wild', 0, (r) => ({ hands: r.hands.map((h, i) => (i === 5 ? { ...h, letGo: true } : h)) }));
    expect(build(fooled).gates.wild).toMatchObject({ passed: false, count: 6 });
  });

  it('takes the reported figures from the self-play games alone, never from the extra hands (7.5 "Reported")', () => {
    const r = build(passing()).reported;
    const none = { of: 0, count: 0, share: null };
    const byLevel = { 1: none, 2: none, 3: { of: 40, count: 0, share: 0 }, 4: { of: 460, count: 0, share: 0 }, 5: { of: 400, count: 400, share: 1 }, 6: { of: 400, count: 400, share: 1 } };
    expect(r.takesCard).toEqual({ of: 1400, count: 800, share: 800 / 1400, bigPepper: 100, byLevel });
    expect([r.chosen3to5, r.forced]).toEqual([{ of: 860, count: 690, share: 690 / 860 }, { of: 40, count: 10, share: 0.25 }]);
    expect([r.chosen3to5LetGo, r.chosen3to5Clubs]).toEqual([{ of: 860, count: 60, share: 60 / 860 }, { of: 0, count: 0, share: null }]);
    expect([r.peppers, r.letGo]).toEqual([{ of: 500, count: 440, share: 0.88 }, { of: 1360, count: 60, share: 60 / 1360 }]);
    expect([r.sameBidding, r.oneOver]).toEqual([{ of: 4, count: 3, share: 0.75 }, { of: 2, count: 1, share: 0.5 }]);
  });

  it('does not pass with a capped decision, an error, an illegal action, work missing, or a quick gate failed', () => {
    for (const fault of ['capped', 'errors', 'illegal'] as const) expect(build(change('oneOver', 0, () => ({ [fault]: 1 })))).toMatchObject({ passed: false, faults: { [fault]: 1 } });
    for (const kind of KINDS.filter((k) => EXPECTED[k] > 0)) {
      const records = passing();
      records.splice(records.findIndex((r) => r.kind === kind), 1);
      expect([kind, build(records).passed]).toEqual([kind, false]);
    }
    expect(build(passing(), { ...TIMING, max: 1200, passed: false }).passed).toBe(false);
    expect(build(passing(), TIMING, MACHINE, { ...QUICK, fair: { passed: false, positions: 80, different: 1 } }).passed).toBe(false);
  });

  it('gives the same report whatever order the records arrive in, so that any number of parts merge to the same figures', () => {
    const whole = passing();
    const parts = [1, 10, 11, 12, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((k) => whole.filter((_, i) => i % 12 === k - 1)); // twelve parts, as a folder lists their files
    expect(build(parts)).toEqual(build(whole));
    expect(build([...whole].reverse())).toEqual(build(whole));
  });

  it('compares everything except the machine and the timing when two reports are checked against each other', () => {
    const here = build(passing());
    const there = build(passing(), null, { ...MACHINE, cpu: 'another machine', threads: 64 });
    expect(there.passed).toBe(true); // a merged report has no timing; gate 8 is run apart
    expect(repeatable(there)).toEqual(repeatable(here));
    expect(repeatable(build(change('oneOver', 1, () => ({ wins: 1 }))))).not.toEqual(repeatable(here));
  });

  it('writes the report in plain words, with the share of bids on which the bidder takes a card first', () => {
    const text = toMarkdown(build(passing()));
    expect(text.indexOf('## How often your partner takes a card')).toBeGreaterThan(0);
    expect(text.indexOf('## How often your partner takes a card')).toBeLessThan(text.indexOf('## The nine gates'));
    expect(text).toContain('the bidder took a card and played alone on 800: **57.1%** of all bids');
    expect(text).toContain('By the level of the bid: 3, 0.0% of 40; 4, 0.0% of 460; 5, 100.0% of 400; little pepper, 100.0% of 400.');
    for (const gate of ['1. Legal', '2. Fair', '3. The search agrees with the engine', '4. Stronger than rule of thumb', '5. Far stronger than random', '6. Calibrated', '7. Not fooled by wild bidding', '8. Quick', '9. Right when the answer is forced']) expect(text).toContain(`| ${gate} |`);
    expect(text).toContain('every gate passed');
    expect(toMarkdown(build(passing().slice(1)))).toContain('NOT PASSED');
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run eval/report.test.ts`
Expected: FAIL: `./report.ts` does not exist.

- [ ] **Step 3: Implement `eval/report.ts`**

`runQuick` runs `checkFair(i)` for the 80 positions (`different` counts those where the view or the decision changed), `checkSearch(searchPosition(i))` for the 1,000 (`disagreements` counts those not `ok`), and `proved` and `picked` for every forced position. The forced gate passes with at least `COUNTS.forcedMinimum` positions, none unproved and none wrong.

`buildReport`:

- **Order first.** Put the records `inOrder` before anything else. Gate 6 takes extra hands one after the other until a group is full, so without this a merge of twelve parts would give other figures than one run.
- `faults` are the sums over every record. A kind is complete when it has exactly `expected[kind]` records.
- **Gate 1:** the games and the illegal actions of the `legal` records. **Gates 4 and 5:** wins over games of `strength` and of `random`, against `BARS.strength` and `BARS.random`. Each passes only when its kind is complete.
- **Gate 6, bids.** `groupOf`: bid 7 is `big`, bid 6 is `little`, any other bid played with a card is `alone`, the rest `partner`: the group of the contract that was played. Forced bids and hands let go are in their groups. The estimate of each hand is the chance the bidder gave that same contract at its last choice (Task 9), so a group compares like with like: a bidder who bid expecting to play with its partner and then took a card is judged on the chance it gave playing alone. A group starts with its hands from the `selfPlay` records. While it holds fewer than `COUNTS.groupMinimum` bids, the records of its extra kind (`extraPartner`, `extraAlone`, `extraLittle`, `extraBig`) are taken in order: each counts as `dealt`, and its hands that fall in the group are `added`. `estimate` is the mean of the estimates (null when the group is empty or an estimate is missing), `succeeded` the share with `success`. The group passes with at least `groupMinimum` bids and the two no more than `BARS.calibration` apart.
- **Gate 6, opinions.** Among the self-play hands with each opinion, the share whose `tookTrick` is true. It passes when "yes" is at least `BARS.yes` and "no" at most `BARS.no`. Gate 6 passes when `selfPlay` is complete and the four groups and the opinions pass.
- **Gate 7.** Spec 7.5 counts "the bids they are allowed to let go". This plan reads that as the bids the opponents may let go under the rules and under their own rule of 7.4: a bid in clubs must be played (5.8), and a bid that, let go, would win the game for the bidder is never let go (the spec's own note under gate 7). So: among the hands of the `wild` records whose bidder is seat 0, whose trump is not clubs and that are not `winsIfLetGo`, the share that were let go, against `BARS.wild`. `games` is the number of games played.
- **Reported,** from the self-play hands only: `takesCard` is the hands played with a card over all hands, `bigPepper` the number of bids of 7, and `byLevel` the same share among the hands of each level 1 to 6. With "chosen" meaning a bid of 5 or lower that was not forced: `chosen3to5` is the share of them with `success`; `forced` the same for forced bids; `chosen3to5LetGo` the share of the chosen that were let go; `chosen3to5Clubs` the share with `success` among the chosen in clubs; `peppers` the same for bids of 6 and 7; `letGo` the share let go among all hands whose trump is not clubs. `sameBidding` and `oneOver` are wins over games of those kinds.
- **`passed`:** every gate passes, the three faults are 0 and every kind is complete. Gate 8 counts when `timing` is given and is left out when it is null.

`repeatable(report)` is `{ sourceHash, tuning, faults, gates: { ...gates, quick: null }, reported }`: all but `passed`, the machine and the timing.

`toMarkdown` writes, in this order, with percentages to one decimal place and `none` for a share that is null:

1. `# Computer players: evaluation report`, then `Result: **every gate passed**.` or `Result: **NOT PASSED**.` with the source hash, the machine, and the three fault counts.
2. `## How often your partner takes a card`, with exactly this sentence, the figures filled in: "In 1400 hands of self-play, the bidder took a card and played alone on 800: **57.1%** of all bids. A further 100 bids were big pepper, which is always played alone. Each time the computer partner does either, the human sits the hand out." Then the line "By the level of the bid: 3, 0.0% of 40; 4, 0.0% of 460; ...", for each level that was bid, little pepper by that name.
3. `## The nine gates (spec 7.5)`: a table with the columns Gate, Bar, Measured, Result and one row for each gate, named as in the test, with `pass` or `FAIL`. With no timing, gate 8 reads "not measured in this report". Under it the two tables of gate 6: each group with its bids, how many came from how many extra hands, estimated, succeeded and result; and each opinion with times said, share that took a trick, and its bar.
4. `## Reported figures (not tuned toward a number)`: a row for each figure, with the range spec 7.5 expects beside it where there is one (60% to 90% for chosen bids of 3 to 5, at least 70% for peppers, fewer than half for the player that bids one level too high).
5. `## The numbers that shipped`: the tuning as a JSON block.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run eval/report.test.ts`
Expected: PASS, 11 tests, in a second or two.

- [ ] **Step 5: Commit**

```bash
git add eval/report.ts eval/report.test.ts
git commit -m "Add the evaluation report: the nine gates and the reported figures"
```

---

### Task 15: The command line

**Files:**
- Create: `eval/cli.ts`
- Test: `eval/cli.test.ts`
- Modify: `package.json` (one script)

**Interfaces:**
- Consumes: everything in `eval/`; `sourceHash` from `scripts/source-hash.ts`; `TUNING`; `availableParallelism` and `cpus` from `node:os`.
- Produces: the commands plan 5 runs, with exactly these names and files:

```
node eval/cli.ts all [--small]                           every gate and figure; writes evaluation/report.json and report.md
node eval/cli.ts shard <k> <n> --out <dir> [--small]     the k-th of n equal parts of the long gates; writes <dir>/shard-<k>-of-<n>.json
node eval/cli.ts merge <dir> --compare <file> [--small]  merges the parts in <dir> and compares the figures with a report made by all
node eval/cli.ts timing                                  gate 8 alone, on this machine
node eval/cli.ts tune [name=value ...]                   the current numbers, or a candidate, on tuning seeds
Options: --threads <n> (default: every core)
```

  and `npm run eval`, which is `node eval/cli.ts all`.
- Produces, from `eval/cli.ts`, for its test:

```ts
/** One part of a run, as `shard` writes it. */
export interface ShardFile {
  shard: number;
  of: number;
  small: boolean;
  sourceHash: string;
  tuning: Tuning;
  records: ItemRecord[];
}
/** Why `merge` refuses these parts, or null when they can be merged: every part of one run, made from these sources and numbers. */
export function partsProblem(parts: ShardFile[], hash: string, tuning: Tuning, small: boolean): string | null;
/** Do two reports give the same figures? Everything but `passed`, the machine and the timing must be equal. */
export function sameFigures(a: Report, b: Report): boolean;
/** The exit code of `merge`: 0 only when the merged report passed and, with a report to compare, the figures are the same and that report passed too. With `small`, "passed" means only that there were no faults. */
export function mergeCode(merged: Report, compared: Report | null, small: boolean): number;
/** Runs one command. Returns the exit code: 0 success, 1 failure or refusal, 2 a command or arguments not understood. */
export function main(argv: string[]): Promise<number>;
```

Plan 5 relies on `merge` refusing what it must refuse and failing when the figures differ, so those paths are tested here, through `main`, without starting a second process.

- [ ] **Step 1: Write the failing test**

The test silences the console. Its third test runs the quick gates once, because `merge` does, and takes about five seconds.

```ts
// eval/cli.test.ts
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { sourceHash } from '../scripts/source-hash.ts';
import { TUNING } from '../src/bots/tuning.ts';
import { main, mergeCode, partsProblem, type ShardFile } from './cli.ts';
import { KINDS, type Counts } from './gates/long.ts';
import { buildReport, type Report } from './report.ts';

const dir = mkdtempSync(join(tmpdir(), 'pepper-cli-'));
const HASH = sourceHash();
const part = (over: Partial<ShardFile> = {}): ShardFile => ({
  shard: 1,
  of: 1,
  small: true,
  sourceHash: HASH,
  tuning: TUNING,
  records: [],
  ...over,
});
/** A new folder holding these parts, named as `shard` names them. */
const folder = (name: string, parts: ShardFile[]): string => {
  const at = join(dir, name);
  mkdirSync(at);
  for (const p of parts) writeFileSync(join(at, `shard-${p.shard}-of-${p.of}.json`), JSON.stringify(p));
  return at;
};
const NONE = Object.fromEntries(KINDS.map((k) => [k, 0])) as Counts;
const QUICK = {
  fair: { passed: true, positions: 80, different: 0 },
  search: { passed: true, positions: 1000, disagreements: 0 },
  forced: { passed: true, positions: 27, unproved: 0, wrong: 0 },
};
const MACHINE = { platform: 'linux', arch: 'x64', cpu: 'a test machine', threads: 4, node: 'v26.4.0' };
/** A report that passed, as `all` would write it. */
const GOOD: Report = {
  ...buildReport({
    records: [],
    expected: NONE,
    quick: QUICK,
    timing: null,
    sourceHash: HASH,
    tuning: TUNING,
    machine: MACHINE,
  }),
  passed: true,
};

beforeAll(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});
afterAll(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

describe('the command line that plan 5 runs', () => {
  it('shard makes its --out folder when it is missing, and writes its part there', async () => {
    const out = join(dir, 'fresh', 'eval-results');
    expect(existsSync(out)).toBe(false);
    expect(await main(['shard', '1', '14', '--out', out, '--small', '--threads', '0'])).toBe(0); // the first of the 14 small items: one hand
    const written = JSON.parse(readFileSync(join(out, 'shard-1-of-14.json'), 'utf8')) as ShardFile;
    expect([written.shard, written.of, written.small, written.sourceHash, written.records.map((r) => r.kind)]).toEqual([
      1,
      14,
      true,
      HASH,
      ['legal'],
    ]);
  });

  it('merge refuses, with exit code 1, when a part is missing, a part was made from other sources or numbers, or small and full parts are mixed', async () => {
    expect(await main(['merge', folder('missing', [part({ shard: 2, of: 2 })]), '--small'])).toBe(1);
    expect(await main(['merge', folder('sources', [part({ sourceHash: 'f'.repeat(64) })]), '--small'])).toBe(1);
    expect(
      await main([
        'merge',
        folder('numbers', [part({ tuning: { ...TUNING, dealsPlay: TUNING.dealsPlay + 1 } })]),
        '--small',
      ]),
    ).toBe(1);
    expect(await main(['merge', folder('mixed', [part({ small: false })]), '--small'])).toBe(1);
    expect(partsProblem([part({ shard: 2, of: 2 }), part({ shard: 1, of: 2 })], HASH, TUNING, true)).toBeNull();
    expect(partsProblem([part({ shard: 1, of: 2 }), part({ shard: 1, of: 2 })], HASH, TUNING, true)).not.toBeNull(); // the same part twice
  });

  it('merge exits 1 when its figures differ from the report it is compared with', { timeout: 60_000 }, async () => {
    const other = join(dir, 'other.json');
    writeFileSync(other, JSON.stringify({ ...GOOD, sourceHash: 'f'.repeat(64) }));
    const at = folder('compare', [part()]);
    expect(await main(['merge', at, '--small', '--compare', other])).toBe(1);
    expect([existsSync(join(at, 'report.json')), existsSync(join(at, 'report.md'))]).toEqual([true, true]);
  });

  it('merge exits 0 only when the merged report passed, the figures match, and the report compared with passed (with --small: no faults)', () => {
    expect([mergeCode(GOOD, GOOD, false), mergeCode(GOOD, null, false)]).toEqual([0, 0]);
    expect(mergeCode({ ...GOOD, passed: false }, GOOD, false)).toBe(1); // a gate failed in the merged report
    expect(mergeCode(GOOD, { ...GOOD, passed: false }, false)).toBe(1); // the committed report did not pass
    expect(
      mergeCode(
        GOOD,
        { ...GOOD, reported: { ...GOOD.reported, oneOver: { of: 300, count: 1, share: 1 / 300 } } },
        false,
      ),
    ).toBe(1);
    expect(mergeCode({ ...GOOD, passed: false }, { ...GOOD, passed: false }, true)).toBe(0);
    expect(mergeCode({ ...GOOD, faults: { capped: 0, errors: 1, illegal: 0 } }, null, true)).toBe(1);
  });

  it('answers a command or arguments it does not understand with the usage and exit code 2', async () => {
    expect(await main(['evaluate'])).toBe(2);
    expect(await main(['shard', '3', '2', '--out', join(dir, 'never')])).toBe(2);
    expect(await main(['merge'])).toBe(2);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run eval/cli.test.ts`
Expected: FAIL: `./cli.ts` does not exist.

- [ ] **Step 3: Write `eval/cli.ts`**

`main(argv)` runs one command and returns its exit code. The file ends by running it when it is the program, `if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main(process.argv.slice(2));`, so that output is never cut off and the test can import it without running anything. An unknown command, or arguments it does not understand, print the usage above to standard error and return 2.

- **`all`.** Run `itemsFor(COUNTS)` with `{ tuning: TUNING, seeds: 'gate' }` on the given number of threads, writing `\r<done> of <total> ` to standard error about a hundred times as it goes. Build the report from the records, `runQuick()`, `runTiming()`, `sourceHash()`, `TUNING` and the machine (`process.platform`, `process.arch`, the model of the first of `cpus()`, `availableParallelism()`, `process.version`). Write `evaluation/report.json` (`JSON.stringify(report, null, 2)` and a newline) and `evaluation/report.md`, print the markdown, and exit 0 only when `report.passed`. With `--small` the counts are `SMALL`, every game stops after 2 hands, the two files go to `eval-results/small/` instead, a line says that a small run judges nothing, and the exit code is 0 when the three faults are 0.
- **`shard`.** Run `shardOf(itemsFor(COUNTS), k, n)` the same way, make the `--out` folder if it is missing (`mkdirSync(out, { recursive: true })`), and write `<dir>/shard-<k>-of-<n>.json`: a `ShardFile`. Exit 0.
- **`merge`.** Read every `shard-<k>-of-<n>.json` in the folder. `partsProblem` checks, in this order, that all `n` parts of one `n` are there, each once ("Expected every part of n parts, found m"); that every part carries this checkout's `sourceHash()` ("A part was made from other sources than this checkout") and `TUNING` ("A part was made with other numbers than this checkout"); and that the parts are all small or all full, matching `--small` ("Small parts and full parts cannot be mixed"). On a problem, print it followed by `. Nothing was merged.` to standard error and exit 1 before running anything. Otherwise build the report from all their records, `runQuick()` run here, and `timing: null`, since gate 8 is the `timing` command's work (`buildReport` puts the records in order). Write `report.json` and `report.md` into the same folder, and print the markdown. With `--compare`, read that report and compare the two with `sameFigures`, which compares `repeatable` of each as JSON, printing `The figures match <file>.` or `The figures DIFFER from <file>. Compare it with <dir>/report.json.` The exit code is `mergeCode`: 0 only when the merged report passed, the figures match, and the report compared with says `passed: true`. With `--small` the two `passed` checks are replaced by "the three faults are 0".
- **`timing`.** `runTiming()`, one line of output, exit 0 when it passed.
- **`tune`.** The tuning is `withOverrides(TUNING, the arguments that contain '=')`. Run `itemsFor(TUNE)` with `{ tuning, seeds: 'tuning' }`, build a report with empty quick gates, no timing and `'tuning seeds'` as the source hash, and print it under a line that says it is not an evaluation. It writes no file and exits 0.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run eval/cli.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 5: Add the script to `package.json`**

In `"scripts"`, after `"check"`: `"eval": "node eval/cli.ts all"`.

- [ ] **Step 6: Run a small evaluation, whole and in parts**

Run: `node eval/cli.ts all --small`
Expected: the report is printed, with `Result: **NOT PASSED**` because a small run plays too little, then `A small run plays too little to judge the gates. It only shows that everything runs.` Exit code 0. It takes about twenty seconds on the machine named in Task 17, most of it gate 8 and the quick gates.

Run:

```bash
node eval/cli.ts shard 1 3 --small --out eval-results/three
node eval/cli.ts shard 2 3 --small --out eval-results/three
node eval/cli.ts shard 3 3 --small --out eval-results/three
node eval/cli.ts merge eval-results/three --small --compare eval-results/small/report.json
node eval/cli.ts shard 1 1 --small --out eval-results/one
node eval/cli.ts merge eval-results/one --small --compare eval-results/small/report.json
```

Expected: both merges end with `The figures match eval-results/small/report.json.` and exit code 0. One part and three parts give the same figures as the run in one piece. If they differ, something in an item depends on more than its kind, its index and the options: find it before going on, because plan 5 compares a twelve-part run on GitHub with the report committed in Task 17.

- [ ] **Step 7: Run gate 8 on its own**

Run: `node eval/cli.ts timing`
Expected: one line such as `Gate 8 on <processor>: 400 positions, 95% within 89 ms, slowest 141 ms, capped 0, errors 0: pass`, in about fifteen seconds. The two times depend on the machine.

- [ ] **Step 8: Run the whole check**

Run: `npm run format`, then `npm run check`
Expected: PASS, ending with `Test Files 32 passed (32)` and `Tests 336 passed (336)`: the 95 tests of plan 1 and the 241 of this plan. The files of Step 6 do not disturb it, because `eval-results` is in `.gitignore`, which Prettier reads as well.

- [ ] **Step 9: Commit**

```bash
git add eval/cli.ts eval/cli.test.ts package.json
git commit -m "Add the evaluation command line: all, shard, merge, timing, tune"
```

---

### Task 16: Tuning

**Files:**
- Modify, only if a gate fails: `src/bots/tuning.ts`

**Interfaces:**
- Consumes: `node eval/cli.ts tune` (Task 15).
- Produces: nothing new. The numbers in `src/bots/tuning.ts` stay as Task 6 gave them unless this task changes them.

The numbers of Task 6 are tuned already. This is what was measured, tried and adopted, so that a change starts from what is known:

- Measured: `node eval/cli.ts tune shiftTogether=0.33 shiftCard=0 shiftAlone=-0.2`, the design's starting bias corrections (0.33 for a hand played with partner, none for taking a card, 0.2 the other way for big pepper), with every other number as Task 6 gives it. On tuning seeds every group of gate 6 came within 10 points (with partner 84.0% estimated against 82.4% succeeded, alone 90.4% against 90.8%, little pepper 88.5% against 85.3%, big pepper 96.1% against 93.8%), both opinions were inside their bars ("yes" took a trick 91.9% of the time, "no" 18.4%), and the simulation side won 76.9% of 800 games against version 1.
- Tried: nothing else. No gate failed, so rule 2 gave no lever to move.
- Adopted: the design's three corrections. The opinion thresholds 0.80 and 0.20 come from an earlier round, in which the design's 0.70 and 0.30 put the opinions outside their bars; the bid thresholds, the weights, the tie margin and the numbers of dealt hands are the design's start values, unchanged.
- The opinion is worked out with every other seat playing against the seat's own cards, its partner included. With the partner helping, nearly every hand "takes a trick" and the share says little.

The rules of tuning (spec 7.5 and section 14):

1. Tuning uses tuning seeds only. The gate seeds are an examination, not a tuning set. `tune` cannot use them.
2. Change one lever at a time, in this order: the bid thresholds; the three bias corrections; the opinion thresholds; the weight floor and the other weights; the tie margin; the numbers of dealt hands, and those only while gate 8 still passes with room to spare.
3. Adopt a change when it raises the share of games won against version 1 by 1.5 points or more, or brings a failing calibration group inside 10 points without costing more than 1 point of that share.
4. Never change anything to move a reported figure, and never change `count.ts` or `ruleOfThumb.ts` (Global Constraints).
5. After three full evaluations that fail, stop and report the numbers and the reports to the owner instead of going on.

- [ ] **Step 1: See the current numbers on tuning seeds**

Run: `node eval/cli.ts tune`
Expected: after about nine minutes on the machine named in Task 17, a line saying this is not an evaluation, then the report. Read three things in it: gate 4 (the simulation side won 76.9% of 800 games in the reference run), the four groups of gate 6, and the opinions. Gates 1, 5 and 7 show no games here, three groups of gate 6 say FAIL only because `tune` deals them fewer than 400 bids, and the result line says NOT PASSED: all of that is expected, because `tune` plays only part of the work. In a group, compare the two shares and ignore the result column.

- [ ] **Step 2: Only if Task 17 has failed a gate, try a candidate**

Run, for example: `node eval/cli.ts tune shiftTogether=0.4`
Compare its figures with those of Step 1 by rule 3. When a candidate is adopted, write it into `src/bots/tuning.ts`, run `npm run check`, and go to Task 17 again.

- [ ] **Step 3: Commit, only if a number changed**

```bash
git add src/bots/tuning.ts
git commit -m "Tune the simulation player on the tuning seeds"
```

---

### Task 17: The full evaluation and the committed report

**Files:**
- Create: `evaluation/report.json`, `evaluation/report.md` (written by the command)

**Interfaces:**
- Consumes: `npm run eval` (Task 15).
- Produces: the committed report plan 5's deploy gate reads: `sourceHash` equal to `sourceHash()` of the commit, and `passed: true`.

The reference run was made on an Intel Core i7-13700H (20 threads) under Windows with Node 26.4. Every time in this plan was measured there.

- [ ] **Step 1: Make sure nothing is left to change**

Run: `npm run check`, then `git status --short`
Expected: the check passes and nothing under `src/engine` or `src/bots` is modified or untracked. The report is only valid for the sources it was made from: any later change to those two folders, even a comment, changes the source hash and the evaluation must be run again.

- [ ] **Step 2: Run the full evaluation**

Run: `npm run eval`
Expected: about an hour. The reference run took 59 minutes on all 20 threads. It prints `<done> of 21000` as it goes, unevenly: the first 10,000 items are single hands and take about ten minutes, and the 2,000 after them are the games of gate 4 and take about half an hour. Use a machine that is doing nothing else, and do not interrupt it: there is no way to resume. It ends by printing the report, with `Result: **every gate passed**`, and exit code 0.

The reference run gave these figures. A build that follows this plan exactly plays the same games from the same seeds and should give the same ones; small differences mean a detail differs somewhere, which matters only if a gate fails.

| Gate | Reference run |
|---|---|
| 1. Legal | 0 illegal actions in 10,000 hands |
| 2. Fair | 0 differences in 80 positions |
| 3. The search agrees with the engine | 0 disagreements in 1,000 positions |
| 4. Stronger than rule of thumb | 3,134 of 4,000 games: 78.3% |
| 5. Far stronger than random | 200 of 200 games: 100.0% |
| 6. Bids of 3 to 5 with partner | 998 bids: estimated 84.2%, succeeded 79.0% |
| 6. Bids of 3 to 5 alone | 10,625 bids: estimated 90.3%, succeeded 91.0% |
| 6. Little pepper | 895 bids: estimated 89.5%, succeeded 88.8% |
| 6. Big pepper | 400 bids, 166 of them from 532 extra hands: estimated 96.2%, succeeded 95.8% |
| 6. Opinion "yes" | said 2,491 times, took a trick 90.2% |
| 6. Opinion "maybe" | said 3,706 times, took a trick 35.1% |
| 6. Opinion "no" | said 3,401 times, took a trick 19.0% |
| 7. Not fooled by wild bidding | 0 of 758 bids let go in 300 games: 0.0% |
| 8. Quick | 95% within 93 ms, slowest 143 ms, on the machine above |
| 9. Right when the answer is forced | 0 wrong and 0 unproved of 27 |

| Reported figure | Reference run |
|---|---|
| The bidder takes a card | 11,515 of 12,752: 90.3%, and 234 big peppers besides |
| The bidder takes a card, by level | 3: 81.9% of 1,417; 4: 89.4% of 5,795; 5: 97.1% of 4,411; little pepper: 99.4% of 895 |
| Chosen bids of 3 to 5: made or let go | 10,350 of 11,502: 90.0% |
| Forced dealer bids: made or let go | 120 of 132: 90.9% |
| Chosen bids of 3 to 5 that were let go | 81 of 11,502: 0.7% |
| Chosen bids of 3 to 5 in clubs: made | 2,577 of 2,852: 90.4% |
| Peppers: made or let go | 1,021 of 1,129: 90.4% |
| Bids let go, of those that may be let go | 81 of 9,598: 0.8% |
| Gate 4 with both teams bidding by the rule of thumb | 2,404 of 4,000: 60.1% |
| A player that always bids one level too high: games won | 67 of 300: 22.3% |

Three margins are thin, so look at them first in your own run: the opinion "no" (19.0% against a bar of 20%), the group of bids with partner (5.3 points apart, of 10 allowed), and gate 8 on a slower machine than this one. One reported figure is at the edge of what the spec expected: chosen bids of 3 to 5 succeed 90.0% of the time (89.98%), at the very top of the 60% to 90% of spec 7.5. The bidder takes a card on 90.3% of its bids, from 81.9% of its bids of 3 to 99.4% of its little peppers; spec section 12 records this (the human sits out roughly one hand in four or five, because each seat's partner wins the bidding on about a quarter of the hands), and the owner has accepted it. Reported figures are never tuned (Global Constraints): both go to the owner as they are.

- [ ] **Step 3: Read the report before trusting it**

Open `evaluation/report.md` and check, in this order: the three fault counts are 0; each of the nine gates says `pass`; each group of gate 6 holds at least 400 bids; and the reported figures are of the same order as the reference run. Two figures need a human eye and are not to be tuned: the share under "How often your partner takes a card", which plan 5 shows to the owner, and the share of chosen bids of 3 to 5 that are made or let go, which spec 7.5 expects between 60% and 90%.

If a gate failed, do not commit the report. Go back to Task 16, and remember rule 5 there.

- [ ] **Step 4: Commit the report**

```bash
git add evaluation/report.json evaluation/report.md
git commit -m "Add the evaluation report of the computer players"
```

- [ ] **Step 5: Check that the committed report matches the sources**

Run: `node scripts/source-hash.ts`
Expected: the same 64 characters as `sourceHash` in `evaluation/report.json`.

Run: `npm run check`, then `git status --short`
Expected: the check passes and nothing is left to commit. Plan 2 is finished: `src/bots/index.ts` exports `decide` for plan 3, and plan 5 can run the commands of Task 15.

