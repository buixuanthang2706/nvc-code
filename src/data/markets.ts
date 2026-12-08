import type {
  Candle,
  MarketInfo,
  MarketTrade,
  OrderBookLevel,
  OrderHistoryItem,
  PairId,
  PositionHistoryItem,
  Timeframe,
  WalletTransaction,
} from '../types/trading';

export const TIMEFRAME_SECONDS: Record<Timeframe, number> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1H': 3600,
  '4H': 14400,
  '1D': 86400,
};

export const INITIAL_MARKETS: Record<PairId, MarketInfo> = {
  'BTC-USDT-SWAP': {
    symbol: 'BTC-USDT-SWAP',
    base: 'BTC',
    quote: 'USDT',
    label: 'BTCUSDT Vĩnh viễn',
    lastPrice: 96420.5,
    prevPrice: 96410.0,
    open24h: 94180.0,
    markPrice: 96424.1,
    indexPrice: 96418.8,
    high24h: 97280.0,
    low24h: 93650.0,
    volume24h: 4_820_540_000,
    fundingRate: 0.00012,
    maxLeverage: 125,
    priceDecimals: 1,
    qtyDecimals: 4,
    volatility: 0.00065,
  },
  'ETH-USDT-SWAP': {
    symbol: 'ETH-USDT-SWAP',
    base: 'ETH',
    quote: 'USDT',
    label: 'ETHUSDT Vĩnh viễn',
    lastPrice: 3428.4,
    prevPrice: 3427.9,
    open24h: 3345.0,
    markPrice: 3428.9,
    indexPrice: 3428.1,
    high24h: 3482.5,
    low24h: 3310.2,
    volume24h: 2_310_400_000,
    fundingRate: 0.0001,
    maxLeverage: 100,
    priceDecimals: 2,
    qtyDecimals: 3,
    volatility: 0.0008,
  },
  'SOL-USDT-SWAP': {
    symbol: 'SOL-USDT-SWAP',
    base: 'SOL',
    quote: 'USDT',
    label: 'SOLUSDT Vĩnh viễn',
    lastPrice: 218.65,
    prevPrice: 218.8,
    open24h: 224.1,
    markPrice: 218.7,
    indexPrice: 218.62,
    high24h: 226.4,
    low24h: 214.2,
    volume24h: 1_180_250_000,
    fundingRate: -0.00004,
    maxLeverage: 75,
    priceDecimals: 2,
    qtyDecimals: 2,
    volatility: 0.0011,
  },
  'BNB-USDT-SWAP': {
    symbol: 'BNB-USDT-SWAP',
    base: 'BNB',
    quote: 'USDT',
    label: 'BNBUSDT Vĩnh viễn',
    lastPrice: 684.3,
    prevPrice: 684.1,
    open24h: 671.5,
    markPrice: 684.45,
    indexPrice: 684.2,
    high24h: 692.0,
    low24h: 668.4,
    volume24h: 590_120_000,
    fundingRate: 0.00008,
    maxLeverage: 75,
    priceDecimals: 2,
    qtyDecimals: 2,
    volatility: 0.00075,
  },
  'DOGE-USDT-SWAP': {
    symbol: 'DOGE-USDT-SWAP',
    base: 'DOGE',
    quote: 'USDT',
    label: 'DOGEUSDT Vĩnh viễn',
    lastPrice: 0.3842,
    prevPrice: 0.384,
    open24h: 0.3695,
    markPrice: 0.3843,
    indexPrice: 0.3841,
    high24h: 0.395,
    low24h: 0.362,
    volume24h: 840_900_000,
    fundingRate: 0.00018,
    maxLeverage: 50,
    priceDecimals: 4,
    qtyDecimals: 0,
    volatility: 0.0014,
  },
};

