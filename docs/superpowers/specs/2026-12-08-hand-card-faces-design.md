# Pepper: a big suit on the cards in the hand (short design)

A small change to the published app (0.2.1). It changes section 6.2 of the main design, `2026-12-07-pepper-web-app-design.md`, and nothing in sections 5 and 7.

## Intent

The owner, 2026-12-08, after playing 0.2.1: "I really like the new card mechanics. The middle cards are good. It looks like hand cards use the same format which makes them a little hard to read. I'm thinking the hand cards can have larger suit/face."

Today every card shows a small rank and suit side by side at the top, about 16 pixels high, and the rest of the card is blank. That suits the small cards in the trick. On the larger cards in the hand it is hard to read at a glance.

The owner was shown three mock-ups on the live site:

- A: a bigger corner;
- B: the rank at the top and a big suit in the middle;
- C: rank over suit, both large.

The owner chose B, "and leave off the left/right".

## Goals, non-goals, anti-goals

- **Goals.**
  - The hand's cards read at a glance: the rank large at the top and the suit large in the middle, as on a real card.
  - The hand's cards show no bower word.
- **Non-goals.**
  - Any change to the cards in the trick, which the owner likes. They keep "Right" and "Left", "Led" and "Wins", and their layout.
  - Picture-card art (6.6 rules it out).
  - Any change to how the hand is sorted, or to which cards may be played.
- **Anti-goals.**
  - A word or symbol that leaves its card at any of the seven sizes of 11.1 item 8.
  - A page that scrolls.
  - A tap target under 44 by 44.
  - Any change to `src/engine` or `src/bots`.

## Approaches

1. **A bigger corner.** The rank and suit stay side by side at the top, larger. Rejected by the owner: it changes least, but the card body stays blank.
2. **The rank at the top and a big suit in the middle (chosen).** Closest to a real card, and the suit, which decides following, is the largest thing on the card.
3. **Rank over suit, both large, in the middle.** Rejected by the owner: like 2, but the suit is smaller and the card reads less like a real one.

## The design

**The hand's cards only.** The trick and the deal's flying cards are unchanged.

**The face of a card in the hand.**

- The rank sits at the top, centred and bold, larger than today's.
- The suit symbol sits in the middle of the card's body, large. It is the biggest thing on the card.
- In the mock-up the owner chose, at a typical phone width (390), the rank was about 1.3rem and the suit about 2.2rem. On the smallest screens (320 wide, or upright and at most 500 high) they were about 1.05rem and 1.5rem. Exact sizes are left to the builder, within the rules below.
- Red suits stay red. A dimmed card keeps its grey face and its darker red, at 4.5 to 1 or more (6.7).
- The mark of a card handed over by North ("N") stays at the foot of the card.

**No bower word in the hand.** The hand's cards show no "Right" or "Left".

- The hand still sorts the left bower among the trumps (6.2), so it sits beside the right bower.
- The trump line still names the trump suit.
- A card's spoken name still says "right bower" or "left bower" (6.7). Only the printed word goes.
- This replaces, for the hand, 6.2's "Both bowers are marked so the left bower is not mistaken for its printed suit." The cards in the trick keep their marks.

**Fit.** At every one of the seven sizes, upright and on its side:

- every word and symbol lies wholly on its card;
- the cards keep their 5:7 shape and their sizes;
- a card that may be played still rises, and nothing covers it.

The layout tests check this already. They must check it for a hand that holds both bowers and a card from North.

**Unchanged.**

- The deal (6.3 step 1): the hand's cards land face down and turn over as now, and show the new face once turned.
- The trick, the sheets, and every panel.

## Spec and release

- Section 6.2 gains the owner's decision, after the sentence on the marked bowers:

  > *The owner's decision, 2026-12-08: in the hand, each card shows its rank at the top and a large suit symbol in the middle, and no bower word; the left bower is told by its place among the trumps and by its spoken name. The cards in the trick keep their bower words. Details: `2026-12-08-hand-card-faces-design.md`.*

- Phone checklist "Also check" item 4 mentions "the bower and trump tags on the cards". It becomes the tags on the trick's cards, and adds the hand's rank and suit.
- Released as 0.2.2.

## Left to the builder

- The exact type sizes, and how they shrink on small screens, within the fit rules above.
- Whether the hand's face is a variant of `CardFace` or a face of its own. The trick keeps today's.
