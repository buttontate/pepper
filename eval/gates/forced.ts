import { readFileSync } from 'node:fs';
import {
  applyAction,
  decisionSeed,
  gameFromDeal,
  parseCard,
  parseCards,
  tricksPromised,
  viewFor,
  type Action,
  type Bid,
  type Card,
  type GameState,
  type Seat,
  type SeatView,
  type Settings,
  type Team,
  type Trump,
} from '../../src/engine/index.ts';
import { TABLES, cardsOf, maskOf } from '../../src/bots/bits.ts';
import { knowledgeOf } from '../../src/bots/knowledge.ts';
import { Solver } from '../../src/bots/solver.ts';
import { valueTable } from '../../src/bots/utility.ts';
import { firstLeader } from '../../src/bots/simulation.ts';
import { simulation } from '../players.ts';

/** One entry of eval/positions/forced.json (spec 7.5 gate 9). */
export interface ForcedPosition {
  name: string;
  /** How the best action is proved. */
  proof: 'sure-tricks' | 'game-ending' | 'enumerated';
  /** The four hands as dealt, South first, separated by '/'. */
  deal: string;
  dealer: Seat;
  scores: [number, number];
  settings: Settings;
  human: Seat | null;
  /** What happened before the position, one word for each action, in order. */
  line: string;
  seat: Seat;
  /** The provably best action, as one word. */
  best: string;
}

const CONTINUE: Action = { type: 'continue' };
const TRUMPS = 'SHDCN';

/** The action a word stands for, made by whoever is to act: '-' or a level; S H D C N; together or card; a card; yes, maybe or no; play or letgo. */
export function actionOf(g: GameState, word: string): Action {
  const seat = g.hand.toAct as Seat;
  switch (g.hand.phase) {
    case 'bidding':
      return word === '-' ? { type: 'pass', seat } : { type: 'bid', seat, bid: Number(word) as Bid };
    case 'trump':
      return { type: 'trump', seat, trump: TRUMPS.indexOf(word) as Trump };
    case 'partner':
      return { type: 'partner', seat, mode: word as 'together' | 'card' };
    case 'discard':
      return { type: 'discard', seat, card: parseCard(word) };
    case 'handover':
      return { type: 'handover', seat, card: parseCard(word) };
    case 'opinion':
      return { type: 'opinion', seat, opinion: word as 'yes' | 'maybe' | 'no' };
    case 'decision':
      return { type: 'decide', seat, play: word === 'play' };
    default:
      return { type: 'play', seat, card: parseCard(word) };
  }
}

/** The game at the position: the deal, then the line, with `continue` sent after each finished trick. */
export function stateOf(p: ForcedPosition): GameState {
  let g = gameFromDeal({
    hands: p.deal.split('/').map((h) => parseCards(h.trim())),
    dealer: p.dealer,
    settings: p.settings,
    human: p.human,
    scores: p.scores,
  });
  for (const word of p.line.split(' ').filter((w) => w !== '')) {
    g = applyAction(g, actionOf(g, word));
    if (g.hand.phase === 'trickEnd') g = applyAction(g, CONTINUE);
  }
  return g;
}

/** Every way the cards a seat cannot see may lie, given what it knows for certain: masks for seats 0 to 3, then the cards out of play. */
export function layouts(view: SeatView): number[][] {
  const k = knowledgeOf(view);
  const cards = cardsOf(k.unseen);
  const room = [...k.need, k.pile];
  const deal = [0, 0, 0, 0, 0];
  deal[k.seat] = k.hand;
  const out: number[][] = [];
  const place = (i: number): void => {
    if (i === cards.length) {
      out.push([...deal]);
      return;
    }
    const c = cards[i]!;
    for (let holder = 0; holder < 5; holder++) {
      if (room[holder] === 0 || (holder < 4 && ((k.allowed[holder]! >>> c) & 1) === 0)) continue;
      room[holder]!--;
      deal[holder]! |= 1 << c;
      place(i + 1);
      deal[holder]! &= ~(1 << c);
      room[holder]!++;
    }
  };
  place(0);
  return out;
}

