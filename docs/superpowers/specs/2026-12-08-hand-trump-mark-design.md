# Pepper: trumps on a gold face in the hand (short design)

A small change to the published app (0.2.2). It changes section 6.2 of the main design, `2026-12-07-pepper-web-app-design.md`, and nothing in sections 5 and 7.

## Intent

The owner, 2026-12-08, after 0.2.2: "I noticed it's hard to pick up the hand trump suit. We need to make that more recognizable."

0.2.2 dropped the bower words from the hand. So the left bower now shows only its printed suit. It sits among the trumps, but nothing on it says it is one.

The owner was shown mock-ups on the 0.2.2 build:

- A: trumps on a gold face;
- B: a gold band across the top of each trump.

A third, the trumps set apart under a label, did not fit at 320 wide. The owner chose A.

## Goals, non-goals, anti-goals

- **Goals.**
  - Every trump in the hand is told at a glance by its gold face. That includes the left bower.
  - The mark works on a card that may not be played, too.
- **Non-goals.**
  - Any change to the cards in the trick, the trump line, the sorting, or which cards may be played.
  - Bower words in the hand, which the owner removed in 0.2.2.
- **Anti-goals.**
  - Text or a suit symbol below 4.5 to 1 against its face (6.7).
  - A mark told by colour alone where the meaning matters for play. Trump is also told by the hand's order, by the trump line, and by the bowers' spoken names. See below.
  - Any change to `src/engine` or `src/bots`.

## Approaches

1. **A gold face (chosen).** The whole card says "trump", and it is the strongest at a glance.
2. **A gold band across the top.** Rejected by the owner: it is easy to miss.
3. **Trumps set apart under a label.** Rejected: at 320 wide the gap and the label pushed the cards into each other.

## The design

**Which cards.** A card in the hand is gold when it is a trump under the trump the hand is sorted by. That trump is:

- the hand's trump;
- while the human is naming trump, the suit they have picked so far. The hand is already sorted by that suit as they choose.

The left bower counts, by the engine's own rule (`isTrump`). At no trump, and before any trump is named, no card is gold.

**The colours.**

- A trump the human may play, or one not yet in play: a pale gold face, about `#ffe9a8` as in the mock-up.
- A trump that may not be played now: a greyed gold, darker than the white cards' grey (`#cfcfcf`) and visibly yellow beside it, about `#d9c98f`.
- The rank and the big suit keep their colours, black or red. A dimmed red keeps its darker red.
- Every rank and suit must reach 4.5 to 1 or more against its card's face. The layout tests already check the suit's contrast on every hand card.
- The raised position and thick border of a playable card are unchanged. So are the deal's face-down cover and the mark of a card from North.

**Spoken names.** Unchanged. This is the builder's call. A bower's spoken name already says "right bower" or "left bower". The trumps come first in the hand. The trump line names the trump suit.

**Fit.** Nothing moves or changes size. The seven sizes, the tap targets and the no-scroll rule stand as they are.

## Spec and release

- In 6.2, the 0.2.2 decision on the hand's faces gains:

  > *The owner's decision, 2026-12-08: every trump in the hand, the left bower included, has a gold face, greyed when it may not be played. Details: `2026-12-08-hand-trump-mark-design.md`.*

- Phone checklist "Also check" item 4 adds that the gold of a trump can be told from the white and grey cards at a glance, and that a red trump on gold is readable.
- Released as 0.2.3.

## Left to the builder

- The exact two golds, within the contrast rule and the "visibly yellow beside the grey" rule.
- How the card learns it is a trump: a `data-trump` attribute or a class, set in `Hand` from `isTrump(card, trump)`.
