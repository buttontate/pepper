import { gameWinner, scoreHand, tricksPromised, type Bid, type Mode, type Seat, type Team } from '../engine/index.ts';
import type { Tuning } from './types.ts';

export interface Stakes {
  bid: Bid;
  bidder: Seat;
  scores: [number, number];
  /** The team whose point of view the value takes. */
  team: Team;
}

/** The points of `stakes.team` less those of the other team, and 1, -1 or 0 as the hand wins, loses or leaves the game. */
function outcome(stakes: Stakes, bidding: number, other: number): { points: number; game: number } {
  const side = (stakes.bidder % 2) as Team;
  const points: [number, number] = side === 0 ? [bidding, other] : [other, bidding];
  const winner = gameWinner([stakes.scores[0] + points[0], stakes.scores[1] + points[1]]);
  return {
    points: points[stakes.team] - points[1 - stakes.team]!,
    game: winner === null ? 0 : winner === stakes.team ? 1 : -1,
  };
}

const played = (stakes: Stakes, tricks: number) => {
  const { bidding, other } = scoreHand({
    bid: stakes.bid,
    letGo: false,
    bidderTricks: tricks,
    otherTricks: 6 - tricks,
  });
  return outcome(stakes, bidding, other);
};
const lettingGo = (stakes: Stakes) => {
  const { bidding, other } = scoreHand({ bid: stakes.bid, letGo: true, bidderTricks: 0, otherTricks: 0 });
  return outcome(stakes, bidding, other);
};

/** The points for the team less the points for the other team when the hand is played and the bidding side takes `tricks`. */
export function playedValue(stakes: Stakes, tricks: number): number {
  return played(stakes, tricks).points;
}

/** 1 when that result wins the game for the team, -1 when it loses it, 0 when the game goes on. */
export function playedGame(stakes: Stakes, tricks: number): number {
  return played(stakes, tricks).game;
}

/** The points difference when the other team lets the bid go. */
export function letGoValue(stakes: Stakes): number {
  return lettingGo(stakes).points;
}

/** The game result when the other team lets the bid go: 1, -1 or 0. */
export function letGoGame(stakes: Stakes): number {
  return lettingGo(stakes).game;
}

/** playedValue for 0 to 6 tricks. */
export function valueTable(stakes: Stakes): number[] {
  return [0, 1, 2, 3, 4, 5, 6].map((tricks) => playedValue(stakes, tricks));
}

/** playedGame for 0 to 6 tricks. */
export function gameTable(stakes: Stakes): number[] {
  return [0, 1, 2, 3, 4, 5, 6].map((tricks) => playedGame(stakes, tricks));
}

/** 1 where the bid is made, 0 where it is set, for 0 to 6 tricks. */
export function madeTable(bid: Bid): number[] {
  return [0, 1, 2, 3, 4, 5, 6].map((tricks) => (tricks >= tricksPromised(bid) ? 1 : 0));
}

/** The correction for the known bias: mixes table[tricks] with the entry one trick lower (shift > 0) or higher (shift < 0). */
export function corrected(table: readonly number[], tricks: number, shift: number): number {
  const here = table[tricks]!;
  if (shift >= 0) return (1 - shift) * here + shift * table[Math.max(tricks - 1, 0)]!;
  return (1 + shift) * here - shift * table[Math.min(tricks + 1, 6)]!;
}

/** shiftTogether, shiftCard or shiftAlone. */
export function shiftFor(mode: Mode, tuning: Tuning): number {
  return mode === 'together' ? tuning.shiftTogether : mode === 'card' ? tuning.shiftCard : tuning.shiftAlone;
}
