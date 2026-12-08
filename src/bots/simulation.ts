import {
  rngFromNumber,
  type Action,
  type Bid,
  type Card,
  type Mode,
  type RngState,
  type Seat,
  type SeatView,
  type Team,
  type Trump,
} from '../engine/index.ts';
import { knowledgeOf, type Knowledge } from './knowledge.ts';
import {
  bidWinsGame,
  ruleDiscard,
  ruleHandover,
  ruleLetsGo,
  ruleOfThumb,
  ruleOfThumbAmong,
  ruleOpinion,
} from './ruleOfThumb.ts';
import { dealWeight, sampleDeal, type Deal } from './sampler.ts';
import { Solver } from './solver.ts';
import { CAP_MS, TUNING } from './tuning.ts';
import type { DecideOptions, Decision, Tuning } from './types.ts';
import {
  corrected,
  gameTable,
  letGoGame,
  letGoValue,
  madeTable,
  shiftFor,
  valueTable,
  type Stakes,
} from './utility.ts';

const solver = new Solver();

interface Run {
  view: SeatView;
  tuning: Tuning;
  k: Knowledge;
  rng: RngState;
  now: () => number;
  start: number;
  capped: boolean;
}

/** What a phase decides: the action, and for the bidder the chances it gives (Decision.estimate, Decision.chance). */
interface Choice {
  action: Action;
  estimate: number | null;
  chance: number | null;
}

const teamMask = (team: number): number => (team === 0 ? 0b0101 : 0b1010);
const partnerOf = (seat: Seat): Seat => ((seat + 2) % 4) as Seat;
const only = (action: Action | null): Choice | null =>
  action === null ? null : { action, estimate: null, chance: null };

/** Who leads to the first trick (spec 5.9 rule 2). */
export function firstLeader(bidder: Seat, trump: Trump, noTrumpLead: 'left' | 'bidder'): Seat {
  return trump === 4 && noTrumpLead === 'left' ? (((bidder + 1) % 4) as Seat) : bidder;
}

/** Deals up to `deals` hands, giving each to `each` with its weight. Returns how many were finished. */
function simulate(run: Run, deals: number, each: (deal: Deal, weight: number) => void): number {
  const deal: Deal = [0, 0, 0, 0, 0];
  for (let i = 0; i < deals; i++) {
    if (run.now() - run.start > CAP_MS) {
      run.capped = true;
      return i;
    }
    sampleDeal(run.k, run.rng, deal);
    each(deal, dealWeight(run.view, run.k, deal, run.tuning));
  }
  return deals;
}

/** Game totals this close, for each unit of weight, are equal: they differ only by rounding. */
const SAME_GAME = 1e-9;

/**
 * The choice among `options` given the weighted totals of each over `weight` of dealt hands: `games` for the game
 * (1 won, -1 lost, 0 neither) and `totals` for the points (spec 7.4 "What is maximised", "Ties"). Only the options
 * whose game total equals the best go on; of those, the ones whose average points are within `tieMargin` of the
 * best go to version 1, which picks among those only.
 */
export function nearBest(
  view: SeatView,
  tieMargin: number,
  options: Action[],
  games: number[],
  totals: number[],
  weight: number,
): Action {
  const bestGame = Math.max(...games);
  const inGame = games.map((g) => g >= bestGame - SAME_GAME * weight);
  const best = Math.max(...totals.filter((_, i) => inGame[i]));
  const near = options.filter((_, i) => inGame[i] && totals[i]! >= best - tieMargin * weight);
  return near.length === 1 ? near[0]! : ruleOfThumbAmong(view, near);
}

function stakesFor(view: SeatView, bid: Bid, bidder: Seat): Stakes {
  return { bid, bidder, scores: view.scores, team: (view.seat % 2) as Team };
}

