import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Edit3, FileText, Share2, SlidersHorizontal, X } from 'lucide-react';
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
} from '../utils/format';

interface PositionsPanelProps {
  onOpenHistoryPage: () => void;
}

/** Solid document with a clock badge (order history). */
const HistoryDocIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M6 2.5h9.5A2.5 2.5 0 0 1 18 5v6.1a6.5 6.5 0 0 0-7.9 10.4H6A2.5 2.5 0 0 1 3.5 19V5A2.5 2.5 0 0 1 6 2.5Z" />
    <circle cx="16.5" cy="16.5" r="5" />
    <path
      d="M16.5 13.8v2.9l1.9 1.2"
      fill="none"
      stroke="var(--icon-cut, #101011)"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** Maintenance margin rate used by the simulator (see AccountPanel). */
const MMR_RATE = 0.005;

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
  type SideFilter = 'all' | 'long' | 'short';
  type SortKey = 'time' | 'pnlDesc' | 'pnlAsc' | 'size';
  const [tab, setTab] = useState<Tab>('positions');
  const [onlyCurrent, setOnlyCurrent] = useState(false);
  const [simple, setSimple] = useState(false);
  const [sideFilter, setSideFilter] = useState<SideFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('time');
  const [openMenu, setOpenMenu] = useState<'filter' | 'sort' | 'orders' | null>(null);
  const {
    markets,
    positions,
    openOrders,
    positionHistory,
    closePosition,
    closeAllPositions,
    reversePosition,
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
        (sideFilter === 'all' || x.side === sideFilter)
    );
  const posPnl = (p: Position) =>
    calcUnrealizedPnl(p.side, p.entryPrice, markets[p.symbol]?.markPrice ?? p.entryPrice, p.size);
  const shownPositions = [...pick(positions)].sort((a, b) => {
    if (sortKey === 'pnlDesc') return posPnl(b) - posPnl(a);
    if (sortKey === 'pnlAsc') return posPnl(a) - posPnl(b);
    if (sortKey === 'size') return b.margin - a.margin;
    return b.openedAt - a.openedAt;
  });
  const shownOrders = pick(openOrders);
  const shownOrderHist = pick(orderHistory).slice(0, 30);
  const shownFills = pick(orderHistory.filter((o) => o.status === 'Filled')).slice(0, 30);
  const shownPosHist = [...pick(positionHistory)]
    .sort((a, b) =>
      sortKey === 'pnlDesc'
        ? b.realizedPnl - a.realizedPnl
        : sortKey === 'pnlAsc'
        ? a.realizedPnl - b.realizedPnl
        : sortKey === 'size'
        ? b.margin - a.margin
        : b.closedAt - a.closedAt
    )
    .slice(0, 30);
  const shownTxns = transactions
    .filter((x) => !onlyCurrent || !x.symbol || x.symbol === selectedSymbol)
    .slice(0, 50);
  /** Symbols entered by hand may not be in the live market list. */
  const dec = (symbol: string) => markets[symbol]?.priceDecimals ?? 4;
  const qdec = (symbol: string) => markets[symbol]?.qtyDecimals ?? 4;
  const hideSimple = simple ? 'hidden' : '';

  const filterLabels: Record<SideFilter, string> = {
    all: isVi ? 'Tất cả' : 'All',
    long: 'Long',
    short: 'Short',
  };
  const sortLabels: Record<SortKey, string> = {
    time: isVi ? 'Mới nhất' : 'Newest',
    pnlDesc: isVi ? 'Lãi/Lỗ cao → thấp' : 'PnL high → low',
    pnlAsc: isVi ? 'Lãi/Lỗ thấp → cao' : 'PnL low → high',
    size: isVi ? 'Ký quỹ lớn nhất' : 'Largest margin',
  };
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
    <div className="bg-[#101011] lg:bg-[#0c0c0d] border-t-[6px] border-[#0a0a0b] lg:border-t lg:border-[#262930] flex flex-col">
      {/* Tabs Header */}
      <div className="px-4 lg:border-b border-[#262930] flex items-center justify-between gap-3 h-11">
        {/* Mobile tabs (scrollable) */}
        <div className="lg:hidden relative flex-1 min-w-0 h-full">
          <div className="flex items-center gap-6 overflow-x-auto h-full no-scrollbar pr-6">
            {(
              [
                ['positions', isVi ? `Vị thế(${positions.length})` : `Positions(${positions.length})`],
                ['orders', isVi ? `Lệnh(${openOrders.length})` : `Orders(${openOrders.length})`],
                ['bots', isVi ? 'Bot(0)' : 'Bots(0)'],
                ['copy', isVi ? 'Sao chép' : 'Copy'],
                ['assets', isVi ? 'Tài sản' : 'Assets'],
              ] as [Tab, string][]
            ).map(([k, label]) => {
              const active =
                k === 'orders' ? ['orders', 'orderHist', 'fills'].includes(tab) : tab === k;
              return (
                <button
                  key={k}
                  onClick={() => {
                    if (k === 'orders' && active) setOpenMenu(openMenu === 'orders' ? null : 'orders');
                    else setTab(k);
                  }}
                  className={`flex items-center gap-1 h-full text-[16px] whitespace-nowrap cursor-pointer ${
                    active ? 'text-white font-semibold' : 'text-[#848e9c]'
                  }`}
                >
                  {label}
                  {k === 'orders' && (
                    <ChevronDown
                      className="w-3.5 h-3.5"
                      strokeWidth={2.5}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenu(openMenu === 'orders' ? null : 'orders');
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>
          <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-[#101011] to-transparent" />
          {openMenu === 'orders' && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setOpenMenu(null)} />
              <div className="absolute left-16 top-full z-40 min-w-[170px] bg-[#1f1f22] border border-[#2b2b2f] rounded-md shadow-xl py-1 text-[13px]">
                {(
                  [
                    ['orders', isVi ? `Lệnh mở (${openOrders.length})` : `Open orders (${openOrders.length})`],
                    ['orderHist', isVi ? 'Lịch sử lệnh' : 'Order history'],
                    ['fills', isVi ? 'Chi tiết lệnh' : 'Order details'],
                  ] as [Tab, string][]
                ).map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => {
                      setTab(k);
                      setOpenMenu(null);
                    }}
                    className={`block w-full text-left px-3 py-2 cursor-pointer ${
                      tab === k ? 'text-white font-semibold' : 'text-[#d1d4dc]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Desktop tabs */}
        <div className="hidden lg:flex items-center gap-5 overflow-x-auto h-full no-scrollbar">
          {(
            [
              ['assets', isVi ? 'Tài sản' : 'Assets'],
              ['positions', isVi ? `Vị thế (${positions.length})` : `Positions (${positions.length})`],
              ['bots', isVi ? 'Bot giao dịch (0)' : 'Trading bots (0)'],
              ['orders', isVi ? `Lệnh mở (${openOrders.length})` : `Open orders (${openOrders.length})`],
              ['orderHist', isVi ? 'Lịch sử lệnh' : 'Order history'],
              ['posHist', isVi ? 'Lịch sử vị thế' : 'Position history'],
              ['fills', isVi ? 'Chi tiết lệnh' : 'Order details'],
              ['txns', isVi ? 'Lịch sử giao dịch' : 'Transaction history'],
            ] as [Tab, string][]
          ).map(([k, label]) => (
            <React.Fragment key={k}>
              <button
                onClick={() => setTab(k)}
                className={`relative h-full text-[13px] whitespace-nowrap transition-colors cursor-pointer ${
                  tab === k ? 'text-white font-semibold' : 'text-[#848e9c] hover:text-white'
                }`}
              >
                {label}
                {tab === k && (
                  <span className="absolute left-1/2 -translate-x-1/2 bottom-0 w-4 h-[3px] rounded-full bg-white" />
                )}
              </button>
              {k === 'assets' && <span className="w-px h-5 bg-[#2b303a] shrink-0" />}
            </React.Fragment>
          ))}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <label className="hidden lg:flex items-center gap-1.5 text-xs text-[#d1d4dc] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyCurrent}
              onChange={(e) => setOnlyCurrent(e.target.checked)}
              className="accent-[#2ebdcf] cursor-pointer"
            />
            {isVi ? 'Hiển thị hiện tại' : 'Current pair only'}
          </label>
          <button
            onClick={onOpenHistoryPage}
            title={t('viewHistoryPage')}
            className="text-[#848e9c] hover:text-white cursor-pointer"
          >
            <SlidersHorizontal className="hidden lg:block w-4 h-4" />
            <HistoryDocIcon className="lg:hidden w-5 h-5 text-[#d1d4dc] history-doc-icon" />
          </button>
        </div>
      </div>

      {/* Toolbar: view mode, filter, sort, close all */}
      {/* Mobile toolbar */}
      {tab !== 'assets' && tab !== 'bots' && tab !== 'copy' && (
        <div className="lg:hidden px-4 pb-2 flex items-center justify-between">
          <label className="flex items-center gap-2 text-xs text-white cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyCurrent}
              onChange={(e) => setOnlyCurrent(e.target.checked)}
              className="w-3.5 h-3.5 accent-[#2ebdcf] cursor-pointer"
            />
            {isVi ? 'Hiển thị hiện tại' : 'Current pair only'}
          </label>
          <div className="flex items-center gap-3">
            {tab === 'positions' && (
              <button
                onClick={closeAllPositions}
                disabled={positions.length === 0}
                className="text-xs px-2.5 py-1 rounded-md bg-[#25282e] text-white disabled:text-[#d1d4dc] cursor-pointer disabled:cursor-not-allowed"
              >
                {t('closeAll')}
              </button>
            )}
            <button
              onClick={onOpenHistoryPage}
              title={t('viewHistoryPage')}
              className="text-white cursor-pointer"
            >
              <SlidersHorizontal className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>
      )}

      {tab !== 'assets' && tab !== 'txns' && tab !== 'bots' && tab !== 'copy' && (
        <div className="hidden lg:flex px-4 py-2.5 items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-[#1f1f22] rounded-md p-0.5 text-xs">
              {([false, true] as const).map((v) => (
                <button
                  key={String(v)}
                  onClick={() => setSimple(v)}
                  className={`px-3 py-1 rounded cursor-pointer ${
                    simple === v ? 'bg-[#2b2f36] text-white font-medium' : 'text-[#848e9c] hover:text-white'
                  }`}
                >
                  {v ? (isVi ? 'Giản lược' : 'Compact') : isVi ? 'Chi tiết' : 'Detailed'}
                </button>
              ))}
            </div>

            {(['filter', 'sort'] as const).map((menu) => (
              <div key={menu} className="relative">
                <button
                  onClick={() => setOpenMenu(openMenu === menu ? null : menu)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1f1f22] hover:bg-[#25282e] text-xs text-white cursor-pointer"
                >
                  {menu === 'filter'
                    ? `${isVi ? 'Bộ lọc' : 'Filter'}: ${filterLabels[sideFilter]}`
                    : isVi
                    ? 'Sắp xếp'
                    : 'Sort'}
                  <ChevronDown className="w-3 h-3 text-[#848e9c]" />
                </button>
                {openMenu === menu && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setOpenMenu(null)} />
                    <div className="absolute left-0 top-full mt-1 z-40 min-w-[160px] bg-[#1f1f22] border border-[#2b303a] rounded-md shadow-xl py-1 text-xs">
                      {(menu === 'filter'
                        ? (Object.keys(filterLabels) as SideFilter[]).map((k) => ({
                            k,
                            label: filterLabels[k],
                            active: sideFilter === k,
                            on: () => setSideFilter(k),
                          }))
                        : (Object.keys(sortLabels) as SortKey[]).map((k) => ({
                            k,
                            label: sortLabels[k],
                            active: sortKey === k,
                            on: () => setSortKey(k),
                          }))
                      ).map((it) => (
                        <button
                          key={it.k}
                          onClick={() => {
                            it.on();
                            setOpenMenu(null);
                          }}
                          className={`block w-full text-left px-3 py-1.5 hover:bg-[#25282e] cursor-pointer ${
                            it.active ? 'text-white font-medium' : 'text-[#d1d4dc]'
                          }`}
                        >
                          {it.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>

          {tab === 'positions' && (
            <button
              onClick={closeAllPositions}
              disabled={positions.length === 0}
              className="text-xs px-3 py-1.5 rounded-md bg-[#1f1f22] hover:bg-[#25282e] text-white disabled:text-[#5e6673] disabled:cursor-not-allowed cursor-pointer"
            >
              {t('closeAll')}
            </button>
          )}
        </div>
      )}

      {/* Tab Content */}
      <div className="overflow-x-auto min-h-[220px]">
        {tab === 'positions' && (
          <>
            {/* Mobile Card View */}
            <div className="lg:hidden">
              {shownPositions.length === 0 ? (
                <MobileEmpty text={isVi ? 'Không có dữ liệu' : 'No data'} />
              ) : (
                shownPositions.map((pos) => {
                  const m = markets[pos.symbol];
                  const decimals = m?.priceDecimals ?? 2;
                  const qDecimals = m?.qtyDecimals ?? 4;
                  const markPx = m?.markPrice ?? pos.entryPrice;
                  const pnl = posPnl(pos);
                  const roe = pos.margin > 0 ? (pnl / pos.margin) * 100 : 0;
                  const posEquity = pos.margin + pnl;
                  const mmr = posEquity > 0 ? ((pos.size * markPx * MMR_RATE) / posEquity) * 100 : 100;
                  const pnlCls = pnl >= 0 ? 'text-[#2ebdcf]' : 'text-[#f0466e]';
                  const realized = pos.realizedPnl ?? 0;
                  const sideCls =
                    pos.side === 'long'
                      ? 'border-[#2ebdcf]/60 bg-[#2ebdcf]/10 text-[#2ebdcf]'
                      : 'border-[#f0466e]/60 bg-[#f0466e]/10 text-[#f0466e]';
                  const chip = 'px-1 rounded-[3px] border text-[11px] leading-[16px] font-medium';
                  const neutralChip = 'border-[#3a3a3f] text-[#d1d4dc]';
                  const label = 'text-[13px] text-[#848e9c]';
                  const val = 'text-[15px] text-white font-medium tabular-nums';
                  return (
                    <div key={pos.id} className="px-4 pt-3 pb-4 border-t border-[#1f1f22] first:border-t-0">
                      <div className="flex items-center justify-between">
                        <button
                          onClick={() => setSelectedSymbol(pos.symbol)}
                          className="flex items-center gap-1 text-[17px] font-bold text-white cursor-pointer"
                        >
                          {displaySymbol(pos.symbol)}
                          <ChevronRight className="w-4 h-4" strokeWidth={2.5} />
                        </button>
                        <button
                          type="button"
                          aria-label={isVi ? 'Chia sẻ' : 'Share'}
                          className="text-[#d1d4dc] p-1 -mr-1 cursor-default"
                        >
                          <Share2 className="w-[18px] h-[18px]" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1 mt-1.5">
                        <span className={`${chip} ${sideCls}`}>{pos.side === 'long' ? 'Long' : 'Short'}</span>
                        <span className={`${chip} ${sideCls}`}>{pos.leverage}x</span>
                        <span className={`${chip} ${neutralChip}`}>
                          {pos.marginMode === 'isolated' ? 'Isolated' : 'Cross'}
                        </span>
                        <span className={`${chip} ${neutralChip}`}>{m?.quote ?? 'USDT'}</span>
                      </div>

                      <div className="flex justify-between items-end mt-3">
                        <div>
                          <div className={`${label} underline decoration-dotted underline-offset-2`}>
                            {isVi ? 'Lãi/Lỗ chưa ghi nhận (USDT)' : 'Unrealized PnL (USDT)'}
                          </div>
                          <div className="flex items-baseline gap-1">
                            <span className={`text-[20px] font-semibold tabular-nums ${pnlCls}`}>
                              {pnl >= 0 ? '+' : ''}
                              {pnl.toFixed(4)}
                            </span>
                            <span className="text-[12px] text-[#848e9c] tabular-nums">
                              ≈ {pnl < 0 ? '-' : ''}${Math.abs(pnl).toFixed(2)}
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className={label}>ROE</div>
                          <div className={`text-[20px] font-semibold tabular-nums ${pnlCls}`}>
                            {roe >= 0 ? '+' : ''}
                            {roe.toFixed(2)}%
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-y-2.5 mt-2.5">
                        <div>
                          <div className={`${label} flex items-center gap-0.5`}>
                            {isVi ? 'Số lượng' : 'Size'} ({m?.base ?? ''})
                            <ChevronDown className="w-3 h-3" strokeWidth={2.5} />
                          </div>
                          <div className={val}>{formatQty(pos.size, qDecimals)}</div>
                        </div>
                        <div>
                          <div className={label}>{isVi ? 'Ký quỹ' : 'Margin'} (USDT)</div>
                          <div className={val}>{pos.margin.toFixed(4)}</div>
                        </div>
                        <div className="text-right">
                          <div className={label}>MMR</div>
                          <div className={val}>{mmr.toFixed(2)}%</div>
                        </div>
                        <div>
                          <div className={label}>{isVi ? 'Giá vào' : 'Entry price'}</div>
                          <div className={val}>{formatPrice(pos.entryPrice, decimals)}</div>
                        </div>
                        <div>
                          <div className={label}>{isVi ? 'Giá đánh dấu' : 'Mark price'}</div>
                          <div className={val}>{formatPrice(markPx, decimals)}</div>
                        </div>
                        <div className="text-right">
                          <div className={label}>{isVi ? 'Giá thanh lý' : 'Est. liq. price'}</div>
                          <div className={`${val} !text-[#f0b90b]`}>{formatPrice(pos.liquidationPrice, decimals)}</div>
                        </div>
                      </div>

                      <div className="mt-3 px-3 py-2 rounded-md border border-[#26262a] flex justify-between items-center">
                        <span className="text-[13px] text-[#848e9c]">
                          {isVi ? 'Lãi/Lỗ đã ghi nhận (USDT)' : 'Realized PnL (USDT)'}
                        </span>
                        <span className={`text-[13px] font-mono-num ${realized >= 0 ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}`}>
                          {realized >= 0 ? '+' : ''}
                          {realized.toFixed(4)}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 mt-3">
                        {(
                          [
                            ['TP/SL', () => openEditTpSl(pos)],
                            [isVi ? 'Đảo chiều' : 'Reverse', () => reversePosition(pos.id)],
                            [isVi ? 'Đóng' : 'Close', () => closePosition(pos.id, 100)],
                          ] as [string, () => void][]
                        ).map(([txt, fn]) => (
                          <button
                            key={txt}
                            onClick={fn}
                            className="py-2 rounded-md bg-[#232326] active:bg-[#2e2e32] text-white text-[13px] font-medium cursor-pointer"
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

            {/* Desktop Table View */}
            <table className="hidden lg:table w-full text-left border-collapse text-xs">
            <thead>
              <tr className="text-[#848e9c] border-b border-[#262930]/80 text-[11px]">
                <th className="py-2.5 px-4 font-medium">{t('colContract')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colSize')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colEntryPrice')}</th>
                <th className={`py-2.5 px-3 font-medium ${hideSimple}`}>{t('colMarkPrice')}</th>
                <th className={`py-2.5 px-3 font-medium ${hideSimple}`}>{t('colLiqPrice')}</th>
                <th className={`py-2.5 px-3 font-medium ${hideSimple}`}>{t('colMargin')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colUnrealizedPnl')}</th>
                <th className={`py-2.5 px-3 font-medium ${hideSimple}`}>TP / SL</th>
                <th className="py-2.5 px-4 font-medium text-right">{t('colAction')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262930]/50 font-mono-num">
              {shownPositions.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="py-12 text-center text-[#848e9c] font-sans"
                  >
                    {t('emptyPositionsDesktop')}
                  </td>
                </tr>
              ) : (
                shownPositions.map((pos) => {
                  const m = markets[pos.symbol];
                  if (!m) return null;
                  const pnl = posPnl(pos);
                  const roe = pos.margin > 0 ? (pnl / pos.margin) * 100 : 0;
                  const isProfit = pnl >= 0;
                  return (
                    <tr key={pos.id} className="hover:bg-[#19191b]/70">
                      <td className="py-2.5 px-4 font-sans">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-1 h-7 rounded-full ${
                              pos.side === 'long'
                                ? 'bg-[#2ebdcf]'
                                : 'bg-[#f0466e]'
                            }`}
                          />
                          <div>
                            <div className="font-semibold text-white">
                              {pos.symbol}
                            </div>
                            <div className="flex items-center gap-1 text-[10px] mt-0.5">
                              <span
                                className={`px-1 rounded font-medium ${
                                  pos.side === 'long'
                                    ? 'bg-[#2ebdcf]/15 text-[#2ebdcf]'
                                    : 'bg-[#f0466e]/15 text-[#f0466e]'
                                }`}
                              >
                                {pos.side === 'long' ? 'Long' : 'Short'}{' '}
                                {pos.leverage}x
                              </span>
                              <span className="text-[#848e9c]">
                                {pos.marginMode === 'isolated'
                                  ? 'Cô lập'
                                  : 'Chéo'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-white">
                        <div>
                          {formatQty(pos.size, m.qtyDecimals)} {m.base}
                        </div>
                        <div className="text-[10px] text-[#848e9c]">
                          ≈ {formatUsdt(pos.size * m.markPrice)} USDT
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-white">
                        {formatPrice(pos.entryPrice, m.priceDecimals)}
                      </td>
                      <td className={`py-2.5 px-3 text-white ${hideSimple}`}>
                        {formatPrice(m.markPrice, m.priceDecimals)}
                      </td>
                      <td className={`py-2.5 px-3 text-amber-400 ${hideSimple}`}>
                        {formatPrice(pos.liquidationPrice, m.priceDecimals)}
                      </td>
                      <td className={`py-2.5 px-3 text-white ${hideSimple}`}>
                        {formatUsdt(pos.margin)} USDT
                      </td>
                      <td
                        className={`py-2.5 px-3 font-semibold ${
                          isProfit ? 'text-[#2ebdcf]' : 'text-[#f0466e]'
                        }`}
                      >
                        <div>{formatUsdt(pnl, true)} USDT</div>
                        <div className="text-[11px]">
                          ({roe >= 0 ? '+' : ''}
                          {roe.toFixed(2)}%)
                        </div>
                      </td>
                      <td className={`py-2.5 px-3 ${hideSimple}`}>
                        <button
                          onClick={() => openEditTpSl(pos)}
                          className="flex items-center gap-1 text-[11px] text-[#d1d4dc] hover:text-white bg-[#19191b] border border-[#262930] px-2 py-1 rounded cursor-pointer"
                        >
                          <span>
                            {pos.takeProfit
                              ? formatPrice(pos.takeProfit, m.priceDecimals)
                              : '--'}{' '}
                            /{' '}
                            {pos.stopLoss
                              ? formatPrice(pos.stopLoss, m.priceDecimals)
                              : '--'}
                          </span>
                          <Edit3 className="w-3 h-3 text-[#848e9c]" />
                        </button>
                      </td>
                      <td className="py-2.5 px-4 text-right font-sans">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => closePosition(pos.id, 50)}
                            className="px-2 py-1 rounded bg-[#232326] hover:bg-[#2b303a] text-[#d1d4dc] text-[11px] cursor-pointer"
                          >
                            {t('close50')}
                          </button>
                          <button
                            onClick={() => closePosition(pos.id, 100)}
                            className="px-2.5 py-1 rounded bg-[#f0466e]/15 hover:bg-[#f0466e] text-[#f0466e] hover:text-white text-[11px] font-medium transition-colors cursor-pointer"
                          >
                            {t('closePos')}
                          </button>
                        </div>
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
              <tr className="text-[#848e9c] border-b border-[#262930]/80 text-[11px]">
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
            <tbody className="divide-y divide-[#262930]/50 font-mono-num">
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
                    <tr key={ord.id} className="hover:bg-[#19191b]/70">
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
                              ? 'bg-[#2ebdcf]/15 text-[#2ebdcf]'
                              : 'bg-[#f0466e]/15 text-[#f0466e]'
                          }`}
                        >
                          {ord.side === 'long' ? 'Mở Long' : 'Mở Short'}{' '}
                          {ord.leverage}x
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-white">
                        {formatPrice(ord.price, m.priceDecimals)}
                      </td>
                      <td className="py-2.5 px-3 text-white">
                        {formatQty(ord.size, m.qtyDecimals)} {m.base}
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
                          className="px-2.5 py-1 rounded bg-[#232326] hover:bg-[#f0466e]/20 hover:text-[#f0466e] text-[#d1d4dc] text-[11px] cursor-pointer"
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
              <tr className="text-[#848e9c] border-b border-[#262930]/80 text-[11px]">
                <th className="py-2.5 px-4 font-medium">{t('colTime')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colContract')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colTypeAction')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colOrderFillPrice')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colSize')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colFee')}</th>
                <th className="py-2.5 px-4 font-medium text-right">{t('colStatus')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262930]/50 font-mono-num">
              {shownOrderHist.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#848e9c] font-sans">{t('noOrdHistory')}</td>
                </tr>
              ) : (
                shownOrderHist.map((o) => (
                  <tr key={o.id} className="hover:bg-[#19191b]/70">
                    <td className="py-2.5 px-4 text-[#848e9c]">{formatDateTime(o.createdAt)}</td>
                    <td className="py-2.5 px-3 font-sans font-semibold text-white">{displaySymbol(o.symbol)}</td>
                    <td className="py-2.5 px-3 font-sans">
                      <span className={o.action.includes('Long') ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}>{o.action}</span>
                      <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-[#232326] text-[#848e9c] uppercase">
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
                      <span className={o.status === 'Filled' ? 'text-[#2ebdcf]' : 'text-[#848e9c]'}>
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
              <tr className="text-[#848e9c] border-b border-[#262930]/80 text-[11px]">
                <th className="py-2.5 px-4 font-medium">{t('colCloseTime')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colContract')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colSide')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colEntryShort')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colCloseShort')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colReason')}</th>
                <th className="py-2.5 px-4 font-medium text-right">{t('colRealizedPnl')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262930]/50 font-mono-num">
              {shownPosHist.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#848e9c] font-sans">{t('noPosHistory')}</td>
                </tr>
              ) : (
                shownPosHist.map((ph) => {
                  const win = ph.realizedPnl >= 0;
                  return (
                    <tr key={ph.id} className="hover:bg-[#19191b]/70">
                      <td className="py-2.5 px-4 text-[#848e9c]">{formatDateTime(ph.closedAt)}</td>
                      <td className="py-2.5 px-3 font-sans font-semibold text-white whitespace-nowrap">
                        {displaySymbol(ph.symbol)}
                      {ph.source === 'manual' && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-medium border bg-sky-500/10 text-sky-400 border-sky-500/30">{isVi ? 'Thủ công' : 'Manual'}</span>
                      )}
                      {ph.source === 'sample' && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-medium border bg-[#232326] text-[#848e9c] border-[#2b303a]">{isVi ? 'Mẫu' : 'Sample'}</span>
                      )}
                      {ph.editedAt && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-medium border bg-amber-400/10 text-amber-400 border-amber-400/30">{isVi ? 'Đã sửa' : 'Edited'}</span>
                      )}
                      </td>
                      <td className="py-2.5 px-3 font-sans">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[11px] ${
                            ph.side === 'long' ? 'bg-[#2ebdcf]/15 text-[#2ebdcf]' : 'bg-[#f0466e]/15 text-[#f0466e]'
                          }`}
                        >
                          {ph.side === 'long' ? 'Long' : 'Short'} {ph.leverage}x
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-white">{formatPrice(ph.entryPrice, dec(ph.symbol))}</td>
                      <td className="py-2.5 px-3 text-white">{formatPrice(ph.closePrice, dec(ph.symbol))}</td>
                      <td className="py-2.5 px-3 font-sans text-[#848e9c]">{ph.closeReason}</td>
                      <td className={`py-2.5 px-4 text-right font-semibold ${win ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}`}>
                        {formatUsdt(ph.realizedPnl, true)} USDT ({ph.roePercent >= 0 ? '+' : ''}
                        {ph.roePercent.toFixed(2)}%)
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
              <tr className="text-[#848e9c] border-b border-[#262930]/80 text-[11px]">
                <th className="py-2.5 px-4 font-medium">{isVi ? 'Tài sản' : 'Asset'}</th>
                <th className="py-2.5 px-3 font-medium">{isVi ? 'Số dư ví' : 'Wallet balance'}</th>
                <th className="py-2.5 px-3 font-medium">{isVi ? 'Lãi/Lỗ chưa ghi nhận' : 'Unrealized PnL'}</th>
                <th className="py-2.5 px-3 font-medium">{isVi ? 'Vốn chủ sở hữu' : 'Equity'}</th>
                <th className="py-2.5 px-3 font-medium">{isVi ? 'Ký quỹ đang dùng' : 'Margin in use'}</th>
                <th className="py-2.5 px-4 font-medium text-right">{isVi ? 'Khả dụng' : 'Available'}</th>
              </tr>
            </thead>
            <tbody className="font-mono-num">
              <tr className="hover:bg-[#19191b]/70">
                <td className="py-3 px-4 font-sans font-semibold text-white">
                  USDT <span className="ml-1 text-[10px] font-medium text-amber-400/90">({isVi ? 'giả lập' : 'simulated'})</span>
                </td>
                <td className="py-3 px-3 text-white">{formatUsdt(balance)}</td>
                <td className={`py-3 px-3 ${totalUnrealizedPnl >= 0 ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}`}>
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
              <tr className="text-[#848e9c] border-b border-[#262930]/80 text-[11px]">
                <th className="py-2.5 px-4 font-medium">{t('colTime')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colContract')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colSide')}</th>
                <th className="py-2.5 px-3 font-medium">{isVi ? 'Giá khớp' : 'Fill price'}</th>
                <th className="py-2.5 px-3 font-medium">{t('colSize')}</th>
                <th className={`py-2.5 px-3 font-medium ${hideSimple}`}>{isVi ? 'Giá trị (USDT)' : 'Value (USDT)'}</th>
                <th className="py-2.5 px-4 font-medium text-right">{t('colFee')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262930]/50 font-mono-num">
              {shownFills.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#848e9c] font-sans">
                    {isVi ? 'Chưa có lệnh khớp' : 'No fills yet'}
                  </td>
                </tr>
              ) : (
                shownFills.map((o) => (
                  <tr key={o.id} className="hover:bg-[#19191b]/70">
                    <td className="py-2.5 px-4 text-[#848e9c]">{formatDateTime(o.createdAt)}</td>
                    <td className="py-2.5 px-3 font-sans font-semibold text-white">{displaySymbol(o.symbol)}</td>
                    <td className={`py-2.5 px-3 font-sans ${o.action.includes('Long') ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}`}>
                      {o.action}
                    </td>
                    <td className="py-2.5 px-3 text-white">{formatPrice(o.avgFillPrice || o.price, dec(o.symbol))}</td>
                    <td className="py-2.5 px-3 text-white">{formatQty(o.size, qdec(o.symbol))}</td>
                    <td className={`py-2.5 px-3 text-white ${hideSimple}`}>{formatUsdt(o.notionalUsdt)}</td>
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
              <tr className="text-[#848e9c] border-b border-[#262930]/80 text-[11px]">
                <th className="py-2.5 px-4 font-medium">{t('colTime')}</th>
                <th className="py-2.5 px-3 font-medium">{isVi ? 'Loại' : 'Type'}</th>
                <th className="py-2.5 px-3 font-medium">{t('colContract')}</th>
                <th className="py-2.5 px-3 font-medium">{isVi ? 'Số tiền (USDT)' : 'Amount (USDT)'}</th>
                <th className="py-2.5 px-4 font-medium text-right">{isVi ? 'Số dư sau' : 'Balance after'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262930]/50 font-mono-num">
              {shownTxns.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-[#848e9c] font-sans">
                    {isVi ? 'Chưa có giao dịch' : 'No transactions yet'}
                  </td>
                </tr>
              ) : (
                shownTxns.map((x) => (
                  <tr key={x.id} className="hover:bg-[#19191b]/70">
                    <td className="py-2.5 px-4 text-[#848e9c]">{formatDateTime(x.createdAt)}</td>
                    <td className="py-2.5 px-3 font-sans text-white">{txnLabels[x.type] ?? x.type}</td>
                    <td className="py-2.5 px-3 font-sans text-[#d1d4dc]">{x.symbol ? displaySymbol(x.symbol) : '--'}</td>
                    <td className={`py-2.5 px-3 ${x.amount >= 0 ? 'text-[#2ebdcf]' : 'text-[#f0466e]'}`}>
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

      {/* Edit TP/SL Modal */}
      {editingPos && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-[#19191b] border border-[#2b303a] rounded-xl w-full max-w-sm p-4 shadow-2xl">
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
                  className="w-full bg-[#101011] border border-[#262930] rounded-md px-3 py-2 text-xs font-mono-num text-[#2ebdcf] outline-none focus:border-[#2ebdcf]"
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
                  className="w-full bg-[#101011] border border-[#262930] rounded-md px-3 py-2 text-xs font-mono-num text-[#f0466e] outline-none focus:border-[#f0466e]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setEditingPos(null)}
                className="py-2 rounded-md bg-[#232326] text-[#d1d4dc] text-xs font-medium cursor-pointer"
              >
                {t('cancel')}
              </button>
              <button
                onClick={saveTpSl}
                className="py-2 rounded-md bg-[#2ebdcf] text-white text-xs font-semibold cursor-pointer"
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
