/** One byte for each list of seeds the evaluation uses. */
export const FAMILIES = {
  legal: 0x01,
  fair: 0x02,
  search: 0x03,
  strength: 0x04,
  random: 0x05,
  selfPlay: 0x06,
  extraPartner: 0x60,
  extraAlone: 0x61,
  extraLittle: 0x62,
  extraBig: 0x63,
  wild: 0x07,
  oneOver: 0x71,
  timing: 0x08,
  legal300: 0x0a,
} as const;
export type Family = keyof typeof FAMILIES;

const hex = (n: number, width: number): string => n.toString(16).padStart(width, '0');
export const GATE_PREFIX = 'a1';
export const TUNING_PREFIX = 'b2';

/** The i-th seed of a gate's list. Never used for tuning. */
export function gateSeed(family: Family, i: number): string {
  return GATE_PREFIX + hex(FAMILIES[family], 2) + '0'.repeat(20) + hex(i, 8);
}

/** The i-th tuning seed. Never used by a gate. */
export function tuningSeed(i: number): string {
  return TUNING_PREFIX + '0'.repeat(22) + hex(i, 8);
}

/**
 * How much each gate plays (spec 7.5), fixed in advance. legal: hands. strength and sameBidding: seeds, each played twice.
 * random, selfPlay, wild, oneOver: games. extra...: the most extra hands dealt for each rare group of gate 6.
 * fairPositions, searchPositions: positions. groupMinimum: the fewest bids a group of gate 6 may hold. forcedMinimum: the fewest positions of gate 9.
 */
export const COUNTS = {
  legal: 10_000,
  strength: 2_000,
  sameBidding: 2_000,
  random: 200,
  selfPlay: 1_000,
  extraPartner: 3_000,
  extraAlone: 200,
  extraLittle: 1_000,
  extraBig: 1_000,
  wild: 300,
  oneOver: 300,
  fairPositions: 80,
  searchPositions: 1_000,
  groupMinimum: 400,
  forcedMinimum: 20,
} as const;

/** The small version of every long gate that `npm test` plays. */
export const SMALL = {
  legal: 4,
  strength: 1,
  sameBidding: 1,
  random: 1,
  selfPlay: 1,
  extraPartner: 1,
  extraAlone: 1,
  extraLittle: 1,
  extraBig: 1,
  wild: 1,
  oneOver: 1,
} as const;

/** What the tune command plays, on tuning seeds only. */
export const TUNE = { strength: 400, selfPlay: 300, extraBig: 200 } as const;
