import { cardCode, suitOf, type Card, type Trump } from '../engine/index.ts';
import { FROM_NORTH_MARK, SUIT_SYMBOLS, bowerMark, cardName, fromNorthName, rankLabel } from '../app/words.ts';

export type CardState = 'playable' | 'choosable' | 'dimmed' | 'idle';

const isRed = (card: Card): boolean => suitOf(card) === 1 || suitOf(card) === 2;

/** The rank, the suit symbol and, on a bower, its word. Hidden from speech: the card's name says it all. */
export function CardFace({ card, trump }: { card: Card; trump: Trump | null }) {
  const mark = bowerMark(card, trump);
  return (
    <span className="face" data-red={isRed(card)} aria-hidden="true">
      <span className="rank">{rankLabel(card)}</span>
      <span className="suit">{SUIT_SYMBOLS[suitOf(card)]}</span>
      {mark !== null && <span className="bower">{mark}</span>}
    </span>
  );
}

export interface HandProps {
  cards: Card[];
  trump: Trump | null;
  stateOf(card: Card): CardState;
  selected: Card | null;
  fromPartner: Card | null;
  onTap(card: Card): void;
}

export function Hand({ cards, trump, stateOf, selected, fromPartner, onTap }: HandProps) {
  return (
    <div className="hand" data-testid="hand" data-region="hand">
      {cards.map((card) => {
        const state = stateOf(card);
        const fromNorth = card === fromPartner;
        const name = cardName(card, trump);
        return (
          <button
            key={card}
            type="button"
            className="card"
            data-card={cardCode(card)}
            data-state={state}
            data-selected={card === selected}
            aria-pressed={state === 'choosable' ? card === selected : undefined}
            aria-disabled={state === 'dimmed' || state === 'idle'}
            onClick={() => onTap(card)}
          >
            <span className="visually-hidden">{fromNorth ? fromNorthName(name) : name}</span>
            <CardFace card={card} trump={trump} />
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
