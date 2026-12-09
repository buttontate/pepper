import { useState } from 'react';
import type { Action, Bid, Call, Card, SeatView, Trump } from '../engine/index.ts';
import type { Tip } from '../app/learn.ts';
import {
  BIG_PEPPER_ALONE,
  BRING_PARTNER,
  CHOOSE_DISCARD,
  CHOOSE_HAND_OVER,
  LABELS,
  LEARN,
  PASS,
  TAKE_A_CARD,
  TAKE_A_CARD_NOTE,
  bidButton,
  bidPrompt,
  bidToBeat,
  chosenTrump,
  decideOptions,
  discardButton,
  gameOverLine,
  handOverButton,
  learnLine,
  pepperConfirm,
  resultWords,
  thisHandLines,
  trumpKey,
  trumpNote,
  whereThingsStand,
} from '../app/words.ts';
import { Chili } from './Chili.tsx';
import type { Draft } from './draft.ts';
import { ScoreSpans } from './ScoreSpans.tsx';

const TRUMPS: Trump[] = [0, 1, 2, 3, 4];

/** Sentences set one after another in a paragraph, with a space between. */
function Lines({ lines }: { lines: string[] }) {
  return (
    <p className="panel-text">
      {lines.map((line, i) => (
        <span key={i} className="line">
          {line}{' '}
        </span>
      ))}
    </p>
  );
}

/** Learn mode's tip for the step a panel shows (Learn mode 5.2 to 5.5), and what a tap on its line does. */
export interface PanelLearn {
  tip: Tip;
  onWhy(): void;
}

/**
 * Learn mode's line, above the keys: the label, the tip in a few words, and "Why?", which opens the explanation. The
 * whole line is the button, so that it is easy to hit; all three parts are in its name.
 */
function LearnLine({ learn }: { learn: PanelLearn }) {
  return (
    <button type="button" className="learn-line" data-testid="learn-line" onClick={() => learn.onWhy()}>
      <span className="learn-label">{LEARN.label}</span> <span className="learn-text">{learnLine(learn.tip)}</span>{' '}
      <span className="learn-why">{LEARN.why}</span>
    </button>
  );
}

/** The key Learn mode suggests carries a ring (Learn mode 5.2 to 5.4); no key changes its name. */
const ringIf = (picked: boolean): 'pick' | undefined => (picked ? 'pick' : undefined);
const callOf = (action: Action): Call | null =>
  action.type === 'bid' ? action.bid : action.type === 'pass' ? 'pass' : null;

