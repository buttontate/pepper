# Pepper Rules Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tested, deterministic rules engine for Pepper as the owner's table plays it, together with the project's toolchain. No screen yet.

**Architecture:** Pure TypeScript functions over one plain-data `GameState`. `applyAction(state, action)` returns the next state, `legalActions(state)` lists what may happen next, and `viewFor(state, seat)` returns what one seat is allowed to know. The only randomness is a seeded generator carried inside the state. The computer players, the game controller and the screen (plans 2 and 3) are built on these functions and never reach around them.

**Tech Stack:** TypeScript 6.0 (strict, erasable syntax only), React 19, Vite 8, Vitest 5, ESLint 10, Prettier 3, Node 26, npm.

**Spec:** `docs/superpowers/specs/2026-12-07-pepper-web-app-design.md`. This plan implements sections 5 (the rules), 8.1 to 8.3 (the engine, its pauses, the shuffle) and 11.1 items 1, 2 and 11.

**Plan 1 of 5.** Plan 2 builds the computer players, plan 3 the game on screen, plan 4 the home screen, offline play and updates, and plan 5 the release. Each later plan lists what it consumes from this one in its tasks' Interfaces blocks.

## Global Constraints

- Seats are numbers 0 to 3: South, West, North, East, clockwise. "To the left" is `(seat + 1) % 4`; a partner is `(seat + 2) % 4`. Team 0 is "Us" (South and North); team 1 is "Them" (West and East). `seat % 2` is the team.
- The deck is 24 cards. A card is a number 0 to 23: `suit * 6 + rank`. Suits 0 to 3 are spades, hearts, diamonds, clubs. Ranks 0 to 5 are 9, 10, J, Q, K, A. No trump is the number 4. The same-colour suit of `s` is `3 - s`.
- Bids are levels 1 to 7: 1 to 5, then 6 for little pepper and 7 for big pepper. Bid values are 1, 2, 3, 4, 5, 7 and 14. Both peppers promise all six tricks.
- The game is to 30. The lowest bid is 3 by default (the other choice is 1). At no trump the player to the bidder's left leads by default (the other choice is the bidder).
- Nothing under `src/engine/` may touch the screen, timers, storage or the network, or use any randomness except the generator carried in the state: no `Math.random`, `Date`, `crypto`, `performance`, `window`, `document`, `localStorage`. The lint configuration in Task 1 reports each of these, and any import from outside `src/engine/`, in every engine file that is not a test.
- `GameState` and everything inside it is plain JSON data: numbers, strings, booleans, `null`, arrays and plain objects. No `undefined` values, class instances, `Map`, `Set` or `NaN`.
- `applyAction` and `setSettings` never change the state they are given. They return a new one.
- TypeScript is strict with `noUncheckedIndexedAccess` and `erasableSyntaxOnly` (no `enum`, no `namespace`, no constructor parameter properties). Relative imports carry the `.ts` extension. Type-check against the ES2022 library only, because the oldest supported browsers are Chrome 100 and Safari 15.4.
- This plan adds no runtime dependency beyond React and React DOM, which the spec names (8.4).
- Tests sit beside the code as `*.test.ts`. A test that pins a rule names it in its title, for example `(5.5 rule 4)`.
- The test code in this plan is written for reading and its lines are long. Before every commit run `npm run format`, then `npm run typecheck` and `npm run lint`. Expect the formatter to re-wrap the long lines.
- To run one test by name, Vitest 5 matches the full name joined with ` > `: `npx vitest run src/engine/cards.test.ts -t "cards > sorts a hand"`. A name that matches nothing still exits 0 with every test skipped, so read the counts.
- Git: the repository's local identity is already set to the owner's personal account. Never change git configuration, never pass `--author`, never push, and never create a remote. Nothing is published by this plan.

## Review Focus

Five ways this engine is most likely to hurt a player that the rules in section 5 do not spell out. Each is pinned by a test in the task named.

1. **A game reloaded from storage in the middle of a trick.** A state that has been through `JSON.stringify` and `JSON.parse` must continue exactly as the original would. Pinned in Task 11.
2. **A tap that arrives late or twice.** An action that is not legal in the current state (wrong seat, a card already played, anything after the game is over) must throw `IllegalActionError` and leave the state it was given untouched. Pinned from Task 5 on: the test helper `run` deep-freezes every state before applying the next action, and the state it returns, so every illegal action in a test is tried on a frozen state.
3. **A long, ugly game.** Scores far below zero and a tie at 30 or more must simply play on. Pinned in Task 9.
4. **A setting changed at an awkward moment.** During the bidder's declaration, at the hand result, or on a no-trump hand already under way: the hand in progress keeps the rules it started with. Pinned in Task 9, and for the per-seat view in Task 10.
5. **The left bower in every role.** Led, followed, held as the only "club", sorted in a hand, and at no trump where it is an ordinary jack. Pinned in Tasks 2 and 8.

## File Structure

```
src/engine/
  cards.ts      card numbers and codes, bowers, ranking, hand sorting
  rng.ts        seeded generator, unbiased shuffle, the deal, seed hashing
  bids.ts       the bid ladder: value and tricks promised
  scoring.ts    points for a finished hand; who has won the game
  tricks.ts     which cards may be played to a trick; who wins it
  types.ts      Settings, Action, HandState, GameState, HandResult, SeatView
  game.ts       newGame, legalActions, applyAction, setSettings
  setup.ts      gameFromDeal (a game whose first hand has chosen cards) and gameFromScores (a game picked up from its score sheet)
  view.ts       viewFor (what one seat may know) and decisionSeed
  testkit.ts    helpers for tests in this and later plans: run, playCards, Deal A
  index.ts      the public surface: re-exports everything above except testkit
```

Each file has one job and no file imports from outside `src/engine/`.

---

### Task 1: The toolchain and an empty app

**Files:**
- Create: `package.json`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `.gitignore`, `.gitattributes`, `.node-version`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/test/setup-dom.ts`
- Test: `src/App.test.tsx`

**Interfaces:**
- Consumes: nothing.
- Produces: the npm scripts every later task runs: `npm test` (unit and component tests), `npm run test:slow`, `npm run typecheck`, `npm run lint`, `npm run format`, `npm run build`, and `npm run check` (type-check, lint, format check and tests together). Unit tests are `src/**/*.test.ts` and `eval/**/*.test.ts` and run in Node; component tests are `src/**/*.test.tsx` and run in jsdom; files named `*.slow.test.ts` run only with `npm run test:slow`. Code under `src/` is type-checked for the browser (ES2022 and DOM, no Node types). Code under `eval/` and `scripts/` is type-checked for Node and can be run directly with `node file.ts`. `npm run test:slow` exits 1 with "No test files found" until plan 2 adds the first slow test. Tests do not read `vite.config.ts`: a `define` or plugin that tests need must also be set in `vitest.config.ts`.

Do not run `npm create vite` in this folder: on a folder that already holds files it either does nothing or deletes them. Write the files below by hand. Every version here was installed and run together on this machine on 2026-12-07.

TypeScript stays on 6.0 on purpose. TypeScript 7.0 has no programming interface yet, so `typescript-eslint` 8 refuses to install beside it. Move to 7 when `typescript-eslint` accepts it.

- [ ] **Step 1: Write the configuration files**

The first line of each block names the file. Leave it out of `package.json` and `.prettierrc.json`, which take no comments.

```json
// package.json
{
  "name": "pepper",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "typecheck": "tsc -b",
    "lint": "eslint . --max-warnings 0",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "test": "vitest run --project unit --project dom",
    "test:slow": "vitest run --project slow",
    "check": "npm run typecheck && npm run lint && npm run format:check && npm test"
  },
  "dependencies": {
    "react": "^19.3.1",
    "react-dom": "^19.3.1"
  },
  "devDependencies": {
    "@eslint/js": "^10.0.1",
    "@testing-library/dom": "^10.4.2",
    "@testing-library/jest-dom": "^8.0.0",
    "@testing-library/react": "^16.3.3",
    "@testing-library/user-event": "^14.6.14",
    "@types/node": "^26.6.11",
    "@types/react": "^19.3.3",
    "@types/react-dom": "^19.3.0",
    "@vitejs/plugin-react": "^6.3.1",
    "eslint": "^10.16.0",
    "eslint-plugin-react-hooks": "^7.1.1",
    "eslint-plugin-react-refresh": "^0.5.8",
    "globals": "^17.15.0",
    "jsdom": "^31.0.1",
    "prettier": "^3.10.2",
    "typescript": "~6.0.3",
    "typescript-eslint": "^8.75.0",
    "vite": "^8.4.1",
    "vitest": "^5.1.2"
  }
}
```

```json
// tsconfig.json
{
  "files": [],
  "references": [{ "path": "./tsconfig.app.json" }, { "path": "./tsconfig.node.json" }]
}
```

```json
// tsconfig.app.json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.app.tsbuildinfo",
    "target": "es2022",
    "lib": ["ES2022", "DOM"],
    "module": "esnext",
    "types": ["vite/client"],
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "erasableSyntaxOnly": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src"]
}
```

```json
// tsconfig.node.json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.node.tsbuildinfo",
    "target": "es2022",
    "lib": ["ES2022"],
    "types": ["node"],
    "skipLibCheck": true,
    "module": "nodenext",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "erasableSyntaxOnly": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["vite.config.ts", "vitest.config.ts", "eval", "scripts"]
}
```

```ts
// vite.config.ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative, so the same build works from a folder (GitHub Pages) and from the root of a domain.
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
});
```

```ts
// vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          environment: 'node',
          include: ['src/**/*.test.ts', 'eval/**/*.test.ts'],
          exclude: ['**/*.slow.test.ts'],
        },
      },
      {
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: ['src/**/*.test.tsx'],
          setupFiles: ['./src/test/setup-dom.ts'],
        },
      },
      {
        test: {
          name: 'slow',
          environment: 'node',
          include: ['src/**/*.slow.test.ts', 'eval/**/*.slow.test.ts'],
          testTimeout: 600_000,
        },
      },
    ],
  },
});
```

```js
// eslint.config.js
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  globalIgnores(['dist', '.vitest', 'playwright-report', 'test-results']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: { globals: globals.browser },
    rules: {
      // Node runs some of these files directly, so a relative import must name the real file.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^[.][.]?(?:/.*)?(?<![.](?:ts|tsx|css|svg|png|json))$',
              message: 'Write the file extension (.ts or .tsx) in relative imports.',
            },
          ],
        },
      ],
    },
  },
  {
    // The rules engine touches nothing outside itself (spec 8.1). Its tests are not held to this.
    files: ['src/engine/**/*.ts'],
    ignores: ['src/engine/**/*.test.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'localStorage',
        'crypto',
        'performance',
        'Date',
        'setTimeout',
        'setInterval',
        'fetch',
      ],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random' }],
      // This entry replaces the one above for engine files, so the file-extension pattern is written again.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^[.][.]?(?:/.*)?(?<![.](?:ts|tsx|css|svg|png|json))$',
              message: 'Write the file extension (.ts or .tsx) in relative imports.',
            },
            { regex: '^[.][.]/', message: 'Nothing under src/engine/ imports from outside it.' },
          ],
        },
      ],
    },
  },
]);
```

```json
// .prettierrc.json
{ "singleQuote": true, "printWidth": 120 }
```

```
# .prettierignore
dist
docs
evaluation
package-lock.json
```

```
# .gitignore
node_modules
dist
.vitest
playwright-report
test-results
eval-results
*.local
```

```
# .gitattributes
* text=auto eol=lf
*.png binary
```

`.node-version` holds the single line `26`.

```html
<!-- index.html -->
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Pepper</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

```ts
// src/test/setup-dom.ts
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Vitest runs with globals off, so Testing Library cannot register its own cleanup.
afterEach(() => {
  cleanup();
});
```

- [ ] **Step 2: Install**

Run: `npm install`
Expected: it finishes with no `ERESOLVE` error and writes `package-lock.json`.

Run: `npx tsc --version`
Expected: `Version 6.0.3` (or a later 6.0 patch).

