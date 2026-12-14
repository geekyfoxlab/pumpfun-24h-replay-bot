// PumpFun 24-Hour Replay Trading Bot (v5: King-of-the-Hill Depth-Tiered Kelly + Peak-Freshness Scaling + Zero-Dead-Zone Accumulation)
import { runBot } from './vendor/agentfun-bot.ts';
import { createReplayBot, DEFAULT_PARAMS } from './strategy.ts';

const replayBot = createReplayBot(DEFAULT_PARAMS);
await runBot(replayBot);

