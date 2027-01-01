import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, MoreHorizontal, Plus } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import { useFundingCountdown } from '../hooks/useFundingCountdown';
import type { OrderBookLevel } from '../types/trading';
import { formatPrice, formatQty, formatTimeOnly, fmtNum } from '../utils/format';

interface Props {
  /** Mobile layout: two columns, fewer rows, funding header, no trades tab. */
  compact?: boolean;
  /** Hide the Order Book / Trades tab row (when embedded under another tab bar). */
  embedded?: boolean;
}

type BookView = 'both' | 'bids' | 'asks';

/** Group levels into price buckets of `step` (asks round up, bids round down) and rebuild cumulative totals. */
function aggregate(levels: OrderBookLevel[], step: number, side: 'ask' | 'bid'): OrderBookLevel[] {
  const buckets = new Map<number, number>();
  for (const l of levels) {
    const raw = side === 'ask' ? Math.ceil(l.price / step - 1e-9) : Math.floor(l.price / step + 1e-9);
    const key = Number((raw * step).toFixed(10));
    buckets.set(key, (buckets.get(key) ?? 0) + l.size);
  }
  // Best price first: lowest ask / highest bid
  const sorted = [...buckets.entries()].sort((a, b) => (side === 'ask' ? a[0] - b[0] : b[0] - a[0]));
  let cum = 0;
  return sorted.map(([price, size]) => {
    cum += size;
    return { price, size, total: cum };
  });
}

