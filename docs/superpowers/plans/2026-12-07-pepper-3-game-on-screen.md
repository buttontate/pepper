# Pepper Game On Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A complete, playable game of Pepper in the browser: one person against three computer players, saved after every change, on every screen of the design, proved by browser tests that play a whole game, check the layout at seven sizes and scan for accessibility problems.

**Architecture:** One controller object, with no React in it, owns the game. It applies the human's actions through the rules engine, asks the computer players (in a Web Worker, a script the browser runs off the main thread) when it is their turn, paces the game and saves after every change. The screen is React components that read one unchanging snapshot from the controller through `useSyncExternalStore` and send commands back; every sentence they show is produced by pure functions in one file, so the wording is tested without a screen.

**Tech Stack:** React 19, TypeScript 6.0, Vite 8, Vitest 5 with jsdom and Testing Library (all from plan 1), `@playwright/test` 1.65.2 and `@axe-core/playwright` 4.14.1 (added here, exact versions, development only).

**Spec:** `docs/superpowers/specs/2026-12-07-pepper-web-app-design.md`. This plan implements section 6 (what the player sees), the controller and screen rows of 8.1, 8.2, the saving and loading of 9.4 (not the persistent-storage request), 9.5, and 11.1 items 3, 5 (all but the offline part), 8 and 10.

**Plan 3 of 5.** Plans 1 and 2 must be finished: `npm run check` passes, and `src/bots/index.ts` exports `decide` and `ruleOfThumb`. Plan 4 adds the home-screen note, offline play and updates through the seams this plan leaves: the `homeNotes` prop of `App`, and three optional entries of `ControllerDeps`. `atSafePoint(where)` is called with `'home'` each time Home is shown and with `'deal'` before each next hand is dealt, and is waited for in both places. `onGameStarted` is called when a game starts or is picked up. `switchedAt` tells the controller that this page load is the reload that switched to a new version. Task 5's Interfaces block gives all three exactly. Plans 4 and 5 add projects and spec files to this plan's `playwright.config.ts`, and plan 5 reuses `e2e/helpers.ts`.

## Global Constraints

- Git: the repository's local identity is already set to the owner's personal account, `buttontate`. Never change git configuration, never pass `--author`, never push, and never create a remote. Nothing is published by this plan.
- This plan adds no runtime dependency: React and React DOM only. No state library, no router, no UI kit, no CSS framework. The two development dependencies are named in Tech Stack.
- Everything under `src/` must run on Chrome 100 and Safari 15.4. It is type-checked against the ES2022 library: no `toSorted`, no `findLast`, no `Object.groupBy`, no top-level `await`, no regular-expression lookbehind. `structuredClone` is allowed.
- The human is always seat 0, the bottom seat. The seats are named `You`, `West`, `North` and `East` (written `North (partner)` at North's own seat). "Us" is seats 0 and 2; "Them" is seats 1 and 3.
- The screen never receives a `GameState`. It receives the human's `SeatView`, from `viewFor(state, 0)`, inside the controller's snapshot. The controller contains no rules, and the screen never decides what is legal: both read `view.legal` (spec 8.1).
- The engine's `continue` action is sent only by the controller (spec 8.2).
- Outside `src/engine/`, import the engine from `src/engine/index.ts` only; tests, and the prepared games in `src/app/states.ts`, may also import `src/engine/testkit.ts`. Import the computer players from `src/bots/index.ts` only. Nothing under `src/app/` imports React.
- Every `localStorage` key starts with `pepper:`. The saved game is `pepper:save`; the preferences are `pepper:prefs` (spec 8.2).
- Vite's `base` stays `'./'`. Nothing may rely on an absolute path, and the app makes no request outside its own folder (spec 9.6).
- Every sentence on screen comes from `src/app/words.ts` or `src/app/rules.ts`. Components hold no wording of their own. Wording is short and in sentence case (spec 6.6). Three characters are fixed: the minus sign is U+2212 (`−`), the dot between two figures is U+00B7 (`·`), and each suit symbol (U+2660, U+2665, U+2666, U+2663) is followed by U+FE0E so that a phone draws it as text, not as an emoji.
- Every tappable card and button is at least 44 by 44 CSS pixels and never covered. The table never scrolls (spec 6.2). Only two things may scroll, and only up and down: Home, and the body of a panel opened from the menu.
- Unit tests sit beside the code as `*.test.ts` (Node) and component tests as `*.test.tsx` (jsdom). Browser tests are `e2e/*.spec.ts`, run in Chromium only, against the production build, and open the app with `page.goto('./')`, never `'/'`. A test that pins a spec rule names it in its title, for example `(6.3 step 5)`.
- Start a preview server through its npm script (`npm run preview:folder`, `npm run preview:root`), never by typing its `vite` command: on Windows, Git Bash rewrites an argument that begins with a slash, such as `/pepper/`, into a file path.
- The test code in this plan is written for reading and its lines are long. Before every commit run `npm run format`, then `npm run typecheck` and `npm run lint`. Expect the formatter to re-wrap the long lines.

## Review Focus

Five things most likely to hurt a player that section 6 of the spec does not spell out. Each is pinned by a test in the task named.

1. **A double tap on a card, or a tap that lands while the finished trick is still on the table.** The second tap must do nothing: no second card, no error, no second save. Pinned in Task 5 (the double tap) and Task 6 (the tap while the trick is on the table).
2. **The app closed in the middle of a trick while a computer player was thinking.** Reopened, the hand must go on exactly as it would have, the computer players' later choices included. Pinned in Task 7 (controller) and Task 13 (a real reload).
3. **A computer player's answer that arrives after the human opened the menu, or after "New game".** It must be dropped, and the question asked again when the game goes on. Pinned in Task 7.
4. **A device that refuses storage** (private browsing, a full disk). The game must still play, and Home must say that games cannot be saved. Pinned in Task 5 (controller) and Task 14 (a real browser).
5. **The phone turned on its side during the discard step.** The declaration, which has not been sent yet, must keep its choices, and nothing may scroll or overlap in either position. Pinned in Task 15.

Also pinned, though not in the five: a save from another version and a corrupt save (Task 1), and scores of three digits and below zero in the score strip at 320 pixels wide (Task 15).

## File Structure

```
package.json            modify: two development dependencies; scripts preview:folder, preview:root, e2e
tsconfig.json           modify: add tsconfig.e2e.json to the references
tsconfig.e2e.json       type-checks e2e/ and playwright.config.ts
playwright.config.ts    two preview servers, projects folder and root
vite.config.ts          modify: define __APP_VERSION__ for the build
vitest.config.ts        modify: define __APP_VERSION__ for the tests
index.html              modify: viewport-fit=cover
.gitignore              modify: .pw-profile
scripts/
  make-example-save.ts  writes the example save of the save format in use
src/
  main.tsx              modify: build the controller, render App
  App.tsx, App.test.tsx delete (plan 1's placeholder)
  globals.d.ts          declares __APP_VERSION__
  app/                  no React in this folder
    storage.ts          saved games and preferences: load, validate, upgrade, save
    saves/v1.json       the example save of format 1, kept for ever
    words.ts            every sentence on screen, as pure functions
    rules.ts            the text of How to play
    bots.ts             the client of the bot worker, with the fallback of spec 7.4
    botWorker.ts        the worker itself: a few lines around decide
    controller.ts       the game controller
    browser.ts          the real browser behind the controller: storage, worker, timers, page address
    states.ts           prepared games for unit, component and browser tests
    controller.testkit.ts   a controller on fakes, for tests
  ui/
    App.tsx             which screen and which panel is open; pause, back gesture, announcer
    Home.tsx            Home
    Table.tsx           the table: score strip, seats, centre, trump line, hand, prompt
    Card.tsx            a card face, and the human's hand
    Panels.tsx          what the centre panel shows: bidding, declaration, hand-over, decision, result, game over
    draft.ts            the bidder's choices before they are sent
    Sheets.tsx          the menu and the panels over the table: This hand, Score sheet, How to play, Settings
    backStack.ts        history entries for the Android back gesture
    shell.css           the page shell, buttons, Home, sheets
    table.css           the table and the cards
    testkit.tsx         a fake controller for component tests
e2e/
  helpers.ts            open on a prepared save, watch for problems, the scripted human
  layout.ts             the three layout assertions
  game.spec.ts  steps.spec.ts  phone.spec.ts  layout.spec.ts  a11y.spec.ts
```

Tests sit beside the code they test and are named in each task.

---

### Task 1: Saved games and preferences

**Files:**
- Create: `src/app/states.ts`, `src/app/storage.ts`, `scripts/make-example-save.ts`, `src/app/saves/v1.json` (written by the script)
- Test: `src/app/storage.test.ts`

**Interfaces:**
- Consumes (plan 1): from `src/engine/index.ts`, `DEFAULT_SETTINGS`, `newGame`, `gameFromDeal`, `gameFromScores`, `gameWinner`, `legalActions`, `applyAction`, `viewFor` and the types `GameState`, `HandResult`, `Seat`, `Settings`, `Bid`; from `src/engine/testkit.ts`, `DEAL_A`, `LINE_4_2`, `CONTINUE`, `run`, `playCards`, `southBids` and the action builders.
- Produces, from `src/app/states.ts`: the prepared games below. Every later task's tests, the browser tests included, start from them.
- Produces, from `src/app/storage.ts`:
  - `type Speed = 'relaxed' | 'normal' | 'fast'`; `interface Prefs { settings: Settings; speed: Speed }`; `DEFAULT_PREFS: Prefs` (`DEFAULT_SETTINGS`, `'normal'`)
  - `interface KeyValue { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }`: the part of `localStorage` the app uses
  - `SAVE_KEY = 'pepper:save'`, `PREFS_KEY = 'pepper:prefs'`, `SAVE_VERSION = 1`
  - `NOTICE_DISCARDED = 'The saved game could not be read, so it was removed.'`
  - `NOTICE_REDEALT = 'That hand could not be carried over, so it was dealt again. The scores are unchanged.'`
  - `type LoadResult = { kind: 'none' } | { kind: 'ok'; game: GameState } | { kind: 'redealt'; game: GameState; notice: string } | { kind: 'discarded'; notice: string }`
  - `type Upgrade = (game: unknown) => unknown`; `UPGRADES: Record<number, Upgrade>`, empty for now. `UPGRADES[v]` turns the game of a version-v save into version v + 1.
  - `loadGame(kv: KeyValue, freshSeed: () => string, opts?: { version?: number; upgrades?: Record<number, Upgrade> }): LoadResult`. Never throws. `opts` exists for tests and defaults to `SAVE_VERSION` and `UPGRADES`.
  - `isPlayable(g: unknown): g is GameState`: the check of a whole saved game.
  - `saveGame(kv: KeyValue, game: GameState): void`: one `setItem` of `{ "v": 1, "game": <GameState> }`. Throws when the device refuses the write.
  - `clearGame(kv: KeyValue): void`: removes the save. Never throws.
  - `loadPrefs(kv: KeyValue): Prefs`: never throws; anything unreadable or malformed gives `DEFAULT_PREFS`. `savePrefs(kv: KeyValue, prefs: Prefs): void` writes `{ "v": 1, "settings": ..., "speed": ... }` and throws when refused.

- [ ] **Step 1: Write the prepared games**

```ts
// src/app/states.ts
// Prepared games for the unit, component and browser tests. All are built from Deal A of the engine's test kit:
// South (the human) holds JS JC AS KS AH 9D.
import { gameFromDeal, type Bid, type GameState, type Settings } from '../engine/index.ts';
import { CONTINUE, DEAL_A, LINE_4_2, bid, decide, discard, handover, opinion, partner, pass, play, playCards, run, southBids, trump } from '../engine/testkit.ts';

/** Deal A: South bid 4 in spades with partner along, West said maybe, East chose to play. South leads. */
export const southToLead = (scores?: [number, number]): GameState => run(southBids(4, 0, { scores }), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));
/** The same hand in the middle of trick 2: South led the 9 of diamonds, West played the ace, North is to play. */
export const midTrick = (scores?: [number, number]): GameState => playCards(southToLead(scores), 'JC 10S 9S 9C  9D AD');

/** Deal A with South first to speak. */
export const firstToSpeak = (settings?: Settings): GameState => gameFromDeal({ hands: DEAL_A, dealer: 3, settings });
/** Deal A with South dealing and three passes: South is the forced dealer. */
export const forcedDealer = (): GameState => run(gameFromDeal({ hands: DEAL_A, dealer: 0 }), pass(1), pass(2), pass(3));
/** Deal A after South bid (4 unless told otherwise) and the others passed: South must declare. */
export const southMustDeclare = (level: Bid = 4, settings?: Settings): GameState => run(firstToSpeak(settings), bid(0, level), pass(1), pass(2), pass(3));
/** Deal A with South dealing: West bid (4 unless told otherwise) in hearts with East along, North said maybe, South decides. */
export const southDecides = (level: Bid = 4, scores?: [number, number]): GameState =>
  run(gameFromDeal({ hands: DEAL_A, dealer: 0, scores }), bid(1, level), pass(2), pass(3), pass(0), trump(1, 1), partner(1, 'together'), opinion(2, 'maybe'));
/** South chose to play; West led the king of hearts, North and East played, and South must follow with the ace. */
export const southMustFollow = (): GameState => run(southDecides(), decide(0, true), play(1, 'KH'), play(2, '9H'), play(3, '10D'));
/** Deal A with South dealing: North bid 3 in hearts and takes a card. South must hand one over. */
export const southHandsOver = (): GameState =>
  run(gameFromDeal({ hands: DEAL_A, dealer: 0 }), pass(1), bid(2, 3), pass(3), pass(0), trump(2, 1), partner(2, 'card'), discard(2, '9S'));
/** South handed over the 9 of diamonds and sits out. */
export const southSitsOut = (): GameState => run(southHandsOver(), handover(0, '9D'));
/** The hand of southToLead played out 4 tricks to 2 and scored: waiting for "Next hand". */
export const handScored = (scores?: [number, number]): GameState => run(playCards(southToLead(scores), LINE_4_2), CONTINUE);
/** South needed 4 at 27 and made it: the game is over, 31 to 7. */
export const gameWon = (): GameState => run(handScored([27, 5]), CONTINUE);
```

- [ ] **Step 2: Write the failing test**

```ts
// src/app/storage.test.ts
import { describe, expect, it } from 'vitest';
import { applyAction, legalActions, newGame, type GameState } from '../engine/index.ts';
import { CONTINUE, run } from '../engine/testkit.ts';
import v1 from './saves/v1.json';
import { handScored, midTrick } from './states.ts';
import { DEFAULT_PREFS, NOTICE_DISCARDED, NOTICE_REDEALT, PREFS_KEY, SAVE_KEY, loadGame, loadPrefs, saveGame, savePrefs, type KeyValue } from './storage.ts';

const FRESH = 'ffeeddccbbaa99887766554433221100';
const fresh = () => FRESH;

function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  let writes = 0;
  const kv: KeyValue = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void (writes++, map.set(k, v)), removeItem: (k) => void map.delete(k) };
  return { kv, map, writes: () => writes };
}
const holding = (save: unknown) => memory({ [SAVE_KEY]: typeof save === 'string' ? save : JSON.stringify(save) }).kv;
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const gameOf = (loaded: unknown) => (loaded as { game: GameState }).game;

describe('saving a game', () => {
  it('loads every state of whole games exactly as it was saved, under all four settings (11.1 item 3)', () => {
    let states = 0;
    let n = 0;
    for (const lowestBid of [1, 3] as const) {
      for (const noTrumpLead of ['left', 'bidder'] as const) {
        n += 1;
        const m = memory();
        let game = newGame({ seed: n.toString(16).padStart(32, '0'), settings: { lowestBid, noTrumpLead }, human: 0 });
        // The actions are picked by a small generator of its own, so the walk is the same on every run.
        let x = n * 7919;
        for (;;) {
          saveGame(m.kv, game);
          expect(loadGame(m.kv, fresh)).toEqual({ kind: 'ok', game });
          states += 1;
          const legal = legalActions(game);
          if (legal.length === 0) break;
          x = (x * 1103515245 + 12345) % 2147483648;
          game = applyAction(game, legal[x % legal.length]!);
        }
        expect(game.hand.phase).toBe('gameOver');
      }
    }
    expect(states).toBeGreaterThan(1000);
  });
  it('writes once, under pepper:save, with the format version (8.2, 9.4)', () => {
    const m = memory();
    expect(loadGame(m.kv, fresh)).toEqual({ kind: 'none' });
    saveGame(m.kv, midTrick());
    expect(m.writes()).toBe(1);
    expect([...m.map.keys()]).toEqual(['pepper:save']);
    expect(JSON.parse(m.map.get(SAVE_KEY)!)).toEqual({ v: 1, game: midTrick() });
  });
  it('loads a game saved in the middle of a trick exactly as it was (9.4, 11.1 item 3)', () => {
    const m = memory();
    saveGame(m.kv, midTrick());
    const loaded = loadGame(m.kv, fresh);
    expect(loaded).toEqual({ kind: 'ok', game: midTrick() });
    expect(legalActions(gameOf(loaded))).toEqual(legalActions(midTrick()));
  });
});

describe('saves from released versions (9.4, 11.1 item 3)', () => {
  it('loads the example save of version 1 and plays on from the middle of a trick', () => {
    const loaded = loadGame(holding(v1), fresh);
    expect(loaded.kind).toBe('ok');
    let game = gameOf(loaded);
    expect([game.hand.number, game.hand.phase, game.hand.mode, game.scores, game.history.length]).toEqual([2, 'play', 'card', [4, 2], 1]);
    while (game.hand.phase !== 'handEnd') game = applyAction(game, legalActions(game)[0]!);
    expect(game.history).toHaveLength(2);
  });
  it('runs the upgrade steps in order, oldest first', () => {
    const ran: number[] = [];
    const upgrades = { 1: (g: unknown) => (ran.push(1), g), 2: (g: unknown) => (ran.push(2), g) };
    const game = midTrick();
    expect(loadGame(holding({ v: 1, game }), fresh, { version: 3, upgrades })).toEqual({ kind: 'ok', game });
    expect(ran).toEqual([1, 2]);
    expect(loadGame(holding({ v: 2, game }), fresh, { version: 3, upgrades }).kind).toBe('ok');
    expect(ran).toEqual([1, 2, 2]);
    expect(loadGame(holding({ v: 2, game }), fresh).kind).toBe('ok'); // written by a newer version, and still readable
  });
  it('keeps the scores and deals the hand again when a step is missing or fails', () => {
    const failing = {
      1: () => {
        throw new Error('cannot carry this hand');
      },
    };
    for (const upgrades of [{}, failing]) {
      const loaded = loadGame(holding({ v: 1, game: midTrick([12, 9]) }), fresh, { version: 2, upgrades });
      expect(loaded).toMatchObject({ kind: 'redealt', notice: NOTICE_REDEALT, game: { scores: [12, 9], seed: FRESH } });
    }
  });
});

describe('a save that cannot be used as it is (9.4)', () => {
  it('discards a corrupt save and says so in one line', () => {
    const game = midTrick();
    const decided = clone(midTrick([31, 9])); // broken, and the scores already decide the game
    decided.hand.tricks = [];
    for (const bad of [
      '', 'not json', '[]', '{"v":1}', JSON.stringify({ v: 'one', game }), JSON.stringify({ v: 1, game: { ...game, scores: [1, 'x'] } }),
      JSON.stringify({ v: 1, game: { ...game, history: 'none' } }), JSON.stringify({ v: 1, game: decided }),
    ]) {
      expect(loadGame(holding(bad), fresh)).toEqual({ kind: 'discarded', notice: NOTICE_DISCARDED });
    }
    expect(NOTICE_DISCARDED).toBe('The saved game could not be read, so it was removed.');
  });
  it('deals an unusable hand again from a new seed, keeping scores, dealer, score sheet and settings', () => {
    const second = run(handScored(), CONTINUE, legalActions(run(handScored(), CONTINUE))[0]!); // hand 2 under way, South dealing
    const other = { lowestBid: 1, noTrumpLead: 'bidder' } as const;
    const lostCard = clone(second);
    lostCard.hand.hands[1]!.pop();
    const twoOfOne = clone(second);
    twoOfOne.hand.hands[1]![0] = twoOfOne.hand.hands[2]![0]!;
    const badPhase = { ...clone(second), hand: { ...clone(second.hand), phase: 'dancing' } };
    for (const bad of [lostCard, twoOfOne, badPhase]) {
      const loaded = loadGame(holding({ v: 1, game: { ...bad, settings: other } }), fresh);
      expect(loaded).toMatchObject({ kind: 'redealt', notice: NOTICE_REDEALT });
      const g = gameOf(loaded);
      expect([g.scores, g.history, g.settings, g.hand.settings, g.hand.number, g.hand.dealer, g.hand.phase]).toEqual([
        [4, 2], second.history, other, other, 2, 0, 'bidding',
      ]);
      expect([g.human, g.seed, second.seed === FRESH]).toEqual([0, FRESH, false]);
      expect(g.hand.hands.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, c) => c));
    }
    expect(NOTICE_REDEALT).toBe('That hand could not be carried over, so it was dealt again. The scores are unchanged.');
  });
  it('deals the same hand again when it was not yet scored, and the next one when it was', () => {
    const noTrick = clone(midTrick());
    noTrick.hand.tricks = [];
    expect(loadGame(holding({ v: 1, game: noTrick }), fresh)).toMatchObject({ kind: 'redealt', game: { scores: [0, 0], hand: { number: 1, dealer: 3 } } });
    const atResult = clone(handScored()); // hand 1 is on the score sheet; East dealt it
    atResult.hand.hands[0] = [0];
    const g = gameOf(loadGame(holding({ v: 1, game: atResult }), fresh));
    expect([g.scores, g.history.length, g.hand.number, g.hand.dealer]).toEqual([[4, 2], 1, 2, 0]);
  });
  it('treats storage that cannot be read as empty', () => {
    const kv: KeyValue = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {},
      removeItem: () => {},
    };
    expect(loadGame(kv, fresh)).toEqual({ kind: 'none' });
    expect(loadPrefs(kv)).toEqual(DEFAULT_PREFS);
  });
});

describe('preferences', () => {
  it("start as the owner's table plays, at normal speed, and are kept under pepper:prefs (5.12, 6.5, 8.2)", () => {
    const m = memory();
    expect(loadPrefs(m.kv)).toEqual({ settings: { lowestBid: 3, noTrumpLead: 'left' }, speed: 'normal' });
    const prefs = { settings: { lowestBid: 1, noTrumpLead: 'bidder' }, speed: 'fast' } as const;
    savePrefs(m.kv, prefs);
    expect(JSON.parse(m.map.get(PREFS_KEY)!)).toEqual({ v: 1, ...prefs });
    expect(loadPrefs(m.kv)).toEqual(prefs);
    saveGame(m.kv, midTrick());
    expect([...m.map.keys()].every((k) => k.startsWith('pepper:'))).toBe(true);
    expect(loadPrefs(memory({ [PREFS_KEY]: '{"v":1,"settings":{"lowestBid":2},"speed":"fast"}' }).kv)).toEqual(DEFAULT_PREFS);
  });
});
```

- [ ] **Step 3: Run the test to see it fail**

Run: `npx vitest run src/app/storage.test.ts`
Expected: FAIL, because `./saves/v1.json` and `./storage.ts` do not exist.

- [ ] **Step 4: Implement `src/app/storage.ts`**

`loadGame` works in this order:

1. `getItem` throws, or returns `null`: `{ kind: 'none' }`.
2. The value is not JSON, is not an object, or its `v` is not a whole number of 1 or more: discarded, with `NOTICE_DISCARDED`.
3. Run `upgrades[v]` on the game for each `v` from the save's version up to one below the current version. A step that is missing, or that throws, means the hand cannot be carried over. A save from a newer version runs no step and goes on to the next check like any other.
4. If every step ran and `isPlayable(game)` holds: `{ kind: 'ok', game }`.
5. Otherwise look for the parts that must survive (spec 9.4): `scores` (two whole numbers), `settings` (valid), `history` (an array in which every entry has every field of `HandResult` with the right type), and the hand's `dealer` (a seat) and `number` (1 or more). Look in the upgraded game when the steps ran, and failing that in the game as it was saved. If they cannot be found, or `gameWinner(scores)` is not `null`: discarded. (The designer's call: a broken save of a game that is already decided has nothing left to play.)
6. Otherwise `{ kind: 'redealt', game: gameFromScores({ seed: freshSeed(), settings, human: 0, scores, history, dealer, handNumber }), notice: NOTICE_REDEALT }`, where `handNumber` is `history.length + 1`. `dealer` is the saved hand's dealer when the saved hand's `number` equals `handNumber` (that hand is not on the score sheet yet, so it is dealt again), and the seat to that dealer's left otherwise (that hand was already scored, so the next one is dealt).

`freshSeed` is called only in step 6, once. It must supply a new seed every time: `gameFromScores` deals from its seed exactly as a new game does, so the saved game's own seed would deal the first hand's cards a second time.

`isPlayable` is structural and cheap. It checks, in this order: the kept parts of step 5; `seed` (32 lower-case hex characters), `rng` (four whole numbers from 0 to 4294967295), `human === 0`, `turn` (a whole number of 0 or more), `winner` (`null`, 0 or 1); every field of `HandState` for its type and range (a phase is one of the eleven names, a card is 0 to 23, a seat 0 to 3, a bid 1 to 7, a trump 0 to 4); that the cards in the four hands, the set-aside cards, every trick and the discard are exactly 24 and all different; and last that `viewFor(game, 0)` and `legalActions(game)` do not throw and that `legalActions` is not empty unless the phase is `gameOver`.

- [ ] **Step 5: Write `scripts/make-example-save.ts` and run it**

```ts
// scripts/make-example-save.ts
// Writes the example save of the save format in use: src/app/saves/v<SAVE_VERSION>.json.
// Run it once for each released format, before the format changes: node scripts/make-example-save.ts
import { writeFileSync } from 'node:fs';
import { SAVE_VERSION } from '../src/app/storage.ts';
import { applyAction, legalActions } from '../src/engine/index.ts';
import { CONTINUE, LINE_4_2, decide, opinion, partner, playCards, run, southBids } from '../src/engine/testkit.ts';

// Hand 1: Deal A, South bids 4 in spades with partner along and makes it, 4 tricks to 2.
let game = run(playCards(run(southBids(4, 0), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true)), LINE_4_2), CONTINUE, CONTINUE);
// Hand 2: everyone takes their first legal action, except that the bidder takes a card. Stop one card into the second trick.
for (let step = 0; step < 15; step++) {
  const legal = legalActions(game);
  game = applyAction(game, game.hand.phase === 'partner' ? legal[1]! : legal[0]!);
}
const file = new URL(`../src/app/saves/v${SAVE_VERSION}.json`, import.meta.url);
writeFileSync(file, JSON.stringify({ v: SAVE_VERSION, game }, null, 2) + '\n');
console.log(`wrote v${SAVE_VERSION}.json: hand ${game.hand.number}, phase ${game.hand.phase}, ${game.hand.tricks.length} tricks, turn ${game.turn}`);
```

