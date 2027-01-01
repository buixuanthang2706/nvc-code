import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import { useFundingCountdown } from '../hooks/useFundingCountdown';
import { formatCompactUsdt, formatPrice, fmtNum } from '../utils/format';
import { CandlestickChart } from './CandlestickChart';
import { ContractInfoList, MarketTradesList } from './MarketInfoPanels';
import { OrderBookPanel } from './OrderBookPanel';

type Tab = 'chart' | 'book' | 'trades' | 'info' | 'data';

/** Simple market data list (24h stats, funding, book imbalance) for the "Dữ liệu" tab. */
const MarketDataList: React.FC = () => {
  const { markets, selectedSymbol, orderBook } = useTrading();
  const { lang } = useLanguage();
  const isVi = lang === 'vi';
  const countdown = useFundingCountdown();
  const m = markets[selectedSymbol];
  const bid = orderBook.bids.reduce((s, l) => s + l.size, 0);
  const ask = orderBook.asks.reduce((s, l) => s + l.size, 0);
  const bidPct = bid + ask > 0 ? (bid / (bid + ask)) * 100 : 50;
  const rows: [string, React.ReactNode][] = [
    [isVi ? 'Giá cao nhất 24h' : '24h High', formatPrice(m.high24h, m.priceDecimals)],
    [isVi ? 'Giá thấp nhất 24h' : '24h Low', formatPrice(m.low24h, m.priceDecimals)],
    [isVi ? `Khối lượng 24h (${m.base})` : `24h Vol (${m.base})`, m.volume24hBase !== undefined ? fmtNum(m.volume24hBase, 3) : '--'],
    [isVi ? 'Khối lượng 24h (USDT)' : '24h Vol (USDT)', formatCompactUsdt(m.volume24h)],
    [isVi ? 'Giá chỉ số' : 'Index price', formatPrice(m.indexPrice, m.priceDecimals)],
    [isVi ? 'Funding / Đếm ngược' : 'Funding / Countdown', `${fmtNum(m.fundingRate * 100, 5)}% / ${countdown}`],
  ];
  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 text-[13px] tabular-nums">
      <div className="mb-4">
        <div className="text-[#848e9c] mb-1.5">{isVi ? 'Tỷ lệ lệnh mua / bán (sổ lệnh)' : 'Bid / ask ratio (book)'}</div>
        <div className="flex items-center gap-2 text-[12px]">
          <span className="text-[#0ecb81]">{fmtNum(bidPct, 2)}%</span>
          <div className="flex-1 flex gap-1 h-1.5">
            <div className="bg-[#0ecb81] rounded-sm" style={{ width: `${bidPct}%` }} />
            <div className="bg-[#f6465d] rounded-sm flex-1" />
          </div>
          <span className="text-[#f6465d]">{fmtNum(100 - bidPct, 2)}%</span>
        </div>
      </div>
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between py-2 border-b border-[#2b3139]">
          <span className="text-[#848e9c]">{k}</span>
          <span className="text-[#eaecef]">{v}</span>
        </div>
      ))}
    </div>
  );
};

/** Phone chart view: tabs (chart / order book / trades / coin info / data). */
export const MobileChartView: React.FC = () => {
  const { lang } = useLanguage();
  const isVi = lang === 'vi';
  const [tab, setTab] = useState<Tab>('chart');

  const tabs: [Tab, string][] = [
    ['chart', isVi ? 'Đồ thị' : 'Chart'],
    ['book', isVi ? 'Sổ lệnh' : 'Order Book'],
    ['trades', isVi ? 'Giao dịch' : 'Trades'],
    ['info', isVi ? 'Thông tin coin' : 'Info'],
    ['data', isVi ? 'Dữ liệu' : 'Data'],
  ];

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#181a20]">
      <div className="h-10 px-3 flex items-end gap-4 border-b border-[#2b3139] shrink-0 overflow-x-auto no-scrollbar">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`relative pb-2 text-[14px] whitespace-nowrap cursor-pointer ${
              tab === k ? 'text-[#eaecef] font-semibold' : 'text-[#848e9c]'
            }`}
          >
            {label}
            {tab === k && <span className="absolute left-1/2 -translate-x-1/2 bottom-0 w-4 h-[3px] rounded-full bg-[#f0b90b]" />}
          </button>
        ))}
      </div>

      {tab === 'chart' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <CandlestickChart mobile />
        </div>
      )}
      {tab === 'book' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <OrderBookPanel embedded />
        </div>
      )}
      {tab === 'trades' && <MarketTradesList className="flex-1 min-h-0 overflow-y-auto px-3" stickyBg="bg-[#181a20]" />}
      {tab === 'info' && <ContractInfoList className="flex-1 min-h-0 overflow-y-auto px-3 py-2" />}
      {tab === 'data' && <MarketDataList />}
    </div>
  );
};
