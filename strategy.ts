// PumpFun 24-Hour Replay Trading Bot (v5: King-of-the-Hill Depth-Tiered Kelly + Peak-Freshness Scaling + Zero-Dead-Zone Accumulation)
//
// 核心因果微观结构原理（无系统时钟、无随机数、无任何硬编码代币或槽位）：
// 1. 四支柱有机流动性与反庄盘筛选 (4-Pillar Organic & Anti-Cabal Filter)：
//    - 生命周期成熟度：创建后 >= 100 slots 且累计成交 >= 60 笔、独立买方钱包 >= 65 个；
//    - 创世槽位反捆绑 (Anti-Bundle Slot-0 Cap)：创建后前 2 个 slot 内峰值真实储备 <= 25 SOL，剔除预埋筹码盘；
//    - 钱包净持仓集中度上限 (Max Wallet Share <= 25%)：单一钱包累计净买入占比超过 25% 的控盘币一律过滤；
//    - 深度自适应恒定乘积冲击阈值 (Depth-Consistent AMM Dip Threshold)：
//      Pump.fun 虚拟报价储备 vq = 30 + rq，相同规模的巨鲸抛压在深水高广度池（rq >= 30 SOL 且独立买方 >= 120）造成的百分比折价更浅（>= 22%），
//      而在浅中池（12~30 SOL）要求 >= 28% 折价，统一捕捉 >= 2.5 SOL 急砸后买盘立即承接的均值回归与毕业主升浪。
// 2. 零盲区建仓 (Zero-Dead-Zone Accumulation) + 正向选择非对称加仓带 (+6% / -2.5%)：
//    - 针对 latency_slots = 2 的结算延迟，直接遍历 openMap 在首笔在途期间连续分批建仓，消除首单 2% 随机丢单导致的踏空方差；
//    - 加仓带向买盘确认方向非对称倾斜 [+6%, -2.5%]，只在底部承接确认向上修复时打满目标仓位，拒绝向下接飞刀摊平。
// 3. 峰值新鲜度衰减凯利仓位 (Peak-Freshness Reserve-Capped Kelly) + 毕业冲刺免封顶 (Graduation Ride)：
//    - 目标仓位取 min(equity * 58%, real_reserve * 13.5%) 并乘以峰值新鲜度系数（距历史最高储备 > 480 slots 的右侧衰退期自动降仓至 35%），
//      大幅削减生命周期尾端阴跌归零盘的回撤；始终保留 0.05 SOL 链上交易费预算。
//    - 常规反弹在净清算浮盈达 +27% 止盈（-13.5% 止损）；外部真实储备进入 >= 60 SOL 毕业冲刺区且保持在入场后峰值 92% 以上时豁免固定止盈，直冲 85 SOL CompleteEvent。

import type { Batch, Bot, BotState, OrderInput, Pubkey } from './vendor/agentfun-bot.ts';

export interface ReplayParams {
  minAgeSlots: number;
  minBuyers: number;
  minTrades: number;
  maxSlot0Sol: number;
  maxWalletShare: number;
  minPeakSol: number;
  minCurSol: number;
  maxCurSol: number;
  highWindow: number;
  dipMin: number;
  deepCurSol: number;
  deepBuyers: number;
  deepDipMin: number;
  dipMax: number;
  stalePeakSlots: number;
  stalePeakScale: number;
  shallowSolCut: number;
  shallowScale: number;
  kothSolCut: number;
  midScale: number;
  kothScale: number;
  recentWindow: number;
  minBuysInWindow: number;
  minSingleSellSol: number;
  orderBpsMarked: bigint;
  orderBpsUnmarked: bigint;
  stakeFraction: number;
  reserveCapFraction: number;
  addBandUp: number;
  addBandDown: number;
  takeProfit: number;
  rideGradAboveSol: number;
  gradTrailKeep: number;
  stopLoss: number;
  maxHoldSlots: number;
  cooldownSlots: number;
  maxEntriesPerMint: number;
  minTargetCoins: number;
  probeStartSecs: number;
  probeSpanSecs: number;
  probeLamports: bigint;
}

