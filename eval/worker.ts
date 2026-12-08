import { parentPort, workerData } from 'node:worker_threads';
import { runItem, type Item, type RunOptions } from './gates/long.ts';

const options = workerData as RunOptions;
parentPort!.on('message', (item: Item) => parentPort!.postMessage(runItem(item, options)));
