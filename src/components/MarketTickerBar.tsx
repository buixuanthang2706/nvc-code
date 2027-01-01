import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, MoreHorizontal, Search, SlidersHorizontal, Star } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import { useFavorites } from '../hooks/useFavorites';
import { useFundingCountdown } from '../hooks/useFundingCountdown';
import { fetchBinanceOpenInterestUsd } from '../services/binanceApi';
import { displaySymbol, formatCompactUsdt, formatPrice, fmtNum } from '../utils/format';

export type MobileTradeView = 'trade' | 'chart';

interface Props {
  mobileView?: MobileTradeView;
  onMobileViewChange?: (v: MobileTradeView) => void;
  /** Render only one of the two layouts (avoids duplicate data fetching). */
  only?: 'mobile' | 'desktop';
}

const COIN_COLORS: Record<string, string> = {
  BTC: '#f7931a', ETH: '#627eea', BNB: '#f0b90b', SOL: '#9945ff', XRP: '#23292f', DOGE: '#c2a633',
  ADA: '#0033ad', TRX: '#eb0029', LTC: '#345d9d', LINK: '#2a5ada', DOT: '#e6007a', AVAX: '#e84142',
  BCH: '#0ac18e', ETC: '#33a442', XLM: '#14b6e7', TON: '#0098ea', SUI: '#4da2ff', PEPE: '#479f53',
};

/** Simple coloured circle with the coin's first letter (no third-party logos). */
export const CoinIcon: React.FC<{ base: string; size?: number }> = ({ base, size = 20 }) => {
  let color = COIN_COLORS[base];
  if (!color) {
    let h = 0;
    for (const ch of base) h = (h * 31 + ch.charCodeAt(0)) % 360;
    color = `hsl(${h} 55% 45%)`;
  }
  return (
    <span
      className="rounded-full flex items-center justify-center font-bold text-white shrink-0"
      style={{ width: size, height: size, background: color, fontSize: size * 0.48 }}
    >
      {base.slice(0, 1)}
    </span>
  );
};

type SortKey = 'symbol' | 'vol' | 'price' | 'change' | 'funding';
const CHIPS = ['all', 'new', 'crypto', 'tradfi', 'preipo', 'premarket', 'usdc'] as const;
type Chip = (typeof CHIPS)[number];

