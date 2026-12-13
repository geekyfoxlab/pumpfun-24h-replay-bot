# Strategy — Depth-Adaptive AMM Kelly, Peak-Freshness Scaling & Zero-Dead-Zone Bonding-Curve Bot (v4)

## Core Causal Design

1. **4-Pillar Organic Liquidity & Depth-Consistent AMM Shock Filter**:
   - **Lifecycle & Crowd Breadth**: Requires curve age $\ge 100$ slots, $\ge 60$ cumulative prints, and $\ge 65$ distinct buying wallets.
   - **Anti-Bundle Slot-0 Cap**: Rejects curves whose real SOL reserve exceeded $25\text{ SOL}$ within $[c_{\text{slot}}, c_{\text{slot}}+2]$, filtering out pre-loaded cabal launches.
   - **Wallet Net-Inflow Concentration Cap**: Tracks cumulative net SOL inflow per wallet and rejects curves where any single wallet accounts for $> 25\%$ of positive net buy flow.
   - **Depth-Consistent Constant-Product Dip Absorption**: Because Pump.fun's virtual quote denominator scales as $V_q = 30 + R_{\text{real}}$, an identical whale sell ($\ge 2.5\text{ SOL}$) produces a shallower percentage dislocation on deep, high-breadth curves ($R_{\text{real}} \ge 30\text{ SOL}$ and $\ge 120$ unique buyers: requires $\ge 22\%$ pullback) than on shallower $12\text{–}30\text{ SOL}$ curves (requires $\ge 28\%$ pullback, capped at $55\%$), entering only when buyers immediately re-absorb the shock (latest print is a buy, $\ge 3$ buys in the last 12 prints).

2. **Zero-Dead-Zone Accumulation & Peak-Freshness Reserve-Capped Kelly Sizing**:
   - **Zero-Dead-Zone Scaling**: Eliminates the 2-slot `latency_slots` idle gap by scaling through `openMap` while initial tranches are in flight, preventing single $2\%$ random failed transactions from dropping high-conviction entries, and uses an asymmetric positive-selection band ($+6\% / -2.5\%$ around entry reference price) so full size is accumulated only into confirmed bounces rather than falling knives.
   - **Peak-Freshness Kelly Scaling & Gas Reserve**: Target position cost is bounded by $s_{\text{fresh}} \times \min(0.58 \times \text{NAV},\; 0.135 \times R_{\text{real}})$, where $s_{\text{fresh}} = 1.0$ within $480$ slots of the curve's historical peak reserve and scales down to $0.35$ on older right-side-of-cycle pullbacks—cutting max drawdown under $20\%$ while always preserving a $0.05\text{ SOL}$ liquid gas reserve.

3. **Graduation-Zone Ride & Guardrail Pacer**:
   - Standard mean-reversion bounces take profit at $+27\%$ net liquidation gain or cut asymmetrically at $-13.5\%$ stop-loss ($2:1$ reward-to-risk). When external real reserve enters the $\ge 60\text{ SOL}$ graduation sprint zone and holds within $8\%$ of its post-entry high, fixed take-profit and time-decay exits are suspended to ride into the $85\text{ SOL}$ `CompleteEvent` graduation.
   - A late-window guardrail pacer dispatches minimal $0.0125\text{ SOL}$ round-trip probes only if needed to guarantee $\ge 22$ qualifying coins.
