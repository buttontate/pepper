import { useState } from 'react';
import { cardCode, sortHand, type Card, type Seat, type SeatView } from '../engine/index.ts';
import type { Controller, Snapshot } from '../app/controller.ts';
import {
  GAME_TO,
  LABELS,
  LED_WORD,
  MUST_PLAY_CLUBS,
  SCORE_STRIP_OPENS,
  WINS_WORD,
  cardsHeld,
  promptLine,
  scoreLine,
  seatLabel,
  seatNotes,
  trickCardName,
  trickSeats,
  trumpLine,
  whyNotPlayable,
} from '../app/words.ts';
import { CardFace, Hand, type CardState } from './Card.tsx';

export interface TableProps {
  snap: Snapshot;
  controller: Controller;
  covered: boolean;
  onMenu(): void;
  onScoreSheet(): void;
}

/** Where each seat's card lies in the trick: the human below, North above, West left, East right. */
const SPOTS = ['spot-south', 'spot-west', 'spot-north', 'spot-east'];

function SeatBlock({ view, seat }: { view: SeatView; seat: Seat }) {
  const notes = seatNotes(view, seat);
  const held = view.cardCounts[seat] ?? 0;
  return (
    <div
      className={`seat seat-${seat}`}
      data-testid={`seat-${seat}`}
      data-region="seat"
      data-turn={view.toAct === seat}
    >
      <span className="seat-name">{seatLabel(seat)}</span>
      {notes.map((note) => (
        <span key={note} className="seat-note">
          {note}
        </span>
      ))}
      {seat !== 0 && (
        <span className="backs" role="img" aria-label={cardsHeld(held)}>
          {Array.from({ length: held }, (_, i) => (
            <span key={i} className="back" />
          ))}
        </span>
      )}
    </div>
  );
}

function TrickArea({ view }: { view: SeatView }) {
  const trick = view.tricks[view.tricks.length - 1];
  const seats = trick === undefined ? [] : trickSeats(trick, view.sittingOut);
  const noLeadYet = view.tricks.every((t) => t.cards.length === 0);
  return (
    <div className="trick" data-testid="trick-area">
      {trick?.cards.map((card, i) => {
        const seat = seats[i] as Seat;
        const led = i === 0;
        const wins = trick.winner === seat;
        return (
          <span
            key={card}
            role="img"
            className={`card small ${SPOTS[seat]}`}
            aria-label={trickCardName(seat, card, view.trump, led, wins)}
            data-card={cardCode(card)}
            data-led={led}
            data-wins={wins}
          >
            <CardFace card={card} trump={view.trump} />
            {led && <span className="tag">{LED_WORD}</span>}
            {wins && <span className="tag">{WINS_WORD}</span>}
          </span>
        );
      })}
      {view.trump === 3 && noLeadYet && <p className="notice">{MUST_PLAY_CLUBS}</p>}
    </div>
  );
}

export function Table({ snap, controller, covered, onMenu, onScoreSheet }: TableProps) {
  const view = snap.view as SeatView;
  // The reason a card was refused belongs to the view it was tapped in: a new view clears it.
  const [refused, setRefused] = useState<{ view: SeatView; card: Card } | null>(null);
  const myTurnToPlay = view.phase === 'play' && view.toAct === view.seat;
  const playFor = (card: Card) => view.legal.find((a) => a.type === 'play' && a.card === card);

  const stateOf = (card: Card): CardState => {
    if (!myTurnToPlay) return 'idle';
    return playFor(card) === undefined ? 'dimmed' : 'playable';
  };
  const onTap = (card: Card) => {
    const action = myTurnToPlay ? playFor(card) : undefined;
    if (action !== undefined) controller.act(action);
    else if (view.phase === 'play') setRefused({ view, card });
  };
  const prompt = refused !== null && refused.view === view ? whyNotPlayable(view, refused.card) : promptLine(view);
  const showTrick = view.phase === 'play' || view.phase === 'trickEnd';

  return (
    <div className="table" data-testid="table" data-phase={view.phase} data-covered={covered}>
      <div className="strip" data-region="strip">
        <button type="button" className="strip-score" data-testid="score-strip" onClick={onScoreSheet}>
          {scoreLine(view.scores)}
          <span className="visually-hidden">{SCORE_STRIP_OPENS}</span>
        </button>
        <span className="game-to">{GAME_TO}</span>
        <button type="button" className="strip-menu" data-testid="menu-button" onClick={onMenu}>
          {LABELS.menu}
        </button>
      </div>
      <div className="area-north">
        <SeatBlock view={view} seat={2} />
      </div>
      <div className="area-west">
        <SeatBlock view={view} seat={1} />
      </div>
      <div className="centre" data-testid="centre" data-region="centre">
        {showTrick && <TrickArea view={view} />}
      </div>
      <div className="area-east">
        <SeatBlock view={view} seat={3} />
      </div>
      <div className="area-side">
        <SeatBlock view={view} seat={0} />
        <p className="trump-line" data-testid="trump-line" data-region="trump">
          {trumpLine(view)}
        </p>
        <Hand
          cards={sortHand(view.hand, view.trump)}
          trump={view.trump}
          stateOf={stateOf}
          selected={null}
          fromPartner={view.bidder === 0 ? view.handedOver : null}
          onTap={onTap}
        />
        <p className="prompt" data-testid="prompt" data-region="prompt">
          {prompt}
        </p>
      </div>
    </div>
  );
}
