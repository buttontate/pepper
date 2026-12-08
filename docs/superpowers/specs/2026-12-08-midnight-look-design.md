# Pepper: the Midnight look (design)

A restyle of the published app (0.2.3). It changes the look described in section 6 of the main design, `2026-12-07-pepper-web-app-design.md`, and nothing in sections 5 and 7. The owner picked this direction on 2026-12-08.

The mockups are in `2026-12-08-midnight-look/`. They are static HTML, and their CSS is the reference for every value below. Where this document and a mockup differ, this document wins.

- `midnight.html`: open it with `#home`, `#bid`, `#declare`, `#decide`, `#trick`, `#result`, `#gameover` or `#sheet`.
- `midnight-checks.html`: the heaviest states, `#bid8`, `#bidpep`, `#confirm`, `#discard`, `#decide6` and `#sitout`.
- PNGs of every screen at 390x844 (`midnight-home.png`, `midnight-bid.png`, `midnight-declare.png`, `midnight-decide.png`, `midnight-trick.png`, `midnight-result.png`, `midnight-gameover.png`, `midnight-score-sheet.png`), plus bid and trick at 320x450 and 844x340.

## Intent

The owner, 2026-12-08: the game "lacks an experience". There is a lot of green, every button is the same colour, and it is hard to read what is going on. The owner named three things:

1. The bid buttons should have different colours.
2. The dealer should be shown as a poker-style "D" button.
3. The current bid must stand out.

Behind these, the design review found:

- Every call looks the same, so a 14-point big pepper looks as harmless as Pass.
- The facts that matter most are the smallest text on screen: the bid to beat, the dealer and "passed".
- One flat green covers everything.
- Whose turn it is, and which seats are a team, are hard to see.
- The trick is small and the trump line is plain text.

Midnight answers with a flat navy room. Each seat is a tile topped with its team's colour, cyan for Us and pink for Them. Bright colour is kept for what means something: the kind of call, the bid to beat, whose turn it is, and who is winning the hand.

## Goals, non-goals, anti-goals

**Goals.**

- Each kind of call looks different by colour, shape and icon: Pass, a number, little pepper, big pepper.
- The dealer is a D token.
- The bid to beat is the brightest thing at the bidder's seat, and the headline of your bid panel.
- The teams show everywhere: the seats, the score, the trump line and the result.
- Whose turn it is cannot be missed.
- One look on every screen: Home, the table, every panel and sheet, the deal and the app icon.

**Non-goals.**

- No engine or bot change: `src/engine` and `src/bots` are frozen.
- No new game behaviour. In particular there is no "currently winning" mark mid-trick: "Wins" still appears only on a finished trick. Such a mark is a possible follow-up.
- No web fonts.
- Card faces are unchanged: white, 5:7, gold trumps, and the same reds and greys.

**Anti-goals.**

- A table that scrolls on a small phone, or any check in `e2e/layout.ts` failing.
- Text under 4.5:1.
- Colour as the only signal.
- A look that differs between screens.

## Approaches

- **A, Card Room.** The green made rich: lit baize inside a leather and brass rail, with casino chips and plaques for the calls. The trade-off is that it is still mostly green, and green was the owner's first complaint.
- **B, Midnight.** A flat navy room, seat tiles in team colours, and bright colour only where it means something. It is the clearest of the three but the least like a physical table, and it changes the most CSS, about 6 KB.
- **C, Pub Night.** A walnut table, oxblood mats, chalk slates and chunky pressable buttons. It is the warmest, but it has more decoration to keep inside 320x450.

My recommendation was C. The owner chose B (the owner, 2026-12-08). The A and C mockups are not kept.

## The design

### Tokens

Every colour becomes a custom property on `:root` in `src/ui/shell.css`. No literal colour stays in `shell.css` or `table.css`, except the card faces, which keep their literals and their contrast comments. Ratios use the WCAG formula.

