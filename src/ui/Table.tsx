import { useEffect, useState, type MouseEvent } from 'react';
import { cardCode, sortHand, type Card, type Seat, type SeatView } from '../engine/index.ts';
import type { Controller, Snapshot } from '../app/controller.ts';
import { bidTip, discardTip, partnerTip, trumpTip, type Tip } from '../app/learn.ts';
import {
  GAME_TO,
  LABELS,
  LEARN,
  LED_WORD,
  MUST_PLAY_CLUBS,
  SCORE_STRIP_OPENS,
  TAP_TO_CARRY_ON,
  WINS_WORD,
  cardsHeld,
  dealsLine,
  markText,
  promptLine,
  seatLabel,
  seatNoteItems,
  seatSpeech,
  trickCardName,
  trickSeats,
  teamOf,
  trumpKey,
  trumpLineParts,
  whyNotPlayable,
} from '../app/words.ts';
import { CardFace, Hand, type CardState } from './Card.tsx';
import { DealShow } from './DealShow.tsx';
import { cssVars, dealTimeline, type DealTimeline } from './dealTimeline.ts';
import { draftActions, startDraft, type Draft } from './draft.ts';
import {
  BidPanel,
  CarryOnPanel,
  DeclarePanel,
  DecidePanel,
  GameOverPanel,
  HandOverPanel,
  ResultPanel,
  StoryPanel,
} from './Panels.tsx';
import { ScoreSpans } from './ScoreSpans.tsx';

export interface TableProps {
  snap: Snapshot;
  controller: Controller;
  covered: boolean;
  onMenu(): void;
  onScoreSheet(): void;
  onNewGame(): void;
  /** Opens the explanation of Learn mode's tip (Learn mode 5.6). */
  onWhy(tip: Tip): void;
}

/** Where each seat's card lies in the trick: the human below, North above, West left, East right. */
const SPOTS = ['spot-south', 'spot-west', 'spot-north', 'spot-east'];

/**
 * How long, in milliseconds, the centre holds back taps after a tap on one of its buttons, or a tap on the table that
 * ends the deal or carries the game on, so that the second tap of a double tap never lands on the panel the first one
 * brought up: "Carry on" or "Next hand" bring up the bids, "Little pepper" its confirmation, a trump the choice of
 * partner. Phones wait about 300 ms for a second tap before taking a first one as a single tap, so a double tap's
 * second tap comes sooner than this; nobody sees a new panel, reads it and chooses in 400 ms.
 */
export const SETTLE_MS = 400;

/**
 * `deal`: the deal being shown, if any (6.3 step 1). While it plays nobody's turn is marked, since nobody may act yet,
 * and the seat's backs fill up as its cards land.
 */
function SeatBlock({ view, seat, deal }: { view: SeatView; seat: Seat; deal: DealTimeline | null }) {
  const notes = seatNoteItems(view, seat);
  const said = seatSpeech(view, seat);
  const held = view.cardCounts[seat] ?? 0;
  const lands = deal?.lands[seat];
  return (
    <div
      className={`seat seat-${seat}`}
      data-testid={`seat-${seat}`}
      data-region="seat"
      data-team={teamOf(seat)}
      data-turn={deal === null && view.toAct === seat}
    >
      <span className="seat-name">{seatLabel(seat)}</span>
      {notes.map((note) => (
        <span
          key={note.kind}
          className="seat-note"
          data-note={note.kind}
          data-pepper={note.kind === 'bid' && (view.calls[seat] === 6 || view.calls[seat] === 7) ? true : undefined}
        >
          {note.kind === 'dealer' ? (
            <>
              <span className="dealer-button" aria-hidden="true">
                D
              </span>
              <span className="visually-hidden">{note.text}</span>
            </>
          ) : (
            note.text
          )}
        </span>
      ))}
      {said !== null && (
        <span className="speech">
          <q>{said}</q>
        </span>
      )}
      {seat !== 0 && (
        <span className="backs" role="img" aria-label={cardsHeld(held)}>
          {Array.from({ length: held }, (_, i) => {
            const at = lands?.[i];
            return (
              <span
                key={i}
                className="back"
                data-dealing={at === undefined ? undefined : true}
                style={at === undefined ? undefined : cssVars({ lands: at }, 'ms')}
              />
            );
          })}
        </span>
      )}
    </div>
  );
}

