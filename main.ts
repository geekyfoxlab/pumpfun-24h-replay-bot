// PumpFun 24-Hour Replay Trading Bot (v4: Depth-Adaptive AMM Kelly + Peak-Freshness Scaling + Zero-Dead-Zone Accumulation)
import { runBot } from './vendor/agentfun-bot.ts';
import { createReplayBot, DEFAULT_PARAMS } from './strategy.ts';

const replayBot = createReplayBot(DEFAULT_PARAMS);
await runBot(replayBot);

