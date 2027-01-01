import React, { useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import { useFavorites } from '../hooks/useFavorites';
import type { MarketInfo } from '../types/trading';
import { displaySymbol, marketChangePct, fmtNum } from '../utils/format';

/** Scrolling strip of pairs (favourites, top gainers, hot by volume). Click a pair to trade it. */
export const TickerTape: React.FC = () => {
  const { marketList, markets, setSelectedSymbol } = useTrading();
  const { favorites } = useFavorites();
  const { lang } = useLanguage();
  const isVi = lang === 'vi';

  const groups = useMemo(() => {
    const fav = favorites.map((s) => markets[s]).filter(Boolean) as MarketInfo[];
    const gainers = [...marketList].sort((a, b) => marketChangePct(b) - marketChangePct(a)).slice(0, 8);
    const hot = marketList.slice(0, 10); // marketList is sorted by volume
    return [
      { tag: isVi ? 'Yêu thích' : 'Favorites', cls: 'bg-sky-500/15 text-sky-400', items: fav },
      { tag: isVi ? 'TĂNG' : 'TOP', cls: 'bg-[#0ecb81]/15 text-[#0ecb81]', items: gainers },
      { tag: 'HOT', cls: 'bg-[#f6465d]/15 text-[#f6465d]', items: hot },
    ].filter((g) => g.items.length > 0);
  }, [favorites, markets, marketList, isVi]);

  const strip = (keyPrefix: string) => (
    <div className="flex items-center gap-5 pr-5 shrink-0">
      {groups.map((g) => (
        <React.Fragment key={`${keyPrefix}-${g.tag}`}>
          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${g.cls}`}>{g.tag}</span>
          {g.items.map((m) => {
            const pct = marketChangePct(m);
            return (
              <button
                key={`${keyPrefix}-${g.tag}-${m.symbol}`}
                onClick={() => setSelectedSymbol(m.symbol)}
                className="flex items-center gap-1 text-[11px] whitespace-nowrap cursor-pointer hover:opacity-80"
              >
                <span className="text-[#eaecef]">{displaySymbol(m.symbol)}</span>
                <span className={`font-mono-num ${pct >= 0 ? 'text-[#0ecb81]' : 'text-[#f6465d]'}`}>
                  {pct >= 0 ? '+' : ''}
                  {fmtNum(pct, 2)}%
                </span>
              </button>
            );
          })}
        </React.Fragment>
      ))}
    </div>
  );

  return (
    <div className="ticker-tape h-8 bg-[#181a20] border-b border-[#2b3139] overflow-hidden flex items-center px-3">
      <div className="ticker-track flex">
        {strip('a')}
        {strip('b')}
      </div>
    </div>
  );
};
