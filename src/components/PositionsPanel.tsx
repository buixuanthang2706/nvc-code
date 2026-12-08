import React, { useState } from 'react';
import { ArrowRight, Edit3, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import type { Position } from '../types/trading';
import {
  calcUnrealizedPnl,
  formatDateTime,
  formatPrice,
  formatQty,
  formatUsdt,
} from '../utils/format';

interface PositionsPanelProps {
  onOpenHistoryPage: () => void;
}

export const PositionsPanel: React.FC<PositionsPanelProps> = ({
  onOpenHistoryPage,
}) => {
  const {
    markets,
    positions,
    openOrders,
    positionHistory,
    closePosition,
    closeAllPositions,
    updateTpSl,
    cancelOrder,
  } = useTrading();

  const [tab, setTab] = useState<'positions' | 'orders' | 'recent'>('positions');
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
    <div className="bg-[#121316] border border-[#262930] rounded-lg flex flex-col overflow-hidden">
      {/* Tabs Header */}
      <div className="px-4 pt-2 border-b border-[#262930] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-5">
          <button
            onClick={() => setTab('positions')}
            className={`pb-2.5 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
              tab === 'positions'
                ? 'border-white text-white'
                : 'border-transparent text-[#848e9c] hover:text-white'
            }`}
          >
            {t('positionsTab', { count: positions.length })}
          </button>
          <button
            onClick={() => setTab('orders')}
            className={`pb-2.5 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
              tab === 'orders'
                ? 'border-white text-white'
                : 'border-transparent text-[#848e9c] hover:text-white'
            }`}
          >
            {t('openOrdersTab', { count: openOrders.length })}
          </button>
          <button
            onClick={() => setTab('recent')}
            className={`pb-2.5 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
              tab === 'recent'
                ? 'border-white text-white'
                : 'border-transparent text-[#848e9c] hover:text-white'
            }`}
          >
            {t('recentHistoryTab')}
          </button>
        </div>

        <div className="flex items-center gap-3 pb-2">
          {tab === 'positions' && positions.length > 0 && (
            <button
              onClick={closeAllPositions}
              className="text-[11px] px-2.5 py-1 rounded bg-[#20232a] hover:bg-[#f6465d]/20 hover:text-[#f6465d] text-[#d1d4dc] border border-[#2b303a] transition-colors cursor-pointer"
            >
              {t('closeAll')}
            </button>
          )}
          <button
            onClick={onOpenHistoryPage}
            className="flex items-center gap-1 text-[11px] text-[#00c087] hover:underline cursor-pointer"
          >
            <span>{t('viewHistoryPage')}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Tab Content */}
      <div className="overflow-x-auto min-h-[180px]">
        {tab === 'positions' && (
          <>
            {/* Mobile Card View */}
            <div className="md:hidden divide-y divide-[#262930]/70">
              {positions.length === 0 ? (
                <div className="py-10 px-4 text-center text-xs text-[#848e9c]">
                  {t('emptyPositionsMobile')}
                </div>
              ) : (
                positions.map((pos) => {
                  const m = markets[pos.symbol];
                  const decimals = m?.priceDecimals ?? 2;
                  const qDecimals = m?.qtyDecimals ?? 4;
                  const markPx = m?.markPrice ?? pos.entryPrice;
                  const pnl = calcUnrealizedPnl(
                    pos.side,
                    pos.entryPrice,
                    markPx,
                    pos.size
                  );
                  const roe = pos.margin > 0 ? (pnl / pos.margin) * 100 : 0;
                  const isProfit = pnl >= 0;
                  return (
                    <div key={pos.id} className="p-3 flex flex-col gap-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              pos.side === 'long'
                                ? 'bg-[#00c087]/15 text-[#00c087]'
                                : 'bg-[#f6465d]/15 text-[#f6465d]'
                            }`}
                          >
                            {pos.side === 'long' ? 'Long' : 'Short'} {pos.leverage}x
                          </span>
                          <span className="font-semibold text-white">
                            {pos.symbol}
                          </span>
                          <span className="text-[10px] text-[#848e9c]">
                            {pos.marginMode === 'isolated' ? 'Cô lập' : 'Chéo'}
                          </span>
                        </div>
                        <div
                          className={`text-right font-mono-num font-semibold ${
                            isProfit ? 'text-[#00c087]' : 'text-[#f6465d]'
                          }`}
                        >
                          {formatUsdt(pnl, true)} ({roe >= 0 ? '+' : ''}
                          {roe.toFixed(2)}%)
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-[11px] font-mono-num">
                        <div>
                          <div className="text-[#848e9c] font-sans">{t('colSize')}</div>
                          <div className="text-white">
                            {formatQty(pos.size, qDecimals)} {m?.base ?? ''}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#848e9c] font-sans">{t('colEntryShort')}</div>
                          <div className="text-white">
                            {formatPrice(pos.entryPrice, decimals)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[#848e9c] font-sans">{t('colLiqPrice')}</div>
                          <div className="text-amber-400">
                            {formatPrice(pos.liquidationPrice, decimals)}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <button
                          onClick={() => openEditTpSl(pos)}
                          className="py-1.5 rounded bg-[#181a1f] border border-[#262930] text-[#d1d4dc] text-[11px] font-medium cursor-pointer"
                        >
                          TP / SL
                        </button>
                        <button
                          onClick={() => closePosition(pos.id, 50)}
                          className="py-1.5 rounded bg-[#20232a] text-[#d1d4dc] text-[11px] font-medium cursor-pointer"
                        >
                          {t('close50')}
                        </button>
                        <button
                          onClick={() => closePosition(pos.id, 100)}
                          className="py-1.5 rounded bg-[#f6465d]/15 text-[#f6465d] text-[11px] font-semibold cursor-pointer"
                        >
                          {t('closePos')}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table View */}
            <table className="hidden md:table w-full text-left border-collapse text-xs">
            <thead>
              <tr className="text-[#848e9c] border-b border-[#262930]/80 text-[11px]">
                <th className="py-2.5 px-4 font-medium">{t('colContract')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colSize')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colEntryPrice')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colMarkPrice')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colLiqPrice')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colMargin')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colUnrealizedPnl')}</th>
                <th className="py-2.5 px-3 font-medium">TP / SL</th>
                <th className="py-2.5 px-4 font-medium text-right">{t('colAction')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262930]/50 font-mono-num">
              {positions.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="py-12 text-center text-[#848e9c] font-sans"
                  >
                    {t('emptyPositionsDesktop')}
                  </td>
                </tr>
              ) : (
                positions.map((pos) => {
                  const m = markets[pos.symbol];
                  const pnl = calcUnrealizedPnl(
                    pos.side,
                    pos.entryPrice,
                    m.markPrice,
                    pos.size
                  );
                  const roe = pos.margin > 0 ? (pnl / pos.margin) * 100 : 0;
                  const isProfit = pnl >= 0;
                  return (
                    <tr key={pos.id} className="hover:bg-[#181a1f]/70">
                      <td className="py-2.5 px-4 font-sans">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-1 h-7 rounded-full ${
                              pos.side === 'long'
                                ? 'bg-[#00c087]'
                                : 'bg-[#f6465d]'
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
                                    ? 'bg-[#00c087]/15 text-[#00c087]'
                                    : 'bg-[#f6465d]/15 text-[#f6465d]'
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
                      <td className="py-2.5 px-3 text-white">
                        {formatPrice(m.markPrice, m.priceDecimals)}
                      </td>
                      <td className="py-2.5 px-3 text-amber-400">
                        {formatPrice(pos.liquidationPrice, m.priceDecimals)}
                      </td>
                      <td className="py-2.5 px-3 text-white">
                        {formatUsdt(pos.margin)} USDT
                      </td>
                      <td
                        className={`py-2.5 px-3 font-semibold ${
                          isProfit ? 'text-[#00c087]' : 'text-[#f6465d]'
                        }`}
                      >
                        <div>{formatUsdt(pnl, true)} USDT</div>
                        <div className="text-[11px]">
                          ({roe >= 0 ? '+' : ''}
                          {roe.toFixed(2)}%)
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          onClick={() => openEditTpSl(pos)}
                          className="flex items-center gap-1 text-[11px] text-[#d1d4dc] hover:text-white bg-[#181a1f] border border-[#262930] px-2 py-1 rounded cursor-pointer"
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
                            className="px-2 py-1 rounded bg-[#20232a] hover:bg-[#2b303a] text-[#d1d4dc] text-[11px] cursor-pointer"
                          >
                            {t('close50')}
                          </button>
                          <button
                            onClick={() => closePosition(pos.id, 100)}
                            className="px-2.5 py-1 rounded bg-[#f6465d]/15 hover:bg-[#f6465d] text-[#f6465d] hover:text-white text-[11px] font-medium transition-colors cursor-pointer"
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
              {openOrders.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-12 text-center text-[#848e9c] font-sans"
                  >
                    {t('emptyOrders')}
                  </td>
                </tr>
              ) : (
                openOrders.map((ord) => {
                  const m = markets[ord.symbol];
                  return (
                    <tr key={ord.id} className="hover:bg-[#181a1f]/70">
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
                              ? 'bg-[#00c087]/15 text-[#00c087]'
                              : 'bg-[#f6465d]/15 text-[#f6465d]'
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
                          className="px-2.5 py-1 rounded bg-[#20232a] hover:bg-[#f6465d]/20 hover:text-[#f6465d] text-[#d1d4dc] text-[11px] cursor-pointer"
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

        {tab === 'recent' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="text-[#848e9c] border-b border-[#262930]/80 text-[11px]">
                <th className="py-2.5 px-4 font-medium">{t('colCloseTime')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colContract')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colSide')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colEntryShort')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colCloseShort')}</th>
                <th className="py-2.5 px-3 font-medium">{t('colReason')}</th>
                <th className="py-2.5 px-4 font-medium text-right">
                  {t('colRealizedPnl')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262930]/50 font-mono-num">
              {positionHistory.slice(0, 5).map((ph) => {
                const m = markets[ph.symbol];
                const win = ph.realizedPnl >= 0;
                return (
                  <tr key={ph.id} className="hover:bg-[#181a1f]/70">
                    <td className="py-2.5 px-4 text-[#848e9c]">
                      {formatDateTime(ph.closedAt)}
                    </td>
                    <td className="py-2.5 px-3 font-sans font-semibold text-white">
                      {ph.symbol}
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[11px] ${
                          ph.side === 'long'
                            ? 'bg-[#00c087]/15 text-[#00c087]'
                            : 'bg-[#f6465d]/15 text-[#f6465d]'
                        }`}
                      >
                        {ph.side === 'long' ? 'Long' : 'Short'} {ph.leverage}x
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-white">
                      {formatPrice(ph.entryPrice, m.priceDecimals)}
                    </td>
                    <td className="py-2.5 px-3 text-white">
                      {formatPrice(ph.closePrice, m.priceDecimals)}
                    </td>
                    <td className="py-2.5 px-3 font-sans text-[#848e9c]">
                      {ph.closeReason}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-semibold ${
                        win ? 'text-[#00c087]' : 'text-[#f6465d]'
                      }`}
                    >
                      {formatUsdt(ph.realizedPnl, true)} USDT ({ph.roePercent >= 0 ? '+' : ''}
                      {ph.roePercent.toFixed(2)}%)
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Edit TP/SL Modal */}
      {editingPos && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-[#181a1f] border border-[#2b303a] rounded-xl w-full max-w-sm p-4 shadow-2xl">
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
                  markets[editingPos.symbol].priceDecimals
                )}
              </span>{' '}
              | Giá hiện tại:{' '}
              <span className="text-white">
                {formatPrice(
                  markets[editingPos.symbol].lastPrice,
                  markets[editingPos.symbol].priceDecimals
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
                  className="w-full bg-[#121316] border border-[#262930] rounded-md px-3 py-2 text-xs font-mono-num text-[#00c087] outline-none focus:border-[#00c087]"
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
                  className="w-full bg-[#121316] border border-[#262930] rounded-md px-3 py-2 text-xs font-mono-num text-[#f6465d] outline-none focus:border-[#f6465d]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setEditingPos(null)}
                className="py-2 rounded-md bg-[#20232a] text-[#d1d4dc] text-xs font-medium cursor-pointer"
              >
                {t('cancel')}
              </button>
              <button
                onClick={saveTpSl}
                className="py-2 rounded-md bg-[#00c087] text-black text-xs font-semibold cursor-pointer"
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
