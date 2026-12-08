# Pepper: cards the shape of real cards (short design)

A small change to the published app. It changes section 6.6 of the main design, `2026-12-07-pepper-web-app-design.md`, and nothing in sections 5 and 7.

## Intent

The owner, 2026-12-08: "the cards need to be of proportional size to an actual playing card", and when a card wins a trick "the 'Wins' shows up as half off the card and needs to be down further".

On the live site (0.1.1) the cards are close to square:

- In the trick, a card is 44 by 50 pixels.
- In the hand, a card is 44 to 64 pixels wide and 64 tall.

A winning card that was led and is a bower has five lines to show: the rank, the suit, "Left", "Led" and "Wins". They do not fit in 50 pixels. The column is centred, so the rank is pushed out of the top of the card and "Wins" is cut off at the bottom.

The owner approved this design on 2026-12-08.

## Goals, non-goals, anti-goals

- **Goals.**
  - Every card, in the hand and in the trick, has the proportions of a poker-size playing card: 2½ by 3½ inches, width to height 5 to 7.
  - Every word on a card sits wholly on the card. That covers the rank, the suit, the bower word, "Led", "Wins" and the mark of a card from North.
  - "Wins" sits at the foot of the card.
- **Non-goals.**
  - Picture-card art (6.6 rules it out).
  - Bridge-size cards.
  - Any change to what the tags say or when they show.
- **Anti-goals.**
  - A page that scrolls.
  - A button smaller than 44 by 44.
  - A tag that leaves its card.
  - Any change to `src/engine` or `src/bots`.

## Approaches

1. **Keep each card's width and make it taller, 5 to 7 (chosen).** The hand keeps "six across, 44 to 64 wide". The trick keeps its cards' width. The extra height gives the words room. Where a screen is too short, the cards shrink and keep their shape.
2. **Keep the height and make the cards narrower.** Rejected: six cards across 320 pixels need their 44-pixel width to be tapped (6.2), and narrower cards would be too narrow to tap.
3. **Move the tags off the card, under it.** Rejected: the owner asked for real card shapes as well, and the taller card gives the words room. A tag under the card would also need a place of its own in a crowded trick.

## The design

**Shape.** Every card is 5 wide to 7 high. In CSS that is `aspect-ratio: 5 / 7` or an equal rule. A browser test allows a tolerance of ±0.05 on the ratio, for rounding.

**The hand.**

- Six cards across, each 44 to 64 wide, as now. That makes them 62 to 90 tall.
- Where the screen is too short for that, the cards shrink, keeping their shape and staying at least 44 by 44 to tap.
- A card that may be played still rises, and nothing covers it.

**The trick.**

- The cards keep their shape at every size.
- Where the centre is too short for three rows of whole cards, the trick may be drawn as a cross, as cards lie on a real table: North at the top, South at the bottom, West and East level with the space between them, overlapping their rows.
- No card may cover another card's rank, suit or words.

**The words on a card.**

- The rank and suit sit at the top.
- The bower word ("Right" or "Left") follows them.
- "Led" and "Wins" sit at the foot of the card.
- Every word lies wholly inside the card's border, at every one of the seven sizes of 11.1 item 8, with the phone upright and on its side.

**Unchanged.** The deal animation (plan 6) uses the same cards and takes on the new shape with them. Its flights are measured from the cards themselves.

**Spec and release.**

- Section 6.6 gains the owner's decision.
- The layout tests check the new shape and the words at every size.
- Released with the deal as 0.2.0.

## Left to the builder

- The card sizes within the rules above.
- How the trick becomes a cross on short screens, and at which heights.
- The type sizes inside the card, readable at phone size. "Also check" item 4 of the phone checklist checks that by eye.
