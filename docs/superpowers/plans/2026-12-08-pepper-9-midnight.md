# Pepper 9: the Midnight look — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the whole app in the Midnight look the owner chose: a navy room, seat tiles in team colours (Us cyan, Them pink), call buttons coloured by kind, a D dealer token, a bid to beat that stands out, a trick tracker, and the same look on Home, every panel, every sheet, the deal and the app icon. Released as 0.3.0.

**Architecture:** Colours become custom properties on `:root` in `src/ui/shell.css`. Pure helpers in `src/app/words.ts` split existing sentences into parts without changing what the existing functions return. Small components (`Chili`, `ScoreSpans`, `Tracker`) render the parts; `Table.tsx`, `Panels.tsx`, `Home.tsx` and `Sheets.tsx` add classes and data attributes; `table.css` and `shell.css` carry the look.

**Tech Stack:** TypeScript, React 19, Vite, Vitest (unit, dom), Playwright, stylelint.

**Spec:** `docs/superpowers/specs/2026-12-08-midnight-look-design.md` (owner chose Midnight and approved the design, 2026-12-08). Its mockups, `docs/superpowers/specs/2026-12-08-midnight-look/midnight.html` and `midnight-checks.html`, hold the CSS for every value; where the design and a mockup differ, the design wins. It amends 6.6 of `docs/superpowers/specs/2026-12-07-pepper-web-app-design.md`.

## Global Constraints

