# Learn mode: design

Date: 2026-12-08. Status: written for the owner's approval. Mockups: `2026-12-08-learn-mode/` beside this file (`learn-mode-options.png` shows the three ways first considered, `learn-mode-A-why.png` the chosen one, `learn-mode-partner.png` the partner-or-card step). The mockups were drawn over the real app; their exact words, sizes and colours are illustrations, not requirements, except where this document says so.

## 1. Intent

A new player does not know what a Pepper hand is worth, so they do not know what to bid or how to play the bid once they win it. Learn mode is a setting that, when on, tips the player at each call they make as the bidder: what to bid, which trump to name, whether to bring partner along or take a card, and which card to discard. Each tip teaches the **count**, the simple rule of section 7.3 of the main spec (`2026-12-07-pepper-web-app-design.md`), so that the player learns to judge a hand themselves and can then play with Learn mode off.

The owner chose to teach the count rather than to show the computer players' own judgement: the count can be explained card by card, and a person can learn it.

## 2. Goals, non-goals, anti-goals

### Goals

1. A **Learn mode** setting, Off or On, in Settings.
2. With Learn mode on, a tip at each of the four steps where the human makes a bidder's call:
   - **bid** (or pass), on the human's turn to call, the forced dealer's call included;
   - **trump**, once the human has won the bid;
   - **partner or a card** (not on big pepper, which has no choice);
   - **the discard**, when the human takes a card.
3. Each tip has three parts: the suggested choice is **marked** (its key is ringed, or the card is marked); **one line** on the panel says why in a few words; and a **"Why?"** key opens a sheet with the full explanation.
4. On the bid and trump steps, each card in the hand that counts carries a small **mark with its value** (1 or ½).
5. The suggestion is always exactly what the rule-of-thumb player of spec 7.3 would choose in the human's seat, and the explanation's numbers always add up to it.

### Non-goals

- Tips for any other call: the opinion, play or let them have it, the card to hand over, or which card to play.
- The computer players' own (simulation) judgement, or any chance of success. Only the count is shown.
- Difficulty levels, a tutorial, or undo. Learn mode never makes a call for the player.
- Any change to the rules, the engine or the computer players.

### Anti-goals (a failure even if it works)

- A tip that differs from the rule-of-thumb player's choice, or an explanation whose numbers do not add up to the tip.
- A tip that uses anything the human could not see: it works only from the human's own view of the game.
- A table that scrolls, overlaps or cuts anything off, at any of the seven sizes, in Learn mode.
- Anything at all that changes with Learn mode off.

## 3. Constraints

- `src/engine` and `src/bots` stay frozen, and `node scripts/check-report.ts` must still pass. The app may import what they already export (`ruleOfThumb`, `bidForCount`, `bestTrump`, `count2`, `ruleDiscard`, `maskOf`, and the rest) but may not change them.
- All words live in `src/app/words.ts`. Colours come from the Midnight tokens in `src/ui/shell.css`: no literal colours outside the card faces.
- The layout rules of spec 11.1 item 8 (the seven sizes, no scrolling, no overlap, whole tap targets, whole cards, readable hand faces) hold in Learn mode too, as does the wide-font check at 320 by 450.
- Learn mode is a preference, not part of a saved game: it is stored with the other preferences (`Prefs`, beside Speed). A device whose preferences were saved before this release keeps its rules and its Speed and reads Learn mode as Off.
- The main spec lists "hints" among its non-goals. This design reverses that for the bidder's calls (the owner, 2026-12-08); the main spec is amended to say so.

## 4. Approaches considered

**Where the advice comes from.**

- *The computer players' judgement*: "Bid 4; you'd make it about 7 times in 10." It is the strongest advice, but it cannot say why.
- *The count* (chosen by the owner): "With ♥ trump your cards count 3½, +1 for partner: 4½, so bid 4." It can be explained and learned. It is cruder than the computer players, and the explanation says so.

**How the count is shown.**

