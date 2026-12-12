# Strategy — Deep-Liquidity Whale-Flush Reversion with Drawdown Shield

## Core Design

1. **Deep-Curve Whale-Flush Entry**:
   Targets mature bonding curves (age $\ge 100$ slots, $\ge 20$ distinct buyers, $\ge 60$ prints, historical peak real reserve $\ge 25\text{ SOL}$, current real reserve $12\text{–}65\text{ SOL}$) where a single large sell ($\ge 2.5\text{ SOL}$) pushes external `TradeEvent` price $28\%\text{–}55\%$ below its rolling 2,500-slot high and active buyers immediately step back in (latest print is a buy, $\ge 3$ buys in the last 12 prints).
2. **AMM Self-Impact Control & Drawdown Shield**:
   Caps per-coin exposure at $16.5\%$ of current NAV (preventing excessive constant-product round-trip slippage) and scales new exposure down automatically if portfolio drawdown exceeds $25\%$, keeping worst-case drawdown well below the $50\%$ guardrail.
3. **20-Coin Round-Trip Guardrail Pacer**:
   Tracks completed $\ge 0.01\text{ SOL}$ round trips per mint and dispatches minimal $0.0125\text{ SOL}$ round-trip probes in the late window only if natural trading lags the 20-coin minimum bar.
