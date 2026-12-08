import { decide } from '../bots/index.ts';
import type { BotReply, BotRequest } from './bots.ts';

self.onmessage = (event: MessageEvent<BotRequest>) => {
  const { id, turn, view, seed } = event.data;
  const d = decide(view, seed);
  const reply: BotReply = { id, turn, action: d.action, note: d.note };
  self.postMessage(reply);
};