function playCard(run: Run): Action | null {
  const { view } = run;
  const trump = view.trump as Trump;
  const bidder = view.bidder as Seat;
  const trick = view.tricks[view.tricks.length - 1]!;
  const cards = view.legal.map((a) => (a as { card: Card }).card);
  const stakes = stakesFor(view, view.bid as Bid, bidder);
  const values = valueTable(stakes);
  const results = gameTable(stakes);
  const won = view.tricksWon[bidder % 2]!;
  const totals = cards.map(() => 0);
  const games = cards.map(() => 0);
  let weight = 0;
  const done = simulate(run, run.tuning.dealsPlay, (deal, w) => {
    solver.setup(deal, trump, view.sittingOut, teamMask(bidder % 2));
    const after = solver.afterEach(cards, trick.leader, trick.cards);
    for (let j = 0; j < cards.length; j++) {
      totals[j]! += w * values[won + after[j]!]!;
      games[j]! += w * results[won + after[j]!]!;
    }
    weight += w;
  });
  return done === 0 ? null : nearBest(view, run.tuning.tieMargin, view.legal, games, totals, weight);
}

function discard(run: Run): Action | null {
  const { view } = run;
  const me = view.seat;
  const trump = view.trump as Trump;
  const partner = partnerOf(me);
  const leader = firstLeader(me, trump, view.settings.noTrumpLead);
  const cards = view.legal.map((a) => (a as { card: Card }).card);
  const stakes = stakesFor(view, view.bid as Bid, me);
  const values = valueTable(stakes);
  const results = gameTable(stakes);
  const shift = run.tuning.shiftCard;
  const totals = cards.map(() => 0);
  const games = cards.map(() => 0);
  let weight = 0;
  const hands = [0, 0, 0, 0];
  const done = simulate(run, run.tuning.dealsDiscard, (deal, w) => {
    const give = ruleHandover(deal[partner]!, trump);
    for (let s = 0; s < 4; s++) hands[s] = deal[s]!;
    cards.forEach((card, j) => {
      hands[me] = (run.k.hand & ~(1 << card)) | (1 << give);
      solver.setup(hands, trump, partner, teamMask(me % 2));
      const tricks = solver.best(leader, []);
      totals[j]! += w * corrected(values, tricks, shift);
      games[j]! += w * corrected(results, tricks, shift);
    });
    weight += w;
  });
  return done === 0 ? null : nearBest(view, run.tuning.tieMargin, view.legal, games, totals, weight);
}

function opinion(run: Run): Action | null {
  const { view, tuning } = run;
  const trump = view.trump as Trump;
  const leader = firstLeader(view.bidder as Seat, trump, view.settings.noTrumpLead);
  let yes = 0;
  let weight = 0;
  const done = simulate(run, tuning.dealsOpinion, (deal, w) => {
    solver.setup(deal, trump, view.sittingOut, 1 << view.seat);
    if (solver.best(leader, []) >= 1) yes += w;
    weight += w;
  });
  if (done === 0) return null;
  const share = yes / weight;
  const say = share > tuning.opinionYes ? 'yes' : share < tuning.opinionNo ? 'no' : 'maybe';
  return view.legal.find((a) => a.type === 'opinion' && a.opinion === say) ?? null;
}

function playOrLetGo(run: Run): Action | null {
  const { view, tuning } = run;
  const bidder = view.bidder as Seat;
  const bid = view.bid as Bid;
  const play = view.legal.find((a) => a.type === 'decide' && a.play)!;
  if (bidWinsGame(view.scores, bidder, bid)) return play;
  const trump = view.trump as Trump;
  const leader = firstLeader(bidder, trump, view.settings.noTrumpLead);
  const stakes = stakesFor(view, bid, bidder);
  const values = valueTable(stakes);
  const results = gameTable(stakes);
  const shift = shiftFor(view.mode as Mode, tuning);
  let total = 0;
  let game = 0;
  let weight = 0;
  const done = simulate(run, tuning.dealsDecision, (deal, w) => {
    solver.setup(deal, trump, view.sittingOut, teamMask(bidder % 2));
    const tricks = solver.best(leader, []);
    total += w * corrected(values, tricks, shift);
    game += w * corrected(results, tricks, shift);
    weight += w;
  });
  if (done === 0) return null;
  const plays = (a: Action): boolean => a.type === 'decide' && a.play;
  const games = view.legal.map((a) => (plays(a) ? game : letGoGame(stakes) * weight));
  const totals = view.legal.map((a) => (plays(a) ? total : letGoValue(stakes) * weight));
  return nearBest(view, run.tuning.tieMargin, view.legal, games, totals, weight);
}

