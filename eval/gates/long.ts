import {
  DEFAULT_SETTINGS,
  dealHands,
  gameFromDeal,
  gameFromScores,
  newGame,
  nextBelow,
  rngFromSeed,
  tricksPromised,
  type Bid,
  type Mode,
  type Opinion,
  type Seat,
  type Team,
  type Trump,
} from '../../src/engine/index.ts';
import { maskOf } from '../../src/bots/bits.ts';
import { bestTrump } from '../../src/bots/count.ts';
import { bidForCount, bidWinsGame } from '../../src/bots/ruleOfThumb.ts';
import type { Tuning } from '../../src/bots/types.ts';
import { playFrom, type GameRecord } from '../playGame.ts';
import { highestBid, hybrid, oneOver, random, rule, simulation } from '../players.ts';
import { gateSeed, tuningSeed, type Family } from '../seeds.ts';
import { COMBOS } from './search.ts';

/** The kinds of long work, in the order the report lists them. */
export const KINDS = [
  'legal',
  'strength',
  'sameBidding',
  'random',
  'selfPlay',
  'extraPartner',
  'extraAlone',
  'extraLittle',
  'extraBig',
  'wild',
  'oneOver',
] as const;
export type Kind = (typeof KINDS)[number];

/** One unit of work: one hand, one game, or one seed played both ways. */
export interface Item {
  kind: Kind;
  index: number;
}

/** What the gates need to know about one finished hand. */
export interface HandSummary {
  bidder: Seat;
  bid: Bid;
  forced: boolean;
  trump: Trump;
  mode: Mode;
  letGo: boolean;
  /** Made, or let go. */
  success: boolean;
  /** The chance of success the bidder gave the contract it played (HandRecord.estimate). */
  estimate: number | null;
  /** Letting the bid go would have won the game for the bidding side, so the other team could not let it go (7.3, 7.4). */
  winsIfLetGo: boolean;
  opinion: Opinion | null;
  /** Whether the cards of the seat that gave the opinion took a trick. */
  tookTrick: boolean | null;
}

export interface ItemRecord extends Item {
  games: number;
  /** Games won by the side under test: the simulation team, or the scripted player's team for wild and oneOver. */
  wins: number;
  illegal: number;
  capped: number;
  errors: number;
  /** Filled for the kinds whose figures are about hands: selfPlay, the four extras, and wild. */
  hands: HandSummary[];
}

export interface RunOptions {
  tuning: Tuning;
  /** 'gate': the fixed lists of spec 7.5. 'tuning': the other family, for the tune command. */
  seeds: 'gate' | 'tuning';
  /** Stops every game after this many hands. Only the small versions in `npm test` set it. */
  maxHands?: number;
}

/** The scores a legality hand starts from: ordinary, near 30 on one side or both, and below zero. */
const SCORES = [0, 0, 0, 12, 20, 25, 28, 29, -8, -40];
/** A game that has not ended after this many hands counts as not won. */
const LONGEST = 200;

const seedOf = (item: Item, seeds: 'gate' | 'tuning'): string =>
  seeds === 'tuning'
    ? tuningSeed(item.index)
    : gateSeed((item.kind === 'sameBidding' ? 'strength' : item.kind) as Family, item.index);

function summaries(r: GameRecord): HandSummary[] {
  return r.hands.map(({ result, estimate, opinion, opinionTookTrick }) => ({
    bidder: result.bidder,
    bid: result.bid,
    forced: result.forced,
    trump: result.trump,
    mode: result.mode,
    letGo: result.letGo,
    success: result.letGo || result.tricks[result.bidder % 2]! >= tricksPromised(result.bid),
    estimate,
    winsIfLetGo: bidWinsGame(
      [result.scoresAfter[0] - result.points[0], result.scoresAfter[1] - result.points[1]],
      result.bidder,
      result.bid,
    ),
    opinion,
    tookTrick: opinionTookTrick,
  }));
}

/** What version 1 would bid as first to speak on the strong hand, for each kind of extra hand (spec 7.5 gate 6). */
export const EXTRA_BIDS: Partial<Record<Kind, Bid[]>> = {
  extraPartner: [3, 4],
  extraAlone: [5],
  extraLittle: [6],
  extraBig: [6, 7],
};

