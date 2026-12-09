import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { Controller, Snapshot } from '../app/controller.ts';
import type { Settings } from '../engine/index.ts';
import type { SeatView } from '../engine/index.ts';
import { RULES, SCORING_HEAD, SCORING_ROWS } from '../app/rules.ts';
import type { Speed } from '../app/storage.ts';
import { ScoreSpans } from './ScoreSpans.tsx';
import {
  abandonLine,
  differentRulesLine,
  FALLBACK_LINE,
  HOW_TO_HEADS,
  LABELS,
  SAFARI_LIMITS,
  SCORE_SHEET_HEAD,
  scoreSheetRow,
  SETTING_LABELS,
  settingsLine,
  thisHandLines,
  versionLine,
} from '../app/words.ts';

/** A panel over the whole screen. Focus moves into it and goes back where it was; Escape closes it. */
export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const before = document.activeElement;
    ref.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);

  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
      <div className="sheet-head">
        <h2>{title}</h2>
        <button type="button" className="btn" onClick={onClose}>
          {LABELS.close}
        </button>
      </div>
      <div className="sheet-body" tabIndex={0}>
        {children}
      </div>
    </div>
  );
}

export function NewGameSheet({ view, onConfirm, onClose }: { view: SeatView; onConfirm(): void; onClose(): void }) {
  return (
    <Sheet title={LABELS.newGame} onClose={onClose}>
      <div className="stack">
        <p>{abandonLine(view.scores)}</p>
        <button type="button" className="btn primary" onClick={onConfirm}>
          {LABELS.startNewGame}
        </button>
        <button type="button" className="btn" onClick={onClose}>
          {LABELS.keepPlaying}
        </button>
      </div>
    </Sheet>
  );
}

export type MenuChoice = 'thisHand' | 'scoreSheet' | 'howToPlay' | 'settings' | 'home' | 'newGame';

const MENU: [MenuChoice, string][] = [
  ['thisHand', LABELS.thisHand],
  ['scoreSheet', LABELS.scoreSheet],
  ['howToPlay', LABELS.howToPlay],
  ['settings', LABELS.settings],
  ['home', LABELS.home],
  ['newGame', LABELS.newGame],
];

export function MenuSheet({ onChoose, onClose }: { onChoose(choice: MenuChoice): void; onClose(): void }) {
  return (
    <Sheet title={LABELS.menu} onClose={onClose}>
      <div className="stack">
        {MENU.map(([choice, label]) => (
          <button key={choice} type="button" className="btn" onClick={() => onChoose(choice)}>
            {label}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function ThisHandSheet({ view, onClose }: { view: SeatView; onClose(): void }) {
  const lines = thisHandLines(view);
  return (
    <Sheet title={LABELS.thisHand} onClose={onClose}>
      {lines.length === 0 ? (
        <p>{LABELS.nothingYet}</p>
      ) : (
        <ol className="lines">
          {lines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ol>
      )}
    </Sheet>
  );
}

export function ScoreSheet({ view, onClose }: { view: SeatView; onClose(): void }) {
  return (
    <Sheet title={LABELS.scoreSheet} onClose={onClose}>
      <p className="sheet-score">
        <ScoreSpans scores={view.scores} />
      </p>
      {view.history.length === 0 ? (
        <p>{LABELS.noHandsYet}</p>
      ) : (
        <table className="sheet-table score-sheet">
          <thead>
            <tr>
              {SCORE_SHEET_HEAD.map((head) => (
                <th
                  key={head}
                  scope="col"
                  className={head === 'Us' ? 'th-us' : head === 'Them' ? 'th-them' : undefined}
                >
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.history.map((result) => {
              const row = scoreSheetRow(result);
              return (
                <tr key={result.number}>
                  <td>{row.hand}</td>
                  <td>{row.bid}</td>
                  <td>{row.result}</td>
                  <td>{row.us}</td>
                  <td>{row.them}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Sheet>
  );
}

export function HowToPlaySheet({ snap, onClose }: { snap: Snapshot; onClose(): void }) {
  const different = snap.view === null ? null : differentRulesLine(snap.view.settings, snap.prefs.settings);
  return (
    <Sheet title={LABELS.howToPlay} onClose={onClose}>
      {RULES.map((section) => (
        <section key={section.heading}>
          <h3>{section.heading}</h3>
          {section.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </section>
      ))}
      <h3>{HOW_TO_HEADS.scoring}</h3>
      <table className="sheet-table">
        <thead>
          <tr>
            {SCORING_HEAD.map((head) => (
              <th key={head} scope="col">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SCORING_ROWS.map(([result, bidding, other]) => (
            <tr key={result}>
              <th scope="row">{result}</th>
              <td>{bidding}</td>
              <td>{other}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>{HOW_TO_HEADS.settings}</h3>
      <p>{settingsLine(snap.prefs.settings)}</p>
      {different !== null && <p>{different}</p>}
      <h3>{HOW_TO_HEADS.keeping}</h3>
      {SAFARI_LIMITS.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </Sheet>
  );
}

function Choices<T extends string | number>({
  label,
  note,
  options,
  value,
  onPick,
}: {
  label: string;
  note: boolean;
  options: [T, string][];
  value: T;
  onPick(value: T): void;
}) {
  const id = useId();
  return (
    <section>
      <h3 id={id}>{note ? `${label} (${SETTING_LABELS.nextHand})` : label}</h3>
      <div className="stack" role="group" aria-labelledby={id}>
        {options.map(([option, text]) => (
          <button
            key={option}
            type="button"
            className="btn"
            aria-pressed={option === value}
            onClick={() => onPick(option)}
          >
            {text}
          </button>
        ))}
      </div>
    </section>
  );
}

export function SettingsSheet({
  snap,
  controller,
  onClose,
}: {
  snap: Snapshot;
  controller: Controller;
  onClose(): void;
}) {
  const settings = snap.prefs.settings;
  const inGame = snap.view !== null;
  const change = (patch: Partial<Settings>) => controller.setSettings({ ...settings, ...patch });
  const speeds = SETTING_LABELS.speeds;
  return (
    <Sheet title={LABELS.settings} onClose={onClose}>
      <Choices<1 | 3>
        label={SETTING_LABELS.lowestBid}
        note={inGame}
        options={[
          [3, '3'],
          [1, '1'],
        ]}
        value={settings.lowestBid}
        onPick={(lowestBid) => change({ lowestBid })}
      />
      <Choices<'left' | 'bidder'>
        label={SETTING_LABELS.noTrumpLead}
        note={inGame}
        options={[
          ['left', SETTING_LABELS.left],
          ['bidder', SETTING_LABELS.bidder],
        ]}
        value={settings.noTrumpLead}
        onPick={(noTrumpLead) => change({ noTrumpLead })}
      />
      <Choices<Speed>
        label={SETTING_LABELS.speed}
        note={false}
        options={[
          ['relaxed', speeds.relaxed],
          ['normal', speeds.normal],
          ['fast', speeds.fast],
        ]}
        value={snap.prefs.speed}
        onPick={(speed) => controller.setSpeed(speed)}
      />
      <Choices<'off' | 'on'>
        label={SETTING_LABELS.learn}
        note={false}
        options={[
          ['off', SETTING_LABELS.learns.off],
          ['on', SETTING_LABELS.learns.on],
        ]}
        value={snap.prefs.learn ? 'on' : 'off'}
        onPick={(pick) => controller.setLearn(pick === 'on')}
      />
      {snap.botsFellBack && <p>{FALLBACK_LINE}</p>}
      <p data-testid="version">{versionLine(__APP_VERSION__)}</p>
    </Sheet>
  );
}