Run: `node scripts/make-example-save.ts`, then `npm run format`
Expected: it prints `wrote v1.json: hand 2, phase play, 2 tricks, turn 54`. The formatter re-wraps the file.

`src/app/saves/v1.json` is now a fixture: it is never written again. When the save format changes, the plan that changes it adds `UPGRADES[1]`, raises `SAVE_VERSION`, runs this script to write `v2.json`, and adds a test like the one for `v1.json` (spec 9.4).

- [ ] **Step 6: Run the test to see it pass**

Run: `npx vitest run src/app/storage.test.ts`
Expected: PASS, 11 tests. The first one walks one whole game under each of the four settings, saving and loading at every state: 1,373 states in about half a second.

- [ ] **Step 7: Commit**

```bash
git add src/app/states.ts src/app/storage.ts src/app/storage.test.ts src/app/saves/v1.json scripts/make-example-save.ts
git commit -m "Add saved games and preferences, with an example save that must always load"
```

---

### Task 2: Words for the table, the bidding and the declaration

**Files:**
- Create: `src/app/words.ts`
- Test: `src/app/words.test.ts`

**Interfaces:**
- Consumes (plan 1): `NO_TRUMP`, `bidValue`, `effectiveSuit`, `gameWinner`, `isLeftBower`, `isRightBower`, `isPepper`, `rankOf`, `suitOf` and the types `Bid`, `Call`, `Card`, `Opinion`, `Seat`, `SeatView`, `Settings`, `Suit`, `Trick`, `Trump`.
- Produces, from `src/app/words.ts`. Every function is pure: it takes a view or a value and returns text.
  - `SEAT_NAMES = ['You', 'West', 'North', 'East']`; `seatName(seat: Seat): string`; `seatLabel(seat: Seat): string`, the same but `'North (partner)'` for seat 2
  - `SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs']`; `SUIT_SYMBOLS`, the four symbols in that order, each followed by U+FE0E
  - `rankLabel(card: Card): string` (`'9'`, `'10'`, `'J'`, `'Q'`, `'K'`, `'A'`); `cardPhrase(card)`: `'jack of spades'`; `cardShort(card)`: the rank label and the suit symbol
  - `bowerMark(card: Card, trump: Trump | null): 'Right' | 'Left' | null`; `cardName(card, trump): string`, the spoken name: `'Jack of spades, right bower'`, `'9 of hearts'`
  - `trumpName(trump: Trump): string`: `'no trump'` or the suit name; `trumpButton(trump)`: `'No trump'` or the capitalised suit name, a space and its symbol
  - `bidName(bid: Bid): string`: `'3'`, `'4'`, `'5'`, `'little pepper'`, `'big pepper'`; `callText(call: Call)`: `'passed'` or `'bid 4'`
  - `PASS = 'Pass'`; `ONE_CALL_EACH = 'One call each.'`; `bidButton(bid: Bid): { label: string; note: string | null }`
  - `bidPrompt(view: SeatView): string[]`: the lines of the bidding panel on the human's turn
  - `pepperConfirm(bid: 6 | 7): { stakes: string; confirm: string; back: string }`
  - `firstLeader(bidder: Seat, trump: Trump, settings: Settings): Seat` (spec 5.9 rule 2); `trumpNote(trump: Trump, settings: Settings): string | null`, the note under a trump button
  - `BRING_PARTNER = 'Bring partner along'`; `TAKE_A_CARD = 'Take a card'`; `TAKE_A_CARD_NOTE`; `BIG_PEPPER_ALONE`; `MUST_PLAY_CLUBS = 'Clubs are trump, so the hand must be played.'`
  - `CHOOSE_DISCARD = 'Tap the card to discard.'`; `CHOOSE_HAND_OVER = 'North is taking a card. Tap the card to hand over. You then sit out.'`
  - `discardButton(card: Card): string`: `'Discard 9 of hearts'`; `handOverButton(card)`: `'Hand over ace of clubs'`
  - `interface Choice { label: string; outcome: string }`; `decideOptions(view: SeatView): { play: Choice; letGo: Choice }`
  - `opinionLine(opinion: Opinion): string`; `decisionLine(play: boolean): string`; `opinionSaid(seat: Seat, opinion: Opinion): string`; `decisionSaid(seat: Seat, play: boolean): string`
  - `trickSeats(trick: Trick, sittingOut: Seat | null): Seat[]`: the seats that play to a trick, from its leader round to the left, without the one sitting out
  - `whyNotPlayable(view: SeatView, card: Card): string`; `trumpLine(view: SeatView): string`; `scoreLine(scores: [number, number]): string`; `GAME_TO = 'Game to 30'`
  - `seatNotes(view: SeatView, seat: Seat): string[]`: what is written beside a seat's name; `promptLine(view: SeatView): string`: what the app waits for, or what to do now

- [ ] **Step 1: Write the failing test**

```ts
// src/app/words.test.ts
import { describe, expect, it } from 'vitest';
import { NO_TRUMP, gameFromDeal, parseCard, parseCards, viewFor, type Bid, type Trump } from '../engine/index.ts';
import { DEAL_A, bid, decide, opinion, partner, pass, play, run, southBids, trump } from '../engine/testkit.ts';
import {
  BIG_PEPPER_ALONE, BRING_PARTNER, MUST_PLAY_CLUBS, ONE_CALL_EACH, PASS, TAKE_A_CARD, TAKE_A_CARD_NOTE, bidButton, bidPrompt, bowerMark, callText, cardName,
  decideOptions, decisionSaid, opinionLine, opinionSaid, pepperConfirm, promptLine, seatLabel, seatName, seatNotes, trumpLine, trumpNote, whyNotPlayable,
} from './words.ts';

const S = 0,
  H = 1,
  C = 3;
const c = parseCard;
const DEFAULTS = { lowestBid: 3, noTrumpLead: 'left' } as const;
/** Deal A, East dealing: West bids `level`, the others pass, West names `t` and brings East along. North has said `said`. */
const westBids = (level: Bid, t: Trump, scores: [number, number], said: 'yes' | 'maybe' | 'no' = 'maybe') =>
  run(
    gameFromDeal({ hands: DEAL_A, dealer: 3, scores }), pass(0), bid(1, level), pass(2), pass(3), trump(1, t), ...(level === 7 ? [] : [partner(1, 'together')]),
    opinion(2, said),
  );

describe('names', () => {
  it('names the seats as the sketches do (6.2)', () => {
    expect([0, 1, 2, 3].map((s) => seatName(s as 0))).toEqual(['You', 'West', 'North', 'East']);
    expect([0, 1, 2, 3].map((s) => seatLabel(s as 0))).toEqual(['You', 'West', 'North (partner)', 'East']);
  });
  it('gives every card a spoken name, with both bowers marked (6.2, 6.7)', () => {
    expect(cardName(c('JS'), S)).toBe('Jack of spades, right bower');
    expect(cardName(c('JC'), S)).toBe('Jack of clubs, left bower');
    expect(cardName(c('9H'), S)).toBe('9 of hearts');
    expect(cardName(c('JC'), H)).toBe('Jack of clubs');
    expect(cardName(c('JS'), NO_TRUMP)).toBe('Jack of spades');
    expect(cardName(c('JS'), null)).toBe('Jack of spades');
    expect(['10D', 'QC', 'KH', 'AS'].map((code) => cardName(c(code), null))).toEqual(['10 of diamonds', 'Queen of clubs', 'King of hearts', 'Ace of spades']);
    expect([bowerMark(c('JS'), S), bowerMark(c('JC'), S), bowerMark(c('AS'), S), bowerMark(c('JS'), NO_TRUMP), bowerMark(c('JS'), null)]).toEqual([
      'Right', 'Left', null, null, null,
    ]);
  });
});

describe('bidding words (6.3 step 2)', () => {
  it('labels the bid buttons, the peppers with their promise and value', () => {
    expect(([1, 2, 3, 4, 5] as Bid[]).map((b) => bidButton(b))).toEqual(['1', '2', '3', '4', '5'].map((label) => ({ label, note: null })));
    expect(bidButton(6)).toEqual({ label: 'Little pepper', note: 'all six tricks \u00b7 7' });
    expect(bidButton(7)).toEqual({ label: 'Big pepper', note: 'all six, alone \u00b7 14' });
    expect([PASS, ONE_CALL_EACH]).toEqual(['Pass', 'One call each.']);
    expect([callText('pass'), callText(3), callText(6), callText(7)]).toEqual(['passed', 'bid 3', 'bid little pepper', 'bid big pepper']);
  });
  it('names the bid to beat and says one call each', () => {
    const open = gameFromDeal({ hands: DEAL_A, dealer: 3 });
    expect(bidPrompt(viewFor(open, 0))).toEqual(['No bid yet.', 'Your call.', 'One call each.']);
    const afterEast = run(gameFromDeal({ hands: DEAL_A, dealer: 0 }), pass(1), pass(2), bid(3, 4));
    expect(bidPrompt(viewFor(afterEast, 0))).toEqual(['East bid 4.', 'Your call.', 'One call each.']);
    const pepper = run(gameFromDeal({ hands: DEAL_A, dealer: 0 }), pass(1), bid(2, 6), pass(3));
    expect(bidPrompt(viewFor(pepper, 0))[0]).toBe('North bid little pepper.');
  });
  it('says why the forced dealer has no Pass', () => {
    const forced = run(gameFromDeal({ hands: DEAL_A, dealer: 0 }), pass(1), pass(2), pass(3));
    expect(bidPrompt(viewFor(forced, 0))).toEqual(['You are the dealer and the others all passed, so you must bid.', 'One call each.']);
  });
  it('spells out the stakes before a pepper is bid, by the scoring table (5.10)', () => {
    expect(pepperConfirm(6)).toEqual({
      stakes: 'Little pepper: your side must take all six tricks. Make it and you gain 7 and they lose 7. Lose one trick and you lose 7 and they gain 7.',
      confirm: 'Bid little pepper', back: 'Back',
    });
    expect(pepperConfirm(7)).toEqual({
      stakes: 'Big pepper: you play alone and must take all six tricks. Make it and you gain 14 and they lose 14. Lose one trick and you lose 14 and they gain 14.',
      confirm: 'Bid big pepper', back: 'Back',
    });
  });
});

describe("the bidder's declaration in words (6.3 step 3)", () => {
  it('says what no trump and clubs change, under the current setting', () => {
    expect(trumpNote(NO_TRUMP, DEFAULTS)).toBe('West leads');
    expect(trumpNote(NO_TRUMP, { lowestBid: 3, noTrumpLead: 'bidder' })).toBe('You lead');
    expect(trumpNote(C, DEFAULTS)).toBe('they must play');
    expect([trumpNote(S, DEFAULTS), trumpNote(H, DEFAULTS), trumpNote(2, DEFAULTS)]).toEqual([null, null, null]);
  });
  it('explains taking a card word for word', () => {
    expect([BRING_PARTNER, TAKE_A_CARD]).toEqual(['Bring partner along', 'Take a card']);
    expect(TAKE_A_CARD_NOTE).toBe('Your partner hands you their highest trump, or failing that their highest card, and sits out. You discard first.');
    expect(BIG_PEPPER_ALONE).toBe('Big pepper: you play alone. No card is passed and your partner sits out.');
  });
});

describe('play it or let them have it in words (6.3 step 5)', () => {
  const line = (choice: { label: string; outcome: string }) => `${choice.label}: ${choice.outcome}`;
  it('writes the outcome under each button for a bid of 4, with the total', () => {
    const options = decideOptions(viewFor(westBids(4, S, [14, 23]), 0));
    expect(line(options.play)).toBe('Play the hand: 1 point a trick. Take none and lose 4. Set them and they lose 4.');
    expect(line(options.letGo)).toBe('Let them have it: Them +4, to 27. Us no change.');
  });
  it('writes them for a little pepper and a big pepper', () => {
    const little = decideOptions(viewFor(westBids(6, S, [9, 14]), 0));
    expect(line(little.play)).toBe('Play the hand: take one trick and you gain 7 and they lose 7. Take none and you lose 7 and they gain 7.');
    expect(line(little.letGo)).toBe('Let them have it: Them +7, to 21. Us no change.');
    const big = decideOptions(viewFor(westBids(7, H, [9, 3]), 0));
    expect(line(big.play)).toBe('Play the hand: take one trick and you gain 14 and they lose 14. Take none and you lose 14 and they gain 14.');
    expect(line(big.letGo)).toBe('Let them have it: Them +14, to 17. Us no change.');
  });
  it('says so when letting it go would end the game', () => {
    expect(line(decideOptions(viewFor(westBids(4, S, [14, 26]), 0)).letGo)).toBe('Let them have it: Them +4, to 30: they win the game.');
    expect(line(decideOptions(viewFor(westBids(3, S, [31, 31]), 0)).letGo)).toBe('Let them have it: Them +3, to 34: they win the game.');
    expect(line(decideOptions(viewFor(westBids(3, S, [-12, 26]), 0)).letGo)).toBe('Let them have it: Them +3, to 29. Us no change.');
  });
  it("gives North's opinion and the computer players' talk", () => {
    expect([opinionLine('yes'), opinionLine('maybe'), opinionLine('no')]).toEqual(['I think I can take one', 'Maybe', "I've got nothing"]);
    expect([opinionSaid(1, 'maybe'), opinionSaid(1, 'yes'), opinionSaid(3, 'no')]).toEqual(['West: maybe', 'West: I think I can take one', "East: I've got nothing"]);
    expect([decisionSaid(3, true), decisionSaid(3, false)]).toEqual(["East: we'll play", 'East: you can have it']);
    expect([decisionSaid(0, true), decisionSaid(0, false)]).toEqual(['You chose to play the hand.', 'You let them have it.']);
    expect(MUST_PLAY_CLUBS).toBe('Clubs are trump, so the hand must be played.');
  });
});

describe('the lines on the table (6.2)', () => {
  /** South bids 4 in spades with partner along; the other team plays. South is to lead. */
  const table = () => run(southBids(4, S), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));
  it('explains why a card cannot be played, with the left bower in mind', () => {
    const hearts = run(
      gameFromDeal({ hands: DEAL_A, dealer: 2 }), pass(3), pass(0), bid(1, 3), pass(2), trump(1, 2), partner(1, 'together'), opinion(2, 'maybe'), decide(0, true),
      play(1, 'KH'), play(2, '9H'), play(3, '10D'),
    );
    expect(whyNotPlayable(viewFor(hearts, 0), c('AS'))).toBe('Hearts were led, so you must play a heart.');
    const spadesLed = run(
      gameFromDeal({ hands: DEAL_A, dealer: 2 }), pass(3), pass(0), bid(1, 3), pass(2), trump(1, S), partner(1, 'together'), opinion(2, 'maybe'), decide(0, true),
      play(1, 'QS'), play(2, '9S'), play(3, '9C'),
    );
    expect(whyNotPlayable(viewFor(spadesLed, 0), c('AH'))).toBe('Spades were led, so you must play a spade. The jack of clubs counts as a spade.');
    // South holds a real club and the left bower; East leads a club.
    const hands = [parseCards('JC KC AS KS AH 9D'), DEAL_A[1]!, DEAL_A[2]!, parseCards('AC JS QC 10C 9C 10D')];
    const clubsLed = run(
      gameFromDeal({ hands, dealer: 2 }), bid(3, 3), pass(0), pass(1), pass(2), trump(3, S), partner(3, 'together'), opinion(2, 'maybe'), decide(0, true), play(3, 'AC'),
    );
    expect(whyNotPlayable(viewFor(clubsLed, 0), c('JC'))).toBe('Clubs were led, so you must play a club. The jack of clubs counts as a spade.');
    expect(whyNotPlayable(viewFor(clubsLed, 0), c('AS'))).toBe('Clubs were led, so you must play a club.');
    expect(whyNotPlayable(viewFor(run(table(), play(0, 'JC')), 0), c('AS'))).toBe('It is not your turn.');
  });
  it('keeps trump and the tricks on show', () => {
    expect(trumpLine(viewFor(southBids(4, S), 0))).toBe('Trump \u2660\uFE0E');
    expect(trumpLine(viewFor(run(table(), play(0, 'JC'), play(1, '10S'), play(2, '9S'), play(3, '9C')), 0))).toBe('Trump \u2660\uFE0E \u00b7 tricks: Us 1, Them 0');
    expect(trumpLine(viewFor(run(southBids(4, NO_TRUMP), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true)), 0))).toBe('No trump \u00b7 tricks: Us 0, Them 0');
    expect(trumpLine(viewFor(gameFromDeal({ hands: DEAL_A, dealer: 3 }), 0))).toBe('');
  });
  it('shows calls at the seats until the first lead, then the bid at the bidder (6.2)', () => {
    const called = southBids(4, S);
    expect([0, 1, 2, 3].map((s) => seatNotes(viewFor(called, 0), s as 0))).toEqual([['bid 4'], ['passed'], ['passed'], ['dealer', 'passed']]);
    const talked = table();
    expect(seatNotes(viewFor(talked, 0), 1)).toEqual(['passed', 'Maybe']);
    expect(seatNotes(viewFor(talked, 0), 3)).toEqual(['dealer', 'passed', "We'll play"]);
    const led = run(talked, play(0, 'JC'));
    expect([0, 1, 2, 3].map((s) => seatNotes(viewFor(led, 0), s as 0))).toEqual([['bid 4'], [], [], ['dealer']]);
    const alone = run(southBids(7, H), opinion(1, 'no'), decide(3, true), play(0, 'AH'));
    expect([seatNotes(viewFor(alone, 0), 0), seatNotes(viewFor(alone, 0), 2)]).toEqual([['bid big pepper', 'alone'], ['sitting out']]);
    const northSays = westBids(4, S, [0, 0], 'yes');
    expect(seatNotes(viewFor(northSays, 0), 2)).toEqual(['passed', 'I think I can take one']);
  });
  it("shows the human's own decision at the human's seat until the first lead (5.8 rule 6)", () => {
    const decided = run(westBids(4, S, [0, 0], 'yes'), decide(0, true));
    expect(seatNotes(viewFor(decided, 0), 0)).toEqual(['passed', "We'll play"]);
    expect(seatNotes(viewFor(run(decided, play(1, 'KH')), 0), 0)).toEqual([]);
  });
  it('says what to do now, or who is being waited for (6.3)', () => {
    expect(promptLine(viewFor(gameFromDeal({ hands: DEAL_A, dealer: 3 }), 0))).toBe('Your call.');
    expect(promptLine(viewFor(gameFromDeal({ hands: DEAL_A, dealer: 0 }), 0))).toBe('Waiting for West.');
    expect(promptLine(viewFor(southBids(4, S), 0))).toBe('You won the bid. Make your declaration.');
    expect(promptLine(viewFor(westBids(4, S, [0, 0]), 0))).toBe('Play the hand, or let them have it?');
    expect(promptLine(viewFor(table(), 0))).toBe('Your turn. Lead any card.');
    const westLed = run(westBids(3, 1, [0, 0]), decide(0, true), play(1, 'KH'), play(2, '9H'), play(3, '10D'));
    expect(promptLine(viewFor(westLed, 0))).toBe('Your turn. West led hearts.');
    const won = run(table(), play(0, 'JC'), play(1, '10S'), play(2, '9S'), play(3, '9C'));
    expect(promptLine(viewFor(won, 0))).toBe('You won the trick.');
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/app/words.test.ts`
Expected: FAIL, because `./words.ts` does not exist.

- [ ] **Step 3: Implement the first half of `src/app/words.ts`**

The test fixes most sentences word for word. The bid buttons, the stakes of a pepper, the notes under the trump buttons and the two lines about taking a card are all there, and are not repeated here. These rules give the rest.

- A negative number is written with U+2212, never a hyphen. A change in points is `+4`, `−4` or `no change`.
- `bidPrompt`: when nobody has bid and the human is the dealer, two lines: `You are the dealer and the others all passed, so you must bid.` and `ONE_CALL_EACH` (there is no bid to beat). Otherwise three lines: `No bid yet.` or `West bid 4.`, then `Your call.`, then `ONE_CALL_EACH`.
- `decideOptions`: the labels are `Play the hand` and `Let them have it`. The outcome of playing is `1 point a trick. Take none and lose V. Set them and they lose V.` for a bid of 3 to 5, and `take one trick and you gain V and they lose V. Take none and you lose V and they gain V.` for a pepper. The outcome of letting go is `Them +V, to T. Us no change.`, where T is the bidding side's new total, or `Them +V, to T: they win the game.` when `gameWinner` of the totals after the points says so.
- `opinionLine`: `I think I can take one`, `Maybe`, `I've got nothing`. `decisionLine`: `We'll play`, `You can have it`. `opinionSaid` and `decisionSaid` put the seat's name and a colon first and a small first letter after it (but `I` stays a capital): `North: maybe`, `East: we'll play`. For seat 0, `decisionSaid` is `You chose to play the hand.` or `You let them have it.`
- `whyNotPlayable`: `It is not your turn.` unless the human is following in the play phase. Otherwise `Hearts were led, so you must play a heart.`, and when the hand holds the left bower and either trump was led or the tapped card is that bower, the sentence `The jack of diamonds counts as a heart.` is added.
- `trumpLine`: empty before trump is named; then `Trump ♥︎` or `No trump`; once a trick exists, ` · tricks: Us 2, Them 1` is added. `scoreLine`: `Us 14 · Them 9`.
- `seatNotes`, in this order: `dealer`; until the first card is led, the seat's call (`passed`, `bid 4`), and after it only the bidder's bid; `alone` for a bidder who took a card or plays alone; `sitting out`; and, until the first card is led, the opinion at the seat that gave it and the decision at the seat that made it, the human's own seat included (spec 5.8 rule 6), in the words of `opinionLine` and `decisionLine`.
- `promptLine`: `The game is over.`, `The hand is over.` and `West won the trick.` for those three phases. When another seat is to act, `Waiting for West.`, with `You are sitting out this hand. ` before it when the human sits out. On the human's turn: `Your call.` (bidding), `You won the bid. Make your declaration.` (the declaration), `Choose a card to hand to North.` (hand-over), `Play the hand, or let them have it?` (decision), `Your turn. Lead any card.` and `Your turn. West led hearts.` (play; the led suit is the effective suit, so a left bower counts as trump).

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/app/words.test.ts`
Expected: PASS, 17 tests.

- [ ] **Step 5: Commit**

```bash
git add src/app/words.ts src/app/words.test.ts
git commit -m "Add the words for the table, the bidding and the declaration"
```

---

### Task 3: Words for the hand result, the score sheet and what has happened

**Files:**
- Modify: `src/app/words.ts`
- Test: `src/app/words.hand.test.ts`

**Interfaces:**
- Consumes (plan 1): `tricksPromised`, `HandResult`, and what Task 2 consumed.
- Produces, added to `src/app/words.ts`:
  - `interface ResultWords { bidding: string; other: string; tie: string | null; totals: string; next: 'Next hand' | 'See result' }`
  - `resultWords(r: HandResult, lastWinner: Seat | null): ResultWords`: the hand result of spec 6.4. `lastWinner` is the winner of the last trick played, or `null` when the hand was let go.
  - `gameOverLine(scores: [number, number], winner: 0 | 1): string`: `'You and North win the game, 31 to 24.'`
  - `scoreSheetRow(r: HandResult): { hand: string; bid: string; result: string; us: string; them: string }`
  - `whereThingsStand(view: SeatView): string` (spec 6.5); `TAP_TO_CARRY_ON = 'Tap to carry on.'`
  - `thisHandLines(view: SeatView): string[]` (spec 6.8); `happened(before: SeatView | null, view: SeatView): string[]`: what changed between two views, for the status line and the announcer
  - `SETTING_LABELS = { lowestBid: 'Lowest bid', noTrumpLead: 'Who leads at no trump', left: "The player to the bidder's left", bidder: 'The bidder', speed: 'Game speed', speeds: { relaxed: 'Relaxed', normal: 'Normal', fast: 'Fast' }, nextHand: 'applies from the next hand' }`
  - `FALLBACK_LINE = 'The computer players are using their simpler method on this device.'`; `CANNOT_SAVE_LINE = 'Games cannot be saved on this device.'`; `versionLine(version: string): string`: `'Version 1.0.0'`
  - `HAND_OVER_RULE`; `SAFARI_LIMITS` (two sentences); `settingsLine(settings: Settings): string`; `differentRulesLine(hand: Settings, current: Settings): string | null`; `abandonLine(scores: [number, number]): string`; `chosenTrump(trump: Trump): string`: `'You named spades.'`
  - `LABELS = { title: 'Pepper', newGame: 'New game', continueGame: 'Continue game', howToPlay: 'How to play', settings: 'Settings', thisHand: 'This hand', scoreSheet: 'Score sheet', home: 'Home', menu: 'Menu', close: 'Close', back: 'Back', carryOn: 'Carry on', skipToResult: 'Skip to result', startNewGame: 'Start a new game', keepPlaying: 'Keep playing', playAlone: 'Play alone', nameTrump: 'Name trump.', noHandsYet: 'No hands have been scored yet.', nothingYet: 'Nothing has happened yet in this hand.', sittingOut: 'You are sitting out this hand.' }`

- [ ] **Step 1: Write the failing test**