- Never change `src/engine` or `src/bots`, including `src/engine/testkit.ts`. `node scripts/check-report.ts` must still pass.
- No new dependency, no web font, no network request.
- Every existing function in `src/app/words.ts` returns exactly what it returns today, so `words.test.ts` holds unchanged. New helpers sit beside them.
- What is seen and heard stays the same except the design's flagged changes: "dealer" becomes the D token with the word kept as visually hidden text; "North bid 3." shows as a headline but its text content and spoken text stay "North bid 3."; the tracker's "US" and "THEM" are new and `aria-hidden`; Home's chilli and suit row are `aria-hidden`. Capitals come from CSS `text-transform` only, never from the DOM.
- Card faces do not change: white, 5:7, `#c62828` red, dimmed `#cfcfcf` with `#a31515` red, gold trumps `#ffe9a8` and dimmed `#d9c98f`.
- Text is at least 4.5:1 against what it sits on; colour is never the only signal; every tap target is at least 44x44; the table never scrolls at the seven sizes in `e2e/layout.ts`.
- `.card` gains no transition (`e2e/phone.spec.ts` expects exactly 0.12s, and 0s under reduced motion). New movement only inside `@media (prefers-reduced-motion: no-preference)`; nothing loops or pulses.
- Team of a seat: seats 0 and 2 are Us (`--us` #22d3ee), seats 1 and 3 are Them (`--them` #f472b6).
- Test titles name the rule they pin, as the existing tests do: a spec section (6.2, 6.6, 6.7, 11.1 item 8) or "Midnight" for a rule of the new design.
- **Before every commit:** run `npm run format`; make sure `npm run check` and `npm run lint:css` pass; check that `git var GIT_AUTHOR_IDENT` is `buttontate`. Never change the git configuration and never pass `--author`.
- Every commit message ends with the project's co-author line. Never push.
- No committed file holds an email address, a path on a machine, or a GitHub account name other than `buttontate`.

## Review Focus

1. **The heaviest states on the smallest screens.** All eight calls, a pepper to beat, the pepper confirmation, game over's three buttons and the long decide text must fit at 320x450 and 375x550 without scrolling or overlap, under the new `(max-height: 600px)` sizes.
2. **A wide font.** Verdana at 320x450 must squeeze nothing in the strip or the seat tiles; "bid little pepper" in a 52px side tile wraps between words.
3. **A phone on its side.** At 844x340 the 300px side column holds your seat, the trump chip with the tracker, the hand and the prompt.
4. **What a screen reader hears.** "dealer", "North bid 3.", "Us 14 · Them 9", "Trump ♠︎ · tricks: Us 1, Them 1" and every button name read as today.
5. **The keyboard focus ring** shows on every kind of button, paper and coloured, against the room, a tile and the table.

---

### Task 1: The room, buttons, Home and the app icon

**Files:**

- Create: `src/ui/Chili.tsx`, `src/ui/Chili.test.tsx`.
- Modify: `src/ui/shell.css`, `src/pwa/home-notes.css`, `src/ui/Home.tsx`, `src/ui/Home.test.tsx`.
- Modify: `vite.config.ts`, `index.html`, `public/favicon.svg`, `pwa-assets.config.ts`; regenerate `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/maskable-icon-512x512.png`, `public/apple-touch-icon-180x180.png`, `public/favicon.ico`.
- Modify: `e2e/manifest.spec.ts`.

**Interfaces:**

- Produces: `Chili({ n }: { n: 1 | 2 })` in `src/ui/Chili.tsx`: `n` inline SVGs (24x24 viewBox, the paths copied from `midnight.html`, `fill="currentColor"`, `aria-hidden="true"`, `focusable="false"`, no `<title>`) inside one `<span className="chili">`. Sized by CSS (15px in buttons, 20px in the headline, 40px on Home).
- Produces: every token in the design's Tokens table as a custom property on `:root` in `shell.css`; `.btn` (secondary), `.btn.primary`, `.ghost`, `[aria-pressed='true']` and `:focus-visible` as the design's Buttons and Focus bullets say. Later tasks use these names.

- [ ] **Step 1: Write the failing tests.**
  - `Chili.test.tsx`: `render(<Chili n={2} />)` gives two `svg` elements, each `aria-hidden="true"` and `focusable="false"`, and the wrapper has empty `textContent`.
  - `Home.test.tsx`: the heading is still named "Pepper" (`getByRole('heading', { level: 1, name: 'Pepper' })`); it holds one `.chili` svg; a `p.suits` with `aria-hidden="true"` sits after it.
  - `e2e/manifest.spec.ts`: `GREEN = '#0b5d3b'` becomes `ROOM = '#0b1120'` everywhere it is used (theme_color, background_color, the meta theme-color, the body background `rgb(11, 17, 32)`).
- [ ] **Step 2:** Run `npx vitest run --project dom src/ui/Chili.test.tsx src/ui/Home.test.tsx`; expect them to fail.
- [ ] **Step 3:** Write `Chili.tsx`; in `Home.tsx` put `<Chili n={1} />` and `<span>Pepper</span>` (from `LABELS.title`) in the `<h1>`, and `<p className="suits" aria-hidden="true">` with ♠︎ ♥︎ ♦︎ ♣︎ under it (red suits in their own span with the class `red`).
- [ ] **Step 4:** In `shell.css`: the tokens on `:root`; `body`, `.sheet`, `.sheet-head` (tile, `--line` rule, h2 at 800), `.btn` as secondary (`--raised`, 1px `--line-strong`, `--text`, radius 12), `.btn.primary` (paper, ink, 700), `.ghost`, the pressed setting, the focus ring (`--focus`), and Home (the title with its 40px `--big` chilli at 2.8rem 800, the suit row in `--muted` with reds `#fca5a5`, 52px buttons). No literal colour stays in `shell.css`. `home-notes.css` notes in `--muted`.
- [ ] **Step 5:** PWA colours: `vite.config.ts` renames `GREEN` to `ROOM = '#0b1120'`; the same colour in `index.html`'s `theme-color` meta, the outer rect of `public/favicon.svg` (the card and the mark stay), and `pwa-assets.config.ts` (rename its `GREEN` too). Regenerate the five committed icon files with `npx pwa-assets-generator`, and look at the 512 PNG to check the navy background.
- [ ] **Step 6:** Run `npm run check`, `npm run lint:css`, then `npm run build` and `npx playwright test e2e/manifest.spec.ts --project folder`; expect all to pass.
- [ ] **Step 7:** Commit: "Give the app the Midnight room, buttons, Home and icon".

### Task 2: The words split into parts

**Files:**

- Modify: `src/app/words.ts`, `src/app/words.test.ts`.

**Interfaces:**

- Produces, all exported from `src/app/words.ts`:
  - `type TeamName = 'us' | 'them'` and `teamOf(seat: Seat): TeamName` (seats 0 and 2 are `'us'`).
  - `type NoteKind = 'dealer' | 'passed' | 'bid' | 'alone' | 'sitting-out'` and `seatNoteItems(view: SeatView, seat: Seat): { kind: NoteKind; text: string }[]`. `seatNotes` becomes `seatNoteItems(...).map((n) => n.text)`.
  - `bidToBeat(view: SeatView): { who: string; bid: string; team: TeamName; peppers: 0 | 1 | 2 } | null`: `null` when no bid stands (bidPrompt's "No bid yet.") or for the forced dealer's line; otherwise `who` is the bidder's `seatName`, `bid` is `bidName(view.bid)`, `peppers` is 1 for little pepper, 2 for big, else 0.
  - `trumpKey(trump: Trump): { name: string; symbol: string; red: boolean }`: `{ name: 'No trump', symbol: '', red: false }` at no trump.
  - `scoreParts(scores: [number, number]): [string, string]`, e.g. `['Us 14', 'Them 9']`. `scoreLine` becomes their join with ` ${DOT} `.
  - `trumpLineParts(view: SeatView): { head: string; tricks: [number, number] | null } | null`: `null` when there is no trump; `tricks` is `null` before the first trick. `trumpLine` is rebuilt from it.

- [ ] **Step 1: Write the failing tests** in `words.test.ts`, one `describe('parts for the Midnight look (Midnight)')`:
  - `seatNoteItems`: West dealing with North's bid of 3 and East's pass (`run(gameFromDeal({ hands: DEAL_A, dealer: 1 }), bid(2, 3), pass(3))`) gives West `[{ kind: 'dealer', text: 'dealer' }]`, North `[{ kind: 'bid', text: 'bid 3' }]`, East `[{ kind: 'passed', text: 'passed' }]`; a seat that is alone and one sitting out give `'alone'` and `'sitting-out'`.
  - For every seat of several prepared games (`firstToSpeak`, `southDecides`, `southToLead`, `southSitsOut`), `seatNoteItems(...).map((n) => n.text)` equals `seatNotes(...)`.
  - `bidToBeat`: the game above gives `{ who: 'North', bid: '3', team: 'us', peppers: 0 }` and `` `${who} bid ${bid}.` `` equals `bidPrompt(view)[0]`; a little pepper by East (`run(gameFromDeal({ hands: DEAL_A, dealer: 2 }), bid(3, 6))`) gives `{ who: 'East', bid: 'little pepper', team: 'them', peppers: 1 }`; `firstToSpeak()` and `forcedDealer()` give `null`.
  - `trumpKey`: for each of the five trumps, `[name, symbol].filter(Boolean).join(' ')` equals `trumpButton(trump)`; hearts and diamonds are red, spades and clubs not.
  - `scoreParts([14, -9])` gives `['Us 14', 'Them −9']` (the minus sign `num` uses), and its join equals `scoreLine`.
  - `trumpLineParts`: `null` with no trump; `{ head: 'Trump ♠︎', tricks: null }` before a trick; `{ head: 'Trump ♠︎', tricks: [1, 1] }` mid-hand; and the existing `trumpLine` outputs are unchanged.
- [ ] **Step 2:** Run `npx vitest run --project unit src/app/words.test.ts`; expect the new tests to fail.
- [ ] **Step 3:** Write the helpers and rebuild `seatNotes`, `scoreLine` and `trumpLine` on them.
- [ ] **Step 4:** Run `npm run check`; expect it to pass, the existing tests unchanged.
- [ ] **Step 5:** Commit: "Split the table's words into parts for the Midnight look".

### Task 3: The table

**Files:**

- Create: `src/ui/ScoreSpans.tsx`.
- Modify: `src/ui/Table.tsx`, `src/ui/table.css`, `src/ui/Table.test.tsx`, `e2e/deal.spec.ts`.

**Interfaces:**

- Consumes: `teamOf`, `seatNoteItems`, `scoreParts`, `trumpLineParts` (Task 2); the tokens (Task 1).
- Produces: `ScoreSpans({ scores }: { scores: [number, number] })`: `<span className="score-us">Us 14</span><span className="score-dot"> · </span><span className="score-them">Them 9</span>`, whose `textContent` equals `scoreLine(scores)`. Tasks 4 and 5 use it.
- Produces: `.seat` with `data-team="us|them"`; each note a `.seat-note` with `data-note`; the dealer note `<span className="dealer-button" aria-hidden="true">D</span><span className="visually-hidden">dealer</span>`; a `Tracker({ tricks })` (in `Table.tsx`) of six `aria-hidden` slots between US and THEM.

- [ ] **Step 1: Write the failing tests** in `Table.test.tsx`, one `describe('the Midnight table (Midnight)')`:
  - the strip button's `textContent` is still "Us 0 · Them 0" followed by its hidden words, with `.score-us` and `.score-them` spans;
  - with West dealing, West's seat has `data-team="them"`, a `.dealer-button` with text "D" and `aria-hidden="true"`, and a `.visually-hidden` "dealer"; North's seat has `data-team="us"` and a `[data-note="bid"]` "bid 3"; East has `[data-note="passed"]`;
  - mid-hand (`midTrick()`), the trump line's `textContent` equals `trumpLine(view)` apart from the tracker, and the tracker is `aria-hidden` with six slots: `view.tricksWon[0]` of them from the left with `data-filled="us"`, `view.tricksWon[1]` from the right with `data-filled="them"`, the rest with no `data-filled`;
  - the menu button is still named "Menu".
- [ ] **Step 2:** Run `npx vitest run --project dom src/ui/Table.test.tsx`; expect the new tests to fail.
- [ ] **Step 3:** Build it in `Table.tsx` and `table.css` as the design's Components say: the strip (score spans, `--muted` "Game to 30", menu icon), seat tiles (team top border, North's minimum width, your own seat in a row, `overflow` visible only on North and your seat), the turn glow and the name pill on `data-turn="true"`, the D token, the bid pill (paper in North and your seat, the small box in the 52px side tiles, "bid little pepper" wrapping between words), passed and alone in `--muted`, card backs in `--back` with a team-coloured edge, the table drawn by `.centre::before`, the trump chip and tracker, `--tw` (56px at `min-height: 700px`, else 44) for the trick, the `--us` ring on playable and selected hand cards (no transition on `.card`), and the deal's pack, flying cards and face-down cover in `--back` (cover edge `--us`). Add the `(max-height: 600px)` compact rules this task's parts need. No literal colour stays in `table.css` outside the card faces.
- [ ] **Step 4:** In `e2e/deal.spec.ts` (about line 91), the cover colour `'rgb(30, 127, 86)'` becomes `'rgb(31, 42, 68)'`.
- [ ] **Step 5:** Run `npm run check` and `npm run lint:css`; then `npm run build` and `npx playwright test e2e/layout.spec.ts e2e/deal.spec.ts e2e/phone.spec.ts e2e/a11y.spec.ts --project folder`; expect all to pass. Fix a layout failure first by tightening the `(max-height: 600px)` rules.
- [ ] **Step 6:** Commit: "Lay the Midnight table: seat tiles, dealer token, trump chip and tracker".

### Task 4: The panels

**Files:**

- Modify: `src/ui/Panels.tsx`, `src/ui/table.css`, `src/ui/Panels.test.tsx`, `src/ui/HandEnd.test.tsx`, `e2e/layout.spec.ts`.

**Interfaces:**

- Consumes: `Chili` (Task 1); `bidToBeat`, `trumpKey`, `teamOf` (Task 2); `ScoreSpans` (Task 3); `.btn`-style classes and tokens (Task 1).
- Produces: `data-call="pass|number|little|big"` and `data-bid` (3 to 7) on the call buttons and the pepper confirm; `data-trump` (0 to 4) on the trump keys, with `.trump-name` and `.trump-suit[data-red]` spans in that DOM order; `data-decide="play|let-go"`; `.ghost` on Back; `.high-bid[data-team]` headline; `.story`, `.result`, `.totals`, `.game-over-line[data-winner]`.

- [ ] **Step 1: Write the failing tests.**
  - `Panels.test.tsx` (one `describe('the Midnight panels (Midnight)')`): with North's bid of 3 standing, the centre's text still contains "North bid 3. Your call. One call each.", the headline has `data-team="us"` and a `.hb-num` "3"; with East's little pepper standing, the headline has `data-team="them"` and one chilli; `firstToSpeak()` and `forcedDealer()` have no `.high-bid`; Pass has `data-call="pass"`, 4 `data-call="number"` and `data-bid="4"`, Little pepper `data-call="little"` with one chilli svg, Big pepper `data-call="big"` with two; the existing `buttons()` text lists still hold; the trump keys read "Spades ♠︎" … "No trump" as today and carry `data-trump`; the decide buttons carry `data-decide`; Back has the class `ghost`.
  - `HandEnd.test.tsx`: the result and game-over totals are `.totals` with `.score-us` and `.score-them` and the same text as today; the game-over line has `data-winner="us"` when Us win.
  - `e2e/layout.spec.ts`: add two states to `STATES`: 'bidding against a little pepper' (`run(gameFromDeal({ hands: DEAL_A, dealer: 2 }), bid(3, 6))`) and 'game over' (`gameWon`).
- [ ] **Step 2:** Run `npx vitest run --project dom src/ui/Panels.test.tsx src/ui/HandEnd.test.tsx`; expect the new tests to fail.
- [ ] **Step 3:** Build the panels as the design's Components say: the bid panel headline (bidder from `bidToBeat`, the rest of `bidPrompt(view).slice(1)`, a visually hidden full stop so the text stays "North bid 3."), the call buttons by kind with chillies (dropped below 360px wide), the pepper confirmation, the trump keys as paper cards in a 2x2 grid with No trump below (symbol first by CSS `order`), the partner step, discard and handover (single act primary, the two equal choices secondary, Back ghost), the decide buttons, the story panel (newest line `--text`, the two before `--muted`), the carry-on panel, the result and game over (scoreboard totals, the winner's colour on the game-over line). Sizes at 390x844 and in `(max-height: 600px)` as the design's Sizes table says.
- [ ] **Step 4:** Run `npm run check`, `npm run lint:css`, `npm run build`, then `npx playwright test e2e/layout.spec.ts e2e/steps.spec.ts e2e/a11y.spec.ts --project folder`; expect all to pass.
- [ ] **Step 5:** Commit: "Colour the calls by kind and give the panels the Midnight look".

