import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  generateHistoricalCandles,
  generateInitialTrades,
  generateOrderBook,
  INITIAL_MARKETS,
  SEED_ORDER_HISTORY,
  SEED_POSITION_HISTORY,
  SEED_TRANSACTIONS,
  TIMEFRAME_SECONDS,
} from '../data/markets';
import {
  fetchOkxCandles,
  fetchOkxFundingAndMark,
  fetchOkxOrderBook,
  fetchOkxTrades,
  fetchTop100OkxMarkets,
} from '../services/okxApi';
import type {
  Candle,
  CloseReason,
  MarginMode,
  MarketInfo,
  MarketTrade,
  OpenOrder,
  OrderBookLevel,
  OrderHistoryItem,
  OrderType,
  PairId,
  Position,
  PositionHistoryItem,
  JournalTradeInput,
  PositionSide,
  Timeframe,
  ToastMessage,
  WalletTransaction,
} from '../types/trading';
import { calcLiquidationPrice, calcUnrealizedPnl, formatPrice } from '../utils/format';

const STORAGE_KEY = 'okx_futures_demo_state_v1';
const TAKER_FEE_RATE = 0.0005;
const MAKER_FEE_RATE = 0.0002;

interface PersistedState {
  balance: number;
  positions: Position[];
  openOrders: OpenOrder[];
  positionHistory: PositionHistoryItem[];
  orderHistory: OrderHistoryItem[];
  transactions: WalletTransaction[];
}

function loadPersistedState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      if (typeof parsed.balance === 'number') {
        return {
          ...parsed,
          positionHistory: (parsed.positionHistory ?? []).map(normalizeSource),
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    balance: 10000,
    positions: [],
    openOrders: [],
    positionHistory: SEED_POSITION_HISTORY.map(normalizeSource),
    orderHistory: SEED_ORDER_HISTORY,
    transactions: SEED_TRANSACTIONS,
  };
}

/** Seed records (ids "pos-hist-*") are demo samples; anything else without a source came from the simulator. */
function normalizeSource(p: PositionHistoryItem): PositionHistoryItem {
  if (p.source) return p;
  return { ...p, source: p.id.startsWith('pos-hist-') ? 'sample' : 'sim' };
}

/** Recompute margin / PnL / ROE / fee for a journal entry from its raw inputs. */
export function computeJournalTrade(input: JournalTradeInput) {
  const dir = input.side === 'long' ? 1 : -1;
  const margin = (input.entryPrice * input.size) / Math.max(1, input.leverage);
  const realizedPnl =
    input.closeReason === 'Liquidated'
      ? -margin
      : (input.closePrice - input.entryPrice) * input.size * dir;
  const fee =
    input.fee ??
    (input.entryPrice + input.closePrice) * input.size * TAKER_FEE_RATE;
  const roePercent = margin > 0 ? (realizedPnl / margin) * 100 : 0;
  return {
    margin: Number(margin.toFixed(2)),
    realizedPnl: Number(realizedPnl.toFixed(2)),
    roePercent: Number(roePercent.toFixed(2)),
    fee: Number(fee.toFixed(2)),
  };
}

function snapshot(p: PositionHistoryItem): PositionHistoryItem['original'] {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { original: _o, editedAt: _e, ...rest } = p;
  return rest;
}

interface PlaceOrderParams {
  symbol: PairId;
  side: PositionSide;
  orderType: OrderType;
  marginMode: MarginMode;
  leverage: number;
  price?: number;
  size: number;
  takeProfit?: number;
  stopLoss?: number;
}

interface TradingContextValue {
  markets: Record<PairId, MarketInfo>;
  marketList: MarketInfo[];
  isLiveOkx: boolean;
  selectedSymbol: PairId;
  setSelectedSymbol: (symbol: PairId) => void;
  timeframe: Timeframe;
  setTimeframe: (tf: Timeframe) => void;
  candles: Candle[];
  orderBook: { asks: OrderBookLevel[]; bids: OrderBookLevel[] };
  recentTrades: MarketTrade[];
  prefillPrice: number | null;
  setPrefillPrice: (price: number | null) => void;

  balance: number;
  totalUnrealizedPnl: number;
  totalMarginUsed: number;
  equity: number;

  positions: Position[];
  openOrders: OpenOrder[];
  positionHistory: PositionHistoryItem[];
  orderHistory: OrderHistoryItem[];
  transactions: WalletTransaction[];
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;

  placeOrder: (params: PlaceOrderParams) => boolean;
  closePosition: (positionId: string, percent?: number, reason?: CloseReason) => void;
  closeAllPositions: () => void;
  reversePosition: (positionId: string) => void;
  updateTpSl: (positionId: string, tp?: number, sl?: number) => void;
  cancelOrder: (orderId: string) => void;
  depositDemo: (amount: number) => void;
  resetDemoAccount: () => void;

  // Trade journal (does not affect wallet balance)
  addJournalTrade: (input: JournalTradeInput) => void;
  editJournalTrade: (id: string, input: JournalTradeInput) => void;
  deleteJournalTrade: (id: string) => void;
  restoreJournalTrade: (id: string) => void;
  importJournalTrades: (items: PositionHistoryItem[]) => number;
}

const TradingContext = createContext<TradingContextValue | null>(null);

