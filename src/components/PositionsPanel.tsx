import React, { useState } from 'react';
import { ArrowDownUp, ArrowLeftRight, ChevronRight, Share2, FileText, SlidersHorizontal, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import type { Position } from '../types/trading';
import {
  calcUnrealizedPnl,
  formatDateTime,
  formatPrice,
  formatQty,
  formatUsdt,
  displaySymbol,
  MAINT_MARGIN_RATE, fmtNum } from '../utils/format';

interface PositionsPanelProps {
  onOpenHistoryPage: () => void;
}

/** Solid document with a clock badge (order history). */
const HistoryDocIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {/* Rounded square outline; the clock overlaps its bottom-right corner */}
    <path d="M11 20.5H6A2.5 2.5 0 0 1 3.5 18V6A2.5 2.5 0 0 1 6 3.5h12A2.5 2.5 0 0 1 20.5 6v5" />
    <circle cx="17" cy="17" r="4.6" fill="var(--icon-cut, #181a20)" />
    <path d="M17 14.9v2.3l1.5 1" />
  </svg>
);

/** Empty-state illustration used on mobile. */
const MobileEmpty: React.FC<{ text: string }> = ({ text }) => (
  <div className="py-10 flex flex-col items-center gap-3">
    <div className="relative w-14 h-12">
      <div className="absolute inset-x-1 top-0 bottom-3 rounded-md bg-[#3a3d44] flex items-start justify-center pt-2">
        <FileText className="w-6 h-6 text-[#1f2126]" />
      </div>
      <div className="absolute inset-x-0 bottom-0 h-6 rounded-b-md bg-[#2b2e34] [clip-path:polygon(0_0,100%_0,90%_100%,10%_100%)]" />
    </div>
    <span className="text-xs text-[#5e6673]">{text}</span>
  </div>
);

