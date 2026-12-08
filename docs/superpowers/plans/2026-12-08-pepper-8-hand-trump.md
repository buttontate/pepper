# Pepper 8: trumps on a gold face in the hand — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every trump in the human's hand, the left bower included, has a gold face, greyed when it may not be played. "See result" at the end of a game shows the result at once, with no deal (the owner's bug report). Released as 0.2.3.

**Architecture:** `Hand` marks each trump with `data-trump`, using the engine's `isTrump(card, trump)` against the trump the hand is sorted by. `src/ui/table.css` colours a marked card gold, and a darker greyed gold when dimmed. A browser check pins the colours at the seven sizes.

**Tech Stack:** TypeScript, React 19, Vite, Vitest (unit, dom), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-08-hand-trump-mark-design.md` (owner chose mock-up A and approved the design, 2026-12-08). It amends 6.2 of `docs/superpowers/specs/2026-12-07-pepper-web-app-design.md`.

## Global Constraints

- Never change `src/engine` or `src/bots`, including `src/engine/testkit.ts`. `node scripts/check-report.ts` must still pass. Importing `isTrump` from `src/engine/index.ts` is fine.
- No new dependency. No new movement.
- **Which cards are gold.**
  - A card in the hand is gold when `isTrump(card, trump)` is true, where `trump` is the trump `Hand` already receives (`handTrump` in `Table.tsx`).
  - While the human names trump, that is the suit picked so far.
  - At no trump, and when `trump` is `null`, no card is gold.
- **The colours.**
  - A trump that may be played, or that is not yet in play: a pale gold face, about `#ffe9a8`.
  - A dimmed trump: a greyed gold, darker than the white cards' dimmed grey (`#cfcfcf`), and visibly yellow beside it: about `#d9c98f`.
  - The rank and suit keep their colours. A dimmed red keeps `#a31515`.
  - Every rank and suit is at 4.5 to 1 or more against its card's face.
- **Nothing else changes:**
  - the trick's cards, the trump line, the sorting, and which cards may be played;
  - card sizes, the raised position and thick border of a playable card, the deal's face-down cover, and the mark of a card from North;
  - the spoken names.
- Test titles name the spec rule they pin (6.2, 6.7, 11.1 item 8).
- **Before every commit:**
  - run `npm run format`;
  - make sure `npm run check` and `npm run lint:css` pass;
  - check that `git var GIT_AUTHOR_IDENT` is `buttontate`. Never change the git configuration, and never pass `--author`.
- Every commit message ends with the project's co-author line.
- Never push.
- No committed file holds an email address, a path on a machine, or a GitHub account name other than `buttontate`.

## Review Focus

1. **A dimmed trump.** It must look gold-grey, not plain grey, and its red must keep 4.5 to 1.
2. **Naming trump.** As the human picks a suit, the gold must move to the cards that suit makes trump, including the left bower.
3. **No trump.** Nothing is gold.
4. **The deal.** The face-down cover still hides the gold until the cards turn over. Today's cover test checks this already; it must still pass.
5. **The selected card while handing a card to the partner.** It must stay distinct when it is a trump.

---

### Task 1: Gold trumps in the hand

**Files:**

- Modify: `src/ui/Card.tsx`, `src/ui/table.css`.
- Modify: `src/ui/Table.test.tsx`, `e2e/layout.ts`, `e2e/layout.spec.ts`.
- Modify: `docs/superpowers/specs/2026-12-07-pepper-web-app-design.md` (6.2), `docs/phone-checklist.md` ("Also check" item 4).

**Interfaces:**

- Consumes: `isTrump(card: Card, trump: Trump): boolean` from `src/engine/index.ts`; `Hand({ cards, trump, ... })` in `src/ui/Card.tsx`; `expectHandFaces` in `e2e/layout.ts`.
- Produces: `data-trump="true"` on each trump `.card` in `[data-testid="hand"]`. Other cards carry no `data-trump`.

