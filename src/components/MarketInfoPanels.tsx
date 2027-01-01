import React from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import { displaySymbol, fmtNum, formatPrice, formatQty, formatTimeOnly } from '../utils/format';

/** Contract specification rows for the selected pair. */
export const ContractInfoList: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { markets, selectedSymbol } = useTrading();
  const { lang } = useLanguage();
  const isVi = lang === 'vi';
  const m = markets[selectedSymbol];
  if (!m) return null;
  const d = m.priceDecimals;
  const qd = m.qtyDecimals;
  const rows: [string, string][] = [
    [isVi ? 'Hợp đồng' : 'Contract', `${displaySymbol(m.symbol)} ${isVi ? 'vĩnh cửu' : 'perpetual'}`],
    [isVi ? 'Tài sản ký quỹ' : 'Margin asset', m.quote],
    [isVi ? 'Bước giá tối thiểu' : 'Tick size', fmtNum(1 / 10 ** d, d)],
    [isVi ? 'Bước khối lượng' : 'Qty step', `${fmtNum(1 / 10 ** qd, qd)} ${m.base}`],
    [isVi ? 'Đòn bẩy tối đa' : 'Max leverage', `${m.maxLeverage}x`],
    [isVi ? 'Phí maker / taker' : 'Maker / taker fee', `${fmtNum(0.02, 2)}% / ${fmtNum(0.05, 2)}%`],
    [isVi ? 'Chu kỳ funding' : 'Funding interval', isVi ? '8 giờ' : '8 hours'],
    [isVi ? 'Funding hiện tại' : 'Current funding', `${fmtNum(m.fundingRate * 100, 4)}%`],
    [isVi ? 'Giá chỉ số' : 'Index price', formatPrice(m.indexPrice, d)],
    [isVi ? 'Nguồn dữ liệu' : 'Data source', isVi ? 'Binance Futures (giá thật) · lệnh giả lập' : 'Binance Futures (live) · simulated orders'],
  ];
  return (
    <div className={className}>
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between py-2 border-b border-[#2b3139]/60 text-[13px]">
          <span className="text-[#848e9c]">{k}</span>
          <span className="text-[#eaecef] tabular-nums">{v}</span>
        </div>
      ))}
    </div>
  );
};

/** Latest market trades (time / price / qty). */
export const MarketTradesList: React.FC<{ className?: string; stickyBg?: string }> = ({
  className = '',
  stickyBg = 'bg-[#0b0e11]',
}) => {
  const { markets, selectedSymbol, recentTrades } = useTrading();
  const { lang } = useLanguage();
  const isVi = lang === 'vi';
  const m = markets[selectedSymbol];
  const d = m?.priceDecimals ?? 2;
  const qd = m?.qtyDecimals ?? 4;
  return (
    <div className={`text-xs ${className}`}>
      <div className={`grid grid-cols-3 py-2 text-[11px] text-[#848e9c] sticky top-0 ${stickyBg}`}>
        <span>{isVi ? 'Thời gian' : 'Time'}</span>
        <span className="text-center">{isVi ? 'Giá (USDT)' : 'Price (USDT)'}</span>
        <span className="text-right">
          {isVi ? 'Số lượng' : 'Qty'} ({m?.base ?? ''})
        </span>
      </div>
      {recentTrades.map((tr) => (
        <div key={tr.id} className="grid grid-cols-3 py-1 tabular-nums">
          <span className="text-[#848e9c]">{formatTimeOnly(tr.time)}</span>
          <span className={`text-center ${tr.side === 'buy' ? 'text-[#0ecb81]' : 'text-[#f6465d]'}`}>
            {formatPrice(tr.price, d)}
          </span>
          <span className="text-right text-[#eaecef]">{formatQty(tr.size, qd)}</span>
        </div>
      ))}
    </div>
  );
};