export const PositionsPanel: React.FC<PositionsPanelProps> = ({
  onOpenHistoryPage,
}) => {
  type Tab = 'assets' | 'positions' | 'bots' | 'copy' | 'orders' | 'orderHist' | 'posHist' | 'fills' | 'txns';
  const [tab, setTab] = useState<Tab>('positions');
  const [onlyCurrent, setOnlyCurrent] = useState(false);
  /** Mobile card sort: newest first, or by unrealized PnL (high → low). */
  const [sortByPnl, setSortByPnl] = useState(false);
  /** Mobile card: show Size in USDT or in the base coin. */
  const [sizeInCoin, setSizeInCoin] = useState(false);
  const [levEdit, setLevEdit] = useState<{ id: string; value: number; max: number } | null>(null);
  const {
    markets,
    positions,
    openOrders,
    positionHistory,
    closePosition,
    closeAllPositions,
    reversePosition,
    updatePositionLeverage,
    liquidationPrices,
    setSelectedSymbol,
    updateTpSl,
    cancelOrder,
    orderHistory,
    transactions,
    selectedSymbol,
    balance,
    equity,
    totalUnrealizedPnl,
    totalMarginUsed,
  } = useTrading();
  const { lang } = useLanguage();
  const isVi = lang === 'vi';
  const pick = <T extends { symbol: string; side: string }>(arr: T[]) =>
    arr.filter(
      (x) =>
        (!onlyCurrent || x.symbol === selectedSymbol) &&
        true
    );
  const posPnl = (p: Position) =>
    calcUnrealizedPnl(p.side, p.entryPrice, markets[p.symbol]?.markPrice ?? p.entryPrice, p.size);
  const shownPositions = [...pick(positions)].sort((a, b) =>
    sortByPnl ? posPnl(b) - posPnl(a) : b.openedAt - a.openedAt
  );
  const crossPositions = positions.filter((p) => p.marginMode === 'cross');
  const crossMaint = crossPositions.reduce(
    (sum, p) => sum + p.size * (markets[p.symbol]?.markPrice ?? p.entryPrice) * MAINT_MARGIN_RATE,
    0
  );
  const crossBalance =
    balance + crossPositions.reduce((sum, p) => sum + p.margin + posPnl(p), 0);
  /** Binance cross margin ratio = maintenance margin / cross margin balance. */
  const crossMarginRatio = crossBalance > 0 ? (crossMaint / crossBalance) * 100 : 100;
  const shownOrders = pick(openOrders);
  const shownOrderHist = pick(orderHistory).slice(0, 30);
  const shownFills = pick(orderHistory.filter((o) => o.status === 'Filled')).slice(0, 30);
  const shownPosHist = [...pick(positionHistory)].sort((a, b) => b.closedAt - a.closedAt).slice(0, 30);
  const shownTxns = transactions
    .filter((x) => !onlyCurrent || !x.symbol || x.symbol === selectedSymbol)
    .slice(0, 50);
  /** Symbols entered by hand may not be in the live market list. */
  const dec = (symbol: string) => markets[symbol]?.priceDecimals ?? 4;
  const qdec = (symbol: string) => markets[symbol]?.qtyDecimals ?? 4;

  const txnLabels: Record<string, string> = isVi
    ? {
        Deposit: 'Nạp tiền demo',
        'Open Margin': 'Ký quỹ mở vị thế',
        'Close PnL': 'Lãi/Lỗ đóng vị thế',
        Fee: 'Phí giao dịch',
        Liquidation: 'Thanh lý',
      }
    : {};

  const [editingPos, setEditingPos] = useState<Position | null>(null);
  const [tpVal, setTpVal] = useState('');
  const [slVal, setSlVal] = useState('');
  const { t } = useLanguage();

  const openEditTpSl = (pos: Position) => {
    setEditingPos(pos);
    setTpVal(pos.takeProfit ? String(pos.takeProfit) : '');
    setSlVal(pos.stopLoss ? String(pos.stopLoss) : '');
  };

  const saveTpSl = () => {
    if (!editingPos) return;
    const tp = tpVal.trim() ? parseFloat(tpVal) : undefined;
    const sl = slVal.trim() ? parseFloat(slVal) : undefined;
    updateTpSl(editingPos.id, tp, sl);
    setEditingPos(null);
  };

  return (
    <div className="bg-[#181a20] lg:bg-[#181a20] border-t border-[#2b3139] flex flex-col">
      {/* Tabs Header */}
      <div className="px-4 lg:px-3 lg:border-b border-[#2b3139] flex items-center justify-between gap-3 h-11 lg:h-12">
        {/* Mobile tabs: Positions / Open Orders / Bots (history via the icon on the right) */}
        <div className="lg:hidden flex-1 min-w-0 h-full flex items-center gap-5">
          {(
            [
              ['positions', isVi ? `Vị thế (${positions.length})` : `Positions (${positions.length})`],
              ['orders', isVi ? `Lệnh chờ (${openOrders.length})` : `Open Orders (${openOrders.length})`],
              ['bots', 'Bots'],
            ] as [Tab, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`relative h-full flex items-center text-[14px] whitespace-nowrap cursor-pointer ${
                tab === k ? 'text-[#eaecef] font-medium' : 'text-[#848e9c]'
              }`}
            >
              {label}
              {tab === k && <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#f0b90b]" />}
            </button>
          ))}
        </div>

        {/* Desktop tabs (pill style) */}
        <div className="hidden lg:flex items-center gap-1 overflow-x-auto h-full no-scrollbar">
          {(
            [
              ['positions', isVi ? `Vị thế (${positions.length})` : `Positions (${positions.length})`],
              ['orders', isVi ? `Giao dịch đang chờ khớp lệnh (${openOrders.length})` : `Open Orders (${openOrders.length})`],
              ['orderHist', isVi ? 'Lịch sử lệnh' : 'Order History'],
              ['fills', isVi ? 'Lịch sử giao dịch' : 'Trade History'],
              ['txns', isVi ? 'Lịch sử thay đổi số dư' : 'Transaction History'],
              ['posHist', isVi ? 'Lịch sử vị thế' : 'Position History'],
              ['bots', 'Bot'],
              ['assets', isVi ? 'Tài sản' : 'Assets'],
            ] as [Tab, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`px-2.5 py-1 rounded-md text-[13px] whitespace-nowrap transition-colors cursor-pointer ${
                tab === k ? 'bg-[#2b3139] text-[#eaecef] font-semibold' : 'text-[#848e9c] hover:text-[#eaecef]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <label className="hidden lg:flex items-center gap-1.5 text-xs text-[#eaecef] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyCurrent}
              onChange={(e) => setOnlyCurrent(e.target.checked)}
              className="accent-[#0ecb81] cursor-pointer"
            />
            {isVi ? 'Hiển thị hiện tại' : 'Current pair only'}
          </label>
          <button
            onClick={onOpenHistoryPage}
            title={t('viewHistoryPage')}
            className="text-[#848e9c] hover:text-white cursor-pointer"
          >
            <SlidersHorizontal className="hidden lg:block w-4 h-4" />
            <HistoryDocIcon className="lg:hidden w-5 h-5 text-[#eaecef] history-doc-icon" />
          </button>
        </div>
      </div>

      {/* Mobile toolbar */}
      {tab !== 'assets' && tab !== 'bots' && tab !== 'copy' && (
        <div className="lg:hidden px-4 pt-1 pb-3 flex items-center justify-between border-b border-[#2b3139]">
          <label className="flex items-center gap-2 text-[13px] text-[#eaecef] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyCurrent}
              onChange={(e) => setOnlyCurrent(e.target.checked)}
              className="w-4 h-4 accent-[#f0b90b] cursor-pointer"
            />
            {isVi ? 'Ẩn các cặp khác' : 'Hide Other Symbols'}
          </label>
          <div className="flex items-center gap-4">
            {tab === 'positions' && (
              <button
                onClick={closeAllPositions}
                disabled={positions.length === 0}
                className="h-7 px-3 rounded-md border border-[#474d57] text-[13px] text-[#eaecef] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
              >
                {isVi ? 'Đóng tất cả' : 'Close All'}
              </button>
            )}
            <button
              onClick={() => setSortByPnl((v) => !v)}
              title={sortByPnl ? (isVi ? 'Đang xếp theo PNL' : 'Sorted by PNL') : isVi ? 'Đang xếp theo thời gian' : 'Sorted by time'}
              className={`cursor-pointer ${sortByPnl ? 'text-[#f0b90b]' : 'text-[#eaecef]'}`}
            >
              <ArrowDownUp className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>
      )}

      {/* Tab Content */}
      <div className="overflow-x-auto min-h-[220px]">
        {tab === 'positions' && (
          <>
            {/* Position cards (Binance-style figures), mobile */}
            <div className="lg:hidden flex flex-col">
              {shownPositions.length === 0 ? (
                <div className="col-span-full">
                  <MobileEmpty text={isVi ? 'Không có dữ liệu' : 'No data'} />
                </div>
              ) : (
                shownPositions.map((pos) => {
                  const m = markets[pos.symbol];
                  const decimals = m?.priceDecimals ?? 2;
                  const markPx = m?.markPrice ?? pos.entryPrice;
                  const pnl = posPnl(pos);
                  const notional = pos.size * markPx;
                  // Binance: cross margin = Q·mark / leverage; isolated = the position's own margin.
                  const margin = pos.marginMode === 'cross' ? notional / pos.leverage : pos.margin;
                  const roi = margin > 0 ? (pnl / margin) * 100 : 0;
                  const marginRatio =
                    pos.marginMode === 'cross'
                      ? crossMarginRatio
                      : pos.margin + pnl > 0
                      ? ((notional * MAINT_MARGIN_RATE) / (pos.margin + pnl)) * 100
                      : 100;
                  const liq = liquidationPrices[pos.id] ?? pos.liquidationPrice;
                  const realized = pos.realizedPnl ?? 0;
                  const up = pnl >= 0;
                  const pnlCls = up ? 'text-[#0ecb81]' : 'text-[#f6465d]';
                  // ADL ranking (Binance): profit → PnL% × effective leverage; loss → PnL% ÷ effective leverage.
                  // Effective leverage = notional / (margin + unrealized PnL). Lights 1–5 by ranking score.
                  const effLev = pos.margin + pnl > 0 ? notional / (pos.margin + pnl) : pos.leverage;
                  const pnlRatio = pos.margin > 0 ? pnl / pos.margin : 0;
                  const adlScore = pnlRatio > 0 ? pnlRatio * effLev : pnlRatio / Math.max(effLev, 1);
                  const adl = adlScore <= 0 ? 1 : adlScore < 0.5 ? 2 : adlScore < 1.5 ? 3 : adlScore < 4 ? 4 : 5;
                  const label = 'text-[12px] text-[#848e9c] whitespace-nowrap leading-[18px]';
                  const val = 'text-[14px] text-[#eaecef] tabular-nums leading-[20px]';
                  return (
                    <div key={pos.id} className="px-4 pt-4 pb-4 border-b border-[#2b3139]">
                      {/* Header */}
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-4 h-4 rounded-[3px] flex items-center justify-center text-[10px] font-semibold text-white ${
                            pos.side === 'long' ? 'bg-[#0ecb81]' : 'bg-[#f6465d]'
                          }`}
                        >
                          {pos.side === 'long' ? 'L' : 'S'}
                        </span>
                        <button
                          onClick={() => setSelectedSymbol(pos.symbol)}
                          className="text-[16px] font-semibold text-[#eaecef] cursor-pointer"
                        >
                          {displaySymbol(pos.symbol)}
                        </button>
                        <span className="px-1.5 rounded-[3px] bg-[#2b3139] text-[11px] leading-[17px] text-[#eaecef]">
                          {isVi ? 'Vĩnh cửu' : 'Perp'}
                        </span>
                        <span className="px-1.5 rounded-[3px] bg-[#2b3139] text-[11px] leading-[17px] text-[#eaecef]">
                          {pos.marginMode === 'cross' ? 'Cross' : 'Isolated'} {pos.leverage}X
                        </span>
                        <span
                          className="ml-1 flex items-end gap-[2px] h-3"
                          title={isVi ? `Thứ tự giảm vị thế tự động (ADL): ${adl}/5` : `Auto-deleverage (ADL): ${adl}/5`}
                        >
                          {[1, 2, 3, 4, 5].map((i) => {
                            const lit = i <= adl ? 'bg-[#0ecb81]' : 'bg-[#474d57]';
                            return (
                              <span key={i} className="flex flex-col items-center justify-between h-full w-[2px]">
                                <span className={`w-[2px] h-[8px] rounded-[1px] ${lit}`} />
                                <span className={`w-[2px] h-[2px] rounded-full ${lit}`} />
                              </span>
                            );
                          })}
                        </span>
                      </div>

                      {/* PNL / ROI */}
                      <div className="flex justify-between items-end mt-3">
                        <div>
                          <div className={`${label} flex items-center gap-1`}>
                            PNL (USDT)
                            <Share2 className="w-3 h-3 text-[#848e9c]" />
                          </div>
                          <div className={`text-[22px] leading-[30px] font-medium tabular-nums ${pnlCls}`}>
                            {formatUsdt(pnl, true)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className={label}>ROI</div>
                          <div className={`text-[22px] leading-[30px] font-medium tabular-nums ${pnlCls}`}>
                            {roi > 0 ? '+' : ''}
                            {fmtNum(roi, 2)}%
                          </div>
                        </div>
                      </div>

                      {/* Figures */}
                      <div className="grid grid-cols-3 gap-y-3 mt-3">
                        <div>
                          <button
                            onClick={() => setSizeInCoin((v) => !v)}
                            className={`${label} flex items-center gap-1 cursor-pointer`}
                          >
                            {isVi ? 'Kích thước' : 'Size'} ({sizeInCoin ? m?.base ?? '' : 'USDT'})
                            <ArrowLeftRight className="w-3 h-3" />
                          </button>
                          <div className={val}>
                            {sizeInCoin ? formatQty(pos.size, m?.qtyDecimals ?? 3) : formatUsdt(notional)}
                          </div>
                        </div>
                        <div>
                          <div className={label}>{isVi ? 'Ký quỹ' : 'Margin'} (USDT)</div>
                          <div className={val}>{formatUsdt(margin)}</div>
                        </div>
                        <div className="text-right">
                          <div className={label}>{isVi ? 'Tỷ lệ ký quỹ' : 'Margin Ratio'}</div>
                          <div className={`${val} ${marginRatio >= 80 ? '!text-[#f6465d]' : marginRatio >= 50 ? '!text-[#f0b90b]' : '!text-[#0ecb81]'}`}>
                            {fmtNum(marginRatio, 2)}%
                          </div>
                        </div>
                        <div>
                          <div className={label}>{isVi ? 'Giá vào lệnh (USDT)' : 'Entry Price (USDT)'}</div>
                          <div className={val}>{formatPrice(pos.entryPrice, decimals)}</div>
                        </div>
                        <div>
                          <div className={label}>{isVi ? 'Giá đánh dấu (USDT)' : 'Mark Price (USDT)'}</div>
                          <div className={val}>{formatPrice(markPx, decimals)}</div>
                        </div>
                        <div className="text-right">
                          <div className={label}>{isVi ? 'Giá thanh lý (USDT)' : 'Liq.Price (USDT)'}</div>
                          <div className={val}>{liq > 0 ? formatPrice(liq, decimals) : '--'}</div>
                        </div>
                      </div>

                      {/* Realized PNL */}
                      <button
                        onClick={onOpenHistoryPage}
                        className="w-full mt-4 px-3 h-10 rounded-md border border-[#2b3139] flex items-center justify-between cursor-pointer"
                      >
                        <span className="text-[12px] text-[#848e9c]">
                          {isVi ? 'PNL đã ghi nhận' : 'Realized PNL'} (USDT)
                        </span>
                        <span className="flex items-center gap-1">
                          <span className={`text-[14px] tabular-nums ${realized >= 0 ? 'text-[#0ecb81]' : 'text-[#f6465d]'}`}>
                            {formatUsdt(realized, true)}
                          </span>
                          <ChevronRight className="w-4 h-4 text-[#eaecef]" />
                        </span>
                      </button>

                      {/* Actions */}
                      <div className="grid grid-cols-3 gap-2 mt-3">
                        {(
                          [
                            [
                              isVi ? 'Đòn bẩy' : 'Leverage',
                              () => setLevEdit({ id: pos.id, value: pos.leverage, max: m?.maxLeverage ?? 125 }),
                            ],
                            ['TP/SL', () => openEditTpSl(pos)],
                            [isVi ? 'Đóng' : 'Close', () => closePosition(pos.id, 100)],
                          ] as [string, () => void][]
                        ).map(([txt, fn]) => (
                          <button
                            key={txt}
                            onClick={fn}
                            className="h-9 rounded-md bg-[#2b3139] active:bg-[#474d57] text-[#eaecef] text-[12px] font-normal cursor-pointer"
                          >
                            {txt}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop positions table (Binance columns) */}
            <table className="hidden lg:table w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className="text-[#848e9c] text-[12px]">
                  <th className="py-2 pl-4 pr-3 font-normal">{isVi ? 'Hợp đồng' : 'Symbol'}</th>
                  <th className="py-2 px-3 font-normal">{isVi ? 'Kích thước' : 'Size'}</th>
                  <th className="py-2 px-3 font-normal">{isVi ? 'Giá vào lệnh' : 'Entry Price'}</th>
                  <th className="py-2 px-3 font-normal">{isVi ? 'Giá đánh dấu' : 'Mark Price'}</th>
                  <th className="py-2 px-3 font-normal">{isVi ? 'Giá thanh lý' : 'Liq. Price'}</th>
                  <th className="py-2 px-3 font-normal">{isVi ? 'Tỉ số margin' : 'Margin Ratio'}</th>
                  <th className="py-2 px-3 font-normal">Margin</th>
                  <th className="py-2 px-3 font-normal">PNL (ROI %)</th>
                  <th className="py-2 px-3 font-normal">
                    <button
                      onClick={closeAllPositions}
                      disabled={positions.length === 0}
                      className="text-[#f0b90b] hover:underline disabled:text-[#848e9c] disabled:no-underline cursor-pointer disabled:cursor-default"
                    >
                      {isVi ? 'Đóng tất cả vị thế' : 'Close All Positions'}
                    </button>
                  </th>
                  <th className="py-2 px-3 pr-4 font-normal">{isVi ? 'TP/SL cho vị thế' : 'TP/SL for position'}</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {shownPositions.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-14 text-center text-[#848e9c]">
                      {isVi ? 'Bạn không có vị thế nào.' : 'You have no position.'}
                    </td>
                  </tr>
                ) : (
                  shownPositions.map((pos) => {
                    const m = markets[pos.symbol];
                    const decimals = m?.priceDecimals ?? 2;
                    const qd = m?.qtyDecimals ?? 4;
                    const markPx = m?.markPrice ?? pos.entryPrice;
                    const pnl = posPnl(pos);
                    const notional = pos.size * markPx;
                    const margin = pos.marginMode === 'cross' ? notional / pos.leverage : pos.margin;
                    const roi = margin > 0 ? (pnl / margin) * 100 : 0;
                    const mr =
                      pos.marginMode === 'cross'
                        ? crossMarginRatio
                        : pos.margin + pnl > 0
                        ? ((notional * MAINT_MARGIN_RATE) / (pos.margin + pnl)) * 100
                        : 100;
                    const liq = liquidationPrices[pos.id] ?? pos.liquidationPrice;
                    const sideCls = pos.side === 'long' ? 'text-[#0ecb81]' : 'text-[#f6465d]';
                    const pnlCls = pnl >= 0 ? 'text-[#0ecb81]' : 'text-[#f6465d]';
                    return (
                      <tr key={pos.id} className="hover:bg-[#1e2329] border-t border-[#2b3139]/60">
                        <td className="py-2.5 pl-4 pr-3">
                          <div className="flex items-center gap-2">
                            <span className={`w-1 h-8 rounded-sm ${pos.side === 'long' ? 'bg-[#0ecb81]' : 'bg-[#f6465d]'}`} />
                            <div>
                              <button
                                onClick={() => setSelectedSymbol(pos.symbol)}
                                className="text-[#eaecef] font-semibold cursor-pointer hover:underline"
                              >
                                {displaySymbol(pos.symbol)}
                              </button>
                              <div className="text-[11px] text-[#848e9c]">
                                {isVi ? 'Vĩnh cửu' : 'Perp'}{' '}
                                <span className="text-[#f0b90b]">
                                  {pos.marginMode === 'cross' ? 'Cross' : 'Isolated'} {pos.leverage}x
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className={`py-2.5 px-3 ${sideCls}`}>
                          {pos.side === 'short' ? '-' : ''}
                          {formatQty(pos.size, qd)} {m?.base ?? ''}
                        </td>
                        <td className="py-2.5 px-3 text-[#eaecef]">{formatPrice(pos.entryPrice, decimals)}</td>
                        <td className="py-2.5 px-3 text-[#eaecef]">{formatPrice(markPx, decimals)}</td>
                        <td className="py-2.5 px-3 text-[#f0b90b]">{liq > 0 ? formatPrice(liq, decimals) : '--'}</td>
                        <td className={`py-2.5 px-3 ${mr >= 80 ? 'text-[#f6465d]' : mr >= 50 ? 'text-[#f0b90b]' : 'text-[#0ecb81]'}`}>
                          {fmtNum(mr, 2)}%
                        </td>
                        <td className="py-2.5 px-3 text-[#eaecef]">
                          {formatUsdt(margin)} USDT
                          <div className="text-[11px] text-[#848e9c]">({pos.marginMode === 'cross' ? 'Cross' : 'Isolated'})</div>
                        </td>
                        <td className={`py-2.5 px-3 ${pnlCls}`}>
                          {formatUsdt(pnl, true)} USDT
                          <div className="text-[11px]">({roi > 0 ? '+' : ''}{fmtNum(roi, 2)}%)</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => closePosition(pos.id, 100)}
                              className="px-2 py-1 rounded bg-[#2b3139] hover:bg-[#474d57] text-[#eaecef] cursor-pointer"
                            >
                              {isVi ? 'Thị trường' : 'Market'}
                            </button>
                            <button
                              onClick={() => closePosition(pos.id, 50)}
                              className="px-2 py-1 rounded bg-[#2b3139] hover:bg-[#474d57] text-[#eaecef] cursor-pointer"
                            >
                              50%
                            </button>
                            <button
                              onClick={() => reversePosition(pos.id)}
                              className="px-2 py-1 rounded bg-[#2b3139] hover:bg-[#474d57] text-[#eaecef] cursor-pointer"
                            >
                              {isVi ? 'Đảo chiều' : 'Reverse'}
                            </button>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 pr-4">
                          <button
                            onClick={() => openEditTpSl(pos)}
                            className="text-[#eaecef] hover:text-[#f0b90b] cursor-pointer"
                          >
                            <span className="text-[#0ecb81]">{pos.takeProfit ? formatPrice(pos.takeProfit, decimals) : '--'}</span>
                            {' / '}
                            <span className="text-[#f6465d]">{pos.stopLoss ? formatPrice(pos.stopLoss, decimals) : '--'}</span>
                            <span className="ml-1 text-[#848e9c]">✎</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </>
        )}

        {tab === 'orders' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="text-[#848e9c] border-b border-[#2b3139]/80 text-[11px]">
                <th className="py-2.5 px-4 font-medium">{t('colTime')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colContract')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colSide')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colOrderPrice')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colSize')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colLockedMargin')}</th>
                <th className="py-2.5 px-3 font-medium">TP / SL</th>
                <th className="py-2.5 px-4 font-medium text-right">{t('colAction')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2b3139]/50 font-mono-num">
              {shownOrders.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-12 text-center text-[#848e9c] font-sans"
                  >
                    <span className="hidden lg:inline">{t('emptyOrders')}</span>
                    <span className="lg:hidden">
                      <MobileEmpty text={isVi ? 'Không có dữ liệu' : 'No data'} />
                    </span>
                  </td>
                </tr>
              ) : (
                shownOrders.map((ord) => {
                  const m = markets[ord.symbol];
                  return (
                    <tr key={ord.id} className="hover:bg-[#1e2329]/70">
                      <td className="py-2.5 px-4 text-[#848e9c]">
                        {formatDateTime(ord.createdAt)}
                      </td>
                      <td className="py-2.5 px-3 font-sans font-semibold text-white">
                        {ord.symbol}
                      </td>
                      <td className="py-2.5 px-3 font-sans">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[11px] font-medium ${
                            ord.side === 'long'
                              ? 'bg-[#0ecb81]/15 text-[#0ecb81]'
                              : 'bg-[#f6465d]/15 text-[#f6465d]'
                          }`}
                        >
                          {ord.side === 'long' ? 'Mở Long' : 'Mở Short'}{' '}
                          {ord.leverage}x
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-white">
                        {ord.triggerPrice !== undefined ? (
                          <>
                            <div className="text-[#f0b90b]">
                              {isVi ? 'Kích hoạt' : 'Trigger'} {ord.triggerDir === 'up' ? '≥' : '≤'}{' '}
                              {formatPrice(ord.triggerPrice, m?.priceDecimals ?? 2)}
                            </div>
                            <div className="text-[11px] text-[#848e9c]">
                              {ord.orderType === 'market'
                                ? isVi
                                  ? 'Giá thị trường'
                                  : 'Market'
                                : formatPrice(ord.price, m?.priceDecimals ?? 2)}
                            </div>
                          </>
                        ) : (
                          formatPrice(ord.price, m?.priceDecimals ?? 2)
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-white">
                        {formatQty(ord.size, m?.qtyDecimals ?? 4)} {m?.base ?? ''}
                      </td>
                      <td className="py-2.5 px-3 text-white">
                        {formatUsdt(ord.marginRequired)} USDT
                      </td>
                      <td className="py-2.5 px-3 text-[#848e9c]">
                        {ord.takeProfit
                          ? formatPrice(ord.takeProfit, m.priceDecimals)
                          : '--'}{' '}
                        /{' '}
                        {ord.stopLoss
                          ? formatPrice(ord.stopLoss, m.priceDecimals)
                          : '--'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-sans">
                        <button
                          onClick={() => cancelOrder(ord.id)}
                          className="px-2.5 py-1 rounded bg-[#2b3139] hover:bg-[#f6465d]/20 hover:text-[#f6465d] text-[#eaecef] text-[11px] cursor-pointer"
                        >
                          {t('cancelOrder')}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}

        {tab === 'orderHist' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="text-[#848e9c] border-b border-[#2b3139]/80 text-[11px]">
                <th className="py-2.5 px-4 font-medium">{t('colTime')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colContract')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colTypeAction')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colOrderFillPrice')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colSize')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colFee')}</th>
                <th className="py-2.5 px-4 font-medium text-right">{t('colStatus')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2b3139]/50 font-mono-num">
              {shownOrderHist.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#848e9c] font-sans">{t('noOrdHistory')}</td>
                </tr>
              ) : (
                shownOrderHist.map((o) => (
                  <tr key={o.id} className="hover:bg-[#1e2329]/70">
                    <td className="py-2.5 px-4 text-[#848e9c]">{formatDateTime(o.createdAt)}</td>
                    <td className="py-2.5 px-3 font-sans font-semibold text-white">{displaySymbol(o.symbol)}</td>
                    <td className="py-2.5 px-3 font-sans">
                      <span className={o.action.includes('Long') ? 'text-[#0ecb81]' : 'text-[#f6465d]'}>{o.action}</span>
                      <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-[#2b3139] text-[#848e9c] uppercase">
                        {o.orderType} {o.leverage}x
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-white">
                      {formatPrice(o.price, dec(o.symbol))}
                      {o.avgFillPrice > 0 && <span className="text-[#848e9c]"> / {formatPrice(o.avgFillPrice, dec(o.symbol))}</span>}
                    </td>
                    <td className="py-2.5 px-3 text-white">{formatQty(o.size, qdec(o.symbol))}</td>
                    <td className="py-2.5 px-3 text-[#848e9c]">{formatUsdt(o.fee)}</td>
                    <td className="py-2.5 px-4 text-right font-sans">
                      <span className={o.status === 'Filled' ? 'text-[#0ecb81]' : 'text-[#848e9c]'}>
                        {o.status === 'Filled' ? t('statusFilled') : t('statusCancelled')}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {tab === 'posHist' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="text-[#848e9c] border-b border-[#2b3139]/80 text-[11px]">
                <th className="py-2.5 px-4 font-medium">{t('colCloseTime')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colContract')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colSide')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colEntryShort')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colCloseShort')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colReason')}</th>
                <th className="py-2.5 px-4 font-medium text-right">{t('colRealizedPnl')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2b3139]/50 font-mono-num">
              {shownPosHist.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#848e9c] font-sans">{t('noPosHistory')}</td>
                </tr>
              ) : (
                shownPosHist.map((ph) => {
                  const win = ph.realizedPnl >= 0;
                  return (
                    <tr key={ph.id} className="hover:bg-[#1e2329]/70">
                      <td className="py-2.5 px-4 text-[#848e9c]">{formatDateTime(ph.closedAt)}</td>
                      <td className="py-2.5 px-3 font-sans font-semibold text-white whitespace-nowrap">
                        {displaySymbol(ph.symbol)}
                      {ph.source === 'manual' && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-medium border bg-sky-500/10 text-sky-400 border-sky-500/30">{isVi ? 'Thủ công' : 'Manual'}</span>
                      )}
                      {ph.source === 'sample' && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-medium border bg-[#2b3139] text-[#848e9c] border-[#2b303a]">{isVi ? 'Mẫu' : 'Sample'}</span>
                      )}
                      {ph.editedAt && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-medium border bg-amber-400/10 text-amber-400 border-amber-400/30">{isVi ? 'Đã sửa' : 'Edited'}</span>
                      )}
                      </td>
                      <td className="py-2.5 px-3 font-sans">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[11px] ${
                            ph.side === 'long' ? 'bg-[#0ecb81]/15 text-[#0ecb81]' : 'bg-[#f6465d]/15 text-[#f6465d]'
                          }`}
                        >
                          {ph.side === 'long' ? 'Long' : 'Short'} {ph.leverage}x
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-white">{formatPrice(ph.entryPrice, dec(ph.symbol))}</td>
                      <td className="py-2.5 px-3 text-white">{formatPrice(ph.closePrice, dec(ph.symbol))}</td>
                      <td className="py-2.5 px-3 font-sans text-[#848e9c]">{ph.closeReason}</td>
                      <td className={`py-2.5 px-4 text-right font-semibold ${win ? 'text-[#0ecb81]' : 'text-[#f6465d]'}`}>
                        {formatUsdt(ph.realizedPnl, true)} USDT ({ph.roePercent >= 0 ? '+' : ''}
                        {fmtNum(ph.roePercent, 2)}%)
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
        {(tab === 'bots' || tab === 'copy') && (
          <div className="py-4">
            <MobileEmpty
              text={
                tab === 'bots'
                  ? isVi
                    ? 'Chưa có bot nào · chưa hỗ trợ trong bản giả lập'
                    : 'No bots · not available in the simulator'
                  : isVi
                  ? 'Chưa sao chép giao dịch · chưa hỗ trợ trong bản giả lập'
                  : 'No copy trades · not available in the simulator'
              }
            />
          </div>
        )}

        {tab === 'assets' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="text-[#848e9c] border-b border-[#2b3139]/80 text-[11px]">
                <th className="py-2.5 px-4 font-medium">{isVi ? 'Tài sản' : 'Asset'}</th>
                <th className="py-2.5 px-3 font-medium">{isVi ? 'Số dư ví' : 'Wallet balance'}</th>
                <th className="py-2.5 px-3 font-medium">{isVi ? 'Lãi/Lỗ chưa ghi nhận' : 'Unrealized PnL'}</th>
                <th className="py-2.5 px-3 font-medium">{isVi ? 'Vốn chủ sở hữu' : 'Equity'}</th>
                <th className="py-2.5 px-3 font-medium">{isVi ? 'Ký quỹ đang dùng' : 'Margin in use'}</th>
                <th className="py-2.5 px-4 font-medium text-right">{isVi ? 'Khả dụng' : 'Available'}</th>
              </tr>
            </thead>
            <tbody className="font-mono-num">
              <tr className="hover:bg-[#1e2329]/70">
                <td className="py-3 px-4 font-sans font-semibold text-white">
                  USDT <span className="ml-1 text-[10px] font-medium text-amber-400/90">({isVi ? 'giả lập' : 'simulated'})</span>
                </td>
                <td className="py-3 px-3 text-white">{formatUsdt(balance)}</td>
                <td className={`py-3 px-3 ${totalUnrealizedPnl >= 0 ? 'text-[#0ecb81]' : 'text-[#f6465d]'}`}>
                  {formatUsdt(totalUnrealizedPnl, true)}
                </td>
                <td className="py-3 px-3 text-white">{formatUsdt(equity)}</td>
                <td className="py-3 px-3 text-white">{formatUsdt(totalMarginUsed)}</td>
                <td className="py-3 px-4 text-right text-white">{formatUsdt(Math.max(0, balance - totalMarginUsed))}</td>
              </tr>
            </tbody>
          </table>
        )}

        {tab === 'fills' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="text-[#848e9c] border-b border-[#2b3139]/80 text-[11px]">
                <th className="py-2.5 px-4 font-medium">{t('colTime')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colContract')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colSide')}</th>
                <th className="py-2.5 px-3 font-medium">{isVi ? 'Giá khớp' : 'Fill price'}</th>
                <th className="py-2.5 px-3 font-medium">{t('colSize')}</th>
                <th className={`py-2.5 px-3 font-medium`}>{isVi ? 'Giá trị (USDT)' : 'Value (USDT)'}</th>
                <th className="py-2.5 px-4 font-medium text-right">{t('colFee')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2b3139]/50 font-mono-num">
              {shownFills.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#848e9c] font-sans">
                    {isVi ? 'Chưa có lệnh khớp' : 'No fills yet'}
                  </td>
                </tr>
              ) : (
                shownFills.map((o) => (
                  <tr key={o.id} className="hover:bg-[#1e2329]/70">
                    <td className="py-2.5 px-4 text-[#848e9c]">{formatDateTime(o.createdAt)}</td>
                    <td className="py-2.5 px-3 font-sans font-semibold text-white">{displaySymbol(o.symbol)}</td>
                    <td className={`py-2.5 px-3 font-sans ${o.action.includes('Long') ? 'text-[#0ecb81]' : 'text-[#f6465d]'}`}>
                      {o.action}
                    </td>
                    <td className="py-2.5 px-3 text-white">{formatPrice(o.avgFillPrice || o.price, dec(o.symbol))}</td>
                    <td className="py-2.5 px-3 text-white">{formatQty(o.size, qdec(o.symbol))}</td>
                    <td className={`py-2.5 px-3 text-white`}>{formatUsdt(o.notionalUsdt)}</td>
                    <td className="py-2.5 px-4 text-right text-[#848e9c]">{formatUsdt(o.fee)} USDT</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {tab === 'txns' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="text-[#848e9c] border-b border-[#2b3139]/80 text-[11px]">
                <th className="py-2.5 px-4 font-medium">{t('colTime')}</th>
                <th className="py-2.5 px-3 font-medium">{isVi ? 'Loại' : 'Type'}</th>
                <th className="py-2.5 px-3 font-medium">{t('colContract')}</th>
                <th className="py-2.5 px-3 font-medium">{isVi ? 'Số tiền (USDT)' : 'Amount (USDT)'}</th>
                <th className="py-2.5 px-4 font-medium text-right">{isVi ? 'Số dư sau' : 'Balance after'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2b3139]/50 font-mono-num">
              {shownTxns.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-[#848e9c] font-sans">
                    {isVi ? 'Chưa có giao dịch' : 'No transactions yet'}
                  </td>
                </tr>
              ) : (
                shownTxns.map((x) => (
                  <tr key={x.id} className="hover:bg-[#1e2329]/70">
                    <td className="py-2.5 px-4 text-[#848e9c]">{formatDateTime(x.createdAt)}</td>
                    <td className="py-2.5 px-3 font-sans text-white">{txnLabels[x.type] ?? x.type}</td>
                    <td className="py-2.5 px-3 font-sans text-[#eaecef]">{x.symbol ? displaySymbol(x.symbol) : '--'}</td>
                    <td className={`py-2.5 px-3 ${x.amount >= 0 ? 'text-[#0ecb81]' : 'text-[#f6465d]'}`}>
                      {formatUsdt(x.amount, true)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-white">{formatUsdt(x.balanceAfter)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Adjust leverage of an open position */}
      {levEdit && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center" onClick={() => setLevEdit(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm bg-[#1e2329] rounded-t-2xl sm:rounded-xl p-4 pb-6"
          >
            <div className="flex items-center justify-between mb-4">
              <span className="text-[16px] font-semibold text-[#eaecef]">{isVi ? 'Điều chỉnh đòn bẩy' : 'Adjust Leverage'}</span>
              <button onClick={() => setLevEdit(null)} className="text-[#848e9c] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="h-11 flex items-center rounded-lg bg-[#2b3139] px-2">
              <button
                onClick={() => setLevEdit({ ...levEdit, value: Math.max(1, levEdit.value - 1) })}
                className="w-9 h-9 text-[20px] text-[#eaecef] cursor-pointer"
              >
                −
              </button>
              <span className="flex-1 text-center text-[16px] font-semibold text-[#eaecef] tabular-nums">{levEdit.value}x</span>
              <button
                onClick={() => setLevEdit({ ...levEdit, value: Math.min(levEdit.max, levEdit.value + 1) })}
                className="w-9 h-9 text-[20px] text-[#eaecef] cursor-pointer"
              >
                +
              </button>
            </div>
            <input
              type="range"
              min={1}
              max={levEdit.max}
              value={levEdit.value}
              onChange={(e) => setLevEdit({ ...levEdit, value: Number(e.target.value) })}
              className="w-full mt-4 accent-[#f0b90b]"
            />
            <div className="flex justify-between text-[12px] text-[#848e9c] tabular-nums">
              {[1, Math.round(levEdit.max * 0.25), Math.round(levEdit.max * 0.5), Math.round(levEdit.max * 0.75), levEdit.max].map((v) => (
                <button key={v} onClick={() => setLevEdit({ ...levEdit, value: v })} className="cursor-pointer">
                  {v}x
                </button>
              ))}
            </div>
            <p className="mt-3 text-[12px] text-[#848e9c]">
              {isVi
                ? 'Ký quỹ sẽ được tính lại = kích thước × giá vào ÷ đòn bẩy. Đòn bẩy càng cao, giá thanh lý càng gần.'
                : 'Margin is recalculated as size × entry ÷ leverage. Higher leverage moves the liquidation price closer.'}
            </p>
            <button
              onClick={() => {
                if (updatePositionLeverage(levEdit.id, levEdit.value)) setLevEdit(null);
              }}
              className="w-full mt-4 h-11 rounded-lg bg-[#f0b90b] text-[#181a20] text-[15px] font-semibold cursor-pointer"
            >
              {isVi ? 'Xác nhận' : 'Confirm'}
            </button>
          </div>
        </div>
      )}

      {/* Edit TP/SL Modal */}
      {editingPos && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-[#1e2329] border border-[#2b303a] rounded-xl w-full max-w-sm p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-white">
                {t('editTpSlTitle', { symbol: editingPos.symbol })}
              </h3>
              <button
                onClick={() => setEditingPos(null)}
                className="text-[#848e9c] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-[#848e9c] mb-3 font-mono-num">
              Giá vào:{' '}
              <span className="text-white">
                {formatPrice(
                  editingPos.entryPrice,
                  dec(editingPos.symbol)
                )}
              </span>{' '}
              | Giá hiện tại:{' '}
              <span className="text-white">
                {formatPrice(
                  (markets[editingPos.symbol]?.lastPrice ?? editingPos.entryPrice),
                  dec(editingPos.symbol)
                )}
              </span>
            </div>

            <div className="space-y-3 mb-4">
              <div>
                <label className="block text-[11px] text-[#848e9c] mb-1">
                  {t('tpInputLabel')}
                </label>
                <input
                  type="number"
                  step="any"
                  value={tpVal}
                  onChange={(e) => setTpVal(e.target.value)}
                  placeholder={t('leaveBlankHint')}
                  className="w-full bg-[#181a20] border border-[#2b3139] rounded-md px-3 py-2 text-xs font-mono-num text-[#0ecb81] outline-none focus:border-[#0ecb81]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#848e9c] mb-1">
                  {t('slInputLabel')}
                </label>
                <input
                  type="number"
                  step="any"
                  value={slVal}
                  onChange={(e) => setSlVal(e.target.value)}
                  placeholder={t('leaveBlankHint')}
                  className="w-full bg-[#181a20] border border-[#2b3139] rounded-md px-3 py-2 text-xs font-mono-num text-[#f6465d] outline-none focus:border-[#f6465d]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setEditingPos(null)}
                className="py-2 rounded-md bg-[#2b3139] text-[#eaecef] text-xs font-medium cursor-pointer"
              >
                {t('cancel')}
              </button>
              <button
                onClick={saveTpSl}
                className="py-2 rounded-md bg-[#0ecb81] text-white text-xs font-semibold cursor-pointer"
              >
                {t('saveTpSl')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