- [ ] **Step 1: Write the failing tests.**

  In `src/ui/Table.test.tsx`, add these tests in `describe('the hand (6.2)')`:

  - "marks every trump in the hand, the left bower included (6.2, the owner 2026-12-08)": with `southToLead()` (trump spades), the cards `JS`, `JC`, `AS` and `KS` have `data-trump="true"`, and `AH` and `9D` have no `data-trump`.
  - "marks no card at no trump (6.2)": use a fixture at no trump. Build it in the test file with the engine testkit's builders if none exists. No hand card has `data-trump`.
  - "marks the trumps of the suit picked while naming trump (6.2)": start from `southMustDeclare()`. Pick a suit on the declare panel. The hand's cards of that suit, and its left bower if held, have `data-trump="true"`, and no other card does.

  In `e2e/layout.ts`, extend `expectHandFaces`. For each hand card, using the computed `background-color`:

  - with `data-trump="true"`, the face is yellow: red and green each at least 40 above blue;
  - without it, the face is neutral: red, green and blue within 6 of one another.

  The suit-contrast check already there runs on every card. Leave it as it is.

  In `e2e/layout.spec.ts`, make sure `STATES` holds:

  - a hand with playable trumps, for example `southToLead`;
  - a hand where a trump is dimmed: South must follow a plain suit while holding a trump. Build it in the test file if no fixture has one.

- [ ] **Step 2: Run them and watch them fail.**

  Run: `npx vitest run --project dom src/ui/Table.test.tsx`. Expected: FAIL, because no card carries `data-trump`.

  Run: `npm run build && npx playwright test e2e/layout.spec.ts --project folder`. Expected: FAIL on the trump states, because the trump faces are white or grey.

- [ ] **Step 3: Implement it.**

  - In `src/ui/Card.tsx`, `Hand` sets `data-trump={trump !== null && isTrump(card, trump) ? true : undefined}` on each card.
  - In `src/ui/table.css`, colour the cards:
    - `.hand .card[data-trump='true']` gets the pale gold;
    - a dimmed trump gets the greyed gold, with a rule more specific than `.card[data-state='dimmed']`;
    - a comment cites the owner's decision and the contrast figures, as the dimmed rule's comment does.

- [ ] **Step 4: Run the tests and watch them pass**, then the rest.

  Run: `npx vitest run --project dom src/ui/Table.test.tsx` and `npm run build && npx playwright test e2e/layout.spec.ts e2e/deal.spec.ts --project folder`. Expected: PASS.

  Run: `npx playwright test --project folder --project root --project updates`, `npm run check` and `npm run lint:css`. Expected: all pass (100 browser tests before this task, plus any you add).

  Break it on purpose:

  - Set the dimmed-trump gold to `#cfcfcf` and confirm the yellow check fails.
  - Set the gold to a colour that drops a red suit below 4.5 to 1, such as `#ff9e9e`, and confirm the contrast check fails.

  Put both back.

- [ ] **Step 5: Look at it.**

  With a throwaway Playwright script outside the repository, take screenshots at 320x450, 390x844 and 844x340 of:

  - `southToLead`;
  - the state with a dimmed trump;
  - the declare panel after a suit is picked;
  - a trump selected while handing a card over (`southHandsOver`).

  Judge them yourself:

  - the gold reads at a glance;
  - the greyed gold differs from the grey;
  - a red trump on gold is easy to read;
  - a selected trump stands out.

  Name the screenshots in the report.

- [ ] **Step 6: Write the papers.**

  - In 6.2 of the main design, after the owner's 0.2.2 decision on the hand's faces, add:

    > *The owner's decision, 2026-12-08: every trump in the hand, the left bower included, has a gold face, greyed when it may not be played. Details: `2026-12-08-hand-trump-mark-design.md`.*

  - In `docs/phone-checklist.md`, at the end of "Also check" item 4, add:

    > Your trumps, the left bower included, stand out on a gold face, also when greyed, and a red trump on gold is easy to read.

  - Leave the eight steps alone.