/** Desktop market list dropdown: search, category tabs, sortable columns. */
const DesktopMarketMenu: React.FC<{ onClose: () => void; mobile?: boolean }> = ({ onClose, mobile = false }) => {
  const { marketList, selectedSymbol, setSelectedSymbol } = useTrading();
  const { lang, t } = useLanguage();
  const isVi = lang === 'vi';
  const { isFavorite, toggle } = useFavorites();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'fav' | 'usdm' | 'coinm'>('usdm');
  const [chip, setChip] = useState<Chip>('all');
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 } | null>(null);

  const chipLabel: Record<Chip, string> = {
    all: isVi ? 'Tất cả' : 'All',
    new: isVi ? 'Niêm yết mới' : 'New Listing',
    crypto: 'Crypto',
    tradfi: 'TradFi',
    preipo: 'Pre-IPO',
    premarket: 'Pre-Market',
    usdc: 'USDC',
  };

  const pct = (m: (typeof marketList)[number]) => (m.open24h > 0 ? ((m.lastPrice - m.open24h) / m.open24h) * 100 : 0);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    let list = marketList;
    if (tab === 'coinm') list = [];
    else if (tab === 'fav') list = list.filter((m) => isFavorite(m.symbol));
    else if (chip !== 'all' && chip !== 'crypto') list = [];
    if (s) list = list.filter((m) => m.symbol.toLowerCase().includes(s) || m.base.toLowerCase().includes(s));
    if (sort) {
      const val = (m: (typeof marketList)[number]): number | string =>
        sort.key === 'symbol' ? m.symbol : sort.key === 'vol' ? m.volume24h : sort.key === 'price' ? m.lastPrice : sort.key === 'change' ? pct(m) : m.fundingRate;
      list = [...list].sort((a, b) => {
        const va = val(a), vb = val(b);
        return (typeof va === 'string' ? va.localeCompare(vb as string) : va - (vb as number)) * sort.dir;
      });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marketList, q, tab, chip, sort, isFavorite]);

  const cols = mobile ? 'grid-cols-[1fr_78px_64px]' : 'grid-cols-[1fr_96px_96px_100px_20px]';

  const cycleSort = (key: SortKey) =>
    setSort((cur) => (!cur || cur.key !== key ? { key, dir: -1 } : cur.dir === -1 ? { key, dir: 1 } : null));

  const SortIcon: React.FC<{ k: SortKey }> = ({ k }) => (
    <span className="inline-flex flex-col leading-[5px] text-[7px] ml-0.5 align-middle">
      <span className={sort?.key === k && sort.dir === 1 ? 'text-[#eaecef]' : 'text-[#5e6673]'}>▲</span>
      <span className={sort?.key === k && sort.dir === -1 ? 'text-[#eaecef]' : 'text-[#5e6673]'}>▼</span>
    </span>
  );

  return (
    <div className={`${mobile ? 'fixed left-2 right-2 top-[88px]' : 'absolute left-0 top-full mt-2 w-[530px]'} bg-[#1e2329] rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)] z-50 overflow-hidden text-[12px]`}>
      <div className="p-4 pb-0">
        <div className="h-10 flex items-center gap-2 rounded-lg border border-[#474d57] px-3 focus-within:border-[#f0b90b]">
          <Search className="w-4 h-4 text-[#848e9c]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={isVi ? 'Tìm' : 'Search'}
            autoFocus
            className="flex-1 bg-transparent outline-none text-[14px] text-[#eaecef] placeholder:text-[#848e9c]"
          />
        </div>
        <div className="mt-3 flex items-center gap-5 text-[14px]">
          {(
            [
              ['fav', isVi ? 'Yêu thích' : 'Favorites'],
              ['usdm', 'USDⓈ-M'],
              ['coinm', 'COIN-M'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`relative pb-2 cursor-pointer ${tab === k ? 'text-[#eaecef] font-semibold' : 'text-[#848e9c] hover:text-[#eaecef]'}`}
            >
              {label}
              {tab === k && <span className="absolute left-1/2 -translate-x-1/2 bottom-0 w-4 h-[3px] rounded bg-[#f0b90b]" />}
            </button>
          ))}
          <span className="ml-auto pb-2 text-[13px] text-[#848e9c] flex items-center gap-1">
            {isVi ? 'Tất cả' : 'All'} <span className="text-[8px]">▼</span>
          </span>
        </div>
      </div>
      <div className="border-t border-[#2b3139]" />
      {tab === 'usdm' && (
        <div className="px-4 pt-3 flex items-center gap-1 text-[12px] overflow-x-auto no-scrollbar whitespace-nowrap">
          {CHIPS.map((c) => (
            <button
              key={c}
              onClick={() => setChip(c)}
              className={`px-2 py-1 rounded cursor-pointer ${chip === c ? 'bg-[#2b3139] text-[#eaecef] font-medium' : 'text-[#848e9c] hover:text-[#eaecef]'}`}
            >
              {chipLabel[c]}
            </button>
          ))}
          <span className="ml-auto text-[#848e9c] text-[8px]">▼</span>
        </div>
      )}
      <div className={`grid ${cols} items-center gap-2 px-4 pt-3 pb-1.5 text-[#848e9c]`}>
        <span>
          <button onClick={() => cycleSort('symbol')} className="cursor-pointer hover:text-[#eaecef]">
            {isVi ? 'Hợp đồng' : 'Symbol'}
            <SortIcon k="symbol" />
          </button>
          {' / '}
          <button onClick={() => cycleSort('vol')} className="cursor-pointer hover:text-[#eaecef]">
            {isVi ? 'KL' : 'Vol'}
            <SortIcon k="vol" />
          </button>
        </span>
        <button onClick={() => cycleSort('price')} className="text-right cursor-pointer hover:text-[#eaecef] whitespace-nowrap">
          {isVi ? 'Giá gần nhất' : 'Last Price'}
          <SortIcon k="price" />
        </button>
        <button onClick={() => cycleSort('change')} className="text-right cursor-pointer hover:text-[#eaecef] whitespace-nowrap truncate">
          {isVi ? 'Biến động 24h' : '24h Chg'}
          <SortIcon k="change" />
        </button>
        {!mobile && (
          <>
            <button onClick={() => cycleSort('funding')} className="text-right cursor-pointer hover:text-[#eaecef] whitespace-nowrap">
              Funding Rate
              <SortIcon k="funding" />
            </button>
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </>
        )}
      </div>
      <div className={`${mobile ? 'max-h-[60vh]' : 'max-h-[560px]'} overflow-y-auto`}>
        {rows.length === 0 ? (
          <div className="py-12 text-center text-[#848e9c]">
            {tab === 'fav'
              ? isVi ? 'Chưa có cặp yêu thích. Nhấn ☆ để thêm.' : 'No favorites yet.'
              : q
              ? isVi ? 'Không tìm thấy cặp nào' : 'No pairs found'
              : isVi ? 'Chưa hỗ trợ trong bản giả lập' : 'Not supported in the simulator'}
          </div>
        ) : (
          rows.map((m) => {
            const p = pct(m);
            const fav = isFavorite(m.symbol);
            return (
              <div
                key={m.symbol}
                onClick={() => {
                  setSelectedSymbol(m.symbol);
                  onClose();
                }}
                className={`grid ${cols} items-center gap-2 px-4 py-1.5 cursor-pointer hover:bg-[#2b3139] ${
                  m.symbol === selectedSymbol ? 'bg-[#2b3139]' : ''
                }`}
              >
                <div className="flex items-start gap-1.5 min-w-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggle(m.symbol);
                    }}
                    className="mt-0.5 cursor-pointer"
                  >
                    <Star className={`w-3.5 h-3.5 ${fav ? 'fill-[#f0b90b] text-[#f0b90b]' : 'text-[#848e9c]'}`} />
                  </button>
                  <CoinIcon base={m.base} size={15} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-medium text-[#eaecef] truncate">{displaySymbol(m.symbol)}</span>
                      <span className="text-[11px] px-1 rounded-sm bg-[#2b3139] text-[#eaecef] whitespace-nowrap">{t('perpetualSuffix')}</span>
                    </div>
                    <div className="text-[11px] text-[#848e9c] tabular-nums">{formatCompactUsdt(m.volume24h)}</div>
                  </div>
                </div>
                <span className="text-right text-[13px] text-[#eaecef] font-medium tabular-nums">{formatPrice(m.lastPrice, m.priceDecimals)}</span>
                <span className={`text-right text-[13px] tabular-nums ${p >= 0 ? 'text-[#0ecb81]' : 'text-[#f6465d]'}`}>
                  {p >= 0 ? '+' : ''}
                  {fmtNum(p, 2)}%
                </span>
                {!mobile && (
                  <>
                    <span className="text-right text-[13px] text-[#eaecef] tabular-nums">{fmtNum(m.fundingRate * 100, 5)}%</span>
                    <span />
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

/** Pair name + dropdown market list. Each instance owns its own dropdown state. */
const PairSelector: React.FC<{ variant: 'mobile' | 'desktop' }> = ({ variant }) => {
  const { markets, marketList, selectedSymbol } = useTrading();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const market = markets[selectedSymbol] ?? marketList[0];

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
          <CoinIcon base={market.base} size={24} />
        )}
        <div>
          <div className="flex items-center gap-1.5">
            <span className={`${variant === 'mobile' ? 'text-[17px]' : 'text-[19px]'} font-bold text-white tracking-tight`}>
              {displaySymbol(market.symbol)}
            </span>
            <span className={`${variant === 'mobile' ? 'text-[10px]' : 'text-[11px]'} px-1 rounded-sm bg-[#2b3139] text-[#eaecef] whitespace-nowrap`}>
              {t('perpetualSuffix')}
            </span>
            {variant === 'mobile' ? (
              <span className="text-[10px] text-[#eaecef]">▼</span>
            ) : (
              <ChevronDown className="w-4 h-4 text-[#848e9c]" />
            )}
          </div>
        </div>
      </button>

      {open && variant === 'desktop' && (
        <DesktopMarketMenu
          onClose={() => setOpen(false)}
        />
      )}

      {open && variant === 'mobile' && (
        <DesktopMarketMenu
          mobile
          onClose={() => setOpen(false)}
        />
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
      fetchBinanceOpenInterestUsd(selectedSymbol)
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
      <div className="text-[12px] text-[#848e9c] whitespace-nowrap">{label}</div>
      <div className="tabular-nums text-[#eaecef] text-[12px] mt-0.5 whitespace-nowrap">{value}</div>
    </div>
  );

  const stats = (
    <>
      {stat(t('markPrice'), formatPrice(market.markPrice, d))}
      {stat(isVi ? 'Chỉ số' : 'Index', formatPrice(market.indexPrice, d))}
      {stat(
        isVi ? 'Funding (8 giờ) / Đếm ngược' : 'Funding (8h) / Countdown',
        <>
          <span className="text-[#f0b90b]">{fmtNum(market.fundingRate * 100, 5)}%</span>
          <span> / {countdown}</span>
        </>
      )}
      {stat(isVi ? 'Giá cao nhất 24h' : '24h High', formatPrice(market.high24h, d))}
      {stat(isVi ? 'Giá thấp nhất 24h' : '24h Low', formatPrice(market.low24h, d))}
      {market.volume24hBase !== undefined &&
        stat(
          isVi ? `Khối lượng 24h(${market.base})` : `24h Volume(${market.base})`,
          fmtNum(market.volume24hBase, 3)
        )}
      {stat(isVi ? 'Khối lượng 24h(USDT)' : '24h Volume(USDT)', fmtNum(market.volume24h, 2))}
      {stat(isVi ? 'Lệnh đang mở(USDT)' : 'Open Interest(USDT)', oiUsd !== null ? fmtNum(oiUsd, 2) : '--')}
    </>
  );

  return (
    <>
      {/* ---------- Mobile header ---------- */}
      {only !== 'desktop' && (
        <div className="lg:hidden bg-[#181a20]">
          {mobileView === 'trade' ? (
            <div className="h-12 px-3 flex items-center gap-2">
              <button
                onClick={() => toggle(selectedSymbol)}
                className="w-6 h-6 rounded-md border border-[#2b3139] flex items-center justify-center cursor-pointer"
                title={isVi ? 'Yêu thích' : 'Favorite'}
              >
                <Star className={`w-3.5 h-3.5 ${isFavorite(selectedSymbol) ? 'fill-[#f0b90b] text-[#f0b90b]' : 'text-[#848e9c]'}`} />
              </button>
              <PairSelector variant="mobile" />
              <button
                onClick={() => onMobileViewChange?.('chart')}
                className="ml-auto p-1 text-[#eaecef] cursor-pointer"
                title={isVi ? 'Biểu đồ' : 'Chart'}
              >
                <svg viewBox="0 0 20 20" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M6 3v3M6 14v3M14 3v5M14 15v2" strokeLinecap="round" />
                  <rect x="3.8" y="6" width="4.4" height="8" rx="0.8" />
                  <rect x="11.8" y="8" width="4.4" height="7" rx="0.8" />
                </svg>
              </button>
              <button className="p-1 text-[#eaecef] cursor-pointer" title={isVi ? 'Thêm' : 'More'}>
                <MoreHorizontal className="w-5 h-5" />
              </button>
            </div>
          ) : (
            <div className="px-3 pt-2.5 pb-2 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <PairSelector variant="mobile" />
                <div className={`mt-2 text-[24px] font-semibold tabular-nums leading-tight ${isUp ? 'text-[#0ecb81]' : 'text-[#f6465d]'}`}>
                  {formatPrice(market.lastPrice, d)}
                </div>
                <div className="text-[12px] tabular-nums text-[#eaecef]">
                  ≈ ${formatPrice(market.lastPrice, 2)}{' '}
                  <span className={is24hUp ? 'text-[#0ecb81]' : 'text-[#f6465d]'}>
                    {is24hUp ? '+' : ''}
                    {fmtNum(changePct, 2)}%
                  </span>
                </div>
                <div className="text-[11px] text-[#848e9c] tabular-nums">
                  {isVi ? 'Giá đánh dấu' : 'Mark price'} <span className="text-[#eaecef]">{formatPrice(market.markPrice, d)}</span>
                </div>
              </div>
              <div className="pt-0.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px] leading-tight tabular-nums whitespace-nowrap">
                <div>
                  <div className="text-[#848e9c]">{isVi ? 'Giá cao nhất 24h' : '24h High'}</div>
                  <div className="text-[#eaecef]">{formatPrice(market.high24h, d)}</div>
                </div>
                <div>
                  <div className="text-[#848e9c]">{isVi ? `Khối lượng 24h(${market.base})` : `24h Vol(${market.base})`}</div>
                  <div className="text-[#eaecef]">{market.volume24hBase !== undefined ? fmtNum(market.volume24hBase, 3) : '--'}</div>
                </div>
                <div>
                  <div className="text-[#848e9c]">{isVi ? 'Giá thấp nhất 24h' : '24h Low'}</div>
                  <div className="text-[#eaecef]">{formatPrice(market.low24h, d)}</div>
                </div>
                <div>
                  <div className="text-[#848e9c]">{isVi ? 'Khối lượng 24h(USDT)' : '24h Vol(USDT)'}</div>
                  <div className="text-[#eaecef]">{formatCompactUsdt(market.volume24h)}</div>
                </div>
                <div className="col-span-2">
                  <div className="text-[#848e9c] underline decoration-dotted decoration-[#5e6673] underline-offset-2">
                    {isVi ? 'Funding (8 giờ) / Đếm ngược' : 'Funding (8h) / Countdown'}
                  </div>
                  <div className="text-[#eaecef]">
                    <span className="text-[#f0b90b]">{fmtNum(market.fundingRate * 100, 5)}%</span> / {countdown}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      {/* ---------- Desktop header ---------- */}
      {only !== 'mobile' && (
      <div className="hidden lg:flex h-[64px] px-4 items-center gap-6">
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => toggle(selectedSymbol)}
            className="w-7 h-7 rounded-md border border-[#2b3139] flex items-center justify-center cursor-pointer hover:bg-[#2b3139]"
            title={isVi ? 'Yêu thích' : 'Favorite'}
          >
            <Star
              className={`w-4 h-4 ${isFavorite(selectedSymbol) ? 'fill-[#f0b90b] text-[#f0b90b]' : 'text-[#848e9c]'}`}
            />
          </button>
          <PairSelector variant="desktop" />
        </div>
        <div className="shrink-0">
          <div className={`text-[20px] font-semibold tabular-nums leading-tight ${isUp ? 'text-[#0ecb81]' : 'text-[#f6465d]'}`}>
            {formatPrice(market.lastPrice, d)}
          </div>
          <div className={`text-[12px] tabular-nums ${is24hUp ? 'text-[#0ecb81]' : 'text-[#f6465d]'}`}>
            {formatPrice(changeAbs, d)} {is24hUp ? '+' : ''}
            {fmtNum(changePct, 2)}%
          </div>
        </div>
        <div className="flex items-center gap-6 overflow-x-auto no-scrollbar flex-1 min-w-0">{stats}</div>
        <button className="text-[#848e9c] hover:text-white shrink-0 cursor-pointer" title={isVi ? 'Thêm' : 'More'}>
          <MoreHorizontal className="w-5 h-5" />
        </button>
      </div>
      )}
    </>
  );
};
