import { scoreParts } from '../app/words.ts';

/** The score with each side in its colour; its text is the same as `scoreLine`. */
export function ScoreSpans({ scores }: { scores: [number, number] }) {
  const [us, them] = scoreParts(scores);
  return (
    <>
      <span className="score-us">{us}</span>
      <span className="score-dot"> · </span>
      <span className="score-them">{them}</span>
    </>
  );
}
