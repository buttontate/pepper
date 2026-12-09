import type { Tip } from '../app/learn.ts';
import type { BidTip, TrumpTip } from '../app/learn.ts';
import {
  WHY,
  cardShort,
  countOrder,
  countSum,
  discardWhy,
  fromCountText,
  halvesText,
  partnerHead,
  reasonText,
  totalsText,
  trumpSentence,
  trumpTieText,
  whyTrumpText,
} from '../app/words.ts';
import { Sheet } from './Sheets.tsx';

/** The count of a bid or trump tip: the sum, each card, why this trump, and how the count becomes a bid. */
function CountSheet({ tip, onClose }: { tip: BidTip | TrumpTip; onClose(): void }) {
  const { best } = tip;
  const hand = best.lines.map((line) => line.card);
  const ordered = countOrder(best.lines, best.trump);
  const counting = ordered.filter((line) => line.halves > 0);
  // The cards that count nothing make one row, and those that would count if the bidder led at no trump another.
  const leadOnly = ordered.filter((line) => line.reason === 'ntLeadOnly');
  const nothing = ordered.filter((line) => line.reason === 'none');
  const tie = trumpTieText(tip);
  return (
    <Sheet title={WHY.countTitle} onClose={onClose}>
      <p>{countSum(tip)}</p>
      <h3>{WHY.eachCard(best.trump)}</h3>
      <table className="sheet-table">
        <tbody>
          {counting.map((line) => (
            <tr key={line.card}>
              <td>{cardShort(line.card)}</td>
              <td>{reasonText(line, hand, best.trump)}</td>
              <td>{halvesText(line.halves)}</td>
            </tr>
          ))}
          {leadOnly.length > 0 && (
            <tr>
              <td>{leadOnly.map((line) => cardShort(line.card)).join(' ')}</td>
              <td>{WHY.leadOnly}</td>
              <td>0</td>
            </tr>
          )}
          {nothing.length > 0 && (
            <tr>
              <td>{nothing.map((line) => cardShort(line.card)).join(' ')}</td>
              <td>{WHY.noCount}</td>
              <td>0</td>
            </tr>
          )}
          {best.short > 0 && (
            <tr>
              <td />
              <td>{WHY.shortRow}</td>
              <td>{halvesText(-best.short)}</td>
            </tr>
          )}
          <tr>
            <td />
            <td>{WHY.partnerRow}</td>
            <td>{WHY.partnerValue}</td>
          </tr>
          <tr className="sheet-total">
            <td />
            <th scope="row">{WHY.yourCount}</th>
            <td>{halvesText(best.alone + 2)}</td>
          </tr>
        </tbody>
      </table>
      <h3>{WHY.whyTrump}</h3>
      <p>
        {whyTrumpText(best.trump)} {totalsText(tip)}
      </p>
      {tie !== null && <p>{tie}</p>}
      {tip.step === 'bid' ? (
        <>
          <h3>{WHY.fromCount}</h3>
          <p>{fromCountText(tip)}</p>
        </>
      ) : (
        <>
          <h3>{WHY.nameTrump}</h3>
          <p>{trumpSentence(tip)}</p>
        </>
      )}
      <p className="sheet-note">{WHY.ruleOfThumb}</p>
    </Sheet>
  );
}

/** What "Why?" opens: one sheet for each of the bidder's four calls. */
export function WhySheet({ tip, onClose }: { tip: Tip; onClose(): void }) {
  if (tip.step === 'bid' || tip.step === 'trump') return <CountSheet tip={tip} onClose={onClose} />;
  if (tip.step === 'partner')
    return (
      <Sheet title={WHY.partnerTitle} onClose={onClose}>
        <p>{partnerHead(tip)}</p>
        <h3>{WHY.together}</h3>
        <p>{WHY.togetherText}</p>
        <h3>{WHY.card}</h3>
        <p>{WHY.cardText}</p>
        <p>{WHY.testGames}</p>
        <h3>{WHY.bigPepper}</h3>
        <p>{WHY.bigPepperText}</p>
        <p className="sheet-note">{WHY.ruleNote}</p>
      </Sheet>
    );
  return (
    <Sheet title={WHY.discardTitle} onClose={onClose}>
      {discardWhy(tip).map((line) => (
        <p key={line}>{line}</p>
      ))}
      <p>{WHY.discardRule}</p>
      <p>{WHY.thenPartner}</p>
      <p className="sheet-note">{WHY.ruleNote}</p>
    </Sheet>
  );
}