```ts
// src/app/words.hand.test.ts
import { describe, expect, it } from 'vitest';
import { gameFromDeal, viewFor, type GameState, type HandResult } from '../engine/index.ts';
import { CONTINUE, DEAL_A, LINE_4_2, bid, decide, discard, handover, opinion, partner, pass, play, playCards, run, southBids, trump } from '../engine/testkit.ts';
import {
  CANNOT_SAVE_LINE, FALLBACK_LINE, HAND_OVER_RULE, SAFARI_LIMITS, TAP_TO_CARRY_ON, abandonLine, differentRulesLine, gameOverLine, happened, resultWords, scoreLine,
  scoreSheetRow, thisHandLines, versionLine, whereThingsStand,
} from './words.ts';

const base: HandResult = {
  number: 1, dealer: 3, bidder: 0, bid: 4, forced: false, trump: 0, mode: 'together', letGo: false, tricks: [5, 1], stoppedEarly: false, points: [4, 1],
  scoresAfter: [4, 1],
};
const result = (over: Partial<HandResult>): HandResult => ({ ...base, ...over });
const both = (r: HandResult, lastWinner: 0 | 1 | 2 | 3 | null = 0) => {
  const w = resultWords(r, lastWinner);
  return [w.bidding, w.other];
};
const view = (g: GameState) => viewFor(g, 0);
/** South bids 4 in spades with partner along; the other team plays. South is to lead. */
const table = (scores?: [number, number]) => run(southBids(4, 0, { scores }), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));
/** South bids 4 in spades and takes a card; the other team plays. South is to lead. */
const alone = () => run(southBids(4, 0), partner(0, 'card'), discard(0, '9D'), handover(2, '9S'), opinion(1, 'maybe'), decide(3, true));

describe('the hand result in words (6.4, 5.10)', () => {
  it('says what each side did and scored', () => {
    expect(both(result({}))).toEqual(['You bid 4 and took 5: +4', 'West and East took 1 trick: +1']); // example 1
    expect(both(result({ tricks: [4, 2], points: [4, 2] }))).toEqual(['You bid 4 and took 4: +4', 'West and East took 2 tricks: +2']); // example 2
  });
  it('covers a set, a shut-out and a hand that was let go', () => {
    expect(both(result({ tricks: [3, 3], points: [-4, 3] }))).toEqual(['You bid 4 and took 3, set: \u22124', 'West and East took 3 tricks: +3']); // example 4
    expect(both(result({ tricks: [6, 0], points: [4, -4] }))).toEqual(['You bid 4 and took 6: +4', 'West and East played and took no tricks: \u22124']); // example 3
    expect(both(result({ bid: 5, letGo: true, tricks: [0, 0], points: [5, 0] }), null)).toEqual(['You bid 5: +5', 'West and East let you have it: no change']); // example 6
    expect(both(result({ bidder: 1, bid: 3, tricks: [4, 2], points: [4, -3] }))).toEqual(['West bid 3 and took 2, set: \u22123', 'You and North took 4 tricks: +4']); // example 5
    expect(both(result({ bidder: 3, bid: 7, mode: 'alone', letGo: true, tricks: [0, 0], points: [0, 14] }), null)).toEqual([
      'East bid big pepper: +14', 'You and North let East have it: no change',
    ]); // example 11
    expect(both(result({ bidder: 2, bid: 6, letGo: true, tricks: [0, 0], points: [7, 0] }), null)).toEqual([
      'North bid little pepper: +7', 'West and East let North have it: no change',
    ]); // example 16
  });
  it('covers peppers made and set, with the reason the hand stopped', () => {
    expect(both(result({ bidder: 2, bid: 6, tricks: [2, 1], stoppedEarly: true, points: [-7, 7] }), 3)).toEqual([
      'North bid little pepper, set: \u22127',
      'East won the third trick, so the pepper is set and the hand stops there: +7', // example 8
    ]);
    expect(both(result({ bidder: 3, bid: 7, mode: 'alone', tricks: [1, 0], stoppedEarly: true, points: [14, -14] }), 0)).toEqual([
      'East bid big pepper, set: \u221214',
      'You won the first trick, so the pepper is set and the hand stops there: +14', // example 10
    ]);
    expect(both(result({ bid: 6, tricks: [5, 1], points: [-7, 7] }), 1)).toEqual([
      'You bid little pepper, set: \u22127', 'West won the sixth trick, so the pepper is set: +7',
    ]);
    expect(both(result({ bidder: 3, bid: 7, mode: 'alone', tricks: [0, 6], points: [-14, 14] }))).toEqual([
      'East bid big pepper and took 6: +14', 'You and North played and took no tricks: \u221214',
    ]); // example 9
  });
  it('gives the new totals, a tie at 30 or more, and the one button', () => {
    expect(resultWords(result({ scoresAfter: [18, 10] }), 0)).toMatchObject({ tie: null, totals: 'Us 18 \u00b7 Them 10', next: 'Next hand' });
    expect(resultWords(result({ scoresAfter: [31, 31] }), 0)).toMatchObject({ tie: 'Tied at 31: one more hand', next: 'Next hand' });
    expect(resultWords(result({ scoresAfter: [29, 29] }), 0).tie).toBeNull();
    expect(resultWords(result({ scoresAfter: [32, 31] }), 0)).toMatchObject({ tie: null, next: 'See result' });
    expect(resultWords(result({ scoresAfter: [-12, 5] }), 0).totals).toBe('Us \u221212 \u00b7 Them 5');
    expect(scoreLine([14, 9])).toBe('Us 14 \u00b7 Them 9');
  });
  it('names the winners when the game is over', () => {
    expect(gameOverLine([32, 31], 0)).toBe('You and North win the game, 32 to 31.');
    expect(gameOverLine([-3, 30], 1)).toBe('West and East win the game, 30 to \u22123.');
  });
  it('writes one line of the score sheet for each hand (6.1 item 7)', () => {
    expect(scoreSheetRow(result({ tricks: [4, 2], points: [4, 2], scoresAfter: [18, 10] }))).toEqual({
      hand: '1', bid: 'You bid 4 in spades', result: 'made', us: '18 (+4)', them: '10 (+2)',
    });
    expect(scoreSheetRow(result({ number: 7, bidder: 3, bid: 5, trump: 4, mode: 'card', tricks: [2, 4], points: [2, -5], scoresAfter: [9, -3] }))).toEqual({
      hand: '7', bid: 'East bid 5 at no trump, alone', result: 'set', us: '9 (+2)', them: '\u22123 (\u22125)',
    });
    expect(scoreSheetRow(result({ bidder: 1, bid: 7, trump: 1, mode: 'alone', letGo: true, tricks: [0, 0], points: [0, 14], scoresAfter: [4, 16] }))).toEqual({
      hand: '1', bid: 'West bid big pepper in hearts, alone', result: 'let go', us: '4 (no change)', them: '16 (+14)',
    });
  });
});

describe('where things stand (6.5)', () => {
  it('gives the score, the bid and whose turn it is', () => {
    expect(whereThingsStand(view(gameFromDeal({ hands: DEAL_A, dealer: 3 })))).toBe('Us 0, Them 0. No bid yet. Your turn.');
    expect(whereThingsStand(view(run(gameFromDeal({ hands: DEAL_A, dealer: 0, scores: [14, 9] }), pass(1), pass(2), bid(3, 4))))).toBe(
      'Us 14, Them 9. East bid 4. Your turn.',
    );
    expect(whereThingsStand(view(playCards(table([14, 9]), 'JC 10S 9S 9C  9D AD')))).toBe("Us 14, Them 9. You bid 4 in spades. North's turn.");
    const eastAlone = run(
      gameFromDeal({ hands: DEAL_A, dealer: 2, scores: [-2, 28] }), bid(3, 5), pass(0), pass(1), pass(2), trump(3, 4), partner(3, 'card'), discard(3, '10D'),
      handover(1, 'AD'),
    );
    expect(whereThingsStand(view(eastAlone))).toBe("Us \u22122, Them 28. East bid 5 at no trump, alone. North's turn.");
    expect(whereThingsStand(view(playCards(table(), 'JC 10S 9S 9C')))).toBe('Us 0, Them 0. You bid 4 in spades. You won the trick.');
    expect(whereThingsStand(view(run(playCards(table(), LINE_4_2), CONTINUE)))).toBe('Us 4, Them 2. You bid 4 in spades. The hand is over.');
    expect(TAP_TO_CARRY_ON).toBe('Tap to carry on.');
  });
});

describe('this hand (6.8)', () => {
  it('lists the calls, trump, the cards that changed hands, the talk and each finished trick, in order', () => {
    const g = run(alone(), play(0, 'JC'), play(1, '10S'), play(3, '9C'), CONTINUE, play(0, 'JS'));
    expect(thisHandLines(view(g))).toEqual([
      'You bid 4.', 'West passed.', 'North passed.', 'East passed.', 'You named spades.', 'You take a card. North sits out.', 'You discarded the 9 of diamonds.',
      'North handed you the 9 of spades.', 'West: maybe', "East: we'll play", 'Trick 1: You led J\u2663\uFE0E, West 10\u2660\uFE0E, East 9\u2663\uFE0E. You won.',
    ]);
  });
  it('shows the human only what a player in that seat would know', () => {
    const northBids = run(
      gameFromDeal({ hands: DEAL_A, dealer: 3 }), pass(0), pass(1), bid(2, 5), pass(3), trump(2, 1), partner(2, 'card'), discard(2, '9S'), handover(0, 'AH'),
    );
    expect(thisHandLines(view(northBids))).toEqual([
      'You passed.', 'West passed.', 'North bid 5.', 'East passed.', 'North named hearts.', 'North takes a card. You sit out.', 'You handed North the ace of hearts.',
    ]);
    const eastBids = run(
      gameFromDeal({ hands: DEAL_A, dealer: 3 }), pass(0), pass(1), pass(2), bid(3, 3), trump(3, 3), partner(3, 'card'), discard(3, '10D'), handover(1, 'AD'),
    );
    expect(thisHandLines(view(eastBids))).toEqual([
      'You passed.', 'West passed.', 'North passed.', 'East bid 3, as the dealer must.', 'East named clubs.', 'Clubs are trump, so the hand must be played.',
      'East takes a card. West sits out.',
    ]);
  });
});

describe('what just happened (6.3, 6.7)', () => {
  const step = (before: GameState | null, after: GameState) => happened(before === null ? null : view(before), view(after));
  it("announces a computer bidder's trump and its choice of partner or alone (6.3 step 3)", () => {
    const bidDone = run(gameFromDeal({ hands: DEAL_A, dealer: 3 }), pass(0), pass(1), pass(2), bid(3, 3));
    const named = run(bidDone, trump(3, 4));
    expect(step(bidDone, named)).toEqual(['East named no trump.', 'You lead.']);
    expect(step(named, run(named, partner(3, 'together')))).toEqual(['East brings West along.']);
    expect(step(named, run(named, partner(3, 'card')))).toEqual(['East takes a card. West sits out.']);
    expect(step(bidDone, run(bidDone, trump(3, 3)))).toEqual(['East named clubs.', 'Clubs are trump, so the hand must be played.']);
    const big = run(gameFromDeal({ hands: DEAL_A, dealer: 3 }), pass(0), bid(1, 7), pass(2), pass(3));
    expect(step(big, run(big, trump(1, 1)))).toEqual(['West named hearts.', 'West plays alone. East sits out.']);
  });
  it('announces the talk, each card, the trick, the result and the next hand', () => {
    const declared = run(southBids(4, 0), partner(0, 'together'));
    const said = run(declared, opinion(1, 'maybe'));
    expect(step(declared, said)).toEqual(['West: maybe']);
    const playing = run(said, decide(3, true));
    expect(step(said, playing)).toEqual(["East: we'll play"]);
    const led = run(playing, play(0, 'JC'));
    expect(step(playing, led)).toEqual(['You led the jack of clubs.']);
    const three = run(led, play(1, '10S'), play(2, '9S'));
    expect(step(led, three)).toEqual(['West played the 10 of spades.', 'North played the 9 of spades.']);
    expect(step(three, run(three, play(3, '9C')))).toEqual(['East played the 9 of clubs.', 'You won the trick.']);
    const last = playCards(table(), LINE_4_2);
    const scored = run(last, CONTINUE);
    expect(step(last, scored)).toEqual(['You bid 4 and took 4: +4.', 'West and East took 2 tricks: +2.']);
    expect(step(scored, run(scored, CONTINUE))).toEqual(['Hand 2. You dealt.']);
  });
});

describe('fixed lines of the other screens', () => {
  it('says when the hand in progress started under different rules (6.1 item 5)', () => {
    const table3 = { lowestBid: 3, noTrumpLead: 'left' } as const;
    expect(differentRulesLine(table3, table3)).toBeNull();
    expect(differentRulesLine(table3, { lowestBid: 1, noTrumpLead: 'left' })).toBe(
      "The hand in progress started under different rules. Lowest bid: 3. Who leads at no trump: the player to the bidder's left. Your changes apply from the next hand.",
    );
  });
  it('carries the lines the spec fixes (7.3, 7.4, 8.2, 9.4)', () => {
    expect(versionLine('0.1.0')).toBe('Version 0.1.0');
    expect(FALLBACK_LINE).toBe('The computer players are using their simpler method on this device.');
    expect(CANNOT_SAVE_LINE).toBe('Games cannot be saved on this device.');
    expect(HAND_OVER_RULE).toBe('When you take a card, your partner hands you their highest trump, or failing that their highest card (an ace first), and sits out.');
    expect(SAFARI_LIMITS).toEqual([
      'In Safari on iPhone, iPad or Mac, a game played in a browser tab can be deleted by Safari after about a week without a visit. Adding the app to the home screen, or to the Dock on a Mac, is what keeps a game.',
      'A game begun in Safari does not appear in the home-screen app. They are separate.',
    ]);
    expect(abandonLine([14, 9])).toBe('Start a new game? The game in progress will be abandoned at Us 14, Them 9.');
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/app/words.hand.test.ts`
Expected: FAIL, because `words.ts` does not export `resultWords` and the rest.

- [ ] **Step 3: Implement the second half of `src/app/words.ts`**

A side is `You and North` or `West and East`. The test fixes the sentences; these rules say which is used when. The fixed lines of the other screens (`settingsLine`, `differentRulesLine`, `abandonLine`, `HAND_OVER_RULE`, `SAFARI_LIMITS`) are in the test word for word and are not repeated here; `differentRulesLine` is `null` when the two settings are equal.

- `resultWords.bidding` and `.other`, with no full stop (the caller adds one where it needs it):
  - let go: `West bid 4: +4` and `You and North let West have it: no change` (`West and East let you have it` when the human bid).
  - a pepper that was set: `You bid little pepper, set: −7` and `West won the third trick, so the pepper is set and the hand stops there: +7`. The ordinal is the number of the last trick played; ` and the hand stops there` is there only when `stoppedEarly` is true.
  - anything else: `You bid 4 and took 4: +4`, with `, set` after the count when it is below `tricksPromised(bid)`; and `West and East took 2 tricks: +2`, `took 1 trick`, or `West and East played and took no tricks: −4`.
  - `tie` is `Tied at 30: one more hand` when the game is not over and both totals are equal and 30 or more. `totals` is `scoreLine`. `next` is `See result` when `gameWinner(r.scoresAfter)` is not `null`.
- `scoreSheetRow`: `hand` is the hand's number; `bid` is `West bid 4 in hearts`, `You bid 5 at no trump`, with `, alone` added unless the mode is `together`; `result` is `let go`, or `made` when the bidding side's points are above zero, or `set`; `us` and `them` are the total after the hand and the change, `14 (+4)`, `−3 (−7)`, `9 (no change)`.
- `whereThingsStand`: `Us 14, Them 9. West bid 4 in hearts. Your turn.` The middle sentence is `No bid yet.` before a bid, has no trump before trump is named, and has `, alone` for a bidder without a partner. The last is `Your turn.`, `West's turn.`, `West won the trick.`, `The hand is over.` or `The game is over.`
- `thisHandLines`, in this order, each only when it has happened: the calls from the dealer's left (`West passed.`, `North bid 4.`, and `You bid 3, as the dealer must.` when the bid was forced); `West named hearts.`, followed at no trump by who leads (`North leads.`) and at clubs by `MUST_PLAY_CLUBS`; the mode (`West brings East along.`, `You take a card. North sits out.`, `West plays alone. East sits out.`); `You discarded the 9 of hearts.`; `North handed you the ace of spades.` or `You handed North the ace of clubs.`; the opinion and the decision in the words of `opinionSaid` and `decisionSaid`; and one line for each finished trick: `Trick 1: You led J♠︎, West 9♠︎, North 10♠︎, East Q♠︎. You won.` It reads only the `SeatView`, so it cannot show what the human's seat does not know.
- `happened` returns, in the same order, only what is new since `before`. When `before` is `null` or belongs to another hand it starts with `Hand 2. West dealt.` Each new card is its own line: `West led the ace of hearts.`, `You played the 9 of hearts.`; then `West won the trick.`; then, when the result arrives, `bidding` and `other` each with a full stop, the tie line if any, and at the end of the game `gameOverLine`.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/app/words.test.ts src/app/words.hand.test.ts`
Expected: PASS, 30 tests.

- [ ] **Step 5: Commit**

```bash
git add src/app/words.ts src/app/words.hand.test.ts
git commit -m "Add the words for the hand result, the score sheet and what has happened"
```

---

### Task 4: The bot worker and its client

**Files:**
- Create: `src/app/bots.ts`, `src/app/botWorker.ts`
- Test: `src/app/bots.test.ts`

**Interfaces:**
- Consumes (plan 2): from `src/bots/index.ts`, `decide(view, seed)`, whose result has an `action`, and `ruleOfThumb(view): Action`. (Plan 1): the types `Action`, `SeatView`.
- Produces, from `src/app/bots.ts`:
  - `interface BotRequest { id: number; turn: number; view: SeatView; seed: number }`: the message sent to the worker
  - `interface BotReply { id: number; turn: number; action: Action }`: the message it sends back
  - `interface WorkerLike { postMessage(message: BotRequest): void; terminate(): void; onmessage: ((event: { data: BotReply }) => void) | null; onerror: ((event: unknown) => void) | null }`: the part of a Web Worker the client uses, so that a test can pass a fake
  - `interface Bots { ask(view: SeatView, seed: number, turn: number): Promise<Action>; fellBack(): boolean }`. `ask` never rejects.
  - `ANSWER_TIMEOUT_MS = 8000`
  - `createBots(makeWorker: () => WorkerLike, fallback: (view: SeatView) => Action = ruleOfThumb): Bots`
- Produces `src/app/botWorker.ts`, the worker's entry file. It exports nothing.

- [ ] **Step 1: Write the failing test**

```ts
// src/app/bots.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameFromDeal, viewFor, type Action } from '../engine/index.ts';
import { DEAL_A, bid, pass } from '../engine/testkit.ts';
import { createBots, type BotRequest, type WorkerLike } from './bots.ts';

class FakeWorker implements WorkerLike {
  posted: BotRequest[] = [];
  stopped = false;
  onmessage: WorkerLike['onmessage'] = null;
  onerror: WorkerLike['onerror'] = null;
  postMessage(message: BotRequest) {
    this.posted.push(message);
  }
  terminate() {
    this.stopped = true;
  }
  answer(action: Action, request = this.posted[this.posted.length - 1]!) {
    this.onmessage?.({ data: { id: request.id, turn: request.turn, action } });
  }
}

/** West is first to speak. The worker would bid 4; the simpler method passes. */
const view = viewFor(gameFromDeal({ hands: DEAL_A, dealer: 0 }), 1);
const SMART = bid(1, 4);
const SIMPLE = pass(1);