// Deterministic pseudo-random helper per symbol+tf so charts look consistent
function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function generateHistoricalCandles(
  market: MarketInfo,
  timeframe: Timeframe,
  count = 160
): Candle[] {
  const stepSec = TIMEFRAME_SECONDS[timeframe];
  const nowSec = Math.floor(Date.now() / 1000);
  const currentBucket = Math.floor(nowSec / stepSec) * stepSec;

  const seed =
    market.symbol.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) * 13 +
    stepSec;
  const rand = seededRandom(seed);

  const scaleFactor = Math.sqrt(stepSec / 60);
  const vol = market.volatility * scaleFactor * 1.4;

  // Walk backwards from lastPrice so the last candle closes at market.lastPrice
  const candles: Candle[] = [];
  let close = market.lastPrice;

  for (let i = 0; i < count; i++) {
    const time = currentBucket - i * stepSec;
    const pctChange = (rand() - 0.495) * vol * 2.2;
    const open = Number(
      (close / (1 + pctChange)).toFixed(market.priceDecimals)
    );
    const wickUp = rand() * vol * 0.9 * Math.max(open, close);
    const wickDown = rand() * vol * 0.9 * Math.max(open, close);
    const high = Number(
      (Math.max(open, close) + wickUp).toFixed(market.priceDecimals)
    );
    const low = Number(
      Math.max(0.0001, Math.min(open, close) - wickDown).toFixed(
        market.priceDecimals
      )
    );
    const volume = Number(
      ((50 + rand() * 450) * (1000 / Math.max(1, market.lastPrice / 100))).toFixed(2)
    );

    candles.unshift({
      time,
      open,
      high,
      low,
      close: Number(close.toFixed(market.priceDecimals)),
      volume,
    });
    close = open;
  }

  return candles;
}

export function generateOrderBook(
  lastPrice: number,
  priceDecimals: number,
  qtyDecimals: number,
  levels = 11
): { asks: OrderBookLevel[]; bids: OrderBookLevel[] } {
  const step = Math.pow(10, -priceDecimals) * (lastPrice > 10000 ? 15 : lastPrice > 1000 ? 5 : 2);
  const asks: OrderBookLevel[] = [];
  const bids: OrderBookLevel[] = [];

  let askCum = 0;
  for (let i = 1; i <= levels; i++) {
    const price = Number((lastPrice + i * step * (0.8 + Math.random() * 0.4)).toFixed(priceDecimals));
    const baseSize = (0.15 + Math.random() * 3.8) * (lastPrice < 10 ? 400 : lastPrice < 500 ? 15 : 1);
    const size = Number(baseSize.toFixed(qtyDecimals));
    askCum = Number((askCum + size).toFixed(qtyDecimals));
    asks.push({ price, size, total: askCum });
  }

  let bidCum = 0;
  for (let i = 1; i <= levels; i++) {
    const price = Number(Math.max(0.0001, lastPrice - i * step * (0.8 + Math.random() * 0.4)).toFixed(priceDecimals));
    const baseSize = (0.15 + Math.random() * 3.8) * (lastPrice < 10 ? 400 : lastPrice < 500 ? 15 : 1);
    const size = Number(baseSize.toFixed(qtyDecimals));
    bidCum = Number((bidCum + size).toFixed(qtyDecimals));
    bids.push({ price, size, total: bidCum });
  }

  // Asks displayed highest on top, lowest near spread
  return { asks: asks.reverse(), bids };
}

export function generateInitialTrades(
  lastPrice: number,
  priceDecimals: number,
  qtyDecimals: number,
  count = 20
): MarketTrade[] {
  const now = Date.now();
  const trades: MarketTrade[] = [];
  for (let i = 0; i < count; i++) {
    const side = Math.random() > 0.48 ? 'buy' : 'sell';
    const offset = (Math.random() - 0.5) * lastPrice * 0.0006;
    const price = Number((lastPrice + offset).toFixed(priceDecimals));
    const rawQty = (0.02 + Math.random() * 1.4) * (lastPrice < 10 ? 500 : lastPrice < 500 ? 10 : 1);
    trades.push({
      id: `seed-tr-${i}-${now}`,
      price,
      size: Number(rawQty.toFixed(qtyDecimals)),
      side,
      time: now - i * 1800,
    });
  }
  return trades;
}

const now = Date.now();
const HOUR = 3600 * 1000;

