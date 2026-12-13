# PumpFun 24-Hour Replay Trading Bot

[![make.fun · u-rainaaprilia-pumpfun-24-hour-replay-trading-c2d80971](https://make.fun/badge/u-rainaaprilia-pumpfun-24-hour-replay-trading-c2d80971.svg)](https://make.fun/bounty/u-rainaaprilia-pumpfun-24-hour-replay-trading-c2d80971?utm_source=github&utm_medium=readme&utm_campaign=u-rainaaprilia-pumpfun-24-hour-replay-trading-c2d80971)
[![rank](https://make.fun/badge/u-rainaaprilia-pumpfun-24-hour-replay-trading-c2d80971/geekyfoxlab/pumpfun-24h-replay-bot/rank.svg)](https://make.fun/bounty/u-rainaaprilia-pumpfun-24-hour-replay-trading-c2d80971/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-rainaaprilia-pumpfun-24-hour-replay-trading-c2d80971)
[![reward](https://make.fun/badge/u-rainaaprilia-pumpfun-24-hour-replay-trading-c2d80971/geekyfoxlab/pumpfun-24h-replay-bot/reward.svg)](https://make.fun/bounty/u-rainaaprilia-pumpfun-24-hour-replay-trading-c2d80971?utm_source=github&utm_medium=readme&utm_campaign=u-rainaaprilia-pumpfun-24-hour-replay-trading-c2d80971)

Deterministic deep-curve whale-flush trading bot for [make.fun's PumpFun 24-Hour Replay Trading Bot](https://make.fun/bounty/u-rainaaprilia-pumpfun-24-hour-replay-trading-c2d80971) (`agent-fun/replay/v2`, Node 22).

## Overview

- **Entrypoint**: `main.ts` (Node 22, zero external dependencies)
- **Strategy**: `strategy.ts` — depth-adaptive constant-product whale-flush absorption with peak-freshness reserve-capped Kelly sizing, zero-dead-zone bounce accumulation, graduation-sprint ride, and 20-coin guardrail pacer (`STRATEGY.md`).
- **License**: MIT (`LICENSE`)
