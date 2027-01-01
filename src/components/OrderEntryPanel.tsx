import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, ChevronDown, Info, MoreHorizontal, Percent, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import type { MarginMode, OrderType, PositionSide } from '../types/trading';
import {
  calcLiquidationPrice,
  formatPrice,
  formatQty,
  formatUsdt,
} from '../utils/format';

interface Props {
  /** Mobile layout: narrow column, Long/Short stacked vertically, no summary box. */
  compact?: boolean;
}

const SLIDER_MARKS = [0, 25, 50, 75, 100];

export const OrderEntryPanel: React.FC<Props> = ({ compact = false }) => {
  const {
    markets,
    marketList,
    isLiveOkx,
    selectedSymbol,
    balance,
    positions,
    orderBook,
    prefillPrice,
    setPrefillPrice,
    placeOrder,
    closePosition,
    depositDemo,
  } = useTrading();
  const { user, openAuthModal } = useAuth();
  const { lang, t } = useLanguage();
  const isVi = lang === 'vi';

  const market = markets[selectedSymbol];

  const [action, setAction] = useState<'open' | 'close'>('open');
  const [marginMode, setMarginMode] = useState<MarginMode>('cross');
  const [leverage, setLeverage] = useState<number>(10);
  const [levModalOpen, setLevModalOpen] = useState(false);
  const [tempLev, setTempLev] = useState<number>(10);

  const [orderType, setOrderType] = useState<OrderType>('limit');
  /** Desktop form tab: limit / market / conditional (stop). */
  const [formTab, setFormTab] = useState<'limit' | 'market' | 'stop'>('limit');
  const [stopPrice, setStopPrice] = useState('');
  const [stopExec, setStopExec] = useState<'limit' | 'market'>('limit');
  const [limitPrice, setLimitPrice] = useState<string>('');
  const [sizeUnit, setSizeUnit] = useState<'base' | 'usdt'>('usdt');
  const [tif, setTif] = useState<'GTC' | 'IOC' | 'FOK'>('GTC');
  const [feeOpen, setFeeOpen] = useState(false);
  const [amountInput, setAmountInput] = useState<string>('');
  const [sliderPct, setSliderPct] = useState<number>(0);

  const [enableTpSl, setEnableTpSl] = useState(false);
  const [tpInput, setTpInput] = useState('');
  const [slInput, setSlInput] = useState('');

  // Clamp leverage when switching to a pair with lower maxLeverage
  useEffect(() => {
    if (leverage > market.maxLeverage) {
      setLeverage(market.maxLeverage);
    }
    setAmountInput('');
    setSliderPct(0);
    setTpInput('');
    setSlInput('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSymbol, market.maxLeverage]);

  // Fill the limit price with the live price once per pair (after real data has arrived)
  const priceFilledFor = React.useRef<string | null>(null);
  const isLive = marketList.length > 0 && isLiveOkx;
  useEffect(() => {
    const key = `${selectedSymbol}|${isLive}`;
    if (priceFilledFor.current === key || !(market.lastPrice > 0)) return;
    priceFilledFor.current = key;
    setLimitPrice(market.lastPrice.toFixed(market.priceDecimals));
  }, [selectedSymbol, isLive, market.lastPrice, market.priceDecimals]);

  // Autofill price when clicking Order Book
  useEffect(() => {
    if (prefillPrice !== null) {
      setOrderType('limit');
      setLimitPrice(prefillPrice.toFixed(market.priceDecimals));
      setPrefillPrice(null);
    }
  }, [prefillPrice, market.priceDecimals, setPrefillPrice]);

  const effectivePrice =
    orderType === 'market'
      ? market.lastPrice
      : Math.max(0, parseFloat(limitPrice) || market.lastPrice);

  const parsedAmount = Math.max(0, parseFloat(amountInput) || 0);
  const sizeInBase =
    sizeUnit === 'base' ? parsedAmount : effectivePrice > 0 ? parsedAmount / effectivePrice : 0;

  const notionalUsdt = sizeInBase * effectivePrice;
  const estMargin = leverage > 0 ? notionalUsdt / leverage : 0;
  const estFee = notionalUsdt * (orderType === 'market' ? 0.0005 : 0.0002);

  const maxNotional = user ? balance * leverage * 0.995 : 0; // leave room for fee
  const maxBase = effectivePrice > 0 ? maxNotional / effectivePrice : 0;

  // Close mode: existing positions on this symbol
  const symbolPositions = positions.filter((p) => p.symbol === selectedSymbol);
  const longSize = symbolPositions.filter((p) => p.side === 'long').reduce((s, p) => s + p.size, 0);
  const shortSize = symbolPositions.filter((p) => p.side === 'short').reduce((s, p) => s + p.size, 0);

  const handleSliderChange = (pct: number) => {
    setSliderPct(pct);
    if (action === 'close') return; // close mode uses the % directly
    if (pct === 0) {
      setAmountInput('');
      return;
    }
    if (sizeUnit === 'usdt') {
      setAmountInput(((maxNotional * pct) / 100).toFixed(2));
    } else {
      setAmountInput(((maxBase * pct) / 100).toFixed(market.qtyDecimals));
    }
  };

  const resetForm = () => {
    setAmountInput('');
    setSliderPct(0);
    setTpInput('');
    setSlInput('');
  };

  const handleOpen = (side: PositionSide) => {
    if (!user) {
      openAuthModal('login');
      return;
    }
    const tp = enableTpSl && tpInput ? parseFloat(tpInput) : undefined;
    const sl = enableTpSl && slInput ? parseFloat(slInput) : undefined;

    const isStop = !compact && formTab === 'stop';
    const trig = parseFloat(stopPrice);
    if (isStop && !(trig > 0)) {
      setStopPrice('');
      return;
    }
    const ok = placeOrder({
      symbol: selectedSymbol,
      side,
      orderType: isStop ? stopExec : orderType,
      marginMode,
      leverage,
      triggerPrice: isStop ? trig : undefined,
      price: isStop
        ? stopExec === 'limit'
          ? effectivePrice
          : undefined
        : orderType === 'limit'
        ? effectivePrice
        : undefined,
      size: Number(sizeInBase.toFixed(Math.max(4, market.qtyDecimals))),
      takeProfit: tp && tp > 0 ? tp : undefined,
      stopLoss: sl && sl > 0 ? sl : undefined,
    });
    if (ok) {
      resetForm();
      setStopPrice('');
    }
  };

  /** Close long/short positions on this symbol at market, by slider % (defaults to 100%). */
  const handleClose = (side: PositionSide) => {
    if (!user) {
      openAuthModal('login');
      return;
    }
    const pct = sliderPct > 0 ? sliderPct : 100;
    symbolPositions.filter((p) => p.side === side).forEach((p) => closePosition(p.id, pct));
    resetForm();
  };

  const estLiqLong = calcLiquidationPrice(effectivePrice, leverage, 'long', marginMode);
  const estLiqShort = calcLiquidationPrice(effectivePrice, leverage, 'short', marginMode);

  const levPresets = [5, 10, 20, 50, 75, 100, 125].filter((l) => l <= market.maxLeverage);

  const bestBid = orderBook.bids[0]?.price;
  const unitLabel = sizeUnit === 'usdt' ? 'USDT' : market.base;
  const fmtMax = (base: number) =>
    sizeUnit === 'usdt'
      ? `${formatUsdt(base * effectivePrice)} USDT`
      : `${formatQty(base, market.qtyDecimals)} ${market.base}`;

  const maxLong = action === 'open' ? fmtMax(maxBase) : `${formatQty(longSize, market.qtyDecimals)} ${market.base}`;
  const maxShort = action === 'open' ? fmtMax(maxBase) : `${formatQty(shortSize, market.qtyDecimals)} ${market.base}`;
  const onLong = () => (action === 'open' ? handleOpen('long') : handleClose('long'));
  const onShort = () => (action === 'open' ? handleOpen('short') : handleClose('short'));

  const levModal = <>{levModalOpen && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-[#1e2329] border border-[#2b303a] rounded-xl w-full max-w-sm p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-white">
                {t('adjustLeverageTitle', { symbol: market.symbol })}
              </h3>
              <button onClick={() => setLevModalOpen(false)} className="text-[#848e9c] hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-4 mb-4">
              <button
                onClick={() => setTempLev((v) => Math.max(1, v - 1))}
                className="w-9 h-9 rounded-md bg-[#2b3139] hover:bg-[#2b303a] text-white font-bold cursor-pointer"
              >
                -
              </button>
              <div className="text-2xl font-bold font-mono-num text-[#0ecb81] min-w-[80px] text-center">{tempLev}x</div>
              <button
                onClick={() => setTempLev((v) => Math.min(market.maxLeverage, v + 1))}
                className="w-9 h-9 rounded-md bg-[#2b3139] hover:bg-[#2b303a] text-white font-bold cursor-pointer"
              >
                +
              </button>
            </div>

            <input
              type="range"
              min={1}
              max={market.maxLeverage}
              value={tempLev}
              onChange={(e) => setTempLev(Number(e.target.value))}
              className="w-full okx-slider mb-3"
            />

            <div className="flex flex-wrap gap-1.5 mb-4">
              {levPresets.map((preset) => (
                <button
                  key={preset}
                  onClick={() => setTempLev(preset)}
                  className={`px-2.5 py-1 rounded text-xs font-mono-num cursor-pointer ${
                    tempLev === preset ? 'bg-[#0ecb81] text-white font-semibold' : 'bg-[#2b3139] text-[#eaecef] hover:bg-[#2b303a]'
                  }`}
                >
                  {preset}x
                </button>
              ))}
            </div>

            <p className="text-[11px] text-[#848e9c] mb-4">{t('leverageWarning')}</p>

            <button
              onClick={() => {
                setLeverage(tempLev);
                setLevModalOpen(false);
              }}
              className="w-full py-2.5 rounded-md bg-white hover:bg-neutral-200 text-black font-semibold text-xs cursor-pointer"
            >
              {t('confirmLev', { lev: tempLev })}
            </button>
          </div>
        </div>
      )}</>;

  // ---------- Exchange-style form (desktop + compact mobile column) ----------
    const isClose = action === 'close';
    const inputCls = `${compact ? 'h-10 px-2.5' : 'h-11 px-3'} flex items-center bg-[#2b3139] rounded-lg border border-transparent hover:border-[#474d57] focus-within:border-[#f0b90b]`;
    const tabLabels = [
      ['limit', isVi ? 'Giới hạn' : 'Limit'],
      ['market', isVi ? 'Thị trường' : 'Market'],
      ['stop', isVi ? 'Có điều kiện' : 'Stop'],
    ] as const;
    const stopHint = isVi
      ? 'Có điều kiện: lệnh chỉ được gửi khi giá gần nhất chạm Giá Stop.'
      : 'Stop: the order is sent only when the last price reaches the stop price.';
    const setTab = (k: 'limit' | 'market' | 'stop') => {
      setFormTab(k);
      setOrderType(k === 'market' ? 'market' : 'limit');
    };
    const priceDisabled = formTab === 'market' || (formTab === 'stop' && stopExec === 'market');
    const hasSize = sizeInBase > 0;
    return (
      <div className={compact ? 'flex flex-col gap-2.5 text-[12px] min-w-0' : 'p-3.5 flex flex-col gap-3 text-[12px]'}>
        {/* Margin mode / leverage / position mode */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setMarginMode((m) => (m === 'cross' ? 'isolated' : 'cross'))}
            className="flex-1 h-7 rounded-md bg-[#2b3139] hover:bg-[#474d57] text-[12px] font-medium text-[#eaecef] cursor-pointer"
            title={isVi ? 'Nhấn để đổi Cross / Isolated' : 'Toggle cross / isolated'}
          >
            {marginMode === 'cross' ? 'Cross' : 'Isolated'}
          </button>
          <button
            onClick={() => {
              setTempLev(leverage);
              setLevModalOpen(true);
            }}
            className="flex-1 h-7 rounded-md bg-[#2b3139] hover:bg-[#474d57] text-[12px] font-medium text-[#eaecef] tabular-nums cursor-pointer"
          >
            {leverage}x
          </button>
          <button
            className={`${compact ? 'flex-1 px-1' : 'px-2.5'} h-7 rounded-md bg-[#2b3139] hover:bg-[#474d57] text-[12px] font-medium text-[#eaecef] whitespace-nowrap cursor-default`}
            title={isVi ? 'Chế độ vị thế một chiều' : 'One-way position mode'}
          >
            {isVi ? 'Một chiều' : 'One-way'}
          </button>
          {!compact && (
            <button className="ml-1 text-[#848e9c] hover:text-[#eaecef] cursor-pointer">
              <MoreHorizontal className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Order type: dropdown on mobile, tabs on desktop */}
        {compact ? (
          <label className="relative h-10 flex items-center rounded-lg bg-[#2b3139] px-2.5 gap-1.5">
            <select
              value={formTab}
              onChange={(e) => setTab(e.target.value as 'limit' | 'market' | 'stop')}
              className="appearance-none flex-1 min-w-0 bg-transparent text-[13px] font-semibold text-[#eaecef] outline-none cursor-pointer"
            >
              {tabLabels.map(([k, label]) => (
                <option key={k} value={k} className="bg-[#1e2329]">
                  {label}
                </option>
              ))}
            </select>
            <span title={stopHint} className="text-[#848e9c]">
              <Info className="w-3.5 h-3.5" />
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-[#848e9c] pointer-events-none" />
          </label>
        ) : (
        <div className="flex items-center gap-4 text-[14px]">
          {tabLabels.map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`relative pb-1.5 cursor-pointer ${
                formTab === k ? 'text-[#eaecef] font-semibold' : 'text-[#848e9c] hover:text-[#eaecef]'
              }`}
            >
              {label}
              {k === 'stop' && <ChevronDown className="inline w-3 h-3 ml-0.5 -mt-0.5" />}
              {formTab === k && (
                <span className="absolute left-1/2 -translate-x-1/2 bottom-0 w-4 h-[2px] bg-[#f0b90b]" />
              )}
            </button>
          ))}
          <span className="ml-auto text-[#848e9c]" title={stopHint}>
            <Info className="w-4 h-4" />
          </span>
        </div>
        )}

        {/* Stop price */}
        {formTab === 'stop' && !isClose && (
          <div className="flex flex-col gap-1">
            <span className="text-[#848e9c]">{isVi ? 'Giá Stop' : 'Stop price'}</span>
            <div className={inputCls}>
              <input
                type="number"
                step="any"
                value={stopPrice}
                onChange={(e) => setStopPrice(e.target.value)}
                className={`bg-transparent ${compact ? 'text-[13px]' : 'text-[14px]'} text-[#eaecef] outline-none flex-1 min-w-0 tabular-nums`}
              />
              <span className="text-[13px] text-[#eaecef] whitespace-nowrap flex items-center gap-1">
                {isVi ? 'Gần nhất' : 'Last'}
                <ChevronDown className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>
        )}

        {/* Price */}
        {!isClose && (
          <div className="flex flex-col gap-1">
            <span className="text-[#848e9c]">{isVi ? 'Giá' : 'Price'}</span>
            <div className="flex gap-1.5">
              <div className={`${inputCls} flex-1 min-w-0 ${priceDisabled ? 'opacity-60' : ''}`}>
                {priceDisabled ? (
                  <span className="text-[14px] text-[#848e9c] flex-1">{isVi ? 'Giá thị trường' : 'Market price'}</span>
                ) : (
                  <input
                    type="number"
                    step="any"
                    value={limitPrice}
                    onChange={(e) => setLimitPrice(e.target.value)}
                    className={`bg-transparent ${compact ? 'text-[13px]' : 'text-[14px]'} text-[#eaecef] outline-none flex-1 min-w-0 tabular-nums`}
                  />
                )}
                <span className="text-[13px] text-[#eaecef]">USDT</span>
              </div>
              {formTab === 'stop' ? (
                <label className={`relative ${compact ? 'w-[84px]' : 'w-[106px]'} shrink-0`}>
                  <select
                    value={stopExec}
                    onChange={(e) => setStopExec(e.target.value as 'limit' | 'market')}
                    className={`appearance-none w-full ${compact ? 'h-10 pl-2' : 'h-11 pl-3'} pr-6 rounded-lg bg-[#2b3139] text-[13px] text-[#eaecef] outline-none cursor-pointer`}
                  >
                    <option value="limit" className="bg-[#1e2329]">{isVi ? 'Giới hạn' : 'Limit'}</option>
                    <option value="market" className="bg-[#1e2329]">{isVi ? 'Thị trường' : 'Market'}</option>
                  </select>
                  <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#eaecef] pointer-events-none" />
                </label>
              ) : formTab === 'limit' ? (
                <button
                  onClick={() => setLimitPrice((bestBid ?? market.lastPrice).toFixed(market.priceDecimals))}
                  className={`${compact ? 'h-10 px-2.5' : 'h-11 px-3'} rounded-lg bg-[#2b3139] hover:bg-[#474d57] text-[13px] font-medium text-[#eaecef] cursor-pointer`}
                  title={isVi ? 'Điền giá tốt nhất trong sổ lệnh' : 'Fill best bid/offer'}
                >
                  BBO
                </button>
              ) : null}
            </div>
          </div>
        )}

        {/* Size */}
        {isClose ? (
          <div className="text-[#848e9c] bg-[#2b3139] rounded-md px-3 py-2.5">
            {isVi
              ? `Đóng theo giá thị trường: ${sliderPct > 0 ? sliderPct : 100}% vị thế`
              : `Market close: ${sliderPct > 0 ? sliderPct : 100}% of position`}
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            <span className="text-[#848e9c]">{isVi ? 'Số lượng' : 'Size'}</span>
            <div className={inputCls}>
              <input
                type="number"
                step="any"
                min="0"
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  setSliderPct(0);
                }}
                className={`bg-transparent ${compact ? 'text-[13px]' : 'text-[14px]'} text-[#eaecef] outline-none flex-1 min-w-0 tabular-nums`}
              />
              <button
                onClick={() => {
                  setSizeUnit((u) => (u === 'usdt' ? 'base' : 'usdt'));
                  setAmountInput('');
                  setSliderPct(0);
                }}
                className="text-[13px] font-medium text-[#eaecef] cursor-pointer whitespace-nowrap flex items-center gap-1"
                title={isVi ? 'Đổi đơn vị' : 'Switch unit'}
              >
                {unitLabel}
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Slider */}
        <div className="px-1.5">
          <div className="relative h-4 flex items-center">
            <div className="absolute left-0 right-0 h-[2px] bg-[#474d57]" />
            <div className="absolute left-0 h-[2px] bg-[#eaecef]" style={{ width: `${sliderPct}%` }} />
            {SLIDER_MARKS.map((mk) => (
              <button
                key={mk}
                onClick={() => handleSliderChange(mk)}
                className={`absolute -ml-[4px] w-2 h-2 rotate-45 border cursor-pointer ${
                  sliderPct >= mk ? 'bg-[#eaecef] border-[#eaecef]' : 'bg-[#181a20] border-[#474d57]'
                }`}
                style={{ left: `${mk}%` }}
                title={`${mk}%`}
              />
            ))}
            <div
              className="absolute -ml-[6px] w-3 h-3 rotate-45 border-2 border-[#eaecef] bg-[#181a20] pointer-events-none"
              style={{ left: `${sliderPct}%` }}
            />
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={sliderPct}
              onChange={(e) => handleSliderChange(Number(e.target.value))}
              className="absolute inset-0 w-full opacity-0 cursor-pointer"
            />
          </div>
        </div>

        {/* Available */}
        <div className={`flex items-center justify-between ${compact ? 'text-[11px]' : 'pt-3 border-t border-[#2b3139]'}`}>
          <span className="flex items-center gap-1.5 text-[#848e9c]">
            {isVi ? 'Số dư khả dụng' : 'Avbl'}
            <span className="text-[#eaecef] font-medium tabular-nums">{user ? formatUsdt(balance) : '0,00'} USDT</span>
            <button
              onClick={() => (user ? depositDemo(10000) : openAuthModal('login'))}
              title={isVi ? 'Nạp 10.000 USDT demo' : 'Deposit 10,000 demo USDT'}
              className="text-[#f0b90b] hover:text-[#fcd535] cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
            </button>
          </span>
          <span className={`text-[#848e9c] ${compact ? 'hidden' : ''}`} title={isVi ? 'Máy tính lãi lỗ' : 'Calculator'}>
            <svg viewBox="0 0 16 16" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.4">
              <path d="M3 4.5h4M5 2.5v4M9.5 13.5l4-4M3 11.5h4M10 4.5h3.5" strokeLinecap="round" />
            </svg>
          </span>
        </div>

        {/* Options */}
        <div className="flex flex-col gap-2">
          {!isClose && (
            <label className="flex items-center gap-2 text-[#eaecef] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enableTpSl}
                onChange={(e) => setEnableTpSl(e.target.checked)}
                className="accent-[#f0b90b] cursor-pointer"
              />
              TP/SL
            </label>
          )}
          {!isClose && enableTpSl && (
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                step="any"
                value={tpInput}
                onChange={(e) => setTpInput(e.target.value)}
                placeholder={isVi ? 'Giá chốt lời' : 'TP price'}
                className="h-9 bg-[#2b3139] rounded-md px-2.5 text-[13px] tabular-nums text-[#0ecb81] outline-none"
              />
              <input
                type="number"
                step="any"
                value={slInput}
                onChange={(e) => setSlInput(e.target.value)}
                placeholder={isVi ? 'Giá cắt lỗ' : 'SL price'}
                className="h-9 bg-[#2b3139] rounded-md px-2.5 text-[13px] tabular-nums text-[#f6465d] outline-none"
              />
            </div>
          )}
          <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-[#eaecef] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isClose}
              onChange={(e) => {
                setAction(e.target.checked ? 'close' : 'open');
                resetForm();
              }}
              className="accent-[#f0b90b] cursor-pointer"
            />
            {isVi ? 'Lệnh chỉ giảm' : 'Reduce-only'}
          </label>
          {formTab !== 'market' && (
            <label className="relative flex items-center gap-1.5 text-[#848e9c]">
              TIF
              <select
                value={tif}
                onChange={(e) => setTif(e.target.value as 'GTC' | 'IOC' | 'FOK')}
                className="appearance-none bg-transparent pr-4 text-[#eaecef] font-medium outline-none cursor-pointer"
                title={isVi ? 'Hiệu lực lệnh (chỉ hiển thị)' : 'Time in force (display only)'}
              >
                {(['GTC', 'IOC', 'FOK'] as const).map((v) => (
                  <option key={v} value={v} className="bg-[#1e2329]">{v}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-0 w-3 h-3 text-[#eaecef] pointer-events-none" />
            </label>
          )}
          </div>
        </div>

        {/* Buttons */}
        {compact ? (
          <div className="flex flex-col gap-1.5 text-[11px] tabular-nums">
            {(
              [
                ['long', onLong, isClose ? (isVi ? 'Đóng Long' : 'Close Long') : isVi ? 'Mua/Long' : 'Buy/Long', maxLong],
                ['short', onShort, isClose ? (isVi ? 'Đóng Short' : 'Close Short') : isVi ? 'Bán/Short' : 'Sell/Short', maxShort],
              ] as const
            ).map(([side, fn, label, max]) => (
              <div key={side} className="flex flex-col gap-0.5">
                <div className="flex justify-between">
                  <span className="text-[#848e9c]">{isVi ? 'Tối đa' : 'Max'}</span>
                  <span className="text-[#eaecef]">{user ? max : `0,00 ${unitLabel}`}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#848e9c]">{isVi ? 'Chi phí' : 'Cost'}</span>
                  <span className="text-[#eaecef]">{formatUsdt(isClose ? 0 : estMargin + estFee)} USDT</span>
                </div>
                <button
                  onClick={fn}
                  className={`mt-1 h-10 rounded-lg text-white font-semibold text-[14px] cursor-pointer active:opacity-80 ${
                    side === 'long' ? 'bg-[#0ecb81] hover:bg-[#32d993]' : 'bg-[#f6465d] hover:bg-[#ff707e]'
                  }`}
                >
                  {label}
                </button>
              </div>
            ))}
          </div>
        ) : (
          <>
        {!user ? (
          <div className="flex flex-col gap-2">
            <button
              onClick={() => openAuthModal('login')}
              className="h-10 rounded-lg bg-[#0ecb81] hover:bg-[#32d993] text-white font-semibold text-[14px] cursor-pointer"
            >
              {isVi ? 'Đăng nhập' : 'Log In'}
            </button>
            <button
              onClick={() => openAuthModal('register')}
              className="text-[12px] text-[#848e9c] hover:text-[#eaecef] cursor-pointer"
            >
              {isVi ? 'Chưa có tài khoản? ' : 'No account? '}
              <span className="text-[#f0b90b]">{isVi ? 'Đăng ký' : 'Sign up'}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={onLong}
              className="h-10 rounded-lg bg-[#0ecb81] hover:bg-[#32d993] text-white font-semibold text-[14px] cursor-pointer"
            >
              {isClose ? (isVi ? 'Đóng Long' : 'Close Long') : isVi ? 'Mua/Long' : 'Buy/Long'}
            </button>
            <button
              onClick={onShort}
              className="h-10 rounded-lg bg-[#f6465d] hover:bg-[#ff707e] text-white font-semibold text-[14px] cursor-pointer"
            >
              {isClose ? (isVi ? 'Đóng Short' : 'Close Short') : isVi ? 'Bán/Short' : 'Sell/Short'}
            </button>
          </div>
        )}

        {/* Per-side estimates */}
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[12px] tabular-nums">
          {(
            [
              [isVi ? 'Giá thanh lý' : 'Liq. price', hasSize && !isClose ? `${formatPrice(estLiqLong, market.priceDecimals)} USDT` : '-- USDT',
                hasSize && !isClose ? `${formatPrice(estLiqShort, market.priceDecimals)} USDT` : '-- USDT'],
              [isVi ? 'Chi phí' : 'Cost', `${formatUsdt(isClose ? 0 : estMargin + estFee)} USDT`, `${formatUsdt(isClose ? 0 : estMargin + estFee)} USDT`],
              [isVi ? 'Tối đa' : 'Max', user ? maxLong : `0,00 ${unitLabel}`, user ? maxShort : `0,00 ${unitLabel}`],
            ] as const
          ).map(([label, l, r]) => (
            <React.Fragment key={label}>
              <div className="whitespace-nowrap">
                <span className="text-[#848e9c] underline decoration-dotted decoration-[#5e6673] underline-offset-2">{label}</span>{' '}
                <span className="text-[#eaecef] font-medium">{l}</span>
              </div>
              <div className="whitespace-nowrap text-right">
                <span className="text-[#848e9c] underline decoration-dotted decoration-[#5e6673] underline-offset-2">{label}</span>{' '}
                <span className="text-[#eaecef] font-medium">{r}</span>
              </div>
            </React.Fragment>
          ))}
        </div>

          </>
        )}

        {/* Fee rates */}
        <div className="relative">
          <button
            onClick={() => setFeeOpen((o) => !o)}
            className="flex items-center gap-1.5 text-[12px] text-[#eaecef] hover:text-white cursor-pointer"
          >
            <Percent className="w-3.5 h-3.5 text-[#848e9c]" />
            {isVi ? 'Mức phí' : 'Fee level'}
          </button>
          {feeOpen && (
            <div className="mt-1.5 rounded-lg bg-[#2b3139] px-3 py-2 text-[12px] tabular-nums flex flex-col gap-1">
              <div className="flex justify-between">
                <span className="text-[#848e9c]">Maker</span>
                <span className="text-[#eaecef]">0,0200%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#848e9c]">Taker</span>
                <span className="text-[#eaecef]">0,0500%</span>
              </div>
            </div>
          )}
        </div>
        {levModal}
      </div>
    );


};