- *A. Marks on the cards*: each card shows its value, and one line adds it up.
- *B. A line and a "How to count" sheet*: the total on the panel, with the reasons a tap away.
- *C. The sum on the panel*: "J♥ 1 · A♥ 1 · 10♥ ½ · A♣ 1 · partner 1 = 4½ → bid 4".

The owner chose A, plus an explanation that can be opened when wanted. The explanation combines C's sum with B's card-by-card reasons.

**How far it reaches.** The owner first asked for the bid, then for partner or a card, then agreed to trump and the discard as well, so that a learner is never left without a tip partway through their own declaration.

## 5. What the player sees

### 5.1 The setting

Settings gains **Learn mode**, with Off and On, after Speed. It starts Off. Like Speed it can be changed during a game, and it takes effect at once: a panel already showing gains or loses its tip.

### 5.2 The bid step

On the human's turn to call, with Learn mode on:

- **Marks.** Every card that counts toward the best trump's count carries a small mark with its value, 1 or ½, in a corner of the card. A card that counts nothing has no mark. The mark never covers the card's rank or suit, at any size.
- **The ring.** The suggested key (Pass, a number, Little pepper or Big pepper) is ringed. The ring is dashed and plainly different from the keyboard focus ring (a solid 3px line in `--focus`). When the key has keyboard focus, the focus ring shows.
- **The line.** One line, above the keys, starts with a small "Learn" label, gives the count and the call in a few words, and ends with "Why?". The cases it covers:
  - a bid: the trump, the count, +1 for partner, the total, the bid ("With ♥ trump: 3½ + 1 for partner = 4½. Bid 4.");
  - a pass because the total is below the lowest bid allowed;
  - a pass because the total does not beat the bid to beat (naming who bid it);
  - little pepper (a total of 6 with partner), and big pepper (the cards alone count 6);
  - the forced dealer, whose total gives no bid: they must bid, and the lowest bid is suggested.

  When a count includes a deduction for being short of trumps, the line names it briefly, so that the marks, the line and the total agree.

### 5.3 The trump step

