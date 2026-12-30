import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import { formatUsdt } from '../utils/format';

/** Maintenance margin rate used by the simulator (see calcLiquidationPrice). */
const MMR = 0.005;

export const AccountPanel: React.FC = () => {
  const { balance, equity, totalUnrealizedPnl, totalMarginUsed, positions, markets, depositDemo } =
    useTrading();
  const { user } = useAuth();
  const { lang } = useLanguage();
  const isVi = lang === 'vi';

  const maintMargin = positions.reduce((s, p) => {
    const mark = markets[p.symbol]?.markPrice ?? p.entryPrice;
    return s + p.size * mark * MMR;
  }, 0);
  const marginRatio = equity > 0 ? (maintMargin / equity) * 100 : 0;
  const ratioColor = marginRatio < 50 ? 'text-[#2ebdcf]' : marginRatio < 80 ? 'text-amber-400' : 'text-[#f0466e]';

  const row = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between text-[11px]">
      <span className="text-[#848e9c]">{label}</span>
      <span className="font-mono-num text-white">{value}</span>
    </div>
  );

  return (
    <div className="bg-[#101011] border-t border-[#262930] p-3.5 flex flex-col gap-3">
      <div className="text-sm font-semibold text-white">{isVi ? 'Tài khoản' : 'Account'}</div>

      <div className="flex flex-col gap-1.5">
        <div className="text-xs font-semibold text-white">{isVi ? 'Ký quỹ' : 'Margin'}</div>
        {row(
          isVi ? 'Tỉ lệ ký quỹ duy trì (MMR)' : 'Maint. margin ratio',
          <span className={ratioColor}>{user ? `${marginRatio.toFixed(2)}%` : '--'}</span>
        )}
        {row(isVi ? 'Ký quỹ duy trì' : 'Maint. margin', user ? `${formatUsdt(maintMargin)} USDT` : '--')}
        {row(isVi ? 'Ký quỹ đang dùng' : 'Margin in use', user ? `${formatUsdt(totalMarginUsed)} USDT` : '--')}
      </div>

      <div className="flex flex-col gap-1.5 pt-2 border-t border-[#262930]">
        <div className="text-xs font-semibold text-white">{isVi ? 'Tài sản USDT' : 'USDT assets'}</div>
        {row(isVi ? 'Số dư khả dụng' : 'Available', user ? formatUsdt(balance) : '--')}
        {row(isVi ? 'Vốn chủ sở hữu' : 'Equity', user ? formatUsdt(equity) : '--')}
        {row(
          isVi ? 'PnL chưa thực hiện' : 'Unrealized PnL',
          <span className={totalUnrealizedPnl >= 0 ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}>
            {user ? formatUsdt(totalUnrealizedPnl, true) : '--'}
          </span>
        )}
      </div>

      {user && (
        <button
          onClick={() => depositDemo(10000)}
          className="py-2 rounded-md bg-[#232326] hover:bg-[#2b303a] text-xs font-semibold text-white cursor-pointer"
        >
          {isVi ? 'Nạp tiền demo +10,000 USDT' : 'Demo deposit +10,000 USDT'}
        </button>
      )}
    </div>
  );
};
