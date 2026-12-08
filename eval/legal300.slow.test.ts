import { expect, it } from 'vitest';
import { COMBOS } from './gates/search.ts';
import { playGame } from './playGame.ts';
import { simulation } from './players.ts';
import { gateSeed } from './seeds.ts';

it('the simulation players play 300 hands without an illegal action or an error (spec section 10)', () => {
  const sim = simulation();
  let hands = 0;
  for (let i = 0; i < 300; i++) {
    const r = playGame({
      seed: gateSeed('legal300', i),
      settings: COMBOS[i % 4]!,
      human: i % 8 < 4 ? 0 : null,
      players: [sim, sim, sim, sim],
      maxHands: 1,
    });
    expect([i, r.illegal, r.errors]).toEqual([i, 0, 0]);
    hands += r.hands.length;
  }
  expect(hands).toBe(300);
});
