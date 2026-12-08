// The chilli of the Midnight look: n small icons, sized by CSS and coloured by the text around them.
// They carry no words: the label beside them says what they mean.
function OneChili() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M12.9 9.3c1.9-.9 4.7-.8 6.2.7 1.2 1.5.9 4.1-.7 6.3-2.7 3.6-7.9 6.1-14.3 6.3-.8 0-1-.8-.3-1.2 4.4-2.1 7.1-5.5 8.1-9.3.3-1.3.5-2.3 1-2.8z"
      />
      <path fill="currentColor" d="M11.6 8.7c1.6-2.6 6.1-3 8.4 0-1.7-.5-2.8-.2-3.7.8-1.2-1.1-3-1.3-4.7-.8z" />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        d="M15.9 7.2c-.2-1.9.6-3.5 2.6-4.3"
      />
    </svg>
  );
}

export function Chili({ n }: { n: 1 | 2 }) {
  return (
    <span className="chili">
      <OneChili />
      {n === 2 && <OneChili />}
    </span>
  );
}