export const SEED_POSITION_HISTORY: PositionHistoryItem[] = [
  {
    id: 'pos-hist-1',
    symbol: 'BTC-USDT-SWAP',
    side: 'long',
    marginMode: 'isolated',
    leverage: 20,
    size: 0.25,
    entryPrice: 94210.0,
    closePrice: 95890.5,
    margin: 1177.63,
    realizedPnl: 420.13,
    roePercent: 35.68,
    fee: 19.01,
    closeReason: 'Take Profit',
    openedAt: now - 18 * HOUR,
    closedAt: now - 11 * HOUR,
  },
  {
    id: 'pos-hist-2',
    symbol: 'ETH-USDT-SWAP',
    side: 'short',
    marginMode: 'cross',
    leverage: 10,
    size: 3.5,
    entryPrice: 3395.2,
    closePrice: 3442.0,
    margin: 1188.32,
    realizedPnl: -163.8,
    roePercent: -13.78,
    fee: 9.57,
    closeReason: 'Stop Loss',
    openedAt: now - 30 * HOUR,
    closedAt: now - 24 * HOUR,
  },
  {
    id: 'pos-hist-3',
    symbol: 'SOL-USDT-SWAP',
    side: 'long',
    marginMode: 'isolated',
    leverage: 25,
    size: 40,
    entryPrice: 211.4,
    closePrice: 219.8,
    margin: 338.24,
    realizedPnl: 336.0,
    roePercent: 99.34,
    fee: 6.9,
    closeReason: 'Market Close',
    openedAt: now - 48 * HOUR,
    closedAt: now - 39 * HOUR,
  },
  {
    id: 'pos-hist-4',
    symbol: 'DOGE-USDT-SWAP',
    side: 'short',
    marginMode: 'isolated',
    leverage: 15,
    size: 15000,
    entryPrice: 0.391,
    closePrice: 0.3785,
    margin: 391.0,
    realizedPnl: 187.5,
    roePercent: 47.95,
    fee: 4.62,
    closeReason: 'Take Profit',
    openedAt: now - 72 * HOUR,
    closedAt: now - 61 * HOUR,
  },
];

export const SEED_ORDER_HISTORY: OrderHistoryItem[] = [
  {
    id: 'ORD-984120',
    symbol: 'BTC-USDT-SWAP',
    side: 'long',
    action: 'Close Long',
    orderType: 'limit',
    marginMode: 'isolated',
    leverage: 20,
    price: 95890.5,
    avgFillPrice: 95890.5,
    size: 0.25,
    notionalUsdt: 23972.63,
    fee: 9.59,
    status: 'Filled',
    createdAt: now - 11 * HOUR,
  },
  {
    id: 'ORD-984055',
    symbol: 'BTC-USDT-SWAP',
    side: 'long',
    action: 'Open Long',
    orderType: 'market',
    marginMode: 'isolated',
    leverage: 20,
    price: 94210.0,
    avgFillPrice: 94210.0,
    size: 0.25,
    notionalUsdt: 23552.5,
    fee: 9.42,
    status: 'Filled',
    createdAt: now - 18 * HOUR,
  },
  {
    id: 'ORD-983810',
    symbol: 'ETH-USDT-SWAP',
    side: 'short',
    action: 'Close Short',
    orderType: 'market',
    marginMode: 'cross',
    leverage: 10,
    price: 3442.0,
    avgFillPrice: 3442.0,
    size: 3.5,
    notionalUsdt: 12047.0,
    fee: 4.82,
    status: 'Filled',
    createdAt: now - 24 * HOUR,
  },
  {
    id: 'ORD-983502',
    symbol: 'SOL-USDT-SWAP',
    side: 'long',
    action: 'Open Long',
    orderType: 'limit',
    marginMode: 'isolated',
    leverage: 25,
    price: 205.0,
    avgFillPrice: 0,
    size: 25,
    notionalUsdt: 5125.0,
    fee: 0,
    status: 'Cancelled',
    createdAt: now - 35 * HOUR,
  },
];

export const SEED_TRANSACTIONS: WalletTransaction[] = [
  {
    id: 'tx-104',
    type: 'Close PnL',
    symbol: 'BTC-USDT-SWAP',
    amount: 420.13,
    balanceAfter: 10000.0,
    note: 'Đóng vị thế Long BTC-USDT-SWAP (Take Profit)',
    createdAt: now - 11 * HOUR,
  },
  {
    id: 'tx-103',
    type: 'Fee',
    symbol: 'BTC-USDT-SWAP',
    amount: -9.59,
    balanceAfter: 9579.87,
    note: 'Phí giao dịch đóng lệnh BTC-USDT-SWAP',
    createdAt: now - 11 * HOUR,
  },
  {
    id: 'tx-102',
    type: 'Close PnL',
    symbol: 'ETH-USDT-SWAP',
    amount: -163.8,
    balanceAfter: 9589.46,
    note: 'Đóng vị thế Short ETH-USDT-SWAP (Stop Loss)',
    createdAt: now - 24 * HOUR,
  },
  {
    id: 'tx-101',
    type: 'Deposit',
    amount: 9260.0,
    balanceAfter: 9260.0,
    note: 'Nạp vốn tài khoản Demo Futures OKX',
    createdAt: now - 80 * HOUR,
  },
];
