import React from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';

/** Desktop status bar: data connection + quick links. */
export const StatusFooter: React.FC<{ onOpenHistory: () => void; onOpenMarkets: () => void }> = ({
  onOpenHistory,
  onOpenMarkets,
}) => {
  const { isLiveOkx, marketList } = useTrading();
  const { lang } = useLanguage();
  const isVi = lang === 'vi';
  return (
    <footer className="hidden lg:flex h-7 bg-[#0c0c0d] border-t border-[#262930] px-4 items-center justify-between text-[11px]">
      <div className={`flex items-center gap-1.5 ${isLiveOkx ? 'text-[#2ebdcf]' : 'text-amber-400'}`}>
        {isLiveOkx ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
        {isLiveOkx
          ? `${isVi ? 'Kết nối ổn định' : 'Connected'} · ${isVi ? 'Dữ liệu' : 'Data'}: OKX (${marketList.length})`
          : isVi
          ? 'Mất kết nối dữ liệu, đang dùng giá mô phỏng'
          : 'Data offline, using simulated prices'}
      </div>
      <div className="flex items-center gap-4 text-[#848e9c]">
        <button onClick={onOpenMarkets} className="hover:text-white cursor-pointer">
          {isVi ? 'Thị trường' : 'Markets'}
        </button>
        <button onClick={onOpenHistory} className="hover:text-white cursor-pointer">
          {isVi ? 'Lịch sử giao dịch' : 'Trade history'}
        </button>
        <span className="text-amber-400/80">NVC · {isVi ? 'Sàn giả lập' : 'Simulator'}</span>
      </div>
    </footer>
  );
};
