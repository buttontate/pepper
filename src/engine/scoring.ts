import { isPepper, bidValue, tricksPromised, type Bid } from './bids.ts';

export type Team = 0 | 1;

const GAME_TO = 30;
const ALL_TRICKS = 6;

/** The change in each side's score for one hand (5.10). */
export function scoreHand(o: { bid: Bid; letGo: boolean; bidderTricks: number; otherTricks: number }): {
  bidding: number;
  other: number;
} {
  const value = bidValue(o.bid);
  if (o.letGo) return { bidding: value, other: 0 };
  if (isPepper(o.bid)) {
    const made = o.bidderTricks === ALL_TRICKS;
    return made ? { bidding: value, other: -value } : { bidding: -value, other: value };
  }
  if (o.bidderTricks >= tricksPromised(o.bid)) {
    return { bidding: value, other: o.otherTricks === 0 ? -value : o.otherTricks };
  }
  return { bidding: -value, other: o.otherTricks };
}

/** The winner once a hand is scored, or null if play continues (5.11). */
export function gameWinner(scores: [number, number]): Team | null {
  const [us, them] = scores;
  if (us === them || Math.max(us, them) < GAME_TO) return null;
  return us > them ? 0 : 1;
}
