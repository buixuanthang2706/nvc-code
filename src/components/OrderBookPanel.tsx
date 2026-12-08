import React, { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import { formatPrice, formatQty, formatTimeOnly } from '../utils/format';

export const OrderBookPanel: React.FC = () => {
  const {
    markets,
    selectedSymbol,
    orderBook,
    recentTrades,
    setPrefillPrice,
  } = useTrading();
  const { t } = useLanguage();
  const [tab, setTab] = useState<'book' | 'trades'>('book');

  const market = markets[selectedSymbol];
  const isUp = market.lastPrice >= market.prevPrice;

  const maxAskTotal =
    orderBook.asks.length > 0 ? orderBook.asks[0].total : 1;
  const maxBidTotal =
    orderBook.bids.length > 0
      ? orderBook.bids[orderBook.bids.length - 1].total
      : 1;

  return (
    <div className="bg-[#121316] border border-[#262930] rounded-lg flex flex-col h-full min-h-[420px] overflow-hidden">
      {/* Header Tabs */}
      <div className="px-3 pt-2 border-b border-[#262930] flex items-center gap-4">
        <button
          onClick={() => setTab('book')}
          className={`pb-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
            tab === 'book'
              ? 'border-white text-white'
              : 'border-transparent text-[#848e9c] hover:text-white'
          }`}
        >
          {t('orderBookTab')}
        </button>
        <button
          onClick={() => setTab('trades')}
          className={`pb-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
            tab === 'trades'
              ? 'border-white text-white'
              : 'border-transparent text-[#848e9c] hover:text-white'
          }`}
        >
          {t('marketTradesTab')}
        </button>
      </div>

      {tab === 'book' ? (
        <div className="flex-1 flex flex-col justify-between text-[11px] font-mono-num py-1.5">
          {/* Column Headers */}
          <div className="grid grid-cols-3 px-3 py-1 text-[#848e9c] font-sans text-[11px]">
            <span>{t('priceUsdt')}</span>
            <span className="text-right">{t('sizeBase', { base: market.base })}</span>
            <span className="text-right">{t('total')}</span>
          </div>

          {/* Asks (Sell) */}
          <div className="flex flex-col">
            {orderBook.asks.map((lvl, idx) => {
              const depthPct = Math.min(100, (lvl.total / maxAskTotal) * 100);
              return (
                <button
                  key={`ask-${idx}`}
                  onClick={() => setPrefillPrice(lvl.price)}
                  className="relative grid grid-cols-3 px-3 py-[3px] hover:bg-[#1e2128] cursor-pointer text-left"
                  title="Nhấn để điền giá vào lệnh Limit"
                >
                  <div
                    className="absolute right-0 top-0 bottom-0 bg-[#f6465d]/12 pointer-events-none"
                    style={{ width: `${depthPct}%` }}
                  />
                  <span className="text-[#f6465d] relative z-10">
                    {formatPrice(lvl.price, market.priceDecimals)}
                  </span>
                  <span className="text-right text-[#d1d4dc] relative z-10">
                    {formatQty(lvl.size, market.qtyDecimals)}
                  </span>
                  <span className="text-right text-[#848e9c] relative z-10">
                    {formatQty(lvl.total, market.qtyDecimals)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Spread / Last Price */}
          <div className="my-1 px-3 py-2 bg-[#181a1f] border-y border-[#262930] flex items-center justify-between">
            <div className="flex items-center gap-1">
              <span
                className={`text-[15px] font-bold ${
                  isUp ? 'text-[#00c087]' : 'text-[#f6465d]'
                }`}
              >
                {formatPrice(market.lastPrice, market.priceDecimals)}
              </span>
              {isUp ? (
                <ArrowUp className="w-3.5 h-3.5 text-[#00c087]" />
              ) : (
                <ArrowDown className="w-3.5 h-3.5 text-[#f6465d]" />
              )}
            </div>
            <span className="text-[11px] text-[#848e9c]">
              Mark: {formatPrice(market.markPrice, market.priceDecimals)}
            </span>
          </div>

          {/* Bids (Buy) */}
          <div className="flex flex-col">
            {orderBook.bids.map((lvl, idx) => {
              const depthPct = Math.min(100, (lvl.total / maxBidTotal) * 100);
              return (
                <button
                  key={`bid-${idx}`}
                  onClick={() => setPrefillPrice(lvl.price)}
                  className="relative grid grid-cols-3 px-3 py-[3px] hover:bg-[#1e2128] cursor-pointer text-left"
                  title="Nhấn để điền giá vào lệnh Limit"
                >
                  <div
                    className="absolute right-0 top-0 bottom-0 bg-[#00c087]/12 pointer-events-none"
                    style={{ width: `${depthPct}%` }}
                  />
                  <span className="text-[#00c087] relative z-10">
                    {formatPrice(lvl.price, market.priceDecimals)}
                  </span>
                  <span className="text-right text-[#d1d4dc] relative z-10">
                    {formatQty(lvl.size, market.qtyDecimals)}
                  </span>
                  <span className="text-right text-[#848e9c] relative z-10">
                    {formatQty(lvl.total, market.qtyDecimals)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto text-[11px] font-mono-num py-1.5">
          <div className="grid grid-cols-3 px-3 py-1 text-[#848e9c] font-sans text-[11px]">
            <span>{t('priceUsdt')}</span>
            <span className="text-right">{t('sizeBase', { base: market.base })}</span>
            <span className="text-right">{t('time')}</span>
          </div>
          {recentTrades.map((tr) => (
            <div
              key={tr.id}
              className="grid grid-cols-3 px-3 py-[3.5px] hover:bg-[#181a1f]"
            >
              <span
                className={
                  tr.side === 'buy' ? 'text-[#00c087]' : 'text-[#f6465d]'
                }
              >
                {formatPrice(tr.price, market.priceDecimals)}
              </span>
              <span className="text-right text-[#d1d4dc]">
                {formatQty(tr.size, market.qtyDecimals)}
              </span>
              <span className="text-right text-[#848e9c]">
                {formatTimeOnly(tr.time)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
