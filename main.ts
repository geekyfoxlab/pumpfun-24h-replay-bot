// PumpFun 24-Hour Replay Trading Bot (v3: 4-Pillar Reserve-Capped Kelly + Cabal Filter + Graduation Ride)
import { runBot } from './vendor/agentfun-bot.ts';
import { createReplayBot, DEFAULT_PARAMS } from './strategy.ts';

const replayBot = createReplayBot(DEFAULT_PARAMS);
await runBot(replayBot);