### Task 5: The sheets

**Files:**

- Modify: `src/ui/Sheets.tsx`, `src/ui/shell.css`, `src/ui/Sheets.test.tsx`.

**Interfaces:**

- Consumes: `ScoreSpans` (Task 3); `teamOf`-style classes and the tokens (Task 1).
- Produces: the score sheet's table with the class `score-sheet`, its Us and Them heads with `.th-us` and `.th-them`, its total as `<p className="sheet-score"><ScoreSpans scores={view.scores} /></p>`. How to play's scoring table keeps only `sheet-table`.

- [ ] **Step 1: Write the failing test** in `Sheets.test.tsx`: the score sheet's total has the same text as `scoreLine(view.scores)` and holds `.score-us` and `.score-them`; its table has the class `score-sheet`; How to play's table does not.
- [ ] **Step 2:** Run `npx vitest run --project dom src/ui/Sheets.test.tsx`; expect it to fail.
- [ ] **Step 3:** Build it: table heads (0.72rem 700, uppercase by CSS, tracked, `--muted`, over a 2px `--line-strong` rule), rows (8px padding, `--line` rules), the score sheet's result column `--muted`, team-coloured Us and Them heads, figures that do not wrap, the total at 1.5rem 800, h3 headings at 1.05rem 800. Check Menu, Settings, New game, This hand and How to play against the rules (stacks of secondary buttons, "Start a new game" primary).
- [ ] **Step 4:** Run `npm run check`, `npm run lint:css`, `npm run build`, then `npx playwright test e2e/a11y.spec.ts e2e/game.spec.ts --project folder`; expect all to pass.
- [ ] **Step 5:** Commit: "Give the sheets the Midnight look".

### Task 6: Release 0.3.0

**Files:**

- Modify: `docs/superpowers/specs/2026-12-07-pepper-web-app-design.md` (6.6), `docs/phone-checklist.md`, `package.json`, `package-lock.json`.

- [ ] **Step 1:** In 6.6 of the main design, after the card-shape note, add: *The owner's decision, 2026-12-08: the Midnight look, a navy room with seat tiles in team colours, call buttons coloured by kind, a D dealer token and a bid to beat that stands out. Details: `2026-12-08-midnight-look-design.md`.* In `docs/phone-checklist.md`, add a check under "Also check" that the call buttons, the D token and the bid to beat read clearly on a real phone in daylight.
- [ ] **Step 2:** Set the version to 0.3.0 with `npm version 0.3.0 --no-git-tag-version`.
- [ ] **Step 3:** Run, and expect each to pass: `npm run check`; `npm run lint:css`; `npm run test:slow`; `node scripts/check-report.ts`; `npm run build`; `npx playwright test --project folder --project root --project updates`.
- [ ] **Step 4:** Commit: "Release 0.3.0".