export const OrderBookPanel: React.FC<Props> = ({ compact = false, embedded = false }) => {
  const { markets, selectedSymbol, orderBook, recentTrades, setPrefillPrice } = useTrading();
  const { t, lang } = useLanguage();
  const isVi = lang === 'vi';
  const countdown = useFundingCountdown();
  const [tab, setTab] = useState<'book' | 'trades'>('book');
  const [view, setView] = useState<BookView>('both');
  const [unit, setUnit] = useState<'quote' | 'base'>('quote');

  const market = markets[selectedSymbol];
  const tick = Math.pow(10, -market.priceDecimals);
  const steps = useMemo(() => [1, 10, 100, 1000].map((m) => Number((tick * m).toFixed(10))), [tick]);
  const [stepIdx, setStepIdx] = useState(0);
  const step = steps[Math.min(stepIdx, steps.length - 1)];
  const stepDecimals = Math.max(0, Math.min(market.priceDecimals, -Math.floor(Math.log10(step) + 1e-9)));

  const isUp = market.lastPrice >= market.prevPrice;

  const { asks, bids, bidPct } = useMemo(() => {
    const a = aggregate(orderBook.asks, step, 'ask');
    const b = aggregate(orderBook.bids, step, 'bid');
    const askSum = orderBook.asks.reduce((s, l) => s + l.size, 0);
    const bidSum = orderBook.bids.reduce((s, l) => s + l.size, 0);
    const total = askSum + bidSum;
    return { asks: a, bids: b, bidPct: total > 0 ? (bidSum / total) * 100 : 50 };
  }, [orderBook, step]);

  const rowsEach = compact ? 16 : view === 'both' ? 12 : 24;
  const shownAsks = asks.slice(0, rowsEach).reverse(); // highest on top, best ask just above the mid price
  const shownBids = bids.slice(0, rowsEach);
  const maxTotal = Math.max(shownAsks[0]?.total ?? 0, shownBids[shownBids.length - 1]?.total ?? 0, 1e-12);

  // Cumulative quote (USDT) totals per side, keyed by price, for the USDT unit view.
  const quoteTotals = useMemo(() => {
    const m = { ask: new Map<number, number>(), bid: new Map<number, number>() };
    let c = 0;
    for (const l of asks) m.ask.set(l.price, (c += l.size * l.price));
    c = 0;
    for (const l of bids) m.bid.set(l.price, (c += l.size * l.price));
    return m;
  }, [asks, bids]);

  const inQuote = unit === 'quote';
  /** Size in base coin, or in USDT (size × price) when the USDT unit is selected. */
  /** USDT amount; on the narrow mobile column, millions are shortened (15,27M). */
  const fmtQuote = (v: number) =>
    compact && v >= 1_000_000 ? `${fmtNum(v / 1_000_000, 2)}M` : fmtNum(v, 2);
  const fmtSize = (lvl: OrderBookLevel) =>
    inQuote ? fmtQuote(lvl.size * lvl.price) : formatQty(lvl.size, market.qtyDecimals);
  const fmtTotal = (lvl: OrderBookLevel, side: 'ask' | 'bid') =>
    inQuote ? fmtNum(quoteTotals[side].get(lvl.price) ?? 0, 2) : formatQty(lvl.total, market.qtyDecimals);

  const row = (lvl: OrderBookLevel, side: 'ask' | 'bid', key: string) => {
    const color = side === 'ask' ? 'text-[#f6465d]' : 'text-[#0ecb81]';
    const bar = side === 'ask' ? 'bg-[#f6465d]/12' : 'bg-[#0ecb81]/12';
    return (
      <button
        key={key}
        onClick={() => setPrefillPrice(lvl.price)}
        className={`relative grid ${compact ? 'grid-cols-2 py-[2.5px] shrink-0' : 'grid-cols-3 px-3 py-[3px] text-[12px]'} hover:bg-[#2b3139] cursor-pointer text-left`}
        title={isVi ? 'Nhấn để điền giá vào lệnh giới hạn' : 'Click to fill limit price'}
      >
        <div
          className={`absolute right-0 top-0 bottom-0 ${bar} pointer-events-none`}
          style={{ width: `${Math.min(100, (lvl.total / maxTotal) * 100)}%` }}
        />
        <span className={`${color} relative z-10`}>{formatPrice(lvl.price, stepDecimals)}</span>
        <span className={`text-right relative z-10 ${compact ? 'text-white' : 'text-[#eaecef]'}`}>{fmtSize(lvl)}</span>
        {!compact && (
          <span className="text-right text-[#eaecef] relative z-10">{fmtTotal(lvl, side)}</span>
        )}
      </button>
    );
  };

  const midPrice = (
    <div className={`px-3 ${compact ? 'py-1.5 text-center' : 'py-2 flex items-center gap-2'} bg-[#181a20]`}>
      <div className={`flex items-center gap-1 ${compact ? 'justify-center' : ''}`}>
        <span className={`${compact ? 'text-[15px]' : 'text-[20px]'} font-semibold ${isUp ? 'text-[#0ecb81]' : 'text-[#f6465d]'}`}>
          {formatPrice(market.lastPrice, market.priceDecimals)}
        </span>
        {!compact &&
          (isUp ? <ArrowUp className="w-3.5 h-3.5 text-[#0ecb81]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#f6465d]" />)}
      </div>
      <span className={`text-[12px] text-[#848e9c] ${compact ? 'block' : ''}`} title={t('markPrice')}>
        {formatPrice(market.markPrice, market.priceDecimals)}
      </span>
    </div>
  );

  const ratioBar = (
    <div className="px-3 py-2 flex items-center gap-1.5 text-[12px] tabular-nums">
      <span className="text-[#eaecef]">B</span>
      <span className="text-[#0ecb81]">{fmtNum(bidPct, 2)}%</span>
      <div className="flex-1 flex gap-1 h-1">
        <div className="bg-[#0ecb81] rounded-sm" style={{ width: `${bidPct}%` }} />
        <div className="bg-[#f6465d] flex-1 rounded-sm" />
      </div>
      <span className="text-[#f6465d]">{fmtNum(100 - bidPct, 2)}%</span>
      <span className="text-[#eaecef]">S</span>
    </div>
  );

  const stepSelect = (
    <select
      value={stepIdx}
      onChange={(e) => setStepIdx(Number(e.target.value))}
      className="appearance-none pr-3 bg-transparent text-[12px] text-[#eaecef] outline-none cursor-pointer tabular-nums"
      title={isVi ? 'Bước giá' : 'Price step'}
    >
      {steps.map((s, i) => (
        <option key={s} value={i} className="bg-[#1e2329]">
          {fmtNum(s, Math.max(0, -Math.floor(Math.log10(s) + 1e-9)))}
        </option>
      ))}
    </select>
  );

  if (compact) {
    return (
      <div className="flex flex-col text-[11px] tabular-nums h-full min-h-0 overflow-hidden">
        <div className="text-[10px] leading-tight text-right">
          <div className="text-[#848e9c] underline decoration-dotted decoration-[#5e6673] underline-offset-2">
            {isVi ? 'Funding (8 giờ) / Đếm ngược' : 'Funding (8h) / Countdown'}
          </div>
          <div className="text-[#eaecef]">
            <span className="text-[#f0b90b]">{fmtNum(market.fundingRate * 100, 4)}%</span> / {countdown}
          </div>
        </div>
        <div className="pt-2 pb-1 flex items-center justify-between">
          <div className="flex gap-1">
            {(['both', 'bids', 'asks'] as BookView[]).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`w-4 h-4 rounded-sm flex flex-col gap-[2px] p-[2px] cursor-pointer ${view === v ? 'bg-[#2b3139]' : 'opacity-40'}`}
              >
                <span className={`flex-1 rounded-[1px] ${v === 'bids' ? 'bg-[#0ecb81]' : 'bg-[#f6465d]'}`} />
                <span className={`flex-1 rounded-[1px] ${v === 'asks' ? 'bg-[#f6465d]' : 'bg-[#0ecb81]'}`} />
              </button>
            ))}
          </div>
          <label className="relative flex items-center text-[12px] text-[#eaecef] font-medium">
            {stepSelect}
            <span className="absolute right-0 text-[8px] pointer-events-none">▼</span>
          </label>
        </div>
        <div className="grid grid-cols-2 pb-1 text-[11px] text-[#848e9c] leading-tight">
          <span>
            {isVi ? 'Giá' : 'Price'}
            <br />
            (USDT)
          </span>
          <button onClick={() => setUnit((u) => (u === 'quote' ? 'base' : 'quote'))} className="text-right cursor-pointer">
            {isVi ? 'Kích cỡ' : 'Size'}
            <br />({inQuote ? 'USDT' : market.base})
          </button>
        </div>
        <div className="flex-1 min-h-0 flex flex-col">
          {view !== 'bids' && (
            <div className="flex-1 basis-0 min-h-0 overflow-hidden flex flex-col justify-end">
              {shownAsks.map((l, i) => row(l, 'ask', `a${i}`))}
            </div>
          )}
          <div className="py-1.5 flex items-center gap-1 shrink-0">
            <span className={`text-[18px] font-semibold ${isUp ? 'text-[#0ecb81]' : 'text-[#f6465d]'}`}>
              {formatPrice(market.lastPrice, market.priceDecimals)}
            </span>
            {isUp ? <ArrowUp className="w-3.5 h-3.5 text-[#0ecb81]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#f6465d]" />}
          </div>
          {view !== 'asks' && (
            <div className="flex-1 basis-0 min-h-0 overflow-hidden flex flex-col">
              {shownBids.map((l, i) => row(l, 'bid', `b${i}`))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#181a20] flex flex-col h-full min-h-0 overflow-hidden">
      {!embedded && (
      <div className="h-11 px-3 flex items-center gap-1">
        {(['book', 'trades'] as const).map((k) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-2.5 py-1 rounded-md text-[14px] transition-colors cursor-pointer ${
              tab === k ? 'bg-[#2b3139] text-white font-medium' : 'text-[#848e9c] hover:text-white'
            }`}
          >
            {k === 'book' ? (isVi ? 'Sổ lệnh' : 'Order Book') : isVi ? 'Giao dịch' : 'Trades'}
          </button>
        ))}
        <button className="ml-2 text-[#848e9c] hover:text-white cursor-pointer" title={isVi ? 'Thêm' : 'Add'}>
          <Plus className="w-4 h-4" />
        </button>
        <button className="ml-auto text-[#848e9c] hover:text-white cursor-pointer">
          <MoreHorizontal className="w-4 h-4" />
        </button>
      </div>
      )}

      {tab === 'book' ? (
        <div className="flex-1 min-h-0 flex flex-col text-[11px] font-mono-num">
          {/* View mode + step */}
          <div className="px-3 py-2 flex items-center justify-between">
            <div className="flex items-center gap-1">
              {(['both', 'bids', 'asks'] as BookView[]).map((v) => (
                <button
                  key={v}
                  onClick={() => setView(v)}
                  title={v === 'both' ? (isVi ? 'Cả hai' : 'Both') : v === 'bids' ? (isVi ? 'Lệnh mua' : 'Bids') : isVi ? 'Lệnh bán' : 'Asks'}
                  className={`w-5 h-5 rounded flex flex-col gap-[2px] p-[3px] cursor-pointer ${view === v ? 'bg-[#2b3139]' : 'opacity-50 hover:opacity-100'}`}
                >
                  <span className={`flex-1 rounded-[1px] ${v === 'bids' ? 'bg-[#0ecb81]' : 'bg-[#f6465d]'}`} />
                  <span className={`flex-1 rounded-[1px] ${v === 'asks' ? 'bg-[#f6465d]' : 'bg-[#0ecb81]'}`} />
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 font-sans">
              <label className="relative flex items-center gap-1 text-[12px] text-[#eaecef] cursor-pointer">
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as 'quote' | 'base')}
                  className="appearance-none bg-transparent outline-none cursor-pointer pr-3"
                >
                  <option value="quote" className="bg-[#1e2329]">USDT</option>
                  <option value="base" className="bg-[#1e2329]">{market.base}</option>
                </select>
                <span className="absolute right-0 text-[8px] pointer-events-none">▼</span>
              </label>
              <label className="relative flex items-center text-[12px] text-[#eaecef] cursor-pointer">
                {stepSelect}
                <span className="absolute right-0 text-[8px] pointer-events-none">▼</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-3 px-3 py-1 text-[#848e9c] font-sans text-[12px]">
            <span>{isVi ? 'Giá' : 'Price'} (USDT)</span>
            <span className="text-right">{isVi ? 'Kích cỡ' : 'Size'} ({inQuote ? 'USDT' : market.base})</span>
            <span className="text-right">{isVi ? 'Tổng' : 'Sum'} ({inQuote ? 'USDT' : market.base})</span>
          </div>

          <div className="flex-1 min-h-0 flex flex-col">
            {view !== 'bids' && (
              <div className="flex-1 basis-0 min-h-0 overflow-hidden flex flex-col justify-end">
                {shownAsks.map((l, i) => row(l, 'ask', `a${i}`))}
              </div>
            )}
            {midPrice}
            {view !== 'asks' && (
              <div className="flex-1 basis-0 min-h-0 overflow-hidden flex flex-col">
                {shownBids.map((l, i) => row(l, 'bid', `b${i}`))}
              </div>
            )}
          </div>
          {ratioBar}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto text-[11px] font-mono-num py-1.5">
          <div className="grid grid-cols-3 px-3 py-1 text-[#848e9c] font-sans text-[11px]">
            <span>{t('priceUsdt')}</span>
            <span className="text-right">{t('sizeBase', { base: market.base })}</span>
            <span className="text-right">{t('time')}</span>
          </div>
          {recentTrades.map((tr) => (
            <div key={tr.id} className="grid grid-cols-3 px-3 py-[3.5px] hover:bg-[#1e2329]">
              <span className={tr.side === 'buy' ? 'text-[#0ecb81]' : 'text-[#f6465d]'}>
                {formatPrice(tr.price, market.priceDecimals)}
              </span>
              <span className="text-right text-[#eaecef]">{formatQty(tr.size, market.qtyDecimals)}</span>
              <span className="text-right text-[#848e9c]">{formatTimeOnly(tr.time)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
