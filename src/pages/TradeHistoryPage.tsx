import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  FileJson,
  Filter,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { JournalTradeModal } from '../components/JournalTradeModal';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import type { HistorySource, MarketInfo, PairId, PositionHistoryItem } from '../types/trading';
import {
  formatCompactUsdt,
  formatDateTime,
  formatPrice,
  formatQty,
  formatUsdt, fmtNum } from '../utils/format';

interface TradeHistoryPageProps {
  onBackToTrade: () => void;
  /** true = journal manager screen (add / edit / delete / import). false = read-only history. */
  editable?: boolean;
}

export const TradeHistoryPage: React.FC<TradeHistoryPageProps> = ({
  onBackToTrade,
  editable = false,
}) => {
  const {
    markets,
    positionHistory,
    orderHistory,
    transactions,
    deleteJournalTrade,
    restoreJournalTrade,
    importJournalTrades,
  } = useTrading();
  const { t } = useLanguage();

  // Journal modal: undefined = closed, null = add new, item = edit
  const [modalItem, setModalItem] = useState<PositionHistoryItem | null | undefined>(undefined);
  const [sourceFilter, setSourceFilter] = useState<'ALL' | HistorySource | 'edited'>('ALL');
  const importRef = useRef<HTMLInputElement>(null);

  /** Symbols entered by hand may not be in the live market list. */
  const mkt = (symbol: PairId): Pick<MarketInfo, 'base' | 'priceDecimals' | 'qtyDecimals'> =>
    markets[symbol] ?? { base: symbol.split('-')[0], priceDecimals: 4, qtyDecimals: 4 };

  const matchesSource = (p: PositionHistoryItem) => {
    if (sourceFilter === 'ALL') return true;
    if (sourceFilter === 'edited') return !!p.editedAt;
    return (p.source ?? 'sim') === sourceFilter;
  };

  const [subTab, setSubTab] = useState<'positions' | 'orders' | 'transactions'>(
    'positions'
  );
  const [symbolFilter, setSymbolFilter] = useState<'ALL' | PairId>('ALL');
  const [sideFilter, setSideFilter] = useState<'ALL' | 'long' | 'short'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // KPI Metrics computed from positionHistory & orderHistory
  const stats = useMemo(() => {
    const positionHistoryScoped = positionHistory.filter(matchesSource);
    const totalPnl = positionHistoryScoped.reduce((s, p) => s + p.realizedPnl, 0);
    const winCount = positionHistoryScoped.filter((p) => p.realizedPnl > 0).length;
    const winRate =
      positionHistoryScoped.length > 0
        ? (winCount / positionHistoryScoped.length) * 100
        : 0;
    const totalVolume = orderHistory
      .filter((o) => o.status === 'Filled')
      .reduce((s, o) => s + o.notionalUsdt, 0);
    const totalFees = orderHistory.reduce((s, o) => s + o.fee, 0);
    return {
      totalPnl,
      winCount,
      totalTrades: positionHistoryScoped.length,
      winRate,
      totalVolume,
      totalFees,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [positionHistory, orderHistory, sourceFilter]);

  const filteredPositions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return positionHistory.filter((p) => {
      if (!matchesSource(p)) return false;
      if (symbolFilter !== 'ALL' && p.symbol !== symbolFilter) return false;
      if (sideFilter !== 'ALL' && p.side !== sideFilter) return false;
      if (
        q &&
        !p.symbol.toLowerCase().includes(q) &&
        !p.closeReason.toLowerCase().includes(q) &&
        !(p.note ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [positionHistory, symbolFilter, sideFilter, searchQuery, sourceFilter]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orderHistory.filter((o) => {
      if (symbolFilter !== 'ALL' && o.symbol !== symbolFilter) return false;
      if (sideFilter !== 'ALL' && o.side !== sideFilter) return false;
      if (
        q &&
        !o.symbol.toLowerCase().includes(q) &&
        !o.id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [orderHistory, symbolFilter, sideFilter, searchQuery]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((t) => {
      if (symbolFilter !== 'ALL' && t.symbol !== symbolFilter) return false;
      if (
        q &&
        !t.note.toLowerCase().includes(q) &&
        !(t.symbol ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [transactions, symbolFilter, searchQuery]);

  const handleExportCsv = () => {
    let csv = '';
    if (subTab === 'positions') {
      csv =
        'Source,Edited,Symbol,Side,MarginMode,Leverage,Size,EntryPrice,ClosePrice,RealizedPnL,ROE%,Fee,Reason,OpenedAt,ClosedAt,Note\n' +
        filteredPositions
          .map(
            (p) =>
              `${p.source ?? 'sim'},${p.editedAt ? 'yes' : 'no'},${p.symbol},${p.side},${p.marginMode},${p.leverage}x,${p.size},${p.entryPrice},${p.closePrice},${p.realizedPnl},${p.roePercent}%,${p.fee},${p.closeReason},"${formatDateTime(p.openedAt)}","${formatDateTime(p.closedAt)}","${(p.note ?? '').replace(/"/g, '""')}"`
          )
          .join('\n');
    } else if (subTab === 'orders') {
      csv =
        'OrderID,Symbol,Action,Type,Leverage,Price,AvgFillPrice,Size,NotionalUSDT,Fee,Status,CreatedAt\n' +
        filteredOrders
          .map(
            (o) =>
              `${o.id},${o.symbol},${o.action},${o.orderType},${o.leverage}x,${o.price},${o.avgFillPrice},${o.size},${o.notionalUsdt},${o.fee},${o.status},"${formatDateTime(o.createdAt)}"`
          )
          .join('\n');
    } else {
      csv =
        'TxID,Type,Symbol,AmountUSDT,BalanceAfter,Note,Time\n' +
        filteredTransactions
          .map(
            (t) =>
              `${t.id},${t.type},${t.symbol ?? '-'},${t.amount},${t.balanceAfter},"${t.note}","${formatDateTime(t.createdAt)}"`
          )
          .join('\n');
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nvc-${subTab}-history.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(positionHistory, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nvc-journal-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data)) throw new Error('not an array');
      importJournalTrades(data);
    } catch {
      window.alert('File JSON không hợp lệ (cần là mảng các lệnh xuất từ NVC).');
    }
  };

  const handleDelete = (p: PositionHistoryItem) => {
    if (window.confirm(`Xóa lệnh ${p.symbol} ${p.side.toUpperCase()} khỏi nhật ký?`)) {
      deleteJournalTrade(p.id);
    }
  };

  const sourceBadge = (p: PositionHistoryItem) => {
    const src = p.source ?? 'sim';
    const base = 'px-1.5 py-0.5 rounded text-[10px] font-medium border';
    return (
      <span className="inline-flex gap-1 ml-1.5 align-middle">
        {src === 'manual' && (
          <span className={`${base} bg-sky-500/10 text-sky-400 border-sky-500/30`}>Thủ công</span>
        )}
        {src === 'sample' && (
          <span className={`${base} bg-[#2b3139] text-[#848e9c] border-[#2b303a]`}>Mẫu</span>
        )}
        {p.editedAt && (
          <span
            className={`${base} bg-amber-400/10 text-amber-400 border-amber-400/30`}
            title={`Sửa lúc ${formatDateTime(p.editedAt)}${
              p.original
                ? ` — gốc: vào ${p.original.entryPrice}, ra ${p.original.closePrice}, PnL ${p.original.realizedPnl}`
                : ''
            }`}
          >
            Đã sửa
          </span>
        )}
      </span>
    );
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 py-5 flex flex-col gap-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToTrade}
            className="p-2 rounded-lg bg-[#1e2329] hover:bg-[#2b3139] border border-[#2b3139] text-[#eaecef] cursor-pointer"
            title="Quay lại giao dịch"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-lg font-bold text-white">
              {editable ? 'Quản lý nhật ký lệnh' : t('historyTitle')}
            </h1>
            <p className="text-xs text-[#848e9c]">
              {editable
                ? 'Thêm, sửa, xóa, khôi phục và nhập/xuất lệnh. Lệnh thêm tay hoặc đã sửa luôn có nhãn.'
                : t('historySubtitle')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {editable && (
          <>
          <button
            onClick={() => {
              setSubTab('positions');
              setModalItem(null);
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0ecb81] hover:bg-[#32d993] text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm lệnh</span>
          </button>
          <button
            onClick={handleExportJson}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1e2329] hover:bg-[#2b3139] border border-[#2b3139] text-xs font-medium text-white cursor-pointer"
            title="Sao lưu toàn bộ nhật ký vị thế ra JSON"
          >
            <FileJson className="w-3.5 h-3.5 text-[#0ecb81]" />
            <span>Xuất JSON</span>
          </button>
          <button
            onClick={() => importRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1e2329] hover:bg-[#2b3139] border border-[#2b3139] text-xs font-medium text-white cursor-pointer"
            title="Nhập nhật ký từ JSON (gắn nhãn Thủ công)"
          >
            <Upload className="w-3.5 h-3.5 text-[#0ecb81]" />
            <span>Nhập JSON</span>
          </button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleImportJson}
          />
          </>
          )}
          <button
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1e2329] hover:bg-[#2b3139] border border-[#2b3139] text-xs font-medium text-white cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#0ecb81]" />
            <span>{t('exportCsv')}</span>
          </button>
        </div>
      </div>

      {editable && modalItem !== undefined && (
        <JournalTradeModal editing={modalItem} onClose={() => setModalItem(undefined)} />
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#181a20] border border-[#2b3139] rounded-lg p-4">
          <div className="text-xs text-[#848e9c] mb-1">{t('totalRealizedPnl')}</div>
          <div
            className={`text-xl font-bold font-mono-num flex items-center gap-1.5 ${
              stats.totalPnl >= 0 ? 'text-[#0ecb81]' : 'text-[#f6465d]'
            }`}
          >
            {stats.totalPnl >= 0 ? (
              <TrendingUp className="w-4 h-4" />
            ) : (
              <TrendingDown className="w-4 h-4" />
            )}
            <span>{formatUsdt(stats.totalPnl, true)} USDT</span>
          </div>
        </div>

        <div className="bg-[#181a20] border border-[#2b3139] rounded-lg p-4">
          <div className="text-xs text-[#848e9c] mb-1">{t('winRate')}</div>
          <div className="text-xl font-bold font-mono-num text-white">
            {fmtNum(stats.winRate, 1)}%
            <span className="text-xs font-normal text-[#848e9c] ml-2">
              {t('tradesCount', { win: stats.winCount, total: stats.totalTrades })}
            </span>
          </div>
        </div>

        <div className="bg-[#181a20] border border-[#2b3139] rounded-lg p-4">
          <div className="text-xs text-[#848e9c] mb-1">{t('totalVolume')}</div>
          <div className="text-xl font-bold font-mono-num text-white">
            {formatCompactUsdt(stats.totalVolume)} USDT
          </div>
        </div>

        <div className="bg-[#181a20] border border-[#2b3139] rounded-lg p-4">
          <div className="text-xs text-[#848e9c] mb-1">{t('totalFees')}</div>
          <div className="text-xl font-bold font-mono-num text-[#eaecef]">
            {formatUsdt(stats.totalFees)} USDT
          </div>
        </div>
      </div>

      {/* Main History Table Card */}
      <div className="bg-[#181a20] border border-[#2b3139] rounded-lg overflow-hidden">
        {/* Sub-tabs & Filters */}
        <div className="px-4 pt-3 pb-3 border-b border-[#2b3139] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-5">
            <button
              onClick={() => setSubTab('positions')}
              className={`pb-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                subTab === 'positions'
                  ? 'border-[#0ecb81] text-white'
                  : 'border-transparent text-[#848e9c] hover:text-white'
              }`}
            >
              {t('posHistoryTab', { count: positionHistory.length })}
            </button>
            <button
              onClick={() => setSubTab('orders')}
              className={`pb-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                subTab === 'orders'
                  ? 'border-[#0ecb81] text-white'
                  : 'border-transparent text-[#848e9c] hover:text-white'
              }`}
            >
              {t('ordHistoryTab', { count: orderHistory.length })}
            </button>
            <button
              onClick={() => setSubTab('transactions')}
              className={`pb-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                subTab === 'transactions'
                  ? 'border-[#0ecb81] text-white'
                  : 'border-transparent text-[#848e9c] hover:text-white'
              }`}
            >
              {t('txHistoryTab', { count: transactions.length })}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1.5 bg-[#1e2329] border border-[#2b3139] rounded-md px-2.5 py-1.5">
              <Filter className="w-3.5 h-3.5 text-[#848e9c]" />
              <select
                value={symbolFilter}
                onChange={(e) =>
                  setSymbolFilter(e.target.value as 'ALL' | PairId)
                }
                className="bg-transparent text-white outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-[#1e2329]">
                  {t('allPairs')}
                </option>
                {(Object.keys(markets) as PairId[]).map((sym) => (
                  <option key={sym} value={sym} className="bg-[#1e2329]">
                    {sym}
                  </option>
                ))}
              </select>
            </div>

            {subTab === 'positions' && (
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
                className="bg-[#1e2329] border border-[#2b3139] rounded-md px-2.5 py-1.5 text-white outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-[#1e2329]">Mọi nguồn</option>
                <option value="sim" className="bg-[#1e2329]">Giả lập</option>
                <option value="manual" className="bg-[#1e2329]">Thủ công</option>
                <option value="edited" className="bg-[#1e2329]">Đã sửa</option>
                <option value="sample" className="bg-[#1e2329]">Mẫu</option>
              </select>
            )}

            {subTab !== 'transactions' && (
              <select
                value={sideFilter}
                onChange={(e) =>
                  setSideFilter(e.target.value as 'ALL' | 'long' | 'short')
                }
                className="bg-[#1e2329] border border-[#2b3139] rounded-md px-2.5 py-1.5 text-white outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-[#1e2329]">
                  {t('allSides')}
                </option>
                <option value="long" className="bg-[#1e2329]">
                  Long
                </option>
                <option value="short" className="bg-[#1e2329]">
                  Short
                </option>
              </select>
            )}

            <div className="flex items-center gap-1.5 bg-[#1e2329] border border-[#2b3139] rounded-md px-2.5 py-1.5">
              <Search className="w-3.5 h-3.5 text-[#848e9c]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('searchOrderPlaceholder')}
                className="bg-transparent text-white outline-none w-36 placeholder:text-[#5e6673]"
              />
            </div>
          </div>
        </div>

        {/* Tables */}
        <div className="overflow-x-auto">
          {subTab === 'positions' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="text-[#848e9c] border-b border-[#2b3139] text-[11px] bg-[#16181c]">
                  <th className="py-3 px-4 font-medium">{t('colCloseTime')}</th>
                  <th className="py-3 px-3 font-medium">{t('colContract')}</th>
                  <th className="py-3 px-3 font-medium">{t('colSideLev')}</th>
                  <th className="py-3 px-3 font-medium">{t('colSize')}</th>
                  <th className="py-3 px-3 font-medium">{t('colAvgEntry')}</th>
                  <th className="py-3 px-3 font-medium">{t('colAvgClose')}</th>
                  <th className="py-3 px-3 font-medium">{t('colMargin')}</th>
                  <th className="py-3 px-3 font-medium">{t('colFee')}</th>
                  <th className="py-3 px-3 font-medium">{t('colCloseReason')}</th>
                  <th className="py-3 px-4 font-medium text-right">
                    {t('colRealizedPnl')} (ROE%)
                  </th>
                  {editable && <th className="py-3 px-3 font-medium text-right w-20"></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2b3139]/50 font-mono-num">
                {filteredPositions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={editable ? 11 : 10}
                      className="py-12 text-center text-[#848e9c] font-sans"
                    >
                      {t('noPosHistory')}
                    </td>
                  </tr>
                ) : (
                  filteredPositions.map((ph) => {
                    const m = mkt(ph.symbol);
                    const win = ph.realizedPnl >= 0;
                    return (
                      <tr key={ph.id} className="hover:bg-[#1e2329]">
                        <td className="py-3 px-4 text-[#848e9c]">
                          {formatDateTime(ph.closedAt)}
                        </td>
                        <td className="py-3 px-3 font-sans font-semibold text-white">
                          {ph.symbol}
                          {sourceBadge(ph)}
                          {ph.note && (
                            <div className="text-[10px] font-normal text-[#848e9c] max-w-[220px] truncate" title={ph.note}>
                              {ph.note}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 font-sans">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[11px] font-medium ${
                              ph.side === 'long'
                                ? 'bg-[#0ecb81]/15 text-[#0ecb81]'
                                : 'bg-[#f6465d]/15 text-[#f6465d]'
                            }`}
                          >
                            {ph.side === 'long' ? 'Long' : 'Short'}{' '}
                            {ph.leverage}x
                          </span>
                          <span className="ml-1.5 text-[10px] text-[#848e9c]">
                            {ph.marginMode === 'isolated' ? 'Cô lập' : 'Chéo'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-white">
                          {formatQty(ph.size, m.qtyDecimals)} {m.base}
                        </td>
                        <td className="py-3 px-3 text-white">
                          {formatPrice(ph.entryPrice, m.priceDecimals)}
                        </td>
                        <td className="py-3 px-3 text-white">
                          {formatPrice(ph.closePrice, m.priceDecimals)}
                        </td>
                        <td className="py-3 px-3 text-[#eaecef]">
                          {formatUsdt(ph.margin)} USDT
                        </td>
                        <td className="py-3 px-3 text-[#848e9c]">
                          {formatUsdt(ph.fee)}
                        </td>
                        <td className="py-3 px-3 font-sans">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] ${
                              ph.closeReason === 'Take Profit'
                                ? 'bg-[#0ecb81]/15 text-[#0ecb81]'
                                : ph.closeReason === 'Liquidated'
                                ? 'bg-[#f6465d]/20 text-[#f6465d]'
                                : 'bg-[#2b3139] text-[#eaecef]'
                            }`}
                          >
                            {ph.closeReason}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-semibold ${
                            win ? 'text-[#0ecb81]' : 'text-[#f6465d]'
                          }`}
                        >
                          <div>{formatUsdt(ph.realizedPnl, true)} USDT</div>
                          <div className="text-[11px]">
                            ({ph.roePercent >= 0 ? '+' : ''}
                            {fmtNum(ph.roePercent, 2)}%)
                          </div>
                        </td>
                        {editable && (
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <button
                            onClick={() => setModalItem(ph)}
                            className="p-1 rounded hover:bg-[#2b3139] text-[#848e9c] hover:text-white cursor-pointer"
                            title="Sửa"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {ph.original && (
                            <button
                              onClick={() => restoreJournalTrade(ph.id)}
                              className="p-1 rounded hover:bg-[#2b3139] text-[#848e9c] hover:text-amber-400 cursor-pointer"
                              title="Khôi phục bản gốc"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => handleDelete(ph)}
                            className="p-1 rounded hover:bg-[#2b3139] text-[#848e9c] hover:text-[#f6465d] cursor-pointer"
                            title="Xóa"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {subTab === 'orders' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="text-[#848e9c] border-b border-[#2b3139] text-[11px] bg-[#16181c]">
                  <th className="py-3 px-4 font-medium">{t('colOrderId')}</th>
                  <th className="py-3 px-3 font-medium">{t('colTime')}</th>
                  <th className="py-3 px-3 font-medium">{t('colContract')}</th>
                  <th className="py-3 px-3 font-medium">{t('colTypeAction')}</th>
                  <th className="py-3 px-3 font-medium">{t('colOrderFillPrice')}</th>
                  <th className="py-3 px-3 font-medium">{t('colSize')}</th>
                  <th className="py-3 px-3 font-medium">{t('colNotional')}</th>
                  <th className="py-3 px-3 font-medium">{t('colFee')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t('colStatus')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2b3139]/50 font-mono-num">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="py-12 text-center text-[#848e9c] font-sans"
                    >
                      {t('noOrdHistory')}
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((ord) => {
                    const m = mkt(ord.symbol);
                    const isLongAction = ord.action.includes('Long');
                    return (
                      <tr key={ord.id} className="hover:bg-[#1e2329]">
                        <td className="py-3 px-4 text-[#848e9c]">{ord.id}</td>
                        <td className="py-3 px-3 text-[#848e9c]">
                          {formatDateTime(ord.createdAt)}
                        </td>
                        <td className="py-3 px-3 font-sans font-semibold text-white">
                          {ord.symbol}
                        </td>
                        <td className="py-3 px-3 font-sans">
                          <span
                            className={`font-medium ${
                              isLongAction ? 'text-[#0ecb81]' : 'text-[#f6465d]'
                            }`}
                          >
                            {ord.action}
                          </span>
                          <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-[#2b3139] text-[#848e9c] uppercase">
                            {ord.orderType} {ord.leverage}x
                          </span>
                        </td>
                        <td className="py-3 px-3 text-white">
                          {formatPrice(ord.price, m.priceDecimals)}
                          {ord.avgFillPrice > 0 && (
                            <span className="text-[#848e9c]">
                              {' '}
                              / {formatPrice(ord.avgFillPrice, m.priceDecimals)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-white">
                          {formatQty(ord.size, m.qtyDecimals)} {m.base}
                        </td>
                        <td className="py-3 px-3 text-[#eaecef]">
                          {formatUsdt(ord.notionalUsdt)}
                        </td>
                        <td className="py-3 px-3 text-[#848e9c]">
                          {formatUsdt(ord.fee)}
                        </td>
                        <td className="py-3 px-4 text-right font-sans">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                              ord.status === 'Filled'
                                ? 'bg-[#0ecb81]/15 text-[#0ecb81]'
                                : 'bg-[#2b3139] text-[#848e9c]'
                            }`}
                          >
                            {ord.status === 'Filled' ? t('statusFilled') : t('statusCancelled')}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {subTab === 'transactions' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="text-[#848e9c] border-b border-[#2b3139] text-[11px] bg-[#16181c]">
                  <th className="py-3 px-4 font-medium">{t('colTime')}</th>
                  <th className="py-3 px-3 font-medium">{t('colTxType')}</th>
                  <th className="py-3 px-3 font-medium">{t('colContract')}</th>
                  <th className="py-3 px-3 font-medium">{t('colNote')}</th>
                  <th className="py-3 px-3 font-medium text-right">
                    {t('colAmountUsdt')}
                  </th>
                  <th className="py-3 px-4 font-medium text-right">
                    {t('colBalanceAfter')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2b3139]/50 font-mono-num">
                {filteredTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#1e2329]">
                    <td className="py-3 px-4 text-[#848e9c]">
                      {formatDateTime(tx.createdAt)}
                    </td>
                    <td className="py-3 px-3 font-sans">
                      <span className="px-2 py-0.5 rounded bg-[#2b3139] text-[#eaecef] text-[11px]">
                        {tx.type}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-sans text-white">
                      {tx.symbol ?? '--'}
                    </td>
                    <td className="py-3 px-3 font-sans text-[#eaecef]">
                      {tx.note}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-semibold ${
                        tx.amount >= 0 ? 'text-[#0ecb81]' : 'text-[#f6465d]'
                      }`}
                    >
                      {formatUsdt(tx.amount, true)}
                    </td>
                    <td className="py-3 px-4 text-right text-white">
                      {formatUsdt(tx.balanceAfter)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
