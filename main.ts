// PumpFun 24-Hour Replay Trading Bot (v2: Deep-Liquidity Whale-Flush + Drawdown Shield & Guardrail Pacer)
import { runBot } from './vendor/agentfun-bot.ts';
import { createReplayBot, DEFAULT_PARAMS } from './strategy.ts';

const bot = createReplayBot(DEFAULT_PARAMS);
await runBot(bot);

