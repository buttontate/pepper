# Pepper 7: a big suit on the cards in the hand — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The cards in the human's hand show a large rank at the top and a large suit symbol in the middle, and no bower word. The trick's cards are unchanged. Released as 0.2.2.

**Architecture:** `CardFace` gains a way to leave out the bower word, and `Hand` uses it. The new face is laid out in `src/ui/table.css` under `.hand .card`, with smaller sizes on small screens. A browser helper checks the new face at the seven sizes.

**Tech Stack:** TypeScript, React 19, Vite, Vitest (unit, dom), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-08-hand-card-faces-design.md` (owner-approved 2026-12-08), amending 6.2 of `docs/superpowers/specs/2026-12-07-pepper-web-app-design.md`.

## Global Constraints

- Never change `src/engine` or `src/bots`, including `src/engine/testkit.ts`. Their source hash pins `evaluation/report.json`, and `node scripts/check-report.ts` must still pass.
- No new dependency of any kind.
- **The hand only.** The cards in the trick keep today's face: rank and suit side by side at the top, the bower word under them, and "Led" and "Wins" at the foot. The deal's flying cards are unchanged.
- **The face of a card in the hand:**
  - the rank at the top, centred, bold;
  - the suit symbol large in the middle of the card's body, the largest thing on the card;
  - no bower word;
  - the mark of a card from North ("N") at the foot, as now.
- The spoken names do not change: "Jack of spades, right bower", "Jack of clubs, left bower".
- At each of the seven sizes, upright and on its side:
  - every card keeps its 5:7 shape and its size;
  - every word and symbol on it lies wholly on the card;
  - no page scrolls;
  - every tap target is at least 44 by 44 and uncovered.
- Red suits stay red. A dimmed card keeps its grey face and its darker red, at 4.5 to 1 or more (6.7).
- No new movement. Every movement stays inside `@media (prefers-reduced-motion: no-preference)`.
- Test titles name the spec rule they pin, as the project's tests do (for example 6.2, 6.7, 11.1 item 8).
- **Before every commit:**
  - run `npm run format`;
  - `npm run check` and `npm run lint:css` must pass;
  - check the identity with `git var GIT_AUTHOR_IDENT`; it must be `buttontate`.
  - Never change the git configuration, and never pass `--author`.
- Every commit message ends with the project's co-author line, as every earlier commit does.
- Never push.
- Nothing committed may hold an email address, a path on a machine, or a GitHub account name other than `buttontate`.

## Review Focus

Five places where this could hurt a player that the design does not spell out. Each is pinned by a test or a screenshot in Task 1.

1. **The phone on its side** (844x340 and 667x330). The hand's cards are about 47 by 65 there, the shortest they get. The big suit and the "N" of a card from North must both fit.
2. **The smallest upright phone** (320x450). Cards are 44 by 61.6, and a "10" must fit across the rank line.
3. **A dimmed hand while following suit.** The large red suit must keep its contrast on the grey face (6.7).
4. **The deal.** The face-down cover must hide the new face until the cards turn over, and the face must show whole once turned.
5. **The left bower without its word.** It must still sit among the trumps, beside the right bower, and still say "left bower" to a screen reader.

---

### Task 1: The hand's new face

**Files:**

- Modify: `src/ui/Card.tsx`, `src/ui/table.css`.
- Modify: `src/ui/Table.test.tsx`, `e2e/layout.ts`, `e2e/layout.spec.ts`, `e2e/deal.spec.ts`.
- Modify: `docs/superpowers/specs/2026-12-07-pepper-web-app-design.md` (6.2), `docs/phone-checklist.md` ("Also check" item 4).

**Interfaces:**

- Consumes:
  - `CardFace({ card, trump })` and `Hand(...)` in `src/ui/Card.tsx`;
  - `expectCardsWhole`, `expectNoScroll`, `expectNoOverlap`, `expectTapTargets` and `SIZES` in `e2e/layout.ts`.
- Produces, in `e2e/layout.ts`:

  ```ts
  /** Every card in the hand shows its rank above a larger suit set in the middle of the card, and no bower word. */
  export async function expectHandFaces(page: Page, label?: string): Promise<void>
  ```

- [ ] **Step 1: Write the failing tests.**

  In `src/ui/Table.test.tsx`, replace the test "marks both bowers, in words and in the spoken name (6.2, 6.7)" with two tests.

  - "marks both bowers in the hand by their spoken names, and prints no bower word there (6.2, 6.7, the owner 2026-12-08)":
    - the names are unchanged: `card('JS')` has the accessible name `'Jack of spades, right bower'`, and `card('JC')` has `'Jack of clubs, left bower'`;
    - `card('JS')` does not have the text content `'Right'`, and `card('JC')` does not have `'Left'`;
    - neither card holds a `.bower` element.
  - "keeps the bower word on a card in the trick (6.2)":
    - the trick holds a bower, for example after `playCards(southToLead(), 'JC')`;
    - that trick card's `.bower` has the text `'Left'`.

  In `e2e/layout.ts`, write `expectHandFaces(page, label = '')`. For every visible `.card` in `[data-testid="hand"]`, it checks:

  - the card holds no `.bower`;
  - the `.rank` box lies above the `.suit` box: the rank's bottom is at or above the suit's top, to half a pixel;
  - the suit's computed font size is at least 1.3 times the rank's;
  - the suit's vertical centre lies between 35% and 70% of the card's height, measured from the card's top.

  It lists every problem, as the other helpers there do: `expect(problems, \`hand faces ${label}\`).toEqual([])`.

  In `e2e/layout.spec.ts`:

  - Call `expectHandFaces` beside `expectCardsWhole` in the `STATES` loop and the `TALK` loop.
  - In the state "play, holding the right bower that North handed over":
    - the jack now has no `.bower`, and still has its `.from-north`;
    - its comment says the most a hand card carries is its rank, its suit and the mark of a card from North.
  - Make sure some state's hand holds both bowers, for example `southToLead()`. If none does, add one.

  In `e2e/deal.spec.ts`, call `expectHandFaces` beside `expectCardsWhole` in "the deal fits at every size". This pins Review Focus 4: once the cards have turned, the new face shows whole.

- [ ] **Step 2: Run them and watch them fail.**

  Run: `npx vitest run --project dom src/ui/Table.test.tsx`. Expected: FAIL. The hand's jacks still show "Right" and "Left".

  Run: `npm run build && npx playwright test e2e/layout.spec.ts --project folder`. Put the file first: after `--project folder`, a path is read as a second project name. Expected: FAIL in every state with hand cards. The rank and suit sit side by side, so the suit is not below the rank.

- [ ] **Step 3: Implement it.**

  - **`src/ui/Card.tsx`.** Let `CardFace` leave out the bower word when asked. For example, use an optional `bower = true` prop. `Hand` passes `bower={false}`, and the trick (`Table.tsx`) keeps the default. The spoken name, from `cardName`, is unchanged.
  - **`src/ui/table.css`.** Lay out the hand's face under `.hand .card`:
    - the rank at the top;
    - the suit large in the middle of the body;
    - smaller sizes where the cards are smallest: the existing upright-and-short block, and widths of 360 or less.

    The mock-up the owner chose used the CSS below. Start from it and change any value the tests or the screenshots call for.

    ```css
    .hand .card .face { flex: 1; flex-direction: column; flex-wrap: nowrap; align-items: center; }
    .hand .card .rank { font-size: 1.3rem; line-height: 1; }
    .hand .card .suit { font-size: 2.2rem; line-height: 1; margin: auto 0; }
    /* where the cards are smallest */
    .hand .card .rank { font-size: 1.05rem; }
    .hand .card .suit { font-size: 1.5rem; }
    ```

  - **Comments.** Update the comment above `.card`: the hand's face now differs from the trick's.

- [ ] **Step 4: Run the tests and watch them pass**, then the rest.

  Run: `npx vitest run --project dom src/ui/Table.test.tsx` and `npm run build && npx playwright test e2e/layout.spec.ts --project folder`. Expected: PASS.

  Run: `npx playwright test --project folder --project root --project updates`, `npm run check` and `npm run lint:css`. Expected: all pass (99 browser tests before this task, plus any you add).

  Then put the suit back beside the rank by hand (remove `flex-direction: column`), rebuild, and confirm that `expectHandFaces` fails. Put it back.

- [ ] **Step 5: Look at it.**

  With a throwaway Playwright script outside the repository, take screenshots at 320x450, 390x844 and 844x340 of three hands:

  - a hand holding both bowers (`southToLead`), with every card raised;
  - the hand while South must follow (`southMustFollow`), with dimmed cards;
  - the hand holding the right bower from North.

  Judge them yourself: the rank and suit read at a glance, and every symbol is whole. Name the screenshots in the report.

- [ ] **Step 6: Write the papers.**

  - In 6.2 of the main design, after "Both bowers are marked so the left bower is not mistaken for its printed suit.", add:

    > *The owner's decision, 2026-12-08: in the hand, each card shows its rank at the top and a large suit symbol in the middle, and no bower word; the left bower is told by its place among the trumps and by its spoken name. The cards in the trick keep their bower words. Details: `2026-12-08-hand-card-faces-design.md`.*

  - In `docs/phone-checklist.md`, "Also check" item 4 becomes:

    > 4. On the smallest phone to hand, the smallest text is readable: the "game to" note, the text in the centre panel, and the bower and trump tags on the trick's cards. The rank and suit on the cards in your hand read at a glance.

  - Leave the eight steps alone: `scripts/docs.test.ts` pins them word for word.

- [ ] **Step 7: Commit.**

  `git commit -m "Give the cards in the hand a large rank and suit, and no bower word"`

### Task 2: Release 0.2.2

**Files:**

- Modify: `package.json`, `package-lock.json`.

- [ ] **Step 1: Set the version.** Run: `npm version 0.2.2 --no-git-tag-version`. Expected: both files say `0.2.2`.
- [ ] **Step 2: Run every check.** Run: `npm run check && node scripts/check-report.ts && npm run lint:css && npm run build && npx playwright test --project folder --project root --project updates`. Expected: all pass.
- [ ] **Step 3: Commit.** `git add package.json package-lock.json && git commit -m "Release 0.2.2"`.
- [ ] **Step 4: Stop.** The controller asks the owner before any push.

  After the owner's yes:

  1. Fast-forward main.
  2. Push with the audit: `node scripts/audit-history.ts && git push origin main`.
  3. Watch the deploy run.
  4. Run the live tests: `MSYS_NO_PATHCONV=1 LIVE_URL=https://buttontate.github.io/pepper/ npx playwright test --project live`.