const WAYS: Mode[] = ['together', 'card', 'alone'];

/** For the seat to act as bidder: weighted totals of game, points and chance of success, by level, trump and way. */
interface Contracts {
  weight: number;
  /** game[level][trump][way], value[level][trump][way] and chance[level][trump][way]; way 0 together, 1 card, 2 alone. */
  game: number[][][];
  value: number[][][];
  chance: number[][][];
}

function contracts(run: Run, deals: number, levels: Bid[], trumps: Trump[], ways: number[]): Contracts | null {
  const { view, tuning } = run;
  const me = view.seat;
  const partner = partnerOf(me);
  const l = ((me + 1) % 4) as Seat;
  const r = ((me + 3) % 4) as Seat;
  const mask = teamMask(me % 2);
  const cube = (): number[][][] => [0, 1, 2, 3, 4, 5, 6, 7].map(() => [0, 1, 2, 3, 4].map(() => [0, 0, 0]));
  const out: Contracts = { weight: 0, game: cube(), value: cube(), chance: cube() };
  const tables = levels.map((bid) => {
    const stakes = stakesFor(view, bid, me);
    return {
      bid,
      values: valueTable(stakes),
      results: gameTable(stakes),
      made: madeTable(bid),
      letGo: letGoValue(stakes),
      letGoGame: letGoGame(stakes),
      wins: bidWinsGame(view.scores, me, bid),
    };
  });
  const hands = [0, 0, 0, 0];
  const tricks = [0, 0, 0];
  const done = simulate(run, deals, (deal, w) => {
    for (const trump of trumps) {
      const leader = firstLeader(me, trump, view.settings.noTrumpLead);
      for (const way of ways) {
        for (let s = 0; s < 4; s++) hands[s] = deal[s]!;
        if (way === 1)
          hands[me] =
            (run.k.hand & ~(1 << ruleDiscard(run.k.hand, trump))) | (1 << ruleHandover(deal[partner]!, trump));
        solver.setup(hands, trump, way === 0 ? null : partner, mask);
        tricks[way] = solver.best(leader, []);
      }
      const letsGo = trump !== 3 && ruleLetsGo(ruleOpinion(deal[l]!, trump), ruleOpinion(deal[r]!, trump));
      for (const t of tables) {
        for (const way of ways) {
          if ((way === 2) !== (t.bid === 7)) continue;
          const shift = shiftFor(WAYS[way]!, tuning);
          const go = letsGo && !t.wins;
          out.game[t.bid]![trump]![way]! += w * (go ? t.letGoGame : corrected(t.results, tricks[way]!, shift));
          out.value[t.bid]![trump]![way]! += w * (go ? t.letGo : corrected(t.values, tricks[way]!, shift));
          out.chance[t.bid]![trump]![way]! += w * (go ? 1 : corrected(t.made, tricks[way]!, shift));
        }
      }
    }
    out.weight += w;
  });
  return done === 0 ? null : out;
}

/**
 * The best trump and way at one level: the best game total, then the highest points; the first in the order of
 * trumps, then ways, wins a tie. `chance` is its chance of success.
 */
function bestContract(
  c: Contracts,
  bid: Bid,
  trumps: Trump[],
): { trump: Trump; way: number; game: number; value: number; chance: number } {
  const same = SAME_GAME * c.weight;
  let best = { trump: trumps[0]!, way: bid === 7 ? 2 : 0, game: -Infinity, value: -Infinity, chance: 0 };
  for (const trump of trumps) {
    for (const way of bid === 7 ? [2] : [0, 1]) {
      const game = c.game[bid]![trump]![way]!;
      const value = c.value[bid]![trump]![way]!;
      if (game > best.game + same || (game >= best.game - same && value > best.value))
        best = { trump, way, game, value, chance: c.chance[bid]![trump]![way]! / c.weight };
    }
  }
  return best;
}

const ALL_TRUMPS: Trump[] = [0, 1, 2, 3, 4];