| Token | Hex | Used for | Text on it, or as text (ratio) |
| --- | --- | --- | --- |
| `--room` | #0b1120 | body, sheets, page | text 17.2, muted 9.1, us 10.4, them 7.1, focus 12.3 |
| `--tile` | #151e33 | seat tiles, strip buttons, sheet head | text 15.1, muted 8.0, us 9.2, them 6.3, focus 10.8 |
| `--table` | #121a2e | the table under the centre | text 15.8, muted 8.3, us 9.6, them 6.5, focus 11.3 |
| `--raised` | #1e293b | secondary buttons | text 13.4, muted 7.0 |
| `--line` | #27344f | hairlines, empty tracker slots | (not for text) |
| `--line-strong` | #64748b | secondary and ghost borders, Pass ring, table header rule | 3.1 on raised, 3.6 on table, 4.0 on room |
| `--text` | #f1f5f9 | body text | see the rows above |
| `--muted` | #a8b5c9 | quiet words: passed, labels, older story lines | see the rows above |
| `--us` | #22d3ee | Us: seats 0 and 2 | ink on it 10.4 |
| `--them` | #f472b6 | Them: seats 1 and 3 | ink on it 7.1 |
| `--us-glow`, `--them-glow` | rgba(34,211,238,.45), rgba(244,114,182,.45) | the turn glow | (not for text) |
| `--paper` | #f8fafc | primary buttons, bid pill, D token, trump chip and keys, speech | ink 18.0 |
| `--ink` | #0b1120 | text on paper and on team colours | |
| `--card-ink`, `--card-red` | #111111, #c62828 | suit symbols on the paper trump keys | 18.0 and 5.4 on paper |
| `--note-on-paper` | #475569 | notes on the trump keys | 7.2 on paper |
| `--pass` | #334155 | Pass, Let them have it | text 9.5 |
| `--number` | #4f46e5 | bids 3 and 4, Play the hand | white 6.3 |
| `--number-deep` | #3730a3 | bid 5 | white 9.9 |
| `--little` | #f97316 | little pepper | `--little-ink` #1c1917 6.2 |
| `--big` | #dc2626 | big pepper, the chilli on Home | white 4.8 |
| `--back` | #1f2a44 | card backs, the deal's pack and cover | us edge 7.9, them edge 5.4 |
| `--focus` | #facc15 | the focus ring | see room, tile and table |

The red suits in Home's suit row are #fca5a5 (9.9 on room). The card faces keep their ratios: #111 on white 18.9, #c62828 on white 5.6, #111 on #cfcfcf 12.1, #a31515 on #cfcfcf 5.0, #111 on #ffe9a8 15.7, #c62828 on #ffe9a8 4.7, #111 on #d9c98f 11.4, #a31515 on #d9c98f 4.7.

Coloured call buttons are named by their text, so their fills need no 3:1 against the table (WCAG 1.4.11). Empty tracker slots (1.4 on table) are decoration in an `aria-hidden` element.

The type is the existing system sans. Numerals and labels use weights 700 to 800. Small labels ("NORTH BID", table heads, US and THEM) are tracked uppercase by `text-transform` only, never in the DOM. Totals and the score sheet use tabular figures.

### Components and their states

