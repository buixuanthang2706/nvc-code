import type { MarginMode, PositionSide } from '../types/trading';

export function formatPrice(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '0.00';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatQty(value: number, decimals = 4): string {
  if (!Number.isFinite(value)) return '0';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

export function formatUsdt(value: number, showSign = false): string {
  if (!Number.isFinite(value)) return '0.00';
  const abs = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (showSign) {
    return value > 0 ? `+${abs}` : value < 0 ? `-${abs}` : abs;
  }
  return value < 0 ? `-${abs}` : abs;
}

export function formatCompactUsdt(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(2)}K`;
  return value.toFixed(2);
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

export function calcLiquidationPrice(
  entryPrice: number,
  leverage: number,
  side: PositionSide,
  marginMode: MarginMode = 'isolated'
): number {
  // Maintenance margin rate ~ 0.5% (0.005)
  const mmr = 0.005;
  const effectiveLev = marginMode === 'cross' ? Math.max(1, leverage * 0.85) : leverage;
  const moveFactor = Math.max(0.004, 1 / effectiveLev - mmr);
  if (side === 'long') {
    return Math.max(0, entryPrice * (1 - moveFactor));
  }
  return entryPrice * (1 + moveFactor);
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
