// src/bots/types.ts
import type { Action } from '../engine/index.ts';

export interface Decision {
  /** Always one of view.legal. */
  action: Action;
  /** On a bid: the chance, 0 to 1, that the player gives this bid of succeeding (made, or let go). null otherwise. */
  estimate: number | null;
  /**
   * On the bidder's last choice before the other team decides (partner or alone; on big pepper, the trump): the chance,
   * 0 to 1, that the contract chosen (its level, trump and way) succeeds (made, or let go). null otherwise. Gate 6 checks it.
   */
  chance: number | null;
  /** 'capped': the 3-second safety cap cut the thinking short. 'error': the simulation failed and the rule-of-thumb choice was used. */
  note: 'capped' | 'error' | null;
}

export interface DecideOptions {
  /** A clock in milliseconds. Default: performance.now. Tests pass a fake. */
  now?: () => number;
}

/** Every number the simulation player can be tuned with (spec section 14). */
export interface Tuning {
  /** Dealt hands for each kind of decision. */
  dealsBid: number;
  dealsTrump: number;
  dealsPartner: number;
  dealsDiscard: number;
  dealsOpinion: number;
  dealsDecision: number;
  dealsPlay: number;
  /** The chance of success a bid needs, by level 1 to 7. Index 0 is not used. */
  bidThresholds: number[];
  /** Bias corrections by how the hand is played. Above 0 mixes in the result one trick lower, below 0 one trick higher. */
  shiftTogether: number;
  shiftCard: number;
  shiftAlone: number;
  /** Say "yes" above the first share, "no" below the second. */
  opinionYes: number;
  opinionNo: number;
  /** Call-fit weights: the least a seat's factor can be, and the factors one and two levels away. */
  weightFloor: number;
  weightOneAway: number;
  weightTwoAway: number;
  /** The factor for an opinion one step from the rule-of-thumb opinion. */
  weightOpinionNear: number;
  /** Options as good as the best for the game and within this much of its average points go to the rule of thumb. */
  tieMargin: number;
}
