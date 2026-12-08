export type Bid = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const LITTLE_PEPPER = 6;
export const BIG_PEPPER = 7;

const VALUES = [1, 2, 3, 4, 5, 7, 14] as const;

/** Points a bid is worth when made, or costs when set. */
export function bidValue(bid: Bid): number {
  return VALUES[bid - 1] as number;
}

/** Tricks the bidding side promises to take: the bid itself, or all six for a pepper. */
export function tricksPromised(bid: Bid): number {
  return Math.min(bid, 6);
}

export function isPepper(bid: Bid): boolean {
  return bid >= LITTLE_PEPPER;
}