function setup(make?: () => WorkerLike) {
  const workers: FakeWorker[] = [];
  const bots = createBots(
    make ??
      (() => {
        const w = new FakeWorker();
        workers.push(w);
        return w;
      }),
    () => SIMPLE,
  );
  return { bots, workers };
}
const settled = async (p: Promise<Action>) => Promise.race([p, Promise.resolve('pending' as const)]);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the bot worker client', () => {
  it('sends the view, the seed and the number of the state, and resolves with the answer (8.2)', async () => {
    const { bots, workers } = setup();
    const asked = bots.ask(view, 99, 7);
    expect(workers).toHaveLength(1);
    expect(workers[0]!.posted).toEqual([{ id: workers[0]!.posted[0]!.id, turn: 7, view, seed: 99 }]);
    workers[0]!.answer(SMART);
    await expect(asked).resolves.toEqual(SMART);
    expect(bots.fellBack()).toBe(false);
    void bots.ask(view, 100, 8);
    expect(workers).toHaveLength(1); // one worker, reused
  });
  it('ignores an answer that belongs to no request still waiting', async () => {
    const { bots, workers } = setup();
    const asked = bots.ask(view, 99, 7);
    workers[0]!.onmessage?.({ data: { id: -5, turn: 7, action: SMART } });
    expect(await settled(asked)).toBe('pending');
  });
  it('answers by the simpler method after 8 seconds of silence, and gives a fresh worker one more chance', async () => {
    const { bots, workers } = setup();
    const first = bots.ask(view, 99, 7);
    await vi.advanceTimersByTimeAsync(7999);
    expect(await settled(first)).toBe('pending');
    await vi.advanceTimersByTimeAsync(1);
    await expect(first).resolves.toEqual(SIMPLE);
    expect([bots.fellBack(), workers[0]!.stopped]).toEqual([false, true]);
    workers[0]!.answer(SMART); // too late: ignored
    const second = bots.ask(view, 100, 8);
    expect(workers).toHaveLength(2);
    workers[1]!.answer(SMART);
    await expect(second).resolves.toEqual(SMART);
  });
  it('stops using the worker after no answer twice running (7.4)', async () => {
    const { bots, workers } = setup();
    const first = bots.ask(view, 1, 1);
    await vi.advanceTimersByTimeAsync(8000);
    const second = bots.ask(view, 2, 2);
    await vi.advanceTimersByTimeAsync(8000);
    await expect(first).resolves.toEqual(SIMPLE);
    await expect(second).resolves.toEqual(SIMPLE);
    expect(bots.fellBack()).toBe(true);
    await expect(bots.ask(view, 3, 3)).resolves.toEqual(SIMPLE);
    expect(workers).toHaveLength(2); // no third worker
    expect(vi.getTimerCount()).toBe(0);
  });
  it('falls back at once when the worker cannot be created (7.4)', async () => {
    const { bots } = setup(() => {
      throw new Error('no workers here');
    });
    await expect(bots.ask(view, 1, 1)).resolves.toEqual(SIMPLE);
    expect(bots.fellBack()).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('falls back at once when a worker that has never answered raises an error, answering what was waiting (7.4)', async () => {
    const { bots, workers } = setup();
    const asked = bots.ask(view, 1, 1);
    workers[0]!.onerror?.(new Error('boom'));
    await expect(asked).resolves.toEqual(SIMPLE);
    expect([bots.fellBack(), workers[0]!.stopped]).toEqual([true, true]);
    await expect(bots.ask(view, 2, 2)).resolves.toEqual(SIMPLE);
    expect(workers).toHaveLength(1);
  });
  it('counts an error from a worker that has answered as one miss, and stops after two misses running (7.4)', async () => {
    const { bots, workers } = setup();
    const first = bots.ask(view, 1, 1);
    workers[0]!.answer(SMART);
    await expect(first).resolves.toEqual(SMART);
    const second = bots.ask(view, 2, 2);
    workers[0]!.onerror?.(new Error('boom'));
    await expect(second).resolves.toEqual(SIMPLE);
    expect([bots.fellBack(), workers[0]!.stopped]).toEqual([false, true]);
    const third = bots.ask(view, 3, 3);
    expect(workers).toHaveLength(2);
    workers[1]!.answer(SMART);
    await expect(third).resolves.toEqual(SMART);
    // The good answer cleared the count: this error is one miss again, and the silence after it is the second running.
    const fourth = bots.ask(view, 4, 4);
    workers[1]!.onerror?.(new Error('boom'));
    await expect(fourth).resolves.toEqual(SIMPLE);
    expect(bots.fellBack()).toBe(false);
    const fifth = bots.ask(view, 5, 5);
    await vi.advanceTimersByTimeAsync(8000);
    await expect(fifth).resolves.toEqual(SIMPLE);
    expect(bots.fellBack()).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/app/bots.test.ts`
Expected: FAIL, because `./bots.ts` does not exist.

- [ ] **Step 3: Implement `src/app/bots.ts` and `src/app/botWorker.ts`**

The client's rules (spec 7.4 and 8.2):

- The worker is made on the first `ask`, not before. Each request gets the next `id`, starting at 1, and a timer of `ANSWER_TIMEOUT_MS`.
- A reply settles the request with the same `id`. A reply whose `id` is not waiting is ignored. Any reply that is used clears the count of misses.
- A miss is one of two things: no answer within `ANSWER_TIMEOUT_MS`, or an `onerror` from a worker that has already answered at least once. On a miss the worker is terminated and whatever is waiting is answered by `fallback(view)`; the next `ask` makes a fresh worker. A second miss in a row gives the worker up for the session.
- A worker that fails to start is given up at once: `makeWorker` throws, `postMessage` throws, or `onerror` fires on a worker that has never answered. (Spec 7.4: the simulation is given up when "its worker fails to start, or returns nothing twice running".) An `onerror` from a worker that was already dropped is ignored. Giving up answers every waiting request by `fallback`, and from then on `ask` resolves with `fallback(view)` straight away and `fellBack()` is `true`.
- The eight seconds are the designer's choice: far longer than the one-second limit of spec 7.5 gate 8 and its three-second safety cap, and short enough that a stuck game recovers while the player is still looking.

The worker file is these lines and nothing else. It is not unit tested: the browser tests of Task 13 run it for real.

```ts
// src/app/botWorker.ts
import { decide } from '../bots/index.ts';
import type { BotReply, BotRequest } from './bots.ts';

self.onmessage = (event: MessageEvent<BotRequest>) => {
  const { id, turn, view, seed } = event.data;
  const reply: BotReply = { id, turn, action: decide(view, seed).action };
  self.postMessage(reply);
};
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/app/bots.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
git add src/app/bots.ts src/app/botWorker.ts src/app/bots.test.ts
git commit -m "Add the bot worker and a client that falls back when it fails"
```

---

### Task 5: The controller: starting a game, the human's actions, saving

**Files:**
- Create: `src/app/controller.ts`, `src/app/controller.testkit.ts`
- Test: `src/app/controller.test.ts`

**Interfaces:**
- Consumes (plan 1): `newGame`, `applyAction`, `setSettings`, `viewFor`, `decisionSeed` and the types `Action`, `GameState`, `Seat`, `SeatView`, `Settings`. (Task 1): `loadGame`, `saveGame`, `clearGame`, `loadPrefs`, `savePrefs`, `KeyValue`, `Prefs`, `Speed`. (Task 4): `Bots`.
- Produces, from `src/app/controller.ts`:
  - `interface Timers { set(ms: number, fn: () => void): number; clear(id: number): void }`
  - `interface ControllerDeps { storage: KeyValue; bots: Bots; timers: Timers; randomSeed(): string; now(): number; isHidden(): boolean; onVisibilityChange(fn: () => void): void; pace: 'normal' | 'off'; fixedSeed: string | null; atSafePoint?: (where: 'home' | 'deal') => Promise<void>; onGameStarted?: () => void; switchedAt?: 'home' | 'deal' | null }`. `randomSeed` gives 32 lower-case hex characters. `now` is a clock in milliseconds, used only to measure how long the page was hidden. The last three entries are plan 4's seam. `browserDeps()` (Task 8) gives none of them, and Tasks 6 and 7 implement them:
    - `atSafePoint` is called with `'deal'` before each next hand is dealt (Task 6) and with `'home'` each time Home is shown (Task 7). The controller waits for it in both places: before a deal, the hand is dealt when the promise settles; at Home, "Continue game" and "New game" do nothing until it settles. A rejection counts as settled.
    - `onGameStarted` is called when a new game starts and when a game is picked up again (Task 7).
    - `switchedAt` says that this page load is the reload that switched to a new version, and where the switch was made (Task 7). `'home'`: the app opens on Home. `'deal'`, with a saved game whose hand has been scored: the next hand is dealt at once and the table is shown. In both cases there is no "Tap to carry on". `'deal'` with any other saved state or with none, `null`, and a missing entry all open the app as usual.
  - `interface Snapshot { screen: 'home' | 'table'; view: SeatView | null; canContinue: boolean; prefs: Prefs; paused: boolean; waitingForTap: boolean; thinking: Seat | null; cannotSave: boolean; botsFellBack: boolean; notice: string | null }`. `view` is the human's view of the game held, or `null`. `canContinue` is true when a game is held and is not over. Throughout this plan a game is over when `game.hand.phase === 'gameOver'`, and in progress until then.
  - `interface Controller { getSnapshot(): Snapshot; subscribe(listener: () => void): () => void; newGame(): void; continueGame(): void; act(action: Action): void; actAll(actions: Action[]): void; nextHand(): void; skipToResult(): void; carryOn(): void; pause(): void; resume(): void; goHome(): void; setSettings(settings: Settings): void; setSpeed(speed: Speed): void }`
  - `PACE: Record<Speed, { bot: number; trick: number }> = { relaxed: { bot: 1500, trick: 2200 }, normal: { bot: 900, trick: 1500 }, fast: { bot: 400, trick: 800 } }`, in milliseconds: `bot` is the wait before a computer player acts, `trick` is how long a finished trick stays on the table (used from Task 6 on). `LONG_ABSENCE_MS = 30_000` (used in Task 7).
  - `createController(deps: ControllerDeps): Controller`
- Produces, from `src/app/controller.testkit.ts`, for the tests of Tasks 5 to 7: `SEED_WEST_FIRST`, a seed whose first hand has West to call first; `pick(view, seed)`, a legal action chosen by the seed alone; `harness(options?)`, a controller on a storage map, fake timers and scripted computer players; `opened(game, options?)`, a harness opened on a saved game with the tap to carry on already made.

- [ ] **Step 1: Write the test harness**

With `hold: true` the computer players answer only when the test calls `answer()` on an entry of `asks`; without it they answer at once with `pick`.

```ts
// src/app/controller.testkit.ts
import type { Action, GameState, SeatView } from '../engine/index.ts';
import type { Bots } from './bots.ts';
import { createController, type ControllerDeps } from './controller.ts';
import { PREFS_KEY, SAVE_KEY, type KeyValue } from './storage.ts';

/** Deals with South (the dealer) last to speak, so West, a computer player, acts first. */
export const SEED_WEST_FIRST = '0000000000000000000000000000000c';

/** A fake computer player: a pure function of the view and the seed, as spec 7.4 and 8.2 require of the real ones. */
export const pick = (view: SeatView, seed: number): Action => view.legal[seed % view.legal.length]!;

export interface Ask {
  view: SeatView;
  seed: number;
  turn: number;
  answer(action?: Action): void;
}

export interface Options {
  game?: GameState;
  save?: string;
  prefs?: string;
  pace?: 'normal' | 'off';
  fixedSeed?: string | null;
  hold?: boolean;
  refuseWrites?: boolean;
  atSafePoint?: (where: 'home' | 'deal') => Promise<void>;
  onGameStarted?: () => void;
  switchedAt?: 'home' | 'deal' | null;
}

export function harness(options: Options = {}) {
  const map = new Map<string, string>();
  if (options.game) map.set(SAVE_KEY, JSON.stringify({ v: 1, game: options.game }));
  if (options.save !== undefined) map.set(SAVE_KEY, options.save);
  if (options.prefs !== undefined) map.set(PREFS_KEY, options.prefs);
  const writes: string[] = [];
  const flags = { hold: options.hold ?? false, refuseWrites: options.refuseWrites ?? false, hidden: false, fellBack: false };
  const storage: KeyValue = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      if (flags.refuseWrites) throw new Error('QuotaExceededError');
      writes.push(key);
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
  const asks: Ask[] = [];
  const bots: Bots = {
    ask: (view, seed, turn) =>
      new Promise<Action>((resolve) => {
        const ask: Ask = { view, seed, turn, answer: (action = pick(view, seed)) => resolve(action) };
        asks.push(ask);
        if (!flags.hold) ask.answer();
      }),
    fellBack: () => flags.fellBack,
  };
  const handles = new Map<number, ReturnType<typeof setTimeout>>();
  let nextHandle = 1;
  const watchers: (() => void)[] = [];
  let emitted = 0;
  const deps: ControllerDeps = {
    storage,
    bots,
    timers: {
      set: (ms, fn) => {
        const id = nextHandle++;
        handles.set(id, setTimeout(fn, ms));
        return id;
      },
      clear: (id) => clearTimeout(handles.get(id)),
    },
    randomSeed: () => SEED_WEST_FIRST,
    now: () => Date.now(),
    isHidden: () => flags.hidden,
    onVisibilityChange: (fn) => {
      watchers.push(fn);
    },
    pace: options.pace ?? 'normal',
    fixedSeed: options.fixedSeed ?? null,
    atSafePoint: options.atSafePoint,
    onGameStarted: options.onGameStarted,
    switchedAt: options.switchedAt,
  };
  const controller = createController(deps);
  controller.subscribe(() => {
    emitted += 1;
  });
  return {
    controller,
    map,
    flags,
    asks,
    snap: () => controller.getSnapshot(),
    view: () => controller.getSnapshot().view!,
    /** How many times the saved game was written. */
    saves: () => writes.filter((key) => key === SAVE_KEY).length,
    /** The game as it stands in storage. */
    saved: () => (JSON.parse(map.get(SAVE_KEY)!) as { game: GameState }).game,
    emitted: () => emitted,
    setHidden(hidden: boolean) {
      flags.hidden = hidden;
      for (const fn of watchers) fn();
    },
  };
}

/** Opens the app on a saved game and taps to carry on. */
export function opened(game: GameState, options: Options = {}) {
  const h = harness({ ...options, game });
  h.controller.carryOn();
  return h;
}
```

- [ ] **Step 2: Write the failing test**

```ts
// src/app/controller.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, newGame, viewFor } from '../engine/index.ts';
import { discard, partner, play, playCards, trump } from '../engine/testkit.ts';
import { SEED_WEST_FIRST, harness, opened } from './controller.testkit.ts';
import { southMustDeclare, southToLead } from './states.ts';
import { PREFS_KEY, SAVE_KEY } from './storage.ts';

const OTHER_SEED = '00000000000000000000000000000002';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the controller: starting', () => {
  it('opens at Home with no game on a device that never played', () => {
    const h = harness();
    expect(h.snap()).toMatchObject({ screen: 'home', view: null, canContinue: false, paused: false, waitingForTap: false });
    expect(h.snap().prefs).toEqual({ settings: DEFAULT_SETTINGS, speed: 'normal' });
  });
  it('starts a new game for seat 0 from a fresh seed and the saved rules, and shows the table (8.2, 8.3)', () => {
    const h = harness({ prefs: JSON.stringify({ v: 1, settings: { lowestBid: 1, noTrumpLead: 'bidder' }, speed: 'fast' }) });
    h.controller.newGame();
    const expected = newGame({ seed: SEED_WEST_FIRST, settings: { lowestBid: 1, noTrumpLead: 'bidder' }, human: 0 });
    expect(h.saved()).toEqual(expected);
    expect(h.snap()).toMatchObject({ screen: 'table', canContinue: true });
    expect(h.view()).toEqual(viewFor(expected, 0));
  });
  it('uses the seed from the page address for the first new game only', () => {
    const h = harness({ fixedSeed: OTHER_SEED });
    h.controller.newGame();
    expect(h.saved().seed).toBe(OTHER_SEED);
    h.controller.newGame();
    expect(h.saved().seed).toBe(SEED_WEST_FIRST);
  });
  it('gives the screen the human view and never the whole game (8.2)', () => {
    const h = harness();
    h.controller.newGame();
    expect(h.view().seat).toBe(0);
    expect(Object.keys(h.view())).not.toContain('rng');
    expect(Object.keys(h.view().hand)).toHaveLength(6);
    expect(JSON.stringify(h.snap())).not.toContain('"hands"');
  });
  it('returns the same snapshot until something changes, then tells its listeners', () => {
    const h = opened(southToLead());
    const before = h.snap();
    expect(h.snap()).toBe(before);
    const seen = h.emitted();
    h.controller.act(play(0, 'JC'));
    expect(h.snap()).not.toBe(before);
    expect(h.emitted()).toBeGreaterThan(seen);
  });
});

describe('the controller: the human acts', () => {
  it('saves after every change with exactly one write (8.2, 9.4)', () => {
    const h = opened(southToLead());
    const before = h.saves();
    h.controller.act(play(0, 'JC'));
    expect(h.saves()).toBe(before + 1);
    expect(h.saved()).toEqual(playCards(southToLead(), 'JC'));
  });
  it('ignores the second tap of a double tap on a card (8.2)', () => {
    const h = opened(southToLead());
    h.controller.act(play(0, 'JC'));
    const turn = h.saved().turn;
    const saves = h.saves();
    h.controller.act(play(0, 'JC'));
    expect(h.saved().turn).toBe(turn);
    expect(h.saves()).toBe(saves);
  });
  it('never lets an engine error reach the screen', () => {
    const h = opened(southToLead());
    const before = h.snap();
    expect(() => h.controller.act(play(0, 'AC'))).not.toThrow();
    expect(() => h.controller.act({ type: 'bid', seat: 0, bid: 9 } as never)).not.toThrow();
    expect(() => h.controller.act(play(1, 'QS'))).not.toThrow();
    expect(h.snap()).toBe(before);
  });
  it('sends the whole declaration as one step: one change, one save (6.3 step 3)', () => {
    const h = opened(southMustDeclare());
    const saves = h.saves();
    const emitted = h.emitted();
    h.controller.actAll([trump(0, 0), partner(0, 'card'), discard(0, '9D')]);
    expect(h.saves()).toBe(saves + 1);
    expect(h.emitted()).toBe(emitted + 1);
    expect(h.view()).toMatchObject({ phase: 'handover', trump: 0, mode: 'card', toAct: 2 });
  });
  it('sends nothing of a declaration when one of its steps is not legal', () => {
    const h = opened(southMustDeclare());
    const before = h.snap();
    const saves = h.saves();
    h.controller.actAll([trump(0, 0), partner(0, 'card'), discard(0, 'QS')]);
    expect(h.snap()).toBe(before);
    expect(h.saves()).toBe(saves);
    expect(h.view().phase).toBe('trump');
  });
  it('keeps playing when storage refuses writes, and says so (9.4)', () => {
    const h = opened(southToLead(), { refuseWrites: true });
    h.controller.act(play(0, 'JC'));
    expect(h.view().toAct).toBe(1);
    expect(h.snap().cannotSave).toBe(true);
    h.flags.refuseWrites = false;
    h.controller.setSpeed('fast');
    h.controller.pause();
    h.controller.resume();
    expect(h.snap().cannotSave).toBe(true);
  });
});

describe('the controller: rules, speed and leaving', () => {
  it('saves the two rules and applies them to the game from the next hand (5.12, 6.1 item 6)', () => {
    const h = opened(southToLead());
    h.controller.setSettings({ lowestBid: 1, noTrumpLead: 'bidder' });
    expect(JSON.parse(h.map.get(PREFS_KEY)!)).toEqual({ v: 1, settings: { lowestBid: 1, noTrumpLead: 'bidder' }, speed: 'normal' });
    expect(h.snap().prefs.settings).toEqual({ lowestBid: 1, noTrumpLead: 'bidder' });
    expect(h.saved().settings).toEqual({ lowestBid: 1, noTrumpLead: 'bidder' });
    expect(h.view().settings).toEqual(DEFAULT_SETTINGS);
  });
  it('goes Home without losing the game, and comes back to the same point (6.1)', () => {
    const h = opened(southToLead());
    const saved = h.map.get(SAVE_KEY);
    h.controller.goHome();
    expect(h.snap()).toMatchObject({ screen: 'home', canContinue: true });
    expect(h.map.get(SAVE_KEY)).toBe(saved);
    h.controller.continueGame();
    expect(h.snap()).toMatchObject({ screen: 'table', waitingForTap: false });
    expect(h.view().toAct).toBe(0);
  });
});

describe('the controller: a device that refuses storage', () => {
  it('says so on Home before a game is begun (8.2, 9.4)', () => {
    expect(harness().snap().cannotSave).toBe(false);
    expect(harness({ refuseWrites: true }).snap()).toMatchObject({ screen: 'home', cannotSave: true });
  });
});
```

- [ ] **Step 3: Run the test to see it fail**

Run: `npx vitest run src/app/controller.test.ts`
Expected: FAIL, because `./controller.ts` does not exist.

- [ ] **Step 4: Implement `src/app/controller.ts`, without the computer players for now**

Write the whole `Controller` interface now. In this task `nextHand`, `skipToResult`, `carryOn`, `pause` and `resume` do nothing, `paused` and `waitingForTap` stay `false`, `thinking` stays `null`, and no timer is set. Tasks 6 and 7 fill them in.

- The controller holds the `GameState` (or `null`), the screen, the preferences and the flags. After every change it builds a new `Snapshot` and calls every listener; between changes `getSnapshot()` returns the same object, which is what `useSyncExternalStore` requires. `view` is `viewFor(game, 0)`; `botsFellBack` is `deps.bots.fellBack()`.
- Saving: after every change of the game, one `saveGame`. If it throws, `cannotSave` becomes `true` and the game goes on; if it succeeds, `cannotSave` becomes `false` again.
- `act(action)` is for the human. It does nothing unless the table is showing, the game is not paused, not waiting for a tap and not between hands waiting on `atSafePoint`, and `action` equals an entry of `viewFor(game, 0).legal` (compare the two as JSON). Then it calls `applyAction` inside `try`: an error from the engine changes nothing and never reaches the screen. This one check is what makes a double tap harmless: after the first tap the same card is no longer in `legal`.
- `actAll(actions)` applies several actions as one change: each is checked against `legal` of the state the one before it produced, all are applied to a local copy, and only then is there one save and one new snapshot. If any is not legal, nothing happens.
- `newGame()` deals with `newGame({ seed, settings: prefs.settings, human: 0 })` and shows the table. The seed is `deps.fixedSeed` for the first new game of the session when it is not `null`, and `deps.randomSeed()` every other time. It clears `notice`.
- `continueGame()` shows the table when a game is held. `goHome()` shows Home; a game that is over is forgotten and its save removed, a game in progress is kept.
- `setSettings(settings)` saves the preferences, and when a game is held passes it through the engine's `setSettings` and saves it: the engine applies the new rules from the next hand (spec 5.12). `setSpeed(speed)` saves the preferences. If saving the preferences throws, `cannotSave` becomes `true`.
- At start-up, in this order: `loadPrefs`; one `savePrefs` inside `try`, so that Home can say at once when the device refuses storage; then `loadGame(deps.storage, deps.randomSeed)`. Pass `deps.randomSeed` itself, never the fixed seed: a hand dealt again must not repeat a deal. On `ok` or `redealt` the game is held and the table is shown; `redealt` also sets `notice` and saves the new hand. On `discarded` the notice is set and the save removed. Otherwise the app opens at Home.

- [ ] **Step 5: Run the test to see it pass**

Run: `npx vitest run src/app/controller.test.ts`
Expected: PASS, 14 tests.

- [ ] **Step 6: Commit**

```bash
git add src/app/controller.ts src/app/controller.testkit.ts src/app/controller.test.ts
git commit -m "Add the controller: starting a game, the human's actions and saving"
```

---

### Task 6: The controller: computer turns, pace, between hands, sitting out

**Files:**
- Modify: `src/app/controller.ts`
- Test: `src/app/controller.turns.test.ts`

**Interfaces:**
- Consumes: everything Task 5 consumed.
- Produces: no new name. `PACE` (its values are in Task 5) is now used, and `nextHand()` and `skipToResult()` now work.

- [ ] **Step 1: Write the failing test**

```ts
// src/app/controller.turns.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, decisionSeed, viewFor } from '../engine/index.ts';
import { CONTINUE, LINE_4_2, play, playCards } from '../engine/testkit.ts';
import { PACE } from './controller.ts';
import { harness, opened } from './controller.testkit.ts';
import { midTrick, southSitsOut, southToLead } from './states.ts';
import { SAVE_KEY } from './storage.ts';

/** Sixty steps of one millisecond: far less than one pace delay, and enough for a whole hand without delays. */
async function settle() {
  for (let i = 0; i < 60; i++) await vi.advanceTimersByTimeAsync(1);
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the controller: computer turns', () => {
  it('waits the pace delay, then asks with the seat view, the decision seed and the turn (7.4, 8.2)', async () => {
    const h = harness({ hold: true });
    h.controller.newGame();
    const game = h.saved();
    expect(h.view().toAct).toBe(1);
    await vi.advanceTimersByTimeAsync(899);
    expect(h.asks).toHaveLength(0);
    expect(h.snap().thinking).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(h.asks).toHaveLength(1);
    expect(h.asks[0]).toMatchObject({ view: viewFor(game, 1), seed: decisionSeed(game, 1), turn: 0 });
    expect(h.snap().thinking).toBe(1);
  });
  it('applies the answer, saves, and moves to the next seat', async () => {
    const h = harness();
    h.controller.newGame();
    await vi.advanceTimersByTimeAsync(900);
    expect(h.saved().turn).toBe(1);
    expect(h.view().toAct).toBe(2);
    expect(h.snap().thinking).toBeNull();
  });
  it.each([
    ['relaxed', 1500, 2200], ['normal', 900, 1500], ['fast', 400, 800],
  ] as const)('paces a %s game: %i ms before a computer action, %i ms for a finished trick (6.5)', async (speed, bot, trick) => {
    expect(PACE[speed]).toEqual({ bot, trick });
    const prefs = JSON.stringify({ v: 1, settings: DEFAULT_SETTINGS, speed });
    const h = opened(midTrick(), { hold: true, prefs });
    await vi.advanceTimersByTimeAsync(bot - 1);
    expect(h.asks).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.asks).toHaveLength(1);
    h.asks[0]!.answer();
    await vi.advanceTimersByTimeAsync(bot);
    h.asks[1]!.answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.view().phase).toBe('trickEnd');
    await vi.advanceTimersByTimeAsync(trick - 1);
    expect(h.view().phase).toBe('trickEnd');
    await vi.advanceTimersByTimeAsync(1);
    expect(h.view().phase).toBe('play');
    expect(h.view().tricks).toHaveLength(3);
  });
  it('ignores a tap that lands while the finished trick is still on the table (8.2)', async () => {
    const h = opened(playCards(southToLead(), 'JC 10S 9S 9C'));
    expect(h.view().phase).toBe('trickEnd');
    h.controller.act(play(0, '9D'));
    h.controller.act(CONTINUE);
    expect(h.view().phase).toBe('trickEnd');
    await vi.advanceTimersByTimeAsync(1500);
    expect(h.view()).toMatchObject({ phase: 'play', toAct: 0 });
    h.controller.act(play(0, '9D'));
    expect(h.view().toAct).toBe(1);
  });
  it('does not wait at all with pace off', async () => {
    const h = opened(midTrick(), { pace: 'off' });
    await settle();
    expect(h.view().tricks).toHaveLength(3);
    expect(h.view()).toMatchObject({ phase: 'play', toAct: 0 });
  });
  it('plays a legal action when a computer player answers with one that is not', async () => {
    const h = opened(midTrick(), { hold: true });
    await vi.advanceTimersByTimeAsync(900);
    h.asks[0]!.answer({ type: 'play', seat: 2, card: 0 });
    await vi.advanceTimersByTimeAsync(0);
    expect(h.saved().turn).toBe(midTrick().turn + 1);
    expect(h.view().toAct).toBe(3);
  });
});

describe('the controller: between hands', () => {
  /** South needs 4 to win the game at 27, and makes it. */
  const lastTrickPlayed = () => opened(playCards(southToLead([27, 5]), LINE_4_2));
  it('deals the next hand when the human taps "Next hand" (8.2)', async () => {
    const h = opened(playCards(southToLead(), LINE_4_2));
    await vi.advanceTimersByTimeAsync(1500);
    expect(h.view()).toMatchObject({ phase: 'handEnd', scores: [4, 2], handNumber: 1 });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.view().phase).toBe('handEnd');
    h.controller.nextHand();
    expect(h.view()).toMatchObject({ phase: 'bidding', handNumber: 2, dealer: 0 });
  });
  it('awaits the safe point before dealing, and deals even if it fails', async () => {
    let release: (() => void) | undefined;
    let fail: ((reason: Error) => void) | undefined;
    const atSafePoint = vi.fn<(where: 'home' | 'deal') => Promise<void>>(
      () =>
        new Promise<void>((resolve, reject) => {
          release = resolve;
          fail = reject;
        }),
    );
    const h = opened(playCards(southToLead(), LINE_4_2), { atSafePoint });
    await vi.advanceTimersByTimeAsync(1500);
    h.controller.nextHand();
    h.controller.nextHand();
    await vi.advanceTimersByTimeAsync(5000);
    expect(atSafePoint.mock.calls).toEqual([['deal']]);
    expect(h.view().handNumber).toBe(1);
    release!();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.view().handNumber).toBe(2);
    const again = opened(playCards(southToLead(), LINE_4_2), { atSafePoint });
    await vi.advanceTimersByTimeAsync(1500);
    again.controller.nextHand();
    fail!(new Error('no network'));
    await vi.advanceTimersByTimeAsync(0);
    expect(again.view().handNumber).toBe(2);
  });
  it('shows the game result after the last hand, and keeps it until the player leaves (6.4)', async () => {
    const h = lastTrickPlayed();
    await vi.advanceTimersByTimeAsync(1500);
    expect(h.view()).toMatchObject({ phase: 'handEnd', scores: [31, 7] });
    h.controller.nextHand();
    expect(h.view()).toMatchObject({ phase: 'gameOver', winner: 0 });
    expect(h.snap().canContinue).toBe(false);
    expect(h.saved().hand.phase).toBe('gameOver');
    h.controller.goHome();
    expect(h.snap()).toMatchObject({ screen: 'home', view: null, canContinue: false });
    expect(h.map.has(SAVE_KEY)).toBe(false);
  });
});

