# Pepper: the Deal, Shown — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** At Normal and Relaxed speed, each new hand opens with a short shuffle at the dealer and the 24 cards dealt round the table; a tap skips it.

**Architecture:** The controller owns the timing: a third controller delay, the deal, holds the first move of a newly dealt hand, and the snapshot says while it runs. The table draws the shuffle, the flights and the arrivals with CSS animations timed by one pure function. Nothing in the rules engine or the computer players changes.

**Tech Stack:** TypeScript, React 19, CSS animations, Vitest (unit and dom projects), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-08-deal-animation-design.md` (the short design the owner approved on 2026-12-08), which adds to sections 6.3, 6.5 and 8.2 of `docs/superpowers/specs/2026-12-07-pepper-web-app-design.md`.

**Plan 6.** Plans 1 to 5 are finished and the app is public. Tasks 1 to 3 change nothing outside the working folder. Task 4 makes release 0.2.0. Its push waits for the owner's yes.

## Global Constraints

- Never change `src/engine` or `src/bots`. Their source hash pins `evaluation/report.json`, and `node scripts/check-report.ts` must still pass after every task.
- No new dependency of any kind.
- The deal's length, in milliseconds:

  | Speed | Deal | Computer pause (unchanged) | Finished trick (unchanged) |
  | --- | --- | --- | --- |
  | Relaxed | 2000 | 1500 | 2200 |
  | Normal | 1500 | 900 | 1500 |
  | Fast | 0 | 400 | 800 |

  The deal is also 0 under `?pace=off` and when the device asks for reduced motion.
- **When a deal is shown.** Only for a hand the controller itself deals while the player watches: the first hand of "New game", and the hand after "Next hand".
  - It is never shown for a game opened from storage. That includes a hand dealt during a reload made for an update (`switchedAt: 'deal'`).
  - It is never shown while the app is hidden.
- **What ends a deal early.** A tap on the table, except on the score strip. Opening any panel (the controller's `pause`). Going Home. The app being hidden. A new game, which starts its own deal.
  - After it ends, by any route, the game goes on exactly as it does today after a deal: the first computer player waits its usual pause.
- **The prompt line while a deal is shown:** `West deals.`, `North deals.`, `East deals.`, or `You deal.` when the human is the dealer.
- **While a deal is shown:**
  - The centre shows no panel.
  - No computer player is asked.
  - The controller refuses the human's actions.
- **The flying cards:**
  - `aria-hidden="true"`, `pointer-events: none`, no `data-region`, no `role`, never a button;
  - inside a layer that cannot scroll the page;
  - beneath the sheets.
- **Movement and reduced motion.** Every piece of movement sits inside `@media (prefers-reduced-motion: no-preference)`, as the existing card transition does. Under reduced motion the table must look exactly as it does with no deal.
- **When a deal ends** at any moment, the table is exactly the ordinary table: every card face up, in order, and in its usual state.
- **Test titles** name the spec rule they pin, as the project's tests do: 6.3 step 1, 6.5 or 8.2.
- **Before every commit:**
  - run `npm run format`;
  - `npm run check` and `npm run lint:css` pass;
  - check the identity with `git var GIT_AUTHOR_IDENT`. Never change git configuration and never pass `--author`.
- Every commit message ends with the project's co-author line, as every earlier commit does.
- Never push.
- Nothing committed may hold an email address, a path on a machine, or a GitHub account name other than `buttontate`.

## Review Focus

Five ways this could hurt a player that the design does not spell out. Each is pinned by a test in the task named.

1. **The game stalls after a deal**, or the first bid never comes, because the deal was interrupted: by the menu, by Home, by hiding the app, or by a new game or a tap in the middle of the deal. Pinned in Task 1.
2. **A deal replays when it should not:** on reopening the app, after the reload an update makes at "Next hand", or on returning from the menu in the middle of a deal. Pinned in Task 1.
3. **At a small size or with the phone on its side, the flying cards cause trouble.** They make the page scroll, cover a button, or take a tap meant for the score strip or the menu. Pinned in Task 3: the layout checks run with a deal held still at all seven sizes.
4. **The human's hand is left wrong**, face down, hidden or out of order, when the deal is cut short part-way through. Pinned in Task 2 (the end state) and Task 3 (a tap in the middle of a deal).
5. **Something moves on Fast or under reduced motion.** Pinned in Task 1 (no deal is held) and Task 3 (no layer appears).

## File Structure

```
src/app/
  controller.ts          PACE gains `deal`; holds a new hand's first move; `showingDeal` in the snapshot; `endDeal()`
  browser.ts             `reducedMotion()` from the page
  controller.testkit.ts  the harness option `reducedMotion`
  controller.deal.test.ts  new: the controller's side of the deal
  words.ts               `dealsLine(dealer)`
