import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Flame, Search, Star } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import { useFavorites } from '../hooks/useFavorites';
import { useFundingCountdown } from '../hooks/useFundingCountdown';
import { fetchOkxOpenInterestUsd } from '../services/okxApi';
import { displaySymbol, formatCompactUsdt, formatPrice, formatQty } from '../utils/format';

export type MobileTradeView = 'trade' | 'chart';

interface Props {
  mobileView?: MobileTradeView;
  onMobileViewChange?: (v: MobileTradeView) => void;
  /** Render only one of the two layouts (avoids duplicate data fetching). */
  only?: 'mobile' | 'desktop';
}

/** Pair name + dropdown market list. Each instance owns its own dropdown state. */
const PairSelector: React.FC<{ variant: 'mobile' | 'desktop' }> = ({ variant }) => {
  const { markets, marketList, selectedSymbol, setSelectedSymbol } = useTrading();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  const market = markets[selectedSymbol] ?? marketList[0];
  const changePct = market.open24h > 0 ? ((market.lastPrice - market.open24h) / market.open24h) * 100 : 0;

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return marketList;
    return marketList.filter((m) => m.symbol.toLowerCase().includes(s) || m.base.toLowerCase().includes(s));
  }, [marketList, q]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 cursor-pointer text-left">
        {variant === 'desktop' && (
          <div className="w-7 h-7 rounded-full bg-[#232326] border border-[#2b303a] flex items-center justify-center font-bold text-[9px] text-white shrink-0">
            {market.base.slice(0, 4)}
          </div>
        )}
        <div>
          <div className="flex items-center gap-1.5">
            <span className={`${variant === 'mobile' ? 'text-[17px]' : 'text-[16px]'} font-bold text-white tracking-tight`}>
              {displaySymbol(market.symbol)}
            </span>
            {variant === 'desktop' && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#232326] text-[#d1d4dc]">{t('perpetualSuffix')}</span>
            )}
            <ChevronDown className="w-4 h-4 text-[#848e9c]" />
          </div>
          {variant === 'mobile' && (
            <div className="text-[11px] text-[#848e9c]">
              {t('perpetualSuffix')}{' '}
              <span className={changePct >= 0 ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}>
                {changePct >= 0 ? '+' : ''}
                {changePct.toFixed(2)}%
              </span>
            </div>
          )}
        </div>
      </button>

      {open && (
        <div className="fixed sm:absolute left-3 right-3 sm:left-0 sm:right-auto top-24 sm:top-full sm:mt-1.5 sm:w-[380px] bg-[#19191b] border border-[#2b303a] rounded-lg shadow-2xl z-50 overflow-hidden">
          <div className="p-2.5 border-b border-[#262930]">
            <div className="flex items-center gap-2 bg-[#101011] border border-[#262930] rounded-md px-2.5 py-1.5 focus-within:border-[#848e9c]">
              <Search className="w-3.5 h-3.5 text-[#848e9c]" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t('searchPairPlaceholder', { count: marketList.length })}
                className="bg-transparent text-xs text-white outline-none flex-1 placeholder:text-[#5e6673]"
                autoFocus
              />
            </div>
          </div>
          <div className="px-3 py-1.5 border-b border-[#262930] flex items-center justify-between text-[11px] text-[#848e9c]">
            <span>{t('topPerpHeader', { count: filtered.length })}</span>
            <span>{t('priceChangeHeader')}</span>
          </div>
          <div className="max-h-[380px] overflow-y-auto divide-y divide-[#262930]/50">
            {filtered.length === 0 ? (
              <div className="py-8 text-center text-[#848e9c] text-xs">{t('noPairFound', { query: q })}</div>
            ) : (
              filtered.map((item, idx) => {
                const pct = item.open24h > 0 ? ((item.lastPrice - item.open24h) / item.open24h) * 100 : 0;
                return (
                  <button
                    key={item.symbol}
                    onClick={() => {
                      setSelectedSymbol(item.symbol);
                      setOpen(false);
                      setQ('');
                    }}
                    className={`w-full px-3 py-2 flex items-center justify-between hover:bg-[#232326] transition-colors cursor-pointer ${
                      item.symbol === selectedSymbol ? 'bg-[#232326]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-5 text-[10px] font-mono-num text-[#5e6673] text-right">#{idx + 1}</span>
                      <div className="text-left">
                        <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                          <span>{displaySymbol(item.symbol)}</span>
                          <span className="text-[10px] px-1 rounded bg-[#101011] text-[#848e9c] font-normal">
                            {item.maxLeverage}x
                          </span>
                          {idx < 3 && <Flame className="w-3 h-3 text-amber-400" />}
                        </div>
                        <div className="text-[10px] text-[#848e9c] font-mono-num">
                          Vol 24h: ${formatCompactUsdt(item.volume24h)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono-num">
                      <div className="text-xs font-semibold text-white">{formatPrice(item.lastPrice, item.priceDecimals)}</div>
                      <div className={`text-[11px] ${pct >= 0 ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}`}>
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
  );
};

export const MarketTickerBar: React.FC<Props> = ({ mobileView = 'trade', onMobileViewChange, only }) => {
  const { markets, marketList, selectedSymbol } = useTrading();
  const { t, lang } = useLanguage();
  const isVi = lang === 'vi';
  const countdown = useFundingCountdown();
  const { isFavorite, toggle } = useFavorites();
  const [oiUsd, setOiUsd] = useState<number | null>(null);

  // Open interest for the selected pair, refreshed every 30s
  useEffect(() => {
    if (only === 'mobile') return;
    let cancelled = false;
    const load = () =>
      fetchOkxOpenInterestUsd(selectedSymbol)
        .then((v) => !cancelled && setOiUsd(v))
        .catch(() => !cancelled && setOiUsd(null));
    load();
    const id = setInterval(load, 30_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [selectedSymbol, only]);

  const market = markets[selectedSymbol] ?? marketList[0];
  const changeAbs = market.lastPrice - market.open24h;
  const changePct = market.open24h > 0 ? (changeAbs / market.open24h) * 100 : 0;
  const isUp = market.lastPrice >= market.prevPrice;
  const is24hUp = changePct >= 0;
  const d = market.priceDecimals;

  const stat = (label: string, value: React.ReactNode, cls = '') => (
    <div className={`shrink-0 ${cls}`}>
      <div className="text-[11px] text-[#848e9c] underline decoration-dotted decoration-[#5e6673] underline-offset-2">{label}</div>
      <div className="font-mono-num text-white text-xs">{value}</div>
    </div>
  );

  const stats = (
    <>
      {stat(t('markPrice'), formatPrice(market.markPrice, d))}
      {stat(t('indexPrice'), formatPrice(market.indexPrice, d))}
      {stat(
        isVi ? 'Funding / Đếm ngược (8 giờ)' : 'Funding / Countdown (8h)',
        <>
          <span className={market.fundingRate >= 0 ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}>
            {(market.fundingRate * 100).toFixed(4)}%
          </span>
          <span className="text-white"> / {countdown}</span>
        </>
      )}
      {stat(t('high24h'), formatPrice(market.high24h, d))}
      {stat(t('low24h'), formatPrice(market.low24h, d))}
      {market.volume24hBase !== undefined &&
        stat(
          isVi ? `Khối lượng 24h (${market.base})` : `24h volume (${market.base})`,
          formatCompactUsdt(market.volume24hBase)
        )}
      {stat(isVi ? 'Giá trị giao dịch 24h (USDT)' : '24h turnover (USDT)', formatCompactUsdt(market.volume24h))}
      {stat(isVi ? 'Hợp đồng mở (USDT)' : 'Open interest (USDT)', oiUsd !== null ? formatCompactUsdt(oiUsd) : '--')}
    </>
  );

  return (
    <>
      {/* ---------- Mobile header ---------- */}
      {only !== 'desktop' && (
      <div className={`lg:hidden px-3 pt-2 pb-2 flex flex-col gap-2 ${mobileView === 'chart' ? 'bg-[#0a0a0b]' : 'bg-[#101011]'}`}>
        <div className="flex items-center justify-between">
          <PairSelector variant="mobile" />
          <div className="flex bg-[#1f1f22] rounded-md p-0.5 text-[12px]">
            {(['trade', 'chart'] as MobileTradeView[]).map((v) => (
              <button
                key={v}
                onClick={() => onMobileViewChange?.(v)}
                className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                  mobileView === v ? 'bg-[#3a3a3f] text-white' : 'text-[#848e9c]'
                }`}
              >
                {v === 'trade' ? (isVi ? 'Giao dịch' : 'Trade') : isVi ? 'Biểu đồ' : 'Chart'}
              </button>
            ))}
          </div>
        </div>

        {mobileView === 'chart' && (
          <div className="flex items-start justify-between gap-3 pt-1">
            <div className="min-w-0">
              <div className={`text-[26px] font-bold font-mono-num leading-tight ${is24hUp ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}`}>
                {formatPrice(market.lastPrice, d)}
              </div>
              <div className={`text-[11px] font-mono-num ${is24hUp ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}`}>
                {is24hUp ? '+' : ''}
                {formatPrice(changeAbs, d)} {is24hUp ? '+' : ''}
                {changePct.toFixed(2)}%
              </div>
              <div className="text-[10px] text-[#848e9c]">
                {isVi ? 'Giá đánh dấu' : 'Mark price'}{' '}
                <span className="font-mono-num text-white">{formatPrice(market.markPrice, d)}</span>
              </div>
            </div>
            <div className="grid grid-cols-[auto_auto] gap-x-4 gap-y-px text-[10px] pt-1">
              <span className="text-[#d1d4dc]">{isVi ? 'Giá cao 24h' : '24h high'}</span>
              <span className="text-right font-mono-num text-white">{formatPrice(market.high24h, d)}</span>
              <span className="text-[#d1d4dc]">{isVi ? 'Giá thấp 24h' : '24h low'}</span>
              <span className="text-right font-mono-num text-white">{formatPrice(market.low24h, d)}</span>
              <span className="text-[#d1d4dc]">{isVi ? `Khối lượng 24h (${market.base})` : `24h vol (${market.base})`}</span>
              <span className="text-right font-mono-num text-white">
                {market.volume24hBase !== undefined ? formatQty(market.volume24hBase, 4) : '--'}
              </span>
              <span className="text-[#d1d4dc]">{isVi ? 'Giá trị giao dịch 24h (USDT)' : '24h turnover (USDT)'}</span>
              <span className="text-right font-mono-num text-white">{formatCompactUsdt(market.volume24h)}</span>
            </div>
          </div>
        )}
      </div>

      )}
      {/* ---------- Desktop header ---------- */}
      {only !== 'mobile' && (
      <div className="hidden lg:flex bg-[#101011] border-b border-[#262930] px-4 py-2 items-center gap-6">
        <div className="flex items-center gap-2 shrink-0">
          <PairSelector variant="desktop" />
          <button
            onClick={() => toggle(selectedSymbol)}
            className="cursor-pointer"
            title={isVi ? 'Yêu thích' : 'Favorite'}
          >
            <Star
              className={`w-4 h-4 ${isFavorite(selectedSymbol) ? 'fill-amber-400 text-amber-400' : 'text-[#848e9c] hover:text-white'}`}
            />
          </button>
        </div>
        <div className="shrink-0">
          <div className={`text-[18px] font-bold font-mono-num leading-tight ${isUp ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}`}>
            {formatPrice(market.lastPrice, d)}
          </div>
          <div className={`text-[11px] font-mono-num ${is24hUp ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}`}>
            {is24hUp ? '+' : ''}
            {formatPrice(changeAbs, d)} ({is24hUp ? '+' : ''}
            {changePct.toFixed(2)}%)
          </div>
        </div>
        <div className="flex items-center gap-5 overflow-x-auto">{stats}</div>
      </div>
      )}
    </>
  );
};