/** A deal in which one seat, drawn from the seed, holds a hand on which version 1 would bid one of `levels`; the rest at random. */
export function extraDeal(seed: string, levels: Bid[]): { hands: number[][]; dealer: Seat } {
  const rng = rngFromSeed(seed);
  const dealer = nextBelow(rng, 4) as Seat;
  const seat = nextBelow(rng, 4);
  for (;;) {
    const hands = dealHands(rng);
    const call = bidForCount(bestTrump(maskOf(hands[seat]!), false).count2, null, 3, false);
    if (call !== 'pass' && levels.includes(call)) return { hands, dealer };
  }
}

export function runItem(item: Item, options: RunOptions): ItemRecord {
  const { tuning, maxHands } = options;
  const seed = seedOf(item, options.seeds);
  const sim = simulation(tuning);
  const record: ItemRecord = { ...item, games: 0, wins: 0, illegal: 0, capped: 0, errors: 0, hands: [] };
  const add = (r: GameRecord, side: Team | null, keepHands: boolean): void => {
    record.games++;
    if (side !== null && r.winner === side) record.wins++;
    record.illegal += r.illegal;
    record.capped += r.capped;
    record.errors += r.errors;
    if (keepHands) record.hands.push(...summaries(r));
  };
  const fresh = (human: Seat | null) => newGame({ seed, settings: DEFAULT_SETTINGS, human });
  const limit = maxHands ?? LONGEST;
  switch (item.kind) {
    case 'legal': {
      const rng = rngFromSeed(seed);
      const scores: [number, number] = [SCORES[nextBelow(rng, SCORES.length)]!, SCORES[nextBelow(rng, SCORES.length)]!];
      const dealer = nextBelow(rng, 4) as Seat;
      const human = Math.floor(item.index / 4) % 2 === 0 ? 0 : null;
      const g = gameFromScores({
        seed,
        settings: COMBOS[item.index % 4]!,
        human,
        scores,
        history: [],
        dealer,
        handNumber: 1,
      });
      add(playFrom(g, [sim, sim, sim, sim], { maxHands: 1 }), null, false);
      break;
    }
    case 'strength':
    case 'sameBidding': {
      const tested = item.kind === 'strength' ? sim : hybrid(tuning);
      add(playFrom(fresh(null), [tested, rule, tested, rule], { maxHands: limit }), 0, false);
      add(playFrom(fresh(null), [rule, tested, rule, tested], { maxHands: limit }), 1, false);
      break;
    }
    case 'random': {
      const side = (item.index % 2) as Team;
      add(
        playFrom(fresh(null), side === 0 ? [sim, random, sim, random] : [random, sim, random, sim], {
          maxHands: limit,
        }),
        side,
        false,
      );
      break;
    }
    case 'selfPlay':
      add(playFrom(fresh(null), [sim, sim, sim, sim], { maxHands: limit, playOutLetGo: true }), null, true);
      break;
    case 'extraPartner':
    case 'extraAlone':
    case 'extraLittle':
    case 'extraBig': {
      const deal = extraDeal(seed, EXTRA_BIDS[item.kind]!);
      const g = gameFromDeal({ hands: deal.hands, dealer: deal.dealer, human: null, seed });
      add(playFrom(g, [sim, sim, sim, sim], { maxHands: 1, playOutLetGo: true }), null, true);
      break;
    }
    case 'wild':
      add(playFrom(fresh(0), [highestBid, sim, sim, sim], { maxHands: limit }), 0, true);
      break;
    case 'oneOver':
      add(playFrom(fresh(0), [oneOver(tuning), sim, sim, sim], { maxHands: limit }), 0, false);
      break;
  }
  return record;
}

/** How many items of each kind an evaluation runs. */
export type Counts = Record<Kind, number>;

export function itemsFor(counts: Counts): Item[] {
  return KINDS.flatMap((kind) => Array.from({ length: counts[kind] }, (_, index) => ({ kind, index })));
}

/** In the order of KINDS, then by index: the order in which records are merged, whatever order they were made in. */
export function inOrder(records: ItemRecord[]): ItemRecord[] {
  return [...records].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.index - b.index);
}