src/ui/
  dealTimeline.ts        new: when the shuffle runs and each card leaves, lands and turns over; pure
  dealTimeline.test.ts   new
  DealShow.tsx           new: the layer with the pack and the flying cards
  Table.tsx              shows the deal: the layer, the arriving backs, the prompt line, no panel, tap to end
  Card.tsx               `Hand` draws its cards arriving face down and turning over
  table.css              the deal's look and movement
  testkit.tsx            the fake controller learns `endDeal` and `showingDeal`
  DealShow.test.tsx      new: the table while a deal is shown
e2e/
  layout.ts              `expectCardsWhole` (Task 2b); `SIZES` moves here (Task 3)
  layout.spec.ts         the card checks at every size, and a held finished trick (Task 2b)
  deal.spec.ts           new: the deal in a real browser
docs/
  superpowers/specs/2026-12-07-pepper-web-app-design.md   6.3 step 1, 6.5 and 8.2 gain the deal
  phone-checklist.md     "Also check" gains the deal
```

---

### Task 1: The controller holds a new hand while its deal is shown

**Files:**
- Modify: `src/app/controller.ts`, `src/app/browser.ts`, `src/app/controller.testkit.ts`, `src/ui/testkit.tsx`, `src/app/controller.turns.test.ts:43-50`
- Create: `src/app/controller.deal.test.ts`

**Interfaces:**
- Produces:
  - `PACE: Record<Speed, { bot: number; trick: number; deal: number }>`, with the values from Global Constraints.
  - `ControllerDeps.reducedMotion(): boolean`. It is asked each time a hand is dealt.
  - `Snapshot.showingDeal: { hand: number; ms: number } | null`. `hand` is the dealt hand's number (`view.handNumber`). `ms` is the deal's full length, fixed when it started.
  - `Controller.endDeal(): void` ends the deal being shown at once. It does nothing when none is shown.
  - Harness option `reducedMotion?: boolean`, **default `true`**. The existing controller tests time a new game as they always have, and only the deal's own tests pass `reducedMotion: false`. Say so in a comment on the option.
  - `fakeController` gains `endDeal: record('endDeal')` and `showingDeal: null` in its default snapshot.

- [ ] **Step 1: Write the failing tests** in `src/app/controller.deal.test.ts`. Use the fake-timer pattern of `controller.turns.test.ts`: `vi.useFakeTimers()` in `beforeEach`, and `vi.advanceTimersByTimeAsync`. With the harness's seed, South deals and West is first to call.

```ts
const normal = (options: Options = {}) => harness({ hold: true, reducedMotion: false, ...options });

