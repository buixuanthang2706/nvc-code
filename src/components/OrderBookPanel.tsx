import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import { useFundingCountdown } from '../hooks/useFundingCountdown';
import type { OrderBookLevel } from '../types/trading';
import { formatPrice, formatQty, formatTimeOnly } from '../utils/format';

interface Props {
  /** Mobile layout: two columns, fewer rows, funding header, no trades tab. */
  compact?: boolean;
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

export const OrderBookPanel: React.FC<Props> = ({ compact = false }) => {
  const { markets, selectedSymbol, orderBook, recentTrades, setPrefillPrice } = useTrading();
  const { t, lang } = useLanguage();
  const isVi = lang === 'vi';
  const countdown = useFundingCountdown();
  const [tab, setTab] = useState<'book' | 'trades'>('book');
  const [view, setView] = useState<BookView>('both');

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

  const rowsEach = compact ? 6 : view === 'both' ? 12 : 24;
  const shownAsks = asks.slice(0, rowsEach).reverse(); // highest on top, best ask just above the mid price
  const shownBids = bids.slice(0, rowsEach);
  const maxTotal = Math.max(shownAsks[0]?.total ?? 0, shownBids[shownBids.length - 1]?.total ?? 0, 1e-12);

  const row = (lvl: OrderBookLevel, side: 'ask' | 'bid', key: string) => {
    const color = side === 'ask' ? 'text-[#f0466e]' : 'text-[#2ebdcf]';
    const bar = side === 'ask' ? 'bg-[#f0466e]/12' : 'bg-[#2ebdcf]/12';
    return (
      <button
        key={key}
        onClick={() => setPrefillPrice(lvl.price)}
        className={`relative grid ${compact ? 'grid-cols-2 px-1 py-[4px]' : 'grid-cols-3 px-2.5 py-[3px]'} hover:bg-[#1e2128] cursor-pointer text-left`}
        title={isVi ? 'Nhấn để điền giá vào lệnh giới hạn' : 'Click to fill limit price'}
      >
        <div
          className={`absolute right-0 top-0 bottom-0 ${bar} pointer-events-none`}
          style={{ width: `${Math.min(100, (lvl.total / maxTotal) * 100)}%` }}
        />
        <span className={`${color} relative z-10`}>{formatPrice(lvl.price, stepDecimals)}</span>
        <span className={`text-right relative z-10 ${compact ? 'text-white' : 'text-[#d1d4dc]'}`}>{formatQty(lvl.size, market.qtyDecimals)}</span>
        {!compact && (
          <span className="text-right text-[#848e9c] relative z-10">{formatQty(lvl.total, market.qtyDecimals)}</span>
        )}
      </button>
    );
  };

  const midPrice = (
    <div className={`px-2.5 ${compact ? 'py-1.5 text-center' : 'py-2 flex items-center justify-between'} border-y border-[#262930] bg-[#101011]`}>
      <div className={`flex items-center gap-1 ${compact ? 'justify-center' : ''}`}>
        <span className={`${compact ? 'text-[15px]' : 'text-[17px]'} font-bold ${isUp ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}`}>
          {formatPrice(market.lastPrice, market.priceDecimals)}
        </span>
        {!compact &&
          (isUp ? <ArrowUp className="w-3.5 h-3.5 text-[#2ebdcf]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#f0466e]" />)}
      </div>
      <span className={`text-[11px] text-[#848e9c] underline decoration-dotted ${compact ? 'block' : ''}`} title={t('markPrice')}>
        {formatPrice(market.markPrice, market.priceDecimals)}
      </span>
    </div>
  );

  const ratioBar = (
    <div className="px-2.5 py-1.5 flex items-center gap-1.5 text-[10px] font-mono-num">
      <span className="text-[#2ebdcf]">B {bidPct.toFixed(0)}%</span>
      <div className="flex-1 flex h-1 rounded overflow-hidden">
        <div className="bg-[#2ebdcf]" style={{ width: `${bidPct}%` }} />
        <div className="bg-[#f0466e] flex-1" />
      </div>
      <span className="text-[#f0466e]">{(100 - bidPct).toFixed(0)}% S</span>
    </div>
  );

  const stepSelect = (
    <select
      value={stepIdx}
      onChange={(e) => setStepIdx(Number(e.target.value))}
      className="bg-[#19191b] border border-[#262930] rounded px-1.5 py-0.5 text-[10px] text-white outline-none cursor-pointer font-mono-num"
      title={isVi ? 'Bước giá' : 'Price step'}
    >
      {steps.map((s, i) => (
        <option key={s} value={i} className="bg-[#19191b]">
          {s.toFixed(Math.max(0, -Math.floor(Math.log10(s) + 1e-9)))}
        </option>
      ))}
    </select>
  );

  if (compact) {
    return (
      <div className="flex flex-col text-[11px] font-mono-num h-full">
        <div className="pb-2 text-[10px] font-sans text-white leading-tight text-right">
          <div className="underline decoration-dotted decoration-[#5e6673] underline-offset-2">
            {isVi ? 'Tỷ lệ funding/Đếm ngược (8 giờ)' : 'Funding / Countdown (8h)'}
          </div>
          <div className="font-mono-num">
            {market.fundingRate >= 0 ? '+' : ''}
            {(market.fundingRate * 100).toFixed(4)}%/{countdown}
          </div>
        </div>
        <div className="grid grid-cols-2 px-1 pb-1 text-[11px] font-sans text-white leading-tight">
          <span>
            {isVi ? 'Giá' : 'Price'}
            <br />
            (USDT)
          </span>
          <span className="text-right">
            {isVi ? 'Số lượng' : 'Size'}
            <br />({market.base})
          </span>
        </div>
        <div className="flex flex-col">{shownAsks.map((l, i) => row(l, 'ask', `a${i}`))}</div>
        <div className="py-1.5 flex flex-col items-center">
          <span className={`text-[17px] font-bold ${isUp ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}`}>
            {formatPrice(market.lastPrice, market.priceDecimals)}
          </span>
          <span className="px-1.5 rounded-sm bg-[#1f1f22] text-[10px] text-white" title={t('markPrice')}>
            {formatPrice(market.markPrice, market.priceDecimals)}
          </span>
        </div>
        <div className="flex flex-col">{shownBids.map((l, i) => row(l, 'bid', `b${i}`))}</div>
        <div className="py-2.5 flex items-center gap-1.5 text-[10px]">
          <span className="text-[#2ebdcf]">B {bidPct.toFixed(0)}%</span>
          <div className="flex-1 flex gap-0.5 h-[3px]">
            <div className="bg-[#2ebdcf] rounded-l" style={{ width: `${bidPct}%` }} />
            <div className="bg-[#f0466e] flex-1 rounded-r" />
          </div>
          <span className="text-[#f0466e]">{(100 - bidPct).toFixed(0)}% S</span>
        </div>
        <div className="relative">
          <select
            value={stepIdx}
            onChange={(e) => setStepIdx(Number(e.target.value))}
            className="appearance-none w-full bg-[#232326] rounded px-2.5 py-1.5 text-[12px] text-white outline-none cursor-pointer font-mono-num"
            title={isVi ? 'Bước giá' : 'Price step'}
          >
            {steps.map((st, i) => (
              <option key={st} value={i} className="bg-[#19191b]">
                {st.toFixed(Math.max(0, -Math.floor(Math.log10(st) + 1e-9)))}
              </option>
            ))}
          </select>
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] text-white pointer-events-none">▼</span>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#101011] border border-[#262930] rounded-lg flex flex-col h-full min-h-0 overflow-hidden">
      <div className="px-3 pt-2 border-b border-[#262930] flex items-center gap-4">
        {(['book', 'trades'] as const).map((k) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`pb-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              tab === k ? 'border-white text-white' : 'border-transparent text-[#848e9c] hover:text-white'
            }`}
          >
            {k === 'book' ? t('orderBookTab') : t('marketTradesTab')}
          </button>
        ))}
      </div>

