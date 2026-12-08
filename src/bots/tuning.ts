// src/bots/tuning.ts
import type { Tuning } from './types.ts';

/** The numbers that ship. The gates of spec 7.5 measure exactly these. */
export const TUNING: Tuning = {
  dealsBid: 40,
  dealsTrump: 60,
  dealsPartner: 80,
  dealsDiscard: 60,
  dealsOpinion: 60,
  dealsDecision: 80,
  dealsPlay: 80,
  bidThresholds: [0, 0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 0.9],
  shiftTogether: 0.33,
  shiftCard: 0,
  shiftAlone: -0.2,
  opinionYes: 0.8,
  opinionNo: 0.2,
  weightFloor: 0.1,
  weightOneAway: 0.6,
  weightTwoAway: 0.3,
  weightOpinionNear: 0.5,
  tieMargin: 0.05,
};

/** The safety cap of spec 7.4, in milliseconds. */
export const CAP_MS = 3000;
