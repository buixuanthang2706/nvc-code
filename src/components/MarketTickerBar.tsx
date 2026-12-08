import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Flame, Search } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import { formatCompactUsdt, formatPrice } from '../utils/format';

export const MarketTickerBar: React.FC = () => {
  const { markets, marketList, selectedSymbol, setSelectedSymbol } = useTrading();
  const { t } = useLanguage();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [coinSearch, setCoinSearch] = useState('');
  const [countdown, setCountdown] = useState('03:42:18');
  const dropdownRef = useRef<HTMLDivElement>(null);

  const market = markets[selectedSymbol] ?? marketList[0];
  const changePct = ((market.lastPrice - market.open24h) / market.open24h) * 100;
  const isUp = market.lastPrice >= market.prevPrice;
  const is24hUp = changePct >= 0;

  const filteredList = useMemo(() => {
    const q = coinSearch.trim().toLowerCase();
    if (!q) return marketList;
    return marketList.filter(
      (m) =>
        m.symbol.toLowerCase().includes(q) || m.base.toLowerCase().includes(q)
    );
  }, [marketList, coinSearch]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Funding countdown to next 8h UTC interval
  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date();
      const totalSec =
        now.getUTCHours() * 3600 + now.getUTCMinutes() * 60 + now.getUTCSeconds();
      const eightHours = 8 * 3600;
      const rem = eightHours - (totalSec % eightHours);
      const h = String(Math.floor(rem / 3600)).padStart(2, '0');
      const m = String(Math.floor((rem % 3600) / 60)).padStart(2, '0');
      const s = String(rem % 60).padStart(2, '0');
      setCountdown(`${h}:${m}:${s}`);
    };
    updateCountdown();
    const t = setInterval(updateCountdown, 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="bg-[#121316] border-b border-[#262930] px-3 sm:px-4 py-2 flex flex-col lg:flex-row lg:items-center gap-2.5 lg:gap-6 text-xs">
      <div className="flex items-center justify-between gap-3">
        {/* Pair Selector */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setDropdownOpen((o) => !o)}
            className="flex items-center gap-2 py-1 px-1.5 -ml-1.5 rounded-md hover:bg-[#181a1f] transition-colors cursor-pointer"
          >
            <div className="w-7 h-7 rounded-full bg-[#20232a] border border-[#2b303a] flex items-center justify-center font-bold text-[10px] text-white shrink-0">
              {market.base.slice(0, 4)}
            </div>
            <div className="text-left">
              <div className="flex items-center gap-1.5">
                <span className="text-[14px] sm:text-[15px] font-bold text-white tracking-tight">
                  {market.symbol}
                </span>
                <span className="text-[10px] px-1 py-0.2 rounded bg-[#20232a] text-[#848e9c]">
                  {market.maxLeverage}x
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#848e9c]" />
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#848e9c]">
                {market.base}USDT {t('perpetualSuffix')}
              </div>
            </div>
          </button>

          {dropdownOpen && (
            <div className="fixed sm:absolute left-3 right-3 sm:left-0 sm:right-auto top-24 sm:top-full sm:mt-1.5 sm:w-[380px] bg-[#181a1f] border border-[#2b303a] rounded-lg shadow-2xl z-50 overflow-hidden">
            {/* Search Box */}
            <div className="p-2.5 border-b border-[#262930]">
              <div className="flex items-center gap-2 bg-[#121316] border border-[#262930] rounded-md px-2.5 py-1.5 focus-within:border-[#848e9c]">
                <Search className="w-3.5 h-3.5 text-[#848e9c]" />
                <input
                  type="text"
                  value={coinSearch}
                  onChange={(e) => setCoinSearch(e.target.value)}
                  placeholder={t('searchPairPlaceholder', { count: marketList.length })}
                  className="bg-transparent text-xs text-white outline-none flex-1 placeholder:text-[#5e6673]"
                  autoFocus
                />
              </div>
            </div>

            <div className="px-3 py-1.5 border-b border-[#262930] flex items-center justify-between text-[11px] text-[#848e9c]">
              <span>{t('topPerpHeader', { count: filteredList.length })}</span>
              <span>{t('priceChangeHeader')}</span>
            </div>

            <div className="max-h-[380px] overflow-y-auto divide-y divide-[#262930]/50">
              {filteredList.length === 0 ? (
                <div className="py-8 text-center text-[#848e9c] text-xs">
                  {t('noPairFound', { query: coinSearch })}
                </div>
              ) : (
                filteredList.map((item, idx) => {
                  const pct =
                    item.open24h > 0
                      ? ((item.lastPrice - item.open24h) / item.open24h) * 100
                      : 0;
                  const active = item.symbol === selectedSymbol;
                  return (
                    <button
                      key={item.symbol}
                      onClick={() => {
                        setSelectedSymbol(item.symbol);
                        setDropdownOpen(false);
                        setCoinSearch('');
                      }}
                      className={`w-full px-3 py-2 flex items-center justify-between hover:bg-[#20232a] transition-colors cursor-pointer ${
                        active ? 'bg-[#20232a]' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-5 text-[10px] font-mono-num text-[#5e6673] text-right">
                          #{idx + 1}
                        </span>
                        <div className="text-left">
                          <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                            <span>{item.symbol}</span>
                            <span className="text-[10px] px-1 rounded bg-[#121316] text-[#848e9c] font-normal">
                              {item.maxLeverage}x
                            </span>
                            {idx < 3 && (
                              <Flame className="w-3 h-3 text-amber-400" />
                            )}
                          </div>
                          <div className="text-[10px] text-[#848e9c] font-mono-num">
                            Vol 24h: ${formatCompactUsdt(item.volume24h)}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono-num">
                        <div className="text-xs font-semibold text-white">
                          {formatPrice(item.lastPrice, item.priceDecimals)}
                        </div>
                        <div
                          className={`text-[11px] ${
                            pct >= 0 ? 'text-[#00c087]' : 'text-[#f6465d]'
                          }`}
                        >
                          {pct >= 0 ? '+' : ''}
                          {pct.toFixed(2)}%
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Last Price */}
      <div className="flex flex-col text-right lg:text-left">
        <span
          className={`text-[17px] sm:text-[18px] font-bold font-mono-num leading-tight ${
            isUp ? 'text-[#00c087]' : 'text-[#f6465d]'
          }`}
        >
          {formatPrice(market.lastPrice, market.priceDecimals)}
        </span>
        <span className="text-[10px] sm:text-[11px] font-mono-num text-[#848e9c]">
          ≈ ${formatPrice(market.lastPrice, market.priceDecimals)}
        </span>
      </div>
      </div>

      {/* Market Stats */}
      <div className="flex items-center gap-6 overflow-x-auto py-0.5">
        <div>
          <div className="text-[11px] text-[#848e9c]">{t('change24h')}</div>
          <div
            className={`font-mono-num font-medium ${
              is24hUp ? 'text-[#00c087]' : 'text-[#f6465d]'
            }`}
          >
            {is24hUp ? '+' : ''}
            {changePct.toFixed(2)}%
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[#848e9c]">{t('markPrice')}</div>
          <div className="font-mono-num text-white">
            {formatPrice(market.markPrice, market.priceDecimals)}
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[#848e9c]">{t('indexPrice')}</div>
          <div className="font-mono-num text-white">
            {formatPrice(market.indexPrice, market.priceDecimals)}
          </div>
        </div>

        <div className="hidden sm:block">
          <div className="text-[11px] text-[#848e9c]">{t('high24h')}</div>
          <div className="font-mono-num text-white">
            {formatPrice(market.high24h, market.priceDecimals)}
          </div>
        </div>

        <div className="hidden sm:block">
          <div className="text-[11px] text-[#848e9c]">{t('low24h')}</div>
          <div className="font-mono-num text-white">
            {formatPrice(market.low24h, market.priceDecimals)}
          </div>
        </div>

        <div className="hidden lg:block">
          <div className="text-[11px] text-[#848e9c]">{t('vol24h')}</div>
          <div className="font-mono-num text-white">
            {formatCompactUsdt(market.volume24h)}
          </div>
        </div>

        <div className="hidden xl:block">
          <div className="text-[11px] text-[#848e9c]">{t('fundingCountdown')}</div>
          <div className="font-mono-num">
            <span
              className={
                market.fundingRate >= 0 ? 'text-[#00c087]' : 'text-[#f6465d]'
              }
            >
              {(market.fundingRate * 100).toFixed(4)}%
            </span>
            <span className="text-[#848e9c] ml-1.5">{countdown}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