      {tab === 'book' ? (
        <div className="flex-1 min-h-0 flex flex-col text-[11px] font-mono-num">
          {/* View mode + step */}
          <div className="px-2.5 py-1.5 flex items-center justify-between">
            <div className="flex items-center gap-1">
              {(['both', 'bids', 'asks'] as BookView[]).map((v) => (
                <button
                  key={v}
                  onClick={() => setView(v)}
                  title={v === 'both' ? (isVi ? 'Cả hai' : 'Both') : v === 'bids' ? (isVi ? 'Lệnh mua' : 'Bids') : isVi ? 'Lệnh bán' : 'Asks'}
                  className={`w-5 h-5 rounded flex flex-col gap-[2px] p-[3px] cursor-pointer ${view === v ? 'bg-[#262930]' : 'opacity-50 hover:opacity-100'}`}
                >
                  <span className={`flex-1 rounded-[1px] ${v === 'bids' ? 'bg-[#2ebdcf]' : 'bg-[#f0466e]'}`} />
                  <span className={`flex-1 rounded-[1px] ${v === 'asks' ? 'bg-[#f0466e]' : 'bg-[#2ebdcf]'}`} />
                </button>
              ))}
            </div>
            {stepSelect}
          </div>

          <div className="grid grid-cols-3 px-2.5 py-1 text-[#848e9c] font-sans text-[11px]">
            <span>{t('priceUsdt')}</span>
            <span className="text-right">{t('sizeBase', { base: market.base })}</span>
            <span className="text-right">{t('total')}</span>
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
            <div key={tr.id} className="grid grid-cols-3 px-3 py-[3.5px] hover:bg-[#19191b]">
              <span className={tr.side === 'buy' ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}>
                {formatPrice(tr.price, market.priceDecimals)}
              </span>
              <span className="text-right text-[#d1d4dc]">{formatQty(tr.size, market.qtyDecimals)}</span>
              <span className="text-right text-[#848e9c]">{formatTimeOnly(tr.time)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
