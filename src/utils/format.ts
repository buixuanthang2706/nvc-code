import type { MarginMode, PositionSide } from '../types/trading';

/** Number locale for display. vi-VN → 50.744,2 ; en-US → 50,744.2. Set by LanguageProvider. */
let numberLocale = 'vi-VN';
export function setNumberLocale(locale: string): void {
  numberLocale = locale;
}

/** Fixed-decimal number in the current display locale. */
export function fmtNum(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return (0).toFixed(decimals);
  return value.toLocaleString(numberLocale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Signed percent, e.g. +4,27% */
export function fmtPct(value: number, decimals = 2, signed = true): string {
  const sign = signed && value > 0 ? '+' : '';
  return `${sign}${fmtNum(value, decimals)}%`;
}

export function formatPrice(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '0.00';
  return value.toLocaleString(numberLocale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatQty(value: number, decimals = 4): string {
  if (!Number.isFinite(value)) return '0';
  return value.toLocaleString(numberLocale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

export function formatUsdt(value: number, showSign = false): string {
  if (!Number.isFinite(value)) return '0.00';
  const abs = Math.abs(value).toLocaleString(numberLocale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (showSign) {
    return value > 0 ? `+${abs}` : value < 0 ? `-${abs}` : abs;
  }
  return value < 0 ? `-${abs}` : abs;
}

export function formatCompactUsdt(value: number): string {
  if (value >= 1_000_000_000) return `${fmtNum(value / 1_000_000_000)}B`;
  if (value >= 1_000_000) return `${fmtNum(value / 1_000_000)}M`;
  if (value >= 1_000) return `${fmtNum(value / 1_000)}K`;
  return fmtNum(value);
}

export function formatDateTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatTimeOnly(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** Maintenance margin rate used for liquidation and margin ratio (single tier). */
export const MAINT_MARGIN_RATE = 0.005;

/**
 * Isolated liquidation price (Binance one-way formula, single position):
 *   long : LP = (Q·EP − M) / (Q·(1 − MMR))
 *   short: LP = (Q·EP + M) / (Q·(1 + MMR))
 * With M = Q·EP / leverage this reduces to the expressions below.
 * For cross mode this is only a pre-trade estimate; see computeLiquidationPrices.
 */
export function calcLiquidationPrice(
  entryPrice: number,
  leverage: number,
  side: PositionSide,
  _marginMode: MarginMode = 'isolated'
): number {
  void _marginMode;
  const mmr = MAINT_MARGIN_RATE;
  const lev = Math.max(1, leverage);
  if (side === 'long') {
    return Math.max(0, (entryPrice * (1 - 1 / lev)) / (1 - mmr));
  }
  return (entryPrice * (1 + 1 / lev)) / (1 + mmr);
}

/** Liquidation price given the margin that backs the position (Binance formula). */
export function liqPriceFromMargin(side: PositionSide, entryPrice: number, qty: number, margin: number): number {
  if (qty <= 0) return 0;
  const mmr = MAINT_MARGIN_RATE;
  if (side === 'long') return Math.max(0, (qty * entryPrice - margin) / (qty * (1 - mmr)));
  return (qty * entryPrice + margin) / (qty * (1 + mmr));
}

interface LiqPos {
  id: string;
  symbol: string;
  side: PositionSide;
  marginMode: MarginMode;
  size: number;
  entryPrice: number;
  margin: number;
}

/**
 * Liquidation price per position.
 * - isolated: backed only by its own margin.
 * - cross: backed by the cross wallet (free balance + all cross margin) plus the
 *   unrealized PnL minus maintenance margin of the other cross positions.
 */
export function computeLiquidationPrices(
  positions: LiqPos[],
  markOf: (symbol: string) => number | undefined,
  freeBalance: number
): Record<string, number> {
  const res: Record<string, number> = {};
  const cross = positions.filter((p) => p.marginMode === 'cross');
  const crossWallet = freeBalance + cross.reduce((s, p) => s + p.margin, 0);
  const contrib = (p: LiqPos) => {
    const mark = markOf(p.symbol) ?? p.entryPrice;
    return calcUnrealizedPnl(p.side, p.entryPrice, mark, p.size) - p.size * mark * MAINT_MARGIN_RATE;
  };
  const totalContrib = cross.reduce((s, p) => s + contrib(p), 0);
  for (const p of positions) {
    if (p.marginMode === 'cross') {
      const backing = crossWallet + totalContrib - contrib(p);
      res[p.id] = liqPriceFromMargin(p.side, p.entryPrice, p.size, backing);
    } else {
      res[p.id] = liqPriceFromMargin(p.side, p.entryPrice, p.size, p.margin);
    }
  }
  return res;
}

export function calcUnrealizedPnl(
  side: PositionSide,
  entryPrice: number,
  markPrice: number,
  size: number
): number {
  if (side === 'long') {
    return (markPrice - entryPrice) * size;
  }
  return (entryPrice - markPrice) * size;
}

/** "BTC-USDT-SWAP" -> "BTCUSDT" for display; the raw instId is still used for API calls. */
export function displaySymbol(instId: string): string {
  return instId.replace(/-SWAP$/, '').replace(/-/g, '');
}

/** 24h change in percent from open24h. */
export function marketChangePct(m: { lastPrice: number; open24h: number }): number {
  return m.open24h > 0 ? ((m.lastPrice - m.open24h) / m.open24h) * 100 : 0;
}
