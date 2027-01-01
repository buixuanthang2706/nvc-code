import React from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import { displaySymbol, fmtNum, formatPrice, marketChangePct } from '../utils/format';

const MINI_TICKERS = ['BTC-USDT-SWAP', 'ETH-USDT-SWAP', 'BNB-USDT-SWAP', 'SOL-USDT-SWAP'];

/** Desktop status bar: data connection, mini tickers and quick links. */
export const StatusFooter: React.FC<{ onOpenHistory: () => void; onOpenMarkets: () => void }> = ({
  onOpenHistory,
  onOpenMarkets,
}) => {
  const { isLiveOkx, marketList, markets, setSelectedSymbol } = useTrading();
  const { lang } = useLanguage();
  const isVi = lang === 'vi';
  const tickers = MINI_TICKERS.map((s) => markets[s]).filter(Boolean);
  return (
    <footer className="hidden lg:flex h-8 bg-[#181a20] border-t border-[#2b3139] px-4 items-center justify-between text-[12px]">
      <div className="flex items-center gap-4 min-w-0">
        <div className={`flex items-center gap-1.5 shrink-0 ${isLiveOkx ? 'text-[#0ecb81]' : 'text-[#f0b90b]'}`}>
          {isLiveOkx ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
          {isLiveOkx
            ? isVi
              ? 'Kết nối ổn định'
              : 'Stable connection'
            : isVi
            ? 'Mất kết nối dữ liệu, đang dùng giá mô phỏng'
            : 'Data offline, using simulated prices'}
        </div>
        <span className="w-px h-4 bg-[#2b3139]" />
        <div className="flex items-center gap-4 overflow-hidden">
          {tickers.map((m) => {
            const pct = marketChangePct(m);
            return (
              <button
                key={m.symbol}
                onClick={() => setSelectedSymbol(m.symbol)}
                className="flex items-center gap-1.5 whitespace-nowrap tabular-nums cursor-pointer"
              >
                <span className="text-[#eaecef]">{displaySymbol(m.symbol)}</span>
                <span className={pct >= 0 ? 'text-[#0ecb81]' : 'text-[#f6465d]'}>
                  {pct >= 0 ? '+' : ''}
                  {fmtNum(pct, 2)}%
                </span>
                <span className="text-[#848e9c]">{formatPrice(m.lastPrice, m.priceDecimals)}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex items-center gap-4 text-[#eaecef] shrink-0">
        <button onClick={onOpenMarkets} className="hover:text-[#f0b90b] cursor-pointer">
          {isVi ? 'Thị trường' : 'Markets'}
        </button>
        <button onClick={onOpenHistory} className="hover:text-[#f0b90b] cursor-pointer">
          {isVi ? 'Lịch sử giao dịch' : 'Trade history'}
        </button>
        <span className="text-[#848e9c]">
          {isVi ? 'Dữ liệu' : 'Data'}: Binance ({marketList.length})
        </span>
        <span className="text-[#f0b90b]">NVC · {isVi ? 'Sàn giả lập' : 'Simulator'}</span>
      </div>
    </footer>
  );
};
