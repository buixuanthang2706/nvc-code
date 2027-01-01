import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { computeJournalTrade, useTrading } from '../context/TradingContext';
import type {
  CloseReason,
  JournalTradeInput,
  MarginMode,
  PositionHistoryItem,
  PositionSide,
} from '../types/trading';
import { formatUsdt, fmtNum } from '../utils/format';

interface Props {
  /** When provided the modal edits this record; otherwise it creates a new manual entry. */
  editing?: PositionHistoryItem | null;
  onClose: () => void;
}

const CLOSE_REASONS: CloseReason[] = ['Market Close', 'Take Profit', 'Stop Loss', 'Liquidated'];

/** Date -> value for <input type="datetime-local"> in local time. */
function toLocalInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export const JournalTradeModal: React.FC<Props> = ({ editing, onClose }) => {
  const { marketList, markets, selectedSymbol, addJournalTrade, editJournalTrade } =
    useTrading();

  const [now] = useState(() => Date.now());
  const [symbol, setSymbol] = useState(editing?.symbol ?? selectedSymbol);
  const [side, setSide] = useState<PositionSide>(editing?.side ?? 'long');
  const [marginMode, setMarginMode] = useState<MarginMode>(editing?.marginMode ?? 'isolated');
  const [leverage, setLeverage] = useState(String(editing?.leverage ?? 10));
  const [size, setSize] = useState(String(editing?.size ?? ''));
  const [entryPrice, setEntryPrice] = useState(
    String(editing?.entryPrice ?? markets[selectedSymbol]?.lastPrice ?? '')
  );
  const [closePrice, setClosePrice] = useState(String(editing?.closePrice ?? ''));
  const [autoFee, setAutoFee] = useState(!editing);
  const [fee, setFee] = useState(String(editing?.fee ?? ''));
  const [closeReason, setCloseReason] = useState<CloseReason>(
    editing?.closeReason ?? 'Market Close'
  );
  const [openedAt, setOpenedAt] = useState(toLocalInput(editing?.openedAt ?? now - 3600_000));
  const [closedAt, setClosedAt] = useState(toLocalInput(editing?.closedAt ?? now));
  const [note, setNote] = useState(editing?.note ?? '');
  const [error, setError] = useState('');

  const symbolOptions = useMemo(() => {
    const list = marketList.map((m) => m.symbol);
    if (editing && !list.includes(editing.symbol)) list.unshift(editing.symbol);
    return list;
  }, [marketList, editing]);

  const parsed: JournalTradeInput | null = useMemo(() => {
    const lev = Number(leverage);
    const sz = Number(size);
    const ep = Number(entryPrice);
    const cp = Number(closePrice);
    const o = new Date(openedAt).getTime();
    const c = new Date(closedAt).getTime();
    if (!(lev >= 1 && sz > 0 && ep > 0 && cp > 0) || !Number.isFinite(o) || !Number.isFinite(c)) {
      return null;
    }
    const f = Number(fee);
    return {
      symbol,
      side,
      marginMode,
      leverage: lev,
      size: sz,
      entryPrice: ep,
      closePrice: cp,
      fee: autoFee || fee === '' || !Number.isFinite(f) ? undefined : f,
      closeReason,
      openedAt: o,
      closedAt: c,
      note,
    };
  }, [symbol, side, marginMode, leverage, size, entryPrice, closePrice, fee, autoFee, closeReason, openedAt, closedAt, note]);

  const preview = parsed ? computeJournalTrade(parsed) : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed) {
      setError('Vui lòng nhập đầy đủ: đòn bẩy ≥ 1, khối lượng, giá vào, giá ra > 0.');
      return;
    }
    if (parsed.closedAt < parsed.openedAt) {
      setError('Thời gian đóng phải sau thời gian mở.');
      return;
    }
    if (editing) editJournalTrade(editing.id, parsed);
    else addJournalTrade(parsed);
    onClose();
  };

  const field =
    'w-full bg-[#181a20] border border-[#2b3139] rounded-md px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#0ecb81]';
  const label = 'block text-[11px] text-[#848e9c] mb-1';

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-[#1e2329] border border-[#2b303a] rounded-xl w-full max-w-lg p-5 shadow-2xl relative max-h-[90vh] overflow-y-auto"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 text-[#848e9c] hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <h2 className="text-base font-bold text-white mb-1">
          {editing ? 'Sửa lệnh trong nhật ký' : 'Thêm lệnh thủ công'}
        </h2>
        <p className="text-[11px] text-amber-400/90 mb-4">
          {editing
            ? 'Lệnh sẽ được gắn nhãn "Đã sửa", bản gốc được giữ lại để đối chiếu.'
            : 'Lệnh sẽ được gắn nhãn "Thủ công" và không ảnh hưởng số dư ví giả lập.'}
        </p>

        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className={label}>Cặp giao dịch</label>
            <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className={field}>
              {symbolOptions.map((s) => (
                <option key={s} value={s} className="bg-[#1e2329]">
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={label}>Hướng</label>
            <div className="grid grid-cols-2 gap-1">
              {(['long', 'short'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSide(s)}
                  className={`py-1.5 rounded-md text-xs font-semibold cursor-pointer border ${
                    side === s
                      ? s === 'long'
                        ? 'bg-[#0ecb81]/20 border-[#0ecb81] text-[#0ecb81]'
                        : 'bg-[#f6465d]/20 border-[#f6465d] text-[#f6465d]'
                      : 'bg-[#181a20] border-[#2b3139] text-[#848e9c]'
                  }`}
                >
                  {s === 'long' ? 'Long' : 'Short'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={label}>Ký quỹ</label>
              <select
                value={marginMode}
                onChange={(e) => setMarginMode(e.target.value as MarginMode)}
                className={field}
              >
                <option value="isolated" className="bg-[#1e2329]">Cô lập</option>
                <option value="cross" className="bg-[#1e2329]">Chéo</option>
              </select>
            </div>
            <div>
              <label className={label}>Đòn bẩy</label>
              <input type="number" min={1} step="any" value={leverage} onChange={(e) => setLeverage(e.target.value)} className={field} />
            </div>
          </div>

          <div>
            <label className={label}>Khối lượng ({markets[symbol]?.base ?? symbol.split('-')[0]})</label>
            <input type="number" min={0} step="any" value={size} onChange={(e) => setSize(e.target.value)} className={field} />
          </div>
          <div>
            <label className={label}>Lý do đóng</label>
            <select
              value={closeReason}
              onChange={(e) => setCloseReason(e.target.value as CloseReason)}
              className={field}
            >
              {CLOSE_REASONS.map((r) => (
                <option key={r} value={r} className="bg-[#1e2329]">{r}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={label}>Giá vào</label>
            <input type="number" min={0} step="any" value={entryPrice} onChange={(e) => setEntryPrice(e.target.value)} className={field} />
          </div>
          <div>
            <label className={label}>Giá ra</label>
            <input type="number" min={0} step="any" value={closePrice} onChange={(e) => setClosePrice(e.target.value)} className={field} />
          </div>

          <div>
            <label className={label}>Thời gian mở</label>
            <input type="datetime-local" value={openedAt} onChange={(e) => setOpenedAt(e.target.value)} className={field} />
          </div>
          <div>
            <label className={label}>Thời gian đóng</label>
            <input type="datetime-local" value={closedAt} onChange={(e) => setClosedAt(e.target.value)} className={field} />
          </div>

          <div className="col-span-2">
            <label className="flex items-center gap-2 text-[11px] text-[#848e9c] mb-1 cursor-pointer">
              <input type="checkbox" checked={autoFee} onChange={(e) => setAutoFee(e.target.checked)} />
              Tự tính phí (taker 0.05% mỗi chiều)
            </label>
            {!autoFee && (
              <input type="number" min={0} step="any" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="Phí (USDT)" className={field} />
            )}
          </div>

          <div className="col-span-2">
            <label className={label}>Ghi chú</label>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={field} placeholder="Lý do vào lệnh, setup, bài học..." />
          </div>
        </div>

        {preview && (
          <div className="mt-4 grid grid-cols-4 gap-2 text-[11px] bg-[#181a20] border border-[#2b3139] rounded-md p-3 font-mono-num">
            <div>
              <div className="text-[#848e9c]">Ký quỹ</div>
              <div className="text-white">{formatUsdt(preview.margin)}</div>
            </div>
            <div>
              <div className="text-[#848e9c]">PnL</div>
              <div className={preview.realizedPnl >= 0 ? 'text-[#0ecb81]' : 'text-[#f6465d]'}>
                {formatUsdt(preview.realizedPnl, true)}
              </div>
            </div>
            <div>
              <div className="text-[#848e9c]">ROE</div>
              <div className={preview.roePercent >= 0 ? 'text-[#0ecb81]' : 'text-[#f6465d]'}>
                {fmtNum(preview.roePercent, 2)}%
              </div>
            </div>
            <div>
              <div className="text-[#848e9c]">Phí</div>
              <div className="text-[#eaecef]">{formatUsdt(preview.fee)}</div>
            </div>
          </div>
        )}

        {error && <div className="mt-3 text-xs text-[#f6465d]">{error}</div>}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md text-xs bg-[#2b3139] text-[#eaecef] hover:bg-[#2b303a] cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-md text-xs font-semibold bg-[#0ecb81] text-white hover:bg-[#32d993] cursor-pointer"
          >
            {editing ? 'Lưu thay đổi' : 'Thêm vào nhật ký'}
          </button>
        </div>
      </form>
    </div>
  );
};
