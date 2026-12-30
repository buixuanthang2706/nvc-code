import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import { displaySymbol, formatPrice, formatQty, formatTimeOnly } from '../utils/format';
import { CandlestickChart } from './CandlestickChart';
import { NoticeBar } from './NoticeBar';

type Tab = 'chart' | 'trades' | 'info';

/** Phone "Biểu đồ" view: notice, tabs (chart / market trades / contract info). */
export const MobileChartView: React.FC = () => {
  const { markets, selectedSymbol, recentTrades } = useTrading();
  const { lang } = useLanguage();
  const isVi = lang === 'vi';
  const [tab, setTab] = useState<Tab>('chart');
  const m = markets[selectedSymbol];
  const d = m?.priceDecimals ?? 2;
  const qd = m?.qtyDecimals ?? 4;

  const tabs: [Tab, string][] = [
    ['chart', isVi ? 'Biểu đồ' : 'Chart'],
    ['trades', isVi ? 'Giao dịch thị trường' : 'Market trades'],
    ['info', isVi ? 'Thông tin' : 'Info'],
  ];

  const infoRows: [string, string][] = m
    ? [
        [isVi ? 'Hợp đồng' : 'Contract', `${displaySymbol(m.symbol)} ${isVi ? 'vĩnh cửu' : 'perpetual'}`],
        [isVi ? 'Tài sản ký quỹ' : 'Margin asset', m.quote],
        [isVi ? 'Bước giá tối thiểu' : 'Tick size', (1 / 10 ** d).toFixed(d)],
        [isVi ? 'Bước khối lượng' : 'Qty step', `${(1 / 10 ** qd).toFixed(qd)} ${m.base}`],
        [isVi ? 'Đòn bẩy tối đa' : 'Max leverage', `${m.maxLeverage}x`],
        [isVi ? 'Phí maker / taker' : 'Maker / taker fee', '0.02% / 0.05%'],
        [isVi ? 'Chu kỳ funding' : 'Funding interval', isVi ? '8 giờ' : '8 hours'],
        [isVi ? 'Funding hiện tại' : 'Current funding', `${(m.fundingRate * 100).toFixed(4)}%`],
        [isVi ? 'Giá chỉ số' : 'Index price', formatPrice(m.indexPrice, d)],
        [isVi ? 'Nguồn dữ liệu' : 'Data source', isVi ? 'OKX (giá thật) · lệnh giả lập' : 'OKX (live) · simulated orders'],
      ]
    : [];

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0a0a0b]">
      <NoticeBar />
      <div className="h-10 px-3 flex items-end gap-5 border-b border-[#1f1f22] shrink-0">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`relative pb-2 text-[14px] cursor-pointer ${
              tab === k ? 'text-white font-semibold' : 'text-[#9a9a9f]'
            }`}
          >
            {label}
            {tab === k && (
              <span className="absolute left-1/2 -translate-x-1/2 bottom-0 w-4 h-[3px] rounded-full bg-white" />
            )}
          </button>
        ))}
      </div>

      {tab === 'chart' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <CandlestickChart mobile />
        </div>
      )}

      {tab === 'trades' && (
        <div className="flex-1 min-h-0 overflow-y-auto px-3 text-xs">
          <div className="grid grid-cols-3 py-2 text-[11px] text-[#848e9c] sticky top-0 bg-[#0a0a0b]">
            <span>{isVi ? 'Thời gian' : 'Time'}</span>
            <span className="text-center">{isVi ? 'Giá (USDT)' : 'Price (USDT)'}</span>
            <span className="text-right">
              {isVi ? 'Số lượng' : 'Qty'} ({m?.base ?? ''})
            </span>
          </div>
          {recentTrades.map((tr) => (
            <div key={tr.id} className="grid grid-cols-3 py-1 font-mono-num">
              <span className="text-[#9a9a9f]">{formatTimeOnly(tr.time)}</span>
              <span className={`text-center ${tr.side === 'buy' ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}`}>
                {formatPrice(tr.price, d)}
              </span>
              <span className="text-right text-white">{formatQty(tr.size, qd)}</span>
            </div>
          ))}
        </div>
      )}

      {tab === 'info' && (
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2 text-[13px]">
          {infoRows.map(([k, v]) => (
            <div key={k} className="flex justify-between py-2 border-b border-[#1a1a1d]">
              <span className="text-[#9a9a9f]">{k}</span>
              <span className="text-white font-mono-num">{v}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
