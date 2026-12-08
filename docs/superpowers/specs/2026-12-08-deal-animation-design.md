# Pepper: the deal, shown (short design)

A small change to the published app. It adds to section 6 of the main design, `2026-12-07-pepper-web-app-design.md`, and changes nothing in sections 5 and 7.

## Intent

The owner, 2026-12-08: a shuffle and deal "would be really cool for the normal/relax pace". At Normal and Relaxed speed, a new hand should feel like one dealt at a real table, not one that simply appears. The owner chose a quick deal of about a second and a half over a fuller show of three or four seconds, because it plays every hand, often fifteen or more times a game.

## Goals, non-goals, anti-goals

- **Goals.** At Normal and Relaxed, each new hand opens with a short shuffle at the dealer and the cards dealt around the table. A tap skips it.
- **Non-goals.** Sound. A cut. Dealing in packets of two and three. Any change to the real shuffle (8.3), which stays the engine's own.
- **Anti-goals.** A deal slow enough to grow tedious. Any way for the game to hang. Any change to `src/engine` or `src/bots`, whose source hash pins the committed evaluation report.

## Approaches

1. **The controller's timer holds the first bid while the table draws the deal (chosen).** The controller already times the pause before each computer player. A third delay, the deal, sits beside them. The table animates in step with it. A timer cannot hang.
2. **The animation tells the controller when it has finished.** Rejected: if the page is hidden or the animation is cut short, the signal may never come and the game would wait for ever.
3. **An animation library.** Rejected: more to download, for what the browser's own animation does.

## The design

**When.** Each hand dealt during play, the first hand of a new game included, at Normal and Relaxed speed. Never on Fast. Never when the device asks for reduced motion (6.5). Never when a saved game is opened, including one dealt again after an update. Never for a deal made while the app is hidden.

**What is seen.**

1. The pack sits at the dealer's seat and is shuffled once: it splits in two and the halves riffle together.
2. The 24 cards go out one at a time, face down, clockwise from the player to the dealer's left, as at the table (5.4). Each slides from the pack to its seat.
3. The card backs at each seat fill up as the cards land.
4. The human's cards land face down in their places in the hand. When the sixth lands, all six turn over together, already in order.
   - This differs slightly from what was first described to the owner ("then sort"). Sliding the cards into order after they turn over would add time to every hand.
5. About 1.5 seconds on Normal and 2 seconds on Relaxed, start to finish.

**While it plays.**

- No computer player acts.
- The centre shows the deal, not the bidding panel.
- The prompt line says who is dealing ("East deals").
- The flying cards are decoration: hidden from screen readers, never scrolling the page, never covering the score strip or the menu button.

**Ending early.**

- A tap anywhere on the table, except the strip, ends the deal: the cards are simply in place and the game goes on. The first computer player still gets its usual short pause.
- Opening the menu, going Home or hiding the app also ends it, and the cards are simply there afterwards.

**In the controller.**

- The deal is a third controller delay beside the computer players' pause and the finished trick (8.2). It is roughly 2,000 ms on Relaxed, 1,500 ms on Normal and 0 on Fast.
- The snapshot says when a deal is being shown, so that the table can draw it.
- Reduced motion becomes known to the controller (today only the style sheet knows it), and it makes the deal 0.
- The tests' `pace=off` makes the deal 0, as it does the other delays.

**Spec and release.**

- Section 6.3 step 1 and section 6.5 gain a line each for the deal.
- Section 8.2's list of controller delays gains the deal.
- The phone checklist's "Also check" gains a new item: at Normal, the deal runs smoothly and a tap skips it.
- Released as 0.2.0.

## Left to the builder

- Exact timings within the figures above, and the easing.
- How the riffle looks.
- How the start and end of each card's flight are measured.
- How the layout tests treat the flying cards.
- The wording of the dealing line, within the tone of 6.3.
