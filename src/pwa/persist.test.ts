import { describe, expect, it, vi } from 'vitest';
import { askToPersist } from './persist.ts';

const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.8154.6 Safari/537.36';
const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:159.0) Gecko/20100101 Firefox/159.0';

function nav(userAgent: string, persisted: boolean, answer: boolean) {
  const storage = { persisted: vi.fn(async () => persisted), persist: vi.fn(async () => answer) };
  return { userAgent, storage };
}

describe('askToPersist (9.4)', () => {
  it('asks when storage is not yet persistent, and reports the answer (9.4)', async () => {
    const yes = nav(CHROME, false, true);
    expect(await askToPersist(yes)).toBe('granted');
    expect(yes.storage.persist).toHaveBeenCalledTimes(1);
    const no = nav(CHROME, false, false);
    expect(await askToPersist(no)).toBe('denied');
  });

  it('asks again on a later start until it is granted, and not after (9.4)', async () => {
    const refused = nav(CHROME, false, false);
    await askToPersist(refused);
    await askToPersist(refused);
    expect(refused.storage.persist).toHaveBeenCalledTimes(2);
    const granted = nav(CHROME, true, true);
    expect(await askToPersist(granted)).toBe('granted');
    expect(granted.storage.persist).not.toHaveBeenCalled();
  });

  it('never asks in Firefox, which would show a permission prompt (9.4)', async () => {
    const firefox = nav(FIREFOX, false, true);
    expect(await askToPersist(firefox)).toBe('skipped');
    expect(firefox.storage.persisted).not.toHaveBeenCalled();
    expect(firefox.storage.persist).not.toHaveBeenCalled();
  });

  it('a browser without navigator.storage, or without persist, is left alone', async () => {
    expect(await askToPersist({ userAgent: CHROME })).toBe('unavailable');
    expect(await askToPersist({ userAgent: CHROME, storage: {} })).toBe('unavailable');
  });

  it('a browser that rejects or throws never stops a game from starting', async () => {
    const rejects = {
      userAgent: CHROME,
      storage: { persisted: async () => false, persist: () => Promise.reject(new Error('no')) },
    };
    await expect(askToPersist(rejects)).resolves.toBe('unavailable');
    const throws = {
      userAgent: CHROME,
      storage: {
        persisted: (): Promise<boolean> => {
          throw new Error('no');
        },
        persist: async () => true,
      },
    };
    await expect(askToPersist(throws)).resolves.toBe('unavailable');
  });
});
