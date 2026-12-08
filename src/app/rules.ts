import { HAND_OVER_RULE } from './words.ts';

/** How to play: the rules of spec section 5 in plain words. */
export const RULES: { heading: string; lines: string[] }[] = [
  {
    heading: 'The game',
    lines: [
      'Four players in two partnerships. You and North, who sits opposite you, play West and East. "Us" is you and North. "Them" is West and East.',
      'The deck has 24 cards: 9, 10, jack, queen, king and ace in each suit. Everyone is dealt six. The deal passes to the left after every hand.',
      'After a hand is scored, if either side has 30 or more and the two scores differ, the game is over and the higher score wins. If the scores are equal at 30 or more, another hand is played. Scores can go below zero.',
    ],
  },
  {
    heading: 'Card ranking',
    lines: [
      'The highest trump is the jack of the trump suit, the right bower. Next is the jack of the other suit of the same colour, the left bower. Then ace, king, queen, 10, 9.',
      'The left bower is a trump for every purpose. It is not a card of the suit printed on it. Spades pair with clubs, and hearts with diamonds.',
      'The other suits rank ace, king, queen, jack, 10, 9. At no trump there are no bowers.',
    ],
  },
  {
    heading: 'Bidding',
    lines: [
      "Bidding starts on the dealer's left and goes round once. Each player speaks exactly once: pass, or bid higher than the bid before.",
      'The bids, low to high, are 1, 2, 3, 4, 5, little pepper and big pepper. A number promises at least that many of the six tricks. Both peppers promise all six.',
      'If the first three players pass, the dealer must bid.',
    ],
  },
  {
    heading: 'The bidder',
    lines: [
      'The bidder names a suit as trump, or no trump.',
      'Then the bidder brings their partner along, so that all four play, or takes a card: the bidder discards one card, the partner hands one card over and sits out, and three play.',
      'On big pepper the bidder always plays alone and no card is passed.',
      HAND_OVER_RULE,
    ],
  },
  {
    heading: 'Play it or let them have it',
    lines: [
      'The other team then decides: play the hand, or let the bidding side have the bid. One partner says whether they expect to take a trick (yes, maybe or no) and the other decides.',
      'If the suit named as trump is clubs there is no choice: the hand must be played.',
    ],
  },
  {
    heading: 'Play',
    lines: [
      'The bidder leads to the first trick, except at no trump, where the setting below decides who leads.',
      'You must follow the suit led if you can. If you cannot, you may play any card. The highest trump wins the trick. With no trump in it, the highest card of the suit led wins. The winner leads next.',
      'On a little pepper or big pepper the hand ends the moment the other team wins a trick.',
    ],
  },
];

/** The scoring table of spec 5.10, row for row. */
export const SCORING_HEAD = ['Result', 'Bidding side', 'Other team'] as const;
export const SCORING_ROWS: [string, string, string][] = [
  [
    'Bid of 1 to 5 made (they took at least the bid)',
    'plus the bid value; tricks beyond the bid score nothing',
    'plus 1 for each trick they took; if they played and took no tricks, minus the bid value',
  ],
  ['Bid of 1 to 5 set (they took fewer than the bid)', 'minus the bid value', 'plus 1 for each trick they took'],
  ['Little pepper made (all six tricks)', 'plus 7', 'minus 7'],
  ['Little pepper set', 'minus 7', 'plus 7'],
  ['Big pepper made (all six tricks)', 'plus 14', 'minus 14'],
  ['Big pepper set', 'minus 14', 'plus 14'],
  ['Other team let them have it (any bid)', 'plus the bid value', 'no change'],
];
