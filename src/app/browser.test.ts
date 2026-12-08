import { describe, expect, it } from 'vitest';
import { addressHooks, randomSeed } from './browser.ts';

describe('the page address hooks (8.2)', () => {
  it.each([
    ['', null, 'normal'],
    ['?seed=000102030405060708090a0b0c0d0e0f&pace=off', '000102030405060708090a0b0c0d0e0f', 'off'],
    ['?pace=off', null, 'off'],
    ['?seed=000102030405060708090A0B0C0D0E0F', null, 'normal'],
    ['?seed=0001&pace=fast', null, 'normal'],
  ] as const)('reads %j', (search, fixedSeed, pace) => {
    expect(addressHooks(search)).toEqual({ fixedSeed, pace });
  });
});

describe('the seed of a new game (8.3)', () => {
  it('is 32 lower-case hex characters, different each time', () => {
    const a = randomSeed();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(randomSeed()).not.toBe(a);
  });
});
