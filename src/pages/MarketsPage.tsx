import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Search } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import type { MarketInfo } from '../types/trading';
import { displaySymbol, formatCompactUsdt, formatPrice, marketChangePct as changePct, fmtNum } from '../utils/format';

type SortKey = 'volume' | 'gainers' | 'losers' | 'price';

interface Props {
  onOpenTrade: (symbol: string) => void;
}

export const MarketsPage: React.FC<Props> = ({ onOpenTrade }) => {
  const { marketList, isLiveOkx } = useTrading();
  const { lang } = useLanguage();
  const isVi = lang === 'vi';
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortKey>('volume');
  const [asc, setAsc] = useState(false);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = marketList.filter(
      (m) => !s || m.symbol.toLowerCase().includes(s) || m.base.toLowerCase().includes(s)
    );
    const by: Record<SortKey, (a: MarketInfo, b: MarketInfo) => number> = {
      volume: (a, b) => b.volume24h - a.volume24h,
      gainers: (a, b) => changePct(b) - changePct(a),
      losers: (a, b) => changePct(a) - changePct(b),
      price: (a, b) => b.lastPrice - a.lastPrice,
    };
    const sorted = [...list].sort(by[sort]);
    return asc && (sort === 'volume' || sort === 'price') ? sorted.reverse() : sorted;
  }, [marketList, q, sort, asc]);

  const tabs: { key: SortKey; label: string }[] = [
    { key: 'volume', label: isVi ? 'Khối lượng' : 'Volume' },
    { key: 'gainers', label: isVi ? 'Tăng mạnh' : 'Gainers' },
    { key: 'losers', label: isVi ? 'Giảm mạnh' : 'Losers' },
  ];

  const headerBtn = (key: SortKey, label: string, align = '') => (
    <button
      onClick={() => {
        if (sort === key) setAsc((v) => !v);
        else {
          setSort(key);
          setAsc(false);
        }
      }}
      className={`flex items-center gap-0.5 cursor-pointer hover:text-white ${align}`}
    >
      {label}
      {sort === key && (asc ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
    </button>
  );

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-4 py-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h1 className="hidden lg:block text-lg font-bold text-white">{isVi ? 'Thị trường' : 'Markets'}</h1>
        <span className="text-[11px] text-[#848e9c]">
          {isVi ? 'Hợp đồng vĩnh viễn USDT' : 'USDT perpetuals'} · {isLiveOkx ? (isVi ? 'Dữ liệu: Binance' : 'Data: Binance') : 'Demo'}
        </span>
      </div>

      <div className="flex items-center gap-2 bg-[#1e2329] border border-[#2b3139] rounded-lg px-3 py-2 focus-within:border-[#848e9c]">
        <Search className="w-4 h-4 text-[#848e9c]" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={isVi ? 'Tìm coin (BTC, ETH, SOL...)' : 'Search coin (BTC, ETH, SOL...)'}
          className="bg-transparent text-sm text-white outline-none flex-1 placeholder:text-[#5e6673]"
        />
      </div>

      <div className="flex items-center gap-4 border-b border-[#2b3139] text-sm">
        {tabs.map((tb) => (
          <button
            key={tb.key}
            onClick={() => {
              setSort(tb.key);
              setAsc(false);
            }}
            className={`pb-2 font-semibold border-b-2 cursor-pointer ${
              sort === tb.key ? 'border-white text-white' : 'border-transparent text-[#848e9c]'
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-[1fr_auto_88px] gap-3 px-1 text-[11px] text-[#848e9c]">
        {headerBtn('volume', isVi ? 'Cặp / KL 24h' : 'Pair / Vol 24h')}
        {headerBtn('price', isVi ? 'Giá gần nhất' : 'Last price', 'justify-end')}
        <span className="text-right">{isVi ? 'Thay đổi 24h' : '24h change'}</span>
      </div>

      <div className="flex flex-col">
        {rows.length === 0 && (
          <div className="py-12 text-center text-sm text-[#848e9c]">{isVi ? 'Không tìm thấy' : 'No results'}</div>
        )}
        {rows.map((m) => {
          const pct = changePct(m);
          return (
            <button
              key={m.symbol}
              onClick={() => onOpenTrade(m.symbol)}
              className="grid grid-cols-[1fr_auto_88px] gap-3 items-center px-1 py-2.5 hover:bg-[#1e2329] rounded cursor-pointer text-left"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-white">{displaySymbol(m.symbol)}</span>
                  <span className="text-[10px] px-1 rounded bg-[#2b3139] text-[#848e9c]">{isVi ? 'Vĩnh viễn' : 'Perp'}</span>
                </div>
                <div className="text-[11px] text-[#848e9c] font-mono-num">Vol {formatCompactUsdt(m.volume24h)}</div>
              </div>
              <div className="text-right text-sm font-mono-num text-white">{formatPrice(m.lastPrice, m.priceDecimals)}</div>
              <div
                className={`text-center text-[13px] font-semibold font-mono-num py-1.5 rounded ${
                  pct >= 0 ? 'bg-[#0ecb81] text-white' : 'bg-[#f6465d] text-white'
                }`}
              >
                {pct >= 0 ? '+' : ''}
                {fmtNum(pct, 2)}%
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
