# Pepper 10: Learn mode — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Learn mode setting that, when on, tips the human at the bidder's four calls (bid, trump, partner or a card, discard) with the rule-of-thumb choice, one line saying why, marks on the counted cards, and a "Why?" sheet that explains the count card by card. Released as 0.4.0.

**Architecture:** A pure module `src/app/learn.ts` computes each tip from the human's `SeatView`, taking its choices from the frozen rule-of-thumb exports and adding a card-by-card count that must total `count2`. `src/app/words.ts` turns tips into words. `Table.tsx` computes the tip for the step on screen and passes it to the panel (ring and line) and the hand (marks); the line is a button that asks `App.tsx` to open a `WhySheet`. Learn mode is a preference beside Speed.

**Tech Stack:** TypeScript, React 19, Vite, Vitest (unit, dom), Playwright, stylelint.

**Spec:** `docs/superpowers/specs/2026-12-08-learn-mode-design.md` (approved by the owner, 2026-12-08), with mockups in `docs/superpowers/specs/2026-12-08-learn-mode/`. It rests on spec 7.3 of `docs/superpowers/specs/2026-12-07-pepper-web-app-design.md` (the hand count, bidding, trump, partner or alone, discard and hand-over rules).

## Global Constraints

- Never change `src/engine` or `src/bots`, including both `testkit.ts` files. `node scripts/check-report.ts` must still pass. Importing their exports is allowed: `ruleOfThumb`, `bidForCount`, `ruleDiscard` (`src/bots/ruleOfThumb.ts`), `count2`, `bestTrump` (`src/bots/count.ts`), `maskOf`, `cardsOf` (`src/bots/bits.ts`).
- No new dependency, no network request.
- With Learn mode off, every screen is exactly as today. Every existing test passes unchanged, except `src/ui/testkit.tsx`'s fake controller, which gains `setLearn`.
- Every existing function in `src/app/words.ts` returns exactly what it returns today. New words sit beside them, and all new words live there.
- A tip's choice is always the rule-of-thumb player's choice in the human's seat, and the numbers it shows always add up to it. A tip reads only the human's `SeatView`.
- Learn mode never acts: it adds no call, and no existing key changes its accessible name.
- Colours come from the tokens on `:root` in `src/ui/shell.css`; no literal colour outside the card faces. No new motion.
- Every tap target is at least 44 by 44 and uncovered. Nothing scrolls, overlaps or leaves a card at the seven sizes of `e2e/layout.ts`, in Learn mode too, nor at 320 by 450 in the wide font (`WIDE_FONT` in `e2e/layout.spec.ts`).
- Counts are kept in halves (integers, 2 = one trick), as `count2` keeps them, and turned into "3½" only in words.
- Test titles name the rule they pin: "Learn mode" plus the design's section (for example "(Learn mode 5.2)"), or a main-spec section.
- **Before every commit:** run `npm run format`; make sure `npm run check` and `npm run lint:css` pass; check that `git var GIT_AUTHOR_IDENT` is `buttontate`. Never change the git configuration and never pass `--author`.
- Every commit message ends with the project's co-author line. Never push.
- No committed file holds an email address, a path on a machine, or a GitHub account name other than `buttontate`.

## Review Focus

1. **The tightest bid panel on the smallest screens.** The first call with the lowest bid at 1 (eight keys) plus the Learn line must fit at 320×450, 667×330 and 844×340, and in the wide font at 320×450. Task 4 pins this.
2. **Counts with a deduction, a negative count, and no trump under both lead settings.** The marks, the line and the sheet must agree with `count2`. Task 2 pins this exhaustively; Tasks 3 and 5 pin the words for a deduction.
3. **A game saved partway through a declaration** (the engine already at `partner` or `discard`) and opened with Learn mode on. The tip for that step must show, using the engine's trump. Task 4 pins this.
4. **Learn mode switched on or off while a panel shows.** The tip appears or goes at once. Task 4 pins this.
5. **Going Back in the declaration.** From partner to trump, the trump tip returns. A different drafted trump changes the discard tip. Task 4 pins this.

---

### Task 1: The Learn mode preference

**Files:**

- Modify: `src/app/storage.ts`, `src/app/controller.ts`, `src/app/words.ts`, `src/ui/Sheets.tsx`, `src/ui/testkit.tsx`.
- Test: `src/app/storage.test.ts`, `src/app/controller.test.ts`, `src/ui/Sheets.test.tsx`.

