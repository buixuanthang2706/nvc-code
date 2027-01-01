import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import { fmtNum, formatUsdt, MAINT_MARGIN_RATE } from '../utils/format';

/** Small semicircle gauge, coloured by margin ratio. */
const Gauge: React.FC<{ pct: number }> = ({ pct }) => {
  const color = pct < 50 ? '#0ecb81' : pct < 80 ? '#f0b90b' : '#f6465d';
  const angle = Math.min(100, Math.max(0.5, pct)) / 100;
  // Arc from the left end (2,9) along a radius-6 circle centred at (8,9).
  const x = 8 - 6 * Math.cos(Math.PI * angle);
  const y = 9 - 6 * Math.sin(Math.PI * angle);
  return (
    <svg viewBox="0 0 16 11" className="w-4 h-3" aria-hidden="true">
      <path d="M2 9a6 6 0 0 1 12 0" fill="none" stroke="#474d57" strokeWidth="2" strokeLinecap="round" />
      <path
        d={`M2 9A6 6 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
};

/** Account margin summary (Binance formulas): ratio = maintenance margin / margin balance. */
export const AccountPanel: React.FC<{ onOpenAssets?: () => void }> = ({ onOpenAssets }) => {
  const { equity, positions, markets, depositDemo } = useTrading();
  const { user, openAuthModal } = useAuth();
  const { lang } = useLanguage();
  const isVi = lang === 'vi';

  const maintMargin = positions.reduce((s, p) => {
    const mark = markets[p.symbol]?.markPrice ?? p.entryPrice;
    return s + p.size * mark * MAINT_MARGIN_RATE;
  }, 0);
  const marginBalance = user ? equity : 0;
  const marginRatio = marginBalance > 0 ? (maintMargin / marginBalance) * 100 : 0;
  const ratioColor = marginRatio < 50 ? 'text-[#0ecb81]' : marginRatio < 80 ? 'text-[#f0b90b]' : 'text-[#f6465d]';

  const row = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between items-center text-[12px]">
      <span className="text-[#848e9c] underline decoration-dotted decoration-[#474d57] underline-offset-2">{label}</span>
      <span className="tabular-nums text-[#eaecef]">{value}</span>
    </div>
  );

  return (
    <div className="p-3.5 flex flex-col gap-2.5">
      <div className="text-[14px] font-semibold text-[#eaecef]">{isVi ? 'Tỉ số margin' : 'Margin Ratio'}</div>
      {row(
        isVi ? 'Tỉ số margin' : 'Margin Ratio',
        <span className={`flex items-center gap-1.5 ${ratioColor}`}>
          <Gauge pct={marginRatio} />
          {fmtNum(marginRatio, 2)}%
        </span>
      )}
      {row(isVi ? 'Margin duy trì' : 'Maintenance Margin', `${formatUsdt(user ? maintMargin : 0)} USDT`)}
      {row(isVi ? 'Số dư margin' : 'Margin Balance', `${formatUsdt(marginBalance)} USDT`)}
      <button
        className="h-8 rounded-md bg-[#2b3139] hover:bg-[#474d57] text-[12px] font-medium text-[#eaecef] cursor-default"
        title={isVi ? 'Chế độ tài sản (giả lập chỉ hỗ trợ USDT)' : 'Asset mode (simulator supports USDT only)'}
      >
        {isVi ? 'Chế độ một tài sản' : 'Single-Asset Mode'}
      </button>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          onClick={() => (user ? depositDemo(10000) : openAuthModal('login'))}
          className="h-7 rounded-md bg-[#2b3139] hover:bg-[#474d57] text-[12px] text-[#eaecef] cursor-pointer"
        >
          {isVi ? 'Nạp demo' : 'Demo deposit'}
        </button>
        <button
          onClick={onOpenAssets}
          className="h-7 rounded-md bg-[#2b3139] hover:bg-[#474d57] text-[12px] text-[#eaecef] cursor-pointer"
        >
          {isVi ? 'Tài sản' : 'Assets'}
        </button>
      </div>
    </div>
  );
};