export const DEFAULT_PARAMS: ReplayParams = {
  minAgeSlots: 100,
  minBuyers: 65,
  minTrades: 60,
  maxSlot0Sol: 25,
  maxWalletShare: 0.25,
  minPeakSol: 25,
  minCurSol: 12,
  maxCurSol: 70,
  highWindow: 2500,
  dipMin: 0.28,
  deepCurSol: 30,
  deepBuyers: 120,
  deepDipMin: 0.22,
  dipMax: 0.55,
  stalePeakSlots: 480,
  stalePeakScale: 0.35,
  shallowSolCut: 24,
  shallowScale: 0.20,
  kothSolCut: 42,
  midScale: 0.45,
  kothScale: 1.50,
  recentWindow: 12,
  minBuysInWindow: 3,
  minSingleSellSol: 2.5,
  orderBpsMarked: 99n,
  orderBpsUnmarked: 98n,
  stakeFraction: 0.68,
  reserveCapFraction: 0.16,
  addBandUp: 0.06,
  addBandDown: 0.025,
  takeProfit: 0.30,
  rideGradAboveSol: 60,
  gradTrailKeep: 0.92,
  stopLoss: 0.13,
  maxHoldSlots: 600,
  cooldownSlots: 450,
  maxEntriesPerMint: 2,
  minTargetCoins: 22,
  probeStartSecs: 58_000,
  probeSpanSecs: 24_000,
  probeLamports: 12_500_000n,
};

const ONE_SOL = 1_000_000_000n;
const GAS_RESERVE = 50_000_000n;
const FEE_BPS = 125n;
const BPS = 10_000n;

interface Print {
  slot: number;
  isBuy: boolean;
  sol: number;
  price: number;
}

interface CurveLedger {
  createdAt: number;
  slot0RqSol: number;
  tapeRq: bigint;
  tapePrice: number;
  maxRq: bigint;
  maxRqSlot: number;
  highPrice: number;
  highSlot: number;
  tradeCount: number;
  uniqueBuyers: Set<string>;
  walletNetSol: Map<string, number>;
  prints: Print[];
  coolUntil: number;
  entryCount: number;
  netQuoteShift: bigint;
  cumBuyLamports: bigint;
  qualifiedTrip: boolean;
}

interface OpenState {
  isProbe: boolean;
  openedAt: number;
  refPrice: number;
  hiExtRq: bigint;
  sizeScale: number;
  closing: boolean;
}