describe('the controller: sitting out', () => {
  it('skips to the result without delays, and only for that hand (6.3 step 6)', async () => {
    const h = opened(southSitsOut());
    expect(h.view()).toMatchObject({ sittingOut: 0, phase: 'opinion' });
    const start = Date.now();
    h.controller.skipToResult();
    await settle();
    expect(h.view().phase).toBe('handEnd');
    expect(Date.now() - start).toBeLessThan(PACE.fast.bot);
    h.controller.nextHand();
    expect(h.view()).toMatchObject({ handNumber: 2, toAct: 2 });
    const asked = h.asks.length;
    await vi.advanceTimersByTimeAsync(899);
    expect(h.asks).toHaveLength(asked);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.asks).toHaveLength(asked + 1);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/app/controller.turns.test.ts`
Expected: FAIL, all 12 tests: no computer player is ever asked and no trick is cleared.

- [ ] **Step 3: Implement the computer turns**

The controller has at most one pending timer. After every change it cancels the pending one, publishes the snapshot, and then sets the next one if the game is running. The game is running when the table is showing and it is not paused, not waiting for a tap and not waiting on `atSafePoint`.

- Phase `trickEnd`: after `PACE[prefs.speed].trick` milliseconds, apply the engine's `continue`. Nothing else may clear a trick: `act` refuses `continue` because it is not in the human's `legal`.
- A computer seat to act (any phase except `handEnd` and `gameOver`): after `PACE[prefs.speed].bot` milliseconds, set `thinking` to that seat, publish, and call `deps.bots.ask(viewFor(game, seat), decisionSeed(game, seat), game.turn)`. When the answer comes, use it only if the game is still at the same `turn`. Apply it; if the engine refuses it, apply the first entry of that seat's `legal` instead. A computer player can never stop the game.
- With `deps.pace === 'off'`, or while skipping (below), both delays are 0. They are still timers, so the screen is drawn between steps.
- The spec leaves the pace numbers to this plan. `normal` was chosen so that a hand takes about half a minute; `relaxed` and `fast` are roughly that times 1.6 and times 0.5.
- `nextHand()` works only at phase `handEnd`, and applies `continue`. When `deps.atSafePoint` is given, it is called first, as `deps.atSafePoint('deal')`, and the hand is dealt when its promise settles, whether it resolves or rejects; a hook that throws is treated as settled. While it is pending the controller is busy: `act` is ignored and no timer runs. At phase `gameOver` there is no next hand: the result stays until the player goes Home.
- `skipToResult()` works only while the human sits out a hand that is not finished. Until that hand's result it sets both delays to 0. It ends by itself at `handEnd` or `gameOver`.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/app/controller.test.ts src/app/controller.turns.test.ts`
Expected: PASS, 26 tests.

- [ ] **Step 5: Commit**

```bash
git add src/app/controller.ts src/app/controller.turns.test.ts
git commit -m "Add computer turns, pace, the next hand and skipping to the controller"
```

---

### Task 7: The controller: pausing, hiding, opening the app, and plan 4's hooks

**Files:**
- Modify: `src/app/controller.ts`
- Test: `src/app/controller.resume.test.ts`

**Interfaces:**
- Consumes: everything Task 5 consumed, and `NOTICE_REDEALT`, `NOTICE_DISCARDED` from Task 1.
- Produces: no new name. `pause()`, `resume()` and `carryOn()` now work; `waitingForTap` and `paused` are live; `atSafePoint('home')`, `onGameStarted` and `switchedAt` behave as Task 5's Interfaces block says. `LONG_ABSENCE_MS` is `30_000`.

- [ ] **Step 1: Write the failing test**

```ts
// src/app/controller.resume.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { play } from '../engine/testkit.ts';
import { LONG_ABSENCE_MS } from './controller.ts';
import { harness, opened, pick } from './controller.testkit.ts';
import { handScored, midTrick, southToLead } from './states.ts';
import { NOTICE_DISCARDED, NOTICE_REDEALT, SAVE_KEY } from './storage.ts';
import { whereThingsStand } from './words.ts';

/** Plays the hand out with no delays: the computer players by `pick`, the human by the same rule. */
async function playOut(h: ReturnType<typeof harness>) {
  for (let i = 0; i < 200 && h.view().phase !== 'handEnd'; i++) {
    await vi.advanceTimersByTimeAsync(1);
    if (h.view().legal.length > 0) h.controller.act(pick(h.view(), 7));
  }
  return h.map.get(SAVE_KEY)!;
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the controller: the menu pauses the game', () => {
  it('asks nobody while paused, and starts the delay again on resume (6.1)', async () => {
    const h = opened(midTrick(), { hold: true });
    await vi.advanceTimersByTimeAsync(500);
    h.controller.pause();
    expect(h.snap().paused).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.asks).toHaveLength(0);
    h.controller.resume();
    await vi.advanceTimersByTimeAsync(899);
    expect(h.asks).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.asks).toHaveLength(1);
  });
  it('drops an answer that arrives after the menu was opened, and asks the same question again (8.2)', async () => {
    const h = opened(midTrick(), { hold: true });
    await vi.advanceTimersByTimeAsync(900);
    h.controller.pause();
    expect(h.snap().thinking).toBeNull();
    h.asks[0]!.answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.saved()).toEqual(midTrick());
    h.controller.resume();
    await vi.advanceTimersByTimeAsync(900);
    expect(h.asks).toHaveLength(2);
    expect(h.asks[1]).toMatchObject({ view: h.asks[0]!.view, seed: h.asks[0]!.seed, turn: h.asks[0]!.turn });
    h.asks[1]!.answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.saved().turn).toBe(midTrick().turn + 1);
  });
  it('drops an answer that arrives after "New game", even at the same turn number (8.2)', async () => {
    const h = harness({ hold: true });
    h.controller.newGame();
    await vi.advanceTimersByTimeAsync(900);
    h.controller.newGame();
    expect(h.saved().turn).toBe(0);
    h.asks[0]!.answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.saved().turn).toBe(0);
    await vi.advanceTimersByTimeAsync(900);
    expect(h.asks).toHaveLength(2);
  });
});

describe('the controller: the page is hidden', () => {
  it('never moves while hidden, and carries on by itself after a short absence (6.5)', async () => {
    const h = opened(midTrick());
    h.setHidden(true);
    await vi.advanceTimersByTimeAsync(LONG_ABSENCE_MS);
    expect(h.asks).toHaveLength(0);
    expect(h.saved()).toEqual(midTrick());
    h.setHidden(false);
    expect(h.snap().waitingForTap).toBe(false);
    await vi.advanceTimersByTimeAsync(900);
    expect(h.saved().turn).toBe(midTrick().turn + 1);
  });
  it('waits for a tap after a longer absence (6.5)', async () => {
    const h = opened(midTrick());
    h.setHidden(true);
    await vi.advanceTimersByTimeAsync(LONG_ABSENCE_MS + 1);
    h.setHidden(false);
    expect(LONG_ABSENCE_MS).toBe(30_000);
    expect(h.snap().waitingForTap).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.asks).toHaveLength(0);
    h.controller.carryOn();
    expect(h.snap().waitingForTap).toBe(false);
    await vi.advanceTimersByTimeAsync(900);
    expect(h.asks).toHaveLength(1);
  });
});

describe('the controller: opening the app', () => {
  it('shows the table where things stand and waits for a tap before anyone acts (6.5)', async () => {
    const h = harness({ game: midTrick() });
    expect(h.snap()).toMatchObject({ screen: 'table', waitingForTap: true, canContinue: true, notice: null });
    expect(whereThingsStand(h.view())).toBe("Us 0, Them 0. You bid 4 in spades. North's turn.");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.asks).toHaveLength(0);
    h.controller.carryOn();
    await vi.advanceTimersByTimeAsync(900);
    expect(h.asks).toHaveLength(1);
  });
  it('ignores a tap on a card until the player has tapped to carry on', () => {
    const h = harness({ game: southToLead() });
    h.controller.act(play(0, 'JC'));
    expect(h.saved()).toEqual(southToLead());
    h.controller.carryOn();
    h.controller.act(play(0, 'JC'));
    expect(h.saved().turn).toBe(southToLead().turn + 1);
  });
  it('continues a hand closed in the middle of a trick exactly as it would have gone (8.2, 11.1 item 3)', async () => {
    const straight = await playOut(opened(midTrick(), { pace: 'off' }));
    const closed = opened(midTrick(), { hold: true });
    await vi.advanceTimersByTimeAsync(900);
    expect(closed.snap().thinking).toBe(2);
    expect(closed.saved()).toEqual(midTrick());
    const reopened = harness({ save: closed.map.get(SAVE_KEY)!, pace: 'off' });
    reopened.controller.carryOn();
    expect(await playOut(reopened)).toBe(straight);
    expect(JSON.parse(straight)).toMatchObject({ game: { hand: { phase: 'handEnd' } } });
  });
  it('deals the hand again from a fresh seed when it cannot be carried over, says so, and saves it (9.4)', () => {
    const broken = midTrick();
    broken.hand.hands[1]!.pop();
    // Neither the saved game's seed nor the seed in the page address may deal it: either would repeat a deal.
    const h = harness({ game: broken, fixedSeed: '000102030405060708090a0b0c0d0e0f' });
    expect(h.snap()).toMatchObject({ screen: 'table', waitingForTap: true, notice: NOTICE_REDEALT });
    expect(h.view()).toMatchObject({ phase: 'bidding', handNumber: 1, scores: [0, 0] });
    expect(h.saved().seed).toBe('0000000000000000000000000000000c');
    expect(h.saved().seed).not.toBe(broken.seed);
    h.controller.carryOn();
    expect(h.snap().notice).toBeNull();
  });
  it('removes a save that cannot be read, says so, and opens at Home (9.4)', () => {
    const h = harness({ save: 'not json' });
    expect(h.snap()).toMatchObject({ screen: 'home', view: null, canContinue: false, notice: NOTICE_DISCARDED });
    expect(h.map.has(SAVE_KEY)).toBe(false);
    h.controller.newGame();
    expect(h.snap().notice).toBeNull();
  });
});

describe('the controller: the hooks for plan 4', () => {
  it("reports the safe point 'home' each time Home is shown", async () => {
    const atSafePoint = vi.fn<(where: 'home' | 'deal') => Promise<void>>(() => Promise.resolve());
    const h = harness({ atSafePoint });
    expect(atSafePoint.mock.calls).toEqual([['home']]);
    h.controller.newGame();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.snap().screen).toBe('table');
    h.controller.goHome();
    expect(atSafePoint.mock.calls).toEqual([['home'], ['home']]);
  });
  it('waits at Home for the safe point before "Continue game" or "New game" acts, and ignores its failure (9.3)', async () => {
    let settle: (() => void) | undefined;
    let fail: ((reason: Error) => void) | undefined;
    const atSafePoint = vi.fn<(where: 'home' | 'deal') => Promise<void>>(
      () =>
        new Promise<void>((resolve, reject) => {
          settle = resolve;
          fail = reject;
        }),
    );
    const h = opened(midTrick(), { atSafePoint, hold: true });
    h.controller.goHome();
    h.controller.continueGame();
    await vi.advanceTimersByTimeAsync(5000);
    expect(h.snap().screen).toBe('home');
    settle!();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.snap().screen).toBe('table');
    expect(h.saved()).toEqual(midTrick());
    h.controller.goHome();
    h.controller.newGame();
    await vi.advanceTimersByTimeAsync(5000);
    expect(h.snap().screen).toBe('home');
    expect(h.saved()).toEqual(midTrick());
    fail!(new Error('no network'));
    await vi.advanceTimersByTimeAsync(0);
    expect(h.snap().screen).toBe('table');
    expect(h.view()).toMatchObject({ phase: 'bidding', handNumber: 1, tricks: [] });
    expect(atSafePoint.mock.calls).toEqual([['home'], ['home']]);
  });
  it('reports a game started: a new game, a saved game opened, a game continued from Home', () => {
    const onGameStarted = vi.fn();
    const h = harness({ onGameStarted });
    expect(onGameStarted).toHaveBeenCalledTimes(0);
    h.controller.newGame();
    expect(onGameStarted).toHaveBeenCalledTimes(1);
    h.controller.goHome();
    h.controller.continueGame();
    expect(onGameStarted).toHaveBeenCalledTimes(2);
    harness({ game: midTrick(), onGameStarted });
    expect(onGameStarted).toHaveBeenCalledTimes(3);
  });
});

describe('the controller: opening after a switch to a new version (9.3)', () => {
  it('opens on Home after a switch made at Home, with no tap to carry on', async () => {
    const h = harness({ game: midTrick(), switchedAt: 'home', hold: true });
    expect(h.snap()).toMatchObject({ screen: 'home', canContinue: true, waitingForTap: false });
    h.controller.continueGame();
    expect(h.snap()).toMatchObject({ screen: 'table', waitingForTap: false });
    await vi.advanceTimersByTimeAsync(900);
    expect(h.asks).toHaveLength(1);
  });
  it('deals the next hand at once after a switch made between hands, with no tap to carry on', async () => {
    const h = harness({ game: handScored(), switchedAt: 'deal', hold: true });
    expect(h.snap()).toMatchObject({ screen: 'table', waitingForTap: false, notice: null });
    expect(h.view()).toMatchObject({ phase: 'bidding', handNumber: 2, scores: [4, 2], toAct: 1 });
    expect(h.saved().hand.number).toBe(2);
    await vi.advanceTimersByTimeAsync(900);
    expect(h.asks).toHaveLength(1);
  });
  it('opens as it always does when a switch between hands finds any other saved state, or none', () => {
    const mid = harness({ game: midTrick(), switchedAt: 'deal' });
    expect(mid.snap()).toMatchObject({ screen: 'table', waitingForTap: true });
    expect(mid.saved()).toEqual(midTrick());
    expect(harness({ switchedAt: 'deal' }).snap()).toMatchObject({ screen: 'home', view: null });
    expect(harness({ game: handScored(), switchedAt: null }).snap()).toMatchObject({ waitingForTap: true });
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/app/controller.resume.test.ts`
Expected: FAIL. Most of the 16 tests fail: the game does not pause, does not stop while hidden, does not wait for a tap when opened, and takes no notice of `atSafePoint` at Home or of `switchedAt`.

- [ ] **Step 3: Implement pausing, hiding and opening**

- Keep a counter, the generation. Every time the pending timer is cancelled (so on every change, pause, hide and new game) the counter goes up by one and `thinking` becomes `null`. A computer player's answer is used only if the counter is what it was when the question was asked, as well as the `turn`. This is what drops an answer that arrives after the menu was opened or after "New game" (a new game can be at the same `turn` number). The question is asked again, with the same view and seed, when the game runs again.
- `pause()` and `resume()` set `paused` and start over as after any change: a resumed game waits the full delay again. Calling either twice changes nothing.
- The game does not run while `deps.isHidden()` is true. `deps.onVisibilityChange` tells the controller when that changes. On hiding, note `deps.now()`. On showing again, if more than `LONG_ABSENCE_MS` passed and a game in progress is on the table, set `waitingForTap`; after a shorter absence the game carries on by itself.
- When the app opens on a game in progress, `waitingForTap` is `true`: the table shows where things stand and nobody acts (spec 6.5). `carryOn()` clears `waitingForTap` and `notice` and the game runs. A game that was already over when saved opens on its result with nothing to wait for.
- The thirty seconds are the designer's choice for the spec's "a long absence": long enough that a glance at a message does not interrupt the game.
- Each time Home is shown, at start-up included, call `deps.atSafePoint('home')` and keep its promise for as long as it is pending. While it is pending, `continueGame()` and `newGame()` called at Home do nothing yet: they run when it settles, if Home is still showing. A rejection, or a hook that throws, counts as settled. This is the same waiting that `nextHand()` does before a deal, and for the same reason: an update must never land a player in the middle of a hand (spec 9.3). If the page reloads while a tap is waiting, the tap is lost and the player is on Home again; that is accepted. Called from the table (the game-over panel, the menu), `newGame()` runs at once.
- `deps.onGameStarted` is called by `newGame()`, by `continueGame()` when the game is in progress, and at start-up when a game in progress is opened on the table.
- `deps.switchedAt` changes only how the app opens. `'home'`: a saved game is loaded and held, but the app opens on Home, `waitingForTap` is false and `onGameStarted` is not called until "Continue game". `'deal'`, when the saved game is at phase `handEnd`: the table is shown, the engine's `continue` is applied at once and the result saved, and `waitingForTap` is false, so the computer players act as usual. That is the deal "Next hand" was waiting for when the switch was made, and the player is not asked to tap through the result a second time (spec 9.3: the player is never asked to do anything). `'deal'` with any other saved state or with none, and `null`: the app opens as described above.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/app/controller.test.ts src/app/controller.turns.test.ts src/app/controller.resume.test.ts`
Expected: PASS, 42 tests.

- [ ] **Step 5: Commit**

```bash
git add src/app/controller.ts src/app/controller.resume.test.ts
git commit -m "Pause, hide and reopen the game safely, and add the hooks for updates"
```

---

### Task 8: The browser's side, the app shell and Home

**Files:**
- Create: `src/app/browser.ts`, `src/ui/App.tsx`, `src/ui/Home.tsx`, `src/ui/Sheets.tsx`, `src/ui/shell.css`, `src/ui/testkit.tsx`
- Modify: `src/main.tsx`, `index.html`
- Delete: `src/App.tsx`, `src/App.test.tsx` (plan 1's placeholder)
- Test: `src/app/browser.test.ts`, `src/ui/Home.test.tsx`

**Interfaces:**
- Consumes: `createController`, `Controller`, `ControllerDeps`, `Snapshot` (Task 5); `createBots`, `WorkerLike`, `BotReply` (Task 4); `KeyValue`, `DEFAULT_PREFS` (Task 1); `LABELS`, `CANNOT_SAVE_LINE`, `abandonLine` (Tasks 2 and 3).
- Produces, from `src/app/browser.ts`:
  - `addressHooks(search: string): { fixedSeed: string | null; pace: 'normal' | 'off' }`: the page address hooks of spec 8.2. `?seed=<32 lower-case hex characters>` fixes the deal of the first new game; `?pace=off` removes the delays. Anything else is ignored. The browser tests of this plan and of plan 5 open the app with `?seed=...&pace=off`.
  - `randomSeed(): string`: 32 lower-case hex characters from 16 bytes of `crypto.getRandomValues`
  - `deviceStorage(): KeyValue`: `window.localStorage`, or, where the browser throws on reaching for it, an object whose `getItem` returns `null` and whose `setItem` throws
  - `browserDeps(): ControllerDeps`: everything the controller needs from a real browser
- Produces, from `src/ui/App.tsx`: `App({ controller, homeNotes }: { controller: Controller; homeNotes: ReactNode })`. `homeNotes` is plan 4's seam: whatever it is given is shown on Home inside `<div data-testid="home-notes">`, below the buttons. This plan passes `null`.
- Produces, from `src/ui/Home.tsx`: `Home(props: HomeProps)`, with `interface HomeProps { snap: Snapshot; covered: boolean; homeNotes: ReactNode; onNewGame(): void; onContinue(): void; onHowToPlay(): void; onSettings(): void }`. On screen: `<main class="home" data-testid="home">`, which scrolls up and down when its content is taller than the screen; the heading `Pepper`; and buttons named `Continue game` (only when `snap.canContinue`), `New game`, `How to play` and `Settings`, in that order.
- Produces, from `src/ui/Sheets.tsx`: `Sheet({ title, onClose, children })`, a panel over the whole screen with `role="dialog"`, `aria-modal="true"` and `aria-label={title}`; and `NewGameSheet({ view, onConfirm, onClose })`, the dialog named `New game` with buttons `Start a new game` and `Keep playing`.
- Produces, from `src/ui/shell.css`: the page shell, with the page background `#0b5d3b` and white text. Plan 4 gives the same colour to the manifest and the browser bars, and tests for it.
- Produces, from `src/ui/testkit.tsx`, for the component tests of Tasks 8 to 12: `fakeController(initial: Partial<Snapshot> = {})`, returning `{ controller, calls, sent, set }`, and `renderTable(game: GameState, patch: Partial<Snapshot> = {})`, which renders `App` at the table on that game as seat 0 sees it and returns the fake.

- [ ] **Step 1: Write the failing test of the browser's side**

```ts
// src/app/browser.test.ts
import { describe, expect, it } from 'vitest';
import { addressHooks, randomSeed } from './browser.ts';

describe('the page address hooks (8.2)', () => {
  it.each([
    ['', null, 'normal'], ['?seed=000102030405060708090a0b0c0d0e0f&pace=off', '000102030405060708090a0b0c0d0e0f', 'off'], ['?pace=off', null, 'off'],
    ['?seed=000102030405060708090A0B0C0D0E0F', null, 'normal'], ['?seed=0001&pace=fast', null, 'normal'],
  ] as const)('reads %j', (search, fixedSeed, pace) => {
    expect(addressHooks(search)).toEqual({ fixedSeed, pace });
  });
});

describe('the seed of a new game (8.3)', () => {
  it('is 32 lower-case hex characters, different each time', () => {
    const a = randomSeed();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(randomSeed()).not.toBe(a);
  });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/app/browser.test.ts`
Expected: FAIL, because `./browser.ts` does not exist.

- [ ] **Step 3: Implement `src/app/browser.ts`**

`browserDeps()` returns `storage: deviceStorage()`, `bots: createBots(makeWorker)`, `timers` on `window.setTimeout` and `window.clearTimeout`, `randomSeed`, `now: () => Date.now()`, `isHidden: () => document.visibilityState === 'hidden'`, `onVisibilityChange` on the document's `visibilitychange` event, and the two entries of `addressHooks(window.location.search)`. It gives no `atSafePoint`, no `onGameStarted` and no `switchedAt`: plan 4 supplies all three.

`makeWorker` must create the worker with exactly this expression. Vite recognises this form, bundles the worker as its own file and gives it an address relative to the app:

```ts
const worker = new Worker(new URL('./botWorker.ts', import.meta.url), { type: 'module' });
```

Wrap it in a `WorkerLike` whose `onmessage` and `onerror` are called from the real worker's two handlers.

Run: `npx vitest run src/app/browser.test.ts`
Expected: PASS, 6 tests.

- [ ] **Step 4: Write the fake controller for component tests**

Create `src/ui/testkit.tsx` with two exports. The tests of Tasks 8 to 12 fix what they do.

- `fakeController(initial: Partial<Snapshot> = {})` returns `{ controller, calls, sent, set }`:
  - `controller` is a `Controller`. Its snapshot starts as `{ screen: 'table', view: null, canContinue: true, prefs: DEFAULT_PREFS, paused: false, waitingForTap: false, thinking: null, cannotSave: false, botsFellBack: false, notice: null }` with `initial` spread over it. `getSnapshot()` returns it, and `subscribe` keeps the listener and returns a function that removes it. Every other method only records its call.
  - `calls` is the array of calls recorded, each as `[name, ...arguments]`, for example `['act', { type: 'pass', seat: 0 }]`.
  - `sent()` returns `calls` without the `pause` and `resume` entries, which every opening and closing of a panel causes.
  - `set(patch: Partial<Snapshot>)` makes a new snapshot object with the patch over the old one, then calls every listener inside Testing Library's `act`.
- `renderTable(game: GameState, patch: Partial<Snapshot> = {})` makes `fakeController({ view: viewFor(game, 0), ...patch })`, renders `<App controller={fake.controller} homeNotes={null} />` with Testing Library's `render`, and returns the fake.

- [ ] **Step 5: Write the failing test of Home**

```tsx
// src/ui/Home.test.tsx
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { viewFor } from '../engine/index.ts';
import { handScored } from '../app/states.ts';
import { App } from './App.tsx';
import { fakeController } from './testkit.tsx';

const atHome = { screen: 'home', view: null, canContinue: false } as const;
const withSavedGame = { screen: 'home', view: viewFor(handScored([14, 9]), 0), canContinue: true } as const;

describe('Home (6.1)', () => {
  it('shows the name of the game, New game, How to play and Settings', () => {
    render(<App controller={fakeController(atHome).controller} homeNotes={null} />);
    expect(screen.getByRole('heading', { name: 'Pepper' })).toBeVisible();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['New game', 'How to play', 'Settings']);
  });
  it('offers Continue game, with New game beside it, when a game is saved', () => {
    const fake = fakeController(withSavedGame);
    render(<App controller={fake.controller} homeNotes={null} />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Continue game', 'New game', 'How to play', 'Settings']);
    fireEvent.click(screen.getByRole('button', { name: 'Continue game' }));
    expect(fake.sent()).toEqual([['continueGame']]);
  });
  it('asks before New game abandons a saved game, and shows its score (6.1)', () => {
    const fake = fakeController(withSavedGame);
    render(<App controller={fake.controller} homeNotes={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'New game' }));
    const dialog = screen.getByRole('dialog', { name: 'New game' });
    expect(dialog).toHaveTextContent('Start a new game? The game in progress will be abandoned at Us 18, Them 11.');
    expect(fake.sent()).toEqual([]);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep playing' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'New game' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start a new game' }));
    expect(fake.sent()).toEqual([['newGame']]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('says when games cannot be saved on this device (8.2)', () => {
    render(<App controller={fakeController({ ...atHome, cannotSave: true }).controller} homeNotes={null} />);
    expect(screen.getByText('Games cannot be saved on this device.')).toBeVisible();
  });
  it('shows the notes of the app shell below its buttons', () => {
    render(<App controller={fakeController(atHome).controller} homeNotes={<p>Ready to play offline</p>} />);
    expect(within(screen.getByTestId('home-notes')).getByText('Ready to play offline')).toBeVisible();
  });
});
```

- [ ] **Step 6: Run it to see it fail**

Run: `npx vitest run src/ui/Home.test.tsx`
Expected: FAIL, because `./App.tsx` under `src/ui/` does not exist.

- [ ] **Step 7: Implement the shell and Home**

`src/ui/App.tsx`:
- Read the snapshot with `useSyncExternalStore(controller.subscribe, controller.getSnapshot)`.
- Keep one piece of state, the open panel: `'menu' | 'thisHand' | 'scoreSheet' | 'howToPlay' | 'settings' | 'newGame' | null`. In this task only `'newGame'` shows anything; Tasks 9 to 12 add the table and the other panels.
- "New game" starts a game at once when `snap.canContinue` is false. When it is true it opens `NewGameSheet`, which shows `abandonLine(view.scores)`; `Start a new game` closes the sheet and calls `controller.newGame()`, and `Keep playing` only closes it (spec 6.1).
- While a panel is open the screen under it gets `covered`, and an effect calls `controller.pause()`; when none is open it calls `controller.resume()`.
- The outer element is `<div class="app">`.

`src/ui/Home.tsx` is described in Interfaces. The main action (`Continue game` when it is there, otherwise `New game`) has the class `btn primary`. Below the buttons come `snap.notice` and, when `snap.cannotSave`, `CANNOT_SAVE_LINE`, each in a `<p role="status">`, then the `home-notes` element. The root carries `data-covered={covered}`.

`Sheet` moves focus into itself when it opens, gives focus back to where it was when it closes, and calls `onClose` on the Escape key. Its head holds the title as an `<h2>` and a `Close` button; its body scrolls up and down when its content is taller than the screen. Home scrolls in the same way, so that whatever plan 4 puts in `home-notes` can always be brought into view on the smallest phone. Nothing else scrolls, and the table never does.

`src/ui/shell.css` starts with the page shell of spec 9.5. A browser test in Task 14 reads these values back:

```css
html { height: 100%; overflow: hidden; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
body { position: fixed; inset: 0; margin: 0; overflow: hidden; overscroll-behavior: none; touch-action: manipulation; background: #0b5d3b; color: #fff; }
#root { display: flex; align-items: center; justify-content: center; height: 100%; }
/* Chrome 100 to 107 have no dvh unit, so the percentage above is the rule and this only refines it. */
@supports (height: 100dvh) { #root { height: 100dvh; } }
.app {
  position: relative; box-sizing: border-box; width: 100%; max-width: 560px; height: 100%; max-height: 900px;
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
}
/* A phone on its side uses the whole width. */
@media (orientation: landscape) and (max-height: 500px) { .app { max-width: none; } }
[data-covered='true'] { visibility: hidden; }
.btn { box-sizing: border-box; min-width: 44px; min-height: 44px; }
/* Home may scroll up and down, like the body of a sheet, so that a long note below its buttons can be read. */
.home { box-sizing: border-box; height: 100%; overflow-y: auto; overscroll-behavior: contain; }
.sheet { position: absolute; inset: 0; display: flex; flex-direction: column; background: #0b5d3b; }
.sheet-body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
```

The page background and the two scrolling rules above are fixed. The rest of the file is appearance and is the implementer's: a `.visually-hidden` class (1 pixel, clipped) for text only a screen reader gets, a visible `:focus-visible` outline, a column of buttons (`.stack`), and colours. Every pair of text and background must reach a contrast of 4.5 to 1; Task 16 scans for it. A pressed button must differ by more than colour, for example by an underline.

`index.html`: the viewport line becomes `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />`, so that the `env(safe-area-inset-*)` paddings take effect on a phone with a notch.

`src/main.tsx` becomes:

```tsx
// src/main.tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { browserDeps } from './app/browser.ts';
import { createController } from './app/controller.ts';
import { App } from './ui/App.tsx';
import './ui/shell.css';

const controller = createController(browserDeps());
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App controller={controller} homeNotes={null} />
  </StrictMode>,
);
```

Delete plan 1's placeholder: `git rm src/App.tsx src/App.test.tsx`

- [ ] **Step 8: Run the tests and the build**

Run: `npx vitest run src/ui/Home.test.tsx`
Expected: PASS, 5 tests.

Run: `npm run build`
Expected: it succeeds, and `dist/assets/` holds three files: the app's script, its stylesheet, and a script whose name starts with `botWorker`.

- [ ] **Step 9: Commit**

```bash
git add src/app/browser.ts src/app/browser.test.ts src/ui/App.tsx src/ui/Home.tsx src/ui/Sheets.tsx src/ui/shell.css src/ui/testkit.tsx src/ui/Home.test.tsx src/main.tsx index.html
git commit -m "Add the app shell, Home and the browser's side of the controller"
```

---

### Task 9: The table and the human's hand

**Files:**
- Create: `src/ui/Card.tsx`, `src/ui/Table.tsx`, `src/ui/table.css`
- Modify: `src/ui/App.tsx`, `src/main.tsx`
- Test: `src/ui/Table.test.tsx`

**Interfaces:**
- Consumes (plan 1): `sortHand`, `cardCode`, `suitOf` and the types `Card`, `Seat`, `SeatView`, `Trump`. From `words.ts`: `scoreLine`, `GAME_TO`, `LABELS`, `seatLabel`, `seatName`, `seatNotes`, `trickSeats`, `trumpLine`, `promptLine`, `whyNotPlayable`, `cardName`, `bowerMark`, `rankLabel`, `SUIT_SYMBOLS`, `MUST_PLAY_CLUBS`.
- Produces, from `src/ui/Card.tsx`: `type CardState = 'playable' | 'choosable' | 'dimmed' | 'idle'`; `CardFace({ card, trump })`, the rank, the suit symbol and the bower mark; `Hand(props: HandProps)` with `interface HandProps { cards: Card[]; trump: Trump | null; stateOf(card: Card): CardState; selected: Card | null; fromPartner: Card | null; onTap(card: Card): void }`.
- Produces, from `src/ui/Table.tsx`: `Table(props: TableProps)` with `interface TableProps { snap: Snapshot; controller: Controller; covered: boolean; onMenu(): void; onScoreSheet(): void }`.
- Produces these hooks for tests, which the browser tests of this plan and of plans 4 and 5 rely on:
  - `data-testid`: `table` (also carries `data-phase` and `data-covered`), `score-strip`, `menu-button`, `seat-0` to `seat-3` (each carries `data-turn`), `centre`, `trick-area`, `trump-line`, `hand`, `prompt`
  - `data-region` on the six regions that must never overlap: `strip`, `seat` (four of them), `centre`, `trump`, `hand`, `prompt`
  - each card in the hand is a `<button>` with `data-card` (its code, such as `JS`), `data-state` (a `CardState`) and `data-selected`
  - each card in the trick area is an element with `role="img"` that carries `data-card` (its code), `data-led` and `data-wins`. The reload test of Task 13 reads the trick back through `[data-testid="trick-area"] [data-card]`.
  - the menu button is a `<button>` whose accessible name is `Menu`

- [ ] **Step 1: Write the failing test**

```tsx
// src/ui/Table.test.tsx
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { type GameState } from '../engine/index.ts';
import { decide, discard, handover, opinion, partner, play, playCards, run, trump } from '../engine/testkit.ts';
import { midTrick, southMustDeclare, southMustFollow, southToLead } from '../app/states.ts';
import { renderTable } from './testkit.tsx';

const cards = () => within(screen.getByTestId('hand')).getAllByRole('button');
const codes = () => cards().map((card) => card.getAttribute('data-card'));
const card = (code: string) => cards().find((c) => c.getAttribute('data-card') === code)!;
const turnSignals = () => [...document.querySelectorAll('[data-turn="true"]')].map((el) => el.getAttribute('data-testid'));
/** South took a card: the 9 of diamonds went out, North's 9 of spades came in, and West and East chose to play. */
const southTookACard = (): GameState =>
  run(southMustDeclare(), trump(0, 0), partner(0, 'card'), discard(0, '9D'), handover(2, '9S'), opinion(1, 'maybe'), decide(3, true));

describe('the hand (6.2)', () => {
  it('is sorted with trump first and the left bower among the trumps', () => {
    renderTable(southToLead());
    expect(codes()).toEqual(['JS', 'JC', 'AS', 'KS', 'AH', '9D']);
  });
  it('marks both bowers, in words and in the spoken name (6.2, 6.7)', () => {
    renderTable(southToLead());
    expect(card('JS')).toHaveAccessibleName('Jack of spades, right bower');
    expect(card('JS')).toHaveTextContent('Right');
    expect(card('JC')).toHaveAccessibleName('Jack of clubs, left bower');
    expect(card('JC')).toHaveTextContent('Left');
    expect(card('AH')).toHaveAccessibleName('Ace of hearts');
  });
  it('raises the cards that may be played and dims the others, not by colour alone (6.2, 6.7)', () => {
    renderTable(southMustFollow());
    expect(card('AH')).toHaveAttribute('data-state', 'playable');
    expect(card('AH')).toHaveAttribute('aria-disabled', 'false');
    for (const code of ['JS', 'JC', 'AS', 'KS', '9D']) {
      expect(card(code)).toHaveAttribute('data-state', 'dimmed');
      expect(card(code)).toHaveAttribute('aria-disabled', 'true');
    }
  });
  it('plays a card with one tap (6.2)', () => {
    const fake = renderTable(southMustFollow());
    fireEvent.click(card('AH'));
    expect(fake.sent()).toEqual([['act', play(0, 'AH')]]);
  });
  it('does not play a card that cannot be played, and says why in one line (6.2)', () => {
    const fake = renderTable(southMustFollow());
    fireEvent.click(card('AS'));
    expect(fake.sent()).toEqual([]);
    expect(screen.getByTestId('prompt')).toHaveTextContent('Hearts were led, so you must play a heart.');
  });
  it('marks the card that came from North for the rest of the hand (6.2)', () => {
    renderTable(playCards(southTookACard(), 'JC'));
    expect(card('9S')).toHaveAccessibleName('9 of spades, from North');
    expect(card('9S')).toHaveTextContent('N');
  });
});

describe('the table (6.2)', () => {
  it('shows the score strip, the game target and the menu button', () => {
    renderTable(southToLead([14, 9]));
    expect(screen.getByTestId('score-strip')).toHaveTextContent('Us 14 · Them 9');
    expect(screen.getByText('Game to 30')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Menu' })).toBeVisible();
  });
  it.each([
    ['the human', southToLead(), 'seat-0'], ['a computer player', midTrick(), 'seat-2'],
  ])('shows exactly one signal of whose turn it is: %s', (_who, game, seat) => {
    renderTable(game);
    expect(turnSignals()).toEqual([seat]);
  });
  it('gives each player a fixed spot in the trick and marks the card that was led', () => {
    renderTable(midTrick());
    const trick = screen.getByTestId('trick-area');
    expect(within(trick).getByRole('img', { name: 'You: 9 of diamonds, led' })).toBeVisible();
    expect(within(trick).getByRole('img', { name: 'West: Ace of diamonds' })).toBeVisible();
    expect(trick.querySelectorAll('[data-led="true"]')).toHaveLength(1);
  });
  it('marks the winning card of a finished trick while it stays on the table', () => {
    renderTable(playCards(southToLead(), 'JC 10S 9S 9C'));
    const trick = screen.getByTestId('trick-area');
    expect(within(trick).getByRole('img', { name: 'You: Jack of clubs, left bower, led, wins' })).toHaveTextContent('wins');
    expect(trick.querySelectorAll('[data-wins="true"]')).toHaveLength(1);
    expect(turnSignals()).toEqual([]);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/ui/Table.test.tsx`
Expected: FAIL: nothing is shown at the table yet, so no element has the test id `hand`.

- [ ] **Step 3: Implement the card, the hand and the table**

`App` now shows `Table` when `snap.screen === 'table'` and `snap.view` is not `null`, with `onMenu` and `onScoreSheet` opening the panels `'menu'` and `'scoreSheet'` (which Task 12 fills in). `src/main.tsx` gains the line `import './ui/table.css';`.

The table, from top to bottom (spec 6.2):

- The strip: the score as a `<button data-testid="score-strip">` reading `scoreLine(view.scores)`, with the hidden words `. Score sheet` after it so that its spoken name says what it opens; `GAME_TO`; and the menu button.
- Seats 2, 1 and 3 around the centre, and seat 0 above the human's hand. A seat shows `seatLabel(seat)`, each of `seatNotes(view, seat)`, and for the three computer seats one card back for each card held (`view.cardCounts`), inside an element with `role="img"` and the name `6 cards`. `data-turn` is `true` on the seat that is to act, and that is the only signal of whose turn it is.
- The centre. During `play` and `trickEnd` it is the trick area: four fixed spots, North above, West left, East right, the human below. Find whose card is whose with `trickSeats`. Each card played is an element with `role="img"` and the name `West: Ace of diamonds`, with `, led` added on the first card and `, wins` on the winner's once the trick is finished; the same two words are also written on the card, and it carries `data-card` with its code, `data-led` and `data-wins`. Before the first lead in clubs the area also shows `MUST_PLAY_CLUBS`. Tasks 10 and 11 fill the centre in the other phases.
- The trump line, `trumpLine(view)`.
- The hand: `sortHand(view.hand, view.trump)`, so trump comes first with the left bower among the trumps. A card is `playable` when the human is to play and `view.legal` holds a `play` action for it, `dimmed` when the human is to play and it does not, and `idle` at every other time. Idle and dimmed cards carry `aria-disabled="true"` but stay real buttons, so that a tap on one can be answered.
- A tap on a playable card calls `controller.act` with the action taken from `view.legal`. A tap on any other card during the play phase plays nothing and puts `whyNotPlayable(view, card)` in the prompt line until the view changes.
- The prompt line, `promptLine(view)`, in a `<p>` that keeps its height when the text is short.

A card's face shows `rankLabel`, the suit symbol and, on a bower, the word `Right` or `Left`. Its spoken name is `cardName(card, trump)` in a `.visually-hidden` span beside a face marked `aria-hidden="true"`: hidden text rather than `aria-label`, so that the name and the label cannot disagree. The card that came from North (`view.handedOver`, when the human is the bidder) shows a small `N` and has `, from North` added to its spoken name, for the rest of the hand.

`src/ui/table.css`. These are the decisions; colours and type are the implementer's.

```css
/* Upright: strip, North, then West | centre | East, then the human's own block. */
.table {
  display: grid; height: 100%; box-sizing: border-box;
  grid-template-areas: 'strip strip strip' 'north north north' 'west centre east' 'side side side';
  grid-template-rows: 44px auto minmax(0, 1fr) auto;
  grid-template-columns: 52px minmax(0, 1fr) 52px;
}
.centre { display: flex; flex-direction: column; justify-content: center; min-width: 0; min-height: 0; }
.trick { display: grid; grid-template: 1fr 1fr 1fr / 1fr 1fr 1fr; place-items: center; min-height: 160px; }
/* Six cards side by side, none over another: each at least 44 wide (6 x 44 + 5 x 4 = 284, inside 320) and at most 64. */
.hand { display: grid; grid-template-columns: repeat(6, minmax(44px, 64px)); gap: 4px; justify-content: center; min-height: 64px; }
.card { box-sizing: border-box; min-width: 44px; height: 64px; border: 1px solid; }
.card.small { width: 44px; height: 50px; }
/* Playable cards are raised and the others dimmed: position as well as shade (spec 6.2, 6.7). */
.card[data-state='playable'], .card[data-selected='true'] { border-width: 3px; transform: translateY(-8px); }
.card[data-state='dimmed'] { opacity: 0.45; }
/* The only movement in the app, and only for people who have not asked for less (spec 6.6). */
@media (prefers-reduced-motion: no-preference) { .card { transition: transform 120ms ease-out; } }
/* A phone on its side: the table on the left, the human's own block in a column on the right. */
@media (orientation: landscape) and (max-height: 500px) {
  .table {
    grid-template-areas: 'strip strip strip strip' 'north north north side' 'west centre east side';
    grid-template-rows: 44px auto minmax(0, 1fr);
    grid-template-columns: 52px minmax(0, 1fr) 52px 300px;
  }
}
```

The score button and the menu button are at least 44 by 44. The seat whose turn it is gets a pointer before its name (`'\25B8\FE0E '` as `::before` content) and a filled label, so the signal is not colour alone. Hearts and diamonds are red, and every card also shows its suit symbol.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/ui/Table.test.tsx`
Expected: PASS, 11 tests.

- [ ] **Step 5: Commit**

```bash
git add src/ui/Card.tsx src/ui/Table.tsx src/ui/table.css src/ui/Table.test.tsx src/ui/App.tsx src/main.tsx
git commit -m "Add the table: score strip, seats, the trick and the human's hand"
```

---

### Task 10: The centre panel before the first lead

**Files:**
- Create: `src/ui/Panels.tsx`, `src/ui/draft.ts`
- Modify: `src/ui/Table.tsx`
- Test: `src/ui/Panels.test.tsx`

**Interfaces:**
- Consumes, from `words.ts`: `PASS`, `bidButton`, `bidPrompt`, `pepperConfirm`, `trumpButton`, `trumpNote`, `chosenTrump`, `BRING_PARTNER`, `TAKE_A_CARD`, `TAKE_A_CARD_NOTE`, `BIG_PEPPER_ALONE`, `CHOOSE_DISCARD`, `CHOOSE_HAND_OVER`, `discardButton`, `handOverButton`, `decideOptions`, `thisHandLines`, `LABELS`.
- Produces, from `src/ui/draft.ts`:
  - `interface Draft { hand: number; step: 'trump' | 'partner' | 'discard'; trump: Trump | null; mode: 'together' | 'card' | null; discard: Card | null }`: the bidder's choices so far, kept on the screen and not sent
  - `startDraft(view: SeatView): Draft`: starts at the step the engine is at, so a game saved part-way through a declaration opens at the right step
  - `draftActions(view: SeatView, draft: Draft): Action[] | null`: the actions still to send, in order, or `null` while a choice is missing
- Produces, from `src/ui/Panels.tsx`: `BidPanel({ view, onCall })`, `DeclarePanel({ view, draft, onDraft, onConfirm })`, `HandOverPanel({ card, onConfirm })`, `DecidePanel({ view, onDecide })`, `StoryPanel({ view })`.
- Produces these `data-testid` values inside `centre`: `bid-panel`, `pepper-confirm`, `declare-trump`, `declare-partner`, `declare-discard`, `handover-panel`, `decide-panel`, `story`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/ui/Panels.test.tsx
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { bid, decide, discard, handover, pass, partner, trump } from '../engine/testkit.ts';
import { firstToSpeak, forcedDealer, southDecides, southHandsOver, southMustDeclare } from '../app/states.ts';
import { renderTable } from './testkit.tsx';

const centre = () => within(screen.getByTestId('centre'));
const buttons = () =>
  centre()
    .getAllByRole('button')
    .map((b) => b.textContent);
const tap = (name: string | RegExp) => fireEvent.click(centre().getByRole('button', { name }));
const handCodes = () =>
  within(screen.getByTestId('hand'))
    .getAllByRole('button')
    .map((c) => c.getAttribute('data-card'));
const handCard = (code: string) => screen.getByTestId('hand').querySelector(`[data-card="${code}"]`)!;

describe('bidding (6.3 step 2)', () => {
  it('has one button per allowed bid plus Pass, and says one call each', () => {
    renderTable(firstToSpeak());
    expect(buttons()).toEqual(['Pass', '3', '4', '5', 'Little pepperall six tricks · 7', 'Big pepperall six, alone · 14']);
    expect(screen.getByTestId('centre')).toHaveTextContent('No bid yet. Your call. One call each.');
  });
  it('takes Pass and a number with one tap', () => {
    const fake = renderTable(firstToSpeak());
    tap('Pass');
    tap('4');
    expect(fake.sent()).toEqual([
      ['act', pass(0)], ['act', bid(0, 4)],
    ]);
  });
  it('asks before a pepper and spells out the stakes', () => {
    const fake = renderTable(firstToSpeak());
    tap(/^Little pepper/);
    expect(fake.sent()).toEqual([]);
    expect(screen.getByTestId('centre')).toHaveTextContent(
      'Little pepper: your side must take all six tricks. Make it and you gain 7 and they lose 7. Lose one trick and you lose 7 and they gain 7.',
    );
    tap('Back');
    expect(buttons()).toHaveLength(6);
    tap(/^Big pepper/);
    expect(screen.getByTestId('centre')).toHaveTextContent(
      'Big pepper: you play alone and must take all six tricks. Make it and you gain 14 and they lose 14. Lose one trick and you lose 14 and they gain 14.',
    );
    tap('Bid big pepper');
    expect(fake.sent()).toEqual([['act', bid(0, 7)]]);
  });
  it('has no Pass for the forced dealer, and says why', () => {
    renderTable(forcedDealer());
    expect(buttons()).not.toContain('Pass');
    expect(screen.getByTestId('centre')).toHaveTextContent('You are the dealer and the others all passed, so you must bid. One call each.');
  });
});

describe("the bidder's declaration (6.3 step 3)", () => {
  it('offers the five trumps, and says what no trump and clubs change', () => {
    renderTable(southMustDeclare());
    expect(buttons()).toEqual(['Spades ♠︎', 'Hearts ♥︎', 'Diamonds ♦︎', 'Clubs ♣︎they must play', 'No trumpWest leads']);
  });
  it('re-sorts the hand to show the trump chosen, and Back returns to the step before', () => {
    const fake = renderTable(southMustDeclare());
    expect(handCodes()).toEqual(['AS', 'KS', 'JS', 'AH', '9D', 'JC']);
    tap(/^Hearts/);
    expect(handCodes()).toEqual(['AH', 'AS', 'KS', 'JS', '9D', 'JC']);
    expect(screen.getByTestId('centre')).toHaveTextContent('You named hearts.');
    tap('Back');
    tap(/^Spades/);
    expect(handCodes()).toEqual(['JS', 'JC', 'AS', 'KS', 'AH', '9D']);
    expect(fake.sent()).toEqual([]);
  });
  it('sends trump and partner together, and nothing before that', () => {
    const fake = renderTable(southMustDeclare());
    tap(/^Spades/);
    expect(fake.sent()).toEqual([]);
    tap('Bring partner along');
    expect(fake.sent()).toEqual([['actAll', [trump(0, 0), partner(0, 'together')]]]);
  });
  it('raises the card tapped, names it on the button, and lets the choice change', () => {
    const fake = renderTable(southMustDeclare());
    tap(/^Spades/);
    tap(/^Take a card/);
    expect(centre().queryByRole('button', { name: /^Discard/ })).toBeNull();
    fireEvent.click(handCard('AH'));
    expect(handCard('AH')).toHaveAttribute('data-selected', 'true');
    expect(centre().getByRole('button', { name: 'Discard ace of hearts' })).toBeVisible();
    fireEvent.click(handCard('9D'));
    expect(handCard('AH')).toHaveAttribute('data-selected', 'false');
    expect(fake.sent()).toEqual([]);
    tap('Discard 9 of diamonds');
    expect(fake.sent()).toEqual([['actAll', [trump(0, 0), partner(0, 'card'), discard(0, '9D')]]]);
  });
  it('replaces the second step with one line on big pepper', () => {
    const fake = renderTable(southMustDeclare(7));
    tap(/^Spades/);
    expect(screen.getByTestId('centre')).toHaveTextContent('Big pepper: you play alone. No card is passed and your partner sits out.');
    expect(buttons()).toEqual(['Play alone', 'Back']);
    tap('Play alone');
    expect(fake.sent()).toEqual([['actAll', [trump(0, 0)]]]);
  });
});

describe('handing over a card (6.3 step 4)', () => {
  it('confirms the card by name', () => {
    const fake = renderTable(southHandsOver());
    expect(screen.getByTestId('centre')).toHaveTextContent('North is taking a card. Tap the card to hand over. You then sit out.');
    fireEvent.click(handCard('JS'));
    expect(fake.sent()).toEqual([]);
    tap('Hand over jack of spades');
    expect(fake.sent()).toEqual([['act', handover(0, 'JS')]]);
  });
});

describe('play it or let them have it (6.3 step 5)', () => {
  it('writes the outcome under each choice, with the totals, against a bid of 4', () => {
    const fake = renderTable(southDecides(4, [14, 23]));
    expect(buttons()).toEqual(['Play the hand: 1 point a trick. Take none and lose 4. Set them and they lose 4.', 'Let them have it: Them +4, to 27. Us no change.']);
    expect(screen.getByTestId('seat-2')).toHaveTextContent('Maybe');
    tap(/^Let them have it/);
    expect(fake.sent()).toEqual([['act', decide(0, false)]]);
  });
  it('says so when letting them have it would end the game', () => {
    const fake = renderTable(southDecides(4, [14, 26]));
    expect(buttons()[1]).toBe('Let them have it: Them +4, to 30: they win the game.');
    tap(/^Play the hand/);
    expect(fake.sent()).toEqual([['act', decide(0, true)]]);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/ui/Panels.test.tsx`
Expected: FAIL: the centre of the table is empty before the first lead.

- [ ] **Step 3: Implement the panels**

The centre shows one of these. Each needs it to be the human's turn (`view.toAct === 0`), except the last.

- **Bidding** (`bid-panel`). The lines of `bidPrompt(view)`, then one button for each action in `view.legal`: `Pass` and the numbers in one group, the two peppers side by side below. A number or `Pass` is sent with one tap. A pepper opens `pepper-confirm` in place of the buttons: the `stakes` sentence of `pepperConfirm`, a button that sends the bid, and `Back`. The forced dealer has no `Pass` because `legal` has none.
- **The declaration** (`declare-trump`, `declare-partner`, `declare-discard`), when the human is the bidder and the phase is `trump`, `partner` or `discard`. `Table` keeps the `Draft` in its own state, tagged with the hand's number, and starts it with `startDraft`.
  1. `Name trump.` and five buttons, `trumpButton(t)` for t from 0 to 4, each with `trumpNote` under it when there is one. A tap sets the trump in the draft and moves to step 2. Nothing is sent. The hand is at once re-sorted and its bowers marked for the trump in the draft.
  2. `chosenTrump`, then `Bring partner along`, which sends, and `Take a card` with `TAKE_A_CARD_NOTE` under it, which moves to step 3. On big pepper the two buttons are replaced by `BIG_PEPPER_ALONE` and one button, `Play alone`, which sends. `Back` returns to step 1.
  3. `Tap the card to discard.` Every card in the hand is `choosable`; a tap raises it (`data-selected`, `aria-pressed`) and a button named by `discardButton(card)` appears; a tap on another card changes the choice. `Back` returns to step 2 and forgets the card.
  - Sending means `controller.actAll(draftActions(view, draft))`: trump, partner and discard go to the engine as one change. Until then the engine is still at the first step, so closing the app in the middle of the declaration loses only the choices not yet sent.
  - `draftActions` leaves out what the engine already has: nothing is left out at phase `trump`, the trump action at phase `partner`, and the first two at phase `discard`. On big pepper only the trump action is sent. `Back` is not offered for a step the engine has already taken.
- **Handing over** (`handover-panel`), at phase `handover`: `CHOOSE_HAND_OVER`; every card is `choosable`; the chosen card's button is named by `handOverButton(card)` and sends `{ type: 'handover', seat: 0, card }`.
- **Play it or let them have it** (`decide-panel`), at phase `decision`: two buttons from `decideOptions(view)`, each showing its label, a colon and its outcome. They send `{ type: 'decide', seat: 0, play: true }` and `play: false`.
- **Otherwise, before the first lead** (`story`): the last three lines of `thisHandLines(view)`, so that each thing a computer player announces can be read while the next one thinks (spec 6.3 step 3).

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/ui/Panels.test.tsx`
Expected: PASS, 12 tests.

- [ ] **Step 5: Commit**

```bash
git add src/ui/Panels.tsx src/ui/draft.ts src/ui/Panels.test.tsx src/ui/Table.tsx
git commit -m "Add the centre panel: bidding, the declaration, handing over and the decision"
```

---

### Task 11: The hand result, game over, sitting out, picking a game up, the announcer

**Files:**
- Modify: `src/ui/Panels.tsx`, `src/ui/Table.tsx`, `src/ui/App.tsx`
- Test: `src/ui/HandEnd.test.tsx`

**Interfaces:**
- Consumes, from `words.ts`: `resultWords`, `gameOverLine`, `scoreLine`, `whereThingsStand`, `TAP_TO_CARRY_ON`, `happened`, `LABELS`.
- Produces, added to `src/ui/Panels.tsx`: `ResultPanel({ view, onNext })`, `GameOverPanel({ view, onNewGame, onScoreSheet, onHome })`, `CarryOnPanel({ view, notice, onCarryOn })`.
- Produces these `data-testid` values. Plan 5's check of the public address relies on the first two and on the words `win the game` inside `game-over`:
  - `result-panel`: the hand result, with one button named `Next hand` or `See result`
  - `game-over`: the line of `gameOverLine`, the final score, and buttons named `New game`, `Score sheet` and `Home`
  - `carry-on`: where things stand, with a button named `Carry on`
  - `announcer`: one element with `aria-live="polite"`, always in the page

- [ ] **Step 1: Write the failing test**

```tsx
// src/ui/HandEnd.test.tsx
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { viewFor } from '../engine/index.ts';
import { LINE_4_2, playCards } from '../engine/testkit.ts';
import { gameWon, handScored, midTrick, southSitsOut, southToLead } from '../app/states.ts';
import { renderTable } from './testkit.tsx';

const centre = () => within(screen.getByTestId('centre'));

describe('the hand result (6.4)', () => {
  it('says what happened to each side, the new totals, and offers Next hand', () => {
    const fake = renderTable(handScored());
    const text = screen.getByTestId('centre');
    expect(text).toHaveTextContent('You bid 4 and took 4: +4');
    expect(text).toHaveTextContent('West and East took 2 tricks: +2');
    expect(text).toHaveTextContent('Us 4 · Them 2');
    expect(
      centre()
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Next hand']);
    fireEvent.click(centre().getByRole('button', { name: 'Next hand' }));
    expect(fake.sent()).toEqual([['nextHand']]);
  });
});

describe('game over (6.1)', () => {
  it('shows the winner and the final score, with New game, Score sheet and Home', () => {
    const fake = renderTable(gameWon(), { canContinue: false });
    expect(screen.getByTestId('centre')).toHaveTextContent('You and North win the game, 31 to 7.');
    expect(
      centre()
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['New game', 'Score sheet', 'Home']);
    fireEvent.click(centre().getByRole('button', { name: 'New game' }));
    fireEvent.click(centre().getByRole('button', { name: 'Home' }));
    expect(fake.sent()).toEqual([['newGame'], ['goHome']]);
    // "Score sheet" is the screen's own business: it asks nothing of the controller.
    fireEvent.click(centre().getByRole('button', { name: 'Score sheet' }));
    expect(fake.sent()).toEqual([['newGame'], ['goHome']]);
  });
});

describe('sitting out (6.3 step 6)', () => {
  it('lets the human watch, or skip to the result', () => {
    const fake = renderTable(southSitsOut());
    expect(screen.getByTestId('seat-0')).toHaveTextContent('sitting out');
    fireEvent.click(screen.getByRole('button', { name: 'Skip to result' }));
    expect(fake.sent()).toEqual([['skipToResult']]);
  });
});

describe('picking a game up again (6.5)', () => {
  it('says where things stand and waits for a tap', () => {
    const fake = renderTable(midTrick(), { waitingForTap: true });
    expect(screen.getByTestId('centre')).toHaveTextContent("Us 0, Them 0. You bid 4 in spades. North's turn.");
    expect(screen.getByTestId('prompt')).toHaveTextContent('Tap to carry on.');
    fireEvent.click(screen.getByTestId('hand').querySelector('[data-card="JS"]')!);
    expect(fake.sent()).toEqual([['carryOn']]);
  });
});

describe('the announcer (6.7)', () => {
  it('says what just happened in one polite live region', () => {
    const fake = renderTable(southToLead());
    const region = screen.getByTestId('announcer');
    expect(region).toHaveAttribute('aria-live', 'polite');
    fake.set({ view: viewFor(playCards(southToLead(), 'JC'), 0) });
    expect(region).toHaveTextContent('You led the jack of clubs.');
    fake.set({ view: viewFor(playCards(southToLead(), LINE_4_2), 0) });
    expect(document.querySelectorAll('[aria-live]')).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/ui/HandEnd.test.tsx`
Expected: FAIL: the centre shows no result, and there is no announcer.

- [ ] **Step 3: Implement them**

The centre is chosen in this order, the first that applies:

1. `snap.waitingForTap`: `CarryOnPanel`. It shows `snap.notice` when there is one, `whereThingsStand(view)` and `Carry on`. The prompt line reads `TAP_TO_CARRY_ON`. A tap anywhere on the table calls `controller.carryOn()`, and a tap on a card does nothing else (spec 6.5).
2. Phase `gameOver`: `GameOverPanel`. `New game` calls `controller.newGame()` at once, because nothing is abandoned. `Score sheet` calls the `onScoreSheet` that `App` gave the table and sends nothing to the controller; the panel it opens arrives in Task 12. `Home` calls `controller.goHome()`.
3. Phase `handEnd`: `ResultPanel`, from `resultWords(view.result, winner of the last trick or null)`: `bidding`, `other`, `tie` when there is one, `totals` in bold, and one button reading `next`, which calls `controller.nextHand()`. After the hand that decides the game the button reads `See result`, and the same call moves the engine on to `gameOver`.
4. Phases `play` and `trickEnd`: the trick area of Task 9.
5. The panels of Task 10.

While the human sits out a hand that is not finished (`view.sittingOut === 0`), the element with `data-testid="hand"` holds, in place of the cards, one `<button class="btn">` named `Skip to result`, which calls `controller.skipToResult()`. The browser test helpers of Task 13, and plan 4's, find it as `[data-testid="hand"] .btn`, so keep both the place and the class. The human's cards are not shown then: they take no part in the hand (spec 6.3 step 6).

The announcer is a component in `App` that never draws anything visible: `<div class="visually-hidden" aria-live="polite" data-testid="announcer">`. It subscribes to the controller itself, and on each new view sets its text to `happened(before, view).join(' ')`. It changes the text only when there is something to say, so a screen reader hears each event once (spec 6.7).

- [ ] **Step 4: Run the component tests to see them pass**

Run: `npx vitest run src/ui`
Expected: PASS, 33 tests in 4 files.

- [ ] **Step 5: Commit**

```bash
git add src/ui/Panels.tsx src/ui/Table.tsx src/ui/App.tsx src/ui/HandEnd.test.tsx
git commit -m "Add the hand result, game over, skipping a hand and the announcer"
```

---

### Task 12: The menu and its panels

**Files:**
- Create: `src/app/rules.ts`, `src/globals.d.ts`
- Modify: `src/ui/Sheets.tsx`, `src/ui/App.tsx`, `vite.config.ts`, `vitest.config.ts`
- Test: `src/ui/Sheets.test.tsx`

**Interfaces:**
- Consumes, from `words.ts`: `thisHandLines`, `scoreSheetRow`, `scoreLine`, `settingsLine`, `differentRulesLine`, `SAFARI_LIMITS`, `HAND_OVER_RULE`, `SETTING_LABELS`, `FALLBACK_LINE`, `versionLine`, `LABELS`.
- Produces, from `src/app/rules.ts`: `RULES: { heading: string; lines: string[] }[]`, `SCORING_HEAD` and `SCORING_ROWS: [string, string, string][]`.
- Produces, from `src/globals.d.ts`: `declare const __APP_VERSION__: string`. The build sets it from the `APP_VERSION` environment variable when there is one (plan 4's update tests set it, to tell two builds apart; a release raises `version` in `package.json` instead), and from the `version` in `package.json` otherwise. In unit and component tests it is `'0.0.0-test'`.
- Produces, added to `src/ui/Sheets.tsx`: `type MenuChoice = 'thisHand' | 'scoreSheet' | 'howToPlay' | 'settings' | 'home' | 'newGame'`; `MenuSheet({ onChoose, onClose })`; `ThisHandSheet({ view, onClose })`; `ScoreSheet({ view, onClose })`; `HowToPlaySheet({ snap, onClose })`; `SettingsSheet({ snap, controller, onClose })`.
- Produces on screen. Plans 4 and 5 rely on these:
  - the table's `Menu` button opens a dialog named `Menu` holding buttons named `This hand`, `Score sheet`, `How to play`, `Settings`, `Home` and `New game`, after its `Close` button
  - `Settings`, opened from the menu or from Home, is a dialog named `Settings`. It holds `<p data-testid="version">` reading `Version <x>`, and the sentence `The computer players are using their simpler method on this device.` only when `snap.botsFellBack` is true

- [ ] **Step 1: Write the failing test**

```tsx
// src/ui/Sheets.test.tsx
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { gameWon, handScored, midTrick, southToLead } from '../app/states.ts';
import { DEFAULT_PREFS } from '../app/storage.ts';
import { renderTable } from './testkit.tsx';

const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
const choose = (name: string) => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }));
const open = (name: string) => {
  openMenu();
  choose(name);
  return screen.getByRole('dialog', { name });
};

describe('the menu (6.1)', () => {
  it('holds This hand, Score sheet, How to play, Settings, Home and New game', () => {
    renderTable(midTrick());
    openMenu();
    const names = within(screen.getByRole('dialog', { name: 'Menu' }))
      .getAllByRole('button')
      .map((b) => b.textContent);
    expect(names).toEqual(['Close', 'This hand', 'Score sheet', 'How to play', 'Settings', 'Home', 'New game']);
  });
  it('stops the computer players while it is open, and returns to the exact point when closed', () => {
    const fake = renderTable(midTrick());
    expect(fake.calls).toEqual([['resume']]);
    openMenu();
    choose('Settings');
    expect(fake.calls).toEqual([['resume'], ['pause']]);
    choose('Close');
    expect(fake.calls).toEqual([['resume'], ['pause'], ['resume']]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('keeps the table under an open panel out of sight and out of reach, and closes on Escape', () => {
    renderTable(midTrick());
    openMenu();
    expect(screen.getByTestId('table')).toHaveAttribute('data-covered', 'true');
    expect(screen.getByRole('dialog')).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('table')).toHaveAttribute('data-covered', 'false');
  });
  it('asks before New game abandons the game', () => {
    const fake = renderTable(southToLead([14, 9]));
    openMenu();
    choose('New game');
    expect(screen.getByRole('dialog', { name: 'New game' })).toHaveTextContent('abandoned at Us 14, Them 9.');
    expect(fake.sent()).toEqual([]);
    choose('Start a new game');
    expect(fake.sent()).toEqual([['newGame']]);
  });
});

describe('This hand (6.8)', () => {
  it('lists everything that has happened in the hand, in order', () => {
    renderTable(midTrick());
    const lines = within(open('This hand'))
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(lines.slice(0, 5)).toEqual(['You bid 4.', 'West passed.', 'North passed.', 'East passed.', 'You named spades.']);
    expect(lines).toContain('West: maybe');
    expect(lines).toContain("East: we'll play");
    expect(lines[lines.length - 1]).toMatch(/^Trick 1: You led J/);
  });
});

describe('Score sheet (6.1)', () => {
  it('opens when the score strip is tapped (6.2)', () => {
    renderTable(southToLead([14, 9]));
    fireEvent.click(screen.getByTestId('score-strip'));
    expect(screen.getByRole('dialog', { name: 'Score sheet' })).toBeVisible();
  });
  it('has one line per hand: who bid what, in which trump, the result and the running score', () => {
    renderTable(handScored([14, 9]));
    const rows = within(open('Score sheet'))
      .getAllByRole('row')
      .map((row) => row.textContent);
    expect(rows).toEqual(['HandBidResultUsThem', '1You bid 4 in spadesmade18 (+4)11 (+2)']);
  });
  it('opens from the game-over panel (6.1 item 4)', () => {
    renderTable(gameWon(), { canContinue: false });
    fireEvent.click(within(screen.getByTestId('centre')).getByRole('button', { name: 'Score sheet' }));
    expect(screen.getByRole('dialog', { name: 'Score sheet' })).toBeVisible();
  });
});

describe('How to play (6.1)', () => {
  it('has the rules, the scoring table, the hand-over rule, the settings and the Safari limits', () => {
    renderTable(midTrick());
    const sheet = open('How to play');
    expect(
      within(sheet)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['The game', 'Card ranking', 'Bidding', 'The bidder', 'Play it or let them have it', 'Play', 'Scoring', 'Your settings', 'Keeping your game']);
    expect(within(sheet).getAllByRole('row')).toHaveLength(8);
    expect(sheet).toHaveTextContent('Little pepper made (all six tricks)plus 7minus 7');
    expect(sheet).toHaveTextContent('their highest trump, or failing that their highest card (an ace first)');
    expect(sheet).toHaveTextContent("Lowest bid: 3. Who leads at no trump: the player to the bidder's left.");
    expect(sheet).toHaveTextContent('can be deleted by Safari after about a week without a visit');
    expect(sheet).toHaveTextContent('A game begun in Safari does not appear in the home-screen app.');
    expect(sheet).not.toHaveTextContent('started under different rules');
  });
  it('says when the hand in progress started under different rules (6.1 item 5)', () => {
    renderTable(midTrick(), { prefs: { ...DEFAULT_PREFS, settings: { lowestBid: 1, noTrumpLead: 'bidder' } } });
    const sheet = open('How to play');
    expect(sheet).toHaveTextContent('Lowest bid: 1. Who leads at no trump: the bidder.');
    expect(sheet).toHaveTextContent(
      "The hand in progress started under different rules. Lowest bid: 3. Who leads at no trump: the player to the bidder's left. Your changes apply from the next hand.",
    );
  });
});

describe('Settings (6.1)', () => {
  it('shows the two rules, the game speed and the version', () => {
    renderTable(midTrick());
    const sheet = open('Settings');
    const pressed = within(sheet)
      .getAllByRole('button', { pressed: true })
      .map((b) => b.textContent);
    expect(pressed).toEqual(['3', "The player to the bidder's left", 'Normal']);
    expect(within(sheet).getByRole('group', { name: 'Game speed' })).toHaveTextContent('RelaxedNormalFast');
    expect(within(sheet).getByTestId('version')).toHaveTextContent('Version 0.0.0-test');
    const heads = within(sheet)
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent);
    expect(heads).toEqual(['Lowest bid (applies from the next hand)', 'Who leads at no trump (applies from the next hand)', 'Game speed']);
    expect(sheet).not.toHaveTextContent('simpler method');
  });
  it('sends each change to the controller', () => {
    const fake = renderTable(midTrick());
    open('Settings');
    choose('1');
    choose('The bidder');
    choose('Fast');
    expect(fake.sent()).toEqual([
      ['setSettings', { lowestBid: 1, noTrumpLead: 'left' }], ['setSettings', { lowestBid: 3, noTrumpLead: 'bidder' }], ['setSpeed', 'fast'],
    ]);
  });
  it('says when the computer players are using their simpler method (7.4)', () => {
    renderTable(midTrick(), { botsFellBack: true });
    expect(open('Settings')).toHaveTextContent('The computer players are using their simpler method on this device.');
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/ui/Sheets.test.tsx`
Expected: FAIL: the `Menu` button opens nothing.

- [ ] **Step 3: Write the text of How to play**

```ts
// src/app/rules.ts
import { HAND_OVER_RULE } from './words.ts';

/** How to play: the rules of spec section 5 in plain words. */
export const RULES: { heading: string; lines: string[] }[] = [
  {
    heading: 'The game',
    lines: [
      'Four players in two partnerships. You and North, who sits opposite you, play West and East. "Us" is you and North. "Them" is West and East.',
      'The deck has 24 cards: 9, 10, jack, queen, king and ace in each suit. Everyone is dealt six. The deal passes to the left after every hand.',
      'After a hand is scored, if either side has 30 or more and the two scores differ, the game is over and the higher score wins. If the scores are equal at 30 or more, another hand is played. Scores can go below zero.',
    ],
  },
  {
    heading: 'Card ranking',
    lines: [
      'The highest trump is the jack of the trump suit, the right bower. Next is the jack of the other suit of the same colour, the left bower. Then ace, king, queen, 10, 9.',
      'The left bower is a trump for every purpose. It is not a card of the suit printed on it. Spades pair with clubs, and hearts with diamonds.',
      'The other suits rank ace, king, queen, jack, 10, 9. At no trump there are no bowers.',
    ],
  },
  {
    heading: 'Bidding',
    lines: [
      "Bidding starts on the dealer's left and goes round once. Each player speaks exactly once: pass, or bid higher than the bid before.",
      'The bids, low to high, are 1, 2, 3, 4, 5, little pepper and big pepper. A number promises at least that many of the six tricks. Both peppers promise all six.',
      'If the first three players pass, the dealer must bid.',
    ],
  },
  {
    heading: 'The bidder',
    lines: [
      'The bidder names a suit as trump, or no trump.',
      'Then the bidder brings their partner along, so that all four play, or takes a card: the bidder discards one card, the partner hands one card over and sits out, and three play.',
      'On big pepper the bidder always plays alone and no card is passed.', HAND_OVER_RULE,
    ],
  },
  {
    heading: 'Play it or let them have it',
    lines: [
      'The other team then decides: play the hand, or let the bidding side have the bid. One partner says whether they expect to take a trick (yes, maybe or no) and the other decides.',
      'If the suit named as trump is clubs there is no choice: the hand must be played.',
    ],
  },
  {
    heading: 'Play',
    lines: [
      'The bidder leads to the first trick, except at no trump, where the setting below decides who leads.',
      'You must follow the suit led if you can. If you cannot, you may play any card. The highest trump wins the trick. With no trump in it, the highest card of the suit led wins. The winner leads next.',
      'On a little pepper or big pepper the hand ends the moment the other team wins a trick.',
    ],
  },
];

/** The scoring table of spec 5.10, row for row. */
export const SCORING_HEAD = ['Result', 'Bidding side', 'Other team'] as const;
export const SCORING_ROWS: [string, string, string][] = [
  [
    'Bid of 1 to 5 made (they took at least the bid)', 'plus the bid value; tricks beyond the bid score nothing',
    'plus 1 for each trick they took; if they played and took no tricks, minus the bid value',
  ],
  ['Bid of 1 to 5 set (they took fewer than the bid)', 'minus the bid value', 'plus 1 for each trick they took'],
  ['Little pepper made (all six tricks)', 'plus 7', 'minus 7'],
  ['Little pepper set', 'minus 7', 'plus 7'],
  ['Big pepper made (all six tricks)', 'plus 14', 'minus 14'],
  ['Big pepper set', 'minus 14', 'plus 14'],
  ['Other team let them have it (any bid)', 'plus the bid value', 'no change'],
];
```

- [ ] **Step 4: Define the version constant, for the build and for the tests**

`src/globals.d.ts`:

```ts
// src/globals.d.ts
/** The app's version, set by the build (vite.config.ts). */
declare const __APP_VERSION__: string;
```

In `vite.config.ts`, read the version and add one entry to the configuration:

```ts
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
// inside defineConfig({ ... }):
  define: { __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? pkg.version) },
```

Vitest does not read `vite.config.ts`, so the tests need the constant too. In `vitest.config.ts` add this at the top level of the configuration, beside `test`, not inside a project:

```ts
  // vite.config.ts is not read by Vitest, so the version constant is defined here too.
  define: { __APP_VERSION__: JSON.stringify('0.0.0-test') },
```

- [ ] **Step 5: Implement the panels and wire them into `App`**

Every panel is a `Sheet` (Task 8) with its name as the title. `App` shows the one that is open; closing it returns to the table at the exact point, because opening it paused the controller and closing it resumes (spec 6.1). In the menu, `Home` closes the menu and calls `controller.goHome()`; `New game` asks first, as on Home; each other choice replaces the menu with that panel. On Home, `How to play` and `Settings` open the same two panels. The score strip (spec 6.2) and the game-over panel's `Score sheet` button open `Score sheet` directly.

- **This hand** (spec 6.8): `thisHandLines(view)` as an ordered list, or `LABELS.nothingYet`.
- **Score sheet**: the score in bold, then a table with the column heads `Hand`, `Bid`, `Result`, `Us`, `Them` and one row of `scoreSheetRow` for each entry of `view.history`, or `LABELS.noHandsYet`.
- **How to play**: each section of `RULES` under an `<h3>`; then `<h3>Scoring</h3>` and the scoring table, with `SCORING_HEAD` as column heads and the first cell of each row as a row head; then `<h3>Your settings</h3>` with `settingsLine(snap.prefs.settings)` and, while a game is in progress, `differentRulesLine(view.settings, snap.prefs.settings)` when it is not `null`; then `<h3>Keeping your game</h3>` with the two sentences of `SAFARI_LIMITS`.
- **Settings**: three groups of buttons, each a `role="group"` named by its label, the chosen button marked `aria-pressed="true"`. `Lowest bid`: `3`, `1`. `Who leads at no trump`: `The player to the bidder's left`, `The bidder`. `Game speed`: `Relaxed`, `Normal`, `Fast`. Each group has its label above it as an `<h3>`; while a game is in progress the first two labels end with ` (applies from the next hand)`. A tap calls `controller.setSettings` with the whole new settings, or `controller.setSpeed`. Below the groups: `FALLBACK_LINE` when `snap.botsFellBack`, and the version line.

- [ ] **Step 6: Run the tests to see them pass**

Run: `npx vitest run src/ui/Sheets.test.tsx`
Expected: PASS, 13 tests.

Run: `npm run check`
Expected: it passes: type-check, lint, format check, and every unit and component test.

- [ ] **Step 7: Commit**

```bash
git add src/app/rules.ts src/globals.d.ts src/ui/Sheets.tsx src/ui/Sheets.test.tsx src/ui/App.tsx vite.config.ts vitest.config.ts
git commit -m "Add the menu, This hand, the score sheet, How to play and Settings"
```

---

### Task 13: Browser tests: a whole game from a folder and from the root, a reload, and the steps a seed cannot promise

**Files:**
- Create: `playwright.config.ts`, `tsconfig.e2e.json`, `e2e/helpers.ts`, `e2e/game.spec.ts`, `e2e/steps.spec.ts`
- Modify: `package.json`, `package-lock.json`, `tsconfig.json`, `.gitignore`

**Interfaces:**
- Consumes: the prepared games of `src/app/states.ts` (Task 1), and the test ids and names of Tasks 8 to 12.
- Produces these npm scripts:
  - `preview:folder`: serves `dist/` at `http://localhost:4317/pepper/`, as GitHub Pages serves a project
  - `preview:root`: serves `dist/` at `http://localhost:4318/`
  - `e2e`: builds, then runs every browser test
- Produces `playwright.config.ts` with exactly two projects, `folder` and `root`. Plans 4 and 5 add their own projects and spec files; to keep a new spec file out of these two, add one `testIgnore` line to each.
- Produces, from `e2e/helpers.ts`. Plan 5 uses them against the public address, so they work at any `baseURL` and must keep these signatures:
  - `openWith(page: Page, game: GameState, query = '?pace=off'): Promise<void>`: puts a prepared game in storage before the app starts, then opens the app. Call it once per test.
  - `watch(page: Page, baseURL: string): string[]`: starts collecting, and returns the list that fills up with, console errors, page errors, and requests whose address does not start with `baseURL`
  - `type Waiting = 'over' | 'carry-on' | 'result' | 'bid' | 'declare' | 'handover' | 'decide' | 'play' | 'skip'`
  - `waiting(page: Page): Promise<Waiting>`: waits until the app wants something from the human, and says what
  - `humanStep(page: Page): Promise<Waiting>`: does the one thing the app is waiting for, as a scripted human, and says what it was
  - `playUntil(page: Page, stop: Waiting, limit = 3000): Promise<void>`: takes steps until `stop` is what the app is waiting for

- [ ] **Step 1: Install Playwright and the accessibility scanner**

Run: `npm install --save-dev --save-exact @playwright/test@1.65.2 @axe-core/playwright@4.14.1`
Run: `npx playwright install chromium`
Expected: both succeed. The second downloads the Chromium build that this version of Playwright drives.

- [ ] **Step 2: Add the scripts and the configuration**

In `package.json`, add to `scripts`:

```json
"preview:folder": "vite preview --base /pepper/ --port 4317 --strictPort --bypass-lock",
"preview:root": "vite preview --port 4318 --strictPort --bypass-lock",
"e2e": "npm run build && playwright test"
```

`--bypass-lock` is needed because Vite refuses to start a second preview server for the same project, and the tests need two at once. `--strictPort` makes a port that is already taken an error and not a silent move to another port.

Create `tsconfig.e2e.json`, which type-checks the browser tests and their configuration:

```json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.e2e.tsbuildinfo",
    "target": "es2022",
    "lib": ["ES2022", "DOM"],
    "types": ["node"],
    "skipLibCheck": true,
    "module": "esnext",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "erasableSyntaxOnly": true,
    "noFallthroughCasesInSwitch": true,
    "moduleResolution": "bundler"
  },
  "include": ["e2e", "playwright.config.ts"]
}
```

Add `{ "path": "./tsconfig.e2e.json" }` to the `references` of `tsconfig.json`, so that `npm run typecheck` covers the browser tests. Add the line `.pw-profile` to `.gitignore`: a later plan's tests may keep a browser profile in that folder. `playwright-report` and `test-results` are already ignored.

Create `playwright.config.ts`:

```ts
// playwright.config.ts
import { defineConfig } from '@playwright/test';

// The same production build is served twice: from a folder, as on GitHub Pages, and from the root of a host.
// `localhost`, not 127.0.0.1: Vite's preview server listens on localhost only. Each baseURL ends in a slash,
// and every test opens the app with page.goto('./'), never '/'.
const FOLDER = 'http://localhost:4317/pepper/';
const ROOT = 'http://localhost:4318/';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { browserName: 'chromium', baseURL: FOLDER, viewport: { width: 375, height: 667 } },
  projects: [
    { name: 'folder' },
    // Only the whole game and the reload are repeated from the root (spec 11.1 item 5).
    { name: 'root', testMatch: /game\.spec\.ts/, use: { baseURL: ROOT } },
  ],
  webServer: [
    { command: 'npm run preview:folder', url: FOLDER, reuseExistingServer: false }, { command: 'npm run preview:root', url: ROOT, reuseExistingServer: false },
  ],
});
```

`reuseExistingServer` is `false` on purpose: a server left over from an earlier run could be serving an old build.

- [ ] **Step 3: Write the helpers**

```ts
// e2e/helpers.ts
import type { Page } from '@playwright/test';
import type { GameState } from '../src/engine/index.ts';

/** Puts a prepared game in storage before the app starts, then opens the app. Call it once per test. */
export async function openWith(page: Page, game: GameState, query = '?pace=off'): Promise<void> {
  await page.addInitScript(
    ([key, value]: string[]) => {
      // Only on the first load, so that a reload finds what the app itself saved.
      if (sessionStorage.getItem('pepper-test:seeded') === null) {
        sessionStorage.setItem('pepper-test:seeded', '1');
        localStorage.setItem(key!, value!);
      }
    },
    ['pepper:save', JSON.stringify({ v: 1, game })],
  );
  await page.goto('./' + query);
}

/** Collects what spec 11.1 item 5 forbids: console errors, page errors, and requests outside the app's folder. */
export function watch(page: Page, baseURL: string) {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('request', (request) => {
    if (!request.url().startsWith(baseURL)) problems.push(`request outside the app's folder: ${request.url()}`);
  });
  return problems;
}

export type Waiting = 'over' | 'carry-on' | 'result' | 'bid' | 'declare' | 'handover' | 'decide' | 'play' | 'skip';

/** Waits until the app wants something from the human, and says what. */
export async function waiting(page: Page): Promise<Waiting> {
  const found = await page.waitForFunction(() => {
    const has = (selector: string) => document.querySelector(selector) !== null;
    if (has('[data-testid="game-over"]')) return 'over';
    if (has('[data-testid="carry-on"]')) return 'carry-on';
    if (has('[data-testid="result-panel"]')) return 'result';
    if (has('[data-testid="bid-panel"]')) return 'bid';
    if (has('[data-testid="declare-trump"]')) return 'declare';
    if (has('[data-testid="handover-panel"]')) return 'handover';
    if (has('[data-testid="decide-panel"]')) return 'decide';
    if (has('[data-testid="hand"] [data-state="playable"]')) return 'play';
    if (has('[data-testid="hand"] .btn')) return 'skip';
    return null;
  });
  return (await found.jsonValue()) as Waiting;
}

/**
 * The scripted human: passes when it may and otherwise makes the lowest bid, names the first trump, brings
 * its partner along, hands over its first card, always plays the hand, and plays its first playable card.
 */
export async function humanStep(page: Page): Promise<Waiting> {
  const kind = await waiting(page);
  const centre = page.getByTestId('centre');
  const hand = page.getByTestId('hand');
  if (kind === 'carry-on') await centre.getByRole('button', { name: 'Carry on' }).click();
  else if (kind === 'result') await centre.getByRole('button').click();
  else if (kind === 'bid') await centre.getByRole('button').first().click();
  else if (kind === 'declare') {
    await centre.getByRole('button').first().click();
    await centre.getByRole('button', { name: 'Bring partner along' }).click();
  } else if (kind === 'handover') {
    await hand.getByRole('button').first().click();
    await centre.getByRole('button').click();
  } else if (kind === 'decide') await centre.getByRole('button', { name: /^Play the hand/ }).click();
  else if (kind === 'play') await hand.locator('[data-state="playable"]').first().click();
  else if (kind === 'skip') {
    await hand.getByRole('button', { name: 'Skip to result' }).click();
    await page.getByTestId('result-panel').waitFor();
  }
  return kind;
}

/** Plays on until `stop` is what the app is waiting for. */
export async function playUntil(page: Page, stop: Waiting, limit = 3000): Promise<void> {
  for (let i = 0; i < limit; i++) {
    if ((await waiting(page)) === stop) return;
    await humanStep(page);
  }
  throw new Error(`Never reached "${stop}".`);
}
```

- [ ] **Step 4: Write the whole-game test and the reload test**

```ts
// e2e/game.spec.ts
import { expect, test } from '@playwright/test';
import { midTrick } from '../src/app/states.ts';
import { humanStep, openWith, playUntil, waiting, watch } from './helpers.ts';

const codes = (selector: string) => `[...document.querySelectorAll('${selector}')].map((el) => el.getAttribute('data-card'))`;

test('plays a complete game through the real screen (11.1 item 5)', async ({ page, baseURL }) => {
  test.setTimeout(300_000);
  const problems = watch(page, baseURL!);
  await page.goto('./?seed=000102030405060708090a0b0c0d0e0f&pace=off');
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByTestId('table')).toBeVisible();
  await playUntil(page, 'over');
  await expect(page.getByTestId('game-over')).toContainText('win the game');
  const scores = (await page.getByTestId('score-strip').innerText()).match(/-?\u2212?\d+/g)!.map((s) => Number(s.replace('\u2212', '-')));
  expect(Math.max(...scores)).toBeGreaterThanOrEqual(30);
  expect(scores[0]).not.toBe(scores[1]);
  // The computer players really ran in their worker, from this address (spec 7.4).
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('dialog')).not.toContainText('simpler method');
  await expect(page.getByTestId('version')).toHaveText(/^Version \S+$/);
  expect(problems).toEqual([]);
});

test('reloads in the middle of a trick and carries on (11.1 item 5)', async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await openWith(page, midTrick());
  await expect(page.getByTestId('centre')).toContainText("Us 0, Them 0. You bid 4 in spades. North's turn.");
  await expect(page.getByTestId('prompt')).toHaveText('Tap to carry on.');
  await humanStep(page);
  // West won trick 2 with the ace of diamonds and leads to trick 3; the human plays last.
  expect(await waiting(page)).toBe('play');
  const trick = await page.evaluate(codes('[data-testid="trick-area"] [data-card]'));
  const hand = await page.evaluate(codes('[data-testid="hand"] [data-card]'));
  expect(trick).toHaveLength(3);
  await page.reload();
  await expect(page.getByTestId('carry-on')).toBeVisible();
  await expect(page.getByTestId('prompt')).toHaveText('Tap to carry on.');
  expect(await page.evaluate(codes('[data-testid="hand"] [data-card]'))).toEqual(hand);
  await humanStep(page);
  expect(await page.evaluate(codes('[data-testid="trick-area"] [data-card]'))).toEqual(trick);
  await playUntil(page, 'result');
  await expect(page.getByTestId('result-panel')).toContainText('You bid 4 and took');
  expect(problems).toEqual([]);
});
```

The whole game is given five minutes because its length depends on how long the computer players think. The seed only makes the run repeatable. Nothing in the test depends on which cards it deals or on how well the computer players play: the scripted human plays any legal game to its end.

- [ ] **Step 5: Write the tests of the steps a fixed seed cannot promise**

```ts
// e2e/steps.spec.ts
// The steps a fixed seed cannot promise, each from a prepared save (spec 11.1 item 5).
import { expect, test } from '@playwright/test';
import { forcedDealer, southDecides, southHandsOver } from '../src/app/states.ts';
import { humanStep, openWith } from './helpers.ts';

test('the human bids, takes a card, and the card from North arrives marked', async ({ page }) => {
  await openWith(page, forcedDealer());
  await humanStep(page);
  const centre = page.getByTestId('centre');
  await centre.getByRole('button', { name: '4', exact: true }).click();
  await centre.getByRole('button', { name: /^Spades/ }).click();
  await centre.getByRole('button', { name: /^Take a card/ }).click();
  await page.getByRole('button', { name: '9 of diamonds' }).click();
  await centre.getByRole('button', { name: 'Discard 9 of diamonds' }).click();
  await expect(page.getByTestId('hand').getByRole('button', { name: /, from North$/ })).toHaveCount(1);
  await expect(page.getByTestId('hand').locator('[data-card]')).toHaveCount(6);
  await expect(page.getByTestId('seat-2')).toContainText('sitting out');
  await expect(page.getByTestId('seat-0')).toContainText('bid 4');
});

test('the human lets them have it, and the hand is scored without being played', async ({ page }) => {
  await openWith(page, southDecides(4, [14, 23]));
  await humanStep(page);
  await page.getByRole('button', { name: /^Let them have it: Them \+4, to 27\. Us no change\.$/ }).click();
  const result = page.getByTestId('result-panel');
  await expect(result).toContainText('West bid 4: +4');
  await expect(result).toContainText('have it: no change');
  await expect(result).toContainText('Us 14 · Them 27');
});

test('the human hands a card over, sits out, and skips to the result', async ({ page }) => {
  // At the normal pace, so that the hand is still going when the human asks to skip.
  await openWith(page, southHandsOver(), '');
  await humanStep(page);
  await page.getByRole('button', { name: 'Jack of spades' }).click();
  await page.getByRole('button', { name: 'Hand over jack of spades' }).click();
  await expect(page.getByTestId('seat-0')).toContainText('sitting out');
  await page.getByRole('button', { name: 'Skip to result' }).click();
  await expect(page.getByTestId('result-panel')).toContainText('North bid 3');
});
```

- [ ] **Step 6: Run the browser tests**

Run: `npm run e2e`
Expected: PASS, 7 tests: the two of `game.spec.ts` in each project, and the three of `steps.spec.ts` in `folder`.

These tests exercise what Tasks 1 to 12 built, so they are expected to pass at once. A failure here is a fault in the app: fix the app, not the test. The report is in `playwright-report/`.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json tsconfig.json tsconfig.e2e.json .gitignore playwright.config.ts e2e/helpers.ts e2e/game.spec.ts e2e/steps.spec.ts
git commit -m "Add browser tests: a whole game from a folder and from the root, and a reload"
```

---

### Task 14: Phone details: the back gesture, the page shell, reduced motion, storage refused

**Files:**
- Create: `src/ui/backStack.ts`, `e2e/phone.spec.ts`
- Modify: `src/ui/App.tsx`
- Test: `src/ui/backStack.test.ts`

**Interfaces:**
- Produces, from `src/ui/backStack.ts`:
  - `interface BackWindow { history: { state: unknown; pushState(data: unknown, unused: string): void; go(delta: number): void }; addEventListener(type: string, listener: () => void): void; removeEventListener(type: string, listener: () => void): void }`: the part of `window` it uses
  - `interface BackStack { setDepth(depth: number): void; dispose(): void }`
  - `createBackStack(win: BackWindow, onBack: () => void): BackStack`. The depth is how many things the back gesture should close before it leaves the app: 0 at Home, 1 at the table, 2 with a panel open over the table. `onBack` is called once for each layer the gesture closes.

- [ ] **Step 1: Write the failing test**

```ts
// src/ui/backStack.test.ts
import { describe, expect, it, vi } from 'vitest';
import { createBackStack, type BackWindow } from './backStack.ts';

/** A window whose history is a plain list. `back()` is the person's back gesture. */
function fakeWindow(state: unknown = null) {
  const listeners = new Map<string, Set<() => void>>();
  const entries: unknown[] = [state];
  const fire = (type: string) => listeners.get(type)?.forEach((fn) => fn());
  const win: BackWindow = {
    history: {
      get state() {
        return entries[entries.length - 1];
      },
      pushState: (data) => {
        entries.push(data);
      },
      go: (delta) => {
        entries.length += delta;
        fire('popstate');
      },
    },
    addEventListener: (type, fn) => {
      listeners.set(type, (listeners.get(type) ?? new Set()).add(fn));
    },
    removeEventListener: (type, fn) => {
      listeners.get(type)?.delete(fn);
    },
  };
  return { win, entries, touch: () => fire('pointerdown'), back: () => win.history.go(-1) };
}

describe('the back gesture (9.5)', () => {
  it('closes an open panel, then returns Home, then leaves the app', () => {
    const w = fakeWindow();
    const onBack = vi.fn();
    const stack = createBackStack(w.win, onBack);
    w.touch();
    stack.setDepth(1);
    stack.setDepth(2);
    expect(w.entries).toEqual([null, { pepper: 1 }, { pepper: 2 }]);
    w.back();
    expect(onBack).toHaveBeenCalledTimes(1);
    stack.setDepth(1);
    w.back();
    expect(onBack).toHaveBeenCalledTimes(2);
    stack.setDepth(0);
    expect(w.entries).toEqual([null]);
  });
  it('drops its entry when a panel is closed on the screen, without calling back', () => {
    const w = fakeWindow();
    const onBack = vi.fn();
    const stack = createBackStack(w.win, onBack);
    w.touch();
    stack.setDepth(2);
    stack.setDepth(1);
    expect(w.entries).toEqual([null, { pepper: 1 }]);
    expect(onBack).not.toHaveBeenCalled();
  });
  it('adds no entry until the person has touched the page', () => {
    const w = fakeWindow();
    const stack = createBackStack(w.win, vi.fn());
    stack.setDepth(1);
    expect(w.entries).toEqual([null]);
    w.touch();
    expect(w.entries).toEqual([null, { pepper: 1 }]);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/ui/backStack.test.ts`
Expected: FAIL, because `./backStack.ts` does not exist.

- [ ] **Step 3: Implement the back stack and use it in `App`**

The app has no addresses of its own, so the browser's history is used for one thing only: one entry per open layer, so that the Android back gesture closes a panel, then returns Home, then leaves the app (spec 9.5).

- `setDepth(n)` records the depth wanted. When more entries are held than wanted (a panel was closed on the screen), it goes back in history by the difference, and the `popstate` event that this causes is ignored. When fewer are held, it pushes entries with the state `{ pepper: <count> }`.
- Nothing is pushed until the person has touched the page (the first `pointerdown` or `keydown`): Chrome skips history entries made before that, so pushing earlier would make the first back gesture leave the app.
- A `popstate` that was not caused by `setDepth` is the back gesture: one entry fewer is held, and `onBack` is called.
- At start-up the count held is read from `history.state`, so a reload with a panel open does not lose count.
- In `App`, create it once in an effect on `window` and dispose of it on unmount. Its depth is 1 at the table, plus 1 when a panel is open. `onBack` closes the open panel if there is one, and otherwise calls `controller.goHome()`. Nothing is ever discarded by going back: the game is saved after every change.

Run: `npx vitest run src/ui/backStack.test.ts`
Expected: PASS, 3 tests.

- [ ] **Step 4: Write the browser tests of the phone details**

```ts
// e2e/phone.spec.ts
// Phone details (spec 9.5) and a device that refuses storage (spec 8.2).
import { expect, test } from '@playwright/test';
import { midTrick } from '../src/app/states.ts';
import { humanStep, openWith, watch } from './helpers.ts';

test('the back gesture closes a panel, then returns Home, and discards nothing (9.5)', async ({ page }) => {
  await openWith(page, midTrick());
  await humanStep(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Settings' }).click();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('table')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Continue game' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('pepper:save'))).toContain('"v":1');
  await page.getByRole('button', { name: 'Continue game' }).click();
  await expect(page.getByTestId('table')).toBeVisible();
});

test('the page cannot scroll, bounce or zoom on a double tap, and respects the notch (9.5)', async ({ page }) => {
  await page.goto('./');
  const style = await page.evaluate(() => {
    const body = getComputedStyle(document.body);
    return {
      position: body.position, overflow: body.overflow, overscroll: body.overscrollBehaviorY, touchAction: body.touchAction,
      viewport: document.querySelector('meta[name="viewport"]')?.getAttribute('content'),
    };
  });
  expect(style).toEqual({
    position: 'fixed', overflow: 'hidden', overscroll: 'none', touchAction: 'manipulation', viewport: 'width=device-width, initial-scale=1.0, viewport-fit=cover',
  });
});

test('cards do not animate for people who ask for reduced motion (6.5)', async ({ page }) => {
  await openWith(page, midTrick());
  const duration = () =>
    page
      .getByTestId('hand')
      .locator('[data-card]')
      .first()
      .evaluate((el) => getComputedStyle(el).transitionDuration);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await duration()).toBe('0.12s');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await duration()).toBe('0s');
});

test('a device that refuses storage still plays, and Home says so (8.2)', async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    };
  });
  await page.goto('./?seed=000102030405060708090a0b0c0d0e0f&pace=off');
  await expect(page.getByText('Games cannot be saved on this device.')).toBeVisible();
  await page.getByRole('button', { name: 'New game' }).click();
  for (let i = 0; i < 12; i++) await humanStep(page);
  await expect(page.getByTestId('table')).toBeVisible();
  expect(problems).toEqual([]);
});
```

- [ ] **Step 5: Run them**

Run: `npm run build`, then `npx playwright test e2e/phone.spec.ts`
Expected: PASS, 4 tests. They run in the `folder` project only.

What these tests cannot show is the feel on a real phone: the rubber-band bounce of iOS and the notch itself. Plan 5's release checklist covers those by hand.

- [ ] **Step 6: Commit**

```bash
git add src/ui/backStack.ts src/ui/backStack.test.ts src/ui/App.tsx e2e/phone.spec.ts
git commit -m "Handle the back gesture, and test the page shell, reduced motion and refused storage"
```

---

### Task 15: Layout at seven sizes

**Files:**
- Create: `e2e/layout.ts`, `e2e/layout.spec.ts`
- Modify: `src/ui/table.css`, `src/ui/shell.css` (only if an assertion fails)

**Interfaces:**
- Consumes: `data-region`, `data-testid="table"` and the tappable elements of Tasks 8 to 12; `openWith`, `humanStep` (Task 13).
- Produces, from `e2e/layout.ts`, the three assertions of spec 11.1 item 8. `label` is added to the failure message. Later plans may use them on what they add to the screen.
  - `expectNoScroll(page: Page, label = ''): Promise<void>`: nothing scrolls in either direction, and no region or tappable item is pushed off the screen
  - `expectNoOverlap(page: Page, label = ''): Promise<void>`: the regions (score strip, seat labels, centre, trump line, hand, prompt) do not intersect one another, no two buttons intersect, and a button touches only the region it sits in
  - `expectTapTargets(page: Page, label = ''): Promise<void>`: every tappable item is at least 44 by 44 CSS pixels and nothing covers it

- [ ] **Step 1: Write the three assertions**

```ts
// e2e/layout.ts
// The three assertions of spec 11.1 item 8.
import { expect, type Page } from '@playwright/test';

const TAPPABLE = 'button, a[href], input, select, textarea, [role="button"]';

/** Spec 11.1 item 8, first assertion: nothing scrolls in either direction, and nothing is pushed off the screen. */
export async function expectNoScroll(page: Page, label = ''): Promise<void> {
  const problems = await page.evaluate((tappable) => {
    const out: string[] = [];
    const root = document.documentElement;
    window.scrollTo(40, 40);
    if (window.scrollX !== 0 || window.scrollY !== 0) out.push(`the page scrolled to ${window.scrollX}, ${window.scrollY}`);
    if (root.scrollWidth > root.clientWidth) out.push(`page is ${root.scrollWidth} wide in ${root.clientWidth}`);
    if (root.scrollHeight > root.clientHeight) out.push(`page is ${root.scrollHeight} high in ${root.clientHeight}`);
    for (const el of document.querySelectorAll(`[data-testid="table"], [data-region], ${tappable}`)) {
      const box = el.getBoundingClientRect();
      if (box.width === 0 || getComputedStyle(el).visibility === 'hidden') continue;
      const name = el.getAttribute('data-testid') ?? el.getAttribute('data-region') ?? el.textContent ?? '';
      if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) out.push(`${name} holds more than it shows`);
      if (box.left < -0.5 || box.top < -0.5 || box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5) {
        out.push(`${name} is partly off the screen`);
      }
    }
    return out;
  }, TAPPABLE);
  expect(problems, `scrolling ${label}`).toEqual([]);
}

/**
 * Spec 11.1 item 8, second assertion: the score strip, seat labels, trick area, trump line, hand, prompt and
 * buttons do not intersect one another. A button may only touch the region it sits in.
 */
export async function expectNoOverlap(page: Page, label = ''): Promise<void> {
  const problems = await page.evaluate((tappable) => {
    const shown = (el: Element) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== 'hidden';
    const name = (el: Element) => el.getAttribute('data-testid') ?? el.getAttribute('data-card') ?? el.getAttribute('data-region') ?? (el.textContent ?? '').slice(0, 30);
    const cross = (a: Element, b: Element) => {
      const p = a.getBoundingClientRect();
      const q = b.getBoundingClientRect();
      return p.left < q.right - 0.5 && q.left < p.right - 0.5 && p.top < q.bottom - 0.5 && q.top < p.bottom - 0.5;
    };
    const regions = [...document.querySelectorAll('[data-region]')].filter(shown);
    const buttons = [...document.querySelectorAll(tappable)].filter(shown);
    const out: string[] = [];
    regions.forEach((a, i) => {
      for (const b of regions.slice(i + 1)) if (cross(a, b)) out.push(`${name(a)} and ${name(b)}`);
    });
    buttons.forEach((a, i) => {
      for (const b of buttons.slice(i + 1)) if (cross(a, b)) out.push(`${name(a)} and ${name(b)}`);
      for (const region of regions) if (!region.contains(a) && cross(a, region)) out.push(`${name(a)} and ${name(region)}`);
    });
    return out;
  }, TAPPABLE);
  expect(problems, `overlapping ${label}`).toEqual([]);
}

/** Spec 11.1 item 8, third assertion: every tappable item is at least 44 by 44 and uncovered. */
export async function expectTapTargets(page: Page, label = ''): Promise<void> {
  const problems = await page.evaluate((tappable) => {
    const out: string[] = [];
    for (const el of document.querySelectorAll(tappable)) {
      const box = el.getBoundingClientRect();
      if (box.width === 0 || getComputedStyle(el).visibility === 'hidden') continue;
      const name = el.getAttribute('data-testid') ?? el.getAttribute('data-card') ?? (el.textContent ?? '').slice(0, 30);
      if (box.width < 43.5 || box.height < 43.5) out.push(`${name} is ${Math.round(box.width)} by ${Math.round(box.height)}`);
      const points = [
        [box.left + box.width / 2, box.top + box.height / 2], [box.left + 3, box.top + 3], [box.right - 3, box.top + 3], [box.left + 3, box.bottom - 3],
        [box.right - 3, box.bottom - 3],
      ];
      for (const [x, y] of points) {
        const top = document.elementFromPoint(x!, y!);
        if (top === null || !(el === top || el.contains(top))) {
          out.push(`${name} is covered at ${Math.round(x!)}, ${Math.round(y!)}`);
          break;
        }
      }
    }
    return out;
  }, TAPPABLE);
  expect(problems, `tap targets ${label}`).toEqual([]);
}
```

- [ ] **Step 2: Write the layout tests**

The seven sizes are the spec's: three upright phones, two phones on their sides, a tablet and a desktop window. The heights are what is left of the screen once the browser's own bars are taken off.

```ts
// e2e/layout.spec.ts
// Spec 11.1 item 8: seven sizes, each checked in each state, with three assertions.
import { expect, test, type Page } from '@playwright/test';
import type { GameState } from '../src/engine/index.ts';
import { firstToSpeak, handScored, southDecides, southMustDeclare, southMustFollow } from '../src/app/states.ts';
import { humanStep, openWith } from './helpers.ts';
import { expectNoOverlap, expectNoScroll, expectTapTargets } from './layout.ts';

const SIZES = [
  [320, 450],
  [375, 550],
  [430, 740], // upright
  [667, 330],
  [844, 340], // on its side
  [768, 1024],
  [1280, 800],
] as const;
const centre = (page: Page) => page.getByTestId('centre');
const tap = (page: Page, name: string | RegExp) => centre(page).getByRole('button', { name }).click();
const allEight = () => firstToSpeak({ lowestBid: 1, noTrumpLead: 'left' });

const STATES: [string, () => GameState, (page: Page) => Promise<void>][] = [
  [
    'bidding with all eight buttons',
    allEight,
    async (page) => {
      await expect(centre(page).getByRole('button')).toHaveCount(8);
    },
  ],
  ['a pepper confirmation', allEight, (page) => tap(page, /^Big pepper/)],
  ['the declaration: trump', () => southMustDeclare(), async () => {}],
  ['the declaration: partner or card', () => southMustDeclare(), (page) => tap(page, /^Spades/)],
  [
    'the declaration: the discard',
    () => southMustDeclare(),
    async (page) => {
      await tap(page, /^Spades/);
      await tap(page, /^Take a card/);
      await page.getByRole('button', { name: '9 of diamonds' }).click();
    },
  ],
  // Scores of three digits and below zero, for the score strip at 320 pixels.
  ['play it or let them have it', () => southDecides(6, [103, -14]), async () => {}],
  ['play', southMustFollow, async () => {}],
  ['the hand result', () => handScored([103, -14]), async () => {}],
];

for (const [name, game, reach] of STATES) {
  test(`layout holds at every size: ${name} (11.1 item 8)`, async ({ page }) => {
    await openWith(page, game());
    await humanStep(page);
    await reach(page);
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      const label = `in "${name}" at ${width} by ${height}`;
      await expectNoScroll(page, label);
      await expectNoOverlap(page, label);
      await expectTapTargets(page, label);
    }
  });
}

test('turning the phone during the discard keeps the choice (11.1 item 8, 11.2 item 5)', async ({ page }) => {
  await openWith(page, southMustDeclare());
  await humanStep(page);
  await tap(page, /^Spades/);
  await tap(page, /^Take a card/);
  await page.getByRole('button', { name: '9 of diamonds' }).click();
  await page.setViewportSize({ width: 667, height: 375 });
  await expect(page.locator('[data-card="9D"]')).toHaveAttribute('data-selected', 'true');
  await page.setViewportSize({ width: 375, height: 667 });
  await tap(page, 'Discard 9 of diamonds');
  await expect(page.getByTestId('hand').locator('[data-card="9D"]')).toHaveCount(0);
});

test('six cards fit across 320 pixels, none covering another (6.2)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 450 });
  await openWith(page, southMustFollow());
  await humanStep(page);
  const boxes = await page
    .getByTestId('hand')
    .locator('[data-card]')
    .evaluateAll((cards) => cards.map((c) => c.getBoundingClientRect().toJSON()));
  expect(boxes).toHaveLength(6);
  for (const [i, box] of boxes.entries()) {
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    if (i > 0) expect(box.left).toBeGreaterThanOrEqual(boxes[i - 1]!.right);
  }
  expect(boxes[5]!.right).toBeLessThanOrEqual(320);
});
```

- [ ] **Step 3: Run them, and fix the stylesheet until they pass**

Run: `npm run build`, then `npx playwright test e2e/layout.spec.ts`
Expected: PASS, 10 tests. Each of the first eight checks one state at all seven sizes.

If an assertion fails, its message names the state, the size and the two things that collide. Change `table.css` or `shell.css`, never the test and never the sizes. The usual causes: a panel taller than the centre at 667 by 330 (make its buttons share rows), and a long line of text that wraps into the hand (give the line a fixed minimum height).

- [ ] **Step 4: Commit**

```bash
git add e2e/layout.ts e2e/layout.spec.ts src/ui/table.css src/ui/shell.css
git commit -m "Test the layout at seven sizes, in every state of a hand"
```

---

### Task 16: Accessibility scan, one hand by keyboard, and the final check

**Files:**
- Create: `e2e/a11y.spec.ts`
- Modify: files under `src/ui/` (only if the scan finds a problem)

**Interfaces:**
- Consumes: `AxeBuilder` from `@axe-core/playwright`; `openWith`, `humanStep`, `waiting` (Task 13); the prepared games of Task 1.
- Produces: nothing that later plans use.

- [ ] **Step 1: Write the scan and the keyboard test**

```ts
// e2e/a11y.spec.ts
// Spec 11.1 item 10: a scan of every screen, and one hand played by keyboard alone.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { GameState } from '../src/engine/index.ts';
import {
  firstToSpeak, forcedDealer, gameWon, handScored, midTrick, southDecides, southHandsOver, southMustDeclare, southMustFollow, southSitsOut,
} from '../src/app/states.ts';
import { humanStep, openWith, waiting } from './helpers.ts';

const centre = (page: Page) => page.getByTestId('centre');
const tap = (page: Page, name: string | RegExp) => centre(page).getByRole('button', { name }).click();
const menu = async (page: Page, entry: string) => {
  await page.getByRole('button', { name: 'Menu' }).click();
  if (entry !== 'Menu') await page.getByRole('dialog').getByRole('button', { name: entry }).click();
};
const none = async () => {};

/** Every screen: its name, the saved game to open on (null for none), and how to get there once it is open. */
const SCREENS: [string, (() => GameState) | null, (page: Page) => Promise<void>][] = [
  ['Home', null, none],
  ['Home with a game saved', midTrick, (page) => menu(page, 'Home')],
  ['where things stand', midTrick, none],
  ['bidding', () => firstToSpeak({ lowestBid: 1, noTrumpLead: 'left' }), async (page) => void (await humanStep(page))],
  [
    'a pepper confirmation',
    () => firstToSpeak(),
    async (page) => {
      await humanStep(page);
      await tap(page, /^Little pepper/);
    },
  ],
  ['the declaration: trump', () => southMustDeclare(), async (page) => void (await humanStep(page))],
  [
    'the declaration: partner or card',
    () => southMustDeclare(),
    async (page) => {
      await humanStep(page);
      await tap(page, /^Hearts/);
    },
  ],
  [
    'the declaration: the discard',
    () => southMustDeclare(),
    async (page) => {
      await humanStep(page);
      await tap(page, /^Hearts/);
      await tap(page, /^Take a card/);
      await page.getByRole('button', { name: 'Ace of hearts' }).click();
    },
  ],
  [
    'handing over a card',
    southHandsOver,
    async (page) => {
      await humanStep(page);
      await page.getByRole('button', { name: 'Jack of spades' }).click();
    },
  ],
  ['play it or let them have it', () => southDecides(), async (page) => void (await humanStep(page))],
  ['play, with cards that cannot be played', southMustFollow, async (page) => void (await humanStep(page))],
  ['sitting out', southSitsOut, none],
  ['the hand result', () => handScored(), async (page) => void (await humanStep(page))],
  ['game over', gameWon, none],
  ['the menu', midTrick, (page) => menu(page, 'Menu')],
  ['This hand', midTrick, (page) => menu(page, 'This hand')],
  ['Score sheet', () => handScored(), (page) => menu(page, 'Score sheet')],
  ['How to play', midTrick, (page) => menu(page, 'How to play')],
  ['Settings', midTrick, (page) => menu(page, 'Settings')],
  ['New game, asking first', midTrick, (page) => menu(page, 'New game')],
];

for (const [name, game, reach] of SCREENS) {
  test(`no serious accessibility problem: ${name} (11.1 item 10)`, async ({ page }) => {
    if (game === null) await page.goto('./');
    else await openWith(page, game());
    await reach(page);
    const { violations } = await new AxeBuilder({ page }).analyze();
    const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
}

/** Tab until the control has the focus, then Enter: nothing but the keyboard. */
async function press(page: Page, control: Locator): Promise<void> {
  for (let i = 0; i < 80; i++) {
    if (await control.evaluate((el) => el === document.activeElement)) {
      await page.keyboard.press('Enter');
      return;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error('Tab never reached the control.');
}

test('one hand is played by keyboard alone (11.1 item 10)', async ({ page }) => {
  // The forced dealer names clubs, so the hand must be played: six tricks, every card by keyboard.
  await openWith(page, forcedDealer());
  let played = 0;
  for (let i = 0; i < 40; i++) {
    const kind = await waiting(page);
    if (kind === 'result') break;
    if (kind === 'carry-on') await press(page, centre(page).getByRole('button', { name: 'Carry on' }));
    else if (kind === 'bid') await press(page, centre(page).getByRole('button', { name: '3', exact: true }));
    else if (kind === 'declare') {
      await press(page, centre(page).getByRole('button', { name: /^Clubs/ }));
      await press(page, centre(page).getByRole('button', { name: 'Bring partner along' }));
    } else if (kind === 'play') {
      await press(page, page.getByTestId('hand').locator('[data-state="playable"]').first());
      played += 1;
    } else throw new Error(`Unexpected step: ${kind}`);
  }
  expect(played).toBe(6);
  await expect(page.getByTestId('result-panel')).toContainText('You bid 3 and took');
  await press(page, centre(page).getByRole('button', { name: /^(Next hand|See result)$/ }));
  await expect(page.getByTestId('result-panel')).toHaveCount(0);
});
```

- [ ] **Step 2: Run them, and fix what they find**

Run: `npm run build`, then `npx playwright test e2e/a11y.spec.ts`
Expected: PASS, 21 tests: twenty screens scanned, and one hand played with the Tab and Enter keys alone.

A failure names the rule and the element. Fix the screen, never the test: a contrast below 4.5 to 1 is fixed in the stylesheet; a control without a name gets its name from `words.ts`. The scan reports only problems of impact `serious` or `critical` (spec 11.1 item 10).

- [ ] **Step 3: Run everything**

Run: `npm run format`, then `npm run check`
Expected: PASS. The unit and component tests of this plan are 145 in 14 files. With plans 1 and 2 (336 in 32) and without `src/App.test.tsx`, which Task 8 removed, the whole run ends with `Test Files 45 passed (45)` and `Tests 480 passed (480)`. A lower count means a test file has dropped out of a project's `include` list.

Run: `npm run e2e`
Expected: PASS, 42 tests: 40 in `folder` and 2 in `root`, all in Chromium. The whole-game test dominates the time. It is allowed five minutes, and how long it takes depends on how long plan 2's computer players think.

- [ ] **Step 4: Play it once by hand**

Run: `npm run preview:folder`, and open `http://localhost:4317/pepper/` in a browser. Stop the server with Ctrl+C afterwards.

Play one hand at the normal pace and check what no test can: that each announcement of a computer player can be read before the next one, that the finished trick stays long enough to see who won it, and that nothing on the table surprises. If the pace feels wrong, change `PACE` in `src/app/controller.ts` and the three rows of the pace test in `src/app/controller.turns.test.ts` together.

- [ ] **Step 5: Commit**

```bash
git add e2e/a11y.spec.ts src/ui
git commit -m "Scan every screen for accessibility problems and play a hand by keyboard"
```