export const TradingProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const initial = useMemo(() => loadPersistedState(), []);

  const [markets, setMarkets] = useState<Record<PairId, MarketInfo>>(INITIAL_MARKETS);
  const [marketOrder, setMarketOrder] = useState<PairId[]>(() =>
    Object.keys(INITIAL_MARKETS)
  );
  const [isLiveOkx, setIsLiveOkx] = useState<boolean>(false);

  const [selectedSymbol, setSelectedSymbol] = useState<PairId>('BTC-USDT-SWAP');
  const [timeframe, setTimeframe] = useState<Timeframe>('15m');

  const [candles, setCandles] = useState<Candle[]>(() =>
    generateHistoricalCandles(INITIAL_MARKETS['BTC-USDT-SWAP'], '15m')
  );
  const [orderBook, setOrderBook] = useState(() =>
    generateOrderBook(
      INITIAL_MARKETS['BTC-USDT-SWAP'].lastPrice,
      INITIAL_MARKETS['BTC-USDT-SWAP'].priceDecimals,
      INITIAL_MARKETS['BTC-USDT-SWAP'].qtyDecimals
    )
  );
  const [recentTrades, setRecentTrades] = useState<MarketTrade[]>(() =>
    generateInitialTrades(
      INITIAL_MARKETS['BTC-USDT-SWAP'].lastPrice,
      INITIAL_MARKETS['BTC-USDT-SWAP'].priceDecimals,
      INITIAL_MARKETS['BTC-USDT-SWAP'].qtyDecimals
    )
  );
  const [prefillPrice, setPrefillPrice] = useState<number | null>(null);

  const [balance, setBalance] = useState<number>(initial.balance);
  const [positions, setPositions] = useState<Position[]>(initial.positions);
  const [openOrders, setOpenOrders] = useState<OpenOrder[]>(initial.openOrders);
  const [positionHistory, setPositionHistory] = useState<PositionHistoryItem[]>(
    initial.positionHistory
  );
  const [orderHistory, setOrderHistory] = useState<OrderHistoryItem[]>(
    initial.orderHistory
  );
  const [transactions, setTransactions] = useState<WalletTransaction[]>(
    initial.transactions
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const marketsRef = useRef(markets);
  marketsRef.current = markets;
  const balanceRef = useRef(balance);
  balanceRef.current = balance;
  const positionsRef = useRef(positions);
  positionsRef.current = positions;
  const openOrdersRef = useRef(openOrders);
  openOrdersRef.current = openOrders;
  const isLiveOkxRef = useRef(isLiveOkx);
  isLiveOkxRef.current = isLiveOkx;

  const pushToast = useCallback(
    (title: string, description?: string, variant: ToastMessage['variant'] = 'info') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Persist account state
  useEffect(() => {
    try {
      const state: PersistedState = {
        balance,
        positions,
        openOrders,
        positionHistory,
        orderHistory,
        transactions,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [balance, positions, openOrders, positionHistory, orderHistory, transactions]);

  const executeClosePosition = useCallback(
    (
      pos: Position,
      closePrice: number,
      percent: number,
      reason: CloseReason
    ) => {
      const ratio = Math.min(1, Math.max(0.01, percent / 100));
      const closeSize = Number((pos.size * ratio).toFixed(6));
      const releasedMargin = pos.margin * ratio;
      const notional = closeSize * closePrice;
      const fee = reason === 'Liquidated' ? 0 : notional * TAKER_FEE_RATE;

      const rawPnl =
        reason === 'Liquidated'
          ? -releasedMargin
          : calcUnrealizedPnl(pos.side, pos.entryPrice, closePrice, closeSize);

      const roePercent = releasedMargin > 0 ? (rawPnl / releasedMargin) * 100 : 0;
      const netReturn = Math.max(0, releasedMargin + rawPnl - fee);
      const now = Date.now();

      setBalance((prev) => Number((prev + netReturn).toFixed(4)));
      // Keep the ref in sync so an order placed right after (e.g. reverse) sees the freed margin.
      balanceRef.current = Number((balanceRef.current + netReturn).toFixed(4));

      if (ratio >= 0.999) {
        setPositions((prev) => prev.filter((p) => p.id !== pos.id));
      } else {
        setPositions((prev) =>
          prev.map((p) =>
            p.id === pos.id
              ? {
                  ...p,
                  size: Number((p.size - closeSize).toFixed(6)),
                  margin: Number((p.margin - releasedMargin).toFixed(4)),
                  realizedPnl: Number(((p.realizedPnl ?? 0) + rawPnl - fee).toFixed(4)),
                }
              : p
          )
        );
      }

      const histItem: PositionHistoryItem = {
        id: `ph-${now}-${Math.random().toString(36).slice(2, 6)}`,
        symbol: pos.symbol,
        side: pos.side,
        marginMode: pos.marginMode,
        leverage: pos.leverage,
        size: closeSize,
        entryPrice: pos.entryPrice,
        closePrice,
        margin: Number(releasedMargin.toFixed(2)),
        realizedPnl: Number(rawPnl.toFixed(2)),
        roePercent: Number(roePercent.toFixed(2)),
        fee: Number(fee.toFixed(2)),
        closeReason: reason,
        openedAt: pos.openedAt,
        closedAt: now,
        source: 'sim',
      };
      setPositionHistory((prev) => [histItem, ...prev]);

      const orderHist: OrderHistoryItem = {
        id: `ORD-${Math.floor(100000 + Math.random() * 900000)}`,
        symbol: pos.symbol,
        side: pos.side,
        action: pos.side === 'long' ? 'Close Long' : 'Close Short',
        orderType: reason === 'Market Close' || reason === 'Liquidated' ? 'market' : 'limit',
        marginMode: pos.marginMode,
        leverage: pos.leverage,
        price: closePrice,
        avgFillPrice: closePrice,
        size: closeSize,
        notionalUsdt: Number(notional.toFixed(2)),
        fee: Number(fee.toFixed(2)),
        status: 'Filled',
        createdAt: now,
      };
      setOrderHistory((prev) => [orderHist, ...prev]);

      const nextBal = Number((balanceRef.current + netReturn).toFixed(2));
      const tx: WalletTransaction = {
        id: `tx-${now}-${Math.random().toString(36).slice(2, 5)}`,
        type: reason === 'Liquidated' ? 'Liquidation' : 'Close PnL',
        symbol: pos.symbol,
        amount: Number((rawPnl - fee).toFixed(2)),
        balanceAfter: nextBal,
        note: `Đóng ${pos.side === 'long' ? 'Long' : 'Short'} ${pos.symbol} (${reason})`,
        createdAt: now,
      };
      setTransactions((prev) => [tx, ...prev]);

      const m = marketsRef.current[pos.symbol];
      const decimals = m?.priceDecimals ?? 2;
      if (reason === 'Liquidated') {
        pushToast(
          `Thanh lý vị thế ${pos.symbol}`,
          `${pos.side.toUpperCase()} ${pos.leverage}x bị thanh lý tại ${formatPrice(closePrice, decimals)}`,
          'error'
        );
      } else {
        pushToast(
          `Đã đóng ${pos.side.toUpperCase()} ${pos.symbol}`,
          `${reason} @ ${formatPrice(closePrice, decimals)} | PnL: ${rawPnl >= 0 ? '+' : ''}${rawPnl.toFixed(2)} USDT`,
          rawPnl >= 0 ? 'success' : 'info'
        );
      }
    },
    [pushToast]
  );

  const openOrMergePosition = useCallback(
    (
      symbol: PairId,
      side: PositionSide,
      marginMode: MarginMode,
      leverage: number,
      fillPrice: number,
      size: number,
      marginUsed: number,
      fee: number,
      orderType: OrderType,
      takeProfit?: number,
      stopLoss?: number
    ) => {
      const now = Date.now();
      setPositions((prev) => {
        const existingIdx = prev.findIndex(
          (p) =>
            p.symbol === symbol &&
            p.side === side &&
            p.marginMode === marginMode
        );
        if (existingIdx >= 0) {
          const ex = prev[existingIdx];
          const totalSize = Number((ex.size + size).toFixed(6));
          const avgEntry =
            (ex.entryPrice * ex.size + fillPrice * size) / totalSize;
          const totalMargin = Number((ex.margin + marginUsed).toFixed(4));
          const liq = calcLiquidationPrice(avgEntry, leverage, side, marginMode);
          const updated: Position = {
            ...ex,
            leverage,
            size: totalSize,
            entryPrice: avgEntry,
            margin: totalMargin,
            liquidationPrice: liq,
            takeProfit: takeProfit ?? ex.takeProfit,
            stopLoss: stopLoss ?? ex.stopLoss,
            realizedPnl: Number(((ex.realizedPnl ?? 0) - fee).toFixed(4)),
          };
          return prev.map((p, idx) => (idx === existingIdx ? updated : p));
        }
        const newPos: Position = {
          id: `pos-${now}-${Math.random().toString(36).slice(2, 6)}`,
          symbol,
          side,
          marginMode,
          leverage,
          size,
          entryPrice: fillPrice,
          margin: Number(marginUsed.toFixed(4)),
          liquidationPrice: calcLiquidationPrice(
            fillPrice,
            leverage,
            side,
            marginMode
          ),
          takeProfit,
          stopLoss,
          openedAt: now,
          realizedPnl: Number((-fee).toFixed(4)),
        };
        return [newPos, ...prev];
      });

      const notional = size * fillPrice;
      const orderHist: OrderHistoryItem = {
        id: `ORD-${Math.floor(100000 + Math.random() * 900000)}`,
        symbol,
        side,
        action: side === 'long' ? 'Open Long' : 'Open Short',
        orderType,
        marginMode,
        leverage,
        price: fillPrice,
        avgFillPrice: fillPrice,
        size,
        notionalUsdt: Number(notional.toFixed(2)),
        fee: Number(fee.toFixed(2)),
        status: 'Filled',
        createdAt: now,
      };
      setOrderHistory((prev) => [orderHist, ...prev]);

      const tx: WalletTransaction = {
        id: `tx-${now}-${Math.random().toString(36).slice(2, 5)}`,
        type: 'Fee',
        symbol,
        amount: Number((-fee).toFixed(2)),
        balanceAfter: Number(balanceRef.current.toFixed(2)),
        note: `Phí mở ${side === 'long' ? 'Long' : 'Short'} ${symbol} (${leverage}x)`,
        createdAt: now,
      };
      setTransactions((prev) => [tx, ...prev]);
    },
    []
  );

  // Evaluate Limit Orders, TP/SL, and Liquidation against latest market prices
  const evaluatePositionsAndOrders = useCallback(
    (latestMarkets: Record<PairId, MarketInfo>) => {
      const currentOrders = openOrdersRef.current;
      if (currentOrders.length > 0) {
        currentOrders.forEach((ord) => {
          const m = latestMarkets[ord.symbol];
          if (!m) return;
          const shouldFill =
            (ord.side === 'long' && m.lastPrice <= ord.price) ||
            (ord.side === 'short' && m.lastPrice >= ord.price);
          if (shouldFill) {
            setOpenOrders((prev) => prev.filter((o) => o.id !== ord.id));
            const fee = ord.size * ord.price * MAKER_FEE_RATE;
            setBalance((prev) => Number(Math.max(0, prev - fee).toFixed(4)));
            openOrMergePosition(
              ord.symbol,
              ord.side,
              ord.marginMode,
              ord.leverage,
              ord.price,
              ord.size,
              ord.marginRequired,
              fee,
              'limit',
              ord.takeProfit,
              ord.stopLoss
            );
            pushToast(
              `Khớp lệnh Limit ${ord.side.toUpperCase()}`,
              `${ord.symbol} @ ${formatPrice(ord.price, m.priceDecimals)}`,
              'success'
            );
          }
        });
      }

      const currentPositions = positionsRef.current;
      if (currentPositions.length > 0) {
        currentPositions.forEach((pos) => {
          const m = latestMarkets[pos.symbol];
          if (!m) return;
          const isLiquidated =
            (pos.side === 'long' && m.markPrice <= pos.liquidationPrice) ||
            (pos.side === 'short' && m.markPrice >= pos.liquidationPrice);
          if (isLiquidated) {
            executeClosePosition(pos, pos.liquidationPrice, 100, 'Liquidated');
            return;
          }

          if (pos.takeProfit) {
            const hitTp =
              (pos.side === 'long' && m.lastPrice >= pos.takeProfit) ||
              (pos.side === 'short' && m.lastPrice <= pos.takeProfit);
            if (hitTp) {
              executeClosePosition(pos, pos.takeProfit, 100, 'Take Profit');
              return;
            }
          }

          if (pos.stopLoss) {
            const hitSl =
              (pos.side === 'long' && m.lastPrice <= pos.stopLoss) ||
              (pos.side === 'short' && m.lastPrice >= pos.stopLoss);
            if (hitSl) {
              executeClosePosition(pos, pos.stopLoss, 100, 'Stop Loss');
            }
          }
        });
      }
    },
    [executeClosePosition, openOrMergePosition, pushToast]
  );

  // Fetch Top 100 OKX SWAP pairs on mount & refresh periodically
  useEffect(() => {
    let active = true;

    const loadTop100 = async (isInitial: boolean) => {
      try {
        const list = await fetchTop100OkxMarkets();
        if (!active || list.length === 0) return;

        setMarkets((prev) => {
          const next: Record<PairId, MarketInfo> = { ...prev };
          list.forEach((item) => {
            const old = prev[item.symbol];
            next[item.symbol] = old
              ? {
                  ...item,
                  prevPrice: old.lastPrice,
                  markPrice:
                    old.markPrice !== old.lastPrice ? old.markPrice : item.lastPrice,
                  fundingRate:
                    old.fundingRate !== 0.0001 ? old.fundingRate : item.fundingRate,
                }
              : item;
          });
          return next;
        });
        setMarketOrder(list.map((m) => m.symbol));
        setIsLiveOkx(true);

        if (isInitial) {
          pushToast(
            'Đã kết nối OKX Live API',
            `Đã tải Top ${list.length} đồng coin Futures theo khối lượng 24h.`,
            'success'
          );
        }
      } catch {
        // Keep fallback simulation if offline/blocked
      }
    };

    loadTop100(true);
    const interval = setInterval(() => loadTop100(false), 5000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [pushToast]);

  // Load real OKX Candles, Order Book, Trades & Funding when symbol/timeframe changes
  useEffect(() => {
    let cancelled = false;
    setPrefillPrice(null);

    const loadSymbolData = async () => {
      try {
        const [okxCandles, okxBook, okxTrades, fundMark] = await Promise.all([
          fetchOkxCandles(selectedSymbol, timeframe, 300),
          fetchOkxOrderBook(selectedSymbol, 50),
          fetchOkxTrades(selectedSymbol, 25),
          fetchOkxFundingAndMark(selectedSymbol),
        ]);

        if (cancelled) return;
        if (okxCandles.length > 0) setCandles(okxCandles);
        setOrderBook(okxBook);
        if (okxTrades.length > 0) setRecentTrades(okxTrades);

        if (fundMark.fundingRate !== undefined || fundMark.markPrice !== undefined) {
          setMarkets((prev) => {
            const cur = prev[selectedSymbol];
            if (!cur) return prev;
            return {
              ...prev,
              [selectedSymbol]: {
                ...cur,
                fundingRate: fundMark.fundingRate ?? cur.fundingRate,
                markPrice: fundMark.markPrice ?? cur.markPrice,
              },
            };
          });
        }
      } catch {
        if (cancelled) return;
        const m = marketsRef.current[selectedSymbol] ?? INITIAL_MARKETS['BTC-USDT-SWAP'];
        setCandles(generateHistoricalCandles(m, timeframe));
        setOrderBook(generateOrderBook(m.lastPrice, m.priceDecimals, m.qtyDecimals));
        setRecentTrades(generateInitialTrades(m.lastPrice, m.priceDecimals, m.qtyDecimals));
      }
    };

    loadSymbolData();

    // Poll order book every 1.5s & refresh latest candles every 4s via REST proxy
    const bookTimer = setInterval(async () => {
      if (!isLiveOkxRef.current) return;
      try {
        const book = await fetchOkxOrderBook(selectedSymbol, 50);
        if (!cancelled) setOrderBook(book);
      } catch {
        // ignore transient error
      }
    }, 1500);

    const candleTimer = setInterval(async () => {
      if (!isLiveOkxRef.current) return;
      try {
        const latestTrades = await fetchOkxTrades(selectedSymbol, 25);
        if (!cancelled && latestTrades.length > 0) {
          setRecentTrades(latestTrades);
        }
      } catch {
        // ignore transient error
      }
    }, 4000);

    return () => {
      cancelled = true;
      clearInterval(bookTimer);
      clearInterval(candleTimer);
    };
  }, [selectedSymbol, timeframe]);

  // OKX Public WebSocket for real-time Ticker & Trades (valid channels on /ws/v5/public)
  useEffect(() => {
    let ws: WebSocket | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let closedByCleanup = false;

    try {
      ws = new WebSocket('wss://ws.okx.com:8443/ws/v5/public');

      ws.onopen = () => {
        if (!ws) return;
        if (closedByCleanup) {
          ws.close();
          return;
        }
        if (ws.readyState !== WebSocket.OPEN) return;

        ws.send(
          JSON.stringify({
            op: 'subscribe',
            args: [
              { channel: 'tickers', instId: selectedSymbol },
              { channel: 'trades', instId: selectedSymbol },
            ],
          })
        );

        pingTimer = setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send('ping');
          }
        }, 20000);
      };

      ws.onmessage = (evt) => {
        if (evt.data === 'pong') return;
        try {
          const msg = JSON.parse(evt.data);
          if (!msg.arg || !Array.isArray(msg.data) || msg.data.length === 0) return;

          const channel: string = msg.arg.channel;

          if (channel === 'tickers') {
            const t = msg.data[0];
            const last = parseFloat(t.last);
            if (!Number.isFinite(last)) return;

            setMarkets((prev) => {
              const cur = prev[selectedSymbol];
              if (!cur) return prev;
              const updated: Record<PairId, MarketInfo> = {
                ...prev,
                [selectedSymbol]: {
                  ...cur,
                  prevPrice: cur.lastPrice,
                  lastPrice: last,
                  markPrice: last,
                  indexPrice: last,
                  open24h: parseFloat(t.open24h) || cur.open24h,
                  high24h: parseFloat(t.high24h) || cur.high24h,
                  low24h: parseFloat(t.low24h) || cur.low24h,
                  volume24h: (parseFloat(t.volCcy24h) || 0) * last || cur.volume24h,
                  volume24hBase: parseFloat(t.volCcy24h) || cur.volume24hBase,
                },
              };
              evaluatePositionsAndOrders(updated);
              return updated;
            });

            // Sync latest candle close/high/low with live ticker price
            setCandles((prev) => {
              if (prev.length === 0) return prev;
              const lastCandle = prev[prev.length - 1];
              const updatedLast: Candle = {
                ...lastCandle,
                close: last,
                high: Math.max(lastCandle.high, last),
                low: Math.min(lastCandle.low, last),
              };
              return [...prev.slice(0, -1), updatedLast];
            });
          } else if (channel === 'trades') {
            const incoming: MarketTrade[] = msg.data.map(
              (tr: {
                tradeId: string;
                px: string;
                sz: string;
                side: 'buy' | 'sell';
                ts: string;
              }) => ({
                id: tr.tradeId,
                price: parseFloat(tr.px),
                size: parseFloat(tr.sz),
                side: tr.side,
                time: Number(tr.ts),
              })
            );
            setRecentTrades((prev) => [...incoming, ...prev].slice(0, 25));
          }
        } catch {
          // ignore malformed ws frame
        }
      };

      ws.onerror = () => {
        // Silently fall back to REST polling via /okx-api
      };
    } catch {
      // ignore ws init failure
    }

    return () => {
      closedByCleanup = true;
      if (pingTimer) clearInterval(pingTimer);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    };
  }, [selectedSymbol, evaluatePositionsAndOrders]);

  // OKX Business WebSocket for real-time Candlestick streaming (candle1m, candle15m, ...)
  useEffect(() => {
    let ws: WebSocket | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let closedByCleanup = false;

    try {
      ws = new WebSocket('wss://ws.okx.com:8443/ws/v5/business');

      ws.onopen = () => {
        if (!ws) return;
        if (closedByCleanup) {
          ws.close();
          return;
        }
        if (ws.readyState !== WebSocket.OPEN) return;

        ws.send(
          JSON.stringify({
            op: 'subscribe',
            args: [{ channel: `candle${timeframe}`, instId: selectedSymbol }],
          })
        );

        pingTimer = setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send('ping');
          }
        }, 20000);
      };

      ws.onmessage = (evt) => {
        if (evt.data === 'pong') return;
        try {
          const msg = JSON.parse(evt.data);
          if (!msg.arg || !Array.isArray(msg.data) || msg.data.length === 0) return;

          const row = msg.data[0];
          const cTime = Math.floor(Number(row[0]) / 1000);
          if (!Number.isFinite(cTime)) return;

          const updatedCandle: Candle = {
            time: cTime,
            open: parseFloat(row[1]),
            high: parseFloat(row[2]),
            low: parseFloat(row[3]),
            close: parseFloat(row[4]),
            volume: parseFloat(row[5]),
          };

          setCandles((prev) => {
            if (prev.length === 0) return [updatedCandle];
            const last = prev[prev.length - 1];
            if (last.time === cTime) {
              return [...prev.slice(0, -1), updatedCandle];
            }
            if (cTime > last.time) {
              return [...prev.slice(-599), updatedCandle];
            }
            return prev;
          });
        } catch {
          // ignore malformed ws frame
        }
      };

      ws.onerror = () => {
        // Silently ignore transient WS error
      };
    } catch {
      // ignore ws init failure
    }

    return () => {
      closedByCleanup = true;
      if (pingTimer) clearInterval(pingTimer);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    };
  }, [selectedSymbol, timeframe]);

  // Fallback simulation tick ONLY when OKX live feed is unavailable
  useEffect(() => {
    const timer = setInterval(() => {
      if (isLiveOkxRef.current) {
        evaluatePositionsAndOrders(marketsRef.current);
        return;
      }

      const updatedMarkets: Record<PairId, MarketInfo> = { ...marketsRef.current };
      const nowSec = Math.floor(Date.now() / 1000);

      (Object.keys(updatedMarkets) as PairId[]).forEach((sym) => {
        const m = updatedMarkets[sym];
        const drift = (Math.random() - 0.498) * m.volatility * m.lastPrice;
        const nextPrice = Number(
          Math.max(0.0001, m.lastPrice + drift).toFixed(m.priceDecimals)
        );
        const markOffset = (Math.random() - 0.5) * m.volatility * 0.15 * nextPrice;
        updatedMarkets[sym] = {
          ...m,
          prevPrice: m.lastPrice,
          lastPrice: nextPrice,
          markPrice: Number((nextPrice + markOffset).toFixed(m.priceDecimals)),
          indexPrice: Number((nextPrice - markOffset * 0.6).toFixed(m.priceDecimals)),
          high24h: Math.max(m.high24h, nextPrice),
          low24h: Math.min(m.low24h, nextPrice),
          volume24h: m.volume24h + Math.random() * 120000,
        };
      });

      setMarkets(updatedMarkets);

      const activeM = updatedMarkets[selectedSymbol];
      if (activeM) {
        const stepSec = TIMEFRAME_SECONDS[timeframe];
        const bucket = Math.floor(nowSec / stepSec) * stepSec;

        setCandles((prev) => {
          if (prev.length === 0) return prev;
          const last = prev[prev.length - 1];
          if (last.time === bucket) {
            const updatedLast: Candle = {
              ...last,
              close: activeM.lastPrice,
              high: Math.max(last.high, activeM.lastPrice),
              low: Math.min(last.low, activeM.lastPrice),
              volume: Number((last.volume + Math.random() * 12).toFixed(2)),
            };
            return [...prev.slice(0, -1), updatedLast];
          } else if (bucket > last.time) {
            const newCandle: Candle = {
              time: bucket,
              open: last.close,
              high: Math.max(last.close, activeM.lastPrice),
              low: Math.min(last.close, activeM.lastPrice),
              close: activeM.lastPrice,
              volume: Number((10 + Math.random() * 25).toFixed(2)),
            };
            return [...prev.slice(-199), newCandle];
          }
          return prev;
        });

        setOrderBook(
          generateOrderBook(
            activeM.lastPrice,
            activeM.priceDecimals,
            activeM.qtyDecimals
          )
        );
      }

      evaluatePositionsAndOrders(updatedMarkets);
    }, 750);

    return () => clearInterval(timer);
  }, [selectedSymbol, timeframe, evaluatePositionsAndOrders]);

  const placeOrder = useCallback(
    (params: PlaceOrderParams): boolean => {
      const m = marketsRef.current[params.symbol];
      if (!m || params.size <= 0) {
        pushToast('Khối lượng không hợp lệ', 'Vui lòng nhập số lượng lớn hơn 0.', 'error');
        return false;
      }

      const execPrice =
        params.orderType === 'market' ? m.lastPrice : params.price ?? m.lastPrice;
      if (execPrice <= 0) {
        pushToast('Giá đặt lệnh không hợp lệ', undefined, 'error');
        return false;
      }

      const notional = params.size * execPrice;
      const marginRequired = notional / params.leverage;
      const isImmediate =
        params.orderType === 'market' ||
        (params.side === 'long' && execPrice >= m.lastPrice) ||
        (params.side === 'short' && execPrice <= m.lastPrice);

      const estFee = notional * (isImmediate ? TAKER_FEE_RATE : MAKER_FEE_RATE);

      if (marginRequired + estFee > balanceRef.current) {
        pushToast(
          'Số dư khả dụng không đủ',
          `Cần ${(marginRequired + estFee).toFixed(2)} USDT (Ký quỹ + Phí).`,
          'error'
        );
        return false;
      }

      if (isImmediate) {
        const fillPrice = m.lastPrice;
        const actualNotional = params.size * fillPrice;
        const actualMargin = actualNotional / params.leverage;
        const fee = actualNotional * TAKER_FEE_RATE;
        setBalance((prev) => Number(Math.max(0, prev - actualMargin - fee).toFixed(4)));
        openOrMergePosition(
          params.symbol,
          params.side,
          params.marginMode,
          params.leverage,
          fillPrice,
          params.size,
          actualMargin,
          fee,
          params.orderType,
          params.takeProfit,
          params.stopLoss
        );
        pushToast(
          `Mở ${params.side === 'long' ? 'Long' : 'Short'} ${params.symbol}`,
          `${params.size} ${m.base} @ ${formatPrice(fillPrice, m.priceDecimals)} (${params.leverage}x)`,
          'success'
        );
      } else {
        setBalance((prev) => Number(Math.max(0, prev - marginRequired).toFixed(4)));
        const newOrder: OpenOrder = {
          id: `ORD-${Math.floor(100000 + Math.random() * 900000)}`,
          symbol: params.symbol,
          side: params.side,
          orderType: 'limit',
          marginMode: params.marginMode,
          leverage: params.leverage,
          price: execPrice,
          size: params.size,
          marginRequired,
          takeProfit: params.takeProfit,
          stopLoss: params.stopLoss,
          createdAt: Date.now(),
        };
        setOpenOrders((prev) => [newOrder, ...prev]);
        pushToast(
          `Đã đặt lệnh Limit ${params.side === 'long' ? 'Long' : 'Short'}`,
          `${params.symbol} @ ${formatPrice(execPrice, m.priceDecimals)}`,
          'info'
        );
      }

      return true;
    },
    [openOrMergePosition, pushToast]
  );

  const closePosition = useCallback(
    (positionId: string, percent = 100, reason: CloseReason = 'Market Close') => {
      const pos = positionsRef.current.find((p) => p.id === positionId);
      if (!pos) return;
      const m = marketsRef.current[pos.symbol];
      if (!m) return;
      executeClosePosition(pos, m.lastPrice, percent, reason);
    },
    [executeClosePosition]
  );

  /** Close at market and open the same size on the opposite side. */
  const reversePosition = useCallback(
    (positionId: string) => {
      const pos = positionsRef.current.find((p) => p.id === positionId);
      if (!pos || !marketsRef.current[pos.symbol]) return;
      closePosition(pos.id, 100);
      placeOrder({
        symbol: pos.symbol,
        side: pos.side === 'long' ? 'short' : 'long',
        orderType: 'market',
        marginMode: pos.marginMode,
        leverage: pos.leverage,
        size: pos.size,
      });
    },
    [closePosition, placeOrder]
  );

  const closeAllPositions = useCallback(() => {
    const all = [...positionsRef.current];
    all.forEach((pos) => {
      const m = marketsRef.current[pos.symbol];
      if (m) {
        executeClosePosition(pos, m.lastPrice, 100, 'Market Close');
      }
    });
  }, [executeClosePosition]);

  const updateTpSl = useCallback(
    (positionId: string, tp?: number, sl?: number) => {
      setPositions((prev) =>
        prev.map((p) =>
          p.id === positionId ? { ...p, takeProfit: tp, stopLoss: sl } : p
        )
      );
      pushToast('Đã cập nhật TP/SL', undefined, 'success');
    },
    [pushToast]
  );

  const cancelOrder = useCallback(
    (orderId: string) => {
      const ord = openOrdersRef.current.find((o) => o.id === orderId);
      if (!ord) return;
      setOpenOrders((prev) => prev.filter((o) => o.id !== orderId));
      setBalance((prev) => Number((prev + ord.marginRequired).toFixed(4)));
      const now = Date.now();
      const cancelledHist: OrderHistoryItem = {
        id: ord.id,
        symbol: ord.symbol,
        side: ord.side,
        action: ord.side === 'long' ? 'Open Long' : 'Open Short',
        orderType: 'limit',
        marginMode: ord.marginMode,
        leverage: ord.leverage,
        price: ord.price,
        avgFillPrice: 0,
        size: ord.size,
        notionalUsdt: Number((ord.size * ord.price).toFixed(2)),
        fee: 0,
        status: 'Cancelled',
        createdAt: now,
      };
      setOrderHistory((prev) => [cancelledHist, ...prev]);
      pushToast('Đã hủy lệnh chờ', `${ord.symbol} (${ord.id})`, 'info');
    },
    [pushToast]
  );

  const depositDemo = useCallback(
    (amount: number) => {
      const now = Date.now();
      setBalance((prev) => {
        const next = Number((prev + amount).toFixed(2));
        setTransactions((txs) => [
          {
            id: `tx-${now}`,
            type: 'Deposit',
            amount,
            balanceAfter: next,
            note: `Nạp tiền Demo +${amount.toLocaleString('en-US')} USDT`,
            createdAt: now,
          },
          ...txs,
        ]);
        return next;
      });
      pushToast(
        'Nạp USDT Demo thành công',
        `+${amount.toLocaleString('en-US')} USDT đã được cộng vào ví Futures.`,
        'success'
      );
    },
    [pushToast]
  );

  const resetDemoAccount = useCallback(() => {
    setBalance(10000);
    setPositions([]);
    setOpenOrders([]);
    setPositionHistory(SEED_POSITION_HISTORY.map(normalizeSource));
    setOrderHistory(SEED_ORDER_HISTORY);
    setTransactions(SEED_TRANSACTIONS);
    pushToast('Đã khôi phục tài khoản Demo', 'Số dư khả dụng: 10,000.00 USDT', 'info');
  }, [pushToast]);

  const addJournalTrade = useCallback(
    (input: JournalTradeInput) => {
      const now = Date.now();
      const item: PositionHistoryItem = {
        id: `jr-${now}-${Math.random().toString(36).slice(2, 6)}`,
        symbol: input.symbol,
        side: input.side,
        marginMode: input.marginMode,
        leverage: input.leverage,
        size: input.size,
        entryPrice: input.entryPrice,
        closePrice: input.closePrice,
        closeReason: input.closeReason,
        openedAt: input.openedAt,
        closedAt: input.closedAt,
        note: input.note?.trim() || undefined,
        ...computeJournalTrade(input),
        source: 'manual',
      };
      setPositionHistory((prev) =>
        [item, ...prev].sort((a, b) => b.closedAt - a.closedAt)
      );
      pushToast('Đã thêm lệnh vào nhật ký', `${item.symbol} ${item.side.toUpperCase()} (thủ công)`, 'success');
    },
    [pushToast]
  );

  const editJournalTrade = useCallback(
    (id: string, input: JournalTradeInput) => {
      setPositionHistory((prev) =>
        prev
          .map((p) =>
            p.id === id
              ? {
                  ...p,
                  symbol: input.symbol,
                  side: input.side,
                  marginMode: input.marginMode,
                  leverage: input.leverage,
                  size: input.size,
                  entryPrice: input.entryPrice,
                  closePrice: input.closePrice,
                  closeReason: input.closeReason,
                  openedAt: input.openedAt,
                  closedAt: input.closedAt,
                  note: input.note?.trim() || undefined,
                  ...computeJournalTrade(input),
                  original: p.original ?? snapshot(p),
                  editedAt: Date.now(),
                }
              : p
          )
          .sort((a, b) => b.closedAt - a.closedAt)
      );
      pushToast('Đã cập nhật lệnh', 'Bản gốc được lưu lại để đối chiếu', 'info');
    },
    [pushToast]
  );

  const deleteJournalTrade = useCallback(
    (id: string) => {
      setPositionHistory((prev) => prev.filter((p) => p.id !== id));
      pushToast('Đã xóa lệnh khỏi nhật ký', undefined, 'info');
    },
    [pushToast]
  );

  const restoreJournalTrade = useCallback(
    (id: string) => {
      setPositionHistory((prev) =>
        prev
          .map((p) => (p.id === id && p.original ? { ...p.original } : p))
          .sort((a, b) => b.closedAt - a.closedAt)
      );
      pushToast('Đã khôi phục bản gốc', undefined, 'info');
    },
    [pushToast]
  );

  const importJournalTrades = useCallback(
    (items: PositionHistoryItem[]) => {
      const valid = items.filter(
        (p) =>
          p &&
          typeof p.symbol === 'string' &&
          (p.side === 'long' || p.side === 'short') &&
          Number.isFinite(p.entryPrice) &&
          Number.isFinite(p.closePrice) &&
          Number.isFinite(p.size) &&
          Number.isFinite(p.closedAt)
      );
      // Imported records are always labelled as manual, whatever the file claims.
      const now = Date.now();
      const mapped = valid.map((p, i) => ({
        ...p,
        id: `jr-${now}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        source: 'manual' as const,
      }));
      setPositionHistory((prev) =>
        [...mapped, ...prev].sort((a, b) => b.closedAt - a.closedAt)
      );
      pushToast('Nhập nhật ký', `Đã nhập ${mapped.length} lệnh (gắn nhãn thủ công)`, 'success');
      return mapped.length;
    },
    [pushToast]
  );

  const marketList = useMemo(
    () => marketOrder.map((sym) => markets[sym]).filter(Boolean),
    [marketOrder, markets]
  );

  const totalMarginUsed = useMemo(
    () => positions.reduce((sum, p) => sum + p.margin, 0),
    [positions]
  );

  const totalUnrealizedPnl = useMemo(
    () =>
      positions.reduce((sum, p) => {
        const m = markets[p.symbol];
        if (!m) return sum;
        return sum + calcUnrealizedPnl(p.side, p.entryPrice, m.markPrice, p.size);
      }, 0),
    [positions, markets]
  );

  const equity = balance + totalMarginUsed + totalUnrealizedPnl;

  return (
    <TradingContext.Provider
      value={{
        markets,
        marketList,
        isLiveOkx,
        selectedSymbol,
        setSelectedSymbol,
        timeframe,
        setTimeframe,
        candles,
        orderBook,
        recentTrades,
        prefillPrice,
        setPrefillPrice,
        balance,
        totalUnrealizedPnl,
        totalMarginUsed,
        equity,
        positions,
        openOrders,
        positionHistory,
        orderHistory,
        transactions,
        toasts,
        dismissToast,
        placeOrder,
        closePosition,
        closeAllPositions,
        reversePosition,
        updateTpSl,
        cancelOrder,
        depositDemo,
        resetDemoAccount,
        addJournalTrade,
        editJournalTrade,
        deleteJournalTrade,
        restoreJournalTrade,
        importJournalTrades,
      }}
    >
      {children}
    </TradingContext.Provider>
  );
};

export function useTrading(): TradingContextValue {
  const ctx = useContext(TradingContext);
  if (!ctx) throw new Error('useTrading must be used within TradingProvider');
  return ctx;
}
