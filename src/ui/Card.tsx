import { cardCode, isTrump, suitOf, type Card, type Trump } from '../engine/index.ts';
import { FROM_NORTH_MARK, SUIT_SYMBOLS, bowerMark, cardName, fromNorthName, rankLabel } from '../app/words.ts';
import { cssVars } from './dealTimeline.ts';

export type CardState = 'playable' | 'choosable' | 'dimmed' | 'idle';

const isRed = (card: Card): boolean => suitOf(card) === 1 || suitOf(card) === 2;

/**
 * The rank, the suit symbol and, on a bower, its word, unless `bower` is false (the hand's cards print no bower word).
 * Hidden from speech: the card's name says it all.
 */
export function CardFace({ card, trump, bower = true }: { card: Card; trump: Trump | null; bower?: boolean }) {
  const mark = bower ? bowerMark(card, trump) : null;
  return (
    <span className="face" data-red={isRed(card)} aria-hidden="true">
      <span className="rank">{rankLabel(card)}</span>
      <span className="suit">{SUIT_SYMBOLS[suitOf(card)]}</span>
      {mark !== null && <span className="bower">{mark}</span>}
    </span>
  );
}

/** A new hand's deal, as the human's cards see it: when each lands, in the order dealt, and when all six turn over. */
export interface HandDeal {
  lands: number[];
  turnOver: number;
  turnFor: number;
}

export interface HandProps {
  cards: Card[];
  trump: Trump | null;
  stateOf(card: Card): CardState;
  selected: Card | null;
  fromPartner: Card | null;
  /** While the deal is shown (6.3 step 1): the k-th card dealt lands face down in the k-th place from the left. */
  dealing: HandDeal | null;
  onTap(card: Card): void;
  /**
   * Learn mode's marks (Learn mode 5.2, 5.5): what a card counts, or that it is the one to discard, at its foot. Seen,
   * not heard: the card keeps its name, and the line on the panel says it all.
   */
  marks?: ReadonlyMap<Card, string>;
}

export function Hand({ cards, trump, stateOf, selected, fromPartner, dealing, onTap, marks }: HandProps) {
  const marked = marks !== undefined && marks.size > 0;
  return (
    // A hand with marks keeps room for one at the foot of every card, so that the suits stay level across the hand.
    <div className="hand" data-testid="hand" data-region="hand" data-marks={marked ? true : undefined}>
      {cards.map((card, k) => {
        const state = stateOf(card);
        const fromNorth = card === fromPartner;
        const name = cardName(card, trump);
        const lands = dealing?.lands[k];
        const arriving = dealing !== null && lands !== undefined;
        const mark = marks?.get(card);
        return (
          <button
            key={card}
            type="button"
            className="card"
            data-card={cardCode(card)}
            data-state={state}
            data-selected={card === selected}
            data-trump={trump !== null && isTrump(card, trump) ? true : undefined}
            data-dealing={arriving ? true : undefined}
            style={
              arriving
                ? cssVars({ lands, 'turn-over': dealing.turnOver, 'turn-for': dealing.turnFor }, 'ms')
                : undefined
            }
            aria-pressed={state === 'choosable' ? card === selected : undefined}
            aria-disabled={state === 'dimmed' || state === 'idle'}
            onClick={() => onTap(card)}
          >
            <span className="visually-hidden">{fromNorth ? fromNorthName(name) : name}</span>
            <CardFace card={card} trump={trump} bower={false} />
            {mark !== undefined && (
              <span className="learn-mark" aria-hidden="true">
                {mark}
              </span>
            )}
            {fromNorth && (
              <span className="from-north" aria-hidden="true">
                {FROM_NORTH_MARK}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