**Interfaces:**

- Produces:
  - `Prefs` gains `learn: boolean`. `DEFAULT_PREFS.learn` is `false`.
  - `Controller` gains `setLearn(learn: boolean): void`, which works like `setSpeed`: it updates `prefs`, saves (setting `cannotSave` if the device refuses), and notifies.
  - `SETTING_LABELS` gains `learn: 'Learn mode'` and `learns: { off: 'Off', on: 'On' }`.

- [ ] **Step 1: Write the failing tests.**
  - storage:
    - Preferences saved without `learn` (today's shape, `{ v: 1, settings, speed }`) load with `learn: false` and with their `settings` and `speed` kept.
    - A `learn` that is not a boolean loads as `false`, with the rest kept.
    - `savePrefs` then `loadPrefs` round-trips `learn: true`.
  - controller: `setLearn(true)` makes `getSnapshot().prefs.learn` true and saves preferences that load with `learn: true`.
  - Sheets: Settings shows a "Learn mode" group after "Game speed", with "Off" and "On", and "Off" pressed by default. Pressing "On" calls `setLearn(true)`. With `prefs.learn` true, "On" is pressed.
- [ ] **Step 2:** Run `npx vitest run src/app/storage.test.ts src/app/controller.test.ts src/ui/Sheets.test.tsx`; expect the new tests to fail.
- [ ] **Step 3:** Implement:
  - `loadPrefs` still rejects a bad `settings` or `speed` as today, but reads `learn` as `p.learn === true`.
  - `savePrefs` writes `learn`.
  - In `SettingsSheet`, add `Choices<'off' | 'on'>` after Speed, with `note={false}`.
  - The fake controller records `setLearn`.
- [ ] **Step 4:** Run `npm run check`; expect it to pass.
- [ ] **Step 5:** Commit: "Add the Learn mode setting".

### Task 2: The count and the tips (`src/app/learn.ts`)

**Files:**

- Create: `src/app/learn.ts`, `src/app/learn.test.ts`, `src/app/learn.slow.test.ts`.

**Interfaces:**

- Consumes: the frozen exports listed in Global Constraints, and `viewFor`, `run`, `bid`, `pass`, `trump`, `partner` and `gameFromDeal` for tests.
- Produces (all exported from `src/app/learn.ts`):

```ts
/** Why a card counts, in the words of spec 7.3. */
export type Reason =
  | 'right' //            the right bower: 1
  | 'run' //              next in an unbroken run of trumps from the right bower: 1
  | 'left3' //            the left bower, out of the run, with three or more trumps: 1
  | 'ace3' //             the ace of trump, out of the run, with three or more trumps: 1
  | 'trump' //            any other trump: ½
  | 'aceShort' //         an ace outside trump, its suit at most two cards in the hand: 1
  | 'aceLong' //          an ace outside trump, its suit three or more: ½
  | 'kingWithAce' //      a king outside trump, with that suit's ace: ½
  | 'ntAce' //            at no trump, an ace: 1
  | 'ntKingWithAce' //    at no trump when the bidder leads, a king with its suit's ace: 1
  | 'ntKing' //           at no trump when the bidder leads, a king with another card of its suit: ½
  | 'ntQueen' //          at no trump when the bidder leads, a queen with its suit's ace and king: ½
  | 'none'; //            counts nothing
export interface CountLine { card: Card; reason: Reason; halves: number } // halves: 0, 1 or 2
export interface Count {
  trump: Trump;
  lines: CountLine[]; //  every card of the hand, in the order given
  short: number; //       trumps short of three (0 at no trump); each takes off one half
  alone: number; //       halves: the lines' sum minus `short`; always equals count2(maskOf(hand), trump, leads)
}
export function countHand(hand: Card[], trump: Trump, bidderLeadsNoTrump: boolean): Count;

export interface BidTip {
  step: 'bid';
  call: Call; //            'pass' or a Bid: exactly ruleOfThumb(view)'s call
  best: Count; //           the best trump's count (bestTrump's choice)
  all: Count[]; //          the five counts, spades, hearts, diamonds, clubs, no trump
  total: number; //         halves with partner: best.alone + 2
  why: 'bid' | 'little' | 'big' | 'belowLowest' | 'doesNotBeat' | 'forced';
  want: Bid | null; //      what the count asks for before the bid to beat: bidForCount's `want`
  toBeat: { bid: Bid; by: Seat } | null;
  lowest: 1 | 3;
}
export interface TrumpTip { step: 'trump'; trump: Trump; best: Count; all: Count[] }
export interface PartnerTip { step: 'partner'; mode: 'together' | 'card'; bid: Bid }
export interface DiscardTip { step: 'discard'; card: Card; trump: Trump; why: 'shortSuit' | 'lowestTrump'; suitLength: number }
export type Tip = BidTip | TrumpTip | PartnerTip | DiscardTip;

/** Non-null only on the human's turn to call (phase 'bidding', toAct === seat). */
export function bidTip(view: SeatView): BidTip | null;
/** Non-null only when the human is the bidder and the engine is at phase 'trump'. */
export function trumpTip(view: SeatView): TrumpTip | null;
/** Non-null when the human is the bidder, the engine is at 'trump' or 'partner', and the bid is not big pepper. Mode: 'card' on 5 or little pepper, else 'together'. */
export function partnerTip(view: SeatView): PartnerTip | null;
/** The rule-of-thumb discard for `trump` (the drafted trump, or the engine's), from the human's hand. Non-null when the human is the bidder in a declaration phase. */
export function discardTip(view: SeatView, trump: Trump): DiscardTip | null;
```

`want` follows `bidForCount`'s rule: 7 when `best.alone >= 12`; else 6 when `best.alone + 2 >= 12`; else `floor(total / 2)` when that is at least `lowest`; else null. `forced` is true when the human is the dealer and no bid stands (`view.bid === null`). Then `why` is:
- `forced` or `belowLowest` (by `forced`) when `want` is null;
- `doesNotBeat` when `want` is at or below the bid to beat;
- otherwise `big` for 7, `little` for 6, `bid` for the rest.

`call` is `bidForCount(best.alone, view.bid, lowest, forced)`, and so agrees with `why`. `toBeat` is the standing bid and the seat that made it (`view.bid`, `view.bidder`).

- [ ] **Step 1: Write the failing tests** in `learn.test.ts`:
  - `countHand` on `JH AH 10H AC 9S 10D` with hearts:
    - lines `JH right 2`, `AH ace3 2`, `10H trump 1`, `AC aceShort 2`, `9S none 0`, `10D none 0`;
    - `short` 0 and `alone` 7.
  - `countHand` on `JS AS AH AD 9C 10H` with clubs (the jack of spades is the left bower, but with only two trumps it is just a trump):
    - lines `JS trump 1`, `AS aceShort 2`, `AH aceShort 2`, `AD aceShort 2`, `9C trump 1`, `10H none 0`;
    - `short` 1 and `alone` 7.
  - `countHand` on `9S 10S 9H 10H 9D 10D` with clubs: every line `none 0`, `short` 3, `alone` −3. At no trump with the bidder leading, `AS KS QS` counts `ntAce 2`, `ntKingWithAce 2`, `ntQueen 1`.

  For a test hand that is not in an existing deal, deal South that hand and the other 18 cards to the others in any order, with `gameFromDeal`.
  - `bidTip`:
    - on deal A with South first to speak (`firstToSpeak()`): `call` 6, `why` `little`, `best.trump` 0, `best.alone` 10, `total` 12.
    - on the mockup deal (South `JH AH 10H AC 9S 10D`, West `10S JS QS KS AS 9H`, North `QH KH 9D JD QD KD`, East `AD 9C 10C JC QC KC`, dealer 3): `call` 4, `why` `bid`, `best.trump` 1, `total` 9.
    - on a hand of nines and tens (`9S 10S 9H 10H 9D 10D`): first to speak gives `pass` and `belowLowest`; as forced dealer it gives `3` and `forced`.
    - the mockup deal with South dealing (dealer 0), after West bids 4 and North and East pass: `pass`, `doesNotBeat`, `want` 4, `toBeat` `{ bid: 4, by: 1 }`.
  - `trumpTip` after the mockup hand bids 4 and the others pass: trump 1.
  - `partnerTip`: on bids of 3 and 4, `together`; on 5 and 6, `card`; null on big pepper.
  - `discardTip`:
    - on `JS AS AH AD 9C 10H` with clubs: `10H`, `shortSuit`, `suitLength` 2.
    - on a hand of only trumps and aces: `lowestTrump`.
  - `bidTip` and `trumpTip` are null when it is not the human's turn.
- [ ] **Step 2: Write the agreement tests** in `learn.slow.test.ts`:
  - For every 6-card hand from the 24 cards, sampled (at least 20,000 seeded random hands; or all of them if it runs in under a minute), every trump, and both lead settings: `countHand(...).alone === count2(maskOf(hand), trump, leads)`, and each line's `halves` is 0, 1 or 2.
  - For at least 2,000 seeded random deals at each step, the tip agrees with the rule of thumb:
    - `bidTip(view).call` equals `ruleOfThumb(view)`'s call;
    - `trumpTip(view).trump` equals `ruleOfThumb(view)`'s trump;
    - building the state with that trump declared through the engine, `ruleOfThumb` gives `partnerTip`'s mode;
    - with partner `card` also applied, `ruleOfThumb` gives `discardTip(view, trump)`'s card.

  Deal with `gameFromDeal`, and make the human the bidder by bidding for seat 0 and passing the others.
- [ ] **Step 3:** Run `npx vitest run src/app/learn.test.ts` and `npx vitest run --project slow src/app/learn.slow.test.ts`; expect them to fail.
- [ ] **Step 4:** Implement `learn.ts`.
  - `countHand` follows spec 7.3 and mirrors `count2` (read `src/bots/count.ts`): the run order is right bower, left bower, A, K, Q, 10, 9 of trump, and a left bower belongs to trump, not its own suit, when counting suit lengths.
  - The choices come from `ruleOfThumb(view)` (bid, trump), `view.bid` (partner, as in `ruleOfThumbAmong`) and `ruleDiscard(maskOf(view.hand), trump)` (discard).
  - `leads` is `view.settings.noTrumpLead === 'bidder'`.
- [ ] **Step 5:** Run both test files; expect them to pass. Then run `npm run check`.
- [ ] **Step 6:** Commit: "Count a hand card by card for Learn mode".

### Task 3: The words of the tips

**Files:**

- Modify: `src/app/words.ts`. Test: `src/app/words.learn.test.ts` (create).

**Interfaces:**

- Consumes: Task 2's types.
- Produces:
  - `halvesText(halves: number): string`. Examples: 7 gives "3½", 1 gives "½", 0 gives "0", 8 gives "4", −1 gives "−½" (U+2212), −3 gives "−1½".
  - `markText(halves: 1 | 2): string`: "½" or "1".
  - `learnLine(tip: Tip): string`, the panel line.
  - `LEARN = { label: 'Learn', why: 'Why?', discardMark: 'Out' }`.
- A trump in these words is `SUIT_SYMBOLS[t]` for a suit, or "no trump"; the line opens "With ♥︎ trump" or "At no trump".

- [ ] **Step 1: Write the failing tests:** exact strings for these cases (the symbols are the `SUIT_SYMBOLS` characters, variation selector included):
  - **bid** (mockup hand): "With ♥︎ trump: 3½ + 1 for partner = 4½. Bid 4."
  - **deduction** (`JS AS AH AD 9C 10H` first to speak): "With ♣︎ trump: 4 − ½ short of trumps + 1 for partner = 4½. Bid 4."
  - **little** (deal A): "With ♠︎ trump: 5 + 1 for partner = 6. Little pepper."
  - **big** (a hand whose cards alone count 6, e.g. `JS JC AS KS QS 10S`): "With ♠︎ trump, your cards alone count 6. Big pepper."
  - **belowLowest** (nines and tens): "With ♠︎ trump: 1 − ½ short of trumps + 1 for partner = 1½. Below 3: pass."
  - **forced** (nines and tens, dealer): "With ♠︎ trump: 1 − ½ short of trumps + 1 for partner = 1½. You must bid: 3, the lowest."
  - **doesNotBeat** (mockup hand under West's 4): "With ♥︎ trump: 3½ + 1 for partner = 4½. 4 does not beat West's 4: pass."
  - **trump** (mockup hand): "♥︎ counts the most: 3½."
  - **together** (a bid of 4): "On a bid of 4, bring partner along: their six cards are the +1 in your count."
  - **card**: on 5, "On a bid of 5, take a card: you need almost every trick."; on little pepper, "On little pepper, take a card: you need almost every trick."
  - **discard**:
    - shortSuit: "Discard 10♥︎: the lowest card that isn't a trump or an ace, from the shortest suit that has one."
    - lowestTrump: "Discard 9♣︎: every card is a trump or an ace, so the lowest trump."

  At no trump, the bid line opens "At no trump:" and the trump line reads "No trump counts the most: 3."
- [ ] **Step 2:** Run `npx vitest run src/app/words.learn.test.ts`; expect it to fail.
- [ ] **Step 3:** Implement the words with the existing helpers (`bidName`, `seatName`, `cardShort`, `SUIT_SYMBOLS`). The deduction part is `${cards} − ${short} short of trumps`, where `cards` is the lines' sum.
- [ ] **Step 4:** Run the test and `npm run check`; expect them to pass.
- [ ] **Step 5:** Commit: "Word the Learn mode tips".

### Task 4: The tips on the table

**Files:**

- Modify: `src/ui/Table.tsx`, `src/ui/Panels.tsx`, `src/ui/Card.tsx`, `src/ui/table.css`, `e2e/helpers.ts`, `e2e/layout.ts`, `e2e/layout.spec.ts`.
- Test: `src/ui/Learn.test.tsx` (create), plus the e2e files above.

**Interfaces:**

- Consumes:
  - `snap.prefs.learn` (Task 1);
  - `bidTip`, `trumpTip`, `partnerTip`, `discardTip` and `Tip` (Task 2);
  - `learnLine`, `markText` and `LEARN` (Task 3).
- Produces:
  - `TableProps` gains `onWhy(tip: Tip): void`. Task 5's `App` passes it; until then, `App` passes a no-op.
  - `BidPanel` and `DeclarePanel` gain an optional `learn?: { tip: Tip; onWhy(): void }`.
  - `Hand` gains an optional `marks?: ReadonlyMap<Card, string>`.
  - The panel line is `<button type="button" className="learn-line" data-testid="learn-line">`, with a `.learn-label` ("Learn"), the line's text, and a `.learn-why` ("Why?"), all in its accessible name. It is a tap target of at least 44 by 44, as wide as the panel's text, and sits above the keys.
  - A ringed key carries `data-learn="pick"`; a marked card holds `<span className="learn-mark" aria-hidden="true">`.

- [ ] **Step 1: Write the failing dom tests** in `Learn.test.tsx` (with `renderTable` and `prefs: { ...DEFAULT_PREFS, learn: true }`):
  - **Bid step:**
    - on the mockup deal, the line reads the bid words plus "Why?";
    - key "4" has `data-learn="pick"`, and no other key has it;
    - `AH`, `JH` and `AC` show the mark "1" and `10H` shows "½"; `9S` and `10D` have none.
  - **Trump step** (the mockup hand bid 4, the others passed): Hearts is ringed, and the marks stay.
  - **Partner step** (tap Hearts): "Bring partner along" is ringed, and there are no marks.
  - **Discard step** (bid 5; tap Hearts, then Take a card): the card the tip names has the mark "Out"; the line is the discard line.
  - **Back:** from partner, Back returns to the trump tip. A draft of Clubs instead of Hearts gives the discard tip for clubs.
  - **Saved partway through a declaration:** with the engine at `partner` (trump applied) or at `discard` (partner `card` applied), the panel shows that step's tip, using `view.trump`.
  - **Switching:**
    - with Learn mode off: no `learn-line`, no `data-learn` and no `.learn-mark` at any step;
    - `fake.set({ prefs: { ...prefs, learn: true } })` shows the tip at once, and setting it back to false removes it.
  - **Why:** a tap on the line calls `onWhy` with the tip. Through `App` this is checked in Task 5; here, render `Table` directly or check that the line is a button.
  - **No tip:**
    - on big pepper's partner step;
    - on the pepper confirmation;
    - on the opinion and the decision;
    - when a computer player is the bidder.
- [ ] **Step 2: Write the failing browser tests:**
  - `e2e/helpers.ts`: `openWith(page, game, query = '?pace=off', options: { learn?: boolean } = {})`. With `learn` true, the same first-load init script also sets `pepper:prefs` to `{ v: 1, settings: { lowestBid: 3, noTrumpLead: 'left' }, speed: 'normal', learn: true }`. A saved game keeps its own rules.
  - `e2e/layout.ts`:
    - `expectCardsWhole`'s list of words that must stay inside a card gains `.learn-mark`;
    - `expectHandFaces` checks that a `.learn-mark` is below the suit, as it checks the mark from North.
  - `e2e/layout.spec.ts`, a `LEARN` list run through the same five assertions at the seven sizes, with Learn mode on:
    - the first call with the lowest bid at 1 (`allEight`);
    - a bid to beat (`run(gameFromDeal({ hands: DEAL_A, dealer: 2 }), bid(3, 4))`);
    - the forced dealer (`forcedDealer`);
    - the trump step (`southMustDeclare(4)`);
    - the partner step (tap Spades);
    - the discard step (`southMustDeclare(5)`, tap Spades, then Take a card).
  - Each of these, also at 320 by 450 in `WIDE_FONT`.
- [ ] **Step 3:** Run `npx vitest run src/ui/Learn.test.tsx` and confirm it fails. Then build (`npm run build`) and run `npx playwright test e2e/layout.spec.ts --project folder -g "Learn mode"`, and confirm that fails too.
- [ ] **Step 4:** Implement:
  - **`Table`:**
    - computes the tip only when `snap.prefs.learn` is true and no deal or tap-to-carry-on shows;
    - bidding uses `bidTip`, and declaring uses the draft's step: `trumpTip`, `partnerTip`, or `discardTip(view, draft.trump ?? view.trump)`;
    - passes the tip with `onWhy={() => onWhy(tip)}`;
    - builds the marks:
      - at the bid and trump steps, each of the tip count's lines with `halves > 0`, as `markText`;
      - at the discard step, the tip's card, as `LEARN.discardMark`.
  - **Panels:** render the line above the first `.panel-row`, and set `data-learn="pick"` on the matching key: the call, the trump, or the mode.
  - **`Hand`:** renders the mark after the face.
  - **CSS** in `table.css`, with tokens only:
    - the line: label chip in `--number`, text in `--text`, "Why?" in `--us`;
    - `[data-learn='pick']`: a 2px dashed `--focus` outline with a 2px offset, which `:focus-visible`'s solid 3px ring replaces;
    - `.learn-mark`: a small `--number` pill with white (`--on-colour`) text, at the card's foot, below the suit, like `.from-north`.
  - **Fitting it in:** make the line and the panel fit the tightest states, using the existing short-screen media queries. A shorter wording is allowed only through Task 3's words, adding a short form beside `learnLine` if needed, with its own test.
- [ ] **Step 5:** Run the dom tests, `npm run check`, `npm run lint:css`, then `npm run build` and the whole browser suite (`npx playwright test --project folder --project root --project updates`); expect all to pass.
- [ ] **Step 6:** Commit: "Show the Learn mode tips on the table".

### Task 5: The "Why?" sheets

**Files:**

- Create: `src/ui/WhySheet.tsx`, `src/ui/WhySheet.test.tsx`.
- Modify: `src/ui/App.tsx`, `src/app/words.ts`, `src/app/words.learn.test.ts`, `src/ui/shell.css` (only if the sheet needs a style), `e2e/a11y.spec.ts`.

**Interfaces:**

- Consumes: `Tip` and its parts (Task 2), the Task 3 words, `Sheet` from `Sheets.tsx`, and Table's `onWhy` (Task 4).
- Produces:
  - `WhySheet({ tip, onClose }: { tip: Tip; onClose(): void })`.
  - `App` keeps `why: Tip | null` next to `panel`. Opening it counts as an open panel, which pauses the game, takes the back gesture, and covers the table.
  - New words:
    - `reasonText(line: CountLine, hand: Card[], trump: Trump): string`;
    - `countSum(tip: BidTip | TrumpTip): string`;
    - `WHY` (titles, headings and fixed paragraphs).

- [ ] **Step 1: Write the failing tests:**
  - **words:**
    - `countSum` on the mockup bid tip is "J♥︎ 1 · A♥︎ 1 · 10♥︎ ½ · A♣︎ 1 · partner 1 = 4½ → bid 4";
    - with a deduction it includes "short −½" before "partner";
    - on a pass it ends "→ pass".
    - `reasonText` gives one sentence for each `Reason`, with these exact strings:
      - right: "Right bower, the top trump"
      - run: "Next in a run of trumps from the right bower"
      - left3: "Left bower, with three or more trumps"
      - ace3: "Ace of trump, with three or more trumps"
      - trump: "Another trump"
      - aceShort: "An ace, your only club" or "An ace, with one other club", by suit length
      - aceLong: "An ace, in a suit of three or more"
      - kingWithAce: "A king, with its ace"
      - ntAce: "An ace"
      - ntKingWithAce: "A king, with its ace"
      - ntKing: "A king, with another card of its suit"
      - ntQueen: "A queen, with its ace and king"
      - none: "Too low to take a trick"
  - **sheet** (dom):
    - **Bid or trump tip:** the title is "How your hand counts". The sheet shows:
      - the sum line;
      - the heading "Each card, with ♥︎ as trump";
      - a table row for each counting card (reason and value), one row grouping the cards that count nothing, a "Short of three trumps" row only when `short > 0`, "Partner along +1", and "Your count 4½";
      - the heading "Why this trump", with all five totals with partner ("♠︎ 2 · ♥︎ 4½ · ♦︎ 3½ · ♣︎ 1 · no trump 3");
      - the heading "From count to bid", with the case's sentence;
      - the rule-of-thumb note: "A rule of thumb. The computer players think each hand through more carefully, so now and then they bid differently."
    - **Partner tip:** the title is "Partner or a card?". It has:
      - the sections "Bring partner along: a bid of 1 to 4", "Take a card: a bid of 5, or little pepper" and "Big pepper";
      - the line "In the computer players' test games, a bid of 5 was made 76 times in 100 with a card, and 69 with partner along."
    - **Discard tip:** the title is "Which card to discard". It covers:
      - the rule;
      - the suit and its length;
      - "Then your partner hands you their highest trump, or with no trump their highest card."
  - **App** (dom): with Learn mode on at the bid step, a tap on the learn line opens the dialog named "How your hand counts", and the controller was paused. Close returns to the table with the tip still shown.
  - **a11y** (e2e): add the screens "Learn mode: why this bid", "Learn mode: partner or a card, why" and "Learn mode: the discard, why" to `SCREENS`, opened with `openWith(..., { learn: true })`.
- [ ] **Step 2:** Run the new tests; expect them to fail.
- [ ] **Step 3:** Implement `WhySheet` with the app's `Sheet`, `.sheet-table` and `h3`, and the words in `words.ts`. In `App`: `onWhy={(tip) => setWhy(tip)}`, `open = panel !== null || why !== null`, the back gesture closes `why` first, and `covered` includes it.
- [ ] **Step 4:** Run the dom tests, `npm run check`, then `npm run build` and `npx playwright test e2e/a11y.spec.ts --project folder`; expect them to pass.
- [ ] **Step 5:** Commit: "Explain each Learn mode tip in a sheet".

### Task 6: Release 0.4.0

**Files:**

- Modify: `docs/superpowers/specs/2026-12-07-pepper-web-app-design.md`, `docs/phone-checklist.md`, `package.json`, `package-lock.json`.

- [ ] **Step 1:** In the main spec:
  - the non-goals line "Difficulty levels, hints, undo of a completed action." becomes "Difficulty levels, undo of a completed action. Hints, except Learn mode's tips on the bidder's calls (6.9; the owner, 2026-12-08).";
  - add `### 6.9 Learn mode` after 6.8: two or three sentences that point to `2026-12-08-learn-mode-design.md` for the whole design.
- [ ] **Step 2:** `docs/phone-checklist.md` gains item 13: "Turn Learn mode on in Settings. On your next call the counted cards show their values, one key is ringed, and the line above the keys says why; open each 'Why?' as you bid, name trump, choose partner or a card, and discard."
- [ ] **Step 3:** Run `npm version 0.4.0 --no-git-tag-version` to set version 0.4.0 in `package.json` and `package-lock.json`.
- [ ] **Step 4:** Run `npm run check`, `npm run lint:css`, `node scripts/check-report.ts`, then `npm run build` and the whole browser suite; expect all to pass.
- [ ] **Step 5:** Commit: "Release 0.4.0".