The key of the best trump (the rule of thumb's choice: the best count, with equal counts settled in the order spades, hearts, diamonds, clubs, no trump) is ringed. The line names it and why ("♥ counts the most: 3½."). The marks on the cards stay, showing the values for the ringed trump. This is the human's own count even when they bid something other than the tip.

### 5.4 Partner or a card

On a bid of 1 to 4, "Bring partner along" is ringed. On a bid of 5 or little pepper, "Take a card" is ringed. This follows the rule of thumb in spec 7.3. The line says why in a few words:

- with partner: their six cards are the +1 in your count;
- with a card: you need almost every trick.

On big pepper there is no choice, so there is no tip. The marks are gone from this step on.

### 5.5 The discard

The card that the rule-of-thumb discard picks, for the trump the human named, is marked in the hand as the one to discard. The rule is the lowest card that is neither a trump nor an ace, from the shortest suit that has one; if every card is a trump or an ace, the lowest trump. The line names the card and the rule in a few words ("Discard 9♠: the lowest card that isn't a trump or an ace, in your shortest suit.").

### 5.6 The explanations ("Why?")

"Why?" opens a sheet in the app's usual Sheet (title, Close, scrolling, focus). One sheet for each step:

- **The count** (from the bid and the trump steps):
  - the sum in one line, card by card, as in approach C;
  - a table of every card with its reason and its value: cards that count nothing are grouped on one row, and a deduction gets its own row;
  - "Partner along +1", and the total;
  - why this trump: each of the five choices with its total;
  - from count to bid: rounding down, the two peppers, and the bid to beat or the forced dealer when they apply;
  - a quiet note that this is a rule of thumb, and that the computer players think each hand through more carefully, so they sometimes bid differently.

  The reasons use the words of spec 7.3: the right bower; trumps in an unbroken run from the right bower; the left bower and the ace of trump (worth 1 with three or more trumps, otherwise ½); another trump (½); an ace outside trump (1 in a suit of at most two cards, otherwise ½); a king with its ace (½); at no trump, an ace (1), plus the kings and queens that count only when the bidder leads at no trump; and ½ off for each trump short of three.
- **Partner or a card:** when each is right, and why, as in `learn-mode-partner.png`, with the test-game figure from spec 7.3: a bid of 5 made 76% of the time alone with a card, against 69% with partner along. It also says that big pepper is always alone.
- **The discard:** the rule; which cards it passed over (the trumps and the aces) and which suit is shortest; and that the partner will then hand over their highest trump, or with none their highest card.

### 5.7 What stays the same

- Learn mode never makes a call, and any key can still be chosen.
- With Learn mode off, every screen is exactly as it is today.
- The computer players and saved games are untouched.
- Learn mode adds no motion.

## 6. How it is built (decided)

- **One pure module**, `src/app/learn.ts`, gives the tip for a step from the human's `SeatView`, plus the trump being drafted for the partner and discard steps. A tip holds the suggestion, the marks (card to value), and what the line and the sheet need. It uses no other state.
- **The suggestion comes from the frozen rule of thumb**, so it cannot drift from it:
  - bid and trump: `ruleOfThumb(view)`;
  - partner or a card: the rule-of-thumb rule (a bid of 5 or more takes a card);
  - the discard: `ruleDiscard(maskOf(view.hand), trump)`.

  The partner and discard steps are drafted in the panel before the engine sees them, which is why they take the drafted trump as an argument.
- **The card-by-card breakdown is new app code.** For every hand, every trump and both no-trump lead settings, its total equals `count2 / 2`.
- **Preferences** gain `learn`, and the controller gains a setter for it like the one for Speed. The panels read it from the snapshot.

## 7. Tests that bind

- **Agreement:** over many seeded random deals, and at each of the four steps, the tip's suggestion equals the rule-of-thumb player's choice in the human's seat. The partner and discard steps are checked against engine states in which the drafted declaration was actually made. The breakdown totals equal `count2 / 2` for all five trumps under both lead settings.
- **Words:** each case in 5.2 to 5.5 has a test of its line.
- **Panels:** with Learn mode on, each step shows its line, ring or mark, and "Why?", and "Why?" opens the right sheet. With it off, none of that appears.
- **Layout:** each of the four steps in Learn mode passes the layout suite at the seven sizes. This includes the tightest bid panel, the first call with the lowest bid at 1 (eight keys); a bid to beat; and the wide font at 320 by 450. The hand-face check proves that marks hide neither rank nor suit.
- **Accessibility:** each Why sheet passes the accessibility check that the other sheets pass.
- **Preferences:** preferences saved before this release load with Learn mode off and their other values kept.

## 8. Left to the builder

- The exact words, within the cases above, short enough to fit. A shorter form of the line on short screens is allowed.
- The size and corner of the marks at each size, and how the discard card is marked.
- The ring's exact look, within 5.2.
- Whether the trump step's "Why?" opens the count sheet at its top or at "why this trump".
- How the sheet's table is laid out, within the app's existing sheet styles.

## 9. Release

Version 0.4.0. The main spec gains a section 6.9 on Learn mode, and its non-goals line on hints changes as in section 3. `docs/phone-checklist.md` gains an item: turn Learn mode on, bid a hand following the tips through to the play, and open each "Why?".

## 10. Who decided what

- **The owner:**
  - a Learn mode setting that tips what to bid;
  - teaching the count, not the computer players' judgement;
  - showing it as marks on the cards (A), with an explanation that can be opened;
  - explaining partner or a card;
  - tips at all four of the bidder's steps.
- **The designer's calls** (the owner can overrule any of them):
  - Off by default, and changeable during a game;
  - marks on the bid and trump steps only;
  - a dashed ring that stays distinct from the focus ring;
  - one Why sheet for each step;
  - no tip on big pepper's partner step;
  - the version number.