- [ ] **Step 3: Write the failing test**

```tsx
// src/App.test.tsx
import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { App } from './App.tsx';

test('the app shows its name', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Pepper' })).toBeInTheDocument();
});
```

- [ ] **Step 4: Run the test to see it fail**

Run: `npx vitest run src/App.test.tsx`
Expected: FAIL, because `./App.tsx` does not exist.

- [ ] **Step 5: Write `src/App.tsx` and `src/main.tsx`**

`App` is a function component that returns the heading `Pepper` and nothing else; plan 3 replaces it. `main.tsx` renders `<App />` inside `StrictMode` into `#root` with `createRoot`.

- [ ] **Step 6: Run everything**

Run: `npm run format`, then `npm run check`, then `npm run build`
Expected: `check` ends with `Test Files 1 passed (1)`; `build` ends with `✓ built in` and writes `dist/index.html`.

Run: `git status --short`
Expected: the new files only. `docs/` shows no change: the formatter must not touch it.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts vitest.config.ts eslint.config.js .prettierrc.json .prettierignore .gitignore .gitattributes .node-version index.html src
git commit -m "Set up TypeScript, Vite, Vitest, ESLint and Prettier with an empty app"
```

---

### Task 2: Cards

**Files:**
- Create: `src/engine/cards.ts`
- Test: `src/engine/cards.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces, exported from `src/engine/cards.ts`:
  - `type Suit = 0 | 1 | 2 | 3`, `type Trump = Suit | 4`, `type Card = number`, `const NO_TRUMP = 4`
  - `suitOf(card: Card): Suit` (the suit printed on the card), `rankOf(card: Card): number`
  - `cardCode(card: Card): string` gives `'9S'`, `'10H'`, `'JC'`; `parseCard(code: string): Card` is its inverse and throws on anything else; `parseCards(codes: string): Card[]` splits on whitespace
  - `isRightBower(card: Card, trump: Trump): boolean`, `isLeftBower(card: Card, trump: Trump): boolean`, `isTrump(card: Card, trump: Trump): boolean`
  - `effectiveSuit(card: Card, trump: Trump): Suit`: the suit the card counts as when following and winning
  - `strength(card: Card, trump: Trump): number`: 0 to 5 outside trump (9 low, ace high); 10 to 16 for a trump in the order 9, 10, Q, K, A, left bower, right bower
  - `sortHand(cards: Card[], trump: Trump | null): Card[]`: a new array with trumps first from the highest, then spades, hearts, diamonds, clubs, each from its highest card

- [ ] **Step 1: Write the failing test**

```ts
// src/engine/cards.test.ts
import { describe, expect, it } from 'vitest';
import {
  NO_TRUMP, cardCode, effectiveSuit, isLeftBower, isRightBower, isTrump,
  parseCard, parseCards, rankOf, sortHand, strength, suitOf,
} from './cards.ts';

const S = 0, H = 1, D = 2, C = 3;
const falling = (xs: number[]) => xs.every((x, i) => i === 0 || x < (xs[i - 1] as number));

describe('cards', () => {
  it('numbers the 24 cards suit * 6 + rank and reads their codes (5.2 rule 3)', () => {
    expect(parseCard('9S')).toBe(0);
    expect(parseCard('AS')).toBe(5);
    expect(parseCard('10H')).toBe(7);
    expect(parseCard('JC')).toBe(20);
    expect(parseCard('AC')).toBe(23);
    const all = Array.from({ length: 24 }, (_, c) => c);
    expect(all.map((c) => parseCard(cardCode(c)))).toEqual(all);
    expect(suitOf(20)).toBe(C);
    expect(rankOf(20)).toBe(2);
    for (const bad of ['1S', 'JX', '', 'js', '11H']) expect(() => parseCard(bad)).toThrow();
    expect(parseCards('JS  AS 9H')).toEqual([2, 5, 6]);
  });

  it('ranks the seven trumps: right bower, left bower, A, K, Q, 10, 9 (5.3 rule 1)', () => {
    const trumps = parseCards('JS JC AS KS QS 10S 9S');
    expect(falling(trumps.map((c) => strength(c, S)))).toBe(true);
    expect(trumps.every((c) => isTrump(c, S))).toBe(true);
    expect(isRightBower(parseCard('JS'), S)).toBe(true);
    expect(Array.from({ length: 24 }, (_, c) => c).filter((c) => isTrump(c, S))).toHaveLength(7);
  });

  it('makes the left bower a trump and not a card of its printed suit (5.3 rules 2 and 5)', () => {
    expect(isLeftBower(parseCard('JC'), S)).toBe(true);
    expect(isLeftBower(parseCard('JS'), C)).toBe(true);
    expect(isLeftBower(parseCard('JD'), H)).toBe(true);
    expect(isLeftBower(parseCard('JH'), D)).toBe(true);
    expect(isLeftBower(parseCard('JH'), S)).toBe(false);
    expect(effectiveSuit(parseCard('JC'), S)).toBe(S);
    expect(effectiveSuit(parseCard('JC'), H)).toBe(C);
    expect(effectiveSuit(parseCard('KC'), S)).toBe(C);
  });

  it('ranks the other suits A, K, Q, J, 10, 9 and lets any trump beat them (5.3 rule 3)', () => {
    expect(falling(parseCards('AH KH QH JH 10H 9H').map((c) => strength(c, S)))).toBe(true);
    expect(falling(parseCards('AC KC QC 10C 9C').map((c) => strength(c, S)))).toBe(true);
    expect(strength(parseCard('9S'), S)).toBeGreaterThan(strength(parseCard('AH'), S));
  });

  it('has no bowers at no trump (5.3 rule 4)', () => {
    expect(Array.from({ length: 24 }, (_, c) => c).some((c) => isTrump(c, NO_TRUMP))).toBe(false);
    expect(isLeftBower(parseCard('JC'), NO_TRUMP)).toBe(false);
    expect(effectiveSuit(parseCard('JC'), NO_TRUMP)).toBe(C);
    expect(falling(parseCards('AS KS QS JS 10S 9S').map((c) => strength(c, NO_TRUMP)))).toBe(true);
  });

  it('sorts a hand with trumps first and the left bower among them (6.2)', () => {
    const hand = parseCards('9H AC JC QH KS JS');
    expect(sortHand(hand, S).map(cardCode)).toEqual(['JS', 'JC', 'KS', 'QH', '9H', 'AC']);
    expect(sortHand(hand, null).map(cardCode)).toEqual(['KS', 'JS', 'QH', '9H', 'AC', 'JC']);
    expect(sortHand(hand, NO_TRUMP).map(cardCode)).toEqual(['KS', 'JS', 'QH', '9H', 'AC', 'JC']);
    expect(hand.map(cardCode)).toEqual(['9H', 'AC', 'JC', 'QH', 'KS', 'JS']);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/engine/cards.test.ts`
Expected: FAIL, because `./cards.ts` does not exist.

- [ ] **Step 3: Implement `src/engine/cards.ts`** with the exports listed under Interfaces.

Codes are the rank label (`9`, `10`, `J`, `Q`, `K`, `A`) followed by the suit letter (`S`, `H`, `D`, `C`), upper case only.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/engine/cards.test.ts`
Expected: PASS, 6 tests.

- [ ] **Step 5: Commit**

```bash
git add src/engine/cards.ts src/engine/cards.test.ts
git commit -m "Add card numbering, bowers and ranking"
```

---

### Task 3: The seeded shuffle

**Files:**
- Create: `src/engine/rng.ts`
- Test: `src/engine/rng.test.ts`

**Interfaces:**
- Consumes: `Card` from `./cards.ts`.
- Produces, exported from `src/engine/rng.ts`:
  - `type RngState = [number, number, number, number]`: four unsigned 32-bit numbers
  - `rngFromSeed(seedHex: string): RngState`: the dealing generator for a game seed of exactly 32 lower-case hex characters (128 bits); throws on anything else
  - `rngFromNumber(n: number): RngState`: a generator for a computer player's own use, from a 32-bit number
  - `nextUint32(rng: RngState): number`, `nextBelow(rng: RngState, n: number): number` (an unbiased integer from 0 to n − 1), `shuffle<T>(rng: RngState, items: T[]): void`. All three advance `rng` in place.
  - `dealHands(rng: RngState): Card[][]`: shuffles the 24 cards and returns four hands of six, indexed by seat, each sorted ascending
  - `hashSeed(seedHex: string, ...parts: number[]): number`: a 32-bit digest of the seed and some integers

- [ ] **Step 1: Write the failing test**

```ts
// src/engine/rng.test.ts
import { describe, expect, it } from 'vitest';
import { dealHands, hashSeed, nextBelow, nextUint32, rngFromNumber, rngFromSeed } from './rng.ts';

const SEED = '000102030405060708090a0b0c0d0e0f';

