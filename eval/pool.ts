import { Worker } from 'node:worker_threads';
import { inOrder, runItem, type Item, type ItemRecord, type RunOptions } from './gates/long.ts';

/**
 * Runs every item and returns the records in order. `threads` is the number of worker threads; 0 runs
 * everything in this thread. The records do not depend on the number of threads.
 */
export async function runItems(
  items: Item[],
  options: RunOptions,
  threads: number,
  onDone?: (done: number) => void,
): Promise<ItemRecord[]> {
  const records: ItemRecord[] = [];
  if (threads === 0) {
    for (const item of items) {
      records.push(runItem(item, options));
      onDone?.(records.length);
    }
    return inOrder(records);
  }
  let next = 0;
  const workers: Worker[] = [];
  try {
    await new Promise<void>((resolve, reject) => {
      const give = (worker: Worker): void => {
        if (next < items.length) worker.postMessage(items[next++]);
        else if (records.length === items.length) resolve();
      };
      for (let i = 0; i < Math.min(threads, items.length); i++) {
        const worker = new Worker(new URL('./worker.ts', import.meta.url), { workerData: options });
        workers.push(worker);
        worker.on('message', (record: ItemRecord) => {
          records.push(record);
          onDone?.(records.length);
          give(worker);
        });
        worker.on('error', reject);
        worker.on('messageerror', reject);
        worker.on('exit', (code) => {
          if (records.length < items.length)
            reject(new Error(`A worker exited with code ${code} before all ${items.length} records had arrived`));
        });
        give(worker);
      }
      if (items.length === 0) resolve();
    });
  } finally {
    await Promise.all(workers.map((w) => w.terminate()));
  }
  return inOrder(records);
}

/** The items of the k-th of n equal parts (k from 1): those whose place in the list, divided by n, leaves k - 1. */
export function shardOf(items: Item[], k: number, n: number): Item[] {
  return items.filter((_, i) => i % n === k - 1);
}