- **Strip.** A 1px `--line` rule under it. The Score and Menu buttons are `--tile` with a 1px `--line` border, radius 10, in `--text`. The score is in spans: "Us 14" in `--us`, " · " in `--muted`, "Them 9" in `--them`. "Game to 30" is `--muted`, weight 600. Menu gets a three-bar icon before the word (designer's call).
- **Seats.** Each seat is a tile: `--tile` fill, a 1px `--line` border with a 3px top border in its team colour, and radius 10. `.seat-0` and `.seat-2` set `--team: var(--us)`, and `.seat-1` and `.seat-3` set `var(--them)`. The name is in `--team`, at 0.8rem (was 0.75). North has a minimum width of 150px. North and your own seat get `overflow: visible`, so that the glow and the D token are not clipped; West and East keep `hidden`. Your own seat lays out in a row at every size, as it does today only on short phones.
- **Turn.** The only signal stays `data-turn="true"`. The tile gets `0 0 0 2px var(--team), 0 0 18px var(--team-glow)`. The name becomes a filled pill in `--team` with ink text and the existing ▸ (10.4 and 7.1). The pill and the ▸ mean it is not colour alone.
- **Dealer token.** The "dealer" note becomes a 22px paper disc with an ink "D" (0.8rem, 800) and a ring of `0 0 0 2px var(--tile), 0 0 0 3px var(--paper)`.
- **Seat notes.** The bid ("bid 3") is a paper pill with ink text: 0.85rem, 800, uppercase, 0.04em tracking. In the 52px West and East columns it is a radius-8 box at 0.68rem, 700, not uppercase, with padding 1px and `overflow-wrap: normal`, so "bid little pepper" wraps between words. "passed" is `--muted` italic. "alone" and "sitting out" are `--muted`.
- **Card backs.** `--back` with a 1px edge in the seat's team colour.
- **Speech bubble.** Paper with ink text and a paper tail. Its shape and sizes are unchanged.
- **The table.** `.centre::before` draws it: `--table` fill, a 1px `--line` border, radius 24, inset 6px 2px (2px on short screens), behind the centre's content (designer's call).
- **Bid panel headline.** On your turn, when a bid stands, the first line becomes a headline. "NORTH BID" is `--muted`, 0.8rem, 700, 0.12em tracking. The bid follows as a number at 2.6rem 800 (1.9rem short) in the bidder's team colour (`data-team`). A pepper to beat shows its chilli or chillies and its words at 1.5rem (`#bidpep`). "No bid yet." and the forced dealer's line get no headline and stay as plain lines (designer's call). "Your call. One call each." follows in `--text`.
- **Call buttons.** Each has `data-call`, radius 12 and no border:
  - Pass: `--pass` fill, `--text`, an inset 1px `--line-strong` ring, at least 76x56 (60x44 short), 1.05rem 700.
  - Numbers: 56x56 square keys (44x44 short), 1.6rem 800 (1.25rem short), white. 3 and 4 are on `--number`, and 5 on `--number-deep`. One family with 5 a shade deeper is a designer's call.
  - Little pepper: `--little` with `--little-ink` and one chilli.
  - Big pepper: `--big` with white and two chillies. Both peppers are `flex: 1 1 0` with a maximum width of 150px and a minimum height of 58 (44 short). The label stays on one line (`nowrap`, `min-width: fit-content`) with the note under it at weight 500 (0.7rem short).
  - Below 360px wide the two pepper keys drop their chillies so they stay on one row; "Little" and "Big" still tell them apart (designer's call).
  - Shape keeps colour from being the only signal: a wide plain Pass, number squares, and wide peppers with one or two chillies.
- **Chilli icon.** An inline 24x24 SVG of three paths with `fill="currentColor"`, `aria-hidden="true"`, `focusable="false"` and no `<title>`. It is 15px in buttons, 20px in the headline and 40px on Home. Copy it from `midnight.html`. No emoji.
- **Pepper confirmation.** The confirm button keeps its pepper's colour and chillies (`choice primary` plus `data-call`, `flex: 0 1 auto`, a minimum height of 48, padding 6px 16px). Its chillies show at every width. Back is a ghost button (`#confirm`).
- **Declare trump.** The four suits are paper keys like little cards, in a 2x2 grid with No trump below (`#declare`). The suit symbol comes first and large: 1.8rem (1.35rem short) in its card colour, `--card-red` for hearts and diamonds and `--card-ink` for spades and clubs. The name (0.95rem 700) sits beside it, and the note below it in `--note-on-paper` (0.7rem 600). The minimum height is 56 (44 short). Giving the suit keys their card colours is a designer's call. The symbol and the name carry the meaning, so colour is not the only signal.
- **Partner step, discard and handover.** The text is `--text`. The step's single act is primary: "Play alone", "Discard …" and "Hand over …". "Bring partner along" and "Take a card" are both secondary, as two equal choices (designer's call). Back is ghost. The card you pick is raised with the `--us` ring (`#discard`).
- **Decide** (`#decide`). The buttons carry `data-decide`. "Play the hand" is white on `--number`, a commitment like a bid. "Let them have it" is `--text` on `--pass` with the inset ring, like Pass (designer's call). The label is 1.05rem 700, with the outcome at 500 under it. North's "Maybe" stays a speech bubble at North.
- **Story panel.** One sentence to a line. The newest is `--text`, and the two before it are `--muted` (designer's call).
- **Carry-on panel.** As today: its lines in `--text` and "Carry on" primary.
- **Trump line and trick tracker** (`#trick`).
  - "Trump ♠︎" (or "No trump") becomes a paper chip with ink text at weight 800.
  - "tricks:" is `--muted`, "Us 1" is `--us` 700 and "Them 1" is `--them` 700. The " · " is hidden, because the chip already sets the two apart.
  - Under them is a tracker of six 22x6 slots (radius 3) between the labels US and THEM (0.7rem 700, `--muted`). It shows when the trick count does today. Our tricks fill from the left in `--us`, theirs from the right in `--them`, and the rest are `--line`. Position, labels and colour together mean it is not colour alone. It is `aria-hidden`, and the sentence carries the count.
- **Trick.** The cards are unchanged. On screens 700px tall or more the trick's cards are 56 wide (44 today), set by one `--tw` variable used by `.card.small` and by the trick's minimum and maximum heights. Below 700px they stay 44 (designer's call). The clubs notice is `--text`.
- **Hand card states.** The faces are unchanged.
  - Playable and selected: as now (raised 8px, a 3px border), plus a 3px `--us` ring as a box-shadow with no transition.
  - Dimmed: unchanged, a grey face, or dimmed gold for a trump.
  - Choosable (discard and handover): unchanged, a pointer only. That way the one card you pick is the one that stands out.
- **Result** (`#result`). The panel gets the class `result`, and its sentences go one to a line. The totals are a scoreboard: "Us 14" in `--us` and "Them 9" in `--them` at 1.6rem 800 with tabular figures (1.25rem short), and the dot in `--muted`. "Next hand" is primary.
- **Game over** (`#gameover`). The line is 1.15rem 800 (1rem short) in the winner's colour (`data-winner`). The totals are as in the result. "New game" is primary; "Score sheet" and "Home" are secondary.
- **Buttons.** Panel and sheet buttons have radius 12 (was 8); the strip's have 10.
  - Primary: paper fill and border, ink, 700.
  - Secondary: `--raised`, a 1px `--line-strong` border, `--text`.
  - Ghost (Back): transparent with the `--line-strong` border (designer's call).
  - Pressed setting (`aria-pressed="true"`): paper, ink, 700 and underlined, so it is not colour alone, as today.
- **Focus.** `:focus-visible` is a 3px solid `--focus` ring with a 2px offset (was #ffd54a). Because of the offset it is drawn on the room, a tile or the table (10.8 to 12.3), even around a paper button.
- **Skip to result.** A secondary `.btn` in the hand's row, as today (`#sitout`).
- **Home** (`#home`).
  - The title "Pepper" has a 40px `--big` chilli before it, at 2.8rem 800.
  - Under it is a quiet suit row, ♠ ♥ ♦ ♣, `aria-hidden`, in `--muted`, with the red suits in #fca5a5 and 0.6em spacing (designer's call).
  - The buttons are 52px high. The primary is New game, or Continue game when there is one, as today. The rest are secondary.
  - The home notes, such as "Ready to play offline", are `--muted`.
- **Sheets** (`#sheet`). This covers the Score sheet, Menu, How to play, Settings, This hand and New game.
  - Every sheet has a `--room` fill. The head is `--tile` with a 1px `--line` rule under it, an h2 at weight 800, and Close as a secondary button.
  - Table heads are 0.72rem 700, uppercase, tracked and `--muted`, over a 2px `--line-strong` rule. Rows have 8px padding and `--line` rules.
  - The score sheet's five columns: the result column is `--muted`, the Us and Them heads are in their team colours, and the figures do not wrap. How to play's scoring table has three columns, so these rules must not touch it.
  - The score sheet's total uses the score spans at 1.5rem 800. The h3 headings are 1.05rem 800.
  - Menu, Settings and New game are stacks of secondary buttons. "Start a new game" stays primary.
- **The deal.**
  - The pack and the cards in the air are `--back` with a 1px `--muted` edge. The pack's edge stripes become `1px 1px 0 var(--room), 2px 2px 0 var(--muted), 3px 3px 0 var(--room), 4px 4px 0 var(--muted)`.
  - The face-down cover on your own cards (`.card[data-dealing='true']::after`) is `--back` with a 1px `--us` edge.
  - The timings and the reduced-motion rule are unchanged.

### Sizes

| | 390x844 (tall) | 320x450 (short, narrow) | 844x340 (on its side) |
| --- | --- | --- | --- |
| Trick cards | 56 wide | 44 | 44 |
| Number keys / Pass | 56x56 / 76x56 | 44x44 / 60x44 | 44x44 / 60x44 |
| Pepper keys | 58 high, with chillies | 44 high, no chillies | 44 high, with chillies |
| Headline number | 2.6rem | 1.9rem | 1.9rem |
| Trump keys | 56 high, suit 1.8rem | 44, suit 1.35rem | 44, suit 1.35rem |
| Totals | 1.6rem | 1.25rem | 1.25rem |
| Seat margins / table inset | 4px / 6px 2px | 2px / 2px | 2px / 2px |

Three new media queries: `(max-height: 600px)` holds the compact sizes, and covers 375x550 too, where the eight-call bid and the game over did not fit at full size; `(max-width: 360px)` drops the pepper keys' chillies; `(min-height: 700px)` sets `--tw: 56px`. The existing queries stay. At 844x340 your seat, the trump line with its tracker, the hand and the prompt share the 300px side column.

### Motion

Motion happens only under `prefers-reduced-motion: no-preference`. The card's rise (120ms) and the deal are unchanged. The following are new and optional (designer's call):

- The turn glow eases from seat to seat (`transition: box-shadow 200ms ease-out` on `.seat`).
- A tracker slot fills over 200ms (`background-color`).
- The headline number scales from 1.15 to 1 over 180ms as the panel appears. A pepper's words grow from 0.85 to 1 instead: they are nearly as wide as the centre, and at 1.15 they ran past it (found by GitHub's Linux runner, after 0.3.0 was merged).

Nothing loops or pulses: a computer player may think for a while, and a pulsing glow would nag. Add no transition to `.card`, because `e2e/phone.spec.ts` expects exactly 0.12s.

### PWA colours

The green #0b5d3b becomes the room colour #0b1120:

- `vite.config.ts`: `GREEN`, renamed `ROOM`, for `theme_color` and `background_color`.
- `index.html`: `<meta name="theme-color">`.
- `public/favicon.svg`: the outer rect's fill. The cream card #fdf6e3 and the dark mark #111827 stay (designer's call).
- `pwa-assets.config.ts`: the maskable and apple backgrounds.
- The body background in `shell.css`.

Then regenerate the committed `public/pwa-192x192.png`, `pwa-512x512.png`, `maskable-icon-512x512.png`, `apple-touch-icon-180x180.png` and `favicon.ico` with `npx pwa-assets-generator`. The white "too old" page in `index.html` stays.

## Markup and wording changes

The flags are **[Wording]** for something seen or heard differently, and **[Markup]** for structure only. `src/app/words.ts` keeps every existing function with the same output, so `words.test.ts` holds. The new helpers sit beside them. Their names are suggestions.

1. **[Wording] The dealer.** `SeatBlock` (`Table.tsx`) renders the dealer note as `<span class="dealer-button" aria-hidden="true">D</span><span class="visually-hidden">dealer</span>`. The word is no longer visible, but it is still spoken.
2. **[Markup] Note kinds.** Seat notes carry `data-note="dealer|passed|bid|alone|sitting-out"`. Add `seatNoteItems(view, seat): { kind, text }[]`, and keep `seatNotes` as its texts.
3. **[Markup] Call buttons.** In `BidPanel` (`Panels.tsx`), the calls get `data-call="pass|number|little|big"`, and the bids get `data-bid` from 3 to 7. The pepper labels gain a new `Chili` component (`src/ui/Chili.tsx`, `n` = 1 or 2) inside a `.call-label` span. The confirm button gets the same `data-call` and chillies.
4. **[Wording] The headline.** `bidPrompt`'s first line is shown as a headline, "North bid" and "3". Add `bidToBeat(view): { who, bid, team: 'us' | 'them', peppers: 0 | 1 | 2 } | null`, which is null for no bid and for the forced dealer. `BidPanel` renders `<p class="panel-text high-bid" data-team="us"><span class="line"><span class="hb-who">North bid</span> <span class="hb-num">3</span><span class="visually-hidden">.</span> </span></p>`, adding `data-pepper` and the chillies for a pepper, and then `bidPrompt(view).slice(1)`. A screen reader and `textContent` still give "North bid 3." The capitals come from CSS only.
5. **[Markup] Trump keys.** In `DeclarePanel`, the keys get `data-trump` from 0 to 4. The name and the symbol go in separate spans, `trump-name` and `trump-suit`, with `data-red` on the symbol. They stay in DOM order, name, space, symbol, so the text is still "Spades ♠︎", and CSS `order: -1` shows the symbol first. Split `trumpButton`'s text, or add `trumpKey(trump): { name, symbol, red }`.
6. **[Markup] Decide buttons.** In `DecidePanel`, the buttons get `data-decide="play|let-go"` and the first span gets the class `label`.
7. **[Markup] Back.** The Back buttons in `BidPanel` and `DeclarePanel` get the class `ghost`.
8. **[Markup] Score spans.** The score goes in spans: `.score-us`, `.score-dot` and `.score-them`, with the same text. Add `scoreParts(scores): [string, string]` and keep `scoreLine` as their join. A small `ScoreSpans` component is used in:
   - the strip;
   - `ResultPanel` and `GameOverPanel`, as `<p class="panel-text totals">`, in place of `words.totals` and `scoreLine`;
   - the `ScoreSheet` total, as `class="sheet-score"`.
9. **[Wording] The tracker.** "US" and "THEM" are new visible words on the tracker, which is `aria-hidden`. A new `Tracker` component (about 15 lines) sits inside the trump line's `<p>` after its text. The text is split into `.trump-head`, `.tl-dot`, `.tl-tricks`, `.tl-us` and `.tl-them`. Add `trumpLineParts(view)` and keep `trumpLine`.
10. **[Markup] Menu icon.** The menu button gets an `aria-hidden` `.menu-icon` span. Its name stays "Menu".
11. **[Markup] Panel classes.** `StoryPanel` gets the class `story` and `ResultPanel` the class `result`. The game-over line gets `class="game-over-line"` and `data-winner="us|them"`.
12. **[Wording] Home.** In `Home.tsx` the `<h1>` holds the chilli (`aria-hidden`) and `<span>Pepper</span>`, so its name is still "Pepper". A new suit row sits under it, `<p class="suits" aria-hidden="true">`.

`Card.tsx`, `DealShow.tsx` and the other sheets do not change. The CSS lives in `src/ui/shell.css`, `src/ui/table.css` and `src/pwa/home-notes.css`.

## What existing tests will notice

- **`e2e/manifest.spec.ts`.** `GREEN = '#0b5d3b'` becomes `'#0b1120'` for `theme_color`, `background_color`, the meta theme-color and the body background, which is `rgb(11, 17, 32)`.
- **`e2e/deal.spec.ts`** (about line 91). The cover colour `'rgb(30, 127, 86)'` becomes `'rgb(31, 42, 68)'`, which is `--back`.
- **`e2e/phone.spec.ts`.** No change, as long as `.card` gains no transition: 0.12s, and 0s under reduce.
- **`e2e/layout.ts` and `e2e/layout.spec.ts`.** No change is expected.
  - The card faces are unchanged, so the hand-face checks hold: suit contrast of 4.5 or more, and the gold-trump yellow check (r−b and g−b of 40 or more; #ffe9a8 gives 87 and 65, and #d9c98f gives 74 and 58).
  - The smallest new tap targets are 44.
  - The glow and rings are box-shadows, so they change no box.
  - A re-implementation of the no-scroll, overlap, tap-target, whole-card and hand-face checks passed on the mockups at all seven sizes. It covered: bid, all eight calls, a pepper to beat, the pepper confirmation, declare, discard, decide (4, and little pepper with Us 103 · Them −14), trick, result, game over and sitting out.
  - The wide-font test (Verdana at 320x450) was not reproduced.
- **`src/ui/*.test.tsx`.** These pass if the markup keeps its text.
  - `Panels.test.tsx`: the `buttons()` lists hold, because the chilli has no text and each trump key still reads "Spades ♠︎" or "Clubs ♣︎they must play". "East bid 4. Your call. One call each." holds through the hidden full stop and the trailing space. `tap('Bid big pepper')` and `/^Big pepper/` hold, because the chillies are `aria-hidden`.
  - `Table.test.tsx`: `data-turn`, the `q` quotations and the strip's "Us 14 · Them 9" hold. Keep the strip's dot visible.
  - `Home.test.tsx`, `HandEnd.test.tsx` and `Sheets.test.tsx`: the same text.
  - New unit tests are worth adding for: the hidden "dealer", `data-call` and `data-bid`, the headline's text "North bid 3.", the tracker's `aria-hidden`, and the new helpers in `words.test.ts`.
- **`e2e/a11y.spec.ts`.** Every text pair is 4.5:1 or more. axe cannot see `.centre::before`, so it measures the centre's text against `--room`, which also passes. The keyboard-only hand gets the new ring colour.
- **Other e2e text checks.** `toContainText('bid 4')`, `'sitting out'` and `'Us 14 · Them 27'` use `textContent`, which CSS capitals and spans do not change. `game.spec.ts` reads the strip's `innerText`, which holds while the strip's dot stays visible. No test reads the trump line's text.

## What is left to the builder

- The names and shapes of the new helpers and components.
- Where the rules sit in the CSS.
- Whether the tracker stays inside the trump line's `<p>`, as mocked, or becomes a sibling. A sibling needs no `data-region` of its own.
- The screens that were not mocked: Menu, How to play, Settings, This hand, New game, the partner step, handover and carry-on. Apply the rules above to them.
- `npm run lint:css`. Its browser-features plugin may question `min-width: fit-content`. If it does, `flex-shrink: 0` on `.call-label` does the same job.
- The motion timings, or leaving the new motion out.
- Running the whole layout suite on the real app, including the wide-font test. If a state fails at a size, tighten the rules under `max-height: 600px` first. The 56px trick cards are optional and can be dropped.
- Regenerating the icons.

## Open questions for the owner

None. Every designer's call is marked above, and the owner can overturn any of them.