/** Six slots between US and THEM: our tricks fill from the left, theirs from the right. The words carry the count. */
function Tracker({ tricks }: { tricks: [number, number] }) {
  return (
    <span className="tracker" aria-hidden="true">
      <span className="tr-label">Us</span>
      {Array.from({ length: 6 }, (_, i) => (
        <span key={i} className="slot" data-filled={i < tricks[0] ? 'us' : i >= 6 - tricks[1] ? 'them' : undefined} />
      ))}
      <span className="tr-label">Them</span>
    </span>
  );
}

function TrumpLine({ view }: { view: SeatView }) {
  const parts = trumpLineParts(view);
  // The suit is drawn larger than the word, and red for hearts and diamonds, so it reads at a glance.
  const key = view.trump === null ? null : trumpKey(view.trump);
  return (
    <p className="trump-line" data-testid="trump-line" data-region="trump">
      {parts !== null && (
        <>
          <span className="trump-head">
            {key === null || key.symbol === '' ? (
              parts.head
            ) : (
              <>
                Trump{' '}
                <span className="tl-suit" data-red={key.red}>
                  {key.symbol}
                </span>
              </>
            )}
          </span>
          {parts.tricks !== null && (
            <>
              <span className="tl-dot"> · </span>
              <span className="tl-tricks">
                tricks: <span className="tl-us">Us {parts.tricks[0]}</span>,{' '}
                <span className="tl-them">Them {parts.tricks[1]}</span>
              </span>
              <Tracker tricks={parts.tricks} />
            </>
          )}
        </>
      )}
    </p>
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

/**
 * Learn mode's tip for the bidder's call on show (Learn mode 5.2 to 5.5): the bid on the human's turn to call, and
 * through a declaration the step the draft is at, the trump drafted ruling the discard. Null at any other time.
 */
function tipFor(view: SeatView, draft: Draft, declaring: boolean): Tip | null {
  if (view.phase === 'bidding') return bidTip(view);
  if (!declaring) return null;
  if (draft.step === 'trump') return trumpTip(view);
  if (draft.step === 'partner') return partnerTip(view);
  const trump = draft.trump ?? view.trump;
  return trump === null ? null : discardTip(view, trump);
}

/**
 * The marks on the hand's cards for a tip: at the bid and trump steps what each card counts toward the tip's trump
 * (Learn mode 5.2, 5.3), and at the discard the card to discard (5.5). None at partner or a card (5.4).
 */
function marksFor(tip: Tip | null): ReadonlyMap<Card, string> | undefined {
  if (tip === null || tip.step === 'partner') return undefined;
  if (tip.step === 'discard') return new Map([[tip.card, LEARN.discardMark]]);
  return new Map(
    tip.best.lines.filter((line) => line.halves > 0).map((line) => [line.card, markText(line.halves as 1 | 2)]),
  );
}

export function Table({ snap, controller, covered, onMenu, onScoreSheet, onNewGame, onWhy }: TableProps) {
  const view = snap.view as SeatView;
  // The reason a card was refused belongs to the view it was tapped in: a new view clears it.
  const [refused, setRefused] = useState<{ view: SeatView; card: Card } | null>(null);
  const [draftState, setDraftState] = useState<Draft>(() => startDraft(view));
  // A draft belongs to one hand: a new hand starts a new one (adjusted during render, not in an effect).
  let draft = draftState;
  if (draftState.hand !== view.handNumber) {
    draft = startDraft(view);
    setDraftState(draft);
  }
  const [handedOver, setHandedOver] = useState<{ hand: number; card: Card } | null>(null);
  // True for SETTLE_MS after a tap that may have brought up a new panel. Nothing shows it: the centre only holds back
  // taps, and marks itself aria-disabled meanwhile, for assistive technology and so that the browser tests' clicks wait.
  const [settling, setSettling] = useState(false);
  useEffect(() => {
    if (!settling) return;
    const timer = setTimeout(() => setSettling(false), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [settling]);
  // Only a finger's tap counts: a key press's click counts no taps in `detail`, and a second key press cannot land on
  // the new panel, since the focus does not move onto it by itself.
  const settle = (event: MouseEvent) => {
    if (event.detail > 0) setSettling(true);
  };
  const mine = view.toAct === view.seat;
  const declaring =
    mine &&
    view.bidder === view.seat &&
    (view.phase === 'trump' || view.phase === 'partner' || view.phase === 'discard');
  const discarding = declaring && draft.step === 'discard';
  const handingOver = mine && view.phase === 'handover';
  const picked = handedOver !== null && handedOver.hand === view.handNumber ? handedOver.card : null;
  const choosing = discarding || handingOver;
  const myTurnToPlay = view.phase === 'play' && view.toAct === view.seat;
  const playFor = (card: Card) => view.legal.find((a) => a.type === 'play' && a.card === card);

  const stateOf = (card: Card): CardState => {
    // A tap only carries a picked-up game on, so no card promises to play.
    if (snap.waitingForTap) return 'idle';
    if (choosing) return 'choosable';
    if (!myTurnToPlay) return 'idle';
    return playFor(card) === undefined ? 'dimmed' : 'playable';
  };
  const onTap = (card: Card) => {
    if (snap.waitingForTap) return;
    if (discarding) {
      setDraftState({ ...draft, discard: card });
      return;
    }
    if (handingOver) {
      setHandedOver({ hand: view.handNumber, card });
      return;
    }
    const action = myTurnToPlay ? playFor(card) : undefined;
    if (action !== undefined) controller.act(action);
    else if (view.phase === 'play') setRefused({ view, card });
  };
  // The deal of this hand, while the controller shows it (6.3 step 1); never over a picked-up game awaiting a tap.
  const showing = snap.showingDeal;
  const deal =
    showing !== null && showing.hand === view.handNumber && !snap.waitingForTap
      ? dealTimeline(view.dealer, showing.ms)
      : null;
  const prompt =
    deal !== null
      ? dealsLine(view.dealer)
      : snap.waitingForTap
        ? TAP_TO_CARRY_ON
        : refused !== null && refused.view === view
          ? whyNotPlayable(view, refused.card)
          : promptLine(view);
  // A tap anywhere on the table, except the strip, ends a deal being shown; except the strip and the panel's own
  // button, it carries a picked-up game on. Either way, the centre then settles.
  const onTableTap = (event: MouseEvent) => {
    const target = event.target as Element;
    if (deal !== null) {
      if (target.closest('.strip') === null) {
        controller.endDeal();
        settle(event);
      }
      return;
    }
    if (!snap.waitingForTap) return;
    if (target.closest('.strip, [data-testid="carry-on"]') !== null) return;
    controller.carryOn();
    settle(event);
  };
  const sitsOutUnfinished = view.sittingOut === view.seat && view.phase !== 'handEnd' && view.phase !== 'gameOver';
  const showTrick = !snap.waitingForTap && (view.phase === 'play' || view.phase === 'trickEnd');
  const sendDeclaration = (final: Draft = draft) => {
    const actions = draftActions(view, final);
    if (actions !== null) controller.actAll(actions);
  };
  const sendHandOver = () => {
    const action = view.legal.find((a) => a.type === 'handover' && a.card === picked);
    if (action !== undefined) controller.act(action);
  };
  const beforeLead = ['bidding', 'trump', 'partner', 'discard', 'handover', 'opinion', 'decision'].includes(view.phase);
  const handTrump = declaring ? (draft.trump ?? view.trump) : view.trump;
  // Learn mode tips only over its own panel: never while a deal is shown or a picked-up game waits for a tap.
  const tip = snap.prefs.learn && deal === null && !snap.waitingForTap ? tipFor(view, draft, declaring) : null;
  const learn = tip === null ? undefined : { tip, onWhy: () => onWhy(tip) };
  let panel = null;
  if (deal !== null) {
    // The centre shows the deal, not a panel, even when the first call is the human's (6.3 step 1).
  } else if (snap.waitingForTap) {
    panel = <CarryOnPanel view={view} notice={snap.notice} onCarryOn={() => controller.carryOn()} />;
  } else if (view.phase === 'gameOver') {
    panel = (
      <GameOverPanel view={view} onNewGame={onNewGame} onScoreSheet={onScoreSheet} onHome={() => controller.goHome()} />
    );
  } else if (view.phase === 'handEnd') panel = <ResultPanel view={view} onNext={() => controller.nextHand()} />;
  else if (mine && view.phase === 'bidding') {
    panel = <BidPanel view={view} onCall={(a) => controller.act(a)} learn={learn} />;
  } else if (declaring) {
    panel = (
      <DeclarePanel view={view} draft={draft} onDraft={setDraftState} onConfirm={sendDeclaration} learn={learn} />
    );
  } else if (handingOver) panel = <HandOverPanel card={picked} onConfirm={sendHandOver} />;
  else if (mine && view.phase === 'decision') panel = <DecidePanel view={view} onDecide={(a) => controller.act(a)} />;
  else if (beforeLead) panel = <StoryPanel view={view} />;

  return (
    <div
      className="table"
      data-testid="table"
      data-phase={view.phase}
      data-covered={covered}
      data-learn-mode={snap.prefs.learn ? true : undefined}
      onClick={onTableTap}
    >
      <div className="strip" data-region="strip">
        <button type="button" className="strip-score" data-testid="score-strip" onClick={onScoreSheet}>
          <ScoreSpans scores={view.scores} />
          <span className="visually-hidden">{SCORE_STRIP_OPENS}</span>
        </button>
        <span className="game-to">{GAME_TO}</span>
        <button type="button" className="strip-menu" data-testid="menu-button" onClick={onMenu}>
          <span className="menu-icon" aria-hidden="true" />
          {LABELS.menu}
        </button>
      </div>
      <div className="area-north">
        <SeatBlock view={view} seat={2} deal={deal} />
      </div>
      <div className="area-west">
        <SeatBlock view={view} seat={1} deal={deal} />
      </div>
      <div
        className="centre"
        data-testid="centre"
        data-region="centre"
        aria-disabled={settling || undefined}
        onClickCapture={(event) => {
          // A tap while the centre settles is the second of a double tap: it goes no further.
          if (settling && event.detail > 0) event.stopPropagation();
        }}
        onClick={(event) => {
          // Each of the centre's buttons brings up a new panel or a new step, or sends a choice: the centre settles.
          if ((event.target as Element).closest('button') !== null) settle(event);
        }}
      >
        {showTrick && <TrickArea view={view} />}
        {!showTrick && panel}
      </div>
      <div className="area-east">
        <SeatBlock view={view} seat={3} deal={deal} />
      </div>
      <div className="area-side">
        <SeatBlock view={view} seat={0} deal={deal} />
        <TrumpLine view={view} />
        {sitsOutUnfinished ? (
          <div className="hand" data-testid="hand" data-region="hand">
            <button
              type="button"
              className="btn"
              onClick={(event) => {
                // One press does both: carry on a picked-up game, then skip.
                event.stopPropagation();
                if (snap.waitingForTap) controller.carryOn();
                controller.skipToResult();
              }}
            >
              {LABELS.skipToResult}
            </button>
          </div>
        ) : (
          <Hand
            cards={sortHand(view.hand, handTrump)}
            trump={handTrump}
            stateOf={stateOf}
            selected={discarding ? draft.discard : handingOver ? picked : null}
            fromPartner={view.bidder === 0 ? view.handedOver : null}
            dealing={
              deal === null ? null : { lands: deal.lands[0] ?? [], turnOver: deal.turnOver, turnFor: deal.turnFor }
            }
            onTap={onTap}
            marks={marksFor(tip)}
          />
        )}
        <p className="prompt" data-testid="prompt" data-region="prompt">
          {prompt}
        </p>
      </div>
      {deal !== null && showing !== null && <DealShow key={view.handNumber} dealer={view.dealer} ms={showing.ms} />}
    </div>
  );
}