it('holds a new game for 1500 ms at Normal, then waits the usual pause before West is asked (6.3 step 1, 6.5, 8.2)', async () => {
  const h = normal();
  h.controller.newGame();
  expect(h.snap().showingDeal).toEqual({ hand: 1, ms: 1500 });
  await vi.advanceTimersByTimeAsync(1499);
  expect(h.snap().showingDeal).not.toBeNull();
  expect(h.asks).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(1);
  expect(h.snap().showingDeal).toBeNull();
  await vi.advanceTimersByTimeAsync(899);
  expect(h.asks).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(1);
  expect(h.asks).toHaveLength(1);
});
it.each([['relaxed', 2000], ['normal', 1500], ['fast', 0]] as const)('a deal at %s lasts %i ms (6.5)', ...);
// fast: showingDeal stays null and West is asked after 400 ms.
it('shows no deal when the device asks for reduced motion (6.5)', ...);   // reducedMotion: true → null; West asked at 900
it('shows no deal with pace off (8.2)', ...);
it('shows the deal of the next hand after "Next hand", with and without a safe point to wait for (6.3 step 1)', ...);
// opened(handScored(), …) → nextHand() → { hand: 2, ms: 1500 }; once more with atSafePoint: () => Promise.resolve()
it('ends at once on endDeal, and the first computer player still waits its pause (6.3 step 1)', ...);
it.each(['pause', 'goHome', 'hidden'])('ends when %s, and does not come back afterwards (6.5, 8.2)', ...);
// pause → resume: showingDeal null, West asked 900 ms after resume. hidden → shown: null, play goes on.
it('starts afresh when a new game is begun in the middle of a deal (6.3 step 1)', ...);
it('refuses the human\'s call while the deal is shown (8.2)', ...);
// A hand whose first call is South's: nextHand from a scored hand dealt by North, so East deals and South speaks
// first; act(pass(0)) or a bid changes nothing while showingDeal is set, and is accepted after endDeal.
it('never shows a deal for a game opened from storage, nor for the hand dealt on the reload of an update (6.5)', ...);
// opened(firstToSpeak(), …) → null; harness({ game: handScored(), switchedAt: 'deal', … }) → null
```

  Fill in each `...` with assertions in the style of the first test. Then change the `it.each` at `controller.turns.test.ts:43-50` so that it expects `PACE[speed]` to include `deal`.

- [ ] **Step 2: Run the tests and watch them fail.**

  Run: `npx vitest run --project unit src/app/controller.deal.test.ts src/app/controller.turns.test.ts`

  Expected: FAIL. `showingDeal` is undefined, and `reducedMotion` is not a harness option.

- [ ] **Step 3: Implement it in `src/app/controller.ts`.**
  - Hold `showingDeal` together with the time it ends (`deps.now() + ms`). `schedule()` sets one timer for the time that remains, and while a deal is shown it schedules nothing else. So a `changed()` in the middle of a deal never starts it over.
  - Start a deal in `startNewGame` and in both dealing paths of `nextHand`. Only start one if the deal delay is above 0, `reducedMotion()` is false and the page is not hidden.
  - End a deal in `pause`, in `goHome`, when the page is hidden, and in `endDeal`.
  - Make `run()` refuse while a deal is shown.
  - In `browser.ts`, set `reducedMotion: () => window.matchMedia('(prefers-reduced-motion: reduce)').matches`.
  - Update the doc comment on `PACE`.

- [ ] **Step 4: Run the tests and watch them pass**, then the whole suite.

  Run: `npx vitest run --project unit src/app/controller.deal.test.ts src/app/controller.turns.test.ts`. Expected: PASS.

  Run: `npm run check` and `node scripts/check-report.ts`. Expected: both pass.

- [ ] **Step 5: Commit.**

  `git commit -m "Hold a new hand while its deal is shown, at Normal and Relaxed speed"`

---

### Task 2: The table shows the deal

**Files:**
- Create: `src/ui/dealTimeline.ts`, `src/ui/dealTimeline.test.ts`, `src/ui/DealShow.tsx`, `src/ui/DealShow.test.tsx`
- Modify: `src/ui/Table.tsx`, `src/ui/Card.tsx`, `src/ui/table.css`, `src/app/words.ts`, `src/app/words.test.ts`

**Interfaces:**
- Consumes (from Task 1): `Snapshot.showingDeal` and `Controller.endDeal()`.
- Produces:
  - `dealsLine(dealer: Seat): string` in `words.ts`.
  - In `dealTimeline.ts`:

```ts
export interface Flight { seat: Seat; leaves: number; lands: number }
export interface DealTimeline {
  /** How long the shuffle at the dealer lasts, from 0. */
  shuffleFor: number;
  /** The 24 cards in the order dealt. */
  flights: Flight[];
  /** By seat: when each of its six cards lands, in the order dealt. */
  lands: number[][];
  /** When the human's six cards turn over together, and for how long. */
  turnOver: number;
  turnFor: number;
}
export function dealTimeline(dealer: Seat, ms: number): DealTimeline;
```

  - Test ids:
    - `deal-layer`: the layer;
    - `data-flight`: each flying card, its index in the order dealt;
    - `data-dealing="true"`: each of the human's cards, and each back at a seat, while a deal is shown.

- [ ] **Step 1: Write the failing tests.**

  `dealTimeline.test.ts`:

  ```ts
  it.each([0, 1, 2, 3] as const)('deals clockwise from the left of dealer %i, six to a seat (5.4, 6.3 step 1)', (dealer) => {
    const t = dealTimeline(dealer, 1500);
    expect(t.flights.map((f) => f.seat)).toEqual(Array.from({ length: 24 }, (_, i) => (dealer + 1 + i) % 4));
    expect(t.lands.map((times) => times.length)).toEqual([6, 6, 6, 6]);
  });
  it('shuffles first, then sends the cards one after another, and turns the human\'s over once all six are in', () => {
    // shuffleFor > 0; flights[0].leaves >= shuffleFor; leaves strictly rising; every lands > leaves;
    // turnOver >= Math.max(...lands[0]); turnFor > 0
  });
  it.each([1500, 2000])('ends everything within the %i ms the controller holds (6.5)', (ms) => {
    // for every dealer: every lands <= ms and turnOver + turnFor <= ms
  });
  it('stretches in proportion to its length: Relaxed is Normal, slower', () => {
    // each time in dealTimeline(d, 2000) is 4/3 of the same time in dealTimeline(d, 1500), within 1 ms
  });
  ```

  `words.test.ts`: `dealsLine(1)` gives `'West deals.'`, `dealsLine(2)` gives `'North deals.'`, `dealsLine(3)` gives `'East deals.'`, and `dealsLine(0)` gives `'You deal.'`.

  `DealShow.test.tsx`: use `renderTable` from `./testkit.tsx` with a `showingDeal` patch. `firstToSpeak()` is a fresh deal with East dealing and South to call. `gameFromDeal({ hands: DEAL_A, dealer: 0 })` has South dealing and West to call.

  ```ts
  it('draws the pack and 24 flying cards, hidden from speech, while the deal is shown (6.3 step 1)', () => {
    renderTable(firstToSpeak(), { showingDeal: { hand: 1, ms: 1500 } });
    const layer = screen.getByTestId('deal-layer');
    expect(layer).toHaveAttribute('aria-hidden', 'true');
    expect(layer.querySelectorAll('[data-flight]')).toHaveLength(24);
  });
  it('says who deals, and shows no panel even when it is the human\'s call (6.3 step 1)', () => {
    renderTable(firstToSpeak(), { showingDeal: { hand: 1, ms: 1500 } });
    expect(screen.getByTestId('prompt')).toHaveTextContent('East deals.');
    expect(screen.queryByTestId('bid-panel')).toBeNull();
  });
  it('marks the human\'s six cards and the backs at the seats as arriving (6.3 step 1)', ...);
  it('ends the deal on a tap on the table, but not on a tap on the score strip or the menu (6.3 step 1)', ...);
  // fireEvent.click(screen.getByTestId('centre')) → sent() contains ['endDeal']; the menu button sends no endDeal
  it('is the ordinary table once the deal ends: no layer, no arriving marks, the bidding panel back (6.3 step 1)', ...);
  // fake.set({ showingDeal: null }) → no deal-layer, no [data-dealing], bid-panel present, prompt 'Your call.'
  it('ignores a deal meant for another hand, and one while a tap is awaited', ...);
  // showingDeal.hand !== view.handNumber → no layer; waitingForTap: true → no layer
  ```

- [ ] **Step 2: Run the tests and watch them fail.**

  Run: `npx vitest run --project unit --project dom src/ui/dealTimeline.test.ts src/ui/DealShow.test.tsx src/app/words.test.ts`

  Expected: FAIL. The modules and the exports do not exist yet.

- [ ] **Step 3: Implement it.**
  - **`dealTimeline`.**
    - Card `i` goes to seat `(dealer + 1 + i) % 4`.
    - The proportions are yours. Every time is a fixed fraction of `ms`, and the human's cards finish turning over by `ms`.
  - **`DealShow`.**
    - A layer absolutely placed over the whole table: `position: absolute; inset: 0; overflow: hidden; pointer-events: none`. Give `.table` `position: relative`. The sheets stay above the layer.
    - The pack sits at the dealer's seat, on its side toward the centre. It riffles once in `shuffleFor`: two halves part and close.
    - Each flying card goes from the pack to its seat. For seat 0, it goes to the hand's card in the same position, in order: the human's k-th card dealt goes to the k-th place from the left.
    - Measure where each one starts and ends once, in a layout effect, when the deal starts, from the seat blocks (`seat-N`) and the hand's cards. Pass the positions to CSS as custom properties.
    - A card disappears as it lands.
  - **`Table`.** When `snap.showingDeal` is set, matches `view.handNumber`, and `snap.waitingForTap` is false:
    - render `DealShow`;
    - give each seat's back a delay to appear at its landing time;
    - give `Hand` the human's landing times and `turnOver` / `turnFor`;
    - set the panel to `null` and the prompt to `dealsLine(view.dealer)`;
    - let `onTableTap` call `controller.endDeal()` for any tap outside `.strip`.
  - **`Hand`.** A card appears at its landing time, face down, and turns face up at `turnOver`.
  - **CSS.**
    - Every animation sits inside `@media (prefers-reduced-motion: no-preference)` and is set to fill backwards, so that before its time an item is hidden or face down, and after its time it is the ordinary card.
    - Update the comment on the existing `@media (prefers-reduced-motion: no-preference)` block: it is no longer "the only movement in the app".

- [ ] **Step 4: Run the tests and watch them pass**, then the whole suite.

  Run: `npx vitest run --project unit --project dom src/ui/dealTimeline.test.ts src/ui/DealShow.test.tsx src/app/words.test.ts`. Expected: PASS.

  Run: `npm run check` and `npm run lint:css`. Expected: pass.

- [ ] **Step 5: Look at it.**
  - Run `npm run build && npm run preview:folder`, and open the app at 375 by 667 and at 844 by 340 (on its side). Start a new game at Normal and play to a second hand.
  - Check that the riffle happens at the dealer, that the cards fly clockwise, that the backs at the seats fill up, and that your six turn over together. Then the bidding goes on.
  - Save one screenshot taken in the middle of a deal for the report.
  - Stop the preview server.

- [ ] **Step 6: Commit.**

  `git commit -m "Show the shuffle and the deal at the table"`

---

### Task 2b: Cards the shape of real cards

Added on 2026-12-08 at the owner's request, after Task 2. Spec: `docs/superpowers/specs/2026-12-08-card-shape-design.md` (owner-approved).

**Files:**
- Modify: `src/ui/table.css`. Change `src/ui/Card.tsx` and `src/ui/Table.tsx` only if the order of the words on a card needs it.
- Modify: `e2e/layout.ts`, `e2e/layout.spec.ts`, and `docs/superpowers/specs/2026-12-07-pepper-web-app-design.md` (6.6).

**Interfaces:**
- Consumes (from Task 2): the hand's cards and the trick's cards as Task 2 left them. The deal measures the cards' own positions, so it takes on the new shape by itself.
- Produces, in `e2e/layout.ts`:

  ```ts
  /** Every card shown, in the hand and in the trick, is 5 wide to 7 high and holds all its words. */
  export async function expectCardsWhole(page: Page, label?: string): Promise<void>
  ```

  Task 3 calls it during a held deal.

- [ ] **Step 1: Write the failing tests.**

  In `e2e/layout.ts`, write `expectCardsWhole`. It checks every visible `.card` in `[data-testid="hand"]` and `[data-testid="trick-area"]`:
  - the width divided by the height lies between 0.664 and 0.764 (5/7 ± 0.05);
  - the box of each `.rank`, `.suit`, `.bower`, `.tag` and `.from-north` inside the card lies within the card's box, to half a pixel.

  It lists every problem, as the other helpers there do: `expect(problems, \`cards ${label}\`).toEqual([])`.

  In `e2e/layout.spec.ts`:
  - call it beside the three existing checks in the `STATES` loop, the `TALK` loop and the wide-font test;
  - add a test, "a finished trick fits at every size: the winner was led and is a bower (6.2, 6.6, 11.1 item 8)". It uses `playCards(southToLead(), 'JC 10S 9S 9C')`: the jack of clubs shows "Left", "Led" and "Wins". The app clears a finished trick after a pause, so hold it with Playwright's clock: `page.clock.install()` before `openWith(page, game, '')`, carry on, then `page.clock.pauseAt(...)` while the trick shows. Then run all four checks at the seven `SIZES`.

- [ ] **Step 2: Run them and watch them fail.**

  Run: `npm run build && npx playwright test --project folder e2e/layout.spec.ts`

  Expected: FAIL. The trick's cards are 44 by 50 (a ratio of about 0.88). On the jack of clubs, the rank or "Wins" lies outside the card.

- [ ] **Step 3: Implement it in `src/ui/table.css`.**
  - **Shape.** Every card is 5 to 7 (`aspect-ratio: 5 / 7`).
  - **The hand.** It stays six across, each card 44 to 64 wide. Where the height is short, the cards shrink and keep the shape, but stay at least 44 by 44.
  - **The trick.** Its cards keep the shape. Where the centre is too short for three whole rows, draw the trick as a cross: West and East level with the gap between North and South. No card may cover another's words.
  - **The words.** The rank and suit go at the top, the bower word after them, and "Led" and "Wins" at the foot, inside the border.
  - **Comments.** Update the comment on `.hand` and any other comment whose figures change.

- [ ] **Step 4: Run the tests and watch them pass**, then the rest.

  Run: `npm run build && npx playwright test --project folder e2e/layout.spec.ts`. Expected: PASS.

  Run: `npx playwright test --project folder --project root --project updates`, `npm run check` and `npm run lint:css`. Expected: all pass.

  Then break the shape by hand (remove the `aspect-ratio`) and confirm that the new check fails. Put it back.

- [ ] **Step 5: Look at it.**
  - With a throwaway Playwright script outside the repository, take screenshots at 320 by 450, 390 by 844 and 844 by 340: the held finished trick, and the hand while South must follow (`southMustFollow`).
  - Judge them yourself: the cards look like playing cards, and every word is whole and readable.
  - Name the screenshots in the report.

- [ ] **Step 6: Write the spec line.** In 6.6, after the sentence on cards drawn in code, add:

  > *The owner's decision, 2026-12-08: every card, in the hand and in the trick, has the proportions of a poker-size playing card, 5 wide to 7 high, and every word on it — rank, suit, bower word, "led", "wins", the mark of a card from North — lies wholly on the card. Details: `2026-12-08-card-shape-design.md`.*

- [ ] **Step 7: Commit.**

  `git commit -m "Give every card the shape of a real playing card, with its words on it"`

---

### Task 3: The deal in a real browser, and the papers

**Files:**
- Create: `e2e/deal.spec.ts`
- Modify: any existing `e2e/*.spec.ts` that a deal shown at Normal now breaks (see Step 4), `docs/superpowers/specs/2026-12-07-pepper-web-app-design.md`, `docs/phone-checklist.md`

**Interfaces:**
- Consumes (from Task 2): the test ids `deal-layer`, `data-flight` and `data-dealing`.

- [ ] **Step 1: Write `e2e/deal.spec.ts`**, in the `folder` project.
  - Open Home at Normal speed with `page.goto('./')`, and start a new game from Home.
  - To hold a deal still, use Playwright's clock: `page.clock.install()` before `goto`, then `page.clock.pauseAt(...)` once `deal-layer` shows. `page.clock.runFor(1500)` ends it.
  - CSS animations run on real time and finish by themselves, which is the state to check.

  Tests:

  ```ts
  test('a new game at Normal shows the deal, then the bidding goes on (6.3 step 1)', ...);
  // deal-layer visible with 24 [data-flight]; then gone; then a call appears at West's seat or the bid panel shows
  test('the deal fits at every size (6.2, 11.1 item 8)', ...);
  // with the deal held: for each of the 7 SIZES: expectNoScroll, expectNoOverlap, expectTapTargets, expectCardsWhole (Task 2b)
  test('a tap on the table ends the deal at once, and the hand is the ordinary hand (6.3 step 1)', ...);
  // held deal → click the centre → deal-layer gone, no [data-dealing], six hand cards visible and face up
  test('the menu stays usable during the deal, and closing it does not bring the deal back (6.5)', ...);
  test('with reduced motion, no deal is shown (6.5)', ...);   // page.emulateMedia({ reducedMotion: 'reduce' })
  test('on Fast, no deal is shown (6.5)', ...);
  // set Fast in Settings before starting, or seed pepper:prefs with speed "fast" through addInitScript
  test('a saved game opened at Normal shows no deal (6.5)', ...);   // openWith(page, firstToSpeak(), '') then carry on
  ```

  Move `SIZES` from `layout.spec.ts` into `e2e/layout.ts`, exported, and import it in both specs: a spec file must never import another spec file.

- [ ] **Step 2: Run them and watch them pass**, after a fresh build.

  Run: `npm run build && npx playwright test --project folder e2e/deal.spec.ts`. Expected: PASS.

  Then break the layer's `pointer-events: none` by hand and confirm the tap-target test fails. Put it back.

- [ ] **Step 3: Run every browser test.**

  Run: `npx playwright test --project folder --project root --project updates`. Expected: all pass (85 before this plan, plus the new ones).

- [ ] **Step 4: Fix only what a deal shown at Normal breaks.**
  - A test that opens at Normal (`./` with no `pace=off`), starts or deals a hand, and then times or counts something may now meet a deal. Give it `?pace=off` when the deal is not what it tests. Otherwise make it wait for `deal-layer` to go.
  - List every test changed, and why, in the report.
  - Do not weaken an assertion.

- [ ] **Step 5: Write the papers.**
  - In the main spec, 6.3 step 1, after "Cards arrive; the dealer is marked.", add:

    > *The owner's decision, 2026-12-08: at Normal and Relaxed speed the pack is shuffled at the dealer and the cards are dealt round the table, one at a time, clockwise from the dealer's left, the human's turning over together once all six are in; a tap skips it. On Fast, under reduced motion, and for a game opened from storage, the cards simply appear. Details: `2026-12-08-deal-animation-design.md`.*

  - In 6.5, add: "A new hand's deal is shown for about 1.5 seconds at Normal and 2 at Relaxed, and not at all on Fast."
  - In 8.2, the "Controller delays" sentence becomes: "the short wait before each computer action (6.5), and the showing of a new hand's deal (6.3 step 1)."
  - In `docs/phone-checklist.md`, add "Also check" item 11:

    > 11. At normal speed, a new hand opens with a short shuffle at the dealer and the cards dealt round the table, and a tap on the table skips it. On Fast, or with reduce motion turned on in the phone's settings, the cards simply appear.

  - Leave the eight steps alone: `scripts/docs.test.ts` pins them word for word.

- [ ] **Step 6: Run the checks and commit.**

  Run: `npm run check`. Expected: pass.

  `git commit -m "Test the deal in a real browser, and record it in the design and the phone checklist"`

---

### Task 4: Release 0.2.0

**Files:**
- Modify: `package.json`, `package-lock.json`

- [ ] **Step 1: Set the version.**

  Run: `npm version 0.2.0 --no-git-tag-version`. Expected: both files say `0.2.0`.

- [ ] **Step 2: Run every check.**

  Run: `npm run check && node scripts/check-report.ts && npm run build && npx playwright test --project folder --project root --project updates`. Expected: all pass.

- [ ] **Step 3: Commit.**

  `git add package.json package-lock.json && git commit -m "Release 0.2.0"`

- [ ] **Step 4: Stop.** The controller asks the owner before any push.

  After the owner's yes:
  - Push with the audit, as plan 5 Task 8 does: `node scripts/audit-history.ts && git push origin main`.
  - Watch the deploy run.
  - Run `MSYS_NO_PATHCONV=1 LIVE_URL=https://buttontate.github.io/pepper/ npx playwright test --project live`.
  - Ask the owner to check "Also check" item 11 on their phone.
