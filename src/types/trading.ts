export type PairId = string;

export type Timeframe = '1m' | '5m' | '15m' | '1H' | '4H' | '1D';

export type MarginMode = 'cross' | 'isolated';
export type OrderType = 'limit' | 'market';
export type PositionSide = 'long' | 'short';

export interface MarketInfo {
  symbol: PairId;
  base: string;
  quote: string;
  label: string;
  lastPrice: number;
  prevPrice: number;
  open24h: number;
  markPrice: number;
  indexPrice: number;
  high24h: number;
  low24h: number;
  volume24h: number; // in USDT
  volume24hBase?: number; // in base coin (OKX volCcy24h)
  fundingRate: number; // e.g. 0.0001 = 0.01%
  maxLeverage: number;
  priceDecimals: number;
  qtyDecimals: number;
  volatility: number;
}

export interface Candle {
  time: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface OrderBookLevel {
  price: number;
  size: number;
  total: number;
}

export interface MarketTrade {
  id: string;
  price: number;
  size: number;
  side: 'buy' | 'sell';
  time: number;
}

export interface Position {
  id: string;
  symbol: PairId;
  side: PositionSide;
  marginMode: MarginMode;
  leverage: number;
  size: number; // base asset qty
  entryPrice: number;
  margin: number; // initial margin in USDT
  liquidationPrice: number;
  takeProfit?: number;
  stopLoss?: number;
  openedAt: number;
  /** Fees paid + PnL from partial closes since the position was opened. */
  realizedPnl?: number;
}

export interface OpenOrder {
  id: string;
  symbol: PairId;
  side: PositionSide;
  orderType: OrderType;
  marginMode: MarginMode;
  leverage: number;
  price: number;
  size: number;
  marginRequired: number;
  takeProfit?: number;
  stopLoss?: number;
  createdAt: number;
  /** Conditional order: waits until the last price crosses this level. */
  triggerPrice?: number;
  /** 'up' = fires when price rises to trigger, 'down' = when it falls to it. */
  triggerDir?: 'up' | 'down';
}

export type CloseReason = 'Market Close' | 'Take Profit' | 'Stop Loss' | 'Liquidated';

/**
 * Origin of a history record.
 * - sim:    produced by the simulator's own matching engine
 * - manual: entered by hand in the trade journal
 * - sample: demo seed data shipped with the app
 */
export type HistorySource = 'sim' | 'manual' | 'sample';

/** Editable fields of a journal entry (derived values are recomputed). */
export interface JournalTradeInput {
  symbol: PairId;
  side: PositionSide;
  marginMode: MarginMode;
  leverage: number;
  size: number;
  entryPrice: number;
  closePrice: number;
  fee?: number; // auto-calculated when omitted
  closeReason: CloseReason;
  openedAt: number;
  closedAt: number;
  note?: string;
}

export interface PositionHistoryItem {
  id: string;
  symbol: PairId;
  side: PositionSide;
  marginMode: MarginMode;
  leverage: number;
  size: number;
  entryPrice: number;
  closePrice: number;
  margin: number;
  realizedPnl: number;
  roePercent: number;
  fee: number;
  closeReason: CloseReason;
  openedAt: number;
  closedAt: number;
  source?: HistorySource; // missing = 'sim' (older saved data)
  note?: string;
  editedAt?: number;
  /** Snapshot of the record before its first edit, kept for audit. */
  original?: Omit<PositionHistoryItem, 'original' | 'editedAt'>;
}

export interface OrderHistoryItem {
  id: string;
  symbol: PairId;
  side: PositionSide;
  action: 'Open Long' | 'Open Short' | 'Close Long' | 'Close Short';
  orderType: OrderType;
  marginMode: MarginMode;
  leverage: number;
  price: number;
  avgFillPrice: number;
  size: number;
  notionalUsdt: number;
  fee: number;
  status: 'Filled' | 'Cancelled';
  createdAt: number;
}

export interface WalletTransaction {
  id: string;
  type: 'Deposit' | 'Open Margin' | 'Close PnL' | 'Fee' | 'Liquidation';
  symbol?: PairId;
  amount: number;
  balanceAfter: number;
  note: string;
  createdAt: number;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'info';
}
