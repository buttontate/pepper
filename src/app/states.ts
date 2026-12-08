// Prepared games for the unit, component and browser tests. All are built from Deal A of the engine's test kit:
// South (the human) holds JS JC AS KS AH 9D.
import {
  NO_TRUMP,
  applyAction,
  gameFromDeal,
  legalActions,
  type Bid,
  type GameState,
  type Settings,
} from '../engine/index.ts';
import {
  CONTINUE,
  DEAL_A,
  LINE_4_2,
  bid,
  decide,
  discard,
  handover,
  opinion,
  partner,
  pass,
  play,
  playCards,
  run,
  southBids,
  trump,
} from '../engine/testkit.ts';

/** Deal A: South bid 4 in spades with partner along, West said maybe, East chose to play. South leads. */
export const southToLead = (scores?: [number, number]): GameState =>
  run(southBids(4, 0, { scores }), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));
/** The same hand in the middle of trick 2: South led the 9 of diamonds, West played the ace, North is to play. */
export const midTrick = (scores?: [number, number]): GameState => playCards(southToLead(scores), 'JC 10S 9S 9C  9D AD');

/** Deal A with South first to speak. */
export const firstToSpeak = (settings?: Settings): GameState => gameFromDeal({ hands: DEAL_A, dealer: 3, settings });
/** Deal A with South dealing and three passes: South is the forced dealer. */
export const forcedDealer = (): GameState => run(gameFromDeal({ hands: DEAL_A, dealer: 0 }), pass(1), pass(2), pass(3));
/** Deal A after South bid (4 unless told otherwise) and the others passed: South must declare. */
export const southMustDeclare = (level: Bid = 4, settings?: Settings): GameState =>
  run(firstToSpeak(settings), bid(0, level), pass(1), pass(2), pass(3));
/** Deal A with South dealing: West bid (4 unless told otherwise) in hearts with East along, North said maybe, South decides. */
export const southDecides = (level: Bid = 4, scores?: [number, number]): GameState =>
  run(
    gameFromDeal({ hands: DEAL_A, dealer: 0, scores }),
    bid(1, level),
    pass(2),
    pass(3),
    pass(0),
    trump(1, 1),
    partner(1, 'together'),
    opinion(2, 'maybe'),
  );
/**
 * Deal A with North dealing: East bid 4 at no trump with West along, North said maybe and South chose to play.
 * South, on the bidder's left, leads: North's words and South's own stay on the table while South chooses.
 */
export const southDecidedToLead = (): GameState =>
  run(
    gameFromDeal({ hands: DEAL_A, dealer: 2 }),
    bid(3, 4),
    pass(0),
    pass(1),
    pass(2),
    trump(3, NO_TRUMP),
    partner(3, 'together'),
    opinion(2, 'maybe'),
    decide(0, true),
  );
/** South chose to play; West led the king of hearts, North and East played, and South must follow with the ace. */
export const southMustFollow = (): GameState =>
  run(southDecides(), decide(0, true), play(1, 'KH'), play(2, '9H'), play(3, '10D'));
/** Deal A with South dealing: North bid 3 in hearts and takes a card. South must hand one over. */
export const southHandsOver = (): GameState =>
  run(
    gameFromDeal({ hands: DEAL_A, dealer: 0 }),
    pass(1),
    bid(2, 3),
    pass(3),
    pass(0),
    trump(2, 1),
    partner(2, 'card'),
    discard(2, '9S'),
  );
/** South handed over the 9 of diamonds and sits out. */
export const southSitsOut = (): GameState => run(southHandsOver(), handover(0, '9D'));
/** The hand of southToLead played out 4 tricks to 2 and scored: waiting for "Next hand". */
export const handScored = (scores?: [number, number]): GameState =>
  run(playCards(southToLead(scores), LINE_4_2), CONTINUE);
/** South needed 4 at 27 and made it: the game is over, 31 to 7. */
export const gameWon = (): GameState => run(handScored([27, 5]), CONTINUE);
/**
 * Deal A with North dealing, played out by taking the first legal action until the hand is scored: waiting for
 * "Next hand", which deals with East dealing, so South is first to speak.
 */
export const handScoredByNorth = (): GameState => {
  let game = gameFromDeal({ hands: DEAL_A, dealer: 2 });
  while (game.hand.phase !== 'handEnd') game = applyAction(game, legalActions(game)[0]!);
  return game;
};
