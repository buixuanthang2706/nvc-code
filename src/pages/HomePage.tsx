import React, { useMemo, useState } from 'react';
import { BarChart3, History, PlusCircle, Wallet } from 'lucide-react';
import type { ActivePage } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import { displaySymbol, formatCompactUsdt, formatPrice, formatUsdt, marketChangePct, fmtNum } from '../utils/format';

interface Props {
  onNavigate: (page: ActivePage) => void;
  onOpenTrade: (symbol: string) => void;
}

type ListKey = 'hot' | 'gainers' | 'losers';

export const HomePage: React.FC<Props> = ({ onNavigate, onOpenTrade }) => {
  const { marketList, equity, balance, totalUnrealizedPnl, depositDemo } = useTrading();
  const { user, openAuthModal } = useAuth();
  const { lang } = useLanguage();
  const isVi = lang === 'vi';
  const [list, setList] = useState<ListKey>('hot');

  const rows = useMemo(() => {
    const arr = [...marketList];
    if (list === 'hot') arr.sort((a, b) => b.volume24h - a.volume24h);
    if (list === 'gainers') arr.sort((a, b) => marketChangePct(b) - marketChangePct(a));
    if (list === 'losers') arr.sort((a, b) => marketChangePct(a) - marketChangePct(b));
    return arr.slice(0, 8);
  }, [marketList, list]);

  const shortcut = (icon: React.ReactNode, label: string, onClick: () => void) => (
    <button
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 py-3 rounded-lg bg-[#1e2329] hover:bg-[#2b3139] border border-[#2b3139] cursor-pointer"
    >
      <span className="text-[#0ecb81]">{icon}</span>
      <span className="text-[11px] text-[#eaecef]">{label}</span>
    </button>
  );

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-4 py-4 flex flex-col gap-4">
      {/* Banner */}
      <div className="rounded-xl p-4 bg-gradient-to-br from-[#0ecb81]/20 via-[#181a20] to-[#0a84ff]/15 border border-[#2b3139]">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-lg font-bold text-white">NVC Futures</span>
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-400 border border-amber-400/30">
            {isVi ? 'Giả lập' : 'Simulator'}
          </span>
        </div>
        <p className="text-xs text-[#eaecef] mb-3">
          {isVi
            ? 'Luyện giao dịch Long/Short hợp đồng vĩnh viễn với giá thị trường thật từ Binance. Không dùng tiền thật.'
            : 'Practice perpetual long/short trading with live Binance market prices. No real money involved.'}
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => onNavigate('trade')}
            className="px-4 py-2 rounded-md bg-[#0ecb81] hover:bg-[#32d993] text-white text-xs font-semibold cursor-pointer"
          >
            {isVi ? 'Giao dịch ngay' : 'Trade now'}
          </button>
          {!user && (
            <button
              onClick={() => openAuthModal('register')}
              className="px-4 py-2 rounded-md bg-[#2b3139] hover:bg-[#2b303a] border border-[#2b303a] text-white text-xs font-semibold cursor-pointer"
            >
              {isVi ? 'Đăng ký' : 'Sign up'}
            </button>
          )}
        </div>
      </div>

      {/* Account summary */}
      {user && (
        <button
          onClick={() => onNavigate('assets')}
          className="text-left rounded-xl p-4 bg-[#181a20] border border-[#2b3139] hover:border-[#2b303a] cursor-pointer"
        >
          <div className="text-[11px] text-[#848e9c]">{isVi ? 'Tổng tài sản ước tính (demo)' : 'Est. total equity (demo)'}</div>
          <div className="text-2xl font-bold font-mono-num text-white">
            {formatUsdt(equity)} <span className="text-sm text-[#848e9c]">USDT</span>
          </div>
          <div className="flex gap-4 mt-1 text-[11px] font-mono-num">
            <span className="text-[#848e9c]">
              {isVi ? 'Khả dụng' : 'Available'}: <span className="text-white">{formatUsdt(balance)}</span>
            </span>
            <span className="text-[#848e9c]">
              PnL:{' '}
              <span className={totalUnrealizedPnl >= 0 ? 'text-[#0ecb81]' : 'text-[#f6465d]'}>
                {formatUsdt(totalUnrealizedPnl, true)}
              </span>
            </span>
          </div>
        </button>
      )}

      {/* Shortcuts */}
      <div className="grid grid-cols-4 gap-2">
        {shortcut(<BarChart3 className="w-5 h-5" />, isVi ? 'Thị trường' : 'Markets', () => onNavigate('markets'))}
        {shortcut(<History className="w-5 h-5" />, isVi ? 'Lịch sử' : 'History', () => onNavigate('history'))}
        {shortcut(<Wallet className="w-5 h-5" />, isVi ? 'Tài sản' : 'Assets', () => onNavigate('assets'))}
        {shortcut(<PlusCircle className="w-5 h-5" />, isVi ? 'Nạp demo' : 'Demo deposit', () =>
          user ? depositDemo(10000) : openAuthModal('login')
        )}
      </div>

      {/* Top lists */}
      <div className="rounded-xl bg-[#181a20] border border-[#2b3139] p-3">
        <div className="flex items-center gap-4 border-b border-[#2b3139] mb-1 text-sm">
          {(
            [
              ['hot', isVi ? 'Nổi bật' : 'Hot'],
              ['gainers', isVi ? 'Tăng mạnh' : 'Gainers'],
              ['losers', isVi ? 'Giảm mạnh' : 'Losers'],
            ] as [ListKey, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setList(k)}
              className={`pb-2 font-semibold border-b-2 cursor-pointer ${
                list === k ? 'border-white text-white' : 'border-transparent text-[#848e9c]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {rows.map((m) => {
          const pct = marketChangePct(m);
          return (
            <button
              key={m.symbol}
              onClick={() => onOpenTrade(m.symbol)}
              className="w-full grid grid-cols-[1fr_auto_80px] gap-3 items-center py-2.5 px-1 hover:bg-[#1e2329] rounded cursor-pointer text-left"
            >
              <div>
                <div className="text-sm font-semibold text-white">{displaySymbol(m.symbol)}</div>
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
        <button
          onClick={() => onNavigate('markets')}
          className="w-full pt-2 text-xs text-[#0ecb81] hover:underline cursor-pointer"
        >
          {isVi ? 'Xem tất cả thị trường →' : 'View all markets →'}
        </button>
      </div>
    </div>
  );
};
