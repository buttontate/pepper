// scripts/make-example-save.ts
// Writes the example save of the save format in use: src/app/saves/v<SAVE_VERSION>.json.
// Run it once for each released format, before the format changes: node scripts/make-example-save.ts
import { writeFileSync } from 'node:fs';
import { SAVE_VERSION } from '../src/app/storage.ts';
import { applyAction, legalActions } from '../src/engine/index.ts';
import { CONTINUE, LINE_4_2, decide, opinion, partner, playCards, run, southBids } from '../src/engine/testkit.ts';

// Hand 1: Deal A, South bids 4 in spades with partner along and makes it, 4 tricks to 2.
let game = run(
  playCards(run(southBids(4, 0), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true)), LINE_4_2),
  CONTINUE,
  CONTINUE,
);
// Hand 2: everyone takes their first legal action, except that the bidder takes a card. Stop one card into the second trick.
for (let step = 0; step < 15; step++) {
  const legal = legalActions(game);
  game = applyAction(game, game.hand.phase === 'partner' ? legal[1]! : legal[0]!);
}
const file = new URL(`../src/app/saves/v${SAVE_VERSION}.json`, import.meta.url);
writeFileSync(file, JSON.stringify({ v: SAVE_VERSION, game }, null, 2) + '\n');
console.log(
  `wrote v${SAVE_VERSION}.json: hand ${game.hand.number}, phase ${game.hand.phase}, ${game.hand.tricks.length} tricks, turn ${game.turn}`,
);