export function BidPanel({
  view,
  onCall,
  learn,
}: {
  view: SeatView;
  onCall(action: Action): void;
  learn?: PanelLearn;
}) {
  const [pepper, setPepper] = useState<6 | 7 | null>(null);
  const suggested = learn?.tip.step === 'bid' ? learn.tip.call : null;
  const bids = view.legal.filter((a): a is Extract<Action, { type: 'bid' }> => a.type === 'bid');
  if (pepper !== null) {
    const words = pepperConfirm(pepper);
    const action = bids.find((a) => a.bid === pepper);
    return (
      <div className="panel" data-testid="pepper-confirm">
        <p className="panel-text">{words.stakes}</p>
        <div className="panel-row">
          <button
            type="button"
            className="choice primary"
            data-call={pepper === 6 ? 'little' : 'big'}
            data-bid={pepper}
            onClick={() => action !== undefined && onCall(action)}
          >
            <span className="call-label">
              <Chili n={pepper === 6 ? 1 : 2} />
              <span>{words.confirm}</span>
            </span>
          </button>
          <button type="button" className="choice ghost" onClick={() => setPepper(null)}>
            {words.back}
          </button>
        </div>
      </div>
    );
  }
  const plain = view.legal.filter((a) => a.type === 'pass' || (a.type === 'bid' && a.bid < 6));
  const peppers = bids.filter((a) => a.bid >= 6);
  const beat = bidToBeat(view);
  const lines = bidPrompt(view);
  return (
    <div className="panel" data-testid="bid-panel">
      {beat === null ? (
        <Lines lines={lines} />
      ) : (
        <>
          <p className="panel-text high-bid" data-team={beat.team} data-pepper={beat.peppers > 0 ? '' : undefined}>
            <span className="line">
              <span className="hb-who">{beat.who} bid</span>{' '}
              <span className="hb-num">
                {beat.peppers !== 0 && <Chili n={beat.peppers} />}
                {beat.bid}
              </span>
              <span className="visually-hidden">.</span>{' '}
            </span>
          </p>
          <Lines lines={lines.slice(1)} />
        </>
      )}
      {learn !== undefined && <LearnLine learn={learn} />}
      <div className="panel-row">
        {plain.map((action) => (
          <button
            key={action.type === 'bid' ? action.bid : action.type}
            type="button"
            className="choice"
            data-call={action.type === 'bid' ? 'number' : 'pass'}
            data-bid={action.type === 'bid' ? action.bid : undefined}
            data-learn={ringIf(suggested !== null && callOf(action) === suggested)}
            onClick={() => onCall(action)}
          >
            {action.type === 'bid' ? bidButton(action.bid).label : PASS}
          </button>
        ))}
      </div>
      <div className="panel-row">
        {peppers.map((action) => {
          const { label, note } = bidButton(action.bid as Bid);
          return (
            <button
              key={action.bid}
              type="button"
              className="choice"
              data-call={action.bid === 6 ? 'little' : 'big'}
              data-bid={action.bid}
              data-learn={ringIf(action.bid === suggested)}
              onClick={() => setPepper(action.bid as 6 | 7)}
            >
              <span className="call-label">
                <Chili n={action.bid === 6 ? 1 : 2} />
                <span>{label}</span>
              </span>
              <span className="note">{note}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface DeclarePanelProps {
  view: SeatView;
  draft: Draft;
  onDraft(draft: Draft): void;
  /** Sends the declaration. A draft passed in replaces the one shown: a tap that chooses and sends at once. */
  onConfirm(draft?: Draft): void;
  /** Learn mode's tip for the step shown, if any (Learn mode 5.3 to 5.5). */
  learn?: PanelLearn;
}

export function DeclarePanel({ view, draft, onDraft, onConfirm, learn }: DeclarePanelProps) {
  const tip = learn?.tip;
  const line = learn !== undefined && <LearnLine learn={learn} />;
  if (draft.step === 'trump') {
    return (
      <div className="panel" data-testid="declare-trump">
        <p className="panel-text">{LABELS.nameTrump}</p>
        {line}
        <div className="panel-row">
          {TRUMPS.map((trump) => {
            const note = trumpNote(trump, view.settings);
            const key = trumpKey(trump);
            return (
              <button
                key={trump}
                type="button"
                className="choice"
                data-trump={trump}
                data-learn={ringIf(tip?.step === 'trump' && tip.trump === trump)}
                onClick={() => onDraft({ ...draft, step: 'partner', trump })}
              >
                <span className="trump-name">{key.name}</span>
                {key.symbol !== '' && (
                  <>
                    {' '}
                    <span className="trump-suit" data-red={key.red}>
                      {key.symbol}
                    </span>
                  </>
                )}
                {note !== null && <span className="note">{note}</span>}
              </button>
            );
          })}
        </div>
      </div>
    );
  }
  // Back is offered only to a step the engine has not yet taken.
  const back =
    draft.step === 'partner' && view.phase === 'trump' ? (
      <button type="button" className="choice ghost" onClick={() => onDraft({ ...draft, step: 'trump', trump: null })}>
        {LABELS.back}
      </button>
    ) : draft.step === 'discard' && view.phase !== 'discard' ? (
      <button
        type="button"
        className="choice ghost"
        onClick={() => onDraft({ ...draft, step: 'partner', mode: null, discard: null })}
      >
        {LABELS.back}
      </button>
    ) : null;
  if (draft.step === 'partner') {
    const big = view.bid === 7;
    const mode = tip?.step === 'partner' ? tip.mode : null;
    return (
      <div className="panel" data-testid="declare-partner">
        {draft.trump !== null && <p className="panel-text">{chosenTrump(draft.trump)}</p>}
        {big && <p className="panel-text">{BIG_PEPPER_ALONE}</p>}
        {line}
        <div className="panel-row">
          {big ? (
            <button type="button" className="choice primary" onClick={() => onConfirm(draft)}>
              {LABELS.playAlone}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="choice"
                data-mode="together"
                data-learn={ringIf(mode === 'together')}
                onClick={() => onConfirm({ ...draft, mode: 'together' })}
              >
                {BRING_PARTNER}
              </button>
              <button
                type="button"
                className="choice"
                data-mode="card"
                data-learn={ringIf(mode === 'card')}
                onClick={() => onDraft({ ...draft, step: 'discard', mode: 'card' })}
              >
                <span>{TAKE_A_CARD}</span>
                <span className="note">{TAKE_A_CARD_NOTE}</span>
              </button>
            </>
          )}
          {back}
        </div>
      </div>
    );
  }
  return (
    <div className="panel" data-testid="declare-discard">
      {draft.trump !== null && <p className="panel-text">{chosenTrump(draft.trump)}</p>}
      <p className="panel-text">{CHOOSE_DISCARD}</p>
      {line}
      <div className="panel-row">
        {draft.discard !== null && (
          <button type="button" className="choice primary" onClick={() => onConfirm(draft)}>
            {discardButton(draft.discard)}
          </button>
        )}
        {back}
      </div>
    </div>
  );
}

export function HandOverPanel({ card, onConfirm }: { card: Card | null; onConfirm(): void }) {
  return (
    <div className="panel" data-testid="handover-panel">
      <p className="panel-text">{CHOOSE_HAND_OVER}</p>
      {card !== null && (
        <div className="panel-row">
          <button type="button" className="choice primary" onClick={onConfirm}>
            {handOverButton(card)}
          </button>
        </div>
      )}
    </div>
  );
}

export function DecidePanel({ view, onDecide }: { view: SeatView; onDecide(action: Action): void }) {
  const options = decideOptions(view);
  const choose = (play: boolean) => {
    const action = view.legal.find((a) => a.type === 'decide' && a.play === play);
    if (action !== undefined) onDecide(action);
  };
  return (
    <div className="panel" data-testid="decide-panel">
      {[
        { play: true, choice: options.play },
        { play: false, choice: options.letGo },
      ].map(({ play, choice }) => (
        <button
          key={String(play)}
          type="button"
          className="choice"
          data-decide={play ? 'play' : 'let-go'}
          onClick={() => choose(play)}
        >
          <span className="label">{choice.label}:</span> <span className="note">{choice.outcome}</span>
        </button>
      ))}
    </div>
  );
}

/** The last three things said, so that what a computer player announces can be read while the next one thinks. */
export function StoryPanel({ view }: { view: SeatView }) {
  return (
    <div className="panel story" data-testid="story">
      <Lines lines={thisHandLines(view).slice(-3)} />
    </div>
  );
}

export function ResultPanel({ view, onNext }: { view: SeatView; onNext(): void }) {
  const result = view.result;
  if (result === null) return null;
  const lastWinner = [...view.tricks].reverse().find((trick) => trick.winner !== null)?.winner ?? null;
  const words = resultWords(result, lastWinner);
  return (
    <div className="panel result" data-testid="result-panel">
      <Lines lines={[words.bidding, words.other, ...(words.tie === null ? [] : [words.tie])]} />
      <p className="panel-text totals">
        <strong>
          <ScoreSpans scores={result.scoresAfter} />
        </strong>
      </p>
      <div className="panel-row">
        <button type="button" className="choice primary" onClick={onNext}>
          {words.next}
        </button>
      </div>
    </div>
  );
}

export interface GameOverPanelProps {
  view: SeatView;
  onNewGame(): void;
  onScoreSheet(): void;
  onHome(): void;
}

export function GameOverPanel({ view, onNewGame, onScoreSheet, onHome }: GameOverPanelProps) {
  return (
    <div className="panel" data-testid="game-over">
      {view.winner !== null && (
        <p className="panel-text game-over-line" data-winner={view.winner === 0 ? 'us' : 'them'}>
          {gameOverLine(view.scores, view.winner)}
        </p>
      )}
      <p className="panel-text totals">
        <strong>
          <ScoreSpans scores={view.scores} />
        </strong>
      </p>
      <div className="panel-row">
        <button type="button" className="choice primary" onClick={onNewGame}>
          {LABELS.newGame}
        </button>
        <button type="button" className="choice" onClick={onScoreSheet}>
          {LABELS.scoreSheet}
        </button>
        <button type="button" className="choice" onClick={onHome}>
          {LABELS.home}
        </button>
      </div>
    </div>
  );
}

export function CarryOnPanel({
  view,
  notice,
  onCarryOn,
}: {
  view: SeatView;
  notice: string | null;
  onCarryOn(): void;
}) {
  return (
    <div className="panel" data-testid="carry-on">
      <Lines lines={[...(notice === null ? [] : [notice]), whereThingsStand(view)]} />
      <div className="panel-row">
        <button type="button" className="choice primary" onClick={onCarryOn}>
          {LABELS.carryOn}
        </button>
      </div>
    </div>
  );
}
