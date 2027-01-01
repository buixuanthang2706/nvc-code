import type { Candle, MarketInfo, MarketTrade, OrderBookLevel, Timeframe } from '../types/trading';

/** Binance USDⓈ-M futures REST base (dev goes through the Vite proxy). */
const BINANCE_FAPI = import.meta.env.DEV ? '/binance-fapi' : 'https://fapi.binance.com';
/** Futures WebSocket routes: market data (trades, klines, ticker, mark price) and public (order book depth). */
export const BINANCE_WS_MARKET = 'wss://fstream.binance.com/market';
export const BINANCE_WS_PUBLIC = 'wss://fstream.binance.com/public';

const INTERVAL: Record<Timeframe, string> = {
  '1m': '1m',
  '5m': '5m',
  '15m': '15m',
  '1H': '1h',
  '4H': '4h',
  '1D': '1d',
};

export const binanceInterval = (tf: Timeframe) => INTERVAL[tf];

/** OKX instrument id (BTC-USDT-SWAP) → Binance futures symbol (BTCUSDT). */
export const toBinanceSymbol = (instId: string) => instId.replace(/-SWAP$/, '').replace(/-/g, '');

/** Historical klines from Binance futures, ascending. Volume is in the base coin. */
export async function fetchBinanceCandles(instId: string, timeframe: Timeframe, limit = 1000): Promise<Candle[]> {
  const res = await fetch(
    `${BINANCE_FAPI}/fapi/v1/klines?symbol=${toBinanceSymbol(instId)}&interval=${INTERVAL[timeframe]}&limit=${limit}`
  );
  if (!res.ok) throw new Error(`Binance klines HTTP ${res.status}`);
  const rows = (await res.json()) as unknown[][];
  if (!Array.isArray(rows)) throw new Error('Binance klines error');
  return rows.map((r) => ({
    time: Math.floor(Number(r[0]) / 1000),
    open: parseFloat(r[1] as string),
    high: parseFloat(r[2] as string),
    low: parseFloat(r[3] as string),
    close: parseFloat(r[4] as string),
    volume: parseFloat(r[5] as string),
  }));
}

// ---------------------------------------------------------------------------
// Markets, order book, trades, open interest (Binance USDⓈ-M futures)
// ---------------------------------------------------------------------------

interface BnSymbolInfo {
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  contractType: string;
  status: string;
  filters: Array<{ filterType: string; tickSize?: string; stepSize?: string }>;
}

interface BnTicker24h {
  symbol: string;
  lastPrice: string;
  openPrice: string;
  highPrice: string;
  lowPrice: string;
  volume: string;
  quoteVolume: string;
}

interface BnPremiumIndex {
  symbol: string;
  markPrice: string;
  indexPrice: string;
  lastFundingRate: string;
  nextFundingTime: number;
}

/** Internal pair id stays in the app's original format (BTC-USDT-SWAP) so saved state keeps working. */
const toPairId = (base: string) => `${base}-USDT-SWAP`;

function countDecimals(step: string | undefined): number {
  if (!step || !step.includes('.')) return 0;
  const frac = step.replace(/0+$/, '').split('.')[1];
  return frac ? frac.length : 0;
}

/** Rough max leverage per pair (Binance's real brackets need an API key). */
function guessMaxLeverage(base: string, rank: number): number {
  if (base === 'BTC' || base === 'ETH') return 125;
  if (rank < 10) return 75;
  if (rank < 40) return 50;
  return 25;
}

let exchangeInfoCache: Map<string, BnSymbolInfo> | null = null;

async function getExchangeInfo(): Promise<Map<string, BnSymbolInfo>> {
  if (exchangeInfoCache) return exchangeInfoCache;
  const res = await fetch(`${BINANCE_FAPI}/fapi/v1/exchangeInfo`);
  if (!res.ok) throw new Error(`Binance exchangeInfo HTTP ${res.status}`);
  const json = (await res.json()) as { symbols: BnSymbolInfo[] };
  const map = new Map<string, BnSymbolInfo>();
  for (const s of json.symbols ?? []) {
    if (s.contractType === 'PERPETUAL' && s.quoteAsset === 'USDT' && s.status === 'TRADING') map.set(s.symbol, s);
  }
  exchangeInfoCache = map;
  return map;
}

