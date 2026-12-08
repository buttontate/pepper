# Computer players: evaluation report

Result: **every gate passed**. Source hash `9011b12a8f77ff800e709d70884a2e0d38e17050dd2bed50e6e736afb5773e82`.
Run on 13th Gen Intel(R) Core(TM) i7-13700H (20 threads, win32 x64, Node v26.4.0).
Decisions cut short by the 3-second cap: 0. Decisions that fell back to the rule of thumb after an error: 0. Illegal actions: 0. All three must be 0.

## How often your partner takes a card

In 12752 hands of self-play, the bidder took a card and played alone on 11515: **90.3%** of all bids. A further 234 bids were big pepper, which is always played alone. Each time the computer partner does either, the human sits the hand out.

By the level of the bid: 3, 81.9% of 1417; 4, 89.4% of 5795; 5, 97.1% of 4411; little pepper, 99.4% of 895.

## The nine gates (spec 7.5)

| Gate | Bar | Measured | Result |
|---|---|---|---|
| 1. Legal | no illegal action in 10,000 hands | 0 in 10000 hands | pass |
| 2. Fair | same view and same decision when hidden cards are rearranged | 0 differences in 80 positions | pass |
| 3. The search agrees with the engine | all of 1,000 positions | 0 disagreements in 1000 | pass |
| 4. Stronger than rule of thumb | at least 55.0% of 4,000 games (aim 60%) | 78.3% of 4000 | pass |
| 5. Far stronger than random | at least 95.0% of 200 games | 100.0% of 200 | pass |
| 6. Calibrated | see the two tables below | | pass |
| 7. Not fooled by wild bidding | at most 5.0% of the wild bids that may be let go | 0.0% of 758 bids in 300 games | pass |
| 8. Quick | 95% within 300 ms, none over 1 s | 95% within 91 ms, slowest 146 ms, 400 positions, on the machine above | pass |
| 9. Right when the answer is forced | every position on the list | 0 wrong and 0 unproved of 27 | pass |

Gate 6, bids: the chance of success the bidder estimated against the share that succeeded (made, or let go). They may differ by 10 points and each group needs 400 bids.

| Group | Bids | Estimated | Succeeded | Result |
|---|---|---|---|---|
| 3 to 5 with partner | 998 (0 from 0 extra hands) | 84.2% | 79.0% | pass |
| 3 to 5 alone | 10625 (0 from 0 extra hands) | 90.3% | 91.0% | pass |
| Little pepper | 895 (0 from 0 extra hands) | 89.5% | 88.8% | pass |
| Big pepper | 400 (166 from 532 extra hands) | 96.2% | 95.8% | pass |

Gate 6, opinions: how often the cards of the player who gave the opinion took a trick.

| Opinion | Times said | Took a trick | Bar |
|---|---|---|---|
| Yes | 2491 | 90.2% | at least 80.0% |
| Maybe | 3706 | 35.1% | none |
| No | 3401 | 19.0% | at most 20.0% |

## Reported figures (not tuned toward a number)

From the 1,000 self-play games of gate 6, without the extra hands, unless the line says otherwise.

| Figure | Measured | Expected |
|---|---|---|
| Bids of 3 to 5 that were chosen, not forced: made or let go | 90.0% of 11502 | 60% to 90% |
| Forced dealer bids: made or let go | 90.9% of 132 | |
| Chosen bids of 3 to 5 that were let go | 0.7% of 11502 | |
| Chosen bids of 3 to 5 in clubs: made | 90.4% of 2852 | |
| Peppers: made or let go | 90.4% of 1129 | at least 70% |
| Bids let go, of those that may be let go | 0.8% of 9598 | |
| The bidder takes a card | 90.3% of 12752 | see the top of this report |
| Gate 4 with both teams bidding by the rule of thumb (card play alone) | 60.1% of 4000 games | |
| A player that always bids one level too high: games won, in 300 games | 22.3% of 300 | fewer than half |

## The numbers that shipped

```json
{
  "dealsBid": 40,
  "dealsTrump": 60,
  "dealsPartner": 80,
  "dealsDiscard": 60,
  "dealsOpinion": 60,
  "dealsDecision": 80,
  "dealsPlay": 80,
  "bidThresholds": [
    0,
    0.85,
    0.85,
    0.85,
    0.85,
    0.85,
    0.85,
    0.9
  ],
  "shiftTogether": 0.33,
  "shiftCard": 0,
  "shiftAlone": -0.2,
  "opinionYes": 0.8,
  "opinionNo": 0.2,
  "weightFloor": 0.1,
  "weightOneAway": 0.6,
  "weightTwoAway": 0.3,
  "weightOpinionNear": 0.5,
  "tieMargin": 0.05
}
```