const solver = new Solver();

/**
 * For a card to play: the legal card that is at least as good as every other on every layout and better on
 * at least a fifth of them, with both sides playing their best from there. null when there is none.
 */
export function provenCard(view: SeatView): { best: Card | null; layouts: number } {
  const trump = view.trump as Trump;
  const bidder = view.bidder as Seat;
  const trick = view.tricks[view.tricks.length - 1]!;
  const cards = view.legal.map((a) => (a as { card: Card }).card);
  const values = valueTable({ bid: view.bid as Bid, bidder, scores: view.scores, team: (view.seat % 2) as Team });
  const won = view.tricksWon[bidder % 2]!;
  const all = layouts(view);
  const never = cards.map(() => cards.map(() => true)); // never[a][b]: a is never worse than b
  const better = cards.map(() => cards.map(() => 0)); // better[a][b]: layouts on which a beats b
  for (const deal of all) {
    solver.setup(deal, trump, view.sittingOut, bidder % 2 === 0 ? 0b0101 : 0b1010);
    const after = solver.afterEach(cards, trick.leader, trick.cards).map((tricks) => values[won + tricks]!);
    for (let a = 0; a < cards.length; a++) {
      for (let b = 0; b < cards.length; b++) {
        if (after[a]! < after[b]!) never[a]![b] = false;
        if (after[a]! > after[b]!) better[a]![b]!++;
      }
    }
  }
  // With no layouts, or a single legal card, every comparison would hold vacuously: that proves nothing.
  const best =
    all.length === 0 || cards.length < 2
      ? -1
      : cards.findIndex((_, a) =>
          cards.every((_, b) => a === b || (never[a]![b]! && better[a]![b]! * 5 >= all.length)),
        );
  return { best: best < 0 ? null : cards[best]!, layouts: all.length };
}

export function loadForced(): ForcedPosition[] {
  return JSON.parse(readFileSync(new URL('../positions/forced.json', import.meta.url), 'utf8')) as ForcedPosition[];
}

/** Proves again that `best` is the best action of a stored position, by the kind of proof it names. */
export function proved(p: ForcedPosition): boolean {
  const g = stateOf(p);
  if (g.hand.toAct !== p.seat) return false;
  const view = viewFor(g, p.seat);
  const best = actionOf(g, p.best);
  if (p.proof === 'enumerated') return best.type === 'play' && provenCard(view).best === best.card;
  if (p.proof === 'sure-tricks') {
    // The six highest trumps of a suit: in a suit the bidder leads, and every lead is the highest card left.
    const hand = maskOf(view.hand);
    return (
      best.type === 'bid' &&
      best.bid === 7 &&
      [0, 1, 2, 3].some((t) => hand === maskOf(TABLES[t]!.order[t]!.slice(0, 6)))
    );
  }
  // game-ending: letting go ends the game against the seat's side; on the cards as dealt, playing does not.
  const h = g.hand;
  const side = ((h.bidder as Seat) % 2) as Team;
  const letGo = applyAction(g, { type: 'decide', seat: p.seat, play: false });
  solver.setup(h.hands.map(maskOf), h.trump as Trump, h.sittingOut, side === 0 ? 0b0101 : 0b1010);
  const leader = firstLeader(h.bidder as Seat, h.trump as Trump, h.settings.noTrumpLead);
  return (
    best.type === 'decide' &&
    best.play &&
    letGo.winner === side &&
    solver.best(leader, []) < tricksPromised(h.bid as Bid)
  );
}

/** Does the player that ships pick the best action? */
export function picked(p: ForcedPosition): boolean {
  const g = stateOf(p);
  const d = simulation()(viewFor(g, p.seat), decisionSeed(g, p.seat));
  return d.note === null && JSON.stringify(d.action) === JSON.stringify(actionOf(g, p.best));
}