/** Top 100 USDT perpetuals by 24h quote volume, with mark/index price and funding rate. */
export async function fetchBinanceMarkets(): Promise<MarketInfo[]> {
  const [info, tickRes, premRes] = await Promise.all([
    getExchangeInfo(),
    fetch(`${BINANCE_FAPI}/fapi/v1/ticker/24hr`),
    fetch(`${BINANCE_FAPI}/fapi/v1/premiumIndex`),
  ]);
  if (!tickRes.ok) throw new Error(`Binance ticker HTTP ${tickRes.status}`);
  const tickers = (await tickRes.json()) as BnTicker24h[];
  const prem = new Map<string, BnPremiumIndex>();
  if (premRes.ok) ((await premRes.json()) as BnPremiumIndex[]).forEach((p) => prem.set(p.symbol, p));

  return tickers
    .filter((t) => info.has(t.symbol) && parseFloat(t.lastPrice) > 0)
    .sort((a, b) => parseFloat(b.quoteVolume) - parseFloat(a.quoteVolume))
    .slice(0, 100)
    .map((t, rank) => {
      const s = info.get(t.symbol)!;
      const p = prem.get(t.symbol);
      const last = parseFloat(t.lastPrice);
      const tick = s.filters.find((f) => f.filterType === 'PRICE_FILTER')?.tickSize;
      const lot = s.filters.find((f) => f.filterType === 'LOT_SIZE')?.stepSize;
      return {
        symbol: toPairId(s.baseAsset),
        base: s.baseAsset,
        quote: 'USDT',
        label: `${s.baseAsset}USDT`,
        lastPrice: last,
        prevPrice: last,
        open24h: parseFloat(t.openPrice) || last,
        markPrice: p ? parseFloat(p.markPrice) || last : last,
        indexPrice: p ? parseFloat(p.indexPrice) || last : last,
        high24h: parseFloat(t.highPrice) || last,
        low24h: parseFloat(t.lowPrice) || last,
        volume24h: parseFloat(t.quoteVolume) || 0,
        volume24hBase: parseFloat(t.volume) || 0,
        fundingRate: p ? parseFloat(p.lastFundingRate) || 0 : 0,
        maxLeverage: guessMaxLeverage(s.baseAsset, rank),
        priceDecimals: countDecimals(tick),
        qtyDecimals: countDecimals(lot),
        volatility: 0.0008,
      } satisfies MarketInfo;
    });
}

/** Convert raw [price, qty] rows into levels with cumulative totals (asks returned highest first). */
export function toBookLevels(rawAsks: string[][], rawBids: string[][]): { asks: OrderBookLevel[]; bids: OrderBookLevel[] } {
  let c = 0;
  const asks = rawAsks
    .map((a) => {
      const price = parseFloat(a[0]);
      const size = parseFloat(a[1]);
      c += size;
      return { price, size, total: c };
    })
    .reverse();
  c = 0;
  const bids = rawBids.map((b) => {
    const price = parseFloat(b[0]);
    const size = parseFloat(b[1]);
    c += size;
    return { price, size, total: c };
  });
  return { asks, bids };
}

export async function fetchBinanceOrderBook(instId: string, limit = 50) {
  const res = await fetch(`${BINANCE_FAPI}/fapi/v1/depth?symbol=${toBinanceSymbol(instId)}&limit=${limit}`);
  if (!res.ok) throw new Error(`Binance depth HTTP ${res.status}`);
  const json = (await res.json()) as { asks: string[][]; bids: string[][] };
  return toBookLevels(json.asks ?? [], json.bids ?? []);
}

/** Recent trades, newest first. */
export async function fetchBinanceTrades(instId: string, limit = 25): Promise<MarketTrade[]> {
  const res = await fetch(`${BINANCE_FAPI}/fapi/v1/trades?symbol=${toBinanceSymbol(instId)}&limit=${limit}`);
  if (!res.ok) throw new Error(`Binance trades HTTP ${res.status}`);
  const rows = (await res.json()) as Array<{ id: number; price: string; qty: string; time: number; isBuyerMaker: boolean }>;
  return rows
    .map((r) => ({
      id: String(r.id),
      price: parseFloat(r.price),
      size: parseFloat(r.qty),
      side: (r.isBuyerMaker ? 'sell' : 'buy') as 'buy' | 'sell',
      time: r.time,
    }))
    .reverse();
}

/** Open interest in USDT (contracts in base coin × mark price). */
export async function fetchBinanceOpenInterestUsd(instId: string): Promise<number> {
  const sym = toBinanceSymbol(instId);
  const [oiRes, premRes] = await Promise.all([
    fetch(`${BINANCE_FAPI}/fapi/v1/openInterest?symbol=${sym}`),
    fetch(`${BINANCE_FAPI}/fapi/v1/premiumIndex?symbol=${sym}`),
  ]);
  if (!oiRes.ok || !premRes.ok) throw new Error('Binance open interest error');
  const oi = (await oiRes.json()) as { openInterest: string };
  const p = (await premRes.json()) as BnPremiumIndex;
  return (parseFloat(oi.openInterest) || 0) * (parseFloat(p.markPrice) || 0);
}