function bid(run: Run): Choice | null {
  const { view, tuning } = run;
  const levels = view.legal.flatMap((a) => (a.type === 'bid' ? [a.bid] : []));
  const c = contracts(run, tuning.dealsBid, levels, ALL_TRUMPS, [0, 1, 2]);
  if (c === null) return null;
  const chances = levels.map((level) => bestContract(c, level, ALL_TRUMPS).chance);
  for (let i = levels.length - 1; i >= 0; i--) {
    if (chances[i]! >= tuning.bidThresholds[levels[i]!]!) {
      const action = view.legal.find((a) => a.type === 'bid' && a.bid === levels[i])!;
      return { action, estimate: chances[i]!, chance: null };
    }
  }
  const pass = view.legal.find((a) => a.type === 'pass');
  if (pass !== undefined) return { action: pass, estimate: null, chance: null };
  return { action: view.legal[0]!, estimate: chances[0]!, chance: null };
}

function nameTrump(run: Run): Choice | null {
  const { view, tuning } = run;
  const level = view.bid as Bid;
  const c = contracts(run, tuning.dealsTrump, [level], ALL_TRUMPS, level === 7 ? [2] : [0, 1]);
  if (c === null) return null;
  const best = view.legal.map((a) => bestContract(c, level, [(a as { trump: Trump }).trump]));
  const games = best.map((b) => b.game);
  const totals = best.map((b) => b.value);
  const action = nearBest(view, tuning.tieMargin, view.legal, games, totals, c.weight);
  // On big pepper this is the bidder's last choice: its chance is the one gate 6 checks.
  const chance = level === 7 ? best[view.legal.indexOf(action)]!.chance : null;
  return { action, estimate: null, chance };
}

function partnerOrAlone(run: Run): Choice | null {
  const { view, tuning } = run;
  const level = view.bid as Bid;
  const trump = view.trump as Trump;
  const c = contracts(run, tuning.dealsPartner, [level], [trump], [0, 1]);
  if (c === null) return null;
  const way = (a: Action): number => ((a as { mode: Mode }).mode === 'together' ? 0 : 1);
  const games = view.legal.map((a) => c.game[level]![trump]![way(a)]!);
  const totals = view.legal.map((a) => c.value[level]![trump]![way(a)]!);
  const action = nearBest(view, tuning.tieMargin, view.legal, games, totals, c.weight);
  return { action, estimate: null, chance: c.chance[level]![trump]![way(action)]! / c.weight };
}

/** The simulation player with a given set of numbers. `decide` is this with the numbers that ship. */
export function decideWith(tuning: Tuning, view: SeatView, seed: number, options?: DecideOptions): Decision {
  if (view.legal.length === 0) throw new Error('This seat has nothing to decide');
  if (view.legal.length === 1) return { action: view.legal[0]!, estimate: null, chance: null, note: null };
  const fallback = ruleOfThumb(view);
  if (view.phase === 'handover') return { action: fallback, estimate: null, chance: null, note: null };
  const now = options?.now ?? (() => performance.now());
  try {
    const run: Run = { view, tuning, k: knowledgeOf(view), rng: rngFromNumber(seed), now, start: now(), capped: false };
    let choice: Choice | null;
    if (view.phase === 'bidding') choice = bid(run);
    else if (view.phase === 'trump') choice = nameTrump(run);
    else if (view.phase === 'partner') choice = partnerOrAlone(run);
    else if (view.phase === 'discard') choice = only(discard(run));
    else if (view.phase === 'opinion') choice = only(opinion(run));
    else if (view.phase === 'decision') choice = only(playOrLetGo(run));
    else choice = only(playCard(run));
    const note = run.capped ? 'capped' : null;
    return choice === null
      ? { action: fallback, estimate: null, chance: null, note }
      : { action: choice.action, estimate: choice.estimate, chance: choice.chance, note };
  } catch {
    return { action: fallback, estimate: null, chance: null, note: 'error' };
  }
}

export function decide(view: SeatView, seed: number, options?: DecideOptions): Decision {
  return decideWith(TUNING, view, seed, options);
}
