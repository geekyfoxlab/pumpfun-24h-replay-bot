# Strategy — 4-Pillar Reserve-Capped Kelly & Graduation-Ride Bonding-Curve Bot (v3)

## Core Causal Design

1. **4-Pillar Organic Liquidity & Anti-Cabal Filter**:
   - **Lifecycle & Crowd Breadth**: Requires curve age $\ge 100$ slots, $\ge 60$ cumulative prints, and $\ge 65$ distinct buying wallets.
   - **Anti-Bundle Slot-0 Cap**: Rejects curves whose real SOL reserve exceeded $25\text{ SOL}$ within $[c_{\text{slot}}, c_{\text{slot}}+2]$, filtering out pre-loaded cabal launches.
   - **Wallet Net-Inflow Concentration Cap**: Tracks cumulative net SOL inflow per wallet and rejects curves where any single wallet accounts for $> 25\%$ of positive net buy flow.
   - **Deep-Curve Whale-Flush Absorption**: Enters on mature curves (historical peak real reserve $\ge 25\text{ SOL}$, current real reserve $12\text{–}70\text{ SOL}$) when a $\ge 2.5\text{ SOL}$ single sell creates a $28\%\text{–}55\%$ pullback from the rolling 2,500-slot high and buyers immediately absorb it (latest print is a buy, $\ge 3$ buys in the last 12 prints).

2. **Reserve-Capped Kelly Sizing & Gas Reserve**:
   - Constant-product bonding-curve self-impact scales with $\text{stake} / \text{reserve}$, not $\text{stake} / \text{equity}$. Target position cost is bounded by $\min(0.58 \times \text{NAV},\; 0.135 \times R_{\text{real}})$, adding tranches strictly inside a tight $\pm 3\%$ band around the initial absorption price (preventing averaging down into secondary rug collapses) with a 450-slot post-exit cooldown and at most 2 entries per mint.
   - Always preserves a $0.05\text{ SOL}$ liquid cash gas reserve so stop-loss and take-profit sell orders never starve for network fees.

3. **Graduation-Zone Ride & Guardrail Pacer**:
   - Standard mean-reversion bounces take profit at $+27\%$ net liquidation gain (or cut asymmetrically at $-13.5\%$ stop-loss / stale hold, yielding $>2:1$ reward-to-risk and $<31\%$ max drawdown). When external real reserve enters the $\ge 60\text{ SOL}$ graduation sprint zone and holds within $8\%$ of its post-entry high, fixed take-profit and time-decay exits are suspended to ride into the $85\text{ SOL}$ `CompleteEvent` (where buyer reserve offset scales to zero).
   - A late-window guardrail pacer dispatches minimal $0.0125\text{ SOL}$ round-trip probes only if needed to guarantee $\ge 22$ qualifying coins.