- [ ] **Step 7: Commit.**

  `git commit -m "Give every trump in the hand a gold face"`

### Task 2: "See result" shows the game's result, with no deal

The owner's report (2026-12-08): after the last hand, a tap on "See result" plays something like a shuffle over an empty table. Only another tap brings up the game-over panel.

**Cause.** "See result" is the result panel's button for the last hand. It calls `nextHand()`, which runs `step(game, { type: 'continue' }, true)`. The engine turns that `continue` into `phase: 'gameOver'` and deals nothing. But `beginDeal()` never asks the phase, so it shows a deal of the same hand number. The deal ends after 1500 ms, or on a tap, and only then does the panel show.

**Files:**
- Modify: `src/app/controller.ts` (`beginDeal`, about line 214).
- Test: `src/app/controller.deal.test.ts`, `e2e/deal.spec.ts`.

- [ ] **Step 1: Write the failing unit test.** Put it in `describe('the controller: the deal is shown')`, next to the "Next hand" test.

```ts
it.each([
  ['without a safe point to wait for', {}],
  ['with a safe point to wait for', { atSafePoint: () => Promise.resolve() }],
] as const)('shows no deal when "See result" ends the game, %s (6.3 step 1, 6.4)', async (_name, extra) => {
  // South needs 4 to win the game at 27, and makes it.
  const h = opened(handScored([27, 5]), { hold: true, reducedMotion: false, ...extra });
  h.controller.nextHand();
  await vi.advanceTimersByTimeAsync(0);
  expect(h.view()).toMatchObject({ phase: 'gameOver', winner: 0 });
  expect(h.snap().showingDeal).toBeNull();
});
```

- [ ] **Step 2: Watch it fail.** Run `npx vitest run src/app/controller.deal.test.ts`. Expected: both cases fail with `showingDeal` equal to `{ hand: 1, ms: 1500 }`.

- [ ] **Step 3: Fix.** In `beginDeal()`, return before setting `showing` when `game.hand.phase === 'gameOver'`, and say so in its doc comment: a game that has just ended deals no hand.

- [ ] **Step 4: Write the browser test** in `e2e/deal.spec.ts`. Title: `'"See result" at the end of the game shows the result at once, with no deal (6.3 step 1, 6.4)'`.

  1. `page.clock.install({ time: START })`.
  2. `openWith(page, handScored([27, 5]), '')`, at Normal pace.
  3. Tap to carry on, as "a saved game opened at Normal shows no deal" does.
  4. Wait for `result-panel`, and for the centre to stop settling (no `aria-disabled`).
  5. `stopClock(page)`.
  6. Click "See result".
  7. Expect `game-over` to be visible, `deal-layer` to have count 0, and `[data-dealing]` to have count 0.

  Because the clock is stopped, a deal shown by mistake cannot end by itself before the test looks. Before the fix, run it against a build (`npm run build`, then `npx playwright test e2e/deal.spec.ts --project root`) and watch it fail. Then check it passes with the fix.

- [ ] **Step 5: Run the checks.**
  - `npm run check && node scripts/check-report.ts && npm run lint:css`;
  - `npm run build && npx playwright test --project folder --project root --project updates`.

  Expected: all pass.

- [ ] **Step 6: Commit.** `git commit -m "Show the game's result at once after See result, with no deal"`

### Task 3: Release 0.2.3

**Files:** Modify: `package.json`, `package-lock.json`.

- [ ] **Step 1:** `npm version 0.2.3 --no-git-tag-version`.
- [ ] **Step 2: Run every check.**
  - `npm run check && node scripts/check-report.ts && npm run lint:css && npm run build && npx playwright test --project folder --project root --project updates`;
  - the install tests through the scratch Chrome config.

  Expected: all pass.
- [ ] **Step 3:** `git commit -m "Release 0.2.3"`.
- [ ] **Step 4: Stop.** The controller asks the owner before any push.

  After the owner's yes:

  1. Fast-forward main.
  2. Push with the audit.
  3. Watch the deploy run.
  4. Run the live tests.