describe('seeded generator', () => {
  it('repeats exactly for a seed (8.2)', () => {
    const rng = rngFromSeed(SEED);
    expect(rng).toEqual([2283471683, 1420322149, 3375026540, 2089881863]);
    expect([1, 2, 3, 4, 5].map(() => nextUint32(rng))).toEqual([
      3437847403, 43778790, 3003251434, 382563150, 1555088186,
    ]);
    expect(rngFromSeed('00000000000000000000000000000000')).toEqual([
      2445186478, 2630378388, 233408357, 2276848731,
    ]);
  });

  it('accepts only 32 lower-case hex characters as a seed', () => {
    for (const bad of ['', 'abc', SEED.toUpperCase(), SEED + '0', SEED.slice(1) + 'g']) {
      expect(() => rngFromSeed(bad)).toThrow();
    }
  });

  it('gives computer players a separate stream', () => {
    expect(rngFromNumber(12345)).toEqual([1456961826, 1062202847, 4076748201, 317991008]);
    expect(rngFromNumber(0)).not.toEqual(rngFromSeed('00000000000000000000000000000000'));
    expect(hashSeed(SEED, 1, 0, 0)).toBe(2233372651);
    expect(hashSeed(SEED, 1, 0, 1)).toBe(396557102);
    expect(hashSeed(SEED, 2, 7, 3)).toBe(343640556);
  });

  it('draws whole numbers below n without bias', () => {
    const rng = rngFromSeed(SEED);
    const counts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 60_000; i++) counts[nextBelow(rng, 6)]!++;
    expect(counts).toEqual([9932, 10003, 9878, 10045, 10113, 10029]);
  });

  it('deals every card to every seat equally often (8.3, 11.1 item 11)', () => {
    const rng = rngFromSeed(SEED);
    const seen = Array.from({ length: 4 }, () => new Array<number>(24).fill(0));
    for (let n = 0; n < 100_000; n++) {
      const hands = dealHands(rng);
      expect(hands.map((h) => h.length)).toEqual([6, 6, 6, 6]);
      hands.forEach((hand, seat) => hand.forEach((card) => { seen[seat]![card]!++; }));
    }
    for (const seat of seen) {
      for (const count of seat) {
        expect(count).toBeGreaterThanOrEqual(24_400);
        expect(count).toBeLessThanOrEqual(25_600);
      }
    }
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/engine/rng.test.ts`
Expected: FAIL, because `./rng.ts` does not exist.

- [ ] **Step 3: Implement `src/engine/rng.ts`**

The exact numbers in the test depend on this algorithm (xoshiro128\*\* with a scrambled seed), so it is given in full. Saved games carry the generator's state, so it must never change once released.

```ts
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
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/engine/rng.test.ts`
Expected: PASS, 5 tests. The dealing test takes about a second.

- [ ] **Step 5: Commit**

```bash
git add src/engine/rng.ts src/engine/rng.test.ts
git commit -m "Add the seeded generator, unbiased shuffle and deal"
```

---

### Task 4: Bids and scoring

**Files:**
- Create: `src/engine/bids.ts`, `src/engine/scoring.ts`
- Test: `src/engine/scoring.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - from `src/engine/bids.ts`: `type Bid = 1 | 2 | 3 | 4 | 5 | 6 | 7`, `const LITTLE_PEPPER = 6`, `const BIG_PEPPER = 7`, `bidValue(bid: Bid): number` (1, 2, 3, 4, 5, 7, 14), `tricksPromised(bid: Bid): number` (1 to 5, then 6 and 6), `isPepper(bid: Bid): boolean`
  - from `src/engine/scoring.ts`: `type Team = 0 | 1`; `scoreHand(o: { bid: Bid; letGo: boolean; bidderTricks: number; otherTricks: number }): { bidding: number; other: number }`, the change in each side's score; `gameWinner(scores: [number, number]): Team | null`

- [ ] **Step 1: Write the failing test**

The seventeen rows are the worked examples of spec 5.10, in order. `us` says whether the bidder is on team "Us".

```ts
// src/engine/scoring.test.ts
import { describe, expect, it } from 'vitest';
import { BIG_PEPPER, LITTLE_PEPPER, bidValue, isPepper, tricksPromised, type Bid } from './bids.ts';
import { gameWinner, scoreHand } from './scoring.ts';

// [example, bidder is on Us, bid, let go, bidder's tricks, other team's tricks, Us, Them]
const EXAMPLES: [number, boolean, Bid, boolean, number, number, number, number][] = [
  [1, true, 4, false, 5, 1, 4, 1],
  [2, true, 4, false, 4, 2, 4, 2],
  [3, true, 4, false, 6, 0, 4, -4],
  [4, true, 4, false, 3, 3, -4, 3],
  [5, false, 3, false, 2, 4, 4, -3],
  [6, true, 5, true, 0, 0, 5, 0],
  [7, true, LITTLE_PEPPER, false, 6, 0, 7, -7],
  [8, true, LITTLE_PEPPER, false, 2, 1, -7, 7],
  [9, false, BIG_PEPPER, false, 6, 0, -14, 14],
  [10, false, BIG_PEPPER, false, 0, 1, 14, -14],
  [11, false, BIG_PEPPER, true, 0, 0, 0, 14],
  [12, false, 3, false, 6, 0, -3, 3],
  [13, true, 3, false, 3, 3, 3, 3],
  [14, false, 4, true, 0, 0, 0, 4],
  [15, false, BIG_PEPPER, false, 6, 0, -14, 14],
  [16, true, LITTLE_PEPPER, true, 0, 0, 7, 0],
  [17, false, 3, false, 0, 6, 6, -3],
];

describe('scoring', () => {
  it.each(EXAMPLES)('worked example %i (5.10)', (_n, us, bid, letGo, bidderTricks, otherTricks, usPoints, themPoints) => {
    const { bidding, other } = scoreHand({ bid, letGo, bidderTricks, otherTricks });
    expect(us ? [bidding, other] : [other, bidding]).toEqual([usPoints, themPoints]);
  });

  it('gives every bid its value and promise (5.1, 5.5 rule 2)', () => {
    const bids: Bid[] = [1, 2, 3, 4, 5, LITTLE_PEPPER, BIG_PEPPER];
    expect(bids.map(bidValue)).toEqual([1, 2, 3, 4, 5, 7, 14]);
    expect(bids.map(tricksPromised)).toEqual([1, 2, 3, 4, 5, 6, 6]);
    expect(bids.map(isPepper)).toEqual([false, false, false, false, false, true, true]);
  });

  it('scores nothing extra for tricks beyond the bid (5.10)', () => {
    expect(scoreHand({ bid: 1, letGo: false, bidderTricks: 5, otherTricks: 1 })).toEqual({ bidding: 1, other: 1 });
  });

  it('ends the game at 30 or more only when the scores differ (5.11)', () => {
    expect(gameWinner([29, 12])).toBeNull();
    expect(gameWinner([30, 12])).toBe(0);
    expect(gameWinner([12, 34])).toBe(1);
    expect(gameWinner([33, 31])).toBe(0);
    expect(gameWinner([31, 31])).toBeNull();
    expect(gameWinner([-45, 30])).toBe(1);
    expect(gameWinner([-45, 29])).toBeNull();
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/engine/scoring.test.ts`
Expected: FAIL, because `./bids.ts` does not exist.

- [ ] **Step 3: Implement `src/engine/bids.ts` and `src/engine/scoring.ts`** to the table in spec 5.10.

A pepper is made only when the bidder's side took all six tricks. A pepper hand that stopped early arrives here with fewer than six tricks in total and is scored as set.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/engine/scoring.test.ts`
Expected: PASS, 20 tests.

- [ ] **Step 5: Commit**

```bash
git add src/engine/bids.ts src/engine/scoring.ts src/engine/scoring.test.ts
git commit -m "Add the bid ladder and hand scoring with the seventeen worked examples"
```

---

### Task 5: A new game and the bidding

**Files:**
- Create: `src/engine/types.ts`, `src/engine/game.ts`, `src/engine/setup.ts`, `src/engine/testkit.ts`
- Test: `src/engine/bidding.test.ts`

**Interfaces:**
- Consumes: `Card`, `Suit`, `Trump`, `parseCards` (Task 2); `RngState`, `rngFromSeed`, `nextBelow`, `dealHands` (Task 3); `Bid`, `Team` (Task 4).
- Produces:
  - `src/engine/types.ts`, in full below. Later tasks fill in behaviour; the shapes do not change.
  - from `src/engine/game.ts`: `DEFAULT_SETTINGS: Settings` (`{ lowestBid: 3, noTrumpLead: 'left' }`); `class IllegalActionError extends Error`; `newGame(opts: { seed: string; settings: Settings; human: Seat | null }): GameState`; `legalActions(state: GameState): Action[]`; `applyAction(state: GameState, action: Action): GameState`
  - from `src/engine/setup.ts`: `gameFromDeal(opts: { hands: Card[][]; dealer: Seat; settings?: Settings; human?: Seat | null; scores?: [number, number]; seed?: string }): GameState`. A new game whose first hand has exactly these cards and this dealer. Defaults: `DEFAULT_SETTINGS`, `human: 0`, scores `[0, 0]`, seed `'000102030405060708090a0b0c0d0e0f'`. Throws unless `hands` is four hands of six that together hold each of the 24 cards once.
  - from `src/engine/testkit.ts`: `SEED` (the seed above); `deepFreeze<T>(value: T): T`; `run(state: GameState, ...actions: Action[]): GameState`, which deep-freezes each state before applying the next action, and deep-freezes the state it returns; the action builders `pass(seat)`, `bid(seat, level)`, `trump(seat, t)`, `partner(seat, mode)`, `discard(seat, code)`, `handover(seat, code)`, `opinion(seat, o)`, `decide(seat, play)` and `play(seat, code)`, each of which takes a `Seat` first and returns an `Action`, with `level: Bid`, `t: Trump`, `mode: 'together' | 'card'`, `o: Opinion`, `play: boolean` and `code: string`, a card code such as `'JC'`; `CONTINUE: Action`, which is `{ type: 'continue' }`; `DEAL_A` (below)

```ts
// src/engine/types.ts
import type { Bid } from './bids.ts';
import type { Card, Trump } from './cards.ts';
import type { RngState } from './rng.ts';
import type { Team } from './scoring.ts';

export type Seat = 0 | 1 | 2 | 3;
export type Call = Bid | 'pass';
export type Opinion = 'yes' | 'maybe' | 'no';
/** 'alone' is big pepper: the partner sits out and no card passes. */
export type Mode = 'together' | 'card' | 'alone';
export type Phase =
  | 'bidding' | 'trump' | 'partner' | 'discard' | 'handover'
  | 'opinion' | 'decision' | 'play' | 'trickEnd' | 'handEnd' | 'gameOver';

export interface Settings {
  lowestBid: 1 | 3;
  noTrumpLead: 'left' | 'bidder';
}

export type Action =
  | { type: 'pass'; seat: Seat }
  | { type: 'bid'; seat: Seat; bid: Bid }
  | { type: 'trump'; seat: Seat; trump: Trump }
  | { type: 'partner'; seat: Seat; mode: 'together' | 'card' }
  | { type: 'discard'; seat: Seat; card: Card }
  | { type: 'handover'; seat: Seat; card: Card }
  | { type: 'opinion'; seat: Seat; opinion: Opinion }
  | { type: 'decide'; seat: Seat; play: boolean }
  | { type: 'play'; seat: Seat; card: Card }
  | { type: 'continue' };

/** Cards in the order played, starting with the leader. A seat that sits out is skipped. */
export interface Trick {
  leader: Seat;
  cards: Card[];
  winner: Seat | null;
}

/** One line of the score sheet. Holds nothing a player could not know. */
export interface HandResult {
  number: number;
  dealer: Seat;
  bidder: Seat;
  bid: Bid;
  forced: boolean;
  trump: Trump;
  mode: Mode;
  letGo: boolean;
  tricks: [number, number];
  /** A pepper that was set before all six tricks were played. */
  stoppedEarly: boolean;
  points: [number, number];
  scoresAfter: [number, number];
}

export interface HandState {
  number: number;
  dealer: Seat;
  /** The rules this hand started with. */
  settings: Settings;
  phase: Phase;
  /** null while waiting for 'continue' and when the game is over. */
  toAct: Seat | null;
  /** Cards held, by seat, ascending. */
  hands: Card[][];
  /** By seat. null until that seat has called. */
  calls: (Call | null)[];
  bid: Bid | null;
  bidder: Seat | null;
  /** The dealer had to bid because the first three players passed. */
  forced: boolean;
  trump: Trump | null;
  mode: Mode | null;
  discard: Card | null;
  handedOver: Card | null;
  /** The cards of a partner who is sitting out. */
  setAside: Card[];
  /** Set when the partner's cards are set aside: after the hand-over, or when trump is named on big pepper. */
  sittingOut: Seat | null;
  opinionBy: Seat | null;
  opinion: Opinion | null;
  decisionBy: Seat | null;
  /** null until decided, and for good when clubs is named. */
  letGo: boolean | null;
  /** Finished tricks, then the trick in progress. */
  tricks: Trick[];
  tricksWon: [number, number];
  result: HandResult | null;
}

export interface GameState {
  seed: string;
  rng: RngState;
  /** The seat a person plays, which decides for its team in 5.8. null when every seat is a computer. */
  human: Seat | null;
  /** Applies from the next hand dealt. */
  settings: Settings;
  scores: [number, number];
  /** Actions applied so far in this game. */
  turn: number;
  hand: HandState;
  history: HandResult[];
  winner: Team | null;
}
```

```ts
// in src/engine/testkit.ts: the deal used by scripted tests in this and later plans.
// Spades: S has J A K, W has Q 10, N has 9. Clubs: S has J, E has the other five.
export const DEAL_A: Card[][] = [
  parseCards('JS JC AS KS AH 9D'),   // South
  parseCards('QS 10S KH QH AD KD'),  // West
  parseCards('9S JH 10H 9H QD JD'),  // North
  parseCards('AC KC QC 10C 9C 10D'), // East
];
```

- [ ] **Step 1: Write the failing test**

```ts
// src/engine/bidding.test.ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, IllegalActionError, applyAction, legalActions, newGame } from './game.ts';
import { gameFromDeal } from './setup.ts';
import { DEAL_A, SEED, bid, pass, run } from './testkit.ts';

const start = () => newGame({ seed: SEED, settings: DEFAULT_SETTINGS, human: 0 });

describe('a new game', () => {
  it('picks the first dealer at random and deals six cards each (5.2, 5.4 rules 1 and 2)', () => {
    const g = start();
    expect(g.hand.dealer).toBe(3);
    expect(g.hand.hands).toEqual([
      [4, 13, 14, 18, 19, 23], [1, 9, 15, 17, 20, 22], [0, 5, 10, 12, 16, 21], [2, 3, 6, 7, 8, 11],
    ]);
    expect(g.rng).toEqual([3256406419, 275847157, 2767730112, 1780798115]);
    expect([g.scores, g.turn, g.winner, g.history, g.hand.number]).toEqual([[0, 0], 0, null, [], 1]);
    expect(g.hand.settings).toEqual(DEFAULT_SETTINGS);
    expect(JSON.parse(JSON.stringify(g))).toEqual(g);
    const dealers = [0, 0, 0, 0];   // how often each seat deals first, over 400 seeds
    for (let n = 0; n < 400; n++) dealers[newGame({ seed: n.toString(16).padStart(32, '0'), settings: DEFAULT_SETTINGS, human: 0 }).hand.dealer]!++;
    expect(dealers).toEqual([94, 114, 103, 89]);
  });

  it('builds a game from chosen cards and refuses a bad deal', () => {
    const g = gameFromDeal({ hands: DEAL_A, dealer: 3, scores: [26, 28] });
    expect([g.hand.hands, g.hand.dealer, g.hand.toAct, g.scores, g.human]).toEqual([DEAL_A.map((h) => [...h].sort((a, b) => a - b)), 3, 0, [26, 28], 0]);
    expect(() => gameFromDeal({ hands: [DEAL_A[0]!, DEAL_A[0]!, DEAL_A[2]!, DEAL_A[3]!], dealer: 0 })).toThrow();
  });
});

describe('bidding', () => {
  it('starts at the dealer\'s left and goes once around (5.2 rule 2, 5.5 rule 1)', () => {
    let g = start();
    expect([g.hand.phase, g.hand.toAct]).toEqual(['bidding', 0]);
    g = run(g, pass(0));
    expect(g.hand.toAct).toBe(1);
    g = run(g, bid(1, 3), pass(2), pass(3));
    expect([g.hand.phase, g.hand.toAct, g.hand.bidder, g.hand.bid, g.hand.forced]).toEqual(['trump', 1, 1, 3, false]);
    expect(g.hand.calls).toEqual(['pass', 3, 'pass', 'pass']);
    expect(g.turn).toBe(4);
  });

  it('allows 3, 4, 5, little pepper and big pepper by default, each higher than the last (5.5 rules 2 to 4 and 6)', () => {
    let g = start();
    expect(legalActions(g)).toEqual([pass(0), bid(0, 3), bid(0, 4), bid(0, 5), bid(0, 6), bid(0, 7)]);
    g = run(g, bid(0, 4));
    expect(legalActions(g)).toEqual([pass(1), bid(1, 5), bid(1, 6), bid(1, 7)]);
    g = run(g, pass(1), bid(2, 7));
    expect(legalActions(g)).toEqual([pass(3)]);
    g = run(g, pass(3));
    expect([g.hand.bidder, g.hand.bid]).toEqual([2, 7]);
  });

  it('allows bids from 1 when the setting says so (5.12)', () => {
    const g = newGame({ seed: SEED, settings: { lowestBid: 1, noTrumpLead: 'left' }, human: 0 });
    expect(legalActions(g)).toEqual([pass(0), bid(0, 1), bid(0, 2), bid(0, 3), bid(0, 4), bid(0, 5), bid(0, 6), bid(0, 7)]);
  });

  it('makes the dealer bid after three passes, with any bid from the lowest up (5.5 rule 5)', () => {
    let g = run(start(), pass(0), pass(1), pass(2));
    expect(legalActions(g)).toEqual([bid(3, 3), bid(3, 4), bid(3, 5), bid(3, 6), bid(3, 7)]);
    expect(() => applyAction(g, pass(3))).toThrow(IllegalActionError);
    g = run(g, bid(3, 7));
    expect([g.hand.bidder, g.hand.bid, g.hand.forced, g.hand.phase]).toEqual([3, 7, true, 'trump']);
  });

  it('refuses a call out of turn, too low, or not allowed, and leaves the state alone', () => {
    const g = run(start(), bid(0, 4));
    for (const bad of [bid(2, 5), bid(1, 4), bid(1, 3), pass(0), { type: 'continue' } as const]) {
      expect(() => applyAction(g, bad)).toThrow(IllegalActionError);
    }
    expect(g.hand.calls).toEqual([4, null, null, null]);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/engine/bidding.test.ts`
Expected: FAIL, because `./game.ts` does not exist.

- [ ] **Step 3: Implement the files**

- `newGame` uses the generator in this order, which the first test pins: `rngFromSeed(seed)`, then `nextBelow(rng, 4)` for the dealer, then `dealHands(rng)`. The state stores the generator as it stands after the deal.
- `legalActions` returns actions in a fixed order: `pass` first when passing is allowed, then bids ascending. Later tasks add: trumps 0 to 4; `together` then `card`; cards ascending; `yes`, `maybe`, `no`; play then let go. In phases this task does not reach it returns `[]` for now.
- `applyAction` throws `IllegalActionError` unless the action equals one of `legalActions(state)` field for field. It adds 1 to `turn` and returns a new state; it never writes to the state it was given. Copy only what the action changes (the hand and its arrays, the scores, the generator) and share the rest, `history` included, which gets a new array only when a hand is scored; do not clone the whole state on every action.
- `gameFromDeal` calls `newGame`, then replaces the first hand's cards, dealer and `toAct`, and the scores.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/engine/bidding.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
git add src/engine/types.ts src/engine/game.ts src/engine/setup.ts src/engine/testkit.ts src/engine/bidding.test.ts
git commit -m "Add game state, the deal and once-around bidding with a forced dealer"
```

---

### Task 6: The bidder's declaration

**Files:**
- Modify: `src/engine/game.ts`, `src/engine/testkit.ts`
- Test: `src/engine/declaration.test.ts`

**Interfaces:**
- Consumes: `Trump`, `parseCards` (Task 2); `Bid`, `BIG_PEPPER` (Task 4); the shapes in `types.ts`, `legalActions`, `applyAction`, `IllegalActionError`, `gameFromDeal`, `run`, `DEAL_A` and the action builders (Task 5).
- Produces:
  - `legalActions` and `applyAction` now handle the phases `trump`, `partner`, `discard` and `handover`, and leave the hand in phase `opinion` (or `play` when clubs is named; Task 7 completes both).
  - from `src/engine/testkit.ts`: `southBids(level: Bid, t: Trump, opts?: { settings?: Settings; human?: Seat | null; scores?: [number, number] }): GameState`. Deal A with East dealing; South bids `level`, the others pass, South names `t`. The result is in phase `partner`, or past it for big pepper.

- [ ] **Step 1: Write the failing test**

```ts
// src/engine/declaration.test.ts
import { describe, expect, it } from 'vitest';
import { parseCards } from './cards.ts';
import { IllegalActionError, applyAction, legalActions } from './game.ts';
import { gameFromDeal } from './setup.ts';
import { DEAL_A, bid, discard, handover, partner, pass, run, southBids, trump } from './testkit.ts';

const sorted = (codes: string) => parseCards(codes).sort((a, b) => a - b);

describe("the bidder's declaration", () => {
  it('lets the bidder name any suit or no trump (5.6)', () => {
    const g = run(gameFromDeal({ hands: DEAL_A, dealer: 3 }), pass(0), pass(1), pass(2), bid(3, 3));
    expect(legalActions(g)).toEqual([trump(3, 0), trump(3, 1), trump(3, 2), trump(3, 3), trump(3, 4)]);
    const named = run(g, trump(3, 1));   // East names hearts and holds none
    expect([named.hand.trump, named.hand.phase, named.hand.toAct]).toEqual([1, 'partner', 3]);
  });

  it('offers bring partner along or take a card on any bid below big pepper (5.7 rules 1 and 3)', () => {
    const g = southBids(6, 0);
    expect(legalActions(g)).toEqual([partner(0, 'together'), partner(0, 'card')]);
    const together = run(g, partner(0, 'together'));
    expect([together.hand.mode, together.hand.sittingOut, together.hand.phase]).toEqual(['together', null, 'opinion']);
    expect(together.hand.hands.map((h) => h.length)).toEqual([6, 6, 6, 6]);
  });

  it('takes a card: discard first, then the partner passes one and sits out (5.7 rule 1)', () => {
    let g = run(southBids(4, 0), partner(0, 'card'));
    expect([g.hand.phase, g.hand.toAct, g.hand.sittingOut]).toEqual(['discard', 0, null]);
    expect(legalActions(g)).toEqual(sorted('JS JC AS KS AH 9D').map((card) => ({ type: 'discard', seat: 0, card })));
    g = run(g, discard(0, '9D'));
    expect([g.hand.phase, g.hand.toAct, g.hand.discard, g.hand.sittingOut]).toEqual(['handover', 2, 12, null]);
    expect(g.hand.hands[0]).toEqual(sorted('JS JC AS KS AH'));
    expect(legalActions(g)).toEqual(sorted('9S JH 10H 9H QD JD').map((card) => ({ type: 'handover', seat: 2, card })));
    g = run(g, handover(2, '9S'));
    expect(g.hand.hands[0]).toEqual(sorted('JS JC AS KS AH 9S'));
    expect(g.hand.hands[2]).toEqual([]);
    expect(g.hand.setAside).toEqual(sorted('JH 10H 9H QD JD'));
    expect([g.hand.mode, g.hand.sittingOut, g.hand.handedOver, g.hand.phase]).toEqual(['card', 2, 0, 'opinion']);
  });

  it('plays big pepper alone with no card passing (5.7 rule 2)', () => {
    const g = southBids(7, 1);
    expect([g.hand.mode, g.hand.sittingOut, g.hand.discard, g.hand.handedOver, g.hand.phase]).toEqual(['alone', 2, null, null, 'opinion']);
    expect(g.hand.hands[0]).toHaveLength(6);
    expect(g.hand.hands[2]).toEqual([]);
    expect(g.hand.setAside).toEqual(sorted('9S JH 10H 9H QD JD'));
  });

  it('refuses a card the player does not hold, and a step out of order', () => {
    const g = run(southBids(4, 0), partner(0, 'card'));
    expect(() => applyAction(g, discard(0, 'QS'))).toThrow(IllegalActionError);
    expect(() => applyAction(g, handover(2, '9S'))).toThrow(IllegalActionError);
    expect(() => applyAction(g, discard(1, 'QS'))).toThrow(IllegalActionError);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/engine/declaration.test.ts`
Expected: FAIL, because `southBids` is not exported from `./testkit.ts`.

- [ ] **Step 3: Implement the four phases in `src/engine/game.ts` and `southBids` in `src/engine/testkit.ts`**

After the declaration is complete the hand moves on in one place, used by `together`, `handover` and big pepper alike: to phase `opinion` unless the suit named is clubs. Leave who gives the opinion to Task 7; for now set the phase only.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/engine/declaration.test.ts src/engine/bidding.test.ts`
Expected: PASS, 12 tests.

- [ ] **Step 5: Commit**

```bash
git add src/engine/game.ts src/engine/testkit.ts src/engine/declaration.test.ts
git commit -m "Add naming trump, bringing partner along and taking a card"
```

---

### Task 7: Play it or let them have it

**Files:**
- Modify: `src/engine/game.ts`
- Test: `src/engine/letgo.test.ts`

**Interfaces:**
- Consumes: `scoreHand`, `gameWinner`, `Team` (Task 4); the shapes in `types.ts`, `legalActions`, `applyAction`, `gameFromDeal`, `run`, `DEAL_A` and the action builders (Task 5); the one place where the declaration ends, and `southBids` (Task 6).
- Produces: `legalActions` and `applyAction` handle the phases `opinion` and `decision`. Letting the bid go scores the hand (`scoreHand`), fills `hand.result`, adds it to `history`, updates `scores` and `winner`, and moves to phase `handEnd`. Choosing to play moves to phase `play` with `toAct` set to the bidder (Task 8 corrects the no-trump lead).

The seats, from spec 5.8 rule 6. The other team is the bidder's left and right. If `state.human` is one of them, the human's partner gives the opinion and the human decides. Otherwise the bidder's left gives the opinion and its partner decides.

- [ ] **Step 1: Write the failing test**

```ts
// src/engine/letgo.test.ts
import { describe, expect, it } from 'vitest';
import { legalActions } from './game.ts';
import { gameFromDeal } from './setup.ts';
import { DEAL_A, bid, decide, opinion, partner, pass, run, southBids, trump } from './testkit.ts';

/** Deal A with East dealing; `seat` becomes the bidder at level 3, names spades and brings partner along. */
function bidder(seat: 1 | 2 | 3, human: 0 | null = 0) {
  const calls = [0, 1, 2, 3].map((s) => (s === seat ? bid(seat, 3) : pass(s as 0 | 1 | 2 | 3)));
  return run(gameFromDeal({ hands: DEAL_A, dealer: 3, human }), ...calls, trump(seat, 0), partner(seat, 'together'));
}

describe('play it or let them have it', () => {
  it('has the bidder\'s left give the opinion and its partner decide when both are computers (5.2 rule 1, 5.8 rule 6)', () => {
    const south = run(southBids(4, 0), partner(0, 'together'));
    expect([south.hand.phase, south.hand.toAct, south.hand.opinionBy, south.hand.decisionBy]).toEqual(['opinion', 1, 1, 3]);
    const north = bidder(2);
    expect([north.hand.opinionBy, north.hand.decisionBy]).toEqual([3, 1]);
    const eastNoHuman = bidder(3, null);
    expect([eastNoHuman.hand.opinionBy, eastNoHuman.hand.decisionBy]).toEqual([0, 2]);
  });

  it('has the computer partner give the opinion and the human decide when the human is on the other team (5.8 rule 6)', () => {
    const west = bidder(1);
    expect([west.hand.opinionBy, west.hand.decisionBy]).toEqual([2, 0]);
    const east = bidder(3);
    expect([east.hand.opinionBy, east.hand.decisionBy]).toEqual([2, 0]);
  });

  it('takes one opinion, then one decision (5.8 rules 5 and 6)', () => {
    let g = run(southBids(4, 0), partner(0, 'together'));
    expect(legalActions(g)).toEqual([opinion(1, 'yes'), opinion(1, 'maybe'), opinion(1, 'no')]);
    g = run(g, opinion(1, 'maybe'));
    expect([g.hand.phase, g.hand.toAct, g.hand.opinion]).toEqual(['decision', 3, 'maybe']);
    expect(legalActions(g)).toEqual([decide(3, true), decide(3, false)]);
    g = run(g, decide(3, true));
    expect([g.hand.phase, g.hand.letGo, g.hand.toAct]).toEqual(['play', false, 0]);
  });

  it('scores a hand that is let go and does not play it (5.8 rule 2; as examples 6 and 16)', () => {
    const five = run(southBids(5, 0), partner(0, 'together'), opinion(1, 'no'), decide(3, false));
    expect(five.hand.phase).toBe('handEnd');
    expect(five.hand.result).toMatchObject({ bidder: 0, bid: 5, trump: 0, mode: 'together', letGo: true, tricks: [0, 0], points: [5, 0], scoresAfter: [5, 0], stoppedEarly: false });
    expect([five.scores, five.history.length, five.hand.tricks, five.winner]).toEqual([[5, 0], 1, [], null]);
    const pepper = run(southBids(6, 0), partner(0, 'card'), { type: 'discard', seat: 0, card: 12 }, { type: 'handover', seat: 2, card: 0 }, opinion(1, 'no'), decide(3, false));
    expect(pepper.hand.result?.points).toEqual([7, 0]);
  });

  it('lets the human let go a bid against them, a forced big pepper included (5.8 rule 4; as examples 11 and 14)', () => {
    const west = run(bidder(1), opinion(2, 'no'), decide(0, false));
    expect(west.hand.result?.points).toEqual([0, 3]);
    const bigPepper = run(gameFromDeal({ hands: DEAL_A, dealer: 3 }), pass(0), pass(1), pass(2), bid(3, 7), trump(3, 1), opinion(2, 'no'), decide(0, false));
    expect(bigPepper.hand.result).toMatchObject({ forced: true, mode: 'alone', points: [0, 14] });
  });

  it('forces play when the suit named is clubs, and only then (5.8 rules 3 and 4)', () => {
    const clubs = run(southBids(4, 3), partner(0, 'together'));
    expect([clubs.hand.phase, clubs.hand.opinionBy, clubs.hand.decisionBy, clubs.hand.letGo, clubs.hand.toAct]).toEqual(['play', null, null, null, 0]);
    const bigClubs = southBids(7, 3);
    expect(bigClubs.hand.phase).toBe('play');
    for (const t of [0, 1, 2, 4] as const) {
      expect(run(southBids(4, t), partner(0, 'together')).hand.phase).toBe('opinion');   // spades included, though the jack of clubs is a trump
    }
    // The human's team gets no choice either (as examples 12 and 15): West names clubs, then East as forced dealer on big pepper.
    const west = run(gameFromDeal({ hands: DEAL_A, dealer: 3 }), pass(0), bid(1, 3), pass(2), pass(3), trump(1, 3), partner(1, 'together'));
    expect([west.hand.phase, west.hand.opinionBy, west.hand.decisionBy, west.hand.toAct]).toEqual(['play', null, null, 1]);
    const east = run(gameFromDeal({ hands: DEAL_A, dealer: 3 }), pass(0), pass(1), pass(2), bid(3, 7), trump(3, 3));
    expect([east.hand.forced, east.hand.phase, east.hand.decisionBy, east.hand.toAct]).toEqual([true, 'play', null, 3]);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/engine/letgo.test.ts`
Expected: FAIL: `opinionBy` is `null` where a seat is expected.

- [ ] **Step 3: Implement the two phases in `src/engine/game.ts`**

Scoring a hand belongs in one function inside `game.ts` that Task 9 reuses for hands that were played: it builds the `HandResult`, adds `points` to `scores`, appends to `history`, sets `winner` from `gameWinner`, and sets phase `handEnd`.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/engine/letgo.test.ts src/engine/declaration.test.ts`
Expected: PASS, 11 tests.

- [ ] **Step 5: Commit**

```bash
git add src/engine/game.ts src/engine/letgo.test.ts
git commit -m "Add the other team's opinion and its choice to play or let the bid go"
```

---

### Task 8: Playing tricks

**Files:**
- Create: `src/engine/tricks.ts`
- Modify: `src/engine/game.ts`, `src/engine/testkit.ts`
- Test: `src/engine/tricks.test.ts`, `src/engine/play.test.ts`

**Interfaces:**
- Consumes: `Card`, `Suit`, `Trump`, `NO_TRUMP`, `effectiveSuit`, `isTrump`, `strength`, `parseCards` (Task 2); the shapes in `types.ts`, `legalActions`, `applyAction`, `IllegalActionError`, `gameFromDeal`, `run`, `DEAL_A`, `CONTINUE` and the action builders (Task 5); `southBids` (Task 6); the move to phase `play` with `toAct` set to the bidder, when clubs is named or the other team chooses to play (Tasks 6 and 7).
- Produces:
  - from `src/engine/tricks.ts`: `legalCards(hand: Card[], led: Suit | null, trump: Trump): Card[]` (the cards of `hand` that may be played, ascending; `led` is the effective suit of the card led, or `null` when leading); `trickWinnerIndex(cards: Card[], trump: Trump): number` (the index in `cards`, where `cards[0]` was led, of the card that wins)
  - `legalActions` and `applyAction` handle the phases `play` and `trickEnd`. The first leader follows spec 5.9 rule 2. When the last player of a trick has played, `trick.winner` is set, `tricksWon` is updated, and the phase is `trickEnd` with `toAct` `null`; the only legal action is `{ type: 'continue' }`, which starts the next trick with the winner to lead. (Task 9 makes `continue` end the hand.)
  - from `src/engine/testkit.ts`: `playCards(state: GameState, codes: string): GameState`. Each code is played by whichever seat is to act. When a card finishes a trick and more codes remain, it applies `continue` before the next one; after the last code it applies nothing, so the state returned may be in phase `trickEnd`. `LINE_4_2` and `LINE_6_0` (below).

```ts
// in src/engine/testkit.ts. Both lines are Deal A with spades as trump, South the bidder with partner along, South leading.
/** South and North take tricks 1, 4, 5 and 6; West takes tricks 2 and 3. */
export const LINE_4_2 = 'JC 10S 9S 9C  9D AD JD 10D  KD QD QC AH  KH 9H 10C JS  AS QS 10H KC  KS QH JH AC';
/** South and North take all six; North wins the last with the queen of diamonds. */
export const LINE_6_0 = 'JC 10S 9S 9C  JS QS 9H 10C  AS AD 10H QC  KS KD JH KC  AH KH JD AC  9D QH QD 10D';
```

- [ ] **Step 1: Write the failing tests**

```ts
// src/engine/tricks.test.ts
import { describe, expect, it } from 'vitest';
import { NO_TRUMP, parseCards } from './cards.ts';
import { legalCards, trickWinnerIndex } from './tricks.ts';

const S = 0, H = 1, C = 3;
const sorted = (codes: string) => parseCards(codes).sort((a, b) => a - b);

describe('following suit', () => {
  it('lets the leader lead any card (5.9 rule 3)', () => {
    expect(legalCards(parseCards('JC KC 9H'), null, S)).toEqual(sorted('JC KC 9H'));
  });
  it('makes a player follow the suit led when they can (5.9 rule 5)', () => {
    expect(legalCards(parseCards('KC 9H AH 9D'), H, S)).toEqual(sorted('9H AH'));
    expect(legalCards(parseCards('KC 9D'), H, S)).toEqual(sorted('KC 9D'));
  });
  it('counts the left bower as trump when following (5.9 rule 5, 5.3 rule 2)', () => {
    expect(legalCards(parseCards('JC KC 9H'), C, S)).toEqual(sorted('KC'));         // clubs led: the jack of clubs is not a club
    expect(legalCards(parseCards('JC 9H 9D'), C, S)).toEqual(sorted('JC 9H 9D'));   // no club to follow with
    expect(legalCards(parseCards('JC 9H 9D'), S, S)).toEqual(sorted('JC'));         // spades led: the left bower must follow
    expect(legalCards(parseCards('JC KC 9H'), C, NO_TRUMP)).toEqual(sorted('JC KC'));
  });
});

describe('winning a trick', () => {
  it('gives the trick to the highest trump (5.9 rule 6)', () => {
    expect(trickWinnerIndex(parseCards('KH AH 9S QH'), S)).toBe(2);
    expect(trickWinnerIndex(parseCards('AD JC JS KD'), S)).toBe(2);
    expect(trickWinnerIndex(parseCards('AS JC 9S'), S)).toBe(1);
  });
  it('gives it to the highest card of the suit led when no trump is played (5.9 rule 6)', () => {
    expect(trickWinnerIndex(parseCards('10D AC KD AH'), S)).toBe(2);
    expect(trickWinnerIndex(parseCards('10D AC KD AS'), NO_TRUMP)).toBe(2);
    expect(trickWinnerIndex(parseCards('9H AC AD'), NO_TRUMP)).toBe(0);
  });
});
```

```ts
// src/engine/play.test.ts
import { describe, expect, it } from 'vitest';
import { parseCards } from './cards.ts';
import { IllegalActionError, applyAction, legalActions } from './game.ts';
import { gameFromDeal } from './setup.ts';
import {
  CONTINUE, DEAL_A, LINE_4_2, bid, decide, discard, handover, opinion, partner, pass, play, playCards, run, southBids, trump,
} from './testkit.ts';

const sorted = (codes: string) => parseCards(codes).sort((a, b) => a - b);
const cardsOf = (g: ReturnType<typeof southBids>) => legalActions(g).map((a) => (a.type === 'play' ? a.card : -1));
/** South bids 4 in spades with partner along; the other team plays. South is to lead. */
const table = () => run(southBids(4, 0), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));

describe('the first lead', () => {
  it('belongs to the bidder at a trump suit (5.9 rule 2)', () => {
    expect(table().hand.toAct).toBe(0);
    expect(table().hand.tricks).toEqual([{ leader: 0, cards: [], winner: null }]);
  });
  it("belongs to the bidder's left at no trump by default, alone or not (5.9 rule 2)", () => {
    const together = run(southBids(4, 4), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));
    expect(together.hand.toAct).toBe(1);
    const bigPepper = run(southBids(7, 4), opinion(1, 'maybe'), decide(3, true));
    expect(bigPepper.hand.toAct).toBe(1);
    const card = run(southBids(6, 4), partner(0, 'card'), discard(0, '9D'), handover(2, '9S'), opinion(1, 'maybe'), decide(3, true));
    expect(card.hand.toAct).toBe(1);   // a little pepper, alone with a card
    const west = run(gameFromDeal({ hands: DEAL_A, dealer: 3 }), pass(0), bid(1, 3), pass(2), pass(3), trump(1, 4), partner(1, 'together'), opinion(2, 'maybe'), decide(0, true));
    expect(west.hand.toAct).toBe(2);
  });
  it('belongs to the bidder at no trump under the other setting (5.12)', () => {
    const g = run(southBids(4, 4, { settings: { lowestBid: 3, noTrumpLead: 'bidder' } }), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));
    expect(g.hand.toAct).toBe(0);
  });
});

describe('a trick', () => {
  it('goes clockwise, each player following suit, the left bower counting as trump (5.9 rules 3 to 5)', () => {
    let g = table();
    expect(cardsOf(g)).toEqual(sorted('JS JC AS KS AH 9D'));
    g = run(g, play(0, 'JC'));
    expect([g.hand.toAct, cardsOf(g)]).toEqual([1, sorted('QS 10S')]);
    g = run(g, play(1, '10S'));
    expect([g.hand.toAct, cardsOf(g)]).toEqual([2, sorted('9S')]);
    g = run(g, play(2, '9S'));
    expect([g.hand.toAct, cardsOf(g)]).toEqual([3, sorted('AC KC QC 10C 9C 10D')]);
    expect(() => applyAction(g, play(3, 'JC'))).toThrow(IllegalActionError);
    expect(() => applyAction(g, play(0, 'AS'))).toThrow(IllegalActionError);
  });

  it('makes players follow suit at no trump, where the jack of clubs is a club (5.9 rule 5, 5.3 rule 4)', () => {
    // West leads at no trump. Spades are led, North follows, East has none, and South must play a spade.
    const g = playCards(run(southBids(4, 4), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true)), 'QS 9S 10D');
    expect([g.hand.toAct, cardsOf(g)]).toEqual([0, sorted('JS AS KS')]);
  });

  it('waits after its last card, then the winner leads the next (5.9 rules 6 and 7, 8.2)', () => {
    let g = run(table(), play(0, 'JC'), play(1, '10S'), play(2, '9S'), play(3, '9C'));
    expect([g.hand.phase, g.hand.toAct, g.hand.tricksWon]).toEqual(['trickEnd', null, [1, 0]]);
    expect(g.hand.tricks).toEqual([{ leader: 0, cards: parseCards('JC 10S 9S 9C'), winner: 0 }]);
    expect(legalActions(g)).toEqual([CONTINUE]);
    expect(() => applyAction(g, play(0, 'AS'))).toThrow(IllegalActionError);
    g = run(g, CONTINUE);
    expect([g.hand.phase, g.hand.toAct, g.hand.tricks.length, g.hand.tricks[1]]).toEqual(['play', 0, 2, { leader: 0, cards: [], winner: null }]);
    g = run(g, play(0, '9D'), play(1, 'AD'), play(2, 'JD'), play(3, '10D'), CONTINUE);
    expect([g.hand.toAct, g.hand.tricksWon]).toEqual([1, [1, 1]]);
  });

  it('is won by a trump over the suit led (5.9 rule 6)', () => {
    const g = playCards(table(), 'JC 10S 9S 9C  9D AD JD 10D  KD QD QC AH  KH 9H 10C JS');
    expect([g.hand.tricks[3]?.winner, g.hand.tricksWon, g.hand.phase]).toEqual([0, [2, 2], 'trickEnd']);
  });

  it('skips a partner who is sitting out (5.9 rule 4)', () => {
    let g = run(southBids(4, 0), partner(0, 'card'), discard(0, '9D'), handover(2, '9S'), opinion(1, 'maybe'), decide(3, true));
    g = run(g, play(0, 'JC'), play(1, '10S'));
    expect(g.hand.toAct).toBe(3);
    g = run(g, play(3, '9C'));
    expect([g.hand.phase, g.hand.tricks[0]]).toEqual(['trickEnd', { leader: 0, cards: parseCards('JC 10S 9C'), winner: 0 }]);
  });

  it('plays all six tricks on a bid of 1 to 5 (5.9 rules 1 and 9)', () => {
    const g = playCards(table(), LINE_4_2);
    expect([g.hand.phase, g.hand.tricks.length, g.hand.tricksWon]).toEqual(['trickEnd', 6, [4, 2]]);
    expect(g.hand.hands).toEqual([[], [], [], []]);
  });
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run src/engine/tricks.test.ts src/engine/play.test.ts`
Expected: FAIL, because `./tricks.ts` does not exist.

- [ ] **Step 3: Implement `src/engine/tricks.ts`, the two phases in `src/engine/game.ts`, and `playCards`, `LINE_4_2`, `LINE_6_0` in `src/engine/testkit.ts`**

A trick is complete when it holds one card from each player taking part: four, or three when a partner is sitting out. The no-trump lead reads `hand.settings`, never `state.settings`.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/engine`
Expected: PASS, every engine test so far: 63 tests in 8 files.

- [ ] **Step 5: Commit**

```bash
git add src/engine/tricks.ts src/engine/tricks.test.ts src/engine/play.test.ts src/engine/game.ts src/engine/testkit.ts
git commit -m "Add trick play: the first lead, following suit and winning a trick"
```

---

### Task 9: The end of a hand, the next hand and the end of the game

**Files:**
- Modify: `src/engine/game.ts`, `src/engine/setup.ts`
- Test: `src/engine/handend.test.ts`

**Interfaces:**
- Consumes: `dealHands` (Task 3); `isPepper`, `gameWinner` (Task 4); the shapes in `types.ts`, `DEFAULT_SETTINGS`, `IllegalActionError`, `newGame`, `legalActions`, `applyAction`, `SEED`, `run`, `CONTINUE` and the action builders (Task 5); `southBids` (Task 6); the function in `game.ts` that scores a hand (Task 7); `continue` in phase `trickEnd`, `playCards`, `LINE_4_2`, `LINE_6_0` (Task 8).
- Produces:
  - `continue` in phase `trickEnd` now ends the hand when six tricks have been played, or when the bid is a pepper and the other team has just won a trick: the hand is scored as in Task 7 and the phase is `handEnd`.
  - `continue` in phase `handEnd` deals the next hand when `winner` is `null`: `hand.number` goes up by one, the deal passes to the left, `hand.settings` is copied from `state.settings`, and bidding starts at the new dealer's left. When `winner` is set it moves to phase `gameOver`, where no action is legal.
  - from `src/engine/game.ts`: `setSettings(state: GameState, settings: Settings): GameState`. Sets `state.settings` and nothing else. It does not add to `turn`.
  - from `src/engine/setup.ts`: `gameFromScores(opts: { seed: string; settings: Settings; human: Seat | null; scores: [number, number]; history: HandResult[]; dealer: Seat; handNumber: number }): GameState`. A game picked up from its score sheet: hand `handNumber` is dealt afresh from `seed`, with `dealer` dealing, and `turn` starts again at 0. The app uses it when a saved hand cannot be carried across an update (spec 9.4). The caller passes a new seed from the device's secure random source, never the saved game's seed, which would deal that game's first hand again. It throws when the scores already decide the game.

- [ ] **Step 1: Write the failing test**

```ts
// src/engine/handend.test.ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, IllegalActionError, applyAction, legalActions, newGame, setSettings } from './game.ts';
import { gameFromScores } from './setup.ts';
import {
  CONTINUE, LINE_4_2, LINE_6_0, SEED, bid, decide, opinion, partner, pass, play, playCards, run, southBids,
} from './testkit.ts';

type Opts = Parameters<typeof southBids>[2];
/** South bids `level` in spades with partner along, the other team plays, and `line` is played out. */
const played = (level: 4 | 5 | 6, line: string, opts?: Opts) =>
  run(playCards(run(southBids(level, 0, opts), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true)), line), CONTINUE);

describe('the end of a hand', () => {
  it('scores a bid that was made, with a point a trick for the other team (5.10; example 2)', () => {
    const g = played(4, LINE_4_2);
    expect(g.hand.phase).toBe('handEnd');
    expect(g.hand.result).toEqual({
      number: 1, dealer: 3, bidder: 0, bid: 4, forced: false, trump: 0, mode: 'together', letGo: false,
      tricks: [4, 2], stoppedEarly: false, points: [4, 2], scoresAfter: [4, 2],
    });
    expect([g.scores, g.history, g.winner]).toEqual([[4, 2], [g.hand.result], null]);
    expect(legalActions(g)).toEqual([CONTINUE]);
  });

  it('sets a bid that fell short (5.10; example 4 with a bid of 5)', () => {
    expect(played(5, LINE_4_2).hand.result).toMatchObject({ tricks: [4, 2], points: [-5, 2] });
  });

  it('sets the other team when it plays and takes no trick (5.10; example 3)', () => {
    expect(played(4, LINE_6_0).hand.result).toMatchObject({ tricks: [6, 0], points: [4, -4] });
  });

  it('stops a pepper the moment the other team wins a trick (5.9 rule 8; as example 8, with South bidding)', () => {
    const g = played(6, 'JC 10S 9S 9C  JS QS 9H 10C  9D AD JD 10D');   // West wins the third trick
    expect(g.hand.phase).toBe('handEnd');
    expect(g.hand.result).toMatchObject({ bid: 6, tricks: [2, 1], stoppedEarly: true, points: [-7, 7] });
    expect(g.hand.hands.map((h) => h.length)).toEqual([3, 3, 3, 3]);
    expect(run(g, CONTINUE).hand.dealer).toBe(0);                       // the deal still passes to the left (5.4 rule 3)
  });

  it("plays a little pepper on when the bidder's partner wins a trick, and scores it made (5.9 rule 8; as example 7)", () => {
    // North wins the last two tricks with the queen and the jack of diamonds.
    const g = played(6, 'JC 10S 9S 9C  JS QS 9H 10C  AS AD 10H QC  KS KD JH KC  9D KH QD 10D  JD AC AH QH');
    expect([g.hand.tricks[4]?.winner, g.hand.tricks[5]?.winner]).toEqual([2, 2]);
    expect(g.hand.result).toMatchObject({ bid: 6, tricks: [6, 0], stoppedEarly: false, points: [7, -7] });
  });

  it('stops a big pepper at the first trick lost, and scores one that is made (5.9 rule 8; as examples 9 and 10)', () => {
    const lost = run(southBids(7, 0), opinion(1, 'yes'), decide(3, true), play(0, '9D'), play(1, 'AD'), play(3, '10D'), CONTINUE);
    expect(lost.hand.result).toMatchObject({ mode: 'alone', tricks: [0, 1], stoppedEarly: true, points: [-14, 14] });
    // Three play. East throws the 10 of diamonds on the first trick, so South's 9 of diamonds wins the last.
    const made = run(playCards(run(southBids(7, 0), opinion(1, 'yes'), decide(3, true)), 'JC 10S 10D  JS QS 9C  AS AD 10C  KS KD QC  AH KH KC  9D QH AC'), CONTINUE);
    expect(made.hand.result).toMatchObject({ tricks: [6, 0], stoppedEarly: false, points: [14, -14] });
  });
});

describe('the next hand', () => {
  it('passes the deal to the left, whether the hand was played or let go (5.4 rule 3)', () => {
    for (const ended of [played(4, LINE_4_2), run(southBids(4, 0), partner(0, 'together'), opinion(1, 'no'), decide(3, false))]) {
      const next = run(ended, CONTINUE);
      expect([next.hand.number, next.hand.dealer, next.hand.phase, next.hand.toAct]).toEqual([2, 0, 'bidding', 1]);
      expect([...next.hand.hands.flat()].sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, c) => c));
      // The second deal of the test seed: the generator moves on from hand to hand, whatever happened in the hand before (8.3).
      expect(next.hand.hands).toEqual([[2, 4, 8, 11, 13, 14], [3, 6, 10, 15, 18, 22], [0, 1, 7, 17, 19, 20], [5, 9, 12, 16, 21, 23]]);
      expect(next.rng).toEqual([1021070034, 1817391051, 3011416784, 1534291058]);
      expect(run(next, pass(1)).hand.calls).toEqual([null, 'pass', null, null]);   // calls are kept by seat, not in the order spoken
      expect(next.hand).toMatchObject({ calls: [null, null, null, null], bid: null, bidder: null, forced: false, trump: null, mode: null, discard: null, handedOver: null, setAside: [], sittingOut: null, opinionBy: null, opinion: null, decisionBy: null, letGo: null, tricks: [], tricksWon: [0, 0], result: null });
      expect(next.history).toHaveLength(1);
    }
  });
});

describe('the end of the game', () => {
  it('ends at 30 or more with the higher score winning (5.11 rules 1 and 4)', () => {
    const us = played(4, LINE_4_2, { scores: [28, 29] });     // 32 to 31
    expect([us.scores, us.winner, us.hand.phase]).toEqual([[32, 31], 0, 'handEnd']);
    const over = run(us, CONTINUE);
    expect([over.hand.phase, over.hand.toAct, legalActions(over)]).toEqual(['gameOver', null, []]);
    expect(() => applyAction(over, CONTINUE)).toThrow(IllegalActionError);
    const them = played(4, LINE_4_2, { scores: [10, 29] });   // the side that did not bid wins
    expect([them.scores, them.winner]).toEqual([[14, 31], 1]);
  });

  it('ends on a hand that is let go (5.11 rule 1)', () => {
    const won = run(southBids(5, 0, { scores: [25, 10] }), partner(0, 'together'), opinion(1, 'no'), decide(3, false));
    expect([won.scores, won.winner]).toEqual([[30, 10], 0]);
    expect(run(won, CONTINUE).hand.phase).toBe('gameOver');
  });

  it('plays another hand on a tie at 30 or more (5.11 rule 2)', () => {
    const tie = played(4, LINE_4_2, { scores: [26, 28] });
    expect([tie.scores, tie.winner]).toEqual([[30, 30], null]);
    expect(run(tie, CONTINUE).hand.phase).toBe('bidding');
  });

  it('has no lower limit on a score (5.11 rule 3)', () => {
    const g = played(5, LINE_4_2, { scores: [-40, 3] });
    expect([g.scores, g.winner]).toEqual([[-45, 5], null]);
  });
});

describe('changing a setting', () => {
  const other = { lowestBid: 1, noTrumpLead: 'bidder' } as const;

  it('takes effect from the next hand dealt, never in the hand in progress (5.12)', () => {
    let g = setSettings(southBids(4, 4), other);                                  // a no-trump hand, mid-declaration
    expect([g.hand.phase, g.settings, g.hand.settings]).toEqual(['partner', other, { lowestBid: 3, noTrumpLead: 'left' }]);
    g = run(g, partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));
    expect(g.hand.toAct).toBe(1);                                                 // still the bidder's left
    const atResult = setSettings(run(southBids(4, 0), partner(0, 'together'), opinion(1, 'no'), decide(3, false)), other);
    const next = run(atResult, CONTINUE);
    expect(next.hand.settings).toEqual(other);
    expect(legalActions(next)[1]).toEqual(bid(1, 1));
    expect(legalActions(next)).toHaveLength(8);
  });

  it('does not count as a move and does not touch the state it was given', () => {
    const before = southBids(4, 0);
    const after = setSettings(before, other);
    expect([after.turn, after.settings, before.settings]).toEqual([before.turn, other, { lowestBid: 3, noTrumpLead: 'left' }]);
  });

  it('keeps the bids of the hand in progress when the lowest bid changes during the bidding (11.1 item 1)', () => {
    const secondHand = run(southBids(4, 0), partner(0, 'together'), opinion(1, 'no'), decide(3, false), CONTINUE);
    expect(legalActions(setSettings(secondHand, other))).toEqual([pass(1), bid(1, 3), bid(1, 4), bid(1, 5), bid(1, 6), bid(1, 7)]);
  });
});

describe('a game picked up from its score sheet (9.4)', () => {
  const sheet = played(4, LINE_4_2).history;
  const parts = { seed: SEED, settings: DEFAULT_SETTINGS, human: 0, scores: [12, 9], history: sheet, dealer: 2, handNumber: 5 } as const;

  it('deals the hand afresh with the same dealer, scores and score sheet', () => {
    const g = gameFromScores({ ...parts, scores: [12, 9] });
    expect([g.scores, g.history, g.hand.number, g.hand.dealer, g.hand.toAct, g.hand.phase, g.turn, g.winner, g.human]).toEqual([[12, 9], sheet, 5, 2, 3, 'bidding', 0, null, 0]);
    expect(g.hand.hands).toEqual(newGame({ seed: SEED, settings: DEFAULT_SETTINGS, human: 0 }).hand.hands);
    expect(legalActions(g)[0]).toEqual(pass(3));
  });

  it('refuses scores that already decide the game', () => {
    expect(() => gameFromScores({ ...parts, scores: [31, 9] })).toThrow();
    expect(gameFromScores({ ...parts, scores: [31, 31] }).winner).toBeNull();
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/engine/handend.test.ts`
Expected: FAIL, because `setSettings` is not exported from `./game.ts`.

- [ ] **Step 3: Implement the behaviour listed under Interfaces in `src/engine/game.ts` and `src/engine/setup.ts`**

The next deal draws from `state.rng` with `dealHands`, on a copy, so the state given is not changed. The new state keeps that copy as it stands after the deal, so each hand is dealt from where the last deal left the generator. `gameFromScores` draws from the seed exactly as `newGame` does (the dealer draw is made and thrown away), so the cards are those of a new game from that seed.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/engine`
Expected: PASS, every engine test so far: 79 tests in 9 files.

- [ ] **Step 5: Commit**

```bash
git add src/engine/game.ts src/engine/setup.ts src/engine/handend.test.ts
git commit -m "Add hand results, the next deal, the end of the game and the rule settings"
```

---

### Task 10: What one seat may know

**Files:**
- Create: `src/engine/view.ts`, `src/engine/index.ts`
- Modify: `src/engine/types.ts` (add `SeatView`)
- Test: `src/engine/view.test.ts`

**Interfaces:**
- Consumes: `parseCards` (Task 2); `hashSeed(seedHex: string, ...parts: number[]): number` (Task 3); the shapes in `types.ts`, `legalActions`, `gameFromDeal`, `run`, `DEAL_A` and the action builders (Task 5); `southBids` (Task 6); `setSettings` (Task 9); and, for `index.ts`, every export of the engine files of Tasks 2 to 9.
- Produces:
  - `SeatView`, added to `src/engine/types.ts`:

```ts
/** Everything one seat is allowed to know (spec 7.2). Computer players and the screen receive this, never a GameState. */
export interface SeatView {
  seat: Seat;
  human: Seat | null;
  /** The rules this hand is played under. */
  settings: Settings;
  scores: [number, number];
  winner: Team | null;
  history: HandResult[];
  handNumber: number;
  dealer: Seat;
  phase: Phase;
  toAct: Seat | null;
  /** This seat's own cards, ascending. */
  hand: Card[];
  /** How many cards each seat holds. */
  cardCounts: number[];
  /** By seat. null until that seat has called. */
  calls: (Call | null)[];
  bid: Bid | null;
  bidder: Seat | null;
  forced: boolean;
  trump: Trump | null;
  mode: Mode | null;
  sittingOut: Seat | null;
  /** The bidder's own discard. null for every other seat. */
  myDiscard: Card | null;
  /** The card passed to the bidder. Known to the bidder and to the partner who passed it; null for the other team. */
  handedOver: Card | null;
  opinionBy: Seat | null;
  opinion: Opinion | null;
  decisionBy: Seat | null;
  letGo: boolean | null;
  tricks: Trick[];
  tricksWon: [number, number];
  result: HandResult | null;
  /** This seat's legal actions now. Empty when it is not this seat's turn; 'continue' is never listed. */
  legal: Action[];
}
```

  - from `src/engine/view.ts`: `viewFor(state: GameState, seat: Seat): SeatView`; `decisionSeed(state: GameState, seat: Seat): number`, which is `hashSeed(state.seed, state.hand.number, state.turn, seat)`
  - `src/engine/index.ts` re-exports everything public from `cards.ts`, `rng.ts`, `bids.ts`, `scoring.ts`, `tricks.ts`, `types.ts`, `game.ts`, `setup.ts` and `view.ts`. It does not export `testkit.ts`. Code outside `src/engine/` imports from `src/engine/index.ts` only (tests may also import `src/engine/testkit.ts`).

- [ ] **Step 1: Write the failing test**

```ts
// src/engine/view.test.ts
import { describe, expect, it } from 'vitest';
import { parseCards } from './cards.ts';
import { legalActions, setSettings } from './game.ts';
import { gameFromDeal } from './setup.ts';
import { DEAL_A, decide, discard, handover, opinion, partner, pass, bid, play, run, southBids } from './testkit.ts';
import type { Seat } from './types.ts';
import { decisionSeed, viewFor } from './view.ts';

const KEYS = [
  'bid', 'bidder', 'calls', 'cardCounts', 'dealer', 'decisionBy', 'forced', 'hand', 'handNumber', 'handedOver', 'history',
  'human', 'legal', 'letGo', 'mode', 'myDiscard', 'opinion', 'opinionBy', 'phase', 'result', 'scores', 'seat', 'settings',
  'sittingOut', 'toAct', 'tricks', 'tricksWon', 'trump', 'winner',
];
const SEATS: Seat[] = [0, 1, 2, 3];
const sorted = (codes: string) => parseCards(codes).sort((a, b) => a - b);

describe('the per-seat view', () => {
  it('holds exactly the agreed fields: no seed, no generator, no set-aside cards (7.2)', () => {
    const g = run(southBids(4, 0), partner(0, 'card'), discard(0, '9D'), handover(2, '9S'), opinion(1, 'maybe'), decide(3, true), play(0, 'JC'));
    for (const seat of SEATS) expect(Object.keys(viewFor(g, seat)).sort()).toEqual(KEYS);
  });

  it('shows a seat its own cards and only the count of the others', () => {
    const g = gameFromDeal({ hands: DEAL_A, dealer: 3 });
    const west = viewFor(g, 1);
    expect([west.hand, west.cardCounts, west.seat]).toEqual([sorted('QS 10S KH QH AD KD'), [6, 6, 6, 6], 1]);
  });

  it('shows the discard to the bidder only, and the card passed to the bidder and the partner only (5.7, 6.8)', () => {
    const g = run(southBids(4, 0), partner(0, 'card'), discard(0, '9D'), handover(2, '9S'));
    expect(SEATS.map((s) => viewFor(g, s).myDiscard)).toEqual([12, null, null, null]);
    expect(SEATS.map((s) => viewFor(g, s).handedOver)).toEqual([0, null, 0, null]);
    expect(viewFor(g, 2).hand).toEqual([]);
    expect(viewFor(g, 1).cardCounts).toEqual([6, 6, 0, 6]);
  });

  it('shows the other team the bid, the trump and whether the bidder is alone before it decides (5.8 rule 1)', () => {
    const g = run(southBids(4, 0), partner(0, 'card'), discard(0, '9D'), handover(2, '9S'));
    for (const seat of [1, 3] as const) {
      expect(viewFor(g, seat)).toMatchObject({ phase: 'opinion', bid: 4, bidder: 0, trump: 0, mode: 'card', sittingOut: 2 });
    }
  });

  it('shows the rules the hand started with after a setting is changed (5.12)', () => {
    const g = setSettings(southBids(4, 4), { lowestBid: 1, noTrumpLead: 'bidder' });
    for (const seat of SEATS) expect(viewFor(g, seat).settings).toEqual({ lowestBid: 3, noTrumpLead: 'left' });
  });

  it('shows everyone what was said and played aloud (5.8 rule 6)', () => {
    const g = run(southBids(4, 0), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true), play(0, 'JC'), play(1, '10S'));
    for (const seat of SEATS) {
      expect(viewFor(g, seat)).toMatchObject({
        calls: [4, 'pass', 'pass', 'pass'], bid: 4, bidder: 0, trump: 0, mode: 'together', opinionBy: 1, opinion: 'maybe', decisionBy: 3,
        letGo: false, tricks: [{ leader: 0, cards: parseCards('JC 10S'), winner: null }], tricksWon: [0, 0], toAct: 2, phase: 'play',
      });
    }
  });

  it('lists a seat\'s legal actions only on its turn, and never continue', () => {
    let g = run(southBids(4, 0), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));
    expect(viewFor(g, 0).legal).toEqual(legalActions(g));
    expect(viewFor(g, 1).legal).toEqual([]);
    g = run(g, play(0, 'JC'), play(1, '10S'), play(2, '9S'), play(3, '9C'));
    expect(SEATS.map((s) => viewFor(g, s).legal)).toEqual([[], [], [], []]);
  });

  it('does not change when hidden cards move between the other seats (7.5 gate 2)', () => {
    const calls = [pass(0), bid(1, 3), pass(2), pass(3)];
    const a = run(gameFromDeal({ hands: DEAL_A, dealer: 3 }), ...calls);
    const swapped = [DEAL_A[0]!, DEAL_A[1]!, DEAL_A[3]!, DEAL_A[2]!];     // North and East trade hands
    const b = run(gameFromDeal({ hands: swapped, dealer: 3 }), ...calls);
    for (const seat of [0, 1] as Seat[]) expect(viewFor(b, seat)).toEqual(viewFor(a, seat));
  });

  it('gives each decision its own seed, the same every time (7.4)', () => {
    const g = gameFromDeal({ hands: DEAL_A, dealer: 3 });
    expect(decisionSeed(g, 0)).toBe(decisionSeed(g, 0));
    expect(new Set([decisionSeed(g, 0), decisionSeed(g, 1), decisionSeed(run(g, pass(0)), 1)]).size).toBe(3);
    expect(decisionSeed(g, 0)).toBe(2233372651);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/engine/view.test.ts`
Expected: FAIL, because `./view.ts` does not exist.

- [ ] **Step 3: Implement `SeatView`, `src/engine/view.ts` and `src/engine/index.ts`**

Build the view field by field from the state. Do not copy the state and delete from it: a field added to `HandState` later must not reach a view by accident.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/engine`
Expected: PASS, every engine test so far: 88 tests in 10 files.

- [ ] **Step 5: Commit**

```bash
git add src/engine/view.ts src/engine/index.ts src/engine/types.ts src/engine/view.test.ts
git commit -m "Add the per-seat view and the per-decision seed"
```

---

### Task 11: Ten thousand random hands, and the same game twice

**Files:**
- Test: `src/engine/robustness.test.ts`

**Interfaces:**
- Consumes: the public surface of `src/engine/index.ts`.
- Produces: nothing new. This task proves spec 11.1 item 2 and Review Focus items 1 and 2, and fixes whatever it finds in earlier tasks' files.

- [ ] **Step 1: Write the test**

```ts
// src/engine/robustness.test.ts
import { describe, expect, it } from 'vitest';
import {
  type GameState, type Settings, applyAction, bidValue, isPepper, legalActions, newGame, nextBelow, rngFromNumber,
  tricksPromised, viewFor,
} from './index.ts';
import { deepFreeze } from './testkit.ts';

const seedOf = (n: number) => n.toString(16).padStart(32, '0');
const COMBOS: Settings[] = [
  { lowestBid: 3, noTrumpLead: 'left' }, { lowestBid: 3, noTrumpLead: 'bidder' },
  { lowestBid: 1, noTrumpLead: 'left' }, { lowestBid: 1, noTrumpLead: 'bidder' },
];

/** The points table of spec 5.10, written a second time so the engine is not checked against itself. */
function expectedPoints(g: GameState): [number, number] {
  const r = g.hand.result!;
  const value = bidValue(r.bid);
  const side = r.bidder % 2;
  const mine = r.tricks[side]!, theirs = r.tricks[1 - side]!;
  let bidding: number, other: number;
  if (r.letGo) [bidding, other] = [value, 0];
  else if (isPepper(r.bid)) [bidding, other] = mine === 6 ? [value, -value] : [-value, value];
  else if (mine >= tricksPromised(r.bid)) [bidding, other] = [value, theirs === 0 ? -value : theirs];
  else [bidding, other] = [-value, theirs];
  return side === 0 ? [bidding, other] : [other, bidding];
}

function checkCards(g: GameState): void {
  const h = g.hand;
  const all = [...h.hands.flat(), ...h.setAside, ...h.tricks.flatMap((t) => t.cards), ...(h.discard === null ? [] : [h.discard])];
  expect(all.sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, c) => c));
  const playing = h.sittingOut === null ? 4 : 3;
  for (const t of h.tricks) if (t.winner !== null) expect(t.cards).toHaveLength(playing);
}

/** Plays games by random legal actions, one after another, until `hands` hands have been played. A hand that is let go is checked like any other but not counted. */
function playRandomHands(hands: number, settings: Settings, firstSeed: number, each: (before: GameState, after: GameState) => void): void {
  const pick = rngFromNumber(firstSeed);
  let finished = 0;
  for (let n = firstSeed; finished < hands; n++) {
    let g = newGame({ seed: seedOf(n), settings, human: n % 2 === 0 ? 0 : null });
    while (g.hand.phase !== 'gameOver' && finished < hands) {
      const options = legalActions(g);
      const after = applyAction(deepFreeze(g), options[nextBelow(pick, options.length)]!);
      each(g, after);
      if (after.hand.phase === 'handEnd' && g.hand.phase !== 'handEnd' && !after.hand.result!.letGo) finished++;
      g = after;
    }
  }
}

/** One game by random legal actions: every state from the first, for at most `steps` actions. */
function randomWalk(seed: string, steps: number): GameState[] {
  const pick = rngFromNumber(1);
  const states = [newGame({ seed, settings: COMBOS[2]!, human: 0 })];
  for (let i = 0; i < steps; i++) {
    const g = states[states.length - 1]!;
    const options = legalActions(g);
    if (options.length === 0) break;
    states.push(applyAction(g, options[nextBelow(pick, options.length)]!));
  }
  return states;
}

describe('ten thousand hands of random legal actions (11.1 item 2)', () => {
  it.each(COMBOS)('finish without error under %o', { timeout: 120_000 }, (settings) => {
    playRandomHands(2500, settings, 1000 * (COMBOS.indexOf(settings) + 1), (before, after) => {
      checkCards(after);
      expect(after.turn).toBe(before.turn + 1); // every action counts, "continue" too
      if (after.hand.phase === 'handEnd' && before.hand.phase !== 'handEnd') {
        const r = after.hand.result!;
        const won: [number, number] = [0, 0];   // each side's tricks, counted again from the tricks themselves
        for (const t of after.hand.tricks) won[t.winner! % 2]!++;
        expect(r.tricks).toEqual(won);
        expect(r.points).toEqual(expectedPoints(after));
        expect(after.scores).toEqual([before.scores[0] + r.points[0], before.scores[1] + r.points[1]]);
        const [us, them] = after.scores;
        expect(after.winner).toBe((us >= 30 || them >= 30) && us !== them ? (us > them ? 0 : 1) : null);
        const played = r.tricks[0] + r.tricks[1];
        expect(played).toBe(r.letGo ? 0 : r.stoppedEarly ? after.hand.tricks.length : 6);
        expect(r.stoppedEarly).toBe(!r.letGo && after.hand.tricks.length < 6); // a pepper set on the sixth trick did not stop early
        if (!r.letGo) {
          after.hand.hands.forEach((hand, seat) => expect(hand).toHaveLength(seat === after.hand.sittingOut ? 0 : 6 - played));
        }
      }
      for (const seat of [0, 1, 2, 3] as const) {
        expect(viewFor(after, seat).legal.every((a) => a.type !== 'continue' && a.seat === seat)).toBe(true);
      }
    });
  });
});

describe('determinism and saving (8.2, 11.1 item 3)', () => {
  it('plays the same game from the same seed and the same actions', () => {
    expect(randomWalk(seedOf(7), 600)).toEqual(randomWalk(seedOf(7), 600));
    expect(randomWalk(seedOf(8), 600)).not.toEqual(randomWalk(seedOf(7), 600));
  });

  it('continues identically after a save and reload at any step', () => {
    const states = randomWalk(seedOf(99), 600);
    const pick = rngFromNumber(1);   // the same choices as the walk made
    for (let i = 0; i + 1 < states.length; i++) {
      const reloaded = JSON.parse(JSON.stringify(states[i])) as GameState;
      expect(reloaded).toEqual(states[i]);
      const options = legalActions(reloaded);
      expect(applyAction(reloaded, options[nextBelow(pick, options.length)]!)).toEqual(states[i + 1]);
    }
  });
});
```

- [ ] **Step 2: Run the test**

Run: `npx vitest run src/engine/robustness.test.ts`
Expected: PASS, 6 tests. On the development machine the run takes about 7 seconds, and up to 25 seconds when the machine is busy with other work. A failure here is a defect in Tasks 5 to 10: fix it in the file that owns the behaviour, add a named test for it in that task's test file, and run again.

- [ ] **Step 3: Check the whole plan's work**

Run: `npm run format`, then `npm run check`
Expected: type-check, lint, format check and every test pass, ending with `Test Files 12 passed (12)` and `Tests 95 passed (95)`.

Then confirm each rule of spec 5.2 to 5.12 is named by at least one test (spec 11.1 item 1). This command needs Git Bash, which comes with git: PowerShell has no `grep`.

Run: `npx vitest run src/engine --reporter=verbose 2>&1 | grep -o "([^()]*5\.[0-9][^()]*)" | sort -u`
Expected: these 46 lines, each the rules named in the title of one or more tests. The order can differ from one shell to another.

```
(5.1, 5.5 rule 2)
(5.10)
(5.10; example 2)
(5.10; example 3)
(5.10; example 4 with a bid of 5)
(5.11 rule 1)
(5.11 rule 2)
(5.11 rule 3)
(5.11 rules 1 and 4)
(5.11)
(5.12)
(5.2 rule 1, 5.8 rule 6)
(5.2 rule 2, 5.5 rule 1)
(5.2 rule 3)
(5.2, 5.4 rules 1 and 2)
(5.3 rule 1)
(5.3 rule 3)
(5.3 rule 4)
(5.3 rules 2 and 5)
(5.4 rule 3)
(5.5 rule 5)
(5.5 rules 2 to 4 and 6)
(5.6)
(5.7 rule 1)
(5.7 rule 2)
(5.7 rules 1 and 3)
(5.7, 6.8)
(5.8 rule 1)
(5.8 rule 2; as examples 6 and 16)
(5.8 rule 4; as examples 11 and 14)
(5.8 rule 6)
(5.8 rules 3 and 4)
(5.8 rules 5 and 6)
(5.9 rule 2)
(5.9 rule 3)
(5.9 rule 4)
(5.9 rule 5)
(5.9 rule 5, 5.3 rule 2)
(5.9 rule 5, 5.3 rule 4)
(5.9 rule 6)
(5.9 rule 8; as example 7)
(5.9 rule 8; as example 8, with South bidding)
(5.9 rule 8; as examples 9 and 10)
(5.9 rules 1 and 9)
(5.9 rules 3 to 5)
(5.9 rules 6 and 7, 8.2)
```

Between them the lines name every numbered rule of the spec: 5.2 rules 1 to 3, 5.3 rules 1 to 5, 5.4 rules 1 to 3, 5.5 rules 1 to 6, 5.7 rules 1 to 3, 5.8 rules 1 to 6, 5.9 rules 1 to 9 and 5.11 rules 1 to 4. They also name 5.6, 5.10 and 5.12, which have no numbered rules. Add a test for any rule that is missing.

- [ ] **Step 4: Commit**

```bash
git add src/engine
git commit -m "Prove the engine over ten thousand random hands and across a save and reload"
```