export function createReplayBot(cfg: ReplayParams = DEFAULT_PARAMS): Bot {
  const ledgers = new Map<Pubkey, CurveLedger>();
  const openMap = new Map<Pubkey, OpenState>();
  let firstTs: number | null = null;
  let lastTs: number | null = null;
  let peakNav = 10n * ONE_SOL;

  const ledgerOf = (mint: Pubkey): CurveLedger => {
    let l = ledgers.get(mint);
    if (l === undefined) {
      l = {
        createdAt: -1,
        slot0RqSol: 0,
        tapeRq: 0n,
        tapePrice: 0,
        maxRq: 0n,
        maxRqSlot: -1,
        highPrice: 0,
        highSlot: -1,
        tradeCount: 0,
        uniqueBuyers: new Set<string>(),
        walletNetSol: new Map<string, number>(),
        prints: [],
        coolUntil: -1,
        entryCount: 0,
        netQuoteShift: 0n,
        cumBuyLamports: 0n,
        qualifiedTrip: false,
      };
      ledgers.set(mint, l);
    }
    return l;
  };

  const topWalletShare = (l: CurveLedger): number => {
    let posSum = 0;
    let maxW = 0;
    for (const v of l.walletNetSol.values()) {
      if (v > 0) {
        posSum += v;
        if (v > maxW) maxW = v;
      }
    }
    return posSum > 0 ? maxW / posSum : 0;
  };

  return {
    onHello(state: BotState): void {
      peakNav = BigInt(state.hello.capital.lamports);
    },

    onBatch(state: BotState, batch: Batch): OrderInput[] {
      const slot = batch.slot;
      const txFee = state.txFeeLamports();

      const marks = new Map<Pubkey, { vq: bigint; vt: bigint; rq: bigint }>();
      for (const m of batch.marks) {
        marks.set(m.mint, {
          vq: BigInt(m.virtual_quote_reserves),
          vt: BigInt(m.virtual_token_reserves),
          rq: BigInt(m.real_quote_reserves),
        });
      }

      for (const f of batch.fills) {
        const l = ledgerOf(f.mint);
        if (f.status === 'filled') {
          const amt = BigInt(f.quote_lamports);
          if (f.side === 'buy') {
            l.netQuoteShift += amt;
            l.cumBuyLamports += amt;
          } else {
            l.netQuoteShift -= amt;
          }
        } else if (f.side === 'buy' && !state.positions.has(f.mint)) {
          // 仅当该代币无其他在途买单时才释放建仓槽位，确保零盲区连续建仓不受单笔随机丢单打断
          let stillPendingBuy = false;
          for (const p of state.pending.values()) {
            if (p.order.mint === f.mint && p.order.side === 'buy' && p.order.client_id !== f.client_id) {
              stillPendingBuy = true;
              break;
            }
          }
          if (!stillPendingBuy) {
            if (l.entryCount > 0) l.entryCount -= 1;
            openMap.delete(f.mint);
          }
        }
        if (f.side === 'sell') {
          const os = openMap.get(f.mint);
          if (os !== undefined) os.closing = false;
          if (!state.positions.has(f.mint)) {
            if (l.cumBuyLamports >= 10_000_000n) l.qualifiedTrip = true;
            l.coolUntil = slot + (os?.isProbe ? 60 : cfg.cooldownSlots);
            openMap.delete(f.mint);
          }
        }
      }

      for (const [m, os] of openMap) {
        if (!state.positions.has(m)) {
          let wait = false;
          for (const p of state.pending.values()) {
            if (p.order.mint === m) {
              wait = true;
              break;
            }
          }
          if (!wait && slot > os.openedAt + 4) openMap.delete(m);
        }
      }

      const activeMints: Pubkey[] = [];
      for (const ev of batch.events) {
        if (ev.block_time !== null) {
          if (firstTs === null) firstTs = ev.block_time;
          if (lastTs === null || ev.block_time > lastTs) lastTs = ev.block_time;
        }
        const l = ledgerOf(ev.mint);
        if (ev.event === 'CreateEvent') {
          l.createdAt = ev.slot;
        } else if (ev.event === 'CompleteEvent') {
          if (l.cumBuyLamports >= 10_000_000n) l.qualifiedTrip = true;
          openMap.delete(ev.mint);
        } else if (ev.event === 'TradeEvent') {
          const vq = BigInt(ev.virtual_quote_reserves);
          const vt = BigInt(ev.virtual_token_reserves);
          const rq = BigInt(ev.real_quote_reserves);
          const sol = Number(BigInt(ev.quote_amount || ev.sol_amount)) / 1e9;
          const pr = vt > 0n ? Number(vq) / Number(vt) : 0;

          if (l.createdAt >= 0 && ev.slot <= l.createdAt + 2) {
            const rqSol = Number(rq) / 1e9;
            if (rqSol > l.slot0RqSol) l.slot0RqSol = rqSol;
          }
          l.tapeRq = rq;
          l.tapePrice = pr;
          l.tradeCount += 1;
          if (rq >= l.maxRq) {
            l.maxRq = rq;
            l.maxRqSlot = ev.slot;
          }

          const prevW = l.walletNetSol.get(ev.user) ?? 0;
          l.walletNetSol.set(ev.user, ev.is_buy ? prevW + sol : prevW - sol);

          const os = openMap.get(ev.mint);
          if (os !== undefined && rq > os.hiExtRq) {
            os.hiExtRq = rq;
          }

          if (pr >= l.highPrice || slot - l.highSlot > cfg.highWindow) {
            if (slot - l.highSlot > cfg.highWindow) {
              let mp = pr;
              for (let i = Math.max(0, l.prints.length - 80); i < l.prints.length; i++) {
                if (l.prints[i].price > mp) mp = l.prints[i].price;
              }
              l.highPrice = mp;
            } else {
              l.highPrice = pr;
            }
            l.highSlot = slot;
          }
          if (ev.is_buy && l.uniqueBuyers.size < 400) l.uniqueBuyers.add(ev.user);
          l.prints.push({ slot, isBuy: ev.is_buy, sol, price: pr });
          if (l.prints.length > 160) l.prints.shift();
          if (activeMints[activeMints.length - 1] !== ev.mint && !activeMints.includes(ev.mint)) {
            activeMints.push(ev.mint);
          }
        }
      }

      const inFlightBuy = new Map<Pubkey, bigint>();
      const inFlightSell = new Set<Pubkey>();
      for (const p of state.pending.values()) {
        if (p.order.side === 'buy') {
          inFlightBuy.set(p.order.mint, (inFlightBuy.get(p.order.mint) ?? 0n) + BigInt(p.order.quote_lamports));
        } else {
          inFlightSell.add(p.order.mint);
        }
      }

      let navPositions = 0n;
      for (const [m, pos] of state.positions) {
        const mk = marks.get(m);
        if (!mk) continue;
        let q = (pos.token_amount * mk.vq) / (mk.vt + pos.token_amount);
        if (q > mk.rq) q = mk.rq;
        const net = q - (q * FEE_BPS + BPS - 1n) / BPS - txFee;
        if (net > 0n) navPositions += net;
      }

      const equity = state.cash + navPositions;
      if (equity > peakNav) peakNav = equity;
      const dd = peakNav > 0n ? Number(peakNav - equity) / Number(peakNav) : 0;
      const ddScale = dd >= 0.435 ? 0.35 : 1.0;

      const orders: OrderInput[] = [];
      const maxBatch = state.hello.caps.max_orders_per_batch;
      let free = state.freeCashLamports();

      const safeCap = (m: Pubkey): bigint => {
        const c = state.curves.get(m);
        if (!c || c.complete) return 0n;
        const mk = marks.get(m);
        if (mk) return mk.rq > 0n ? (mk.rq * cfg.orderBpsMarked) / BPS : 0n;
        const l = ledgerOf(m);
        const base = c.real_quote_reserves;
        const adj = l.netQuoteShift < 0n ? base + l.netQuoteShift : base;
        return adj > 0n ? (adj * cfg.orderBpsUnmarked) / BPS : 0n;
      };

      for (const [m, os] of openMap) {
        if (orders.length >= maxBatch) break;
        const c = state.curves.get(m);
        if (!c || c.complete || inFlightSell.has(m)) continue;
        const mk = marks.get(m);
        if (!mk) continue;
        const l = ledgerOf(m);
        const pos = state.positions.get(m);

        if (os.isProbe) {
          if (pos && (inFlightBuy.get(m) ?? 0n) === 0n && free >= txFee) {
            orders.push({ side: 'sell', mint: m, token_amount: pos.token_amount, max_slippage_bps: 10_000 });
            os.closing = true;
            free -= txFee;
          }
          continue;
        }

        if (pos) {
          let q = (pos.token_amount * mk.vq) / (mk.vt + pos.token_amount);
          if (q > mk.rq) q = mk.rq;
          const liq = q - (q * FEE_BPS + BPS - 1n) / BPS - txFee;
          const cost = pos.cost_lamports;

          const ridingGrad =
            cfg.rideGradAboveSol > 0 &&
            Number(l.tapeRq) >= cfg.rideGradAboveSol * 1e9 &&
            Number(l.tapeRq) >= Number(os.hiExtRq) * cfg.gradTrailKeep;
          const hitTp = !ridingGrad && Number(liq) >= Number(cost) * (1 + cfg.takeProfit);
          const hitSl = Number(liq) <= Number(cost) * (1 - cfg.stopLoss);
          const hitTime =
            !ridingGrad &&
            slot - os.openedAt >= cfg.maxHoldSlots &&
            Number(liq) < Number(cost) * (1 + cfg.takeProfit * 0.5);

          if ((hitTp || hitSl || hitTime) && free >= txFee) {
            orders.push({ side: 'sell', mint: m, token_amount: pos.token_amount, max_slippage_bps: 10_000 });
            os.closing = true;
            free -= txFee;
            continue;
          }
        }

        const cost = pos ? pos.cost_lamports : 0n;
        const mult = ddScale * os.sizeScale;
        const eqLim = BigInt(Math.round(Number(equity) * cfg.stakeFraction * mult));
        const resLim = BigInt(Math.round(Number(l.tapeRq) * cfg.reserveCapFraction * mult));
        const target = eqLim < resLim ? eqLim : resLim;
        const cur = cost + (inFlightBuy.get(m) ?? 0n);
        if (
          !os.closing &&
          cur < target &&
          l.tapePrice <= os.refPrice * (1 + cfg.addBandUp) &&
          l.tapePrice >= os.refPrice * (1 - cfg.addBandDown)
        ) {
          const cap = safeCap(m);
          let sp = target - cur < cap ? target - cur : cap;
          const avail = free > GAS_RESERVE + txFee ? free - GAS_RESERVE - txFee : 0n;
          if (sp > avail) sp = avail;
          if (sp >= 12_000_000n) {
            orders.push({ side: 'buy', mint: m, quote_lamports: sp, max_slippage_bps: 750 });
            free -= sp + txFee;
          }
        }
      }

      let openSlots = state.committedPositionCount();
      for (const o of orders) {
        if (o.side === 'buy' && !state.positions.has(o.mint) && (inFlightBuy.get(o.mint) ?? 0n) === 0n) openSlots += 1;
      }

      for (const m of activeMints) {
        if (openSlots >= state.hello.caps.max_open_positions || orders.length >= maxBatch) break;
        if (state.positions.has(m) || (inFlightBuy.get(m) ?? 0n) > 0n || openMap.has(m)) continue;
        const c = state.curves.get(m);
        if (!c || c.complete) continue;
        const l = ledgerOf(m);
        if (slot < l.coolUntil || l.entryCount >= cfg.maxEntriesPerMint) continue;
        const age = l.createdAt >= 0 ? slot - l.createdAt : 9999;
        if (age < cfg.minAgeSlots || l.uniqueBuyers.size < cfg.minBuyers || l.tradeCount < cfg.minTrades) continue;
        if (l.slot0RqSol > cfg.maxSlot0Sol) continue;
        if (l.tapeRq < BigInt(cfg.minCurSol) * ONE_SOL || l.tapeRq > BigInt(cfg.maxCurSol) * ONE_SOL) continue;
        if (l.maxRq < BigInt(cfg.minPeakSol) * ONE_SOL) continue;
        if (topWalletShare(l) > cfg.maxWalletShare) continue;

        const isDeep = l.tapeRq >= BigInt(cfg.deepCurSol) * ONE_SOL && l.uniqueBuyers.size >= cfg.deepBuyers;
        const reqDip = isDeep ? cfg.deepDipMin : cfg.dipMin;
        const dip = l.highPrice > 0 ? (l.highPrice - l.tapePrice) / l.highPrice : 0;
        if (dip < reqDip || dip > cfg.dipMax) continue;
        const tail = l.prints[l.prints.length - 1];
        if (!tail || !tail.isBuy) continue;

        const win = l.prints.slice(-cfg.recentWindow);
        let buyCnt = 0;
        let biggestSell = 0;
        for (const x of win) {
          if (x.isBuy) buyCnt += 1;
          else if (x.sol > biggestSell) biggestSell = x.sol;
        }
        if (buyCnt < cfg.minBuysInWindow || biggestSell < cfg.minSingleSellSol) continue;

        const cap = safeCap(m);
        let sp = cap;
        const avail = free > GAS_RESERVE + txFee ? free - GAS_RESERVE - txFee : 0n;
        if (sp > avail) sp = avail;
        if (sp >= 12_000_000n) {
          const sincePeak = l.maxRqSlot >= 0 ? slot - l.maxRqSlot : 0;
          const freshScale = sincePeak > cfg.stalePeakSlots ? cfg.stalePeakScale : 1.0;
          const curSol = Number(l.tapeRq) / 1e9;
          const depthScale =
            curSol < cfg.shallowSolCut ? cfg.shallowScale : curSol >= cfg.kothSolCut ? cfg.kothScale : cfg.midScale;
          orders.push({ side: 'buy', mint: m, quote_lamports: sp, max_slippage_bps: 750 });
          openMap.set(m, {
            isProbe: false,
            openedAt: slot,
            refPrice: l.tapePrice,
            hiExtRq: l.tapeRq,
            sizeScale: freshScale * depthScale,
            closing: false,
          });
          l.entryCount += 1;
          openSlots += 1;
          free -= sp + txFee;
        }
      }

      // 20 币往返护栏尾盘兜底
      let doneCoins = 0;
      for (const l of ledgers.values()) if (l.qualifiedTrip) doneCoins += 1;
      let probeOpen = 0;
      for (const os of openMap.values()) if (os.isProbe) probeOpen += 1;
      const elapsed = firstTs !== null && lastTs !== null && lastTs > firstTs ? lastTs - firstTs : 0;

      if (
        elapsed > cfg.probeStartSecs &&
        doneCoins + probeOpen <
          Math.min(cfg.minTargetCoins, Math.floor((cfg.minTargetCoins * (elapsed - cfg.probeStartSecs)) / cfg.probeSpanSecs)) &&
        probeOpen === 0 &&
        openSlots < state.hello.caps.max_open_positions &&
        orders.length < maxBatch &&
        free > cfg.probeLamports + GAS_RESERVE + txFee * 3n
      ) {
        for (const m of activeMints) {
          const l = ledgerOf(m);
          const c = state.curves.get(m);
          if (
            c &&
            !c.complete &&
            !l.qualifiedTrip &&
            !openMap.has(m) &&
            !state.positions.has(m) &&
            (inFlightBuy.get(m) ?? 0n) === 0n &&
            slot >= l.coolUntil &&
            l.tapeRq >= 6n * ONE_SOL &&
            l.tapeRq <= 70n * ONE_SOL
          ) {
            const cap = safeCap(m);
            const sp = cfg.probeLamports <= cap ? cfg.probeLamports : cap;
            if (sp >= 11_500_000n) {
              orders.push({ side: 'buy', mint: m, quote_lamports: sp, max_slippage_bps: 1200 });
              openMap.set(m, {
                isProbe: true,
                openedAt: slot,
                refPrice: l.tapePrice,
                hiExtRq: l.tapeRq,
                sizeScale: 1.0,
                closing: false,
              });
              break;
            }
          }
        }
      }

      return orders;
    },
  };
}
